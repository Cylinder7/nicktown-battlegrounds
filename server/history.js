import { MAX_REWIND } from '../shared/constants.js';

/** Where one player was over the last moments, so hits can be judged as the attacker saw them. */
export class History {
  constructor() { this.a = []; }
  push(t, p) {
    this.a.push({ t, x: p.x, y: p.y, z: p.z, tp: p.tp });
    while (this.a.length > 2 && this.a[0].t < t - MAX_REWIND - 0.1) this.a.shift();
  }
  at(t) {
    const a = this.a;
    for (let i = a.length - 1; i >= 0; i--) {
      if (a[i].t <= t) {
        const p = a[i], q = a[i + 1];
        if (!q || q.tp !== p.tp) return p;
        const k = (t - p.t) / (q.t - p.t);
        return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, z: p.z + (q.z - p.z) * k };
      }
    }
    return a[0];
  }
}
