#!/usr/bin/env python3
"""Reproducible end-to-end evaluator benchmark directly from exported lora-v2 .safetensors packages.

Loads the official Telegraph MiniCheck foundation (foundation/training-base) wrapped in
lorav2.lora_graph (the exact mathematical graph run inside the validator WASM engine),
evaluates:
  1. Un-adapted foundation (foundation/head.safetensors + zero LoRA)
  2. Exported lora-v2 .safetensors delta package
on the family's held-out val.jsonl (64 unseen pairs), free-form OOD ood_test.jsonl (12 pairs),
and out-of-domain GENERAL_SANITY/val.jsonl (12 pairs), plus runs Stage-1 format validation.

Usage (CPU-only):
    CUDA_VISIBLE_DEVICES=-1 python scripts/reproduce_benchmark.py --intent DOCUMENT_AUTHENTICITY
"""

from __future__ import annotations

import os
os.environ["CUDA_VISIBLE_DEVICES"] = "-1"
os.environ["OMP_NUM_THREADS"] = "16"
os.environ["MKL_NUM_THREADS"] = "16"

import argparse
import json
import math
import sys
import time
from pathlib import Path

import numpy as np
import torch
from safetensors.numpy import load_file
from scipy.stats import spearmanr

torch.set_num_threads(16)

WS = Path(__file__).resolve().parents[1]
KIT = WS / "telegraph-wasm-baseline"
sys.path.insert(0, str(KIT))
sys.path.insert(0, str(KIT / "tools" / "minicheck"))
sys.path.insert(0, str(WS / "scripts"))

import lorav2  # noqa: E402
from float_runtime.train_adapter import (  # noqa: E402
    check_tokenizer,
    load_foundation_tokenizer,
    read_pairs_jsonl,
    render_with_ref,
    verify_training_base,
)
from validate_lora_v2 import validate_package  # noqa: E402
from transformers import AutoModelForSequenceClassification  # noqa: E402


def eval_graph(g, tok, pairs: list[dict], feed: list[np.ndarray], max_length: int = 512) -> dict:
    rc, rr = [], []
    for p in pairs:
        tc = render_with_ref(p["prompt"], p.get("reference", ""), p["chosen"])
        tr = render_with_ref(p["prompt"], p.get("reference", ""), p["rejected"])
        ic = tok(tc, truncation=True, max_length=max_length, add_special_tokens=True)["input_ids"]
        ir = tok(tr, truncation=True, max_length=max_length, add_special_tokens=True)["input_ids"]
        rc.append(lorav2.torch_score(g, ic, feed))
        rr.append(lorav2.torch_score(g, ir, feed))
    diffs = [c - r for c, r in zip(rc, rr)]
    n = len(diffs)
    wins = sum(1 for d in diffs if d > 0)
    acc = wins / n if n else 0.0
    loss = float(np.mean([np.logaddexp(0.0, -d) for d in diffs])) if n else 0.0
    rho = float(spearmanr(rc + rr, [1.0] * n + [0.0] * n).statistic) if n > 1 else 0.0
    if math.isnan(rho):
        rho = 0.0
    return {
        "n": n,
        "wins": wins,
        "accuracy": round(acc, 4),
        "val_loss": round(loss, 5),
        "mean_margin": round(float(np.mean(diffs)), 4),
        "spearman": round(rho, 4),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--intent", required=True)
    ap.add_argument("--package", default=None)
    ap.add_argument("--foundation-dir", default=str(WS / "foundation"))
    args = ap.parse_args()

    fnd_dir = Path(args.foundation_dir)
    base_dir = fnd_dir / "training-base"
    manifest_path = fnd_dir / "foundation.json"
    pkg_path = Path(args.package) if args.package else (WS / "runs" / args.intent / f"{args.intent}.safetensors")

    verify_training_base(base_dir)
    tok = load_foundation_tokenizer(base_dir)
    check_tokenizer(tok)

    stage1 = validate_package(pkg_path, manifest_path, args.intent, "judgment")
    print("Stage-1 Validation:", json.dumps(stage1, indent=2))

    base_model = AutoModelForSequenceClassification.from_pretrained(
        str(base_dir), num_labels=2, dtype=torch.float32, attn_implementation="eager"
    )
    base_model.eval()
    cfg = base_model.config
    g = lorav2.lora_graph(base_model)

    # Foundation baseline feed (head.safetensors + zero LoRA)
    head_tensors = load_file(str(fnd_dir / "head.safetensors"))
    base_feed = lorav2.graph_feed(head_tensors, rank=1, alpha=1.0, cfg=cfg)

    # Exported adapter feed
    pkg_tensors = load_file(str(pkg_path))
    pkg_feed = lorav2.graph_feed(pkg_tensors, rank=stage1["rank"], alpha=stage1["alpha"], cfg=cfg)

    ds_dir = WS / "datasets" / args.intent
    val_pairs = read_pairs_jsonl(ds_dir / "val.jsonl")
    ood_pairs = read_pairs_jsonl(ds_dir / "ood_test.jsonl")
    gen_pairs = read_pairs_jsonl(WS / "datasets" / "GENERAL_SANITY" / "val.jsonl")

    t0 = time.time()
    out = {
        "intent": args.intent,
        "package": str(pkg_path),
        "keccak256": stage1["keccak256"],
        "foundation": {
            "val": eval_graph(g, tok, val_pairs, base_feed),
            "ood": eval_graph(g, tok, ood_pairs, base_feed),
            "general_sanity": eval_graph(g, tok, gen_pairs, base_feed),
        },
        "adapter": {
            "val": eval_graph(g, tok, val_pairs, pkg_feed),
            "ood": eval_graph(g, tok, ood_pairs, pkg_feed),
            "general_sanity": eval_graph(g, tok, gen_pairs, pkg_feed),
        },
        "elapsed_seconds": round(time.time() - t0, 1),
    }
    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
