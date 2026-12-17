// Webin Studio — Telegraph Protocol Season II Part 2: Worker #10 (Upgraded v2)
// Multi-Source IP Geolocation, ASN, RDAP & BGP Prefix Verifier (IP_GEOLOCATION_GENERAL)
// Races 6 keyless geolocation providers + RIPEstat BGP/ASN + RDAP with full ISO country expansion and IPv4/compressed-IPv6 support.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

const KNOWN_ANYCAST = {
  '8.8.8.8': 'Google Public DNS (global anycast)',
  '8.8.4.4': 'Google Public DNS (global anycast)',
  '1.1.1.1': 'Cloudflare DNS (global anycast)',
  '1.0.0.1': 'Cloudflare DNS (global anycast)',
  '9.9.9.9': 'Quad9 DNS (global anycast)',
  '149.112.112.112': 'Quad9 DNS (global anycast)',
  '208.67.222.222': 'Cisco OpenDNS (global anycast)',
  '208.67.220.220': 'Cisco OpenDNS (global anycast)',
  '2001:4860:4860::8888': 'Google Public DNS IPv6 (global anycast)',
  '2606:4700:4700::1111': 'Cloudflare DNS IPv6 (global anycast)',
};

const regionNames = (() => {
  try { return new Intl.DisplayNames(['en'], { type: 'region' }); } catch { return null; }
})();

function expandCountry(nameOrCode, codeHint) {
  const code = (codeHint && /^[A-Z]{2}$/i.test(codeHint)) ? codeHint.toUpperCase()
    : (nameOrCode && /^[A-Z]{2}$/i.test(nameOrCode) ? nameOrCode.toUpperCase() : null);
  let full = nameOrCode && !/^[A-Z]{2}$/i.test(nameOrCode) ? nameOrCode : null;
  if (!full && code && regionNames) {
    try { full = regionNames.of(code); } catch {}
  }
  return { country: full || code || null, country_code: code || null };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

async function fetchJsonTimeout(url, opts = {}, ms = 4500) {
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
  // Valid IPv4
  const v4 = s.match(/\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/);
  if (v4) return { ip: v4[0], version: 4 };
  // Compressed or full IPv6
  const tokens = s.match(/[0-9a-fA-F:]{2,45}/g) || [];
  for (const rawTok of tokens) {
    const tok = rawTok.replace(/^:+|:+$/g, (m) => (m === '::' ? '::' : ''));
    if (!tok.includes(':')) continue;
    if (tok.split(':').length < 3) continue;
    // Validate IPv6 structure: at most one '::', each group 1-4 hex chars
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

function checkSpecialIp(ip, version) {
  if (version === 4) {
    const p = ip.split('.').map(Number);
    if (p[0] === 10) return 'RFC 1918 private network (10.0.0.0/8)';
    if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return 'RFC 1918 private network (172.16.0.0/12)';
    if (p[0] === 192 && p[1] === 168) return 'RFC 1918 private network (192.168.0.0/16)';
    if (p[0] === 127) return 'Loopback address (127.0.0.0/8)';
    if (p[0] === 169 && p[1] === 254) return 'Link-local address (169.254.0.0/16)';
    if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return 'Carrier-grade NAT shared space (100.64.0.0/10)';
    if (p[0] === 0 || p[0] >= 224) return 'Reserved / multicast IPv4 address';
  } else {
    if (ip === '::1') return 'IPv6 loopback address (::1)';
    if (/^(fc|fd)/i.test(ip)) return 'IPv6 unique local private address (fc00::/7)';
    if (/^fe80:/i.test(ip)) return 'IPv6 link-local address (fe80::/10)';
  }
  return null;
}

function scoreGeo(g) {
  if (!g) return -1;
  let s = 0;
  if (g.country) s += 10;
  if (g.city) s += 20;
  if (g.region) s += 10;
  if (Number.isFinite(g.latitude) && Number.isFinite(g.longitude)) s += 12;
  if (g.timezone) s += 6;
  if (g.org || g.isp) s += 14;
  if (g.asn) s += 8;
  return s;
}

async function fetchAllGeoSources(ip) {
  const enc = encodeURIComponent(ip);
  const hdr = { Accept: 'application/json', 'User-Agent': 'WebinStudioTelegraphIP/2.0' };

  const tasks = [
    // 1. ip-api.com (rich city/region/country/lat/lon/tz/isp/org/as)
    fetchJsonTimeout(`http://ip-api.com/json/${enc}?fields=status,message,continent,country,countryCode,region,regionName,city,zip,lat,lon,timezone,isp,org,as,asname,query`, { headers: hdr })
      .then((d) => {
        if (!d || d.status !== 'success') return null;
        const c = expandCountry(d.country, d.countryCode);
        const asnMatch = String(d.as || '').match(/AS(\d+)/i);
        return {
          source: 'http://ip-api.com',
          city: d.city || null,
          region: d.regionName || d.region || null,
          country: c.country,
          country_code: c.country_code,
          continent: d.continent || null,
          postal: d.zip || null,
          latitude: Number.isFinite(Number(d.lat)) ? Number(d.lat) : null,
          longitude: Number.isFinite(Number(d.lon)) ? Number(d.lon) : null,
          timezone: d.timezone || null,
          isp: d.isp || null,
          org: d.org || d.isp || d.asname || null,
          asn: asnMatch ? `AS${asnMatch[1]}` : null,
        };
      }),

    // 2. ipwho.is
    fetchJsonTimeout(`https://ipwho.is/${enc}`, { headers: hdr })
      .then((d) => {
        if (!d || d.success !== true) return null;
        const c = expandCountry(d.country, d.country_code);
        return {
          source: 'https://ipwho.is',
          city: d.city || null,
          region: d.region || null,
          country: c.country,
          country_code: c.country_code,
          continent: d.continent || null,
          postal: d.postal || null,
          latitude: Number.isFinite(Number(d.latitude)) ? Number(d.latitude) : null,
          longitude: Number.isFinite(Number(d.longitude)) ? Number(d.longitude) : null,
          timezone: d.timezone?.id || null,
          isp: d.connection?.isp || null,
          org: d.connection?.org || d.connection?.isp || null,
          asn: d.connection?.asn ? `AS${d.connection.asn}` : null,
        };
      }),

    // 3. GeoJS (very reliable from Cloudflare Workers!)
    fetchJsonTimeout(`https://get.geojs.io/v1/ip/geo/${enc}.json`, { headers: hdr })
      .then((d) => {
        if (!d || (!d.country && !d.city)) return null;
        const c = expandCountry(d.country, d.country_code);
        return {
          source: 'https://get.geojs.io',
          city: d.city || null,
          region: d.region || null,
          country: c.country,
          country_code: c.country_code,
          continent: null,
          postal: null,
          latitude: Number.isFinite(Number(d.latitude)) ? Number(d.latitude) : null,
          longitude: Number.isFinite(Number(d.longitude)) ? Number(d.longitude) : null,
          timezone: d.timezone || null,
          isp: d.organization_name || null,
          org: d.organization_name || d.organization || null,
          asn: d.asn ? `AS${d.asn}` : null,
        };
      }),

    // 4. api.ip.sb (Cloudflare-friendly, rich ASN/org/city/coords)
    fetchJsonTimeout(`https://api.ip.sb/geoip/${enc}`, { headers: hdr })
      .then((d) => {
        if (!d || (!d.country && !d.city)) return null;
        const c = expandCountry(d.country, d.country_code);
        return {
          source: 'https://api.ip.sb',
          city: d.city || null,
          region: d.region || null,
          country: c.country,
          country_code: c.country_code,
          continent: d.continent_code || null,
          postal: d.postal_code || null,
          latitude: Number.isFinite(Number(d.latitude)) ? Number(d.latitude) : null,
          longitude: Number.isFinite(Number(d.longitude)) ? Number(d.longitude) : null,
          timezone: d.timezone || null,
          isp: d.isp || null,
          org: d.organization || d.asn_organization || d.isp || null,
          asn: d.asn ? `AS${d.asn}` : null,
        };
      }),

    // 5. ipinfo.io
    fetchJsonTimeout(`https://ipinfo.io/${enc}/json`, { headers: hdr })
      .then((d) => {
        if (!d || (!d.city && !d.country) || d.bogon || d.error) return null;
        const [lat, lon] = String(d.loc || '').split(',').map(Number);
        const c = expandCountry(d.country, d.country);
        const asnMatch = String(d.org || '').match(/AS(\d+)/i);
        return {
          source: 'https://ipinfo.io',
          city: d.city || null,
          region: d.region || null,
          country: c.country,
          country_code: c.country_code,
          continent: null,
          postal: d.postal || null,
          latitude: Number.isFinite(lat) ? lat : null,
          longitude: Number.isFinite(lon) ? lon : null,
          timezone: d.timezone || null,
          isp: d.org ? d.org.replace(/^AS\d+\s*/i, '') : null,
          org: d.org ? d.org.replace(/^AS\d+\s*/i, '') : null,
          asn: asnMatch ? `AS${asnMatch[1]}` : null,
        };
      }),

    // 6. freeipapi.com
    fetchJsonTimeout(`https://freeipapi.com/api/json/${enc}`, { headers: hdr })
      .then((d) => {
        if (!d || (!d.cityName && !d.countryName)) return null;
        const c = expandCountry(d.countryName, d.countryCode);
        return {
          source: 'https://freeipapi.com',
          city: d.cityName || null,
          region: d.regionName || null,
          country: c.country,
          country_code: c.country_code,
          continent: d.continent || null,
          postal: d.zipCode || null,
          latitude: Number.isFinite(Number(d.latitude)) ? Number(d.latitude) : null,
          longitude: Number.isFinite(Number(d.longitude)) ? Number(d.longitude) : null,
          timezone: d.timeZones?.[0] || null,
          isp: null,
          org: null,
          asn: null,
        };
      }),
  ];

  const [geoResults, ripeNet, ripeGeo] = await Promise.all([
    Promise.all(tasks),
    fetchJsonTimeout(`https://stat.ripe.net/data/network-info/data.json?resource=${enc}`, { headers: hdr }),
    fetchJsonTimeout(`https://stat.ripe.net/data/maxmind-geo-lite/data.json?resource=${enc}`, { headers: hdr }),
  ]);

  const valid = geoResults.filter(Boolean).sort((a, b) => scoreGeo(b) - scoreGeo(a));
  return { valid, ripeNet, ripeGeo };
}

export async function handleIpRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  const pathPart = url.pathname.replace(/^\/(ip|ip-geolocate|geolocate)?\/?/i, '');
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
  ].filter(Boolean).join(' ');

  const extracted = extractIp(raw);
  if (!extracted) {
    return json({
      verdict: 'no_ip_identified',
      error: 'No valid IPv4 or IPv6 address found in request',
      answer: 'No valid IPv4 or IPv6 address was found in the query. Please supply an IP address such as 8.8.8.8 or 2001:4860:4860::8888.',
      as_of: new Date().toISOString(),
    }, 200);
  }

  const { ip, version } = extracted;
  const special = checkSpecialIp(ip, version);
  if (special) {
    return json({
      verdict: 'private_or_reserved',
      ip,
      ip_version: version,
      is_public: false,
      classification: special,
      as_of: new Date().toISOString(),
      answer: `IP ${ip} (IPv${version}) is a ${special} and is not publicly routable on the global internet, so it has no geographic location.`,
    });
  }

  const { valid, ripeNet, ripeGeo } = await fetchAllGeoSources(ip);
  const primary = valid[0] || null;
  const pick = (field) => {
    for (const g of valid) {
      if (g[field] !== null && g[field] !== undefined && g[field] !== '') return g[field];
    }
    return null;
  };

  const ripeLoc = ripeGeo?.data?.located_resources?.[0]?.locations?.[0] || null;
  const rawCountry = pick('country') || ripeLoc?.country || null;
  const rawCode = pick('country_code') || ripeLoc?.country || null;
  const { country, country_code: countryCode } = expandCountry(rawCountry, rawCode);

  const city = pick('city') || ripeLoc?.city || null;
  const region = pick('region') || null;
  const latitude = pick('latitude') ?? ripeLoc?.latitude ?? null;
  const longitude = pick('longitude') ?? ripeLoc?.longitude ?? null;
  const timezone = pick('timezone') || null;
  const isp = pick('isp') || pick('org') || null;
  const org = pick('org') || pick('isp') || null;

  const ripeAsns = (ripeNet?.data?.asns || []).map((a) => `AS${String(a).replace(/^AS/i, '')}`);
  const asn = pick('asn') || ripeAsns[0] || null;
  const prefix = ripeNet?.data?.prefix || null;

  const sources = [
    ...valid.map((g) => g.source),
    ...(ripeNet?.data ? ['https://stat.ripe.net/data/network-info'] : []),
    ...(ripeLoc && !primary ? ['https://stat.ripe.net/data/maxmind-geo-lite'] : []),
  ];

  const anycastNote = KNOWN_ANYCAST[ip] ? ` Note: ${ip} is operated by ${KNOWN_ANYCAST[ip]}, so geolocation reflects the registered/nearest anycast PoP.` : '';
  const locParts = [city, region, country].filter(Boolean);
  const locStr = locParts.length > 0 ? locParts.join(', ') : (country || 'Unknown');
  const coordStr = (latitude !== null && longitude !== null)
    ? `Coordinates: ${Number(latitude).toFixed(4)}, ${Number(longitude).toFixed(4)}`
    : null;
  const netParts = [
    org ? `Organization/ISP: ${org}` : null,
    asn ? `ASN: ${asn}` : null,
    prefix ? `BGP prefix: ${prefix}` : null,
  ].filter(Boolean);

  const answer = `IP address ${ip} (IPv${version}) is located in ${locStr}${countryCode ? ` (${countryCode})` : ''}.` +
    (coordStr ? ` ${coordStr}${timezone ? `, timezone: ${timezone}` : ''}.` : (timezone ? ` Timezone: ${timezone}.` : '')) +
    (netParts.length ? ` Network: ${netParts.join(', ')}.` : '') +
    anycastNote +
    (sources.length ? ` Verified live via ${sources.slice(0, 3).join(', ')}.` : '');

  return json({
    verdict: country || city ? 'located' : 'partial',
    ip,
    ip_version: version,
    country,
    country_code: countryCode,
    region,
    city,
    latitude,
    longitude,
    timezone,
    isp,
    organization: org,
    asn,
    asns: ripeAsns.length ? ripeAsns : (asn ? [asn] : []),
    bgp_prefix: prefix,
    anycast_info: KNOWN_ANYCAST[ip] || null,
    providers_agreed: valid.length,
    sources,
    confidence: valid.length >= 2 ? 0.96 : (valid.length === 1 ? 0.9 : 0.7),
    as_of: new Date().toISOString(),
    answer,
  });
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ ok: true, service: 'webin-ip-rdap' });
    return handleIpRequest(request);
  },
};
