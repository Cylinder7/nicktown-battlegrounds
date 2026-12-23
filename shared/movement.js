import { DT, BTN, BODY, MOVE, GUARD, ULT_MAX } from './constants.js';
import { CHARACTERS } from './characters.js';
import { MOVES } from './moves.js';

const { r: R, h: H, step: STEP } = BODY;
const EPS = 1e-6;
const noop = () => {};

export function createPlayer(id, char) {
  const p = { id, char };
  resetPlayer(p, 0, 0, 0, 0);
  p.ult = 0;
  return p;
}

/** Fresh body at a spot. Keeps the ultimate charge. */
export function resetPlayer(p, x, y, z, yaw) {
  Object.assign(p, {
    x, y, z, vx: 0, vy: 0, vz: 0, face: yaw, yaw, pitch: 0,
    grounded: true, coyote: 0, jumpBuf: 0, airJump: true, rising: false,
    dashT: 0, dashCd: 0, dashX: 0, dashZ: 0, dashBuf: 0,
    act: null, actT: 0, actYaw: 0, actPitch: 0, slammed: 0,
    combo: 0, comboT: 0, atkBuf: 0, spBuf: 0, spBtn: 0,
    cd1: 0, cd2: 0, hp: CHARACTERS[p.char].hp, guard: GUARD.max, guardWait: 0,
    block: false, stun: 0, stunKind: '', stunSum: 0, freeT: 0, inv: 0, slow: 0, invis: 0,
    dead: false, prev: 0, tp: (p.tp ?? 0) + 1,
  });
  return p;
}

/** Fields sent to the player who owns this body, enough to resume the simulation exactly. */
export const NET_FIELDS = Object.keys(createPlayer(0, 'luke')).filter((k) => k !== 'id');

const down = (v, dt) => (v > dt ? v - dt : 0);
export function angleDiff(a, b) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function overlaps(b, x, y, z) {
  return x + R > b.x0 + EPS && x - R < b.x1 - EPS && y + H > b.y0 + EPS && y < b.y1 - EPS && z + R > b.z0 + EPS && z - R < b.z1 - EPS;
}
export function freeAt(map, x, y, z) {
  for (const b of map.boxes) if (overlaps(b, x, y, z)) return false;
  return true;
}

/** Slide up to `dist` along (dx, dz), stopping before anything solid. */
export function blinkTo(p, map, dx, dz, dist) {
  const n = Math.ceil(dist / 0.25), s = dist / n;
  for (let i = 0; i < n; i++) {
    const x = p.x + dx * s, z = p.z + dz * s;
    let y = p.y;
    if (!freeAt(map, x, y, z)) {
      y += STEP;
      if (!freeAt(map, x, y, z)) break;
    }
    p.x = x; p.z = z; p.y = y;
  }
  p.tp++;
}

export function startMove(p, id, emit = noop) {
  const m = MOVES[id];
  p.act = id; p.actT = 0; p.actYaw = p.yaw; p.actPitch = p.pitch; p.slammed = 0; p.block = false; p.invis = 0;
  if (m.invuln) p.inv = Math.max(p.inv, m.invuln);
  emit(p, 'act', id);
}

/** Advance one player by one 1/60 s command. Runs identically in the browser and on the server.
 *  world: { map, others?: [{x,y,z}] }, emit(p, type, data) reports things that happened. */
export function stepPlayer(p, cmd, world, emit = noop) {
  const dt = DT, C = CHARACTERS[p.char], map = world.map;
  if (p.dead) { p.prev = cmd.buttons; return; }

  // --- timers
  p.dashCd = down(p.dashCd, dt); p.cd1 = down(p.cd1, dt); p.cd2 = down(p.cd2, dt);
  p.inv = down(p.inv, dt); p.slow = down(p.slow, dt); p.invis = down(p.invis, dt);
  p.coyote = down(p.coyote, dt); p.jumpBuf = down(p.jumpBuf, dt); p.atkBuf = down(p.atkBuf, dt);
  p.spBuf = down(p.spBuf, dt); p.dashBuf = down(p.dashBuf, dt); p.comboT = down(p.comboT, dt);
  if (p.comboT === 0 && !p.act) p.combo = 0;
  if (p.stun > 0) {
    p.stun = down(p.stun, dt); p.freeT = 0;
    if (p.stun === 0) { if (p.stunKind === 'down') p.inv = Math.max(p.inv, 0.5); p.stunKind = ''; }
  } else { p.freeT += dt; if (p.freeT > 0.7) p.stunSum = 0; }
  if (p.guardWait > 0) p.guardWait = down(p.guardWait, dt);
  else p.guard = Math.min(GUARD.max, p.guard + GUARD.regen * dt);
  if (C.regen) p.hp = Math.min(C.hp, p.hp + C.regen * dt);

  // --- input
  const btn = cmd.buttons, hit = btn & ~p.prev;
  p.prev = btn; p.yaw = cmd.yaw; p.pitch = cmd.pitch;
  let mx = cmd.mx, mz = cmd.mz;
  const ml = Math.hypot(mx, mz);
  if (ml > 1) { mx /= ml; mz /= ml; }
  if (hit & BTN.JUMP) p.jumpBuf = MOVE.jumpBuffer;
  if (btn & BTN.ATTACK) p.atkBuf = 0.15;
  if (hit & BTN.DASH) p.dashBuf = 0.15;
  for (const b of [BTN.S1, BTN.S2, BTN.ULT]) if (hit & b) { p.spBuf = 0.2; p.spBtn = b; }

  const stunned = p.stun > 0;
  let m = p.act ? MOVES[p.act] : null;
  p.block = !stunned && !m && p.dashT <= 0 && !!(btn & BTN.BLOCK) && p.guard > 0;

  // --- start things
  const lastHit = m && m.hits?.length ? (m.hits[m.hits.length - 1].t1 ?? m.hits[m.hits.length - 1].t ?? 9) : 0;
  const canDash = !m || (!m.armor && !m.slam && !m.counter && p.actT > Math.max(lastHit, m.proj?.t ?? 0));
  if (p.dashBuf > 0 && !stunned && p.dashT <= 0 && p.dashCd <= 0 && canDash) {
    const has = ml > 0.1;
    p.dashX = has ? mx / Math.hypot(mx, mz) : Math.sin(p.yaw);
    p.dashZ = has ? mz / Math.hypot(mx, mz) : Math.cos(p.yaw);
    p.dashT = MOVE.dashTime; p.dashCd = C.dashCooldown ?? MOVE.dashCooldown; p.dashBuf = 0;
    p.inv = Math.max(p.inv, MOVE.dashInvuln); p.act = null; m = null; p.block = false;
    if (C.invisAfterDash) p.invis = MOVE.dashTime + C.invisAfterDash;
    emit(p, 'dash');
  }
  if (!stunned && p.dashT <= 0) {
    if (p.spBuf > 0 && (!m || (m.chain && p.actT > lastHit))) {
      const b = p.spBtn;
      if (b === BTN.S1 && p.cd1 <= 0) { startMove(p, p.char + '1', emit); p.cd1 = MOVES[p.act].cd; p.spBuf = 0; }
      else if (b === BTN.S2 && p.cd2 <= 0) { startMove(p, p.char + '2', emit); p.cd2 = MOVES[p.act].cd; p.spBuf = 0; }
      else if (b === BTN.ULT && p.ult >= ULT_MAX) { startMove(p, 'ult', emit); p.ult = 0; p.spBuf = 0; }
      if (p.spBuf === 0) { p.combo = 0; p.comboT = 0; }
    }
    m = p.act ? MOVES[p.act] : null;
    if (p.atkBuf > 0 && !p.block && (!m || (m.chain && p.actT >= m.chain))) {
      p.combo = p.combo >= 4 ? 1 : p.combo + 1; p.atkBuf = 0;
      startMove(p, 'p' + p.combo, emit);
    }
    m = p.act ? MOVES[p.act] : null;
    if (m?.slam && p.actT === 0) { p.vy = m.slam.rise; p.grounded = false; p.coyote = 0; p.rising = false; }
  }

  // --- horizontal speed
  const wasGrounded = p.grounded;
  let gravity = true;
  if (p.dashT > 0) {
    p.vx = p.dashX * MOVE.dashSpeed; p.vz = p.dashZ * MOVE.dashSpeed; p.vy = 0; gravity = false;
  } else {
    let top = C.speed * (p.block ? MOVE.blockScale : 1) * (p.slow > 0 ? MOVE.slowScale : 1) * (m ? m.scale ?? 1 : 1);
    if (stunned) top = 0;
    const lunge = m?.lunge;
    if (lunge && p.actT >= lunge.t0 - EPS && p.actT < lunge.t1 - EPS && !p.slammed) {
      p.vx = Math.sin(p.actYaw) * lunge.speed; p.vz = Math.cos(p.actYaw) * lunge.speed;
    } else {
      const wx = mx * top, wz = mz * top, sp = Math.hypot(p.vx, p.vz), wants = top > 0 && ml > 0.05;
      let rate;
      if (stunned) rate = p.grounded ? MOVE.stunDrag * 1.6 : MOVE.stunDrag * 0.25;
      else if (sp > top + 0.3 && wants && p.vx * wx + p.vz * wz > 0) rate = p.grounded ? MOVE.overspeedDrag : MOVE.airStop;
      else if (p.grounded) rate = wants ? MOVE.groundAccel : MOVE.groundStop;
      else rate = wants ? MOVE.airAccel : MOVE.airStop;
      const dx = wx - p.vx, dz = wz - p.vz, d = Math.hypot(dx, dz), k = rate * dt;
      if (d <= k) { p.vx = wx; p.vz = wz; } else { p.vx += (dx / d) * k; p.vz += (dz / d) * k; }
    }
  }

  // --- jump
  if (p.jumpBuf > 0 && !stunned && !(m && !m.upper && p.act !== 'dele1')) {
    if (p.grounded || p.coyote > 0) {
      p.vy = MOVE.jumpV; p.grounded = false; p.coyote = 0; p.jumpBuf = 0; p.rising = true; p.dashT = 0; gravity = true; emit(p, 'jump');
    } else if (p.airJump) {
      p.vy = MOVE.doubleJumpV; p.airJump = false; p.jumpBuf = 0; p.rising = true; p.dashT = 0; gravity = true; emit(p, 'jump2');
    }
  }
  if (m?.slam && !p.slammed && p.actT >= m.slam.fallAt) p.vy = m.slam.fall;

  // --- vertical
  let dy = 0;
  if (gravity) {
    const g = p.vy > 0 ? (p.rising && !(btn & BTN.JUMP) ? MOVE.gravCut : MOVE.gravUp) : MOVE.gravDown;
    dy = p.vy * dt - 0.5 * g * dt * dt;
    p.vy = Math.max(-MOVE.maxFall, p.vy - g * dt);
    if (p.vy <= 0) p.rising = false;
  }

  // --- soft push so bodies don't stand inside each other
  let px = 0, pz = 0;
  if (world.others && p.dashT <= 0 && !m?.ghost) {
    for (const o of world.others) {
      const ox = p.x - o.x, oz = p.z - o.z, d = Math.hypot(ox, oz);
      if (d < 0.8 && d > 1e-3 && Math.abs(p.y - o.y) < 1.6) { const f = Math.min(3, (0.8 - d) * 9) / d; px += ox * f; pz += oz * f; }
    }
  }

  // --- move and collide
  const near = [];
  for (const b of map.boxes) {
    if (p.x + 1.4 > b.x0 && p.x - 1.4 < b.x1 && p.z + 1.4 > b.z0 && p.z - 1.4 < b.z1 && p.y + H + 1.2 > b.y0 && p.y - 1.2 < b.y1) near.push(b);
  }
  const blocked = (x, y, z) => near.find((b) => overlaps(b, x, y, z));
  const slide = (axis, d) => {
    if (!d) return;
    const lo = axis + '0', hi = axis + '1', v = 'v' + axis;
    p[axis] += d;
    for (let i = 0; i < 4; i++) {
      const b = blocked(p.x, p.y, p.z);
      if (!b) return;
      if (wasGrounded && p.vy <= 0 && b.y1 - p.y <= STEP && !blocked(p.x, b.y1, p.z)) { p.y = b.y1; continue; }
      p[axis] = d > 0 ? b[lo] - R : b[hi] + R;
      p[v] = 0;
    }
  };
  slide('x', (p.vx + px) * dt);
  slide('z', (p.vz + pz) * dt);

  const fallV = p.vy;
  p.y += dy;
  p.grounded = false;
  let floor = null;
  const b = blocked(p.x, p.y, p.z);
  if (b) {
    if (dy <= 0) { p.y = b.y1; floor = b; } else { p.y = b.y0 - H; p.vy = Math.min(0, p.vy); }
  } else if (p.vy <= 0) {
    // stand exactly on things, and stay glued walking down curbs and stairs
    const reach = wasGrounded && p.dashT <= 0 ? STEP : 0.02;
    let top = -Infinity;
    for (const n of near) {
      if (p.x + R > n.x0 + EPS && p.x - R < n.x1 - EPS && p.z + R > n.z0 + EPS && p.z - R < n.z1 - EPS
        && n.y1 <= p.y + EPS && n.y1 >= p.y - reach && n.y1 > top) { top = n.y1; floor = n; }
    }
    if (floor) p.y = top;
  }
  if (floor) {
    p.grounded = true; p.vy = 0; p.airJump = true; p.coyote = MOVE.coyote;
    if (!wasGrounded) emit(p, 'land', -fallV);
    if (floor.bounce && !stunned) { p.vy = floor.bounce; p.grounded = false; p.coyote = 0; p.rising = false; emit(p, 'pad'); }
  } else if (p.vy > 0 || !wasGrounded) {
    if (p.vy > 0) p.coyote = 0;
  }
  if (p.grounded) {
    for (const d of map.pads) {
      if (Math.abs(p.y - d.y) < 0.3 && Math.hypot(p.x - d.x, p.z - d.z) < d.r) {
        p.vy = d.v; p.grounded = false; p.coyote = 0; p.rising = false; p.airJump = true; emit(p, 'pad');
      }
    }
  }
  if (p.y < -20) { p.x = 0; p.y = 3; p.z = 10; p.vy = 0; p.tp++; }

  if (p.dashT > 0) {
    p.dashT = p.dashT - dt < EPS ? 0 : p.dashT - dt;
    if (p.dashT === 0) { p.vx *= MOVE.dashCarry; p.vz *= MOVE.dashCarry; }
  }

  // --- run the current move
  if (m && !stunned) {
    const t0 = p.actT, t1 = (p.actT += dt), id = p.act;
    const crossed = (t) => t0 < t + EPS && t1 >= t + EPS;
    if (m.blink && crossed(m.blink.t)) {
      const has = ml > 0.1, k = has ? Math.hypot(mx, mz) : 1;
      emit(p, 'blinkFrom');
      blinkTo(p, map, has ? mx / k : Math.sin(p.actYaw), has ? mz / k : Math.cos(p.actYaw), m.blink.dist);
      emit(p, 'blink');
    }
    if (m.behind && crossed(m.behind.t)) emit(p, 'behind', m.behind);
    if (m.scare && crossed(m.scare.t)) emit(p, 'scare', m.scare);
    if (m.proj && crossed(m.proj.t)) emit(p, 'proj', m.proj.kind);
    if (m.slam && !p.slammed && p.grounded && t1 > 0.2) { p.slammed = 1; p.actT = m.dur - m.slam.recover; p.vx = p.vz = 0; emit(p, 'strike', 0); }
    for (let i = 0; i < (m.hits?.length ?? 0) && p.act === id; i++) {
      const h = m.hits[i];
      if (!h.slam && (h.t1 ? t1 >= h.t && t0 <= h.t1 : crossed(h.t))) emit(p, 'strike', i);
    }
    if (p.act === id && p.actT >= m.dur - EPS) {
      p.act = null; p.actT = 0;
      if (m.chain) p.comboT = 0.5; else p.combo = 0;
    }
  }

  // --- facing
  let want = p.face;
  if (p.act) want = p.actYaw;
  else if (p.block) want = p.yaw;
  else if (!stunned && ml > 0.1) want = Math.atan2(mx, mz);
  const turn = angleDiff(want, p.face), max = MOVE.turnRate * dt * (p.act || p.block ? 2 : 1);
  p.face = angleDiff(p.face + Math.max(-max, Math.min(max, turn)), 0);
}
