// Webin Studio — Telegraph Protocol Season II Part 2: Worker #13 (Upgraded v6.0)
// Authoritative Multi-Agency Macroeconomic Indicator Oracle (MACRO_ECONOMIC_INDICATOR_GENERAL)
// 100% Keyless, Cloudflare-Edge Verified Official Data Feeds:
// 1. FRED Official Public CSV (St. Louis Fed — US CPI-U NSA/SA, Core CPI, Headline/Core PCE, PPI, UNRATE, Nonfarm Payrolls, CIVPART, Real/Nominal GDP, Wages, M2, Industrial Production, Retail Sales, Sentiment, Housing Starts, Treasury Yields & 10Y-2Y Spread, Fed Funds Target Range) + BLS v2 + DBnomics BEA fallback
// 2. NY Fed Markets API (daily EFFR & Federal Funds Target Range)
// 3. US Department of the Treasury Official Daily Par Yield Curve CSV (2Y, 5Y, 10Y, 30Y & 2s10s Spread)
// 4. Eurostat 2026 ECOICOP-2 HICP (prc_hicp_minr — live monthly Euro Area & EU-27 inflation) & Eurostat Harmonized Unemployment (une_rt_m — EA21, EU27_2020, and all EU member states)
// 5. ECB Data Portal API (Deposit Facility Rate, Main Refinancing Rate, Marginal Lending Rate with future-effective-date clarity)
// 6. Bank of England Official Database CSV (daily UK Bank Rate IUDBEDR)
// 7. Bank for International Settlements (BIS WS_CBPOL daily policy rates for 38+ central banks + BIS WS_LONG_CPI monthly YoY CPI for 60+ countries)
// 8. World Bank Data360 API (WB_WDI, ~350ms, 1960–2025 full history across 200+ economies & any WDI code) + World Bank API v2 + DBnomics WDI + IMF WEO DataMapper (historicals only, zero forecasts)

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

const BROWSER_UA = 'Mozilla/5.0 (compatible; WebinStudioMacro/6.0; +https://webinstudio.co.kr)';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

function formatPeriodLabel(period) {
  const s = String(period || '').trim();
  const yq = s.match(/^(\d{4})-Q([1-4])$/i);
  if (yq) return `Q${yq[2]} ${yq[1]} (${yq[1]}-Q${yq[2]})`;
  const ym = s.match(/^(\d{4})-(\d{2})$/);
  if (ym) {
    const mIdx = Number(ym[2]) - 1;
    if (mIdx >= 0 && mIdx < 12) return `${MONTH_NAMES[mIdx]} ${ym[1]} (${s})`;
  }
  const ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymd) return s;
  return s;
}

// Comprehensive country directory (125+ economies + Euro Area/EU/World + dynamic World Bank fallback)
// NOTE: 3-letter ISO3 codes are matched STRICTLY in UPPERCASE (or via explicit `country=` param) so English words
// like "are", "can", "per" ("GDP per capita"), "nor", "ago" NEVER falsely match ARE/CAN/PER/NOR/AGO!
const COUNTRIES = [
  { iso: 'USA', iso2: 'US', bis: 'US', eu: null, name: 'United States', keys: ['united states of america', 'united states', 'u.s.a.', 'u.s.', 'america', 'american', 'federal reserve', 'fomc', 'bls', 'bureau of labor statistics', 'us treasury', 'u.s. treasury'] },
  { iso: 'EMU', iso2: 'EA', bis: 'XM', eu: 'EA', euUnemp: 'EA21', name: 'Euro Area', keys: ['euro area', 'eurozone', 'euro zone', 'ecb', 'european central bank'] },
  { iso: 'EUU', iso2: 'EU', bis: 'XM', eu: 'EU', euUnemp: 'EU27_2020', name: 'European Union', keys: ['european union', 'eu27', 'eu-27', 'eu'] },
  { iso: 'GBR', iso2: 'GB', bis: 'GB', eu: null, name: 'United Kingdom', keys: ['united kingdom', 'great britain', 'u.k.', 'uk', 'britain', 'british', 'england', 'bank of england', 'boe'] },
  { iso: 'DEU', iso2: 'DE', bis: 'DE', eu: 'DE', name: 'Germany', keys: ['germany', 'german', 'deutschland'] },
  { iso: 'FRA', iso2: 'FR', bis: 'FR', eu: 'FR', name: 'France', keys: ['france', 'french'] },
  { iso: 'JPN', iso2: 'JP', bis: 'JP', eu: null, name: 'Japan', keys: ['japan', 'japanese', 'boj', 'bank of japan'] },
  { iso: 'KOR', iso2: 'KR', bis: 'KR', eu: null, name: 'South Korea', keys: ['south korea', 'korea, rep.', 'korea, rep', 'republic of korea', 'korea', 'korean', 'bank of korea', 'bok'] },
  { iso: 'CHN', iso2: 'CN', bis: 'CN', eu: null, name: 'China', keys: ['china', 'chinese', 'pboc', "people's bank of china"] },
  { iso: 'IND', iso2: 'IN', bis: 'IN', eu: null, name: 'India', keys: ['india', 'indian', 'rbi', 'reserve bank of india'] },
  { iso: 'CAN', iso2: 'CA', bis: 'CA', eu: null, name: 'Canada', keys: ['canada', 'canadian', 'bank of canada', 'boc'] },
  { iso: 'AUS', iso2: 'AU', bis: 'AU', eu: null, name: 'Australia', keys: ['australia', 'australian', 'rba', 'reserve bank of australia'] },
  { iso: 'BRA', iso2: 'BR', bis: 'BR', eu: null, name: 'Brazil', keys: ['brazil', 'brazilian', 'selic', 'banco central do brasil'] },
  { iso: 'MEX', iso2: 'MX', bis: 'MX', eu: null, name: 'Mexico', keys: ['mexico', 'mexican', 'banxico'] },
  { iso: 'ITA', iso2: 'IT', bis: 'IT', eu: 'IT', name: 'Italy', keys: ['italy', 'italian'] },
  { iso: 'ESP', iso2: 'ES', bis: 'ES', eu: 'ES', name: 'Spain', keys: ['spain', 'spanish'] },
  { iso: 'NLD', iso2: 'NL', bis: 'NL', eu: 'NL', name: 'Netherlands', keys: ['netherlands', 'the netherlands', 'dutch'] },
  { iso: 'CHE', iso2: 'CH', bis: 'CH', eu: 'CH', name: 'Switzerland', keys: ['switzerland', 'swiss', 'snb', 'swiss national bank'] },
  { iso: 'SWE', iso2: 'SE', bis: 'SE', eu: 'SE', name: 'Sweden', keys: ['sweden', 'swedish', 'riksbank'] },
  { iso: 'NOR', iso2: 'NO', bis: 'NO', eu: 'NO', name: 'Norway', keys: ['norway', 'norwegian', 'norges bank'] },
  { iso: 'POL', iso2: 'PL', bis: 'PL', eu: 'PL', name: 'Poland', keys: ['poland', 'polish'] },
  { iso: 'SGP', iso2: 'SG', bis: 'SG', eu: null, name: 'Singapore', keys: ['singapore', 'singaporean'] },
  { iso: 'IDN', iso2: 'ID', bis: 'ID', eu: null, name: 'Indonesia', keys: ['indonesia', 'indonesian'] },
  { iso: 'TUR', iso2: 'TR', bis: 'TR', eu: 'TR', name: 'Turkiye', keys: ['turkiye', 'türkiye', 'turkey', 'turkish'] },
  { iso: 'ZAF', iso2: 'ZA', bis: 'ZA', eu: null, name: 'South Africa', keys: ['south africa', 'south african', 'sarb'] },
  { iso: 'SAU', iso2: 'SA', bis: 'SA', eu: null, name: 'Saudi Arabia', keys: ['saudi arabia', 'saudi'] },
  { iso: 'ARG', iso2: 'AR', bis: 'AR', eu: null, name: 'Argentina', keys: ['argentina', 'argentine', 'argentinian'] },
  { iso: 'IRL', iso2: 'IE', bis: 'IE', eu: 'IE', name: 'Ireland', keys: ['ireland', 'irish'] },
  { iso: 'BEL', iso2: 'BE', bis: 'BE', eu: 'BE', name: 'Belgium', keys: ['belgium', 'belgian'] },
  { iso: 'AUT', iso2: 'AT', bis: 'AT', eu: 'AT', name: 'Austria', keys: ['austria', 'austrian'] },
  { iso: 'PRT', iso2: 'PT', bis: 'PT', eu: 'PT', name: 'Portugal', keys: ['portugal', 'portuguese'] },
  { iso: 'GRC', iso2: 'GR', bis: 'GR', eu: 'EL', name: 'Greece', keys: ['greece', 'greek'] },
  { iso: 'FIN', iso2: 'FI', bis: 'FI', eu: 'FI', name: 'Finland', keys: ['finland', 'finnish'] },
  { iso: 'DNK', iso2: 'DK', bis: 'DK', eu: 'DK', name: 'Denmark', keys: ['denmark', 'danish'] },
  { iso: 'NZL', iso2: 'NZ', bis: 'NZ', eu: null, name: 'New Zealand', keys: ['new zealand', 'rbnz'] },
  { iso: 'VNM', iso2: 'VN', bis: null, eu: null, name: 'Viet Nam', keys: ['viet nam', 'vietnam', 'vietnamese'] },
  { iso: 'THA', iso2: 'TH', bis: 'TH', eu: null, name: 'Thailand', keys: ['thailand', 'thai'] },
  { iso: 'MYS', iso2: 'MY', bis: 'MY', eu: null, name: 'Malaysia', keys: ['malaysia', 'malaysian'] },
  { iso: 'PHL', iso2: 'PH', bis: 'PH', eu: null, name: 'Philippines', keys: ['philippines', 'philippine'] },
  { iso: 'ISR', iso2: 'IL', bis: 'IL', eu: null, name: 'Israel', keys: ['israel', 'israeli'] },
  { iso: 'ARE', iso2: 'AE', bis: 'AE', eu: null, name: 'United Arab Emirates', keys: ['united arab emirates', 'u.a.e.', 'uae'] },
  { iso: 'CZE', iso2: 'CZ', bis: 'CZ', eu: 'CZ', name: 'Czechia', keys: ['czech republic', 'czechia', 'czech'] },
  { iso: 'HUN', iso2: 'HU', bis: 'HU', eu: 'HU', name: 'Hungary', keys: ['hungary', 'hungarian'] },
  { iso: 'ROU', iso2: 'RO', bis: 'RO', eu: 'RO', name: 'Romania', keys: ['romania', 'romanian'] },
  { iso: 'BGR', iso2: 'BG', bis: 'BG', eu: 'BG', name: 'Bulgaria', keys: ['bulgaria', 'bulgarian'] },
  { iso: 'HRV', iso2: 'HR', bis: 'HR', eu: 'HR', name: 'Croatia', keys: ['croatia', 'croatian'] },
  { iso: 'SVK', iso2: 'SK', bis: 'SK', eu: 'SK', name: 'Slovak Republic', keys: ['slovakia', 'slovak republic', 'slovak'] },
  { iso: 'SVN', iso2: 'SI', bis: 'SI', eu: 'SI', name: 'Slovenia', keys: ['slovenia', 'slovenian'] },
  { iso: 'EST', iso2: 'EE', bis: 'EE', eu: 'EE', name: 'Estonia', keys: ['estonia', 'estonian'] },
  { iso: 'LVA', iso2: 'LV', bis: 'LV', eu: 'LV', name: 'Latvia', keys: ['latvia', 'latvian'] },
  { iso: 'LTU', iso2: 'LT', bis: 'LT', eu: 'LT', name: 'Lithuania', keys: ['lithuania', 'lithuanian'] },
  { iso: 'LUX', iso2: 'LU', bis: 'LU', eu: 'LU', name: 'Luxembourg', keys: ['luxembourg'] },
  { iso: 'CYP', iso2: 'CY', bis: 'CY', eu: 'CY', name: 'Cyprus', keys: ['cyprus'] },
  { iso: 'MLT', iso2: 'MT', bis: 'MT', eu: 'MT', name: 'Malta', keys: ['malta'] },
  { iso: 'ISL', iso2: 'IS', bis: 'IS', eu: 'IS', name: 'Iceland', keys: ['iceland', 'icelandic'] },
  { iso: 'RUS', iso2: 'RU', bis: 'RU', eu: null, name: 'Russian Federation', keys: ['russian federation', 'russia', 'russian'] },
  { iso: 'UKR', iso2: 'UA', bis: null, eu: null, name: 'Ukraine', keys: ['ukraine', 'ukrainian'] },
  { iso: 'COL', iso2: 'CO', bis: 'CO', eu: null, name: 'Colombia', keys: ['colombia', 'colombian'] },
  { iso: 'CHL', iso2: 'CL', bis: 'CL', eu: null, name: 'Chile', keys: ['chile', 'chilean'] },
  { iso: 'PER', iso2: 'PE', bis: 'PE', eu: null, name: 'Peru', keys: ['peru', 'peruvian'] },
  { iso: 'ECU', iso2: 'EC', bis: null, eu: null, name: 'Ecuador', keys: ['ecuador'] },
  { iso: 'URY', iso2: 'UY', bis: null, eu: null, name: 'Uruguay', keys: ['uruguay'] },
  { iso: 'CRI', iso2: 'CR', bis: null, eu: null, name: 'Costa Rica', keys: ['costa rica'] },
  { iso: 'PAN', iso2: 'PA', bis: null, eu: null, name: 'Panama', keys: ['panama'] },
  { iso: 'NGA', iso2: 'NG', bis: null, eu: null, name: 'Nigeria', keys: ['nigeria', 'nigerian'] },
  { iso: 'EGY', iso2: 'EG', bis: null, eu: null, name: 'Egypt', keys: ['egypt', 'egyptian'] },
  { iso: 'KEN', iso2: 'KE', bis: null, eu: null, name: 'Kenya', keys: ['kenya', 'kenyan'] },
  { iso: 'MAR', iso2: 'MA', bis: 'MA', eu: null, name: 'Morocco', keys: ['morocco', 'moroccan'] },
  { iso: 'GHA', iso2: 'GH', bis: null, eu: null, name: 'Ghana', keys: ['ghana'] },
  { iso: 'ETH', iso2: 'ET', bis: null, eu: null, name: 'Ethiopia', keys: ['ethiopia'] },
  { iso: 'TZA', iso2: 'TZ', bis: null, eu: null, name: 'Tanzania', keys: ['tanzania'] },
  { iso: 'PAK', iso2: 'PK', bis: null, eu: null, name: 'Pakistan', keys: ['pakistan', 'pakistani'] },
  { iso: 'BGD', iso2: 'BD', bis: null, eu: null, name: 'Bangladesh', keys: ['bangladesh'] },
  { iso: 'LKA', iso2: 'LK', bis: null, eu: null, name: 'Sri Lanka', keys: ['sri lanka'] },
  { iso: 'HKG', iso2: 'HK', bis: 'HK', eu: null, name: 'Hong Kong SAR, China', keys: ['hong kong'] },
  { iso: 'QAT', iso2: 'QA', bis: null, eu: null, name: 'Qatar', keys: ['qatar'] },
  { iso: 'KWT', iso2: 'KW', bis: null, eu: null, name: 'Kuwait', keys: ['kuwait'] },
  { iso: 'OMN', iso2: 'OM', bis: null, eu: null, name: 'Oman', keys: ['oman'] },
  { iso: 'BHR', iso2: 'BH', bis: null, eu: null, name: 'Bahrain', keys: ['bahrain'] },
  { iso: 'JOR', iso2: 'JO', bis: null, eu: null, name: 'Jordan', keys: ['jordan'] },
  { iso: 'KAZ', iso2: 'KZ', bis: null, eu: null, name: 'Kazakhstan', keys: ['kazakhstan'] },
  { iso: 'UZB', iso2: 'UZ', bis: null, eu: null, name: 'Uzbekistan', keys: ['uzbekistan'] },
  { iso: 'SRB', iso2: 'RS', bis: 'RS', eu: 'RS', name: 'Serbia', keys: ['serbia'] },
  { iso: 'GEO', iso2: 'GE', bis: null, eu: null, name: 'Georgia', keys: ['georgia'] },
  { iso: 'AZE', iso2: 'AZ', bis: null, eu: null, name: 'Azerbaijan', keys: ['azerbaijan'] },
  { iso: 'DZA', iso2: 'DZ', bis: null, eu: null, name: 'Algeria', keys: ['algeria'] },
  { iso: 'TUN', iso2: 'TN', bis: null, eu: null, name: 'Tunisia', keys: ['tunisia'] },
  { iso: 'AGO', iso2: 'AO', bis: null, eu: null, name: 'Angola', keys: ['angola'] },
  { iso: 'CIV', iso2: 'CI', bis: null, eu: null, name: "Cote d'Ivoire", keys: ["cote d'ivoire", 'ivory coast'] },
  { iso: 'SEN', iso2: 'SN', bis: null, eu: null, name: 'Senegal', keys: ['senegal'] },
  { iso: 'DOM', iso2: 'DO', bis: null, eu: null, name: 'Dominican Republic', keys: ['dominican republic'] },
  { iso: 'GTM', iso2: 'GT', bis: null, eu: null, name: 'Guatemala', keys: ['guatemala'] },
  { iso: 'BOL', iso2: 'BO', bis: null, eu: null, name: 'Bolivia', keys: ['bolivia'] },
  { iso: 'PRY', iso2: 'PY', bis: null, eu: null, name: 'Paraguay', keys: ['paraguay'] },
  { iso: 'VEN', iso2: 'VE', bis: null, eu: null, name: 'Venezuela', keys: ['venezuela'] },
  { iso: 'KHM', iso2: 'KH', bis: null, eu: null, name: 'Cambodia', keys: ['cambodia'] },
  { iso: 'NPL', iso2: 'NP', bis: null, eu: null, name: 'Nepal', keys: ['nepal'] },
  { iso: 'WLD', iso2: '1W', bis: null, eu: null, name: 'World', keys: ['world', 'global', 'worldwide'] },
];

const BY_ISO3 = new Map(COUNTRIES.map((c) => [c.iso, c]));
const BY_ISO2 = new Map(COUNTRIES.map((c) => [c.iso2, c]));
BY_ISO2.set('UK', BY_ISO3.get('GBR'));
BY_ISO2.set('EL', BY_ISO3.get('GRC'));
BY_ISO2.set('XM', BY_ISO3.get('EMU'));
BY_ISO2.set('EA20', BY_ISO3.get('EMU'));
BY_ISO2.set('EA21', BY_ISO3.get('EMU'));

const WB_INDICATORS = {
  inflation: { code: 'FP.CPI.TOTL.ZG', imf: 'PCPIPCH', label: 'Inflation, consumer prices (annual %)', unit: '%' },
  gdp_growth: { code: 'NY.GDP.MKTP.KD.ZG', imf: 'NGDP_RPCH', label: 'GDP growth (annual %)', unit: '%' },
  gdp_per_capita: { code: 'NY.GDP.PCAP.CD', imf: 'NGDPDPC', label: 'GDP per capita (current US$)', unit: 'USD' },
  gdp_per_capita_ppp: { code: 'NY.GDP.PCAP.PP.CD', imf: 'PPPPC', label: 'GDP per capita, PPP (current international $)', unit: 'USD' },
  gdp: { code: 'NY.GDP.MKTP.CD', imf: 'NGDPD', label: 'GDP (current US$)', unit: 'USD' },
  gdp_deflator: { code: 'NY.GDP.DEFL.KD.ZG', label: 'GDP deflator inflation (annual %)', unit: '%' },
  unemployment: { code: 'SL.UEM.TOTL.ZS', imf: 'LUR', label: 'Unemployment, total (% of total labor force, modeled ILO estimate)', unit: '%' },
  youth_unemployment: { code: 'SL.UEM.1524.ZS', label: 'Unemployment, youth total (% of total labor force ages 15-24)', unit: '%' },
  labor_force: { code: 'SL.TLF.CACT.ZS', label: 'Labor force participation rate, total (% of total population ages 15+)', unit: '%' },
  debt_to_gdp: { code: 'GC.DOD.TOTL.GD.ZS', imf: 'GGXWDG_NGDP', preferImfWhenWbMissing: true, label: 'General government gross debt (% of GDP)', unit: '% of GDP' },
  fiscal_balance: { code: 'GC.NLD.TOTL.GD.ZS', imf: 'GGXCNL_NGDP', preferImfWhenWbMissing: true, label: 'Net lending (+) / net borrowing (-), fiscal balance (% of GDP)', unit: '% of GDP' },
  exports: { code: 'NE.EXP.GNFS.ZS', label: 'Exports of goods and services (% of GDP)', unit: '% of GDP' },
  imports: { code: 'NE.IMP.GNFS.ZS', label: 'Imports of goods and services (% of GDP)', unit: '% of GDP' },
  trade: { code: 'NE.TRD.GNFS.ZS', label: 'Trade (% of GDP)', unit: '% of GDP' },
  current_account: { code: 'BN.CAB.XOKA.GD.ZS', imf: 'BCA_NGDPD', label: 'Current account balance (% of GDP)', unit: '% of GDP' },
  fx_reserves: { code: 'FI.RES.TOTL.CD', label: 'Total reserves including gold (current US$)', unit: 'USD' },
  population: { code: 'SP.POP.TOTL', label: 'Population, total', unit: 'people' },
  population_growth: { code: 'SP.POP.GROW', label: 'Population growth (annual %)', unit: '%' },
  life_expectancy: { code: 'SP.DYN.LE00.IN', label: 'Life expectancy at birth, total (years)', unit: 'years' },
  gini: { code: 'SI.POV.GINI', label: 'Gini index', unit: 'index' },
  fdi: { code: 'BX.KLT.DINV.WD.GD.ZS', label: 'Foreign direct investment, net inflows (% of GDP)', unit: '% of GDP' },
  real_interest: { code: 'FR.INR.RINR', label: 'Real interest rate (%)', unit: '%' },
  lending_rate: { code: 'FR.INR.LEND', label: 'Lending interest rate (%)', unit: '%' },
  renewable: { code: 'EG.FEC.RNEW.ZS', label: 'Renewable energy consumption (% of total final energy)', unit: '%' },
  military_spending: { code: 'MS.MIL.XPND.GD.ZS', label: 'Military expenditure (% of GDP)', unit: '% of GDP' },
};

const WB_CODE_TO_META = new Map(Object.values(WB_INDICATORS).map((v) => [v.code, v]));

// Explicit FRED series shortcuts (when a user passes a FRED ID directly)
const FRED_DIRECT_MAP = {
  CPIAUCSL: { mode: 'yoy_index', label: 'US CPI-U Inflation, Seasonally Adjusted (YoY %)', unit: '%', agency: 'US Bureau of Labor Statistics via FRED' },
  CPIAUCNS: { mode: 'yoy_index', label: 'US CPI-U Headline Inflation (YoY %)', unit: '%', agency: 'US Bureau of Labor Statistics via FRED' },
  CPILFESL: { mode: 'yoy_index', label: 'US Core CPI Inflation ex Food & Energy (YoY %)', unit: '%', agency: 'US Bureau of Labor Statistics via FRED' },
  PCEPI: { mode: 'yoy_index', label: 'US PCE Price Index Inflation (YoY %)', unit: '%', agency: 'US Bureau of Economic Analysis via FRED' },
  PCEPILFE: { mode: 'yoy_index', label: 'US Core PCE Inflation ex Food & Energy (YoY %)', unit: '%', agency: 'US Bureau of Economic Analysis via FRED' },
  PPIFIS: { mode: 'yoy_index', label: 'US Producer Price Index Final Demand (YoY %)', unit: '%', agency: 'US Bureau of Labor Statistics via FRED' },
  UNRATE: { mode: 'latest', label: 'US Unemployment Rate (monthly SA)', unit: '%', agency: 'US Bureau of Labor Statistics via FRED' },
  CIVPART: { mode: 'latest', label: 'US Labor Force Participation Rate (monthly SA)', unit: '%', agency: 'US Bureau of Labor Statistics via FRED' },
  PAYEMS: { mode: 'mom_diff', label: 'US Total Nonfarm Payrolls', unit: 'thousand jobs', agency: 'US Bureau of Labor Statistics via FRED' },
  CES0500000003: { mode: 'yoy_index', label: 'US Average Hourly Earnings Growth (YoY %)', unit: '%', agency: 'US Bureau of Labor Statistics via FRED' },
  A191RL1Q225SBEA: { mode: 'latest', label: 'US Real GDP Growth (quarterly annualized %)', unit: '%', agency: 'US Bureau of Economic Analysis via FRED' },
  GDP: { mode: 'latest', label: 'US Nominal GDP (quarterly SAAR, billions USD)', unit: 'billion USD', agency: 'US Bureau of Economic Analysis via FRED' },
  FEDFUNDS: { mode: 'latest', label: 'US Effective Federal Funds Rate (monthly)', unit: '%', agency: 'Federal Reserve Board via FRED' },
  T10Y2Y: { mode: 'latest', label: 'US 10-Year minus 2-Year Treasury Yield Spread', unit: '%', agency: 'Federal Reserve Bank of St. Louis (FRED)' },
  DGS2: { mode: 'latest', label: 'US 2-Year Treasury Constant Maturity Yield', unit: '%', agency: 'Federal Reserve Board via FRED' },
  DGS5: { mode: 'latest', label: 'US 5-Year Treasury Constant Maturity Yield', unit: '%', agency: 'Federal Reserve Board via FRED' },
  DGS10: { mode: 'latest', label: 'US 10-Year Treasury Constant Maturity Yield', unit: '%', agency: 'Federal Reserve Board via FRED' },
  DGS30: { mode: 'latest', label: 'US 30-Year Treasury Constant Maturity Yield', unit: '%', agency: 'Federal Reserve Board via FRED' },
  M2SL: { mode: 'yoy_index', label: 'US M2 Money Supply Growth (YoY %)', unit: '%', agency: 'Federal Reserve Board via FRED' },
  INDPRO: { mode: 'yoy_index', label: 'US Industrial Production Growth (YoY %)', unit: '%', agency: 'Federal Reserve Board via FRED' },
  RSAFS: { mode: 'yoy_index', label: 'US Retail & Food Services Sales Growth (YoY %)', unit: '%', agency: 'US Census Bureau via FRED' },
  UMCSENT: { mode: 'latest', label: 'University of Michigan Consumer Sentiment Index', unit: 'index', agency: 'University of Michigan via FRED' },
  HOUST: { mode: 'latest', label: 'US Housing Starts (thousands of units, SAAR)', unit: 'thousand units', agency: 'US Census Bureau via FRED' },
};

let cachedWbCountries = null;

async function fetchJsonTimeout(url, opts = {}, ms = 2600) {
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

async function fetchTextTimeout(url, opts = {}, ms = 2600) {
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
    }, 2400);
    if (Array.isArray(d?.[1])) {
      cachedWbCountries = d[1]
        .filter((c) => c && c.id && c.name && c.region?.value !== 'Aggregates')
        .map((c) => ({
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
  if (/^[A-Z]{2,3}$/.test(up)) {
    const exactCode = cachedWbCountries.find((c) => c.iso === up || c.iso2 === up);
    if (exactCode) return exactCode;
  }
  const low = clean.toLowerCase();
  const hits = cachedWbCountries.filter((c) => c.low.length >= 4 && new RegExp(`(?:^|[^a-z])${c.low.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[^a-z])`, 'i').test(low));
  if (hits.length) {
    hits.sort((a, b) => b.low.length - a.low.length);
    return hits[0];
  }
  return null;
}

// Extract up to 3 distinct countries in order of mention, without silently guessing USA
async function resolveCountries(countryParam, fullQuery, indParam) {
  const findStaticAll = (text, isExplicitParam) => {
    const s = String(text || '').trim();
    if (!s) return [];
    const up = s.toUpperCase();
    if (isExplicitParam) {
      // Handle comma / "and" / "vs" separated country params
      const tokens = s.split(/\s*(?:,|;|\/|\band\b|\bvs\.?\b)\s*/i).map((t) => t.trim()).filter(Boolean);
      const exactList = [];
      for (const tok of tokens) {
        const tu = tok.toUpperCase();
        if (BY_ISO2.has(tu)) { exactList.push(BY_ISO2.get(tu)); continue; }
        if (BY_ISO3.has(tu)) { exactList.push(BY_ISO3.get(tu)); continue; }
      }
      if (exactList.length === tokens.length && exactList.length > 0) {
        return [...new Map(exactList.map((c) => [c.iso, c])).values()];
      }
    }

    const hits = [];
    // Match explicit UPPERCASE ISO3 codes (e.g. USA, DEU, GBR, FRA, JPN, KOR, CHN, ARE, CAN, PER, EMU, WLD)
    // Skip common English words even if shouted in all caps unless parenthesized like (ARE)
    const AMBIGUOUS_ALLCAPS = new Set(['ARE', 'CAN', 'PER', 'NOR', 'AGO', 'DOM', 'PAN', 'PRY', 'FIN', 'IND', 'MAR', 'KEN', 'SEN', 'GEO', 'BEN', 'ARM', 'TON', 'SUN', 'GUY', 'JAM', 'VAT']);
    for (const m of s.matchAll(/\(([A-Z]{3})\)/g)) {
      const code = m[1];
      if (BY_ISO3.has(code)) hits.push({ c: BY_ISO3.get(code), pos: m.index, len: 5 });
    }
    for (const m of s.matchAll(/\b([A-Z]{3})\b/g)) {
      const code = m[1];
      if (BY_ISO3.has(code) && !AMBIGUOUS_ALLCAPS.has(code)) {
        hits.push({ c: BY_ISO3.get(code), pos: m.index, len: 3 });
      }
    }

    const low = s.toLowerCase();
    for (const c of COUNTRIES) {
      for (const k of c.keys) {
        const re = new RegExp(`(?:^|[^a-z])(${k.replace(/\./g, '\\.').replace(/\s+/g, '\\s+')})(?:$|[^a-z])`, 'ig');
        let m;
        while ((m = re.exec(low)) !== null) {
          hits.push({ c, pos: m.index, len: k.length });
        }
      }
    }

    // Careful US matching (never matches English pronoun "us" in "tell us" / "give us")
    const usPatterns = [
      /\b(?:US|U\.S\.|U\.S\.A\.|USA)\b/g,
      /\b(?:in|for|of)\s+the\s+us\b/ig,
      /\b(?:fed|fed\s+funds|federal\s+funds|effr|nonfarm\s+payrolls?|non-farm\s+payrolls?|core\s+pce|headline\s+pce|cpi-u|treasury\s+yield|10[\s-]*year\s+treasury|2[\s-]*year\s+treasury|5[\s-]*year\s+treasury|30[\s-]*year\s+treasury|michigan\s+consumer\s+sentiment|fred)\b/ig,
      /\bus\s+(?:cpi|core\s+cpi|pce|core\s+pce|ppi|gdp|inflation|unemployment|economy|debt|treasury|yield|interest|rate|labou?r|payrolls?|jobs|m2|retail|industrial|housing|consumer|wage)\b/ig,
    ];
    for (const re of usPatterns) {
      let m;
      while ((m = re.exec(s)) !== null) {
        hits.push({ c: BY_ISO3.get('USA'), pos: m.index, len: 6 });
      }
    }

    // ECB / HICP-only implies Euro Area when no EU country is named
    if (hits.length === 0 && /\b(?:deposit\s+facility\s+rate|main\s+refinancing\s+rate|marginal\s+lending\s+(?:facility\s+)?rate|hicp)\b/i.test(s)) {
      hits.push({ c: BY_ISO3.get('EMU'), pos: 0, len: 5 });
    }
    if (hits.length === 0 && /\bbank\s+rate\b/i.test(s)) {
      hits.push({ c: BY_ISO3.get('GBR'), pos: 0, len: 5 });
    }

    if (!hits.length) return [];

    // Deduplicate overlapping spans (keep longest match at overlapping positions), then preserve mention order
    hits.sort((a, b) => (a.pos - b.pos) || (b.len - a.len));
    const chosen = [];
    const seenIso = new Set();
    let lastEnd = -1;
    for (const h of hits) {
      // Avoid matching "korea" inside "south korea" twice, or "euro" inside "euro area"
      if (h.pos < lastEnd && seenIso.has(h.c.iso)) continue;
      if (!seenIso.has(h.c.iso)) {
        seenIso.add(h.c.iso);
        chosen.push(h.c);
        lastEnd = Math.max(lastEnd, h.pos + h.len);
      }
    }
    return chosen.slice(0, 3);
  };

  // Explicit FRED series IDs always refer to USA unless another country is explicitly specified
  const combinedInd = `${indParam || ''} ${fullQuery || ''}`;
  const explicitFred = Object.keys(FRED_DIRECT_MAP).find((k) => new RegExp(`\\b${k}\\b`).test(combinedInd));

  const paramHits = findStaticAll(countryParam, true);
  if (paramHits.length) return paramHits;

  // If countryParam was explicitly given (e.g. "Atlantis" or "Mongolia"), resolve IT before checking fullQuery
  if (String(countryParam || '').trim()) {
    const dynParam = await lookupDynamicWbCountry(countryParam);
    if (dynParam) return [dynParam];
    // Explicit unrecognized country param -> do NOT guess another country
    return [];
  }

  const queryHits = findStaticAll(fullQuery, false);
  if (queryHits.length) {
    // Filter out "World" if it came from "World Bank" / "World Development Indicators" and another real country was matched!
    if (queryHits.length > 1 && queryHits.some((c) => c.iso === 'WLD') && /\bworld\s+(?:bank|development)\b/i.test(fullQuery) && !/\b(?:global|worldwide|world\s+(?:gdp|inflation|unemployment|population|economy))\b/i.test(fullQuery)) {
      return queryHits.filter((c) => c.iso !== 'WLD');
    }
    return queryHits;
  }

  const dynQuery = await lookupDynamicWbCountry(fullQuery);
  if (dynQuery) return [dynQuery];

  if (explicitFred) return [BY_ISO3.get('USA')];

  return [];
}

function extractRequestedYear(yearParam, fullQuery) {
  const curYr = new Date().getUTCFullYear();
  if (yearParam !== null && yearParam !== undefined && String(yearParam).trim() !== '') {
    const m = String(yearParam).match(/\b(19\d{2}|20\d{2}|2100)\b/);
    if (m) return Number(m[1]);
  }
  const s = String(fullQuery || '');
  // Ignore years inside "1960–present" or "COICOP 2018" or "EU27_2020"
  const cleaned = s.replace(/\bEU27_2020\b/gi, '').replace(/\bCOICOP[\s-]*2018\b/gi, '');
  const allYears = [...cleaned.matchAll(/\b(19[6-9]\d|20\d{2}|2100)\b/g)].map((m) => Number(m[1]));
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

  // 2. Explicit FRED series ID anywhere in indicator or query (e.g. CPIAUCSL, PCEPILFE, UNRATE, T10Y2Y)
  const fredMatches = [];
  for (const fredId of Object.keys(FRED_DIRECT_MAP)) {
    if (fredId === 'GDP') continue; // avoid matching normal English word GDP as FRED-only
    if (new RegExp(`\\b${fredId}\\b`).test(combinedRaw)) {
      fredMatches.push({ type: 'fred_exact', fredId, ...FRED_DIRECT_MAP[fredId] });
    }
  }
  if (fredMatches.length > 0) return fredMatches.slice(0, 3);

  // Normalize underscores and hyphens to spaces so snake_case params like `gdp_growth`, `debt_to_gdp`, `policy_rate` ALWAYS match!
  const s = combinedRaw.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  const found = [];
  const add = (key) => { if (!found.includes(key)) found.push(key); };

  // A. Specific inflation & price indices (check PPI, PCE, Core CPI BEFORE generic inflation/CPI!)
  const hasPpi = /\bproducer\s+price|\bppi\b/.test(s);
  const hasCorePce = /\bcore\s+pce\b|\bpce\s+(?:ex|excluding)\s+food/.test(s);
  const hasPce = !hasCorePce && (/\bpce\b|\bpersonal\s+consumption\s+expenditure/.test(s));
  const hasCoreCpi = /\bcore\s+cpi\b|\bcore\s+inflation\b|\bcpi\s+(?:ex|excluding)\s+food/.test(s);
  const hasGdpDeflator = /\bgdp\s+deflator\b/.test(s);
  const hasHeadlineCpi = /\bheadline\s+(?:cpi|inflation)\b|\bcpi\s+u\b|\bhicp\b|\bconsumer\s+price|\bcpi\b/.test(s);

  if (hasPpi) add('ppi');
  if (hasCorePce) add('core_pce');
  if (hasPce) add('pce');
  if (hasCoreCpi) add('core_cpi');
  if (hasGdpDeflator) add('gdp_deflator');
  // Only add generic `inflation` if headline CPI/HICP is requested OR generic "inflation" wasn't solely qualifying PPI/Core PCE/PCE/Core CPI/GDP deflator
  if (hasHeadlineCpi && !hasCoreCpi) {
    add('inflation');
  } else if (/\bheadline\s+(?:cpi|inflation)\b/.test(s)) {
    add('inflation');
  } else if (/\binflation\b/.test(s) && !hasPpi && !hasCorePce && !hasPce && !hasCoreCpi && !hasGdpDeflator) {
    add('inflation');
  }

  // B. Treasury yields & yield curve spread (independent ifs — NEVER else-if!)
  const wantsYieldSpread = /\byield\s+(?:curve\s+)?spread\b|\byield\s+curve\b|\b2s10s\b|\b10y\s*2y\b|\b10\s*year\s*(?:minus|vs\.?|over)\s*2\s*year\b|\b2\s*year\s+and\s+10\s*year\b.*\b(?:spread|curve)\b/.test(s);
  if (wantsYieldSpread) {
    add('yield_spread');
  } else {
    if (/\b10\s*(?:year|yr|y)\s+(?:us\s+|u\.s\.\s+)?treasury\b|\b10y\s+treasury\b|\b10\s*(?:year|yr)\s+yield\b|\b10\s*year\s+bond\s+yield\b/.test(s)) add('treasury_10y');
    if (/\b2\s*(?:year|yr|y)\s+(?:us\s+|u\.s\.\s+)?treasury\b|\b2y\s+treasury\b|\b2\s*(?:year|yr)\s+yield\b/.test(s)) add('treasury_2y');
    if (/\b5\s*(?:year|yr|y)\s+(?:us\s+|u\.s\.\s+)?treasury\b|\b5y\s+treasury\b|\b5\s*(?:year|yr)\s+yield\b/.test(s)) add('treasury_5y');
    if (/\b30\s*(?:year|yr|y)\s+(?:us\s+|u\.s\.\s+)?treasury\b|\b30y\s+treasury\b|\b30\s*(?:year|yr)\s+yield\b/.test(s)) add('treasury_30y');
    if (/\btreasury\s+yield\b/.test(s) && !found.some((k) => k.startsWith('treasury_'))) add('treasury_10y');
  }

  // C. Central bank policy rates
  if (/\bfed(?:eral)?\s+funds\b|\bfed\s+(?:policy\s+|interest\s+|target\s+)?rate\b|\bfed\s+target\s+range\b|\btarget\s+range\b|\beffr\b|\bpolicy\s+(?:interest\s+)?rate\b|\bcash\s+rate\b|\bovernight\s+rate\b|\bselic\b|\becb\s+(?:deposit|refinancing|policy|interest|lending)?\s*(?:facility\s+)?rate\b|\bdeposit\s+(?:facility\s+)?rate\b|\bmain\s+refinancing\s+rate\b|\bmarginal\s+lending\s+(?:facility\s+)?rate\b|\bbank\s+of\s+(?:england|japan|canada|korea|mexico)\s+(?:bank\s+|policy\s+|interest\s+)?rate\b|\b(?:boe|boj|boc|bok|rba|snb|rbi|pboc|rbnz|riksbank|norges\s+bank|banxico)\s+(?:bank\s+|policy\s+|cash\s+|interest\s+)?rate\b|\bbank\s+rate\b|\bcentral\s+bank\s+(?:policy\s+|interest\s+)?rate\b|\binterest\s+rate\b|\brepo\s+rate\b/.test(s)) {
    add('policy_rate');
  }

  // D. Labor market (nonfarm payrolls, wages, youth unemployment, unemployment, labor force)
  if (/\bnon\s*farm\s+payrolls?\b|\bpayrolls?\b|\bjobs\s+(?:added|growth|report|change)\b|\bnfp\b/.test(s)) add('nonfarm_payrolls');
  if (/\baverage\s+hourly\s+earnings\b|\bwage\s+growth\b/.test(s)) add('wage_growth');
  if (/\byouth\s+unemployment\b/.test(s)) add('youth_unemployment');
  else if (/\bunemployment\b|\bjobless\b/.test(s)) add('unemployment');
  if (/\blabou?r\s+force\s+participation\b|\bparticipation\s+rate\b|\blabou?r\s+force\b/.test(s)) add('labor_force');

  // E. Compound GDP-denominator indicators FIRST (prevents matching standalone `gdp` on "debt to GDP" or "exports as % of GDP"!)
  const hasDebt = /\b(?:government|public|national|sovereign|gross)?\s*debt\b/.test(s);
  const hasFiscal = /\bfiscal\s+(?:balance|deficit|surplus)\b|\bbudget\s+(?:deficit|surplus|balance)\b|\bnet\s+(?:lending|borrowing)\b/.test(s);
  const hasCurrentAccount = /\bcurrent\s+account\b/.test(s);
  const hasExports = /\bexports?\b/.test(s) && !/\bexport\s+(?:control|ban|restriction)\b/.test(s);
  const hasImports = /\bimports?\b/.test(s) && !/\bimport\s+(?:tariff|ban|duty)\b/.test(s);
  const hasTrade = /\b(?:total\s+)?trade\b/.test(s) && !hasExports && !hasImports && !/\btrade\s+(?:war|agreement|deal|tariff)\b/.test(s);
  const hasFdi = /\bfdi\b|\bforeign\s+direct\s+investment\b/.test(s);
  const hasMilitary = /\bmilitary\s+(?:expenditure|spending)\b|\bdefense\s+spending\b/.test(s);

  if (hasDebt) add('debt_to_gdp');
  if (hasFiscal) add('fiscal_balance');
  if (hasCurrentAccount) add('current_account');
  if (hasExports) add('exports');
  if (hasImports) add('imports');
  if (hasTrade) add('trade');
  if (hasFdi) add('fdi');
  if (hasMilitary) add('military_spending');

  // F. GDP family (per capita PPP, per capita, growth, or standalone nominal GDP)
  const hasGdpPerCapitaPpp = /\bgdp\s+per\s+capita\b.*\bppp\b|\bppp\b.*\bgdp\s+per\s+capita\b|\bper\s+capita\s+gdp\b.*\bppp\b/.test(s);
  const hasGdpPerCapita = !hasGdpPerCapitaPpp && (/\bgdp\s+per\s+capita\b|\bper\s+capita\s+gdp\b/.test(s));
  const hasGdpGrowth = /\bgdp\s+(?:annual\s+|real\s+|quarterly\s+)?growth\b|\breal\s+gdp\b|\beconomic\s+growth\b|\beconomy\s+growing\b|\bhow\s+fast\b.*\bgrowing\b|\bgrowth\s+rate\b/.test(s);
  const gdpUsedAsDenominator = hasDebt || hasFiscal || hasCurrentAccount || hasExports || hasImports || hasTrade || hasFdi || hasMilitary || hasGdpDeflator;

  if (hasGdpPerCapitaPpp) add('gdp_per_capita_ppp');
  else if (hasGdpPerCapita) add('gdp_per_capita');
  else if (hasGdpGrowth) add('gdp_growth');
  else if ((/\bgdp\b|\bgross\s+domestic\s+product\b/.test(s)) && (!gdpUsedAsDenominator || /\bnominal\s+gdp\b|\btotal\s+gdp\b|\bgdp\s+size\b|\bgdp\s+and\b/.test(s))) {
    add('gdp');
  }

  // G. Additional macro series (FX reserves, M2, industrial production, retail sales, sentiment, housing, demographics, Gini, renewable)
  if (/\b(?:foreign\s+exchange|fx|international|total)\s+reserves\b|\bforex\s+reserves\b/.test(s)) add('fx_reserves');
  if (/\bm2\b|\bmoney\s+supply\b/.test(s)) add('m2');
  if (/\bindustrial\s+production\b/.test(s)) add('industrial_production');
  if (/\bretail\s+sales\b/.test(s)) add('retail_sales');
  if (/\bconsumer\s+(?:sentiment|confidence)\b|\bmichigan\s+sentiment\b/.test(s)) add('consumer_sentiment');
  if (/\bhousing\s+starts\b/.test(s)) add('housing_starts');
  if (/\bpopulation\s+growth\b/.test(s)) add('population_growth');
  else if (/\bpopulation\b/.test(s)) add('population');
  if (/\blife\s+expectancy\b/.test(s)) add('life_expectancy');
  if (/\bgini\b/.test(s)) add('gini');
  if (/\brenewable\b/.test(s)) add('renewable');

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

// --- 1. Official FRED Public CSV (St. Louis Fed — ~100ms, 1947–present!) ---
async function fetchFredSeries(seriesId, mode, label, unit, agency, targetYear = null) {
  const curYr = new Date().getUTCFullYear();
  const startYr = targetYear ? Math.max(1947, Number(targetYear) - 2) : (curYr - 2);
  const endParam = targetYear ? `&coed=${Number(targetYear)}-12-31` : '';
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(seriesId)}&cosd=${startYr}-01-01${endParam}`;
  const txt = await fetchTextTimeout(url, {
    headers: { Accept: 'text/csv,text/plain,*/*', 'User-Agent': BROWSER_UA },
    cf: { cacheTtl: 1800 },
  }, 2400);
  if (!txt || txt.startsWith('<')) return null;

  const rows = [];
  for (const line of txt.trim().split(/\r?\n/).slice(1)) {
    const parts = line.split(',');
    if (parts.length < 2) continue;
    const dt = parts[0].trim();
    const raw = parts[1].trim();
    if (!dt || !raw || raw === '.') continue;
    const val = Number(raw);
    if (Number.isFinite(val)) rows.push({ date: dt, value: val });
  }
  if (!rows.length) return null;

  // Calendar-year annual average for a past completed year (e.g. "US inflation in 2025")
  if (targetYear && Number(targetYear) < curYr) {
    const ty = Number(targetYear);
    const tyRows = rows.filter((r) => r.date.startsWith(`${ty}-`));
    if (!tyRows.length) return null;
    if (mode === 'yoy_index') {
      const prevRows = rows.filter((r) => r.date.startsWith(`${ty - 1}-`));
      if (tyRows.length < 6 || prevRows.length < 6) return null;
      const avgCur = tyRows.reduce((a, b) => a + b.value, 0) / tyRows.length;
      const avgPrev = prevRows.reduce((a, b) => a + b.value, 0) / prevRows.length;
      const yoy = ((avgCur - avgPrev) / avgPrev) * 100;
      return {
        indicator: `${label} (annual average)`,
        series_id: `FRED:${seriesId}`,
        value: Number(yoy.toFixed(2)),
        previous_value: null,
        previous_year: String(ty - 1),
        unit: '%',
        period: String(ty),
        year: ty,
        frequency: 'annual average (from monthly series)',
        source: `${agency} (${seriesId})`,
        source_url: `https://fred.stlouisfed.org/series/${seriesId}`,
      };
    }
    const avg = tyRows.reduce((a, b) => a + b.value, 0) / tyRows.length;
    return {
      indicator: `${label} (annual average)`,
      series_id: `FRED:${seriesId}`,
      value: Number(avg.toFixed(2)),
      previous_value: null,
      previous_year: null,
      unit,
      period: String(ty),
      year: ty,
      frequency: 'annual average',
      source: `${agency} (${seriesId})`,
      source_url: `https://fred.stlouisfed.org/series/${seriesId}`,
    };
  }

  const last = rows[rows.length - 1];
  const prev = rows.length >= 2 ? rows[rows.length - 2] : null;
  if (targetYear && Number(last.date.slice(0, 4)) !== Number(targetYear)) return null;

  const toQuarter = (dt) => {
    const m = Number(dt.slice(5, 7));
    const q = Math.floor((m - 1) / 3) + 1;
    return `${dt.slice(0, 4)}-Q${q}`;
  };
  const prevMonthDiff = prev
    ? (Number(last.date.slice(0, 4)) - Number(prev.date.slice(0, 4))) * 12 + (Number(last.date.slice(5, 7)) - Number(prev.date.slice(5, 7)))
    : 0;
  const isQuarterly = seriesId === 'A191RL1Q225SBEA' || seriesId === 'GDP' || (prevMonthDiff === 3 && last.date.endsWith('-01'));
  const isMonthly = !isQuarterly && rows.length >= 3 && prevMonthDiff === 1 && last.date.endsWith('-01');
  const periodStr = isQuarterly ? toQuarter(last.date) : (isMonthly ? last.date.slice(0, 7) : last.date);
  const prevPeriodStr = prev ? (isQuarterly ? toQuarter(prev.date) : (isMonthly ? prev.date.slice(0, 7) : prev.date)) : null;

  if (mode === 'yoy_index') {
    const yrAgoDate = `${Number(last.date.slice(0, 4)) - 1}${last.date.slice(4)}`;
    const yrAgo = rows.find((r) => r.date === yrAgoDate);
    if (!yrAgo) return null;
    const yoy = ((last.value - yrAgo.value) / yrAgo.value) * 100;
    let priorYoy = null;
    if (prev) {
      const pYrAgoDate = `${Number(prev.date.slice(0, 4)) - 1}${prev.date.slice(4)}`;
      const pYrAgo = rows.find((r) => r.date === pYrAgoDate);
      if (pYrAgo) priorYoy = ((prev.value - pYrAgo.value) / pYrAgo.value) * 100;
    }
    return {
      indicator: label,
      series_id: `FRED:${seriesId}`,
      value: Number(yoy.toFixed(2)),
      previous_value: priorYoy !== null ? Number(priorYoy.toFixed(2)) : null,
      previous_year: prevPeriodStr,
      unit: '%',
      period: periodStr,
      year: Number(last.date.slice(0, 4)),
      frequency: 'monthly (YoY)',
      source: `${agency} (${seriesId})`,
      source_url: `https://fred.stlouisfed.org/series/${seriesId}`,
    };
  }

  if (mode === 'mom_diff') {
    if (!prev) return null;
    const diffK = last.value - prev.value;
    const prev2 = rows.length >= 3 ? rows[rows.length - 3] : null;
    const prevDiffK = prev2 ? (prev.value - prev2.value) : null;
    return {
      indicator: label,
      series_id: `FRED:${seriesId}`,
      value: Number(diffK.toFixed(1)),
      level_thousands: Number(last.value.toFixed(1)),
      previous_value: prevDiffK !== null ? Number(prevDiffK.toFixed(1)) : null,
      previous_year: prevPeriodStr,
      unit: 'thousand jobs (MoM change)',
      period: periodStr,
      year: Number(last.date.slice(0, 4)),
      frequency: 'monthly (MoM)',
      source: `${agency} (${seriesId})`,
      source_url: `https://fred.stlouisfed.org/series/${seriesId}`,
    };
  }

  return {
    indicator: label,
    series_id: `FRED:${seriesId}`,
    value: Number(last.value.toFixed(2)),
    previous_value: prev ? Number(prev.value.toFixed(2)) : null,
    previous_year: prevPeriodStr,
    unit,
    period: periodStr,
    year: Number(last.date.slice(0, 4)),
    frequency: isQuarterly ? 'quarterly (SAAR)' : (isMonthly ? 'monthly' : 'daily'),
    source: `${agency} (${seriesId})`,
    source_url: `https://fred.stlouisfed.org/series/${seriesId}`,
  };
}

// --- 2. Official US BLS API v2 POST (raced alongside FRED for US CPI/Core CPI/Unemployment/CIVPART) ---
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
  }, 2400);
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

// --- 3. DBnomics BEA NIPA Fallback for US PCE / Core PCE ---
async function fetchDbnomicsBeaPce(seriesCode, label) {
  const url = `https://api.db.nomics.world/v22/series/BEA/NIPA-T20804/${seriesCode}?observations=1`;
  const d = await fetchJsonTimeout(url, {
    headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
    cf: { cacheTtl: 3600 },
  }, 2400);
  const doc = d?.series?.docs?.[0];
  if (!doc || !Array.isArray(doc.period) || !Array.isArray(doc.value)) return null;
  const rows = [];
  for (let i = 0; i < doc.period.length; i++) {
    const v = Number(doc.value[i]);
    const p = String(doc.period[i] || '');
    if (/^\d{4}-\d{2}$/.test(p) && Number.isFinite(v)) rows.push({ period: p, value: v });
  }
  if (rows.length < 13) return null;
  const last = rows[rows.length - 1];
  const prev = rows[rows.length - 2];
  const yrAgoP = `${Number(last.period.slice(0, 4)) - 1}${last.period.slice(4)}`;
  const yrAgo = rows.find((r) => r.period === yrAgoP);
  if (!yrAgo) return null;
  const yoy = ((last.value - yrAgo.value) / yrAgo.value) * 100;
  const pYrAgoP = `${Number(prev.period.slice(0, 4)) - 1}${prev.period.slice(4)}`;
  const pYrAgo = rows.find((r) => r.period === pYrAgoP);
  const prevYoy = pYrAgo ? ((prev.value - pYrAgo.value) / pYrAgo.value) * 100 : null;
  return {
    indicator: label,
    series_id: `BEA:${seriesCode}`,
    value: Number(yoy.toFixed(2)),
    previous_value: prevYoy !== null ? Number(prevYoy.toFixed(2)) : null,
    previous_year: prev.period,
    unit: '%',
    period: last.period,
    year: Number(last.period.slice(0, 4)),
    frequency: 'monthly (YoY)',
    source: 'US Bureau of Economic Analysis (BEA NIPA via DBnomics)',
    source_url: 'https://www.bea.gov/data/personal-consumption-expenditures-price-index',
  };
}

// --- 4. Official BIS Monthly CPI YoY (WS_LONG_CPI — 60+ countries!) ---
async function fetchBisMonthlyCpi(bisCode, targetYear = null) {
  if (!bisCode) return null;
  const q = targetYear ? `startPeriod=${targetYear}-01&endPeriod=${targetYear}-12&format=csv` : 'lastNObservations=4&format=csv';
  const url = `https://stats.bis.org/api/v2/data/dataflow/BIS/WS_LONG_CPI/1.0/M.${encodeURIComponent(bisCode)}.771?${q}`;
  const txt = await fetchTextTimeout(url, {
    headers: { Accept: 'text/csv,text/plain,*/*', 'User-Agent': BROWSER_UA },
    cf: { cacheTtl: 3600 },
  }, 2400);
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

// --- 5. Official BIS Central Bank Policy Rates (WS_CBPOL — 38+ central banks live daily!) ---
async function fetchBisPolicyRate(bisCode, targetYear = null) {
  if (!bisCode) return null;
  const q = targetYear ? `startPeriod=${targetYear}-01-01&endPeriod=${targetYear}-12-31&format=csv` : 'lastNObservations=20&format=csv';
  const url = `https://stats.bis.org/api/v2/data/dataflow/BIS/WS_CBPOL/1.0/D.${encodeURIComponent(bisCode)}?${q}`;
  const txt = await fetchTextTimeout(url, {
    headers: { Accept: 'text/csv,text/plain,*/*', 'User-Agent': BROWSER_UA },
    cf: { cacheTtl: 3600 },
  }, 2400);
  if (!txt) return null;
  const lines = txt.trim().split(/\r?\n/);
  if (lines.length < 2) return null;
  const rows = [];
  for (const line of lines.slice(1)) {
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

// --- 6. Official US Treasury Daily Yield Curve CSV (raced with FRED DGS*) ---
async function fetchUsTreasuryYield(tenorLabel, columnMatch, fredId, targetYear = null) {
  const yr = targetYear || new Date().getUTCFullYear();
  const url = `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${yr}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${yr}&page&_format=csv`;
  const [txt, fred] = await Promise.all([
    fetchTextTimeout(url, { headers: { Accept: 'text/csv,text/plain,*/*', 'User-Agent': BROWSER_UA }, cf: { cacheTtl: 1800 } }, 2400),
    fredId ? fetchFredSeries(fredId, 'latest', `US ${tenorLabel} Treasury Constant Maturity Yield`, '%', 'US Treasury via FRED', targetYear) : null,
  ]);
  if (txt) {
    const lines = txt.trim().split(/\r?\n/);
    if (lines.length >= 2) {
      const cols = lines[0].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
      const colIdx = cols.findIndex((c) => c.toLowerCase() === columnMatch.toLowerCase());
      if (colIdx >= 0) {
        const validRows = [];
        for (const line of lines.slice(1, 10)) {
          const parts = line.split(',').map((c) => c.replace(/^"|"$/g, '').trim());
          const v = Number(parts[colIdx]);
          if (parts[0] && Number.isFinite(v)) validRows.push({ date: parts[0], value: v });
        }
        if (validRows.length) {
          const last = validRows[0];
          const prev = validRows[1] || null;
          const toIso = (s) => {
            const dm = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
            return dm ? `${dm[3]}-${dm[1]}-${dm[2]}` : s;
          };
          const isoDate = toIso(last.date);
          return {
            indicator: `US ${tenorLabel} Treasury Constant Maturity Yield`,
            series_id: `USTREASURY:${columnMatch.replace(/\s+/g, '')}`,
            value: Number(last.value.toFixed(2)),
            previous_value: prev ? Number(prev.value.toFixed(2)) : null,
            previous_year: prev ? toIso(prev.date) : null,
            unit: '%',
            period: isoDate,
            year: Number(isoDate.slice(0, 4)) || yr,
            frequency: 'daily',
            source: 'US Department of the Treasury (Daily Treasury Par Yield Curve)',
            source_url: 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve',
          };
        }
      }
    }
  }
  return fred;
}

async function fetchUsYieldSpread(targetYear = null) {
  const [y10, y2, fredSpread] = await Promise.all([
    fetchUsTreasuryYield('10-Year', '10 Yr', 'DGS10', targetYear),
    fetchUsTreasuryYield('2-Year', '2 Yr', 'DGS2', targetYear),
    fetchFredSeries('T10Y2Y', 'latest', 'US 10-Year minus 2-Year Treasury Yield Spread', '%', 'Federal Reserve Bank of St. Louis (FRED)', targetYear),
  ]);
  if (y10 && y2) {
    const spread = Number((y10.value - y2.value).toFixed(2));
    const bps = Math.round((y10.value - y2.value) * 100);
    return {
      indicator: 'US 10-Year minus 2-Year Treasury Yield Spread (2s10s)',
      series_id: 'USTREASURY:10Y-2Y',
      value: spread,
      spread_bps: bps,
      yield_10y: y10.value,
      yield_2y: y2.value,
      previous_value: fredSpread?.previous_value ?? null,
      previous_year: fredSpread?.previous_year ?? null,
      unit: '%',
      period: y10.period,
      year: y10.year,
      frequency: 'daily',
      source: y10.source,
      source_url: y10.source_url,
    };
  }
  return fredSpread;
}

// --- 7. Official NY Fed Markets API + FRED DFEDTARL/DFEDTARU (Federal Funds Target Range & EFFR) ---
async function fetchUsFedFunds(targetYear = null) {
  const curYr = new Date().getUTCFullYear();
  if (!targetYear || targetYear >= curYr) {
    const [nyf, fl, fu] = await Promise.all([
      fetchJsonTimeout('https://markets.newyorkfed.org/api/rates/unsecured/effr/last/1.json', {
        headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
        cf: { cacheTtl: 1800 },
      }, 2400),
      fetchFredSeries('DFEDTARL', 'latest', 'Federal Funds Target Lower Limit', '%', 'Federal Reserve via FRED', null),
      fetchFredSeries('DFEDTARU', 'latest', 'Federal Funds Target Upper Limit', '%', 'Federal Reserve via FRED', null),
    ]);
    const ref = nyf?.refRates?.[0];
    if (ref) {
      return {
        indicator: 'US Federal Funds Rate',
        series_id: 'NYFED:EFFR',
        value: Number(ref.percentRate),
        target_range_low: ref.targetRateFrom ?? fl?.value ?? null,
        target_range_high: ref.targetRateTo ?? fu?.value ?? null,
        unit: '%',
        period: ref.effectiveDate,
        year: Number(String(ref.effectiveDate).slice(0, 4)),
        frequency: 'daily',
        source: 'Federal Reserve Bank of New York (EFFR)',
        source_url: 'https://www.newyorkfed.org/markets/reference-rates/effr',
      };
    }
    if (fl && fu) {
      return {
        indicator: 'US Federal Funds Target Range',
        series_id: 'FRED:DFEDTARL,DFEDTARU',
        value: fu.value,
        target_range_low: fl.value,
        target_range_high: fu.value,
        unit: '%',
        period: fu.period,
        year: fu.year,
        frequency: 'daily',
        source: 'Federal Reserve Board via FRED (DFEDTARL/DFEDTARU)',
        source_url: 'https://fred.stlouisfed.org/series/DFEDTARU',
      };
    }
  }
  return fetchBisPolicyRate('US', targetYear);
}

// --- 8. Official ECB Policy Rates (with future-effective-date awareness!) ---
async function fetchEcbPolicyRate(flow, key, label) {
  const url = `https://data-api.ecb.europa.eu/service/data/${flow}/${key}?lastNObservations=4&format=jsondata`;
  const d = await fetchJsonTimeout(url, {
    headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
    cf: { cacheTtl: 1800 },
  }, 2600);
  const seriesObj = d?.dataSets?.[0]?.series;
  if (!seriesObj) return null;
  const first = Object.values(seriesObj)[0];
  const obs = first?.observations || {};
  const timeVals = d?.structure?.dimensions?.observation?.[0]?.values || [];
  const keys = Object.keys(obs).map(Number).sort((a, b) => a - b);
  if (!keys.length) return null;

  const entries = keys
    .map((k) => ({ period: timeVals[k]?.id || null, value: Number(obs[String(k)]?.[0]) }))
    .filter((e) => e.period && Number.isFinite(e.value));
  if (!entries.length) return null;

  const todayIso = new Date().toISOString().slice(0, 10);
  const last = entries[entries.length - 1];
  const prev = entries.length >= 2 ? entries[entries.length - 2] : null;
  const isUpcoming = last.period > todayIso && prev && prev.period <= todayIso;

  return {
    indicator: label,
    series_id: `ECB:${flow}/${key}`,
    value: Number(last.value.toFixed(2)),
    previous_value: prev ? Number(prev.value.toFixed(2)) : null,
    previous_year: prev ? prev.period : null,
    upcoming_effective_date: isUpcoming ? last.period : null,
    current_effective_value: isUpcoming ? Number(prev.value.toFixed(2)) : Number(last.value.toFixed(2)),
    current_effective_since: isUpcoming ? prev.period : last.period,
    unit: '%',
    period: last.period,
    year: Number(String(last.period).slice(0, 4)),
    frequency: 'policy decision',
    source: 'European Central Bank (ECB Data Portal)',
    source_url: 'https://data.ecb.europa.eu',
  };
}

// --- 9. Official Eurostat 2026 ECOICOP-2 HICP (prc_hicp_minr) & Monthly Unemployment (une_rt_m) ---
async function fetchEurostatHicp(euGeo, targetYear = null) {
  if (!euGeo) return null;
  const geo = euGeo === 'EA20' || euGeo === 'EA21' ? 'EA' : (euGeo === 'EU27_2020' ? 'EU' : euGeo);
  const curYr = new Date().getUTCFullYear();

  // Primary: 2026+ ECOICOP ver.2 table `prc_hicp_minr` (live through 2026-11!)
  if (!targetYear || Number(targetYear) >= curYr) {
    const url = `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?geo=${encodeURIComponent(geo)}&unit=RCH_A&coicop18=TOTAL&lastTimePeriod=4`;
    const d = await fetchJsonTimeout(url, {
      headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
      cf: { cacheTtl: 3600 },
    }, 2600);
    if (d?.value && d?.dimension?.time?.category?.index) {
      const entries = Object.entries(d.dimension.time.category.index)
        .map(([period, idx]) => ({ period, val: d.value[String(idx)] }))
        .filter((x) => Number.isFinite(Number(x.val)) && (!targetYear || x.period.startsWith(`${targetYear}-`)))
        .sort((a, b) => a.period.localeCompare(b.period));
      if (entries.length) {
        const last = entries[entries.length - 1];
        const prev = entries.length >= 2 ? entries[entries.length - 2] : null;
        return {
          indicator: 'HICP Consumer Price Inflation (YoY %)',
          series_id: `Eurostat:prc_hicp_minr:${geo}`,
          value: Number(Number(last.val).toFixed(2)),
          previous_value: prev ? Number(Number(prev.val).toFixed(2)) : null,
          previous_year: prev ? prev.period : null,
          unit: '%',
          period: last.period,
          year: Number(String(last.period).slice(0, 4)),
          frequency: 'monthly (YoY)',
          source: 'Eurostat (HICP prc_hicp_minr)',
          source_url: 'https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_minr/default/table',
        };
      }
    }
  }
  return null;
}

async function fetchEurostatUnemployment(country, targetYear = null) {
  const candidates = [];
  if (country.euUnemp) candidates.push(country.euUnemp);
  if (country.iso === 'EMU') candidates.push('EA21', 'EA20', 'EA');
  else if (country.iso === 'EUU') candidates.push('EU27_2020');
  else if (country.eu) candidates.push(country.eu);
  const uniq = [...new Set(candidates)];
  if (!uniq.length) return null;

  for (const geo of uniq) {
    const url = `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/une_rt_m?geo=${encodeURIComponent(geo)}&sex=T&age=TOTAL&s_adj=SA&unit=PC_ACT&lastTimePeriod=4`;
    const d = await fetchJsonTimeout(url, {
      headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
      cf: { cacheTtl: 3600 },
    }, 2500);
    if (!d?.value || !d?.dimension?.time?.category?.index) continue;
    const entries = Object.entries(d.dimension.time.category.index)
      .map(([period, idx]) => ({ period, val: d.value[String(idx)] }))
      .filter((x) => Number.isFinite(Number(x.val)) && (!targetYear || x.period.startsWith(`${targetYear}-`)))
      .sort((a, b) => a.period.localeCompare(b.period));
    if (!entries.length) continue;
    const last = entries[entries.length - 1];
    const prev = entries.length >= 2 ? entries[entries.length - 2] : null;
    return {
      indicator: 'Harmonized Unemployment Rate (monthly SA)',
      series_id: `Eurostat:une_rt_m:${geo}`,
      value: Number(Number(last.val).toFixed(2)),
      previous_value: prev ? Number(Number(prev.val).toFixed(2)) : null,
      previous_year: prev ? prev.period : null,
      unit: '%',
      period: last.period,
      year: Number(String(last.period).slice(0, 4)),
      frequency: 'monthly',
      source: 'Eurostat (une_rt_m)',
      source_url: 'https://ec.europa.eu/eurostat/databrowser/view/une_rt_m/default/table',
    };
  }
  return null;
}

// --- 10. Official Bank of England Bank Rate CSV (IUDBEDR) ---
async function fetchBoeBankRate(targetYear = null) {
  const yr = targetYear || new Date().getUTCFullYear();
  const url = `https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&Datefrom=01/Jan/${Math.max(1975, yr - 1)}&Dateto=31/Dec/${yr}&SeriesCodes=IUDBEDR&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N`;
  const txt = await fetchTextTimeout(url, {
    headers: { 'User-Agent': BROWSER_UA },
    cf: { cacheTtl: 3600 },
  }, 2400);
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

// --- 11. World Bank Data360 API (~350ms, 1960–2025 full WDI) + Legacy v2 + DBnomics WDI + IMF WEO ---
async function fetchWorldBankData360(iso, wbMeta, targetYear = null) {
  const d360Ind = `WB_WDI_${wbMeta.code.replace(/\./g, '_')}`;
  const rangeParams = targetYear
    ? `&timePeriodFrom=${Math.max(1960, Number(targetYear) - 2)}&timePeriodTo=${Number(targetYear)}`
    : '&timePeriodFrom=2018';
  const url = `https://data360api.worldbank.org/data360/data?DATABASE_ID=WB_WDI&INDICATOR=${encodeURIComponent(d360Ind)}&REF_AREA=${encodeURIComponent(iso)}${rangeParams}`;
  const d = await fetchJsonTimeout(url, {
    headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
    cf: { cacheTtl: 14400 },
  }, 2400);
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
    if (!chosen) return { ok: false, year_missing: true, available_latest_year: rows[0].year };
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

async function fetchWorldBankV2(iso, wbMeta, targetYear = null) {
  const q = targetYear ? `date=${Number(targetYear) - 1}:${Number(targetYear)}` : 'mrv=5';
  const wbUrl = `https://api.worldbank.org/v2/country/${encodeURIComponent(iso)}/indicator/${encodeURIComponent(wbMeta.code)}?format=json&${q}`;
  const data = await fetchJsonTimeout(wbUrl, {
    headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
    cf: { cacheTtl: 14400 },
  }, 2000);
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

async function fetchDbnomicsWdi(iso, wbMeta, targetYear = null) {
  const url = `https://api.db.nomics.world/v22/series/WB/WDI/A-${encodeURIComponent(wbMeta.code)}-${encodeURIComponent(iso)}?observations=1`;
  const d = await fetchJsonTimeout(url, {
    headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
    cf: { cacheTtl: 14400 },
  }, 2200);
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

// IMF WEO DataMapper — STRICTLY historical years (< curYr), NEVER forecasts!
async function fetchImfHistorical(iso, imfCode, label, unit, targetYear = null) {
  if (!imfCode) return null;
  const curYr = new Date().getUTCFullYear();
  if (targetYear && Number(targetYear) >= curYr) return null; // never return IMF current/future year forecasts!
  const url = `https://www.imf.org/external/datamapper/api/v1/${encodeURIComponent(imfCode)}/${encodeURIComponent(iso)}`;
  const d = await fetchJsonTimeout(url, {
    headers: { Accept: 'application/json', 'User-Agent': BROWSER_UA },
    cf: { cacheTtl: 14400 },
  }, 2400);
  const series = d?.values?.[imfCode]?.[iso];
  if (!series || typeof series !== 'object') return null;
  const yrs = Object.keys(series)
    .map(Number)
    .filter((y) => y < curYr && Number.isFinite(Number(series[String(y)])))
    .sort((a, b) => a - b);
  if (!yrs.length) return null;
  const chosenYr = targetYear
    ? (Number.isFinite(Number(series[String(targetYear)])) ? Number(targetYear) : null)
    : yrs[yrs.length - 1];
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

async function fetchWorldBankConsensus(iso, wbMeta, targetYear = null, allowImfFallback = true) {
  // For debt-to-GDP / fiscal balance, race Data360 + IMF WEO in parallel (cuts Japan/Germany/China debt latency from 4s -> 0.8s!)
  if (wbMeta.preferImfWhenWbMissing && allowImfFallback && wbMeta.imf) {
    const [d360, imf] = await Promise.all([
      fetchWorldBankData360(iso, wbMeta, targetYear),
      fetchImfHistorical(iso, wbMeta.imf, wbMeta.label, wbMeta.unit, targetYear),
    ]);
    if (d360.ok && (!imf || d360.metric.year >= imf.year)) return { metric: d360.metric, year_missing: false };
    if (imf) return { metric: imf, year_missing: false };
    if (d360.ok) return { metric: d360.metric, year_missing: false };
    if (d360.year_missing) return { metric: null, year_missing: true, available_latest_year: d360.available_latest_year || null };
  }

  // Primary: Official World Bank Data360 API (~350ms)
  const d360 = await fetchWorldBankData360(iso, wbMeta, targetYear);
  if (d360.ok) return { metric: d360.metric, year_missing: false };
  // If Data360 responded cleanly and confirmed WDI stops at `available_latest_year`, skip redundant WB v2/DBnomics mirrors!
  if (d360.year_missing && d360.available_latest_year) {
    if (!allowImfFallback) {
      return { metric: null, year_missing: true, available_latest_year: d360.available_latest_year };
    }
    if (wbMeta.imf) {
      const imf = await fetchImfHistorical(iso, wbMeta.imf, wbMeta.label, wbMeta.unit, targetYear);
      if (imf) return { metric: imf, year_missing: false, wb_latest_year: d360.available_latest_year };
    }
    return { metric: null, year_missing: true, available_latest_year: d360.available_latest_year };
  }

  // Fallback (Data360 error/timeout): WB v2 + DBnomics WDI + IMF WEO in parallel
  const [wbv2, dbn, imf] = await Promise.all([
    fetchWorldBankV2(iso, wbMeta, targetYear),
    fetchDbnomicsWdi(iso, wbMeta, targetYear),
    (allowImfFallback && wbMeta.imf) ? fetchImfHistorical(iso, wbMeta.imf, wbMeta.label, wbMeta.unit, targetYear) : null,
  ]);
  if (wbv2?.ok) return { metric: wbv2.metric, year_missing: false };
  if (dbn && (!imf || targetYear || dbn.year >= imf.year)) return { metric: dbn, year_missing: false };
  if (imf) return { metric: imf, year_missing: false, wb_latest_year: d360.available_latest_year || wbv2?.available_latest_year || null };
  if (d360.year_missing || wbv2?.year_missing) {
    return { metric: null, year_missing: true, available_latest_year: d360.available_latest_year || wbv2?.available_latest_year || null };
  }
  return { metric: null, year_missing: false };
}

function pickFreshest(a, b) {
  if (a && !b) return a;
  if (b && !a) return b;
  if (!a && !b) return null;
  return String(a.period || '') >= String(b.period || '') ? a : b;
}

function formatMetricSentence(countryName, countryIso, m) {
  // Special clarity for Federal Funds Target Range + EFFR
  if (m.target_range_low !== undefined && m.target_range_high !== undefined && m.target_range_low !== null && m.target_range_high !== null) {
    const effPart = Number.isFinite(m.value) && m.series_id === 'NYFED:EFFR'
      ? `, with an effective federal funds rate (EFFR) of ${fmtPctValue(m.value)}%`
      : '';
    return `As of ${m.period}, the US Federal Funds target range is ${fmtPctValue(m.target_range_low)}%–${fmtPctValue(m.target_range_high)}%${effPart} (${m.source})`;
  }

  // Special clarity for ECB announced rate hike/cut taking effect in a few days
  if (m.upcoming_effective_date && m.current_effective_value !== undefined) {
    const diff = m.value - m.current_effective_value;
    const sign = diff >= 0 ? '+' : '';
    const verb = diff > 0 ? 'raised' : (diff < 0 ? 'cut' : 'kept');
    return `${countryName} (${countryIso}) ${m.indicator} is ${fmtPctValue(m.current_effective_value)}% (effective since ${m.current_effective_since}), ${verb} to ${fmtPctValue(m.value)}% effective ${m.upcoming_effective_date} (${sign}${diff.toFixed(2)} percentage points), per ${m.source}`;
  }

  // Special clarity for US 10Y-2Y Yield Spread
  if (m.spread_bps !== undefined && m.yield_10y !== undefined && m.yield_2y !== undefined) {
    const sign = m.value >= 0 ? '+' : '';
    const bpsSign = m.spread_bps >= 0 ? '+' : '';
    return `As of ${m.period}, the US 10-Year minus 2-Year Treasury yield spread (2s10s) is ${sign}${fmtPctValue(m.value)} percentage points (${bpsSign}${m.spread_bps} bps), with the 10-Year yield at ${fmtPctValue(m.yield_10y)}% and the 2-Year yield at ${fmtPctValue(m.yield_2y)}%, per ${m.source}`;
  }

  // Special clarity for Nonfarm Payrolls MoM change
  if (m.level_thousands !== undefined) {
    const sign = m.value >= 0 ? '+' : '';
    const prevPart = m.previous_value !== null && m.previous_value !== undefined
      ? `, compared with ${m.previous_value >= 0 ? '+' : ''}${m.previous_value} thousand jobs in ${formatPeriodLabel(m.previous_year)}`
      : '';
    return `${countryName} (${countryIso}) ${m.indicator} changed by ${sign}${m.value} thousand jobs in ${formatPeriodLabel(m.period)} (total payroll employment: ${m.level_thousands.toLocaleString('en-US')} thousand)${prevPart}, per ${m.source}`;
  }

  let valStr = `${m.value} ${m.unit}`;
  if (m.unit === '%') valStr = `${fmtPctValue(m.value)}%`;
  else if (m.unit === '% of GDP') valStr = `${fmtPctValue(m.value)}% of GDP`;
  else if (m.unit === 'USD' && Math.abs(m.value) >= 1e12) valStr = `$${(m.value / 1e12).toFixed(2)} trillion USD`;
  else if (m.unit === 'USD' && Math.abs(m.value) >= 1e9) valStr = `$${(m.value / 1e9).toFixed(2)} billion USD`;
  else if (m.unit === 'USD') valStr = `$${Number(m.value).toLocaleString('en-US')} USD`;
  else if (m.unit === 'billion USD') valStr = `$${Number(m.value).toLocaleString('en-US')} billion USD`;
  else if (m.unit === 'people') valStr = `${Math.round(m.value).toLocaleString('en-US')}`;

  let prevNote = '';
  if (m.previous_value !== null && m.previous_value !== undefined) {
    const prevYrLabel = m.previous_year ? ` in ${formatPeriodLabel(m.previous_year)}` : '';
    if (m.unit === '%' || m.unit === '% of GDP') {
      const diff = m.value - m.previous_value;
      const sign = diff >= 0 ? '+' : '';
      const unitSuffix = m.unit === '% of GDP' ? '% of GDP' : '%';
      prevNote = `, compared with ${fmtPctValue(m.previous_value)}${unitSuffix}${prevYrLabel} (${sign}${diff.toFixed(2)} percentage points)`;
    } else if (m.unit === 'USD' && Math.abs(m.previous_value) >= 1e12) {
      prevNote = `, compared with $${(m.previous_value / 1e12).toFixed(2)} trillion USD${prevYrLabel}`;
    } else if (m.unit === 'USD' && Math.abs(m.previous_value) >= 1e9) {
      prevNote = `, compared with $${(m.previous_value / 1e9).toFixed(2)} billion USD${prevYrLabel}`;
    } else if (m.unit === 'USD') {
      prevNote = `, compared with $${Number(m.previous_value).toLocaleString('en-US')} USD${prevYrLabel}`;
    } else {
      prevNote = `, compared with ${Number(m.previous_value).toLocaleString('en-US')}${prevYrLabel}`;
    }
  }

  const lagNote = m.is_world_bank ? ' (annual World Bank WDI series)' : ` (${m.frequency})`;
  const prefix = m.is_annual_context ? 'On an annual basis, ' : '';
  return `${prefix}${countryName} (${countryIso}) ${m.indicator} for ${formatPeriodLabel(m.period)} was ${valStr}${prevNote}${lagNote}, per ${m.source}`;
}

async function fetchIndicatorsForCountry(country, reqIndicators, requestedYear, opts) {
  const { curYr, qLower, explicitlyWorldBankOrAnnual, explicitlyMonthlyOrAgency, includeAnnualContext } = opts;
  const missingNotes = [];

  const fetchedArrays = await Promise.all(
    reqIndicators.slice(0, 3).map(async (req) => {
      // Case A: Explicit World Bank WDI code (FP.CPI.TOTL.ZG, SL.UEM.TOTL.ZS, etc.)
      if (req.type === 'wb_exact') {
        const res = await fetchWorldBankConsensus(country.iso, req, requestedYear, false);
        if (res.metric) return [{ ...res.metric, _country: country }];
        if (res.year_missing) {
          missingNotes.push(`World Bank ${req.code} has no published observation for ${country.name} in ${requestedYear}${res.available_latest_year ? ` (latest published year: ${res.available_latest_year})` : ''}.`);
        }
        return [];
      }

      // Case B: Explicit FRED series ID
      if (req.type === 'fred_exact') {
        const m = await fetchFredSeries(req.fredId, req.mode, req.label, req.unit, req.agency, requestedYear);
        return m ? [{ ...m, _country: country }] : [];
      }

      // Case C: US Treasury Yields & 10Y-2Y Spread
      if (req.type === 'yield_spread') {
        if (country.iso !== 'USA') {
          missingNotes.push(`Daily 10Y-2Y sovereign yield curve spread is currently covered for US Treasuries only, not ${country.name}.`);
          return [];
        }
        const m = await fetchUsYieldSpread(requestedYear);
        return m ? [{ ...m, _country: country }] : [];
      }
      if (req.type === 'treasury_10y') {
        const m = await fetchUsTreasuryYield('10-Year', '10 Yr', 'DGS10', requestedYear);
        return m ? [{ ...m, _country: country }] : [];
      }
      if (req.type === 'treasury_2y') {
        const m = await fetchUsTreasuryYield('2-Year', '2 Yr', 'DGS2', requestedYear);
        return m ? [{ ...m, _country: country }] : [];
      }
      if (req.type === 'treasury_5y') {
        const m = await fetchUsTreasuryYield('5-Year', '5 Yr', 'DGS5', requestedYear);
        return m ? [{ ...m, _country: country }] : [];
      }
      if (req.type === 'treasury_30y') {
        const m = await fetchUsTreasuryYield('30-Year', '30 Yr', 'DGS30', requestedYear);
        return m ? [{ ...m, _country: country }] : [];
      }

      // Case D: Central Bank Policy Rates (NY Fed, ECB, BoE, and 38+ BIS central banks!)
      if (req.type === 'policy_rate') {
        if (country.iso === 'USA') {
          const ff = await fetchUsFedFunds(requestedYear);
          return ff ? [{ ...ff, _country: country }] : [];
        }
        if (country.iso === 'EMU' || country.iso === 'EUU') {
          const wantsMrr = /\bmain\s+refinancing\b|\bmrr\b/i.test(qLower);
          const wantsMlfr = /\bmarginal\s+lending\b|\bmlfr\b/i.test(qLower);
          if (!requestedYear || requestedYear >= curYr) {
            const [ecbDfr, ecbMrr, ecbMlfr, bisXm] = await Promise.all([
              fetchEcbPolicyRate('FM', 'B.U2.EUR.4F.KR.DFR.LEV', 'ECB Deposit Facility Rate'),
              wantsMrr ? fetchEcbPolicyRate('FM', 'B.U2.EUR.4F.KR.MRR_FR.LEV', 'ECB Main Refinancing Rate') : null,
              wantsMlfr ? fetchEcbPolicyRate('FM', 'B.U2.EUR.4F.KR.MLFR.LEV', 'ECB Marginal Lending Facility Rate') : null,
              fetchBisPolicyRate('XM', null),
            ]);
            if (wantsMlfr && ecbMlfr) return [{ ...ecbMlfr, _country: country }];
            if (wantsMrr && ecbMrr) return [{ ...ecbMrr, _country: country }];
            if (ecbDfr) return [{ ...ecbDfr, _country: country }];
            if (bisXm) return [{ ...bisXm, _country: country }];
          } else {
            const bisHist = await fetchBisPolicyRate('XM', requestedYear);
            if (bisHist) return [{ ...bisHist, _country: country }];
          }
          return [];
        }
        if (country.iso === 'GBR') {
          const [boe, bisGb] = await Promise.all([
            fetchBoeBankRate(requestedYear),
            fetchBisPolicyRate('GB', requestedYear),
          ]);
          if (boe) return [{ ...boe, _country: country }];
          if (bisGb) return [{ ...bisGb, _country: country }];
          return [];
        }
        if (country.bis) {
          const bisPol = await fetchBisPolicyRate(country.bis, requestedYear);
          if (bisPol) return [{ ...bisPol, _country: country }];
        }
        if (!/\breal\s+interest\b/i.test(qLower)) {
          missingNotes.push(`Live central bank policy rate for ${country.name} (${country.iso}) is not available from NY Fed, ECB, Bank of England, or BIS policy-rate feeds.`);
          return [];
        }
      }

      // Case E: US-specific high-frequency FRED/BLS/BEA series (Core PCE, PCE, Core CPI, PPI, Nonfarm Payrolls, Wages, M2, Industrial Prod, Retail Sales, Sentiment, Housing)
      if (['core_pce', 'pce', 'core_cpi', 'ppi', 'nonfarm_payrolls', 'wage_growth', 'm2', 'industrial_production', 'retail_sales', 'consumer_sentiment', 'housing_starts'].includes(req.type)) {
        if (country.iso !== 'USA') {
          missingNotes.push(`Official live ${req.type.replace(/_/g, ' ')} feed is currently covered for the United States (BLS/BEA/FRED) only, not ${country.name}; no unrelated indicator is substituted.`);
          return [];
        }
        if (req.type === 'core_pce') {
          const [fred, bea] = await Promise.all([
            fetchFredSeries('PCEPILFE', 'yoy_index', 'US Core PCE Inflation ex Food & Energy (YoY %)', '%', 'US Bureau of Economic Analysis via FRED', requestedYear),
            !requestedYear ? fetchDbnomicsBeaPce('DPCCRG-M', 'US Core PCE Inflation ex Food & Energy (YoY %)') : null,
          ]);
          const best = pickFreshest(fred, bea);
          return best ? [{ ...best, _country: country }] : [];
        }
        if (req.type === 'pce') {
          const [fred, bea] = await Promise.all([
            fetchFredSeries('PCEPI', 'yoy_index', 'US Headline PCE Inflation (YoY %)', '%', 'US Bureau of Economic Analysis via FRED', requestedYear),
            !requestedYear ? fetchDbnomicsBeaPce('DPCERG-M', 'US Headline PCE Inflation (YoY %)') : null,
          ]);
          const best = pickFreshest(fred, bea);
          return best ? [{ ...best, _country: country }] : [];
        }
        if (req.type === 'core_cpi') {
          const [fred, bls] = await Promise.all([
            fetchFredSeries('CPILFESL', 'yoy_index', 'US Core CPI Inflation ex Food & Energy (YoY %)', '%', 'US Bureau of Labor Statistics via FRED', requestedYear),
            (!requestedYear || requestedYear === curYr) ? fetchBlsV2('CUSR0000SA0L1E', 'yoy_index', 'US Core CPI Inflation ex Food & Energy (YoY %)', '%') : null,
          ]);
          const best = pickFreshest(bls, fred);
          return best ? [{ ...best, _country: country }] : [];
        }
        const fredSpecMap = {
          ppi: ['PPIFIS', 'yoy_index', 'US Producer Price Index Final Demand (YoY %)', '%', 'US Bureau of Labor Statistics via FRED'],
          nonfarm_payrolls: ['PAYEMS', 'mom_diff', 'US Total Nonfarm Payrolls', 'thousand jobs', 'US Bureau of Labor Statistics via FRED'],
          wage_growth: ['CES0500000003', 'yoy_index', 'US Average Hourly Earnings Growth (YoY %)', '%', 'US Bureau of Labor Statistics via FRED'],
          m2: ['M2SL', 'yoy_index', 'US M2 Money Supply Growth (YoY %)', '%', 'Federal Reserve Board via FRED'],
          industrial_production: ['INDPRO', 'yoy_index', 'US Industrial Production Growth (YoY %)', '%', 'Federal Reserve Board via FRED'],
          retail_sales: ['RSAFS', 'yoy_index', 'US Retail & Food Services Sales Growth (YoY %)', '%', 'US Census Bureau via FRED'],
          consumer_sentiment: ['UMCSENT', 'latest', 'University of Michigan Consumer Sentiment Index', 'index', 'University of Michigan via FRED'],
          housing_starts: ['HOUST', 'latest', 'US Housing Starts (SAAR)', 'thousand units', 'US Census Bureau via FRED'],
        };
        const spec = fredSpecMap[req.type];
        const m = await fetchFredSeries(spec[0], spec[1], spec[2], spec[3], spec[4], requestedYear);
        return m ? [{ ...m, _country: country }] : [];
      }

      // Case F: High-frequency monthly official statistics for latest or current year (2026) when NOT explicitly requesting World Bank annual
      const useWorldBankFirst = explicitlyWorldBankOrAnnual || (requestedYear !== null && requestedYear < curYr && !explicitlyMonthlyOrAgency);

      if (!useWorldBankFirst && (!requestedYear || requestedYear === curYr)) {
        if (country.iso === 'USA') {
          if (req.type === 'inflation') {
            const [fredNsa, blsNsa, bis, wbRes] = await Promise.all([
              fetchFredSeries('CPIAUCNS', 'yoy_index', 'US CPI-U Inflation (YoY %)', '%', 'US Bureau of Labor Statistics via FRED', requestedYear),
              fetchBlsV2('CUUR0000SA0', 'yoy_index', 'US CPI-U Inflation (YoY %)', '%'),
              fetchBisMonthlyCpi('US', requestedYear),
              (includeAnnualContext && !requestedYear) ? fetchWorldBankConsensus('USA', WB_INDICATORS.inflation, null, false) : { metric: null },
            ]);
            const bestMonthly = pickFreshest(pickFreshest(blsNsa, fredNsa), bis);
            const out = [];
            if (bestMonthly) out.push({ ...bestMonthly, _country: country });
            if (wbRes?.metric && includeAnnualContext && !requestedYear) out.push({ ...wbRes.metric, is_annual_context: true, _country: country });
            if (out.length) return out;
          }
          if (req.type === 'unemployment') {
            const [fredU, blsU, wbRes] = await Promise.all([
              fetchFredSeries('UNRATE', 'latest', 'US Unemployment Rate (monthly SA)', '%', 'US Bureau of Labor Statistics via FRED', requestedYear),
              fetchBlsV2('LNS14000000', 'latest', 'US Unemployment Rate (monthly SA)', '%'),
              (includeAnnualContext && !requestedYear) ? fetchWorldBankConsensus('USA', WB_INDICATORS.unemployment, null, false) : { metric: null },
            ]);
            const bestMonthly = pickFreshest(blsU, fredU);
            const out = [];
            if (bestMonthly) out.push({ ...bestMonthly, _country: country });
            if (wbRes?.metric && includeAnnualContext && !requestedYear) out.push({ ...wbRes.metric, is_annual_context: true, _country: country });
            if (out.length) return out;
          }
          if (req.type === 'labor_force') {
            const [fredL, blsL] = await Promise.all([
              fetchFredSeries('CIVPART', 'latest', 'US Labor Force Participation Rate (monthly SA)', '%', 'US Bureau of Labor Statistics via FRED', requestedYear),
              fetchBlsV2('LNS11300000', 'latest', 'US Labor Force Participation Rate (monthly SA)', '%'),
            ]);
            const best = pickFreshest(blsL, fredL);
            if (best) return [{ ...best, _country: country }];
          }
          if (req.type === 'gdp_growth' && (explicitlyMonthlyOrAgency || /\bquarter(?:ly)?\b|\bq[1-4]\b/i.test(qLower))) {
            const fredGdp = await fetchFredSeries('A191RL1Q225SBEA', 'latest', 'US Real GDP Growth (quarterly annualized %)', '%', 'US Bureau of Economic Analysis via FRED', requestedYear);
            if (fredGdp) return [{ ...fredGdp, _country: country }];
          }
        }

        // Euro Area, EU, and EU Member States -> LIVE Eurostat 2026 ECOICOP-2 `prc_hicp_minr` & `une_rt_m` (EA21!)
        if (country.eu || country.iso === 'EMU' || country.iso === 'EUU') {
          if (req.type === 'inflation') {
            const [esH, wbRes] = await Promise.all([
              fetchEurostatHicp(country.eu || (country.iso === 'EUU' ? 'EU' : 'EA'), requestedYear),
              (includeAnnualContext && !requestedYear) ? fetchWorldBankConsensus(country.iso, WB_INDICATORS.inflation, null, false) : { metric: null },
            ]);
            const out = [];
            if (esH) out.push({ ...esH, _country: country });
            if (wbRes?.metric && includeAnnualContext && !requestedYear) out.push({ ...wbRes.metric, is_annual_context: true, _country: country });
            if (out.length) return out;
          }
          if (req.type === 'unemployment') {
            const [esU, wbRes] = await Promise.all([
              fetchEurostatUnemployment(country, requestedYear),
              (includeAnnualContext && !requestedYear) ? fetchWorldBankConsensus(country.iso, WB_INDICATORS.unemployment, null, false) : { metric: null },
            ]);
            const out = [];
            if (esU) out.push({ ...esU, _country: country });
            if (wbRes?.metric && includeAnnualContext && !requestedYear) out.push({ ...wbRes.metric, is_annual_context: true, _country: country });
            if (out.length) return out;
          }
        }

        // Non-US / non-EU countries asking for latest CPI inflation (UK, Japan, Korea, Canada, Australia, China, India, Brazil, etc.) -> BIS live monthly CPI + World Bank annual
        if (req.type === 'inflation' && country.bis && !country.eu && country.iso !== 'USA') {
          const [bisCpi, wbRes] = await Promise.all([
            fetchBisMonthlyCpi(country.bis, requestedYear),
            (includeAnnualContext && !requestedYear) ? fetchWorldBankConsensus(country.iso, WB_INDICATORS.inflation, null, false) : { metric: null },
          ]);
          const out = [];
          if (bisCpi) out.push({ ...bisCpi, _country: country });
          if (wbRes?.metric && includeAnnualContext && !requestedYear) out.push({ ...wbRes.metric, is_annual_context: true, _country: country });
          if (out.length) return out;
        }
      }

      // Case G: World Bank Open Data (Data360 + WB v2 + DBnomics + IMF historicals)
      const wbKey = WB_INDICATORS[req.type] ? req.type : (req.type === 'policy_rate' ? 'real_interest' : null);
      if (!wbKey) return [];
      const wbMeta = WB_INDICATORS[wbKey];
      const wbRes = await fetchWorldBankConsensus(country.iso, wbMeta, requestedYear, !explicitlyWorldBankOrAnnual);
      if (wbRes.metric) return [{ ...wbRes.metric, _country: country }];

      // If a past completed year (< curYr, e.g. US inflation 2025) is not yet published in World Bank WDI AND the caller did NOT restrict to World Bank, compute exact BLS/FRED annual average!
      if (!explicitlyWorldBankOrAnnual && requestedYear && requestedYear < curYr && country.iso === 'USA') {
        if (req.type === 'inflation') {
          const fredAnn = await fetchFredSeries('CPIAUCNS', 'yoy_index', 'US CPI-U Annual Average Inflation (YoY %)', '%', 'US Bureau of Labor Statistics via FRED', requestedYear);
          if (fredAnn) return [{ ...fredAnn, _country: country }];
        }
        if (req.type === 'unemployment') {
          const fredAnn = await fetchFredSeries('UNRATE', 'latest', 'US Unemployment Rate (annual average)', '%', 'US Bureau of Labor Statistics via FRED', requestedYear);
          if (fredAnn) return [{ ...fredAnn, _country: country }];
        }
      }

      if (wbRes.year_missing) {
        missingNotes.push(`World Bank ${wbMeta.code} (${wbMeta.label}) has no published observation for ${country.name} in ${requestedYear}${wbRes.available_latest_year ? ` (latest published year: ${wbRes.available_latest_year})` : ''}.`);
      }
      return [];
    })
  );

  return { metrics: fetchedArrays.flat().filter(Boolean), missingNotes };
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
  const queryRaw = url.searchParams.get('query') || url.searchParams.get('question') || url.searchParams.get('q') || body.query || body.question || body.q || `${countryRaw} ${indRaw} ${yearRaw}`.trim();

  const nowIso = new Date().toISOString();
  const curYr = new Date().getUTCFullYear();

  const countries = await resolveCountries(countryRaw, queryRaw, indRaw);
  const requestedYear = extractRequestedYear(yearRaw, queryRaw);
  let reqIndicators = detectRequestedIndicators(indRaw, queryRaw);

  // 1. Refuse missing or unrecognized country cleanly (NEVER silently substitute United States!)
  if (!countries.length) {
    const msg = countryRaw
      ? `Country or monetary area "${countryRaw}" was not recognized in official World Bank, Eurostat, BIS, or central-bank directories, so no macroeconomic figure is returned or substituted.`
      : 'No country or monetary area was identified in the request. Specify a country name or ISO code (such as United States/USA, Germany/DEU, Euro Area/EMU, United Kingdom/GBR, or Japan/JPN) to retrieve the exact official statistic.';
    return json({
      verdict: 'not_found',
      found: false,
      available: false,
      country: null,
      country_code: null,
      country_iso: null,
      indicator: reqIndicators.map((r) => r.label || WB_INDICATORS[r.type]?.label || r.type).join(', ') || null,
      year: requestedYear,
      period: requestedYear ? String(requestedYear) : null,
      rate_pct: null,
      value: null,
      indicators: [],
      confidence: 0.9,
      as_of: nowIso,
      checked_at: nowIso,
      answer: msg,
      reason: msg,
      summary: msg,
    });
  }

  const primaryCountry = countries[0];

  // 2. If zero indicators matched: default to unemployment ONLY when no specific unsupported indicator was named (e.g. ?country=DE&year=2023)
  if (!reqIndicators.length) {
    const bareParamRequest = !String(indRaw || '').trim() && (
      !String(url.searchParams.get('query') || url.searchParams.get('question') || body.query || body.question || '').trim()
    );
    if (bareParamRequest) {
      reqIndicators = [{ type: 'unemployment' }];
    } else {
      const msg = `The requested indicator for ${primaryCountry.name} (${primaryCountry.iso}) is not covered by this official macroeconomic oracle (covered series: CPI/HICP inflation, Core CPI, PCE/Core PCE, PPI, central bank policy rates, US Treasury yields & 2s10s spread, unemployment, nonfarm payrolls, labor force participation, GDP, GDP growth, GDP per capita, debt-to-GDP, fiscal balance, current account, trade/exports/imports, FX reserves, M2, industrial production, retail sales, consumer sentiment, and any World Bank WDI code). No unrelated statistic is substituted.`;
      return json({
        verdict: 'not_covered',
        found: false,
        available: false,
        country: primaryCountry.name,
        country_code: primaryCountry.iso,
        country_iso: primaryCountry.iso,
        indicator: indRaw || null,
        year: requestedYear,
        period: requestedYear ? String(requestedYear) : null,
        rate_pct: null,
        value: null,
        indicators: [],
        confidence: 0.88,
        as_of: nowIso,
        checked_at: nowIso,
        answer: msg,
        reason: msg,
        summary: msg,
      });
    }
  }

  // 3. Refuse future years cleanly (zero fabricated forecasts, zero silent substitution!)
  if (requestedYear && requestedYear > curYr) {
    const indNames = reqIndicators.map((r) => r.label || WB_INDICATORS[r.type]?.label || r.type).join(', ');
    const msg = `No official macroeconomic observation for ${primaryCountry.name} (${primaryCountry.iso}) ${indNames} is available for ${requestedYear} because ${requestedYear} is in the future (current year is ${curYr}). Forecasts are not substituted for official released statistics.`;
    return json({
      verdict: 'unavailable',
      found: false,
      available: false,
      country: primaryCountry.name,
      country_code: primaryCountry.iso,
      country_iso: primaryCountry.iso,
      indicator: indNames,
      year: requestedYear,
      period: String(requestedYear),
      rate_pct: null,
      value: null,
      indicators: [],
      confidence: 0.94,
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
    reqIndicators.some((r) => r.type === 'fred_exact') ||
    /\b(?:monthly|latest\s+print|yoy\s+print|year-over-year\s+print|bls|fred|ny\s+fed|federal\s+reserve|fomc|ecb|eurostat|hicp|bank\s+of\s+(?:england|japan|canada|korea)|boe|boj|boc|bok|rba|snb|bis|treasury\s+yield|target\s+range|effr|pce|core\s+cpi|ppi|nonfarm|payrolls|quarter(?:ly)?)\b/i.test(qLower);

  // Include World Bank annual baseline as crisp second sentence ONLY for single-country, single-indicator general queries without explicit monthly/agency lock
  const includeAnnualContext = countries.length === 1 && reqIndicators.length === 1 && !explicitlyMonthlyOrAgency && !requestedYear;

  const perCountry = await Promise.all(
    countries.map((c) =>
      fetchIndicatorsForCountry(c, reqIndicators, requestedYear, {
        curYr,
        qLower,
        explicitlyWorldBankOrAnnual,
        explicitlyMonthlyOrAgency,
        includeAnnualContext,
      })
    )
  );

  const valid = perCountry.flatMap((x) => x.metrics);
  const missingNotes = perCountry.flatMap((x) => x.missingNotes);

  if (!valid.length) {
    const indNames = reqIndicators.map((r) => r.label || WB_INDICATORS[r.type]?.label || r.type).join(', ');
    const detail = missingNotes.length
      ? missingNotes.join(' ')
      : `No official macroeconomic observation for ${primaryCountry.name} (${primaryCountry.iso}) on ${indNames}${requestedYear ? ` for ${requestedYear}` : ''} was returned by FRED, BLS, BEA, NY Fed, US Treasury, ECB, Eurostat, Bank of England, BIS, World Bank, or IMF. Another year or indicator is not substituted.`;
    return json({
      verdict: 'unavailable',
      found: false,
      available: false,
      country: primaryCountry.name,
      country_code: primaryCountry.iso,
      country_iso: primaryCountry.iso,
      indicator: indNames,
      year: requestedYear,
      period: requestedYear ? String(requestedYear) : null,
      rate_pct: null,
      value: null,
      indicators: [],
      confidence: 0.85,
      as_of: nowIso,
      checked_at: nowIso,
      answer: detail,
      reason: detail,
      summary: detail,
    });
  }

  const primary = valid[0];
  const isPctUnit = primary.unit === '%' || primary.unit === '% of GDP';
  const sentences = valid.map((m) => formatMetricSentence(m._country.name, m._country.iso, m));
  const missingTail = missingNotes.length ? ` ${missingNotes.join(' ')}` : '';
  const answer = `${sentences.join('. ')}.${missingTail}`;

  const cleanIndicators = valid.map(({ _country, is_annual_context, ...rest }) => ({
    country: _country.name,
    country_iso: _country.iso,
    ...rest,
  }));

  return json({
    verdict: 'found',
    found: true,
    available: true,
    country: primaryCountry.name,
    country_code: primaryCountry.iso,
    country_iso: primaryCountry.iso,
    countries: countries.map((c) => c.iso),
    indicator: primary.indicator,
    indicator_code: primary.series_id,
    year: primary.year ?? (primary.period ? Number(String(primary.period).slice(0, 4)) : null),
    period: primary.period,
    rate_pct: isPctUnit ? primary.value : null,
    value: primary.value,
    previous_value: primary.previous_value ?? null,
    unit: primary.unit,
    frequency: primary.frequency,
    indicators: cleanIndicators,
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
    if (url.pathname === '/health') return json({ ok: true, service: 'webin-macro-worldbank', version: '6.0' });
    return handleMacroRequest(request);
  },
};
