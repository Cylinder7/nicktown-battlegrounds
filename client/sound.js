import { settings } from './settings.js';

/** Every sound is made here from tones and noise. */
let ctx, out, noiseBuf, ear = { x: 0, z: 0, yaw: 0 };
export function wake() {
  if (!ctx) {
    const C = window.AudioContext; if (!C) return;
    ctx = new C(); const comp = ctx.createDynamicsCompressor(); out = ctx.createGain(); out.connect(comp); comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    setVolume();
  }
  if (ctx.state === 'suspended') ctx.resume();
}
export function setVolume() { if (out) out.gain.value = settings.volume; }
export function listen(x, z, yaw) { ear = { x, z, yaw }; }

function place(at, k) {
  const g = ctx.createGain(); let v = k, pan = 0;
  if (at) { const dx = at.x - ear.x, dz = at.z - ear.z, d = Math.hypot(dx, dz); v *= 1 / (1 + (d / 9) ** 2); if (d > 0.5) pan = (-Math.cos(ear.yaw) * dx + Math.sin(ear.yaw) * dz) / d * Math.min(1, d / 5) * 0.7; }
  if (v < 0.01) return null;
  g.gain.value = v; const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(out); return g;
}
function tone(o, type, f0, f1, t, len, v, wob = 0) {
  const s = ctx.createOscillator(), g = ctx.createGain(), a = ctx.currentTime + t; s.type = type; s.frequency.setValueAtTime(f0, a); s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), a + len);
  if (wob) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = wob; lg.gain.value = f0 * 0.12; l.connect(lg); lg.connect(s.frequency); l.start(a); l.stop(a + len); }
  g.gain.setValueAtTime(0.0001, a); g.gain.linearRampToValueAtTime(v, a + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, a + len); s.connect(g); g.connect(o); s.start(a); s.stop(a + len + 0.02);
}
function noise(o, type, f0, f1, t, len, v, q = 1) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), a = ctx.currentTime + t; s.buffer = noiseBuf; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, a); f.frequency.exponentialRampToValueAtTime(f1, a + len);
  g.gain.setValueAtTime(0.0001, a); g.gain.linearRampToValueAtTime(v, a + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, a + len); s.connect(f); f.connect(g); g.connect(o); s.start(a, Math.random()); s.stop(a + len + 0.02);
}
const S = {
  swing: (o) => noise(o, 'bandpass', 900, 2600, 0, 0.13, 0.35, 1.5),
  hit: (o) => { tone(o, 'sine', 190, 55, 0, 0.14, 0.9); noise(o, 'lowpass', 3200, 500, 0, 0.09, 0.7); },
  bighit: (o) => { tone(o, 'sine', 150, 34, 0, 0.3, 1.1); noise(o, 'lowpass', 4200, 260, 0, 0.2, 0.9); tone(o, 'square', 90, 40, 0, 0.1, 0.2); },
  block: (o) => { tone(o, 'triangle', 520, 380, 0, 0.1, 0.45); noise(o, 'highpass', 2500, 1800, 0, 0.06, 0.3); },
  break: (o) => { for (let i = 0; i < 5; i++) tone(o, 'triangle', 1500 - i * 190, 700 - i * 60, i * 0.03, 0.18, 0.3); noise(o, 'highpass', 3000, 1200, 0, 0.3, 0.5); },
  jump: (o) => tone(o, 'sine', 240, 430, 0, 0.12, 0.25),
  jump2: (o) => { tone(o, 'sine', 330, 640, 0, 0.13, 0.25); noise(o, 'bandpass', 1200, 2600, 0, 0.1, 0.12); },
  land: (o) => { tone(o, 'sine', 110, 50, 0, 0.09, 0.4); noise(o, 'lowpass', 700, 200, 0, 0.07, 0.25); },
  dash: (o) => noise(o, 'bandpass', 500, 3200, 0, 0.22, 0.45, 0.9),
  pad: (o) => { tone(o, 'square', 180, 720, 0, 0.22, 0.13); tone(o, 'sine', 260, 1040, 0, 0.28, 0.3); },
  kickball: (o) => { tone(o, 'sine', 230, 70, 0, 0.16, 1); noise(o, 'lowpass', 1500, 400, 0, 0.07, 0.5); },
  bounce: (o) => tone(o, 'sine', 180, 90, 0, 0.1, 0.5),
  slam: (o) => { tone(o, 'sine', 95, 26, 0, 0.5, 1.2); noise(o, 'lowpass', 1400, 90, 0, 0.45, 1); },
  teleport: (o) => { tone(o, 'sawtooth', 1300, 90, 0, 0.2, 0.16); noise(o, 'bandpass', 4000, 300, 0, 0.24, 0.4, 2); },
  glitch: (o) => { for (let i = 0; i < 7; i++) tone(o, 'square', 200 + Math.random() * 1700, 100 + Math.random() * 900, i * 0.032, 0.035, 0.15); },
  violin: (o) => { for (const [f, d] of [[659, 0], [831, 4], [988, -5]]) tone(o, 'sawtooth', f + d, f * 1.06, 0, 0.55, 0.12, 6.5); noise(o, 'bandpass', 3000, 900, 0.05, 0.4, 0.25); },
  bow: (o) => { const f = 500 + Math.random() * 700; tone(o, 'sawtooth', f, f * 1.25, 0, 0.12, 0.16, 9); },
  spray: (o) => { noise(o, 'highpass', 5000, 2500, 0, 0.6, 0.4); tone(o, 'sine', 700, 1500, 0, 0.05, 0.3); },
  weave: (o) => noise(o, 'bandpass', 2400, 700, 0, 0.22, 0.35, 2),
  counter: (o) => { tone(o, 'triangle', 880, 1760, 0, 0.2, 0.4); noise(o, 'bandpass', 1500, 4000, 0, 0.15, 0.4); },
  scream: (o) => { for (const f of [620, 655, 930, 1395]) tone(o, 'sawtooth', f, f * 1.5, 0, 0.95, 0.2, 23); noise(o, 'bandpass', 1800, 3600, 0, 0.9, 0.7, 0.7); tone(o, 'sine', 70, 35, 0, 0.6, 0.9); },
  charge: (o) => { tone(o, 'sawtooth', 70, 150, 0, 0.6, 0.28, 18); noise(o, 'lowpass', 500, 900, 0, 0.6, 0.3); },
  ko: (o) => { tone(o, 'triangle', 440, 110, 0, 0.5, 0.5); tone(o, 'sine', 90, 30, 0, 0.6, 1); noise(o, 'lowpass', 5000, 200, 0, 0.35, 0.6); },
  score: (o) => { [523, 659, 784, 1047].forEach((f, i) => tone(o, 'triangle', f, f, i * 0.07, 0.22, 0.3)); },
  ready: (o) => { tone(o, 'triangle', 660, 660, 0, 0.12, 0.25); tone(o, 'triangle', 990, 990, 0.1, 0.25, 0.25); },
  win: (o) => { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(o, 'triangle', f, f, i * 0.12, 0.35, 0.35)); },
  tick: (o) => tone(o, 'triangle', 700, 620, 0, 0.05, 0.2),
};
export function play(name, at = null, k = 1) {
  if (!ctx || ctx.state !== 'running' || !settings.volume) return;
  const o = place(at, k); if (o) S[name](o);
}
