// Webin Studio — Telegraph Protocol Season II Part 2: Worker #13 (Upgraded v3)
// Multi-Source Official Macroeconomic Indicator Oracle (MACRO_ECONOMIC_INDICATOR_GENERAL)
// Primary Cloudflare-fast APIs: US BLS API v1 (monthly CPI-U, Core CPI, Unemployment), NY Fed Markets API (EFFR & Target Range),
// ECB Data Portal API (Deposit Rate + Euro Area HICP), Eurostat REST JSON API (monthly EU/country unemployment & HICP),
// World Bank Open Data API v2 (200+ countries, historical years), and IMF DataMapper API fallback.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

const COUNTRIES = [
  { iso: 'USA', eu: null, name: 'United States', keys: ['united states', 'u.s.a.', 'u.s.', 'usa', 'us', 'america', 'american', 'fed', 'federal reserve', 'bls', 'fomc'] },
  { iso: 'EMU', eu: 'EA20', name: 'Euro Area', keys: ['euro area', 'eurozone', 'euro zone', 'ecb', 'european central bank', 'emu'] },
  { iso: 'EUU', eu: 'EU27_2020', name: 'European Union', keys: ['european union', 'eu'] },
  { iso: 'GBR', eu: null, name: 'United Kingdom', keys: ['united kingdom', 'u.k.', 'uk', 'britain', 'british', 'england', 'gbr', 'bank of england', 'boe'] },
  { iso: 'DEU', eu: 'DE', name: 'Germany', keys: ['germany', 'german', 'deutschland', 'deu'] },
  { iso: 'FRA', eu: 'FR', name: 'France', keys: ['france', 'french', 'fra'] },
  { iso: 'JPN', eu: null, name: 'Japan', keys: ['japan', 'japanese', 'jpn', 'boj', 'bank of japan'] },
  { iso: 'KOR', eu: null, name: 'South Korea', keys: ['south korea', 'korea', 'korean', 'kor', 'rok'] },
  { iso: 'CHN', eu: null, name: 'China', keys: ['china', 'chinese', 'chn', 'prc'] },
  { iso: 'IND', eu: null, name: 'India', keys: ['india', 'indian', 'ind'] },
  { iso: 'CAN', eu: null, name: 'Canada', keys: ['canada', 'canadian', 'can'] },
  { iso: 'AUS', eu: null, name: 'Australia', keys: ['australia', 'australian', 'aus'] },
  { iso: 'BRA', eu: null, name: 'Brazil', keys: ['brazil', 'brazilian', 'bra'] },
  { iso: 'MEX', eu: null, name: 'Mexico', keys: ['mexico', 'mexican', 'mex'] },
  { iso: 'ITA', eu: 'IT', name: 'Italy', keys: ['italy', 'italian', 'ita'] },
  { iso: 'ESP', eu: 'ES', name: 'Spain', keys: ['spain', 'spanish', 'esp'] },
  { iso: 'NLD', eu: 'NL', name: 'Netherlands', keys: ['netherlands', 'dutch', 'nld'] },
  { iso: 'CHE', eu: null, name: 'Switzerland', keys: ['switzerland', 'swiss', 'che'] },
  { iso: 'SWE', eu: 'SE', name: 'Sweden', keys: ['sweden', 'swedish', 'swe'] },
  { iso: 'NOR', eu: 'NO', name: 'Norway', keys: ['norway', 'norwegian', 'nor'] },
  { iso: 'POL', eu: 'PL', name: 'Poland', keys: ['poland', 'polish', 'pol'] },
  { iso: 'SGP', eu: null, name: 'Singapore', keys: ['singapore', 'sgp'] },
  { iso: 'IDN', eu: null, name: 'Indonesia', keys: ['indonesia', 'indonesian', 'idn'] },
  { iso: 'TUR', eu: null, name: 'Turkey', keys: ['turkey', 'turkiye', 'turkish', 'tur'] },
  { iso: 'ZAF', eu: null, name: 'South Africa', keys: ['south africa', 'zaf'] },
  { iso: 'SAU', eu: null, name: 'Saudi Arabia', keys: ['saudi arabia', 'saudi', 'sau'] },
  { iso: 'ARG', eu: null, name: 'Argentina', keys: ['argentina', 'argentine', 'arg'] },
  { iso: 'IRL', eu: 'IE', name: 'Ireland', keys: ['ireland', 'irish', 'irl'] },
  { iso: 'BEL', eu: 'BE', name: 'Belgium', keys: ['belgium', 'belgian', 'bel'] },
  { iso: 'AUT', eu: 'AT', name: 'Austria', keys: ['austria', 'austrian', 'aut'] },
  { iso: 'PRT', eu: 'PT', name: 'Portugal', keys: ['portugal', 'portuguese', 'prt'] },
  { iso: 'GRC', eu: 'EL', name: 'Greece', keys: ['greece', 'greek', 'grc'] },
  { iso: 'FIN', eu: 'FI', name: 'Finland', keys: ['finland', 'finnish', 'fin'] },
  { iso: 'DNK', eu: 'DK', name: 'Denmark', keys: ['denmark', 'danish', 'dnk'] },
  { iso: 'NZL', eu: null, name: 'New Zealand', keys: ['new zealand', 'nzl'] },
  { iso: 'VNM', eu: null, name: 'Vietnam', keys: ['vietnam', 'vietnamese', 'vnm'] },
  { iso: 'THA', eu: null, name: 'Thailand', keys: ['thailand', 'thai', 'tha'] },
  { iso: 'MYS', eu: null, name: 'Malaysia', keys: ['malaysia', 'mys'] },
  { iso: 'PHL', eu: null, name: 'Philippines', keys: ['philippines', 'phl'] },
  { iso: 'ISR', eu: null, name: 'Israel', keys: ['israel', 'israeli', 'isr'] },
  { iso: 'ARE', eu: null, name: 'United Arab Emirates', keys: ['united arab emirates', 'uae', 'are'] },
  { iso: 'WLD', eu: null, name: 'World', keys: ['world', 'global', 'worldwide'] },
];

const ISO2_TO_ISO3 = {
  US: 'USA', GB: 'GBR', UK: 'GBR', DE: 'DEU', FR: 'FRA', JP: 'JPN', KR: 'KOR', CN: 'CHN', IN: 'IND',
  CA: 'CAN', AU: 'AUS', BR: 'BRA', MX: 'MEX', IT: 'ITA', ES: 'ESP', NL: 'NLD', CH: 'CHE', SE: 'SWE',
  NO: 'NOR', PL: 'POL', SG: 'SGP', ID: 'IDN', TR: 'TUR', ZA: 'ZAF', SA: 'SAU', AR: 'ARG', IE: 'IRL',
  BE: 'BEL', AT: 'AUT', PT: 'PRT', GR: 'GRC', FI: 'FIN', DK: 'DNK', NZ: 'NZL', VN: 'VNM', TH: 'THA',
  MY: 'MYS', PH: 'PHL', IL: 'ISR', AE: 'ARE', EU: 'EMU', EA: 'EMU',
};

const VALID_ISO3 = new Set(COUNTRIES.map((c) => c.iso));

const WB_INDICATORS = {
  inflation: { code: 'FP.CPI.TOTL.ZG', imf: 'PCPIPCH', label: 'Inflation, consumer prices (annual %)', unit: '%' },
  gdp_growth: { code: 'NY.GDP.MKTP.KD.ZG', imf: 'NGDP_RPCH', label: 'GDP growth (annual %)', unit: '%' },
  gdp_per_capita: { code: 'NY.GDP.PCAP.CD', imf: 'NGDPDPC', label: 'GDP per capita (current US$)', unit: 'USD' },
  gdp: { code: 'NY.GDP.MKTP.CD', imf: 'NGDPD', label: 'GDP (current US$)', unit: 'USD' },
  unemployment: { code: 'SL.UEM.TOTL.ZS', imf: 'LUR', label: 'Unemployment, total (% of total labor force)', unit: '%' },
  debt_to_gdp: { code: 'GC.DOD.TOTL.GD.ZS', imf: 'GGXWDG_NGDP', label: 'General government gross debt (% of GDP)', unit: '% of GDP' },
  exports: { code: 'NE.EXP.GNFS.ZS', label: 'Exports of goods and services (% of GDP)', unit: '% of GDP' },
  imports: { code: 'NE.IMP.GNFS.ZS', label: 'Imports of goods and services (% of GDP)', unit: '% of GDP' },
  trade: { code: 'NE.TRD.GNFS.ZS', label: 'Trade (% of GDP)', unit: '% of GDP' },
  current_account: { code: 'BN.CAB.XOKA.GD.ZS', imf: 'BCA_NGDPD', label: 'Current account balance (% of GDP)', unit: '% of GDP' },
  population: { code: 'SP.POP.TOTL', label: 'Population, total', unit: 'people' },
  real_interest: { code: 'FR.INR.RINR', label: 'Real interest rate (%)', unit: '%' },
  renewable: { code: 'EG.FEC.RNEW.ZS', label: 'Renewable energy consumption (% of total final energy)', unit: '%' },
};

async function fetchJsonTimeout(url, opts = {}, ms = 5000) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { ...opts, signal: ctrl.signal });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  } finally {
    clearTimeout(id);
  }
}

function resolveCountry(countryParam, fullQuery) {
  const check = (text) => {
    const s = String(text || '').trim();
    if (!s) return null;
    const up = s.toUpperCase();
    if (ISO2_TO_ISO3[up]) return COUNTRIES.find((c) => c.iso === ISO2_TO_ISO3[up]);
    if (VALID_ISO3.has(up)) return COUNTRIES.find((c) => c.iso === up);
    const low = s.toLowerCase();
    const allMatches = [];
    for (const c of COUNTRIES) {
      for (const k of c.keys) {
        const re = new RegExp(`(?:^|[^a-z])${k.replace(/\./g, '\\.').replace(/\s+/g, '\\s+')}(?:$|[^a-z])`, 'i');
        if (re.test(low)) allMatches.push({ c, len: k.length });
      }
    }
    if (allMatches.length) {
      allMatches.sort((a, b) => b.len - a.len);
      return allMatches[0].c;
    }
    return null;
  };
  return check(countryParam) || check(fullQuery) || COUNTRIES[0];
}

function detectRequestedIndicators(indParam, fullQuery) {
  const exactCode = String(indParam || '').trim();
  if (/^[A-Z]{2}\.[A-Z0-9.]+$/.test(exactCode)) {
    return [{ type: 'wb_exact', code: exactCode, label: exactCode, unit: 'official_unit' }];
  }
  const s = `${indParam || ''} ${fullQuery || ''}`.toLowerCase();
  const found = [];
  const add = (key) => { if (!found.includes(key)) found.push(key); };

  if (/\bcore\s+cpi\b|\bcore\s+inflation\b/.test(s)) add('core_cpi');
  if (/\binflation\b|\bcpi\b|\bhicp\b|\bconsumer\s+price|\bpce\b/.test(s)) add('inflation');
  if (/\bfed(?:eral)?\s+funds\b|\bfed\s+rate\b|\bpolicy\s+rate\b|\binterest\s+rate\b|\becb\s+(?:deposit|refinancing|policy)?\s*rate\b|\bdeposit\s+(?:facility\s+)?rate\b|\bbank\s+of\s+england\s+(?:bank\s+)?rate\b|\bboe\s+rate\b|\bbank\s+rate\b|\bcentral\s+bank\s+rate\b/.test(s)) add('policy_rate');
  if (/\bunemployment\b|\bjobless\b/.test(s)) add('unemployment');
  if (/\bgdp\s+per\s+capita\b/.test(s)) add('gdp_per_capita');
  else if (/\bgdp\s+growth\b|\beconomic\s+growth\b|\breal\s+gdp\b/.test(s)) add('gdp_growth');
  else if (/\bgdp\b|\bgross\s+domestic\s+product\b/.test(s)) add('gdp');
  if (/\bdebt\b/.test(s)) add('debt_to_gdp');
  if (/\bcurrent\s+account\b/.test(s)) add('current_account');
  if (/\bexport/.test(s)) add('exports');
  if (/\bimport/.test(s)) add('imports');
  if (/\btrade\b/.test(s) && !found.includes('exports') && !found.includes('imports')) add('trade');
  if (/\bpopulation\b/.test(s)) add('population');
  if (/\brenewable\b/.test(s)) add('renewable');

  if (!found.length) found.push('inflation');
  return found.map((k) => ({ type: k }));
}

// 1. Official US Bureau of Labor Statistics (BLS) Public API v1 (~15ms!)
async function fetchBlsSeries(seriesId, mode, label, unit) {
  const url = `https://api.bls.gov/publicAPI/v1/timeseries/data/${seriesId}`;
  const d = await fetchJsonTimeout(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'WebinStudioMacro/3.0' },
    cf: { cacheTtl: 1800 },
  }, 4500);
  const items = (d?.Results?.series?.[0]?.data || []).filter((x) => /^M(0[1-9]|1[0-2])$/.test(x.period) && Number.isFinite(Number(x.value)));
  if (!items.length) return null;

  // BLS returns newest first
  const latest = items[0];
  const latestMonth = `${latest.year}-${latest.period.slice(1)}`;
  const latestVal = Number(latest.value);

  if (mode === 'yoy_index') {
    const prevYr = items.find((x) => Number(x.year) === Number(latest.year) - 1 && x.period === latest.period);
    if (!prevYr) return null;
    const yoy = ((latestVal - Number(prevYr.value)) / Number(prevYr.value)) * 100;
    const prior = items[1];
    const priorYr = prior ? items.find((x) => Number(x.year) === Number(prior.year) - 1 && x.period === prior.period) : null;
    const priorYoy = (prior && priorYr) ? ((Number(prior.value) - Number(priorYr.value)) / Number(priorYr.value)) * 100 : null;
    return {
      indicator: label,
      series_id: seriesId,
      value: Number(yoy.toFixed(2)),
      previous_value: priorYoy !== null ? Number(priorYoy.toFixed(2)) : null,
      unit: '%',
      period: latestMonth,
      frequency: 'monthly (YoY)',
      raw_index: latestVal,
      source: 'US Bureau of Labor Statistics (BLS)',
      source_url: `https://data.bls.gov/timeseries/${seriesId}`,
    };
  }

  const prev = items[1] || null;
  return {
    indicator: label,
    series_id: seriesId,
    value: Number(latestVal.toFixed(2)),
    previous_value: prev ? Number(Number(prev.value).toFixed(2)) : null,
    unit,
    period: latestMonth,
    frequency: 'monthly',
    source: 'US Bureau of Labor Statistics (BLS)',
    source_url: `https://data.bls.gov/timeseries/${seriesId}`,
  };
}

// 2. Official NY Fed Markets API (daily EFFR + Federal Funds Target Range)
async function fetchUsFedFunds() {
  const d = await fetchJsonTimeout('https://markets.newyorkfed.org/api/rates/unsecured/effr/last/1.json', {
    headers: { Accept: 'application/json', 'User-Agent': 'WebinStudioMacro/3.0' },
    cf: { cacheTtl: 1800 },
  }, 4500);
  const ref = d?.refRates?.[0];
  if (!ref) return null;
  return {
    indicator: 'US Federal Funds Target Range & Effective Rate (EFFR)',
    series_id: 'EFFR',
    value: Number(ref.percentRate),
    target_range_low: ref.targetRateFrom ?? null,
    target_range_high: ref.targetRateTo ?? null,
    unit: '%',
    period: ref.effectiveDate,
    frequency: 'daily',
    source: 'Federal Reserve Bank of New York',
    source_url: 'https://www.newyorkfed.org/markets/reference-rates/effr',
  };
}

// 3. Official ECB Data Portal API (Deposit Rate & Euro Area HICP YoY!)
async function fetchEcbSeries(flow, key, label, unit, freq) {
  const url = `https://data-api.ecb.europa.eu/service/data/${flow}/${key}?lastNObservations=2&format=jsondata`;
  const d = await fetchJsonTimeout(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'WebinStudioMacro/3.0' },
    cf: { cacheTtl: 3600 },
  }, 7500);
  const seriesObj = d?.dataSets?.[0]?.series;
  if (!seriesObj) return null;
  const first = Object.values(seriesObj)[0];
  const obs = first?.observations || {};
  const timeVals = d?.structure?.dimensions?.observation?.[0]?.values || [];
  const keys = Object.keys(obs).map(Number).sort((a, b) => a - b);
  if (!keys.length) return null;
  const lastIdx = keys[keys.length - 1];
  const prevIdx = keys.length >= 2 ? keys[keys.length - 2] : null;
  const val = Number(obs[String(lastIdx)]?.[0]);
  if (!Number.isFinite(val)) return null;
  const prevVal = prevIdx !== null ? Number(obs[String(prevIdx)]?.[0]) : null;
  return {
    indicator: label,
    series_id: `${flow}/${key}`,
    value: Number(val.toFixed(2)),
    previous_value: Number.isFinite(prevVal) ? Number(prevVal.toFixed(2)) : null,
    unit,
    period: timeVals[lastIdx]?.id || null,
    frequency: freq,
    source: 'European Central Bank (ECB Data Portal)',
    source_url: 'https://data.ecb.europa.eu',
  };
}

// 4. Official Eurostat REST JSON API (monthly EU/country unemployment & HICP)
async function fetchEurostatHicp(euGeo, countryName) {
  const geo = euGeo === 'EA20' ? 'EA' : euGeo;
  const url = `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_manr?geo=${encodeURIComponent(geo)}&coicop=CP00&lastTimePeriod=2`;
  const d = await fetchJsonTimeout(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'WebinStudioMacro/3.0' },
    cf: { cacheTtl: 3600 },
  }, 5500);
  if (!d?.value || !d?.dimension?.time?.category?.index) return null;
  const entries = Object.entries(d.dimension.time.category.index)
    .map(([period, idx]) => ({ period, val: d.value[String(idx)] }))
    .filter((x) => Number.isFinite(Number(x.val)))
    .sort((a, b) => a.period.localeCompare(b.period));
  if (!entries.length) return null;
  const last = entries[entries.length - 1];
  const prev = entries.length >= 2 ? entries[entries.length - 2] : null;
  return {
    indicator: 'HICP Inflation (YoY %)',
    series_id: `eurostat:prc_hicp_manr:${geo}`,
    value: Number(Number(last.val).toFixed(2)),
    previous_value: prev ? Number(Number(prev.val).toFixed(2)) : null,
    unit: '%',
    period: last.period,
    frequency: 'monthly (YoY)',
    source: 'Eurostat',
    source_url: 'https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_manr/default/table',
  };
}

async function fetchEurostatUnemployment(euGeo, countryName) {
  const url = `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/une_rt_m?geo=${encodeURIComponent(euGeo)}&sex=T&age=TOTAL&s_adj=SA&unit=PC_ACT&lastTimePeriod=2`;
  const d = await fetchJsonTimeout(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'WebinStudioMacro/3.0' },
    cf: { cacheTtl: 3600 },
  }, 5500);
  if (!d?.value || !d?.dimension?.time?.category?.index) return null;
  const timeIndex = d.dimension.time.category.index;
  const entries = Object.entries(timeIndex)
    .map(([period, idx]) => ({ period, val: d.value[String(idx)] }))
    .filter((x) => Number.isFinite(Number(x.val)))
    .sort((a, b) => a.period.localeCompare(b.period));
  if (!entries.length) return null;
  const last = entries[entries.length - 1];
  const prev = entries.length >= 2 ? entries[entries.length - 2] : null;
  return {
    indicator: 'Harmonized Unemployment Rate (monthly SA)',
    series_id: `eurostat:une_rt_m:${euGeo}`,
    value: Number(Number(last.val).toFixed(2)),
    previous_value: prev ? Number(Number(prev.val).toFixed(2)) : null,
    unit: '%',
    period: last.period,
    frequency: 'monthly',
    source: 'Eurostat',
    source_url: 'https://ec.europa.eu/eurostat/databrowser/view/une_rt_m/default/table',
  };
}

// 5. World Bank Open Data API v2
async function fetchWorldBank(iso, wbMeta, targetYear = null) {
  const wbUrl = `https://api.worldbank.org/v2/country/${encodeURIComponent(iso)}/indicator/${encodeURIComponent(wbMeta.code)}?format=json&per_page=15`;
  const data = await fetchJsonTimeout(wbUrl, {
    headers: { Accept: 'application/json', 'User-Agent': 'WebinStudioMacro/3.0' },
    cf: { cacheTtl: 3600 },
  }, 5000);
  const rows = Array.isArray(data?.[1]) ? data[1] : [];
  const valid = rows.filter((x) => x && x.value !== null && x.value !== undefined);
  if (!valid.length) return null;
  const chosen = targetYear ? (valid.find((x) => String(x.date) === String(targetYear)) || valid[0]) : valid[0];
  const idx = valid.indexOf(chosen);
  const prev = valid[idx + 1] || null;
  const val = Number(chosen.value);
  return {
    indicator: chosen.indicator?.value || wbMeta.label,
    series_id: wbMeta.code,
    value: wbMeta.unit === 'USD' && val > 1e6 ? Math.round(val) : Number(val.toFixed(2)),
    previous_value: prev ? (wbMeta.unit === 'USD' && Number(prev.value) > 1e6 ? Math.round(Number(prev.value)) : Number(Number(prev.value).toFixed(2))) : null,
    unit: wbMeta.unit,
    period: String(chosen.date),
    frequency: 'annual',
    source: 'World Bank Open Data (WDI)',
    source_url: wbUrl,
  };
}

// 6. IMF DataMapper fallback (for countries/indicators where World Bank has gaps, e.g. debt/unemployment)
async function fetchImf(iso, imfCode, label, unit, targetYear = null) {
  if (!imfCode) return null;
  const url = `https://www.imf.org/external/datamapper/api/v1/${encodeURIComponent(imfCode)}/${encodeURIComponent(iso)}`;
  const d = await fetchJsonTimeout(url, { headers: { Accept: 'application/json', 'User-Agent': 'WebinStudioMacro/3.0' }, cf: { cacheTtl: 3600 } }, 4500);
  const series = d?.values?.[imfCode]?.[iso];
  if (!series || typeof series !== 'object') return null;
  const curYr = new Date().getUTCFullYear();
  const yrs = Object.keys(series).filter((y) => Number(y) <= curYr && Number.isFinite(Number(series[y]))).sort();
  if (!yrs.length) return null;
  const chosenYr = (targetYear && series[targetYear] !== undefined) ? targetYear : yrs[yrs.length - 1];
  const idx = yrs.indexOf(chosenYr);
  const prevYr = idx > 0 ? yrs[idx - 1] : null;
  return {
    indicator: label,
    series_id: `IMF:${imfCode}`,
    value: Number(Number(series[chosenYr]).toFixed(2)),
    previous_value: prevYr ? Number(Number(series[prevYr]).toFixed(2)) : null,
    unit,
    period: chosenYr,
    frequency: 'annual (IMF WEO)',
    source: 'International Monetary Fund (IMF DataMapper)',
    source_url: url,
  };
}

function formatMetricSentence(countryName, m) {
  let valStr = `${m.value} ${m.unit}`;
  if (m.unit === '%' || m.unit === '% of GDP') valStr = `${m.value}%${m.unit === '% of GDP' ? ' of GDP' : ''}`;
  else if (m.unit === 'USD' && m.value >= 1e12) valStr = `$${(m.value / 1e12).toFixed(2)} trillion USD`;
  else if (m.unit === 'USD' && m.value >= 1e9) valStr = `$${(m.value / 1e9).toFixed(2)} billion USD`;
  else if (m.unit === 'USD') valStr = `$${Number(m.value).toLocaleString('en-US')} USD`;
  else if (m.unit === 'people') valStr = `${Math.round(m.value).toLocaleString('en-US')}`;

  if (m.target_range_low !== undefined && m.target_range_high !== undefined && m.target_range_low !== null && m.target_range_high !== null) {
    return `${m.indicator} (${m.period}): target range ${m.target_range_low}%–${m.target_range_high}%, effective rate (EFFR) ${m.value}% [${m.source}]`;
  }
  const prevNote = (m.previous_value !== null && m.previous_value !== undefined)
    ? ` (prior: ${m.previous_value}${m.unit === '%' ? '%' : ''})`
    : '';
  return `${countryName} ${m.indicator} (${m.period}, ${m.frequency}): ${valStr}${prevNote} [${m.source}]`;
}

export async function handleMacroRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  const countryRaw = url.searchParams.get('country') || body.country || url.searchParams.get('region') || body.region || '';
  const indRaw = url.searchParams.get('indicator') || body.indicator || '';
  const queryRaw = url.searchParams.get('query') || url.searchParams.get('question') || body.query || body.question || `${countryRaw} ${indRaw}`.trim();

  const country = resolveCountry(countryRaw, queryRaw);
  const reqIndicators = detectRequestedIndicators(indRaw, queryRaw);
  const yrMatch = String(queryRaw).match(/\b(19\d{2}|20[01]\d|202[0-5])\b/);
  const historicalYear = yrMatch ? yrMatch[1] : null;

  const results = await Promise.all(
    reqIndicators.slice(0, 4).map(async (req) => {
      if (req.type === 'wb_exact') {
        return fetchWorldBank(country.iso, req, historicalYear);
      }

      // Live high-frequency official agencies when asking for latest (not historical year)
      if (!historicalYear) {
        if (country.iso === 'USA') {
          if (req.type === 'inflation') {
            const bls = await fetchBlsSeries('CUSR0000SA0', 'yoy_index', 'US CPI-U Inflation (YoY %)', '%');
            if (bls) return bls;
          }
          if (req.type === 'core_cpi') {
            const bls = await fetchBlsSeries('CUSR0000SA0L1E', 'yoy_index', 'US Core CPI Inflation ex Food & Energy (YoY %)', '%');
            if (bls) return bls;
          }
          if (req.type === 'unemployment') {
            const bls = await fetchBlsSeries('LNS14000000', 'latest', 'US Unemployment Rate (monthly SA)', '%');
            if (bls) return bls;
          }
          if (req.type === 'policy_rate') {
            const ff = await fetchUsFedFunds();
            if (ff) return ff;
          }
        }

        if (country.iso === 'EMU' || country.iso === 'EUU') {
          if (req.type === 'policy_rate') {
            const ecb = await fetchEcbSeries('FM', 'B.U2.EUR.4F.KR.DFR.LEV', 'ECB Deposit Facility Rate', '%', 'daily');
            if (ecb) return ecb;
            // Fallback to ECB Main Refinancing Rate
            const mrr = await fetchEcbSeries('FM', 'B.U2.EUR.4F.KR.MRR_FR.LEV', 'ECB Main Refinancing Rate', '%', 'daily');
            if (mrr) return mrr;
          }
          if (req.type === 'inflation') {
            const [ecbHicp, esHicp] = await Promise.all([
              fetchEcbSeries('ICP', 'M.U2.N.000000.4.ANR', 'Euro Area HICP Inflation (YoY %)', '%', 'monthly (YoY)'),
              fetchEurostatHicp('EA', country.name),
            ]);
            if (ecbHicp) return ecbHicp;
            if (esHicp) return esHicp;
          }
        }

        if (req.type === 'inflation' && country.eu && country.iso !== 'EMU' && country.iso !== 'EUU') {
          const esH = await fetchEurostatHicp(country.eu, country.name);
          if (esH) return esH;
        }

        if (req.type === 'unemployment' && country.eu) {
          const es = await fetchEurostatUnemployment(country.eu, country.name);
          if (es) return es;
        }
      }

      // World Bank Open Data API v2
      const wbKey = WB_INDICATORS[req.type] ? req.type : (req.type === 'core_cpi' ? 'inflation' : (req.type === 'policy_rate' ? 'real_interest' : 'gdp_growth'));
      const wbMeta = WB_INDICATORS[wbKey];
      const wb = await fetchWorldBank(country.iso, wbMeta, historicalYear);
      if (wb) return wb;

      // IMF DataMapper fallback
      if (wbMeta.imf) {
        const imf = await fetchImf(country.iso, wbMeta.imf, wbMeta.label, wbMeta.unit, historicalYear);
        if (imf) return imf;
      }

      return null;
    })
  );

  const valid = results.filter(Boolean);
  if (!valid.length) {
    const [fb1, fb2] = await Promise.all([
      fetchWorldBank(country.iso, WB_INDICATORS.inflation, historicalYear),
      fetchWorldBank(country.iso, WB_INDICATORS.gdp_growth, historicalYear),
    ]);
    if (fb1) valid.push(fb1);
    if (fb2) valid.push(fb2);
  }

  if (!valid.length) {
    return json({
      verdict: 'not_covered',
      country: country.name,
      country_code: country.iso,
      indicators: [],
      confidence: 0.75,
      as_of: new Date().toISOString(),
      answer: `Official macroeconomic data for ${country.name} (${country.iso}) on the requested indicator (${reqIndicators.map((r) => r.type).join(', ')}) was not returned by BLS, NY Fed, ECB, Eurostat, World Bank, or IMF.`,
    });
  }

  const primary = valid[0];
  const sentences = valid.map((m) => formatMetricSentence(country.name, m));

  return json({
    verdict: 'reported',
    country: country.name,
    country_code: country.iso,
    country_iso: country.iso,
    indicator: primary.indicator,
    indicator_code: primary.series_id,
    value: primary.value,
    unit: primary.unit,
    period: primary.period,
    frequency: primary.frequency,
    indicators: valid,
    sources: [...new Set(valid.map((v) => v.source_url))],
    confidence: 0.96,
    as_of: new Date().toISOString(),
    answer: `${sentences.join('. ')}.`,
  });
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ ok: true, service: 'webin-macro-worldbank' });
    return handleMacroRequest(request);
  },
};
