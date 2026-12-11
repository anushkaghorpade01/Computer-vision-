/** Answer validation against real boundaries under the crosshair. geo: { countryAt, adminAt, countryByName, adminByName } (see geo.js). */
const R = 6371, D2R = Math.PI / 180;
export function haversineKm(a, b) {
  const dLat = (b.lat - a.lat) * D2R, dLng = (b.lng - a.lng) * D2R, s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * D2R) * Math.cos(b.lat * D2R) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}
const COAST_KM = 25;     // 50 m boundary data and a coastline pick: a guess this close to an accepted area's outline still counts
/** True if the point lies within COAST_KM of any edge of the area's outer rings (point-to-segment distance, local flat approximation). */
function nearBoundary(rec, p) {
  if (!rec) return false;
  const kx = Math.cos(p.lat * D2R) * 111.19, ky = 111.19;
  for (const poly of rec.polys) {
    const ring = poly[0]; let lo = 1e9, hi = -1e9, w = 1e9, e = -1e9; for (const [x, y] of ring) { if (y < lo) lo = y; if (y > hi) hi = y; if (x < w) w = x; if (x > e) e = x; }
    const m = 0.6; if (p.lat < lo - m || p.lat > hi + m || p.lng < w - m / Math.max(0.2, Math.cos(p.lat * D2R)) || p.lng > e + m / Math.max(0.2, Math.cos(p.lat * D2R))) continue;
    for (let i = 1; i < ring.length; i++) {
      const ax = (ring[i - 1][0] - p.lng) * kx, ay = (ring[i - 1][1] - p.lat) * ky, bx = (ring[i][0] - p.lng) * kx, by = (ring[i][1] - p.lat) * ky, dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
      const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0, ex = ax + t * dx, ey = ay + t * dy;
      if (Math.hypot(ex, ey) <= COAST_KM) return true;
    }
  }
  return false;
}
/** -> { correct, granularity, distanceKm (to the destination), hit:{country,admin}|null, label } */
export function evaluate(q, guess, geo) {
  const dest = q.dest, a = q.answer, distanceKm = Math.round(haversineKm(guess, dest));
  const country = geo.countryAt(guess.lat, guess.lng)?.name ?? null;
  const admin = country && geo.adminAt ? geo.adminAt(guess.lat, guess.lng, country)?.name ?? null : null;
  let correct = false;
  if (a.granularity === 'country') {
    correct = !!country && (a.countries ?? []).includes(country);
    if (!correct && !country) correct = (a.countries ?? []).some((n) => nearBoundary(geo.countryByName(n), guess));
  } else if (a.granularity === 'admin') {
    const list = a.admins ?? [], hit = list.some((x) => x.name === admin && x.country === country);
    correct = hit || (!admin && list.some((x) => nearBoundary(geo.adminByName(x.name, x.country), guess)));
  } else if (a.granularity === 'point') correct = (a.points ?? []).some((p) => haversineKm(guess, p) <= p.radiusKm);
  const label = admin && country ? `${admin}, ${country}` : country ?? 'open ocean';
  return { correct, granularity: a.granularity, distanceKm, hit: { country, admin }, label };
}
export const granularityNote = (q) => ({ country: 'Answer at country level', admin: 'Answer at state or province level', point: `Answer within about ${Math.max(...(q.answer.points ?? [{ radiusKm: 100 }]).map((p) => p.radiusKm))} km` }[q.answer.granularity]);
