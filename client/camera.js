import { PerspectiveCamera, Vector3 } from 'three';
import { settings } from './settings.js';

/** Distance along a ray to the first solid box, or `max`. */
export function rayBoxes(boxes, ox, oy, oz, dx, dy, dz, max, pad = 0) {
  let best = max;
  for (const b of boxes) {
    let t0 = 0, t1 = best;
    for (const [o, d, lo, hi] of [[ox, dx, b.x0 - pad, b.x1 + pad], [oy, dy, b.y0 - pad, b.y1 + pad], [oz, dz, b.z0 - pad, b.z1 + pad]]) {
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { t1 = -1; break; } continue; }
      let a = (lo - o) / d, c = (hi - o) / d; if (a > c) [a, c] = [c, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, c);
      if (t0 > t1) break;
    }
    if (t0 <= t1 && t0 < best) best = t0;
  }
  return best;
}

export class ChaseCamera {
  constructor(boxes) {
    this.cam = new PerspectiveCamera(68, 1, 0.08, 400); this.boxes = boxes; this.dist = 4.6; this.y = null; this.kick = 0; this.zoom = 0; this.shakeAmt = 0; this.t = 0;
    this.dir = new Vector3(0, 0, 1); this.scare = null;
  }
  shake(a) { if (settings.shake) this.shakeAmt = Math.min(0.5, this.shakeAmt + a); }
  /** A quick push in, for hits that land. */
  punch(k) { if (settings.shake) this.zoom = Math.max(this.zoom, k); }
  snap() { this.y = null; }
  update(dt, pos, yaw, pitch, dashing) {
    const { cam } = this; this.t += dt;
    // height eases over curbs and stairs; everything else follows exactly
    if (this.y === null || Math.abs(pos.y - this.y) > 4) this.y = pos.y;
    this.y += (pos.y - this.y) * (1 - Math.exp(-dt * 16));
    const cp = Math.cos(pitch), fx = Math.sin(yaw) * cp, fy = Math.sin(pitch), fz = Math.cos(yaw) * cp;
    const rx = -Math.cos(yaw), rz = Math.sin(yaw);
    const hx = pos.x, hy = this.y + 1.75, hz = pos.z;
    const side = rayBoxes(this.boxes, hx, hy, hz, rx, 0, rz, 0.55, 0.15);
    const px = hx + rx * side, pz = hz + rz * side;
    const want = 4.6 + this.kick * 0.7;
    const hit = Math.max(0.3, rayBoxes(this.boxes, px, hy, pz, -fx, -fy, -fz, want, 0.2));
    this.dist = hit < this.dist ? hit : this.dist + (hit - this.dist) * (1 - Math.exp(-dt * 7)); // snap in, ease out
    this.kick += ((dashing ? 1 : 0) - this.kick) * (1 - Math.exp(-dt * (dashing ? 18 : 6)));
    cam.position.set(px - fx * this.dist, hy - fy * this.dist, pz - fz * this.dist);
    if (cam.position.y < 0.2) cam.position.y = 0.2;
    this.dir.set(fx, fy, fz);
    let fov = (cam.aspect < 1 ? 82 : 68) + this.kick * 7 - this.zoom * 7; this.zoom *= Math.exp(-dt * 8);
    if (this.scare) {
      const s = this.scare; s.t -= dt;
      const h = s.head(); cam.position.set(h.x + Math.sin(s.face()) * 1.05, h.y + 0.02, h.z + Math.cos(s.face()) * 1.05); cam.lookAt(h.x, h.y, h.z);
      fov = 50; if (s.t <= 0) this.scare = null; else this.shakeAmt = settings.shake ? 0.12 : 0;
    } else cam.lookAt(cam.position.x + fx, cam.position.y + fy, cam.position.z + fz);
    if (this.shakeAmt > 0.001) {
      const a = this.shakeAmt, t = this.t * 38;
      cam.rotateZ(Math.sin(t * 1.3) * a * 0.09); cam.rotateX(Math.sin(t) * a * 0.09); cam.rotateY(Math.cos(t * 0.9) * a * 0.09);
      this.shakeAmt *= Math.exp(-dt * 9);
    }
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
}
