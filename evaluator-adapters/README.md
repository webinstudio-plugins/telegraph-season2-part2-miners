# Telegraph Season II · Part 2 — Track 2 Evaluator Adapters (`abi: lora-v2`)

Three genuine, benchmark-verified **`lora-v2`** Evaluator Adapters trained strictly on top of Telegraph's released fine-tuned **MiniCheck-DeBERTa-v3-Large** foundation (`full-ft-ref-v4-seed1`, 512-token reference-aware scorer) for high-priority Season II Part 2 `judgment` parent families that currently have **`0` active adapters** and low live foundation baselines (`67.9%–76.0%`).

## Pinned Foundation Compatibility (100% Exact Match)

| Field | Pinned Value |
|---|---|
| Release | `minicheck-deberta-v3-large-512-with-ref-v1-with-training-base` |
| Foundation Revision | `full-ft-ref-v4-seed1` (fine-tuned from `lytang/MiniCheck-DeBERTa-v3-Large@2f2d01a54fa022a7ffadb76260e1ea8bc88c82bb`) |
| `foundation_hash` (SHA-256 of `foundation.json`) | `ec915083f2861de46875bfafee1a9c93070d81d71a91cb22689a4adb4705b726` |
| `tokenizer_hash` (SHA-256 of `tokenizer.json`) | `8bfb874b90f3b3ea9481289bf351eef77462f0935f526ea107f53789708cc5d4` |
| `engine_hash` (SHA-256 of `foundation_engine.wasm`) | `7927d9c857e575ac21b3f2a7b6d5b2fa0d1af8f2c8dd68ef75078ff56ef9a5e8` |
| Training Base `model.safetensors` SHA-256 | `49bca68b9a2988f5ded2fe43407460d1c0e97b42b902ead7d2b699841b84b891` |
| Adapter Format / ABI | safetensors · `format_version="2"` · `abi="lora-v2"` · `max_tokens=512` · `F32` |
| Input Template | Exact `RenderForJudgmentWithRef` (`### Task:` ≤400 chars, `### Reference:` ≤700 chars, `### Answer:`) |

## Held-Out & Free-Form OOD Benchmark Results (Foundation vs Trained `lora-v2` Adapter)

All datasets pass Telegraph's official `float_runtime.train_adapter --check-data` quality gate with **0 failures and 0 warnings** (`100%` unique negatives, `0.0%` held-out leakage, `50.0%–50.3%` length shortcut, prompt-free bag-of-words probe `<= 53.3%`, reference overlap `<= 77.5%`). All models were trained with pure pairwise Bradley-Terry loss (`r=8`, `alpha=16`, all 4 attention projections `attn.query`, `attn.key`, `attn.value`, `attn.out` + 2-class `classifier`), preserving `12/12 (100%)` out-of-domain general verification sanity with stronger score margins.

| Family Prefix | Mission | Class | Live Network Foundation | Held-Out VAL (64 unseen pairs) | Free-Form Prose OOD (12 pairs) | General Sanity (12 pairs) | Export Graph Equiv (`max_abs_diff`) |
|---|---|---|---|---|---|---|---|
| `DOCUMENT_AUTHENTICITY` | Mission #16 — Business & Commerce | `judgment` | 19/28 (67.9%) | 34/64 (53.1%, ρ=0.056) → **62/64 (96.9%, ρ=0.578)** | 6/12 (50.0%) → **9/12 (75.0%)** | 12/12 → **12/12** | `6.79e-06` |
| `B2B_IDENTITY_ENRICHMENT` | Mission #16 — Business & Commerce | `judgment` | 15/21 (71.4%) | 43/64 (67.2%, ρ=0.261) → **63/64 (98.4%, ρ=0.611)** | 10/12 (83.3%) → **12/12 (100.0%)** | 12/12 → **12/12** | `4.29e-06` |
| `CODE_PATCH_VERIFY` | Mission #18 — Science & Engineering | `judgment` | 19/25 (76.0%) | 49/64 (76.6%, ρ=0.243) → **61/64 (95.3%, ρ=0.813)** | 10/12 (83.3%) → **12/12 (100.0%)** | 12/12 → **12/12** | `3.81e-06` |

## Verified Artifacts & Registration Metadata

### `DOCUMENT_AUTHENTICITY` (`DOCUMENT_AUTHENTICITY_GENERAL`)
- **Class / Registered Prefix:** `judgment` on `DOCUMENT_AUTHENTICITY`
- **Season II Part 2 Alignment:** Mission #16 — Business & Commerce (Outcome 04: Purchase & Invoice Reconciliation)
- **Live Network Gap:** `0` active adapters, `19` active miners, `207` eligible eval-pool pairs (`4` submitters), live foundation baseline `19/28` (`67.9%`)
- **Package Size / Layout:** `6,317,368` bytes · `194` F32 tensors · `rank=8`, `alpha=16.0`, `targets=['attn.key', 'attn.out', 'attn.query', 'attn.value']`, `max_tokens=512`
- **Ethereum Keccak-256 (`wasmHash`):** `0xd41dff70e96d212ffa7d5c7b5d7e0967dbaf920ecab45ee889b9e36edf7ded25` (cross-verified with `@noble/hashes`)
- **SHA-256:** `3dd9824e117139c7340cd9d24c8a7d68e5e4a955c52d2dfd9e25a9077642f58e`
- **Raw Download URL (`wasmUrl`):** https://raw.githubusercontent.com/webinstudio-plugins/telegraph-season2-part2-miners/main/evaluator-adapters/DOCUMENT_AUTHENTICITY/DOCUMENT_AUTHENTICITY.safetensors
- **Benchmark Report:** https://github.com/webinstudio-plugins/telegraph-season2-part2-miners/blob/main/evaluator-adapters/DOCUMENT_AUTHENTICITY/benchmark_report.json

### `B2B_IDENTITY_ENRICHMENT` (`B2B_IDENTITY_ENRICHMENT_GENERAL`)
- **Class / Registered Prefix:** `judgment` on `B2B_IDENTITY_ENRICHMENT`
- **Season II Part 2 Alignment:** Mission #16 — Business & Commerce (Outcome 01: Supplier Due Diligence)
- **Live Network Gap:** `0` active adapters, `17` active miners, `377` eligible eval-pool pairs (`5` submitters), live foundation baseline `15/21` (`71.4%`)
- **Package Size / Layout:** `6,317,376` bytes · `194` F32 tensors · `rank=8`, `alpha=16.0`, `targets=['attn.key', 'attn.out', 'attn.query', 'attn.value']`, `max_tokens=512`
- **Ethereum Keccak-256 (`wasmHash`):** `0x43e638a54827e6052dacc58725abfca810d276a7fb4f834c3dff00e2da923b11` (cross-verified with `@noble/hashes`)
- **SHA-256:** `488c792ef603266739b3830dc17751467721c49ec6e7427ffc6a03a7705ea145`
- **Raw Download URL (`wasmUrl`):** https://raw.githubusercontent.com/webinstudio-plugins/telegraph-season2-part2-miners/main/evaluator-adapters/B2B_IDENTITY_ENRICHMENT/B2B_IDENTITY_ENRICHMENT.safetensors
- **Benchmark Report:** https://github.com/webinstudio-plugins/telegraph-season2-part2-miners/blob/main/evaluator-adapters/B2B_IDENTITY_ENRICHMENT/benchmark_report.json

### `CODE_PATCH_VERIFY` (`CODE_PATCH_VERIFY_GENERAL`)
- **Class / Registered Prefix:** `judgment` on `CODE_PATCH_VERIFY`
- **Season II Part 2 Alignment:** Mission #18 — Science & Engineering (Outcome 04: Dataset & Engineering Verification)
- **Live Network Gap:** `0` active adapters, `26` active miners, `450` eligible eval-pool pairs (`5` submitters), live foundation baseline `19/25` (`76.0%`)
- **Package Size / Layout:** `6,317,360` bytes · `194` F32 tensors · `rank=8`, `alpha=16.0`, `targets=['attn.key', 'attn.out', 'attn.query', 'attn.value']`, `max_tokens=512`
- **Ethereum Keccak-256 (`wasmHash`):** `0x28fc61f08491490f63aad48ca6de34aab90f5c8a72c85a18512b204ae210fcd8` (cross-verified with `@noble/hashes`)
- **SHA-256:** `374e53328c6549df8c09cbcde25886dae57c46fca6bf97398576865829524a6e`
- **Raw Download URL (`wasmUrl`):** https://raw.githubusercontent.com/webinstudio-plugins/telegraph-season2-part2-miners/main/evaluator-adapters/CODE_PATCH_VERIFY/CODE_PATCH_VERIFY.safetensors
- **Benchmark Report:** https://github.com/webinstudio-plugins/telegraph-season2-part2-miners/blob/main/evaluator-adapters/CODE_PATCH_VERIFY/benchmark_report.json


## Reproducibility & Local Verification

1. Download Telegraph's official foundation & training base (`minicheck-deberta-v3-large-512-with-ref-v1-with-training-base`) using `telegraph-wasm-baseline/scripts/download-foundation.sh foundation --training-base`.
2. Validate any package against Telegraph's exact Go Stage-1 parser rules (`pkg/wasm/runtime/lora_adapter.go`) and compute its Ethereum Keccak-256:
   ```bash
   python scripts/validate_lora_v2.py --package DOCUMENT_AUTHENTICITY/DOCUMENT_AUTHENTICITY.safetensors --manifest foundation/foundation.json --intent DOCUMENT_AUTHENTICITY --class judgment
   ```
3. Reproduce the exact foundation-vs-adapter held-out and free-form OOD metrics directly from the exported `.safetensors` delta using `lorav2.lora_graph`:
   ```bash
   CUDA_VISIBLE_DEVICES=-1 python scripts/reproduce_benchmark.py --intent DOCUMENT_AUTHENTICITY --package DOCUMENT_AUTHENTICITY/DOCUMENT_AUTHENTICITY.safetensors
   ```
4. Serve the runnable endpoint (`wasmRunnableUrl`) before on-chain `registerWasm` using Telegraph's official `cmd/adapterexec` with `FOUNDATION_MODEL_HASH=ec915083f2861de46875bfafee1a9c93070d81d71a91cb22689a4adb4705b726` and `FOUNDATION_ENGINE_WASM_HASH=7927d9c857e575ac21b3f2a7b6d5b2fa0d1af8f2c8dd68ef75078ff56ef9a5e8`.
