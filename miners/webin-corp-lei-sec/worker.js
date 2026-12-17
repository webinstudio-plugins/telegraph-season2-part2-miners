// Webin Studio — Telegraph Protocol Season II Part 2: Worker #8 (Upgraded v2)
// Global Corporate Registry (GLEIF LEI + SEC EDGAR) & Regulatory Filing Monitor (SEC EDGAR Submissions + XBRL + Federal Register)
// Intents: CORPORATE_REGISTRY_LOOKUP_GENERAL (/corp), REGULATORY_FILING_MONITOR_GENERAL (/filings)

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

const SEC_HEADERS = {
  'User-Agent': 'WebinStudio contact@webinstudio.co.kr',
  Accept: 'application/json',
};

const EIGHT_K_ITEMS = {
  '1.01': 'Entry into a Material Definitive Agreement',
  '1.02': 'Termination of a Material Definitive Agreement',
  '1.05': 'Material Cybersecurity Incidents',
  '2.01': 'Completion of Acquisition or Disposition of Assets',
  '2.02': 'Results of Operations and Financial Condition',
  '2.03': 'Creation of a Direct Financial Obligation',
  '2.05': 'Costs Associated with Exit or Disposal Activities',
  '2.06': 'Material Impairments',
  '3.01': 'Notice of Delisting or Failure to Satisfy a Continued Listing Rule',
  '3.02': 'Unregistered Sales of Equity Securities',
  '4.01': 'Changes in Registrant Certifying Accountant',
  '4.02': 'Non-Reliance on Previously Issued Financial Statements',
  '5.02': 'Departure/Election of Directors or Certain Officers',
  '5.03': 'Amendments to Articles of Incorporation or Bylaws',
  '5.07': 'Submission of Matters to a Vote of Security Holders',
  '7.01': 'Regulation FD Disclosure',
  '8.01': 'Other Events',
  '9.01': 'Financial Statements and Exhibits',
};

const JURISDICTION_HINTS = [
  { re: /\b(uk|u\.k\.|united kingdom|britain|england|wales|scotland|companies house|gb)\b/i, code: 'GB' },
  { re: /\b(delaware|us-de)\b/i, code: 'US-DE' },
  { re: /\b(california|us-ca)\b/i, code: 'US-CA' },
  { re: /\b(texas|us-tx)\b/i, code: 'US-TX' },
  { re: /\b(new york|us-ny)\b/i, code: 'US-NY' },
  { re: /\b(us|u\.s\.|usa|united states|sec|edgar|nasdaq|nyse)\b/i, code: 'US' },
  { re: /\b(germany|deutschland|gmbh|\bag\b)\b/i, code: 'DE' },
  { re: /\b(france|french|\bsa\b|\bsas\b)\b/i, code: 'FR' },
  { re: /\b(japan|japanese|tokyo)\b/i, code: 'JP' },
  { re: /\b(south korea|korea|seoul)\b/i, code: 'KR' },
  { re: /\b(canada|canadian)\b/i, code: 'CA' },
  { re: /\b(switzerland|swiss)\b/i, code: 'CH' },
  { re: /\b(netherlands|dutch|\bb\.?v\.?\b|\bn\.?v\.?\b)\b/i, code: 'NL' },
  { re: /\b(ireland|irish)\b/i, code: 'IE' },
  { re: /\b(singapore)\b/i, code: 'SG' },
  { re: /\b(australia|australian|pty)\b/i, code: 'AU' },
];

let cachedTickers = null;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

async function fetchJsonTimeout(url, opts = {}, ms = 6000) {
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

async function getSecTickers() {
  if (cachedTickers) return cachedTickers;
  const d = await fetchJsonTimeout('https://www.sec.gov/files/company_tickers.json', {
    headers: SEC_HEADERS,
    cf: { cacheTtl: 86400 },
  }, 6000);
  if (!d) return [];
  cachedTickers = Object.values(d).map((x) => ({
    cik: String(x.cik_str).padStart(10, '0'),
    ticker: String(x.ticker || '').toUpperCase(),
    title: String(x.title || ''),
    norm: String(x.title || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim(),
  }));
  return cachedTickers;
}

function cleanEntityFromQuery(raw) {
  let s = String(raw || '').trim();
  // Strip possessives first ("NVIDIA's" -> "NVIDIA", "Tesla's" -> "Tesla")
  s = s.replace(/['\u2019]s\b/gi, '');
  // Remove common filing/registry question wrappers
  s = s
    .replace(/\b(?:has|have|did|does|do|is|are|what|when|where|who|find|check|verify|look\s*up|lookup|monitor|get|show|tell\s+me)\b/gi, ' ')
    .replace(/\b(?:the|latest|most|recent|current|official|incorporation|status|registered|agent|address|directors|beneficial|owners|register|record|company|number|file|filed|filing|filings|form|on|sec|edgar|accepted|acceptance|date|disclose|disclosed|about|margin|margins|revenue|earnings|last|past|days?|months?|quarter|year|in|for|of|it|its|their|a|an|and|or|to|was|were|still|any|statutory|regulatory|report|reports|with|within)\b/gi, ' ')
    .replace(/\b(?:10-[KQ]|8-K|20-F|6-K|40-F|S-1|S-3|DEF\s*14A|13F(?:-HR)?|13D|13G|Form\s*\d+)\b/gi, ' ')
    .replace(/\b(?:20\d{2}|Q[1-4]|FY\d{2,4}|\d+)\b/gi, ' ')
    .replace(/[?"'.,;:()[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return s;
}

async function resolveSecCompany(entityHint, fullQuery) {
  const tickers = await getSecTickers();
  if (!tickers.length) return null;

  // 1. Explicit CIK
  const cikMatch = `${entityHint} ${fullQuery}`.match(/\bCIK\s*#?:?\s*(\d{4,10})\b/i);
  if (cikMatch) {
    const cik10 = cikMatch[1].padStart(10, '0');
    const hit = tickers.find((t) => t.cik === cik10);
    return hit || { cik: cik10, ticker: null, title: `CIK ${cik10}` };
  }

  // 2. Explicit uppercase ticker
  const STOP_TICKERS = new Set([
    'SEC', 'EDGAR', 'USA', 'US', 'UK', 'EU', 'CEO', 'CFO', 'IPO', 'ETF', 'GDP', 'CPI', 'FDA', 'EPA', 'FTC', 'FCC',
    'NYSE', 'HAS', 'DID', 'THE', 'FOR', 'AND', 'ARE', 'WAS', 'NOT', 'ALL', 'ANY', 'ITS', 'NEW', 'NOW', 'Q1', 'Q2',
    'Q3', 'Q4', 'FY', 'YOY', 'EPS', 'PE', 'LEI', 'CIK', 'INC', 'CORP', 'LTD', 'LLC', 'PLC', 'DEF', 'FORM', 'LAST',
    'WHAT', 'WHEN', 'DOES', 'FILE', 'DATE', 'WITH', 'FROM', 'THAT', 'THIS', 'HAVE', 'BEEN', 'ABOUT', 'INTO', 'OVER',
    'MOST', 'PAST', 'DAYS', 'RULE', 'FINAL', 'CHECK', 'FIND', 'SHOW', 'TELL',
  ]);
  const byTicker = new Map();
  for (const t of tickers) {
    if (!byTicker.has(t.ticker)) byTicker.set(t.ticker, t);
  }

  const rawHint = String(entityHint || '').replace(/['\u2019]s\b/gi, '').trim();
  if (/^[A-Za-z]{1,5}(?:\.[A-Za-z])?$/.test(rawHint)) {
    const up = rawHint.toUpperCase();
    if (!STOP_TICKERS.has(up) && byTicker.has(up)) return byTicker.get(up);
  }

  const explicitTickerMatch = fullQuery.match(/(?:\$|NYSE:\s*|NASDAQ:\s*|ticker[:\s]+)([A-Z]{1,5})\b/);
  if (explicitTickerMatch && byTicker.has(explicitTickerMatch[1])) {
    return byTicker.get(explicitTickerMatch[1]);
  }

  // 3. Build candidate phrases: cleaned entityHint, cleaned fullQuery, AND capitalized entity spans from fullQuery
  const cleanedFull = cleanEntityFromQuery(fullQuery);
  const cleanedHint = cleanEntityFromQuery(rawHint);
  const capSpans = (String(fullQuery || '').replace(/['\u2019]s\b/gi, '').match(/\b[A-Z][a-zA-Z0-9&.-]+(?:\s+[A-Z][a-zA-Z0-9&.-]+){0,2}\b/g) || [])
    .map((x) => cleanEntityFromQuery(x))
    .filter((x) => x.length >= 2);
  const candidates = [...new Set([cleanedHint, cleanedFull, ...capSpans, rawHint].filter((x) => x && x.length >= 2))];

  for (const cand of candidates) {
    const normCand = cand.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\b(inc|corp|corporation|co|company|ltd|limited|plc|llc|holdings|group|the)\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (!normCand || normCand.length < 2) continue;

    if (!normCand.includes(' ') && !STOP_TICKERS.has(normCand.toUpperCase()) && byTicker.has(normCand.toUpperCase())) {
      return byTicker.get(normCand.toUpperCase());
    }

    let best = null;
    let bestScore = 0;
    const words = normCand.split(' ').filter((w) => w.length >= 2);
    if (!words.length || words.length > 5) continue;
    for (const t of tickers) {
      const tClean = t.norm.replace(/\b(inc|corp|corporation|co|company|ltd|limited|plc|llc|de|nv|sa|ag|se)\b/g, ' ').replace(/\s+/g, ' ').trim();
      let sc = 0;
      if (tClean === normCand || t.norm === normCand) sc = 100;
      else if (tClean.startsWith(normCand + ' ') || t.norm.startsWith(normCand + ' ')) sc = 85;
      else if (words.length >= 1 && words.every((w) => new RegExp(`\\b${w}\\b`).test(t.norm))) {
        sc = 55 + Math.min(25, words.length * 10) - Math.min(20, Math.abs(tClean.length - normCand.length) * 0.4);
      }
      if (sc > bestScore) {
        bestScore = sc;
        best = t;
      }
    }
    if (best && bestScore >= 70) return best;
  }

  // 4. Fallback: standalone uppercase ticker in fullQuery
  const caps = fullQuery.match(/\b[A-Z]{2,5}\b/g) || [];
  for (const c of caps) {
    if (!STOP_TICKERS.has(c) && byTicker.has(c)) return byTicker.get(c);
  }
  return null;
}

function detectRequestedForms(text) {
  const s = String(text || '').toUpperCase();
  const forms = [];
  if (/\b10-?K\b/.test(s)) forms.push('10-K', '10-K/A');
  if (/\b10-?Q\b/.test(s)) forms.push('10-Q', '10-Q/A');
  if (/\b8-?K\b/.test(s)) forms.push('8-K', '8-K/A');
  if (/\b20-?F\b/.test(s)) forms.push('20-F', '20-F/A');
  if (/\b6-?K\b/.test(s)) forms.push('6-K');
  if (/\b40-?F\b/.test(s)) forms.push('40-F');
  if (/\bS-?1\b/.test(s)) forms.push('S-1', 'S-1/A');
  if (/\bDEF\s*14A\b|PROXY/.test(s)) forms.push('DEF 14A');
  if (/\b13F\b/.test(s)) forms.push('13F-HR', '13F-HR/A');
  if (/\b13D\b/.test(s)) forms.push('SC 13D', 'SC 13D/A');
  if (/\b13G\b/.test(s)) forms.push('SC 13G', 'SC 13G/A');
  if (/\bFORM\s*4\b|INSIDER/.test(s)) forms.push('4');
  return [...new Set(forms)];
}

function extractLatestXbrlFact(usGaap, tagNames, targetAccn = null) {
  if (!usGaap) return null;
  for (const tag of tagNames) {
    const units = usGaap[tag]?.units?.USD || usGaap[tag]?.units?.['USD/shares'] || null;
    if (!Array.isArray(units) || !units.length) continue;
    const valid = units.filter((u) => u && Number.isFinite(Number(u.val)) && (u.form === '10-K' || u.form === '10-Q'));
    if (!valid.length) continue;
    if (targetAccn) {
      const exact = valid.filter((u) => u.accn === targetAccn).sort((a, b) => String(b.end || '').localeCompare(String(a.end || '')));
      if (exact.length) return { tag, val: Number(exact[0].val), end: exact[0].end, start: exact[0].start || null, form: exact[0].form, fy: exact[0].fy, fp: exact[0].fp };
    }
    valid.sort((a, b) => String(b.filed || b.end || '').localeCompare(String(a.filed || a.end || '')));
    const top = valid[0];
    return { tag, val: Number(top.val), end: top.end, start: top.start || null, form: top.form, fy: top.fy, fp: top.fp };
  }
  return null;
}

function fmtUsdCompact(v) {
  if (!Number.isFinite(v)) return 'N/A';
  const sign = v < 0 ? '-' : '';
  const abs = Math.abs(v);
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`;
  return `${sign}$${abs.toLocaleString('en-US')}`;
}

async function handleRegulatoryFilings(entityRaw, formRaw, periodRaw, fullQuery) {
  const combined = `${entityRaw} ${formRaw} ${periodRaw} ${fullQuery}`.trim();
  const isFedReg = /\b(federal register|rulemaking|proposed rule|final rule|cfr|fda approval|epa rule|ftc rule|fcc rule|cftc rule|cfpb|executive order)\b/i.test(combined);

  const secMatch = !isFedReg ? await resolveSecCompany(entityRaw, fullQuery) : null;

  if (secMatch) {
    const subUrl = `https://data.sec.gov/submissions/CIK${secMatch.cik}.json`;
    const sub = await fetchJsonTimeout(subUrl, { headers: SEC_HEADERS, cf: { cacheTtl: 300 } }, 6500);
    if (sub?.filings?.recent) {
      const rec = sub.filings.recent;
      const reqForms = detectRequestedForms(`${formRaw} ${fullQuery}`);
      const majorSet = new Set(['10-K', '10-K/A', '10-Q', '10-Q/A', '8-K', '8-K/A', '20-F', '6-K', '40-F', 'S-1', 'DEF 14A', '13F-HR']);

      const daysMatch = combined.match(/(?:last|past)\s+(\d+)\s+days?/i);
      const daysWindow = daysMatch ? Number(daysMatch[1]) : null;
      const yearMatch = combined.match(/\b(202[0-9])\b/);
      const filterYear = yearMatch ? yearMatch[1] : null;
      const nowMs = Date.now();

      const allFilings = [];
      const len = (rec.form || []).length;
      for (let i = 0; i < len && allFilings.length < 25; i++) {
        const f = rec.form[i];
        const fDate = rec.filingDate?.[i] || null;
        if (reqForms.length > 0 && !reqForms.includes(f)) continue;
        if (reqForms.length === 0 && !majorSet.has(f)) continue;
        if (filterYear && fDate && !fDate.startsWith(filterYear)) {
          // keep scanning; if none match year we'll fall back below
        }
        const accn = rec.accessionNumber?.[i] || '';
        const accnNoDash = accn.replace(/-/g, '');
        const primaryDoc = rec.primaryDocument?.[i] || '';
        const cikInt = String(Number(secMatch.cik));
        const docUrl = (accnNoDash && primaryDoc)
          ? `https://www.sec.gov/Archives/edgar/data/${cikInt}/${accnNoDash}/${primaryDoc}`
          : `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${secMatch.cik}&type=${encodeURIComponent(f)}`;
        const rawItems = rec.items?.[i] || [];
        const itemsList = (Array.isArray(rawItems) ? rawItems : String(rawItems).split(',')).filter(Boolean);
        const itemDescriptions = itemsList.map((code) => EIGHT_K_ITEMS[code] ? `${code} (${EIGHT_K_ITEMS[code]})` : code);

        allFilings.push({
          form: f,
          filing_date: fDate,
          acceptance_datetime: rec.acceptanceDateTime?.[i] || null,
          report_date: rec.reportDate?.[i] || null,
          accession_number: accn,
          primary_document: primaryDoc,
          primary_doc_description: rec.primaryDocDescription?.[i] || null,
          items: itemDescriptions,
          edgar_url: docUrl,
        });
      }

      let filtered = allFilings;
      if (daysWindow) {
        filtered = allFilings.filter((x) => x.filing_date && (nowMs - Date.parse(x.filing_date)) <= daysWindow * 86400000);
      } else if (filterYear) {
        const yHits = allFilings.filter((x) => (x.filing_date || '').startsWith(filterYear) || (x.report_date || '').startsWith(filterYear));
        if (yHits.length) filtered = yHits;
      }

      const top = filtered[0] || allFilings[0] || null;

      // Optional XBRL financial summary when query asks about margins/revenue/income/earnings/disclosures and latest is 10-K/10-Q
      let xbrlSummary = null;
      const wantsFinancials = /\b(margin|margins|revenue|sales|income|profit|eps|earnings|gross|operating|disclos|cash|debt|assets|guidance|segment|results)\b/i.test(combined);
      if (top && (wantsFinancials || top.form.startsWith('10-K') || top.form.startsWith('10-Q'))) {
        const facts = await fetchJsonTimeout(`https://data.sec.gov/api/xbrl/companyfacts/CIK${secMatch.cik}.json`, {
          headers: SEC_HEADERS,
          cf: { cacheTtl: 3600 },
        }, 5500);
        const ug = facts?.facts?.['us-gaap'] || null;
        if (ug) {
          const rev = extractLatestXbrlFact(ug, ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'SalesRevenueNet'], top.accession_number);
          const gross = extractLatestXbrlFact(ug, ['GrossProfit'], top.accession_number);
          const opInc = extractLatestXbrlFact(ug, ['OperatingIncomeLoss'], top.accession_number);
          const netInc = extractLatestXbrlFact(ug, ['NetIncomeLoss'], top.accession_number);
          const grossMarginPct = (rev && gross && rev.val > 0) ? Number(((gross.val / rev.val) * 100).toFixed(2)) : null;
          const opMarginPct = (rev && opInc && rev.val > 0) ? Number(((opInc.val / rev.val) * 100).toFixed(2)) : null;
          const netMarginPct = (rev && netInc && rev.val > 0) ? Number(((netInc.val / rev.val) * 100).toFixed(2)) : null;
          if (rev || netInc || opInc) {
            xbrlSummary = {
              period_end: rev?.end || netInc?.end || top.report_date,
              form: rev?.form || top.form,
              fiscal_period: rev ? `${rev.fp || ''} FY${rev.fy || ''}`.trim() : null,
              revenue_usd: rev?.val ?? null,
              gross_profit_usd: gross?.val ?? null,
              operating_income_usd: opInc?.val ?? null,
              net_income_usd: netInc?.val ?? null,
              gross_margin_pct: grossMarginPct,
              operating_margin_pct: opMarginPct,
              net_margin_pct: netMarginPct,
            };
          }
        }
      }

      const companyName = sub.name || secMatch.title;
      const tickerStr = (sub.tickers || []).join('/') || secMatch.ticker || '';
      const formDesc = reqForms.length ? reqForms[0] : 'statutory filing';

      let answer = '';
      if (daysWindow && filtered.length === 0) {
        answer = `No ${formDesc} was filed by ${companyName} (${tickerStr}, CIK ${secMatch.cik}) on SEC EDGAR within the last ${daysWindow} days.` +
          (top ? ` The most recent ${top.form} was filed on ${top.filing_date} (accepted ${top.acceptance_datetime || top.filing_date}, report period ${top.report_date || 'N/A'}, accession ${top.accession_number}): ${top.edgar_url}` : '');
      } else if (top) {
        const itemsNote = top.items.length ? ` Reported items: ${top.items.join('; ')}.` : '';
        const xbrlNote = xbrlSummary
          ? ` XBRL reported figures (${xbrlSummary.form}, period ending ${xbrlSummary.period_end}):` +
            (xbrlSummary.revenue_usd !== null ? ` Revenue ${fmtUsdCompact(xbrlSummary.revenue_usd)}` : '') +
            (xbrlSummary.gross_profit_usd !== null ? `, Gross Profit ${fmtUsdCompact(xbrlSummary.gross_profit_usd)}` : '') +
            (xbrlSummary.gross_margin_pct !== null ? ` (gross margin ${xbrlSummary.gross_margin_pct}%)` : '') +
            (xbrlSummary.operating_income_usd !== null ? `, Operating Income ${fmtUsdCompact(xbrlSummary.operating_income_usd)}` : '') +
            (xbrlSummary.operating_margin_pct !== null ? ` (operating margin ${xbrlSummary.operating_margin_pct}%)` : '') +
            (xbrlSummary.net_income_usd !== null ? `, Net Income ${fmtUsdCompact(xbrlSummary.net_income_usd)}` : '') +
            (xbrlSummary.net_margin_pct !== null ? ` (net margin ${xbrlSummary.net_margin_pct}%)` : '') + '.'
          : '';
        const otherFilings = (filtered.length > 1 ? filtered : allFilings).slice(1, 5)
          .map((f) => `${f.form} (${f.filing_date}${f.report_date ? `, period ${f.report_date}` : ''})`)
          .join('; ');

        answer = `Yes — ${companyName} (${tickerStr ? `${tickerStr}, ` : ''}CIK ${secMatch.cik}) filed its latest ${top.form} on SEC EDGAR on ${top.filing_date}` +
          (top.acceptance_datetime ? ` (accepted ${top.acceptance_datetime})` : '') +
          (top.report_date ? ` for report period ending ${top.report_date}` : '') +
          `, accession number ${top.accession_number}.${itemsNote}${xbrlNote}` +
          (otherFilings ? ` Other recent filings: ${otherFilings}.` : '') +
          ` Direct SEC EDGAR link: ${top.edgar_url}`;
      } else {
        answer = `${companyName} (CIK ${secMatch.cik}) is registered on SEC EDGAR (SIC: ${sub.sicDescription || 'N/A'}), but no matching ${formDesc} was found in its recent filing index.`;
      }

      return json({
        verdict: filtered.length > 0 ? 'filed' : 'not_filed',
        company: companyName,
        cik: secMatch.cik,
        tickers: sub.tickers || (secMatch.ticker ? [secMatch.ticker] : []),
        exchanges: sub.exchanges || [],
        sic: sub.sic || null,
        sic_description: sub.sicDescription || null,
        state_of_incorporation: sub.stateOfIncorporation || null,
        requested_forms: reqForms,
        matched_count: filtered.length,
        latest_filing: top,
        recent_filings: (filtered.length ? filtered : allFilings).slice(0, 8),
        xbrl_financials: xbrlSummary,
        sources: [subUrl, ...(xbrlSummary ? [`https://data.sec.gov/api/xbrl/companyfacts/CIK${secMatch.cik}.json`] : [])],
        confidence: 0.96,
        as_of: new Date().toISOString(),
        answer,
      });
    }
  }

  // Fallback 1: SEC EDGAR full-text search (EFTS) for non-ticker / private / foreign issuers
  const cleaned = cleanEntityFromQuery(entityRaw || fullQuery) || entityRaw || fullQuery;
  const reqForms = detectRequestedForms(combined);
  const formsParam = reqForms.length ? `&forms=${encodeURIComponent(reqForms.join(','))}` : '&forms=10-K,10-Q,8-K,20-F,6-K,S-1,DEF%2014A';

  const [eftsData, fedRegData] = await Promise.all([
    !isFedReg ? fetchJsonTimeout(`https://efts.sec.gov/LATEST/search-index?q=${encodeURIComponent(`"${cleaned}"`)}${formsParam}`, { headers: SEC_HEADERS }, 5000) : null,
    fetchJsonTimeout(`https://www.federalregister.gov/api/v1/documents.json?conditions[term]=${encodeURIComponent(cleaned)}&per_page=5`, {
      headers: { Accept: 'application/json', 'User-Agent': 'WebinStudio contact@webinstudio.co.kr' },
    }, 5000),
  ]);

  const eftsHits = (eftsData?.hits?.hits || []).slice(0, 5).map((h) => ({
    form: h._source?.form || null,
    filing_date: h._source?.file_date || null,
    entity_name: h._source?.display_names?.[0] || null,
    cik: h._source?.ciks?.[0] || null,
    accession_number: h._source?.adsh || null,
  }));

  const fedDocs = (fedRegData?.results || []).slice(0, 5).map((d) => ({
    document_number: d.document_number,
    type: d.type,
    title: d.title,
    publication_date: d.publication_date,
    agencies: (d.agencies || []).map((a) => a.name).filter(Boolean),
    html_url: d.html_url,
    abstract: d.abstract ? d.abstract.slice(0, 220) : null,
  }));

  if (isFedReg && fedDocs.length > 0) {
    const d0 = fedDocs[0];
    return json({
      verdict: 'filed',
      source_type: 'federal_register',
      query: cleaned,
      federal_register_documents: fedDocs,
      sources: ['https://www.federalregister.gov/api/v1/documents.json'],
      confidence: 0.92,
      as_of: new Date().toISOString(),
      answer: `Latest US Federal Register regulatory publication matching "${cleaned}": [${d0.type}] "${d0.title}" (Doc #${d0.document_number}, published ${d0.publication_date}, agencies: ${d0.agencies.join(', ') || 'N/A'}). ${d0.abstract || ''} URL: ${d0.html_url}` +
        (fedDocs.length > 1 ? ` Additional recent publications: ${fedDocs.slice(1, 3).map((x) => `${x.document_number} (${x.publication_date}: ${x.title.slice(0, 60)})`).join('; ')}.` : ''),
    });
  }

  if (eftsHits.length > 0) {
    const h0 = eftsHits[0];
    return json({
      verdict: 'filed',
      source_type: 'sec_edgar_efts',
      query: cleaned,
      recent_filings: eftsHits,
      federal_register_documents: fedDocs,
      sources: ['https://efts.sec.gov/LATEST/search-index'],
      confidence: 0.86,
      as_of: new Date().toISOString(),
      answer: `SEC EDGAR search matched ${eftsHits.length} recent filings for "${cleaned}": latest is ${h0.entity_name || cleaned} Form ${h0.form} filed ${h0.filing_date} (CIK ${h0.cik || 'N/A'}, accession ${h0.accession_number || 'N/A'}).` +
        (eftsHits.length > 1 ? ` Additional: ${eftsHits.slice(1, 4).map((x) => `${x.entity_name || ''} ${x.form} (${x.filing_date})`).join('; ')}.` : ''),
    });
  }

  if (fedDocs.length > 0) {
    const d0 = fedDocs[0];
    return json({
      verdict: 'filed',
      source_type: 'federal_register',
      query: cleaned,
      federal_register_documents: fedDocs,
      sources: ['https://www.federalregister.gov/api/v1/documents.json'],
      confidence: 0.84,
      as_of: new Date().toISOString(),
      answer: `No SEC EDGAR issuer filing matched "${cleaned}", but US Federal Register returned ${fedDocs.length} regulatory documents: latest is [${d0.type}] "${d0.title}" (${d0.document_number}, ${d0.publication_date}, ${d0.agencies.join(', ')}). URL: ${d0.html_url}`,
    });
  }

  return json({
    verdict: 'not_found',
    query: cleaned,
    recent_filings: [],
    sources: ['https://data.sec.gov', 'https://www.federalregister.gov'],
    confidence: 0.75,
    as_of: new Date().toISOString(),
    answer: `No SEC EDGAR statutory filing or Federal Register publication was found for "${cleaned}". If this is a non-US or private issuer not reporting on SEC EDGAR, check its national securities register.`,
  });
}

async function handleCorpRegistry(companyRaw, jurisdictionRaw, leiParam, fullQuery) {
  const combined = `${companyRaw} ${jurisdictionRaw} ${fullQuery}`.trim();
  const lei = leiParam || (combined.match(/\b[A-Z0-9]{20}\b/) || [])[0] || null;
  const companyNumMatch = combined.match(/\b(?:company\s*(?:number|no\.?|id)?\s*[:#]?\s*)([A-Z]{0,2}\d{6,8})\b/i);
  const companyNum = companyNumMatch ? companyNumMatch[1].toUpperCase() : null;

  let jurHint = jurisdictionRaw ? jurisdictionRaw.toUpperCase() : null;
  if (!jurHint) {
    for (const h of JURISDICTION_HINTS) {
      if (h.re.test(combined)) { jurHint = h.code; break; }
    }
  }

  const cleanedName = companyRaw && companyRaw.length <= 60 && !/\?/.test(companyRaw)
    ? companyRaw.trim()
    : (cleanEntityFromQuery(fullQuery) || companyRaw.trim());

  // Resolve SEC issuer in parallel (helps disambiguate major US public companies like Tesla, Apple, NVIDIA!)
  const secMatch = (!jurHint || jurHint.startsWith('US')) ? await resolveSecCompany(cleanedName, fullQuery) : null;
  let secSub = null;
  if (secMatch) {
    secSub = await fetchJsonTimeout(`https://data.sec.gov/submissions/CIK${secMatch.cik}.json`, {
      headers: SEC_HEADERS,
      cf: { cacheTtl: 3600 },
    }, 5000);
  }

  const gleifEntities = [];
  const gleifUrls = [];
  if (lei) {
    gleifUrls.push(`https://api.gleif.org/api/v1/lei-records/${encodeURIComponent(lei)}`);
  } else if (companyNum) {
    gleifUrls.push(`https://api.gleif.org/api/v1/lei-records?filter[entity.registeredAs]=${encodeURIComponent(companyNum)}&page[size]=10`);
    gleifUrls.push(`https://api.gleif.org/api/v1/lei-records?filter[fulltext]=${encodeURIComponent(companyNum)}&page[size]=10`);
  } else {
    const searchName = secSub?.name || secMatch?.title || cleanedName;
    if (searchName && searchName !== cleanedName) {
      gleifUrls.push(`https://api.gleif.org/api/v1/lei-records?filter[entity.legalName]=${encodeURIComponent(searchName)}&page[size]=10`);
    }
    if (cleanedName) {
      gleifUrls.push(`https://api.gleif.org/api/v1/lei-records?filter[entity.legalName]=${encodeURIComponent(cleanedName)}&page[size]=15`);
      gleifUrls.push(`https://api.gleif.org/api/v1/lei-records?filter[fulltext]=${encodeURIComponent(cleanedName)}&page[size]=10`);
    }
  }

  for (const gleifUrl of gleifUrls) {
    const gd = await fetchJsonTimeout(gleifUrl, {
      headers: { Accept: 'application/vnd.api+json', 'User-Agent': 'WebinStudio contact@webinstudio.co.kr' },
    }, 5000);
    if (!gd) continue;
    const rows = Array.isArray(gd.data) ? gd.data : (gd.data ? [gd.data] : []);
    for (const row of rows) {
      const attr = row.attributes || {};
      const ent = attr.entity || {};
      const reg = attr.registration || {};
      const recLei = attr.lei || row.id;
      if (gleifEntities.some((x) => x.lei === recLei)) continue;
      gleifEntities.push({
        lei: recLei,
        legal_name: ent.legalName?.name || null,
        status: ent.status || null,
        jurisdiction: ent.jurisdiction || null,
        legal_form: ent.legalForm?.id || null,
        registration_authority_id: ent.registeredAt?.id || null,
        registered_as: ent.registeredAs || null,
        legal_address: {
          lines: ent.legalAddress?.addressLines || [],
          city: ent.legalAddress?.city || null,
          region: ent.legalAddress?.region || null,
          country: ent.legalAddress?.country || null,
          postal_code: ent.legalAddress?.postalCode || null,
        },
        headquarters_address: {
          lines: ent.headquartersAddress?.addressLines || [],
          city: ent.headquartersAddress?.city || null,
          region: ent.headquartersAddress?.region || null,
          country: ent.headquartersAddress?.country || null,
          postal_code: ent.headquartersAddress?.postalCode || null,
        },
        lei_registration_status: reg.status || null,
        initial_registration_date: reg.initialRegistrationDate || null,
        last_update: reg.lastUpdateDate || null,
      });
    }
    if (gleifEntities.length >= 10) break;
  }

  const qLower = (cleanedName || '').toLowerCase();
  const secTitleLower = (secSub?.name || secMatch?.title || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const secState = secSub?.stateOfIncorporation ? `US-${secSub.stateOfIncorporation}` : null;

  gleifEntities.sort((a, b) => {
    const score = (e) => {
      const n = (e.legal_name || '').toLowerCase();
      const nClean = n.replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
      let s = 0;
      if (e.status === 'ACTIVE') s += 45;
      if (e.lei_registration_status === 'ISSUED') s += 25;
      if (secTitleLower && (nClean === secTitleLower || nClean.startsWith(secTitleLower))) s += 70;
      if (nClean === qLower || nClean.startsWith(qLower + ' ')) s += 40;
      if (jurHint && e.jurisdiction) {
        if (e.jurisdiction === jurHint) s += 55;
        else if (e.jurisdiction.startsWith(jurHint.slice(0, 2))) s += 35;
      }
      if (secState && e.jurisdiction === secState) s += 50;
      else if (secMatch && e.jurisdiction?.startsWith('US')) s += 35;
      if (/\b(inc\.?|corp\.?|corporation|plc|ltd\.?|limited|se|ag)\b/i.test(n)) s += 15;
      if (/\b(etf|inverse|daily|2x|3x|fund|trust|spv|finance|leasing|treasury|europe|china|japan|canada|australia|france|germany|mexico|brazil|korea)\b/i.test(n) && !/\b(etf|fund|trust|europe|china|japan|canada|france|germany)\b/i.test(qLower)) {
        s -= 30;
      }
      s -= Math.min(n.length, 60) * 0.15;
      return s;
    };
    return score(b) - score(a);
  });

  const primary = gleifEntities[0] || null;
  if (!primary && !secSub) {
    return json({
      verdict: 'not_found',
      query: cleanedName || lei || companyNum,
      gleif_matches: [],
      confidence: 0.75,
      as_of: new Date().toISOString(),
      answer: `No corporate registry record was found in GLEIF LEI or SEC EDGAR for "${cleanedName || lei || companyNum}".`,
    });
  }

  const fmtAddr = (a) => [ ...(a?.lines || []), a?.city, a?.region, a?.postal_code, a?.country ].filter(Boolean).join(', ');
  const legalAddrStr = primary ? fmtAddr(primary.legal_address) : null;
  const hqAddrStr = primary ? fmtAddr(primary.headquarters_address) : null;
  const secAddr = secSub?.addresses?.business
    ? [secSub.addresses.business.street1, secSub.addresses.business.city, secSub.addresses.business.stateOrCountry, secSub.addresses.business.zipCode].filter(Boolean).join(', ')
    : null;

  let answer = '';
  if (primary) {
    answer = `Official GLEIF Global LEI Registry record: ${primary.legal_name} (LEI: ${primary.lei}, entity status: ${primary.status}, LEI status: ${primary.lei_registration_status}, jurisdiction: ${primary.jurisdiction}, registration number: ${primary.registered_as || 'N/A'} at authority ${primary.registration_authority_id || 'N/A'}).` +
      (legalAddrStr ? ` Registered legal address: ${legalAddrStr}.` : '') +
      (hqAddrStr && hqAddrStr !== legalAddrStr ? ` Headquarters: ${hqAddrStr}.` : '');
    if (secSub) {
      answer += ` US SEC EDGAR filer record: ${secSub.name} (CIK ${secMatch.cik}, ticker ${(secSub.tickers || []).join('/') || 'N/A'}, state of incorporation: ${secSub.stateOfIncorporation || 'N/A'}, SIC: ${secSub.sicDescription || 'N/A'}${secAddr ? `, business address: ${secAddr}` : ''}).`;
    }
  } else {
    answer = `SEC EDGAR corporate registration record: ${secSub.name} (CIK ${secMatch.cik}, entity type: ${secSub.entityType || 'N/A'}, state of incorporation: ${secSub.stateOfIncorporation || 'N/A'}, tickers: ${(secSub.tickers || []).join('/') || 'N/A'}, SIC: ${secSub.sicDescription || 'N/A'}${secAddr ? `, business address: ${secAddr}` : ''}).`;
  }

  return json({
    verdict: 'found',
    query: cleanedName || lei || companyNum,
    legal_name: primary?.legal_name || secSub?.name || null,
    lei: primary?.lei || null,
    entity_status: primary?.status || 'ACTIVE',
    jurisdiction: primary?.jurisdiction || secState || null,
    company_number: primary?.registered_as || null,
    registration_authority: primary?.registration_authority_id || null,
    registered_address: legalAddrStr || secAddr,
    headquarters_address: hqAddrStr || secAddr,
    sec_edgar: secSub ? {
      cik: secMatch.cik,
      name: secSub.name,
      tickers: secSub.tickers || [],
      state_of_incorporation: secSub.stateOfIncorporation || null,
      sic: secSub.sic || null,
      sic_description: secSub.sicDescription || null,
      business_address: secAddr,
    } : null,
    gleif_matches: gleifEntities.slice(0, 5),
    sources: [
      ...(primary ? ['https://api.gleif.org/api/v1/lei-records'] : []),
      ...(secSub ? [`https://data.sec.gov/submissions/CIK${secMatch.cik}.json`] : []),
    ],
    confidence: 0.95,
    as_of: new Date().toISOString(),
    answer,
  });
}

export async function handleCorpRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  const company = String(url.searchParams.get('company') || url.searchParams.get('entity') || url.searchParams.get('ticker') || url.searchParams.get('name') || body.company || body.entity || body.ticker || body.name || '').trim();
  const fullQuery = String(url.searchParams.get('query') || url.searchParams.get('question') || body.query || body.question || company || '').trim();
  const jurisdiction = String(url.searchParams.get('jurisdiction') || body.jurisdiction || '').trim();
  const form = String(url.searchParams.get('form') || body.form || '').trim();
  const period = String(url.searchParams.get('period') || body.period || '').trim();
  const lei = String(url.searchParams.get('lei') || body.lei || '').trim();

  if (!company && !fullQuery && !lei) {
    return json({
      verdict: 'missing_query',
      error: 'Missing company, entity, ticker, LEI, or query parameter',
      answer: 'Please specify a company name, ticker symbol, CIK, LEI, or regulatory filing query.',
      as_of: new Date().toISOString(),
    }, 200);
  }

  const isFilingPath = url.pathname.includes('filing') || url.pathname.includes('sec');
  const isFilingQuery = isFilingPath || Boolean(form) || Boolean(period) ||
    /\b(10-?k|10-?q|8-?k|20-?f|6-?k|40-?f|s-?1|def\s*14a|13f|edgar|filed|filing|filings|accepted|acceptance|disclos|statutory filing|federal register|rulemaking|form\s*4)\b/i.test(fullQuery);

  if (isFilingQuery) {
    return handleRegulatoryFilings(company || fullQuery, form, period, fullQuery);
  }
  return handleCorpRegistry(company || fullQuery, jurisdiction, lei, fullQuery);
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ ok: true, service: 'webin-corp-lei-sec' });
    return handleCorpRequest(request);
  },
};
