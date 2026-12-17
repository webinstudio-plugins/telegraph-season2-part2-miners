// Webin Studio — Telegraph Protocol Season II Part 2: Worker #12
// Tri-Source OpenAlex + Crossref DOI + arXiv Scientific Literature & Synthesis Oracle
// Mission 18 (Science & Engineering) & Mission 17 (Healthcare & Life Sciences)
// Intents: ACADEMIC_SEARCH_GENERAL, RESEARCH_SYNTHESIS_GENERAL
// Authoritative public sources: api.openalex.org, api.crossref.org, export.arxiv.org

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

function parseArxivAtom(xml) {
  const entries = [];
  const blocks = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  for (const b of blocks.slice(0, 4)) {
    const get = (tag) => {
      const m = b.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`));
      return m ? m[1].replace(/\s+/g, ' ').trim() : null;
    };
    const authors = [...b.matchAll(/<author>\s*<name>([^<]+)<\/name>/g)].map((m) => m[1].trim()).slice(0, 4);
    entries.push({
      arxiv_id: (get('id') || '').replace(/^https?:\/\/arxiv\.org\/abs\//, ''),
      url: get('id'),
      title: get('title'),
      published: (get('published') || '').slice(0, 10),
      authors,
      summary: (get('summary') || '').slice(0, 260),
    });
  }
  return entries;
}

export async function handlePapersRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  const query = String(url.searchParams.get('query') || url.searchParams.get('q') || url.searchParams.get('topic') || body.query || body.q || body.topic || '').trim();
  const yearFrom = Number(url.searchParams.get('year_from') || body.year_from || 0);
  if (!query) {
    return json({ error: 'Missing required parameter: query (research topic, paper title, or DOI)' }, 400);
  }

  const sourcesUsed = [];
  const openalexWorks = [];
  const crossrefWorks = [];
  let arxivPreprints = [];

  // 1. OpenAlex Works API (peer-reviewed works with citations & OA links, polite pool mailto)
  try {
    let oaUrl = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&per-page=5&sort=cited_by_count:desc&mailto=apdlvmfapap@gmail.com`;
    if (yearFrom >= 1950 && yearFrom <= 2030) {
      oaUrl += `&filter=publication_year:>${yearFrom - 1}`;
    }
    const r = await fetch(oaUrl, { headers: { Accept: 'application/json', 'User-Agent': 'WebinTelegraphOpenAlex/1.0 (mailto:apdlvmfapap@gmail.com)' } });
    if (r.ok) {
      const d = await r.json();
      for (const w of (d.results || []).slice(0, 5)) {
        openalexWorks.push({
          openalex_id: w.id || null,
          doi: w.doi || null,
          title: w.display_name || w.title || null,
          year: w.publication_year || null,
          cited_by_count: w.cited_by_count ?? 0,
          venue: w.primary_location?.source?.display_name || null,
          is_retracted: Boolean(w.is_retracted),
          is_oa: Boolean(w.open_access?.is_oa),
          oa_url: w.open_access?.oa_url || null,
          authors: (w.authorships || []).slice(0, 4).map((a) => a.author?.display_name).filter(Boolean),
        });
      }
      if (openalexWorks.length > 0) sourcesUsed.push('api.openalex.org');
    }
  } catch {}

  // 2. Crossref Works API (authoritative DOI registry)
  try {
    const r = await fetch(`https://api.crossref.org/works?query=${encodeURIComponent(query)}&rows=3&select=DOI,title,publisher,issued,is-referenced-by-count,author`, {
      headers: { Accept: 'application/json', 'User-Agent': 'WebinTelegraphCrossref/1.0 (mailto:apdlvmfapap@gmail.com)' },
    });
    if (r.ok) {
      const d = await r.json();
      for (const it of (d?.message?.items || []).slice(0, 3)) {
        crossrefWorks.push({
          doi: it.DOI ? `https://doi.org/${it.DOI}` : null,
          title: it.title?.[0] || null,
          publisher: it.publisher || null,
          year: it.issued?.['date-parts']?.[0]?.[0] || null,
          cited_by: it['is-referenced-by-count'] ?? null,
          authors: (it.author || []).slice(0, 3).map((a) => [a.given, a.family].filter(Boolean).join(' ')),
        });
      }
      if (crossrefWorks.length > 0) sourcesUsed.push('api.crossref.org');
    }
  } catch {}

  // 3. arXiv Atom API (recent preprints in STEM)
  try {
    const r = await fetch(`https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=3&sortBy=relevance`, {
      headers: { 'User-Agent': 'WebinTelegraphArXiv/1.0' },
    });
    if (r.ok) {
      const xml = await r.text();
      arxivPreprints = parseArxivAtom(xml);
      if (arxivPreprints.length > 0) sourcesUsed.push('export.arxiv.org');
    }
  } catch {}

  if (openalexWorks.length === 0 && crossrefWorks.length === 0 && arxivPreprints.length === 0) {
    return json({ error: `No scholarly works found across OpenAlex, Crossref, or arXiv for '${query}'` }, 404);
  }

  const retractedCount = openalexWorks.filter((w) => w.is_retracted).length;
  const parts = [];
  if (openalexWorks.length > 0) {
    const top = openalexWorks.slice(0, 3).map((w) => `"${w.title}" (${w.year || 'N/A'}, ${w.venue || 'N/A'}, cited=${w.cited_by_count}, DOI=${w.doi || 'N/A'}${w.is_retracted ? ', RETRACTED' : ''})`).join('; ');
    parts.push(`OpenAlex (${openalexWorks.length} works${retractedCount ? `, ${retractedCount} flagged retracted` : ''}): ${top}.`);
  }
  if (crossrefWorks.length > 0) {
    const c0 = crossrefWorks[0];
    parts.push(`Crossref DOI record: "${c0.title}" (${c0.publisher || 'N/A'}, ${c0.year || 'N/A'}, ${c0.doi || 'N/A'}).`);
  }
  if (arxivPreprints.length > 0) {
    const a0 = arxivPreprints[0];
    parts.push(`arXiv preprint (${arxivPreprints.length} matched): ${a0.arxiv_id} "${a0.title}" (${a0.published}).`);
  }

  return json({
    query,
    year_from: yearFrom || null,
    openalex_works: openalexWorks,
    crossref_works: crossrefWorks,
    arxiv_preprints: arxivPreprints,
    sources: sourcesUsed,
    as_of: new Date().toISOString(),
    answer: parts.join(' '),
  });
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ ok: true, service: 'webin-openalex-arxiv' });
    return handlePapersRequest(request);
  },
};
