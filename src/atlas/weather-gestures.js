/**
 * Pure detection logic for the home-screen weather: a "blow" (pursed, rounded lips like blowing out a candle) from face blendshapes, and a "rain"
 * gesture (index finger raised, then deliberately swept downward in one motion) from hand landmarks. No DOM, no timers: callers pass `now` in ms.
 */
import { isPointing } from './pointer.js';

export const BLOW = { enterPucker: 0.5, exitPucker: 0.32, minFunnel: 0.2, strongPucker: 0.75, maxJaw: 0.45, maxSmile: 0.3, maxStretch: 0.35, enterMs: 220, exitMs: 180, micBoost: 0.12 };

/**
 * Blowing = rounded, pursed lips: mouthPucker high with some mouthFunnel, jaw only slightly open, no smile or stretch. A wide-open jaw (yawn, laugh,
 * speech vowels), smiling, or a stretched mouth all fail one of those tests. The pose must hold for `enterMs`, so a passing "oo" in speech does not count,
 * and it ends after `exitMs` without it. `mic` (0..1 breath-noise above the room floor, optional) only relaxes the thresholds a little: it never triggers alone.
 */
export class BlowDetector {
  constructor(cfg = BLOW) { this.cfg = cfg; this.reset(); }
  reset() { this.active = false; this.since = null; this.lost = null; this.strength = 0; }
  update(now, b, { mic = 0 } = {}) {
    const c = this.cfg; if (!b) { this.reset(); return { active: false, strength: 0 }; }
    const relax = mic > 0.25 ? c.micBoost * Math.min(1, mic) : 0;
    const pucker = b.mouthPucker ?? 0, funnel = b.mouthFunnel ?? 0, jaw = b.jawOpen ?? 0, smile = Math.max(b.mouthSmileLeft ?? 0, b.mouthSmileRight ?? 0), stretch = Math.max(b.mouthStretchLeft ?? 0, b.mouthStretchRight ?? 0);
    const shape = (pucker >= (this.active ? c.exitPucker : c.enterPucker) - relax) && (funnel >= c.minFunnel - relax / 2 || pucker >= c.strongPucker) && jaw <= c.maxJaw && smile <= c.maxSmile && stretch <= c.maxStretch;
    if (shape) { this.lost = null; this.since ??= now; if (!this.active && now - this.since >= c.enterMs) this.active = true; }
    else { this.since = null; this.lost ??= now; if (this.active && now - this.lost >= c.exitMs) { this.active = false; this.strength = 0; } }
    this.strength = this.active ? Math.max(0.25, Math.min(1, (pucker - 0.3) / 0.5 + (mic > 0.25 ? 0.15 : 0))) : 0;
    return { active: this.active, strength: this.strength };
  }
}

export const RAIN = { upTol: 38, minSweepDeg: 95, maxSweepMs: 1300, armMs: 200, endTolDeg: 60, cooldownMs: 1400, maxTravel: 0.4, minSpeedDegS: 110 };
const deg = (r) => (r * 180) / Math.PI;
const wrap = (a) => { while (a > 180) a -= 360; while (a < -180) a += 360; return a; };
/** Direction of the index finger (knuckle -> tip) in image space, degrees: -90 = straight up, 0 = right, 90 = straight down. */
export const fingerAngle = (lm) => deg(Math.atan2(lm[8].y - lm[5].y, lm[8].x - lm[5].x));

/**
 * Rain gesture: a clean index-finger point held roughly upright (armed), then the finger direction rotates one way through at least ~95 degrees
 * within ~1.3 s and ends clearly past horizontal, pointing downward, with the hand staying a pointing hand throughout. General hand movement does not
 * rotate the finger direction like that; waving, a static point, or any other pose never fires. `busy` (menu dwell, Earth gesture) cancels it.
 */
export class RainGesture {
  constructor(cfg = RAIN) { this.cfg = cfg; this.reset(); this.lastFire = -1e9; }
  reset() { this.state = 'idle'; this.upSince = null; this.start = null; this.prev = null; this.sum = 0; this.path = null; this.misses = 0; }
  /** @returns {boolean} true on the frame the gesture completes */
  update(now, hands, { busy = false } = {}) {
    const c = this.cfg; const h = busy ? null : hands.find((x) => isPointing(x.landmarks));
    if (!h) { if (this.state === 'sweep' && ++this.misses <= 3) return false; this.reset(); return false; }
    this.misses = 0; const lm = h.landmarks, a = fingerAngle(lm), up = Math.abs(wrap(a + 90)), cx = lm[5].x, cy = lm[5].y;
    if (this.state === 'idle') {
      if (up <= c.upTol) { this.upSince ??= now; if (now - this.upSince >= c.armMs) { this.state = 'armed'; } } else this.upSince = null;
      this.prev = a; this.path = { x: cx, y: cy }; return false;
    }
    const d = wrap(a - this.prev); this.prev = a;
    if (this.state === 'armed') {
      if (up <= c.upTol) { this.path = { x: cx, y: cy }; return false; }                  // still upright: stay armed
      if (Math.abs(d) < 0.5) return false;
      this.state = 'sweep'; this.start = now; this.sum = 0; this.dir = Math.sign(d); this.startUp = { x: this.path.x, y: this.path.y };
    }
    // sweeping: rotation must keep one direction (small wobbles allowed)
    if (Math.sign(d) === this.dir || Math.abs(d) < 6) this.sum += d * this.dir; else if (Math.abs(d) >= 6) { this.reset(); return false; }
    if (now - this.start > c.maxSweepMs) { this.reset(); return false; }
    if (Math.hypot(cx - this.startUp.x, cy - this.startUp.y) > c.maxTravel) { this.reset(); return false; }
    const pointingDown = Math.abs(wrap(a - 90)) <= c.endTolDeg;                                // finger ends clearly below horizontal
    if (this.sum >= c.minSweepDeg && pointingDown) {
      const speed = this.sum / Math.max(0.05, (now - this.start) / 1000), ok = speed >= c.minSpeedDegS && now - this.lastFire > c.cooldownMs;
      if (ok) this.lastFire = now; this.reset(); return ok;
    }
    return false;
  }
}
