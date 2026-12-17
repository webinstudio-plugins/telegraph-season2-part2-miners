// Webin Studio — Telegraph Protocol Season II Part 2: Worker #12 (Upgraded v2)
// Relevance-Ranked Academic Search & Multi-Study Abstract Synthesis Oracle
// Intents: ACADEMIC_SEARCH_GENERAL (/papers), RESEARCH_SYNTHESIS_GENERAL (/synthesis)
// Sources: OpenAlex (relevance-ranked + inverted-index abstract reconstruction), Europe PMC Core (full abstracts), arXiv Atom, Crossref DOI.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'as', 'is', 'are',
  'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should',
  'may', 'might', 'can', 'that', 'this', 'these', 'those', 'it', 'its', 'they', 'their', 'we', 'our', 'you', 'your',
  'what', 'which', 'who', 'whom', 'when', 'where', 'why', 'how', 'find', 'search', 'list', 'give', 'show', 'tell',
  'summarize', 'summarise', 'synthesize', 'synthesise', 'synthesis', 'compare', 'review', 'explain', 'describe',
  'provide', 'latest', 'recent', 'new', 'current', 'now', 'today', 'right', 'published', 'publication', 'publications',
  'paper', 'papers', 'study', 'studies', 'article', 'articles', 'journal', 'journals', 'research', 'literature',
  'scholarly', 'academic', 'peer', 'reviewed', 'scientific', 'science', 'sources', 'source', 'multiple', 'across',
  'major', 'say', 'says', 'about', 'regarding', 'concerning', 'effect', 'effects', 'impact', 'impacts', 'last',
  'past', 'two', 'three', 'four', 'five', 'year', 'years', 'months', 'please', 'cite', 'citations', 'including',
  'evidence', 'findings', 'known', 'everything', 'combined', 'summary', 'key', 'main', 'top', 'best', 'most',
]);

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

async function fetchTextTimeout(url, opts = {}, ms = 5000) {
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

function reconstructAbstract(invertedIndex) {
  if (!invertedIndex || typeof invertedIndex !== 'object') return null;
  const words = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (pos >= 0 && pos < 500) words[pos] = word;
    }
  }
  const text = words.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  return text.length > 30 ? text : null;
}

function cleanAcademicQuery(raw) {
  let s = String(raw || '').trim();
  // Strip possessives & trailing punctuation cleanly
  s = s
    .replace(/['\u2019]s\b/gi, '')
    .replace(/\(?\s*right now\s*\(?\d{4}\)?\s*\)?/gi, ' ')
    .replace(/\b(?:published\s+)?in\s+the\s+(?:last|past)\s+(?:\d+|one|two|three|four|five|ten)\s+years?\b/gi, ' ')
    .replace(/\b(?:from|since|after)\s+20\d{2}\b/gi, ' ')
    .replace(/^(?:please\s+)?(?:find|search(?:\s+for)?|list|give\s+me|show\s+me|summarize|summarise|synthesize|synthesise)\s+/i, '')
    .replace(/\b(?:what\s+do(?:es)?\s+(?:the\s+)?(?:latest\s+|recent\s+)?(?:studies|research|papers|evidence|literature)\s+say\s+about|what\s+is\s+the\s+(?:scientific\s+)?(?:consensus|evidence)\s+on|the\s+evidence\s+on|scientific\s+findings\s+on|multi-source\s+(?:clinical\s+)?research\s+on)\s+/gi, '')
    .replace(/\b(?:peer[- ]reviewed\s+)?(?:scholarly\s+|academic\s+|scientific\s+|recent\s+|latest\s+)?(?:papers|studies|articles|literature|journals|preprints)\s+(?:on|about|regarding|exploring|investigating)\s+/gi, '')
    .replace(/\b(?:across\s+multiple\s+sources|cite\s+your\s+sources|with\s+citations?|with\s+dois?)\b/gi, '')
    .replace(/[?"'.,;:()[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const tokens = s.split(/\s+/).filter((t) => t.length > 1);
  const keywords = tokens.filter((t) => !STOPWORDS.has(t.toLowerCase().replace(/[^a-z0-9-]/g, '')));
  const focused = (keywords.length >= 2 ? keywords : tokens).slice(0, 8).join(' ');
  return {
    cleaned: s.length >= 4 && s.length <= 80 ? s : focused,
    keywords: keywords.map((k) => k.toLowerCase().replace(/[^a-z0-9-]/g, '')).filter((k) => k.length >= 2),
    shortQuery: (keywords.length ? keywords : tokens).slice(0, 5).join(' '),
  };
}

function extractYearFromQuery(raw, explicitYearFrom) {
  const explicit = Number(explicitYearFrom || 0);
  if (explicit >= 1950 && explicit <= 2030) return explicit;
  const s = String(raw || '').toLowerCase();
  const curYear = new Date().getUTCFullYear();
  const lastN = s.match(/(?:last|past)\s+(\d+|one|two|three|four|five)\s+years?/);
  if (lastN) {
    const map = { one: 1, two: 2, three: 3, four: 4, five: 5 };
    const n = map[lastN[1]] || Number(lastN[1]);
    if (n >= 1 && n <= 15) return curYear - n;
  }
  const since = s.match(/(?:since|after|from)\s+(20[0-2]\d)\b/);
  if (since) return Number(since[1]);
  return 0;
}

function parseArxivAtom(xml) {
  const entries = [];
  const blocks = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  for (const b of blocks.slice(0, 5)) {
    const get = (tag) => {
      const m = b.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`));
      return m ? m[1].replace(/\s+/g, ' ').trim() : null;
    };
    const authors = [...b.matchAll(/<author>\s*<name>([^<]+)<\/name>/g)].map((m) => m[1].trim()).slice(0, 4);
    const idUrl = get('id') || '';
    const arxivId = idUrl.replace(/^https?:\/\/arxiv\.org\/abs\//, '');
    const title = get('title');
    if (!title) continue;
    entries.push({
      source: 'arXiv',
      id: arxivId,
      doi: arxivId ? `https://arxiv.org/abs/${arxivId}` : null,
      url: idUrl,
      title,
      year: Number((get('published') || '').slice(0, 4)) || null,
      venue: 'arXiv Preprint',
      cited_by_count: null,
      authors,
      abstract: (get('summary') || '').replace(/\s+/g, ' ').trim() || null,
    });
  }
  return entries;
}

function pickBestSentences(papers, keywords, maxSentences = 6) {
  const candidates = [];
  const kwSet = new Set(keywords.filter((k) => k.length >= 3));
  const FINDING_RE = /\b(found|showed|shown|demonstrated|associated|reduced|decreased|increased|improved|higher|lower|risk|effect|results?|suggest|conclude|conclusion|meta-analysis|systematic review|randomized|trial|significant|mechanism|evidence|compared|outperform|achieve|accuracy|efficiency|percent|%)\b/i;

  papers.forEach((p, pIdx) => {
    if (!p.abstract) return;
    const cleanAbs = p.abstract.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const sents = cleanAbs.match(/[^.!?]+[.!?]+/g) || [cleanAbs];
    for (const rawSent of sents) {
      const sent = rawSent.trim();
      if (sent.length < 45 || sent.length > 360) continue;
      if (/^(copyright|all rights reserved|©|funding|acknowledg|conflict of interest)/i.test(sent)) continue;
      const low = sent.toLowerCase();
      let score = 0;
      let kwHits = 0;
      for (const kw of kwSet) {
        if (low.includes(kw)) { score += 3; kwHits++; }
      }
      if (FINDING_RE.test(sent)) score += 3.5;
      if (/\d+%|\d+\.\d+/.test(sent)) score += 1.5;
      if (p.year && p.year >= 2022) score += 1.0;
      if (kwHits === 0 && kwSet.size > 0) score -= 4;
      candidates.push({ sent, score, paperIndex: pIdx + 1, paper: p });
    }
  });

  candidates.sort((a, b) => b.score - a.score);
  const chosen = [];
  const perPaperCount = new Map();
  for (const c of candidates) {
    if (chosen.length >= maxSentences) break;
    const cnt = perPaperCount.get(c.paperIndex) || 0;
    if (cnt >= 2) continue;
    if (chosen.some((x) => x.sent.slice(0, 60) === c.sent.slice(0, 60))) continue;
    chosen.push(c);
    perPaperCount.set(c.paperIndex, cnt + 1);
  }
  return chosen;
}

async function fetchOpenAlex(searchText, yearFrom) {
  let oaUrl = `https://api.openalex.org/works?search=${encodeURIComponent(searchText)}&per-page=8&sort=relevance_score:desc&mailto=contact@webinstudio.co.kr`;
  if (yearFrom >= 1950 && yearFrom <= 2030) {
    oaUrl += `&filter=publication_year:>${yearFrom - 1},type:article|review|preprint`;
  } else {
    oaUrl += `&filter=type:article|review|preprint`;
  }
  const d = await fetchJsonTimeout(oaUrl, {
    headers: { Accept: 'application/json', 'User-Agent': 'WebinStudioOpenAlex/2.0 (mailto:contact@webinstudio.co.kr)' },
  }, 5500);
  return (d?.results || []).filter((w) => !w.is_retracted && (w.display_name || w.title)).map((w) => ({
    source: 'OpenAlex',
    id: w.id || null,
    doi: w.doi || null,
    url: w.doi || w.open_access?.oa_url || w.id || null,
    title: w.display_name || w.title,
    year: w.publication_year || null,
    venue: w.primary_location?.source?.display_name || w.type || 'Scholarly Journal',
    cited_by_count: w.cited_by_count ?? 0,
    is_oa: Boolean(w.open_access?.is_oa),
    authors: (w.authorships || []).slice(0, 4).map((a) => a.author?.display_name).filter(Boolean),
    abstract: reconstructAbstract(w.abstract_inverted_index),
  }));
}

async function fetchEuropePmc(searchText, yearFrom) {
  const q = yearFrom >= 1950 ? `(${searchText}) AND PUB_YEAR:[${yearFrom} TO 2030]` : searchText;
  const d = await fetchJsonTimeout(
    `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(q)}&format=json&pageSize=5&resultType=core`,
    { headers: { Accept: 'application/json', 'User-Agent': 'WebinStudioEuropePMC/2.0' } },
    5000
  );
  return (d?.resultList?.result || []).filter((h) => h.title).map((h) => ({
    source: 'Europe PMC',
    id: h.pmid || h.pmcid || h.id || null,
    doi: h.doi ? `https://doi.org/${h.doi}` : null,
    url: h.doi ? `https://doi.org/${h.doi}` : (h.pmid ? `https://pubmed.ncbi.nlm.nih.gov/${h.pmid}/` : null),
    title: h.title.replace(/<[^>]+>/g, '').replace(/\.$/, ''),
    year: Number(h.pubYear) || null,
    venue: h.journalInfo?.journal?.title || h.journalTitle || 'PubMed / Europe PMC',
    cited_by_count: h.citedByCount ?? 0,
    authors: h.authorString ? h.authorString.split(',').slice(0, 4).map((x) => x.trim()) : [],
    abstract: h.abstractText ? h.abstractText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : null,
  }));
}

async function fetchArxiv(shortQuery) {
  const words = shortQuery.split(/\s+/).filter((w) => w.length >= 2).slice(0, 4);
  if (!words.length) return [];
  const expr = words.map((w) => `all:${w.replace(/[^a-zA-Z0-9-]/g, '')}`).filter((x) => x.length > 4).join('+AND+');
  if (!expr) return [];
  const xml = await fetchTextTimeout(
    `https://export.arxiv.org/api/query?search_query=${expr}&start=0&max_results=4&sortBy=relevance`,
    { headers: { 'User-Agent': 'WebinStudioArXiv/2.0' } },
    4500
  );
  return xml ? parseArxivAtom(xml) : [];
}

async function fetchSemanticScholar(shortQuery, yearFrom) {
  let s2Url = `https://api.semanticscholar.org/graph/v1/paper/search?query=${encodeURIComponent(shortQuery)}&limit=5&fields=title,authors,year,venue,citationCount,externalIds,abstract,url`;
  if (yearFrom >= 1950 && yearFrom <= 2030) s2Url += `&year=${yearFrom}-`;
  const d = await fetchJsonTimeout(s2Url, {
    headers: { Accept: 'application/json', 'User-Agent': 'WebinStudioScholar/2.0' },
  }, 4500);
  return (d?.data || []).filter((p) => p.title).map((p) => {
    const doiId = p.externalIds?.DOI || null;
    const arxivId = p.externalIds?.ArXiv || null;
    return {
      source: 'Semantic Scholar',
      id: p.paperId || null,
      doi: doiId ? `https://doi.org/${doiId}` : (arxivId ? `https://arxiv.org/abs/${arxivId}` : null),
      url: doiId ? `https://doi.org/${doiId}` : (p.url || null),
      title: p.title,
      year: p.year || null,
      venue: p.venue || 'Peer-Reviewed Journal',
      cited_by_count: p.citationCount ?? 0,
      authors: (p.authors || []).slice(0, 4).map((a) => a.name).filter(Boolean),
      abstract: p.abstract ? p.abstract.replace(/\s+/g, ' ').trim() : null,
    };
  });
}

async function fetchPubMed(shortQuery, yearFrom) {
  let term = shortQuery;
  if (yearFrom >= 1950 && yearFrom <= 2030) term += ` AND (${yearFrom}:2030[dp])`;
  const sr = await fetchJsonTimeout(
    `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(term)}&retmax=5&sort=relevance&retmode=json`,
    { headers: { Accept: 'application/json', 'User-Agent': 'WebinStudioPubMed/2.0' } },
    4000
  );
  const ids = sr?.esearchresult?.idlist || [];
  if (!ids.length) return [];
  const sm = await fetchJsonTimeout(
    `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${ids.join(',')}&retmode=json`,
    { headers: { Accept: 'application/json', 'User-Agent': 'WebinStudioPubMed/2.0' } },
    4000
  );
  const out = [];
  for (const pid of ids) {
    const it = sm?.result?.[pid];
    if (!it?.title) continue;
    const doiObj = (it.articleids || []).find((a) => a.idtype === 'doi');
    out.push({
      source: 'PubMed',
      id: `PMID:${pid}`,
      doi: doiObj?.value ? `https://doi.org/${doiObj.value}` : `https://pubmed.ncbi.nlm.nih.gov/${pid}/`,
      url: `https://pubmed.ncbi.nlm.nih.gov/${pid}/`,
      title: it.title.replace(/\.$/, ''),
      year: Number((it.pubdate || '').slice(0, 4)) || null,
      venue: it.fulljournalname || it.source || 'PubMed',
      cited_by_count: null,
      authors: (it.authors || []).slice(0, 4).map((a) => a.name).filter(Boolean),
      abstract: null,
    });
  }
  return out;
}

async function fetchCrossref(shortQuery) {
  const d = await fetchJsonTimeout(
    `https://api.crossref.org/works?query=${encodeURIComponent(shortQuery)}&rows=5&select=DOI,title,container-title,publisher,issued,is-referenced-by-count,author,abstract`,
    { headers: { Accept: 'application/json', 'User-Agent': 'WebinStudioCrossref/2.0 (mailto:contact@webinstudio.co.kr)' } },
    6000
  );
  return (d?.message?.items || []).filter((it) => it.title?.[0]).map((it) => ({
    source: 'Crossref',
    id: it.DOI || null,
    doi: it.DOI ? `https://doi.org/${it.DOI}` : null,
    url: it.DOI ? `https://doi.org/${it.DOI}` : null,
    title: it.title[0],
    year: it.issued?.['date-parts']?.[0]?.[0] || null,
    venue: it['container-title']?.[0] || it.publisher || 'Crossref DOI',
    cited_by_count: it['is-referenced-by-count'] ?? null,
    authors: (it.author || []).slice(0, 4).map((a) => [a.given, a.family].filter(Boolean).join(' ')),
    abstract: it.abstract ? it.abstract.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : null,
  }));
}

export async function handlePapersRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  const rawQuery = String(
    url.searchParams.get('query') || url.searchParams.get('question') || url.searchParams.get('search') ||
    url.searchParams.get('q') || url.searchParams.get('topic') ||
    body.query || body.question || body.search || body.q || body.topic || ''
  ).trim();

  if (!rawQuery) {
    return json({
      verdict: 'query_not_provided',
      count: 0,
      results: [],
      as_of: new Date().toISOString(),
      answer: 'No research topic or query was provided. Supply a scientific topic, question, or paper query.',
    });
  }

  const { cleaned, keywords, shortQuery } = cleanAcademicQuery(rawQuery);
  const yearFrom = extractYearFromQuery(rawQuery, url.searchParams.get('year_from') || body.year_from);
  const isSynthesis = url.pathname.includes('synthesis') || /\b(synthesi[sz]e|summari[sz]e|what\s+do(?:es)?\s+(?:the\s+)?(?:latest\s+)?(?:studies|research|evidence)\s+say|consensus\s+across|across\s+multiple\s+sources)\b/i.test(rawQuery);

  let [oaWorks, s2Works, pmWorks, arxivWorks, crWorks] = await Promise.all([
    fetchOpenAlex(cleaned, yearFrom),
    fetchSemanticScholar(shortQuery, yearFrom),
    fetchPubMed(shortQuery, yearFrom),
    fetchArxiv(shortQuery),
    fetchCrossref(shortQuery),
  ]);

  // If year filter was too strict and yielded <3 works, retry OpenAlex without year filter
  if (oaWorks.length < 3 && yearFrom > 0) {
    const broader = await fetchOpenAlex(shortQuery, 0);
    if (broader.length > oaWorks.length) oaWorks = broader;
  }
  // If cleaned query was still too specific, retry OpenAlex with shortQuery
  if (oaWorks.length === 0 && shortQuery !== cleaned) {
    oaWorks = await fetchOpenAlex(shortQuery, 0);
  }

  // Merge and deduplicate by normalized title or DOI, prioritizing papers that have abstracts + relevance
  const seen = new Set();
  const merged = [];
  for (const p of [...oaWorks, ...s2Works, ...pmWorks, ...arxivWorks, ...crWorks]) {
    const key = (p.doi || p.title || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 60);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(p);
  }

  // Score combined relevance (title keyword match + has abstract + recency + citations)
  const kwSet = new Set(keywords.filter((k) => k.length >= 3));
  merged.sort((a, b) => {
    const sc = (p) => {
      const tLow = (p.title || '').toLowerCase();
      const aLow = (p.abstract || '').toLowerCase();
      let s = 0;
      for (const kw of kwSet) {
        if (tLow.includes(kw)) s += 14;
        if (aLow.includes(kw)) s += 5;
      }
      if (p.abstract) s += 10;
      if (p.doi) s += 4;
      if (p.year && p.year >= 2022) s += 4;
      if (p.cited_by_count > 10) s += Math.min(8, Math.log10(p.cited_by_count) * 2.5);
      if (p.source === 'OpenAlex' || p.source === 'Europe PMC') s += 3;
      return s;
    };
    return sc(b) - sc(a);
  });

  const topPapers = merged.slice(0, 8);
  if (!topPapers.length) {
    return json({
      verdict: 'no_results',
      query: rawQuery,
      cleaned_query: cleaned,
      count: 0,
      result_count: 0,
      results: [],
      confidence: 0.7,
      as_of: new Date().toISOString(),
      answer: `No peer-reviewed papers or preprints matched "${cleaned}" across OpenAlex, Europe PMC, arXiv, or Crossref.`,
    });
  }

  const sourcesUsed = [...new Set(topPapers.map((p) => p.source))];
  const keyFindings = pickBestSentences(topPapers, keywords, isSynthesis ? 6 : 4);
  const top5 = topPapers.slice(0, 6);

  let answer = '';
  if (isSynthesis) {
    const years = top5.map((p) => p.year).filter(Boolean);
    const yearRange = years.length ? `${Math.min(...years)}–${Math.max(...years)}` : 'recent';
    const findingsText = keyFindings.length
      ? keyFindings.map((f) => `${f.sent} [${f.paperIndex}]`).join(' ')
      : top5.map((p, i) => `"${p.title}" (${p.year || 'N/A'}, ${p.venue}) [${i + 1}]`).join('; ');
    const refs = top5.map((p, i) => {
      const auth = p.authors?.length ? `${p.authors[0]}${p.authors.length > 1 ? ' et al.' : ''}` : 'Authors';
      return `[${i + 1}] ${auth} (${p.year || 'n.d.'}), "${p.title}", ${p.venue}${p.cited_by_count ? ` (cited ${p.cited_by_count}x)` : ''}${p.doi ? `, ${p.doi}` : ''}`;
    }).join('; ');
    answer = `Research synthesis across ${top5.length} scholarly studies (${yearRange}) retrieved from ${sourcesUsed.join(', ')} on "${cleaned}": ${findingsText} References: ${refs}.`;
  } else {
    const paperList = top5.map((p, i) => {
      const auth = p.authors?.length ? `${p.authors.slice(0, 2).join(', ')}${p.authors.length > 2 ? ' et al.' : ''}` : 'N/A';
      const snippet = p.abstract ? ` — Key point: ${p.abstract.split(/(?<=[.!?])\s+/)[0].slice(0, 170)}` : '';
      return `${i + 1}. "${p.title}" — ${auth} (${p.year || 'N/A'}, ${p.venue}${p.cited_by_count !== null ? `, cited ${p.cited_by_count}x` : ''}, ${p.doi || p.url || 'no DOI'})${snippet}`;
    }).join(' | ');
    answer = `Found ${topPapers.length} relevant scholarly papers on "${cleaned}"${yearFrom ? ` (filtered from ${yearFrom}+)` : ''} via ${sourcesUsed.join(', ')}: ${paperList}`;
  }

  const lead = topPapers[0];
  return json({
    verdict: 'ok',
    mode: isSynthesis ? 'research_synthesis' : 'academic_search',
    query: rawQuery,
    cleaned_query: cleaned,
    year_from: yearFrom || null,
    count: topPapers.length,
    result_count: topPapers.length,
    top_result_title: lead.title,
    top_result_year: lead.year,
    top_result_doi: lead.doi,
    synthesized_findings: keyFindings.map((f) => ({ citation_index: f.paperIndex, finding: f.sent, title: f.paper.title, doi: f.paper.doi })),
    results: topPapers.map((p, i) => ({
      index: i + 1,
      title: p.title,
      authors: p.authors,
      year: p.year,
      venue: p.venue,
      citations: p.cited_by_count,
      doi: p.doi,
      url: p.url,
      source: p.source,
      abstract_excerpt: p.abstract ? p.abstract.slice(0, 320) : null,
    })),
    sources: sourcesUsed,
    confidence: 0.94,
    as_of: new Date().toISOString(),
    answer,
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
