import test from 'node:test';
import assert from 'node:assert/strict';
const { createStore, sanitizeProfile } = await import('../src/atlas/store.js');
const L = await import('../src/atlas/links.js');
const { evaluate, haversineKm } = await import('../src/atlas/validate.js');
const D = await import('../src/atlas/daily.js');
const { PlaySession, QUESTION_SECONDS, PAUSE_BUDGET_MS } = await import('../src/atlas/play.js');
const S = await import('../src/atlas/stats.js');
const A = await import('../src/atlas/arcs.js');
const { ThumbsHold } = await import('../src/atlas/thumbs.js');
const { createInfo, shorten } = await import('../src/atlas/info.js');
const fs = await import('node:fs');

const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
const place = (o = {}) => ({ name: 'Lake Bled', country: 'Slovenia', lat: 46.36, lng: 14.09, desc: 'x', ...o });

/* ------------------------------------------------------------------ storage */
test('store: persists, dedupes discoveries, keeps wishlist/discovery/visited separate', () => {
  const s = mem(), a = createStore(s);
  assert.equal(a.addDiscovery(place({ source: 'explore' })), true); assert.equal(a.addDiscovery(place({ source: 'explore' })), false, 'same place is not new twice');
  assert.equal(a.addWishlist(place()), true); assert.equal(a.addWishlist(place()), false);
  assert.equal(a.profile.visited.length, 0, 'discovering or saving never marks a country visited');
  a.setVisited('Slovenia', true); a.setVisited('Slovenia', true); assert.deepEqual(a.profile.visited, ['Slovenia']);
  const b = createStore(s); assert.equal(b.profile.history.length, 1); assert.equal(b.profile.wishlist.length, 1); assert.deepEqual(b.profile.visited, ['Slovenia']);
  assert.ok(b.removeWishlist(b.profile.wishlist[0].id)); assert.equal(b.profile.wishlist.length, 0); assert.equal(b.profile.history.length, 1, 'removing from the wishlist keeps the discovery');
});
test('store: question discoveries key on the question id, wishlist stores the specific place', () => {
  const a = createStore(mem()); assert.ok(a.addDiscovery(place({ qid: 'art-peru-nazca', name: 'Nazca Lines', country: 'Peru', category: 'art', correct: false })));
  assert.ok(a.addWishlist(place({ qid: 'art-peru-nazca', name: 'Nazca Lines', country: 'Peru', gateway: { city: 'Lima', country: 'Peru' } })));
  assert.equal(a.profile.wishlist[0].id, 'q:art-peru-nazca'); assert.equal(a.profile.wishlist[0].gateway.city, 'Lima'); assert.ok(a.profile.wishlist[0].at);
});
test('store: corrupted storage is survived and set aside; unavailable storage works in memory', () => {
  const s = mem(); s.setItem('somewhere.profile.v1', '{not json'); const a = createStore(s);
  assert.ok(a.corrupt); assert.equal(a.profile.wishlist.length, 0); assert.equal(s.getItem('somewhere.profile.v1.corrupt'), '{not json'); a.addWishlist(place()); assert.equal(a.profile.wishlist.length, 1);
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); }, removeItem() {} }; const b = createStore(broken); b.addWishlist(place()); assert.equal(b.profile.wishlist.length, 1); assert.equal(b.persistent, false);
  const c = createStore(null); c.setDeparture('Mumbai'); assert.equal(c.profile.departure, 'Mumbai');
});
test('store: export/import round-trips; hostile or foreign files are rejected or sanitised', () => {
  const a = createStore(mem()); a.addWishlist(place()); a.addDiscovery(place({ source: 'explore' })); a.setVisited('India', true); a.setDeparture('Pune');
  const json = a.exportJson(), b = createStore(mem()), r = b.importJson(json); assert.ok(r.ok); assert.equal(b.profile.wishlist.length, 1); assert.deepEqual(b.profile.visited, ['India']); assert.equal(b.profile.departure, 'Pune');
  assert.equal(b.importJson('nope').ok, false); assert.equal(b.importJson(JSON.stringify({ app: 'other', profile: {} })).ok, false); assert.equal(b.importJson(JSON.stringify({ app: 'somewhere-on-earth', version: 99, profile: {} })).ok, false);
  const evil = sanitizeProfile({ wishlist: [{ id: 'x', name: '<img onerror=1>', lat: 999, lng: 0 }, { id: 'y', name: 'ok', lat: 1, lng: 2, photo: { file: 'javascript:alert(1)' } }], visited: [1, 'India', 'India'], departure: 'x'.repeat(500) });
  assert.equal(evil.wishlist.length, 1, 'out-of-range coordinates dropped'); assert.equal(evil.wishlist[0].photo, null, 'script URLs dropped'); assert.deepEqual(evil.visited, ['India']); assert.equal(evil.departure.length, 80);
  b.clear(); assert.equal(b.profile.wishlist.length, 0);
});
test('store: daily progress, results and personal bests', () => {
  const a = createStore(mem()); a.setDaily('2026-12-11', { bv: 1, answers: [{ qid: 'a', correct: true, ms: 1000, hints: 0, timedOut: false, category: 'food', dist: 0 }], done: false, discovered: 1, wishlisted: 0 });
  assert.equal(a.getDaily('2026-12-11').answers.length, 1);
  assert.deepEqual(a.addResult({ date: '2026-12-11', correct: 5, total: 7, ms: 400000, hints: 1, discovered: 7, wishlisted: 3 }), { correct: true, time: false });
  assert.deepEqual(a.addResult({ date: '2026-12-12', correct: 7, total: 7, ms: 300000, hints: 0, discovered: 7, wishlisted: 0 }), { correct: true, time: true }); assert.equal(a.profile.bests.correct, 7);
});

/* ------------------------------------------------------------------ links */
test('links: flights, WhatsApp, maps and place links are properly encoded; hashes are validated', () => {
  assert.equal(L.flightsUrl('Mumbai', 'Ljubljana', 'Slovenia'), 'https://www.google.com/search?q=Flights%20from%20Mumbai%20to%20Ljubljana%20Slovenia');
  assert.equal(L.flightsQuery('São Paulo', 'Lima', 'Peru'), 'Flights from São Paulo to Lima Peru'); assert.ok(L.flightsUrl('São Paulo & Co', 'Lima', 'Peru').includes('S%C3%A3o%20Paulo%20%26%20Co'));
  assert.ok(L.flightsUrl('', 'Lima', 'Peru').includes('Flights%20to%20Lima'));
  const msg = L.placeMessage('Lake Bled', 'Slovenia', 'https://x.app/#place=1', 'https://maps'); assert.match(msg, /^Hey, I just discovered Lake Bled in Slovenia while exploring Earth 🌍\n\nLook at this place!/);
  assert.ok(L.whatsappUrl(msg).startsWith('https://wa.me/?text=')); assert.equal(decodeURIComponent(L.whatsappUrl(msg).slice(20)), msg);
  assert.match(L.mapsUrl(46.3625, 14.0937), /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=46\.36250%2C14\.09370$/);
  const pl = L.placeLink('https://x.app', { lat: 46.3625, lng: 14.0937, viewKm: 12, name: 'Lake Bled', country: 'Slovenia' }), back = L.parseHash(pl.slice(pl.indexOf('#')));
  assert.deepEqual(back, { kind: 'place', lat: 46.3625, lng: 14.0937, viewKm: 12, name: 'Lake Bled', country: 'Slovenia' });
  assert.equal(L.parseHash('#place=999,0'), null); assert.equal(L.parseHash('#place=abc'), null); assert.equal(L.parseHash('#daily=nope'), null); assert.equal(L.parseHash(''), null);
  assert.deepEqual(L.parseHash('#daily=2026-12-11&bv=3'), { kind: 'daily', date: '2026-12-11', bv: 3, cat: '' });
  const rm = L.resultsMessage({ correct: 5, total: 7, discovered: 7, wishlisted: 3 }, 'https://x/#daily=1'); assert.match(rm, /5\/7 correct/); assert.match(rm, /Think you can beat me\?/);
});

/* ------------------------------------------------------------------ validation */
const box = (name, x0, y0, x1, y1) => ({ name, polys: [[[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]]] });
const GEO = { C: [box('Georgia', 40, 41, 46, 44), box('India', 68, 8, 90, 30), box('Peru', -81, -18, -69, 0)], A: { Meghalaya: { country: 'India', rec: box('Meghalaya', 89.8, 25, 92.8, 26.1) } } };
const geo = {
  countryAt: (la, ln) => GEO.C.find((c) => ln >= c.polys[0][0][0][0] && ln <= c.polys[0][0][2][0] && la >= c.polys[0][0][0][1] && la <= c.polys[0][0][2][1]) ?? null,
  adminAt: (la, ln, c) => { for (const [n, a] of Object.entries(GEO.A)) { const p = a.rec.polys[0][0]; if (a.country === c && ln >= p[0][0] && ln <= p[2][0] && la >= p[0][1] && la <= p[2][1]) return { name: n }; } return null; },
  countryByName: (n) => GEO.C.find((c) => c.name === n) ?? null, adminByName: (n, c) => (GEO.A[n]?.country === c ? GEO.A[n].rec : null),
};
const Q = (o) => ({ id: 'q', category: 'food', difficulty: 1, text: 'Which country?', dest: { name: 'Tbilisi', country: 'Georgia', lat: 41.7, lng: 44.8 }, ...o });
test('validate: country questions accept any point inside any accepted country; others fail; coast tolerance', () => {
  const q = Q({ answer: { granularity: 'country', countries: ['Georgia'] } });
  assert.ok(evaluate(q, { lat: 42.5, lng: 43 }, geo).correct); assert.ok(!evaluate(q, { lat: 20, lng: 75 }, geo).correct);
  assert.ok(evaluate(q, { lat: 42.5, lng: 46.1 }, geo).correct, 'a few km beyond of the boundary still counts'); assert.ok(!evaluate(q, { lat: 42.5, lng: 47.5 }, geo).correct);
  const multi = Q({ answer: { granularity: 'country', countries: ['Georgia', 'India'] } }); assert.ok(evaluate(multi, { lat: 20, lng: 75 }, geo).correct, 'shared traditions accept several countries');
  const wrong = evaluate(q, { lat: 20, lng: 75 }, geo); assert.equal(wrong.label, 'India'); assert.ok(wrong.distanceKm > 3000);
});
test('validate: state questions need the right state; point questions use the radius', () => {
  const q = Q({ answer: { granularity: 'admin', admins: [{ name: 'Meghalaya', country: 'India' }] }, dest: { name: 'Cherrapunji', country: 'India', lat: 25.3, lng: 91.7 } });
  assert.ok(evaluate(q, { lat: 25.5, lng: 89.9 }, geo).correct); assert.ok(!evaluate(q, { lat: 20, lng: 75 }, geo).correct, 'right country, wrong state');
  const p = Q({ answer: { granularity: 'point', points: [{ lat: -14.7, lng: -75.1, radiusKm: 200 }] }, dest: { name: 'Nazca', country: 'Peru', lat: -14.7, lng: -75.1 } });
  assert.ok(evaluate(p, { lat: -14, lng: -75 }, geo).correct); assert.ok(!evaluate(p, { lat: -10, lng: -70 }, geo).correct); assert.ok(haversineKm({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }) > 110);
});

/* ------------------------------------------------------------------ daily edition */
const CATS = D.CATEGORIES, bank = CATS.flatMap((c) => [1, 2, 3, 4].map((n) => ({ id: `${c}-${n}`, category: c })));

/* ------------------------------------------------------------------ play session */
const quick = () => { const qs = CATS.map((c, i) => ({ id: c, category: c, dest: { lat: 0, lng: 0 } })); return new PlaySession({ questions: qs, timed: true, date: '2026-12-11', bankVersion: 1, evaluate: (q, g) => ({ correct: g.lat === 1, distanceKm: 10, label: 'x' }) }); };

/* ------------------------------------------------------------------ stats / arcs / thumbs / info */
const META = { India: { counts: true, continent: 'Asia', population: 1400, languages: ['Hindi', 'English'], currencies: ['INR'] }, Peru: { counts: true, continent: 'South America', population: 34, languages: ['Spanish'], currencies: ['PEN'] }, Italy: { counts: true, continent: 'Europe', population: 59, languages: ['Italian'], currencies: ['EUR'] }, Greenland: { counts: false, continent: 'North America', population: 56, languages: ['Greenlandic'], currencies: ['DKK'] } };
test('stats: virtual discovery and real travel are separate; 195 convention and territories', () => {
  const t = S.travelStats(['India', 'Greenland'], META); assert.equal(t.visited, 1); assert.equal(t.total, 3); assert.equal(t.territories, 1); assert.equal(t.languages, 2); assert.equal(t.continentCount, 1); assert.ok(Math.abs(t.populationPercent - (1400 / 1493) * 100) < 1e-9);
  const hist = [{ name: 'A', country: 'India', lat: 28, category: 'food' }, { name: 'B', country: 'Peru', lat: -14, category: 'food' }, { name: 'C', country: 'Peru', lat: -12, category: 'art' }];
  const d = S.discoveryStats(hist, META); assert.equal(d.places, 3); assert.equal(d.countries, 2); assert.equal(d.continents, 2); assert.equal(d.northernmost.name, 'A'); assert.equal(d.southernmost.name, 'B'); assert.equal(d.topCategory.name, 'food');
  assert.equal(S.travelStats([], META).visited, 0); assert.equal(S.wishlistStats([{ country: 'Peru' }], META).countries, 1);
  const real = JSON.parse(fs.readFileSync('src/data/countries.json')), m = S.makeMeta(real); assert.equal(Object.values(m).filter((r) => r.counts).length, 195, '195-country convention incl. Tuvalu');
});
test('arcs: sparse network, not all pairs; great-circle arcs lift in the middle', () => {
  const nodes = ['A', 'B', 'C', 'D', 'E', 'F'].map((n, i) => ({ name: n, lat: i * 10, lng: i * 25 })), e = A.buildNetwork(nodes);
  assert.ok(e.length >= 5 && e.length < 15, `edges ${e.length}`); assert.deepEqual(A.buildNetwork(nodes), e, 'deterministic'); assert.deepEqual(A.buildNetwork(nodes.slice(0, 1)), []);
  const mid = A.arcPoint(nodes[0], nodes[5], 0.5); assert.ok(mid.lift > 0); assert.equal(A.arcPoint(nodes[0], nodes[5], 0).lift, 0);
});
test('thumbs: one-second hold, premature release cancels, hold never repeats', () => {
  const t = new ThumbsHold({ holdMs: 1000 }); let now = 0, ev = []; const run = (ms, thumbs, trackOk = true, enabled = true) => { for (let k = 0; k < ms; k += 33) { now += 33; const r = t.update(now, { thumbs, trackOk, enabled }); if (r.event) ev.push(r.event); } };
  run(500, false); run(200, true); assert.deepEqual(ev, ['start']); run(300, false); assert.deepEqual(ev, ['start', 'cancel'], 'released early');
  run(500, false); ev = []; run(1500, true); assert.deepEqual(ev, ['start', 'complete']); ev = []; run(3000, true); assert.deepEqual(ev, [], 'held thumb does not repeat'); run(500, false); run(1400, true); assert.deepEqual(ev, ['start', 'complete']);
  ev = []; run(500, false); run(500, true); run(400, true, false); assert.deepEqual(ev, ['start', 'cancel'], 'tracking loss cancels'); ev = []; run(500, false); run(500, true); run(200, true, true, false); assert.deepEqual(ev, ['start', 'cancel'], 'mode change cancels');
});
test('info: short descriptions from Wikipedia, cached; failures show location only and are not cached; nothing invented', async () => {
  const geoIndex = { lookup: () => ({ country: 'Slovenia', state: 'Upper Carniola', place: 'Bled' }), places: null };
  let calls = 0; const fetchImpl = async (url) => { calls++; const j = (o) => ({ ok: true, json: async () => o });
    if (url.includes('geosearch')) return j({ query: { geosearch: [{ title: 'Bled Castle', dist: 900 }, { title: 'Bled', dist: 300 }] } });
    return j({ title: 'Bled', type: 'standard', extract: 'Bled is a town on Lake Bled in northwestern Slovenia. It is a popular resort. It has a castle. More text follows here.', content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Bled' } } }); };
  const info = createInfo({ geoIndex, fetchImpl }), d = await info.describe(46.36, 14.09, 20);
  assert.equal(d.name, 'Bled'); assert.equal(d.country, 'Slovenia'); assert.match(d.desc, /^Bled is a town/); assert.ok(d.desc.split(/[.!?]\s/).length <= 3); assert.equal(d.descSource.url, 'https://en.wikipedia.org/wiki/Bled');
  const n = calls; await info.describe(46.3601, 14.0901, 20); assert.equal(calls, n, 'cached'); 
  const bad = createInfo({ geoIndex, fetchImpl: async () => { throw new Error('offline'); } }), o = await bad.describe(10, 10, 20); assert.equal(o.desc, ''); assert.ok(o.offline); assert.equal(o.name, 'Bled'); assert.equal(bad.cacheSize(), 0);
  assert.ok(shorten('One. Two. Three. Four.').split('.').length <= 4);
});


test('store: a brand-new profile has every layer switched on (no undefined prefs)', () => { const a = createStore(mem()); assert.deepEqual(a.profile.prefs.layers, { discovered: true, wishlist: true, visited: true, flags: true }); assert.deepEqual(a.profile.bests, { correct: 0, fastestPerfectMs: null, fastestMs: null }); });
