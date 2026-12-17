// Webin Studio — Telegraph Protocol Season II Part 2: Worker #9
// Global Open-Meteo Forecast & Severe Weather Alert Oracle
// Intents: WEATHER_FORECAST_GENERAL, STORM_ALERT_GENERAL
// Authoritative free sources: Open-Meteo Global Geocoding + Forecast API + NOAA/NWS Alerts (for US coords).

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
};

const WMO_LABELS = {
  0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
  45: 'Fog', 48: 'Depositing rime fog', 51: 'Light drizzle', 53: 'Moderate drizzle',
  55: 'Dense drizzle', 61: 'Slight rain', 63: 'Moderate rain', 65: 'Heavy rain',
  71: 'Slight snow', 73: 'Moderate snow', 75: 'Heavy snow', 80: 'Rain showers',
  81: 'Moderate rain showers', 82: 'Violent rain showers', 95: 'Thunderstorm',
  96: 'Thunderstorm with slight hail', 99: 'Thunderstorm with heavy hail',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

function extractLocation(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/(?:for|in|at)\s+([A-Za-z][A-Za-z\s,.-]{1,45}?)(?:\?|$|\s+(?:over|for|today|tomorrow|right now|next|including))/i);
  return (m ? m[1] : s).replace(/[?!]+$/, '').trim();
}

export async function handleWeatherRequest(request) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch {}
  }

  let lat = url.searchParams.get('lat') || body.lat;
  let lon = url.searchParams.get('lon') || body.lon;
  let placeName = url.searchParams.get('location') || url.searchParams.get('city') || body.location || body.city || '';
  const q = String(url.searchParams.get('query') || body.query || '');
  if (!placeName && q) placeName = extractLocation(q);
  let countryCode = null;

  if (!lat || !lon) {
    const searchCity = (placeName || 'Reykjavik').split(',')[0].trim();
    const rg = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(searchCity)}&count=3&language=en&format=json`);
    if (!rg.ok) return json({ error: 'Geocoding upstream failed' }, 502);
    const gd = await rg.json();
    const hit = gd?.results?.[0];
    if (!hit) return json({ error: `Could not resolve location '${searchCity}'` }, 404);
    lat = hit.latitude;
    lon = hit.longitude;
    placeName = `${hit.name}, ${hit.country}`;
    countryCode = hit.country_code;
  }

  const rf = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_gusts_10m` +
    `&hourly=temperature_2m,precipitation_probability,precipitation,wind_speed_10m,wind_gusts_10m,weather_code` +
    `&forecast_days=2&timezone=auto`
  );
  if (!rf.ok) return json({ error: 'Open-Meteo forecast failed' }, 502);
  const fd = await rf.json();

  const h = fd.hourly || {};
  const next24Temps = (h.temperature_2m || []).slice(0, 24);
  const next24PrecipProb = (h.precipitation_probability || []).slice(0, 24);
  const next24Wind = (h.wind_speed_10m || []).slice(0, 24);
  const next24Gusts = (h.wind_gusts_10m || []).slice(0, 24);
  const next24Codes = (h.weather_code || []).slice(0, 24);

  const minTempC = next24Temps.length ? Math.min(...next24Temps) : null;
  const maxTempC = next24Temps.length ? Math.max(...next24Temps) : null;
  const maxPrecipProb = next24PrecipProb.length ? Math.max(...next24PrecipProb) : null;
  const maxWindKmh = next24Wind.length ? Math.max(...next24Wind) : null;
  const maxGustKmh = next24Gusts.length ? Math.max(...next24Gusts) : null;
  const hasSevereCode = next24Codes.some((c) => c >= 82 || c >= 95);

  let nwsAlerts = [];
  if (countryCode === 'US' || (Number(lat) >= 18 && Number(lat) <= 72 && Number(lon) >= -170 && Number(lon) <= -65)) {
    try {
      const ra = await fetch(`https://api.weather.gov/alerts/active?point=${Number(lat).toFixed(4)},${Number(lon).toFixed(4)}`, {
        headers: { 'User-Agent': 'WebinStudioWeather/1.0 (apdlvmfapap@gmail.com)', Accept: 'application/geo+json' },
      });
      if (ra.ok) {
        const ad = await ra.json();
        nwsAlerts = (ad.features || []).slice(0, 5).map((f) => ({
          event: f.properties?.event,
          severity: f.properties?.severity,
          urgency: f.properties?.urgency,
          headline: f.properties?.headline,
          expires: f.properties?.expires,
        }));
      }
    } catch {}
  }

  const stormRisk = nwsAlerts.length > 0 || hasSevereCode || (maxGustKmh !== null && maxGustKmh >= 65) ? 'ELEVATED' : 'LOW';
  const curCode = fd.current?.weather_code;

  return json({
    location: placeName,
    latitude: Number(lat),
    longitude: Number(lon),
    timezone: fd.timezone,
    current: {
      temperature_c: fd.current?.temperature_2m,
      humidity_pct: fd.current?.relative_humidity_2m,
      wind_speed_kmh: fd.current?.wind_speed_10m,
      wind_gusts_kmh: fd.current?.wind_gusts_10m,
      condition: WMO_LABELS[curCode] || `WMO-${curCode}`,
    },
    next_24h: {
      temp_min_c: minTempC,
      temp_max_c: maxTempC,
      max_precipitation_probability_pct: maxPrecipProb,
      max_wind_speed_kmh: maxWindKmh,
      max_wind_gust_kmh: maxGustKmh,
    },
    storm_risk: stormRisk,
    active_nws_alerts: nwsAlerts,
    sources: ['https://api.open-meteo.com/v1/forecast', ...(nwsAlerts.length ? ['https://api.weather.gov/alerts/active'] : [])],
    as_of: new Date().toISOString(),
    answer: `24-hour forecast for ${placeName} (${Number(lat).toFixed(2)}, ${Number(lon).toFixed(2)}): temperature ${minTempC}°C to ${maxTempC}°C (currently ${fd.current?.temperature_2m}°C, ${WMO_LABELS[curCode] || 'N/A'}), max precipitation probability ${maxPrecipProb}%, max wind ${maxWindKmh} km/h (gusts ${maxGustKmh} km/h). Severe storm risk: ${stormRisk}${nwsAlerts.length ? ` (${nwsAlerts.length} active NWS alerts: ${nwsAlerts.map((a) => a.event).join(', ')})` : ''}.`,
  });
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(request.url);
    if (url.pathname === '/health') return json({ ok: true, service: 'webin-weather-meteo' });
    return handleWeatherRequest(request);
  },
};
