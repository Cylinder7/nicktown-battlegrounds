import { BoxGeometry, Color, DodecahedronGeometry, Group, IcosahedronGeometry, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, PointLight, SphereGeometry, Vector3 } from 'three';
import { Particles, T, lin } from './particles.js';
import { Surfaces, Ghosts, Trails } from './surfaces.js';

const R = Math.random, rr = (a, b) => a + R() * (b - a), out = (k) => 1 - (1 - k) ** 3, ROCKS = 220, dummy = new Object3D(), tmp = new Color();
const mix = (list) => (Array.isArray(list) ? list[Math.floor(R() * list.length)] : list);

/** The toolbox every move is built from: sparks, smoke, slashes, shockwaves, lightning, rocks and light. */
export class Effects {
  constructor(scene, { low = false } = {}) {
    this.scene = scene; this.low = low; this.k = low ? 0.5 : 1; // k thins out particles on phones
    this.p = new Particles(scene, low ? 2200 : 6000); this.s = new Surfaces(scene); this.ghosts = new Ghosts(scene); this.trails = new Trails(scene);
    this.balls = new Map(); this.rocks = [];
    this.rockMesh = new InstancedMesh(new DodecahedronGeometry(1, 0), new MeshStandardMaterial({ color: '#fff', roughness: 0.9, flatShading: true }), ROCKS);
    this.rockMesh.frustumCulled = false; this.rockMesh.count = 0; this.rockMesh.castShadow = !low; this.rockMesh.setColorAt(0, new Color()); scene.add(this.rockMesh);
    this.lights = []; if (!low) for (let i = 0; i < 3; i++) { const l = new PointLight('#fff', 0, 14, 1.6); l.position.set(0, -20, 0); scene.add(l); this.lights.push({ l, t: 0, life: 1, k: 0 }); }
  }
  // ---------------------------------------------------------------- particles
  /** Throw n particles out of a point. dir aims them, cone is how wide (0 straight, 1 everywhere). */
  spray(p, { n = 10, color = '#fff', speed = [2, 6], size = [0.05, 0.1], life = [0.2, 0.5], dir = null, cone = 1, spread = 0, up = 0, ...o } = {}) {
    n = n * this.k; n = Math.floor(n) + (R() < n % 1 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, u = R() * 2 - 1, q = Math.sqrt(1 - u * u); let x = q * Math.cos(a), y = u, z = q * Math.sin(a);
      if (dir) { x = dir.x + x * cone; y = (dir.y ?? 0) + y * cone; z = dir.z + z * cone; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; }
      const s = rr(speed[0], speed[1]);
      this.p.emit({ x: p.x + (R() - 0.5) * spread, y: p.y + (R() - 0.5) * spread, z: p.z + (R() - 0.5) * spread, vx: x * s, vy: y * s + up, vz: z * s, size: rr(size[0], size[1]), life: rr(life[0], life[1]), color: mix(color), ...o });
    }
  }
  sparks(p, color, n = 14, speed = 11, dir = null, cone = 0.7) { this.spray(p, { n, color, speed: [speed * 0.3, speed], size: [0.022, 0.05], life: [0.18, 0.5], dir, cone, tile: T.streak, stretch: 0.045, hot: 4, grav: 16, drag: 1.5, bounce: true, up: 1.5 }); }
  embers(p, color, n = 10, { speed = 2, spread = 0.6, life = 1.1, up = 1.2, size = 0.035, hot = 4 } = {}) { this.spray(p, { n, color, speed: [0.2, speed], size: [size * 0.5, size], life: [life * 0.4, life], spread, up, hot, grav: -1.2, drag: 1.4 }); }
  smoke(p, color, n = 8, { speed = 2.5, size = 0.45, life = 0.8, up = 0.6, a = 0.42, spread = 0.4, dir = null, cone = 1, grow = 2.6, add = 0 } = {}) { this.spray(p, { n, color, speed: [speed * 0.2, speed], size: [size * 0.5, size], life: [life * 0.5, life], spread, up, a, dir, cone, grow, add, tile: R() < 0.5 ? T.smoke : T.smoke2, drag: 2.6, grav: -0.4, spin: rr(-1, 1) }); }
  flames(p, colors, n = 8, { speed = 1.6, size = 0.26, life = 0.45, up = 2.4, spread = 0.4, hot = 2.4, dir = null, cone = 1 } = {}) { for (const tile of [T.smoke, T.smoke2]) this.spray(p, { n: n * 0.6, color: colors, speed: [0.2, speed], size: [size * 0.6, size * 1.25], life: [life * 0.4, life], spread, up, dir, cone, hot: hot * 1.15, tile, spin: rr(-3, 3), drag: 1.5, grav: -2 }); if (R() < n) this.embers(p, colors, n * 0.25, { speed: speed * 1.4, spread, up, life: life * 1.8, size: 0.03 }); }
  /** Dust thrown outward along the ground. */
  dust(p, n = 14, r = 6, color = '#8d95ad') { for (let i = 0; i < n * this.k; i++) { const a = R() * 6.283, s = rr(r * 0.5, r); this.p.emit({ x: p.x + Math.cos(a) * 0.3, y: p.y + 0.15, z: p.z + Math.sin(a) * 0.3, vx: Math.cos(a) * s, vy: rr(0.2, 1.4), vz: Math.sin(a) * s, size: rr(0.18, 0.42), grow: 2.8, life: rr(0.4, 0.95), color, a: 0.36, add: 0, tile: R() < 0.5 ? T.smoke : T.smoke2, drag: 3.2, spin: rr(-1.5, 1.5) }); } }
  one(p, tile, color, size, life, o = {}) { this.p.emit({ x: p.x, y: p.y, z: p.z, tile, color, size, life, ...o }); }
  /** A jagged bolt of lightning between two points. */
  bolt(a, b, color, { width = 0.05, life = 0.13, jag = 0.16, n = 0, forks = 1, hot = 5 } = {}) {
    const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), J = Math.min(0.5, L * jag), F = Math.min(1.3, L * 0.5); n ||= Math.max(4, Math.min(22, Math.ceil(L / 0.3))); let q = a;
    for (let i = 1; i <= n; i++) {
      const k = i / n, j = i === n ? 0 : J, r = { x: a.x + (b.x - a.x) * k + (R() - 0.5) * j, y: a.y + (b.y - a.y) * k + (R() - 0.5) * j, z: a.z + (b.z - a.z) * k + (R() - 0.5) * j };
      const seg = { x: (q.x + r.x) / 2, y: (q.y + r.y) / 2, z: (q.z + r.z) / 2, vx: r.x - q.x, vy: r.y - q.y, vz: r.z - q.z, still: true, stretch: 0.54, tile: T.bar };
      this.p.emit({ ...seg, size: width * 3.4, life, color, hot: hot * 0.35, grow: 0.6 }); this.p.emit({ ...seg, size: width, life: life * 0.8, color: '#fff', hot, grow: 0.2 });
      if (forks > 0 && R() < 0.2 && i < n) this.bolt(r, { x: r.x + (R() - 0.5) * 2 * F, y: r.y + (R() - 0.5) * 2 * F, z: r.z + (R() - 0.5) * 2 * F }, color, { width: width * 0.6, life: life * 0.8, jag, n: 4, forks: 0, hot });
      q = r;
    }
  }
  /** Straight streaks rushing along a direction. */
  rush(p, dir, color, n = 8, { r = 1.1, speed = 16, life = 0.28, hot = 2.4, size = 0.025 } = {}) { for (let i = 0; i < n * this.k; i++) { const s = rr(speed * 0.5, speed); this.p.emit({ x: p.x + (R() - 0.5) * r * 2, y: p.y + (R() - 0.5) * r * 1.6, z: p.z + (R() - 0.5) * r * 2, vx: dir.x * s, vy: (dir.y ?? 0) * s, vz: dir.z * s, size, life: rr(life * 0.4, life), color, hot, tile: T.streak, stretch: 0.07 }); } }

  // ---------------------------------------------------------------- shapes
  /** A crescent sweeping in front of someone. roll tips it over: 0 is flat, 1.57 is upright. */
  slash(p, yaw, r, color, { core = null, roll = 0, tilt = 0, life = 0.24, flip = false, y = 1.2, hot = 2.6, delay = 0, fwd = 0 } = {}) {
    const x = p.x + Math.sin(yaw) * fwd, z = p.z + Math.cos(yaw) * fwd, h = p.y + y;
    this.s.add('slash', { color, core, hot, life, delay }, (m, t) => { m.position.set(x, h, z); m.rotation.set(tilt, yaw, roll, 'YXZ'); const s = r * (0.86 + 0.22 * out(t)); m.scale.set(flip ? -s : s, s, s); });
  }
  wave(p, r, color, { core = null, life = 0.5, hot = 2.2, y = 0.07, delay = 0 } = {}) { this.s.add('wave', { color, core, hot, life, delay }, (m) => { m.position.set(p.x, p.y + y, p.z); m.scale.set(r, 1, r); }); }
  dome(p, r, color, { core = null, life = 0.45, hot = 1.7, y = 0 } = {}) { this.s.add('dome', { color, core, hot, life }, (m, t) => { m.position.set(p.x, p.y + y, p.z); m.scale.setScalar(Math.max(0.05, r * out(t))); }); }
  wall(p, r0, r1, h, color, { core = null, life = 0.5, hot = 2, delay = 0, spin = 0 } = {}) { this.s.add('wall', { color, core, hot, life, delay }, (m, t) => { const r = r0 + (r1 - r0) * out(t); m.position.set(p.x, p.y, p.z); m.rotation.y = spin * t; m.scale.set(r, h * (0.4 + 0.6 * out(t)), r); }); }
  beam(p, r, h, color, { core = null, life = 0.7, hot = 2 } = {}) { this.s.add('beam', { color, core, hot, life }, (m, t) => { m.position.set(p.x, p.y, p.z); const k = r * (1 - 0.6 * t); m.scale.set(k, h, k); }); }
  cone(p, yaw, len, wide, color, { core = null, life = 0.4, hot = 1.6, y = 1.25, flat = 0.6 } = {}) { this.s.add('cone', { color, core, hot, life }, (m, t) => { m.position.set(p.x + Math.sin(yaw) * 0.4, p.y + y, p.z + Math.cos(yaw) * 0.4); m.rotation.set(0, yaw, 0, 'YXZ'); const k = 0.5 + 0.5 * out(t); m.scale.set(wide * k, wide * k * flat, len * k); }); }
  crack(p, r, color, { core = null, life = 2.6, hot = 2.4 } = {}) { const a = R() * 6.28; this.s.add('crack', { color, core, hot, life }, (m) => { m.position.set(p.x, p.y + 0.04, p.z); m.rotation.y = a; m.scale.set(r, 1, r); }); }
  /** A burning streak on the ground from a to b. */
  burn(a, b, w, color, { core = null, life = 1.4, hot = 2.4 } = {}) { const L = Math.hypot(b.x - a.x, b.z - a.z); if (L > 0.05) this.s.add('burn', { color, core, hot, life }, (m) => { m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + 0.045, (a.z + b.z) / 2); m.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x); m.scale.set(L * 1.15, 1, w); }); }
  portal(p, yaw, w, h, color, { core = null, life = 0.6, hot = 2.2 } = {}) { this.s.add('portal', { color, core, hot, life }, (m) => { m.position.set(p.x, p.y + h * 0.82, p.z); m.rotation.y = yaw; m.scale.set(w, h, 1); }); }

  // ---------------------------------------------------------------- rocks and light
  chunks(p, n, { speed = 7, size = 0.16, colors = ['#767d94', '#5c637b', '#8a91a8'], life = 1.5, up = 6, r = 0.4 } = {}) { for (let i = 0; i < n * this.k && this.rocks.length < ROCKS; i++) { const a = R() * 6.283, s = rr(speed * 0.3, speed); this.rocks.push({ x: p.x + Math.cos(a) * r, y: p.y + 0.1, z: p.z + Math.sin(a) * r, g: p.y, vx: Math.cos(a) * s, vy: rr(up * 0.4, up), vz: Math.sin(a) * s, s: rr(size * 0.4, size), sx: rr(0.7, 1.3), t: 0, life: rr(life * 0.6, life), w: rr(-14, 14), rx: R() * 6, ry: R() * 6, c: mix(colors) }); } }
  /** Jagged stone thrown up out of the ground in a ring, then sinking back. */
  spikes(p, r, n, color = '#5c637b', h = 1.2, life = 1.1) { for (let i = 0; i < n && this.rocks.length < ROCKS; i++) { const a = i / n * 6.283 + rr(-0.15, 0.15), q = r * rr(0.85, 1.15); this.rocks.push({ spike: h * rr(0.6, 1.2), x: p.x + Math.cos(a) * q, z: p.z + Math.sin(a) * q, g: p.y, a, s: rr(0.2, 0.38), t: -0.05 * R(), life: life * rr(0.8, 1.1), c: color }); } }
  light(p, color, k = 60, life = 0.25, dist = 14) { if (!this.lights.length) return; const s = this.lights.reduce((a, b) => (b.k * b.t < a.k * a.t ? b : a)); s.l.color.copy(lin(color)); s.l.position.set(p.x, p.y, p.z); s.l.distance = dist; s.k = k * 0.3; s.t = s.life = life; }

  // ---------------------------------------------------------------- balls
  setBalls(list, dt = 1 / 60) {
    const seen = new Set();
    for (const b of list) {
      seen.add(b.id); let m = this.balls.get(b.id), fresh = !m;
      if (!m) { m = makeBall(b.kind); this.scene.add(m); this.balls.set(b.id, m); m.position.set(b.x, b.y, b.z); }
      const v = m.userData.v ??= new Vector3(); if (!fresh) v.set(b.x - m.position.x, b.y - m.position.y, b.z - m.position.z);
      const l = v.length(); m.position.set(b.x, b.y, b.z); if (l > 1e-3) m.rotation.y = Math.atan2(v.x, v.z); m.children[0].rotation[b.kind === 'soccer' ? 'x' : 'z'] += dt * 22;
      const fire = b.kind === 'soccer', cols = fire ? ['#ff7a2a', '#ffb547', '#ff4a1c'] : ['#ffcf83', '#ffa64a'], w = fire ? 0.3 : 0.2;
      if (l > 1e-3) { const s = 1 / l, hx = v.z * s, hz = -v.x * s; for (const [n, x, y, z] of [['h', hx * w, 0, hz * w], ['v', 0, w, 0]]) this.trails.add('ball' + b.id + n, { x: b.x - x, y: b.y - y, z: b.z - z }, { x: b.x + x, y: b.y + y, z: b.z + z }, cols[0], { life: fire ? 0.3 : 0.24, hot: fire ? 2.6 : 1.6 }); }
      this.flames(b, cols, dt * (fire ? 130 : 40), { size: fire ? 0.34 : 0.2, spread: 0.25, up: 0.8, life: 0.35 }); this.sparks(b, cols, dt * 60, 5); if (fire) this.smoke(b, '#2a2433', dt * 22, { size: 0.3, a: 0.3, life: 0.6 });
      this.one(b, T.glow, cols[0], fire ? 0.95 : 0.6, 0.05, { hot: fire ? 1.4 : 0.7 });
    }
    for (const [id, m] of this.balls) if (!seen.has(id)) { this.spray(m.position, { n: 16, color: ['#ffb547', '#ff7a2a'], speed: [2, 7], tile: T.streak, stretch: 0.04, hot: 3, size: [0.03, 0.05] }); this.scene.remove(m); this.balls.delete(id); }
  }

  update(dt) {
    this.p.update(dt); this.s.update(dt); this.ghosts.update(dt); this.trails.update(dt);
    for (const s of this.lights) { s.t = Math.max(0, s.t - dt); s.l.intensity = s.k * (s.t / s.life) ** 2; }
    let n = 0;
    this.rocks = this.rocks.filter((r) => {
      r.t += dt; if (r.t >= r.life) return false; const k = Math.max(0, r.t / r.life);
      if (r.spike) { const up = Math.min(1, k * 9) * (k > 0.6 ? 1 - ((k - 0.6) / 0.4) ** 2 : 1), h = r.spike * up; dummy.position.set(r.x, r.g + h * 0.25 - 0.1, r.z); dummy.rotation.set(0, -r.a, -0.45, 'YXZ'); dummy.scale.set(r.s, Math.max(0.01, h), r.s); }
      else {
        r.vy -= 24 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; if (r.y < r.g + r.s * 0.5) { r.y = r.g + r.s * 0.5; r.vy *= -0.38; r.vx *= 0.6; r.vz *= 0.6; r.w *= 0.6; }
        r.rx += r.w * dt; r.ry += r.w * 0.7 * dt; const s = r.s * Math.min(1, (1 - k) * 4); dummy.position.set(r.x, r.y, r.z); dummy.rotation.set(r.rx, r.ry, 0, 'XYZ'); dummy.scale.set(s * r.sx, s, s);
      }
      dummy.updateMatrix(); this.rockMesh.setMatrixAt(n, dummy.matrix); this.rockMesh.setColorAt(n++, tmp.copy(lin(r.c))); return true;
    });
    this.rockMesh.count = n; if (n) this.rockMesh.instanceMatrix.needsUpdate = this.rockMesh.instanceColor.needsUpdate = true;
  }
  clear() { for (const m of this.balls.values()) this.scene.remove(m); this.balls.clear(); this.p.clear(); this.s.clear(); this.ghosts.clear(); this.trails.clear(); this.rocks = []; for (const s of this.lights) s.t = 0; this.update(0); }
}
function makeBall(kind) {
  const g = new Group(), spin = new Group(); g.add(spin);
  if (kind === 'soccer') {
    spin.add(new Mesh(new SphereGeometry(0.27, 18, 12), new MeshStandardMaterial({ color: '#f2f5fb', roughness: 0.5 })));
    const v = new IcosahedronGeometry(1, 0).attributes.position, seen = new Set(), dark = new MeshStandardMaterial({ color: '#1b2030' });
    for (let i = 0; i < v.count; i++) { const p = new Vector3().fromBufferAttribute(v, i), k = p.toArray().map((n) => n.toFixed(2)).join(); if (seen.has(k)) continue; seen.add(k); const s = new Mesh(new SphereGeometry(0.1, 8, 6), dark); s.position.copy(p.multiplyScalar(0.195)); spin.add(s); }
  } else {
    const b = new Mesh(new SphereGeometry(0.24, 16, 12), new MeshStandardMaterial({ color: '#8a4522', roughness: 0.6 })); b.scale.set(0.8, 0.8, 1.45); spin.add(b);
    const l = new Mesh(new BoxGeometry(0.05, 0.03, 0.26), new MeshStandardMaterial({ color: '#f2f5fb' })); l.position.y = 0.19; spin.add(l);
  }
  spin.traverse((o) => { o.castShadow = true; }); return g;
}
