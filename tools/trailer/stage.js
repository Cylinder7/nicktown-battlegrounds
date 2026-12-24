// Runs the real match and the real effects under a scripted camera, one exact frame at a time.
import '@fontsource/alfa-slab-one/latin-400.css';
import { ACESFilmicToneMapping, PerspectiveCamera, Vector3, WebGLRenderer } from 'three';
import '@fontsource-variable/public-sans/index.css';
import { Room } from '../../server/room.js';
import { BotBrain } from '../../server/bots.js';
import { CHARACTER_IDS } from '../../shared/characters.js';
import { BTN } from '../../shared/constants.js';
import { buildWorld } from '../../client/world.js';
import { Fighter, loadCharacter } from '../../client/fighter.js';
import { Effects } from '../../client/effects.js';
import { Post } from '../../client/post.js';
import { Show } from '../../client/show.js';
import { SHOTS } from './shots.js';
import { MOVESHEET } from './movesheet.js';

let seed = 1; Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const W = 1920, H = 1080, FPS = 60, TICK = 1 / 60, gl = document.getElementById('gl'), out = document.getElementById('out'), g = out.getContext('2d', { alpha: false });
out.width = W; out.height = H;
const renderer = new WebGLRenderer({ canvas: gl, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;

class Stage {
  constructor() {
    this.world = buildWorld(); this.fx = new Effects(this.world.scene); this.post = new Post(renderer); this.sounds = []; this.time = 0; this.film = 0; this.actors = new Map(); this.byName = {};
    this.eye = { cam: new PerspectiveCamera(50, W / H, 0.05, 400), amt: 0, zoom: 0, t: 0, shake(a) { this.amt = Math.min(0.5, this.amt + a); }, punch(k) { this.zoom = Math.max(this.zoom, k); } };
    this.show = new Show({ fx: this.fx, post: this.post, cam: this.eye, who: (id) => this.actors.get(id)?.now ?? { x: 0, y: -50, z: 0, face: 0 }, body: (id) => this.actors.get(id)?.f, play: (n, at, v = 1) => this.sound(n, at, v) }); this.show.warm();
  }
  sound(name, at, v) { const c = this.eye.cam.position, d = at ? Math.hypot(at.x - c.x, at.z - c.z) : 0; this.sounds.push({ t: this.film, name, v: v / (1 + (d / 14) ** 2), pan: at ? Math.max(-1, Math.min(1, new Vector3(at.x, at.y ?? 1, at.z).project(this.eye.cam).x)) * 0.6 : 0 }); }
  reset(n = 1) {
    seed = n * 7919; this.fx.clear(); this.show.clear(); this.post.clear(); for (const a of this.actors.values()) a.f.dispose(); this.actors.clear(); this.byName = {}; this.acc = 0; this.me = 0; this.eye.amt = this.eye.zoom = 0;
    this.room = new Room({ rnd: Math.random, respawnTime: 99 }); this.room.flush = () => { this.events.push(...this.room.events); this.room.events = []; }; this.events = [];
  }
  /** Put a fighter at x, y, z looking along yaw (in degrees). */
  async add(name, char, x, z, yaw = 0, y = 0) {
    const a = { name, c: { mx: 0, mz: 0, yaw: yaw * Math.PI / 180, pitch: 0, buttons: 0 }, once: 0, safe: true };
    const e = this.room.add({ name, char, brain: { next: () => { const b = a.c.buttons | a.once; a.once = 0; return { seq: 0, ...a.c, buttons: b, viewTime: this.room.time }; } } });
    this.room.events = []; Object.assign(e.p, { x, y, z, yaw: a.c.yaw, face: a.c.yaw, inv: 0 }); a.e = e; a.f = new Fighter(char, await loadCharacter(char)); this.world.scene.add(a.f.root); a.was = this.pose(e.p); a.now = { ...a.was, id: e.id, char }; this.actors.set(e.id, a); return this.byName[name] = a;
  }
  /** A fighter who thinks for themselves. */
  async bot(name, char, x, z) { const a = await this.add(name, char, x, z); a.e.brain = new BotBrain(0.95, Math.random); a.e.p.ult = 0; return a; }
  pose(p) { return { x: p.x, y: p.y, z: p.z, face: p.face, tp: p.tp }; }
  aim(a, b, pitch = 0) { a.c.yaw = Math.atan2(b.e.p.x - a.e.p.x, b.e.p.z - a.e.p.z); a.c.pitch = pitch; }
  press(a, b) { a.once |= BTN[b]; a.e.p.cd1 = a.e.p.cd2 = a.e.p.dashCd = 0; if (b === 'ULT') a.e.p.ult = 100; }
  go(a, mx, mz) { a.c.mx = mx; a.c.mz = mz; }
  tick(dt) {
    this.acc += dt;
    while (this.acc >= TICK - 1e-9) {
      this.acc -= TICK; for (const a of this.actors.values()) { a.was = this.pose(a.e.p); if (a.safe && a.e.p.hp < 60) a.e.p.hp = 90; }
      this.room.tick(TICK);
    }
    const k = this.acc / TICK;
    for (const a of this.actors.values()) {
      const p = a.e.p, w = a.was.tp === p.tp ? a.was : p; let d = (p.face - w.face) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
      a.now = { id: a.e.id, char: p.char, x: w.x + (p.x - w.x) * k, y: w.y + (p.y - w.y) * k, z: w.z + (p.z - w.z) * k, face: w.face + d * k, vx: p.vx, vy: p.vy, vz: p.vz, act: p.act, actT: p.actT + (p.act ? k * TICK : 0), stun: p.stun > 0 ? p.stunKind : '', dead: p.dead, ground: p.grounded, block: p.block, dash: p.dashT > 0, invis: p.invis > 0, inv: false, win: !!a.win, ult: a.charged ? 100 : p.ult >= 100 && !p.act ? 0 : p.ult };
      if (a.hide) { a.f.root.visible = false; continue; }
      const st = a.f.update(dt, a.now, false); if (st) this.show.act(a.e.id, a.now, st); this.show.moving(a.e.id, a.now, dt);
    }
    const ev = this.events; this.events = []; for (const e of ev) if (e.e !== 'spawn') this.show.event(e, this.me);
    this.fx.setBalls(this.room.projectiles.map((o) => ({ id: o.id, kind: o.kind, x: o.x, y: o.y, z: o.z })), dt);
  }
  /** One frame of film. */
  async frame(shot, t, draw = true) {
    const dt = (1 / FPS) * (shot.speed?.(t) ?? 1); this.time += dt; this.film += 1 / FPS;
    shot.tick?.(this, t); if (!shot.poster) this.tick(dt);
    const e = this.eye, c = e.cam; const s = shot.cam(this, t); c.position.set(...s.at); c.up.set(0, 1, 0); c.lookAt(...s.look); if (s.roll) c.rotateZ(s.roll);
    e.t += dt; if (e.amt > 0.001) { const q = e.t * 42; c.rotateZ(Math.sin(q * 1.3) * e.amt * 0.06); c.rotateX(Math.sin(q) * e.amt * 0.05); c.rotateY(Math.cos(q * 0.9) * e.amt * 0.05); e.amt *= Math.exp(-dt * 7); } e.zoom *= Math.exp(-dt * 8);
    c.fov = (s.fov ?? 50) - e.zoom * 5; c.updateProjectionMatrix(); c.updateMatrixWorld();
    const f = s.focus ?? { x: s.look[0], y: s.look[1], z: s.look[2] };
    this.show.ambient(dt, f); this.show.update(dt); this.fx.update(dt); this.post.update(dt); this.post.u.ink.value = Math.max(0, this.post.u.ink.value - (1 / FPS - dt) * 11); this.world.update(this.time, f);
    if (!draw) return; this.post.size(W, H); this.post.render(this.world.scene, c, '#1b2340'); g.globalAlpha = 1; g.filter = 'none'; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(gl, 0, 0); shot.over?.(g, t, this);
  }
}

const stage = new Stage(); const lists = { trailer: SHOTS, moves: MOVESHEET };
await Promise.all([document.fonts.load('80px "Alfa Slab One"'), document.fonts.load('26px "Public Sans Variable"'), ...CHARACTER_IDS.map(loadCharacter)]);
const send = async (path, body) => { const r = await fetch(path, { method: 'POST', body }); if (!r.ok) throw new Error('could not save ' + path); };
window.stage = stage;
/** Films shots and hands every wanted frame to `save(name, base64 or blob)`. */
window.film = async (list, i, { every = 1, only = null, port, q = 0.95 } = {}) => {
  const shot = lists[list][i]; shot.did = new Set(); stage.reset(shot.seed ?? i + 1); stage.film = 0; stage.sounds = []; stage.time = shot.clock ?? i * 3; await shot.setup?.(stage);
  const warm = Math.round((shot.pre ?? 0) * FPS); for (let k = -warm; k < 0; k++) { shot.tick?.(stage, k / FPS); stage.tick(1 / FPS); stage.show.update(1 / FPS); stage.fx.update(1 / FPS); stage.post.update(1 / FPS); } stage.film = 0; stage.sounds = [];
  const n = Math.round(shot.dur * FPS);
  for (let k = 0; k < n; k++) {
    const want = only ? only.includes(k) : k % every === 0; await stage.frame(shot, k / FPS, want || !only); if (!want) continue;
    const b = await new Promise((ok) => out.toBlob(ok, 'image/jpeg', q)); await send(`http://localhost:${port}/${list}/${i}/${String(k).padStart(5, '0')}.jpg`, new Blob([b], { type: 'text/plain' }));
  }
  return { frames: n, sounds: stage.sounds };
};
window.shotList = (list) => lists[list].map((s) => ({ name: s.name, dur: s.dur, first: s.first ?? 0, look: s.look ?? null }));
window.ready = true;
