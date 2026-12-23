import {
  DT, SNAPSHOT_HZ, MAX_PLAYERS, KOS_TO_WIN, RESPAWN_TIME, RESULTS_TIME, PUBLIC_FILL, MAX_REWIND,
} from '../shared/constants.js';
import { CHARACTERS, CHARACTER_IDS } from '../shared/characters.js';
import { createPlayer, resetPlayer, stepPlayer, NET_FIELDS } from '../shared/movement.js';
import { MAP, SPAWNS } from '../shared/map.js';
import { FLAG, r2, r3, cleanName } from '../shared/protocol.js';
import { History } from './history.js';
import { strike, resolveHits, behind, scare } from './combat.js';
import { spawnProjectile, stepProjectiles } from './projectiles.js';
import { BotBrain } from './bots.js';

const MAX_QUEUE = 24;       // most commands allowed to wait (0.4 s)
const BURST = 15;           // most steps one player can run at once
const STARVE = 0.25;        // after this long with no input, the body carries on without it
let nextId = 1;
const isFighter = (c) => typeof c === 'string' && Object.hasOwn(CHARACTERS, c);

/** One match. Time only moves through tick(), so tests and the balance tool can run it at any speed. */
export class Room {
  constructor({ code = 'TEST', mode = 'private', map = MAP, spawns = SPAWNS, rnd = Math.random, respawnTime = RESPAWN_TIME } = {}) {
    Object.assign(this, { code, mode, map, spawns, rnd, respawnTime });
    this.players = new Map(); this.projectiles = []; this.pending = []; this.events = [];
    this.time = 0; this.snapAt = 0; this.phase = 'fight'; this.phaseEnds = 0; this.winner = 0;
    this.wantBots = 0; this.rosterDirty = false;
  }
  get humans() { let n = 0; for (const e of this.players.values()) if (!e.brain) n++; return n; }
  get full() { return this.humans >= MAX_PLAYERS; }

  add({ name, char, send = null, brain = null }) {
    if (!brain && this.players.size >= MAX_PLAYERS) this.dropBot();
    if (this.players.size >= MAX_PLAYERS) return null;
    const id = nextId++;
    char = isFighter(char) ? char : 'isaac';
    const e = {
      id, name: cleanName(name), char, nextChar: null, send, brain,
      p: createPlayer(id, char), queue: [], lastSeq: 0, tokens: BURST, idle: 0, viewTime: 0,
      history: new History(), actSeq: 0, struck: new Set(), kos: 0, deaths: 0, lastHit: null, respawnAt: 0,
    };
    e.emit = (p, type, data) => this.onStep(e, type, data);
    this.players.set(id, e);
    this.spawn(e);
    this.rosterDirty = true;
    if (!brain) this.balanceBots();
    return e;
  }
  remove(id) {
    if (!this.players.delete(id)) return;
    this.projectiles = this.projectiles.filter((o) => o.a.id !== id);
    this.pending = this.pending.filter((h) => h.a.id !== id && h.e.id !== id);
    this.rosterDirty = true;
    this.balanceBots();
  }

  // --- bots
  setBots(n) { this.wantBots = Math.max(0, Math.min(MAX_PLAYERS - 1, n | 0)); this.balanceBots(); }
  balanceBots() {
    const humans = this.humans, bots = this.players.size - humans;
    const want = Math.max(0, Math.min(MAX_PLAYERS - humans, this.mode === 'public' ? (humans ? PUBLIC_FILL - humans : 0) : this.wantBots));
    for (let i = bots; i > want; i--) this.dropBot();
    for (let i = bots; i < want; i++) this.addBot();
  }
  dropBot() {
    const b = [...this.players.values()].reverse().find((e) => e.brain);
    if (b) { this.players.delete(b.id); this.projectiles = this.projectiles.filter((o) => o.a !== b); this.pending = this.pending.filter((h) => h.a !== b && h.e !== b); this.rosterDirty = true; }
  }
  addBot() {
    const taken = new Set([...this.players.values()].map((e) => e.char));
    const free = CHARACTER_IDS.filter((c) => !taken.has(c)), pool = free.length ? free : CHARACTER_IDS;
    const char = pool[Math.floor(this.rnd() * pool.length)];
    this.add({ name: 'Bot ' + CHARACTERS[char].name, char, brain: new BotBrain(0.45 + this.rnd() * 0.3, this.rnd) });
  }

  // --- input
  command(id, cmds) {
    const e = this.players.get(id);
    if (!e) return;
    for (const c of cmds) if (c && c.seq > e.lastSeq && c.seq > (e.queue.at(-1)?.seq ?? 0)) e.queue.push(c);
    while (e.queue.length > MAX_QUEUE) e.queue.shift();
  }
  setChar(id, char) {
    const e = this.players.get(id);
    if (e && isFighter(char)) e.nextChar = char === e.char ? null : char;
  }

  spawn(e) {
    if (e.nextChar) { e.char = e.p.char = e.nextChar; e.nextChar = null; e.p.ult = 0; this.rosterDirty = true; }
    let best = this.spawns[0], bs = -1;
    for (const s of this.spawns) {
      let near = 60;
      for (const o of this.players.values()) if (o !== e && !o.p.dead) near = Math.min(near, Math.hypot(o.p.x - s[0], o.p.z - s[2]));
      const score = Math.min(near, 18) + this.rnd() * 4;
      if (score > bs) { bs = score; best = s; }
    }
    const yaw = Math.atan2(-best[0], -best[2]);
    resetPlayer(e.p, best[0], best[1], best[2], yaw);
    e.p.inv = 1.5; e.lastHit = null; e.struck.clear();
    e.history = new History(); e.history.push(this.time, e.p);
    e.send?.({ t: 'look', yaw });
    this.event('spawn', { id: e.id });
  }

  // --- simulation
  onStep(e, type, data) {
    const vt = e.viewTime;
    if (type === 'act') { e.actSeq++; e.struck.clear(); return; }
    if (this.phase !== 'fight') return;
    if (type === 'strike') strike(this, e, data, vt);
    else if (type === 'proj') spawnProjectile(this, e, data);
    else if (type === 'behind') behind(this, e, data, vt);
    else if (type === 'scare') scare(this, e, data, vt);
  }
  step(e, cmd) {
    e.viewTime = Math.max(this.time - MAX_REWIND, Math.min(this.time, cmd.viewTime));
    const others = [];
    for (const o of this.players.values()) if (o !== e && !o.p.dead) others.push(o.history.at(e.viewTime) ?? o.p);
    if (this.phase !== 'fight') cmd = { ...cmd, mx: 0, mz: 0, buttons: 0 };
    stepPlayer(e.p, cmd, { map: this.map, others }, e.emit);
  }
  tick(dt) {
    this.time += dt;
    for (const e of this.players.values()) {
      e.tokens = Math.min(BURST, e.tokens + dt * 62);
      if (e.brain) {
        const others = [];
        for (const o of this.players.values()) if (o !== e) others.push(o.p);
        e.botT = (e.botT ?? 0) + dt;
        while (e.botT >= DT - 1e-9) { e.botT -= DT; this.step(e, e.brain.next(e.p, others, this.time)); }
        continue;
      }
      if (e.queue.length) e.idle = 0; else e.idle += dt;
      while (e.queue.length && e.tokens >= 1) { const c = e.queue.shift(); e.tokens--; e.lastSeq = c.seq; this.step(e, c); }
      if (e.idle > STARVE) {
        e.starve = (e.starve ?? 0) + dt; e.tokens = Math.min(e.tokens, 2);
        while (e.starve >= DT) { e.starve -= DT; this.step(e, { seq: 0, mx: 0, mz: 0, yaw: e.p.yaw, pitch: 0, buttons: 0, viewTime: this.time }); }
      } else e.starve = 0;
    }
    stepProjectiles(this, dt);
    resolveHits(this);
    for (const e of this.players.values()) {
      if (e.p.dead && this.time >= e.respawnAt && this.phase === 'fight') this.spawn(e);
      e.history.push(this.time, e.p);
    }
    if (this.phase === 'fight') {
      const w = [...this.players.values()].filter((e) => e.kos >= KOS_TO_WIN).sort((a, b) => b.kos - a.kos || a.deaths - b.deaths)[0];
      if (w) { this.phase = 'over'; this.winner = w.id; this.phaseEnds = this.time + RESULTS_TIME; this.projectiles = []; this.pending = []; this.rosterDirty = true; }
    } else if (this.time >= this.phaseEnds) {
      this.phase = 'fight'; this.winner = 0;
      for (const e of this.players.values()) { e.kos = e.deaths = 0; e.p.ult = 0; this.spawn(e); }
      this.rosterDirty = true;
    }
    this.flush();
  }

  // --- output
  event(type, data) { this.events.push({ e: type, ...data }); }
  roster() {
    return { t: 'roster', phase: this.phase, winner: this.winner, ends: r3(this.phaseEnds), bots: this.wantBots,
      p: [...this.players.values()].map((e) => ({ id: e.id, name: e.name, char: e.char, bot: e.brain ? 1 : 0, kos: e.kos, deaths: e.deaths })) };
  }
  broadcast(obj) { const s = JSON.stringify(obj); for (const e of this.players.values()) e.send?.(s); }
  flush() {
    if (this.rosterDirty) { this.rosterDirty = false; this.broadcast(this.roster()); }
    if (this.events.length) { this.broadcast({ t: 'e', l: this.events }); this.events = []; }
    if (this.time < this.snapAt) return;
    this.snapAt = Math.max(this.snapAt + 1 / SNAPSHOT_HZ, this.time);
    const list = [];
    for (const { id, p } of this.players.values()) {
      const f = (p.grounded && FLAG.GROUND) | (p.block && FLAG.BLOCK) | (p.dead && FLAG.DEAD) | (p.inv > 0 && FLAG.INV) | (p.invis > 0 && FLAG.INVIS) | (p.slow > 0 && FLAG.SLOW) | (p.dashT > 0 && FLAG.DASH);
      list.push([id, r3(p.x), r3(p.y), r3(p.z), r3(p.face), p.act ?? 0, r2(p.actT), Math.ceil(p.hp), f, p.stun > 0 ? p.stunKind : 0, Math.floor(p.ult), p.tp]);
    }
    const balls = this.projectiles.map((o) => [o.id, o.kind, r2(o.x), r2(o.y), r2(o.z)]);
    const head = `{"t":"s","T":${r3(this.time)},"p":${JSON.stringify(list)},"q":${JSON.stringify(balls)},`;
    for (const e of this.players.values()) {
      if (e.send) e.send(head + `"ack":${e.lastSeq},"me":${JSON.stringify(NET_FIELDS.map((k) => (typeof e.p[k] === 'number' ? Math.round(e.p[k] * 1e6) / 1e6 : e.p[k])))}}`, true);
    }
  }
}
