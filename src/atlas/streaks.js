/** Daily-game streaks and lifetime accuracy, computed from saved results only (opening the site never counts). Dates are UTC editions. */
const dayNum = (d) => Math.floor(Date.parse(d + 'T00:00:00Z') / 864e5);
export function gameStats(results, todayDate) {
  const byDate = new Map(); for (const r of results) if (r.date) byDate.set(r.date, r);       // one completed game per day
  const days = [...byDate.keys()].map(dayNum).sort((a, b) => a - b); let longest = 0, run = 0, prev = null;
  for (const d of days) { run = prev != null && d === prev + 1 ? run + 1 : 1; longest = Math.max(longest, run); prev = d; }
  const set = new Set(days), today = dayNum(todayDate); let cur = 0, d = set.has(today) ? today : today - 1;
  while (set.has(d)) { cur++; d--; }
  const games = [...byDate.values()], tot = games.reduce((s, r) => s + r.total, 0), cor = games.reduce((s, r) => s + r.correct, 0), byCat = {};
  for (const g of games) for (const c of g.cats ?? []) { const o = (byCat[c.category] ??= { n: 0, correct: 0 }); o.n++; if (c.correct) o.correct++; }
  return { current: cur, longest, games: games.length, accuracy: tot ? cor / tot : null, byCategory: byCat, fastestMs: games.length ? Math.min(...games.map((g) => g.ms)) : null };
}
