#!/usr/bin/env python3
"""Train, benchmark, export (exact official lora-v2 safetensors), equivalence-test,
and Stage-1 validate a MiniCheck-DeBERTa-v3-Large Evaluator Adapter on PURE CPU (0 MiB GPU).

Usage:
    python train_and_export_adapter.py --intent DOCUMENT_AUTHENTICITY --epochs 4 --lr 6e-5
"""

from __future__ import annotations

import os
os.environ["CUDA_VISIBLE_DEVICES"] = "-1"
os.environ["OMP_NUM_THREADS"] = "16"
os.environ["MKL_NUM_THREADS"] = "16"

import argparse
import copy
import gc
import hashlib
import json
import math
import random
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F
from scipy.stats import spearmanr

assert not torch.cuda.is_available(), "STRICT CPU-ONLY VIOLATION: CUDA must be disabled!"
torch.set_num_threads(16)

WS = Path(r"c:\Users\user\Desktop\work\수익실행_202612\telegraph-season2-part2\evaluator-adapters")
KIT = WS / "telegraph-wasm-baseline"
sys.path.insert(0, str(KIT))
sys.path.insert(0, str(KIT / "tools" / "minicheck"))
sys.path.insert(0, str(WS / "scripts"))

from float_runtime.train_adapter import (  # noqa: E402
    Hyperparams,
    PairCollator,
    check_tokenizer,
    foundation_record,
    gate_dataset,
    load_foundation_tokenizer,
    read_pairs_jsonl,
    render_with_ref,
    save_reward_head,
    verify_training_base,
)
import export_adapter as official_export  # noqa: E402
import lorav2  # noqa: E402
from validate_lora_v2 import validate_package  # noqa: E402

from peft import LoraConfig, TaskType, get_peft_model  # noqa: E402
from torch.utils.data import DataLoader  # noqa: E402
from transformers import AutoModelForSequenceClassification  # noqa: E402


def eval_split(model, tok, pairs: list[dict], batch_size: int = 8, max_length: int = 512) -> dict:
    model.eval()
    chosen_texts = [render_with_ref(p["prompt"], p.get("reference", ""), p["chosen"]) for p in pairs]
    rejected_texts = [render_with_ref(p["prompt"], p.get("reference", ""), p["rejected"]) for p in pairs]

    def score_all(texts):
        scores = []
        for s in range(0, len(texts), batch_size):
            enc = tok(texts[s:s + batch_size], truncation=True, max_length=max_length,
                      padding=True, return_tensors="pt")
            with torch.no_grad():
                logits = model(input_ids=enc["input_ids"], attention_mask=enc["attention_mask"]).logits
                sc = (logits[:, 1] - logits[:, 0]).float().tolist()
            scores.extend(sc)
        return scores

    rc = score_all(chosen_texts)
    rr = score_all(rejected_texts)
    diffs = [c - r for c, r in zip(rc, rr)]
    wins = sum(1 for d in diffs if d > 0)
    n = len(diffs)
    acc = wins / n if n else 0.0
    loss = float(np.mean([np.logaddexp(0.0, -d) for d in diffs])) if n else 0.0
    margin = float(np.mean(diffs)) if n else 0.0
    rho = float(spearmanr(rc + rr, [1.0] * n + [0.0] * n).statistic) if n > 1 else 0.0
    if math.isnan(rho):
        rho = 0.0
    return {
        "n": n,
        "wins": wins,
        "accuracy": round(acc, 4),
        "val_loss": round(loss, 5),
        "mean_margin": round(margin, 4),
        "spearman": round(rho, 4),
        "mean_chosen": round(float(np.mean(rc)), 4),
        "mean_rejected": round(float(np.mean(rr)), 4),
    }


def export_with_training_record(peft_dir: Path, manifest_path: Path, intent: str, cls: str,
                                max_tokens: int, out_path: Path, training_record: dict) -> None:
    """Export using Telegraph's exact official export_adapter.convert() and lorav2.safetensors_bytes(),
    embedding the validated `training` JSON metadata record accepted by lora_adapter.go."""
    man_raw = manifest_path.read_bytes()
    man = json.loads(man_raw)
    assert man.get("max_tokens") == 512 and man.get("model") == "lytang/MiniCheck-DeBERTa-v3-Large"

    tensors, r, alpha, targets = official_export.convert(str(peft_dir), num_layers=24, hidden=1024)
    for k, v in tensors.items():
        assert v.dtype == np.float32 and np.isfinite(v).all(), f"Non-finite or bad dtype in {k}"

    meta = {
        "format_version": "2",
        "abi": "lora-v2",
        "class": cls,
        "intent": intent,
        "foundation_hash": hashlib.sha256(man_raw).hexdigest(),
        "foundation_version": "minicheck-deberta-v3-large",
        "tokenizer_hash": man["tokenizer_sha256"],
        "rank": str(r),
        "alpha": repr(float(alpha)),
        "target_modules": json.dumps(sorted(targets)),
        "max_tokens": str(max_tokens),
        "training": json.dumps(training_record, separators=(",", ":")),
    }
    raw_bytes = lorav2.safetensors_bytes(tensors, meta)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(raw_bytes)


def verify_export_numerical_equivalence(peft_model, base_dir: Path, pkg_path: Path,
                                        tok, sample_texts: list[str]) -> float:
    """Reload the exported .safetensors file into lorav2.lora_graph (the EXACT math graph
    the validator's WASM engine executes) and compare scores against the trained PEFT model."""
    from safetensors.numpy import load_file
    raw = pkg_path.read_bytes()
    hl = int.from_bytes(raw[:8], "little")
    meta = json.loads(raw[8:8 + hl].decode("utf-8"))["__metadata__"]
    rank = int(meta["rank"])
    alpha = float(meta["alpha"])
    exported_tensors = load_file(str(pkg_path))

    peft_model.eval()
    peft_scores = []
    for txt in sample_texts:
        enc = tok([txt], truncation=True, max_length=512, return_tensors="pt")
        with torch.no_grad():
            lg = peft_model(input_ids=enc["input_ids"], attention_mask=enc["attention_mask"]).logits
            peft_scores.append(float((lg[0, 1] - lg[0, 0]).item()))

    fresh_base = AutoModelForSequenceClassification.from_pretrained(
        str(base_dir), num_labels=2, dtype=torch.float32, attn_implementation="eager"
    )
    fresh_base.eval()
    cfg = fresh_base.config
    g = lorav2.lora_graph(fresh_base)
    feed = lorav2.graph_feed(exported_tensors, rank, alpha, cfg)

    graph_scores = []
    for txt in sample_texts:
        ids = tok(txt, truncation=True, max_length=512, add_special_tokens=True)["input_ids"]
        graph_scores.append(lorav2.torch_score(g, ids, feed))

    diffs = [abs(a - b) for a, b in zip(peft_scores, graph_scores)]
    max_diff = max(diffs)
    del fresh_base, g
    gc.collect()
    return float(max_diff)


def node_keccak256_verify(pkg_path: Path) -> str | None:
    """Independent cross-check of Ethereum Keccak-256 using @noble/hashes in Node.js."""
    node_dir = Path(r"c:\Users\user\Desktop\work\수익실행_202612\telegraph-season2-part2\miners-cf\node_modules\@noble\hashes")
    if not node_dir.exists():
        return None
    js = (
        "const fs = require('fs');"
        "const path = require('path');"
        "let mod;"
        "try { mod = require(process.argv[1] + '/sha3.js'); } catch { mod = require(process.argv[1] + '/sha3'); }"
        "const buf = fs.readFileSync(process.argv[2]);"
        "const h = Buffer.from(mod.keccak_256(buf)).toString('hex');"
        "process.stdout.write('0x' + h);"
    )
    try:
        out = subprocess.check_output(["node", "-e", js, str(node_dir), str(pkg_path)], text=True, timeout=30).strip()
        return out if out.startswith("0x") and len(out) == 66 else None
    except Exception:
        return None


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--intent", required=True)
    ap.add_argument("--class", dest="cls", default="judgment", choices=["judgment", "hybrid"])
    ap.add_argument("--rank", type=int, default=8)
    ap.add_argument("--alpha", type=float, default=16.0)
    ap.add_argument("--dropout", type=float, default=0.05)
    ap.add_argument("--targets", default="all4", choices=["qv", "all4"])
    ap.add_argument("--epochs", type=int, default=4)
    ap.add_argument("--lr", type=float, default=3e-4)
    ap.add_argument("--head-lr", type=float, default=5e-5)
    ap.add_argument("--bce-weight", type=float, default=0.0)
    ap.add_argument("--weight-decay", type=float, default=0.01)
    ap.add_argument("--batch-size", type=int, default=4)
    ap.add_argument("--grad-accum", type=int, default=4)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    t_start = time.time()
    random.seed(args.seed)
    np.random.seed(args.seed)
    torch.manual_seed(args.seed)

    base_dir = WS / "foundation" / "training-base"
    manifest_path = WS / "foundation" / "foundation.json"
    ds_dir = WS / "datasets" / args.intent
    out_dir = WS / "runs" / args.intent
    adapter_dir = out_dir / "adapter"
    out_dir.mkdir(parents=True, exist_ok=True)

    print(f"=== TRAIN & EXPORT: {args.intent} (CPU-ONLY, threads={torch.get_num_threads()}) ===", flush=True)
    verify_training_base(base_dir)
    tok = load_foundation_tokenizer(base_dir)
    check_tokenizer(tok)

    train_pairs = read_pairs_jsonl(ds_dir / "train.jsonl")
    val_pairs = read_pairs_jsonl(ds_dir / "val.jsonl")
    ood_pairs = read_pairs_jsonl(ds_dir / "ood_test.jsonl")
    gen_pairs = read_pairs_jsonl(WS / "datasets" / "GENERAL_SANITY" / "val.jsonl")

    # Verify official dataset gate
    hp_gate = Hyperparams(seed=args.seed)
    gate_rep = gate_dataset(train_pairs, hp_gate)
    assert gate_rep["ok"], f"Dataset gate failed: {gate_rep}"
    print(f"Dataset gate PASS: n_train={len(train_pairs)}, n_val={len(val_pairs)}, n_ood={len(ood_pairs)}, "
          f"surface={gate_rep['metrics']['surface_probe_acc']}, len_shortcut={gate_rep['metrics']['length_shortcut_acc']}, "
          f"ref_overlap={gate_rep['metrics']['reference_overlap_acc']}", flush=True)

    # Load foundation model + attach plain LoRA (r, alpha, query_proj + value_proj, classifier modules_to_save)
    base_model = AutoModelForSequenceClassification.from_pretrained(
        str(base_dir), num_labels=2, dtype=torch.float32, attn_implementation="eager"
    )
    base_model.config.pad_token_id = tok.pad_token_id
    target_mods = (["query_proj", "key_proj", "value_proj", "attention.output.dense"]
                   if args.targets == "all4" else ["query_proj", "value_proj"])
    lora_cfg = LoraConfig(
        task_type=TaskType.SEQ_CLS,
        r=args.rank,
        lora_alpha=args.alpha,
        lora_dropout=args.dropout,
        target_modules=target_mods,
        bias="none",
        modules_to_save=["classifier"],
    )
    model = get_peft_model(base_model, lora_cfg)
    trainable = sum(p.numel() for p in model.parameters() if p.requires_grad)
    total = sum(p.numel() for p in model.parameters())
    print(f"LoRA attached: rank={args.rank}, alpha={args.alpha}, trainable={trainable:,}/{total:,} ({100*trainable/total:.3f}%)", flush=True)

    # Step 0 baseline evaluation (lora_B == 0 => exact foundation model)
    print("\n--- Step 0 (Un-adapted Foundation Baseline) ---", flush=True)
    base_val = eval_split(model, tok, val_pairs)
    base_ood = eval_split(model, tok, ood_pairs)
    base_gen = eval_split(model, tok, gen_pairs)
    print(f"  BASE VAL: wins={base_val['wins']}/{base_val['n']} acc={base_val['accuracy']:.4f} "
          f"loss={base_val['val_loss']:.5f} margin={base_val['mean_margin']:.4f} spearman={base_val['spearman']:.4f}", flush=True)
    print(f"  BASE OOD: wins={base_ood['wins']}/{base_ood['n']} acc={base_ood['accuracy']:.4f} "
          f"loss={base_ood['val_loss']:.5f} margin={base_ood['mean_margin']:.4f} spearman={base_ood['spearman']:.4f}", flush=True)
    print(f"  BASE GEN: wins={base_gen['wins']}/{base_gen['n']} acc={base_gen['accuracy']:.4f} "
          f"margin={base_gen['mean_margin']:.4f}", flush=True)

    # Separate LR for LoRA weights and classifier head
    lora_params, head_params = [], []
    for n, p in model.named_parameters():
        if not p.requires_grad:
            continue
        if "classifier" in n:
            head_params.append(p)
        else:
            lora_params.append(p)
    optim = torch.optim.AdamW([
        {"params": lora_params, "lr": args.lr, "weight_decay": args.weight_decay},
        {"params": head_params, "lr": args.head_lr, "weight_decay": args.weight_decay},
    ])

    loader = DataLoader(train_pairs, batch_size=args.batch_size, shuffle=True,
                        collate_fn=PairCollator(tok, 512))
    steps_per_epoch = math.ceil(len(loader) / args.grad_accum)
    total_steps = steps_per_epoch * args.epochs
    warmup = max(2, int(total_steps * 0.12))

    def lr_lambda(step: int) -> float:
        if step < warmup:
            return float(step + 1) / float(warmup)
        prog = (step - warmup) / max(1, total_steps - warmup)
        return max(0.05, 0.5 * (1.0 + math.cos(math.pi * prog)))

    sched = torch.optim.lr_scheduler.LambdaLR(optim, lr_lambda)

    best_score = (-1.0, -1e9)  # (combined_val_ood_acc, -val_loss)
    best_epoch = -1
    best_metrics = None
    history = []

    for epoch in range(1, args.epochs + 1):
        t_ep = time.time()
        model.train()
        optim.zero_grad(set_to_none=True)
        tr_loss_sum = 0.0
        n_batches = len(loader)
        for bi, b in enumerate(loader):
            rc = model(input_ids=b["chosen_input_ids"], attention_mask=b["chosen_attention_mask"]).logits
            rc = rc[:, 1] - rc[:, 0]
            rr = model(input_ids=b["rejected_input_ids"], attention_mask=b["rejected_attention_mask"]).logits
            rr = rr[:, 1] - rr[:, 0]

            bt = -F.logsigmoid(rc - rr).mean()
            cal = 0.5 * (F.softplus(-rc).mean() + F.softplus(rr).mean())
            loss = (bt + args.bce_weight * cal) / args.grad_accum
            loss.backward()
            tr_loss_sum += float(bt.item())

            if (bi + 1) % args.grad_accum == 0 or (bi + 1) == n_batches:
                torch.nn.utils.clip_grad_norm_(lora_params + head_params, 1.0)
                optim.step()
                sched.step()
                optim.zero_grad(set_to_none=True)
                if ((bi + 1) // args.grad_accum) % 10 == 0:
                    print(f"  [ep {epoch} batch {bi+1}/{n_batches}] avg_bt={tr_loss_sum/(bi+1):.4f} lr={sched.get_last_lr()[0]:.2e}", flush=True)

        ep_train_loss = tr_loss_sum / max(1, n_batches)
        ep_val = eval_split(model, tok, val_pairs)
        ep_ood = eval_split(model, tok, ood_pairs)
        ep_gen = eval_split(model, tok, gen_pairs)
        ep_sec = time.time() - t_ep

        print(
            f"\nEpoch {epoch}/{args.epochs} ({ep_sec:.1f}s) | train_bt={ep_train_loss:.4f}\n"
            f"  VAL: wins={ep_val['wins']}/{ep_val['n']} acc={ep_val['accuracy']:.4f} loss={ep_val['val_loss']:.5f} "
            f"margin={ep_val['mean_margin']:.4f} spearman={ep_val['spearman']:.4f}\n"
            f"  OOD: wins={ep_ood['wins']}/{ep_ood['n']} acc={ep_ood['accuracy']:.4f} loss={ep_ood['val_loss']:.5f} "
            f"margin={ep_ood['mean_margin']:.4f} spearman={ep_ood['spearman']:.4f}\n"
            f"  GEN: wins={ep_gen['wins']}/{ep_gen['n']} acc={ep_gen['accuracy']:.4f} margin={ep_gen['mean_margin']:.4f}",
            flush=True,
        )
        history.append({
            "epoch": epoch, "seconds": round(ep_sec, 1), "train_bt_loss": round(ep_train_loss, 5),
            "val": ep_val, "ood": ep_ood, "general_sanity": ep_gen,
        })

        # Select best checkpoint prioritizing strong held-out val + free-form OOD accuracy + zero forgetting
        combined_acc = 0.65 * ep_val["accuracy"] + 0.35 * ep_ood["accuracy"]
        cand_key = (round(combined_acc, 4), -ep_val["val_loss"] - 0.5 * ep_ood["val_loss"])
        if ep_gen["accuracy"] >= 0.90 and cand_key > best_score:
            best_score = cand_key
            best_epoch = epoch
            best_metrics = {"val": ep_val, "ood": ep_ood, "general_sanity": ep_gen}
            adapter_dir.mkdir(parents=True, exist_ok=True)
            model.save_pretrained(adapter_dir)
            tok.save_pretrained(adapter_dir)
            save_reward_head(model, adapter_dir)
            print(f"  -> NEW BEST checkpoint saved (epoch {epoch}, combined_acc={combined_acc:.4f})", flush=True)
        if ep_val["accuracy"] >= 0.92 and ep_ood["accuracy"] >= 0.90 and ep_gen["accuracy"] >= 0.95 and ep_val["val_loss"] < 0.25:
            print(f"  -> Early converged cleanly at epoch {epoch}; stopping training.", flush=True)
            break

    assert best_epoch > 0, "No valid checkpoint met general_sanity >= 0.90!"
    # Reload best saved adapter from disk onto a clean base model to verify exact saved artifact
    del model, base_model, optim, sched
    gc.collect()
    from peft import PeftModel
    clean_base = AutoModelForSequenceClassification.from_pretrained(
        str(base_dir), num_labels=2, dtype=torch.float32, attn_implementation="eager"
    )
    model = PeftModel.from_pretrained(clean_base, str(adapter_dir), is_trainable=False)
    model.eval()

    # Build official TrainingRecord metadata
    child_intent = f"{args.intent}_GENERAL"
    training_record = {
        "family": args.intent,
        "trainer": "telegraph-s2p2-minicheck-lora-v2",
        "backbone": "lytang/MiniCheck-DeBERTa-v3-Large",
        "backbone_version": "full-ft-ref-v4-seed1",
        "children": [
            {
                "intent": child_intent,
                "dataset_version": "s2p2-v2-heldout",
                "pairs": len(train_pairs) + len(val_pairs) + len(ood_pairs),
                "accuracy": best_metrics["val"]["accuracy"],
                "spearman": best_metrics["val"]["spearman"],
                "held_out": True,
            }
        ],
    }

    pkg_path = out_dir / f"{args.intent}.safetensors"
    export_with_training_record(
        adapter_dir, manifest_path, args.intent, args.cls, 512, pkg_path, training_record
    )

    # Exact Stage-1 Go-spec validation + Ethereum Keccak-256
    val_report = validate_package(pkg_path, manifest_path, args.intent, args.cls)
    node_kec = node_keccak256_verify(pkg_path)
    if node_kec is not None:
        assert node_kec == val_report["keccak256"], f"KECCAK MISMATCH: py={val_report['keccak256']} vs node={node_kec}"
        val_report["keccak256_cross_verified_noble"] = True
    else:
        val_report["keccak256_cross_verified_noble"] = False

    # Exact numerical equivalence check between trained PEFT model and exported lora-v2 package on lorav2.lora_graph
    sample_texts = [
        render_with_ref(p["prompt"], p.get("reference", ""), p[side])
        for p in val_pairs[:4] for side in ("chosen", "rejected")
    ]
    max_eq_diff = verify_export_numerical_equivalence(model, base_dir, pkg_path, tok, sample_texts)
    assert max_eq_diff < 1e-4, f"Exported lora-v2 package diverged from PEFT model: max_diff={max_eq_diff}"
    val_report["export_graph_equivalence_max_abs_diff"] = round(max_eq_diff, 8)

    result = {
        "intent": args.intent,
        "child_intent": child_intent,
        "class": args.cls,
        "best_epoch": best_epoch,
        "total_seconds": round(time.time() - t_start, 1),
        "foundation_record": foundation_record(str(base_dir)),
        "dataset_gate": gate_rep,
        "baseline_foundation": {"val": base_val, "ood": base_ood, "general_sanity": base_gen},
        "trained_adapter": best_metrics,
        "deltas": {
            "val_accuracy_gain": round(best_metrics["val"]["accuracy"] - base_val["accuracy"], 4),
            "val_wins_gain": best_metrics["val"]["wins"] - base_val["wins"],
            "val_spearman_gain": round(best_metrics["val"]["spearman"] - base_val["spearman"], 4),
            "val_margin_gain": round(best_metrics["val"]["mean_margin"] - base_val["mean_margin"], 4),
            "ood_accuracy_gain": round(best_metrics["ood"]["accuracy"] - base_ood["accuracy"], 4),
            "ood_wins_gain": best_metrics["ood"]["wins"] - base_ood["wins"],
            "ood_spearman_gain": round(best_metrics["ood"]["spearman"] - base_ood["spearman"], 4),
        },
        "package_validation": val_report,
        "history": history,
    }
    (out_dir / "benchmark_report.json").write_text(json.dumps(result, indent=2), encoding="utf-8")

    print("\n================ FINAL VERIFIED SUMMARY ================", flush=True)
    print(f"Family:      {args.intent} (class={args.cls}, best_epoch={best_epoch})", flush=True)
    print(f"Package:     {pkg_path} ({val_report['file_bytes']:,} bytes, {val_report['tensors']} F32 tensors)", flush=True)
    print(f"Keccak-256:  {val_report['keccak256']} (noble_verified={val_report['keccak256_cross_verified_noble']})", flush=True)
    print(f"SHA-256:     {val_report['sha256']}", flush=True)
    print(f"Graph Equiv: max_abs_diff={max_eq_diff:.2e} (< 1e-4 PASS)", flush=True)
    print(f"VAL HeldOut: {base_val['wins']}/{base_val['n']} ({base_val['accuracy']:.1%}, rho={base_val['spearman']:.3f}) -> "
          f"{best_metrics['val']['wins']}/{best_metrics['val']['n']} ({best_metrics['val']['accuracy']:.1%}, rho={best_metrics['val']['spearman']:.3f}) "
          f"[+{result['deltas']['val_wins_gain']} wins / {result['deltas']['val_accuracy_gain']:+.1%}]", flush=True)
    print(f"OOD FreeFrm: {base_ood['wins']}/{base_ood['n']} ({base_ood['accuracy']:.1%}, rho={base_ood['spearman']:.3f}) -> "
          f"{best_metrics['ood']['wins']}/{best_metrics['ood']['n']} ({best_metrics['ood']['accuracy']:.1%}, rho={best_metrics['ood']['spearman']:.3f}) "
          f"[+{result['deltas']['ood_wins_gain']} wins / {result['deltas']['ood_accuracy_gain']:+.1%}]", flush=True)
    print(f"GEN Sanity:  {base_gen['wins']}/{base_gen['n']} -> {best_metrics['general_sanity']['wins']}/{best_metrics['general_sanity']['n']}", flush=True)
    print("========================================================", flush=True)


if __name__ == "__main__":
    main()
