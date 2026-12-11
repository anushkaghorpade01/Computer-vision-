import geo1 from '../data/bank/geo-1.json';
import geo2 from '../data/bank/geo-2.json';
import food1 from '../data/bank/cuisine-1.json';
import food2 from '../data/bank/cuisine-2.json';
import nat1 from '../data/bank/nature-1.json';
import nat2 from '../data/bank/nature-2.json';
import { CATEGORIES } from './daily.js';
/** Version of the combined bank. Bump it whenever questions are added/removed/reordered, because daily editions derive from it. */
export const BANK_VERSION = 3;
export const CATEGORY_LABEL = { geoguessr: 'GeoGuessr', cuisine: 'Cuisine', nature: 'Nature and wildlife', mix: 'Mix' };
const GRAN = new Set(['country', 'admin', 'point']);
/** Structural check used at load and in tests: -> list of problems (empty = fine). */
export function checkQuestion(q) {
  const e = [], need = (c, m) => { if (!c) e.push(`${q?.id ?? '?'}: ${m}`); };
  need(q && typeof q.id === 'string' && q.id, 'id'); need(CATEGORIES.includes(q?.category), 'category'); need(typeof q?.text === 'string' && q.text.length > 8, 'text'); need(q?.hint?.text, 'hint');
  need(GRAN.has(q?.answer?.granularity), 'granularity');
  if (q?.answer?.granularity === 'country') need(q.answer.countries?.length, 'countries');
  if (q?.answer?.granularity === 'admin') need(q.answer.admins?.length, 'admins');
  if (q?.answer?.granularity === 'point') need(q.answer.points?.length && q.answer.points.every((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && p.radiusKm > 0), 'points');
  need(Number.isFinite(q?.dest?.lat) && Number.isFinite(q?.dest?.lng) && q.dest.name && q.dest.country && q.dest.cc, 'dest');
  need(q?.explanation, 'explanation'); need(q?.travel?.city, 'travel.city'); need(q?.travel?.stay, 'travel.stay'); need(q?.sources?.length && q.sources.every((s) => /^https:\/\//.test(s.url)), 'sources');
  need(q?.photo?.file && q.photo.author && q.photo.licence && q.photo.sourceUrl, 'photo attribution');
  return e;
}
export const QUESTIONS = [geo1, geo2, food1, food2, nat1, nat2].flatMap((f) => f.questions ?? []);
export const byId = (id) => QUESTIONS.find((q) => q.id === id) ?? null;
