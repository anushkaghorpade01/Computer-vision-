import test from 'node:test';
import assert from 'node:assert/strict';
import { BlowDetector, RainGesture } from '../src/atlas/weather-gestures.js';

const run = (det, frames, { dt = 33, mic = 0 } = {}) => { let t = 1000, any = false, last; for (const f of frames) { last = det.update(t, f, { mic }); any ||= last.active; t += dt; } return { any, last }; };
const rep = (o, n) => Array.from({ length: n }, () => o);
const BLOWING = { mouthPucker: 0.72, mouthFunnel: 0.5, jawOpen: 0.15 };
test('blow: a sustained rounded-lip O is detected and ends when released', () => {
  const d = new BlowDetector(); const a = run(d, rep(BLOWING, 20)); assert.ok(a.any && a.last.active && a.last.strength > 0.3);
  const b = run(d, rep({ mouthPucker: 0.05 }, 12)); assert.equal(b.last.active, false);
});
test('blow: talking, smiling, laughing, yawning and a plain open mouth do not trigger', () => {
  const talk = Array.from({ length: 90 }, (_, i) => ({ mouthPucker: i % 6 < 2 ? 0.4 : 0.05, mouthFunnel: 0.2, jawOpen: 0.1 + 0.4 * ((i % 8) / 8) }));
  assert.equal(run(new BlowDetector(), talk).any, false);
  assert.equal(run(new BlowDetector(), rep({ mouthSmileLeft: 0.7, mouthSmileRight: 0.7, mouthPucker: 0.05, jawOpen: 0.2 }, 40)).any, false);
  assert.equal(run(new BlowDetector(), rep({ mouthSmileLeft: 0.6, mouthSmileRight: 0.6, jawOpen: 0.7, mouthPucker: 0.1 }, 40)).any, false);
  assert.equal(run(new BlowDetector(), rep({ jawOpen: 0.9, mouthPucker: 0.05 }, 40)).any, false);
  assert.equal(run(new BlowDetector(), rep({ jawOpen: 0.6, mouthPucker: 0.6, mouthFunnel: 0.5 }, 40)).any, false, 'wide-open round mouth is a yawn/"ah", not a blow');
});
test('blow: a quick pucker (a passing "oo") shorter than the hold time does not trigger', () => {
  assert.equal(run(new BlowDetector(), [...rep({}, 10), ...rep(BLOWING, 4), ...rep({}, 10)]).any, false);
});
test('blow: the microphone only helps near the threshold and never triggers on its own', () => {
  assert.equal(run(new BlowDetector(), rep({ mouthPucker: 0.05 }, 40), { mic: 1 }).any, false);
  const edge = { mouthPucker: 0.42, mouthFunnel: 0.25, jawOpen: 0.1 };
  assert.equal(run(new BlowDetector(), rep(edge, 30), { mic: 0 }).any, false);
  assert.equal(run(new BlowDetector(), rep(edge, 30), { mic: 0.8 }).any, true);
});

// ---- rain gesture: synthetic pointing hand with the finger at `deg` (image space: -90 up, 90 down), wrist at (wx, wy)
function point(deg, wx = 0.5, wy = 0.75) {
  const r = (deg * Math.PI) / 180, dir = { x: Math.cos(r), y: Math.sin(r) }, perp = { x: -dir.y, y: dir.x }, lm = Array.from({ length: 21 }, () => ({ x: wx, y: wy, z: 0 }));
  const at = (k, s, p = 0) => { lm[k] = { x: wx + dir.x * s + perp.x * p, y: wy + dir.y * s + perp.y * p, z: 0 }; };
  at(9, 0.15, 0); at(5, 0.15, 0.03); at(6, 0.22, 0.03); at(8, 0.38, 0.03); at(4, 0.2, -0.12);
  for (const [tip, pip, p] of [[12, 10, 0.0], [16, 14, -0.03], [20, 18, -0.06]]) { at(pip, 0.19, p); at(tip, 0.13, p); }
  return [{ landmarks: lm, label: 'Right' }];
}
const sweep = (g, from, to, ms, { step = 33, wx = 0.5, drift = 0 } = {}) => { let t = 5000, fired = false; const n = Math.max(1, Math.round(ms / step)); for (let i = 0; i <= n; i++) { const a = from + ((to - from) * i) / n; fired ||= g.update(t, point(a, wx + (drift * i) / n), {}); t += step; } return fired; };
const hold = (g, deg, ms) => { let t = 1000; for (let i = 0; i < ms / 33; i++) { g.update(t, point(deg), {}); t += 33; } };
test('rain: finger up then swept clearly downward in one motion fires once', () => {
  const g = new RainGesture(); hold(g, -90, 400); assert.equal(sweep(g, -90, 100, 600), true);
});
test('rain: sweeping the other way round also counts', () => {
  const g = new RainGesture(); hold(g, -90, 400); assert.equal(sweep(g, -90, -280, 600), true);
});
test('rain: pointing up without rotating, a small wiggle, or a sideways sweep does not fire', () => {
  let g = new RainGesture(); hold(g, -90, 400); assert.equal(sweep(g, -90, -90, 800), false);
  g = new RainGesture(); hold(g, -90, 400); assert.equal(sweep(g, -90, -50, 400), false);
  g = new RainGesture(); hold(g, -90, 400); assert.equal(sweep(g, -90, 0, 500), false, 'a quarter turn to horizontal is not a downward sweep');
});
test('rain: sweeping without first holding the finger upright does not fire', () => {
  assert.equal(sweep(new RainGesture(), 0, 180, 600), false);
});
test('rain: too slow (a lazy drift) does not fire, and it needs the pointing pose throughout', () => {
  const g = new RainGesture(); hold(g, -90, 400); assert.equal(sweep(g, -90, 100, 2600), false);
  const g2 = new RainGesture(); hold(g2, -90, 400); let t = 9000; const f = [g2.update(t, point(-60)), g2.update(t += 33, []), g2.update(t += 33, []), g2.update(t += 33, []), g2.update(t += 33, []), g2.update(t += 33, point(100))]; assert.ok(f.every((x) => !x));
});
test('rain: busy (menu dwell or Earth gesture) cancels, and there is a cooldown', () => {
  const g = new RainGesture(); hold(g, -90, 400); let t = 7000, fired = false; for (let i = 0; i <= 18; i++) { fired ||= g.update(t, point(-90 + (190 * i) / 18), { busy: true }); t += 33; } assert.equal(fired, false);
  const g2 = new RainGesture(); hold(g2, -90, 400); assert.equal(sweep(g2, -90, 100, 600), true); hold(g2, -90, 300); assert.equal(sweep(g2, -90, 100, 600), false, 'cooldown');
});
