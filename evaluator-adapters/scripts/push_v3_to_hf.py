#!/usr/bin/env python3
"""Optional Hugging Face mirror uploader for Telegraph Season II Part 2 Track 2 v3 adapters.
Uploads each verified v3 adapter (both Telegraph lora-v2 .safetensors package AND full PEFT
adapter_config.json + adapter_model.safetensors + tokenizer + benchmark report + README.md)
to public Hugging Face repos under namespace `webinstudio`.

Requires `HF_TOKEN` in environment (or prior `huggingface-cli login`) — never hardcodes secrets.
Usage:
    $env:HF_TOKEN = "hf_..."
    & "C:\Users\user\Desktop\work\수익실행_202612\_tools\cuda-venv\Scripts\python.exe" scripts\push_v3_to_hf.py
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

from huggingface_hub import HfApi

WS = Path(r"c:\Users\user\Desktop\work\수익실행_202612\telegraph-season2-part2\evaluator-adapters")

REPO_MAP = {
    "VULNERABILITY_TRIAGE": "telegraph-eval-vulnerability-triage-v3",
    "ROUTE_ETA": "telegraph-eval-route-eta-v3",
    "CODE_PATCH_VERIFY": "telegraph-eval-code-patch-verify-v3",
}


def build_readme(intent: str, repo_id: str, rep: dict) -> str:
    pv = rep["package_validation"]
    tr = rep["trained_adapter_fp32"]
    bf = rep["baseline_foundation"]
    return f"""---
base_model: lytang/MiniCheck-DeBERTa-v3-Large
library_name: peft
tags:
  - telegraph-protocol
  - evaluator-adapter
  - lora-v2
  - {intent.lower().replace('_', '-')}
---

# Telegraph Protocol Track 2 Evaluator Adapter (v3) — `{intent}`

- **Base Foundation**: `lytang/MiniCheck-DeBERTa-v3-Large` (`minicheck-deberta-v3-large`, `max_tokens=512`)
- **Telegraph Package**: `{intent}_v3.safetensors` (`abi=lora-v2`, `format_version=2`, `rank=8`, `alpha=16.0`, `targets=["attn.query", "attn.value"]`, `F32`)
- **Ethereum Keccak-256 (`wasmHash`)**: `{pv["keccak256"]}`
- **SHA-256**: `{pv["sha256"]}`
- **Direct Package URL**:
  https://huggingface.co/{repo_id}/resolve/main/{intent}_v3.safetensors

## Exact FP32 Benchmarks (vs Frozen Foundation)

| Split | Pairs | Frozen Foundation | v3 Adapter (FP32) | Gain |
|---|---:|---:|---:|---:|
| Held-out VAL | {tr["val"]["n"]} | {bf["val"]["wins"]}/{bf["val"]["n"]} ({bf["val"]["accuracy"]:.1%}) | {tr["val"]["wins"]}/{tr["val"]["n"]} ({tr["val"]["accuracy"]:.1%}) | {rep["deltas"]["val_accuracy_gain"]:+.1%} |
| Hard OOD (Cross-Format) | {tr["ood"]["n"]} | {bf["ood"]["wins"]}/{bf["ood"]["n"]} ({bf["ood"]["accuracy"]:.1%}) | {tr["ood"]["wins"]}/{tr["ood"]["n"]} ({tr["ood"]["accuracy"]:.1%}) | {rep["deltas"]["ood_accuracy_gain"]:+.1%} |
| External Stress (`{bf["ext_name"]}`) | {tr["ext"]["n"]} | {bf["ext"]["wins"]}/{bf["ext"]["n"]} ({bf["ext"]["accuracy"]:.1%}) | {tr["ext"]["wins"]}/{tr["ext"]["n"]} ({tr["ext"]["accuracy"]:.1%}) | {rep["deltas"]["ext_accuracy_gain"]:+.1%} |
| Gate B General Cross-Domain | {tr["gen"]["n"]} | {bf["gen"]["wins"]}/{bf["gen"]["n"]} ({bf["gen"]["accuracy"]:.1%}) | {tr["gen"]["wins"]}/{tr["gen"]["n"]} ({tr["gen"]["accuracy"]:.1%}) | {rep["deltas"]["gen_accuracy_gain"]:+.1%} |
"""


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--namespace", default="webinstudio")
    args = ap.parse_args()

    token = os.environ.get("HF_TOKEN") or os.environ.get("HUGGING_FACE_HUB_TOKEN")
    api = HfApi(token=token)
    try:
        who = api.whoami()
        print(f"Authenticated on Hugging Face as: {who.get('name', who)}", flush=True)
    except Exception as e:
        print(f"ERROR: Not authenticated on Hugging Face ({e}). Set $env:HF_TOKEN and re-run.", file=sys.stderr)
        sys.exit(2)

    uploaded = {}
    for intent, repo_slug in REPO_MAP.items():
        repo_id = f"{args.namespace}/{repo_slug}"
        run_dir = WS / "runs_v3" / intent
        pkg_path = run_dir / f"{intent}_v3.safetensors"
        rep_path = run_dir / "benchmark_report_v3.json"
        peft_dir = run_dir / "adapter"
        assert pkg_path.is_file() and rep_path.is_file() and peft_dir.is_dir(), f"Missing trained artifacts in {run_dir}"

        rep = json.loads(rep_path.read_text(encoding="utf-8"))
        readme_path = run_dir / "README.md"
        readme_path.write_text(build_readme(intent, repo_id, rep), encoding="utf-8")

        api.create_repo(repo_id=repo_id, repo_type="model", private=False, exist_ok=True)
        api.upload_folder(
            folder_path=str(peft_dir),
            repo_id=repo_id,
            repo_type="model",
            commit_message=f"Upload {intent} v3 PEFT adapter & tokenizer",
        )
        for fpath, rpath in [
            (pkg_path, f"{intent}_v3.safetensors"),
            (rep_path, "benchmark_report_v3.json"),
            (readme_path, "README.md"),
        ]:
            api.upload_file(
                path_or_fileobj=str(fpath),
                path_in_repo=rpath,
                repo_id=repo_id,
                repo_type="model",
                commit_message=f"Upload {rpath} ({intent} v3)",
            )
        resolve_url = f"https://huggingface.co/{repo_id}/resolve/main/{intent}_v3.safetensors"
        uploaded[intent] = {
            "repo_id": repo_id,
            "repo_url": f"https://huggingface.co/{repo_id}",
            "wasm_url": resolve_url,
            "keccak256": rep["package_validation"]["keccak256"],
        }
        print(f"[HF UPLOADED] {intent} -> {resolve_url}", flush=True)

    out_p = WS / "runs_v3" / "hf_upload_manifest_v3.json"
    out_p.write_text(json.dumps(uploaded, indent=2), encoding="utf-8")
    print(f"Saved HF upload manifest -> {out_p}", flush=True)


if __name__ == "__main__":
    main()
