// Webin Studio — Telegraph Protocol Season II Part 2: Worker #6
// DeFiLlama Live TVL & Chain Liquidity Oracle (TVL_LOOKUP_GENERAL)
// Authoritative public source: api.llama.fi (zero key, real-time TVL across all DeFi protocols & chains).

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

function slugifyProtocol(raw) {
  const s = String(raw || '').toLowerCase();
  const known = [
    ['aave', 'aave'], ['uniswap', 'uniswap'], ['lido', 'lido'], ['eigenlayer', 'eigenlayer'],
    ['maker', 'sky'], ['sky', 'sky'], ['curve', 'curve-dex'], ['compound', 'compound-finance'],
    ['pancakeswap', 'pancakeswap'], ['aerodrome', 'aerodrome'], ['pendle', 'pendle'],
    ['ethena', 'ethena'], ['morpho', 'morpho'], ['spark', 'spark'], ['gmx', 'gmx'],
    ['jupiter', 'jupiter'], ['raydium', 'raydium'], ['jito', 'jito'], ['kamino', 'kamino'],
    ['venus', 'venus'], ['hyperliquid', 'hyperliquid'],
  ];
  for (const [k, v] of known) {
    if (s.includes(k)) return v;
  }
  const clean = s.replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return clean || 'aave';
}

export async function handleTvlRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  const raw = url.searchParams.get('protocol') || url.searchParams.get('chain') || body.protocol || body.chain || url.searchParams.get('query') || body.query || 'aave';
  const slug = slugifyProtocol(raw);

  try {
    const r = await fetch(`https://api.llama.fi/protocol/${encodeURIComponent(slug)}`, {
      headers: { 'User-Agent': 'WebinTelegraphTVL/1.0' },
    });
    if (r.ok) {
      const d = await r.json();
      const chainTvls = d.currentChainTvls || {};
      const cleanChains = Object.entries(chainTvls)
        .filter(([k, v]) => typeof v === 'number' && !k.includes('-') && !['staking', 'borrowed', 'pool2', 'vesting'].includes(k.toLowerCase()))
        .sort((a, b) => b[1] - a[1]);
      const totalTvlUsd = cleanChains.reduce((acc, [, v]) => acc + v, 0);
      const topChains = cleanChains.slice(0, 6).map(([c, v]) => ({ chain: c, tvl_usd: Number(v.toFixed(2)) }));

      return json({
        protocol: d.name || slug,
        slug,
        category: d.category || null,
        tvl_usd: Number(totalTvlUsd.toFixed(2)),
        top_chains: topChains,
        source: `https://api.llama.fi/protocol/${slug}`,
        as_of: new Date().toISOString(),
        answer: `${d.name || slug} (${d.category || 'DeFi'}) has a live Total Value Locked (TVL) of $${totalTvlUsd.toLocaleString('en-US', { maximumFractionDigits: 0 })} USD across ${cleanChains.length} chains (top chains: ${topChains.slice(0, 4).map((c) => `${c.chain}=$${Math.round(c.tvl_usd).toLocaleString('en-US')}`).join(', ')}).`,
      });
    }

    // Chain-level fallback
    const rc = await fetch('https://api.llama.fi/v2/chains', { headers: { 'User-Agent': 'WebinTelegraphTVL/1.0' } });
    if (rc.ok) {
      const chains = await rc.json();
      const hit = chains.find((c) => c.name.toLowerCase().includes(slug) || slug.includes(c.name.toLowerCase()));
      if (hit) {
        return json({
          chain: hit.name,
          tvl_usd: Number(hit.tvl.toFixed(2)),
          token_symbol: hit.tokenSymbol,
          source: 'https://api.llama.fi/v2/chains',
          as_of: new Date().toISOString(),
          answer: `Chain ${hit.name} has a live DeFi TVL of $${hit.tvl.toLocaleString('en-US', { maximumFractionDigits: 0 })} USD (source: DeFiLlama).`,
        });
      }
    }
    return json({ error: `Protocol or chain '${raw}' not found on DeFiLlama` }, 404);
  } catch (e) {
    return json({ error: `DeFiLlama TVL lookup failed: ${e.message}` }, 502);
  }
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ ok: true, service: 'webin-defillama-tvl' });
    return handleTvlRequest(request);
  },
};
