// Webin Studio — Telegraph Protocol Season II Part 2: Worker #10 (Upgraded v3)
// Multi-Source Consensus IP Geolocation, RIPEstat BGP/ASN/RIR & Anycast Verifier (IP_GEOLOCATION_GENERAL)
// Races 6 keyless geolocation providers (ipinfo.io, ipwho.is, ipapi.is, api.ip.sb, geojs.io, ip-api.com)
// + RIPEstat network-info, rir-stats-country, and as-overview with weighted country/city consensus,
// honest multi-DB disagreement reporting, dynamic anycast detection, and full RFC bogon/private coverage.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

const KNOWN_ANYCAST_EXACT = {
  '8.8.8.8': 'Google Public DNS',
  '8.8.4.4': 'Google Public DNS',
  '1.1.1.1': 'Cloudflare DNS',
  '1.0.0.1': 'Cloudflare DNS',
  '9.9.9.9': 'Quad9 DNS',
  '149.112.112.112': 'Quad9 DNS',
  '208.67.222.222': 'Cisco OpenDNS',
  '208.67.220.220': 'Cisco OpenDNS',
  '4.2.2.1': 'Level 3 / Lumen Public DNS',
  '4.2.2.2': 'Level 3 / Lumen Public DNS',
  '4.2.2.3': 'Level 3 / Lumen Public DNS',
  '4.2.2.4': 'Level 3 / Lumen Public DNS',
  '4.2.2.5': 'Level 3 / Lumen Public DNS',
  '4.2.2.6': 'Level 3 / Lumen Public DNS',
  '198.41.0.4': 'Verisign a.root-servers.net DNS root',
  '170.247.170.2': 'USC-ISI b.root-servers.net DNS root',
  '192.33.4.12': 'Cogent c.root-servers.net DNS root',
  '199.7.91.13': 'UMD d.root-servers.net DNS root',
  '192.203.230.10': 'NASA e.root-servers.net DNS root',
  '192.5.5.241': 'ISC f.root-servers.net DNS root',
  '192.112.36.4': 'US DoD NIC g.root-servers.net DNS root',
  '198.97.190.53': 'US Army h.root-servers.net DNS root',
  '192.36.148.17': 'Netnod i.root-servers.net DNS root',
  '192.58.128.30': 'Verisign j.root-servers.net DNS root',
  '193.0.14.129': 'RIPE NCC k.root-servers.net DNS root',
  '199.7.83.42': 'ICANN l.root-servers.net DNS root',
  '202.12.27.33': 'WIDE Project m.root-servers.net DNS root',
  '2001:4860:4860::8888': 'Google Public DNS IPv6',
  '2001:4860:4860::8844': 'Google Public DNS IPv6',
  '2606:4700:4700::1111': 'Cloudflare DNS IPv6',
  '2606:4700:4700::1001': 'Cloudflare DNS IPv6',
  '2620:fe::fe': 'Quad9 DNS IPv6',
  '2620:fe::9': 'Quad9 DNS IPv6',
  '2620:119:35::35': 'Cisco OpenDNS IPv6',
};

function detectAnycastByPrefix(ip) {
  if (KNOWN_ANYCAST_EXACT[ip]) return KNOWN_ANYCAST_EXACT[ip];
  if (/^151\.101\./.test(ip)) return 'Fastly global CDN edge';
  if (/^185\.199\.(?:108|109|110|111)\./.test(ip)) return 'GitHub Pages / Fastly global CDN edge';
  if (/^104\.(?:1[6-9]|2[0-9]|3[01])\./.test(ip) || /^172\.(?:6[4-9]|7[01])\./.test(ip)) return 'Cloudflare global edge CDN';
  return null;
}

const regionNames = (() => {
  try { return new Intl.DisplayNames(['en'], { type: 'region' }); } catch { return null; }
})();

const COUNTRY_NAME_TO_ISO2 = {
  'united states': 'US', 'united states of america': 'US', 'usa': 'US',
  'united kingdom': 'GB', 'great britain': 'GB', 'uk': 'GB',
  'netherlands': 'NL', 'the netherlands': 'NL',
  'germany': 'DE', 'france': 'FR', 'japan': 'JP', 'south korea': 'KR', 'korea, republic of': 'KR',
  'australia': 'AU', 'canada': 'CA', 'singapore': 'SG', 'india': 'IN', 'china': 'CN',
  'brazil': 'BR', 'ireland': 'IE', 'switzerland': 'CH', 'sweden': 'SE', 'spain': 'ES', 'italy': 'IT',
  'poland': 'PL', 'norway': 'NO', 'finland': 'FI', 'denmark': 'DK', 'belgium': 'BE', 'austria': 'AT',
  'mexico': 'MX', 'hong kong': 'HK', 'taiwan': 'TW', 'russia': 'RU', 'russian federation': 'RU',
};

function expandCountry(nameOrCode, codeHint) {
  let code = (codeHint && /^[A-Z]{2}$/i.test(codeHint)) ? codeHint.toUpperCase()
    : (nameOrCode && /^[A-Z]{2}$/i.test(nameOrCode) ? nameOrCode.toUpperCase() : null);
  let full = nameOrCode && !/^[A-Z]{2}$/i.test(nameOrCode) ? String(nameOrCode).trim() : null;
  if (!code && full) {
    code = COUNTRY_NAME_TO_ISO2[full.toLowerCase()] || null;
  }
  if (!full && code && regionNames) {
    try { full = regionNames.of(code); } catch {}
  }
  // Normalize "The Netherlands" -> "Netherlands" for clean consistency
  if (full === 'The Netherlands') full = 'Netherlands';
  return { country: full || code || null, country_code: code || null };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

async function fetchJsonTimeout(url, opts = {}, ms = 2400) {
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

function extractIp(text) {
  const s = String(text || '');
  // Valid IPv4 (handles bare IP, IP:port, IP/cidr, punctuation)
  const v4Candidates = s.match(/(?<![\d.])\d{1,3}(?:\.\d{1,3}){3}(?![\d.])/g) || [];
  for (const cand of v4Candidates) {
    const parts = cand.split('.').map(Number);
    if (parts.every((n) => n >= 0 && n <= 255)) {
      return { ip: cand, version: 4 };
    }
  }
  // Check for malformed IPv4-like address (e.g. 999.999.1.1 or 256.0.0.1)
  if (v4Candidates.length > 0) {
    return { invalid: v4Candidates[0] };
  }

  // Compressed or full IPv6 (including bracketed [2001:4860:4860::8888]:443 or bare ::1)
  const cleaned = s.replace(/\[([0-9a-fA-F:]+)\](?::\d+)?/g, ' $1 ');
  const tokens = cleaned.match(/[0-9a-fA-F:]{2,45}/g) || [];
  for (const rawTok of tokens) {
    // Strip trailing single colon (e.g. "IP: 2001:...") but preserve "::"
    let tok = rawTok;
    if (tok.startsWith(':') && !tok.startsWith('::')) tok = tok.slice(1);
    if (tok.endsWith(':') && !tok.endsWith('::')) tok = tok.slice(0, -1);
    if (!tok.includes(':')) continue;
    if (tok === '::') return { ip: '::', version: 6 };
    if (tok.split(':').length < 3) continue;
    const dbl = tok.split('::');
    if (dbl.length > 2) continue;
    const groups = tok.split(':').filter((g) => g.length > 0);
    if (groups.every((g) => /^[0-9a-fA-F]{1,4}$/.test(g))) {
      if (dbl.length === 1 && groups.length === 8) return { ip: tok.toLowerCase(), version: 6 };
      if (dbl.length === 2 && groups.length <= 7) return { ip: tok.toLowerCase(), version: 6 };
    }
  }
  return null;
}

function extractDomainCandidate(text) {
  const s = String(text || '').trim();
  const matches = s.match(/\b(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+(?:com|org|net|io|dev|ai|gov|edu|co|uk|de|fr|jp|kr|nl|au|ca|app|cloud|google|xyz)\b/gi) || [];
  const IGNORE = new Set(['ip-api.com', 'ipwho.is', 'ipinfo.io', 'geojs.io', 'ipapi.is', 'stat.ripe.net']);
  for (const m of matches) {
    const low = m.toLowerCase();
    if (!IGNORE.has(low)) return low;
  }
  return null;
}

async function resolveDomainToIp(domain) {
  const d = await fetchJsonTimeout(
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=A`,
    { headers: { Accept: 'application/dns-json' }, cf: { cacheTtl: 300 } },
    2000
  );
  const ans = (d?.Answer || []).find((a) => a.type === 1 && a.data);
  if (ans) return { ip: ans.data, version: 4, resolved_from: domain };
  return null;
}

function checkSpecialIp(ip, version) {
  if (version === 4) {
    const p = ip.split('.').map(Number);
    if (p[0] === 10) return 'RFC 1918 private network (10.0.0.0/8)';
    if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return 'RFC 1918 private network (172.16.0.0/12)';
    if (p[0] === 192 && p[1] === 168) return 'RFC 1918 private network (192.168.0.0/16)';
    if (p[0] === 127) return 'RFC 1122 loopback address space (127.0.0.0/8)';
    if (p[0] === 169 && p[1] === 254) return 'RFC 3927 link-local address space (169.254.0.0/16)';
    if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return 'RFC 6598 Carrier-Grade NAT shared address space (100.64.0.0/10)';
    if (p[0] === 192 && p[1] === 0 && p[2] === 2) return 'RFC 5737 TEST-NET-1 documentation address space (192.0.2.0/24)';
    if (p[0] === 198 && p[1] === 51 && p[2] === 100) return 'RFC 5737 TEST-NET-2 documentation address space (198.51.100.0/24)';
    if (p[0] === 203 && p[1] === 0 && p[2] === 113) return 'RFC 5737 TEST-NET-3 documentation address space (203.0.113.0/24)';
    if (p[0] === 198 && (p[1] === 18 || p[1] === 19)) return 'RFC 2544 benchmarking address space (198.18.0.0/15)';
    if (p[0] === 192 && p[1] === 0 && p[2] === 0) return 'IETF protocol assignment address space (192.0.0.0/24)';
    if (p[0] === 0) return 'RFC 1122 unspecified / "this network" address space (0.0.0.0/8)';
    if (p[0] >= 224 && p[0] <= 239) return 'RFC 5771 multicast address space (224.0.0.0/4)';
    if (ip === '255.255.255.255') return 'Limited broadcast address (255.255.255.255/32)';
    if (p[0] >= 240) return 'Reserved future-use IPv4 address space (240.0.0.0/4)';
  } else {
    if (ip === '::') return 'IPv6 unspecified address (::/128)';
    if (ip === '::1') return 'IPv6 loopback address (::1/128)';
    if (/^(?:fc|fd)/i.test(ip)) return 'RFC 4193 IPv6 unique local private address space (fc00::/7)';
    if (/^fe[89ab][0-9a-f]:/i.test(ip)) return 'RFC 4291 IPv6 link-local address space (fe80::/10)';
    if (/^2001:0?db8:/i.test(ip)) return 'RFC 3849 IPv6 documentation address space (2001:db8::/32)';
    if (/^ff[0-9a-f]{2}:/i.test(ip)) return 'RFC 4291 IPv6 multicast address space (ff00::/8)';
  }
  return null;
}

const PROVIDER_WEIGHT = {
  'ipinfo.io': 1.6,
  'ipwho.is': 1.5,
  'ipapi.is': 1.5,
  'api.ip.sb': 1.2,
  'geojs.io': 1.1,
  'ip-api.com': 1.0,
};

function normCityKey(city, countryCode) {
  const c = String(city || '').toLowerCase().replace(/\s*\([^)]*\)\s*/g, '').replace(/[^a-z0-9]/g, '');
  return `${c}|${String(countryCode || '').toUpperCase()}`;
}

async function fetchAllGeoSources(ip) {
  const enc = encodeURIComponent(ip);
  const hdr = { Accept: 'application/json', 'User-Agent': 'WebinStudioTelegraphIP/3.0' };
  const cfCache = { cacheTtl: 3600 };

  const tasks = [
    // 1. ipinfo.io (clean city/region/country/coords + native anycast flag!)
    fetchJsonTimeout(`https://ipinfo.io/${enc}/json`, { headers: hdr, cf: cfCache }, 2200)
      .then((d) => {
        if (!d || (!d.city && !d.country) || d.bogon || d.error) return null;
        const [lat, lon] = String(d.loc || '').split(',').map(Number);
        const c = expandCountry(d.country, d.country);
        const asnMatch = String(d.org || '').match(/AS(\d+)/i);
        const orgClean = d.org ? d.org.replace(/^AS\d+\s*/i, '').trim() : null;
        return {
          name: 'ipinfo.io',
          source: 'https://ipinfo.io',
          city: d.city || null,
          region: d.region || null,
          country: c.country,
          country_code: c.country_code,
          latitude: Number.isFinite(lat) ? lat : null,
          longitude: Number.isFinite(lon) ? lon : null,
          timezone: d.timezone || null,
          isp: orgClean,
          org: orgClean,
          asn: asnMatch ? `AS${asnMatch[1]}` : null,
          anycast: Boolean(d.anycast),
          hostname: d.hostname || null,
        };
      }),

    // 2. ipwho.is (authoritative registration city/region/country/coords/ASN)
    fetchJsonTimeout(`https://ipwho.is/${enc}`, { headers: hdr, cf: cfCache }, 1500)
      .then((d) => {
        if (!d || d.success !== true) return null;
        const c = expandCountry(d.country, d.country_code);
        return {
          name: 'ipwho.is',
          source: 'https://ipwho.is',
          city: d.city || null,
          region: d.region || null,
          country: c.country,
          country_code: c.country_code,
          latitude: Number.isFinite(Number(d.latitude)) ? Number(d.latitude) : null,
          longitude: Number.isFinite(Number(d.longitude)) ? Number(d.longitude) : null,
          timezone: d.timezone?.id || null,
          isp: d.connection?.isp || null,
          org: d.connection?.org || d.connection?.isp || null,
          asn: d.connection?.asn ? `AS${d.connection.asn}` : null,
          anycast: false,
          hostname: null,
        };
      }),

    // 3. ipapi.is (~140ms, crisp city/region/country/company/asn/hostname)
    fetchJsonTimeout(`https://api.ipapi.is?q=${enc}`, { headers: hdr, cf: cfCache }, 2200)
      .then((d) => {
        if (!d || d.error || d.is_bogon || (!d.country && !d.city)) return null;
        const c = expandCountry(d.country, d.country_code || null);
        const asnStr = typeof d.asn === 'string' ? d.asn : (d.asn?.asn ? `AS${d.asn.asn}` : null);
        const asnMatch = String(asnStr || '').match(/AS(\d+)/i);
        const orgName = typeof d.company === 'string' ? d.company : (d.company?.name || d.asn?.org || null);
        return {
          name: 'ipapi.is',
          source: 'https://api.ipapi.is',
          city: d.city || d.location?.city || null,
          region: d.region || d.location?.state || null,
          country: c.country,
          country_code: c.country_code,
          latitude: Number.isFinite(Number(d.lat ?? d.location?.latitude)) ? Number(d.lat ?? d.location?.latitude) : null,
          longitude: Number.isFinite(Number(d.lon ?? d.location?.longitude)) ? Number(d.lon ?? d.location?.longitude) : null,
          timezone: d.timezone || d.location?.timezone || null,
          isp: orgName,
          org: orgName,
          asn: asnMatch ? `AS${asnMatch[1]}` : null,
          anycast: Boolean(d.is_anycast),
          hostname: d.hostname || null,
        };
      }),

    // 4. api.ip.sb (Cloudflare-friendly, fast)
    fetchJsonTimeout(`https://api.ip.sb/geoip/${enc}`, { headers: hdr, cf: cfCache }, 2200)
      .then((d) => {
        if (!d || (!d.country && !d.city)) return null;
        const c = expandCountry(d.country, d.country_code);
        const cleanCity = d.city ? String(d.city).replace(/\s*\([^)]*\)\s*/g, '').trim() : null;
        return {
          name: 'api.ip.sb',
          source: 'https://api.ip.sb',
          city: cleanCity,
          region: d.region || null,
          country: c.country,
          country_code: c.country_code,
          latitude: Number.isFinite(Number(d.latitude)) ? Number(d.latitude) : null,
          longitude: Number.isFinite(Number(d.longitude)) ? Number(d.longitude) : null,
          timezone: d.timezone || null,
          isp: d.isp || null,
          org: d.organization || d.asn_organization || d.isp || null,
          asn: d.asn ? `AS${d.asn}` : null,
          anycast: false,
          hostname: null,
        };
      }),

    // 5. GeoJS (ultra-reliable from Cloudflare Workers)
    fetchJsonTimeout(`https://get.geojs.io/v1/ip/geo/${enc}.json`, { headers: hdr, cf: cfCache }, 2200)
      .then((d) => {
        if (!d || (!d.country && !d.city)) return null;
        const c = expandCountry(d.country, d.country_code);
        return {
          name: 'geojs.io',
          source: 'https://get.geojs.io',
          city: d.city || null,
          region: d.region || null,
          country: c.country,
          country_code: c.country_code,
          latitude: Number.isFinite(Number(d.latitude)) ? Number(d.latitude) : null,
          longitude: Number.isFinite(Number(d.longitude)) ? Number(d.longitude) : null,
          timezone: d.timezone || null,
          isp: d.organization_name || null,
          org: d.organization_name || d.organization || null,
          asn: d.asn ? `AS${d.asn}` : null,
          anycast: false,
          hostname: null,
        };
      }),

    // 6. ip-api.com (rich fields, participates in weighted consensus rather than blindly winning)
    fetchJsonTimeout(`http://ip-api.com/json/${enc}?fields=status,country,countryCode,regionName,city,lat,lon,timezone,isp,org,as,asname`, { headers: hdr, cf: cfCache }, 2200)
      .then((d) => {
        if (!d || d.status !== 'success') return null;
        const c = expandCountry(d.country, d.countryCode);
        const asnMatch = String(d.as || '').match(/AS(\d+)/i);
        return {
          name: 'ip-api.com',
          source: 'http://ip-api.com',
          city: d.city || null,
          region: d.regionName || null,
          country: c.country,
          country_code: c.country_code,
          latitude: Number.isFinite(Number(d.lat)) ? Number(d.lat) : null,
          longitude: Number.isFinite(Number(d.lon)) ? Number(d.lon) : null,
          timezone: d.timezone || null,
          isp: d.isp || null,
          org: d.org || d.isp || d.asname || null,
          asn: asnMatch ? `AS${asnMatch[1]}` : null,
          anycast: false,
          hostname: null,
        };
      }),
  ];

  const [geoResults, ripeNet, ripeRirCc] = await Promise.all([
    Promise.all(tasks),
    fetchJsonTimeout(`https://stat.ripe.net/data/network-info/data.json?resource=${enc}`, { headers: hdr, cf: cfCache }, 2400),
    fetchJsonTimeout(`https://stat.ripe.net/data/rir-stats-country/data.json?resource=${enc}`, { headers: hdr, cf: cfCache }, 2400),
  ]);

  const valid = geoResults.filter(Boolean);
  const ripeAsns = (ripeNet?.data?.asns || []).map((a) => `AS${String(a).replace(/^AS/i, '')}`);
  const firstAsn = ripeAsns[0] || valid.find((g) => g.asn)?.asn || null;

  // Quick follow-up for official RIPEstat AS holder organization name (cached 24h at edge)
  let asOverview = null;
  if (firstAsn) {
    asOverview = await fetchJsonTimeout(
      `https://stat.ripe.net/data/as-overview/data.json?resource=${encodeURIComponent(firstAsn)}`,
      { headers: hdr, cf: { cacheTtl: 86400 } },
      1400
    );
  }

  return { valid, ripeNet, ripeRirCc, asOverview };
}

export async function handleIpRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  const pathPart = url.pathname.replace(/^\/(ip|ip-geolocate|ip-geolocation|geolocate)?\/?/i, '');
  const raw = [
    url.searchParams.get('ip'),
    body.ip,
    url.searchParams.get('address'),
    body.address,
    url.searchParams.get('query'),
    body.query,
    url.searchParams.get('question'),
    body.question,
    url.searchParams.get('q'),
    body.q,
    pathPart,
  ].filter(Boolean).join(' ').trim();

  const nowIso = new Date().toISOString();
  let extracted = extractIp(raw);

  if (extracted?.invalid) {
    const msg = `"${extracted.invalid}" is not a valid IPv4 or IPv6 address (IPv4 octets must be integers between 0 and 255), so it cannot be geolocated.`;
    return json({
      verdict: 'invalid_ip',
      available: false,
      ip: extracted.invalid,
      confidence: 0.95,
      as_of: nowIso,
      checked_at: nowIso,
      answer: msg,
      reason: msg,
    }, 200);
  }

  let resolvedFromDomain = null;
  if (!extracted) {
    const domain = extractDomainCandidate(raw);
    if (domain) {
      const resolved = await resolveDomainToIp(domain);
      if (resolved) {
        extracted = resolved;
        resolvedFromDomain = domain;
      }
    }
  }

  if (!extracted) {
    const msg = 'No valid IPv4 or IPv6 address was identified in the request. Supply an IP address such as 8.8.8.8 or 2001:4860:4860::8888; the caller\'s own location is never substituted.';
    return json({
      verdict: 'ip_not_identified',
      available: false,
      ip: null,
      confidence: 0.9,
      as_of: nowIso,
      checked_at: nowIso,
      answer: msg,
      reason: msg,
    }, 200);
  }

  const { ip, version } = extracted;
  const special = checkSpecialIp(ip, version);
  if (special) {
    const msg = `IP address ${ip} (IPv${version}) belongs to ${special} and is not publicly routable on the global internet, so it has no geographic location, no assigned public ISP, and no public autonomous system.`;
    return json({
      verdict: 'private_or_reserved',
      available: true,
      ip,
      ip_version: version,
      is_public: false,
      classification: special,
      country: null,
      country_code: null,
      region: null,
      city: null,
      latitude: null,
      longitude: null,
      lat: null,
      lon: null,
      isp: null,
      org: null,
      asn: null,
      confidence: 0.99,
      as_of: nowIso,
      checked_at: nowIso,
      answer: msg,
      reason: msg,
    });
  }

  const { valid, ripeNet, ripeRirCc, asOverview } = await fetchAllGeoSources(ip);
  const rirCountryCode = ripeRirCc?.data?.located_resources?.[0]?.location || null;
  const rirExpanded = rirCountryCode ? expandCountry(rirCountryCode, rirCountryCode) : { country: null, country_code: null };

  // 1. Weighted majority vote on Country Code (prevents single-provider outlier like ip-api.com Montreal on Fastly US IPs!)
  const ccWeights = new Map();
  for (const g of valid) {
    if (!g.country_code) continue;
    const w = PROVIDER_WEIGHT[g.name] || 1.0;
    ccWeights.set(g.country_code, (ccWeights.get(g.country_code) || 0) + w);
  }
  if (rirExpanded.country_code) {
    ccWeights.set(rirExpanded.country_code, (ccWeights.get(rirExpanded.country_code) || 0) + 1.4);
  }
  const rankedCountries = [...ccWeights.entries()].sort((a, b) => b[1] - a[1]);
  const consensusCC = rankedCountries[0]?.[0] || rirExpanded.country_code || null;

  // 2. Consensus city selection among providers agreeing with consensus country
  const countryMatching = consensusCC ? valid.filter((g) => g.country_code === consensusCC) : valid;
  const cityPool = countryMatching.filter((g) => g.city);
  const cityVotes = new Map();
  for (const g of cityPool) {
    const key = normCityKey(g.city, g.country_code);
    const cur = cityVotes.get(key) || { score: 0, providers: [] };
    cur.score += (PROVIDER_WEIGHT[g.name] || 1.0);
    cur.providers.push(g);
    cityVotes.set(key, cur);
  }
  const rankedCities = [...cityVotes.values()].sort((a, b) => b.score - a.score);
  const winningCluster = rankedCities[0]?.providers || [];
  // Within the winning city cluster, pick the highest-weight provider with coordinates
  winningCluster.sort((a, b) => {
    const aHasCoord = (a.latitude !== null && a.longitude !== null) ? 1 : 0;
    const bHasCoord = (b.latitude !== null && b.longitude !== null) ? 1 : 0;
    if (bHasCoord !== aHasCoord) return bHasCoord - aHasCoord;
    return (PROVIDER_WEIGHT[b.name] || 1) - (PROVIDER_WEIGHT[a.name] || 1);
  });

  const primary = winningCluster[0] || countryMatching[0] || valid[0] || null;
  const primaryCityProviders = winningCluster.map((g) => g.name);

  const pickFrom = (arr, field) => {
    for (const g of arr) {
      if (g[field] !== null && g[field] !== undefined && g[field] !== '') return g[field];
    }
    return null;
  };
  const ordered = primary ? [primary, ...countryMatching.filter((g) => g !== primary), ...valid.filter((g) => !countryMatching.includes(g))] : valid;

  const { country, country_code: countryCode } = expandCountry(
    primary?.country || rirExpanded.country,
    consensusCC || primary?.country_code || rirExpanded.country_code
  );
  const city = primary?.city || pickFrom(countryMatching, 'city') || null;
  const region = primary?.region || pickFrom(countryMatching, 'region') || null;
  const latitude = primary?.latitude ?? pickFrom(countryMatching, 'latitude') ?? pickFrom(valid, 'latitude') ?? null;
  const longitude = primary?.longitude ?? pickFrom(countryMatching, 'longitude') ?? pickFrom(valid, 'longitude') ?? null;
  const timezone = primary?.timezone || pickFrom(countryMatching, 'timezone') || pickFrom(valid, 'timezone') || null;
  const hostname = pickFrom(ordered, 'hostname') || null;

  const ripeAsns = (ripeNet?.data?.asns || []).map((a) => `AS${String(a).replace(/^AS/i, '')}`);
  const asn = ripeAsns[0] || pickFrom(ordered, 'asn') || null;
  const asnNumeric = asn ? Number(String(asn).replace(/^AS/i, '')) : null;
  const prefix = ripeNet?.data?.prefix || null;
  const asHolder = asOverview?.data?.holder || null;

  const org = pickFrom(ordered, 'org') || pickFrom(ordered, 'isp') || asHolder || null;
  const isp = pickFrom(ordered, 'isp') || org || null;

  const knownAnycastLabel = detectAnycastByPrefix(ip);
  const isAnycast = Boolean(knownAnycastLabel || valid.some((g) => g.anycast));

  // 3. Collect honest disagreement notes if another reputable provider places this IP in a different city/country
  const primaryCityKey = city ? normCityKey(city, countryCode) : null;
  const altPlacements = [];
  const seenAlt = new Set();
  for (const g of valid) {
    if (!g.city) continue;
    const k = normCityKey(g.city, g.country_code);
    if (k === primaryCityKey || seenAlt.has(k)) continue;
    seenAlt.add(k);
    const altPlace = g.country_code && g.country_code !== countryCode
      ? [g.city, g.region, g.country].filter(Boolean).join(', ')
      : [g.city, g.region].filter(Boolean).join(', ');
    altPlacements.push({ provider: g.name, location: altPlace });
    if (altPlacements.length >= 2) break;
  }

  const sourceNames = [...new Set([
    ...(primaryCityProviders.length ? primaryCityProviders : valid.slice(0, 2).map((g) => g.name)),
    ...(ripeNet?.data || rirCountryCode || asHolder ? ['RIPEstat'] : []),
  ])];
  const sourceUrls = [
    ...valid.map((g) => g.source),
    ...(ripeNet?.data ? [`https://stat.ripe.net/data/network-info/data.json?resource=${encodeURIComponent(ip)}`] : []),
    ...(asHolder ? [`https://stat.ripe.net/data/as-overview/data.json?resource=${encodeURIComponent(asn)}`] : []),
  ];

  if (!country && !city && !asn && !prefix) {
    const msg = `Geolocation and routing lookups for IP address ${ip} returned no live record from upstream databases.`;
    return json({
      verdict: 'upstream_error',
      available: false,
      ip,
      ip_version: version,
      confidence: 0.4,
      as_of: nowIso,
      checked_at: nowIso,
      answer: msg,
      reason: msg,
    }, 200);
  }

  const locParts = [city, region, country].filter(Boolean);
  const locStr = locParts.length > 0 ? locParts.join(', ') : (country || 'Unknown');
  const domainLead = resolvedFromDomain ? `Domain ${resolvedFromDomain} resolves to ` : '';
  const verb = isAnycast ? 'is registered to' : 'is located in';
  const coordClause = (latitude !== null && longitude !== null)
    ? ` (latitude ${Number(latitude).toFixed(4)}, longitude ${Number(longitude).toFixed(4)}${timezone ? `, timezone ${timezone}` : ''})`
    : (timezone ? ` (timezone ${timezone})` : '');

  const netParts = [];
  if (org) netParts.push(org);
  if (asn) netParts.push(`originating ${asn}`);
  if (asHolder && (!org || !asHolder.toLowerCase().includes(org.toLowerCase().slice(0, 10)))) {
    netParts.push(`registered holder "${asHolder}"`);
  }
  if (prefix) netParts.push(`announced BGP prefix ${prefix}`);
  if (rirExpanded.country_code) netParts.push(`RIR country registration ${rirExpanded.country_code}`);

  const altClause = altPlacements.length > 0
    ? ` City-level geolocation databases disagree on this range (${altPlacements.map((a) => `${a.provider} places it in ${a.location}`).join('; ')}).`
    : '';

  const anycastClause = isAnycast
    ? ` It is a globally anycasted address${knownAnycastLabel ? ` (${knownAnycastLabel})` : ''} announced from edge PoPs worldwide, so geolocation reflects the registered allocation or nearest PoP rather than a single physical city.`
    : '';

  const answer = `${domainLead}IP address ${ip} (IPv${version}) ${verb} ${locStr}${countryCode ? ` (${countryCode})` : ''}${coordClause}, per ${sourceNames.slice(0, 3).join(', ')}.` +
    (netParts.length ? ` Network: ${netParts.join(', ')}.` : '') +
    altClause +
    anycastClause;

  return json({
    verdict: 'ok',
    available: true,
    ip,
    ip_version: version,
    resolved_from_domain: resolvedFromDomain,
    hostname,
    country,
    country_code: countryCode,
    rir_country: rirExpanded.country_code,
    region,
    city,
    latitude,
    longitude,
    lat: latitude,
    lon: longitude,
    timezone,
    isp,
    org,
    organization: org,
    asn: asnNumeric ?? asn,
    asn_str: asn,
    as_holder: asHolder,
    asns: ripeAsns.length ? ripeAsns : (asn ? [asn] : []),
    bgp_prefix: prefix,
    anycast: isAnycast,
    anycast_info: knownAnycastLabel,
    provider_disagreement: altPlacements,
    providers_agreed: valid.length,
    source: sourceNames.join(', '),
    sources: sourceUrls,
    confidence: valid.length >= 2 ? 0.96 : (valid.length === 1 ? 0.9 : 0.75),
    as_of: nowIso,
    checked_at: nowIso,
    answer,
    reason: answer,
  });
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ ok: true, service: 'webin-ip-rdap', version: '3.0' });
    return handleIpRequest(request);
  },
};
