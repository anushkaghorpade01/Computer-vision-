import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const D = await import('../src/atlas/daily.js');
const { PlaySession, QUESTION_SECONDS, PAUSE_BUDGET_MS } = await import('../src/atlas/play.js');
const { createStore } = await import('../src/atlas/store.js');
const L = await import('../src/atlas/links.js');
const { gameStats } = await import('../src/atlas/streaks.js');
const { qrMatrix } = await import('../src/atlas/qr.js');
const S = await import('../src/atlas/stats.js');
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const bank = D.CATEGORIES.flatMap((c) => Array.from({ length: 30 }, (_, i) => ({ id: `${c}-${String(i).padStart(2, '0')}`, category: c, dest: { country: 'X' + i } })));

test('daily: exactly three questions; deterministic for a date+category+bank version; mix has one per category', () => {
  for (const cat of D.CHOICES) { const a = D.dailyEdition(bank, cat, '2026-12-12', 2), b = D.dailyEdition([...bank].reverse(), cat, '2026-12-12', 2); assert.equal(a.length, 3); assert.deepEqual(a.map((q) => q.id), b.map((q) => q.id)); }
  assert.deepEqual(D.dailyEdition(bank, 'mix', '2026-12-12', 2).map((q) => q.category).sort(), [...D.CATEGORIES].sort());
  assert.ok(D.dailyEdition(bank, 'cuisine', '2026-12-12', 2).every((q) => q.category === 'cuisine'));
  assert.notEqual(D.dailyEdition(bank, 'cuisine', '2026-12-12', 2).map((q) => q.id).join(), D.dailyEdition(bank, 'cuisine', '2026-12-12', 3).map((q) => q.id).join());
});
test('daily: ten consecutive editions in a category never repeat a question (30-question pool)', () => {
  const start = D.dayIndex('2026-12-12'), cyc = Math.floor(start / 10) * 10; const seen = new Set();
  for (let d = cyc; d < cyc + 10; d++) { const date = new Date(d * 864e5).toISOString().slice(0, 10); for (const q of D.dailyEdition(bank, 'nature', date, 2)) { assert.ok(!seen.has(q.id), 'repeat ' + q.id); seen.add(q.id); } }
  assert.equal(seen.size, 30);
});
test('daily: UTC reset time', () => { const r = D.fmtReset(new Date('2026-12-12T20:15:00Z')); assert.equal(r.in, '3h 45m'); assert.equal(D.nextResetMs(new Date('2026-12-12T20:15:00Z')), Date.parse('2026-12-13T00:00:00Z')); assert.equal(D.editionDate(new Date('2026-12-12T23:59:59Z')), '2026-12-12'); });

const quick = (n = 3) => new PlaySession({ questions: Array.from({ length: n }, (_, i) => ({ id: 'q' + i, category: 'nature', dest: { lat: 0, lng: 0 } })), timed: true, date: '2026-12-12', bankVersion: 2, evaluate: (q, g) => ({ correct: g.lat === 1, distanceKm: 5, label: 'x' }) });
test('play: 60 s per question, waits for readiness, pauses within a budget, elapsed-time based, timeout does not end the game', () => {
  assert.equal(QUESTION_SECONDS, 60); const s = quick(); let now = 0; const step = (ms, o) => { for (let k = 0; k < ms; k += 100) { now += 100; s.tick(now, o); } };
  step(3000, { ready: false, healthy: true }); assert.equal(s.t.remaining, 60); step(2000, { ready: true, healthy: true }); assert.ok(Math.abs(s.t.remaining - 58) < 0.25);
  const r0 = s.t.remaining; step(5000, { ready: true, healthy: false }); assert.ok(Math.abs(s.t.remaining - r0) < 0.01); step(PAUSE_BUDGET_MS, { ready: true, healthy: false }); const r1 = s.t.remaining; step(3000, { ready: true, healthy: false }); assert.ok(s.t.remaining < r1 - 2);
  let ev = null; for (let k = 0; k < 900 && !ev; k++) { now += 100; ev = s.tick(now, { ready: true, healthy: true }); } assert.equal(ev, 'timeout'); assert.equal(s.last.timedOut, true); assert.equal(s.next(), 'question');
});
test('play: exactly three questions, wrong answers do not end the game, explicit next, summary', () => {
  const s = quick(); for (let i = 0; i < 3; i++) { assert.equal(s.state, 'question'); const r = s.submit({ lat: i === 1 ? 1 : 0, lng: 0 }); assert.equal(r.correct, i === 1); assert.equal(s.submit({ lat: 1, lng: 0 }), null); assert.equal(s.next(), i === 2 ? 'results' : 'question'); }
  const sum = s.summary(); assert.equal(sum.correct, 1); assert.equal(sum.total, 3);
});
test('play: refreshing mid-question keeps the time already used', () => {
  const s = quick(); s.resume([{ qid: 'q0', correct: true, ms: 1000, hints: 0, category: 'nature' }], { discovered: 1, wishlisted: 0 }, { i: 1, usedMs: 41000, hint: false });
  assert.equal(s.i, 1); assert.ok(Math.abs(s.t.remaining - 19) < 0.01); s.resume([{ qid: 'q0', correct: true, ms: 1, hints: 0, category: 'nature' }, { qid: 'q1', correct: false, ms: 1, hints: 0, category: 'nature' }, { qid: 'q2', correct: false, ms: 1, hints: 0, category: 'nature' }], null); assert.ok(s.finished);
});
test('store: flags, v1 migration, daily lock fields, prefs', () => {
  const a = createStore(mem()), f = a.addFlag({ name: 'Bled', lat: 46.36, lng: 14.09, color: '#e5534b', note: 'x' }); assert.ok(f.id); assert.equal(a.profile.flags.length, 1);
  assert.ok(a.flagNear(46.3601, 14.0901, 0.5)); assert.equal(a.flagNear(10, 10), null); a.updateFlag(f.id, { name: 'Home', color: '#bad' }); assert.equal(a.profile.flags[0].name, 'Home'); assert.equal(a.profile.flags[0].color, '#e8b93a', 'unknown colours are rejected');
  const gone = a.removeFlag(f.id); assert.equal(a.profile.flags.length, 0); assert.ok(a.restoreFlag(gone)); assert.equal(a.profile.flags.length, 1);
  const s = mem(); s.setItem('somewhere.profile.v1', JSON.stringify({ v: 1, wishlist: [], history: [], visited: ['India'], daily: {}, results: [], bests: {}, prefs: {} })); const b = createStore(s); assert.deepEqual(b.profile.visited, ['India']); assert.equal(b.profile.prefs.tutorialDone, false); assert.deepEqual(b.profile.flags, []);
  b.setDaily('2026-12-12', { cat: 'cuisine', bv: 2, qids: ['a', 'b', 'c'], answers: [], cur: { i: 0, usedMs: 1200 }, done: false, discovered: 0, wishlisted: 0 }); const c = createStore(s); assert.equal(c.getDaily('2026-12-12').cat, 'cuisine'); assert.equal(c.getDaily('2026-12-12').cur.usedMs, 1200);
  const x = b.exportJson(); b.clear(); assert.ok(b.importJson(x).ok);
});
test('streaks: only completed days count; current vs longest; accuracy by category', () => {
  const r = (date, correct, cat = 'nature', ms = 90000) => ({ date, correct, total: 3, ms, cats: [{ category: cat, correct: correct > 0 }, { category: cat, correct: correct > 1 }, { category: cat, correct: correct > 2 }] });
  const g = gameStats([r('2026-12-08', 3), r('2026-12-09', 2), r('2026-12-10', 1), r('2026-12-12', 3, 'cuisine', 60000)], '2026-12-12'); assert.equal(g.longest, 3); assert.equal(g.current, 1); assert.equal(g.games, 4); assert.equal(g.fastestMs, 60000); assert.ok(Math.abs(g.accuracy - 9 / 12) < 1e-9); assert.equal(g.byCategory.cuisine.n, 3);
  assert.equal(gameStats([r('2026-12-10', 3), r('2026-12-11', 3)], '2026-12-12').current, 2, 'yesterday keeps the streak alive today'); assert.equal(gameStats([r('2026-12-09', 3)], '2026-12-12').current, 0); assert.equal(gameStats([], '2026-12-12').accuracy, null);
});
test('links: Airbnb, QR maps url, challenge link keep category and bank version, no answers', () => {
  assert.equal(L.airbnbUrl('Bled', 'Slovenia'), 'https://www.airbnb.com/s/Bled--Slovenia/homes'); assert.equal(L.airbnbUrl('Los Angeles', 'United States of America'), 'https://www.airbnb.com/s/Los-Angeles--United-States-of-America/homes');
  assert.match(L.airbnbFallbackUrl('Bled', 'Slovenia'), /q=Airbnb%20accommodation%20in%20Bled%20Slovenia/); assert.equal(L.mapsQrUrl(46.3636, 14.0938), 'https://www.google.com/maps/search/?api=1&query=46.3636%2C14.0938');
  const link = L.dailyLink('https://x.app', '2026-12-12', 2, 'cuisine'); assert.deepEqual(L.parseHash(new URL(link).hash), { kind: 'daily', date: '2026-12-12', bv: 2, cat: 'cuisine' }); assert.equal(L.parseHash('#daily=2026-12-12&cat=evil').cat, '');
  const m = L.challengeMessage({ correct: 2, total: 3, cat: 'Cuisine', date: '2026-12-12' }, link); assert.match(m, /2\/3/); assert.ok(m.includes(link));
});
test('qr: matrix is square with finder patterns and decodes back to the exact Google Maps url', async () => {
  const url = L.mapsQrUrl(46.3636, 14.0938), m = qrMatrix(url); assert.equal(m.length, m[0].length); assert.ok(m[0][0] && m[0][6] && m[6][0] && m[3][3], 'finder pattern');
  let jsQR; try { jsQR = (await import('jsqr')).default; } catch { return; }
  const q = 4, n = m.length, cell = 6, size = (n + q * 2) * cell, data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (m[r][c]) for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) { const i = (((r + q) * cell + y) * size + (c + q) * cell + x) * 4; data[i] = data[i + 1] = data[i + 2] = 0; }
  assert.equal(jsQR(data, size, size)?.data, url);
});
test('stats: extra travel statistics are computed from real data and omitted when unknown', () => {
  const c = JSON.parse(fs.readFileSync('src/data/countries.json')), e = JSON.parse(fs.readFileSync('src/data/countries-extra.json')), meta = S.makeMeta(c, e);
  const t = S.travelStats(['Japan', 'Switzerland', 'Brazil', 'Iceland'], meta); assert.equal(t.visited, 4); assert.equal(t.landlocked, 1); assert.equal(t.islands, 2); assert.equal(t.scripts, 2); assert.match(t.largest, /^Brazil/); assert.match(t.smallest, /^Switzerland/); assert.ok(t.furthest.km > 15000); assert.deepEqual(t.nextMilestone, { at: 10, left: 6 }); assert.ok(t.areaPercent > 5 && t.areaPercent < 12);
  const z = S.travelStats([], meta); assert.equal(z.furthest, null); assert.equal(z.largest, null); assert.deepEqual(S.footprintLines(z, { places: 0 }), []);
  assert.ok(S.footprintLines(t, { places: 3, countries: 2 }).length <= 4);
});
