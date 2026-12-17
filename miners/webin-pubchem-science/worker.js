// Webin Studio — Telegraph Protocol Season II Part 2: Worker #14
// NIH PubChem Scientific Compound, Material & Chemical Property Oracle
// Mission 18 (Science & Engineering) & Mission 17 (Healthcare & Life Sciences)
// Intents: ENTITY_EXTRACTION_GENERAL, QUESTION_ANSWERING_GENERAL
// Authoritative public source: pubchem.ncbi.nlm.nih.gov (NIH/NCBI PubChem PUG REST API, no key)

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

const PROPS = 'MolecularFormula,MolecularWeight,ExactMass,CanonicalSMILES,InChIKey,IUPACName,XLogP,TPSA,HBondDonorCount,HBondAcceptorCount,Charge';

function extractCompoundName(raw) {
  const s = String(raw || '').trim();
  // Strip common natural-language question wrappers if query text was passed
  const cleaned = s
    .replace(/^(what is|give me|find|lookup|properties of|molecular weight of|formula of|chemical properties of|tell me about)\s+/i, '')
    .replace(/[?.!]+$/g, '')
    .trim();
  return cleaned || s;
}

export async function handleCompoundRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  const raw = url.searchParams.get('name') || url.searchParams.get('compound') || body.name || body.compound || url.searchParams.get('query') || body.query || '';
  const name = extractCompoundName(raw);
  if (!name) {
    return json({ error: 'Missing required parameter: name (chemical compound, drug ingredient, or material name, e.g. aspirin, caffeine, lithium carbonate, metformin)' }, 400);
  }

  const propUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(name)}/property/${PROPS}/JSON`;
  const r = await fetch(propUrl, { headers: { Accept: 'application/json', 'User-Agent': 'WebinTelegraphPubChem/1.0' } });
  if (!r.ok) {
    return json({ error: `PubChem found no compound record for '${name}' (HTTP ${r.status})` }, r.status === 404 ? 404 : 502);
  }

  const data = await r.json();
  const prop = data?.PropertyTable?.Properties?.[0];
  if (!prop || !prop.CID) {
    return json({ error: `No PubChem CID property record returned for '${name}'` }, 404);
  }

  // Fetch authoritative curated description (ChEBI / NCI / DrugBank / MeSH via PubChem)
  let description = null;
  let descSource = null;
  try {
    const rd = await fetch(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${prop.CID}/description/JSON`, {
      headers: { Accept: 'application/json', 'User-Agent': 'WebinTelegraphPubChem/1.0' },
    });
    if (rd.ok) {
      const dd = await rd.json();
      const info = (dd?.InformationList?.Information || []).find((x) => x.Description && x.Description.length > 40);
      if (info) {
        description = info.Description.slice(0, 400);
        descSource = info.DescriptionSourceName || 'PubChem';
      }
    }
  } catch {}

  const recordUrl = `https://pubchem.ncbi.nlm.nih.gov/compound/${prop.CID}`;
  return json({
    query: name,
    pubchem_cid: prop.CID,
    molecular_formula: prop.MolecularFormula || null,
    molecular_weight_g_mol: prop.MolecularWeight ? Number(prop.MolecularWeight) : null,
    exact_mass_da: prop.ExactMass ? Number(prop.ExactMass) : null,
    iupac_name: prop.IUPACName || null,
    canonical_smiles: prop.CanonicalSMILES || prop.ConnectivitySMILES || null,
    inchikey: prop.InChIKey || null,
    xlogp: prop.XLogP ?? null,
    tpsa_angstrom2: prop.TPSA ?? null,
    hbond_donors: prop.HBondDonorCount ?? null,
    hbond_acceptors: prop.HBondAcceptorCount ?? null,
    formal_charge: prop.Charge ?? 0,
    description,
    description_source: descSource,
    source_url: recordUrl,
    as_of: new Date().toISOString(),
    answer: `NIH PubChem CID ${prop.CID} (${name}): formula=${prop.MolecularFormula}, molecular weight=${prop.MolecularWeight} g/mol, exact mass=${prop.ExactMass} Da, InChIKey=${prop.InChIKey}, IUPAC="${prop.IUPACName || 'N/A'}", TPSA=${prop.TPSA ?? 'N/A'} A^2, XLogP=${prop.XLogP ?? 'N/A'}.` +
      (description ? ` [${descSource}]: ${description}` : '') +
      ` Provenance: ${recordUrl}`,
  });
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ ok: true, service: 'webin-pubchem-science' });
    return handleCompoundRequest(request);
  },
};
