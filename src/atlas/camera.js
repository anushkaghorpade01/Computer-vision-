import * as THREE from 'three';
/** Camera moves and screen projection on top of the existing Earth (main.js owns the renderer; this only sets view/T and reads matrices). */
const D2R = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _o = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3();

export function makeCamera({ view, T, S, geoAt, zoomMax }) {
  return {
    anim: null,
    crosshair: () => geoAt(),
    cancel() { if (this.anim) { const r = this.anim.resolve; this.anim = null; r(); } },
    /** Fly to a point, framing a visible radius in km (smooth, with a zoom-out dip on long hops). Locks the Earth while it runs. */
    fly(lat, lng, viewKm = 300, ms = 2200) {
      this.cancel();
      const ang = Math.max(viewKm / 6371, 0.002), z1 = clamp(1 / Math.sin(Math.min(ang * 1.5, Math.PI / 2)), 1, zoomMax);
      const lz0 = Math.log(S.zoom), lz1 = Math.log(z1), lat0 = view.lat, lng0 = view.lng, lat1 = lat * D2R, lng1 = -lng * D2R;
      let dl = lng1 - lng0; dl = ((((dl + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
      const dist = Math.hypot(lat1 - lat0, dl * Math.cos((lat0 + lat1) / 2)), need = Math.log(1 / Math.max(Math.sin(clamp(dist * 0.9 + 0.02, 0.02, 1.5)), 0.02));
      const dip = clamp(Math.max(0, Math.min(lz0, lz1) - Math.max(0, need)), 0, 5);
      return new Promise((resolve) => { this.anim = { t0: null, ms, lat0, lng0, dl, lat1, lz0, lz1, dip, resolve }; });
    },
    step(now) {
      const a = this.anim; if (!a) return; a.t0 ??= now;
      const k = clamp((now - a.t0) / a.ms, 0, 1), e = ease(k);
      view.lat = clamp(a.lat0 + (a.lat1 - a.lat0) * e, -1.48, 1.48); view.lng = a.lng0 + a.dl * e;
      T.zoom = Math.exp(Math.max(0, a.lz0 + (a.lz1 - a.lz0) * e - a.dip * Math.sin(Math.PI * e)));
      if (k >= 1) { this.anim = null; T.zoom = Math.exp(a.lz1); a.resolve(); }
    },
  };
}
/** lat/lng (+optional lift above the surface) -> screen px, or {ok:false} on the far side. Same maths as the map labels. */
export function project(earth, camera, toScreen, lat, lng, lift = 0) {
  const phi = lat * D2R, lam = lng * D2R, cp = Math.cos(phi), sx = cp * Math.sin(lam), sy = Math.sin(phi), sz = cp * Math.cos(lam), R = 100 * (1 + lift);
  _w.set(100 * sx, 100 * sy, 100 * sz).applyMatrix4(earth.matrixWorld); earth.getWorldPosition(_o); camera.getWorldPosition(_c);
  _n.subVectors(_w, _o); if (_n.dot(_v.subVectors(_c, _w)) <= 0) return { ok: false, x: 0, y: 0 };
  _v.set(R * sx, R * sy, R * sz).applyMatrix4(earth.matrixWorld).project(camera); if (_v.z > 1 || _v.z < -1) return { ok: false, x: 0, y: 0 };
  const s = toScreen(_v.x, _v.y); return { ok: true, x: s.x, y: s.y };
}
