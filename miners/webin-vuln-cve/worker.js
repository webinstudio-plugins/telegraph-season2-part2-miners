// Webin Studio — Telegraph Protocol Season II Part 2: Worker #7
// CVE & Active-Exploitation Intelligence Oracle (CVE_LOOKUP_CVSS, VULNERABILITY_TRIAGE_GENERAL)
// Authoritative public sources: NVD 2.0 API + OSV.dev + CISA Known Exploited Vulnerabilities (KEV) Catalog.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

export async function handleCveRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  const q = String(url.searchParams.get('cve') || url.searchParams.get('cve_id') || body.cve || body.cve_id || url.searchParams.get('query') || body.query || '');
  const cves = [...new Set((q.toUpperCase().match(/CVE-\d{4}-\d{4,7}/g) || []))];
  if (cves.length === 0) {
    return json({ error: 'No valid CVE identifier found (expected format CVE-YYYY-NNNN)' }, 400);
  }

  // Fetch CISA KEV catalog (cached at edge)
  let kevMap = new Map();
  try {
    const rk = await fetch('https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json', {
      cf: { cacheTtl: 3600 },
      headers: { 'User-Agent': 'WebinTelegraphCVE/1.0' },
    });
    if (rk.ok) {
      const kd = await rk.json();
      for (const v of kd.vulnerabilities || []) kevMap.set(v.cveID, v);
    }
  } catch {}

  const records = [];
  for (const cveId of cves.slice(0, 8)) {
    let cvssScore = null;
    let cvssSeverity = null;
    let cvssVector = null;
    let summary = null;
    let published = null;
    let cwes = [];
    const sources = [];

    // Source 1: NVD 2.0 API
    try {
      const rn = await fetch(`https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=${encodeURIComponent(cveId)}`, {
        headers: { 'User-Agent': 'WebinTelegraphCVE/1.0' },
      });
      if (rn.ok) {
        const nd = await rn.json();
        const item = nd?.vulnerabilities?.[0]?.cve;
        if (item) {
          sources.push('nvd_2.0');
          published = item.published || null;
          summary = (item.descriptions || []).find((d) => d.lang === 'en')?.value || null;
          const m = item.metrics || {};
          const v31 = m.cvssMetricV31?.[0]?.cvssData || m.cvssMetricV30?.[0]?.cvssData || m.cvssMetricV40?.[0]?.cvssData;
          if (v31) {
            cvssScore = v31.baseScore;
            cvssSeverity = v31.baseSeverity;
            cvssVector = v31.vectorString;
          }
          cwes = (item.weaknesses || []).flatMap((w) => (w.description || []).map((d) => d.value)).filter((v) => v && v.startsWith('CWE-'));
        }
      }
    } catch {}

    // Source 2: OSV.dev fallback / enrichment
    try {
      const ro = await fetch(`https://api.osv.dev/v1/vulns/${encodeURIComponent(cveId)}`, {
        headers: { 'User-Agent': 'WebinTelegraphCVE/1.0' },
      });
      if (ro.ok) {
        const od = await ro.json();
        sources.push('osv_dev');
        if (!summary) summary = od.summary || od.details?.slice(0, 320) || null;
        if (!published) published = od.published || null;
      }
    } catch {}

    const kev = kevMap.get(cveId) || null;
    if (kev) sources.push('cisa_kev');

    const priorityScore = (cvssScore ?? 5.0) + (kev ? 4.0 : 0) + (kev?.knownRansomwareCampaignUse === 'Known' ? 1.5 : 0);
    records.push({
      cve_id: cveId,
      cvss_score: cvssScore,
      severity: cvssSeverity || (cvssScore >= 9 ? 'CRITICAL' : cvssScore >= 7 ? 'HIGH' : cvssScore >= 4 ? 'MEDIUM' : 'LOW'),
      cvss_vector: cvssVector,
      cisa_kev_exploited: Boolean(kev),
      kev_due_date: kev?.dueDate || null,
      ransomware_use: kev?.knownRansomwareCampaignUse || null,
      cwes: [...new Set(cwes)],
      published,
      summary,
      triage_priority_score: Number(priorityScore.toFixed(2)),
      sources,
    });
  }

  records.sort((a, b) => b.triage_priority_score - a.triage_priority_score);
  const top = records[0];

  return json({
    count: records.length,
    cve_id: top.cve_id,
    cvss_score: top.cvss_score,
    severity: top.severity,
    cisa_kev_exploited: top.cisa_kev_exploited,
    ranked_vulnerabilities: records,
    as_of: new Date().toISOString(),
    answer: records.length === 1
      ? `${top.cve_id}: CVSS ${top.cvss_score ?? 'N/A'} (${top.severity}), vector=${top.cvss_vector || 'N/A'}, CISA KEV actively exploited=${top.cisa_kev_exploited}. ${top.summary || ''}`
      : `Prioritized ${records.length} vulnerabilities by CVSS + CISA KEV active exploitation: ` +
        records.map((r, i) => `#${i + 1} ${r.cve_id} (CVSS ${r.cvss_score ?? 'N/A'} ${r.severity}, KEV=${r.cisa_kev_exploited})`).join('; '),
  });
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ ok: true, service: 'webin-vuln-cve' });
    return handleCveRequest(request);
  },
};
