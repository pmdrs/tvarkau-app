// Reverse geocoding via OpenStreetMap Nominatim (1 req/s policy, identifying User-Agent).
let last = 0;

export async function reverseGeocode(lat, lon) {
  if (lat == null || lon == null) return null;
  const wait = 1100 - (Date.now() - last);
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  last = Date.now();
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=lt&lat=${lat}&lon=${lon}`;
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'tvarkau-app/1.0 (self-hosted)' } });
    const a = (await r.json()).address || {};
    const street = a.road || a.pedestrian || a.footway || a.residential || '';
    const city = a.city || a.town || a.village || '';
    return [street && a.house_number ? `${street} ${a.house_number}` : street, city].filter(Boolean).join(', ') || null;
  } catch {
    return null;
  }
}

// Forward geocoding through tvarkaumiesta.lt's own endpoint (Google behind it), so a typed
// address is checked the same way the site checks it. It works without a session, so the
// user token is deliberately not sent.
// Returns { address: "Antakalnio g. 114, Vilnius", full, lat, lon, city, houseNumber, ok, problem } or null when unreachable.
export async function geocodeAddress(address) {
  const q = typeof address === 'string' ? address.trim() : '';
  if (!q || q.length > 200) return null;
  try {
    const r = await fetch('https://tvarkaumiesta.lt/api/geocoding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'forward', address: /vilni/i.test(q) ? q : `${q}, Vilnius` }),
    });
    if (!r.ok) return null;
    const g = await r.json();
    if (typeof g?.formattedAddress !== 'string' || !Number.isFinite(g.latitude)) return null;
    // "Gurių g. 149, 02121 Vilnius, Lietuva" / "Antakalnio g. 114, Vilnius, 10200 Vilniaus m. sav., Lietuva"
    const parts = g.formattedAddress.split(',').map(s => s.trim())
      .filter(s => s && s !== 'Lietuva' && !/\bsav\.$/.test(s))
      .map(s => s.replace(/^(LT-)?\d{5}\s+/, ''));
    const [street = '', city = ''] = parts.length > 1 ? parts : ['', parts[0] || ''];
    const houseNumber = /\d/.test(street);
    const problem = !street ? 'Adresas nerastas – patikrinkite gatvės pavadinimą.'
      : city !== 'Vilnius' ? `Adresas ne Vilniuje (${city || 'miestas nežinomas'}).`
      : null;
    return { address: [street, city].filter(Boolean).join(', '), full: g.formattedAddress, lat: g.latitude, lon: g.longitude, city, houseNumber, ok: !problem, problem };
  } catch {
    return null;
  }
}

// Metres between two WGS84 points (equirectangular is plenty at street scale).
export function distanceM(lat1, lon1, lat2, lon2) {
  const k = Math.PI / 180;
  const x = (lon2 - lon1) * k * Math.cos(((lat1 + lat2) / 2) * k);
  return Math.round(Math.hypot(x, (lat2 - lat1) * k) * 6371000);
}
