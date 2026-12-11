import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { feature } from 'topojson-client';
const QUESTIONS = fs.readdirSync('src/data/bank').flatMap((f) => JSON.parse(fs.readFileSync('src/data/bank/' + f)).questions);
const CATS = ['geoguessr', 'cuisine', 'nature'], GR = new Set(['country', 'admin', 'point']);
const checkQuestion = (q) => { const e = [], need = (c, m) => { if (!c) e.push(`${q?.id ?? '?'}: ${m}`); };
  need(q.id, 'id'); need(CATS.includes(q.category), 'category'); need(q.text?.length > 8, 'text'); need(q.hint?.text, 'hint'); need(GR.has(q.answer?.granularity), 'granularity');
  if (q.answer?.granularity === 'country') need(q.answer.countries?.length, 'countries'); if (q.answer?.granularity === 'admin') need(q.answer.admins?.length, 'admins');
  if (q.answer?.granularity === 'point') need(q.answer.points?.length && q.answer.points.every((p) => Number.isFinite(p.lat) && p.radiusKm > 0), 'points');
  need(Number.isFinite(q.dest?.lat) && q.dest.name && q.dest.country && q.dest.cc, 'dest'); need(q.explanation, 'explanation'); need(q.travel?.city && q.travel?.stay, 'travel'); need(q.sources?.length && q.sources.every((s) => /^https:\/\//.test(s.url)), 'sources');
  need(q.photo?.file && q.photo.author && q.photo.licence && q.photo.sourceUrl, 'photo attribution'); return e; };
const { evaluate } = await import('../src/atlas/validate.js');

// real boundaries (same data the app uses)
const topo = JSON.parse(fs.readFileSync('node_modules/world-atlas/countries-50m.json'));
const countries = feature(topo, topo.objects.countries).features.map((f) => ({ name: f.properties.name, polys: f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates }));
const admin = JSON.parse(fs.readFileSync('public/data/admin1.json')).map((s) => ({ name: s.n, country: s.c, polys: s.p.map((poly) => poly.map((flat) => { const r = []; for (let i = 0; i < flat.length; i += 2) r.push([flat[i] / 100, flat[i + 1] / 100]); return r; })) }));
const inRing = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const inPoly = (p, x, y) => inRing(p[0], x, y) && !p.slice(1).some((h) => inRing(h, x, y));
const hit = (list, x, y, f) => list.find((c) => (!f || f(c)) && c.polys.some((p) => inPoly(p, x, y)));
const geo = { countryAt: (la, ln) => hit(countries, ln, la) ?? null, adminAt: (la, ln, c) => hit(admin, ln, la, (r) => r.country === c) ?? null, countryByName: (n) => countries.find((c) => c.name === n) ?? null, adminByName: (n, c) => admin.find((r) => r.name === n && r.country === c) ?? null };

test('bank: at least 90 questions, 30 per category, unique ids, structurally valid', () => {
  assert.ok(QUESTIONS.length >= 90); assert.equal(new Set(QUESTIONS.map((q) => q.id)).size, QUESTIONS.length);
  for (const c of CATS) assert.ok(QUESTIONS.filter((q) => q.category === c).length >= 30, c);
  assert.deepEqual(QUESTIONS.flatMap(checkQuestion), []);
});
test('bank: photos exist locally with open licences; sources are https', () => {
  for (const q of QUESTIONS) for (const k of ['photo', 'revealPhoto']) { const p = q[k]; if (!p) continue; assert.ok(fs.existsSync('public/' + p.file), `${q.id} ${p.file}`); assert.match(p.licence, /^(CC0|CC BY|CC BY-SA|Public Domain|PD)/i, `${q.id} licence ${p.licence}`); assert.ok(!/NC|ND/.test(p.licence), q.id); assert.match(p.sourceUrl, /^https:\/\/commons\.wikimedia\.org\//); assert.ok(fs.statSync('public/' + p.file).size < 600e3, q.id + ' size'); }
  assert.equal(QUESTIONS.filter((q) => q.photo).length, QUESTIONS.length, 'every question has a photograph');
});
test('bank: every answer region exists in the real boundary data and the stated destination scores as correct', () => {
  const bad = [];
  for (const q of QUESTIONS) {
    for (const n of q.answer.countries ?? []) if (!geo.countryByName(n)) bad.push(`${q.id}: country ${n}`);
    for (const a of q.answer.admins ?? []) if (!geo.adminByName(a.name, a.country)) bad.push(`${q.id}: admin ${a.name}`);
    if (!geo.countryByName(q.dest.country)) bad.push(`${q.id}: dest.country ${q.dest.country}`);
    const r = evaluate(q, { lat: q.dest.lat, lng: q.dest.lng }, geo); if (!r.correct) bad.push(`${q.id}: destination (${q.dest.lat},${q.dest.lng}) in ${r.label} scores wrong`);
  }
  assert.deepEqual(bad, []);
});
test('bank: broad geographic spread and no hint names its own answer', () => {
  const meta = JSON.parse(fs.readFileSync('src/data/countries.json')).countries, cont = QUESTIONS.map((q) => meta[q.dest.country]?.continent), n = (c) => cont.filter((x) => x === c).length;
  for (const c of ['Asia', 'Africa', 'Europe', 'South America', 'North America', 'Oceania']) assert.ok(n(c) >= 3, c + ' ' + n(c));
  const leaks = QUESTIONS.filter((q) => { const t = (q.hint.text + ' ' + q.text).toLowerCase(); return [...(q.answer.granularity === 'country' ? q.answer.countries ?? [] : []), ...(q.answer.admins ?? []).map((a) => a.name), q.dest.name].some((a) => a.length > 3 && t.includes(a.toLowerCase())); }).map((q) => q.id);
  assert.deepEqual(leaks, [], 'hints or question text name the answer');
});
