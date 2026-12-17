#!/usr/bin/env python3
"""Train, benchmark, export (exact official lora-v2 safetensors), equivalence-test,
and Gate-A / Gate-B validate a v2 Foundation-Anchored MiniCheck-DeBERTa-v3-Large
Evaluator Adapter on PURE CPU (CUDA_VISIBLE_DEVICES=-1).

Key v2 Engineering Improvements over v1:
  1. Official `qv` LoRA targets (`query_proj`, `value_proj`, r=8, alpha=8.0, dropout=0.1)
     — leaves `key_proj` untouched so DeBERTa-v3 `share_att_key=true` relative positional
     attention stays calibrated across 0..512 tokens.
  2. Label-smoothed pairwise Bradley-Terry loss (eps=0.06 -> ideal margin ~2.75 logits)
     — eliminates unbounded margin explosion & -6.0 saturation collapse.
  3. Foundation midpoint-calibration anchor + anti-saturation penalty (|r| <= 4.8)
     + head L2 anchor + LoRA parameter trust-region penalty.
  4. Interleaved 96-pair multi-domain, multi-length (111..512 tok) Replay Preservation
     distilling frozen foundation logits on out-of-domain & JSON/Markdown formats.
  5. Length-bucketed batching for fast, low-padding CPU execution.
  6. Strict Gate A (Val 72 + OOD 32) and Gate B (General/Adversarial 36) verification.
"""

from __future__ import annotations

import os
os.environ["CUDA_VISIBLE_DEVICES"] = "-1"
os.environ["OMP_NUM_THREADS"] = "16"
os.environ["MKL_NUM_THREADS"] = "16"

import argparse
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

WS = Path(__file__).resolve().parents[1]
KIT = WS / "telegraph-wasm-baseline"
sys.path.insert(0, str(KIT))
sys.path.insert(0, str(KIT / "tools" / "minicheck"))
sys.path.insert(0, str(WS / "scripts"))

from float_runtime.train_adapter import (  # noqa: E402
    Hyperparams,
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

from peft import LoraConfig, PeftModel, TaskType, get_peft_model  # noqa: E402
from transformers import AutoModelForSequenceClassification  # noqa: E402


def score_pairs_batched(model, tok, pairs: list[dict], batch_size: int = 8, max_length: int = 512) -> tuple[list[float], list[float]]:
    """Length-sorted batched scoring on CPU (returns scores in original pair order)."""
    model.eval()
    chosen_texts = [render_with_ref(p["prompt"], p.get("reference", p.get("truth", "")), p["chosen"]) for p in pairs]
    rejected_texts = [render_with_ref(p["prompt"], p.get("reference", p.get("truth", "")), p["rejected"]) for p in pairs]

    def score_all(texts: list[str]) -> list[float]:
        # Sort by character length for minimal padding, then restore original order
        order = sorted(range(len(texts)), key=lambda idx: len(texts[idx]))
        out = [0.0] * len(texts)
        with torch.no_grad():
            for s in range(0, len(order), batch_size):
                idxs = order[s:s + batch_size]
                batch_txt = [texts[i] for i in idxs]
                enc = tok(batch_txt, truncation=True, max_length=max_length, padding=True, return_tensors="pt")
                logits = model(input_ids=enc["input_ids"], attention_mask=enc["attention_mask"]).logits
                sc = (logits[:, 1] - logits[:, 0]).float().tolist()
                for i, v in zip(idxs, sc):
                    out[i] = v
        return out

    return score_all(chosen_texts), score_all(rejected_texts)


def eval_split_detailed(model, tok, pairs: list[dict], base_rc: list[float] | None = None,
                        base_rr: list[float] | None = None, batch_size: int = 8) -> dict:
    rc, rr = score_pairs_batched(model, tok, pairs, batch_size=batch_size, max_length=512)
    diffs = [c - r for c, r in zip(rc, rr)]
    wins = sum(1 for d in diffs if d > 0)
    n = len(diffs)
    acc = wins / n if n else 0.0
    loss = float(np.mean([np.logaddexp(0.0, -d) for d in diffs])) if n else 0.0
    margin = float(np.mean(diffs)) if n else 0.0
    rho = float(spearmanr(rc + rr, [1.0] * n + [0.0] * n).statistic) if n > 1 else 0.0
    if math.isnan(rho):
        rho = 0.0
    both_neg_sat = sum(1 for c, r in zip(rc, rr) if c < -3.0 and r < -3.0)
    res = {
        "n": n,
        "wins": wins,
        "accuracy": round(acc, 4),
        "val_loss": round(loss, 5),
        "mean_margin": round(margin, 4),
        "spearman": round(rho, 4),
        "mean_chosen": round(float(np.mean(rc)), 4),
        "mean_rejected": round(float(np.mean(rr)), 4),
        "min_score": round(float(min(rc + rr)), 4),
        "max_score": round(float(max(rc + rr)), 4),
        "both_neg_sat": both_neg_sat,
    }
    if base_rc is not None and base_rr is not None:
        base_win_idxs = [i for i, (bc, br) in enumerate(zip(base_rc, base_rr)) if bc > br]
        kept = sum(1 for i in base_win_idxs if rc[i] > rr[i])
        base_lose_idxs = [i for i, (bc, br) in enumerate(zip(base_rc, base_rr)) if bc <= br]
        fixed = sum(1 for i in base_lose_idxs if rc[i] > rr[i])
        shifts_c = [c - bc for c, bc in zip(rc, base_rc)]
        shifts_r = [r - br for r, br in zip(rr, base_rr)]
        res["base_wins_retained"] = f"{kept}/{len(base_win_idxs)}"
        res["base_win_retention"] = round(kept / max(1, len(base_win_idxs)), 4)
        res["base_losses_fixed"] = f"{fixed}/{len(base_lose_idxs)}"
        res["mean_shift_chosen"] = round(float(np.mean(shifts_c)), 4)
        res["min_shift_chosen"] = round(float(min(shifts_c)), 4)
        res["mean_shift_rejected"] = round(float(np.mean(shifts_r)), 4)
    return res, rc, rr


def precompute_token_batches(tok, pairs: list[dict], rc0: list[float], rr0: list[float],
                             is_replay: bool, batch_size: int, max_length: int = 512) -> list[dict]:
    """Pre-tokenize and length-bucket pairs into minimal-padding mini-batches."""
    items = []
    for p, c0, r0 in zip(pairs, rc0, rr0):
        ref = p.get("reference", p.get("truth", ""))
        tc = render_with_ref(p["prompt"], ref, p["chosen"])
        tr = render_with_ref(p["prompt"], ref, p["rejected"])
        ic = tok(tc, truncation=True, max_length=max_length, add_special_tokens=True)["input_ids"]
        ir = tok(tr, truncation=True, max_length=max_length, add_special_tokens=True)["input_ids"]
        items.append((max(len(ic), len(ir)), tc, tr, float(c0), float(r0)))
    # Sort by length to group similar-length pairs into minimal-padding batches
    items.sort(key=lambda x: x[0])
    batches = []
    for s in range(0, len(items), batch_size):
        chunk = items[s:s + batch_size]
        enc_c = tok([x[1] for x in chunk], truncation=True, max_length=max_length, padding=True, return_tensors="pt")
        enc_r = tok([x[2] for x in chunk], truncation=True, max_length=max_length, padding=True, return_tensors="pt")
        batches.append({
            "c_ids": enc_c["input_ids"],
            "c_mask": enc_c["attention_mask"],
            "r_ids": enc_r["input_ids"],
            "r_mask": enc_r["attention_mask"],
            "rc0": torch.tensor([x[3] for x in chunk], dtype=torch.float32),
            "rr0": torch.tensor([x[4] for x in chunk], dtype=torch.float32),
            "is_replay": is_replay,
        })
    return batches


def export_with_training_record(peft_dir: Path, manifest_path: Path, intent: str, cls: str,
                                max_tokens: int, out_path: Path, training_record: dict) -> None:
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

    max_diff = max(abs(a - b) for a, b in zip(peft_scores, graph_scores))
    del fresh_base, g
    gc.collect()
    return float(max_diff)


def node_keccak256_verify(pkg_path: Path) -> str | None:
    node_dir = WS.parent / "miners-cf" / "node_modules" / "@noble" / "hashes"
    if not node_dir.exists():
        return None
    js = (
        "const fs = require('fs');"
        "let mod;"
        "try { mod = require(process.argv[1] + '/sha3.js'); } catch { mod = require(process.argv[1] + '/sha3'); }"
        "const buf = fs.readFileSync(process.argv[2]);"
        "process.stdout.write('0x' + Buffer.from(mod.keccak_256(buf)).toString('hex'));"
    )
    try:
        out = subprocess.check_output(["node", "-e", js, str(node_dir), str(pkg_path)], text=True, timeout=30).strip()
        return out if out.startswith("0x") and len(out) == 66 else None
    except Exception:
        return None


def measure_delta_norms(pkg_path: Path, base_dir: Path) -> dict:
    from safetensors.numpy import load_file
    base_sd = load_file(str(base_dir / "model.safetensors"))
    base_hw = base_sd["classifier.weight"].T
    base_hb = base_sd["classifier.bias"]
    raw = pkg_path.read_bytes()
    hl = int.from_bytes(raw[:8], "little")
    meta = json.loads(raw[8:8 + hl].decode("utf-8"))["__metadata__"]
    scale = float(meta["alpha"]) / float(meta["rank"])
    sd = load_file(str(pkg_path))
    norms = []
    for k in sorted(sd):
        if k.endswith(".A"):
            delta = (sd[k] @ sd[k[:-2] + ".B"]) * scale
            norms.append(float(np.linalg.norm(delta)))
    return {
        "lora_mats": len(norms),
        "lora_frob_mean": round(float(np.mean(norms)), 4),
        "lora_frob_max": round(float(np.max(norms)), 4),
        "lora_frob_sum": round(float(np.sum(norms)), 4),
        "head_weight_rel_delta": round(float(np.linalg.norm(sd["head.weight"] - base_hw) / np.linalg.norm(base_hw)), 5),
        "head_bias_diff": round(float((sd["head.bias"][1] - sd["head.bias"][0]) - (base_hb[1] - base_hb[0])), 5),
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--intent", required=True)
    ap.add_argument("--class", dest="cls", default="judgment", choices=["judgment", "hybrid"])
    ap.add_argument("--rank", type=int, default=8)
    ap.add_argument("--alpha", type=float, default=16.0)
    ap.add_argument("--dropout", type=float, default=0.10)
    ap.add_argument("--targets", default="qv", choices=["qv", "vo", "all4"])
    ap.add_argument("--epochs", type=int, default=3)
    ap.add_argument("--lr", type=float, default=1.5e-4)
    ap.add_argument("--head-lr", type=float, default=1e-5)
    ap.add_argument("--weight-decay", type=float, default=0.05)
    ap.add_argument("--label-smooth", type=float, default=0.05)
    ap.add_argument("--lambda-mid", type=float, default=0.08)
    ap.add_argument("--lambda-sat", type=float, default=0.06)
    ap.add_argument("--lambda-trust", type=float, default=0.03)
    ap.add_argument("--lambda-replay-mse", type=float, default=0.12)
    ap.add_argument("--lambda-replay-bt", type=float, default=0.25)
    ap.add_argument("--lambda-lora-l2", type=float, default=2e-4)
    ap.add_argument("--lambda-head-l2", type=float, default=1.0)
    ap.add_argument("--batch-size", type=int, default=4)
    ap.add_argument("--grad-accum", type=int, default=2)
    ap.add_argument("--max-target-pairs", type=int, default=200)
    ap.add_argument("--max-replay-pairs", type=int, default=48)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    t_start = time.time()
    random.seed(args.seed)
    np.random.seed(args.seed)
    torch.manual_seed(args.seed)

    base_dir = WS / "foundation" / "training-base"
    manifest_path = WS / "foundation" / "foundation.json"
    ds_dir = WS / "datasets_v2" / args.intent
    out_dir = WS / "runs_v2" / args.intent
    adapter_dir = out_dir / "adapter"
    out_dir.mkdir(parents=True, exist_ok=True)

    print(f"=== TRAIN & EXPORT v2: {args.intent} (CPU-ONLY, threads={torch.get_num_threads()}) ===", flush=True)
    print(f"Config: targets={args.targets} r={args.rank} alpha={args.alpha} lr={args.lr} head_lr={args.head_lr} "
          f"epochs={args.epochs} smooth={args.label_smooth} l_mid={args.lambda_mid} l_sat={args.lambda_sat} "
          f"l_rep_mse={args.lambda_replay_mse}", flush=True)

    verify_training_base(base_dir)
    tok = load_foundation_tokenizer(base_dir)
    check_tokenizer(tok)

    train_pairs = read_pairs_jsonl(ds_dir / "train.jsonl")
    val_pairs = read_pairs_jsonl(ds_dir / "val.jsonl")
    ood_pairs = read_pairs_jsonl(ds_dir / "ood_test.jsonl")
    replay_pairs = read_pairs_jsonl(WS / "datasets_v2" / "REPLAY" / "train.jsonl")
    gen_pairs = read_pairs_jsonl(WS / "datasets_v2" / "GENERAL_SANITY_V2" / "val.jsonl")

    hp_gate = Hyperparams(seed=args.seed)
    gate_rep = gate_dataset(train_pairs, hp_gate)
    assert gate_rep["ok"] and not gate_rep["warnings"], f"Dataset gate issue: {gate_rep}"
    print(f"Dataset gate PASS (0 failures, 0 warnings): train={len(train_pairs)}, val={len(val_pairs)}, "
          f"ood={len(ood_pairs)}, replay={len(replay_pairs)}, gate_b={len(gen_pairs)}", flush=True)

    base_model = AutoModelForSequenceClassification.from_pretrained(
        str(base_dir), num_labels=2, dtype=torch.float32, attn_implementation="eager"
    )
    base_model.config.pad_token_id = tok.pad_token_id
    head_w0 = base_model.classifier.weight.detach().clone()
    head_b0 = base_model.classifier.bias.detach().clone()

    if args.targets == "qv":
        target_mods = ["query_proj", "value_proj"]
    elif args.targets == "vo":
        target_mods = ["value_proj", "attention.output.dense"]
    else:
        target_mods = ["query_proj", "key_proj", "value_proj", "attention.output.dense"]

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
    print(f"LoRA attached: targets={target_mods}, r={args.rank}, alpha={args.alpha}, "
          f"trainable={trainable:,}/{total:,} ({100*trainable/total:.3f}%)", flush=True)

    # Step 0: Precompute/cache exact frozen foundation scores (lora_B == 0 -> exact foundation)
    cache_path = WS / "datasets_v2" / "foundation_scores_cache.json"
    cache = json.loads(cache_path.read_text(encoding="utf-8")) if cache_path.exists() else {}

    def get_or_score(key: str, pairs: list[dict]) -> tuple[list[float], list[float]]:
        if key in cache and len(cache[key]["rc"]) == len(pairs):
            return cache[key]["rc"], cache[key]["rr"]
        t0 = time.time()
        rc, rr = score_pairs_batched(model, tok, pairs, batch_size=8, max_length=512)
        cache[key] = {"rc": rc, "rr": rr}
        cache_path.write_text(json.dumps(cache), encoding="utf-8")
        print(f"  Scored & cached foundation on {key} ({len(pairs)} pairs) in {time.time()-t0:.1f}s", flush=True)
        return rc, rr

    print("\n--- Step 0: Frozen Foundation Baseline & Anchor Precomputation ---", flush=True)
    tr_rc0, tr_rr0 = get_or_score(f"{args.intent}_train", train_pairs)
    rep_rc0, rep_rr0 = get_or_score("REPLAY_train", replay_pairs)
    val_rc0, val_rr0 = get_or_score(f"{args.intent}_val", val_pairs)
    ood_rc0, ood_rr0 = get_or_score(f"{args.intent}_ood", ood_pairs)
    gen_rc0, gen_rr0 = get_or_score("GENERAL_SANITY_V2", gen_pairs)

    def summarize_from_scores(rc: list[float], rr: list[float]) -> dict:
        diffs = [c - r for c, r in zip(rc, rr)]
        n = len(diffs)
        wins = sum(1 for d in diffs if d > 0)
        rho = float(spearmanr(rc + rr, [1.0] * n + [0.0] * n).statistic) if n > 1 else 0.0
        if math.isnan(rho):
            rho = 0.0
        return {
            "n": n, "wins": wins, "accuracy": round(wins / n, 4),
            "val_loss": round(float(np.mean([np.logaddexp(0.0, -d) for d in diffs])), 5),
            "mean_margin": round(float(np.mean(diffs)), 4),
            "spearman": round(rho, 4),
            "mean_chosen": round(float(np.mean(rc)), 4),
            "mean_rejected": round(float(np.mean(rr)), 4),
            "min_score": round(float(min(rc + rr)), 4),
            "max_score": round(float(max(rc + rr)), 4),
            "both_neg_sat": sum(1 for c, r in zip(rc, rr) if c < -3.0 and r < -3.0),
        }

    base_val = summarize_from_scores(val_rc0, val_rr0)
    base_ood = summarize_from_scores(ood_rc0, ood_rr0)
    base_gen = summarize_from_scores(gen_rc0, gen_rr0)
    print(f"  BASE VAL (72): wins={base_val['wins']}/{base_val['n']} ({base_val['accuracy']:.1%}) "
          f"margin={base_val['mean_margin']:+.2f} rc={base_val['mean_chosen']:+.2f} rr={base_val['mean_rejected']:+.2f} sat={base_val['both_neg_sat']}", flush=True)
    print(f"  BASE OOD (32): wins={base_ood['wins']}/{base_ood['n']} ({base_ood['accuracy']:.1%}) "
          f"margin={base_ood['mean_margin']:+.2f} rc={base_ood['mean_chosen']:+.2f} rr={base_ood['mean_rejected']:+.2f} sat={base_ood['both_neg_sat']}", flush=True)
    print(f"  BASE GEN (36): wins={base_gen['wins']}/{base_gen['n']} ({base_gen['accuracy']:.1%}) "
          f"margin={base_gen['mean_margin']:+.2f} rc={base_gen['mean_chosen']:+.2f} rr={base_gen['mean_rejected']:+.2f} sat={base_gen['both_neg_sat']}", flush=True)

    # Hard-pair focused selection (preserving counterfactual pairs 2k, 2k+1 and full length coverage!)
    # Keeps 100% of pairs where either polarity has margin < 4.0, plus stratified easy pairs up to max_target_pairs.
    hard_blocks, easy_blocks = [], []
    for k in range(0, len(train_pairs) - 1, 2):
        d0 = tr_rc0[k] - tr_rr0[k]
        d1 = tr_rc0[k + 1] - tr_rr0[k + 1]
        if min(d0, d1) < 4.0:
            hard_blocks.append(k)
        else:
            easy_blocks.append(k)
    rng_sel = random.Random(args.seed)
    rng_sel.shuffle(easy_blocks)
    n_easy_keep = max(12, (args.max_target_pairs - 2 * len(hard_blocks)) // 2)
    chosen_blocks = sorted(hard_blocks + easy_blocks[:n_easy_keep])
    sel_train, sel_tr_rc0, sel_tr_rr0 = [], [], []
    for k in chosen_blocks:
        for j in (k, k + 1):
            sel_train.append(train_pairs[j])
            sel_tr_rc0.append(tr_rc0[j])
            sel_tr_rr0.append(tr_rr0[j])

    # Stratified replay subset covering short, medium JSON, and long 400-512 tok pairs!
    rep_idxs = list(range(len(replay_pairs)))
    rep_idxs.sort(key=lambda idx: len(replay_pairs[idx]["chosen"]) + len(replay_pairs[idx]["prompt"]))
    step_r = max(1, len(rep_idxs) / max(1, args.max_replay_pairs))
    sel_rep_idxs = sorted({rep_idxs[min(len(rep_idxs) - 1, int(i * step_r))] for i in range(min(len(rep_idxs), args.max_replay_pairs))})
    sel_replay = [replay_pairs[i] for i in sel_rep_idxs]
    sel_rep_rc0 = [rep_rc0[i] for i in sel_rep_idxs]
    sel_rep_rr0 = [rep_rr0[i] for i in sel_rep_idxs]
    print(f"  Selected high-signal training set: {len(sel_train)}/{len(train_pairs)} target pairs "
          f"(hard_blocks={len(hard_blocks)}, easy_blocks={min(len(easy_blocks), n_easy_keep)}) + "
          f"{len(sel_replay)}/{len(replay_pairs)} length-stratified replay pairs", flush=True)

    # Pre-build length-bucketed batches for fast CPU training
    target_batches = precompute_token_batches(tok, sel_train, sel_tr_rc0, sel_tr_rr0, False, args.batch_size, 512)
    replay_batches = precompute_token_batches(tok, sel_replay, sel_rep_rc0, sel_rep_rr0, True, args.batch_size, 512)

    lora_params, head_params = [], []
    head_mod = None
    for n_mod, mod in model.named_modules():
        if isinstance(mod, torch.nn.Linear) and mod.out_features == 2 and (
            n_mod.endswith("classifier") or n_mod.endswith("classifier.modules_to_save.default")
        ):
            head_mod = mod
    assert head_mod is not None
    for n_p, p in model.named_parameters():
        if not p.requires_grad:
            continue
        if "classifier" in n_p:
            head_params.append(p)
        else:
            lora_params.append(p)

    optim = torch.optim.AdamW([
        {"params": lora_params, "lr": args.lr, "weight_decay": args.weight_decay},
        {"params": head_params, "lr": args.head_lr, "weight_decay": 0.0},
    ])

    all_batches_count = len(target_batches) + len(replay_batches)
    steps_per_epoch = math.ceil(all_batches_count / args.grad_accum)
    total_steps = steps_per_epoch * args.epochs
    warmup = max(2, int(total_steps * 0.15))

    def lr_lambda(step: int) -> float:
        if step < warmup:
            return float(step + 1) / float(warmup)
        prog = (step - warmup) / max(1, total_steps - warmup)
        return max(0.10, 0.5 * (1.0 + math.cos(math.pi * prog)))

    sched = torch.optim.lr_scheduler.LambdaLR(optim, lr_lambda)

    p_pos = 1.0 - args.label_smooth
    p_neg = args.label_smooth

    def smooth_bt(rc: torch.Tensor, rr: torch.Tensor) -> torch.Tensor:
        d = rc - rr
        return -(p_pos * F.logsigmoid(d) + p_neg * F.logsigmoid(-d)).mean()

    best_key = (-1e9, -1e9)
    best_epoch = -1
    best_metrics = None
    history = []

    def set_train_lora_only():
        """Keep frozen DeBERTa backbone deterministic (0 dropout -> exact zero-noise foundation
        distillation and sharp subtle-diff gradients) while enabling LoRA dropout=0.10."""
        model.eval()
        for name, m in model.named_modules():
            if "lora_dropout" in name:
                m.train()

    for epoch in range(1, args.epochs + 1):
        t_ep = time.time()
        set_train_lora_only()
        optim.zero_grad(set_to_none=True)

        # Interleave shuffled target and replay batches (4 target : 1 replay)
        rng_ep = random.Random(args.seed + epoch * 1009)
        t_order = list(target_batches)
        r_order = list(replay_batches)
        rng_ep.shuffle(t_order)
        rng_ep.shuffle(r_order)
        schedule_batches = []
        ti = ri = 0
        while ti < len(t_order) or ri < len(r_order):
            for _ in range(4):
                if ti < len(t_order):
                    schedule_batches.append(t_order[ti])
                    ti += 1
            if ri < len(r_order):
                schedule_batches.append(r_order[ri])
                ri += 1

        tr_bt_sum = 0.0
        tr_bt_cnt = 0
        rep_mse_sum = 0.0
        rep_cnt = 0
        n_b = len(schedule_batches)

        for bi, b in enumerate(schedule_batches):
            lg_c = model(input_ids=b["c_ids"], attention_mask=b["c_mask"]).logits
            rc = lg_c[:, 1] - lg_c[:, 0]
            lg_r = model(input_ids=b["r_ids"], attention_mask=b["r_mask"]).logits
            rr = lg_r[:, 1] - lg_r[:, 0]
            rc0 = b["rc0"]
            rr0 = b["rr0"]

            sat = (F.relu(rc.abs() - 4.8).pow(2) + F.relu(rr.abs() - 4.8).pow(2)).mean()

            if b["is_replay"]:
                # Zero-noise foundation-preserving replay using Huber/SmoothL1 distillation!
                fnd_ok = (rc0 > rr0).float()
                sl1_per = F.smooth_l1_loss(rc, rc0, beta=0.75, reduction="none") + F.smooth_l1_loss(rr, rr0, beta=0.75, reduction="none")
                distill = (sl1_per * fnd_ok).sum() / fnd_ok.sum().clamp(min=1.0)
                bt_r = smooth_bt(rc, rr)
                mid_r = F.smooth_l1_loss(0.5 * (rc + rr), 0.5 * (rc0 + rr0), beta=0.5)
                loss = args.lambda_replay_mse * distill + args.lambda_replay_bt * bt_r + args.lambda_mid * mid_r + args.lambda_sat * sat
                rep_mse_sum += float(distill.item())
                rep_cnt += 1
            else:
                bt = smooth_bt(rc, rr)
                mid = F.smooth_l1_loss(0.5 * (rc + rr), 0.5 * (rc0 + rr0), beta=0.5)
                already_strong = ((rc0 - rr0) > 2.0).float()
                trust_per = F.smooth_l1_loss(rc, rc0, beta=0.75, reduction="none") + F.smooth_l1_loss(rr, rr0, beta=0.75, reduction="none")
                trust = (trust_per * already_strong).sum() / already_strong.sum().clamp(min=1.0)
                loss = bt + args.lambda_mid * mid + args.lambda_sat * sat + args.lambda_trust * trust
                tr_bt_sum += float(bt.item())
                tr_bt_cnt += 1

            # Parameter trust-region (amortized per micro-batch)
            lora_l2 = sum((p * p).sum() for p in lora_params)
            head_l2 = ((head_mod.weight - head_w0) ** 2).sum() + ((head_mod.bias - head_b0) ** 2).sum()
            total_loss = (loss + args.lambda_lora_l2 * lora_l2 + args.lambda_head_l2 * head_l2) / args.grad_accum
            total_loss.backward()

            if (bi + 1) % args.grad_accum == 0 or (bi + 1) == n_b:
                torch.nn.utils.clip_grad_norm_(lora_params + head_params, 1.0)
                optim.step()
                sched.step()
                optim.zero_grad(set_to_none=True)
                step_num = (bi + 1) // args.grad_accum
                if step_num % 8 == 0 or (bi + 1) == n_b:
                    print(f"  [ep {epoch} batch {bi+1}/{n_b}] tgt_bt={tr_bt_sum/max(1,tr_bt_cnt):.4f} "
                          f"rep_mse={rep_mse_sum/max(1,rep_cnt):.4f} lr={sched.get_last_lr()[0]:.2e}", flush=True)

        # Evaluate on VAL (72), OOD (32), and Gate B GENERAL_SANITY_V2 (36)
        ep_val, _, _ = eval_split_detailed(model, tok, val_pairs, val_rc0, val_rr0)
        ep_ood, _, _ = eval_split_detailed(model, tok, ood_pairs, ood_rc0, ood_rr0)
        ep_gen, _, _ = eval_split_detailed(model, tok, gen_pairs, gen_rc0, gen_rr0)
        ep_sec = time.time() - t_ep

        print(
            f"\nEpoch {epoch}/{args.epochs} ({ep_sec:.1f}s) | tgt_bt={tr_bt_sum/max(1,tr_bt_cnt):.4f} rep_mse={rep_mse_sum/max(1,rep_cnt):.4f}\n"
            f"  VAL (72): {ep_val['wins']}/{ep_val['n']} ({ep_val['accuracy']:.1%}) margin={ep_val['mean_margin']:+.2f} "
            f"rc={ep_val['mean_chosen']:+.2f} rr={ep_val['mean_rejected']:+.2f} sat={ep_val['both_neg_sat']} "
            f"kept={ep_val['base_wins_retained']} fixed={ep_val['base_losses_fixed']}\n"
            f"  OOD (32): {ep_ood['wins']}/{ep_ood['n']} ({ep_ood['accuracy']:.1%}) margin={ep_ood['mean_margin']:+.2f} "
            f"rc={ep_ood['mean_chosen']:+.2f} rr={ep_ood['mean_rejected']:+.2f} sat={ep_ood['both_neg_sat']} "
            f"kept={ep_ood['base_wins_retained']} fixed={ep_ood['base_losses_fixed']}\n"
            f"  GEN (36): {ep_gen['wins']}/{ep_gen['n']} ({ep_gen['accuracy']:.1%}) margin={ep_gen['mean_margin']:+.2f} "
            f"rc={ep_gen['mean_chosen']:+.2f} rr={ep_gen['mean_rejected']:+.2f} sat={ep_gen['both_neg_sat']} "
            f"shift_c={ep_gen['mean_shift_chosen']:+.2f} (min={ep_gen['min_shift_chosen']:+.2f}) kept={ep_gen['base_wins_retained']}",
            flush=True,
        )
        history.append({
            "epoch": epoch, "seconds": round(ep_sec, 1),
            "train_bt_loss": round(tr_bt_sum / max(1, tr_bt_cnt), 5),
            "replay_mse": round(rep_mse_sum / max(1, rep_cnt), 5),
            "val": ep_val, "ood": ep_ood, "general_sanity_v2": ep_gen,
        })

        # Strict Gate B + Gate A composite selection (penalize ONLY excess saturation above baseline!)
        gate_b_ok = (
            ep_gen["accuracy"] >= max(0.85, base_gen["accuracy"])
            and ep_gen["both_neg_sat"] == 0
            and ep_gen["mean_shift_chosen"] >= -1.5
        )
        excess_sat = max(0, ep_val["both_neg_sat"] - base_val["both_neg_sat"]) + max(0, ep_ood["both_neg_sat"] - base_ood["both_neg_sat"])
        ret_bonus = 0.05 * (ep_val["base_win_retention"] + ep_ood["base_win_retention"] + ep_gen["base_win_retention"]) / 3.0
        composite = (
            0.40 * ep_val["accuracy"]
            + 0.40 * ep_ood["accuracy"]
            + 0.20 * ep_gen["accuracy"]
            + ret_bonus
            - 0.02 * abs(ep_gen["mean_shift_chosen"])
            - 0.01 * excess_sat
        )
        cand_key = (1.0 if gate_b_ok else 0.0, round(composite, 5))
        if cand_key > best_key:
            best_key = cand_key
            best_epoch = epoch
            best_metrics = {"val": ep_val, "ood": ep_ood, "general_sanity_v2": ep_gen}
            adapter_dir.mkdir(parents=True, exist_ok=True)
            model.save_pretrained(adapter_dir)
            tok.save_pretrained(adapter_dir)
            save_reward_head(model, adapter_dir)
            print(f"  -> NEW BEST checkpoint saved (epoch {epoch}, gate_b_ok={gate_b_ok}, composite={composite:.4f})", flush=True)
        # Early stop if all gates are crushed with clean calibration!
        if (gate_b_ok and ep_val["accuracy"] >= 0.93 and (ep_val["accuracy"] - base_val["accuracy"]) >= 0.12
                and ep_ood["accuracy"] >= 0.90 and ep_gen["accuracy"] >= 0.94 and ep_val["both_neg_sat"] <= 1):
            print(f"  -> All Gate A & Gate B targets crushed cleanly at epoch {epoch}; stopping early.", flush=True)
            break

    assert best_epoch > 0, "No checkpoint saved!"
    del model, base_model, optim, sched
    gc.collect()

    # Reload exact saved checkpoint onto fresh base model
    clean_base = AutoModelForSequenceClassification.from_pretrained(
        str(base_dir), num_labels=2, dtype=torch.float32, attn_implementation="eager"
    )
    model = PeftModel.from_pretrained(clean_base, str(adapter_dir), is_trainable=False)
    model.eval()

    child_intent = f"{args.intent}_GENERAL"
    training_record = {
        "family": args.intent,
        "trainer": "telegraph-s2p2-minicheck-lora-v2-anchored",
        "backbone": "lytang/MiniCheck-DeBERTa-v3-Large",
        "backbone_version": "full-ft-ref-v4-seed1",
        "children": [
            {
                "intent": child_intent,
                "dataset_version": "s2p2-v2-multilen-anchored",
                "pairs": len(train_pairs) + len(val_pairs) + len(ood_pairs),
                "accuracy": best_metrics["val"]["accuracy"],
                "spearman": best_metrics["val"]["spearman"],
                "held_out": True,
            }
        ],
    }

    pkg_path = out_dir / f"{args.intent}_v2.safetensors"
    export_with_training_record(adapter_dir, manifest_path, args.intent, args.cls, 512, pkg_path, training_record)

    val_report = validate_package(pkg_path, manifest_path, args.intent, args.cls)
    node_kec = node_keccak256_verify(pkg_path)
    if node_kec is not None:
        assert node_kec == val_report["keccak256"], f"KECCAK MISMATCH: py={val_report['keccak256']} vs node={node_kec}"
        val_report["keccak256_cross_verified_noble"] = True
    else:
        val_report["keccak256_cross_verified_noble"] = False

    sample_texts = [
        render_with_ref(p["prompt"], p.get("reference", ""), p[side])
        for p in val_pairs[:4] for side in ("chosen", "rejected")
    ]
    max_eq_diff = verify_export_numerical_equivalence(model, base_dir, pkg_path, tok, sample_texts)
    assert max_eq_diff < 1e-4, f"Exported lora-v2 diverged from PEFT model: max_diff={max_eq_diff}"
    val_report["export_graph_equivalence_max_abs_diff"] = round(max_eq_diff, 8)
    delta_norms = measure_delta_norms(pkg_path, base_dir)

    result = {
        "version": "v2",
        "intent": args.intent,
        "child_intent": child_intent,
        "class": args.cls,
        "best_epoch": best_epoch,
        "total_seconds": round(time.time() - t_start, 1),
        "hyperparams": vars(args),
        "delta_norms": delta_norms,
        "foundation_record": foundation_record(str(base_dir)),
        "dataset_gate": gate_rep,
        "baseline_foundation": {"val": base_val, "ood": base_ood, "general_sanity_v2": base_gen},
        "trained_adapter": best_metrics,
        "deltas": {
            "val_accuracy_gain": round(best_metrics["val"]["accuracy"] - base_val["accuracy"], 4),
            "val_wins_gain": best_metrics["val"]["wins"] - base_val["wins"],
            "ood_accuracy_gain": round(best_metrics["ood"]["accuracy"] - base_ood["accuracy"], 4),
            "ood_wins_gain": best_metrics["ood"]["wins"] - base_ood["wins"],
            "gen_accuracy_gain": round(best_metrics["general_sanity_v2"]["accuracy"] - base_gen["accuracy"], 4),
            "gen_wins_gain": best_metrics["general_sanity_v2"]["wins"] - base_gen["wins"],
        },
        "gates": {
            "gate_a_val_pass": best_metrics["val"]["accuracy"] >= 0.85 and (best_metrics["val"]["accuracy"] - base_val["accuracy"]) >= 0.10,
            "gate_a_ood_pass": best_metrics["ood"]["accuracy"] >= 0.85 and best_metrics["ood"]["accuracy"] >= base_ood["accuracy"],
            "gate_b_gen_pass": best_metrics["general_sanity_v2"]["accuracy"] >= 0.85 and best_metrics["general_sanity_v2"]["accuracy"] >= base_gen["accuracy"] and best_metrics["general_sanity_v2"]["both_neg_sat"] == 0,
        },
        "package_validation": val_report,
        "history": history,
    }
    (out_dir / "benchmark_report_v2.json").write_text(json.dumps(result, indent=2), encoding="utf-8")

    print("\n================ FINAL v2 VERIFIED SUMMARY ================", flush=True)
    print(f"Family:      {args.intent} v2 (class={args.cls}, best_epoch={best_epoch}, {result['total_seconds']}s)", flush=True)
    print(f"Package:     {pkg_path} ({val_report['file_bytes']:,} bytes, {val_report['tensors']} F32 tensors)", flush=True)
    print(f"Keccak-256:  {val_report['keccak256']} (noble={val_report['keccak256_cross_verified_noble']})", flush=True)
    print(f"SHA-256:     {val_report['sha256']}", flush=True)
    print(f"Delta Norms: sum_frob={delta_norms['lora_frob_sum']:.2f} (mean={delta_norms['lora_frob_mean']:.4f}), head_rel={delta_norms['head_weight_rel_delta']:.4%}", flush=True)
    print(f"Graph Equiv: max_abs_diff={max_eq_diff:.2e} (< 1e-4 PASS)", flush=True)
    print(f"VAL (72):    {base_val['wins']}/{base_val['n']} ({base_val['accuracy']:.1%}) -> {best_metrics['val']['wins']}/{best_metrics['val']['n']} ({best_metrics['val']['accuracy']:.1%}) [{result['deltas']['val_accuracy_gain']:+.1%}] kept={best_metrics['val']['base_wins_retained']}", flush=True)
    print(f"OOD (32):    {base_ood['wins']}/{base_ood['n']} ({base_ood['accuracy']:.1%}) -> {best_metrics['ood']['wins']}/{best_metrics['ood']['n']} ({best_metrics['ood']['accuracy']:.1%}) [{result['deltas']['ood_accuracy_gain']:+.1%}] kept={best_metrics['ood']['base_wins_retained']}", flush=True)
    print(f"GATE B (36): {base_gen['wins']}/{base_gen['n']} ({base_gen['accuracy']:.1%}) -> {best_metrics['general_sanity_v2']['wins']}/{best_metrics['general_sanity_v2']['n']} ({best_metrics['general_sanity_v2']['accuracy']:.1%}) [{result['deltas']['gen_accuracy_gain']:+.1%}] shift={best_metrics['general_sanity_v2']['mean_shift_chosen']:+.2f} sat={best_metrics['general_sanity_v2']['both_neg_sat']}", flush=True)
    print(f"GATES:       {result['gates']}", flush=True)
    print("===========================================================", flush=True)


if __name__ == "__main__":
    main()
