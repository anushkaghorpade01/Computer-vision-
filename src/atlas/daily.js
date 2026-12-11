/** Deterministic daily editions with no backend: the same date + category + bank version always gives the same three questions in the same order. */
export const CATEGORIES = ['geoguessr', 'cuisine', 'nature'];
export const CHOICES = [...CATEGORIES, 'mix'];
export const QUESTIONS_PER_DAY = 3;
function xmur3(str) { let h = 1779033703 ^ str.length; for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^= h >>> 16) >>> 0; }; }
export function rng(seed) { let a = xmur3(seed)(); return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const shuffle = (arr, rand) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** Edition dates are UTC days so everyone shares one edition at once (reset at 00:00 UTC). */
export const editionDate = (now = new Date()) => now.toISOString().slice(0, 10);
export const dayIndex = (date) => Math.floor(Date.parse(date + 'T00:00:00Z') / 864e5);
export const nextResetMs = (now = new Date()) => Date.parse(editionDate(now) + 'T00:00:00Z') + 864e5;
export const fmtReset = (now = new Date()) => { const ms = nextResetMs(now) - now.getTime(), h = Math.floor(ms / 36e5), m = Math.floor((ms % 36e5) / 6e4); return { ms, in: `${h}h ${String(m).padStart(2, '0')}m`, utc: '00:00 UTC' }; };
/** Walks a seeded shuffle of the pool in blocks of `n`, so consecutive days never repeat a question until the pool is exhausted. */
function slice(pool, n, di, seedBase) {
  const sorted = [...pool].sort((a, b) => (a.id < b.id ? -1 : 1)), per = Math.max(1, Math.floor(sorted.length / n)), cycle = Math.floor(di / per), pos = di % per;
  const order = shuffle(sorted, rng(`${seedBase}|cycle${cycle}`));
  return order.slice(pos * n, pos * n + n);
}
export function dailyEdition(bank, category, date, bankVersion, round = 0) {
  const di = dayIndex(date) + round * 5, seed = `edition|${bankVersion}|${category}`;
  if (category === 'mix') {
    const picked = CATEGORIES.map((c) => slice(bank.filter((q) => q.category === c), 1, di, `${seed}|${c}`)[0]).filter(Boolean);
    return shuffle(picked, rng(`${seed}|${date}|${round}|order`));
  }
  return slice(bank.filter((q) => q.category === category), QUESTIONS_PER_DAY, di, seed);
}
export function practiceOrder(bank, seed = String(Math.random())) { return shuffle(bank, rng('practice|' + seed)); }
