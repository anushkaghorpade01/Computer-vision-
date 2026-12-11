/** One-second thumbs-up hold. A held thumb never repeats: the pose must be released before the next confirmation. */
export class ThumbsHold {
  constructor({ holdMs = 1000, armMs = 120, graceMs = 100, releaseMs = 350 } = {}) { Object.assign(this, { holdMs, armMs, graceMs, releaseMs }); this.needRelease = true; this.reset(); }
  reset() { this.t0 = null; this.armSince = null; this.offSince = null; this.progress = 0; }
  rearm() { this.reset(); this.needRelease = true; }
  /** -> { event: null|'start'|'cancel'|'complete', progress } */
  update(now, { thumbs, trackOk, enabled }) {
    if (thumbs) this.offSince = null; else { this.offSince ??= now; if (now - this.offSince >= this.releaseMs) this.needRelease = false; }
    if (!enabled) { const was = this.t0 != null; this.reset(); return { event: was ? 'cancel' : null, progress: 0 }; }
    if (this.t0 != null) {
      if (!trackOk || (!thumbs && now - this.offSince > this.graceMs)) { this.reset(); return { event: 'cancel', progress: 0 }; }
      this.progress = Math.min(1, (now - this.t0) / this.holdMs);
      if (this.progress >= 1) { this.reset(); this.needRelease = true; return { event: 'complete', progress: 1 }; }
      return { event: null, progress: this.progress };
    }
    if (thumbs && trackOk && !this.needRelease) { this.armSince ??= now; if (now - this.armSince >= this.armMs) { this.t0 = now; this.armSince = null; this.progress = 0; return { event: 'start', progress: 0 }; } } else this.armSince = null;
    return { event: null, progress: 0 };
  }
}
