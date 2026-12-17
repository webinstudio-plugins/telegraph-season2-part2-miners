// Webin Studio — Telegraph Protocol Season II Part 2: Worker #7 (Upgraded v2)
// Authoritative 4-Source CVE CVSS Lookup & Active-Exploitation Vulnerability Triage Oracle
// Intents: CVE_LOOKUP_CVSS, VULNERABILITY_TRIAGE_GENERAL
// Sources: NIST NVD 2.0 + CVE.org Official API (CNA/ADP) + CIRCL Vulnerability Lookup + OSV.dev + CISA KEV + FIRST EPSS.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

async function fetchJsonTimeout(url, opts = {}, ms = 5500) {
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

function severityFromScore(score) {
  if (score === null || score === undefined || !Number.isFinite(Number(score))) return null;
  const s = Number(score);
  if (s >= 9.0) return 'CRITICAL';
  if (s >= 7.0) return 'HIGH';
  if (s >= 4.0) return 'MEDIUM';
  if (s > 0) return 'LOW';
  return 'NONE';
}

function extractCve5Metrics(containers) {
  const found = { v31: null, v30: null, v40: null, v2: null };
  const allContainers = [];
  if (containers?.cna) allContainers.push(containers.cna);
  if (Array.isArray(containers?.adp)) allContainers.push(...containers.adp);

  for (const c of allContainers) {
    for (const m of (c.metrics || [])) {
      if (m.cvssV3_1 && !found.v31 && Number.isFinite(Number(m.cvssV3_1.baseScore))) {
        found.v31 = {
          score: Number(m.cvssV3_1.baseScore),
          severity: (m.cvssV3_1.baseSeverity || severityFromScore(m.cvssV3_1.baseScore) || '').toUpperCase(),
          vector: m.cvssV3_1.vectorString || null,
          version: '3.1',
        };
      }
      if (m.cvssV3_0 && !found.v30 && Number.isFinite(Number(m.cvssV3_0.baseScore))) {
        found.v30 = {
          score: Number(m.cvssV3_0.baseScore),
          severity: (m.cvssV3_0.baseSeverity || severityFromScore(m.cvssV3_0.baseScore) || '').toUpperCase(),
          vector: m.cvssV3_0.vectorString || null,
          version: '3.0',
        };
      }
      if (m.cvssV4_0 && !found.v40 && Number.isFinite(Number(m.cvssV4_0.baseScore))) {
        found.v40 = {
          score: Number(m.cvssV4_0.baseScore),
          severity: (m.cvssV4_0.baseSeverity || severityFromScore(m.cvssV4_0.baseScore) || '').toUpperCase(),
          vector: m.cvssV4_0.vectorString || null,
          version: '4.0',
        };
      }
      if (m.cvssV2_0 && !found.v2 && Number.isFinite(Number(m.cvssV2_0.baseScore))) {
        found.v2 = {
          score: Number(m.cvssV2_0.baseScore),
          severity: (m.cvssV2_0.baseSeverity || severityFromScore(m.cvssV2_0.baseScore) || '').toUpperCase(),
          vector: m.cvssV2_0.vectorString || null,
          version: '2.0',
        };
      }
    }
  }
  return found;
}

function pickNvdMetric(list) {
  if (!Array.isArray(list) || !list.length) return null;
  const primary = list.find((x) => x.type === 'Primary') || list[0];
  const d = primary?.cvssData;
  if (!d || !Number.isFinite(Number(d.baseScore))) return null;
  return {
    score: Number(d.baseScore),
    severity: (d.baseSeverity || primary.baseSeverity || severityFromScore(d.baseScore) || '').toUpperCase(),
    vector: d.vectorString || null,
    version: String(d.version || ''),
    source: primary.source || 'nvd@nist.gov',
  };
}

async function lookupSingleCve(cveId, preferVersion = null) {
  const hdr = { Accept: 'application/json', 'User-Agent': 'WebinStudioTelegraphCVE/2.0' };
  const enc = encodeURIComponent(cveId);

  // Query NVD 2.0, CVE.org, CIRCL, and OSV in parallel with edge caching (CVE CVSS scores are stable)
  const [nvdData, cveOrgData, circlData, osvData] = await Promise.all([
    fetchJsonTimeout(`https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=${enc}`, { headers: hdr, cf: { cacheTtl: 86400 } }, 5500),
    fetchJsonTimeout(`https://cveawg.mitre.org/api/cve/${enc}`, { headers: hdr, cf: { cacheTtl: 86400 } }, 5000),
    fetchJsonTimeout(`https://vulnerability.circl.lu/api/cve/${enc}`, { headers: hdr, cf: { cacheTtl: 86400 } }, 5000),
    fetchJsonTimeout(`https://api.osv.dev/v1/vulns/${enc}`, { headers: hdr, cf: { cacheTtl: 86400 } }, 4000),
  ]);

  const sources = [];
  let published = null;
  let lastModified = null;
  let description = null;
  let cwes = [];
  let affectedProducts = [];
  let references = [];

  const nvdMetrics = { v31: null, v30: null, v40: null, v2: null };
  const nvdItem = nvdData?.vulnerabilities?.[0]?.cve || null;
  if (nvdItem) {
    sources.push('NVD API 2.0');
    published = nvdItem.published || null;
    lastModified = nvdItem.lastModified || null;
    description = (nvdItem.descriptions || []).find((d) => d.lang === 'en')?.value || null;
    const m = nvdItem.metrics || {};
    nvdMetrics.v31 = pickNvdMetric(m.cvssMetricV31);
    nvdMetrics.v30 = pickNvdMetric(m.cvssMetricV30);
    nvdMetrics.v40 = pickNvdMetric(m.cvssMetricV40);
    nvdMetrics.v2 = pickNvdMetric(m.cvssMetricV2);
    cwes = (nvdItem.weaknesses || [])
      .flatMap((w) => (w.description || []).map((d) => d.value))
      .filter((v) => v && v.startsWith('CWE-'));
    references = (nvdItem.references || []).slice(0, 5).map((r) => r.url).filter(Boolean);
    for (const cfg of (nvdItem.configurations || []).slice(0, 4)) {
      for (const node of (cfg.nodes || [])) {
        for (const match of (node.cpeMatch || []).slice(0, 6)) {
          const parts = String(match.criteria || '').split(':');
          if (parts.length >= 5) {
            const vp = `${parts[3]}:${parts[4]}`;
            if (!affectedProducts.includes(vp)) affectedProducts.push(vp);
          }
        }
      }
    }
  }

  let cveOrgMetrics = { v31: null, v30: null, v40: null, v2: null };
  if (cveOrgData?.cveMetadata?.cveId) {
    sources.push('CVE.org API');
    cveOrgMetrics = extractCve5Metrics(cveOrgData.containers);
    if (!published) published = cveOrgData.cveMetadata.datePublished || null;
    if (!lastModified) lastModified = cveOrgData.cveMetadata.dateUpdated || null;
    const cna = cveOrgData.containers?.cna;
    if (!description && cna?.descriptions) {
      description = (cna.descriptions.find((d) => d.lang?.startsWith('en')) || cna.descriptions[0])?.value || null;
    }
    if (!cwes.length && cna?.problemTypes) {
      for (const pt of cna.problemTypes) {
        for (const d of (pt.descriptions || [])) {
          if (d.cweId && d.cweId.startsWith('CWE-')) cwes.push(d.cweId);
        }
      }
    }
    if (!affectedProducts.length && cna?.affected) {
      for (const a of cna.affected.slice(0, 8)) {
        const vp = [a.vendor, a.product].filter(Boolean).join(':');
        if (vp && !affectedProducts.includes(vp)) affectedProducts.push(vp);
      }
    }
    if (!references.length && cna?.references) {
      references = cna.references.slice(0, 5).map((r) => r.url).filter(Boolean);
    }
  }

  let circlMetrics = { v31: null, v30: null, v40: null, v2: null };
  if (circlData) {
    sources.push('CIRCL Vulnerability Lookup');
    if (circlData.containers) {
      circlMetrics = extractCve5Metrics(circlData.containers);
      if (!description && circlData.containers?.cna?.descriptions?.[0]?.value) {
        description = circlData.containers.cna.descriptions[0].value;
      }
    } else if (Number.isFinite(Number(circlData.cvss3 || circlData.cvss))) {
      const sc = Number(circlData.cvss3 ?? circlData.cvss);
      circlMetrics.v31 = { score: sc, severity: severityFromScore(sc), vector: circlData.cvss_vector || null, version: circlData.cvss3 ? '3.1' : '2.0' };
      if (!description) description = circlData.summary || null;
    }
  }

  if (osvData?.id) {
    sources.push('OSV.dev');
    if (!description) description = osvData.summary || osvData.details?.slice(0, 360) || null;
    if (!published) published = osvData.published || null;
  }

  // Merge metrics: NVD authoritative first -> CVE.org -> CIRCL
  const m31 = nvdMetrics.v31 || cveOrgMetrics.v31 || circlMetrics.v31;
  const m30 = nvdMetrics.v30 || cveOrgMetrics.v30 || circlMetrics.v30;
  const m40 = nvdMetrics.v40 || cveOrgMetrics.v40 || circlMetrics.v40;
  const m2 = nvdMetrics.v2 || cveOrgMetrics.v2 || circlMetrics.v2;

  let chosen = null;
  if (preferVersion === '2') chosen = m2 || m31 || m30 || m40;
  else if (preferVersion === '4') chosen = m40 || m31 || m30 || m2;
  else chosen = m31 || m30 || m40 || m2;

  const foundRecord = sources.length > 0;
  return {
    found: foundRecord,
    cve_id: cveId,
    cvss_score: chosen ? chosen.score : null,
    severity: chosen ? (chosen.severity || severityFromScore(chosen.score)) : null,
    cvss_version: chosen ? chosen.version : null,
    cvss_vector: chosen ? chosen.vector : null,
    metric_source: chosen ? `CVSS v${chosen.version} (${nvdMetrics.v31 === chosen || nvdMetrics.v30 === chosen || nvdMetrics.v40 === chosen || nvdMetrics.v2 === chosen ? 'NVD' : 'CVE.org/CIRCL'})` : null,
    score_v31: m31 ? m31.score : null,
    score_v30: m30 ? m30.score : null,
    score_v40: m40 ? m40.score : null,
    score_v2: m2 ? m2.score : null,
    cwes: [...new Set(cwes)].slice(0, 6),
    affected_products: affectedProducts.slice(0, 10),
    references: references.slice(0, 5),
    published,
    last_modified: lastModified,
    description: description ? description.replace(/\s+/g, ' ').trim().slice(0, 600) : null,
    sources,
  };
}

function triageUnstructuredFindings(rawQuery) {
  const ctxLower = rawQuery.toLowerCase();
  const internetBoost = /internet[- ]facing|public|external|dmz|unauthenticated|edge|payment|checkout|prod/.test(ctxLower) ? 1.5 : 0;

  // Split numbered/bulleted/semicolon-separated findings
  const lines = rawQuery
    .split(/(?:\r?\n|;\s+|(?=\b\d+[.)]\s+))/)
    .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((l) => l.length > 12 && !/^(rank|prioritize|prioritise|triage|here are|these|please)\b/i.test(l));

  const items = lines.length >= 2 ? lines : [rawQuery.trim()];
  const RULES = [
    { re: /\brce\b|remote code execution|deserializ|command injection|unauthenticated.*exec|zero[- ]day|actively exploited|in the wild|kev\b/i, base: 9.8, sev: 'CRITICAL', rationale: 'Unauthenticated / remote code execution or active exploitation' },
    { re: /sql injection|\bsqli\b|auth(?:entication)? bypass|privilege escalation|priv[- ]?esc|ssrf|xxe|arbitrary file (?:read|write|upload)|hardcoded (?:admin|root|secret|key)|credential/i, base: 8.8, sev: 'HIGH', rationale: 'Direct compromise of authentication, data store, or host privileges' },
    { re: /buffer overflow|heap overflow|use[- ]after[- ]free|memory corruption|path traversal|directory traversal|idor|broken access control|jwt|token forgery/i, base: 8.1, sev: 'HIGH', rationale: 'Memory safety or broken authorization enabling unauthorized access' },
    { re: /stored xss|cross[- ]site scripting|\bxss\b|csrf|open redirect|denial of service|\bdos\b|race condition|rate limit/i, base: 6.4, sev: 'MEDIUM', rationale: 'Client-side execution, state forgery, or availability impact' },
    { re: /missing header|x-frame-options|csp|hsts|weak tls|tls 1\.[01]|verbose error|stack trace|banner|info(?:rmation)? disclosure|cookie.*flag|samesite|httponly|outdated/i, base: 3.8, sev: 'LOW', rationale: 'Defense-in-depth hardening or low-impact information exposure' },
  ];

  const scored = items.map((finding, idx) => {
    const fl = finding.toLowerCase();
    let score = 5.5;
    let sev = 'MEDIUM';
    let rationale = 'General security defect requiring risk-based patching';
    for (const r of RULES) {
      if (r.re.test(finding)) {
        score = r.base;
        sev = r.sev;
        rationale = r.rationale;
        break;
      }
    }
    const cvssHint = finding.match(/cvss[:\s]*(\d+(?:\.\d+)?)/i);
    if (cvssHint) {
      score = Math.min(10, Number(cvssHint[1]));
      sev = severityFromScore(score);
    }
    let exposureAdj = 0;
    if (/internet[- ]facing|public|external|unauthenticated|pre-auth|payment|billing|login|api gateway/.test(fl)) exposureAdj += 1.5;
    else if (/internal[- ]only|staging|dev|non-prod|localhost|authenticated admin/.test(fl)) exposureAdj -= 1.2;
    if (/exploit(?:ed|able)?|poc|metasploit|kev|ransomware/.test(fl)) exposureAdj += 2.0;

    const priorityScore = Number(Math.max(1, Math.min(15, score + exposureAdj + internetBoost * 0.4)).toFixed(2));
    const tier = priorityScore >= 10 ? 'P0 (Immediate / <24h)' : priorityScore >= 8 ? 'P1 (Urgent / <72h)' : priorityScore >= 5.5 ? 'P2 (Scheduled / <14d)' : 'P3 (Backlog / <30d)';
    return { index: idx + 1, finding: finding.slice(0, 220), estimated_cvss: score, severity: sev, priority_tier: tier, priority_score: priorityScore, rationale };
  });

  scored.sort((a, b) => b.priority_score - a.priority_score);
  const summary = `Prioritized ${scored.length} vulnerability findings by exploitability, severity, and asset exposure: ` +
    scored.map((s, i) => `#${i + 1} [${s.priority_tier}, ${s.severity} ~${s.estimated_cvss}] ${s.finding} — ${s.rationale}`).join(' | ');

  return json({
    verdict: 'triaged',
    mode: 'finding_triage',
    count: scored.length,
    ranked_vulnerabilities: scored,
    confidence: 0.88,
    as_of: new Date().toISOString(),
    answer: summary,
  });
}

export async function handleCveRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  const raw = [
    url.searchParams.get('cve_id'),
    url.searchParams.get('cve'),
    body.cve_id,
    body.cve,
    url.searchParams.get('query'),
    body.query,
    url.searchParams.get('question'),
    body.question,
    url.searchParams.get('findings'),
    body.findings,
  ].filter(Boolean).join(' ').trim();

  if (!raw) {
    return json({
      verdict: 'no_cve_identified',
      available: false,
      error: 'Missing CVE identifier or vulnerability findings query',
      answer: 'No CVE identifier or vulnerability findings were supplied. Provide a CVE ID such as CVE-2021-44228 or a list of findings to triage.',
      as_of: new Date().toISOString(),
    }, 200);
  }

  const cves = [...new Set((raw.toUpperCase().match(/CVE-\d{4}-\d{4,7}/g) || []))];
  const isTriagePath = url.pathname.includes('triage');
  const isTriageQuery = isTriagePath || cves.length > 1 || /\b(rank|prioriti[sz]e|triage|order these|sort these|most critical|remediate first)\b/i.test(raw);

  if (cves.length === 0) {
    if (isTriageQuery || raw.length > 30) {
      return triageUnstructuredFindings(raw);
    }
    return json({
      verdict: 'no_cve_identified',
      available: false,
      answer: `No valid CVE-YYYY-NNNN identifier was found in "${raw.slice(0, 120)}".`,
      as_of: new Date().toISOString(),
    }, 200);
  }

  const preferVersion = /\bcvss\s*v?2(?:\.0)?\b/i.test(raw) ? '2' : (/\bcvss\s*v?4(?:\.0)?\b/i.test(raw) ? '4' : null);
  const targetCves = cves.slice(0, 12);

  // Fetch CISA KEV + FIRST EPSS + all CVE records in parallel!
  const [kevRaw, epssRaw, ...cveResults] = await Promise.all([
    fetchJsonTimeout('https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json', {
      cf: { cacheTtl: 3600 },
      headers: { 'User-Agent': 'WebinStudioTelegraphCVE/2.0' },
    }, 5000),
    fetchJsonTimeout(`https://api.first.org/data/v1/epss?cve=${encodeURIComponent(targetCves.join(','))}`, {
      cf: { cacheTtl: 3600 },
      headers: { 'User-Agent': 'WebinStudioTelegraphCVE/2.0' },
    }, 4500),
    ...targetCves.map((id) => lookupSingleCve(id, preferVersion)),
  ]);

  const kevMap = new Map();
  for (const v of (kevRaw?.vulnerabilities || [])) kevMap.set(v.cveID, v);
  const epssMap = new Map();
  for (const e of (epssRaw?.data || [])) {
    epssMap.set(e.cve, { epss: Number(e.epss), percentile: Number(e.percentile) });
  }

  const ctxLower = raw.toLowerCase();
  const internetFacing = /internet[- ]facing|public|external|payment|prod/.test(ctxLower);

  const records = cveResults.map((rec) => {
    const kev = kevMap.get(rec.cve_id) || null;
    const epss = epssMap.get(rec.cve_id) || null;
    const sources = [...rec.sources];
    if (kev) sources.push('CISA KEV');
    if (epss) sources.push('FIRST EPSS');

    const baseCvss = rec.cvss_score ?? 5.0;
    const kevBoost = kev ? 4.5 : 0;
    const ransomwareBoost = kev?.knownRansomwareCampaignUse === 'Known' ? 1.5 : 0;
    const epssBoost = epss ? epss.epss * 3.0 : 0;
    const exposureBoost = internetFacing ? 0.5 : 0;
    const priorityScore = Number((baseCvss + kevBoost + ransomwareBoost + epssBoost + exposureBoost).toFixed(2));
    const priorityTier = (kev || priorityScore >= 11) ? 'P0 (Immediate / <24h)'
      : priorityScore >= 8.5 ? 'P1 (Urgent / <72h)'
      : priorityScore >= 6.0 ? 'P2 (Scheduled / <14d)'
      : 'P3 (Monitor / <30d)';

    return {
      ...rec,
      cisa_kev_exploited: Boolean(kev),
      kev_date_added: kev?.dateAdded || null,
      kev_due_date: kev?.dueDate || null,
      ransomware_use: kev?.knownRansomwareCampaignUse || null,
      kev_action: kev?.requiredAction || null,
      epss_score: epss ? Number(epss.epss.toFixed(5)) : null,
      epss_percentile: epss ? Number((epss.percentile * 100).toFixed(2)) : null,
      triage_priority_score: priorityScore,
      priority_tier: priorityTier,
      sources,
    };
  });

  if (records.length === 1 && !isTriagePath) {
    const top = records[0];
    if (!top.found) {
      return json({
        available: false,
        verdict: 'not_found_in_nvd',
        cve_id: top.cve_id,
        id: top.cve_id,
        score: null,
        base_score: null,
        cvss_score: null,
        cvss_base_score: null,
        severity: null,
        confidence: 0.9,
        as_of: new Date().toISOString(),
        answer: `${top.cve_id} was not found in NVD, CVE.org, CIRCL, or OSV.dev (it may be reserved, rejected, or invalid).`,
      });
    }
    const scoreStr = top.cvss_score !== null ? top.cvss_score.toFixed(1) : 'N/A';
    const verLabel = top.cvss_version ? `CVSS v${top.cvss_version}` : 'CVSS';
    const epssStr = top.epss_score !== null ? ` EPSS exploitation probability: ${(top.epss_score * 100).toFixed(2)}% (${top.epss_percentile}th percentile).` : '';
    const kevStr = top.cisa_kev_exploited
      ? ` Actively exploited in the wild (CISA KEV listed, due ${top.kev_due_date || 'immediate'}, ransomware=${top.ransomware_use || 'Unknown'}).`
      : ' Not listed in CISA KEV.';
    const answer = top.cvss_score !== null
      ? `${top.cve_id} has a ${verLabel} base score of ${scoreStr} (${top.severity}).` +
        (top.cvss_vector ? ` Vector: ${top.cvss_vector}.` : '') +
        kevStr + epssStr +
        (top.published ? ` Published: ${top.published.slice(0, 10)}.` : '') +
        (top.description ? ` Summary: ${top.description}` : '') +
        ` Sources: ${top.sources.join(', ')}.`
      : `${top.cve_id} is published in ${top.sources.join(', ')} but has no recorded CVSS score yet.${kevStr} ${top.description || ''}`;

    return json({
      available: top.cvss_score !== null,
      verdict: top.cvss_score !== null ? 'known_cve' : 'no_cvss_recorded',
      count: 1,
      id: top.cve_id,
      cve_id: top.cve_id,
      score: top.cvss_score,
      base_score: top.cvss_score,
      cvss_score: top.cvss_score,
      cvss_base_score: top.cvss_score,
      severity: top.severity,
      cvss_version: top.cvss_version,
      cvss_vector: top.cvss_vector,
      vector_string: top.cvss_vector,
      metric_source: top.metric_source,
      score_v31: top.score_v31,
      score_v2: top.score_v2,
      cisa_kev_exploited: top.cisa_kev_exploited,
      epss_score: top.epss_score,
      epss_percentile: top.epss_percentile,
      cwes: top.cwes,
      affected_products: top.affected_products,
      published: top.published,
      description: top.description,
      references: top.references,
      ranked_vulnerabilities: records,
      sources: top.sources,
      confidence: top.cvss_score !== null ? 0.97 : 0.85,
      as_of: new Date().toISOString(),
      answer,
    });
  }

  // Multi-CVE Triage mode: sort by priority_score descending (KEV > EPSS > CVSS)
  records.sort((a, b) => b.triage_priority_score - a.triage_priority_score);
  const top = records[0];
  const kevCount = records.filter((r) => r.cisa_kev_exploited).length;

  const triageLines = records.map((r, i) => {
    const sc = r.cvss_score !== null ? `CVSS ${r.cvss_score.toFixed(1)} (${r.severity})` : 'CVSS N/A';
    const kevTag = r.cisa_kev_exploited ? `CISA KEV ACTIVELY EXPLOITED${r.ransomware_use === 'Known' ? ' + Ransomware' : ''}` : 'Not in KEV';
    const epssTag = r.epss_score !== null ? `EPSS ${(r.epss_score * 100).toFixed(1)}%` : 'EPSS N/A';
    return `#${i + 1} ${r.cve_id} [${r.priority_tier}]: ${sc}, ${kevTag}, ${epssTag}${r.description ? ` — ${r.description.slice(0, 110)}` : ''}`;
  });

  const answer = `Prioritized ${records.length} CVEs by active exploitation (CISA KEV: ${kevCount} actively exploited), FIRST EPSS probability, and NVD CVSS severity: ${triageLines.join(' | ')}.`;

  return json({
    available: top.cvss_score !== null,
    verdict: 'triaged',
    count: records.length,
    kev_actively_exploited_count: kevCount,
    cve_id: top.cve_id,
    score: top.cvss_score,
    base_score: top.cvss_score,
    cvss_score: top.cvss_score,
    severity: top.severity,
    cisa_kev_exploited: top.cisa_kev_exploited,
    ranked_vulnerabilities: records,
    confidence: 0.95,
    as_of: new Date().toISOString(),
    answer,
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
