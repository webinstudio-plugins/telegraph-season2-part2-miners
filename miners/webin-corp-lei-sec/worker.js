// Webin Studio — Telegraph Protocol Season II Part 2: Worker #8
// Global Corporate Registry (GLEIF LEI) & SEC EDGAR Filing Monitor
// Intents: CORPORATE_REGISTRY_LOOKUP_GENERAL, REGULATORY_FILING_MONITOR_GENERAL
// Authoritative public sources: api.gleif.org (Global LEI Registry) + data.sec.gov (SEC EDGAR).

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

export async function handleCorpRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  const company = String(url.searchParams.get('company') || url.searchParams.get('entity') || url.searchParams.get('name') || body.company || body.entity || body.name || url.searchParams.get('query') || body.query || '').trim();
  const leiParam = url.searchParams.get('lei') || body.lei || (company.match(/\b[A-Z0-9]{20}\b/) || [])[0];
  if (!company && !leiParam) {
    return json({ error: 'Missing company name or 20-character LEI code' }, 400);
  }

  const gleifEntities = [];
  try {
    const urls = leiParam
      ? [`https://api.gleif.org/api/v1/lei-records/${encodeURIComponent(leiParam)}`]
      : [
          `https://api.gleif.org/api/v1/lei-records?filter[entity.legalName]=${encodeURIComponent(company)}&page[size]=10`,
          `https://api.gleif.org/api/v1/lei-records?filter[fulltext]=${encodeURIComponent(company)}&page[size]=8`,
        ];
    for (const gleifUrl of urls) {
      const rg = await fetch(gleifUrl, { headers: { Accept: 'application/vnd.api+json', 'User-Agent': 'WebinStudioTelegraph/1.0 (apdlvmfapap@gmail.com)' } });
      if (!rg.ok) continue;
      const gd = await rg.json();
      const rows = Array.isArray(gd.data) ? gd.data : (gd.data ? [gd.data] : []);
      for (const row of rows) {
        const attr = row.attributes || {};
        const ent = attr.entity || {};
        const reg = attr.registration || {};
        const lei = attr.lei || row.id;
        if (gleifEntities.some((x) => x.lei === lei)) continue;
        gleifEntities.push({
          lei,
          legal_name: ent.legalName?.name || null,
          status: ent.status || null,
          jurisdiction: ent.jurisdiction || null,
          registration_authority_id: ent.registeredAt?.id || null,
          registered_as: ent.registeredAs || null,
          legal_address: {
            city: ent.legalAddress?.city || null,
            country: ent.legalAddress?.country || null,
            postal_code: ent.legalAddress?.postalCode || null,
          },
          lei_registration_status: reg.status || null,
          last_update: reg.lastUpdateDate || null,
        });
      }
      if (gleifEntities.length > 0) break;
    }
    const qLower = company.toLowerCase();
    gleifEntities.sort((a, b) => {
      const score = (e) => {
        const n = (e.legal_name || '').toLowerCase();
        let s = 0;
        if (e.status === 'ACTIVE') s += 40;
        if (e.lei_registration_status === 'ISSUED') s += 20;
        if (n === qLower || n.startsWith(qLower + ' ')) s += 50;
        if (/\b(etf|inverse|daily|2x|3x|fund|trust)\b/.test(n) && !/\b(etf|fund|trust)\b/.test(qLower)) s -= 35;
        s -= Math.min(n.length, 60) * 0.2;
        return s;
      };
      return score(b) - score(a);
    });
  } catch {}

  // Optional SEC EDGAR lookup if US public company / filing query
  let secFilings = null;
  try {
    const tickerMatch = company.match(/\b([A-Z]{1,5})\b/);
    const searchTerm = company.replace(/[^\w\s&.-]/g, '').trim();
    const rs = await fetch(`https://efts.sec.gov/LATEST/search-index?q=${encodeURIComponent(searchTerm)}&forms=10-K,10-Q,8-K`, {
      headers: { 'User-Agent': 'WebinStudioTelegraph/1.0 (apdlvmfapap@gmail.com)' },
    });
    if (rs.ok) {
      const sd = await rs.json();
      const hits = (sd?.hits?.hits || []).slice(0, 5).map((h) => ({
        form: h._source?.form,
        filing_date: h._source?.file_date,
        entity_name: h._source?.display_names?.[0] || null,
        cik: h._source?.ciks?.[0] || null,
        adsh: h._source?.adsh || null,
      }));
      if (hits.length > 0) secFilings = hits;
    }
  } catch {}

  if (gleifEntities.length === 0 && !secFilings) {
    return json({ error: `No authoritative GLEIF LEI or SEC EDGAR records found for '${company}'` }, 404);
  }

  const primary = gleifEntities[0] || null;
  return json({
    query: company || leiParam,
    gleif_matches: gleifEntities,
    sec_recent_filings: secFilings,
    sources: [
      ...(gleifEntities.length ? ['https://api.gleif.org/api/v1/lei-records'] : []),
      ...(secFilings ? ['https://efts.sec.gov/LATEST/search-index'] : []),
    ],
    as_of: new Date().toISOString(),
    answer: primary
      ? `Verified GLEIF Global LEI record: ${primary.legal_name} (LEI ${primary.lei}, status=${primary.status}, jurisdiction=${primary.jurisdiction}, registration=${primary.registered_as || 'N/A'} via ${primary.registration_authority_id || 'N/A'}, city=${primary.legal_address.city || 'N/A'}, ${primary.legal_address.country || 'N/A'}).` +
        (secFilings ? ` Recent SEC filings: ${secFilings.slice(0, 3).map((f) => `${f.form} (${f.filing_date})`).join(', ')}.` : '')
      : `Found ${secFilings.length} recent SEC EDGAR filings for '${company}': ${secFilings.map((f) => `${f.entity_name} ${f.form} on ${f.filing_date}`).join('; ')}.`,
  });
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ ok: true, service: 'webin-corp-lei-sec' });
    return handleCorpRequest(request);
  },
};
