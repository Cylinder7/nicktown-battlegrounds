import { HalfFloatType, NoBlending, RawShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const VERT = 'precision highp float; attribute vec3 position; attribute vec2 uv; varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const FRAG = `precision highp float;
#define ACES_FILMIC_TONE_MAPPING
#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>
varying vec2 vUv; uniform sampler2D tex; uniform vec4 shock[4]; uniform vec2 focus; uniform vec3 tint; uniform float aspect, time, blur, fringe, flash, ink, glitch, gloom, vig;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 uv = vUv;
  for (int i = 0; i < 4; i++) { // rings that bend the picture as they pass
    if (shock[i].w <= 0.) continue; vec2 d = uv - shock[i].xy; d.x *= aspect; float r = length(d), w = (r - shock[i].z) / .07;
    vec2 n = d / max(r, 1e-3); n.x /= aspect; uv -= n * exp(-w * w) * w * shock[i].w * .05;
  }
  if (glitch > .002) {
    float t = floor(time * 24.), row = floor(uv.y * 26. + h(vec2(t, 1.)) * 9.), on = step(1. - glitch * .55, h(vec2(row, t)));
    uv.x += on * (h(vec2(row, t + 5.)) - .5) * .16 * glitch;
  }
  vec2 v = uv - focus; vec3 c = vec3(0.);
  float ab = fringe * .012 + glitch * .012, len = blur * .16;
  if (ab + len < .0004) c = texture2D(tex, uv).rgb;
  else {
    float j = h(gl_FragCoord.xy + time);
    for (int i = 0; i < 8; i++) { float k = (float(i) + j) / 8.; vec2 p = uv - v * k * len, q = v * ab; c += vec3(texture2D(tex, p + q).r, texture2D(tex, p).g, texture2D(tex, p - q).b); }
    c /= 8.;
  }
  vec2 e = (vUv - .5) * vec2(min(aspect, 1.4), 1.); float edge = dot(e, e);
  c *= 1. - vig * smoothstep(.12, .75, edge);
  c = mix(c, c * mix(vec3(.55, .16, .2), vec3(1.), .25) * (1. - edge), gloom);
  c += tint * flash * (.25 + edge * 1.6);
  c = max(c, vec3(0.)); float m = max(c.r, max(c.g, c.b)); if (m > .8) c *= (.8 + (1. - exp(-(m - .8) * .45)) * 1.7) / m; // squeeze the brights but keep their colour
  c = ACESFilmicToneMapping(c);
  if (ink > .01) { // a drawn-looking frame for the hardest hits
    float l = dot(c, vec3(.3, .59, .11)); vec2 a = (vUv - focus) * vec2(aspect, 1.); float ang = atan(a.y, a.x), ln = h(vec2(floor(ang * 46.), floor(time * 24.)));
    float s = smoothstep(.42, .5, l) + step(.7, ln) * smoothstep(.28, .5, length(a)); c = mix(c, mix(vec3(.02, .015, .05), vec3(1.) , clamp(s, 0., 1.)), ink);
  }
  gl_FragColor = sRGBTransferOETF(vec4(clamp(c, 0., 1.), 1.)); gl_FragColor.rgb += (h(gl_FragCoord.xy) - .5) / 255.;
}`;

/** Glow, lens bending, blur and flashes over the finished picture. Each "kick" fades out by itself. */
export class Post {
  constructor(renderer, { low = false } = {}) {
    this.r = renderer; this.low = low; this.glow = true; this.time = 0; this.rings = []; this.w = this.h = 0; this.calm = false;
    this.rt = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: low ? 0 : 4 });
    this.bloom = new UnrealBloomPass(new Vector2(4, 4), 0.34, 0.5, 1.0);
    const v = (value) => ({ value });
    this.u = { tex: v(null), shock: v([0, 1, 2, 3].map(() => new Vector4())), focus: v(new Vector2(0.5, 0.5)), tint: v(new Vector3()), aspect: v(1), time: v(0), blur: v(0), fringe: v(0), flash: v(0), ink: v(0), glitch: v(0), gloom: v(0), vig: v(0.42), toneMappingExposure: v(1) };
    this.quad = new FullScreenQuad(new RawShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, blending: NoBlending, depthTest: false, depthWrite: false }));
    this.v = new Vector3();
  }
  size(w, h) { w = Math.max(4, Math.floor(w)); h = Math.max(4, Math.floor(h)); if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.rt.setSize(w, h); const k = this.low ? 0.5 : 1; this.bloom.setSize(Math.floor(w * k), Math.floor(h * k)); this.u.aspect.value = w / h; }
  screen(p, cam) { this.v.set(p.x, p.y, p.z).project(cam); return this.v.z < 1 ? [(this.v.x + 1) / 2, (this.v.y + 1) / 2] : null; }
  /** Bend the picture outward from a point in the world. */
  shock(p, cam, k = 1, speed = 1.5) { const s = this.screen(p, cam); if (!s || this.calm) return; if (this.rings.length > 3) this.rings.shift(); this.rings.push({ x: s[0], y: s[1], t: 0, k, speed }); }
  aim(p, cam) { const s = this.screen(p, cam); if (s) this.u.focus.value.set(Math.min(1, Math.max(0, s[0])), Math.min(1, Math.max(0, s[1]))); }
  kick(name, k) { if (this.calm && name !== 'gloom') return; const u = this.u[name]; u.value = Math.max(u.value, k); }
  flash(color, k) { if (this.calm) return; this.u.tint.value.set(color.r, color.g, color.b); this.kick('flash', k); }
  update(dt) {
    this.time += dt; const u = this.u; u.time.value = this.time % 100;
    for (const [n, k] of [['blur', 7], ['fringe', 5], ['flash', 9], ['glitch', 4.5]]) { u[n].value *= Math.exp(-dt * k); if (u[n].value < 0.002) u[n].value = 0; }
    u.ink.value = Math.max(0, u.ink.value - dt * 11); u.gloom.value = Math.max(0, u.gloom.value - dt * 1.6);
    this.rings = this.rings.filter((s) => (s.t += dt) < 0.6);
    for (let i = 0; i < 4; i++) { const s = this.rings[i]; if (s) u.shock.value[i].set(s.x, s.y, s.t * s.speed, s.k * (1 - s.t / 0.6)); else u.shock.value[i].w = 0; }
  }
  clear() { this.rings = []; for (const n of ['blur', 'fringe', 'flash', 'glitch', 'ink', 'gloom']) this.u[n].value = 0; this.update(0); }
  render(scene, cam, clear) {
    const r = this.r; r.setRenderTarget(this.rt); r.setClearColor(clear, 1); r.clear(); r.render(scene, cam);
    if (this.glow) this.bloom.render(r, null, this.rt, 0, false);
    this.u.tex.value = this.rt.texture; this.u.toneMappingExposure.value = r.toneMappingExposure;
    r.setRenderTarget(null); this.quad.render(r);
  }
}
