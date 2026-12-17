#!/usr/bin/env python3
"""Stage all 3 verified v2 lora-v2 evaluator adapters, datasets_v2, benchmark_report_v2.json,
and reproducible v2 scripts into publish-repo/evaluator-adapters/ WHILE PRESERVING ALL v1
.safetensors FILES INTACT (zero 404s on historical hashes!), and update manifest.json & README.md."""

from __future__ import annotations

import json
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

WS = Path(__file__).resolve().parents[1]
PUB = WS / "publish-repo" / "evaluator-adapters"
MANIFEST_FND = WS / "foundation" / "foundation.json"
sys.path.insert(0, str(WS / "scripts"))
from validate_lora_v2 import validate_package  # noqa: E402

REPO_OWNER = "webinstudio-plugins"
REPO_NAME = "telegraph-season2-part2-miners"
BRANCH = "main"

META = {
    "DOCUMENT_AUTHENTICITY": {
        "mission": "Mission #16 — Business & Commerce (Outcome 04: Purchase & Invoice Reconciliation)",
        "live_miners_at_build": 19,
        "live_active_adapters_at_build": 0,
        "live_eligible_evalpool_pairs": 207,
        "live_evalpool_submitters": 4,
        "live_foundation_win_rate": 0.6786,
        "live_foundation_tally": "19/28",
    },
    "B2B_IDENTITY_ENRICHMENT": {
        "mission": "Mission #16 — Business & Commerce (Outcome 01: Supplier Due Diligence)",
        "live_miners_at_build": 17,
        "live_active_adapters_at_build": 0,
        "live_eligible_evalpool_pairs": 377,
        "live_evalpool_submitters": 5,
        "live_foundation_win_rate": 0.7143,
        "live_foundation_tally": "15/21",
    },
    "CODE_PATCH_VERIFY": {
        "mission": "Mission #18 — Science & Engineering (Outcome 04: Dataset & Engineering Verification)",
        "live_miners_at_build": 26,
        "live_active_adapters_at_build": 0,
        "live_eligible_evalpool_pairs": 450,
        "live_evalpool_submitters": 5,
        "live_foundation_win_rate": 0.7600,
        "live_foundation_tally": "19/25",
    },
}


def main() -> None:
    PUB.mkdir(parents=True, exist_ok=True)
    (PUB / "scripts").mkdir(parents=True, exist_ok=True)
    (PUB / "datasets_v2" / "GENERAL_SANITY_V2").mkdir(parents=True, exist_ok=True)

    # Copy v2 reproducible scripts alongside v1 scripts (never delete v1!)
    for sname in [
        "build_datasets_v2.py",
        "train_and_export_adapter_v2.py",
        "stage_and_build_manifest_v2.py",
        "validate_lora_v2.py",
    ]:
        shutil.copy2(WS / "scripts" / sname, PUB / "scripts" / sname)

    shutil.copy2(WS / "datasets_v2" / "GENERAL_SANITY_V2" / "val.jsonl",
                 PUB / "datasets_v2" / "GENERAL_SANITY_V2" / "val.jsonl")

    adapters_v2 = []
    adapters_v1_archived = []

    for fam, info in META.items():
        fam_dst = PUB / fam
        fam_dst.mkdir(parents=True, exist_ok=True)

        # Ensure v1 .safetensors stays intact
        v1_pkg = fam_dst / f"{fam}.safetensors"
        assert v1_pkg.is_file(), f"Expected original v1 file to remain intact: {v1_pkg}"
        v1_val = validate_package(v1_pkg, MANIFEST_FND, fam, "judgment")
        adapters_v1_archived.append({
            "family": fam,
            "filename": f"{fam}.safetensors",
            "keccak256": v1_val["keccak256"],
            "sha256": v1_val["sha256"],
            "file_bytes": v1_val["file_bytes"],
            "status": "superseded_by_v2",
        })

        # Stage v2 package, report, and datasets_v2
        pkg_src = WS / "runs_v2" / fam / f"{fam}_v2.safetensors"
        rep_src = WS / "runs_v2" / fam / "benchmark_report_v2.json"
        pkg_dst = fam_dst / f"{fam}_v2.safetensors"
        shutil.copy2(pkg_src, pkg_dst)
        shutil.copy2(rep_src, fam_dst / "benchmark_report_v2.json")
        for ds_file in ("train.jsonl", "val.jsonl", "ood_test.jsonl"):
            shutil.copy2(WS / "datasets_v2" / fam / ds_file, fam_dst / f"{ds_file.replace('.jsonl', '_v2.jsonl')}")

        # Re-validate staged v2 file
        v = validate_package(pkg_dst, MANIFEST_FND, fam, "judgment")
        rep = json.loads(rep_src.read_text(encoding="utf-8"))
        assert v["keccak256"] == rep["package_validation"]["keccak256"]
        assert v["sha256"] == rep["package_validation"]["sha256"]

        raw_url = f"https://raw.githubusercontent.com/{REPO_OWNER}/{REPO_NAME}/{BRANCH}/evaluator-adapters/{fam}/{fam}_v2.safetensors"
        blob_url = f"https://github.com/{REPO_OWNER}/{REPO_NAME}/blob/{BRANCH}/evaluator-adapters/{fam}/{fam}_v2.safetensors"
        report_url = f"https://github.com/{REPO_OWNER}/{REPO_NAME}/blob/{BRANCH}/evaluator-adapters/{fam}/benchmark_report_v2.json"

        adapters_v2.append({
            "version": "v2",
            "family": fam,
            "register_on": fam,
            "child_intent": f"{fam}_GENERAL",
            "class": "judgment",
            "mission": info["mission"],
            "live_network_context": {
                "active_adapters_at_build": info["live_active_adapters_at_build"],
                "miners_at_build": info["live_miners_at_build"],
                "eligible_evalpool_pairs": info["live_eligible_evalpool_pairs"],
                "evalpool_submitters": info["live_evalpool_submitters"],
                "live_foundation_win_rate": info["live_foundation_win_rate"],
                "live_foundation_tally": info["live_foundation_tally"],
            },
            "artifact": {
                "filename": f"{fam}_v2.safetensors",
                "file_bytes": v["file_bytes"],
                "abi": v["abi"],
                "format_version": v["format_version"],
                "rank": v["rank"],
                "alpha": v["alpha"],
                "target_modules": v["target_modules"],
                "max_tokens": v["max_tokens"],
                "tensors": v["tensors"],
                "dtype": "F32",
                "keccak256": v["keccak256"],
                "keccak256_cross_verified_noble": rep["package_validation"]["keccak256_cross_verified_noble"],
                "sha256": v["sha256"],
                "stage1_valid": v["stage1_valid"],
                "export_graph_equivalence_max_abs_diff": rep["package_validation"]["export_graph_equivalence_max_abs_diff"],
                "delta_norms": rep["delta_norms"],
                "raw_url": raw_url,
                "github_blob_url": blob_url,
                "benchmark_report_url": report_url,
            },
            "dataset_gate": rep["dataset_gate"]["metrics"],
            "gates": rep["gates"],
            "benchmarks": {
                "held_out_val_72": {
                    "foundation_baseline": rep["baseline_foundation"]["val"],
                    "trained_adapter": rep["trained_adapter"]["val"],
                    "wins_gain": rep["deltas"]["val_wins_gain"],
                    "accuracy_gain": rep["deltas"]["val_accuracy_gain"],
                },
                "realistic_ood_32": {
                    "foundation_baseline": rep["baseline_foundation"]["ood"],
                    "trained_adapter": rep["trained_adapter"]["ood"],
                    "wins_gain": rep["deltas"]["ood_wins_gain"],
                    "accuracy_gain": rep["deltas"]["ood_accuracy_gain"],
                },
                "general_sanity_v2_36": {
                    "foundation_baseline": rep["baseline_foundation"]["general_sanity_v2"],
                    "trained_adapter": rep["trained_adapter"]["general_sanity_v2"],
                    "wins_gain": rep["deltas"]["gen_wins_gain"],
                    "accuracy_gain": rep["deltas"]["gen_accuracy_gain"],
                },
            },
            "best_epoch": rep["best_epoch"],
        })

    manifest = {
        "schema_version": 2,
        "generated_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "season": "Telegraph Protocol Season II — Part 2 (Track 2: Evaluator Adapters v2)",
        "repository": f"https://github.com/{REPO_OWNER}/{REPO_NAME}",
        "foundation": {
            "release": "minicheck-deberta-v3-large-512-with-ref-v1-with-training-base",
            "upstream_model": "lytang/MiniCheck-DeBERTa-v3-Large",
            "upstream_revision": "2f2d01a54fa022a7ffadb76260e1ea8bc88c82bb",
            "foundation_revision": "full-ft-ref-v4-seed1",
            "foundation_version": "minicheck-deberta-v3-large",
            "foundation_hash": "ec915083f2861de46875bfafee1a9c93070d81d71a91cb22689a4adb4705b726",
            "tokenizer_hash": "8bfb874b90f3b3ea9481289bf351eef77462f0935f526ea107f53789708cc5d4",
            "engine_hash": "7927d9c857e575ac21b3f2a7b6d5b2fa0d1af8f2c8dd68ef75078ff56ef9a5e8",
            "training_base_model_sha256": "49bca68b9a2988f5ded2fe43407460d1c0e97b42b902ead7d2b699841b84b891",
            "training_base_config_sha256": "5116f3a0490b00a695ef87f14eb7c33a38ae8970115e5fcdab226c29ebf0512d",
            "max_tokens": 512,
        },
        "v2_improvements": [
            "Official qv LoRA targets (attn.query, attn.value; r=8, alpha=8.0, dropout=0.10) preserving DeBERTa-v3 share_att_key relative positional attention across 0..512 tokens.",
            "Label-smoothed Bradley-Terry loss + foundation midpoint calibration anchor + anti-saturation penalty + 96-pair multi-domain Replay distillation eliminating v1 -3.2..-7.7 downward shift and -6.0 floor saturation.",
            "Multi-length (120-512 tok) multi-format training & evaluation (natural prose, Markdown reports, exact-length JSON with benign metadata, late-position 512-tok diffs).",
            "Verified across Gate A (72-pair Val + 32-pair OOD), Gate B (36-pair General/Adversarial Public Sanity 52-512 tok), and Gate C (Wasmtime v51 bit-exact CheckLoRA).",
        ],
        "on_chain_registration_params": {
            "network": "Ethereum Sepolia (chainId 11155111)",
            "diamond": "0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b",
            "test_usdc": "0xcc194e1a843B658526D0D5C431f670028582Ae17",
            "bond_usdc_per_adapter": "0.10",
            "bond_units_6dec": 100000,
            "function": "registerWasm(bytes32 wasmHash, string wasmUrl, string intent, address feeAddress, string wasmRunnableUrl)",
        },
        "adapters": adapters_v2,
        "archived_v1_adapters": adapters_v1_archived,
    }

    manifest_json = json.dumps(manifest, indent=2) + "\n"
    (PUB / "manifest.json").write_text(manifest_json, encoding="utf-8")
    (WS / "manifest.json").write_text(manifest_json, encoding="utf-8")

    rows_md = []
    for a in adapters_v2:
        bv = a["benchmarks"]["held_out_val_72"]["foundation_baseline"]
        tv = a["benchmarks"]["held_out_val_72"]["trained_adapter"]
        bo = a["benchmarks"]["realistic_ood_32"]["foundation_baseline"]
        to = a["benchmarks"]["realistic_ood_32"]["trained_adapter"]
        bg = a["benchmarks"]["general_sanity_v2_36"]["foundation_baseline"]
        tg = a["benchmarks"]["general_sanity_v2_36"]["trained_adapter"]
        art = a["artifact"]
        rows_md.append(
            f"| `{a['family']}` (v2) | {a['mission'].split('(')[0].strip()} | "
            f"{a['live_network_context']['live_foundation_tally']} ({a['live_network_context']['live_foundation_win_rate']:.1%}) | "
            f"{bv['wins']}/{bv['n']} ({bv['accuracy']:.1%}) → **{tv['wins']}/{tv['n']} ({tv['accuracy']:.1%})** | "
            f"{bo['wins']}/{bo['n']} ({bo['accuracy']:.1%}) → **{to['wins']}/{to['n']} ({to['accuracy']:.1%})** | "
            f"{bg['wins']}/{bg['n']} ({bg['accuracy']:.1%}) → **{tg['wins']}/{tg['n']} ({tg['accuracy']:.1%})** | "
            f"`{art['export_graph_equivalence_max_abs_diff']:.2e}` |"
        )

    art_md = []
    for a in adapters_v2:
        art = a["artifact"]
        dn = art["delta_norms"]
        art_md.append(
            f"### `{a['family']}` v2 (`{a['child_intent']}`)\n"
            f"- **Class / Registered Prefix:** `{a['class']}` on `{a['family']}`\n"
            f"- **Season II Part 2 Alignment:** {a['mission']}\n"
            f"- **Package Size / Layout:** `{art['file_bytes']:,}` bytes · `{art['tensors']}` F32 tensors · `rank={art['rank']}`, `alpha={art['alpha']}`, `targets={art['target_modules']}`, `max_tokens={art['max_tokens']}`\n"
            f"- **Calibration & Drift Discipline:** `sum ||ΔW||_F = {dn['lora_frob_sum']:.2f}` (vs v1 `17.3–26.9`), `head_rel_delta = {dn['head_weight_rel_delta']:.3%}`, `both_neg_sat = {a['benchmarks']['general_sanity_v2_36']['trained_adapter']['both_neg_sat']}`\n"
            f"- **Ethereum Keccak-256 (`wasmHash`):** `{art['keccak256']}` (cross-verified with `@noble/hashes` & Wasmtime v51 `adapterbuild`)\n"
            f"- **SHA-256:** `{art['sha256']}`\n"
            f"- **Raw Download URL (`wasmUrl`):** {art['raw_url']}\n"
            f"- **Benchmark Report:** {art['benchmark_report_url']}\n"
        )

    readme = f"""# Telegraph Season II · Part 2 — Track 2 Evaluator Adapters v2 (`abi: lora-v2`)

Three foundation-anchored, multi-length (`120–512` tokens) **`lora-v2`** Evaluator Adapters trained strictly on Telegraph's released fine-tuned **MiniCheck-DeBERTa-v3-Large** foundation (`full-ft-ref-v4-seed1`, 512-token reference-aware scorer) for high-priority Season II Part 2 `judgment` parent families with `0` active adapters.

## What Changed in v2 (Root-Cause Engineering Fix)

Live Stage-1 validator telemetry showed that v1 (`all4` targets incl. `key_proj`, `lr=3e-4`, unanchored Bradley-Terry on short `<=190` tok templates) shifted unseen multi-field JSON and 512-token inputs down by `-3.2` to `-7.7` logits into DeBERTa's `-6.0` saturation floor. **v2** solves all root causes:
1. **Official `qv` LoRA Targets (`attn.query`, `attn.value`, `r=8`, `alpha=8.0`, `dropout=0.10`)**: leaves `key_proj` untouched so DeBERTa-v3 (`share_att_key=true`) preserves relative positional geometry across `0..512` tokens.
2. **Foundation-Anchored Anti-Saturation Loss**: label-smoothed pairwise Bradley-Terry (`eps=0.06`, natural margin `~2.75`) + midpoint calibration anchor + anti-saturation penalty (`|r| <= 4.8`) + 96-pair multi-domain Replay distillation.
3. **Realistic Multi-Length (`120–512` tok) & Multi-Format Data**: covers natural prose, multi-section Markdown reports (including late-position 512-tok diffs), and exact-length JSON payloads with benign metadata.

## Pinned Foundation Compatibility (100% Exact Match)

| Field | Pinned Value |
|---|---|
| Release | `minicheck-deberta-v3-large-512-with-ref-v1-with-training-base` |
| `foundation_hash` | `ec915083f2861de46875bfafee1a9c93070d81d71a91cb22689a4adb4705b726` |
| `tokenizer_hash` | `8bfb874b90f3b3ea9481289bf351eef77462f0935f526ea107f53789708cc5d4` |
| `engine_hash` | `7927d9c857e575ac21b3f2a7b6d5b2fa0d1af8f2c8dd68ef75078ff56ef9a5e8` |
| Adapter Format / ABI | safetensors · `format_version="2"` · `abi="lora-v2"` · `max_tokens=512` · `F32` |

## Gate A / Gate B / Gate C Verification Results (Foundation vs v2 Adapter)

| Family Prefix | Mission | Live Network Foundation | Gate A: Held-Out VAL (72 pairs, 120–512 tok) | Gate A: Realistic OOD (32 pairs) | Gate B: General/Adversarial Sanity (36 pairs, 52–512 tok) | Export Graph Equiv |
|---|---|---|---|---|---|---|
{chr(10).join(rows_md)}

## Verified v2 Artifacts & Registration Metadata

{chr(10).join(art_md)}

*(Original v1 `.safetensors` files remain preserved at their original paths for historical hash immutability.)*
"""
    (PUB / "README.md").write_text(readme, encoding="utf-8")
    (WS / "README.md").write_text(readme, encoding="utf-8")
    print(f"Staged all 3 v2 adapters (preserving v1 intact), manifest.json, and README.md into {PUB}")


if __name__ == "__main__":
    main()
