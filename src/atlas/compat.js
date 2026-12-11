/** Existing performance gate (carried over unchanged): median hand-tracking rate >= 27 Hz and p10 >= 22 Hz, measured for 5 s under the real Earth render load. */
export const COMPAT = { minHz: 27, targetHz: 30, p10MinHz: 22, warmupMs: 1500, measureMs: 5000, giveUpMs: 25000 };

const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };

/**
 * Device compatibility check. Measures the hand tracker's real result rate (stats.trackHz) for a few seconds while the Earth is on screen and being moved
 * (the game spins it), so the number reflects a representative rendering load. Separates the three ways it can fail:
 *   camera permission denied  /  no camera or camera error  /  tracking too slow (the only case where the game refuses to start).
 * deps: { stats() -> {trackHz}, status() -> 'loading'|'ready'|'failed', error() -> Error|null, skip?: boolean }
 */
export class DeviceCheck {
  constructor({ stats, status, error, skip = false, cfg = COMPAT }) { Object.assign(this, { stats, status, error, skip, cfg }); this.ok = false; this.reset(); }
  get passed() { return this.ok; }
  reset() { this.phase = 'waiting'; this.t0 = null; this.samples = []; this.lastSample = 0; this.cameraProblem = null; this.startedAt = null; this.hz = null; }
  update(now, { summoned = true } = {}) {
    const c = this.cfg; if (this.ok || this.skip) { this.ok = true; return { phase: 'pass', hz: this.hz, minHz: c.minHz }; }
    this.startedAt ??= now;
    const st = this.status();
    if (st === 'failed') {
      const n = this.error()?.name ?? '';
      this.cameraProblem = /NotAllowed|PermissionDenied|Security/i.test(n) ? 'denied' : /NotFound|DevicesNotFound|Overconstrained/i.test(n) ? 'missing' : 'error';
      this.phase = `camera-${this.cameraProblem}`; return { phase: this.phase, minHz: c.minHz, detail: this.error()?.message ?? '' };
    }
    if (st !== 'ready' || !summoned) { this.t0 = null; this.samples = []; this.phase = 'waiting'; return { phase: 'waiting' }; }
    if (this.phase === 'fail-perf') return { phase: 'fail-perf', hz: this.hz, minHz: c.minHz, targetHz: c.targetHz };
    this.t0 ??= now; const el = now - this.t0;
    if (el > c.warmupMs && now - this.lastSample > 250) { this.lastSample = now; this.samples.push(this.stats().trackHz); }
    const progress = Math.min(1, Math.max(0, (el - c.warmupMs) / c.measureMs)), live = this.stats().trackHz;
    if (el >= c.warmupMs + c.measureMs) {
      this.hz = median(this.samples); const p10 = pct(this.samples, 0.1);
      if (this.hz <= 0.5) { this.cameraProblem = 'error'; this.phase = 'camera-error'; return { phase: 'camera-error', minHz: c.minHz, detail: 'The camera is not delivering frames.' }; }
      if (this.hz >= c.minHz && p10 >= c.p10MinHz) { this.ok = true; this.phase = 'pass'; return { phase: 'pass', hz: this.hz, minHz: c.minHz }; }
      this.phase = 'fail-perf'; return { phase: 'fail-perf', hz: this.hz, p10, minHz: c.minHz, targetHz: c.targetHz };
    }
    this.phase = 'measuring'; return { phase: 'measuring', hz: live, progress, minHz: c.minHz };
  }
}
