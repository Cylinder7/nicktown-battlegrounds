import { Vector3 } from 'three';
import { CHARACTERS } from '../shared/characters.js';
import { MOVES } from '../shared/moves.js';
import { MAP } from '../shared/map.js';
import { rayBoxes } from './camera.js';
import { T, lin } from './particles.js';

// main colour, bright core, deep shade
export const LOOK = {
  isaac: ['#3352ff', '#9db0ff', '#0e0c33'], luke: ['#1c84ea', '#9ad6ff', '#0d2742'], abe: ['#ff4d12', '#ffb04a', '#3a1408'], nick: ['#ff8420', '#ffcb70', '#3d1f0a'],
  valentino: ['#12c94e', '#9dffa6', '#0a3018'], elliot: ['#ff9d1a', '#ffdc7a', '#3d2a08'], dele: ['#8430ff', '#d6a0ff', '#1f0b3d'],
};
const FIRE = ['#ff6a1a', '#ff9c30', '#ff3a10'], RED = '#ff2a2a', R = Math.random, UP = { x: 0, y: 1, z: 0 };
const chest = (p) => ({ x: p.x, y: p.y + 1.25, z: p.z }), fwd = (yaw) => ({ x: Math.sin(yaw), y: 0, z: Math.cos(yaw) }), ahead = (p, d, y = 1.25) => ({ x: p.x + Math.sin(p.face) * d, y: p.y + y, z: p.z + Math.cos(p.face) * d });
const va = new Vector3(), vb = new Vector3();

/** Decides what every move and hit looks and sounds like. The game and the trailer both run on this.
 *  who(id) gives { x, y, z, face, char }, body(id) the Fighter, play(name, at, volume) a sound. */
export class Show {
  constructor({ fx, post, cam, who, body, play }) { Object.assign(this, { fx, post, cam, who, body, play }); this.time = 0; this.todo = []; this.st = new Map(); }
  later(s, f) { this.todo.push({ t: this.time + s, f }); }
  /** How strongly something at p should shake this screen: 1 up close, 0 far away. */
  near(p, r = 13) { const c = this.cam.cam.position; return Math.max(0, 1 - Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) / r); }
  ground(p) { return { x: p.x, y: p.y + 0.3 - rayBoxes(MAP.boxes, p.x, p.y + 0.3, p.z, 0, -1, 0, 12), z: p.z }; }
  boom(p, k, r = 14) { const n = this.near(p, r) * k; if (n > 0.02) { this.cam.shake(n * 0.4); this.post.shock(p, this.cam.cam, n * 1.4); } return n; }
  update(dt) { this.time += dt; if (this.todo.length) { const go = this.todo.filter((q) => q.t <= this.time); this.todo = this.todo.filter((q) => q.t > this.time); for (const q of go) q.f(); } }
  clear() { this.todo = []; this.st.clear(); }

  // ---------------------------------------------------------------- hits, blocks and knockouts
  impact(p, dir, look, big) {
    const { fx } = this, [c, core] = look;
    fx.one(p, T.glow, c, big ? 1.5 : 0.8, 0.14, { hot: big ? 2.4 : 1.6, grow: 0.3 }); fx.one(p, T.pow, core, big ? 0.75 : 0.42, big ? 0.13 : 0.09, { hot: 2.6, grow: 1.5 }); fx.one(p, T.flare, '#fff', big ? 2 : 0.95, big ? 0.17 : 0.1, { hot: 3.4, grow: 0.2, rot: R() * 0.7 });
    fx.one(p, T.ring, c, big ? 0.35 : 0.2, big ? 0.28 : 0.2, { hot: 2, grow: big ? 5.5 : 4 });
    fx.sparks(p, [core, c, '#fff'], big ? 34 : 13, big ? 17 : 11, dir, 0.75); fx.spray(p, { n: big ? 10 : 4, color: [c, core], speed: [2, big ? 9 : 5], size: [0.03, 0.07], life: [0.3, 0.7], tile: T.shard, hot: 2.4, grav: 12, spin: 12, bounce: true, dir, cone: 1 });
    if (big) { fx.smoke(p, '#aab2cc', 6, { a: 0.24, size: 0.4, speed: 4, dir, cone: 0.8, life: 0.55 }); fx.light(p, c, 90, 0.22); }
  }
  hit(e, mine, me) {
    const p = this.who(e.id), by = e.by ? this.who(e.by) : null, look = LOOK[by?.char] ?? LOOK.nick, c = chest(p), dx = by ? p.x - by.x : 0, dz = by ? p.z - by.z : 0, l = Math.hypot(dx, dz) || 1, dir = { x: dx / l, y: 0.35, z: dz / l };
    if (by) { c.x -= dir.x * 0.3; c.z -= dir.z * 0.3; }
    this.impact(c, dir, look, e.big); this.body(e.id)?.hit(e.id === me ? '#ff5a4d' : '#ffffff', e.big ? 0.65 : 0.45);
    const ball = by && l > 4 && (by.char === 'abe' || by.char === 'nick');
    if (ball) this.blast(c, by.char === 'abe' ? FIRE : ['#ffcf83', '#ff9a3c'], 0.8);
    if (by?.char === 'isaac') for (let i = 0; i < 2; i++) this.fx.p.emit({ x: c.x, y: c.y, z: c.z, vx: -dir.x * 7 + (R() - 0.5) * 5, vy: 2 + R() * 2, vz: -dir.z * 7 + (R() - 0.5) * 5, size: 0.05, life: 0.35, color: '#ff4a6a', hot: 3, tile: T.streak, stretch: 0.06, drag: 1 }); // the health he takes back
    if (mine) { this.cam.shake(e.id === me ? (e.big ? 0.3 : 0.13) : e.big ? 0.2 : 0.06); if (e.big) { this.post.aim(c, this.cam.cam); this.post.kick('fringe', 0.6); this.post.kick('blur', e.id === me ? 0.4 : 0.22); this.post.shock(c, this.cam.cam, 0.7, 1.8); } if (e.id === me) this.post.flash(lin(RED), e.big ? 0.5 : 0.22); else this.cam.punch(e.big ? 0.6 : 0.15); }
    this.play(e.big ? 'bighit' : 'hit', p, mine ? 1 : 0.7);
  }
  blast(p, colors, k = 1) {
    const { fx } = this, g = this.ground(p); fx.flames(p, colors, 26 * k, { speed: 7, size: 0.7 * k, up: 1, life: 0.5, hot: 3 }); fx.sparks(p, colors, 34 * k, 16); fx.smoke(p, '#2b2636', 12 * k, { speed: 4, size: 0.7, a: 0.45, life: 1.1 }); fx.embers(p, colors, 18 * k, { speed: 5, life: 1.5 });
    fx.one(p, T.glow, colors[0], 2.6 * k, 0.22, { hot: 2.6, grow: 0.4 }); fx.wave(g, 3 * k, colors[0], { core: '#ffe9b8' }); fx.light(p, colors[0], 160 * k, 0.4, 18); this.boom(p, 0.6 * k);
  }
  event(e, me) {
    const { fx, post, cam, play } = this, p = e.id ? this.who(e.id) : null, by = e.by ? this.who(e.by) : null, mine = !!me && (e.id === me || e.by === me);
    switch (e.e) {
      case 'hit': this.hit(e, mine, me); break;
      case 'blocked': { const c = by ? { x: p.x + (by.x - p.x) * 0.35, y: p.y + 1.25, z: p.z + (by.z - p.z) * 0.35 } : chest(p); fx.one(c, T.ring, '#4ff0da', 0.3, 0.22, { hot: 2.4, grow: 4 }); fx.one(c, T.flare, '#c8fff6', 0.9, 0.12, { hot: 3 }); fx.sparks(c, ['#4ff0da', '#fff'], 18, 12); if (by) fx.s.add('dome', { color: '#4ff0da', core: '#fff', hot: 1.1, life: 0.28 }, (m) => { m.position.set(p.x, p.y + 1.1, p.z); m.rotation.set(Math.PI / 2, Math.atan2(by.x - p.x, by.z - p.z), 0, 'YXZ'); m.scale.setScalar(1.15); }); if (mine) cam.shake(0.05); play('block', p); break; }
      case 'guardbreak': { const c = chest(p); fx.spray(c, { n: 46, color: ['#4ff0da', '#c8fff6', '#2fb8a6'], speed: [3, 12], size: [0.06, 0.16], life: [0.4, 0.9], tile: T.shard, hot: 2.6, grav: 14, spin: 14, bounce: true }); fx.dome(p, 2.2, '#4ff0da', { life: 0.35 }); fx.wave(p, 3, '#4ff0da'); fx.one(c, T.flare, '#fff', 2.6, 0.2, { hot: 4 }); fx.light(c, '#4ff0da', 140, 0.35); this.boom(c, mine ? 1 : 0.5); if (mine) post.kick('fringe', 0.9); play('break', p); break; }
      case 'counter': { const c = chest(p); fx.wall(p, 0.4, 2.6, 2.6, '#35e06e', { core: '#e2ffd9', spin: 5 }); for (let i = 0; i < 3; i++) fx.slash(p, p.face + i * 2.1, 2.5, LOOK.valentino[0], { core: LOOK.valentino[1], roll: (i % 2 ? 0.5 : -0.5), delay: i * 0.05, life: 0.3, hot: 2 }); fx.wave(p, 4, '#35e06e'); fx.embers(c, ['#8dffb0', '#35e06e'], 26, { speed: 6 }); fx.one(c, T.flare, '#eaffea', 2.8, 0.2, { hot: 4 }); fx.light(c, '#35e06e', 160, 0.35); this.body(e.id) && fx.ghosts.add(this.body(e.id), '#35e06e', 0.5, { hot: 2 }); this.boom(c, 0.7); if (mine) { post.kick('blur', 0.5); post.kick('fringe', 0.7); } play('counter', p); break; }
      case 'slam': { const g = this.ground(p), [c, core] = LOOK.nick; this.quake(g, 4.2, c, core, FIRE); fx.wall(g, 0.6, 2.4, 5, c, { core, life: 0.55 }); fx.beam(g, 0.9, 9, '#ffb547', { life: 0.4 }); fx.flames(g, FIRE, 34, { speed: 8, size: 0.7, up: 3, life: 0.55 }); if (mine) { post.aim(g, cam.cam); post.kick('blur', 0.6); } play('slam', p); break; }
      case 'poof': { const q = { x: e.x, y: e.y, z: e.z }, c = chest(q); this.vanish(q, p?.face ?? 0, true); play('teleport', c); this.later(0.02, () => { const n = this.who(e.id); this.vanish(n, n.face, false); }); break; }
      case 'bounce': fx.wave({ x: e.x, y: e.y - 0.25, z: e.z }, 1.1, '#ffb547', { life: 0.3 }); fx.sparks(e, FIRE, 14, 8); fx.dust({ x: e.x, y: e.y - 0.25, z: e.z }, 5, 3); play('bounce', e); break;
      case 'spawn': { const c = LOOK[p.char]?.[0] ?? '#e8edf7'; fx.beam(p, 0.8, 14, c, { life: 0.9 }); fx.wall(p, 1.3, 0.7, 2.6, c, { life: 0.8, spin: 4 }); fx.wave(p, 2.2, c); fx.embers({ ...p, y: p.y + 0.4 }, [c, '#fff'], 24, { speed: 1.5, spread: 1.6, up: 3 }); break; }
      case 'scare': {
        const q = chest(p); fx.wall(p, 0.5, 3.5, 4, RED, { core: '#ffb0a0', life: 0.8 }); fx.wave(p, 6, RED, { life: 0.8 }); fx.smoke(q, '#16040a', 26, { speed: 6, size: 1, a: 0.45, life: 1.1 }); fx.embers(q, [RED, '#ff8a5a'], 40, { speed: 7, life: 1.6 }); fx.light(q, RED, 260, 0.9, 22);
        for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28; fx.bolt(q, { x: q.x + Math.cos(a) * 3.4, y: p.y + 0.1 + R() * 3, z: q.z + Math.sin(a) * 3.4 }, RED, { width: 0.05, life: 0.35 }); }
        const n = this.near(q, 16); post.aim(q, cam.cam); post.kick('gloom', Math.min(1, n + (mine ? 0.6 : 0))); if (mine) { post.kick('ink', 1.15); post.kick('fringe', 1.6); post.kick('glitch', e.id === me ? 0.9 : 0.35); post.kick('blur', 0.9); } else this.boom(q, 0.8); play('scream', e.id === me ? null : by, e.id === me ? 1 : 0.9); break;
      }
      case 'ko': {
        const c = chest(p), look = LOOK[p.char] ?? LOOK.nick, g = this.ground(p), b = this.body(e.id);
        // for a blink everything goes to ink and the loser is a white shape, then it all goes off
        if (mine) { post.aim(c, cam.cam); post.kick('ink', e.by === me ? 1.6 : 1.3); b?.hit('#ffffff', 1.6); } play('ko', p);
        this.later(mine && !post.calm ? 0.075 : 0, () => {
        fx.one(c, T.flare, look[1], 3.4, 0.24, { hot: 2.6, grow: 0.1, rot: 0 }); fx.one(c, T.glow, look[0], 2, 0.25, { hot: 0.9, grow: 0.5 }); fx.one(c, T.ring, look[0], 0.4, 0.4, { hot: 1.6, grow: 7, a: 0.7 });
        fx.sparks(c, [look[1], look[0], '#ffb547'], 80, 20); fx.spray(c, { n: 40, color: [look[0], look[1]], speed: [3, 13], size: [0.05, 0.13], life: [0.6, 1.4], tile: T.pixel, hot: 2.4, grav: 13, spin: 9, bounce: true, drag: 0.6 }); fx.chunks({ ...g, y: g.y + 0.9 }, 16, { speed: 8, size: 0.09, up: 8, colors: ['#aab2c8', '#d8dde9', '#5c637b', look[0]] });
        fx.beam(g, 1.1, 26, look[0], { life: 1.1, hot: 1.5 }); fx.dome(g, 4.2, look[0], { life: 0.5, hot: 1.2 }); fx.wave(g, 6, look[0], { life: 0.7 }); fx.crack(g, 2.4, look[0], { core: look[1], life: 2.2 }); fx.smoke(c, '#3b4258', 14, { speed: 5, size: 0.9, a: 0.4, life: 1.3 }); fx.embers(c, [look[0], look[1]], 34, { speed: 5, life: 2.2, up: 2.5 }); fx.light(c, look[0], 130, 0.45, 20);
        for (let i = 0; i < 5; i++) { const a = R() * 6.28; fx.bolt(c, { x: c.x + Math.cos(a) * 2.8, y: c.y + (R() - 0.3) * 3, z: c.z + Math.sin(a) * 2.8 }, look[0], { life: 0.2 }); } for (let i = 0; i < 3; i++) b && this.later(i * 0.05, () => fx.ghosts.add(b, look[0], 0.6, { hot: 2.2, drift: [0, 1.5 + i, 0] }));
        this.boom(c, 1.3, 22); if (mine) { post.kick('blur', 0.55); post.kick('fringe', 1.1); cam.punch(1); cam.shake(0.35); post.flash(lin(look[0]), 0.16); }
        }); break;
      }
    }
  }
  /** The ground breaks open. */
  quake(g, r, c, core, colors = [c, core]) {
    const { fx } = this; fx.crack(g, r * 1.15, c, { core }); fx.wave(g, r * 1.35, c, { core, life: 0.55, hot: 2.8 }); fx.wave(g, r * 0.8, core, { core, life: 0.35, delay: 0.07 }); fx.dome(g, r, c, { core, life: 0.42 }); fx.spikes(g, r * 0.72, 13, '#6a718a', 1.5); fx.spikes(g, r * 0.38, 7, '#565d74', 0.9, 0.9); fx.chunks(g, 30, { speed: r * 2.1, up: 10, size: 0.2 });
    fx.dust(g, 34, r * 3); fx.sparks({ ...g, y: g.y + 0.3 }, colors, 40, 15, UP, 1); fx.embers({ ...g, y: g.y + 0.3 }, colors, 26, { speed: 5, spread: 2, life: 1.8 }); fx.one({ ...g, y: g.y + 0.5 }, T.glow, c, 4, 0.3, { hot: 2.4, grow: 0.4 }); fx.light({ ...g, y: g.y + 1 }, c, 260, 0.5, 20); this.boom({ ...g, y: g.y + 0.5 }, 1, 18);
  }
  /** Isaac stepping into or out of the dark. */
  vanish(p, yaw, leaving) {
    const { fx } = this, [c, core, deep] = LOOK.isaac, q = chest(p); fx.portal(p, yaw, 1, 1.45, c, { core, life: leaving ? 0.45 : 0.55 }); fx.smoke(q, deep, 18, { speed: 3.4, size: 0.75, a: 0.75, life: 0.9, spread: 0.9 }); fx.embers(q, [c, core], 22, { speed: 4 }); fx.wave(p, 2.4, c); fx.light(q, c, 110, 0.35);
    for (let i = 0; i < 4; i++) { const a = R() * 6.28; fx.bolt(q, { x: q.x + Math.cos(a) * 1.6, y: p.y + R() * 2.4, z: q.z + Math.sin(a) * 1.6 }, c, { width: 0.035 }); }
  }
  glitch(p, n = 30, r = 1) { this.fx.spray(p, { n, color: ['#ff3b7f', '#39f3ff', '#a566ff', '#fff'], speed: [0.5, 5], size: [0.03, 0.13], life: [0.12, 0.45], spread: r, tile: T.pixel, rot: 0, hot: 2.2, drag: 5 }); }

  // ---------------------------------------------------------------- starting a move
  act(id, p, act) {
    const { fx, play, post, cam } = this, c = chest(p), [col, core, deep] = LOOK[p.char] ?? LOOK.nick;
    const at = (s, f) => this.later(s, () => { const q = this.who(id); if (q.y > -40) f(q); });
    switch (act) {
      case 'p1': case 'p2': play('swing', p, 0.7); at(0.07, (q) => fx.slash(q, q.face, 1.55, col, { core, roll: act === 'p1' ? 0.35 : -0.35, flip: act === 'p2', y: 1.35, hot: 1.9, life: 0.2 })); break;
      case 'p3': play('swing', p, 0.8); at(0.09, (q) => { fx.slash(q, q.face, 1.75, col, { core, roll: 1.35, y: 1.3, hot: 2.4, life: 0.24 }); fx.rush(ahead(q, 0.9, 0.9), { x: 0, y: 1, z: 0 }, core, 6, { r: 0.4, speed: 9 }); }); break;
      case 'p4': play('swing', p, 1); at(0.15, (q) => { fx.slash(q, q.face, 2.3, col, { core, roll: 0.12, y: 1, hot: 3.2, life: 0.3 }); fx.slash(q, q.face, 1.8, '#ffb547', { roll: -0.2, y: 1.1, hot: 2, life: 0.26, delay: 0.03 }); fx.dust(q, 7, 4); }); break;
      case 'isaac1': play('dash', p); fx.wave(p, 2.2, col); fx.dust(p, 10, 5); { let last = p; for (let i = 1; i <= 7; i++) at(i * 0.05, (q) => { fx.burn(last, q, 0.7, col, { core, life: 0.9 }); last = q; fx.slash(q, q.face + (i % 2 ? 0.5 : -0.5), 2.2, col, { core, roll: i % 2 ? 0.8 : -0.8, flip: i % 2 === 0, life: 0.26, hot: 3 }); fx.bolt(ahead(q, -0.6, 0.4 + R() * 1.6), ahead(q, 1.6, 0.4 + R() * 1.6), col, { width: 0.03 }); }); } at(0.4, (q) => { const k = ahead(q, 0.6, 0); for (const s of [1, -1]) fx.slash(k, q.face, 2.9, col, { core, roll: s * 0.85, flip: s < 0, life: 0.34, hot: 4 }); fx.sparks(ahead(q, 1.2), [core, col], 30, 15); fx.light(chest(q), col, 160, 0.3); }); break;
      case 'isaac2': at(0.24, (q) => { for (const s of [1, -1]) fx.slash(q, q.face, 2.5, col, { core, roll: s * 0.7, flip: s < 0, life: 0.3, hot: 3.4 }); }); break;
      case 'luke1': fx.wall(p, 2.4, 0.5, 2.2, col, { core, life: 0.4 }); for (let i = 0; i < 6; i++) at(i * 0.06, (q) => fx.embers({ ...q, y: q.y + 0.2 }, [col, core], 6, { spread: 3, up: 3 })); at(0.4, (q) => { this.quake(this.ground(q), 4.6, col, core); play('slam', q); post.aim(q, cam.cam); post.kick('blur', this.near(q) * 0.6); }); break;
      case 'luke2': play('charge', p); fx.wave(p, 2.6, col); fx.dust(p, 14, 6); fx.wall(p, 0.6, 1.8, 2, col, { core }); break;
      case 'abe1': fx.embers({ ...p, y: p.y + 0.4 }, FIRE, 16, { up: 2.5 }); at(0.22, (q) => { play('kickball', q); const b = ahead(q, 0.8, 0.7); fx.slash(q, q.face, 2, col, { core, roll: 1.2, y: 0.9, hot: 3 }); fx.one(b, T.pow, core, 1, 0.13, { hot: 2.4, grow: 1.6 }); fx.one(b, T.ring, col, 0.3, 0.3, { hot: 2.6, grow: 6 }); fx.flames(b, FIRE, 22, { speed: 7, size: 0.5, dir: fwd(q.face), cone: 0.6 }); fx.light(b, col, 130, 0.25); fx.dust(q, 8, 4); this.boom(b, 0.35); }); break;
      case 'abe2': play('dash', p); fx.dust(p, 10, 5); { let last = p; for (let i = 1; i <= 8; i++) at(i * 0.06, (q) => { fx.burn(last, q, 0.8, col, { core, life: 1.6, hot: 3 }); last = q; }); } break;
      case 'nick1': at(0.22, (q) => { play('swing', q); const b = ahead(q, 0.7, 1.6); fx.one(b, T.ring, col, 0.25, 0.28, { hot: 2.4, grow: 5 }); fx.rush(b, fwd(q.face), core, 9, { r: 0.4, speed: 20 }); fx.slash(q, q.face, 1.8, col, { core, roll: 1.4, y: 1.6, hot: 2.4 }); }); break;
      case 'nick2': play('jump2', p); fx.wave(p, 2.6, col); fx.dust(p, 16, 6); fx.wall(p, 0.5, 1.4, 2.4, col, { core, life: 0.4 }); fx.crack(this.ground(p), 1.2, col, { core, life: 1.2 }); break;
      case 'valentino1': play('weave', p); fx.wall(p, 1.1, 1.4, 2.2, col, { core, life: 0.7, spin: 9, hot: 1.3 }); fx.wave(p, 1.8, col, { life: 0.6 }); for (let i = 0; i < 9; i++) at(i * 0.06, (q) => { for (const s of [0, 3.14]) { const a = i * 0.9 + s; fx.p.emit({ x: q.x + Math.cos(a) * 1.05, y: q.y + 0.3 + i * 0.2, z: q.z + Math.sin(a) * 1.05, vx: -Math.sin(a) * 6, vy: 1.2, vz: Math.cos(a) * 6, size: 0.05, life: 0.3, color: core, hot: 2.5, tile: T.streak, stretch: 0.09, drag: 3 }); } fx.ghosts.add(this.body(id), col, 0.25, { a: 0.5, drift: [(R() - 0.5) * 5, 0, (R() - 0.5) * 5] }); }); break;
      case 'valentino2': play('spray', p); for (let i = 0; i < 13; i++) at(0.14 + i * 0.045, (q) => { const b = ahead(q, 0.8, 1.25), d = fwd(q.face); fx.spray(b, { n: 9, color: ['#8dffb0', '#35e06e', '#e2ffd9'], speed: [6, 12], size: [0.05, 0.12], life: [0.3, 0.6], dir: d, cone: 0.36, tile: T.drop, a: 0.85, add: 0.35, hot: 1.5, grav: 9, drag: 1.4, bounce: true }); fx.spray(b, { n: 4, color: ['#e2ffd9', '#bfffcf'], speed: [3, 9], size: [0.06, 0.17], life: [0.5, 1], dir: d, cone: 0.45, tile: T.bubble, hot: 1.3, drag: 2.6, grav: -1.5 }); fx.smoke(b, '#c8ffd6', 2, { speed: 9, dir: d, cone: 0.3, size: 0.35, a: 0.2, life: 0.5, grow: 4 }); if (i % 4 === 0) fx.cone(q, q.face, 5.2, 2.2, col, { core, hot: 0.9, life: 0.3 }); }); break;
      case 'elliot1': at(0.02, (q) => { for (let i = 0; i < 10; i++) { const a = i * 0.63; fx.p.emit({ x: q.x + Math.cos(a) * 2.2, y: q.y + 1.2, z: q.z + Math.sin(a) * 2.2, vx: -Math.cos(a) * 7, vy: 0, vz: -Math.sin(a) * 7, size: 0.04, life: 0.3, color: core, hot: 3, tile: T.streak, stretch: 0.08 }); } });
        at(0.3, (q) => { play('violin', q); const k = chest(q); for (let i = 0; i < 4; i++) { fx.wave(q, 6.2, i % 2 ? core : col, { core, life: 0.55, delay: i * 0.07, y: 0.08 + i * 0.5, hot: 2.4 }); } fx.dome(q, 5.6, col, { core, life: 0.5 }); fx.wall(q, 0.5, 5.5, 1.8, col, { core, life: 0.5 }); fx.dust(q, 24, 13); this.notes(k, 26, 9); fx.one(k, T.flare, core, 2.6, 0.25, { hot: 3.4 }); fx.light(k, col, 220, 0.45, 20); this.boom(k, 0.9); post.aim(k, cam.cam); post.kick('fringe', this.near(k)); }); break;
      case 'elliot2': for (let i = 0; i < 6; i++) at(0.11 + i * 0.15, (q) => { play('bow', q); fx.slash(q, q.face, 2.5 + (i === 5 ? 0.7 : 0), i % 2 ? '#ffd873' : col, { core, roll: [0.5, -0.5, 1.2, -1.1, 0.2, 0.85][i], flip: i % 2 === 1, life: i === 5 ? 0.34 : 0.22, hot: i === 5 ? 4 : 2.9 }); this.notes(ahead(q, 1.4), 4, 5); fx.sparks(ahead(q, 1.3), [core, col], 7, 10, fwd(q.face), 0.8); }); break;
      case 'dele1': play('glitch', p); this.glitch(c, 60, 1.7); fx.ghosts.add(this.body(id), '#ff3b7f', 0.5, { lines: 1, drift: [0.7, 0, 0], hot: 2 }); fx.ghosts.add(this.body(id), '#39f3ff', 0.5, { lines: 1, drift: [-0.7, 0, 0], hot: 2 }); fx.beam(p, 0.7, 5, col, { life: 0.35 }); at(0.09, (q) => { this.glitch(chest(q), 60, 1.7); fx.beam(q, 0.7, 5, col, { life: 0.35 }); fx.wave(q, 2.4, col, { life: 0.35 }); const b = this.body(id); fx.ghosts.add(b, '#ff3b7f', 0.35, { lines: 1, drift: [1.6, 0, 0], hot: 2 }); fx.ghosts.add(b, '#39f3ff', 0.35, { lines: 1, drift: [-1.6, 0, 0], hot: 2 }); fx.bolt(c, chest(q), '#39f3ff', { width: 0.04, jag: 0.05 }); fx.bolt(c, chest(q), '#ff3b7f', { width: 0.04, jag: 0.05 }); }); break;
      case 'dele2': fx.wall(p, 1.5, 0.4, 2, col, { life: 0.28 }); at(0.24, (q) => { play('glitch', q); fx.cone(q, q.face, 5.6, 4, col, { core: '#39f3ff', life: 0.45, hot: 2.4 }); fx.cone(q, q.face, 5, 3, '#ff3b7f', { life: 0.35, hot: 1.4 }); const b = ahead(q, 0.9), d = fwd(q.face); fx.spray(b, { n: 80, color: ['#ff3b7f', '#39f3ff', '#a566ff', '#fff'], speed: [5, 19], size: [0.04, 0.17], life: [0.2, 0.55], dir: d, cone: 0.55, tile: T.pixel, rot: 0, hot: 2.4, drag: 3 }); for (let i = 0; i < 5; i++) { const a = q.face + (i - 2) * 0.28; fx.bolt(b, { x: b.x + Math.sin(a) * 4.8, y: b.y + (R() - 0.5) * 2, z: b.z + Math.cos(a) * 4.8 }, i % 2 ? '#ff3b7f' : '#39f3ff', { width: 0.045, life: 0.2 }); } fx.light(b, col, 180, 0.35); this.boom(b, 0.5); post.kick('glitch', this.near(q) * 0.7); }); break;
      case 'ult': play('charge', p, 0.8); fx.wall(p, 3, 0.5, 3.4, RED, { core: '#ff9a8a', life: 0.42 }); fx.smoke(c, '#1a060c', 22, { speed: 2, size: 0.9, a: 0.45, life: 0.9, spread: 1.5 }); fx.wave(p, 4, RED, { life: 0.5 }); fx.light(c, RED, 160, 0.6); post.kick('gloom', this.near(p, 16)); for (let i = 0; i < 6; i++) at(i * 0.055, (q) => { const a = R() * 6.28; fx.bolt(chest(q), { x: q.x + Math.cos(a) * 1.8, y: q.y + R() * 2.6, z: q.z + Math.sin(a) * 1.8 }, RED, { width: 0.035 }); fx.ghosts.add(this.body(id), RED, 0.3, { solid: 0.1 }); }); break;
    }
  }
  notes(p, n, speed) { this.fx.spray(p, { n, color: ['#ffb93e', '#fff4c9', '#ffd873'], speed: [speed * 0.3, speed], size: [0.13, 0.24], life: [0.6, 1.3], tile: R() < 0.5 ? T.note : T.note2, rot: (R() - 0.5) * 0.8, spin: (R() - 0.5) * 3, hot: 2, drag: 2.4, grav: -1.2, up: 1 }); }

  // ---------------------------------------------------------------- things that keep going while someone moves
  /** Call every frame per fighter. s: { x,y,z,face,vx,vz,char,act,actT,dash,ground,block,dead,invis,ult } */
  moving(id, s, dt) {
    const { fx } = this, f = this.body(id); let k = this.st.get(id); if (!k) this.st.set(id, k = { g: 0, d: false }); if (!f?.root.visible || s.dead) { k.d = false; return; }
    const [col, core, deep] = LOOK[s.char], hidden = s.invis, act = s.act, t = s.actT, c = chest(s), v = Math.hypot(s.vx, s.vz), m = act && MOVES[act];
    const limb = (name, bone, from, along, color = col, o) => { const a = f.bone(bone, from, va), b = a && f.bone(bone, along, vb); if (b) fx.trails.add(id + name, a, b, color, o); };
    if (m && !hidden) {
      if (act === 'p1') limb('l', 'LeftHand', -0.12, 0.22); else if (act === 'p2' || act === 'p3') limb('r', 'RightHand', -0.12, 0.22);
      else if (act === 'p4' || act === 'abe1') { limb('fl', 'LeftFoot', -0.3, 0.2); limb('fr', 'RightFoot', -0.3, 0.2, act === 'abe1' ? '#ff4a1c' : col, { hot: 3 }); }
      else if (act === 'elliot2') limb('b', 'Bow', -0.6, 0.6, col, { hot: 2.6, life: 0.16 });
      else if (act === 'isaac1' || act === 'isaac2') { limb('r', 'RightHand', 0, 0.8, col, { hot: 3, life: 0.24 }); limb('l', 'LeftHand', 0, 0.8, '#8f5aff', { hot: 2.4, life: 0.24 }); }
      else if (act === 'nick1') limb('r', 'RightHand', -0.1, 0.35);
      if (act === 'luke1' && t < 0.4) { for (const h of ['LeftHand', 'RightHand']) { const q = f.bone(h, 0, va); fx.one(q, T.glow, col, 0.35 + t, 0.05, { hot: 1.6 }); limb(h, h, -0.2, 0.3, col, { hot: 3 }); } }
    }
    k.g -= dt; const ghost = (every, color, o) => { if (k.g <= 0 && !hidden) { fx.ghosts.add(f, color, 0.34, o); k.g = every; } };
    const d = v > 0.5 ? { x: -s.vx / v, y: 0, z: -s.vz / v } : { x: 0, y: 1, z: 0 };
    if (s.dash) {
      if (!k.d) { fx.wave(s, 1.8, col, { life: 0.32 }); fx.dust(s, 9, 4); fx.one(c, T.ring, col, 0.3, 0.25, { hot: 2, grow: 4 }); } ghost(0.032, col); fx.rush(c, d, core, dt * 170, { speed: 12 });
      if (!hidden) fx.trails.add(id + 'd', { x: s.x, y: s.y + 0.35, z: s.z }, { x: s.x, y: s.y + 1.6, z: s.z }, col, { life: 0.2, hot: 0.7 });
    }
    k.d = !!s.dash;
    if (act === 'isaac1') { ghost(0.028, R() < 0.5 ? col : '#8f5aff', { hot: 2 }); fx.rush(c, d, core, dt * 260, { speed: 17 }); fx.smoke(s, deep, dt * 70, { size: 0.5, a: 0.55 }); }
    else if (act === 'luke2' && t > 0.12) { ghost(0.05, col, { hot: 1.8 }); const n = ahead(s, 0.95); fx.flames(n, [col, core], dt * 190, { speed: 3, size: 0.5, dir: { ...d, y: 0.3 }, cone: 0.7, spread: 1.1, hot: 2.4 }); fx.rush(c, d, core, dt * 200, { speed: 18, r: 1.4 }); if (s.ground) { fx.dust(s, dt * 90, 5); fx.sparks({ ...s, y: s.y + 0.1 }, [core, col], dt * 90, 9, { ...d, y: 0.5 }); } k.b = (k.b ?? 0) - dt; if (k.b <= 0) { k.b = 0.07; fx.s.add('dome', { color: col, core, hot: 1.5, life: 0.2 }, (q) => { const w = this.who(id); q.position.set(w.x + Math.sin(w.face) * 0.35, w.y + 1.1, w.z + Math.cos(w.face) * 0.35); q.rotation.set(Math.PI / 2, w.face, 0, 'YXZ'); q.scale.set(1.35, 1.5, 1.35); }); if (s.ground) fx.crack(s, 0.9, col, { core, life: 1 }); this.cam.shake(this.near(s) * 0.07); } }
    else if (act === 'abe2') { ghost(0.05, col); fx.flames({ ...s, y: s.y + 0.25 }, FIRE, dt * 200, { speed: 2.5, size: 0.42, dir: { ...d, y: 0.6 }, spread: 0.8 }); fx.sparks({ ...s, y: s.y + 0.1 }, FIRE, dt * 170, 12, { ...d, y: 0.7 }, 0.6); fx.smoke(s, '#2b2636', dt * 30, { size: 0.5 }); }
    else if (act === 'nick2' && !s.ground) { ghost(0.045, col, { hot: 1.8 }); const h = f.bone('RightHand', 0, va); fx.flames(h, FIRE, dt * 220, { speed: 2, size: 0.45, spread: 0.4 }); fx.embers(c, FIRE, dt * 90, { spread: 1 }); if (s.vy < -8) fx.rush(c, UP, core, dt * 260, { speed: 16, r: 0.9 }); }
    else if (act === 'dele2' && t < 0.24) this.glitch(ahead(s, 0.8), dt * 240, 0.7);
    else if (act === 'ult' && t < 0.4) fx.flames(c, [RED, '#7a0a1a'], dt * 260, { size: 0.6, spread: 1.4, up: 4, hot: 2 });
    if (hidden) { if (s.char === 'dele') this.glitch(c, dt * 26, 1.1); return; }
    if (s.ult >= 100 && !act) { // charged up
      fx.rush({ x: s.x, y: s.y + 0.7, z: s.z }, UP, R() < 0.5 ? col : core, dt * 34, { r: 0.5, speed: 5, life: 0.5, hot: 2.6, size: 0.022 }); fx.embers({ x: s.x, y: s.y + 0.6, z: s.z }, [col, core], dt * 30, { spread: 1.3, up: 2.4, size: 0.04 }); k.w = (k.w ?? 0) - dt; if (k.w <= 0) { k.w = 0.45; fx.s.add('wall', { color: col, core, hot: 0.9, life: 0.9 }, (q, z) => { const w = this.who(id); q.position.set(w.x, w.y, w.z); q.rotation.y = z * 2; q.scale.set(0.75 + z * 0.15, 1.9, 0.75 + z * 0.15); }); } if (R() < dt * 2.2) { const a = R() * 6.28; fx.bolt({ x: s.x + Math.cos(a) * 0.5, y: s.y + R() * 1.8, z: s.z + Math.sin(a) * 0.5 }, { x: s.x + Math.cos(a + 1.5) * 0.7, y: s.y + R() * 2.1, z: s.z + Math.sin(a + 1.5) * 0.7 }, col, { width: 0.022, n: 6 }); }
    }
    if (s.block) { k.s = (k.s ?? 0) - dt; if (k.s <= 0) { k.s = 0.22; fx.s.add('dome', { color: '#4ff0da', core: '#c8fff6', hot: 0.6, life: 0.34 }, (q) => { const w = this.who(id); q.position.set(w.x, w.y + 1.05, w.z); q.rotation.set(Math.PI / 2, w.face, 0, 'YXZ'); q.scale.setScalar(1.12); }); } }
    if (s.ground && v > 6 && !act) { k.r = (k.r ?? 0) - dt; if (k.r <= 0) { k.r = 0.16; fx.dust(s, 1.6, 0.8); } }
  }
  /** The town itself: fountain, jump pads, drifting lights. */
  ambient(dt, at) {
    const { fx } = this, c = this.cam.cam.position;
    if (Math.hypot(c.x, c.z) < 32) { fx.spray({ x: 0, y: 3.05, z: 0 }, { n: dt * 120, color: ['#8ffcf0', '#4ff0da', '#dffffb'], speed: [1.2, 2.6], size: [0.03, 0.07], life: [0.7, 1.05], up: 3.2, tile: T.drop, hot: 1.5, a: 0.8, add: 0.6, grav: 12, stretch: 0.025 }); }
    for (const p of MAP.pads) if (Math.hypot(p.x - c.x, p.z - c.z) < 30) fx.spray({ x: p.x, y: p.y + 0.2, z: p.z }, { n: dt * 20, color: ['#4ff0da', '#c8fff6'], speed: [0, 0.3], size: [0.02, 0.05], life: [0.5, 1.1], spread: 1.5, up: 3.4, hot: 3, tile: T.streak, stretch: 0.05 });
    fx.spray({ x: at.x, y: 2.5, z: at.z }, { n: dt * 9, color: ['#ffcf83', '#ffb547', '#8fb6ff'], speed: [0.1, 0.5], size: [0.012, 0.03], life: [3, 6], spread: 24, up: 0.15, hot: 3, a: 0.8, grav: -0.02 });
  }
  pad(p) { this.fx.wall(p, 1, 1.3, 3.6, '#4ff0da', { life: 0.5, spin: 3 }); this.fx.wave(p, 2.4, '#4ff0da'); this.fx.rush(chest(p), UP, '#c8fff6', 16, { speed: 14, r: 0.7 }); }
  jump2(p) { const c = LOOK[p.char]?.[0] ?? '#e8edf7'; this.fx.wave(p, 1.5, c, { life: 0.35, y: 0 }); this.fx.smoke(p, '#dfe6f5', 6, { a: 0.25, size: 0.3, life: 0.4, up: -1 }); this.fx.rush(p, { x: 0, y: -1, z: 0 }, c, 6, { r: 0.4, speed: 7 }); }
  land(p, speed) { this.fx.dust(p, Math.min(16, speed), 3 + speed * 0.12); if (speed > 13) { this.fx.wave(p, 1.8, '#c9d2ea', { life: 0.3, hot: 1 }); this.fx.chunks(p, 5, { speed: 3, up: 3, size: 0.07 }); this.cam.shake(0.06); } }
  /** Draw one of everything out of sight, so nothing stutters the first time it is used. */
  warm() { const p = { x: 0, y: -30, z: 0, face: 0, char: 'nick' }, { fx } = this; fx.slash(p, 0, 1, '#fff'); fx.wave(p, 1, '#fff'); fx.dome(p, 1, '#fff'); fx.wall(p, 1, 1, 1, '#fff'); fx.beam(p, 1, 1, '#fff'); fx.cone(p, 0, 1, 1, '#fff'); fx.crack(p, 1, '#fff'); fx.burn(p, { ...p, x: 1 }, 1, '#fff'); fx.portal(p, 0, 1, 1, '#fff'); fx.chunks(p, 2); fx.trails.add('w', p, { ...p, y: -29 }, '#fff'); fx.trails.add('w', { ...p, x: 1 }, { ...p, x: 1, y: -29 }, '#fff'); fx.sparks(p, '#fff', 3); }
}
