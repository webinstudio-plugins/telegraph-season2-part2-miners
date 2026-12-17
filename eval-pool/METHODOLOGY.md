# Evaluation Pool Material — Provenance & Verification Methodology

This document describes the provenance, construction, and quality controls used for Webin Studio's Season II Part 2 Evaluation Pool submissions on Telegraph Protocol (`Ethereum Sepolia`, `chain_id: 11155111`). In accordance with Telegraph `CONTRIBUTING.md`, raw evaluation pool rows (`.jsonl`) are uploaded exclusively through the signed Telegraph node endpoint (`POST /api/evalpool/submissions`) and are NOT published in this public repository.

## Submitter Identity & Public Verification

- **EIP-191 Submitter Address:** `0x8d236e13f37D68A1353F374b59967f61E47FC6cd`
- **Public Row-State Audit Endpoint:**
  https://devnode.telegraphprotocol.com/api/evalpool/submissions/mine?submitter=0x8d236e13f37D68A1353F374b59967f61E47FC6cd&limit=500
- **Admitted Volume (Waves 1 + 2 + 3, 2026-12-17 UTC):** **386 admitted rows across 43 canonical intents** (17 no-key deterministic/hybrid `truth_source` descriptors + 369 `preference_pair` rows with expert `truth` references, including all 7 previously 0-submitter intents on the network).

## Provenance Categories

### 1. Live Public Registry & Official Government API Records (`source_kind: "public_registry"`)
Every factual record was retrieved directly from its primary public upstream API at generation time (2026-12-17 UTC) with the exact upstream record URL embedded in `provenance.source_url`:
- **GLEIF Global LEI Registry** (`CORPORATE_REGISTRY_LOOKUP_GENERAL`): 20-character LEI, exact legal name, entity status, jurisdiction, registration authority, headquarters city/country.
- **ClinicalTrials.gov API v2** (`RESEARCH_QUERY_GENERAL`): NCT registry ID, phase, recruitment status, study design, enrollment, conditions, lead sponsor, last update date, plus explicit non-clinical-advice disclaimers.
- **US OpenFDA / DailyMed Drug Labels** (`FACT_CHECK_GENERAL`): generic/brand name, labeler, route, effective date, labelled indications, boxed warnings/contraindications, jurisdiction-scope caveats.
- **NIH / NCBI PubChem PUG REST** (`ENTITY_EXTRACTION_GENERAL`): CID, molecular formula, molecular weight (g/mol), exact mass (Da), InChIKey, IUPAC name, TPSA.
- **OpenAlex & Crossref** (`ACADEMIC_SEARCH_GENERAL`, `RESEARCH_SYNTHESIS_GENERAL`): post-2021 peer-reviewed works with DOIs, venues, citation counts, AND real `is_retracted=true` retraction-detection test cases.
- **World Bank Open Data v2** (`MACRO_ECONOMIC_INDICATOR_GENERAL`): official annual series with indicator code, reference year, units, and prior-year baseline.
- **SEC EDGAR Full-Text Search** (`REGULATORY_FILING_MONITOR_GENERAL`): filer display name, CIK, form type (10-K/10-Q/8-K), filing date, accession number (ADSH).
- **NIST NVD / Shodan CVEDB + CISA KEV** (`CVE_LOOKUP_CVSS`): authoritative CVSS v3 base scores, severity ratings, and CISA Known Exploited Vulnerabilities flags.

### 2. Free No-Key Deterministic & Hybrid Truth Sources (`label_kind: "truth_source"`)
Strict Telegraph V2 YAML descriptors (`auth.type: none`, verified `intent_mapping`) covering 8 deterministic and hybrid intents:
- `FX_NOW_EUR`, `FX_NOW_CAD`, `FX_NOW_SEK`, `CURRENCY_EXCHANGE_CONVERT` (VATComply ECB + Webin Dual-Source FX Consensus)
- `CRYPTO_PRICE_USD` (KuCoin Public Level-1 + Webin Multi-Exchange Median)
- `WEATHER_CHECK_TEMPERATURE` (wttr.in JSON + Webin Open-Meteo)
- `SSL_VERIFICATION_CERT` (crt.sh Certificate Transparency + SSLMate Cert Spotter)
- `STOCK_PRICE_US_EQUITY` (Stooq Public US Equity Quote)
- `CVE_LOOKUP_CVSS` (MITRE CVE Services API v5 + Shodan CVEDB)

### 3. Deterministic-Math & Edge-Case Fixtures (`source_kind: "deterministic_fixture"`)
Constructed specifically to test the **Practical Quality Checks** in Missions 16, 17, and 18 and to seed zero-submitter / single-submitter pools:
- **Zero-Submitter Pools Seeded:** `PACKAGE_STATUS_GENERAL` (18 rows), `DEEPFAKE_DETECTION_GENERAL` (10 rows), `MEDIA_AUTHENTICITY_CHECK_GENERAL` (10 rows).
- **Mission 16 Procurement & Logistics:** `INVOICE_LEDGER_RECONCILE_GENERAL` (15 rows: 3-way PO/GRN/Invoice arithmetic, duplicate invoices, reverse-charge VAT, currency mismatch), `DELIVERY_WINDOW_VERIFY_GENERAL` (12 rows: timezone normalization, carrier cutoffs, OTIF, cold-chain excursion), `SKU_IN_STOCK_GENERAL` (10 rows: ATP vs on-hand, stale snapshots, MOQ/pack-size, shelf-life lots), `LIVE_SHELF_PRICE_GENERAL` (10 rows: ex-VAT unit normalization, lb-to-MT, expired quotes, DCC), `CARRIER_SERVICEABILITY_GENERAL` (10 rows: UN3480 hazmat, non-EU CH/BR customs, APO/FPO), `SHIP_RATE_ETA_GENERAL` (10 rows: IATA volumetric weight, CIF vs DAP normalization), `SHIPMENT_DELAY_RISK_GENERAL` (8 rows), `LIVE_PORT_CONGESTION_GENERAL` (6 rows), `PURCHASE_ORDER_VERIFY_GENERAL` (6 rows), `COMMERCE_PURCHASE_VERIFY_GENERAL` (8 rows).
- **Mission 18 Science & Engineering:** `SENSOR_TELEMETRY_VERIFY_GENERAL` (10 rows: missing intervals, ADC fault codes, UTC/CET drift, stuck flatline, °F/°C firmware mismatch, calibration bias), `REGRESSION_VERIFY_GENERAL` (10 rows: temporal leakage, pre-split StandardScaler/SMOTE leakage, GroupKFold, MAE vs RMSE units, negative R²), `QUESTION_ANSWERING_GENERAL` (10 rows: kW/W unit conversion, Aluminum 6061-T6 vs 6061-O temper, INA219 voltage limit, thermal expansion, PT100 Class A accuracy, bar-to-psi, Ohm power overload).
- **Protocol Docs (`source_kind: "official_docs"`):** `TELEGRAPH_KNOWLEDGE_GENERAL` (10 rows grounded in live Anjoman V2 documentation, bringing the pool to the 3-submitter activation threshold).

## Quality Controls

1. Every `preference_pair` row provides a factual, expert `truth` reference with critical facts front-loaded within the first 700 characters (matching MiniCheck-DeBERTa-v3-Large judge truncation).
2. Every `rejected` response embodies a concrete domain failure mode (wrong unit, wrong temper, expired quote, missed timezone offset, data leakage, retracted study cited as valid, or unverified medical advice).
3. Zero near-duplicate boilerplate: every prompt in Wave 2 passed 100% (`110/110`) node admission checks with zero `near_duplicate` rejections.
