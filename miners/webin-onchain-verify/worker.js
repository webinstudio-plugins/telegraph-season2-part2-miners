// Webin Studio — Telegraph Protocol Season II Part 2: Worker #5
// Multi-Chain On-Chain Balance, Block-Pinned Metric & TX Verifier
// Intents: WALLET_BALANCE_CHECK_GENERAL, ONCHAIN_METRIC_VERIFY_GENERAL, ONCHAIN_TX_LOOKUP_GENERAL

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

const CHAINS = {
  ethereum: { name: 'Ethereum', symbol: 'ETH', rpc: 'https://ethereum-rpc.publicnode.com' },
  base: { name: 'Base', symbol: 'ETH', rpc: 'https://mainnet.base.org' },
  arbitrum: { name: 'Arbitrum', symbol: 'ETH', rpc: 'https://arb1.arbitrum.io/rpc' },
  polygon: { name: 'Polygon', symbol: 'POL', rpc: 'https://polygon-bor-rpc.publicnode.com' },
  optimism: { name: 'Optimism', symbol: 'ETH', rpc: 'https://mainnet.optimism.io' },
  bsc: { name: 'BNB Smart Chain', symbol: 'BNB', rpc: 'https://bsc-dataseed.bnbchain.org' },
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

function detectChain(s) {
  const l = String(s || '').toLowerCase();
  if (l.includes('polygon') || l.includes('matic')) return 'polygon';
  if (l.includes('arbitrum') || l.includes('arb')) return 'arbitrum';
  if (l.includes('optimism')) return 'optimism';
  if (l.includes('base')) return 'base';
  if (l.includes('bsc') || l.includes('bnb')) return 'bsc';
  return 'ethereum';
}

async function rpc(url, method, params) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  const d = await r.json();
  if (d.error) throw new Error(d.error.message || 'RPC error');
  return d.result;
}

function weiToEth(hex) {
  const wei = BigInt(hex);
  const whole = wei / 10n ** 18n;
  const frac = (wei % 10n ** 18n).toString().padStart(18, '0').slice(0, 8).replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : whole.toString();
}

export async function handleOnchainRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  const q = String(url.searchParams.get('query') || body.query || '');
  const chainKey = detectChain(url.searchParams.get('chain') || body.chain || q);
  const cfg = CHAINS[chainKey];

  const txHash = url.searchParams.get('tx_hash') || body.tx_hash || (q.match(/0x[a-fA-F0-9]{64}/) || [])[0];
  const address = url.searchParams.get('address') || body.address || (q.match(/0x[a-fA-F0-9]{40}/) || [])[0];
  const blockParam = url.searchParams.get('block') || body.block || (q.match(/block\s*#?\s*(\d+)/i) || [])[1];
  const blockTag = blockParam ? '0x' + BigInt(blockParam).toString(16) : 'latest';

  try {
    if (txHash || url.pathname.includes('tx')) {
      if (!txHash) return json({ error: 'Missing 32-byte transaction hash (0x...)' }, 400);
      const [tx, rcpt] = await Promise.all([
        rpc(cfg.rpc, 'eth_getTransactionByHash', [txHash]),
        rpc(cfg.rpc, 'eth_getTransactionReceipt', [txHash]),
      ]);
      if (!tx) return json({ error: `Transaction ${txHash} not found on ${cfg.name}` }, 404);
      const status = rcpt ? (rcpt.status === '0x1' ? 'success' : 'reverted') : 'pending';
      const gasUsed = rcpt ? Number(BigInt(rcpt.gasUsed)) : null;
      const effPriceGwei = rcpt?.effectiveGasPrice ? Number((Number(BigInt(rcpt.effectiveGasPrice)) / 1e9).toFixed(6)) : null;
      const blockNum = rcpt ? Number(BigInt(rcpt.blockNumber)) : null;
      const valNative = weiToEth(tx.value || '0x0');
      return json({
        chain: chainKey,
        tx_hash: txHash,
        status,
        block_number: blockNum,
        from: tx.from,
        to: tx.to,
        value_native: valNative,
        native_symbol: cfg.symbol,
        gas_used: gasUsed,
        effective_gas_price_gwei: effPriceGwei,
        log_count: rcpt?.logs?.length ?? 0,
        as_of: new Date().toISOString(),
        answer: `Transaction ${txHash} on ${cfg.name} is ${status} in block #${blockNum}. From ${tx.from} to ${tx.to}, value ${valNative} ${cfg.symbol}, gasUsed=${gasUsed}, effectiveGasPrice=${effPriceGwei} Gwei.`,
      });
    }

    if (!address) return json({ error: 'Missing EVM address (0x...)' }, 400);
    const [balHex, nonceHex, latestHex] = await Promise.all([
      rpc(cfg.rpc, 'eth_getBalance', [address, blockTag]),
      rpc(cfg.rpc, 'eth_getTransactionCount', [address, blockTag]),
      rpc(cfg.rpc, 'eth_blockNumber', []),
    ]);
    const balNative = weiToEth(balHex);
    const nonce = Number(BigInt(nonceHex));
    const resolvedBlock = blockParam ? Number(blockParam) : Number(BigInt(latestHex));

    return json({
      chain: chainKey,
      network: cfg.name,
      address,
      block_number: resolvedBlock,
      native_symbol: cfg.symbol,
      balance_wei: BigInt(balHex).toString(),
      balance_native: balNative,
      balance_num: Number(balNative),
      nonce,
      as_of: new Date().toISOString(),
      answer: `On ${cfg.name} at block #${resolvedBlock}, address ${address} holds ${balNative} ${cfg.symbol} (${BigInt(balHex).toString()} wei) with transaction nonce ${nonce}.`,
    });
  } catch (e) {
    return json({ error: `On-chain RPC verification failed on ${cfg.name}: ${e.message}` }, 502);
  }
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ ok: true, service: 'webin-onchain-verify' });
    return handleOnchainRequest(request);
  },
};
