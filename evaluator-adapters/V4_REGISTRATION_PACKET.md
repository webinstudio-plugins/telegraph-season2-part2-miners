# Telegraph Protocol Season II · Part 2 — Track 2 Evaluator Adapters (`v4`) Registration Packet

- **Generated**: `2026-12-19` (KST)
- **Target Prize**: Track 2 Evaluator Adapter Champions (`$750 USDC` = `2 × $375`)
- **Status**: **LOCAL WASMTIME v51 + ZERO-SATURATION + HEAD-TO-HEAD PROOF COMPLETE** (staged in `runs_v4/`, NOT yet pushed to GitHub or registered on-chain; zero test workers left running)
- **Pinned Foundation**: `lytang/MiniCheck-DeBERTa-v3-Large` (`minicheck-deberta-v3-large`, `max_tokens=512`, `abi=lora-v2`, `format_version=2`, `class=judgment`, `rank=8`, `alpha=16.0`, `targets=["attn.key", "attn.out", "attn.query", "attn.value"]`, `194 F32 tensors`, **`L00..L15` EXACT ZERO `0.0000`**, **`L16..L23` active**, **`head.bias` EXACT FROZEN**)
  - `foundation_hash`: `ec915083f2861de46875bfafee1a9c93070d81d71a91cb22689a4adb4705b726`
  - `tokenizer_hash`: `8bfb874b90f3b3ea9481289bf351eef77462f0935f526ea107f53789708cc5d4`
  - `engine_hash`: `7927d9c857e575ac21b3f2a7b6d5b2fa0d1af8f2c8dd68ef75078ff56ef9a5e8`

---

## 1. Live Market Audit & Target Selection (2026-12-19 `devnode.telegraphprotocol.com/api/wasm`)

| Intent (`class=judgment`) | Live Incumbent (2026-12-19) | Incumbent Score | Foundation Score | Promotion Bar (`+2` pairs) | Corpus / Submitters | Why Selected |
|---|---|---:|---:|---:|---|---|
| **`VULNERABILITY_TRIAGE`** | `#1439` (`0x8b224783`) | `18/27 (66.7%)` | `11/27 (40.7%)` | `20/27 (74.1%)` | `892` pairs / `14` subs | Tied-weakest `judgment` champion; `#1439` crashes on minimal-edit (`62.5%`) & CyberNative (`47.5%`) |
| **`ROUTE_ETA`** | `#1102` (`0x8b224783`) | `19/29 (65.5%)` | `14/29 (48.3%)` | `21/29 (72.4%)` | `360` pairs / `3` subs | Weakest `judgment` champion on the board (`65.5%`); zero domain specialization |
| **`CODE_PATCH_VERIFY`** | `#1557` (`0x8b224783`) | `18/26 (69.2%)` | `18/26 (69.2%)` | `20/26 (76.9%)` | `430` pairs / `4` subs | Newly promoted in Ep 216 (tied Foundation `18/26`, won tiebreak `21/26 vs 20/26`); bit-identical weights to `#1554 TRANSACTION_RISK` (`max_abs_diff=0.000000`), crashes on CyberNative (`57.5%`) & MinEdit (`75.0%`) |

> **Why `LIVE_SHELF_PRICE` & `ONCHAIN_TX_LOOKUP` were skipped**: Live `/api/wasm` eval logs show Foundation already scored `24/26 (92.3%)` on `LIVE_SHELF_PRICE` (`#1541` lost at `21/26`) and `26/28 (92.9%)` on `ONCHAIN_TX_LOOKUP` (`#1076` lost at `24/28`), making the `+2` pair margin practically unwinnable (`100.0%` required).

---

## 2. Exact Staged Artifacts & Verified Cryptographic Identities

### 1) `VULNERABILITY_TRIAGE` (`v4` — Best Epoch 4)
- **Local Package**: `c:\Users\user\Desktop\work\수익실행_202612\telegraph-season2-part2\evaluator-adapters\runs_v4\VULNERABILITY_TRIAGE\VULNERABILITY_TRIAGE_v4.safetensors`
- **Size / Tensors**: `6,317,424 bytes` (`194 F32 tensors`, `L00..L15` exact `0.0000`, `L16..L23 Q/K/V/O` active)
- **`wasmHash` (Ethereum Keccak-256, `@noble/hashes` cross-verified)**:
  `0x6abe42e30185246f629d3b63c6043d8d68616f4af8dd22bd68d1e382c3e179f3`
- **SHA-256**: `582dbf2f8f2dff95f9ac081b461aa4736e1cbc2d629de6b545cb32599b8ccd50`
- **Weight Geometry**: `32` active LoRA mats (`||2*A@B||_F` min `0.3664`, mean `0.4523`, max `0.5408`, sum `14.4728`), `head.weight` cos `0.99991` (rel delta `1.45%`), `head.bias` max diff `0.0` (EXACT frozen)
- **Numerical Equivalence**: PyTorch-vs-`lorav2` graph `1.37e-06`, PyTorch-FP32-vs-Wasmtime-v51 `6.44e-06` (`<< 1e-4` PASS)
- **24-Lane Wasmtime v51 Runner (`30` unseen items, 167–363 tok, mean 231)**: **`16.95s`**, **`15/15 (100.0%)`**, `margin=+3.05`, `range=[-2.40, +2.66]`, `|s|>4.0 = 0/30`, bit-exact uint32 determinism PASS

### 2) `CODE_PATCH_VERIFY` (`v4` — Best Epoch 5)
- **Local Package**: `c:\Users\user\Desktop\work\수익실행_202612\telegraph-season2-part2\evaluator-adapters\runs_v4\CODE_PATCH_VERIFY\CODE_PATCH_VERIFY_v4.safetensors`
- **Size / Tensors**: `6,317,416 bytes` (`194 F32 tensors`, `L00..L15` exact `0.0000`, `L16..L23 Q/K/V/O` active)
- **`wasmHash` (Ethereum Keccak-256, `@noble/hashes` cross-verified)**:
  `0x03409f396ae6020abd6a728346b1bf83cac8a81be897a11b9778e160da9dd269`
- **SHA-256**: `fc0a694ea8b77d5a42a34486c4501133b90679d5919aea64a2ccfcce9c3bae81`
- **Weight Geometry**: `32` active LoRA mats (`||2*A@B||_F` min `0.3804`, mean `0.4885`, max `0.6375`, sum `15.6304`), `head.weight` cos `0.99990` (rel delta `1.52%`), `head.bias` max diff `0.0` (EXACT frozen)
- **Numerical Equivalence**: PyTorch-vs-`lorav2` graph `2.03e-06`, PyTorch-FP32-vs-Wasmtime-v51 `5.01e-06` (`<< 1e-4` PASS)
- **24-Lane Wasmtime v51 Runner (`30` unseen items, 150–409 tok, mean 232)**: **`18.61s`**, **`15/15 (100.0%)`**, `margin=+3.48`, `range=[-2.30, +2.64]`, `|s|>4.0 = 0/30`, bit-exact uint32 determinism PASS

### 3) `ROUTE_ETA` (`v4` — Best Epoch 4)
- **Local Package**: `c:\Users\user\Desktop\work\수익실행_202612\telegraph-season2-part2\evaluator-adapters\runs_v4\ROUTE_ETA\ROUTE_ETA_v4.safetensors`
- **Size / Tensors**: `6,317,392 bytes` (`194 F32 tensors`, `L00..L15` exact `0.0000`, `L16..L23 Q/K/V/O` active)
- **`wasmHash` (Ethereum Keccak-256, `@noble/hashes` cross-verified)**:
  `0x1d45777d0d9d183852814777d683786f9b174683e1289b929be94efb2c744da9`
- **SHA-256**: `eaaa9dd48e7c5f0a9e58e3993201cd05f78215e0900415ce1dc63c09e3ffda00`
- **Weight Geometry**: `32` active LoRA mats (`||2*A@B||_F` min `0.3300`, mean `0.4432`, max `0.5586`, sum `14.1834`), `head.weight` cos `0.99990` (rel delta `1.55%`), `head.bias` max diff `0.0` (EXACT frozen)
- **Numerical Equivalence**: PyTorch-vs-`lorav2` graph `1.19e-06`, PyTorch-FP32-vs-Wasmtime-v51 `1.01e-05` (`<< 1e-4` PASS)
- **24-Lane Wasmtime v51 Runner (`30` unseen items, 89–334 tok, mean 161)**: **`13.94s`**, **`15/15 (100.0%)`**, `margin=+2.98`, `range=[-2.54, +1.89]`, `|s|>4.0 = 0/30`, bit-exact uint32 determinism PASS
- **Worst-Case `30 × 512-tok` OOM Stress (24-lane runner)**: **`58.41s`** (`<< 100s` Cloudflare 524 limit), `0` errors, cross-worker bit-identical uint32 `1066815834`

---

## 3. Exact Head-to-Head Proof: Foundation vs Live Champions vs `v4`

### A. Exact Wasmtime v51 (`wasm-f32`) 30-Pair Unseen Panel Head-to-Head
*(6 held-out Real EvalPool + 6 unseen Minimal-Edit + 6 unseen HaluEval QA + 6 unseen HaluEval Sum + 6 unseen VitaminC = 30 pairs / 60 items scored directly inside `multiadapterexec.exe` Wasmtime v51)*

| Intent | Foundation (`wasm-f32`) | Live Champion (`wasm-f32`) | **Our `v4` (`wasm-f32`)** | Gain vs Fnd | Gain vs Champ | Fnd Wins Kept | `|s|>4.0` Sat | Score Range |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| **`VULNERABILITY_TRIAGE`** | `22/30 (73.3%)` (`sat=73.3%`) | `#1439`: `22/30 (73.3%)` (`sat=65.0%`) | **`27/30 (90.0%)`** | **`+16.7pp`** | **`+16.7pp`** | **`22/22 (100.0%)`** | **`0.0%`** | `[-2.89, +3.25]` |
| **`CODE_PATCH_VERIFY`** | `24/30 (80.0%)` (`sat=70.0%`) | `#1557`: `24/30 (80.0%)` (`sat=61.7%`) | **`27/30 (90.0%)`** | **`+10.0pp`** | **`+10.0pp`** | **`24/24 (100.0%)`** | **`0.0%`** | `[-2.30, +3.22]` |
| **`ROUTE_ETA`** | `23/30 (76.7%)` (`sat=73.3%`) | `#1102`: `24/30 (80.0%)` (`sat=41.7%`) | **`27/30 (90.0%)`** | **`+13.3pp`** | **`+10.0pp`** | **`23/23 (100.0%)`** | **`0.0%`** | `[-2.58, +3.31]` |

### B. Full 10-Benchmark Strictly Unseen Real-World Suite (`732–752` unseen pairs / intent)

#### 1) `VULNERABILITY_TRIAGE` (`v4` vs Foundation vs Live Champion `#1439`)
| Strictly Unseen Benchmark | Foundation | Live `#1439` | `v3` | **Our `v4`** | `v4` vs Fnd | `v4` vs `#1439` | `v4` `|s|>4.0` |
|---|---:|---:|---:|---:|---:|---:|---:|
| Real EvalPool Security/VT/CVE (`32`) | 96.9% | 100.0% | 100.0% | **100.0%** | +3.1pp | +0.0pp | **0.0%** |
| Unseen Minimal-Edit VT WITH-REF (`40`) | 57.5% | 62.5% | 100.0% | **80.0%** | **+22.5pp** | **+17.5pp** | **0.0%** |
| Unseen Minimal-Edit VT NO-REF (`40`) | 62.5% | 67.5% | 47.5% | **97.5%** | **+35.0pp** | **+30.0pp** | **0.0%** |
| `tals/vitaminc` Val Minimal-Edit (`100`) | 94.0% | 82.0% | 94.0% | **95.0%** | +1.0pp | **+13.0pp** | **0.0%** |
| `pminervini/HaluEval` QA (`80`) | 61.3% | 82.5% | 66.2% | **90.0%** | **+28.7pp** | **+7.5pp** | **0.0%** |
| `pminervini/HaluEval` Summarization (`80`) | 48.8% | 43.8% | 60.0% | **73.8%** | **+25.0pp** | **+30.0pp** | **0.0%** |
| `pminervini/HaluEval` Dialogue (`80`) | 55.0% | 61.3% | n/a | **73.8%** | **+18.8pp** | **+12.5pp** | **0.0%** |
| `CyberNative` Code Security DPO (`80`) | 68.8% | 47.5% | n/a | **83.8%** | **+15.0pp** | **+36.3pp** | **0.0%** |
| `RewardBench` Code NO-REF (`80`) | 58.8% | 55.0% | n/a | **58.8%** | +0.0pp | +3.8pp | **0.0%** |
| **Gate B** General Cross-Domain (`100`) | 83.0% | 91.0% | 95.0% | **96.0%** (`83/83` kept!) | **+13.0pp** | **+5.0pp** | **0.0%** |
| **MACRO AVG (All 10 Unseen)** | **68.6%** (`sat=55.6%`) | **69.3%** (`sat=75.9%`) | — | **84.8%** (`sat=0.0%`) | **`+16.2pp`** | **`+15.5pp`** | **`0.0%`** |

#### 2) `CODE_PATCH_VERIFY` (`v4` vs Foundation vs Live Champion `#1557`)
| Strictly Unseen Benchmark | Foundation | Live `#1557` | `v3` | **Our `v4`** | `v4` vs Fnd | `v4` vs `#1557` | `v4` `|s|>4.0` |
|---|---:|---:|---:|---:|---:|---:|---:|
| Real EvalPool CodeReview/Regr + v2 OOD (`52`) | 88.5% | 88.5% | 90.4% | **90.4%** | +1.9pp | +1.9pp | **0.0%** |
| Unseen Minimal-Edit CPV WITH-REF (`40`) | 100.0% | 75.0% | 100.0% | **100.0%** | +0.0pp | **+25.0pp** | **0.0%** |
| Unseen Minimal-Edit CPV NO-REF (`40`) | 50.0% | 60.0% | 60.0% | **62.5%** | **+12.5pp** | +2.5pp | **0.0%** |
| `tals/vitaminc` Val Minimal-Edit (`100`) | 94.0% | 86.0% | 94.0% | **94.0%** | +0.0pp | **+8.0pp** | **0.0%** |
| `pminervini/HaluEval` QA (`80`) | 61.3% | 78.8% | 73.8% | **95.0%** | **+33.7pp** | **+16.2pp** | **0.0%** |
| `pminervini/HaluEval` Summarization (`80`) | 48.8% | 46.2% | 57.5% | **71.2%** | **+22.5pp** | **+25.0pp** | **0.0%** |
| `pminervini/HaluEval` Dialogue (`80`) | 55.0% | 65.0% | n/a | **70.0%** | **+15.0pp** | **+5.0pp** | **0.0%** |
| `CyberNative` Code Security DPO (`80`) | 68.8% | 57.5% | n/a | **83.8%** | **+15.0pp** | **+26.3pp** | **0.0%** |
| `RewardBench` Code NO-REF (`80`) | 58.8% | 57.5% | n/a | **52.5%** | -6.2pp | -5.0pp | **0.0%** |
| **Gate B** General Cross-Domain (`100`) | 83.0% | 91.0% | 95.0% | **96.0%** (`83/83` kept!) | **+13.0pp** | **+5.0pp** | **0.0%** |
| **MACRO AVG (All 10 Unseen)** | **70.8%** (`sat=61.7%`) | **70.5%** (`sat=66.3%`) | — | **81.5%** (`sat=0.0%`) | **`+10.7pp`** | **`+11.0pp`** | **`0.0%`** |

#### 3) `ROUTE_ETA` (`v4` vs Foundation vs Live Champion `#1102`)
| Strictly Unseen Benchmark | Foundation | Live `#1102` | `v3` | **Our `v4`** | `v4` vs Fnd | `v4` vs `#1102` | `v4` `|s|>4.0` |
|---|---:|---:|---:|---:|---:|---:|---:|
| Real EvalPool ETA/Delivery/Port/Delay (`36`) | 94.4% | 97.2% | 100.0% | **100.0%** | **+5.6pp** | +2.8pp | **0.0%** |
| Unseen Minimal-Edit RE WITH-REF (`40`) | 100.0% | 100.0% | 100.0% | **100.0%** | +0.0pp | +0.0pp | **0.0%** |
| Unseen Minimal-Edit RE NO-REF (`40`) | 82.5% | 72.5% | 80.0% | **77.5%** | -5.0pp | **+5.0pp** | **0.0%** |
| `tals/vitaminc` Val Minimal-Edit (`100`) | 94.0% | 93.0% | 94.0% | **94.0%** | +0.0pp | +1.0pp | **0.0%** |
| `pminervini/HaluEval` QA (`80`) | 61.3% | 83.8% | 70.0% | **93.8%** | **+32.5pp** | **+10.0pp** | **0.0%** |
| `pminervini/HaluEval` Summarization (`80`) | 48.8% | 50.0% | 58.8% | **73.8%** | **+25.0pp** | **+23.8pp** | **0.0%** |
| `pminervini/HaluEval` Dialogue (`80`) | 55.0% | 68.8% | n/a | **75.0%** | **+20.0pp** | **+6.2pp** | **0.0%** |
| **Gate B** General Cross-Domain (`100`) | 83.0% | 93.0% | 95.0% | **96.0%** (`83/83` kept!) | **+13.0pp** | +3.0pp | **0.0%** |
| **MACRO AVG (8 Route/Factual/General)** | **77.4%** (`sat=62.5%`) | **82.3%** (`sat=55.8%`) | — | **88.8%** (`sat=0.0%`) | **`+11.4pp`** | **`+6.5pp`** | **`0.0%`** |
| *(incl. unrelated C++/Python code benchmarks)* | *(74.6%)* | *(75.7%)* | — | *(81.1%)* | *(+6.5pp)* | *(+5.4pp)* | *(0.0%)* |

---

## 4. Why `v4` Solved Both `v3`'s Failure and `0x8b224783`'s Blind Spots

1. **Architecture Matching Proven Champions**: Frozen `L00..L15` (exact `0.0000`) preserves pretrained `MiniCheck-DeBERTa-v3-Large` entity/numeric grounding; adapting ONLY `L16..L23` on all four attention projections `["attn.query", "attn.key", "attn.value", "attn.out"]` (`r=8, a=16`, `head.bias` exact frozen) cleanly steers factual judgment without overfitting surface templates.
2. **Real-Data-First Zero-Shortcut Corpus (`65.6%–76.4%` real data)**: Mixed strictly disjoint real public `tals/vitaminc` (minimal-edit Wikipedia contrastive pairs), `facebook/anli`, `pminervini/HaluEval` (`qa`/`summarization`/`dialogue`), `CyberNative/Code_Vulnerability_Security_DPO`, `jondurbin/py-dpo-v0.1`, and length-balanced minimal-edit `eval-pool` pairs alongside natural zero-template-giveaway domain counterfactuals (`length_shortcut 50.6%–51.6%`, `unique_rejected 100.0%`, `held-out leak 0.0%`, plus `7%–14%` no-ref pairs).
3. **Zero-Saturation Quadratic Logit Calibration**: Adding `0.020 * 0.5 * (rc^2 + rr^2)` + soft wall beyond `±3.5` + foundation-win retention hinge eliminated **100% of logit saturation** (`0.0%` scores beyond `±4.0` across every unseen benchmark, vs `55–76%` for Foundation and live champions `#1439/#1557/#1102`) while retaining **`100.0%` (`83/83` Gate B; `69/69` Wasmtime v51)** of Foundation's wins.
4. **Strict VRAM Discipline**: Enforced `torch.cuda.set_per_process_memory_fraction(0.32)` with `bf16` base + gradient checkpointing + split-pair chain-rule backward (`peakVRAM = 1.21–1.38 GB`, coexisting cleanly with the sibling GPU job).

---

## 5. Next Steps For Parent (When Ready to Publish & Register On-Chain)

1. Push `runs_v4/<INTENT>/<INTENT>_v4.safetensors` to `webinstudio-plugins/telegraph-season2-part2-miners` (immutable commit SHA raw URLs, HTTP 200, 0 redirects).
2. Start the verified 24-lane Wasmtime v51 sharded runner:
   ```powershell
   powershell.exe -NoProfile -ExecutionPolicy Bypass -File "c:\Users\user\Desktop\work\수익실행_202612\telegraph-season2-part2\evaluator-adapters\bin\run_multiadapterexec_v4.ps1"
   ```
3. Expose `http://127.0.0.1:7860` via `cloudflared tunnel --url http://127.0.0.1:7860`, confirm `GET <TUNNEL_URL>/health` returns HTTP 200 (`workers: 6, total_lanes: 24`), and register all 3 parent intents (`VULNERABILITY_TRIAGE`, `CODE_PATCH_VERIFY`, `ROUTE_ETA`) with their exact Keccak-256 `wasmHash` values from Section 2.

## 6. Proof Artifacts
- `c:\Users\user\Desktop\work\수익실행_202612\telegraph-season2-part2\evaluator-adapters\datasets_v4\dataset_summary_v4.json`
- `c:\Users\user\Desktop\work\수익실행_202612\telegraph-season2-part2\evaluator-adapters\runs_v4\head_to_head_benchmark_v4.json`
- `c:\Users\user\Desktop\work\수익실행_202612\telegraph-season2-part2\evaluator-adapters\runs_v4\wasmtime_v51_verification_v4.json`
- `c:\Users\user\Desktop\work\수익실행_202612\telegraph-season2-part2\evaluator-adapters\runs_v4\VULNERABILITY_TRIAGE\training_report_v4.json`
- `c:\Users\user\Desktop\work\수익실행_202612\telegraph-season2-part2\evaluator-adapters\runs_v4\CODE_PATCH_VERIFY\training_report_v4.json`
- `c:\Users\user\Desktop\work\수익실행_202612\telegraph-season2-part2\evaluator-adapters\runs_v4\ROUTE_ETA\training_report_v4.json`
