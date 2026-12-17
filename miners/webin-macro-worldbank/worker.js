// Webin Studio — Telegraph Protocol Season II Part 2: Worker #13
// World Bank Open Data Macroeconomic Indicator Oracle
// Mission 16 (Business & Commerce) + Mission 03 (Institutional Markets) + Mission 08 (Commodities)
// Intents: MACRO_ECONOMIC_INDICATOR_GENERAL
// Authoritative public source: api.worldbank.org/v2 (official World Bank Open Data API, no API key)

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

const COUNTRY_MAP = {
  us: 'USA', usa: 'USA', 'united states': 'USA', america: 'USA',
  uk: 'GBR', gb: 'GBR', gbr: 'GBR', 'united kingdom': 'GBR', britain: 'GBR',
  de: 'DEU', deu: 'DEU', germany: 'DEU',
  fr: 'FRA', fra: 'FRA', france: 'FRA',
  jp: 'JPN', jpn: 'JPN', japan: 'JPN',
  kr: 'KOR', kor: 'KOR', korea: 'KOR', 'south korea': 'KOR',
  cn: 'CHN', chn: 'CHN', china: 'CHN',
  in: 'IND', ind: 'IND', india: 'IND',
  ca: 'CAN', can: 'CAN', canada: 'CAN',
  au: 'AUS', aus: 'AUS', australia: 'AUS',
  br: 'BRA', bra: 'BRA', brazil: 'BRA',
  mx: 'MEX', mxn: 'MEX', mexico: 'MEX',
  sg: 'SGP', sgp: 'SGP', singapore: 'SGP',
  nl: 'NLD', nld: 'NLD', netherlands: 'NLD',
  pl: 'POL', pol: 'POL', poland: 'POL',
  it: 'ITA', ita: 'ITA', italy: 'ITA',
  es: 'ESP', esp: 'ESP', spain: 'ESP',
  ch: 'CHE', che: 'CHE', switzerland: 'CHE',
  se: 'SWE', swe: 'SWE', sweden: 'SWE',
  eu: 'EUU', eurozone: 'EMU', 'euro area': 'EMU', world: 'WLD', global: 'WLD',
};

const INDICATORS = [
  { keys: ['inflation', 'cpi', 'consumer price'], code: 'FP.CPI.TOTL.ZG', label: 'Inflation, consumer prices (annual %)', unit: '%' },
  { keys: ['gdp growth', 'growth'], code: 'NY.GDP.MKTP.KD.ZG', label: 'GDP growth (annual %)', unit: '%' },
  { keys: ['gdp per capita'], code: 'NY.GDP.PCAP.CD', label: 'GDP per capita (current US$)', unit: 'USD' },
  { keys: ['gdp'], code: 'NY.GDP.MKTP.CD', label: 'GDP (current US$)', unit: 'USD' },
  { keys: ['unemployment', 'jobless'], code: 'SL.UEM.TOTL.ZS', label: 'Unemployment, total (% of total labor force)', unit: '%' },
  { keys: ['export', 'exports'], code: 'NE.EXP.GNFS.ZS', label: 'Exports of goods and services (% of GDP)', unit: '% of GDP' },
  { keys: ['import', 'imports'], code: 'NE.IMP.GNFS.ZS', label: 'Imports of goods and services (% of GDP)', unit: '% of GDP' },
  { keys: ['trade'], code: 'NE.TRD.GNFS.ZS', label: 'Trade (% of GDP)', unit: '% of GDP' },
  { keys: ['population'], code: 'SP.POP.TOTL', label: 'Population, total', unit: 'people' },
  { keys: ['interest', 'lending'], code: 'FR.INR.RINR', label: 'Real interest rate (%)', unit: '%' },
  { keys: ['renewable', 'energy', 'electricity'], code: 'EG.FEC.RNEW.ZS', label: 'Renewable energy consumption (% of total final energy)', unit: '%' },
  { keys: ['debt', 'govt debt'], code: 'GC.DOD.TOTL.GD.ZS', label: 'Central government debt, total (% of GDP)', unit: '% of GDP' },
];

function resolveCountry(raw) {
  const s = String(raw || '').toLowerCase();
  for (const [k, iso] of Object.entries(COUNTRY_MAP)) {
    if (new RegExp(`\\b${k.replace(/\s+/g, '\\s+')}\\b`, 'i').test(s)) return iso;
  }
  const isoMatch = String(raw || '').match(/\b([A-Z]{2,3})\b/);
  if (isoMatch) {
    const low = isoMatch[1].toLowerCase();
    return COUNTRY_MAP[low] || isoMatch[1];
  }
  return 'USA';
}

function resolveIndicator(rawInd, rawQuery) {
  const exactCode = String(rawInd || '').trim();
  if (/^[A-Z]{2}\.[A-Z0-9.]+$/.test(exactCode)) {
    return { code: exactCode, label: exactCode, unit: 'official_unit' };
  }
  const combined = `${rawInd || ''} ${rawQuery || ''}`.toLowerCase();
  for (const item of INDICATORS) {
    if (item.keys.some((k) => combined.includes(k))) return item;
  }
  return INDICATORS[0]; // default CPI inflation
}

export async function handleMacroRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  const countryRaw = url.searchParams.get('country') || body.country || url.searchParams.get('query') || body.query || 'USA';
  const indRaw = url.searchParams.get('indicator') || body.indicator || '';
  const queryRaw = url.searchParams.get('query') || body.query || '';

  const iso = resolveCountry(countryRaw);
  const ind = resolveIndicator(indRaw, queryRaw);

  const wbUrl = `https://api.worldbank.org/v2/country/${encodeURIComponent(iso)}/indicator/${encodeURIComponent(ind.code)}?format=json&per_page=10`;
  const r = await fetch(wbUrl, { headers: { Accept: 'application/json', 'User-Agent': 'WebinTelegraphMacro/1.0' } });
  if (!r.ok) {
    return json({ error: `World Bank API returned HTTP ${r.status} for ${iso}/${ind.code}` }, 502);
  }
  const data = await r.json();
  const rows = Array.isArray(data?.[1]) ? data[1] : [];
  const valid = rows.filter((x) => x && x.value !== null && x.value !== undefined);
  if (valid.length === 0) {
    return json({ error: `No non-null World Bank observations found for country=${iso}, indicator=${ind.code}` }, 404);
  }

  const latest = valid[0];
  const prev = valid[1] || null;
  const series = valid.slice(0, 6).map((x) => ({
    year: x.date,
    value: Number(Number(x.value).toFixed(4)),
  }));
  const countryName = latest.country?.value || iso;
  const indicatorName = latest.indicator?.value || ind.label;
  const formattedVal = ind.unit === 'USD' && latest.value > 1e9
    ? `$${(latest.value / 1e12).toFixed(3)} trillion USD ($${Math.round(latest.value).toLocaleString('en-US')})`
    : `${Number(latest.value).toFixed(2)} ${ind.unit}`;
  const yoyNote = prev
    ? ` (previous year ${prev.date}: ${ind.unit === 'USD' && prev.value > 1e9 ? `$${(prev.value / 1e12).toFixed(3)}T` : `${Number(prev.value).toFixed(2)} ${ind.unit}`})`
    : '';

  return json({
    country_iso: iso,
    country_name: countryName,
    indicator_code: ind.code,
    indicator_name: indicatorName,
    unit: ind.unit,
    latest_year: latest.date,
    latest_value: latest.value,
    recent_series: series,
    source_url: wbUrl,
    as_of: new Date().toISOString(),
    answer: `World Bank Open Data (${ind.code}) for ${countryName}: ${indicatorName} in ${latest.date} is ${formattedVal}${yoyNote}. Recent annual series: ${series.slice(0, 4).map((s) => `${s.year}=${s.value}`).join(', ')}.`,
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
