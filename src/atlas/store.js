/** Versioned localStorage profile: wishlist, discoveries, visited countries, daily progress, results, personal bests, departure city, prefs. No backend. */
export const PROFILE_VERSION = 2;
const KEY = 'somewhere.profile.v1';   // key name kept so v1 profiles migrate in place
const LIMITS = { wishlist: 500, history: 2000, results: 400, visited: 300, flags: 500 };
export const FLAG_COLORS = ['#e8b93a', '#e5534b', '#4aa3ff', '#46c37b', '#c07cf0', '#ffffff'];

const str = (v, n = 200) => (typeof v === 'string' ? v.slice(0, n) : '');
const num = (v, lo, hi) => (Number.isFinite(v) && v >= lo && v <= hi ? v : null);
const iso = (v) => { const d = new Date(v); return Number.isNaN(d.getTime()) ? new Date(0).toISOString() : d.toISOString(); };

export const emptyProfile = () => ({ v: PROFILE_VERSION, wishlist: [], history: [], visited: [], flags: [], daily: {}, results: [], bests: { correct: 0, fastestPerfectMs: null, fastestMs: null }, departure: '', prefs: { muted: false, volume: 0.5, tutorialDone: false, layers: { discovered: true, wishlist: true, visited: true, flags: true }, noticeSeen: false } });

function cleanPhoto(p) {
  if (!p || typeof p !== 'object') return null;
  const file = str(p.file, 200); if (!file || /^[a-z]+:/i.test(file) && !/^https:/i.test(file)) return null;
  return { file, author: str(p.author), licence: str(p.licence, 60), sourceUrl: /^https:\/\//.test(p.sourceUrl ?? '') ? str(p.sourceUrl, 400) : '' };
}
function cleanPlace(p, withMeta) {
  if (!p || typeof p !== 'object') return null;
  const lat = num(p.lat, -90, 90), lng = num(p.lng, -180, 180), id = str(p.id, 120), name = str(p.name, 140);
  if (lat == null || lng == null || !id || !name) return null;
  const o = { id, name, country: str(p.country, 80), region: str(p.region, 80), lat, lng, desc: str(p.desc, 600), photo: cleanPhoto(p.photo), at: iso(p.at), qid: str(p.qid, 120) || null,
    gateway: p.gateway && typeof p.gateway === 'object' ? { city: str(p.gateway.city, 80), country: str(p.gateway.country, 80) } : null };
  if (withMeta) { o.source = p.source === 'question' ? 'question' : 'explore'; o.category = str(p.category, 30) || null; o.correct = typeof p.correct === 'boolean' ? p.correct : null; }
  return o;
}
function cleanDaily(d) {
  const out = {};
  if (!d || typeof d !== 'object') return out;
  for (const [date, e] of Object.entries(d).slice(0, 400)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !e || typeof e !== 'object') continue;
    const answers = (Array.isArray(e.answers) ? e.answers : []).slice(0, 7).map((a) => ({ qid: str(a?.qid, 120), correct: !!a?.correct, ms: num(a?.ms, 0, 3.6e6) ?? 0, hints: num(a?.hints, 0, 5) ?? 0, timedOut: !!a?.timedOut, category: str(a?.category, 30), dist: num(a?.dist, 0, 25000), guess: a?.guess && num(a.guess.lat, -90, 90) != null && num(a.guess.lng, -180, 180) != null ? { lat: a.guess.lat, lng: a.guess.lng } : null }));
    const cur = e.cur && typeof e.cur === 'object' ? { i: num(e.cur.i, 0, 9) ?? 0, usedMs: num(e.cur.usedMs, 0, 3.6e6) ?? 0, hint: !!e.cur.hint } : null;
    out[date] = { cat: str(e.cat, 20), bv: num(e.bv, 0, 1e6) ?? 0, qids: (Array.isArray(e.qids) ? e.qids : []).slice(0, 7).map((x) => str(x, 120)).filter(Boolean), answers, cur, done: !!e.done, discovered: num(e.discovered, 0, 99) ?? 0, wishlisted: num(e.wishlisted, 0, 99) ?? 0 };
  }
  return out;
}
function cleanFlag(f) {
  if (!f || typeof f !== 'object') return null;
  const lat = num(f.lat, -90, 90), lng = num(f.lng, -180, 180), id = str(f.id, 60); if (lat == null || lng == null || !id) return null;
  return { id, lat, lng, name: str(f.name, 80) || 'Flag', color: FLAG_COLORS.includes(f.color) ? f.color : FLAG_COLORS[0], note: str(f.note, 240), country: str(f.country, 80), region: str(f.region, 80), desc: str(f.desc, 600), descSource: f.descSource && /^https:\/\//.test(f.descSource.url ?? '') ? { title: str(f.descSource.title, 120), url: str(f.descSource.url, 400) } : null, nearby: !!f.nearby,
    gateway: f.gateway && typeof f.gateway === 'object' ? { city: str(f.gateway.city, 80), country: str(f.gateway.country, 80) } : null, stay: str(f.stay, 80), viewKm: num(f.viewKm, 0.1, 20000) ?? 30, at: iso(f.at) };
}
/** Validate and normalise any parsed object into a profile. Unknown or malformed parts are dropped, never trusted. */
export function sanitizeProfile(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const p = emptyProfile();
  p.wishlist = (Array.isArray(raw.wishlist) ? raw.wishlist : []).map((x) => cleanPlace(x, false)).filter(Boolean).slice(0, LIMITS.wishlist);
  p.history = (Array.isArray(raw.history) ? raw.history : []).map((x) => cleanPlace(x, true)).filter(Boolean).slice(-LIMITS.history);
  p.visited = [...new Set((Array.isArray(raw.visited) ? raw.visited : []).map((x) => str(x, 80)).filter(Boolean))].slice(0, LIMITS.visited);
  p.flags = (Array.isArray(raw.flags) ? raw.flags : []).map(cleanFlag).filter(Boolean).slice(0, LIMITS.flags);
  p.daily = cleanDaily(raw.daily);
  p.results = (Array.isArray(raw.results) ? raw.results : []).slice(-LIMITS.results).map((r) => ({ date: str(r?.date, 10), cat: str(r?.cat, 20), correct: num(r?.correct, 0, 7) ?? 0, total: num(r?.total, 1, 50) ?? 3, ms: num(r?.ms, 0, 1e8) ?? 0, hints: num(r?.hints, 0, 99) ?? 0, discovered: num(r?.discovered, 0, 99) ?? 0, wishlisted: num(r?.wishlisted, 0, 99) ?? 0, cats: (Array.isArray(r?.cats) ? r.cats : []).slice(0, 7).map((c) => ({ category: str(c?.category, 20), correct: !!c?.correct })), at: iso(r?.at) })).filter((r) => r.date);
  const b = raw.bests && typeof raw.bests === 'object' ? raw.bests : {};
  p.bests = { correct: num(b.correct, 0, 7) ?? 0, fastestPerfectMs: num(b.fastestPerfectMs, 0, 1e8), fastestMs: num(b.fastestMs, 0, 1e8) };
  p.departure = str(raw.departure, 80);
  const pr = raw.prefs && typeof raw.prefs === 'object' ? raw.prefs : {};
  p.prefs = { muted: !!pr.muted, volume: num(pr.volume, 0, 1) ?? 0.5, tutorialDone: !!pr.tutorialDone, layers: { discovered: pr.layers?.discovered !== false, wishlist: pr.layers?.wishlist !== false, visited: pr.layers?.visited !== false, flags: pr.layers?.flags !== false }, noticeSeen: !!pr.noticeSeen, handViz: pr.handViz !== false, weather: pr.weather !== false, weatherSound: pr.weatherSound !== false, weatherMic: pr.weatherMic === true };
  return p;
}

export function createStore(storage = (() => { try { return globalThis.localStorage ?? null; } catch { return null; } })()) {
  let profile = emptyProfile(), persistent = !!storage, corrupt = false;
  const listeners = new Set();
  if (storage) {
    try {
      const raw = storage.getItem(KEY);
      if (raw) { const parsed = sanitizeProfile(JSON.parse(raw)); if (parsed) profile = parsed; else throw new Error('bad profile'); }
    } catch { corrupt = true; try { const raw = storage.getItem(KEY); if (raw) storage.setItem(KEY + '.corrupt', raw); } catch { /* ignore */ } }
  }
  const save = () => { for (const l of listeners) l(profile); if (!persistent) return; try { storage.setItem(KEY, JSON.stringify(profile)); } catch { persistent = false; } };
  const placeId = (lat, lng) => `p:${lat.toFixed(2)},${lng.toFixed(2)}`;
  const api = {
    get profile() { return profile; }, get persistent() { return persistent; }, get corrupt() { return corrupt; },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    placeId,
    /** Records a discovery. Returns true when the place is new to the history. */
    addDiscovery(d) {
      const id = d.qid ? `q:${d.qid}` : placeId(d.lat, d.lng), c = cleanPlace({ ...d, id, at: d.at ?? new Date().toISOString() }, true); if (!c) return false;
      const i = profile.history.findIndex((h) => h.id === id);
      if (i >= 0) { profile.history[i] = { ...profile.history[i], correct: c.correct ?? profile.history[i].correct }; save(); return false; }
      profile.history.push(c); if (profile.history.length > LIMITS.history) profile.history.shift(); save(); return true;
    },
    inWishlist: (id) => profile.wishlist.some((w) => w.id === id),
    addWishlist(d) {
      const id = d.qid ? `q:${d.qid}` : placeId(d.lat, d.lng); if (api.inWishlist(id)) return false;
      const c = cleanPlace({ ...d, id, at: new Date().toISOString() }, false); if (!c || profile.wishlist.length >= LIMITS.wishlist) return false;
      profile.wishlist.push(c); save(); return true;
    },
    removeWishlist(id) { const n = profile.wishlist.length; profile.wishlist = profile.wishlist.filter((w) => w.id !== id); if (profile.wishlist.length !== n) save(); return profile.wishlist.length !== n; },
    /** Real-world travel only: this is never set by discovering or answering. */
    setVisited(country, on) { const s = new Set(profile.visited); on ? s.add(country) : s.delete(country); profile.visited = [...s]; save(); },
    isVisited: (c) => profile.visited.includes(c),
    getDaily: (date) => profile.daily[date] ?? null,
    clearDaily(date) { delete profile.daily[date]; save(); },
    setDaily(date, entry) { profile.daily[date] = entry; const keys = Object.keys(profile.daily).sort(); while (keys.length > 120) delete profile.daily[keys.shift()]; save(); },
    addResult(r) {
      profile.results.push({ ...r, at: new Date().toISOString() }); if (profile.results.length > LIMITS.results) profile.results.shift();
      const b = profile.bests, fresh = { correct: false, time: false };
      if (r.correct > b.correct) { b.correct = r.correct; fresh.correct = true; }
      if (r.correct === r.total && (b.fastestPerfectMs == null || r.ms < b.fastestPerfectMs)) { b.fastestPerfectMs = r.ms; fresh.time = true; }
      if (b.fastestMs == null || r.ms < b.fastestMs) b.fastestMs = r.ms;
      save(); return fresh;
    },
    /* flags planted in Explore: anchored to coordinates, personalised, undoable */
    addFlag(f) { const c = cleanFlag({ ...f, id: f.id ?? 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: new Date().toISOString() }); if (!c || profile.flags.length >= LIMITS.flags) return null; profile.flags.push(c); save(); return c; },
    updateFlag(id, patch) { const i = profile.flags.findIndex((f) => f.id === id); if (i < 0) return null; const c = cleanFlag({ ...profile.flags[i], ...patch, id }); if (!c) return null; profile.flags[i] = c; save(); return c; },
    removeFlag(id) { const i = profile.flags.findIndex((f) => f.id === id); if (i < 0) return null; const [f] = profile.flags.splice(i, 1); save(); return f; },
    restoreFlag(f) { const c = cleanFlag(f); if (!c || profile.flags.some((x) => x.id === c.id)) return false; profile.flags.push(c); save(); return true; },
    flagNear(lat, lng, km = 1.5) { const R = 6371, d2r = Math.PI / 180; return profile.flags.find((f) => { const a = Math.sin(((f.lat - lat) * d2r) / 2) ** 2 + Math.cos(lat * d2r) * Math.cos(f.lat * d2r) * Math.sin(((f.lng - lng) * d2r) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(a)) < km; }) ?? null; },
    restoreVisited(list) { profile.visited = [...new Set(list)]; save(); },
    setDeparture(c) { profile.departure = str(c, 80).trim(); save(); },
    setPref(k, v) { profile.prefs[k] = v; save(); },
    setLayer(k, on) { profile.prefs.layers[k] = !!on; save(); },
    exportJson() { return JSON.stringify({ app: 'somewhere-on-earth', version: PROFILE_VERSION, exportedAt: new Date().toISOString(), profile }, null, 2); },
    /** Replaces the profile with a validated backup. Never partially applies. */
    importJson(text) {
      let obj; try { obj = JSON.parse(text); } catch { return { ok: false, error: 'That file is not valid JSON.' }; }
      if (!obj || obj.app !== 'somewhere-on-earth' || !obj.profile) return { ok: false, error: 'That file is not a Somewhere on Earth backup.' };
      if (typeof obj.version === 'number' && obj.version > PROFILE_VERSION) return { ok: false, error: 'This backup comes from a newer version of the app.' };
      const p = sanitizeProfile(obj.profile); if (!p) return { ok: false, error: 'The backup contents could not be read.' };
      profile = p; save(); return { ok: true, counts: { wishlist: p.wishlist.length, history: p.history.length, visited: p.visited.length, flags: p.flags.length } };
    },
    clear() { profile = emptyProfile(); corrupt = false; try { storage?.removeItem(KEY); } catch { /* ignore */ } save(); },
  };
  return api;
}
