// Webin Studio — Telegraph Protocol Season II Part 2: Worker #3
// Multi-Chain Live EIP-1559 Gas & Fee Oracle (GAS_PRICE_GENERAL)
// Directly queries authoritative public EVM JSON-RPC endpoints (eth_feeHistory + eth_gasPrice) across 7 chains.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

const CHAINS = {
  ethereum: { name: 'Ethereum', symbol: 'ETH', rpcs: ['https://ethereum-rpc.publicnode.com', 'https://eth.llamarpc.com'] },
  base: { name: 'Base', symbol: 'ETH', rpcs: ['https://mainnet.base.org', 'https://base-rpc.publicnode.com'] },
  arbitrum: { name: 'Arbitrum One', symbol: 'ETH', rpcs: ['https://arb1.arbitrum.io/rpc', 'https://arbitrum-one-rpc.publicnode.com'] },
  polygon: { name: 'Polygon PoS', symbol: 'POL', rpcs: ['https://polygon-bor-rpc.publicnode.com', 'https://polygon-rpc.com'] },
  optimism: { name: 'Optimism', symbol: 'ETH', rpcs: ['https://mainnet.optimism.io', 'https://optimism-rpc.publicnode.com'] },
  bsc: { name: 'BNB Smart Chain', symbol: 'BNB', rpcs: ['https://bsc-dataseed.bnbchain.org', 'https://bsc-rpc.publicnode.com'] },
  avalanche: { name: 'Avalanche C-Chain', symbol: 'AVAX', rpcs: ['https://api.avax.network/ext/bc/C/rpc'] },
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

function detectChain(raw) {
  const s = String(raw || '').toLowerCase();
  if (s.includes('polygon') || s.includes('matic') || s.includes('pol ')) return 'polygon';
  if (s.includes('arbitrum') || s.includes('arb')) return 'arbitrum';
  if (s.includes('optimism') || /\bop\b/.test(s)) return 'optimism';
  if (s.includes('base')) return 'base';
  if (s.includes('bsc') || s.includes('bnb') || s.includes('binance')) return 'bsc';
  if (s.includes('avax') || s.includes('avalanche')) return 'avalanche';
  return 'ethereum';
}

async function rpcCall(rpc, method, params = []) {
  const r = await fetch(rpc, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const d = await r.json();
  if (d.error) throw new Error(d.error.message || 'RPC error');
  return d.result;
}

export async function handleGasRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }
  const raw = url.searchParams.get('chain') || url.searchParams.get('network') || body.chain || body.network || url.searchParams.get('query') || body.query || 'ethereum';
  const key = detectChain(raw);
  const cfg = CHAINS[key];

  for (const rpc of cfg.rpcs) {
    try {
      const [gasHex, blockHex, feeHist] = await Promise.all([
        rpcCall(rpc, 'eth_gasPrice'),
        rpcCall(rpc, 'eth_blockNumber'),
        rpcCall(rpc, 'eth_feeHistory', ['0x4', 'latest', [25, 50, 75]]).catch(() => null),
      ]);
      const gasPriceGwei = Number(BigInt(gasHex)) / 1e9;
      const blockNumber = Number(BigInt(blockHex));
      let baseFeeGwei = null;
      let priorityLowGwei = null;
      let priorityMedGwei = null;
      let priorityHighGwei = null;
      if (feeHist?.baseFeePerGas?.length) {
        baseFeeGwei = Number(BigInt(feeHist.baseFeePerGas[feeHist.baseFeePerGas.length - 1])) / 1e9;
      }
      if (feeHist?.reward?.length) {
        const lastRew = feeHist.reward[feeHist.reward.length - 1];
        priorityLowGwei = Number(BigInt(lastRew[0])) / 1e9;
        priorityMedGwei = Number(BigInt(lastRew[1])) / 1e9;
        priorityHighGwei = Number(BigInt(lastRew[2])) / 1e9;
      }

      const fmt = (v) => (v === null ? null : Number(v.toFixed(6)));
      const est21kNative = Number(((gasPriceGwei * 21000) / 1e9).toFixed(8));

      return json({
        chain: key,
        network: cfg.name,
        native_token: cfg.symbol,
        block_number: blockNumber,
        gas_price_gwei: fmt(gasPriceGwei),
        base_fee_gwei: fmt(baseFeeGwei),
        priority_fee_gwei: { low: fmt(priorityLowGwei), standard: fmt(priorityMedGwei), fast: fmt(priorityHighGwei) },
        est_transfer_21k_native: est21kNative,
        rpc_source: rpc,
        as_of: new Date().toISOString(),
        answer: `Current ${cfg.name} gas price at block #${blockNumber} is ${fmt(gasPriceGwei)} Gwei` +
          (baseFeeGwei !== null ? ` (EIP-1559 base fee ${fmt(baseFeeGwei)} Gwei, standard priority tip ${fmt(priorityMedGwei)} Gwei)` : '') +
          `. Standard 21,000-gas transfer costs ~${est21kNative} ${cfg.symbol}.`,
      });
    } catch {}
  }
  return json({ error: `All RPC endpoints failed for ${cfg.name}` }, 502);
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ ok: true, service: 'webin-evm-gas' });
    return handleGasRequest(request);
  },
};
