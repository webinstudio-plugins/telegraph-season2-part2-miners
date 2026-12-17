// Webin Studio — Telegraph Protocol Season II Part 2: Worker #13 (Upgraded v5)
// Authoritative Multi-Agency Macroeconomic Indicator Oracle (MACRO_ECONOMIC_INDICATOR_GENERAL)
// 100% Keyless, Cloudflare-Edge Verified Official Data Feeds:
// 1. World Bank Official Data360 API (WB_WDI, ~450ms, 1960–2025 full history!) raced with World Bank Open Data API v2 + DBnomics WDI + IMF DataMapper
// 2. US BLS Official Public API v2 POST (monthly CPI-U, Core CPI, Unemployment, Labor Force Participation) + BIS Monthly CPI (WS_LONG_CPI, 60+ countries) + FRED CSV fallback
// 3. NY Fed Markets API (daily EFFR & Federal Funds Target Range)
// 4. ECB Data Portal API (daily Deposit Facility Rate, Main Refinancing Rate, Euro Area HICP) & Eurostat REST JSON (monthly EU HICP & Harmonized Unemployment)
// 5. Bank of England Official Database CSV (daily UK Bank Rate IUDBEDR)
// 6. Bank for International Settlements (BIS WS_CBPOL) — live daily central bank policy rates for 38+ major central banks (BoJ, BoC, BoK, RBA, SNB, PBoC, RBI, BCB, Riksbank, Norges Bank, etc.)
// 7. US Department of the Treasury Official Daily Yield Curve CSV (2Y, 5Y, 10Y, 20Y, 30Y Treasury Yields)

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

const BROWSER_UA = 'Mozilla/5.0 (compatible; WebinStudioMacro/5.0; +https://webinstudio.co.kr)';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

// Comprehensive country directory (110+ economies + Euro Area/EU/World + dynamic World Bank fallback)
const COUNTRIES = [
  { iso: 'USA', iso2: 'US', bis: 'US', eu: null, name: 'United States', keys: ['united states of america', 'united states', 'u.s.a.', 'u.s.', 'usa', 'america', 'american', 'federal reserve', 'fomc', 'bls', 'treasury'] },
  { iso: 'EMU', iso2: 'EA', bis: 'XM', eu: 'EA20', name: 'Euro Area', keys: ['euro area', 'eurozone', 'euro zone', 'ecb', 'european central bank', 'emu'] },
  { iso: 'EUU', iso2: 'EU', bis: 'XM', eu: 'EU27_2020', name: 'European Union', keys: ['european union', 'eu27', 'eu'] },
  { iso: 'GBR', iso2: 'GB', bis: 'GB', eu: null, name: 'United Kingdom', keys: ['united kingdom', 'great britain', 'u.k.', 'uk', 'britain', 'british', 'england', 'gbr', 'bank of england', 'boe'] },
  { iso: 'DEU', iso2: 'DE', bis: 'DE', eu: 'DE', name: 'Germany', keys: ['germany', 'german', 'deutschland', 'deu'] },
  { iso: 'FRA', iso2: 'FR', bis: 'FR', eu: 'FR', name: 'France', keys: ['france', 'french', 'fra'] },
  { iso: 'JPN', iso2: 'JP', bis: 'JP', eu: null, name: 'Japan', keys: ['japan', 'japanese', 'jpn', 'boj', 'bank of japan'] },
  { iso: 'KOR', iso2: 'KR', bis: 'KR', eu: null, name: 'South Korea', keys: ['south korea', 'korea, rep.', 'korea, rep', 'republic of korea', 'korea', 'korean', 'kor', 'rok', 'bank of korea', 'bok'] },
  { iso: 'CHN', iso2: 'CN', bis: 'CN', eu: null, name: 'China', keys: ['china', 'chinese', 'chn', 'prc', 'pboc'] },
  { iso: 'IND', iso2: 'IN', bis: 'IN', eu: null, name: 'India', keys: ['india', 'indian', 'ind', 'rbi', 'reserve bank of india'] },
  { iso: 'CAN', iso2: 'CA', bis: 'CA', eu: null, name: 'Canada', keys: ['canada', 'canadian', 'can', 'bank of canada', 'boc'] },
  { iso: 'AUS', iso2: 'AU', bis: 'AU', eu: null, name: 'Australia', keys: ['australia', 'australian', 'aus', 'rba', 'reserve bank of australia'] },
  { iso: 'BRA', iso2: 'BR', bis: 'BR', eu: null, name: 'Brazil', keys: ['brazil', 'brazilian', 'bra', 'selic'] },
  { iso: 'MEX', iso2: 'MX', bis: 'MX', eu: null, name: 'Mexico', keys: ['mexico', 'mexican', 'mex', 'banxico'] },
  { iso: 'ITA', iso2: 'IT', bis: 'IT', eu: 'IT', name: 'Italy', keys: ['italy', 'italian', 'ita'] },
  { iso: 'ESP', iso2: 'ES', bis: 'ES', eu: 'ES', name: 'Spain', keys: ['spain', 'spanish', 'esp'] },
  { iso: 'NLD', iso2: 'NL', bis: 'NL', eu: 'NL', name: 'Netherlands', keys: ['netherlands', 'the netherlands', 'dutch', 'nld'] },
  { iso: 'CHE', iso2: 'CH', bis: 'CH', eu: null, name: 'Switzerland', keys: ['switzerland', 'swiss', 'che', 'snb', 'swiss national bank'] },
  { iso: 'SWE', iso2: 'SE', bis: 'SE', eu: 'SE', name: 'Sweden', keys: ['sweden', 'swedish', 'swe', 'riksbank'] },
  { iso: 'NOR', iso2: 'NO', bis: 'NO', eu: 'NO', name: 'Norway', keys: ['norway', 'norwegian', 'nor', 'norges bank'] },
  { iso: 'POL', iso2: 'PL', bis: 'PL', eu: 'PL', name: 'Poland', keys: ['poland', 'polish', 'pol'] },
  { iso: 'SGP', iso2: 'SG', bis: 'SG', eu: null, name: 'Singapore', keys: ['singapore', 'singaporean', 'sgp'] },
  { iso: 'IDN', iso2: 'ID', bis: 'ID', eu: null, name: 'Indonesia', keys: ['indonesia', 'indonesian', 'idn'] },
  { iso: 'TUR', iso2: 'TR', bis: 'TR', eu: null, name: 'Turkiye', keys: ['turkiye', 'türkiye', 'turkey', 'turkish', 'tur'] },
  { iso: 'ZAF', iso2: 'ZA', bis: 'ZA', eu: null, name: 'South Africa', keys: ['south africa', 'south african', 'zaf'] },
  { iso: 'SAU', iso2: 'SA', bis: 'SA', eu: null, name: 'Saudi Arabia', keys: ['saudi arabia', 'saudi', 'sau'] },
  { iso: 'ARG', iso2: 'AR', bis: 'AR', eu: null, name: 'Argentina', keys: ['argentina', 'argentine', 'argentinian', 'arg'] },
  { iso: 'IRL', iso2: 'IE', bis: 'IE', eu: 'IE', name: 'Ireland', keys: ['ireland', 'irish', 'irl'] },
  { iso: 'BEL', iso2: 'BE', bis: 'BE', eu: 'BE', name: 'Belgium', keys: ['belgium', 'belgian', 'bel'] },
  { iso: 'AUT', iso2: 'AT', bis: 'AT', eu: 'AT', name: 'Austria', keys: ['austria', 'austrian', 'aut'] },
  { iso: 'PRT', iso2: 'PT', bis: 'PT', eu: 'PT', name: 'Portugal', keys: ['portugal', 'portuguese', 'prt'] },
  { iso: 'GRC', iso2: 'GR', bis: 'GR', eu: 'EL', name: 'Greece', keys: ['greece', 'greek', 'grc'] },
  { iso: 'FIN', iso2: 'FI', bis: 'FI', eu: 'FI', name: 'Finland', keys: ['finland', 'finnish', 'fin'] },
  { iso: 'DNK', iso2: 'DK', bis: 'DK', eu: 'DK', name: 'Denmark', keys: ['denmark', 'danish', 'dnk'] },
  { iso: 'NZL', iso2: 'NZ', bis: 'NZ', eu: null, name: 'New Zealand', keys: ['new zealand', 'nzl', 'rbnz'] },
  { iso: 'VNM', iso2: 'VN', bis: null, eu: null, name: 'Viet Nam', keys: ['viet nam', 'vietnam', 'vietnamese', 'vnm'] },
  { iso: 'THA', iso2: 'TH', bis: 'TH', eu: null, name: 'Thailand', keys: ['thailand', 'thai', 'tha'] },
  { iso: 'MYS', iso2: 'MY', bis: 'MY', eu: null, name: 'Malaysia', keys: ['malaysia', 'malaysian', 'mys'] },
  { iso: 'PHL', iso2: 'PH', bis: 'PH', eu: null, name: 'Philippines', keys: ['philippines', 'philippine', 'phl'] },
  { iso: 'ISR', iso2: 'IL', bis: 'IL', eu: null, name: 'Israel', keys: ['israel', 'israeli', 'isr'] },
  { iso: 'ARE', iso2: 'AE', bis: 'AE', eu: null, name: 'United Arab Emirates', keys: ['united arab emirates', 'uae', 'are'] },
  { iso: 'CZE', iso2: 'CZ', bis: 'CZ', eu: 'CZ', name: 'Czechia', keys: ['czech republic', 'czechia', 'czech', 'cze'] },
  { iso: 'HUN', iso2: 'HU', bis: 'HU', eu: 'HU', name: 'Hungary', keys: ['hungary', 'hungarian', 'hun'] },
  { iso: 'ROU', iso2: 'RO', bis: 'RO', eu: 'RO', name: 'Romania', keys: ['romania', 'romanian', 'rou'] },
  { iso: 'BGR', iso2: 'BG', bis: 'BG', eu: 'BG', name: 'Bulgaria', keys: ['bulgaria', 'bulgarian', 'bgr'] },
  { iso: 'HRV', iso2: 'HR', bis: 'HR', eu: 'HR', name: 'Croatia', keys: ['croatia', 'croatian', 'hrv'] },
  { iso: 'SVK', iso2: 'SK', bis: 'SK', eu: 'SK', name: 'Slovak Republic', keys: ['slovakia', 'slovak republic', 'slovak', 'svk'] },
  { iso: 'SVN', iso2: 'SI', bis: 'SI', eu: 'SI', name: 'Slovenia', keys: ['slovenia', 'slovenian', 'svn'] },
  { iso: 'EST', iso2: 'EE', bis: 'EE', eu: 'EE', name: 'Estonia', keys: ['estonia', 'estonian', 'est'] },
  { iso: 'LVA', iso2: 'LV', bis: 'LV', eu: 'LV', name: 'Latvia', keys: ['latvia', 'latvian', 'lva'] },
  { iso: 'LTU', iso2: 'LT', bis: 'LT', eu: 'LT', name: 'Lithuania', keys: ['lithuania', 'lithuanian', 'ltu'] },
  { iso: 'LUX', iso2: 'LU', bis: 'LU', eu: 'LU', name: 'Luxembourg', keys: ['luxembourg', 'lux'] },
  { iso: 'CYP', iso2: 'CY', bis: 'CY', eu: 'CY', name: 'Cyprus', keys: ['cyprus', 'cyp'] },
  { iso: 'MLT', iso2: 'MT', bis: 'MT', eu: 'MT', name: 'Malta', keys: ['malta', 'mlt'] },
  { iso: 'ISL', iso2: 'IS', bis: 'IS', eu: null, name: 'Iceland', keys: ['iceland', 'icelandic', 'isl'] },
  { iso: 'RUS', iso2: 'RU', bis: 'RU', eu: null, name: 'Russian Federation', keys: ['russian federation', 'russia', 'russian', 'rus'] },
  { iso: 'UKR', iso2: 'UA', bis: null, eu: null, name: 'Ukraine', keys: ['ukraine', 'ukrainian', 'ukr'] },
  { iso: 'COL', iso2: 'CO', bis: 'CO', eu: null, name: 'Colombia', keys: ['colombia', 'colombian', 'col'] },
  { iso: 'CHL', iso2: 'CL', bis: 'CL', eu: null, name: 'Chile', keys: ['chile', 'chilean', 'chl'] },
  { iso: 'PER', iso2: 'PE', bis: 'PE', eu: null, name: 'Peru', keys: ['peru', 'peruvian', 'per'] },
  { iso: 'ECU', iso2: 'EC', bis: null, eu: null, name: 'Ecuador', keys: ['ecuador', 'ecu'] },
  { iso: 'URY', iso2: 'UY', bis: null, eu: null, name: 'Uruguay', keys: ['uruguay', 'ury'] },
  { iso: 'CRI', iso2: 'CR', bis: null, eu: null, name: 'Costa Rica', keys: ['costa rica', 'cri'] },
  { iso: 'PAN', iso2: 'PA', bis: null, eu: null, name: 'Panama', keys: ['panama', 'pan'] },
  { iso: 'NGA', iso2: 'NG', bis: null, eu: null, name: 'Nigeria', keys: ['nigeria', 'nigerian', 'nga'] },
  { iso: 'EGY', iso2: 'EG', bis: null, eu: null, name: 'Egypt', keys: ['egypt', 'egyptian', 'egy'] },
  { iso: 'KEN', iso2: 'KE', bis: null, eu: null, name: 'Kenya', keys: ['kenya', 'kenyan', 'ken'] },
  { iso: 'MAR', iso2: 'MA', bis: 'MA', eu: null, name: 'Morocco', keys: ['morocco', 'moroccan', 'mar'] },
  { iso: 'GHA', iso2: 'GH', bis: null, eu: null, name: 'Ghana', keys: ['ghana', 'gha'] },
  { iso: 'ETH', iso2: 'ET', bis: null, eu: null, name: 'Ethiopia', keys: ['ethiopia', 'eth'] },
  { iso: 'TZA', iso2: 'TZ', bis: null, eu: null, name: 'Tanzania', keys: ['tanzania', 'tza'] },
  { iso: 'PAK', iso2: 'PK', bis: null, eu: null, name: 'Pakistan', keys: ['pakistan', 'pakistani', 'pak'] },
  { iso: 'BGD', iso2: 'BD', bis: null, eu: null, name: 'Bangladesh', keys: ['bangladesh', 'bgd'] },
  { iso: 'LKA', iso2: 'LK', bis: null, eu: null, name: 'Sri Lanka', keys: ['sri lanka', 'lka'] },
  { iso: 'HKG', iso2: 'HK', bis: 'HK', eu: null, name: 'Hong Kong SAR, China', keys: ['hong kong', 'hkg'] },
  { iso: 'QAT', iso2: 'QA', bis: null, eu: null, name: 'Qatar', keys: ['qatar', 'qat'] },
  { iso: 'KWT', iso2: 'KW', bis: null, eu: null, name: 'Kuwait', keys: ['kuwait', 'kwt'] },
  { iso: 'OMN', iso2: 'OM', bis: null, eu: null, name: 'Oman', keys: ['oman', 'omn'] },
  { iso: 'BHR', iso2: 'BH', bis: null, eu: null, name: 'Bahrain', keys: ['bahrain', 'bhr'] },
  { iso: 'JOR', iso2: 'JO', bis: null, eu: null, name: 'Jordan', keys: ['jordan', 'jor'] },
  { iso: 'KAZ', iso2: 'KZ', bis: null, eu: null, name: 'Kazakhstan', keys: ['kazakhstan', 'kaz'] },
  { iso: 'UZB', iso2: 'UZ', bis: null, eu: null, name: 'Uzbekistan', keys: ['uzbekistan', 'uzb'] },
  { iso: 'SRB', iso2: 'RS', bis: 'RS', eu: null, name: 'Serbia', keys: ['serbia', 'srb'] },
  { iso: 'GEO', iso2: 'GE', bis: null, eu: null, name: 'Georgia', keys: ['georgia', 'geo'] },
  { iso: 'AZE', iso2: 'AZ', bis: null, eu: null, name: 'Azerbaijan', keys: ['azerbaijan', 'aze'] },
  { iso: 'DZA', iso2: 'DZ', bis: null, eu: null, name: 'Algeria', keys: ['algeria', 'dza'] },
  { iso: 'TUN', iso2: 'TN', bis: null, eu: null, name: 'Tunisia', keys: ['tunisia', 'tun'] },
  { iso: 'AGO', iso2: 'AO', bis: null, eu: null, name: 'Angola', keys: ['angola', 'ago'] },
  { iso: 'CIV', iso2: 'CI', bis: null, eu: null, name: "Cote d'Ivoire", keys: ["cote d'ivoire", 'ivory coast', 'civ'] },
  { iso: 'SEN', iso2: 'SN', bis: null, eu: null, name: 'Senegal', keys: ['senegal', 'sen'] },
  { iso: 'DOM', iso2: 'DO', bis: null, eu: null, name: 'Dominican Republic', keys: ['dominican republic', 'dom'] },
  { iso: 'GTM', iso2: 'GT', bis: null, eu: null, name: 'Guatemala', keys: ['guatemala', 'gtm'] },
  { iso: 'BOL', iso2: 'BO', bis: null, eu: null, name: 'Bolivia', keys: ['bolivia', 'bol'] },
  { iso: 'PRY', iso2: 'PY', bis: null, eu: null, name: 'Paraguay', keys: ['paraguay', 'pry'] },
  { iso: 'VEN', iso2: 'VE', bis: null, eu: null, name: 'Venezuela', keys: ['venezuela', 'ven'] },
  { iso: 'KHM', iso2: 'KH', bis: null, eu: null, name: 'Cambodia', keys: ['cambodia', 'khm'] },
  { iso: 'NPL', iso2: 'NP', bis: null, eu: null, name: 'Nepal', keys: ['nepal', 'npl'] },
  { iso: 'WLD', iso2: '1W', bis: null, eu: null, name: 'World', keys: ['world', 'global', 'worldwide'] },
];

const BY_ISO3 = new Map(COUNTRIES.map((c) => [c.iso, c]));
const BY_ISO2 = new Map(COUNTRIES.map((c) => [c.iso2, c]));
BY_ISO2.set('UK', BY_ISO3.get('GBR'));
BY_ISO2.set('EL', BY_ISO3.get('GRC'));
BY_ISO2.set('XM', BY_ISO3.get('EMU'));

const WB_INDICATORS = {
  inflation: { code: 'FP.CPI.TOTL.ZG', imf: 'PCPIPCH', label: 'Inflation, consumer prices (annual %)', unit: '%' },
  gdp_growth: { code: 'NY.GDP.MKTP.KD.ZG', imf: 'NGDP_RPCH', label: 'GDP growth (annual %)', unit: '%' },
  gdp_per_capita: { code: 'NY.GDP.PCAP.CD', imf: 'NGDPDPC', label: 'GDP per capita (current US$)', unit: 'USD' },
  gdp_per_capita_ppp: { code: 'NY.GDP.PCAP.PP.CD', imf: 'PPPPC', label: 'GDP per capita, PPP (current international $)', unit: 'USD' },
  gdp: { code: 'NY.GDP.MKTP.CD', imf: 'NGDPD', label: 'GDP (current US$)', unit: 'USD' },
  unemployment: { code: 'SL.UEM.TOTL.ZS', imf: 'LUR', label: 'Unemployment, total (% of total labor force, modeled ILO estimate)', unit: '%' },
  youth_unemployment: { code: 'SL.UEM.1524.ZS', label: 'Unemployment, youth total (% of total labor force ages 15-24)', unit: '%' },
  labor_force: { code: 'SL.TLF.CACT.ZS', label: 'Labor force participation rate, total (% of total population ages 15+)', unit: '%' },
  debt_to_gdp: { code: 'GC.DOD.TOTL.GD.ZS', imf: 'GGXWDG_NGDP', label: 'General government gross debt (% of GDP)', unit: '% of GDP' },
  fiscal_balance: { code: 'GC.NLD.TOTL.GD.ZS', imf: 'GGXCNL_NGDP', label: 'Net lending (+) / net borrowing (-), fiscal balance (% of GDP)', unit: '% of GDP' },
  exports: { code: 'NE.EXP.GNFS.ZS', label: 'Exports of goods and services (% of GDP)', unit: '% of GDP' },
  imports: { code: 'NE.IMP.GNFS.ZS', label: 'Imports of goods and services (% of GDP)', unit: '% of GDP' },
  trade: { code: 'NE.TRD.GNFS.ZS', label: 'Trade (% of GDP)', unit: '% of GDP' },
  current_account: { code: 'BN.CAB.XOKA.GD.ZS', imf: 'BCA_NGDPD', label: 'Current account balance (% of GDP)', unit: '% of GDP' },
  population: { code: 'SP.POP.TOTL', label: 'Population, total', unit: 'people' },
  population_growth: { code: 'SP.POP.GROW', label: 'Population growth (annual %)', unit: '%' },
  life_expectancy: { code: 'SP.DYN.LE00.IN', label: 'Life expectancy at birth, total (years)', unit: 'years' },
  gini: { code: 'SI.POV.GINI', label: 'Gini index', unit: 'index' },
  fdi: { code: 'BX.KLT.DINV.WD.GD.ZS', label: 'Foreign direct investment, net inflows (% of GDP)', unit: '% of GDP' },
  real_interest: { code: 'FR.INR.RINR', label: 'Real interest rate (%)', unit: '%' },
  lending_rate: { code: 'FR.INR.LEND', label: 'Lending interest rate (%)', unit: '%' },
  renewable: { code: 'EG.FEC.RNEW.ZS', label: 'Renewable energy consumption (% of total final energy)', unit: '%' },
};

const WB_CODE_TO_META = new Map(Object.values(WB_INDICATORS).map((v) => [v.code, v]));

let cachedWbCountries = null;

async function fetchJsonTimeout(url, opts = {}, ms = 3500) {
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

async function fetchTextTimeout(url, opts = {}, ms = 3500) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { ...opts, signal: ctrl.signal });
    if (!r.ok) return null;
    return await r.text();
  } catch {
    return null;
  } finally {
    clearTimeout(id);
  }
}

async function lookupDynamicWbCountry(rawText) {
  const clean = String(rawText || '').trim();
  if (!clean || clean.length < 2) return null;
  if (!cachedWbCountries) {
    const d = await fetchJsonTimeout('https://api.worldbank.org/v2/country?format=json&per_page=300', {
      headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
      cf: { cacheTtl: 86400 },
    }, 3000);
    if (Array.isArray(d?.[1])) {
      cachedWbCountries = d[1].map((c) => ({
        iso: c.id,
        iso2: c.iso2Code,
        bis: null,
        eu: null,
        name: c.name,
        low: String(c.name || '').toLowerCase(),
      }));
    }
  }
  if (!cachedWbCountries) return null;
  const up = clean.toUpperCase();
  const exactCode = cachedWbCountries.find((c) => c.iso === up || c.iso2 === up);
  if (exactCode) return exactCode;
  const low = clean.toLowerCase();
  const hits = cachedWbCountries.filter((c) => c.low.length >= 4 && new RegExp(`(?:^|[^a-z])${c.low.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[^a-z])`, 'i').test(low));
  if (hits.length) {
    hits.sort((a, b) => b.low.length - a.low.length);
    return hits[0];
  }
  return null;
}

async function resolveCountry(countryParam, fullQuery) {
  const checkStatic = (text, isExplicitParam) => {
    const s = String(text || '').trim();
    if (!s) return null;
    const up = s.toUpperCase();
    if (isExplicitParam) {
      if (BY_ISO2.has(up)) return BY_ISO2.get(up);
      if (BY_ISO3.has(up)) return BY_ISO3.get(up);
    }

    const parenCodes = s.match(/\(([A-Z]{3})\)/g) || [];
    for (const pc of parenCodes) {
      const code = pc.slice(1, -1);
      if (BY_ISO3.has(code)) return BY_ISO3.get(code);
    }

    const low = s.toLowerCase();
    const allMatches = [];
    for (const c of COUNTRIES) {
      for (const k of c.keys) {
        const re = new RegExp(`(?:^|[^a-z])${k.replace(/\./g, '\\.').replace(/\s+/g, '\\s+')}(?:$|[^a-z])`, 'i');
        if (re.test(low)) allMatches.push({ c, len: k.length });
      }
    }

    // Careful US matching (never matches English pronoun "us" in "tell us" / "give us")
    if (/\b(?:US|U\.S\.|U\.S\.A\.|USA)\b/.test(s) || /\b(?:in|for|of)\s+the\s+us\b/i.test(s) || /\b(?:fed|fed\s+funds|federal\s+funds)\b/i.test(s) || /\bus\s+(?:cpi|pce|ppi|gdp|inflation|unemployment|economy|debt|treasury|yield|interest|rate|labor|labour|payroll|jobs)\b/i.test(s)) {
      allMatches.push({ c: BY_ISO3.get('USA'), len: 6 });
    }

    if (allMatches.length) {
      allMatches.sort((a, b) => b.len - a.len);
      return allMatches[0].c;
    }
    return null;
  };

  const statHit = checkStatic(countryParam, true) || checkStatic(fullQuery, false);
  if (statHit) return statHit;

  const dynHit = await lookupDynamicWbCountry(countryParam || fullQuery);
  if (dynHit) return dynHit;

  return COUNTRIES[0];
}

function extractRequestedYear(yearParam, fullQuery) {
  const curYr = new Date().getUTCFullYear();
  if (yearParam !== null && yearParam !== undefined && String(yearParam).trim() !== '') {
    const m = String(yearParam).match(/\b(19\d{2}|20\d{2}|2100)\b/);
    if (m) return Number(m[1]);
  }
  const s = String(fullQuery || '');
  const allYears = [...s.matchAll(/\b(19[6-9]\d|20\d{2}|2100)\b/g)].map((m) => Number(m[1]));
  if (allYears.length > 0) return allYears[allYears.length - 1];
  if (/\blast\s+year\b/i.test(s)) return curYr - 1;
  return null;
}

function detectRequestedIndicators(indParam, fullQuery) {
  const combinedRaw = `${indParam || ''} ${fullQuery || ''}`;
  // 1. Explicit World Bank WDI code anywhere in indicator or query (e.g. FP.CPI.TOTL.ZG, SL.UEM.TOTL.ZS)
  const wbCodes = [...new Set(combinedRaw.match(/\b[A-Z]{2}\.[A-Z0-9]{2,6}(?:\.[A-Z0-9]{2,6}){1,4}\b/g) || [])];
  if (wbCodes.length > 0) {
    return wbCodes.slice(0, 3).map((code) => {
      const known = WB_CODE_TO_META.get(code);
      return {
        type: 'wb_exact',
        code,
        imf: known?.imf || null,
        label: known?.label || code,
        unit: known?.unit || (code.endsWith('.ZG') || code.endsWith('.ZS') ? '%' : (code.endsWith('.CD') ? 'USD' : 'official_unit')),
      };
    });
  }

  const s = combinedRaw.toLowerCase();
  const found = [];
  const add = (key) => { if (!found.includes(key)) found.push(key); };

  if (/\bcore\s+pce\b/.test(s)) add('core_pce');
  else if (/\bpce\b|\bpersonal\s+consumption\s+expenditure/.test(s)) add('pce');
  if (/\bcore\s+cpi\b|\bcore\s+inflation\b/.test(s)) add('core_cpi');
  if (/\binflation\b|\bcpi\b|\bhicp\b|\bconsumer[\s-]+price/.test(s)) add('inflation');

  if (/\b10[\s-]*year\s+(?:us\s+)?treasury\b|\b10y\s+treasury\b|\btreasury\s+yield\b|\b10[\s-]*yr\s+yield\b/.test(s)) add('treasury_10y');
  else if (/\b2[\s-]*year\s+(?:us\s+)?treasury\b|\b2y\s+treasury\b/.test(s)) add('treasury_2y');
  else if (/\b30[\s-]*year\s+(?:us\s+)?treasury\b|\b30y\s+treasury\b/.test(s)) add('treasury_30y');
  else if (/\b5[\s-]*year\s+(?:us\s+)?treasury\b|\b5y\s+treasury\b/.test(s)) add('treasury_5y');

  if (/\bfed(?:eral)?\s+funds\b|\bfed\s+rate\b|\beffr\b|\bpolicy\s+rate\b|\bcash\s+rate\b|\bselic\b|\becb\s+(?:deposit|refinancing|policy|interest)?\s*rate\b|\bdeposit\s+(?:facility\s+)?rate\b|\bmain\s+refinancing\s+rate\b|\bbank\s+of\s+(?:england|japan|canada|korea)\s+(?:bank\s+|policy\s+)?rate\b|\b(?:boe|boj|boc|bok|rba|snb|rbi|pboc)\s+(?:bank\s+|policy\s+)?rate\b|\bbank\s+rate\b|\bcentral\s+bank\s+(?:policy\s+)?rate\b|\binterest\s+rate\b/.test(s)) {
    add('policy_rate');
  }

  if (/\byouth\s+unemployment\b/.test(s)) add('youth_unemployment');
  else if (/\bunemployment\b|\bjobless\b/.test(s)) add('unemployment');

  if (/\blabou?r[\s-]+force\s+participation\b|\bparticipation\s+rate\b/.test(s)) add('labor_force');

  if (/\bgdp\s+per\s+capita\b.*\bppp\b|\bppp\b.*\bgdp\s+per\s+capita\b/.test(s)) add('gdp_per_capita_ppp');
  else if (/\bgdp\s+per\s+capita\b/.test(s)) add('gdp_per_capita');
  else if (/\bgdp\s+(?:annual\s+)?growth\b|\breal\s+gdp\b|\beconomic\s+growth\b|\bgrowth\s+rate\b/.test(s)) add('gdp_growth');
  else if (/\bgdp\b|\bgross\s+domestic\s+product\b/.test(s)) add('gdp');

  if (/\bdebt\b/.test(s)) add('debt_to_gdp');
  if (/\bfiscal\s+balance\b|\bbudget\s+(?:deficit|surplus|balance)\b/.test(s)) add('fiscal_balance');
  if (/\bcurrent\s+account\b/.test(s)) add('current_account');
  if (/\bexports?\s+of\s+goods\b|\bexports?\s+as\s+a\s+share\b|\bexports?\s*\(%\s*of\s*gdp\)|\bexports?\s+to\s+gdp\b/.test(s) || (found.length === 0 && /\bexports?\b/.test(s))) add('exports');
  if (/\bimports?\s+of\s+goods\b|\bimports?\s+as\s+a\s+share\b|\bimports?\s*\(%\s*of\s*gdp\)/.test(s) || (found.length === 0 && /\bimports?\b/.test(s))) add('imports');
  if (/\b(?:total\s+)?trade\b/.test(s) && !found.includes('exports') && !found.includes('imports') && !/\btrade\s+(?:balance|war|agreement)\b/.test(s)) add('trade');
  if (/\bpopulation\s+growth\b/.test(s)) add('population_growth');
  else if (/\bpopulation\b/.test(s)) add('population');
  if (/\blife\s+expectancy\b/.test(s)) add('life_expectancy');
  if (/\bgini\b/.test(s)) add('gini');
  if (/\bfdi\b|\bforeign\s+direct\s+investment\b/.test(s)) add('fdi');
  if (/\brenewable\b/.test(s)) add('renewable');

  if (!found.length) found.push('unemployment');
  return found.map((k) => ({ type: k }));
}

function fmtPctValue(v) {
  if (!Number.isFinite(v)) return String(v);
  if (Math.abs(v - Number(v.toFixed(2))) < 0.0001) return v.toFixed(2);
  if (Math.abs(v - Number(v.toFixed(3))) < 0.0001) return v.toFixed(3);
  return v.toFixed(2);
}

function roundWbVal(n, unit) {
  if (unit === 'USD' && Math.abs(n) > 1e6) return Math.round(n);
  if (unit === 'people') return Math.round(n);
  if (Math.abs(n - Number(n.toFixed(3))) < 1e-6 && Math.abs(n - Number(n.toFixed(2))) > 1e-6) return Number(n.toFixed(3));
  return Number(n.toFixed(2));
}

// --- 1. Official US BLS API v2 POST (anonymous, supports 2025-2026 live monthly!) ---
async function fetchBlsV2(seriesId, mode, label, unit) {
  const curYr = new Date().getUTCFullYear();
  const payload = JSON.stringify({
    seriesid: [seriesId],
    startyear: String(curYr - 2),
    endyear: String(curYr),
  });
  const d = await fetchJsonTimeout('https://api.bls.gov/publicAPI/v2/timeseries/data/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': BROWSER_UA },
    body: payload,
  }, 3000);
  if (d?.status !== 'REQUEST_SUCCEEDED') return null;
  const items = (d?.Results?.series?.[0]?.data || [])
    .filter((x) => /^M(0[1-9]|1[0-2])$/.test(x.period) && Number.isFinite(Number(x.value)));
  if (!items.length) return null;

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
      series_id: `BLS:${seriesId}`,
      value: Number(yoy.toFixed(2)),
      previous_value: priorYoy !== null ? Number(priorYoy.toFixed(2)) : null,
      previous_year: prior ? `${prior.year}-${prior.period.slice(1)}` : null,
      unit: '%',
      period: latestMonth,
      year: Number(latest.year),
      frequency: 'monthly (YoY)',
      source: `US Bureau of Labor Statistics (BLS ${seriesId})`,
      source_url: `https://data.bls.gov/timeseries/${seriesId}`,
    };
  }

  const prev = items[1] || null;
  return {
    indicator: label,
    series_id: `BLS:${seriesId}`,
    value: Number(latestVal.toFixed(2)),
    previous_value: prev ? Number(Number(prev.value).toFixed(2)) : null,
    previous_year: prev ? `${prev.year}-${prev.period.slice(1)}` : null,
    unit,
    period: latestMonth,
    year: Number(latest.year),
    frequency: 'monthly',
    source: `US Bureau of Labor Statistics (BLS ${seriesId})`,
    source_url: `https://data.bls.gov/timeseries/${seriesId}`,
  };
}

// --- 2. Official BIS Monthly CPI YoY (WS_LONG_CPI — works for 60+ countries from CF Workers!) ---
async function fetchBisMonthlyCpi(bisCode, countryName) {
  if (!bisCode) return null;
  const url = `https://stats.bis.org/api/v2/data/dataflow/BIS/WS_LONG_CPI/1.0/M.${encodeURIComponent(bisCode)}.771?lastNObservations=4&format=csv`;
  const txt = await fetchTextTimeout(url, {
    headers: { Accept: 'text/csv,text/plain,*/*', 'User-Agent': BROWSER_UA },
    cf: { cacheTtl: 3600 },
  }, 3000);
  if (!txt) return null;
  const lines = txt.trim().split(/\r?\n/);
  if (lines.length < 2) return null;
  const hdr = lines[0].split(',');
  const tpIdx = hdr.indexOf('TIME_PERIOD');
  const valIdx = hdr.indexOf('OBS_VALUE');
  if (tpIdx < 0 || valIdx < 0) return null;
  const rows = [];
  for (const line of lines.slice(1)) {
    const cols = line.split(',');
    const tp = cols[tpIdx]?.trim();
    const v = Number(cols[valIdx]);
    if (tp && Number.isFinite(v)) rows.push({ period: tp, value: v });
  }
  if (!rows.length) return null;
  rows.sort((a, b) => a.period.localeCompare(b.period));
  const last = rows[rows.length - 1];
  const prev = rows.length >= 2 ? rows[rows.length - 2] : null;
  return {
    indicator: 'CPI Consumer Price Inflation (YoY %)',
    series_id: `BIS:WS_LONG_CPI:M.${bisCode}.771`,
    value: Number(last.value.toFixed(2)),
    previous_value: prev ? Number(prev.value.toFixed(2)) : null,
    previous_year: prev ? prev.period : null,
    unit: '%',
    period: last.period,
    year: Number(last.period.slice(0, 4)),
    frequency: 'monthly (YoY)',
    source: 'Bank for International Settlements (BIS Consumer Prices)',
    source_url: 'https://data.bis.org/topics/CPI',
  };
}

// --- 3. Official BIS Central Bank Policy Rates (WS_CBPOL — 38+ central banks live daily!) ---
async function fetchBisPolicyRate(bisCode, countryName, targetYear = null) {
  if (!bisCode) return null;
  const q = targetYear ? `startPeriod=${targetYear}-01-01&endPeriod=${targetYear}-12-31&format=csv` : 'lastNObservations=15&format=csv';
  const url = `https://stats.bis.org/api/v2/data/dataflow/BIS/WS_CBPOL/1.0/D.${encodeURIComponent(bisCode)}?${q}`;
  const txt = await fetchTextTimeout(url, {
    headers: { Accept: 'text/csv,text/plain,*/*', 'User-Agent': BROWSER_UA },
    cf: { cacheTtl: 3600 },
  }, 3000);
  if (!txt) return null;
  const lines = txt.trim().split(/\r?\n/);
  if (lines.length < 2) return null;
  const hdr = lines[0].split(',');
  const tpIdx = hdr.indexOf('TIME_PERIOD');
  const valIdx = hdr.indexOf('OBS_VALUE');
  if (tpIdx < 0 || valIdx < 0) return null;
  const rows = [];
  for (const line of lines.slice(1)) {
    // CSV may contain quoted commas in COMPILATION/TITLE -> parse TIME_PERIOD/OBS_VALUE from end of line!
    // Last 5 columns: TIME_PERIOD,OBS_VALUE,OBS_STATUS,OBS_CONF,OBS_PRE_BREAK
    const parts = line.split(',');
    const tp = parts[parts.length - 5]?.trim();
    const v = Number(parts[parts.length - 4]);
    if (tp && /^\d{4}-\d{2}-\d{2}$/.test(tp) && Number.isFinite(v)) {
      rows.push({ period: tp, value: v });
    }
  }
  if (!rows.length) return null;
  rows.sort((a, b) => a.period.localeCompare(b.period));
  const last = rows[rows.length - 1];
  const prevDistinct = [...rows].reverse().find((r) => r.value !== last.value) || null;
  return {
    indicator: 'Central Bank Policy Rate',
    series_id: `BIS:WS_CBPOL:D.${bisCode}`,
    value: Number(last.value.toFixed(3)),
    previous_value: prevDistinct ? Number(prevDistinct.value.toFixed(3)) : null,
    previous_year: prevDistinct ? prevDistinct.period : null,
    unit: '%',
    period: last.period,
    year: Number(last.period.slice(0, 4)),
    frequency: 'daily',
    source: 'Bank for International Settlements (BIS Central Bank Policy Rates)',
    source_url: 'https://data.bis.org/topics/CBPOL',
  };
}

// --- 4. Official US Department of the Treasury Daily Yield Curve CSV (home.treasury.gov) ---
async function fetchUsTreasuryYield(tenorLabel, columnMatch, targetYear = null) {
  const yr = targetYear || new Date().getUTCFullYear();
  const url = `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${yr}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${yr}&page&_format=csv`;
  const txt = await fetchTextTimeout(url, {
    headers: { Accept: 'text/csv,text/plain,*/*', 'User-Agent': BROWSER_UA },
    cf: { cacheTtl: 1800 },
  }, 3200);
  if (!txt) return null;
  const lines = txt.trim().split(/\r?\n/);
  if (lines.length < 2) return null;
  const cols = lines[0].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
  const colIdx = cols.findIndex((c) => c.toLowerCase() === columnMatch.toLowerCase());
  if (colIdx < 0) return null;
  // Treasury CSV is newest date first!
  const validRows = [];
  for (const line of lines.slice(1, 10)) {
    const parts = line.split(',').map((c) => c.replace(/^"|"$/g, '').trim());
    const v = Number(parts[colIdx]);
    if (parts[0] && Number.isFinite(v)) validRows.push({ date: parts[0], value: v });
  }
  if (!validRows.length) return null;
  const last = validRows[0];
  const prev = validRows[1] || null;
  // Convert MM/DD/YYYY -> YYYY-MM-DD
  const dm = last.date.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const isoDate = dm ? `${dm[3]}-${dm[1]}-${dm[2]}` : last.date;
  return {
    indicator: `US ${tenorLabel} Treasury Constant Maturity Yield`,
    series_id: `USTREASURY:${columnMatch.replace(/\s+/g, '')}`,
    value: Number(last.value.toFixed(2)),
    previous_value: prev ? Number(prev.value.toFixed(2)) : null,
    previous_year: prev ? prev.date : null,
    unit: '%',
    period: isoDate,
    year: dm ? Number(dm[3]) : yr,
    frequency: 'daily',
    source: 'US Department of the Treasury (Daily Treasury Par Yield Curve)',
    source_url: 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve',
  };
}

// --- 5. Official NY Fed Markets API (EFFR & Federal Funds Target Range) ---
async function fetchUsFedFunds(targetYear = null) {
  if (!targetYear || targetYear >= new Date().getUTCFullYear()) {
    const d = await fetchJsonTimeout('https://markets.newyorkfed.org/api/rates/unsecured/effr/last/1.json', {
      headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
      cf: { cacheTtl: 1800 },
    }, 3200);
    const ref = d?.refRates?.[0];
    if (ref) {
      return {
        indicator: 'US Federal Funds Rate',
        series_id: 'NYFED:EFFR',
        value: Number(ref.percentRate),
        target_range_low: ref.targetRateFrom ?? null,
        target_range_high: ref.targetRateTo ?? null,
        unit: '%',
        period: ref.effectiveDate,
        year: Number(String(ref.effectiveDate).slice(0, 4)),
        frequency: 'daily',
        source: 'Federal Reserve Bank of New York (EFFR)',
        source_url: 'https://www.newyorkfed.org/markets/reference-rates/effr',
      };
    }
  }
  return fetchBisPolicyRate('US', 'United States', targetYear);
}

// --- 6. Official ECB Data Portal API & Eurostat REST JSON ---
async function fetchEcbSeries(flow, key, label, unit, freq) {
  const url = `https://data-api.ecb.europa.eu/service/data/${flow}/${key}?lastNObservations=2&format=jsondata`;
  const d = await fetchJsonTimeout(url, {
    headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
    cf: { cacheTtl: 3600 },
  }, 3500);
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
  const period = timeVals[lastIdx]?.id || null;
  return {
    indicator: label,
    series_id: `ECB:${flow}/${key}`,
    value: Number(val.toFixed(2)),
    previous_value: Number.isFinite(prevVal) ? Number(prevVal.toFixed(2)) : null,
    previous_year: prevIdx !== null ? (timeVals[prevIdx]?.id || null) : null,
    unit,
    period,
    year: period ? Number(String(period).slice(0, 4)) : new Date().getUTCFullYear(),
    frequency: freq,
    source: 'European Central Bank (ECB Data Portal)',
    source_url: 'https://data.ecb.europa.eu',
  };
}

async function fetchEurostatHicp(euGeo) {
  const geo = euGeo === 'EA20' ? 'EA' : euGeo;
  const url = `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_manr?geo=${encodeURIComponent(geo)}&coicop=CP00&lastTimePeriod=2`;
  const d = await fetchJsonTimeout(url, {
    headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
    cf: { cacheTtl: 3600 },
  }, 3500);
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
    series_id: `Eurostat:prc_hicp_manr:${geo}`,
    value: Number(Number(last.val).toFixed(2)),
    previous_value: prev ? Number(Number(prev.val).toFixed(2)) : null,
    previous_year: prev ? prev.period : null,
    unit: '%',
    period: last.period,
    year: Number(String(last.period).slice(0, 4)),
    frequency: 'monthly (YoY)',
    source: 'Eurostat',
    source_url: 'https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_manr/default/table',
  };
}

async function fetchEurostatUnemployment(euGeo) {
  const url = `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/une_rt_m?geo=${encodeURIComponent(euGeo)}&sex=T&age=TOTAL&s_adj=SA&unit=PC_ACT&lastTimePeriod=2`;
  const d = await fetchJsonTimeout(url, {
    headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
    cf: { cacheTtl: 3600 },
  }, 3500);
  if (!d?.value || !d?.dimension?.time?.category?.index) return null;
  const entries = Object.entries(d.dimension.time.category.index)
    .map(([period, idx]) => ({ period, val: d.value[String(idx)] }))
    .filter((x) => Number.isFinite(Number(x.val)))
    .sort((a, b) => a.period.localeCompare(b.period));
  if (!entries.length) return null;
  const last = entries[entries.length - 1];
  const prev = entries.length >= 2 ? entries[entries.length - 2] : null;
  return {
    indicator: 'Harmonized Unemployment Rate (monthly SA)',
    series_id: `Eurostat:une_rt_m:${euGeo}`,
    value: Number(Number(last.val).toFixed(2)),
    previous_value: prev ? Number(Number(prev.val).toFixed(2)) : null,
    previous_year: prev ? prev.period : null,
    unit: '%',
    period: last.period,
    year: Number(String(last.period).slice(0, 4)),
    frequency: 'monthly',
    source: 'Eurostat',
    source_url: 'https://ec.europa.eu/eurostat/databrowser/view/une_rt_m/default/table',
  };
}

// --- 7. Official Bank of England Bank Rate CSV (IUDBEDR) ---
async function fetchBoeBankRate(targetYear = null) {
  const yr = targetYear || new Date().getUTCFullYear();
  const url = `https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&Datefrom=01/Jan/${Math.max(1975, yr - 1)}&Dateto=31/Dec/${yr}&SeriesCodes=IUDBEDR&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N`;
  const txt = await fetchTextTimeout(url, {
    headers: { 'User-Agent': BROWSER_UA },
    cf: { cacheTtl: 3600 },
  }, 3200);
  if (!txt) return null;
  const rows = [];
  for (const line of txt.trim().split(/\r?\n/).slice(1)) {
    const parts = line.split(',');
    if (parts.length < 2) continue;
    const val = Number(parts[1].trim());
    if (Number.isFinite(val)) rows.push({ date: parts[0].trim(), value: val });
  }
  const filtered = targetYear ? rows.filter((r) => r.date.includes(String(targetYear))) : rows;
  if (!filtered.length) return null;
  const last = filtered[filtered.length - 1];
  const prevDistinct = [...filtered].reverse().find((r) => r.value !== last.value) || null;
  return {
    indicator: 'Bank of England Bank Rate',
    series_id: 'BoE:IUDBEDR',
    value: Number(last.value.toFixed(2)),
    previous_value: prevDistinct ? Number(prevDistinct.value.toFixed(2)) : null,
    previous_year: prevDistinct ? prevDistinct.date : null,
    unit: '%',
    period: last.date,
    year: yr,
    frequency: 'daily',
    source: 'Bank of England (Official Bank Rate IUDBEDR)',
    source_url: 'https://www.bankofengland.co.uk/boeapps/database/Bank-Rate.asp',
  };
}

// --- 8. Official World Bank Data360 API (FAST ~450ms, 1960–2025 full WDI!) ---
async function fetchWorldBankData360(iso, wbMeta, targetYear = null) {
  const d360Ind = `WB_WDI_${wbMeta.code.replace(/\./g, '_')}`;
  const rangeParams = targetYear
    ? `&timePeriodFrom=${Math.max(1960, Number(targetYear) - 2)}&timePeriodTo=${Number(targetYear)}`
    : '&timePeriodFrom=2018';
  const url = `https://data360api.worldbank.org/data360/data?DATABASE_ID=WB_WDI&INDICATOR=${encodeURIComponent(d360Ind)}&REF_AREA=${encodeURIComponent(iso)}${rangeParams}`;
  const d = await fetchJsonTimeout(url, {
    headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
    cf: { cacheTtl: 14400 },
  }, 3200);
  const rawRows = Array.isArray(d?.value) ? d.value : [];
  const rows = rawRows
    .filter((r) =>
      r &&
      (r.SEX === '_T' || !r.SEX) &&
      (r.AGE === '_T' || !r.AGE) &&
      (r.URBANISATION === '_T' || !r.URBANISATION) &&
      r.OBS_VALUE !== null && r.OBS_VALUE !== undefined &&
      Number.isFinite(Number(r.OBS_VALUE)) &&
      /^\d{4}$/.test(String(r.TIME_PERIOD))
    )
    .map((r) => ({ year: Number(r.TIME_PERIOD), value: Number(r.OBS_VALUE) }))
    .sort((a, b) => b.year - a.year);

  if (!rows.length) return { ok: false, year_missing: Boolean(targetYear && d?.value) };

  let chosen = null;
  if (targetYear) {
    chosen = rows.find((r) => r.year === Number(targetYear)) || null;
    if (!chosen) {
      return { ok: false, year_missing: true, available_latest_year: rows[0].year };
    }
  } else {
    chosen = rows[0];
  }
  const prev = rows.find((r) => r.year === chosen.year - 1) || rows[rows.indexOf(chosen) + 1] || null;
  return {
    ok: true,
    metric: {
      indicator: wbMeta.label,
      series_id: wbMeta.code,
      value: roundWbVal(chosen.value, wbMeta.unit),
      raw_value: chosen.value,
      previous_value: prev ? roundWbVal(prev.value, wbMeta.unit) : null,
      previous_year: prev ? String(prev.year) : null,
      unit: wbMeta.unit,
      period: String(chosen.year),
      year: chosen.year,
      frequency: 'annual',
      is_world_bank: true,
      source: `World Bank Open Data (${wbMeta.code})`,
      source_url: `https://api.worldbank.org/v2/country/${encodeURIComponent(iso)}/indicator/${encodeURIComponent(wbMeta.code)}?format=json&per_page=10`,
    },
  };
}

// --- 9. Legacy World Bank API v2 (mrv=5 / date=Y-1:Y) raced alongside Data360 ---
async function fetchWorldBankV2(iso, wbMeta, targetYear = null) {
  const q = targetYear ? `date=${Number(targetYear) - 1}:${Number(targetYear)}` : 'mrv=5';
  const wbUrl = `https://api.worldbank.org/v2/country/${encodeURIComponent(iso)}/indicator/${encodeURIComponent(wbMeta.code)}?format=json&${q}`;
  const data = await fetchJsonTimeout(wbUrl, {
    headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
    cf: { cacheTtl: 14400 },
  }, 2600);
  const rows = Array.isArray(data?.[1]) ? data[1] : [];
  const valid = rows.filter((x) => x && x.value !== null && x.value !== undefined && Number.isFinite(Number(x.value)));
  if (!valid.length) return { ok: false };

  const chosen = targetYear ? valid.find((x) => Number(x.date) === Number(targetYear)) : valid[0];
  if (!chosen) return { ok: false, year_missing: true, available_latest_year: Number(valid[0].date) };
  const chosenYr = Number(chosen.date);
  const prev = valid.find((x) => Number(x.date) === chosenYr - 1) || valid[valid.indexOf(chosen) + 1] || null;
  const val = Number(chosen.value);
  return {
    ok: true,
    metric: {
      indicator: chosen.indicator?.value || wbMeta.label,
      series_id: wbMeta.code,
      value: roundWbVal(val, wbMeta.unit),
      raw_value: val,
      previous_value: prev ? roundWbVal(Number(prev.value), wbMeta.unit) : null,
      previous_year: prev ? String(prev.date) : null,
      unit: wbMeta.unit,
      period: String(chosenYr),
      year: chosenYr,
      frequency: 'annual',
      is_world_bank: true,
      source: `World Bank Open Data (${wbMeta.code})`,
      source_url: `https://api.worldbank.org/v2/country/${encodeURIComponent(iso)}/indicator/${encodeURIComponent(wbMeta.code)}?format=json&per_page=10`,
    },
  };
}

// --- 10. DBnomics WDI Mirror & IMF DataMapper Fallback ---
async function fetchDbnomicsWdi(iso, wbMeta, targetYear = null) {
  const url = `https://api.db.nomics.world/v22/series/WB/WDI/A-${encodeURIComponent(wbMeta.code)}-${encodeURIComponent(iso)}?observations=1`;
  const d = await fetchJsonTimeout(url, {
    headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
    cf: { cacheTtl: 14400 },
  }, 3800);
  const doc = d?.series?.docs?.[0];
  if (!doc || !Array.isArray(doc.period) || !Array.isArray(doc.value)) return null;
  const pairs = [];
  for (let i = 0; i < doc.period.length; i++) {
    const v = Number(doc.value[i]);
    const y = Number(doc.period[i]);
    if (Number.isFinite(v) && Number.isFinite(y)) pairs.push({ year: y, value: v });
  }
  if (!pairs.length) return null;
  pairs.sort((a, b) => b.year - a.year);
  const chosen = targetYear ? pairs.find((p) => p.year === Number(targetYear)) : pairs[0];
  if (!chosen) return null;
  const prev = pairs.find((p) => p.year === chosen.year - 1) || null;
  return {
    indicator: wbMeta.label,
    series_id: wbMeta.code,
    value: roundWbVal(chosen.value, wbMeta.unit),
    raw_value: chosen.value,
    previous_value: prev ? roundWbVal(prev.value, wbMeta.unit) : null,
    previous_year: prev ? String(prev.year) : null,
    unit: wbMeta.unit,
    period: String(chosen.year),
    year: chosen.year,
    frequency: 'annual',
    is_world_bank: true,
    source: `World Bank WDI (${wbMeta.code} via DBnomics mirror)`,
    source_url: url,
  };
}

async function fetchImf(iso, imfCode, label, unit, targetYear = null) {
  if (!imfCode) return null;
  const url = `https://www.imf.org/external/datamapper/api/v1/${encodeURIComponent(imfCode)}/${encodeURIComponent(iso)}`;
  const d = await fetchJsonTimeout(url, {
    headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
    cf: { cacheTtl: 14400 },
  }, 3200);
  const series = d?.values?.[imfCode]?.[iso];
  if (!series || typeof series !== 'object') return null;
  const curYr = new Date().getUTCFullYear();
  const yrs = Object.keys(series).map(Number).filter((y) => y <= curYr && Number.isFinite(Number(series[String(y)]))).sort((a, b) => a - b);
  if (!yrs.length) return null;
  const chosenYr = targetYear ? (Number.isFinite(Number(series[String(targetYear)])) ? Number(targetYear) : null) : yrs[yrs.length - 1];
  if (!chosenYr) return null;
  const prevYr = Number.isFinite(Number(series[String(chosenYr - 1)])) ? chosenYr - 1 : null;
  return {
    indicator: label,
    series_id: `IMF:${imfCode}`,
    value: Number(Number(series[String(chosenYr)]).toFixed(2)),
    previous_value: prevYr ? Number(Number(series[String(prevYr)]).toFixed(2)) : null,
    previous_year: prevYr ? String(prevYr) : null,
    unit,
    period: String(chosenYr),
    year: chosenYr,
    frequency: 'annual (IMF WEO)',
    source: `International Monetary Fund (IMF WEO ${imfCode})`,
    source_url: url,
  };
}

async function fetchWorldBankConsensus(iso, wbMeta, targetYear = null) {
  // Primary: Official World Bank Data360 API (~450ms, 1960–2025 full WDI, zero legacy api.worldbank.org hangs!)
  const d360 = await fetchWorldBankData360(iso, wbMeta, targetYear);
  if (d360.ok) return { metric: d360.metric, year_missing: false };
  if (d360.year_missing && d360.available_latest_year) {
    return { metric: null, year_missing: true, available_latest_year: d360.available_latest_year };
  }

  // Fallback 1: Legacy World Bank API v2 (fast timeout) + DBnomics WDI + IMF DataMapper in parallel
  const [wbv2, dbn, imf] = await Promise.all([
    fetchWorldBankV2(iso, wbMeta, targetYear),
    fetchDbnomicsWdi(iso, wbMeta, targetYear),
    wbMeta.imf ? fetchImf(iso, wbMeta.imf, wbMeta.label, wbMeta.unit, targetYear) : null,
  ]);
  if (wbv2?.ok) return { metric: wbv2.metric, year_missing: false };
  if (wbv2?.year_missing) {
    return { metric: null, year_missing: true, available_latest_year: wbv2.available_latest_year || null };
  }
  if (dbn && (!imf || targetYear || dbn.year >= imf.year)) return { metric: dbn, year_missing: false };
  if (imf) return { metric: imf, year_missing: false };
  if (dbn) return { metric: dbn, year_missing: false };
  return { metric: null, year_missing: false };
}

function formatMetricSentence(countryName, countryIso, m) {
  let valStr = `${m.value} ${m.unit}`;
  if (m.unit === '%') valStr = `${fmtPctValue(m.value)}%`;
  else if (m.unit === '% of GDP') valStr = `${fmtPctValue(m.value)}% of GDP`;
  else if (m.unit === 'USD' && Math.abs(m.value) >= 1e12) valStr = `$${(m.value / 1e12).toFixed(2)} trillion USD`;
  else if (m.unit === 'USD' && Math.abs(m.value) >= 1e9) valStr = `$${(m.value / 1e9).toFixed(2)} billion USD`;
  else if (m.unit === 'USD') valStr = `$${Number(m.value).toLocaleString('en-US')} USD`;
  else if (m.unit === 'people') valStr = `${Math.round(m.value).toLocaleString('en-US')}`;

  if (m.target_range_low !== undefined && m.target_range_high !== undefined && m.target_range_low !== null && m.target_range_high !== null) {
    const effPart = Number.isFinite(m.value) ? `, with an effective federal funds rate (EFFR) of ${fmtPctValue(m.value)}%` : '';
    return `As of ${m.period}, the US Federal Funds target range is ${fmtPctValue(m.target_range_low)}%–${fmtPctValue(m.target_range_high)}%${effPart} (${m.source})`;
  }

  let prevNote = '';
  if (m.previous_value !== null && m.previous_value !== undefined) {
    const prevYrLabel = m.previous_year ? ` in ${m.previous_year}` : '';
    if (m.unit === '%' || m.unit === '% of GDP') {
      const diff = m.value - m.previous_value;
      const sign = diff >= 0 ? '+' : '';
      const unitSuffix = m.unit === '% of GDP' ? '% of GDP' : '%';
      prevNote = `, compared with ${fmtPctValue(m.previous_value)}${unitSuffix}${prevYrLabel} (${sign}${diff.toFixed(2)} percentage points)`;
    } else if (m.unit === 'USD' && Math.abs(m.previous_value) >= 1e12) {
      prevNote = `, compared with $${(m.previous_value / 1e12).toFixed(2)} trillion USD${prevYrLabel}`;
    } else {
      prevNote = `, compared with ${Number(m.previous_value).toLocaleString('en-US')}${prevYrLabel}`;
    }
  }

  const lagNote = m.is_world_bank ? ' (annual World Bank WDI series)' : ` (${m.frequency})`;
  return `${countryName} (${countryIso}) ${m.indicator} for ${m.period} was ${valStr}${prevNote}${lagNote}, per ${m.source}`;
}

export async function handleMacroRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  const countryRaw = url.searchParams.get('country') || body.country || url.searchParams.get('region') || body.region || '';
  const indRaw = url.searchParams.get('indicator') || body.indicator || url.searchParams.get('series') || body.series || '';
  const yearRaw = url.searchParams.get('year') || body.year || url.searchParams.get('date') || body.date || '';
  const queryRaw = url.searchParams.get('query') || url.searchParams.get('question') || body.query || body.question || `${countryRaw} ${indRaw} ${yearRaw}`.trim();

  const nowIso = new Date().toISOString();
  const curYr = new Date().getUTCFullYear();
  const country = await resolveCountry(countryRaw, queryRaw);
  const reqIndicators = detectRequestedIndicators(indRaw, queryRaw);
  const requestedYear = extractRequestedYear(yearRaw, queryRaw);

  // Refuse future years cleanly (no fabricated forecasts, no silent substitution)
  if (requestedYear && requestedYear > curYr) {
    const indNames = reqIndicators.map((r) => r.label || WB_INDICATORS[r.type]?.label || r.type).join(', ');
    const msg = `No official macroeconomic observation for ${country.name} (${country.iso}) ${indNames} is available for ${requestedYear} because ${requestedYear} is in the future (current year is ${curYr}). Forecasts are not substituted for official released statistics.`;
    return json({
      verdict: 'unavailable',
      found: false,
      country: country.name,
      country_code: country.iso,
      country_iso: country.iso,
      indicator: indNames,
      year: requestedYear,
      period: String(requestedYear),
      rate_pct: null,
      value: null,
      indicators: [],
      confidence: 0.92,
      as_of: nowIso,
      checked_at: nowIso,
      answer: msg,
      reason: msg,
      summary: msg,
    });
  }

  const qLower = `${indRaw} ${queryRaw}`.toLowerCase();
  const explicitlyWorldBankOrAnnual =
    reqIndicators.some((r) => r.type === 'wb_exact') ||
    /\b(?:world\s+bank|wdi|world\s+development|modeled\s+ilo|ilo\s+estimate|annual\s+observation|annual\s+series|annual\s+cpi|annual\s+inflation|annual\s+real\s+gdp|annual\s+exports|annual\s+unemployment)\b/i.test(qLower);
  const explicitlyMonthlyOrAgency =
    /\b(?:monthly|latest\s+print|yoy\s+print|year-over-year\s+print|bls|fred|ny\s+fed|federal\s+reserve|fomc|ecb|eurostat|hicp|bank\s+of\s+(?:england|japan|canada|korea)|boe|boj|boc|bok|rba|snb|bis|treasury\s+yield|target\s+range|effr|pce|core\s+cpi)\b/i.test(qLower);

  const missingNotes = [];
  const fetchedArrays = await Promise.all(
    reqIndicators.slice(0, 3).map(async (req) => {
      // Case A: Explicit World Bank WDI indicator code (FP.CPI.TOTL.ZG, SL.UEM.TOTL.ZS, etc.)
      if (req.type === 'wb_exact') {
        const res = await fetchWorldBankConsensus(country.iso, req, requestedYear);
        if (res.metric) return [res.metric];
        if (res.year_missing) {
          missingNotes.push(`World Bank ${req.code} has no published observation for ${country.name} in ${requestedYear}${res.available_latest_year ? ` (latest available year: ${res.available_latest_year})` : ''}.`);
        }
        return [];
      }

      // Case B: US Treasury Yields (live official home.treasury.gov CSV!)
      if (req.type === 'treasury_10y') {
        const m = await fetchUsTreasuryYield('10-Year', '10 Yr', requestedYear);
        return m ? [m] : [];
      }
      if (req.type === 'treasury_2y') {
        const m = await fetchUsTreasuryYield('2-Year', '2 Yr', requestedYear);
        return m ? [m] : [];
      }
      if (req.type === 'treasury_5y') {
        const m = await fetchUsTreasuryYield('5-Year', '5 Yr', requestedYear);
        return m ? [m] : [];
      }
      if (req.type === 'treasury_30y') {
        const m = await fetchUsTreasuryYield('30-Year', '30 Yr', requestedYear);
        return m ? [m] : [];
      }

      // Case C: Central Bank Policy Rates (NY Fed, ECB, Bank of England, and 38+ BIS central banks!)
      if (req.type === 'policy_rate') {
        if (country.iso === 'USA') {
          const ff = await fetchUsFedFunds(requestedYear);
          return ff ? [ff] : [];
        }
        if (country.iso === 'EMU' || country.iso === 'EUU') {
          const wantsMrr = /\bmain\s+refinancing\b|\bmrr\b/i.test(qLower);
          if (!requestedYear || requestedYear >= curYr) {
            const [ecbDfr, ecbMrr, bisXm] = await Promise.all([
              fetchEcbSeries('FM', 'B.U2.EUR.4F.KR.DFR.LEV', 'ECB Deposit Facility Rate', '%', 'daily'),
              wantsMrr ? fetchEcbSeries('FM', 'B.U2.EUR.4F.KR.MRR_FR.LEV', 'ECB Main Refinancing Rate', '%', 'daily') : null,
              fetchBisPolicyRate('XM', 'Euro Area', null),
            ]);
            if (wantsMrr && ecbMrr) return [ecbMrr];
            if (ecbDfr) return [ecbDfr];
            if (bisXm) return [bisXm];
          } else {
            const bisHist = await fetchBisPolicyRate('XM', 'Euro Area', requestedYear);
            if (bisHist) return [bisHist];
          }
          return [];
        }
        if (country.iso === 'GBR') {
          const [boe, bisGb] = await Promise.all([
            fetchBoeBankRate(requestedYear),
            fetchBisPolicyRate('GB', 'United Kingdom', requestedYear),
          ]);
          if (boe) return [boe];
          if (bisGb) return [bisGb];
          return [];
        }
        if (country.bis) {
          const bisPol = await fetchBisPolicyRate(country.bis, country.name, requestedYear);
          if (bisPol) return [bisPol];
        }
        if (!/\breal\s+interest\b/i.test(qLower)) {
          missingNotes.push(`Live central bank policy rate for ${country.name} (${country.iso}) is not available from NY Fed, ECB, Bank of England, or BIS policy-rate feeds.`);
          return [];
        }
      }

      // Case D: Latest high-frequency monthly official statistics (when not explicitly requesting World Bank / historical annual year)
      const useWorldBankFirst = explicitlyWorldBankOrAnnual || (requestedYear !== null && requestedYear < curYr && !explicitlyMonthlyOrAgency);

      if (!useWorldBankFirst && (!requestedYear || requestedYear === curYr)) {
        if (country.iso === 'USA') {
          if (req.type === 'inflation') {
            const [bls, bis] = await Promise.all([
              fetchBlsV2('CUSR0000SA0', 'yoy_index', 'US CPI-U Inflation (YoY %)', '%'),
              fetchBisMonthlyCpi('US', 'United States'),
            ]);
            if (bls) return [bls];
            if (bis) return [bis];
          }
          if (req.type === 'core_cpi') {
            const bls = await fetchBlsV2('CUSR0000SA0L1E', 'yoy_index', 'US Core CPI Inflation ex Food & Energy (YoY %)', '%');
            if (bls) return [bls];
          }
          if (req.type === 'unemployment') {
            const [bls, wbRes] = await Promise.all([
              fetchBlsV2('LNS14000000', 'latest', 'US Unemployment Rate (monthly SA)', '%'),
              !explicitlyMonthlyOrAgency ? fetchWorldBankConsensus('USA', WB_INDICATORS.unemployment, null) : { metric: null },
            ]);
            const out = [];
            if (bls) out.push(bls);
            if (wbRes?.metric && !explicitlyMonthlyOrAgency) out.push(wbRes.metric);
            if (out.length) return out;
          }
          if (req.type === 'labor_force') {
            const bls = await fetchBlsV2('LNS11300000', 'latest', 'US Labor Force Participation Rate (monthly SA)', '%');
            if (bls) return [bls];
          }
        }

        if (country.iso === 'EMU' || country.iso === 'EUU') {
          if (req.type === 'inflation') {
            const [ecbHicp, esHicp] = await Promise.all([
              fetchEcbSeries('ICP', 'M.U2.N.000000.4.ANR', 'Euro Area HICP Inflation (YoY %)', '%', 'monthly (YoY)'),
              fetchEurostatHicp(country.eu || 'EA'),
            ]);
            if (ecbHicp) return [ecbHicp];
            if (esHicp) return [esHicp];
          }
          if (req.type === 'unemployment') {
            const esU = await fetchEurostatUnemployment(country.eu || 'EA20');
            if (esU) return [esU];
          }
        }

        if (country.eu && country.iso !== 'EMU' && country.iso !== 'EUU') {
          if (req.type === 'inflation') {
            const [esH, wbRes] = await Promise.all([
              fetchEurostatHicp(country.eu),
              !explicitlyMonthlyOrAgency ? fetchWorldBankConsensus(country.iso, WB_INDICATORS.inflation, null) : { metric: null },
            ]);
            const out = [];
            if (esH) out.push(esH);
            if (wbRes?.metric && !explicitlyMonthlyOrAgency) out.push(wbRes.metric);
            if (out.length) return out;
          }
          if (req.type === 'unemployment') {
            const [esU, wbRes] = await Promise.all([
              fetchEurostatUnemployment(country.eu),
              !explicitlyMonthlyOrAgency ? fetchWorldBankConsensus(country.iso, WB_INDICATORS.unemployment, null) : { metric: null },
            ]);
            const out = [];
            if (esU) out.push(esU);
            if (wbRes?.metric && !explicitlyMonthlyOrAgency) out.push(wbRes.metric);
            if (out.length) return out;
          }
        }

        // For major non-US/non-EU countries asking for latest monthly CPI (e.g. UK, Japan, Canada, Korea, Australia)
        if (req.type === 'inflation' && country.bis && !country.eu && country.iso !== 'USA') {
          const [bisCpi, wbRes] = await Promise.all([
            fetchBisMonthlyCpi(country.bis, country.name),
            fetchWorldBankConsensus(country.iso, WB_INDICATORS.inflation, null),
          ]);
          const out = [];
          if (bisCpi) out.push(bisCpi);
          if (wbRes?.metric) out.push(wbRes.metric);
          if (out.length) return out;
        }
      }

      // Case E: World Bank Open Data (Data360 + WB v2 + DBnomics + IMF WEO consensus)
      const wbKey = WB_INDICATORS[req.type] ? req.type
        : (req.type === 'core_cpi' || req.type === 'pce' || req.type === 'core_pce' ? 'inflation'
          : (req.type === 'policy_rate' ? 'real_interest' : null));
      if (!wbKey) return [];
      const wbMeta = WB_INDICATORS[wbKey];
      const wbRes = await fetchWorldBankConsensus(country.iso, wbMeta, requestedYear);
      if (wbRes.metric) return [wbRes.metric];
      if (wbRes.year_missing) {
        missingNotes.push(`World Bank ${wbMeta.code} (${wbMeta.label}) has no published observation for ${country.name} in ${requestedYear}${wbRes.available_latest_year ? ` (latest published year: ${wbRes.available_latest_year})` : ''}.`);
      }
      return [];
    })
  );

  const valid = fetchedArrays.flat().filter(Boolean);

  if (!valid.length) {
    const indNames = reqIndicators.map((r) => r.label || WB_INDICATORS[r.type]?.label || r.type).join(', ');
    const detail = missingNotes.length
      ? missingNotes.join(' ')
      : `No official macroeconomic observation for ${country.name} (${country.iso}) on ${indNames}${requestedYear ? ` for ${requestedYear}` : ''} was returned by BLS, NY Fed, US Treasury, ECB, Eurostat, Bank of England, BIS, World Bank, or IMF. Another year or indicator is not substituted.`;
    return json({
      verdict: 'unavailable',
      found: false,
      country: country.name,
      country_code: country.iso,
      country_iso: country.iso,
      indicator: indNames,
      year: requestedYear,
      period: requestedYear ? String(requestedYear) : null,
      rate_pct: null,
      value: null,
      indicators: [],
      confidence: 0.8,
      as_of: nowIso,
      checked_at: nowIso,
      answer: detail,
      reason: detail,
      summary: detail,
    });
  }

  const primary = valid[0];
  const isPctUnit = primary.unit === '%' || primary.unit === '% of GDP';
  const sentences = valid.map((m) => formatMetricSentence(country.name, country.iso, m));
  const missingTail = missingNotes.length ? ` ${missingNotes.join(' ')}` : '';
  const answer = `${sentences.join('. ')}.${missingTail}`;

  return json({
    verdict: 'found',
    found: true,
    country: country.name,
    country_code: country.iso,
    country_iso: country.iso,
    indicator: primary.indicator,
    indicator_code: primary.series_id,
    year: primary.year ?? (primary.period ? Number(String(primary.period).slice(0, 4)) : null),
    period: primary.period,
    rate_pct: isPctUnit ? primary.value : null,
    value: primary.value,
    previous_value: primary.previous_value ?? null,
    unit: primary.unit,
    frequency: primary.frequency,
    indicators: valid,
    source: primary.source,
    source_url: primary.source_url,
    sources: [...new Set(valid.map((v) => v.source_url))],
    confidence: 0.96,
    as_of: nowIso,
    checked_at: nowIso,
    answer,
    reason: answer,
    summary: answer,
  });
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ ok: true, service: 'webin-macro-worldbank', version: '5.0' });
    return handleMacroRequest(request);
  },
};
