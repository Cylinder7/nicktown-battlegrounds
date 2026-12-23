import { BTN } from '../shared/constants.js';
import { MOVES } from '../shared/moves.js';
import { angleDiff } from '../shared/movement.js';

/** When each special is worth using: [min distance, max distance]. */
const USE = {
  isaac1: [1, 6.5], isaac2: [3.5, 12], luke1: [0, 4], luke2: [2, 8.5], abe1: [4, 18], abe2: [2, 6.5], nick1: [4, 15], nick2: [2.5, 5.5],
  valentino2: [0, 4.4], elliot1: [0, 5], elliot2: [0, 2.6], dele1: [7, 40], dele2: [0, 4.8],
};

/** A practice opponent. `skill` 0..1 sets how fast and how carefully it reacts. */
export class BotBrain {
  constructor(skill = 0.55, rnd = Math.random) {
    this.skill = skill; this.rnd = rnd; this.seq = 0; this.think = 0; this.side = 1; this.stuck = 0; this.detour = 0;
    this.buttons = 0; this.target = null; this.hold = 0; this.block = 0; this.aimErr = 0;
  }
  next(me, others, now) {
    const c = { seq: ++this.seq, mx: 0, mz: 0, yaw: me.yaw, pitch: 0, buttons: 0, viewTime: now };
    if (me.dead) return c;
    let best = null, bd = 1e9;
    for (const o of others) {
      if (o.dead || (o.invis > 0 && o.id !== this.target)) continue;
      const d = Math.hypot(o.x - me.x, o.z - me.z) + Math.abs(o.y - me.y) * 1.5 - (o.id === this.target ? 3 : 0);
      if (d < bd) { bd = d; best = o; }
    }
    if (!best) return c;
    this.target = best.id;
    const dx = best.x - me.x, dz = best.z - me.z, d = Math.hypot(dx, dz), up = best.y - me.y;
    const yaw = Math.atan2(dx, dz);
    c.yaw = yaw + this.aimErr; c.pitch = Math.max(-0.5, Math.min(0.5, Math.atan2(up, Math.max(d, 1))));

    if (--this.think <= 0) {
      this.think = Math.round(6 + (1 - this.skill) * 16 + this.rnd() * 6);
      this.decide(me, best, d, up, yaw);
    }
    // footwork
    let a = yaw;
    if (this.detour > 0) { this.detour--; a += this.side * 1.4; }
    else if (d < 1.7) a += this.side * 1.7;
    else if (d < 5) a += this.side * 0.35;
    const go = this.block > 0 && d < 3 ? 0.4 : 1;
    c.mx = Math.sin(a) * go; c.mz = Math.cos(a) * go;
    const moving = Math.hypot(me.vx, me.vz);
    if (moving < 1.2 && d > 2.2 && !me.act && me.stun <= 0) this.stuck++; else this.stuck = Math.max(0, this.stuck - 2);
    if (this.stuck > 12) { this.stuck = 0; this.detour = 25 + this.rnd() * 35; if (this.rnd() < 0.5) this.side *= -1; this.hold = 14; }
    if (this.hold > 0) { this.hold--; c.buttons |= BTN.JUMP; }
    if (this.block > 0) { this.block--; c.buttons |= BTN.BLOCK; }
    // fresh presses last a few steps, then release
    if (this.buttons) { c.buttons |= this.buttons; if (++this.press > 3) this.buttons = 0; }
    return c;
  }
  decide(me, t, d, up, yaw) {
    const R = this.rnd, s = this.skill, tap = (b) => { this.buttons |= b; this.press = 0; };
    this.aimErr = (R() - 0.5) * (1 - s) * 0.5;
    if (R() < 0.12) this.side *= -1;
    if (up > 1 && me.grounded && d < 9 && R() < 0.6) this.hold = 20;
    if (me.stun > 0) return;
    const threat = t.act && d < 4.5 && Math.abs(angleDiff(Math.atan2(me.x - t.x, me.z - t.z), t.actYaw)) < 1;
    if (threat && !me.act) {
      if (me.char === 'valentino' && me.cd1 <= 0 && d < 3 && R() < s) return tap(BTN.S1);
      if (t.act === 'ult' && me.dashCd <= 0 && R() < s) return tap(BTN.DASH);
      if (R() < s * 0.45) { this.block = 18 + R() * 20; return; }
      if (me.dashCd <= 0 && R() < s * 0.35) return tap(BTN.DASH);
    }
    if (me.ult >= 100 && d < 4.8 && Math.abs(up) < 2 && R() < 0.6) return tap(BTN.ULT);
    for (const [n, b] of [[1, BTN.S1], [2, BTN.S2]]) {
      const id = me.char + n, u = USE[id];
      if (u && me['cd' + n] <= 0 && d >= u[0] && d <= u[1] && Math.abs(up) < 2.5 && MOVES[id] && R() < 0.35 + s * 0.3) return tap(b);
    }
    if (d < 2.6 && Math.abs(up) < 2 && t.inv <= 0 && R() < 0.55 + s * 0.45) return tap(BTN.ATTACK);
    if (d > 6 && me.dashCd <= 0 && R() < 0.2 * s) return tap(BTN.DASH);
  }
}
