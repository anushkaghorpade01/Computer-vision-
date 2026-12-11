import { CATEGORY_LABEL } from './questions.js';
import { arcPoint } from './arcs.js';
const D2R = Math.PI / 180;

/** Orthographic Earth from the country polygons (a stylised globe, not the webcam image and not a screenshot). */
export function drawEarth(c, x, y, R, countries, lat0 = 22, lng0 = 15, pins = []) {
  c.save();
  const glow = c.createRadialGradient(x, y, R * 0.96, x, y, R * 1.22); glow.addColorStop(0, 'rgba(120,180,255,.5)'); glow.addColorStop(1, 'rgba(120,180,255,0)');
  c.fillStyle = glow; c.beginPath(); c.arc(x, y, R * 1.22, 0, 7); c.fill();
  const og = c.createRadialGradient(x - R * 0.35, y - R * 0.4, R * 0.1, x, y, R); og.addColorStop(0, '#2b73c4'); og.addColorStop(1, '#0c2a5c');
  c.fillStyle = og; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill();
  c.save(); c.beginPath(); c.arc(x, y, R, 0, 7); c.clip();
  const p0 = lat0 * D2R, l0 = lng0 * D2R, sp0 = Math.sin(p0), cp0 = Math.cos(p0);
  const proj = (lng, lat) => {
    const p = lat * D2R, dl = lng * D2R - l0, cc = sp0 * Math.sin(p) + cp0 * Math.cos(p) * Math.cos(dl);
    let px = Math.cos(p) * Math.sin(dl), py = cp0 * Math.sin(p) - sp0 * Math.cos(p) * Math.cos(dl);
    if (cc < 0) { const l = Math.hypot(px, py) || 1; px /= l; py /= l; }          // far side: pin to the limb
    return [x + px * R, y - py * R, cc > 0];
  };
  c.fillStyle = '#5b9a4f'; c.strokeStyle = 'rgba(20,50,20,.55)'; c.lineWidth = Math.max(0.6, R / 400);
  for (const k of countries) for (const poly of k.polys) {
    const ring = poly[0], step = Math.max(1, Math.floor(ring.length / 260)); c.beginPath(); let any = false;
    for (let i = 0; i < ring.length; i += step) { const [px, py, vis] = proj(ring[i][0], ring[i][1]); if (vis) any = true; i === 0 ? c.moveTo(px, py) : c.lineTo(px, py); }
    if (any) { c.closePath(); c.fill(); c.stroke(); }
  }
  const sh = c.createRadialGradient(x - R * 0.4, y - R * 0.45, R * 0.2, x, y, R * 1.05); sh.addColorStop(0, 'rgba(255,255,255,.14)'); sh.addColorStop(0.55, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,10,30,.55)');
  c.fillStyle = sh; c.fillRect(x - R, y - R, R * 2, R * 2);
  for (const p of pins) { const [px, py, vis] = proj(p.lng, p.lat); if (!vis) continue; c.fillStyle = '#ffd479'; c.strokeStyle = '#4a3200'; c.lineWidth = Math.max(2, R / 90); c.beginPath(); c.arc(px, py, R / 38, 0, 7); c.fill(); c.stroke(); }
  c.restore(); c.restore();
}


const fmt = (ms) => { const s = Math.round(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const SERIF = 'Georgia, "Times New Roman", serif', SANS = '-apple-system, "Inter", system-ui, sans-serif';
function wrap(c, text, x, y, maxW, lh) { const words = text.split(' '); let line = '', yy = y; for (const w of words) { const t = line ? `${line} ${w}` : w; if (c.measureText(t).width > maxW && line) { c.fillText(line, x, yy); line = w; yy += lh; } else line = t; } if (line) c.fillText(line, x, yy); return yy; }
const canvas = (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; };
const backdrop = (c, W, H) => { const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#06080f'); bg.addColorStop(1, '#0d1626'); c.fillStyle = bg; c.fillRect(0, 0, W, H); let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(255,255,255,${0.15 + r() * 0.6})`; const z = r() < 0.1 ? 2.2 : 1.1; c.fillRect(r() * W, r() * H, z, z); } };
/**
 * 1080x1920 results card. Vector art only (never camera imagery); deliberately contains no answers.
 * sum: { date, cat, correct, total, ms, categories:[{category,correct}], discovered, wishlisted }
 */
export function renderResults(sum, countries = []) {
  const W = 1080, H = 1920, cv = canvas(W, H), c = cv.getContext('2d'); backdrop(c, W, H);
  c.textAlign = 'left'; c.fillStyle = '#e9d9a6'; c.font = `600 30px ${SANS}`; c.fillText(`DAILY EDITION  ·  ${sum.date ?? ''}`, 80, 120); c.fillStyle = 'rgba(233,217,166,.5)'; c.fillRect(80, 146, W - 160, 2);
  c.fillStyle = '#fff'; c.font = `700 92px ${SERIF}`; wrap(c, 'Where on earth is this?', 80, 270, W - 160, 104);
  drawEarth(c, W / 2, 780, 290, countries, 22, 15, []);
  c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = `700 170px ${SERIF}`; c.fillText(`${sum.correct}/${sum.total}`, W / 2, 1260); c.font = `500 44px ${SANS}`; c.fillStyle = 'rgba(255,255,255,.85)'; c.fillText('correct', W / 2, 1338);
  const n = sum.categories.length || sum.total, gap = (W - 160) / n; for (let i = 0; i < n; i++) { const x = 80 + gap * (i + 0.5), ok = sum.categories[i]?.correct; c.beginPath(); c.arc(x, 1420, 22, 0, 7); c.fillStyle = ok ? '#e9d9a6' : 'rgba(255,255,255,.12)'; c.fill(); c.strokeStyle = 'rgba(233,217,166,.7)'; c.lineWidth = 2; c.stroke(); }
  c.fillStyle = '#fff'; c.font = `500 42px ${SANS}`; c.fillText(`Today's category: ${CATEGORY_LABEL[sum.cat] ?? sum.cat}`, W / 2, 1520);
  c.fillStyle = 'rgba(255,255,255,.85)'; c.font = `400 38px ${SANS}`; c.fillText(`Time taken: ${fmt(sum.ms)}`, W / 2, 1584); c.fillText(`${sum.discovered} place${sum.discovered === 1 ? '' : 's'} discovered`, W / 2, 1644); c.fillText(`${sum.wishlisted} added to my travel wishlist`, W / 2, 1704);
  c.fillStyle = '#e9d9a6'; c.font = `italic 600 52px ${SERIF}`; c.fillText('Think you can beat me?', W / 2, 1815);
  return cv;
}
/** Footprint card (square or story). Shows only the layers the user chose; discoveries and real travel never combine into one number. */
export function renderFootprint({ w, h, opts, history = [], flags = [], wishlist = [], visited = [], stats, countries, rings, net }) {
  const cv = canvas(w, h), c = cv.getContext('2d'), tall = h > w; backdrop(c, w, h); const cx = w / 2, R = tall ? 330 : 270, cy = tall ? 760 : 420;
  c.textAlign = 'left'; c.fillStyle = '#e9d9a6'; c.font = `600 ${tall ? 30 : 26}px ${SANS}`; c.fillText('MY FOOTPRINT', 80, tall ? 120 : 90); c.fillStyle = 'rgba(233,217,166,.5)'; c.fillRect(80, tall ? 146 : 112, w - 160, 2);
  c.fillStyle = '#fff'; c.font = `700 ${tall ? 84 : 58}px ${SERIF}`; c.fillText('Where on earth is this?', 80, tall ? 250 : 190);
  const lng0 = visited.length ? (net?.nodes?.[0]?.lng ?? 15) : history[0]?.lng ?? 15, pins = [];
  drawEarth(c, cx, cy, R, countries, 20, lng0, []);
  // visited countries glow green; discoveries gold, wishlist blue, flags in their own colours
  const D = Math.PI / 180, p0 = 20 * D, l0 = lng0 * D, proj = (lng, lat) => { const p = lat * D, dl = lng * D - l0, cc = Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(dl); return [cx + Math.cos(p) * Math.sin(dl) * R, cy - (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(dl)) * R, cc > 0.02]; };
  c.save(); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.clip();
  if (opts.travels) { c.fillStyle = 'rgba(95,211,138,.55)'; c.strokeStyle = 'rgba(190,255,215,.9)'; c.lineWidth = 2; for (const n of visited) for (const ring of rings.get(n) ?? []) { c.beginPath(); let on = false; for (const [lo, la] of ring) { const [x, y, vis] = proj(lo, la); if (!vis) { on = false; continue; } on ? c.lineTo(x, y) : c.moveTo(x, y); on = true; } c.fill(); c.stroke(); }
    if (net?.edges?.length) { c.strokeStyle = 'rgba(234,255,242,.7)'; c.lineWidth = 2; for (const [i, j] of net.edges) { const a = net.nodes[i], b = net.nodes[j]; c.beginPath(); let on = false; for (let s = 0; s <= 32; s++) { const q = arcPoint(a, b, s / 32), [x, y, vis] = proj(q.lng, q.lat); if (!vis) { on = false; continue; } const k = 1 + q.lift * 0.9; on ? c.lineTo(cx + (x - cx) * k, cy + (y - cy) * k) : c.moveTo(cx + (x - cx) * k, cy + (y - cy) * k); on = true; } c.stroke(); } } }
  const dot = (lat, lng, col, r) => { const [x, y, vis] = proj(lng, lat); if (!vis) return; c.fillStyle = col + '55'; c.beginPath(); c.arc(x, y, r * 2.4, 0, 7); c.fill(); c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
  if (opts.wishlist) for (const p of wishlist) dot(p.lat, p.lng, '#5aa9ff', 6);
  if (opts.discoveries) { for (const p of history) if (p.category !== 'flag') dot(p.lat, p.lng, '#f2c94c', 6); for (const f of flags) { const [x, y, vis] = proj(f.lng, f.lat); if (!vis) continue; c.strokeStyle = '#e9e4d6'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 34); c.stroke(); c.fillStyle = f.color; c.beginPath(); c.moveTo(x, y - 34); c.lineTo(x + 24, y - 27); c.lineTo(x, y - 18); c.closePath(); c.fill(); } }
  c.restore();
  // statistics: three clearly separate blocks
  const lines = []; const t = stats.trav, d = stats.disc, wsh = stats.wish;
  if (opts.travels && visited.length) lines.push(['Actually travelled', [`${t.visited} of ${t.total} countries (${t.percent.toFixed(1)}%)`, `${t.continentCount} of 6 continents`, t.languages ? `${t.languages} official languages` : null, `${Math.round(t.populationPercent)}% of the world's population lives in them`]]);
  if (opts.discoveries && d.places) lines.push(['Discovered virtually', [`${d.places} places in ${d.countries} countries`, d.continents ? `${d.continents} continents explored` : null]]);
  if (opts.wishlist && wsh.saved) lines.push(['On my wishlist', [`${wsh.saved} destinations in ${wsh.countries} countries`]]);
  let y = tall ? 1230 : 790; const x0 = 80; c.textAlign = 'left';
  for (const [title, items] of lines) { c.fillStyle = '#e9d9a6'; c.font = `600 ${tall ? 28 : 22}px ${SANS}`; c.fillText(title.toUpperCase(), x0, y); y += tall ? 50 : 38; c.fillStyle = '#fff'; c.font = `500 ${tall ? 38 : 28}px ${SANS}`; for (const it of items.filter(Boolean)) { c.fillText(it, x0, y); y += tall ? 52 : 38; } y += tall ? 26 : 14; }
  if (!lines.length) { c.fillStyle = 'rgba(255,255,255,.75)'; c.font = `italic 500 ${tall ? 40 : 30}px ${SERIF}`; c.fillText('A blank map. The best kind to start with.', x0, y); }
  return cv;
}
export function canvasBlob(canvas) { return new Promise((r) => canvas.toBlob(r, 'image/png')); }
export function downloadBlob(b, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
export async function downloadPng(canvas, name) { downloadBlob(await canvasBlob(canvas), name); }

const VIDEO_TYPES = ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
export function videoSupport() {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return { ok: false, mime: null, note: 'This browser cannot record canvas video.' };
  const mime = VIDEO_TYPES.find((t) => MediaRecorder.isTypeSupported(t)); return mime ? { ok: true, mime, note: `Format: ${mime.split(';')[0]}. Instagram compatibility is untested.` } : { ok: false, mime: null, note: 'No supported video format was found.' };
}
/** ~9 s, 720x1280 vertical: the globe turns, discoveries and flags light up, visited countries fill, arcs draw, then statistics appear one by one. No webcam content. */
export function recordFootprintVideo({ opts, history = [], flags = [], wishlist = [], visited = [], stats, countries, rings, net, ms = 9000 }) {
  const vs = videoSupport(); if (!vs.ok) return Promise.reject(new Error(vs.note));
  const W = 720, H = 1280, cv = canvas(W, H), c = cv.getContext('2d'), stream = cv.captureStream(30), rec = new MediaRecorder(stream, { mimeType: vs.mime, videoBitsPerSecond: 3.5e6 }), chunks = [];
  const lines = [], t = stats.trav, d = stats.disc, ws = stats.wish; if (opts.travels && visited.length) lines.push(`${t.visited} of ${t.total} countries visited`, `${Math.round(t.populationPercent)}% of humanity lives there`); if (opts.discoveries && d.places) lines.push(`${d.places} places discovered`); if (opts.wishlist && ws.saved) lines.push(`${ws.saved} on my wishlist`);
  return new Promise((resolve, reject) => {
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data); rec.onerror = (e) => reject(e.error ?? new Error('Recording failed')); rec.onstop = () => resolve({ blob: new Blob(chunks, { type: vs.mime.split(';')[0] }), mime: vs.mime.split(';')[0], ext: vs.mime.includes('mp4') ? 'mp4' : 'webm' });
    const t0 = performance.now(), D = Math.PI / 180; rec.start(250);
    const frame = () => {
      const el = performance.now() - t0, k = Math.min(1, el / ms); backdrop(c, W, H); const lng0 = (net?.nodes?.[0]?.lng ?? history[0]?.lng ?? 15) + k * 120, R = 250, cx = W / 2, cy = 520; drawEarth(c, cx, cy, R, countries, 20, lng0, []);
      const l0 = lng0 * D, p0 = 20 * D, proj = (lng, lat) => { const p = lat * D, dl = lng * D - l0, cc = Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(dl); return [cx + Math.cos(p) * Math.sin(dl) * R, cy - (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(dl)) * R, cc > 0.02]; };
      c.save(); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.clip();
      if (opts.travels && k > 0.3) { c.fillStyle = `rgba(95,211,138,${0.5 * Math.min(1, (k - 0.3) / 0.2)})`; for (const n of visited) for (const ring of rings.get(n) ?? []) { c.beginPath(); let on = false; for (const [lo, la] of ring) { const [x, y, v] = proj(lo, la); if (!v) { on = false; continue; } on ? c.lineTo(x, y) : c.moveTo(x, y); on = true; } c.fill(); }
        if (k > 0.5 && net?.edges) { c.strokeStyle = 'rgba(234,255,242,.7)'; c.lineWidth = 1.5; const shown = Math.ceil(net.edges.length * Math.min(1, (k - 0.5) / 0.25)); for (const [i, j] of net.edges.slice(0, shown)) { const a = net.nodes[i], b = net.nodes[j]; c.beginPath(); let on = false; for (let s = 0; s <= 24; s++) { const q = arcPoint(a, b, s / 24), [x, y, v] = proj(q.lng, q.lat); if (!v) { on = false; continue; } const m = 1 + q.lift * 0.9; on ? c.lineTo(cx + (x - cx) * m, cy + (y - cy) * m) : c.moveTo(cx + (x - cx) * m, cy + (y - cy) * m); on = true; } c.stroke(); } } }
      const pts = []; if (opts.wishlist) for (const p of wishlist) pts.push([p, '#5aa9ff']); if (opts.discoveries) { for (const p of history) if (p.category !== 'flag') pts.push([p, '#f2c94c']); }
      pts.forEach(([p, col], i) => { const a = Math.min(1, Math.max(0, (k - 0.15 - (i / Math.max(1, pts.length)) * 0.4) / 0.08)); if (!a) return; const [x, y, v] = proj(p.lng, p.lat); if (!v) return; c.globalAlpha = a; c.fillStyle = col; c.beginPath(); c.arc(x, y, 5 + (1 - a) * 8, 0, 7); c.fill(); c.globalAlpha = 1; });
      if (opts.discoveries) flags.forEach((f, i) => { const a = Math.min(1, Math.max(0, (k - 0.25 - i * 0.04) / 0.08)); if (!a) return; const [x, y, v] = proj(f.lng, f.lat); if (!v) return; c.strokeStyle = '#e9e4d6'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 28 * a); c.stroke(); c.fillStyle = f.color; c.beginPath(); c.moveTo(x, y - 28 * a); c.lineTo(x + 18 * a, y - 22 * a); c.lineTo(x, y - 15 * a); c.closePath(); c.fill(); });
      c.restore(); c.textAlign = 'center'; c.fillStyle = '#e9d9a6'; c.font = `600 24px ${SANS}`; c.fillText('MY FOOTPRINT', W / 2, 90); c.fillStyle = '#fff'; c.font = `700 52px ${SERIF}`; c.fillText('Where on earth is this?', W / 2, 160);
      lines.forEach((l, i) => { const a = Math.min(1, Math.max(0, (k - 0.55 - i * 0.1) / 0.08)); c.globalAlpha = a; c.fillStyle = '#fff'; c.font = `500 36px ${SANS}`; c.fillText(l, W / 2, 900 + i * 62 + (1 - a) * 16); c.globalAlpha = 1; });
      if (el < ms + 400) requestAnimationFrame(frame); else rec.stop();
    }; frame();
  });
}
