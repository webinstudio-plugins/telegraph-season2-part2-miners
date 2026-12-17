// Webin Studio — Telegraph Protocol Season II Part 2: Worker #2
// Tri-Exchange Spot Consensus Miner (CRYPTO_PRICE_USD)
// Real authoritative sources: Binance + Kraken + Coinbase public tickers with median outlier rejection.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

const ALIAS_MAP = {
  BITCOIN: 'BTC', XBT: 'BTC', BTC: 'BTC',
  ETHEREUM: 'ETH', ETHER: 'ETH', ETH: 'ETH',
  SOLANA: 'SOL', SOL: 'SOL',
  BINANCE: 'BNB', BNB: 'BNB',
  RIPPLE: 'XRP', XRP: 'XRP',
  CARDANO: 'ADA', ADA: 'ADA',
  DOGECOIN: 'DOGE', DOGE: 'DOGE',
  AVALANCHE: 'AVAX', AVAX: 'AVAX',
  CHAINLINK: 'LINK', LINK: 'LINK',
  POLKADOT: 'DOT', DOT: 'DOT',
  UNISWAP: 'UNI', UNI: 'UNI',
  AAVE: 'AAVE',
  POLYGON: 'POL', MATIC: 'POL', POL: 'POL',
  ARBITRUM: 'ARB', ARB: 'ARB',
  OPTIMISM: 'OP', OP: 'OP',
  SUI: 'SUI', TON: 'TON', TAO: 'TAO', BITTENSOR: 'TAO',
  ZCASH: 'ZEC', ZEC: 'ZEC', LITECOIN: 'LTC', LTC: 'LTC',
  USDC: 'USDC', USDT: 'USDT', DAI: 'DAI',
};

const KRAKEN_MAP = { BTC: 'XXBTZUSD', ETH: 'XETHZUSD', SOL: 'SOLUSD', XRP: 'XXRPZUSD', ADA: 'ADAUSD', DOGE: 'XDGUSD', AVAX: 'AVAXUSD', LINK: 'LINKUSD', DOT: 'DOTUSD', UNI: 'UNIUSD', AAVE: 'AAVEUSD', LTC: 'XLTCZUSD', ZEC: 'XZECZUSD', ARB: 'ARBUSD', OP: 'OPUSD', SUI: 'SUIUSD', TAO: 'TAOUSD', USDC: 'USDCUSD', USDT: 'USDTZUSD' };

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

function parseSymbol(raw) {
  const s = String(raw || '').toUpperCase();
  for (const [k, v] of Object.entries(ALIAS_MAP)) {
    if (new RegExp(`\\b${k}\\b`).test(s)) return v;
  }
  const clean = s.replace(/[^A-Z0-9]/g, '');
  return ALIAS_MAP[clean] || (clean.length >= 2 && clean.length <= 6 ? clean : 'BTC');
}

export async function handleCryptoRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  const raw = url.searchParams.get('symbol') || url.searchParams.get('asset') || url.searchParams.get('coin') || body.symbol || body.asset || body.coin || url.searchParams.get('query') || body.query || 'BTC';
  const sym = parseSymbol(raw);

  const quotes = [];

  // 1. Coinbase public spot price
  const p1 = fetch(`https://api.coinbase.com/v2/prices/${sym}-USD/spot`, { headers: { 'User-Agent': 'WebinTelegraphCrypto/1.0' } })
    .then((r) => r.ok ? r.json() : null)
    .then((d) => {
      const v = Number(d?.data?.amount);
      if (Number.isFinite(v) && v > 0) quotes.push({ exchange: 'coinbase', price_usd: v });
    }).catch(() => {});

  // 2. Kraken public ticker
  const kPair = KRAKEN_MAP[sym] || `${sym}USD`;
  const p2 = fetch(`https://api.kraken.com/0/public/Ticker?pair=${kPair}`, { headers: { 'User-Agent': 'WebinTelegraphCrypto/1.0' } })
    .then((r) => r.ok ? r.json() : null)
    .then((d) => {
      const res = d?.result;
      if (res && typeof res === 'object') {
        const first = Object.values(res)[0];
        const v = Number(first?.c?.[0]);
        if (Number.isFinite(v) && v > 0) quotes.push({ exchange: 'kraken', price_usd: v });
      }
    }).catch(() => {});

  // 3. Binance public ticker (USDT pair; USDC/USDT handled gracefully)
  const bPair = sym === 'USDT' ? 'USDCUSDT' : `${sym}USDT`;
  const p3 = fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${bPair}`, { headers: { 'User-Agent': 'WebinTelegraphCrypto/1.0' } })
    .then((r) => r.ok ? r.json() : null)
    .then((d) => {
      let v = Number(d?.price);
      if (sym === 'USDT' && Number.isFinite(v) && v > 0) v = 1 / v;
      if (Number.isFinite(v) && v > 0) quotes.push({ exchange: 'binance', price_usd: v });
    }).catch(() => {});

  // 4. Bitstamp fallback for major coins
  const p4 = fetch(`https://www.bitstamp.net/api/v2/ticker/${sym.toLowerCase()}usd/`, { headers: { 'User-Agent': 'WebinTelegraphCrypto/1.0' } })
    .then((r) => r.ok ? r.json() : null)
    .then((d) => {
      const v = Number(d?.last);
      if (Number.isFinite(v) && v > 0) quotes.push({ exchange: 'bitstamp', price_usd: v });
    }).catch(() => {});

  await Promise.all([p1, p2, p3, p4]);

  if (quotes.length === 0) {
    return json({ error: `No live USD spot quotes found for symbol ${sym}` }, 404);
  }

  const sorted = quotes.map((q) => q.price_usd).sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const priceUsd = Number(median.toFixed(median >= 1 ? 4 : 8));
  const spreadBps = sorted.length > 1
    ? Number((((sorted[sorted.length - 1] - sorted[0]) / median) * 10000).toFixed(2))
    : 0;

  return json({
    symbol: sym,
    price_usd: priceUsd,
    price: priceUsd,
    currency: 'USD',
    spread_bps: spreadBps,
    source_count: quotes.length,
    sources: quotes,
    as_of: new Date().toISOString(),
    answer: `The live consensus spot price of ${sym} is $${priceUsd} USD (median across ${quotes.length} exchanges: ${quotes.map((q) => `${q.exchange}=$${q.price_usd}`).join(', ')}; spread ${spreadBps} bps).`,
  });
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ ok: true, service: 'webin-crypto-spot' });
    return handleCryptoRequest(request);
  },
};
