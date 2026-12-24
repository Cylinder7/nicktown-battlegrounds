import {
  BufferGeometry, CanvasTexture, CustomBlending, CylinderGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Mesh, OneFactor, OneMinusSrcAlphaFactor,
  PlaneGeometry, ShaderMaterial, Skeleton, SkinnedMesh, SphereGeometry, Vector3,
} from 'three';
import { lin } from './particles.js';

const BLEND = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor };
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
const NOISE = `
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
float fb(vec2 p){ return ns(p) * .55 + ns(p * 2.1 + 7.) * .3 + ns(p * 4.3 + 3.) * .15; }`;
const VERT = 'varying vec2 vUv; varying vec3 vP, vN, vV; void main(){ vUv = uv; vP = position; vec4 m = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-m.xyz); gl_Position = projectionMatrix * m; }';
const HEAD = `varying vec2 vUv; varying vec3 vP, vN, vV; uniform float t, hot, seed, a; uniform vec3 col, core; uniform sampler2D map;${NOISE}\nvoid main(){ vec2 U = clamp(vUv, 0., 1.); vec3 c = vec3(0.); float k = 0., cover = 0.; // U: past the edge, uv can go negative and pow() breaks\n`;
// Each surface sets c (light it gives off, already multiplied by its strength) and cover (how much it hides what's behind).
const KINDS = {
  slash: `float x = U.x, y = U.y, head = t * 1.7; float body = smoothstep(head - .95, head - .05, x) * (1. - smoothstep(head - .02, head + .03, x));
    float n = ns(vec2(x * 7. - t * 9. + seed, y * 5.)); body *= smoothstep(t * 1.1 - .55, t * 1.1 + .1, n + y * .35); float tip = smoothstep(0., .06, x) * smoothstep(1., .94, x);
    k = body * tip * (.25 + .75 * y); c = mix(col, core, smoothstep(.55, 1., y) * body) * k * (1. + 1.8 * smoothstep(.72, .97, y));`,
  wave: `vec2 p = vP.xz; float r = length(p), R = 1. - pow(1. - t, 3.), ang = atan(p.y, p.x); float n = fb(vec2(ang * 4. + seed, r * 5. - t * 3.));
    float w = mix(.26, .07, t); float b = smoothstep(R - w, R - .015, r) * (1. - smoothstep(R - .012, R, r)); k = b * (.1 + n * .7) * (1. - t); float rim = smoothstep(R - .05, R - .02, r) * (1. - smoothstep(R - .012, R, r));
    c = (mix(col, core, rim) * k + core * rim * .8 * (1. - t));`,
  dome: `float f = pow(max(0., 1. - abs(dot(normalize(vN), normalize(vV)))), 2.2); float n = fb(vec2(U.x * 14. + seed, U.y * 9. - t * 4.)); k = f * (.35 + n) * (1. - t) * (1. - t); c = mix(col, core, f * f) * k * 1.4;`,
  wall: `float n = fb(vec2(floor(U.x * 60.) * .37 + seed, U.y * 2.5 - t * 5.)), up = 1. - U.y; k = pow(up, 1.6) * smoothstep(.25, .75, n + up * .35) * (1. - t) * smoothstep(0., .08, t); c = mix(col, core, pow(up, 5.)) * k;`,
  beam: `float x = clamp(1. - abs(dot(normalize(vN), normalize(vV))), 0., 1.); float s = pow(1. - x, 2.); k = s * smoothstep(0., .1, t) * pow(1. - t, 1.5) * (1. - U.y * .7) * (.7 + .5 * ns(vec2(U.y * 8. - t * 12., seed))); c = mix(col, core, s) * k * 1.5;`,
  cone: `float y = 1. - U.y; float n = fb(vec2(U.x * 18. + seed, y * 5. - t * 9.)); float bands = .5 + .5 * sin(y * 26. - t * 40.); float front = smoothstep(0., .3, t * 1.7 - y * .9); k = front * (.2 + .5 * n + .5 * bands * bands) * (1. - y) * (1. - t) * smoothstep(0., .1, y); c = mix(col, core, bands * n) * k;`,
  crack: `vec2 p = vP.xz; float r = length(p); vec3 m = texture2D(map, p * .5 + .5).rgb; float open = 1. - smoothstep(t * 9. - .15, t * 9., r); float heat = pow(max(0., 1. - t * 1.35), 2.);
    float line = m.r * open; c = mix(col, core, heat * m.r) * (line * heat * 2.4 + m.g * heat * .5 * open); cover = clamp(line * .75 + m.b * .5 * open, 0., .9) * (1. - smoothstep(.4, 1., t)); k = 1.;`,
  burn: `float y = abs(U.y - .5) * 2.; float n = fb(vec2(U.x * 9. + seed, U.y * 4.)); float body = (1. - smoothstep(.35, 1., y + n * .4)) * smoothstep(0., .1, U.x) * smoothstep(1., .9, U.x); float heat = pow(1. - t, 3.); c = mix(col, core, n * heat) * body * heat * (.4 + n * 1.6); cover = body * .5 * (1. - smoothstep(.6, 1., t)); k = 1.;`,
  portal: `vec2 p = U * 2. - 1.; float r = length(p), ang = atan(p.y, p.x); float open = sin(3.1416 * min(1., t)) ; float R = .86 * open; float n = fb(vec2(ang * 2. + r * 7. - t * 9., r * 4. + seed)); float inside = 1. - smoothstep(R - .12, R, r); float rim = smoothstep(R - .3, R - .06, r) * (1. - smoothstep(R - .05, R + .06, r)); c = mix(col, core, n * n) * rim * (.6 + 2. * n) + col * inside * pow(n, 3.) * .8; cover = inside * .92; k = 1.;`,
};

let cracks = null;
/** Red: the cracks. Green: heat around them. Blue: scorched ground. */
function crackTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); let seed = 31; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round';
  const q = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.42); q.addColorStop(0, 'rgb(0,60,255)'); q.addColorStop(0.45, 'rgb(0,14,130)'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 0, S, S);
  const lines = [], grow = (x, y, a, w, n) => { const p = [[x, y]]; for (let i = 0; i < n; i++) { a += (rnd() - 0.5) * 0.95; const s = 9 + rnd() * 17; x += Math.cos(a) * s; y += Math.sin(a) * s; if (Math.hypot(x - S / 2, y - S / 2) > S * 0.47) break; p.push([x, y]); if (rnd() < 0.3 && w > 1.4) grow(x, y, a + (rnd() < 0.5 ? 1 : -1) * (0.5 + rnd() * 0.6), w * 0.6, n * 0.55); } lines.push([p, w]); };
  for (let i = 0; i < 11; i++) grow(S / 2, S / 2, i / 11 * 6.28 + rnd() * 0.4, 5.5, 15);
  for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, r = 40 + rnd() * 60; grow(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, a + 1.5, 2.6, 7); }
  const stroke = (style, blur, k) => { g.strokeStyle = style; g.shadowColor = style; g.shadowBlur = blur; for (const [p, w] of lines) for (let i = 1; i < p.length; i++) { g.lineWidth = Math.max(0.7, w * k * (1 - i / p.length * 0.75)); g.beginPath(); g.moveTo(...p[i - 1]); g.lineTo(...p[i]); g.stroke(); } };
  stroke('rgb(0,70,0)', 14, 2.2); g.shadowBlur = 0; stroke('rgb(255,0,0)', 0, 1);
  return new CanvasTexture(c);
}

function arcGeometry() {
  const n = 40, A = 1.75, pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) { const x = i / n, a = -A + x * A * 2, thick = 0.5 * Math.sin(Math.PI * x) ** 0.7 + 0.02; for (const y of [0, 1]) { const r = 1 - (1 - y) * thick; pos.push(Math.sin(a) * r, 0, Math.cos(a) * r); uv.push(x, y); } if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx); return g;
}

/** Glowing shapes made by shaders: slashes, shockwaves, energy walls, cracks in the ground. */
export class Surfaces {
  constructor(scene) {
    this.scene = scene; this.live = []; this.free = {};
    const flat = new PlaneGeometry(2, 2); flat.rotateX(-Math.PI / 2);
    const wall = new CylinderGeometry(1, 1, 1, 48, 1, true); wall.translate(0, 0.5, 0);
    const cone = new CylinderGeometry(1, 0.06, 1, 36, 6, true); cone.rotateX(Math.PI / 2); cone.translate(0, 0, 0.5); { const u = cone.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, 1 - cone.attributes.position.getZ(i)); }
    const strip = new PlaneGeometry(1, 1); strip.rotateX(-Math.PI / 2);
    this.geo = { slash: arcGeometry(), wave: flat, dome: new SphereGeometry(1, 40, 18, 0, 6.2832, 0, Math.PI / 2), wall, beam: wall, cone, crack: flat, burn: strip, portal: new PlaneGeometry(2, 2) };
  }
  /** Shows a shape for `life` seconds. place(mesh, t) positions it, with t running from 0 to 1. */
  add(kind, { color = '#fff', core = null, hot = 2, a = 1, life = 0.4, delay = 0 }, place) {
    core ??= color;
    let m = this.free[kind]?.pop();
    if (!m) {
      m = new Mesh(this.geo[kind], new ShaderMaterial({ ...BLEND, side: DoubleSide, vertexShader: VERT, fragmentShader: HEAD + KINDS[kind] + ' c *= hot * a; gl_FragColor = vec4(c, cover * a);' + OUT,
        uniforms: { t: { value: 0 }, hot: { value: 1 }, seed: { value: 0 }, a: { value: 1 }, col: { value: null }, core: { value: null }, map: { value: kind === 'crack' ? cracks ??= crackTexture() : null } } }));
      m.frustumCulled = false; m.renderOrder = kind === 'crack' || kind === 'burn' ? 2 : 6; if (kind === 'crack' || kind === 'burn' || kind === 'wave') { m.material.polygonOffset = true; m.material.polygonOffsetFactor = m.material.polygonOffsetUnits = -2; }
    }
    const u = m.material.uniforms; u.t.value = 0; u.hot.value = hot * 0.5; u.a.value = a; u.seed.value = Math.random() * 50; u.col.value = lin(color); u.core.value = lin(core);
    m.rotation.set(0, 0, 0, 'YXZ'); m.scale.set(1, 1, 1); place(m, 0); m.visible = delay <= 0; this.scene.add(m); this.live.push({ m, kind, place, life, t: -delay }); return m;
  }
  update(dt) {
    this.live = this.live.filter((s) => {
      s.t += dt; if (s.t < 0) return true;
      const k = s.t / s.life; if (k >= 1) { this.scene.remove(s.m); (this.free[s.kind] ??= []).push(s.m); return false; }
      s.m.visible = true; s.m.material.uniforms.t.value = k; s.place(s.m, k); return true;
    });
  }
  clear() { for (const s of this.live) s.t = 1e9; this.update(0); }
}

const GHOST_V = `#include <common>
#include <skinning_pars_vertex>
varying vec3 vN, vV; varying float vY;
void main(){
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  transformed += normalize(objectNormal) * .012; vec4 m = modelViewMatrix * vec4(transformed, 1.); vN = normalize(normalMatrix * objectNormal); vV = normalize(-m.xyz); vY = (modelMatrix * vec4(transformed, 1.)).y; gl_Position = projectionMatrix * m;
}`;
const GHOST_F = `varying vec3 vN, vV; varying float vY; uniform vec3 col; uniform float a, solid, lines;
void main(){ float f = pow(1. - clamp(dot(vN, vV), 0., 1.), 1.7); float s = mix(1., step(.45, fract(vY * 13.)) * 1.5, lines); gl_FragColor = vec4(col * (f * 1.5 + .06 + solid) * a * s, solid * a * .7);${OUT}`;

/** Copies of a fighter frozen in the pose they had a moment ago. */
export class Ghosts {
  constructor(scene) { this.scene = scene; this.live = []; this.free = new Map(); }
  add(f, color, life = 0.35, { hot = 1, solid = 0, lines = 0, drift = null, a = 0.8 } = {}) {
    if (this.live.length > 40 || !f?.skin || !f.root.visible) return;
    const src = f.skin, key = src.geometry; let m = this.free.get(key)?.pop();
    if (!m) {
      m = new SkinnedMesh(key, new ShaderMaterial({ ...BLEND, vertexShader: GHOST_V, fragmentShader: GHOST_F, uniforms: { col: { value: new Vector3() }, a: { value: 1 }, solid: { value: 0 }, lines: { value: 0 } } }));
      m.bind(new Skeleton(src.skeleton.bones, src.skeleton.boneInverses), src.bindMatrix); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.frustumCulled = false; m.renderOrder = 5;
      m.skeleton.freeze = m.skeleton.update; m.skeleton.update = () => {}; m.updateMatrixWorld = () => {}; m.key = key;
    }
    f.root.updateMatrixWorld(true); m.skeleton.bones = src.skeleton.bones; m.skeleton.freeze(); m.matrixWorld.copy(src.matrixWorld); m.bindMatrixInverse.copy(src.matrixWorld).invert();
    const c = lin(color), u = m.material.uniforms; u.col.value.set(c.r * hot, c.g * hot, c.b * hot); u.solid.value = solid; u.lines.value = lines; u.a.value = a; this.scene.add(m); this.live.push({ m, life, max: life, a, drift });
  }
  update(dt) {
    this.live = this.live.filter((g) => {
      g.life -= dt; if (g.life <= 0) { this.scene.remove(g.m); if (!this.free.has(g.m.key)) this.free.set(g.m.key, []); this.free.get(g.m.key).push(g.m); return false; }
      g.m.material.uniforms.a.value = g.a * (g.life / g.max) ** 1.3; if (g.drift) { const e = g.m.matrixWorld.elements; e[12] += g.drift[0] * dt; e[13] += g.drift[1] * dt; e[14] += g.drift[2] * dt; } return true;
    });
  }
  clear() { for (const g of this.live) g.life = 0; this.update(0); }
}

const MAXV = 6000, SUB = 4;
/** Ribbons drawn behind fists, feet, bows and balls. Call add() every frame while something is moving. */
export class Trails {
  constructor(scene) {
    this.on = new Map(); this.now = 0; this.n = 0;
    this.pos = new Float32Array(MAXV * 3); this.col = new Float32Array(MAXV * 3); this.uv = new Float32Array(MAXV * 2);
    const g = this.geo = new BufferGeometry(); for (const [n, a, s] of [['position', this.pos, 3], ['rgb', this.col, 3], ['uv', this.uv, 2]]) { const b = new Float32BufferAttribute(a, s); b.array = a; b.setUsage(DynamicDrawUsage); g.setAttribute(n, b); }
    this.mesh = new Mesh(g, new ShaderMaterial({ ...BLEND, side: DoubleSide, vertexShader: 'attribute vec3 rgb; varying vec3 vC; varying vec2 vUv; void main(){ vC = rgb; vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 vC; varying vec2 vUv; void main(){ float y = vUv.y, e = smoothstep(0., .35, y) * smoothstep(1., .86, y); float k = vUv.x * vUv.x; gl_FragColor = vec4(mix(vC, vec3(dot(vC, vec3(.4))) + vC * .5, smoothstep(.55, .85, y) * k) * e * k, 0.);${OUT}` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; scene.add(this.mesh);
  }
  add(key, a, b, color, { life = 0.18, hot = 2 } = {}) {
    let t = this.on.get(key), l = t?.p.at(-1);
    if (!t || this.now - l.t > 0.09 || Math.hypot(a.x - l.a[0], a.y - l.a[1], a.z - l.a[2]) > 4) { if (t) this.on.set(key + this.now + Math.random(), t); this.on.set(key, t = { p: [] }); }
    t.life = life; t.c = lin(color); t.hot = hot; t.p.push({ a: [a.x, a.y, a.z], b: [b.x, b.y, b.z], t: this.now });
  }
  update(dt) {
    this.now += dt; let v = 0; const { pos, col, uv } = this;
    const cr = (p, i, k, s, x) => { const A = (p[i - 1] ?? p[i])[s][x], B = p[i][s][x], C = p[i + 1][s][x], D = (p[i + 2] ?? p[i + 1])[s][x]; return 0.5 * (2 * B + (C - A) * k + (2 * A - 5 * B + 4 * C - D) * k * k + (3 * B - A - 3 * C + D) * k * k * k); };
    for (const [key, t] of this.on) {
      while (t.p.length && this.now - t.p[0].t > t.life) t.p.shift();
      const p = t.p; if (!p.length) { this.on.delete(key); continue; }
      let last = null;
      for (let i = 0; i < p.length - 1; i++) for (let s = 0; s <= (i === p.length - 2 ? SUB : SUB - 1); s++) {
        const k = s / SUB, f = Math.max(0, 1 - (this.now - (p[i].t + (p[i + 1].t - p[i].t) * k)) / t.life), row = [0, 1, 2].map((x) => cr(p, i, k, 'a', x)).concat([0, 1, 2].map((x) => cr(p, i, k, 'b', x)), f);
        if (last && v + 6 <= MAXV) for (const [r, e] of [[last, 0], [last, 1], [row, 0], [last, 1], [row, 1], [row, 0]]) { const o = v * 3; for (let x = 0; x < 3; x++) pos[o + x] = r[e * 3 + x]; col[o] = t.c.r * t.hot; col[o + 1] = t.c.g * t.hot; col[o + 2] = t.c.b * t.hot; uv[v * 2] = r[6]; uv[v * 2 + 1] = e; v++; }
        last = row;
      }
    }
    this.geo.setDrawRange(0, v); for (const [n, s] of [['position', 3], ['rgb', 3], ['uv', 2]]) { const b = this.geo.attributes[n]; b.clearUpdateRanges(); b.addUpdateRange(0, v * s); b.needsUpdate = v > 0; }
  }
  clear() { this.on.clear(); }
}
