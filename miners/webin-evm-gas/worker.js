// Webin Studio — Telegraph Protocol Season II Part 2: Worker #3 (Upgraded v2)
// Multi-Chain Live Gas & Fee Oracle (GAS_PRICE_GENERAL)
// Supports 17 EVM networks (EIP-1559 base fee + 5-block median priority tips + eth_gasPrice + avg tx cost) + Solana + Bitcoin!

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

const EVM_CHAINS = {
  ethereum: {
    id: 1, name: 'Ethereum', symbol: 'ETH',
    rpcs: ['https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org', 'https://1rpc.io/eth', 'https://eth.llamarpc.com'],
    lowMax: 2, medMax: 20, highMin: 40,
  },
  base: {
    id: 8453, name: 'Base', symbol: 'ETH',
    rpcs: ['https://base-rpc.publicnode.com', 'https://mainnet.base.org', 'https://base.drpc.org'],
    lowMax: 0.05, medMax: 0.5, highMin: 2,
  },
  arbitrum: {
    id: 42161, name: 'Arbitrum One', symbol: 'ETH',
    rpcs: ['https://arbitrum-one-rpc.publicnode.com', 'https://arb1.arbitrum.io/rpc', 'https://arbitrum.drpc.org'],
    lowMax: 0.05, medMax: 0.5, highMin: 2,
  },
  polygon: {
    id: 137, name: 'Polygon PoS', symbol: 'POL',
    rpcs: ['https://polygon-bor-rpc.publicnode.com', 'https://polygon.drpc.org', 'https://1rpc.io/matic', 'https://polygon-rpc.com'],
    lowMax: 40, medMax: 120, highMin: 200,
  },
  optimism: {
    id: 10, name: 'OP Mainnet (Optimism)', symbol: 'ETH',
    rpcs: ['https://optimism-rpc.publicnode.com', 'https://mainnet.optimism.io', 'https://optimism.drpc.org'],
    lowMax: 0.05, medMax: 0.5, highMin: 2,
  },
  bsc: {
    id: 56, name: 'BNB Smart Chain (BSC)', symbol: 'BNB',
    rpcs: ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.bnbchain.org', 'https://bsc.drpc.org'],
    lowMax: 1.5, medMax: 5, highMin: 10,
  },
  avalanche: {
    id: 43114, name: 'Avalanche C-Chain', symbol: 'AVAX',
    rpcs: ['https://avalanche-c-chain-rpc.publicnode.com', 'https://api.avax.network/ext/bc/C/rpc', 'https://avalanche.drpc.org'],
    lowMax: 25, medMax: 45, highMin: 80,
  },
  gnosis: {
    id: 100, name: 'Gnosis Chain', symbol: 'xDAI',
    rpcs: ['https://gnosis-rpc.publicnode.com', 'https://rpc.gnosischain.com', 'https://gnosis.drpc.org'],
    lowMax: 2, medMax: 10, highMin: 30,
  },
  linea: {
    id: 59144, name: 'Linea', symbol: 'ETH',
    rpcs: ['https://linea-rpc.publicnode.com', 'https://rpc.linea.build', 'https://linea.drpc.org'],
    lowMax: 0.1, medMax: 1, highMin: 5,
  },
  scroll: {
    id: 534352, name: 'Scroll', symbol: 'ETH',
    rpcs: ['https://scroll-rpc.publicnode.com', 'https://rpc.scroll.io', 'https://scroll.drpc.org'],
    lowMax: 0.1, medMax: 1, highMin: 5,
  },
  zksync: {
    id: 324, name: 'zkSync Era', symbol: 'ETH',
    rpcs: ['https://mainnet.era.zksync.io', 'https://zksync.drpc.org'],
    lowMax: 0.1, medMax: 1, highMin: 5,
  },
  fantom: {
    id: 250, name: 'Fantom Opera', symbol: 'FTM',
    rpcs: ['https://fantom-rpc.publicnode.com', 'https://rpc.ftm.tools'],
    lowMax: 20, medMax: 100, highMin: 300,
  },
  celo: {
    id: 42220, name: 'Celo', symbol: 'CELO',
    rpcs: ['https://forno.celo.org', 'https://celo.drpc.org'],
    lowMax: 10, medMax: 30, highMin: 80,
  },
  mantle: {
    id: 5000, name: 'Mantle', symbol: 'MNT',
    rpcs: ['https://mantle-rpc.publicnode.com', 'https://rpc.mantle.xyz'],
    lowMax: 0.05, medMax: 0.5, highMin: 2,
  },
  blast: {
    id: 81457, name: 'Blast', symbol: 'ETH',
    rpcs: ['https://blast-rpc.publicnode.com', 'https://rpc.blast.io'],
    lowMax: 0.05, medMax: 0.5, highMin: 2,
  },
  sonic: {
    id: 146, name: 'Sonic', symbol: 'S',
    rpcs: ['https://sonic-rpc.publicnode.com', 'https://rpc.soniclabs.com'],
    lowMax: 5, medMax: 30, highMin: 100,
  },
  sepolia: {
    id: 11155111, name: 'Ethereum Sepolia Testnet', symbol: 'SepoliaETH',
    rpcs: ['https://ethereum-sepolia-rpc.publicnode.com', 'https://sepolia.drpc.org'],
    lowMax: 5, medMax: 30, highMin: 100,
  },
};

const CHAIN_BY_ID = Object.fromEntries(Object.entries(EVM_CHAINS).map(([k, v]) => [String(v.id), k]));

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

function detectChain(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 'ethereum';
  if (CHAIN_BY_ID[s]) return CHAIN_BY_ID[s];
  const idMatch = s.match(/chain\s*id\s*[:#=]?\s*(\d+)/i);
  if (idMatch && CHAIN_BY_ID[idMatch[1]]) return CHAIN_BY_ID[idMatch[1]];

  if (/\bsolana\b|\bsol\b/.test(s)) return 'solana';
  if (/\bbitcoin\b|\bbtc\b|sat\/vb|satoshi/.test(s)) return 'bitcoin';
  if (/\bsepolia\b/.test(s)) return 'sepolia';
  if (/\bpolygon\b|\bmatic\b|\bpol\b/.test(s)) return 'polygon';
  if (/\barbitrum\b|\barb1?\b/.test(s)) return 'arbitrum';
  if (/\boptimism\b|\bop\s+mainnet\b|\bop\b/.test(s)) return 'optimism';
  if (/\bbase\b/.test(s)) return 'base';
  if (/\bbsc\b|\bbnb\b|\bbinance\b/.test(s)) return 'bsc';
  if (/\bavalanche\b|\bavax\b|\bc-chain\b/.test(s)) return 'avalanche';
  if (/\bgnosis\b|\bxdai\b/.test(s)) return 'gnosis';
  if (/\blinea\b/.test(s)) return 'linea';
  if (/\bscroll\b/.test(s)) return 'scroll';
  if (/\bzksync\b|\bzk\s*sync\b/.test(s)) return 'zksync';
  if (/\bfantom\b|\bftm\b/.test(s)) return 'fantom';
  if (/\bcelo\b/.test(s)) return 'celo';
  if (/\bmantle\b|\bmnt\b/.test(s)) return 'mantle';
  if (/\bblast\b/.test(s)) return 'blast';
  if (/\bsonic\b/.test(s)) return 'sonic';
  if (/\bethereum\b|\beth\b|\bmainnet\b/.test(s)) return 'ethereum';
  return 'ethereum';
}

function median(arr) {
  const nums = arr.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!nums.length) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
}

function fmtNum(v, decimals = 6) {
  if (v === null || v === undefined || !Number.isFinite(v)) return null;
  if (v >= 10) return Number(v.toFixed(3));
  if (v >= 1) return Number(v.toFixed(4));
  return Number(v.toFixed(decimals));
}

async function rpcCall(rpc, method, params = [], ms = 5000) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(rpc, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: ctrl.signal,
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const d = await r.json();
    if (d.error) throw new Error(d.error.message || 'RPC error');
    return d.result;
  } finally {
    clearTimeout(id);
  }
}

async function handleSolanaGas() {
  const rpcs = ['https://api.mainnet-beta.solana.com', 'https://solana-rpc.publicnode.com'];
  for (const rpc of rpcs) {
    try {
      const [slot, fees] = await Promise.all([
        rpcCall(rpc, 'getSlot', []),
        rpcCall(rpc, 'getRecentPrioritizationFees', [[]]),
      ]);
      const vals = (Array.isArray(fees) ? fees : []).map((f) => Number(f.prioritizationFee || 0)).filter((x) => Number.isFinite(x));
      const nonZero = vals.filter((x) => x > 0);
      const medMicro = median(vals) ?? 0;
      const p75Micro = vals.length ? vals.slice().sort((a, b) => a - b)[Math.floor(vals.length * 0.75)] : 0;
      const maxMicro = vals.length ? Math.max(...vals) : 0;
      const baseLamports = 5000;
      const baseSol = 0.000005;
      // Standard 200k CU tx with median priority fee
      const estTotalLamports = baseLamports + Math.round((medMicro * 200000) / 1e6);
      const estTotalSol = Number((estTotalLamports / 1e9).toFixed(9));

      return json({
        chain: 'solana',
        network: 'Solana Mainnet-Beta',
        native_token: 'SOL',
        slot,
        base_fee_lamports: baseLamports,
        base_fee_sol: baseSol,
        priority_fee_microlamports_per_cu: {
          median: medMicro,
          p75: p75Micro,
          max: maxMicro,
          nonzero_median: median(nonZero) ?? 0,
        },
        est_standard_tx_sol: estTotalSol,
        rpc_source: rpc,
        confidence: 0.95,
        as_of: new Date().toISOString(),
        answer: `Current Solana Mainnet-Beta transaction fees at slot #${slot}: base signature fee is ${baseLamports} lamports (${baseSol} SOL). Recent priority fees across ${vals.length} slots have a median of ${medMicro} micro-lamports/CU (75th percentile: ${p75Micro} micro-lamports/CU, max: ${maxMicro}). A standard 200,000-CU transaction costs approximately ${estTotalSol} SOL (${estTotalLamports} lamports).`,
      });
    } catch {}
  }
  return json({ error: 'All Solana RPC endpoints failed' }, 502);
}

async function handleBitcoinFees() {
  try {
    const r = await fetch('https://mempool.space/api/v1/fees/recommended', {
      headers: { Accept: 'application/json', 'User-Agent': 'WebinStudioTelegraphGas/2.0' },
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const d = await r.json();
    const stdVbytes = 140; // typical P2WPKH 1-in 2-out tx
    const fastSats = d.fastestFee * stdVbytes;
    const medSats = d.halfHourFee * stdVbytes;
    return json({
      chain: 'bitcoin',
      network: 'Bitcoin Mainnet',
      native_token: 'BTC',
      unit: 'sat/vB',
      fastest_fee_sat_vb: d.fastestFee,
      half_hour_fee_sat_vb: d.halfHourFee,
      hour_fee_sat_vb: d.hourFee,
      economy_fee_sat_vb: d.economyFee,
      minimum_fee_sat_vb: d.minimumFee,
      est_standard_tx_sats: { fast: fastSats, standard: medSats },
      source: 'https://mempool.space/api/v1/fees/recommended',
      confidence: 0.96,
      as_of: new Date().toISOString(),
      answer: `Current Bitcoin network fee rates (mempool.space): next-block (fast) is ${d.fastestFee} sat/vB, ~30-minute (standard) is ${d.halfHourFee} sat/vB, ~1-hour is ${d.hourFee} sat/vB, economy is ${d.economyFee} sat/vB, minimum relay is ${d.minimumFee} sat/vB. A standard 140 vB SegWit transfer costs ~${fastSats} sats (${(fastSats / 1e8).toFixed(8)} BTC) for next-block confirmation.`,
    });
  } catch (e) {
    return json({ error: `Bitcoin fee lookup failed: ${e.message}` }, 502);
  }
}

export async function handleGasRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  const raw = [
    url.searchParams.get('chain'),
    url.searchParams.get('network'),
    body.chain,
    body.network,
    url.searchParams.get('query'),
    body.query,
    url.searchParams.get('question'),
    body.question,
  ].filter(Boolean).join(' ');

  const key = detectChain(raw);
  if (key === 'solana') return handleSolanaGas();
  if (key === 'bitcoin') return handleBitcoinFees();

  const cfg = EVM_CHAINS[key];
  let lastErr = null;

  for (const rpc of cfg.rpcs) {
    try {
      const [gasHex, blockHex, maxPrioHex, feeHist] = await Promise.all([
        rpcCall(rpc, 'eth_gasPrice'),
        rpcCall(rpc, 'eth_blockNumber'),
        rpcCall(rpc, 'eth_maxPriorityFeePerGas').catch(() => null),
        rpcCall(rpc, 'eth_feeHistory', ['0x5', 'latest', [25, 50, 75]]).catch(() => null),
      ]);

      const gasPriceGwei = Number(BigInt(gasHex)) / 1e9;
      const blockNumber = Number(BigInt(blockHex));
      const rpcPrioGwei = maxPrioHex ? Number(BigInt(maxPrioHex)) / 1e9 : null;

      let baseFeeGwei = null;
      let nextBaseFeeGwei = null;
      let prioLow = null;
      let prioMed = null;
      let prioHigh = null;

      if (feeHist?.baseFeePerGas?.length >= 2) {
        const bfs = feeHist.baseFeePerGas;
        baseFeeGwei = Number(BigInt(bfs[bfs.length - 2])) / 1e9;
        nextBaseFeeGwei = Number(BigInt(bfs[bfs.length - 1])) / 1e9;
      } else if (feeHist?.baseFeePerGas?.length === 1) {
        baseFeeGwei = Number(BigInt(feeHist.baseFeePerGas[0])) / 1e9;
      }

      if (feeHist?.reward?.length) {
        prioLow = median(feeHist.reward.map((r) => Number(BigInt(r[0])) / 1e9));
        prioMed = median(feeHist.reward.map((r) => Number(BigInt(r[1])) / 1e9));
        prioHigh = median(feeHist.reward.map((r) => Number(BigInt(r[2])) / 1e9));
      }
      if (prioMed === null && rpcPrioGwei !== null) prioMed = rpcPrioGwei;

      // Effective standard gas price: prefer max(eth_gasPrice, baseFee + prioMed) or eth_gasPrice if legacy
      const standardTotal = (baseFeeGwei !== null && prioMed !== null)
        ? baseFeeGwei + prioMed
        : gasPriceGwei;
      const fastTotal = (baseFeeGwei !== null && prioHigh !== null)
        ? baseFeeGwei + prioHigh
        : gasPriceGwei * 1.15;
      const slowTotal = (baseFeeGwei !== null && prioLow !== null)
        ? baseFeeGwei + prioLow
        : gasPriceGwei;

      const effectiveGwei = gasPriceGwei > 0 ? gasPriceGwei : standardTotal;
      const level = effectiveGwei <= cfg.lowMax ? 'low'
        : effectiveGwei <= cfg.medMax ? 'moderate'
        : effectiveGwei >= cfg.highMin ? 'high' : 'elevated';

      const est21k = Number(((effectiveGwei * 21000) / 1e9).toFixed(8));
      const estErc20 = Number(((effectiveGwei * 65000) / 1e9).toFixed(8));
      const estSwap = Number(((effectiveGwei * 150000) / 1e9).toFixed(8));
      const nowIso = new Date().toISOString();

      const eipStr = baseFeeGwei !== null
        ? ` The latest block carries an EIP-1559 base fee of ${fmtNum(baseFeeGwei)} Gwei` +
          (nextBaseFeeGwei !== null ? ` (next-block base fee: ${fmtNum(nextBaseFeeGwei)} Gwei)` : '') +
          (prioMed !== null ? ` and a 5-block median priority tip of ${fmtNum(prioMed)} Gwei (slow: ${fmtNum(prioLow)} Gwei, fast: ${fmtNum(prioHigh)} Gwei; total standard ~${fmtNum(standardTotal)} Gwei, fast ~${fmtNum(fastTotal)} Gwei).` : '.')
        : '';

      return json({
        chain: key,
        chain_id: cfg.id,
        network: cfg.name,
        native_token: cfg.symbol,
        block_number: blockNumber,
        gas_price_gwei: fmtNum(effectiveGwei),
        base_fee_gwei: fmtNum(baseFeeGwei),
        next_base_fee_gwei: fmtNum(nextBaseFeeGwei),
        priority_fee_gwei: {
          low: fmtNum(prioLow),
          standard: fmtNum(prioMed),
          fast: fmtNum(prioHigh),
          rpc_suggested: fmtNum(rpcPrioGwei),
        },
        recommended_total_gwei: {
          slow: fmtNum(slowTotal),
          standard: fmtNum(standardTotal),
          fast: fmtNum(fastTotal),
        },
        fee_level: level,
        est_transfer_21k_native: est21k,
        est_erc20_65k_native: estErc20,
        est_dex_swap_150k_native: estSwap,
        rpc_source: rpc,
        confidence: 0.96,
        as_of: nowIso,
        answer: `As of ${nowIso.slice(0, 19)}Z, the current gas price on ${cfg.name} (chain ID ${cfg.id}, block #${blockNumber}) is ${fmtNum(effectiveGwei)} Gwei (${level} fee level).${eipStr} A standard 21,000-gas native transfer costs approximately ${est21k} ${cfg.symbol} (ERC-20 transfer ~${estErc20} ${cfg.symbol}, DEX swap ~${estSwap} ${cfg.symbol}). Source: ${rpc}.`,
      });
    } catch (e) {
      lastErr = e.message;
    }
  }
  return json({ error: `All RPC endpoints failed for ${cfg.name}: ${lastErr}` }, 502);
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ ok: true, service: 'webin-evm-gas' });
    return handleGasRequest(request);
  },
};
