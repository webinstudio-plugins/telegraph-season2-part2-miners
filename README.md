# Webin Studio — Telegraph Protocol Season II Part 2

Live edge intelligence suite, strict Telegraph V2 Miner YAMLs, verifiable Evaluation Pool methodology, and Telegraph MCP v2.4.0 mission evidence for **Telegraph Protocol Season II · Part 2** (17 December 2026 – 1 January 2027).

## 1. 14 Live Real-Data Cloudflare Worker Miners

Every miner below is an independent, live Cloudflare Worker backed by free authoritative public APIs (zero mocked data, zero API-key lock-in, full source attribution, `/health` probe, and strict Telegraph V2 YAML under `yamls/`).

| # | Slug | Canonical Intents | Authoritative Sources | Live Endpoint |
|---|---|---|---|---|
| 1 | `webin-fx-consensus` | `FX_NOW_EUR`, `FX_NOW_CAD`, `FX_NOW_SEK` | ECB Frankfurter + OpenER | https://webin-fx-consensus.thenthenthen.workers.dev/fx?from=USD&to=EUR |
| 2 | `webin-crypto-spot` | `CRYPTO_PRICE_USD` | Coinbase + Kraken + Bitstamp + Binance | https://webin-crypto-spot.thenthenthen.workers.dev/price?symbol=ETH |
| 3 | `webin-evm-gas` | `GAS_PRICE_GENERAL` | Multi-chain EVM EIP-1559 RPCs | https://webin-evm-gas.thenthenthen.workers.dev/gas?chain=base |
| 4 | `webin-erc20-supply` | `TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL` | Direct ERC-20 `totalSupply()` RPCs | https://webin-erc20-supply.thenthenthen.workers.dev/supply?token=USDC&chain=ethereum |
| 5 | `webin-onchain-verify` | `WALLET_BALANCE_CHECK_GENERAL`, `ONCHAIN_METRIC_VERIFY_GENERAL`, `ONCHAIN_TX_LOOKUP_GENERAL` | Multi-chain EVM JSON-RPC | https://webin-onchain-verify.thenthenthen.workers.dev/verify?chain=ethereum&address=0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045 |
| 6 | `webin-defillama-tvl` | `TVL_LOOKUP_GENERAL` | DeFiLlama Live TVL API | https://webin-defillama-tvl.thenthenthen.workers.dev/tvl?protocol=aave |
| 7 | `webin-vuln-cve` | `CVE_LOOKUP_CVSS`, `VULNERABILITY_TRIAGE_GENERAL` | NIST NVD 2.0 + OSV.dev + CISA KEV | https://webin-vuln-cve.thenthenthen.workers.dev/cve?cve=CVE-2024-3094 |
| 8 | `webin-corp-lei-sec` | `CORPORATE_REGISTRY_LOOKUP_GENERAL`, `REGULATORY_FILING_MONITOR_GENERAL` | GLEIF Global LEI + SEC EDGAR | https://webin-corp-lei-sec.thenthenthen.workers.dev/corp?company=NVIDIA |
| 9 | `webin-weather-meteo` | `WEATHER_FORECAST_GENERAL`, `STORM_ALERT_GENERAL` | Open-Meteo + NOAA/NWS | https://webin-weather-meteo.thenthenthen.workers.dev/weather?location=Reykjavik |
| 10 | `webin-ip-rdap` | `IP_GEOLOCATION_GENERAL` | ipinfo.io + RIPEstat BGP/ASN + MaxMind | https://webin-ip-rdap.thenthenthen.workers.dev/ip?ip=8.8.8.8 |
| 11 | `webin-clinical-fda` | `RESEARCH_QUERY_GENERAL`, `FACT_CHECK_GENERAL` | ClinicalTrials.gov v2 + OpenFDA + Europe PMC | https://webin-clinical-fda.thenthenthen.workers.dev/clinical?query=metformin+type+2+diabetes&drug=metformin |
| 12 | `webin-openalex-arxiv` | `ACADEMIC_SEARCH_GENERAL`, `RESEARCH_SYNTHESIS_GENERAL` | OpenAlex + Crossref DOI + arXiv | https://webin-openalex-arxiv.thenthenthen.workers.dev/papers?query=sodium-ion+battery+cycle+life&year_from=2023 |
| 13 | `webin-macro-worldbank` | `MACRO_ECONOMIC_INDICATOR_GENERAL` | World Bank Open Data v2 | https://webin-macro-worldbank.thenthenthen.workers.dev/macro?country=DEU&indicator=inflation |
| 14 | `webin-pubchem-science` | `ENTITY_EXTRACTION_GENERAL`, `QUESTION_ANSWERING_GENERAL` | NIH/NCBI PubChem PUG REST | https://webin-pubchem-science.thenthenthen.workers.dev/compound?name=metformin |

## 2. Reproducible Verification

Verify all 14 live deployed Workers in one command (Node.js 20+):

```bash
npm run test:live
```

Or run all 14 worker handlers locally in-process against live public upstreams:

```bash
npm run test:local
```

Strict Telegraph V2 YAML descriptors and exact SHA-256 hashes (LF-normalized) are listed in `yamls/manifest.json`.

## 3. Telegraph MCP v2.4.0 Mission Evidence

Full reproducible MCP usage, Escrow accounting receipts (`receipt_hash` / `signal_hash`), and incumbent miner gap findings across Missions 16, 17, and 18 are documented in `docs/MCP_EVIDENCE.md`.

## 4. Evaluation Pool Contributions (386 Admitted Rows Across 43 Intents)

- EIP-191 Submitter Address: `0x8d236e13f37D68A1353F374b59967f61E47FC6cd`
- Live verification read endpoint:
  https://devnode.telegraphprotocol.com/api/evalpool/submissions/mine?submitter=0x8d236e13f37D68A1353F374b59967f61E47FC6cd&limit=500
- Seeded all 7 previously 0-row / 0-submitter intents (`PACKAGE_STATUS_GENERAL`, `DEEPFAKE_DETECTION_GENERAL`, `MEDIA_AUTHENTICITY_CHECK_GENERAL`, `IMAGE_VERIFICATION_GENERAL`, `VIDEO_VERIFICATION_GENERAL`, `KYC_BIOMETRIC_LIVENESS_GENERAL`, `TRAVEL_TRANSIT_LOCK_GENERAL`), unlocked 3rd-submitter activation on `TELEGRAPH_KNOWLEDGE_GENERAL`, and admitted 17 free no-key deterministic/hybrid truth sources.
- Complete provenance and deterministic-fixture methodology (with zero private rows leaked): `eval-pool/METHODOLOGY.md`

## 5. Track 2 Evaluator Adapters (3 Benchmark-Verified `lora-v2` MiniCheck Deltas)

Three genuine `abi: lora-v2` safetensors evaluator adapters trained on Telegraph's released fine-tuned MiniCheck-DeBERTa-v3-Large foundation (`full-ft-ref-v4-seed1`, `foundation_hash = ec915083f2861de46875bfafee1a9c93070d81d71a91cb22689a4adb4705b726`) for zero-active Season II Part 2 `judgment` parent families:

| Family Prefix | Mission | Class | Held-Out VAL (64 pairs) | Free-Form OOD (12 pairs) | General Sanity | Ethereum Keccak-256 (`wasmHash`) |
|---|---|---|---|---|---|---|
| `DOCUMENT_AUTHENTICITY` | Mission #16 | `judgment` | `53.1%` → **`96.9%`** (+43.8%, ρ `0.056` → `0.578`) | `50.0%` → **`75.0%`** (+25.0%) | `12/12` | `0xd41dff70e96d212ffa7d5c7b5d7e0967dbaf920ecab45ee889b9e36edf7ded25` |
| `B2B_IDENTITY_ENRICHMENT` | Mission #16 | `judgment` | `67.2%` → **`98.4%`** (+31.2%, ρ `0.261` → `0.611`) | `83.3%` → **`100.0%`** (+16.7%) | `12/12` | `0x43e638a54827e6052dacc58725abfca810d276a7fb4f834c3dff00e2da923b11` |
| `CODE_PATCH_VERIFY` | Mission #18 | `judgment` | `76.6%` → **`95.3%`** (+18.8%, ρ `0.243` → `0.813`) | `83.3%` → **`100.0%`** (+16.7%) | `12/12` | `0x28fc61f08491490f63aad48ca6de34aab90f5c8a72c85a18512b204ae210fcd8` |

Full benchmark methodology, zero-shortcut dataset quality gate proofs, Stage-1 Go-spec validator, reproducible scripts, and manifest: `evaluator-adapters/README.md` and `evaluator-adapters/manifest.json`.

## 6. License & Safety Notice

MIT License. All biomedical and engineering outputs are decision-support research references sourced from public government and scholarly registries; they do not replace licensed clinical or safety-critical engineering judgment.
