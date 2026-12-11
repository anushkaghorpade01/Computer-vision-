/**
 * Single-index-finger pointing cursor for the interface. A pointing hand (index out, other fingers curled, thumb not touching) moves a cursor;
 * when the fingertip is over an interactive element a ring fills over 1 s and the element is activated, then must be left before it can fire again.
 * Earth gestures never reach this: it only acts on 'pointing' (a pose Earth navigation does not use) and only over interface elements.
 */
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const SEL = 'button, a[href], [data-dwell], label.layer, input[type=checkbox], input[type=search], input[type=text]';
/** True for a clean single-finger point (normalised landmarks). */
export function isPointing(lm) {
  if (!lm || lm.length < 21) return false;
  const w = lm[0], palm = dist(lm[0], lm[9]) || 1, ext = (tip, pip) => dist(lm[tip], w) > dist(lm[pip], w) * 1.12, curled = (tip, pip) => dist(lm[tip], w) < dist(lm[pip], w) * 1.04;
  return ext(8, 6) && dist(lm[8], w) > palm * 1.25 && curled(12, 10) && curled(16, 14) && curled(20, 18) && dist(lm[4], lm[8]) > palm * 0.45;
}
export class FingerPointer {
  constructor({ ui, getHands, toScreen, dwellMs = 1000, isBlocked = () => false, onDwell }) { Object.assign(this, { ui, getHands, toScreen, dwellMs, isBlocked, onDwell }); this.el = null; this.t0 = 0; this.armed = true; this.last = null; this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.pointing = false; this.over = null; this.lost = 0; }
  #target(x, y) {
    for (const e of document.elementsFromPoint(x, y)) { if (e === this.ui.cursor || !this.ui.root.contains(e) && !this.ui.ringEl.contains(e)) continue; const t = e.closest?.(SEL); if (t && this.ui.root.contains(t) && !t.disabled && !t.hidden && getComputedStyle(t).visibility !== 'hidden') return t; }
    return null;
  }
  /** Returns the smoothed fingertip state for other layers (stars): { x, y, vx, vy, pointing, overUI }. */
  update(now, { enabled = true } = {}) {
    const hands = this.getHands(), cur = this.ui.cursor; let tip = null;
    if (enabled && !this.isBlocked()) for (const h of hands) if (isPointing(h.landmarks)) { const p = this.toScreen(h.landmarks[8].x, h.landmarks[8].y); tip = p; break; }
    if (!tip) { this.lost++; if (this.lost > 4) { this.pointing = false; this.#leave(); cur.style.opacity = '0'; } return { x: this.x, y: this.y, vx: 0, vy: 0, pointing: false, overUI: false }; }
    this.lost = 0; const dt = Math.max(1, now - (this.last ?? now - 16)); this.last = now;
    const nx = this.pointing ? this.x + (tip.x - this.x) * 0.45 : tip.x, ny = this.pointing ? this.y + (tip.y - this.y) * 0.45 : tip.y; this.vx = ((nx - this.x) / dt) * 1000; this.vy = ((ny - this.y) / dt) * 1000; this.x = nx; this.y = ny; this.pointing = true;
    cur.style.opacity = '1'; cur.style.transform = `translate(${nx}px, ${ny}px)`;
    const el = this.#target(nx, ny);
    if (el !== this.over) { this.#leave(); this.over = el; if (el && (el !== this.fired)) { this.t0 = now; el.classList.add('dwell-on'); } if (!el) this.fired = null; }
    if (this.over && this.over !== this.fired) {
      const p = Math.min(1, (now - this.t0) / this.dwellMs); this.ui.cfg.style.strokeDashoffset = String(113.1 * (1 - p));
      if (p >= 1) { const el2 = this.over; this.fired = el2; el2.classList.remove('dwell-on'); this.ui.cfg.style.strokeDashoffset = '113.1'; this.onDwell?.(el2); el2.click?.(); if (el2.matches('input[type=search], input[type=text]')) el2.focus(); }
    } else this.ui.cfg.style.strokeDashoffset = '113.1';
    return { x: nx, y: ny, vx: this.vx, vy: this.vy, pointing: true, overUI: !!this.over };
  }
  #leave() { if (this.over) this.over.classList.remove('dwell-on'); this.over = null; this.ui.cfg.style.strokeDashoffset = '113.1'; }
}
