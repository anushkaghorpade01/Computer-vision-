/**
 * Home-screen weather: blow to make clouds, trace a finger downward for rain. Everything is local; it only runs on the home screen.
 *  - Face: a separate CPU worker (public/face.worker.js) reads mouth blendshapes at ~10 Hz and is stopped when the home screen is left.
 *  - Breath microphone (optional, off by default): an analyser only reads loudness; audio is never recorded, stored or sent anywhere.
 *  - Rain gesture: reuses the existing hand-tracking results.
 *  - Drawing: two plain 2D canvases (behind the Earth and in front of it) with procedurally generated noise clouds. No filters/blur, dpr 1.
 */
import { BlowDetector, RainGesture } from './weather-gestures.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rand = (a, b) => a + Math.random() * (b - a);

/* ------------------------------------------------------------------ procedural cloud textures (value-noise fbm, lit from above) */
function hash(x, y, s) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, y, s) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); return lerp(lerp(hash(xi, yi, s), hash(xi + 1, yi, s), u), lerp(hash(xi, yi + 1, s), hash(xi + 1, yi + 1, s), u), v); }
function fbm(x, y, s) { let a = 0.5, f = 1, t = 0; for (let o = 0; o < 5; o++) { t += a * vnoise(x * f, y * f, s + o * 17); f *= 2.03; a *= 0.5; } return t; }
export function makeCloudTexture(seed, N = 160) {
  const cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d'), img = c.createImageData(N, N), d = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const nx = (x / N) * 2 - 1, ny = (y / N) * 2 - 1, r = Math.hypot(nx * 0.95, ny * 1.25);                                      // wider than tall, like a cumulus mass
    const wx = fbm(x / 38 + 5, y / 38, seed) * 1.6, wy = fbm(x / 38, y / 38 + 9, seed + 3) * 1.6;                                // domain warp: billows, not blobs
    d[y * N + x] = clamp(fbm(x / 26 + wx, y / 26 + wy, seed + 7) * 1.25 - 0.18, 0, 1) * smooth(1.0, 0.18, r);
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dens = d[i], up = y > 5 ? d[i - 5 * N] : dens, shade = clamp(0.8 + (dens - up) * -1.2 + 0.18 * (1 - y / N), 0.58, 1), a = smooth(0.1, 0.62, dens);
    img.data[i * 4] = 226 * shade + 12; img.data[i * 4 + 1] = 232 * shade + 12; img.data[i * 4 + 2] = 242 * shade + 8; img.data[i * 4 + 3] = a * 255;
  }
  c.putImageData(img, 0, 0); return cv;
}

/* ------------------------------------------------------------------ face worker link */
class FaceLink {
  constructor(env) { this.env = env; this.worker = null; this.state = 'off'; this.busy = false; this.last = null; this.sent = 0; this.id = 0; this.interval = 100; this.ms = 0; }
  start() {
    if (this.worker || typeof Worker === 'undefined') return; this.state = 'loading'; const base = new URL(this.env.base, location.href).href;
    try { this.worker = new Worker(`${base}face.worker.js`); } catch { this.state = 'failed'; return; }
    this.worker.onmessage = ({ data }) => {
      if (data.type === 'ready') this.state = 'ready';
      else if (data.type === 'error') { if (data.fatal !== false) this.state = 'failed'; this.busy = false; }
      else if (data.type === 'face') { this.busy = false; this.ms += (data.ms - this.ms) * 0.2; this.last = data.present ? { t: performance.now(), blend: data.blend, mouth: data.mouth, faceW: data.faceW } : null; }
    };
    this.worker.onerror = () => { this.state = 'failed'; };
    this.worker.postMessage({ type: 'init', base });
  }
  stop() { this.worker?.terminate(); this.worker = null; this.state = 'off'; this.busy = false; this.last = null; }
  tick(now) {
    const v = this.env.video; if (this.state !== 'ready' || !v || v.readyState < 2 || !v.videoWidth) return;
    if (this.busy && now - this.sent > 2500) this.busy = false;                                  // a lost reply must not stall detection forever
    if (this.busy || now - this.sent < this.interval) return; this.busy = true; this.sent = now; const id = ++this.id;
    createImageBitmap(v, { resizeWidth: 320, resizeQuality: 'low' }).then((b) => this.worker?.postMessage({ type: 'frame', bitmap: b, id }, [b])).catch(() => { this.busy = false; });
  }
}

/* ------------------------------------------------------------------ optional breath microphone (loudness only) */
class Mic {
  constructor() { this.state = 'off'; this.floor = 0.02; this.level = 0; this.buf = null; }
  async start() {
    if (this.state !== 'off') return; this.state = 'asking';
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext; this.ctx = new AC(); const src = this.ctx.createMediaStreamSource(this.stream);
      this.an = this.ctx.createAnalyser(); this.an.fftSize = 512; this.an.smoothingTimeConstant = 0.5; src.connect(this.an); this.buf = new Uint8Array(this.an.frequencyBinCount); this.state = 'on';   // never connected to the speakers or recorded
    } catch (e) { this.state = /NotAllowed|Permission/i.test(e?.name ?? '') ? 'denied' : 'unavailable'; }
  }
  stop() { this.stream?.getTracks().forEach((t) => t.stop()); this.ctx?.close?.(); this.stream = this.ctx = this.an = null; if (this.state === 'on' || this.state === 'asking') this.state = 'off'; this.level = 0; }
  /** 0..1 breath-like noise above the room's own floor. */
  read() {
    if (this.state !== 'on' || !this.an) return 0; this.an.getByteFrequencyData(this.buf); const lo = 3, hi = Math.min(this.buf.length, 60); let s = 0; for (let i = lo; i < hi; i++) s += this.buf[i];
    const v = s / ((hi - lo) * 255); this.floor = v < this.floor ? v : this.floor + (v - this.floor) * 0.002; this.level = clamp((v - this.floor) * 7, 0, 1); return this.level;
  }
}

/* ------------------------------------------------------------------ the weather */
export function createWeather({ env, audio, prefs, onState = () => {} }) {
  const back = document.createElement('canvas'), front = document.createElement('canvas');
  back.id = 'wx-back'; front.id = 'wx-front'; for (const c of [back, front]) { c.setAttribute('aria-hidden', 'true'); c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;opacity:0;transition:opacity .5s;'; }
  back.style.zIndex = '0'; front.style.zIndex = '3'; env.video.after(back); document.body.append(front);
  const bctx = back.getContext('2d'), fctx = front.getContext('2d');
  const face = new FaceLink(env), mic = new Mic(), blow = new BlowDetector(), rainG = new RainGesture();
  let blowAcc = 0, tex = null, puffs = [], drops = [], emitAcc = 0, mouth = null, perf = 1, perfT = 0, lastOffAt = 0, wasActive = false, faceBlocked = false, audioT = 0, lastLvl = -1, tempLayer = false, fade = 1;
  const rain = { phase: 'off', t0: 0, peak: 0, holdUntil: 0, level: 0 };
  const stats = { puffs: 0, drops: 0, blowing: false, rainLevel: 0, faceState: 'off', micState: 'off', perf: 1, rains: 0, blows: 0, faceMs: 0 };
  let debugFace = null;

  const ensureTex = () => { if (!tex) tex = [11, 29, 47, 71, 97].map((s) => makeCloudTexture(s)); return tex; };
  const W = () => innerWidth, H = () => innerHeight;
  function size() { for (const c of [back, front]) if (c.width !== W() || c.height !== H()) { c.width = W(); c.height = H(); } }

  function spawnPuff(x, y, o = {}) {
    const cap = Math.round(30 * perf); if (puffs.length >= cap) { const old = puffs.findIndex((p) => !p.temp); if (old >= 0) puffs.splice(old, 1); else return; }
    ensureTex(); puffs.push({ x, y, vx: o.vx ?? rand(-85, 85), vy: o.vy ?? rand(-60, -10), s0: o.s0 ?? rand(46, 90), s1: o.s1 ?? rand(230, 430), peak: o.peak ?? rand(0.34, 0.55), age: 0, life: o.life ?? rand(15, 24), grow: o.grow ?? rand(7, 11), tex: (Math.random() * 5) | 0, front: o.front ?? Math.random() < 0.5, rot: rand(-0.3, 0.3), rv: rand(-0.012, 0.012), temp: !!o.temp, fi: o.fi ?? 0.08, seed: Math.random() * 100 });
  }
  function startRain(strength = 0.7, now) {
    stats.rains++; const pk = 0.5 + 0.3 * strength;
    if (rain.phase === 'off' || rain.phase === 'release') { rain.phase = 'attack'; rain.t0 = now; rain.peak = pk; } else rain.peak = Math.min(1, rain.peak + 0.25);   // repeated gestures strengthen it
    rain.holdUntil = now + 5200;
    if (!puffs.length) { tempLayer = true; const n = 5; for (let i = 0; i < n; i++) spawnPuff(W() * ((i + 0.5) / n) + rand(-60, 60), H() * rand(0.02, 0.12), { s0: 300, s1: rand(420, 560), peak: rand(0.24, 0.36), life: 24, grow: 3, temp: true, vx: rand(-6, 6), vy: 0, fi: 0.12 }); }
  }
  function rainLevel(now) {
    if (rain.phase === 'off') return 0;
    if (rain.phase === 'attack') { const k = clamp((now - rain.t0) / 2200, 0, 1); if (k >= 1) rain.phase = 'hold'; return rain.peak * k * k * (3 - 2 * k); }
    if (rain.phase === 'hold') { if (now >= rain.holdUntil) { rain.phase = 'release'; rain.t0 = now; } return rain.peak; }
    const k = clamp((now - rain.t0) / 4200, 0, 1); if (k >= 1) { rain.phase = 'off'; return 0; } return rain.peak * (1 - k) * (1 - k);
  }
  function spawnDrop(front_) {
    const src = puffs.filter((p) => p.age > 1.2); if (!src.length) return;
    let tot = 0; const w = src.map((p) => { const a = p.peak * Math.min(1, p.age / 4) * (p.s1 / 400); tot += a; return a; }); let r = Math.random() * tot, p = src[0]; for (let i = 0; i < src.length; i++) { r -= w[i]; if (r <= 0) { p = src[i]; break; } }
    const sp = rand(560, 980) * (front_ ? 1.12 : 1), s = clamp(p.s0 + (p.s1 - p.s0) * 0.6, 120, 520);
    drops.push({ x: p.x + rand(-0.38, 0.38) * s, y: p.y + s * rand(0.12, 0.3), v: sp, len: sp * rand(0.022, 0.034), a: front_ ? rand(0.26, 0.5) : rand(0.18, 0.4), f: front_, wind: rand(30, 70) });
  }

  function step(now, dt, on) {
    // fade when the home screen is left; clouds/rain are cleared once invisible
    fade = on ? Math.min(1, fade + dt * 1.5) : Math.max(0, fade - dt * 1.2);
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]; p.age += dt; if (p.age >= p.life) { puffs.splice(i, 1); continue; }
      const k = p.age / p.life, damp = Math.pow(0.992, dt * 60), t = now / 1000 + p.seed;
      p.vx = p.vx * damp + (Math.sin(t * 0.21) * 3 + 5) * dt; p.vy = p.vy * damp + (Math.cos(t * 0.17) * 2.4 - 3) * dt;
      p.x += p.vx * dt + Math.sin(t * 0.4) * 4 * dt; p.y += p.vy * dt; p.rot += p.rv * dt;
      p.s = lerp(p.s0, p.s1, 1 - Math.pow(1 - Math.min(1, p.age / p.grow), 2)); p.a = p.peak * smooth(0, p.fi, k) * (1 - smooth(0.55, 1, k));
    }
    if (!puffs.some((p) => p.temp)) tempLayer = false;
    const lvl = on ? rainLevel(now) : 0; rain.level = lvl;
    if (lvl > 0.01 && puffs.length) { const rate = lvl * 330 * perf; emitAcc += rate * dt; let n = Math.floor(emitAcc); emitAcc -= n; n = Math.min(n, 18); while (n-- > 0 && drops.length < Math.round(720 * perf)) spawnDrop(Math.random() < 0.22); }
    const wH = H();
    for (let i = drops.length - 1; i >= 0; i--) { const d = drops[i]; d.y += d.v * dt; d.x += d.wind * dt; if (d.y > wH + 40) drops.splice(i, 1); }
    if (!on && fade <= 0 && (puffs.length || drops.length)) { puffs = []; drops = []; rain.phase = 'off'; }
  }

  function draw() {
    size(); const w = W(), h = H(), any = puffs.length || drops.length;
    if (!any) { if (back.style.opacity !== '0') { back.style.opacity = '0'; front.style.opacity = '0'; bctx.clearRect(0, 0, w, h); fctx.clearRect(0, 0, w, h); } return; }
    back.style.opacity = front.style.opacity = String(fade); bctx.clearRect(0, 0, w, h); fctx.clearRect(0, 0, w, h);
    if (puffs.length) { const T = ensureTex(); for (const [ctx, isF] of [[bctx, false], [fctx, true]]) { for (const p of puffs) { if (p.front !== isF || !(p.a > 0.003)) continue; ctx.globalAlpha = p.a * (isF ? 0.95 : 1); ctx.setTransform(1, 0, 0, 1, p.x, p.y); ctx.rotate(p.rot); const sw = p.s, sh = p.s * 0.72; ctx.drawImage(T[p.tex], -sw / 2, -sh / 2, sw, sh); } ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; } }
    if (drops.length) for (const [ctx, isF] of [[bctx, false], [fctx, true]]) {
      ctx.lineCap = 'round'; ctx.lineWidth = isF ? 1.5 : 1;
      for (let b = 0; b < 3; b++) {
        ctx.beginPath(); let any2 = false; for (const d of drops) { if (d.f !== isF || Math.min(2, Math.floor((d.a - 0.18) / 0.1)) !== b) continue; ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.wind * (d.len / d.v), d.y - d.len); any2 = true; }
        if (any2) { ctx.strokeStyle = `rgba(214,228,244,${(0.28 + b * 0.14) * (isF ? 1.1 : 0.9)})`; ctx.stroke(); }
      }
    }
  }

  return {
    stats, diag() { return { ...stats, puffs: puffs.length, drops: drops.length, rain: rain.phase, rainLevel: +rain.level.toFixed(2), temp: tempLayer, perf: +perf.toFixed(2), fade: +fade.toFixed(2), micState: mic.state, faceState: face.state, mouth }; },
    /** Test/debug hooks (only reachable through window.__atlas). */
    debug: { setFace(f) { debugFace = f; }, rain: (s = 0.8) => startRain(s, performance.now()), puff: (x, y) => spawnPuff(x, y) },
    update(now, dt, { active = false, hands = [], busy = false, mouthScreen = null } = {}) {
      const on = !!active && prefs().weather !== false;
      if (on) { lastOffAt = 0; if (!wasActive) { blow.reset(); rainG.reset(); } } else { lastOffAt ||= now; }
      wasActive = on;
      // workers/mic live only while on the home screen (with a short grace so brief modal opens do not restart them)
      if (on && env.trackingReady() && !faceBlocked) { if (face.state === 'off') face.start(); }
      if (!on && lastOffAt && now - lastOffAt > 1500) { if (face.state !== 'off') face.stop(); mic.stop(); }
      if (on && prefs().weatherMic && mic.state === 'off') mic.start(); if ((!prefs().weatherMic || !on) && mic.state === 'on') mic.stop();
      // performance governor: shed weather work before it can touch hand tracking
      if (now - perfT > 1500) { perfT = now; const ts = env.trackerStats?.(); if (ts && ts.camHz > 5) { const r = ts.trackHz / ts.camHz; perf = r < 0.8 ? Math.max(0.3, perf * 0.8) : Math.min(1, perf + 0.06); faceBlocked = perf <= 0.32 && r < 0.6; if (faceBlocked && face.state !== 'off') face.stop(); } face.interval = perf < 0.6 ? 170 : 100; }
      if (on) {
        if (debugFace) face.last = { t: now, blend: debugFace.blend, mouth: debugFace.mouth ?? { x: 0.5, y: 0.6 } }; else if (face.state === 'ready') face.tick(now);
        const fl = face.last && now - face.last.t < 700 ? face.last : null, micLvl = mic.read();
        const b = busy ? null : blow.update(now, fl?.blend, { mic: micLvl });
        if (fl?.mouth) { const m = mouthScreen ?? env.videoToScreen(fl.mouth.x, fl.mouth.y); mouth = mouth ? { x: lerp(mouth.x, m.x, 0.35), y: lerp(mouth.y, m.y, 0.35) } : { x: m.x, y: m.y }; } else if (!blow.active) mouth = null;
        if (b?.active && mouth) { if (!stats.blowing) stats.blows++; blowAcc += (1.1 + 1.7 * b.strength) * perf * dt; while (blowAcc >= 1) { blowAcc -= 1; spawnPuff(mouth.x + rand(-14, 14), mouth.y + rand(-10, 10)); } }
        stats.blowing = !!b?.active;
        if (!busy && rainG.update(now, hands, { busy })) startRain(0.8, now); else if (busy) rainG.reset();
      } else { stats.blowing = false; }
      const dtc = Math.min(0.1, dt); step(now, dtc, on);
      // rain audio follows the rainfall level
      if (now - audioT > 100) { audioT = now; const l = on ? rain.level : 0; if (Math.abs(l - lastLvl) > 0.02 || (l === 0 && lastLvl !== 0)) { lastLvl = l; audio.setRain(l); } }
      draw(); stats.puffs = puffs.length; stats.drops = drops.length; stats.rainLevel = rain.level; stats.faceState = face.state; stats.micState = mic.state; stats.perf = perf; stats.faceMs = face.ms;
    },
    destroy() { face.stop(); mic.stop(); back.remove(); front.remove(); },
  };
}

