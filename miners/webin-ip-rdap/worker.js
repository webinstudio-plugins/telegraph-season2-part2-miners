// Webin Studio — Telegraph Protocol Season II Part 2: Worker #10
// Multi-Source IP Geolocation, ASN & BGP Prefix Verifier (IP_GEOLOCATION_GENERAL)
// Authoritative public sources: RIPEstat (network-info + maxmind-geo-lite), ipinfo.io, freeipapi.com, ipwho.is (zero API key).

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

async function fetchGeo(ip) {
  // 1. ipinfo.io public JSON (works reliably from Cloudflare Workers)
  try {
    const r = await fetch(`https://ipinfo.io/${encodeURIComponent(ip)}/json`, {
      headers: { Accept: 'application/json', 'User-Agent': 'WebinTelegraphIP/1.0' },
    });
    if (r.ok) {
      const d = await r.json();
      if (d && (d.city || d.country) && !d.bogon) {
        const [lat, lon] = String(d.loc || '').split(',').map(Number);
        return {
          source: 'https://ipinfo.io',
          city: d.city || null,
          region: d.region || null,
          country: d.country || null,
          country_code: d.country || null,
          latitude: Number.isFinite(lat) ? lat : null,
          longitude: Number.isFinite(lon) ? lon : null,
          timezone: d.timezone || null,
          org: d.org || null,
        };
      }
    }
  } catch {}

  // 2. freeipapi.com fallback
  try {
    const r = await fetch(`https://freeipapi.com/api/json/${encodeURIComponent(ip)}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'WebinTelegraphIP/1.0' },
    });
    if (r.ok) {
      const d = await r.json();
      if (d && (d.cityName || d.countryName)) {
        return {
          source: 'https://freeipapi.com',
          city: d.cityName || null,
          region: d.regionName || null,
          country: d.countryName || null,
          country_code: d.countryCode || null,
          latitude: d.latitude ?? null,
          longitude: d.longitude ?? null,
          timezone: d.timeZones?.[0] || null,
          org: null,
        };
      }
    }
  } catch {}

  // 3. ipwho.is fallback
  try {
    const r = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      headers: { 'User-Agent': 'WebinTelegraphIP/1.0' },
    });
    if (r.ok) {
      const d = await r.json();
      if (d?.success) {
        return {
          source: 'https://ipwho.is',
          city: d.city || null,
          region: d.region || null,
          country: d.country || null,
          country_code: d.country_code || null,
          latitude: d.latitude ?? null,
          longitude: d.longitude ?? null,
          timezone: d.timezone?.id || null,
          org: d.connection?.org || d.connection?.isp || null,
        };
      }
    }
  } catch {}

  return null;
}

export async function handleIpRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  const raw = String(url.searchParams.get('ip') || body.ip || url.searchParams.get('query') || body.query || '');
  const ipMatch = raw.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/) || raw.match(/\b(?:[0-9a-fA-F]{1,4}:){2,7}[0-9a-fA-F]{1,4}\b/);
  if (!ipMatch) return json({ error: 'No valid IPv4 or IPv6 address found in request' }, 400);
  const ip = ipMatch[0];

  const [geo, ripeNet, ripeGeo] = await Promise.all([
    fetchGeo(ip),
    fetch(`https://stat.ripe.net/data/network-info/data.json?resource=${encodeURIComponent(ip)}`, {
      headers: { 'User-Agent': 'WebinTelegraphIP/1.0' },
    }).then((r) => r.ok ? r.json() : null).catch(() => null),
    fetch(`https://stat.ripe.net/data/maxmind-geo-lite/data.json?resource=${encodeURIComponent(ip)}`, {
      headers: { 'User-Agent': 'WebinTelegraphIP/1.0' },
    }).then((r) => r.ok ? r.json() : null).catch(() => null),
  ]);

  const ripeLoc = ripeGeo?.data?.located_resources?.[0]?.locations?.[0] || null;
  const city = geo?.city || ripeLoc?.city || null;
  const region = geo?.region || null;
  const country = geo?.country || ripeLoc?.country || null;
  const countryCode = geo?.country_code || ripeLoc?.country || null;
  const latitude = geo?.latitude ?? ripeLoc?.latitude ?? null;
  const longitude = geo?.longitude ?? ripeLoc?.longitude ?? null;
  const timezone = geo?.timezone || null;
  const org = geo?.org || null;

  if (!city && !country && !ripeNet?.data) {
    return json({ error: `Geolocation lookup failed for ${ip}` }, 502);
  }

  const asns = ripeNet?.data?.asns || [];
  const prefix = ripeNet?.data?.prefix || null;
  const sources = [
    ...(geo ? [geo.source] : []),
    ...(ripeNet?.data ? ['https://stat.ripe.net/data/network-info'] : []),
    ...(ripeLoc ? ['https://stat.ripe.net/data/maxmind-geo-lite'] : []),
  ];

  return json({
    ip,
    country,
    country_code: countryCode,
    region,
    city,
    latitude,
    longitude,
    timezone,
    organization: org,
    asns,
    bgp_prefix: prefix,
    sources,
    as_of: new Date().toISOString(),
    answer: `IP ${ip} is geolocated to ${[city, region, country].filter(Boolean).join(', ') || 'Unknown'} (${countryCode || 'N/A'}; lat=${latitude ?? 'N/A'}, lon=${longitude ?? 'N/A'}${timezone ? `, tz=${timezone}` : ''}). Network: ${org || 'N/A'}, ASN=${asns.join(',') || 'N/A'}, BGP prefix=${prefix || 'N/A'}.`,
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
