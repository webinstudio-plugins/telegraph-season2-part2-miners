# Telegraph Season II · Part 2 — Track 2 Evaluator Adapters v2 (`abi: lora-v2`)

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
| `DOCUMENT_AUTHENTICITY` (v2) | Mission #16 — Business & Commerce | 19/28 (67.9%) | 57/72 (79.2%) → **72/72 (100.0%)** | 22/32 (68.8%) → **26/32 (81.2%)** | 33/36 (91.7%) → **35/36 (97.2%)** | `8.58e-06` |
| `B2B_IDENTITY_ENRICHMENT` (v2) | Mission #16 — Business & Commerce | 15/21 (71.4%) | 62/72 (86.1%) → **72/72 (100.0%)** | 29/32 (90.6%) → **31/32 (96.9%)** | 33/36 (91.7%) → **36/36 (100.0%)** | `3.81e-06` |
| `CODE_PATCH_VERIFY` (v2) | Mission #18 — Science & Engineering | 19/25 (76.0%) | 65/72 (90.3%) → **72/72 (100.0%)** | 28/32 (87.5%) → **28/32 (87.5%)** | 33/36 (91.7%) → **36/36 (100.0%)** | `7.87e-06` |

## Verified v2 Artifacts & Registration Metadata

### `DOCUMENT_AUTHENTICITY` v2 (`DOCUMENT_AUTHENTICITY_GENERAL`)
- **Class / Registered Prefix:** `judgment` on `DOCUMENT_AUTHENTICITY`
- **Season II Part 2 Alignment:** Mission #16 — Business & Commerce (Outcome 04: Purchase & Invoice Reconciliation)
- **Package Size / Layout:** `3,163,320` bytes · `98` F32 tensors · `rank=8`, `alpha=16.0`, `targets=['attn.query', 'attn.value']`, `max_tokens=512`
- **Calibration & Drift Discipline:** `sum ||ΔW||_F = 7.76` (vs v1 `17.3–26.9`), `head_rel_delta = 1.195%`, `both_neg_sat = 0`
- **Ethereum Keccak-256 (`wasmHash`):** `0xbadee3f9a017c37de24f358bda93ac482eb6634f8c5ce4ab78bccfe6e70b93c8` (cross-verified with `@noble/hashes` & Wasmtime v51 `adapterbuild`)
- **SHA-256:** `5996ef44ac9c5f1b41ef97f81f0e7396eb03e7214755f158955286ae10e44464`
- **Raw Download URL (`wasmUrl`):** https://raw.githubusercontent.com/webinstudio-plugins/telegraph-season2-part2-miners/main/evaluator-adapters/DOCUMENT_AUTHENTICITY/DOCUMENT_AUTHENTICITY_v2.safetensors
- **Benchmark Report:** https://github.com/webinstudio-plugins/telegraph-season2-part2-miners/blob/main/evaluator-adapters/DOCUMENT_AUTHENTICITY/benchmark_report_v2.json

### `B2B_IDENTITY_ENRICHMENT` v2 (`B2B_IDENTITY_ENRICHMENT_GENERAL`)
- **Class / Registered Prefix:** `judgment` on `B2B_IDENTITY_ENRICHMENT`
- **Season II Part 2 Alignment:** Mission #16 — Business & Commerce (Outcome 01: Supplier Due Diligence)
- **Package Size / Layout:** `3,163,328` bytes · `98` F32 tensors · `rank=8`, `alpha=16.0`, `targets=['attn.query', 'attn.value']`, `max_tokens=512`
- **Calibration & Drift Discipline:** `sum ||ΔW||_F = 7.44` (vs v1 `17.3–26.9`), `head_rel_delta = 1.127%`, `both_neg_sat = 0`
- **Ethereum Keccak-256 (`wasmHash`):** `0xaaea2318b8ecb3933093c89a183127eed8609d8fa75fd8edf383c8afda1dfb1a` (cross-verified with `@noble/hashes` & Wasmtime v51 `adapterbuild`)
- **SHA-256:** `57feb2331deea70b5259ab03af8d369932c00d65854f156248d2fdbd6b4f77a6`
- **Raw Download URL (`wasmUrl`):** https://raw.githubusercontent.com/webinstudio-plugins/telegraph-season2-part2-miners/main/evaluator-adapters/B2B_IDENTITY_ENRICHMENT/B2B_IDENTITY_ENRICHMENT_v2.safetensors
- **Benchmark Report:** https://github.com/webinstudio-plugins/telegraph-season2-part2-miners/blob/main/evaluator-adapters/B2B_IDENTITY_ENRICHMENT/benchmark_report_v2.json

### `CODE_PATCH_VERIFY` v2 (`CODE_PATCH_VERIFY_GENERAL`)
- **Class / Registered Prefix:** `judgment` on `CODE_PATCH_VERIFY`
- **Season II Part 2 Alignment:** Mission #18 — Science & Engineering (Outcome 04: Dataset & Engineering Verification)
- **Package Size / Layout:** `3,163,304` bytes · `98` F32 tensors · `rank=8`, `alpha=16.0`, `targets=['attn.query', 'attn.value']`, `max_tokens=512`
- **Calibration & Drift Discipline:** `sum ||ΔW||_F = 8.88` (vs v1 `17.3–26.9`), `head_rel_delta = 1.003%`, `both_neg_sat = 0`
- **Ethereum Keccak-256 (`wasmHash`):** `0x4a13f365edd0b1e09ebf80dfc9af3e9bc39eb455ce143fef08183f2bf28880e4` (cross-verified with `@noble/hashes` & Wasmtime v51 `adapterbuild`)
- **SHA-256:** `7ef5df298049dc3c3ca576c78fe020c36fde7c43d3b6b884f8cc0acda11356b3`
- **Raw Download URL (`wasmUrl`):** https://raw.githubusercontent.com/webinstudio-plugins/telegraph-season2-part2-miners/main/evaluator-adapters/CODE_PATCH_VERIFY/CODE_PATCH_VERIFY_v2.safetensors
- **Benchmark Report:** https://github.com/webinstudio-plugins/telegraph-season2-part2-miners/blob/main/evaluator-adapters/CODE_PATCH_VERIFY/benchmark_report_v2.json


*(Original v1 `.safetensors` files remain preserved at their original paths for historical hash immutability.)*
