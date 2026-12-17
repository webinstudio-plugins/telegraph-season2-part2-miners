// Webin Studio — Telegraph Protocol Season II Part 2: Worker #11
// ClinicalTrials.gov v2 + OpenFDA Drug Label + Europe PMC Biomedical Evidence Oracle
// Mission 17 (Healthcare & Life Sciences)
// Intents: RESEARCH_QUERY_GENERAL, FACT_CHECK_GENERAL
// Authoritative public sources: clinicaltrials.gov/api/v2, api.fda.gov/drug/label.json, ebi.ac.uk/europepmc

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

function cleanQuery(raw) {
  return String(raw || '').replace(/[^\w\s\-.,()\/]/g, ' ').replace(/\s+/g, ' ').trim();
}

export async function handleClinicalRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  const rawQuery = url.searchParams.get('query') || url.searchParams.get('condition') || url.searchParams.get('drug') || url.searchParams.get('nct') || body.query || body.condition || body.drug || '';
  const query = cleanQuery(rawQuery);
  if (!query) {
    return json({ error: 'Missing required parameter: query (condition, drug name, or NCT trial ID)' }, 400);
  }

  const nctMatch = query.toUpperCase().match(/\bNCT\d{8}\b/);
  const sourcesUsed = [];

  // 1. ClinicalTrials.gov API v2
  const trials = [];
  try {
    const ctUrl = nctMatch
      ? `https://clinicaltrials.gov/api/v2/studies/${nctMatch[0]}`
      : `https://clinicaltrials.gov/api/v2/studies?query.term=${encodeURIComponent(query)}&pageSize=5&sort=LastUpdatePostDate:desc`;
    const r = await fetch(ctUrl, { headers: { Accept: 'application/json', 'User-Agent': 'WebinTelegraphClinical/1.0' } });
    if (r.ok) {
      const d = await r.json();
      const list = nctMatch ? (d.protocolSection ? [d] : []) : (d.studies || []);
      for (const st of list.slice(0, 5)) {
        const p = st.protocolSection || {};
        const idm = p.identificationModule || {};
        const stm = p.statusModule || {};
        const dsm = p.designModule || {};
        const cnd = p.conditionsModule || {};
        const spm = p.sponsorCollaboratorsModule || {};
        const arms = p.armsInterventionsModule || {};
        trials.push({
          nct_id: idm.nctId || null,
          title: idm.briefTitle || idm.officialTitle || null,
          status: stm.overallStatus || null,
          last_update_date: stm.lastUpdatePostDateStruct?.date || null,
          phases: dsm.phases || [],
          study_type: dsm.studyType || null,
          enrollment: dsm.enrollmentInfo?.count ?? null,
          conditions: (cnd.conditions || []).slice(0, 4),
          interventions: (arms.interventions || []).slice(0, 4).map((x) => `${x.type || ''}:${x.name || ''}`),
          sponsor: spm.leadSponsor?.name || null,
          registry_url: idm.nctId ? `https://clinicaltrials.gov/study/${idm.nctId}` : null,
        });
      }
      if (trials.length > 0) sourcesUsed.push('clinicaltrials.gov/api/v2');
    }
  } catch {}

  // 2. OpenFDA Drug Label API (extract concise drug token if present)
  const fdaLabels = [];
  try {
    const drugParam = cleanQuery(url.searchParams.get('drug') || body.drug || '');
    const fdaTerm = drugParam || query.split(/\s+/).slice(0, 3).join(' ');
    const fdaSearch = `openfda.generic_name:"${fdaTerm}"+openfda.brand_name:"${fdaTerm}"`;
    const r = await fetch(`https://api.fda.gov/drug/label.json?search=${encodeURIComponent(fdaSearch)}&limit=2`, {
      headers: { Accept: 'application/json', 'User-Agent': 'WebinTelegraphClinical/1.0' },
    });
    if (r.ok) {
      const d = await r.json();
      for (const item of (d.results || []).slice(0, 2)) {
        const of = item.openfda || {};
        fdaLabels.push({
          brand_name: of.brand_name?.[0] || null,
          generic_name: of.generic_name?.[0] || null,
          manufacturer: of.manufacturer_name?.[0] || null,
          route: of.route || [],
          effective_time: item.effective_time || null,
          indications_excerpt: (item.indications_and_usage?.[0] || '').slice(0, 320),
          warnings_excerpt: (item.boxed_warning?.[0] || item.warnings_and_cautions?.[0] || item.warnings?.[0] || '').slice(0, 320),
          contraindications_excerpt: (item.contraindications?.[0] || '').slice(0, 240),
        });
      }
      if (fdaLabels.length > 0) sourcesUsed.push('api.fda.gov/drug/label.json');
    }
  } catch {}

  // 3. Europe PMC (PubMed / PMC indexed biomedical literature)
  const papers = [];
  try {
    const r = await fetch(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(query)}&format=json&pageSize=4&resultType=lite&sort=CITED%20desc`, {
      headers: { Accept: 'application/json', 'User-Agent': 'WebinTelegraphClinical/1.0' },
    });
    if (r.ok) {
      const d = await r.json();
      for (const hit of (d?.resultList?.result || []).slice(0, 4)) {
        papers.push({
          pmid: hit.pmid || null,
          doi: hit.doi || null,
          title: hit.title || null,
          journal: hit.journalTitle || null,
          year: hit.pubYear || null,
          cited_by: hit.citedByCount ?? null,
          is_open_access: hit.isOpenAccess === 'Y',
          url: hit.doi ? `https://doi.org/${hit.doi}` : (hit.pmid ? `https://pubmed.ncbi.nlm.nih.gov/${hit.pmid}/` : null),
        });
      }
      if (papers.length > 0) sourcesUsed.push('ebi.ac.uk/europepmc');
    }
  } catch {}

  if (trials.length === 0 && fdaLabels.length === 0 && papers.length === 0) {
    return json({ error: `No authoritative biomedical records found in ClinicalTrials.gov, OpenFDA, or Europe PMC for '${query}'` }, 404);
  }

  const parts = [];
  if (trials.length > 0) {
    const t0 = trials[0];
    parts.push(`ClinicalTrials.gov (${trials.length} matched): top study ${t0.nct_id} "${t0.title}" [status=${t0.status}, phase=${t0.phases.join('/') || 'N/A'}, enrollment=${t0.enrollment ?? 'N/A'}, sponsor=${t0.sponsor || 'N/A'}, updated=${t0.last_update_date || 'N/A'}].`);
  }
  if (fdaLabels.length > 0) {
    const f0 = fdaLabels[0];
    parts.push(`OpenFDA Official Label: ${f0.brand_name || f0.generic_name} (generic=${f0.generic_name || 'N/A'}, manufacturer=${f0.manufacturer || 'N/A'}, effective=${f0.effective_time || 'N/A'}).`);
  }
  if (papers.length > 0) {
    const p0 = papers[0];
    parts.push(`Europe PMC / PubMed (${papers.length} papers): top cited "${p0.title}" (${p0.journal || 'N/A'}, ${p0.year || 'N/A'}, citations=${p0.cited_by ?? 0}, DOI=${p0.doi || 'N/A'}).`);
  }
  parts.push('Note: Public regulatory/bibliographic evidence for research reference only; not clinical advice or prescribing guidance.');

  return json({
    query,
    clinical_trials: trials,
    openfda_labels: fdaLabels,
    europe_pmc_literature: papers,
    sources: sourcesUsed,
    as_of: new Date().toISOString(),
    answer: parts.join(' '),
  });
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ ok: true, service: 'webin-clinical-fda' });
    return handleClinicalRequest(request);
  },
};
