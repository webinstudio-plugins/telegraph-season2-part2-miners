// Verify all 14 live deployed Webin Studio Telegraph Cloudflare Worker miners
const base = 'thenthenthen.workers.dev';
const tests = [
  ['1. webin-fx-consensus', `https://webin-fx-consensus.${base}/fx?from=USD&to=EUR`],
  ['2. webin-crypto-spot', `https://webin-crypto-spot.${base}/price?symbol=ETH`],
  ['3. webin-evm-gas', `https://webin-evm-gas.${base}/gas?chain=base`],
  ['4. webin-erc20-supply', `https://webin-erc20-supply.${base}/supply?token=USDC&chain=ethereum`],
  ['5. webin-onchain-verify', `https://webin-onchain-verify.${base}/verify?chain=ethereum&address=0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045`],
  ['6. webin-defillama-tvl', `https://webin-defillama-tvl.${base}/tvl?protocol=aave`],
  ['7. webin-vuln-cve', `https://webin-vuln-cve.${base}/cve?cve=CVE-2024-3094`],
  ['8. webin-corp-lei-sec', `https://webin-corp-lei-sec.${base}/corp?company=NVIDIA`],
  ['9. webin-weather-meteo', `https://webin-weather-meteo.${base}/weather?location=Reykjavik`],
  ['10. webin-ip-rdap', `https://webin-ip-rdap.${base}/ip?ip=8.8.8.8`],
  ['11. webin-clinical-fda', `https://webin-clinical-fda.${base}/clinical?query=metformin+type+2+diabetes&drug=metformin`],
  ['12. webin-openalex-arxiv', `https://webin-openalex-arxiv.${base}/papers?query=sodium-ion+battery+cycle+life&year_from=2023`],
  ['13. webin-macro-worldbank', `https://webin-macro-worldbank.${base}/macro?country=DEU&indicator=inflation`],
  ['14. webin-pubchem-science', `https://webin-pubchem-science.${base}/compound?name=metformin`],
];
let pass = 0;
for (const [label, url] of tests) {
  const t0 = Date.now();
  const r = await fetch(url);
  const d = await r.json();
  const ok = r.status === 200 && Boolean(d.answer) && !d.error;
  if (ok) pass++;
  console.log(`${ok ? 'PASS' : 'FAIL'} [${r.status} ${Date.now() - t0}ms] ${label} -> ${(d.answer || d.error || '').slice(0, 140)}`);
}
console.log(`\nLIVE SUMMARY: ${pass}/${tests.length} passed`);
if (pass < tests.length) process.exit(1);
