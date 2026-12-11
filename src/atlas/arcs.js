/** Illustrative travel arcs between visited countries: a minimum spanning tree plus a few short extras. Not the user's real flights. */
const D2R = Math.PI / 180;
export function gcDistance(a, b) { const s = Math.sin((b.lat - a.lat) * D2R / 2) ** 2 + Math.cos(a.lat * D2R) * Math.cos(b.lat * D2R) * Math.sin((b.lng - a.lng) * D2R / 2) ** 2; return 2 * Math.asin(Math.min(1, Math.sqrt(s))); }
/** nodes: [{name,lat,lng}] -> edges [[i,j]], sparse (never all pairs): MST + for every second node its nearest non-neighbour. Deterministic. */
export function buildNetwork(nodes) {
  const n = nodes.length; if (n < 2) return [];
  const order = nodes.map((_, i) => i).sort((a, b) => (nodes[a].name < nodes[b].name ? -1 : 1)), inTree = new Set([order[0]]), edges = [], key = (i, j) => (i < j ? `${i}-${j}` : `${j}-${i}`), have = new Set();
  while (inTree.size < n) {
    let best = null;
    for (const i of inTree) for (const j of order) { if (inTree.has(j)) continue; const d = gcDistance(nodes[i], nodes[j]); if (!best || d < best.d) best = { i, j, d }; }
    inTree.add(best.j); edges.push([best.i, best.j]); have.add(key(best.i, best.j));
  }
  if (n >= 4) order.forEach((i, k) => {
    if (k % 2) return; let best = null;
    for (const j of order) { if (j === i || have.has(key(i, j))) continue; const d = gcDistance(nodes[i], nodes[j]); if (!best || d < best.d) best = { j, d }; }
    if (best) { edges.push([i, best.j]); have.add(key(i, best.j)); }
  });
  return edges;
}
const toVec = (p) => { const a = p.lat * D2R, b = p.lng * D2R; return [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)]; };
/** Great-circle point at fraction t, as {lat,lng,lift}; lift (0..h) raises the arc off the surface so it reads as a flight path. */
export function arcPoint(a, b, t, h = 0.06) {
  const A = toVec(a), B = toVec(b), d = Math.max(1e-6, Math.acos(Math.min(1, Math.max(-1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2])))), s = Math.sin(d);
  const k1 = Math.sin((1 - t) * d) / s, k2 = Math.sin(t * d) / s, v = [k1 * A[0] + k2 * B[0], k1 * A[1] + k2 * B[1], k1 * A[2] + k2 * B[2]];
  return { lat: Math.asin(Math.min(1, Math.max(-1, v[1]))) / D2R, lng: Math.atan2(v[0], v[2]) / D2R, lift: Math.sin(Math.PI * t) * h * Math.min(1, d / 1.2) };
}
