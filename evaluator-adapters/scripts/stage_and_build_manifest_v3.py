#!/usr/bin/env python3
"""Stage all 3 verified v3 lora-v2 evaluator adapters (VULNERABILITY_TRIAGE, ROUTE_ETA,
CODE_PATCH_VERIFY), datasets_v3, benchmark_report_v3.json, runner_verification_v3.json,
and reproducible v3 scripts into publish-repo/evaluator-adapters/ WHILE PRESERVING ALL
v1 & v2 .safetensors FILES INTACT (zero 404s on historical hashes!), and write
manifest_v3.json + updated README.md."""

from __future__ import annotations

import json
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

WS = Path(r"c:\Users\user\Desktop\work\수익실행_202612\telegraph-season2-part2\evaluator-adapters")
PUB = WS / "publish-repo" / "evaluator-adapters"
MANIFEST_FND = WS / "foundation" / "foundation.json"
sys.path.insert(0, str(WS / "scripts"))
from validate_lora_v2 import validate_package  # noqa: E402

REPO_OWNER = "webinstudio-plugins"
REPO_NAME = "telegraph-season2-part2-miners"
BRANCH = "main"

META = {
    "VULNERABILITY_TRIAGE": {
        "mission": "Cybersecurity & Incident Response — Vulnerability Prioritization",
        "live_miners_at_build": 44,
        "live_active_champion_id": 1439,
        "live_active_champion_win_rate": 0.6667,
        "live_active_champion_tally": "18/27",
        "live_eligible_evalpool_pairs": 1262,
        "live_evalpool_submitters": 14,
        "live_foundation_win_rate": 0.4074,
        "live_foundation_tally": "11/27",
    },
    "ROUTE_ETA": {
        "mission": "Logistics & Navigation — Live Route & ETA Verification",
        "live_miners_at_build": 21,
        "live_active_champion_id": 1102,
        "live_active_champion_win_rate": 0.6552,
        "live_active_champion_tally": "19/29",
        "live_eligible_evalpool_pairs": 360,
        "live_evalpool_submitters": 3,
        "live_foundation_win_rate": 0.4828,
        "live_foundation_tally": "14/29",
    },
    "CODE_PATCH_VERIFY": {
        "mission": "Mission #18 — Science & Engineering (Code Patch Verification, ZERO Champion)",
        "live_miners_at_build": 27,
        "live_active_champion_id": None,
        "live_active_champion_win_rate": None,
        "live_active_champion_tally": "0 champions (best challenger #1537: 18/26 = 69.2%)",
        "live_eligible_evalpool_pairs": 450,
        "live_evalpool_submitters": 5,
        "live_foundation_win_rate": 0.6538,
        "live_foundation_tally": "17/26",
    },
}


def main() -> None:
    PUB.mkdir(parents=True, exist_ok=True)
    (PUB / "scripts").mkdir(parents=True, exist_ok=True)
    (PUB / "datasets_v3" / "GENERAL_SANITY_V3").mkdir(parents=True, exist_ok=True)

    for sname in [
        "build_datasets_v3.py",
        "train_and_export_adapter_v3.py",
        "verify_v3_runner.py",
        "stage_and_build_manifest_v3.py",
        "push_v3_to_hf.py",
        "validate_lora_v2.py",
    ]:
        src = WS / "scripts" / sname
        if src.is_file():
            shutil.copy2(src, PUB / "scripts" / sname)

    shutil.copy2(
        WS / "datasets_v3" / "GENERAL_SANITY_V3" / "val.jsonl",
        PUB / "datasets_v3" / "GENERAL_SANITY_V3" / "val.jsonl",
    )

    runner_ver_src = WS / "runs_v3" / "runner_verification_v3.json"
    runner_ver = json.loads(runner_ver_src.read_text(encoding="utf-8")) if runner_ver_src.is_file() else {}
    if runner_ver_src.is_file():
        shutil.copy2(runner_ver_src, PUB / "runner_verification_v3.json")

    adapters_v3 = []
    for fam, info in META.items():
        fam_dst = PUB / fam
        fam_dst.mkdir(parents=True, exist_ok=True)

        pkg_src = WS / "runs_v3" / fam / f"{fam}_v3.safetensors"
        rep_src = WS / "runs_v3" / fam / "benchmark_report_v3.json"
        pkg_dst = fam_dst / f"{fam}_v3.safetensors"
        shutil.copy2(pkg_src, pkg_dst)
        shutil.copy2(rep_src, fam_dst / "benchmark_report_v3.json")
        for ds_file in ("train.jsonl", "val.jsonl", "ood_test.jsonl"):
            shutil.copy2(
                WS / "datasets_v3" / fam / ds_file,
                fam_dst / ds_file.replace(".jsonl", "_v3.jsonl"),
            )

        v = validate_package(pkg_dst, MANIFEST_FND, fam, "judgment")
        rep = json.loads(rep_src.read_text(encoding="utf-8"))
        assert v["keccak256"] == rep["package_validation"]["keccak256"], f"{fam} keccak mismatch after copy"
        assert v["sha256"] == rep["package_validation"]["sha256"], f"{fam} sha256 mismatch after copy"

        raw_url = f"https://raw.githubusercontent.com/{REPO_OWNER}/{REPO_NAME}/{BRANCH}/evaluator-adapters/{fam}/{fam}_v3.safetensors"
        blob_url = f"https://github.com/{REPO_OWNER}/{REPO_NAME}/blob/{BRANCH}/evaluator-adapters/{fam}/{fam}_v3.safetensors"
        report_url = f"https://github.com/{REPO_OWNER}/{REPO_NAME}/blob/{BRANCH}/evaluator-adapters/{fam}/benchmark_report_v3.json"

        route_perf = runner_ver.get("routes", {}).get(fam, {})
        adapters_v3.append({
            "version": "v3",
            "family": fam,
            "register_on": fam,
            "child_intent": f"{fam}_GENERAL",
            "class": "judgment",
            "mission": info["mission"],
            "live_network_context": {
                "miners_at_build": info["live_miners_at_build"],
                "active_champion_id": info["live_active_champion_id"],
                "active_champion_win_rate": info["live_active_champion_win_rate"],
                "active_champion_tally": info["live_active_champion_tally"],
                "eligible_evalpool_pairs": info["live_eligible_evalpool_pairs"],
                "evalpool_submitters": info["live_evalpool_submitters"],
                "live_foundation_win_rate": info["live_foundation_win_rate"],
                "live_foundation_tally": info["live_foundation_tally"],
            },
            "artifact": {
                "filename": f"{fam}_v3.safetensors",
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
            "benchmarks_fp32": {
                "val_120": {
                    "foundation": rep["baseline_foundation"]["val"],
                    "v3": rep["trained_adapter_fp32"]["val"],
                    "accuracy_gain": rep["deltas"]["val_accuracy_gain"],
                },
                "ood_120": {
                    "foundation": rep["baseline_foundation"]["ood"],
                    "v3": rep["trained_adapter_fp32"]["ood"],
                    "accuracy_gain": rep["deltas"]["ood_accuracy_gain"],
                },
                "external_stress": {
                    "name": rep["baseline_foundation"]["ext_name"],
                    "foundation": rep["baseline_foundation"]["ext"],
                    "v3": rep["trained_adapter_fp32"]["ext"],
                    "accuracy_gain": rep["deltas"]["ext_accuracy_gain"],
                },
                "gate_b_general_120": {
                    "foundation": rep["baseline_foundation"]["gen"],
                    "v3": rep["trained_adapter_fp32"]["gen"],
                    "accuracy_gain": rep["deltas"]["gen_accuracy_gain"],
                },
            },
            "stage1_runner_verification": route_perf,
        })

    manifest_v3 = {
        "schema_version": "telegraph-s2p2-track2-evaluator-adapters-v3",
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "foundation": {
            "model": "lytang/MiniCheck-DeBERTa-v3-Large",
            "version": "minicheck-deberta-v3-large",
            "foundation_hash": "ec915083f2861de46875bfafee1a9c93070d81d71a91cb22689a4adb4705b726",
            "tokenizer_hash": "8bfb874b90f3b3ea9481289bf351eef77462f0935f526ea107f53789708cc5d4",
            "engine_hash": "7927d9c857e575ac21b3f2a7b6d5b2fa0d1af8f2c8dd68ef75078ff56ef9a5e8",
            "max_tokens": 512,
            "abi": "lora-v2",
            "format_version": "2",
        },
        "adapters_v3": adapters_v3,
        "runner_stress_30x512": runner_ver.get("stress_30x512", {}),
    }

    (WS / "manifest_v3.json").write_text(json.dumps(manifest_v3, indent=2), encoding="utf-8")
    (PUB / "manifest_v3.json").write_text(json.dumps(manifest_v3, indent=2), encoding="utf-8")
    print(f"Staged all 3 v3 adapters + manifest_v3.json -> {PUB}", flush=True)


if __name__ == "__main__":
    main()
