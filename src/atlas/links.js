/** Outbound links and share messages. Everything is URL-encoded; nothing is sent automatically and no flight prices are ever shown. */
export const flightsQuery = (from, city, country) => `Flights from ${from} to ${city}${country && !city.includes(country) ? ' ' + country : ''}`.replace(/\s+/g, ' ').trim();
export const flightsUrl = (from, city, country) => `https://www.google.com/search?q=${encodeURIComponent(from ? flightsQuery(from, city, country) : `Flights to ${city}${country ? ' ' + country : ''}`)}`;
export const mapsUrl = (lat, lng) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat.toFixed(5)},${lng.toFixed(5)}`)}`;
export const whatsappUrl = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;

const r5 = (v) => (+v).toFixed(4);
/** Link that reopens Earth at the exact spot (coordinates + visible radius) without a backend. */
export function placeLink(origin, { lat, lng, viewKm = 50, name = '', country = '' }) {
  const q = new URLSearchParams({ place: `${r5(lat)},${r5(lng)}`, z: String(Math.round(viewKm)), n: name.slice(0, 80), c: country.slice(0, 60) });
  return `${origin}/#${q.toString()}`;
}
export const dailyLink = (origin, date, bv, cat = '') => `${origin}/#${new URLSearchParams({ daily: date, ...(cat ? { cat } : {}), bv: String(bv) }).toString()}`;
/** -> {kind:'place',lat,lng,viewKm,name,country} | {kind:'daily',date,bv} | null. Strictly validated: it comes from untrusted URLs. */
export function parseHash(hash) {
  const q = new URLSearchParams(String(hash ?? '').replace(/^#/, ''));
  if (q.has('place')) {
    const m = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(q.get('place') ?? ''); if (!m) return null;
    const lat = +m[1], lng = +m[2], z = +(q.get('z') ?? 50); if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { kind: 'place', lat, lng, viewKm: Number.isFinite(z) ? Math.min(20000, Math.max(0.2, z)) : 50, name: (q.get('n') ?? '').slice(0, 80), country: (q.get('c') ?? '').slice(0, 60) };
  }
  if (q.has('daily')) { const d = q.get('daily'); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null; const cat = q.get('cat') ?? ''; return { kind: 'daily', date: d, bv: +(q.get('bv') ?? 0) || 0, cat: ['geoguessr', 'cuisine', 'nature', 'mix'].includes(cat) ? cat : '' }; }
  return null;
}
export const placeMessage = (name, country, link, maps) => `Hey, I just discovered ${name}${country && !name.includes(country) ? ' in ' + country : ''} while exploring Earth 🌍\n\nLook at this place!\n${link}\n${maps}`;
export const resultsMessage = ({ correct, total, discovered, wishlisted }, link) => `How well do you know Earth? 🌍\n\n${correct}/${total} correct today.\n${discovered} new place${discovered === 1 ? '' : 's'} discovered, ${wishlisted} added to my travel wishlist.\n\nThink you can beat me?\n${link}`;

/* ---- accommodation + QR ---------------------------------------------------------------------------------------------------------------- */
const slug = (s) => encodeURIComponent(String(s ?? '').trim().replace(/\s+/g, '-'));
/** Airbnb's public search path is /s/<Place>--<Country>/homes (HTTP status verified; results are JS-rendered so content cannot be checked). */
export const airbnbUrl = (town, country) => `https://www.airbnb.com/s/${slug(town)}${country ? '--' + slug(country) : ''}/homes`;
export const airbnbFallbackUrl = (town, country) => `https://www.google.com/search?q=${encodeURIComponent(`Airbnb accommodation in ${town}${country ? ' ' + country : ''}`)}`;
/** The documented Google Maps URL format, exact 4-decimal coordinates (about 10 m): used for QR codes. */
export const mapsQrUrl = (lat, lng) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat.toFixed(4)},${lng.toFixed(4)}`)}`;
export const dailyChallengeLink = (origin, date, bv, cat) => `${origin}/#${new URLSearchParams({ daily: date, cat, bv: String(bv) }).toString()}`;
export const challengeMessage = ({ correct, total, cat, date }, link) => `Where on earth is this? 🌍\n\nI got ${correct}/${total} today (${cat}).\nThink you can beat me? Same three questions:\n${link}`;
export const flagMessage = (name, country, link, maps) => `Look what I just found while exploring Earth 🌍\n\n${name}${country && !name.includes(country) ? ', ' + country : ''}\n${maps}\n\nSee it on Earth: ${link}`;
