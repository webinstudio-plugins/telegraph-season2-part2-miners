// Webin Studio — Telegraph Protocol Season II Part 2: Worker #5 (Upgraded v2)
// Multi-Chain On-Chain TX Lookup (12 EVM chains parallel auto-probe + Bitcoin + Solana),
// Wallet Balance (Native + ERC-20 + ENS + BTC + SOL), & Pinned-Block On-Chain Metric Verifier.
// Intents: WALLET_BALANCE_CHECK_GENERAL, ONCHAIN_METRIC_VERIFY_GENERAL, ONCHAIN_TX_LOOKUP_GENERAL

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

const CHAINS = {
  ethereum: { id: 1, name: 'Ethereum', symbol: 'ETH', rpcs: ['https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org', 'https://1rpc.io/eth'] },
  base: { id: 8453, name: 'Base', symbol: 'ETH', rpcs: ['https://base-rpc.publicnode.com', 'https://mainnet.base.org', 'https://base.drpc.org'] },
  arbitrum: { id: 42161, name: 'Arbitrum One', symbol: 'ETH', rpcs: ['https://arbitrum-one-rpc.publicnode.com', 'https://arb1.arbitrum.io/rpc', 'https://arbitrum.drpc.org'] },
  optimism: { id: 10, name: 'OP Mainnet', symbol: 'ETH', rpcs: ['https://optimism-rpc.publicnode.com', 'https://mainnet.optimism.io', 'https://optimism.drpc.org'] },
  polygon: { id: 137, name: 'Polygon PoS', symbol: 'POL', rpcs: ['https://polygon-bor-rpc.publicnode.com', 'https://polygon.drpc.org', 'https://1rpc.io/matic'] },
  bsc: { id: 56, name: 'BNB Smart Chain', symbol: 'BNB', rpcs: ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.bnbchain.org'] },
  avalanche: { id: 43114, name: 'Avalanche C-Chain', symbol: 'AVAX', rpcs: ['https://avalanche-c-chain-rpc.publicnode.com', 'https://api.avax.network/ext/bc/C/rpc'] },
  gnosis: { id: 100, name: 'Gnosis Chain', symbol: 'xDAI', rpcs: ['https://gnosis-rpc.publicnode.com', 'https://rpc.gnosischain.com'] },
  linea: { id: 59144, name: 'Linea', symbol: 'ETH', rpcs: ['https://linea-rpc.publicnode.com', 'https://rpc.linea.build'] },
  scroll: { id: 534352, name: 'Scroll', symbol: 'ETH', rpcs: ['https://scroll-rpc.publicnode.com', 'https://rpc.scroll.io'] },
  zksync: { id: 324, name: 'zkSync Era', symbol: 'ETH', rpcs: ['https://mainnet.era.zksync.io', 'https://zksync.drpc.org'] },
  sepolia: { id: 11155111, name: 'Ethereum Sepolia', symbol: 'SepoliaETH', rpcs: ['https://ethereum-sepolia-rpc.publicnode.com', 'https://sepolia.drpc.org'] },
};

const ERC20_TOKENS = {
  ethereum: {
    USDC: { addr: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', dec: 6 },
    USDT: { addr: '0xdAC17F958D2ee523a2206206994597C13D831ec7', dec: 6 },
    DAI: { addr: '0x6B175474E89094C44Da98b954EedeAC495271d0F', dec: 18 },
    WETH: { addr: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', dec: 18 },
    WBTC: { addr: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599', dec: 8 },
    LINK: { addr: '0x514910771AF9Ca656af840dff83E8264EcF986CA', dec: 18 },
    UNI: { addr: '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984', dec: 18 },
    AAVE: { addr: '0x7Fc66500c84A76Ad7e9c93437bFc5Ac33E2DDaE9', dec: 18 },
    STETH: { addr: '0xae7ab96520DE3A18E5e111B5EaAb095312D7fE84', dec: 18 },
    WSTETH: { addr: '0x7f39C581F595B53c5cb19bD0b3f8dA6c935E2Ca0', dec: 18 },
    CBBTC: { addr: '0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf', dec: 8 },
  },
  base: {
    USDC: { addr: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', dec: 6 },
    USDBC: { addr: '0xd9aAEc86B65D86f6A7B5B1b0c42FFA531710b6CA', dec: 6 },
    WETH: { addr: '0x4200000000000000000000000000000000000006', dec: 18 },
    DAI: { addr: '0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb', dec: 18 },
    CBBTC: { addr: '0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf', dec: 8 },
  },
  arbitrum: {
    USDC: { addr: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831', dec: 6 },
    USDT: { addr: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9', dec: 6 },
    WETH: { addr: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1', dec: 18 },
    ARB: { addr: '0x912CE59144191C1204E64559FE8253a0e49E6548', dec: 18 },
    DAI: { addr: '0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1', dec: 18 },
    WBTC: { addr: '0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f', dec: 8 },
  },
  optimism: {
    USDC: { addr: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85', dec: 6 },
    USDT: { addr: '0x94b008aA00579c1307B0EF2c499aD98a8ce58e58', dec: 6 },
    WETH: { addr: '0x4200000000000000000000000000000000000006', dec: 18 },
    OP: { addr: '0x4200000000000000000000000000000000000042', dec: 18 },
    DAI: { addr: '0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1', dec: 18 },
  },
  polygon: {
    USDC: { addr: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', dec: 6 },
    USDT: { addr: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F', dec: 6 },
    WETH: { addr: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619', dec: 18 },
    DAI: { addr: '0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063', dec: 18 },
    WMATIC: { addr: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270', dec: 18 },
  },
  bsc: {
    USDC: { addr: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d', dec: 18 },
    USDT: { addr: '0x55d398326f99059fF775485246999027B3197955', dec: 18 },
    WBNB: { addr: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c', dec: 18 },
  },
  avalanche: {
    USDC: { addr: '0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E', dec: 6 },
    USDT: { addr: '0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7', dec: 6 },
  },
};

const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

function detectExplicitChain(raw) {
  const s = String(raw || '').toLowerCase();
  if (!s) return null;
  if (/\bsepolia\b/.test(s)) return 'sepolia';
  if (/\bpolygon\b|\bmatic\b/.test(s)) return 'polygon';
  if (/\barbitrum\b|\barb1?\b/.test(s)) return 'arbitrum';
  if (/\boptimism\b|\bop\s+mainnet\b|\bop\b/.test(s)) return 'optimism';
  if (/\bbase\b/.test(s)) return 'base';
  if (/\bbsc\b|\bbnb\b|\bbinance\b/.test(s)) return 'bsc';
  if (/\bavalanche\b|\bavax\b/.test(s)) return 'avalanche';
  if (/\bgnosis\b|\bxdai\b/.test(s)) return 'gnosis';
  if (/\blinea\b/.test(s)) return 'linea';
  if (/\bscroll\b/.test(s)) return 'scroll';
  if (/\bzksync\b|\bzk\s*sync\b/.test(s)) return 'zksync';
  if (/\bbitcoin\b|\bbtc\b/.test(s)) return 'bitcoin';
  if (/\bsolana\b|\bsol\b/.test(s)) return 'solana';
  if (/\bethereum\b|\beth\b|\bmainnet\b/.test(s)) return 'ethereum';
  return null;
}

async function rpcSingle(url, method, params = [], ms = 4500) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, {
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

async function rpcChain(chainKey, method, params = []) {
  const cfg = CHAINS[chainKey];
  let lastErr;
  for (const url of cfg.rpcs) {
    try {
      return await rpcSingle(url, method, params);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error(`RPC failed on ${chainKey}`);
}

function formatUnits(rawBigInt, decimals, maxFrac = 8) {
  const neg = rawBigInt < 0n;
  const val = neg ? -rawBigInt : rawBigInt;
  const base = 10n ** BigInt(decimals);
  const whole = val / base;
  const frac = (val % base).toString().padStart(decimals, '0').slice(0, maxFrac).replace(/0+$/, '');
  return `${neg ? '-' : ''}${whole}${frac ? '.' + frac : ''}`;
}

function weiToEth(hex) {
  if (!hex || hex === '0x') return '0';
  return formatUnits(BigInt(hex), 18, 8);
}

async function resolveEns(ensName) {
  const enc = encodeURIComponent(ensName.toLowerCase());
  const urls = [
    `https://api.ensideas.com/ens/resolve/${enc}`,
    `https://ensdata.net/${enc}`,
  ];
  for (const u of urls) {
    try {
      const ctrl = new AbortController();
      const id = setTimeout(() => ctrl.abort(), 4000);
      const r = await fetch(u, { headers: { Accept: 'application/json', 'User-Agent': 'WebinStudioOnchain/2.0' }, signal: ctrl.signal });
      clearTimeout(id);
      if (r.ok) {
        const d = await r.json();
        if (d?.address && /^0x[a-fA-F0-9]{40}$/.test(d.address)) return d.address;
      }
    } catch {}
  }
  return null;
}

function decodeAbiString(hex) {
  if (!hex || hex.length < 66) return null;
  try {
    const clean = hex.slice(2);
    // bytes32 short string
    if (clean.length === 64) {
      let s = '';
      for (let i = 0; i < 64; i += 2) {
        const b = parseInt(clean.slice(i, i + 2), 16);
        if (b >= 32 && b <= 126) s += String.fromCharCode(b);
      }
      return s.trim() || null;
    }
    const len = parseInt(clean.slice(64, 128), 16);
    if (!Number.isFinite(len) || len <= 0 || len > 64) return null;
    const strHex = clean.slice(128, 128 + len * 2);
    let s = '';
    for (let i = 0; i < strHex.length; i += 2) {
      const b = parseInt(strHex.slice(i, i + 2), 16);
      if (b >= 32 && b <= 126) s += String.fromCharCode(b);
    }
    return s.trim() || null;
  } catch {
    return null;
  }
}

function findKnownTokenByAddr(chainKey, addr) {
  const map = ERC20_TOKENS[chainKey] || {};
  const low = addr.toLowerCase();
  for (const [sym, info] of Object.entries(map)) {
    if (info.addr.toLowerCase() === low) return { symbol: sym, ...info };
  }
  return null;
}

async function handleBitcoinTx(txid) {
  try {
    const [txR, tipR] = await Promise.all([
      fetch(`https://mempool.space/api/tx/${txid}`, { headers: { 'User-Agent': 'WebinStudioOnchain/2.0' } }),
      fetch('https://mempool.space/api/blocks/tip/height', { headers: { 'User-Agent': 'WebinStudioOnchain/2.0' } }),
    ]);
    if (!txR.ok) {
      return json({
        verdict: 'not_found',
        chain: 'bitcoin',
        tx_hash: txid,
        found: false,
        as_of: new Date().toISOString(),
        answer: `Bitcoin transaction ${txid} was not found on mempool.space mainnet.`,
      });
    }
    const tx = await txR.json();
    const tipHeight = tipR.ok ? Number(await tipR.text()) : null;
    const confirmed = Boolean(tx.status?.confirmed);
    const blockHeight = tx.status?.block_height ?? null;
    const confirmations = (confirmed && tipHeight && blockHeight) ? (tipHeight - blockHeight + 1) : 0;
    const blockTime = tx.status?.block_time ? new Date(tx.status.block_time * 1000).toISOString() : null;
    const totalOutSats = (tx.vout || []).reduce((acc, o) => acc + Number(o.value || 0), 0);
    const feeSats = Number(tx.fee || 0);
    const totalOutBtc = (totalOutSats / 1e8).toFixed(8);
    const feeBtc = (feeSats / 1e8).toFixed(8);

    return json({
      verdict: confirmed ? 'confirmed' : 'pending',
      found: true,
      chain: 'bitcoin',
      network: 'Bitcoin Mainnet',
      tx_hash: txid,
      status: confirmed ? 'success' : 'pending',
      confirmed,
      block_number: blockHeight,
      confirmations,
      timestamp: blockTime,
      inputs_count: (tx.vin || []).length,
      outputs_count: (tx.vout || []).length,
      total_output_btc: Number(totalOutBtc),
      fee_sats: feeSats,
      fee_btc: Number(feeBtc),
      size_bytes: tx.size,
      weight: tx.weight,
      source: `https://mempool.space/tx/${txid}`,
      confidence: 0.97,
      as_of: new Date().toISOString(),
      answer: `Bitcoin transaction ${txid} is ${confirmed ? `confirmed in block #${blockHeight} (${confirmations} confirmations, timestamp ${blockTime})` : 'unconfirmed in mempool'}. It has ${(tx.vin || []).length} input(s) and ${(tx.vout || []).length} output(s) totaling ${totalOutBtc} BTC, with a fee of ${feeSats} sats (${feeBtc} BTC).`,
    });
  } catch (e) {
    return json({ error: `Bitcoin tx lookup failed: ${e.message}` }, 502);
  }
}

async function probeEvmTx(txHash, explicitChain) {
  const chainOrder = explicitChain && CHAINS[explicitChain]
    ? [explicitChain, ...Object.keys(CHAINS).filter((c) => c !== explicitChain)]
    : Object.keys(CHAINS);

  // If explicit chain is given, try it first; if not found, probe all remaining chains in parallel!
  if (explicitChain && CHAINS[explicitChain]) {
    try {
      const tx = await rpcChain(explicitChain, 'eth_getTransactionByHash', [txHash]);
      if (tx) return { chainKey: explicitChain, tx };
    } catch {}
  }

  const toProbe = explicitChain ? chainOrder.slice(1) : chainOrder;
  const results = await Promise.allSettled(
    toProbe.map(async (ck) => {
      const tx = await rpcChain(ck, 'eth_getTransactionByHash', [txHash]);
      if (!tx) throw new Error('not found');
      return { chainKey: ck, tx };
    })
  );
  for (const r of results) {
    if (r.status === 'fulfilled' && r.value?.tx) return r.value;
  }
  return null;
}

async function handleTxLookup(txHash, explicitChain) {
  if (!txHash.startsWith('0x') && /^[a-fA-F0-9]{64}$/.test(txHash)) {
    return handleBitcoinTx(txHash);
  }

  const found = await probeEvmTx(txHash, explicitChain);
  if (!found) {
    return json({
      verdict: 'not_found',
      found: false,
      tx_hash: txHash,
      hash: txHash,
      chains_checked: Object.keys(CHAINS),
      confidence: 0.92,
      as_of: new Date().toISOString(),
      answer: `Transaction ${txHash} was not found on any of the 12 probed EVM chains (${Object.values(CHAINS).map((c) => c.name).join(', ')}). It may be invalid, dropped, or on an unsupported network.`,
    });
  }

  const { chainKey, tx } = found;
  const cfg = CHAINS[chainKey];
  const [rcpt, latestHex] = await Promise.all([
    rpcChain(chainKey, 'eth_getTransactionReceipt', [txHash]).catch(() => null),
    rpcChain(chainKey, 'eth_blockNumber', []).catch(() => null),
  ]);

  let blockTimestamp = null;
  const blockHex = rcpt?.blockNumber || tx.blockNumber || null;
  if (blockHex) {
    const blk = await rpcChain(chainKey, 'eth_getBlockByNumber', [blockHex, false]).catch(() => null);
    if (blk?.timestamp) blockTimestamp = new Date(Number(BigInt(blk.timestamp)) * 1000).toISOString();
  }

  const status = rcpt ? (rcpt.status === '0x1' ? 'success' : 'reverted') : 'pending';
  const blockNum = blockHex ? Number(BigInt(blockHex)) : null;
  const latestNum = latestHex ? Number(BigInt(latestHex)) : null;
  const confirmations = (blockNum !== null && latestNum !== null && latestNum >= blockNum) ? (latestNum - blockNum + 1) : 0;
  const gasUsed = rcpt?.gasUsed ? Number(BigInt(rcpt.gasUsed)) : null;
  const effGasPriceWei = rcpt?.effectiveGasPrice ? BigInt(rcpt.effectiveGasPrice) : (tx.gasPrice ? BigInt(tx.gasPrice) : null);
  const effPriceGwei = effGasPriceWei !== null ? Number((Number(effGasPriceWei) / 1e9).toFixed(6)) : null;
  const feeNative = (gasUsed !== null && effGasPriceWei !== null) ? formatUnits(BigInt(gasUsed) * effGasPriceWei, 18, 9) : null;
  const valNative = weiToEth(tx.value || '0x0');

  // Decode ERC-20 Transfer logs
  const tokenTransfers = [];
  for (const log of (rcpt?.logs || [])) {
    if (log.topics?.[0]?.toLowerCase() === TRANSFER_TOPIC && log.topics.length >= 3 && log.data && log.data !== '0x') {
      const fromAddr = '0x' + log.topics[1].slice(-40);
      const toAddr = '0x' + log.topics[2].slice(-40);
      const known = findKnownTokenByAddr(chainKey, log.address);
      const rawAmt = BigInt(log.data);
      tokenTransfers.push({
        token_contract: log.address,
        symbol: known?.symbol || 'ERC20',
        from: fromAddr,
        to: toAddr,
        amount: known ? formatUnits(rawAmt, known.dec, 6) : rawAmt.toString(),
        raw_amount: rawAmt.toString(),
      });
      if (tokenTransfers.length >= 6) break;
    }
  }

  const transferNote = tokenTransfers.length > 0
    ? ` Decoded ERC-20 transfers (${tokenTransfers.length}): ${tokenTransfers.slice(0, 3).map((t) => `${t.amount} ${t.symbol} (${t.from.slice(0, 8)}...->${t.to.slice(0, 8)}...)`).join('; ')}.`
    : '';

  return json({
    verdict: status,
    found: true,
    chain: chainKey,
    chain_id: cfg.id,
    network: cfg.name,
    hash: txHash,
    tx_hash: txHash,
    status,
    block_number: blockNum,
    confirmations,
    timestamp: blockTimestamp,
    from: tx.from,
    to: tx.to,
    value: Number(valNative),
    value_native: valNative,
    value_wei: BigInt(tx.value || '0x0').toString(),
    symbol: cfg.symbol,
    native_symbol: cfg.symbol,
    gas_used: gasUsed,
    effective_gas_price_gwei: effPriceGwei,
    fee_native: feeNative ? Number(feeNative) : null,
    log_count: rcpt?.logs?.length ?? 0,
    token_transfers: tokenTransfers,
    confidence: 0.97,
    as_of: new Date().toISOString(),
    answer: `Transaction ${txHash} on ${cfg.name} (chain ID ${cfg.id}) ${status === 'success' ? 'succeeded' : status} in block #${blockNum ?? 'pending'}${blockTimestamp ? ` at ${blockTimestamp}` : ''} (${confirmations} confirmations). From ${tx.from} to ${tx.to || 'contract creation'}, native value ${valNative} ${cfg.symbol}, gas used ${gasUsed ?? 'N/A'} at ${effPriceGwei ?? 'N/A'} Gwei (total fee: ${feeNative ?? 'N/A'} ${cfg.symbol}), ${rcpt?.logs?.length ?? 0} event log(s).${transferNote}`,
  });
}

async function handleWalletBalance(addressRaw, ensName, explicitChain, tokenHint, blockParam, allAddresses) {
  // Bitcoin address?
  if (/^(bc1[a-z0-9]{25,62}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/.test(addressRaw || '')) {
    const r = await fetch(`https://mempool.space/api/address/${addressRaw}`, { headers: { 'User-Agent': 'WebinStudioOnchain/2.0' } });
    if (r.ok) {
      const d = await r.json();
      const funded = Number(d.chain_stats?.funded_txo_sum || 0);
      const spent = Number(d.chain_stats?.spent_txo_sum || 0);
      const balSats = funded - spent;
      const balBtc = (balSats / 1e8).toFixed(8);
      return json({
        verdict: 'verified',
        chain: 'bitcoin',
        network: 'Bitcoin Mainnet',
        address: addressRaw,
        balance: Number(balBtc),
        balance_sats: balSats,
        symbol: 'BTC',
        tx_count: d.chain_stats?.tx_count ?? 0,
        confidence: 0.97,
        as_of: new Date().toISOString(),
        answer: `Bitcoin address ${addressRaw} holds ${balBtc} BTC (${balSats.toLocaleString('en-US')} satoshis) across ${d.chain_stats?.tx_count ?? 0} confirmed transactions (source: mempool.space).`,
      });
    }
  }

  let address = addressRaw;
  let resolvedFromEns = null;
  if (!address && ensName) {
    address = await resolveEns(ensName);
    resolvedFromEns = ensName;
    if (!address) {
      return json({
        verdict: 'ens_not_found',
        ens: ensName,
        confidence: 0.85,
        as_of: new Date().toISOString(),
        answer: `ENS name ${ensName} could not be resolved to an Ethereum address.`,
      });
    }
  }

  const chainKey = (explicitChain && CHAINS[explicitChain]) ? explicitChain : 'ethereum';
  const cfg = CHAINS[chainKey];
  const blockTag = blockParam ? '0x' + BigInt(blockParam).toString(16) : 'latest';

  const [balHex, nonceHex, latestHex] = await Promise.all([
    rpcChain(chainKey, 'eth_getBalance', [address, blockTag]),
    rpcChain(chainKey, 'eth_getTransactionCount', [address, blockTag]),
    rpcChain(chainKey, 'eth_blockNumber', []),
  ]);
  const balNative = weiToEth(balHex);
  const nonce = Number(BigInt(nonceHex));
  const resolvedBlock = blockParam ? Number(blockParam) : Number(BigInt(latestHex));

  // Optional ERC-20 token balance check
  let tokenBalanceObj = null;
  let tokenAddr = null;
  let tokenMeta = null;
  if (tokenHint) {
    const up = tokenHint.toUpperCase();
    if (ERC20_TOKENS[chainKey]?.[up]) {
      tokenAddr = ERC20_TOKENS[chainKey][up].addr;
      tokenMeta = { symbol: up, dec: ERC20_TOKENS[chainKey][up].dec };
    } else if (/^0x[a-fA-F0-9]{40}$/.test(tokenHint)) {
      tokenAddr = tokenHint;
    }
  }
  if (!tokenAddr && allAddresses.length >= 2) {
    const second = allAddresses.find((a) => a.toLowerCase() !== address.toLowerCase());
    if (second) tokenAddr = second;
  }

  if (tokenAddr) {
    try {
      const paddedAddr = address.toLowerCase().replace(/^0x/, '').padStart(64, '0');
      const [tBalHex, tDecHex, tSymHex] = await Promise.all([
        rpcChain(chainKey, 'eth_call', [{ to: tokenAddr, data: '0x70a08231' + paddedAddr }, blockTag]),
        tokenMeta ? null : rpcChain(chainKey, 'eth_call', [{ to: tokenAddr, data: '0x313ce567' }, 'latest']).catch(() => '0x12'),
        tokenMeta ? null : rpcChain(chainKey, 'eth_call', [{ to: tokenAddr, data: '0x95d89b41' }, 'latest']).catch(() => null),
      ]);
      const dec = tokenMeta ? tokenMeta.dec : (tDecHex && tDecHex !== '0x' ? Number(BigInt(tDecHex)) : 18);
      const sym = tokenMeta ? tokenMeta.symbol : (decodeAbiString(tSymHex) || 'ERC20');
      const rawBal = tBalHex && tBalHex !== '0x' ? BigInt(tBalHex) : 0n;
      const formatted = formatUnits(rawBal, dec, 6);
      tokenBalanceObj = {
        token_contract: tokenAddr,
        symbol: sym,
        decimals: dec,
        balance: Number(formatted),
        balance_formatted: formatted,
        balance_raw: rawBal.toString(),
      };
    } catch {}
  }

  const label = resolvedFromEns ? `${resolvedFromEns} (${address})` : address;
  const answer = tokenBalanceObj
    ? `On ${cfg.name} (chain ID ${cfg.id}) at block #${resolvedBlock}, wallet ${label} holds ${tokenBalanceObj.balance_formatted} ${tokenBalanceObj.symbol} (contract ${tokenBalanceObj.token_contract}) and ${balNative} ${cfg.symbol} native balance (nonce: ${nonce}).`
    : `On ${cfg.name} (chain ID ${cfg.id}) at block #${resolvedBlock}, wallet ${label} holds ${balNative} ${cfg.symbol} (${BigInt(balHex).toString()} wei) with transaction nonce ${nonce}.`;

  return json({
    verdict: 'verified',
    chain: chainKey,
    chain_id: cfg.id,
    network: cfg.name,
    address,
    ens: resolvedFromEns,
    block_number: resolvedBlock,
    balance: tokenBalanceObj ? tokenBalanceObj.balance : Number(balNative),
    symbol: tokenBalanceObj ? tokenBalanceObj.symbol : cfg.symbol,
    native_symbol: cfg.symbol,
    balance_wei: BigInt(balHex).toString(),
    balance_native: balNative,
    balance_num: Number(balNative),
    token_balance: tokenBalanceObj,
    nonce,
    confidence: 0.97,
    as_of: new Date().toISOString(),
    answer,
  });
}

async function handleOnchainMetric(explicitChain, blockParam, address, tokenHint, fullQuery) {
  const chainKey = (explicitChain && CHAINS[explicitChain]) ? explicitChain : 'ethereum';
  const cfg = CHAINS[chainKey];
  const blockTag = blockParam ? '0x' + BigInt(blockParam).toString(16) : 'latest';

  // 1. ERC-20 totalSupply check if asked about supply
  if (/\bsupply\b|totalSupply/i.test(fullQuery)) {
    const up = (tokenHint || '').toUpperCase();
    const tok = ERC20_TOKENS[chainKey]?.[up] || (address ? { addr: address, dec: null } : null);
    if (tok) {
      try {
        const [supHex, decHex, symHex, latestHex] = await Promise.all([
          rpcChain(chainKey, 'eth_call', [{ to: tok.addr, data: '0x18160ddd' }, blockTag]),
          tok.dec ? null : rpcChain(chainKey, 'eth_call', [{ to: tok.addr, data: '0x313ce567' }, 'latest']).catch(() => '0x12'),
          up ? null : rpcChain(chainKey, 'eth_call', [{ to: tok.addr, data: '0x95d89b41' }, 'latest']).catch(() => null),
          rpcChain(chainKey, 'eth_blockNumber', []),
        ]);
        const dec = tok.dec ?? Number(BigInt(decHex || '0x12'));
        const sym = up || decodeAbiString(symHex) || 'ERC20';
        const raw = BigInt(supHex);
        const formatted = formatUnits(raw, dec, 4);
        const blkNum = blockParam ? Number(blockParam) : Number(BigInt(latestHex));
        return json({
          verdict: 'verified',
          metric: 'erc20_total_supply',
          chain: chainKey,
          network: cfg.name,
          block_number: blkNum,
          token_contract: tok.addr,
          symbol: sym,
          total_supply: Number(formatted),
          total_supply_formatted: formatted,
          total_supply_raw: raw.toString(),
          confidence: 0.97,
          as_of: new Date().toISOString(),
          answer: `On ${cfg.name} at block #${blkNum}, ${sym} (${tok.addr}) has an on-chain totalSupply() of ${Number(formatted).toLocaleString('en-US', { maximumFractionDigits: 4 })} ${sym}.`,
        });
      } catch {}
    }
  }

  // 2. Storage slot check if explicitly requested
  const slotMatch = fullQuery.match(/slot\s*(0x[a-fA-F0-9]+|\d+)/i);
  if (address && slotMatch) {
    const slotHex = slotMatch[1].startsWith('0x') ? slotMatch[1] : '0x' + BigInt(slotMatch[1]).toString(16);
    const val = await rpcChain(chainKey, 'eth_getStorageAt', [address, slotHex, blockTag]);
    return json({
      verdict: 'verified',
      metric: 'storage_slot',
      chain: chainKey,
      network: cfg.name,
      address,
      slot: slotHex,
      block: blockParam || 'latest',
      value: val,
      confidence: 0.97,
      as_of: new Date().toISOString(),
      answer: `On ${cfg.name} at block ${blockParam || 'latest'}, storage slot ${slotHex} of contract ${address} is ${val}.`,
    });
  }

  // 3. Block header / latest chain height / block gas metrics
  const blk = await rpcChain(chainKey, 'eth_getBlockByNumber', [blockTag, false]);
  const gasHex = await rpcChain(chainKey, 'eth_gasPrice', []).catch(() => null);
  const blockNum = blk?.number ? Number(BigInt(blk.number)) : null;
  const tsIso = blk?.timestamp ? new Date(Number(BigInt(blk.timestamp)) * 1000).toISOString() : null;
  const gasUsed = blk?.gasUsed ? Number(BigInt(blk.gasUsed)) : null;
  const gasLimit = blk?.gasLimit ? Number(BigInt(blk.gasLimit)) : null;
  const baseFeeGwei = blk?.baseFeePerGas ? Number((Number(BigInt(blk.baseFeePerGas)) / 1e9).toFixed(6)) : null;
  const gasPriceGwei = gasHex ? Number((Number(BigInt(gasHex)) / 1e9).toFixed(6)) : null;
  const txCount = Array.isArray(blk?.transactions) ? blk.transactions.length : 0;

  return json({
    verdict: 'verified',
    metric: 'block_state',
    chain: chainKey,
    chain_id: cfg.id,
    network: cfg.name,
    block_number: blockNum,
    block_hash: blk?.hash || null,
    timestamp: tsIso,
    tx_count: txCount,
    gas_used: gasUsed,
    gas_limit: gasLimit,
    base_fee_gwei: baseFeeGwei,
    gas_price_gwei: gasPriceGwei,
    miner: blk?.miner || null,
    confidence: 0.96,
    as_of: new Date().toISOString(),
    answer: `On ${cfg.name} (chain ID ${cfg.id}), block #${blockNum} (hash ${blk?.hash}, timestamp ${tsIso}) contains ${txCount} transactions, gas used ${gasUsed?.toLocaleString('en-US')}/${gasLimit?.toLocaleString('en-US')}` +
      (baseFeeGwei !== null ? `, base fee ${baseFeeGwei} Gwei` : '') +
      (gasPriceGwei !== null ? `, current gas price ${gasPriceGwei} Gwei.` : '.'),
  });
}

export async function handleOnchainRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  const q = String(url.searchParams.get('query') || url.searchParams.get('question') || body.query || body.question || '').trim();
  const chainParam = url.searchParams.get('chain') || url.searchParams.get('network') || body.chain || body.network || '';
  const explicitChain = detectExplicitChain(chainParam) || detectExplicitChain(q);

  const rawHash = url.searchParams.get('hash') || url.searchParams.get('tx_hash') || url.searchParams.get('tx') || url.searchParams.get('txid') || body.hash || body.tx_hash || body.tx || '';
  const txHash = (rawHash.match(/0x[a-fA-F0-9]{64}/) || q.match(/0x[a-fA-F0-9]{64}/) || rawHash.match(/\b[a-fA-F0-9]{64}\b/) || q.match(/\b[a-fA-F0-9]{64}\b/) || [])[0] || null;

  const rawAddr = url.searchParams.get('address') || url.searchParams.get('wallet') || body.address || body.wallet || '';
  const allEvmAddrs = [...new Set((`${rawAddr} ${q}`.match(/0x[a-fA-F0-9]{40}/g) || []))];
  const btcAddr = (`${rawAddr} ${q}`.match(/\b(bc1[a-z0-9]{25,62}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})\b/) || [])[0] || null;
  const address = allEvmAddrs[0] || btcAddr || null;
  const ensName = (`${rawAddr} ${q}`.match(/\b[a-zA-Z0-9-]+\.eth\b/i) || [])[0] || null;

  const blockParam = url.searchParams.get('block') || body.block || (q.match(/block\s*(?:number|height|#)?\s*#?\s*(\d{4,12})/i) || [])[1] || null;
  const tokenParam = url.searchParams.get('token') || body.token || (q.match(/\b(USDC|USDT|WETH|DAI|WBTC|LINK|UNI|AAVE|STETH|WSTETH|CBBTC|USDBC|ARB|OP|WMATIC|WBNB)\b/i) || [])[1] || null;

  try {
    if (txHash || url.pathname.includes('tx')) {
      if (!txHash) {
        return json({
          verdict: 'no_tx_hash',
          found: false,
          as_of: new Date().toISOString(),
          answer: 'No 64-hex transaction hash (0x... for EVM or 64-hex txid for Bitcoin) was found in the request.',
        });
      }
      return await handleTxLookup(txHash, explicitChain);
    }

    if (url.pathname.includes('metric') && (!address && !ensName || /\bsupply\b|\bslot\b|\bblock\s+header\b|\bgas\s+used\b|\btx\s+count\b/i.test(q))) {
      return await handleOnchainMetric(explicitChain, blockParam, address, tokenParam, q);
    }

    if (address || ensName) {
      return await handleWalletBalance(address, ensName, explicitChain, tokenParam, blockParam, allEvmAddrs);
    }

    // Fallback: general on-chain metric / block state for the named chain
    return await handleOnchainMetric(explicitChain, blockParam, null, tokenParam, q);
  } catch (e) {
    return json({ error: `On-chain RPC verification failed: ${e.message}` }, 502);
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
