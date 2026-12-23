import { DT } from '../shared/constants.js';
import { createPlayer, stepPlayer, NET_FIELDS } from '../shared/movement.js';

/** Runs your own fighter instantly and quietly folds in the server's corrections. */
export class Prediction {
  constructor(id, char, map) {
    this.p = createPlayer(id, char); this.map = map; this.pending = []; this.others = [];
    this.err = { x: 0, y: 0, z: 0 }; this.prev = { x: 0, y: 0, z: 0 }; this.ready = false;
  }
  step(cmd, emit) {
    this.prev = { x: this.p.x, y: this.p.y, z: this.p.z };
    const tp = this.p.tp;
    stepPlayer(this.p, cmd, this, emit);
    if (this.p.tp !== tp) this.prev = { x: this.p.x, y: this.p.y, z: this.p.z };
    this.pending.push(cmd);
    if (this.pending.length > 240) this.pending.shift();
  }
  /** Server state after command `ack`; replay everything newer on top. */
  reconcile(ack, values) {
    const p = this.p, was = { x: p.x, y: p.y, z: p.z, tp: p.tp };
    NET_FIELDS.forEach((k, i) => { p[k] = values[i]; });
    this.pending = this.pending.filter((c) => c.seq > ack);
    for (const c of this.pending) stepPlayer(p, c, this);
    const dx = was.x - p.x, dy = was.y - p.y, dz = was.z - p.z, d = Math.hypot(dx, dy, dz);
    if (!this.ready || p.tp !== was.tp || d > 5) { this.err = { x: 0, y: 0, z: 0 }; this.prev = { x: p.x, y: p.y, z: p.z }; this.ready = true; return d; }
    this.err.x += dx; this.err.y += dy; this.err.z += dz;
    this.prev.x -= dx; this.prev.y -= dy; this.prev.z -= dz;
    return d;
  }
  /** Smoothed position for drawing. alpha = how far between two fixed steps we are. */
  view(alpha, dt) {
    const k = Math.exp(-dt * 14), { p, prev, err } = this;
    err.x *= k; err.y *= k; err.z *= k;
    const f = (a) => prev[a] + (p[a] - prev[a]) * alpha + err[a];
    return { x: f('x'), y: f('y'), z: f('z') };
  }
}
export { DT };
