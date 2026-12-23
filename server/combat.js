import { GUARD, ULT_MAX, KO_CREDIT_TIME } from '../shared/constants.js';
import { CHARACTERS } from '../shared/characters.js';
import { MOVES } from '../shared/moves.js';
import { angleDiff, startMove, freeAt, blinkTo } from '../shared/movement.js';
import { r2 } from '../shared/protocol.js';

const RAD = Math.PI / 180;
const MAX_STUN_CHAIN = 2.6;

/** People within range and arc of `a`, seen at `viewTime`, closest first. */
export function targetsInArc(room, a, viewTime, range, arc, tall = 2.2) {
  const out = [];
  for (const e of room.players.values()) {
    if (e === a || e.p.dead) continue;
    const q = e.history.at(viewTime) ?? e.p;
    const dx = q.x - a.p.x, dz = q.z - a.p.z, d = Math.hypot(dx, dz);
    if (d > range || Math.abs(q.y - a.p.y) > tall) continue;
    const off = Math.abs(angleDiff(Math.atan2(dx, dz), a.p.actYaw));
    if (arc < 360 && d > 0.6 && off > (arc / 2) * RAD) continue;
    out.push({ e, d, off });
  }
  return out.sort((m, n) => m.d - n.d);
}

export function strike(room, a, i, viewTime) {
  const id = a.p.act, move = MOVES[id], h = move.hits[i], C = CHARACTERS[a.p.char];
  if (h.slam) room.event('slam', { id: a.id });
  const range = h.range + (C.reach ?? 0);
  const once = h.t1 ? `${a.actSeq}` : `${a.actSeq}:${i}`;
  for (const { e } of targetsInArc(room, a, viewTime, range, h.arc, h.range > 4 ? 2.6 : 2.2)) {
    room.pending.push({ a, e, h, once, move, sx: a.p.x, sz: a.p.z });
  }
}

/** All hits of a tick land together, so two people can KO each other. */
export function resolveHits(room) {
  const list = room.pending;
  room.pending = [];
  const alive = list.filter(({ e, h }) => !e.p.dead && (h.scare ? e.p.inv <= 0 : true));
  for (const hit of alive) applyHit(room, hit);
  for (const e of room.players.values()) if (!e.p.dead && e.p.hp <= 0) knockOut(room, e);
}

function applyHit(room, { a, e, h, once, move, sx, sz }) {
  const p = e.p;
  if (p.inv > 0) return;
  if (once) { if (a.struck.has(once + '>' + e.id)) return; a.struck.add(once + '>' + e.id); }
  const C = CHARACTERS[a.p.char];
  const toSrc = Math.atan2(sx - p.x, sz - p.z);

  const counter = p.act && MOVES[p.act].counter;
  if (counter && !h.scare && !move?.pierce && Math.abs(angleDiff(toSrc, p.face)) < 100 * RAD && p.actT >= counter.t0 && p.actT <= counter.t1) {
    p.yaw = toSrc; startMove(p, 'valentino1b'); e.actSeq++;
    room.event('counter', { id: e.id });
    return;
  }
  let dmg = h.dmg * (C.power ?? 1) * (move?.kick ? C.kickPower ?? 1 : 1);
  if (p.block && !h.scare && Math.abs(angleDiff(toSrc, p.yaw)) < 100 * RAD) {
    p.guard -= dmg; p.guardWait = GUARD.regenDelay; dmg *= 1 - GUARD.reduce;
    p.hp -= dmg; credit(room, a, e, dmg);
    if (p.guard <= 0) { p.guard = 0; p.block = false; p.stun = GUARD.breakStun; p.stunKind = 'stun'; room.event('guardbreak', { id: e.id, by: a.id }); }
    else room.event('blocked', { id: e.id, by: a.id });
    return;
  }
  p.hp -= dmg; credit(room, a, e, dmg);
  const armored = p.act && MOVES[p.act].armor;
  if (!armored) {
    p.act = null; p.actT = 0; p.combo = 0; p.dashT = 0; p.block = false;
    p.stunSum += Math.max(0, h.stun - p.stun);
    if (p.stunSum > MAX_STUN_CHAIN) { p.stun = 0; p.stunKind = ''; p.stunSum = 0; p.inv = 0.8; }
    else if (h.stun >= p.stun || h.kind === 'down') { p.stun = h.stun; p.stunKind = h.kind ?? 'hit'; }
    if (h.kb) {
      let dx = p.x - sx, dz = p.z - sz; const d = Math.hypot(dx, dz);
      if (d < 0.2) { dx = Math.sin(a.p.actYaw); dz = Math.cos(a.p.actYaw); } else { dx /= d; dz /= d; }
      const k = h.kb * (C2(p).kbTaken ?? 1);
      p.vx = dx * k; p.vz = dz * k;
      if (h.up) { p.vy = h.up * (C2(p).kbTaken ? 0.7 : 1); p.grounded = false; p.coyote = 0; p.rising = false; }
    }
  }
  if (h.slow) p.slow = Math.max(p.slow, h.slow);
  p.invis = 0;
  room.event('hit', { id: e.id, by: a.id, d: r2(dmg), k: h.kind ?? 'hit', big: h.dmg >= 8 ? 1 : 0 });
}
const C2 = (p) => CHARACTERS[p.char];

function credit(room, a, e, dmg) {
  const C = CHARACTERS[a.p.char];
  e.lastHit = { by: a.id, t: room.time };
  a.p.ult = Math.min(ULT_MAX, a.p.ult + dmg);
  e.p.ult = Math.min(ULT_MAX, e.p.ult + dmg * 0.5);
  if (C.lifesteal && a.p.hp > 0) a.p.hp = Math.min(C.hp, a.p.hp + dmg * C.lifesteal);
}

function knockOut(room, e) {
  const p = e.p, L = e.lastHit;
  p.hp = 0; p.dead = true; p.act = null; p.stun = 0; p.block = false; p.dashT = 0;
  e.deaths++; e.respawnAt = room.time + room.respawnTime;
  const by = L && room.time - L.t <= KO_CREDIT_TIME ? room.players.get(L.by) : null;
  if (by && by !== e) by.kos++;
  e.lastHit = null;
  room.event('ko', { id: e.id, by: by?.id ?? 0 });
  room.rosterDirty = true;
}

/** Isaac: appear behind whoever he is aiming at. */
export function behind(room, a, { range }, viewTime) {
  const p = a.p;
  const t = targetsInArc(room, a, viewTime, range, 80, 6).sort((m, n) => m.off * 6 + m.d * 0.2 - (n.off * 6 + n.d * 0.2))[0];
  room.event('poof', { id: a.id, x: r2(p.x), y: r2(p.y), z: r2(p.z) });
  if (t) {
    const q = t.e.p;
    for (const turn of [Math.PI, Math.PI * 0.75, -Math.PI * 0.75, Math.PI / 2, -Math.PI / 2, 0]) {
      const x = q.x + Math.sin(q.face + turn) * 1.3, z = q.z + Math.cos(q.face + turn) * 1.3;
      if (freeAt(room.map, x, q.y + 0.01, z)) {
        p.x = x; p.y = q.y + 0.01; p.z = z; p.vx = p.vy = p.vz = 0; p.tp++;
        p.actYaw = p.face = Math.atan2(q.x - x, q.z - z);
        a.send?.({ t: 'look', yaw: p.actYaw });
        return;
      }
    }
  }
  blinkTo(p, room.map, Math.sin(p.actYaw), Math.cos(p.actYaw), 5);
}

/** The ultimate: jump in the face of the closest person in front. */
export function scare(room, a, s, viewTime) {
  const t = targetsInArc(room, a, viewTime, s.range, s.arc, 3).find(({ e }) => e.p.inv <= 0);
  if (!t) return;
  const q = t.e.p, p = a.p;
  let dx = p.x - q.x, dz = p.z - q.z; const d = Math.hypot(dx, dz) || 1;
  const x = q.x + (dx / d) * 1.5, z = q.z + (dz / d) * 1.5;
  if (freeAt(room.map, x, q.y + 0.01, z)) { p.x = x; p.y = q.y + 0.01; p.z = z; p.tp++; }
  p.vx = p.vy = p.vz = 0;
  p.actYaw = p.face = Math.atan2(q.x - p.x, q.z - p.z);
  room.event('scare', { id: t.e.id, by: a.id });
  room.pending.push({ a, e: t.e, h: { dmg: s.dmg, stun: s.stun, kind: 'scare', kb: 0, scare: true }, sx: p.x, sz: p.z });
}
