import { PROJECTILES } from '../shared/moves.js';
import { r2 } from '../shared/protocol.js';

let nextId = 1;
const inside = (b, x, y, z, r) => x + r > b.x0 && x - r < b.x1 && y + r > b.y0 && y - r < b.y1 && z + r > b.z0 && z - r < b.z1;

export function spawnProjectile(room, a, kind) {
  const k = PROJECTILES[kind], p = a.p, c = Math.cos(p.actPitch), low = kind === 'soccer' ? 0.7 : 1.5;
  const fx = Math.sin(p.actYaw), fz = Math.cos(p.actYaw);
  room.projectiles.push({
    id: nextId++, kind, a, k, x: p.x + fx * 0.5, y: p.y + low, z: p.z + fz * 0.5,
    vx: fx * c * k.speed, vy: Math.sin(p.actPitch) * k.speed + k.up, vz: fz * c * k.speed, life: k.life, bounces: k.bounce,
  });
}

export function stepProjectiles(room, dt) {
  room.projectiles = room.projectiles.filter((o) => {
    o.life -= dt;
    o.vy -= o.k.grav * dt;
    for (const ax of ['x', 'y', 'z']) {
      const v = 'v' + ax;
      o[ax] += o[v] * dt;
      if (room.map.boxes.some((b) => inside(b, o.x, o.y, o.z, o.k.r * 0.6))) {
        o[ax] -= o[v] * dt;
        o[v] *= ax === 'y' ? -0.75 : -0.6;
        if (ax !== 'y' || Math.abs(o[v]) > 2) {
          if (o.bounces-- <= 0) return false;
          room.event('bounce', { x: r2(o.x), y: r2(o.y), z: r2(o.z) });
        }
      }
    }
    for (const e of room.players.values()) {
      const p = e.p;
      if (e === o.a || p.dead || p.inv > 0) continue;
      if (Math.hypot(p.x - o.x, p.z - o.z) < o.k.r + 0.5 && o.y > p.y - o.k.r && o.y < p.y + 1.9 + o.k.r) {
        const d = Math.hypot(o.vx, o.vz) || 1;
        room.pending.push({ a: o.a, e, h: { dmg: o.k.dmg, kb: o.k.kb, up: o.k.kbUp, stun: o.k.stun }, sx: p.x - o.vx / d, sz: p.z - o.vz / d });
        return false;
      }
    }
    return o.life > 0;
  });
}
