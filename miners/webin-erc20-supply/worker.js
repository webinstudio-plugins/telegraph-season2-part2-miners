// Webin Studio — Telegraph Protocol Season II Part 2: Worker #4
// On-Chain ERC-20 Total Supply Verifier (TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL)
// Queries live ERC-20 totalSupply() + decimals() + symbol() directly from authoritative chain RPCs.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

const RPCS = {
  ethereum: 'https://ethereum-rpc.publicnode.com',
  base: 'https://mainnet.base.org',
  arbitrum: 'https://arb1.arbitrum.io/rpc',
  polygon: 'https://polygon-bor-rpc.publicnode.com',
  optimism: 'https://mainnet.optimism.io',
  bsc: 'https://bsc-dataseed.bnbchain.org',
};

const TOKENS = {
  USDC: {
    ethereum: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    base: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    arbitrum: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831',
    polygon: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359',
    optimism: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85',
  },
  USDT: {
    ethereum: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
    arbitrum: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9',
    polygon: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
    optimism: '0x94b008aA00579c1307B0EF2c499aD98a8ce58e58',
    bsc: '0x55d398326f99059fF775485246999027B3197955',
  },
  WETH: {
    ethereum: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
    base: '0x4200000000000000000000000000000000000006',
    arbitrum: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
  },
  DAI: { ethereum: '0x6B175474E89094C44Da98b954EedeAC495271d0F' },
  WBTC: { ethereum: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599' },
  LINK: { ethereum: '0x514910771AF9Ca656af840dff83E8264EcF986CA' },
  UNI: { ethereum: '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984' },
  AAVE: { ethereum: '0x7Fc66500c84A76Ad7e9c93437bFc5Ac33E2DDaE9' },
  USDE: { ethereum: '0x4c9EDD5852cd905f086C759E8383e09bff1E68B3' },
  PYUSD: { ethereum: '0x6c3ea9036406852006290770BEdFcAbA0e23A0e8' },
  EURC: { ethereum: '0x1aBaEA1f7C830bD89Acc67eC4af516284b1bC33c', base: '0x60a3E35Cc302bFA44Cb288Bc5a4F316Fdb1adb42' },
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

async function ethCall(rpc, to, data) {
  const r = await fetch(rpc, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to, data }, 'latest'] }),
  });
  const d = await r.json();
  if (d.error || !d.result || d.result === '0x') throw new Error(d.error?.message || 'empty call');
  return d.result;
}

function decodeString(hex) {
  const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
  if (clean.length === 64) {
    const bytes = clean.match(/.{2}/g).map((b) => parseInt(b, 16)).filter((b) => b !== 0);
    return String.fromCharCode(...bytes).trim();
  }
  if (clean.length >= 128) {
    const len = parseInt(clean.slice(64, 128), 16);
    const strHex = clean.slice(128, 128 + len * 2);
    const bytes = (strHex.match(/.{2}/g) || []).map((b) => parseInt(b, 16));
    return String.fromCharCode(...bytes).trim();
  }
  return '';
}

function formatUnits(rawBigInt, decimals) {
  const scale = 10n ** BigInt(decimals);
  const whole = rawBigInt / scale;
  const frac = (rawBigInt % scale).toString().padStart(decimals, '0').slice(0, 6).replace(/0+$/, '');
  return frac ? `${whole.toString()}.${frac}` : whole.toString();
}

export async function handleSupplyRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  const q = String(url.searchParams.get('query') || body.query || '').trim();
  const explicitAddr = url.searchParams.get('address') || url.searchParams.get('contract') || body.address || body.contract || (q.match(/0x[a-fA-F0-9]{40}/) || [])[0];
  const chainRaw = String(url.searchParams.get('chain') || body.chain || q || 'ethereum').toLowerCase();
  const allChains = /\ball\s+chains\b|\bmulti[- ]?chain\b|\btotal\s+across\b/i.test(q) || url.searchParams.get('scope') === 'all';

  let chain = 'ethereum';
  for (const c of Object.keys(RPCS)) {
    if (chainRaw.includes(c)) { chain = c; break; }
  }

  const tokenRaw = String(url.searchParams.get('token') || url.searchParams.get('symbol') || body.token || body.symbol || q).toUpperCase();
  let matchedSym = null;
  for (const sym of Object.keys(TOKENS)) {
    if (new RegExp(`\\b${sym}\\b`).test(tokenRaw)) { matchedSym = sym; break; }
  }

  async function queryOne(ch, addr) {
    const rpc = RPCS[ch];
    const [supHex, decHex, symHex] = await Promise.all([
      ethCall(rpc, addr, '0x18160ddd'), // totalSupply()
      ethCall(rpc, addr, '0x313ce567'), // decimals()
      ethCall(rpc, addr, '0x95d89b41').catch(() => '0x'), // symbol()
    ]);
    const rawSupply = BigInt(supHex);
    const decimals = Number(BigInt(decHex));
    const symbol = symHex !== '0x' ? decodeString(symHex) : (matchedSym || 'ERC20');
    return {
      chain: ch,
      contract: addr,
      symbol,
      decimals,
      raw_total_supply: rawSupply.toString(),
      total_supply: formatUnits(rawSupply, decimals),
      total_supply_num: Number(formatUnits(rawSupply, decimals)),
    };
  }

  try {
    if (explicitAddr) {
      const res = await queryOne(chain, explicitAddr);
      return json({
        scope: 'single_chain',
        ...res,
        as_of: new Date().toISOString(),
        answer: `On ${res.chain}, token ${res.symbol} (${res.contract}) has an exact on-chain totalSupply of ${res.total_supply} ${res.symbol} (${res.raw_total_supply} base units, decimals=${res.decimals}).`,
      });
    }

    const sym = matchedSym || 'USDC';
    const map = TOKENS[sym];
    if (allChains) {
      const entries = await Promise.all(Object.entries(map).map(([ch, addr]) => queryOne(ch, addr).catch(() => null)));
      const valid = entries.filter(Boolean);
      const sumNum = valid.reduce((a, b) => a + b.total_supply_num, 0);
      return json({
        scope: 'multi_chain_evm',
        symbol: sym,
        chains_queried: valid.map((v) => v.chain),
        combined_evm_supply: Number(sumNum.toFixed(2)),
        per_chain: valid,
        as_of: new Date().toISOString(),
        answer: `Across ${valid.length} major EVM chains (${valid.map((v) => `${v.chain}: ${v.total_supply}`).join(', ')}), ${sym} combined on-chain EVM supply is ${sumNum.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${sym} (non-EVM chains excluded unless specified).`,
      });
    }

    const targetChain = map[chain] ? chain : Object.keys(map)[0];
    const res = await queryOne(targetChain, map[targetChain]);
    return json({
      scope: 'single_chain',
      ...res,
      as_of: new Date().toISOString(),
      answer: `On ${res.chain}, ${res.symbol} (${res.contract}) has an exact live on-chain total supply of ${res.total_supply} ${res.symbol} (${res.raw_total_supply} base units, decimals=${res.decimals}).`,
    });
  } catch (e) {
    return json({ error: `On-chain ERC-20 totalSupply lookup failed: ${e.message}` }, 502);
  }
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ ok: true, service: 'webin-erc20-supply' });
    return handleSupplyRequest(request);
  },
};
