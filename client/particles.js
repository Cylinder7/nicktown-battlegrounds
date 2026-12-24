import {
  CanvasTexture, Color, CustomBlending, DynamicDrawUsage, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute,
  Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial,
} from 'three';

/** Shapes in the sprite sheet. */
export const T = { glow: 0, streak: 1, smoke: 2, smoke2: 3, flare: 4, ring: 5, shard: 6, pixel: 7, note: 8, note2: 9, bubble: 10, wedge: 12, pow: 13, bar: 14, drop: 15 };
const N = 4, CELL = 128;

function sheet() {
  const c = document.createElement('canvas'); c.width = c.height = N * CELL; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cell = (i, draw) => { g.save(); g.beginPath(); g.rect((i % N) * CELL, Math.floor(i / N) * CELL, CELL, CELL); g.clip(); g.translate((i % N + 0.5) * CELL, (Math.floor(i / N) + 0.5) * CELL); g.scale(CELL / 2, CELL / 2); g.fillStyle = g.strokeStyle = '#fff'; draw(); g.restore(); };
  const blob = (x, y, r, a, mid = 0.35) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(mid, `rgba(255,255,255,${a * 0.4})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); };
  const poly = (...p) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
  cell(T.glow, () => { blob(0, 0, 0.96, 1, 0.3); });
  cell(T.streak, () => { for (let i = 0; i < 40; i++) { const w = 0.5 * (1 - i / 40); g.globalAlpha = 0.07; g.beginPath(); g.ellipse(0, 0, w, 0.94 * (0.55 + 0.45 * (1 - i / 40)), 0, 0, 7); g.fill(); } });
  for (const s of [T.smoke, T.smoke2]) cell(s, () => { for (let i = 0; i < 34; i++) { const a = rnd() * 6.3, r = rnd() * 0.5; blob(Math.cos(a) * r, Math.sin(a) * r, 0.2 + rnd() * 0.24, 0.32, 0.55); } });
  cell(T.flare, () => { blob(0, 0, 0.4, 1); for (const r of [0, 1]) { g.rotate(r * Math.PI / 2); poly(0, -0.95, 0.055, 0, 0, 0.95, -0.055, 0); } });
  cell(T.ring, () => { g.lineWidth = 0.1; g.shadowColor = '#fff'; g.shadowBlur = 10; g.beginPath(); g.arc(0, 0, 0.78, 0, 7); g.stroke(); });
  cell(T.shard, () => poly(-0.35, 0.8, 0.55, 0.15, 0.05, -0.9));
  cell(T.pixel, () => g.fillRect(-0.8, -0.8, 1.6, 1.6));
  cell(T.note, () => { g.beginPath(); g.ellipse(-0.18, 0.52, 0.32, 0.23, -0.4, 0, 7); g.fill(); g.fillRect(0.02, -0.75, 0.11, 1.25); g.beginPath(); g.moveTo(0.05, -0.78); g.quadraticCurveTo(0.2, -0.4, 0.58, -0.3); g.quadraticCurveTo(0.62, 0, 0.42, 0.16); g.quadraticCurveTo(0.5, -0.2, 0.08, -0.32); g.fill(); });
  cell(T.note2, () => { for (const x of [-0.5, 0.42]) { g.beginPath(); g.ellipse(x, 0.52, 0.27, 0.2, -0.4, 0, 7); g.fill(); g.fillRect(x + 0.16, -0.62, 0.1, 1.1); } poly(-0.34, -0.72, 0.68, -0.85, 0.68, -0.55, -0.34, -0.42); });
  cell(T.bubble, () => { g.lineWidth = 0.09; g.globalAlpha = 0.9; g.beginPath(); g.arc(0, 0, 0.76, 0, 7); g.stroke(); g.globalAlpha = 0.18; g.fill(); g.globalAlpha = 1; g.lineWidth = 0.13; g.beginPath(); g.arc(0, 0, 0.5, 3.6, 4.6); g.stroke(); });
  cell(T.wedge, () => poly(-0.5, 0.9, 0.5, 0.9, 0, -0.95));
  cell(T.pow, () => { const p = []; for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2, r = i % 2 ? 0.34 + rnd() * 0.1 : 0.68 + rnd() * 0.28; p.push(Math.cos(a) * r, Math.sin(a) * r); } poly(...p); });
  cell(T.bar, () => { const q = g.createLinearGradient(-0.9, 0, 0.9, 0); q.addColorStop(0, '#000'); q.addColorStop(0.42, 'rgba(255,255,255,.55)'); q.addColorStop(0.5, '#fff'); q.addColorStop(0.58, 'rgba(255,255,255,.55)'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(-0.9, -0.96, 1.8, 1.92); });
  cell(T.drop, () => { for (let i = 0; i < 10; i++) { g.globalAlpha = 0.25; g.beginPath(); g.arc(0, 0.1, 0.62 * (1 - i / 14), 0, 7); g.fill(); } g.globalAlpha = 1; g.fillStyle = '#fff'; g.beginPath(); g.arc(-0.18, -0.08, 0.14, 0, 7); g.fill(); });
  const t = new CanvasTexture(c); t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.flipY = false; return t;
}

const VERT = `
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; attribute vec4 iD;
varying vec2 vUv; varying vec4 vC; varying float vAdd;
void main() {
  vec4 mv = viewMatrix * vec4(iA.xyz, 1.0); vec2 c = position.xy;
  if (iD.y > 0.0) {
    vec2 v = (viewMatrix * vec4(iB.xyz, 0.0)).xy; float l = length(v); vec2 d = l > 1e-4 ? v / l : vec2(0.0, 1.0);
    mv.xy += d * c.y * (iA.w * iD.w + l * iD.y) + vec2(d.y, -d.x) * c.x * iA.w;
  } else { float s = sin(iB.w), k = cos(iB.w); mv.xy += vec2(c.x * k - c.y * s, c.x * s + c.y * k) * iA.w; }
  gl_Position = projectionMatrix * mv;
  vec2 cell = vec2(mod(iD.x, 4.0), floor(iD.x / 4.0));
  vUv = (cell + 0.5 + vec2(c.x, -c.y) * 0.49) / 4.0;
  vC = iC; vC.a *= smoothstep(0.25, 1.0, -mv.z); vAdd = iD.z;
}`;
const FRAG = `
uniform sampler2D map; varying vec2 vUv; varying vec4 vC; varying float vAdd;
void main() {
  float a = texture2D(map, vUv).r * vC.a; if (a < 0.003) discard;
  gl_FragColor = vec4(vC.rgb * a, a * (1.0 - vAdd));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const cache = new Map();
export const lin = (c) => { let v = cache.get(c); if (!v) cache.set(c, v = new Color(c)); return v; };
let map = null;
const R = Math.random;
const F = 24; // numbers kept per particle

/** Thousands of camera-facing sprites in one draw. Glowing ones add light, smoky ones cover what's behind. */
export class Particles {
  constructor(scene, max = 5000) {
    this.max = max; this.n = 0; this.d = new Float32Array(max * F); this.out = new Float32Array(max * 16);
    const g = new InstancedBufferGeometry(); g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.buf = new InstancedInterleavedBuffer(this.out, 16); this.buf.setUsage(DynamicDrawUsage);
    ['iA', 'iB', 'iC', 'iD'].forEach((k, i) => g.setAttribute(k, new InterleavedBufferAttribute(this.buf, 4, i * 4)));
    g.instanceCount = 0; this.geo = g;
    this.mesh = new Mesh(g, new ShaderMaterial({ uniforms: { map: { value: map ??= sheet() } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; scene.add(this.mesh);
  }
  /** o: x y z, vx vy vz, size, grow (final size as a multiple), life, color, hot (brightness), a, add, tile, rot, spin, grav, drag, stretch, still (vx.. only sets direction), bounce, delay */
  emit(o) {
    if (this.n >= this.max) return;
    const c = lin(o.color ?? '#fff'), h = (o.hot ?? 1) * ((o.add ?? 1) > 0.5 ? 0.6 : 1), d = this.d, i = this.n++ * F;
    d[i] = o.x; d[i + 1] = o.y; d[i + 2] = o.z; d[i + 3] = o.vx ?? 0; d[i + 4] = o.vy ?? 0; d[i + 5] = o.vz ?? 0;
    d[i + 6] = o.size ?? 0.1; d[i + 7] = o.grow ?? 0; d[i + 8] = d[i + 9] = o.life ?? 0.5; d[i + 10] = c.r * h; d[i + 11] = c.g * h; d[i + 12] = c.b * h; d[i + 13] = o.a ?? 1;
    d[i + 14] = o.add ?? 1; d[i + 15] = o.tile ?? 0; d[i + 16] = o.rot ?? R() * 6.28; d[i + 17] = o.spin ?? 0; d[i + 18] = o.grav ?? 0; d[i + 19] = o.drag ?? 0; d[i + 20] = o.stretch ?? 0;
    d[i + 21] = o.still ? 1 : 0; d[i + 22] = o.bounce ? 1 : 0; d[i + 23] = o.delay ?? 0;
  }
  update(dt) {
    const d = this.d, q = this.out; let w = 0;
    for (let i = 0; i < this.n;) {
      const k = i * F;
      if (d[k + 23] > 0) { d[k + 23] -= dt; i++; continue; }
      if ((d[k + 8] -= dt) <= 0) { this.n--; if (i !== this.n) d.copyWithin(k, this.n * F, this.n * F + F); continue; }
      if (!d[k + 21]) {
        const dr = Math.exp(-d[k + 19] * dt); d[k + 3] *= dr; d[k + 5] *= dr; d[k + 4] = d[k + 4] * dr - d[k + 18] * dt;
        d[k] += d[k + 3] * dt; d[k + 1] += d[k + 4] * dt; d[k + 2] += d[k + 5] * dt;
        if (d[k + 22] && d[k + 1] < 0.05 && d[k + 4] < 0) { d[k + 1] = 0.05; d[k + 4] *= -0.45; d[k + 3] *= 0.7; d[k + 5] *= 0.7; }
      }
      d[k + 16] += d[k + 17] * dt;
      const l = d[k + 8] / d[k + 9], e = 1 - l * l, g = d[k + 7], o = w++ * 16;
      q[o] = d[k]; q[o + 1] = d[k + 1]; q[o + 2] = d[k + 2]; q[o + 3] = d[k + 6] * (1 + (g - 1) * e);
      q[o + 4] = d[k + 3]; q[o + 5] = d[k + 4]; q[o + 6] = d[k + 5]; q[o + 7] = d[k + 16];
      q[o + 8] = d[k + 10]; q[o + 9] = d[k + 11]; q[o + 10] = d[k + 12]; q[o + 11] = d[k + 13] * (g > 0 ? Math.min(1, l * 1.6) : 1) * Math.min(1, (1 - l) * 12 + 0.4);
      q[o + 12] = d[k + 15]; q[o + 13] = d[k + 20]; q[o + 14] = d[k + 14]; q[o + 15] = d[k + 21] ? 0 : 1; i++;
    }
    this.geo.instanceCount = w; this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, w * 16); this.buf.needsUpdate = w > 0;
  }
  clear() { this.n = 0; }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mesh.material.dispose(); }
}
