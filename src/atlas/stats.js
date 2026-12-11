/** Personal statistics from local datasets only. Virtual exploration (discoveries, wishlist) and real travel (visited) are never mixed. */
export const INHABITED_CONTINENTS = ['Africa', 'Asia', 'Europe', 'North America', 'Oceania', 'South America'];

/** data = countries.json: { countries: {name: rec}, missingFromAtlas?: {name: rec} }. Returns a lookup over every known record. */
export function makeMeta(data, extra = null) {
  const m = { ...(data.missingFromAtlas ?? {}), ...data.countries };
  if (extra?.countries) for (const [k, v] of Object.entries(extra.countries)) if (m[k]) m[k] = { ...m[k], ...v };
  return m;
}
const R = 6371, D2R = Math.PI / 180;
const hav = (a, b) => { const s = Math.sin((b.lat - a.lat) * D2R / 2) ** 2 + Math.cos(a.lat * D2R) * Math.cos(b.lat * D2R) * Math.sin((b.lng - a.lng) * D2R / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(s))); };
const MILESTONES = [10, 25, 50, 75, 100, 150, 195];
const top = (counts) => { let best = null; for (const [k, n] of Object.entries(counts)) if (!best || n > best.n || (n === best.n && k < best.k)) best = { k, n }; return best ? { name: best.k, count: best.n } : null; };
const tally = (arr) => arr.reduce((o, k) => (k ? ((o[k] = (o[k] || 0) + 1), o) : o), {});

export function discoveryStats(history, meta) {
  const cont = (c) => meta[c]?.continent ?? null;
  const countries = new Set(history.map((h) => h.country).filter((c) => meta[c]));
  const continents = new Set([...countries].map(cont).filter(Boolean));
  const sorted = [...history].sort((a, b) => b.lat - a.lat);
  return {
    places: history.length, countries: countries.size, continents: continents.size, continentList: [...continents].sort(),
    northernmost: sorted[0] ? { name: sorted[0].name, lat: sorted[0].lat } : null, southernmost: sorted.length ? { name: sorted.at(-1).name, lat: sorted.at(-1).lat } : null,
    mostExploredRegion: top(tally(history.map((h) => cont(h.country)))), topCategory: top(tally(history.map((h) => h.category).filter(Boolean))),
  };
}
export function wishlistStats(wishlist, meta) {
  const countries = new Set(wishlist.map((w) => w.country).filter((c) => meta[c])), conts = wishlist.map((w) => meta[w.country]?.continent);
  return { saved: wishlist.length, countries: countries.size, continents: new Set(conts.filter(Boolean)).size, topRegion: top(tally(conts)) };
}
/** Counting convention: 195 = 193 UN members + 2 UN observer states; territories are tracked on their own line. */
export function travelStats(visited, meta) {
  const all = Object.entries(meta), counted = all.filter(([, r]) => r.counts), vset = new Set(visited);
  const v = counted.filter(([n]) => vset.has(n)), territories = visited.filter((n) => meta[n] && !meta[n].counts);
  const total = counted.length, pop = (list) => list.reduce((s, [, r]) => s + (r.population ?? 0), 0), worldPop = pop(counted), visitedPop = pop(v);
  const conts = new Set(v.map(([, r]) => r.continent)), langs = new Set(v.flatMap(([, r]) => r.languages ?? [])), curr = new Set(v.flatMap(([, r]) => r.currencies ?? []));
  return {
    visited: v.length, total, percent: total ? (v.length / total) * 100 : 0, remaining: total - v.length, territories: territories.length,
    continents: INHABITED_CONTINENTS.filter((c) => conts.has(c)), continentCount: INHABITED_CONTINENTS.filter((c) => conts.has(c)).length,
    languages: langs.size, currencies: curr.size, populationPercent: worldPop ? (visitedPop / worldPop) * 100 : 0, ...extraTravel(v, counted),
  };
}

/** Statistics that need the extra dataset (area, capitals, scripts, geography). Anything not reliably available is null and the UI omits it. */
function extraTravel(v, counted) {
  const has = (r) => r.landlocked != null, withArea = (list) => list.filter(([, r]) => Number.isFinite(r.areaKm2)), scripts = new Set(v.flatMap(([, r]) => r.scripts ?? []));
  const area = withArea(counted), areaTot = area.reduce((s, [, r]) => s + r.areaKm2, 0), av = withArea(v), areaVis = av.reduce((s, [, r]) => s + r.areaKm2, 0);
  const caps = v.filter(([, r]) => r.capital && Number.isFinite(r.capital.lat)); let furthest = null;
  for (let i = 0; i < caps.length; i++) for (let j = i + 1; j < caps.length; j++) { const d = hav(caps[i][1].capital, caps[j][1].capital); if (!furthest || d > furthest.km) furthest = { a: caps[i][0], b: caps[j][0], km: Math.round(d) }; }
  const sorted = [...av].sort((a, b) => b[1].areaKm2 - a[1].areaKm2), n = v.length, next = MILESTONES.find((m) => m > n);
  return {
    islands: v.some(([, r]) => r.island != null) || n === 0 ? v.filter(([, r]) => r.island).length : null, landlocked: v.length === 0 || v.some(([, r]) => has(r)) ? v.filter(([, r]) => r.landlocked).length : null,
    scripts: scripts.size || null, areaPercent: areaTot && av.length ? (areaVis / areaTot) * 100 : null,
    largest: sorted.length ? `${sorted[0][0]} (${Math.round(sorted[0][1].areaKm2).toLocaleString('en')} km²)` : null, smallest: sorted.length > 1 ? `${sorted.at(-1)[0]} (${Math.round(sorted.at(-1)[1].areaKm2).toLocaleString('en')} km²)` : null,
    furthest, nextMilestone: next ? { at: next, left: next - n } : null,
  };
}
/** Deterministic, never-hardcoded personal statements; picks the most interesting few. Empty when there is nothing real to say. */
export function footprintLines(t, d) {
  const L = [];
  if (t.visited > 0) {
    L.push({ w: 5, s: `I've seen ${t.percent.toFixed(1)}% of the world's countries.` }, { w: 4, s: `${t.visited} down. ${t.remaining} to go.` });
    if (t.populationPercent >= 1) L.push({ w: 4, s: `My destinations are home to ${Math.round(t.populationPercent)}% of humanity.` });
    if (t.languages >= 2) L.push({ w: 3, s: `My travel map spans ${t.languages} official languages.` });
    if (t.continentCount >= 2) L.push({ w: 3, s: `${t.continentCount} of 6 inhabited continents visited.` });
    if (t.furthest) L.push({ w: 2, s: `${t.furthest.a} and ${t.furthest.b} are ${t.furthest.km.toLocaleString('en')} km apart.` });
  }
  if (d.places > 0) L.push({ w: 2, s: `${d.places} place${d.places === 1 ? '' : 's'} discovered across ${d.countries} countr${d.countries === 1 ? 'y' : 'ies'}.` });
  return L.sort((a, b) => b.w - a.w).slice(0, 4).map((x) => x.s);
}
