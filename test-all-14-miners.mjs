import w1 from './miners/webin-fx-consensus/worker.js';
import w2 from './miners/webin-crypto-spot/worker.js';
import w3 from './miners/webin-evm-gas/worker.js';
import w4 from './miners/webin-erc20-supply/worker.js';
import w5 from './miners/webin-onchain-verify/worker.js';
import w6 from './miners/webin-defillama-tvl/worker.js';
import w7 from './miners/webin-vuln-cve/worker.js';
import w8 from './miners/webin-corp-lei-sec/worker.js';
import w9 from './miners/webin-weather-meteo/worker.js';
import w10 from './miners/webin-ip-rdap/worker.js';
import w11 from './miners/webin-clinical-fda/worker.js';
import w12 from './miners/webin-openalex-arxiv/worker.js';
import w13 from './miners/webin-macro-worldbank/worker.js';
import w14 from './miners/webin-pubchem-science/worker.js';

const cases = [
  ['1. webin-fx-consensus (FX_NOW_EUR)', w1, 'https://w.local/fx?from=USD&to=EUR'],
  ['2. webin-crypto-spot (CRYPTO_PRICE_USD)', w2, 'https://w.local/price?symbol=ETH'],
  ['3. webin-evm-gas (GAS_PRICE_GENERAL)', w3, 'https://w.local/gas?chain=base'],
  ['4. webin-erc20-supply (TOKEN_TOTAL_SUPPLY)', w4, 'https://w.local/supply?token=USDC&chain=ethereum'],
  ['5. webin-onchain-verify (WALLET_BALANCE)', w5, 'https://w.local/verify?chain=ethereum&address=0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045'],
  ['6. webin-defillama-tvl (TVL_LOOKUP)', w6, 'https://w.local/tvl?protocol=aave'],
  ['7. webin-vuln-cve (CVE_LOOKUP_CVSS)', w7, 'https://w.local/cve?cve=CVE-2024-3094'],
  ['8. webin-corp-lei-sec (CORPORATE_REGISTRY)', w8, 'https://w.local/corp?company=NVIDIA'],
  ['9. webin-weather-meteo (WEATHER_FORECAST)', w9, 'https://w.local/weather?location=Reykjavik'],
  ['10. webin-ip-rdap (IP_GEOLOCATION)', w10, 'https://w.local/ip?ip=8.8.8.8'],
  ['11. webin-clinical-fda (RESEARCH_QUERY/FACT_CHECK)', w11, 'https://w.local/clinical?query=metformin+type+2+diabetes&drug=metformin'],
  ['12. webin-openalex-arxiv (ACADEMIC_SEARCH/SYNTHESIS)', w12, 'https://w.local/papers?query=sodium-ion+battery+cycle+life&year_from=2023'],
  ['13. webin-macro-worldbank (MACRO_ECONOMIC_INDICATOR)', w13, 'https://w.local/macro?country=DEU&indicator=inflation'],
  ['14. webin-pubchem-science (ENTITY_EXTRACTION/QA)', w14, 'https://w.local/compound?name=metformin'],
];

let passed = 0;
for (const [label, mod, url] of cases) {
  const t0 = Date.now();
  try {
    const res = await mod.fetch(new Request(url));
    const ms = Date.now() - t0;
    const data = await res.json();
    const ok = res.status === 200 && Boolean(data.answer) && !data.error;
    if (ok) passed++;
    console.log(`${ok ? 'PASS' : 'FAIL'} [${res.status} ${ms}ms] ${label}`);
    console.log(`   -> ${(data.answer || data.error || '').slice(0, 150)}`);
  } catch (e) {
    console.log(`FAIL [ERR] ${label}: ${e.message}`);
  }
}
console.log(`\nSUMMARY: ${passed}/${cases.length} live-data edge miners passed!`);
if (passed < cases.length) process.exit(1);
