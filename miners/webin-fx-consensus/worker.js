// Webin Studio — Telegraph Protocol Season II Part 2: 10 Distinct Live-Data Edge Miners
// Worker #1: Dual-Source ECB + OpenER FX Consensus Miner (FX_NOW_EUR, FX_NOW_CAD, FX_NOW_SEK)
// Real authoritative sources: European Central Bank (api.frankfurter.app) + open.er-api.com

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

function normalizeCurrency(raw, fallback = 'EUR') {
  const s = String(raw || '').toUpperCase().trim();
  const m = s.match(/\b(EUR|CAD|SEK|GBP|JPY|CHF|AUD|NZD|KRW|CNY|INR|BRL|MXN|SGD|HKD|USD)\b/);
  return m ? m[1] : fallback;
}

export async function handleFxRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  const fromCcy = normalizeCurrency(
    url.searchParams.get('from') || url.searchParams.get('base') || body.from || body.base || 'USD',
    'USD'
  );
  const toRaw = url.searchParams.get('to') || url.searchParams.get('quote') || url.searchParams.get('currency') || body.to || body.quote || body.currency || url.searchParams.get('query') || body.query || 'EUR';
  const toCcy = normalizeCurrency(toRaw, 'EUR');

  if (fromCcy === toCcy) {
    return json({
      base: fromCcy,
      quote: toCcy,
      rate: 1.0,
      rates: { [toCcy]: 1.0 },
      date: new Date().toISOString().slice(0, 10),
      sources: ['identity'],
      answer: `1 ${fromCcy} = 1.0000 ${toCcy}`,
    });
  }

  const results = [];
  let asOfDate = new Date().toISOString().slice(0, 10);

  // Source 1: ECB via Frankfurter API (free, no key)
  try {
    const r1 = await fetch(`https://api.frankfurter.app/latest?from=${fromCcy}&to=${toCcy}`, {
      headers: { 'User-Agent': 'WebinTelegraphFX/1.0' },
    });
    if (r1.ok) {
      const d1 = await r1.json();
      const val = Number(d1?.rates?.[toCcy]);
      if (Number.isFinite(val) && val > 0) {
        results.push({ source: 'frankfurter_ecb', rate: val, date: d1.date });
        if (d1.date) asOfDate = d1.date;
      }
    }
  } catch {}

  // Source 2: Open Exchange Rates (open.er-api.com, free, no key)
  try {
    const r2 = await fetch(`https://open.er-api.com/v6/latest/${fromCcy}`, {
      headers: { 'User-Agent': 'WebinTelegraphFX/1.0' },
    });
    if (r2.ok) {
      const d2 = await r2.json();
      const val = Number(d2?.rates?.[toCcy]);
      if (Number.isFinite(val) && val > 0) {
        results.push({ source: 'open_er_api', rate: val, updated: d2.time_last_update_utc });
      }
    }
  } catch {}

  if (results.length === 0) {
    return json({ error: `Unable to fetch FX rate for ${fromCcy}/${toCcy}` }, 502);
  }

  const ratesArr = results.map((r) => r.rate).sort((a, b) => a - b);
  const consensusRate = Number((ratesArr.reduce((a, b) => a + b, 0) / ratesArr.length).toFixed(6));
  const spreadBps = ratesArr.length > 1
    ? Number((((ratesArr[ratesArr.length - 1] - ratesArr[0]) / consensusRate) * 10000).toFixed(2))
    : 0;

  return json({
    base: fromCcy,
    quote: toCcy,
    rate: consensusRate,
    rates: { [toCcy]: consensusRate },
    date: asOfDate,
    as_of: new Date().toISOString(),
    spread_bps: spreadBps,
    sources: results,
    answer: `Current ${fromCcy}/${toCcy} consensus exchange rate is ${consensusRate} (1 ${fromCcy} = ${consensusRate} ${toCcy}, spread ${spreadBps} bps across ${results.length} authoritative feeds as of ${asOfDate}).`,
  });
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ ok: true, service: 'webin-fx-consensus' });
    return handleFxRequest(request);
  },
};
