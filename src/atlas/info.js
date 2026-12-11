/**
 * Discovery information, fetched only when a discovery is confirmed (never while the Earth moves).
 * Place/region/country come from the local boundary + places datasets; the short description comes from Wikipedia's public REST API
 * (CC BY-SA) and is shown with its source. If nothing reliable is found we show the coordinates and geographic context only: nothing is invented.
 */
const R = 6371, D2R = Math.PI / 180;
const hav = (a, b) => { const s = Math.sin((b.lat - a.lat) * D2R / 2) ** 2 + Math.cos(a.lat * D2R) * Math.cos(b.lat * D2R) * Math.sin((b.lng - a.lng) * D2R / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(s))); };
const WIKI = 'https://en.wikipedia.org';

/** First two sentences, trimmed. */
export function shorten(text, maxChars = 330) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim(); if (!t) return '';
  const parts = t.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [t]; let out = '';
  for (const p of parts) { if ((out + p).length > maxChars && out) break; out += p; if (out.split(/[.!?]\s/).length > 2) break; }
  return (out || t).trim().slice(0, maxChars + 40);
}
export function createInfo({ geoIndex, fetchImpl = (...a) => globalThis.fetch(...a), storage = null, timeoutMs = 6000 } = {}) {
  const mem = new Map(); const CKEY = 'somewhere.infocache.v1';
  if (storage) { try { for (const [k, v] of Object.entries(JSON.parse(storage.getItem(CKEY) ?? '{}'))) mem.set(k, v); } catch { /* ignore */ } }
  const persist = () => { if (!storage) return; try { const o = {}; for (const [k, v] of [...mem].slice(-150)) o[k] = v; storage.setItem(CKEY, JSON.stringify(o)); } catch { /* quota */ } };
  const get = async (url) => {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeoutMs);
    try { const r = await fetchImpl(url, { signal: ctl.signal }); if (!r.ok) throw new Error(String(r.status)); return await r.json(); } finally { clearTimeout(t); }
  };
  async function wikiFor(lat, lng, viewKm, names) {
    const radius = Math.round(Math.min(10000, Math.max(1000, viewKm * 150)));
    const g = await get(`${WIKI}/w/api.php?action=query&list=geosearch&gscoord=${lat.toFixed(5)}%7C${lng.toFixed(5)}&gsradius=${radius}&gslimit=10&format=json&origin=*`);
    const hits = (g.query?.geosearch ?? []).filter((h) => h.title), want = names.filter(Boolean).map((n) => n.toLowerCase());
    // prefer an article named like the place under the crosshair; otherwise the nearest article within the search radius
    const pick = hits.find((h) => want.some((n) => h.title.toLowerCase() === n || h.title.toLowerCase().startsWith(n + ','))) ?? hits[0];
    return { pick, hits };
  }
  async function summary(title) {
    const s = await get(`${WIKI}/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`);
    if (!s.extract || s.type === 'disambiguation') return null;
    return { title: s.title, text: shorten(s.extract), url: s.content_urls?.desktop?.page ?? `${WIKI}/wiki/${encodeURIComponent(title)}` };
  }
  const key = (lat, lng, v) => `${lat.toFixed(2)},${lng.toFixed(2)},${Math.round(Math.log2(Math.max(0.1, v)))}`;
  return {
    cacheSize: () => mem.size,
    /** Practical arrival gateway for the flights link: the nearest large city from the places dataset. Approximate by design. */
    gateway(lat, lng) {
      if (!geoIndex?.places) return null;
      for (const [deg, pop] of [[1.2, 2e5], [3, 4e5], [8, 2e5], [20, 1e5]]) {
        let best = null;
        for (const i of geoIndex.placesNear(lat, lng, deg, pop, 60)) { const p = geoIndex.placeAt(i), d = hav({ lat, lng }, p); if (!best || d < best.d) best = { d, p }; }
        if (best) return { city: best.p.name, country: geoIndex.countryAt(best.p.lat, best.p.lng)?.name ?? '', distanceKm: Math.round(best.d) };
      }
      return null;
    },
    /** -> { name, country, region, lat, lng, desc, descSource:{title,url}|null, nearby:boolean, gateway, offline? } */
    async describe(lat, lng, viewKm = 100) {
      const k = key(lat, lng, viewKm); if (mem.has(k)) return mem.get(k);
      const ctx = geoIndex.lookup(lat, lng, Math.max(2, viewKm)), country = ctx.country, region = ctx.state, place = ctx.place;
      const out = { name: place ?? region ?? country ?? 'Open ocean', country: country ?? '', region: region && region !== country ? region : '', lat, lng, desc: '', descSource: null, nearby: false, gateway: this.gateway(lat, lng), stay: '' };
      out.stay = place ?? out.gateway?.city ?? region ?? country ?? '';
      let ok = true;
      try {
        const { pick } = await wikiFor(lat, lng, viewKm, [place, region, country]);
        let s = null;
        if (pick) { s = await summary(pick.title); if (s) out.nearby = !([place, region, country].filter(Boolean).some((n) => n.toLowerCase() === pick.title.toLowerCase())); }
        if (!s && (region || country)) { s = await summary(region ?? country); out.nearby = false; }
        if (s) { out.desc = s.text; out.descSource = { title: s.title, url: s.url }; if (out.nearby && !place) out.name = s.title; }
      } catch { ok = false; }
      if (ok) { mem.set(k, out); persist(); } else out.offline = true;     // never cache a failed lookup
      return out;
    },
  };
}
