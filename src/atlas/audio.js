/** Synthesised sound (no audio files): a quiet space drone plus understated effects. Browsers only allow audio after a click/key/touch, so it starts on the first one. */
export function createAudio({ volume = 0.5, muted = false } = {}) {
  let ctx = null, master = null, amb = null, vol = volume, mute = muted, started = false;
  const level = () => (mute ? 0 : vol);
  function ensure() {
    if (ctx) return ctx; const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext; if (!AC) return null;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = level(); master.connect(ctx.destination); return ctx;
  }
  function startAmbient() {
    if (amb || !ensure()) return; const g = ctx.createGain(); g.gain.value = 0; g.connect(master);
    const mk = (f, type, gain) => { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = type; o.frequency.value = f; og.gain.value = gain; o.connect(og).connect(g); o.start(); return o; };
    const a = mk(55, 'sine', 0.35), b = mk(82.6, 'sine', 0.18), c = mk(110.4, 'triangle', 0.05);
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 0.6; lfo.connect(lg); lg.connect(b.frequency); lfo.start();
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0); let l = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; l = (l + 0.02 * w) / 1.02; d[i] = l * 3.5; }
    const n = ctx.createBufferSource(); n.buffer = buf; n.loop = true; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; const ng = ctx.createGain(); ng.gain.value = 0.5; n.connect(lp).connect(ng).connect(g); n.start();
    g.gain.linearRampToValueAtTime(0.16, ctx.currentTime + 4); amb = { g, nodes: [a, b, c, lfo, n] };
  }
  const tone = (f, t0, dur, { type = 'sine', gain = 0.12, to = null, attack = 0.01 } = {}) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t0); if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); o.connect(g).connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
  };
  const SFX = {
    summon: (t) => { tone(220, t, 1.1, { gain: 0.08, to: 330, attack: 0.2 }); tone(330, t + 0.08, 1.2, { gain: 0.06, to: 495, attack: 0.25 }); },
    flag: (t) => { tone(140, t, 0.18, { gain: 0.16, to: 60 }); tone(784, t + 0.12, 0.9, { gain: 0.07 }); tone(1175, t + 0.2, 0.9, { gain: 0.04 }); },
    star: (t) => { tone(1568, t, 0.5, { gain: 0.05, to: 2093 }); tone(2349, t + 0.06, 0.6, { gain: 0.025 }); },
    submit: (t) => { tone(520, t, 0.12, { gain: 0.07, type: 'triangle' }); tone(390, t + 0.07, 0.18, { gain: 0.05, type: 'triangle' }); },
    correct: (t) => { tone(523, t, 0.5, { gain: 0.08 }); tone(659, t + 0.12, 0.6, { gain: 0.08 }); tone(784, t + 0.24, 0.9, { gain: 0.06 }); },
    incorrect: (t) => { tone(247, t, 0.5, { gain: 0.07, type: 'triangle', to: 196 }); tone(185, t + 0.16, 0.7, { gain: 0.05, type: 'triangle', to: 147 }); },
    complete: (t) => { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.11, 1.1, { gain: 0.06 })); },
    wish: (t) => { tone(880, t, 0.5, { gain: 0.06 }); tone(1320, t + 0.09, 0.7, { gain: 0.04 }); },
    tick: (t) => tone(660, t, 0.06, { gain: 0.03, type: 'triangle' }),
  };
  /* Rain: soft band-limited noise whose level follows the rainfall; its own gain so environmental sound can be muted separately. */
  let rainNode = null, envMute = false, rainLevel = 0;
  function startRain() {
    if (rainNode || !ensure()) return; const len = ctx.sampleRate * 3, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.11; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 600; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 0.35;
    const g = ctx.createGain(); g.gain.value = 0; src.connect(hp).connect(bp).connect(g).connect(master); src.start(); rainNode = { g, src };
  }
  function applyRain() { if (!rainNode) return; rainNode.g.gain.setTargetAtTime(envMute ? 0 : rainLevel * 0.16, ctx.currentTime, 0.35); }
  return {
    setRain(level) { rainLevel = Math.max(0, Math.min(1, level)); if (!ctx || ctx.state !== 'running') return; if (rainLevel > 0.001) startRain(); applyRain(); },
    setEnvMuted(m) { envMute = !!m; applyRain(); },
    get started() { return started; }, get muted() { return mute; }, get volume() { return vol; }, get available() { return !!(globalThis.AudioContext ?? globalThis.webkitAudioContext); },
    /** Call from a real user gesture (click/key/touch). Safe to call repeatedly. */
    unlock() { if (!ensure()) return; ctx.resume?.(); if (!started) { started = true; startAmbient(); } },
    setVolume(v) { vol = Math.min(1, Math.max(0, v)); if (master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.05); },
    setMuted(m) { mute = !!m; if (master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.05); },
    play(name) { if (!ctx || ctx.state !== 'running' || mute || !SFX[name]) return; try { SFX[name](ctx.currentTime + 0.01); } catch { /* ignore */ } },
  };
}
