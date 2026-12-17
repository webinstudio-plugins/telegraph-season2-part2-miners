# Telegraph MCP v2.4.0 — Reproducible Mission Evidence (Season II Part 2)

## 1. Environment & Accounting Proof

- **MCP Server Package:** `@telegraphprotocol/telegraph-protocol-mcp` `v2.4.0`
- **MCP Client:** `webinstudio-telegraph-mcp-runner` `v1.0.0` (stdio JSON-RPC 2.0, `protocolVersion: 2024-11-05`)
- **Network:** Ethereum Sepolia (`https://devnode.telegraphprotocol.com`, `epoch_id: 206`)
- **Payment Mode:** Anjoman Account Escrow via API key (`TELEGRAPH_API_KEY`, wallet `0xB7d8d3031251aef1e3e329f9AD83BA572Bc3F776`)
- **Escrow Balance Before:** `spendable_usd: 1.00`, `in_escrow_usd: 1.00`, `not_yet_charged_usd: 0.00`
- **Escrow Balance After:** `spendable_usd: 0.96`, `in_escrow_usd: 1.00`, `not_yet_charged_usd: 0.04` (4 settled paid miner calls @ `$0.01` = `$0.04` USDC)

## 2. Paid MCP Mission Requests & Cryptographic Receipts

### Mission 16 — Business & Commerce (Supplier Due Diligence)
- **Tool:** `telegraph_ask_miner`
- **Miner:** `zk-corp-atlas` (id `5191`, Rank #2 on `CORPORATE_REGISTRY_LOOKUP_GENERAL`)
- **Prompt:** `Verify registered corporate legal entity details and GLEIF LEI for Siemens AG in Germany for supplier due diligence.`
- **Cost:** `$0.01` (`10000` uUSDC, `epoch_id: 206`)
- **Receipt Hash:** `0x7304afc02bc2ec66c1e214ec4ac7b159f3368b5d037271d2e6e25305066d5ce9`
- **Signal Hash:** `0xa9c32128a2b79c4402fdec64e2c2b20bf296a15b8fcb497f04f3536702cb87ba`
- **Observed Result & Gap Finding:** Miner returned `http_status_original: 404` (`NOT_FOUND: No exact GLEIF legal-identity match`) for `Siemens AG` in Germany. Our new miner `webin-corp-lei-sec` resolves Siemens AG's active GLEIF LEI (`W38RGI023J3WT1HWRP32`) and fulltext aliases cleanly.

### Mission 16 — Business & Commerce (Procurement FX Normalization)
- **Tool:** `telegraph_ask_miner`
- **Miner:** `0-fxmix-fawaz` (id `6285`, Rank #1 on `FX_NOW_EUR`)
- **Prompt:** `What is the current USD/EUR mid-market exchange rate for normalizing European procurement quotes?`
- **Cost:** `$0.01` (`10000` uUSDC, `epoch_id: 206`)
- **Receipt Hash:** `0x781d0f2f6c4dfa189321d83abb30b7676df4b0875b387b5a375953290f657923`
- **Signal Hash:** `0xf87a065bb576ef2e9ea57e0798ff4e6eb6f80197c30e14d2fed267d5d91e4cba`
- **Observed Result:** `rate: 0.93421364` (`EUR per USD`, `as_of: 2026-12-16`). Our `webin-fx-consensus` adds dual-source ECB + OpenER cross-checking with live spread telemetry (`bps`).

### Mission 17 — Healthcare & Life Sciences (Clinical Trial Literature Search)
- **Tool:** `telegraph_ask_miner`
- **Miner:** `telegraph-verity-intelligence` (id `6320`, Rank #1 on `ACADEMIC_SEARCH_GENERAL`)
- **Prompt:** `Find peer-reviewed randomized clinical trials comparing semaglutide and tirzepatide for adults with type 2 diabetes.`
- **Cost:** `$0.01` (`10000` uUSDC, `epoch_id: 206`)
- **Receipt Hash:** `0xd4db75d8d5f478151c4c5d4099a0010bb1756c6b125f0acc6721a68f43ee010a`
- **Signal Hash:** `0xb6db362b72d990f1649255af6983b6a4f9e0b8c7e12ef969846945c492126e8a`
- **Observed Result & Gap Finding:** Top results returned peer-review decision letters (`dom.70172/v1/review2`, `v3/decision1`) and **Type 1 diabetes** observational reviews with `"No abstract was provided by the source"`, missing registered Type 2 diabetes RCTs. Our `webin-clinical-fda` queries ClinicalTrials.gov v2 + OpenFDA + Europe PMC directly with NCT IDs, phases, enrollment, and sponsor metadata.

### Mission 18 — Science & Engineering (Battery Materials Literature Search)
- **Tool:** `telegraph_ask_miner`
- **Miner:** `telegraph-verity-intelligence` (id `6320`, Rank #1 on `ACADEMIC_SEARCH_GENERAL`)
- **Prompt:** `Find peer-reviewed experimental studies on sodium-ion battery cycle life and cathode capacity retention published since 2023.`
- **Cost:** `$0.01` (`10000` uUSDC, `epoch_id: 206`)
- **Receipt Hash:** `0x59ecd466f3edd6d6fec54576cac75141aea5cd1d8db1dfe66c9d6b9d24f13eb3`
- **Signal Hash:** `0x376c14e44f208390d10db867baede1ae4720f700f2cef8c9160721a40a02591c`
- **Observed Result & Gap Finding:** All 10 returned DOIs were ACS Supporting Information supplements (`.s001`) with `published_at: null`, empty `authors: []`, and pre-2023 articles (`0c21081`, `9b09317`, `7b02385`), ignoring the `since 2023` temporal filter. Our `webin-openalex-arxiv` enforces `publication_year` filtering, checks `is_retracted`, and combines OpenAlex, Crossref, and arXiv.

## 3. Additional Reproducible Top-Miner Failure Findings (Unbilled 4xx/5xx)

1. **`MACRO_ECONOMIC_INDICATOR_GENERAL` (Rank #1 `metricwire-macro-economic-indicator` & Rank #2 `zk-macro-year`):** Both returned `HTTP 400: indicator is required (one of unemployment rate)` when asked for Germany's World Bank CPI inflation. Our `webin-macro-worldbank` supports 12+ named indicators (inflation, GDP, growth, unemployment, exports, imports, trade, renewable energy, debt) plus arbitrary World Bank indicator codes.
2. **`ACADEMIC_SEARCH_GENERAL` (Rank #2 `acad-doaj`):** Returned `HTTP 503: no request built for a miner serving ACADEMIC_SEARCH_GENERAL carries the resolved input` on both Mission 17 and Mission 18 prompts.
3. **Escrow Minimum on Multi-Miner Agent (`telegraph_ask` / `telegraph_ask_auto`):** Accounts with `$1.00` Escrow hit `Insufficient escrow balance: this call costs $5.00`, whereas direct `$0.01` `telegraph_ask_miner` calls succeed cleanly and deduct `$0.01` per call.

## 4. How to Reproduce

```json
{
  "mcpServers": {
    "telegraph": {
      "command": "npx",
      "args": ["-y", "@telegraphprotocol/telegraph-protocol-mcp"],
      "env": {
        "TELEGRAPH_API_KEY": "anjoman_your_key_here"
      }
    }
  }
}
```
