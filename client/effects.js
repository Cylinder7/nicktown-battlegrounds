import { AdditiveBlending, BoxGeometry, Color, ConeGeometry, DoubleSide, Group, IcosahedronGeometry, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, SphereGeometry, Vector3 } from 'three';

const MAX = 420, dummy = new Object3D();

/** Sparks, shockwaves, balls and trails. */
export class Effects {
  constructor(scene) {
    this.scene = scene; this.bits = []; this.fades = []; this.balls = new Map();
    this.mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: '#fff', toneMapped: false }), MAX);
    this.mesh.frustumCulled = false; this.mesh.count = 0; scene.add(this.mesh);
    for (let i = 0; i < MAX; i++) this.mesh.setColorAt(i, new Color('#fff'));
    this.ringGeo = new RingGeometry(0.86, 1, 48); this.ringGeo.rotateX(-Math.PI / 2);
    this.arcGeo = new RingGeometry(0.72, 1, 28, 1, -0.9, 1.8); this.arcGeo.rotateX(-Math.PI / 2); this.arcGeo.rotateY(-Math.PI / 2);
    this.coneGeo = new ConeGeometry(1, 1, 20, 1, true); this.coneGeo.rotateX(-Math.PI / 2); this.coneGeo.translate(0, 0, 0.5);
  }
  burst(p, color, n = 10, speed = 6, size = 0.09, life = 0.4, grav = 14) {
    for (let i = 0; i < n && this.bits.length < MAX; i++) {
      const a = Math.random() * 6.28, u = Math.random() * 1.6 - 0.5, s = speed * (0.4 + Math.random() * 0.8);
      this.bits.push({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * s, vy: u * s, vz: Math.sin(a) * s, size: size * (0.6 + Math.random() * 0.8), life, max: life, grav, c: new Color(color) });
    }
  }
  fade(geo, color, life, step, opacity = 0.9) {
    const m = new Mesh(geo, new MeshBasicMaterial({ color, transparent: true, opacity, side: DoubleSide, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.scene.add(m); this.fades.push({ m, life, max: life, step, opacity }); step(m, 0); return m;
  }
  ring(p, r, color, life = 0.4) { this.fade(this.ringGeo, color, life, (m, k) => { m.position.set(p.x, p.y + 0.1, p.z); m.scale.setScalar(0.3 + r * (1 - (1 - k) ** 3)); }); }
  arc(p, yaw, r, color, tilt = 0, life = 0.16) { this.fade(this.arcGeo, color, life, (m, k) => { m.position.set(p.x, p.y + 1.25, p.z); m.rotation.set(tilt, yaw + (k - 0.5) * 0.9, tilt * 0.6, 'YXZ'); m.scale.setScalar(r * (0.75 + k * 0.3)); }, 0.7); }
  cone(p, yaw, len, wide, color, life = 0.3) { this.fade(this.coneGeo, color, life, (m, k) => { m.position.set(p.x + Math.sin(yaw) * 0.4, p.y + 1.25, p.z + Math.cos(yaw) * 0.4); m.rotation.y = yaw; m.scale.set(wide * k, wide * k * 0.7, len * k); }, 0.35); }
  ghost(p, color) { this.fade(this.ghostGeo ??= new BoxGeometry(0.55, 1.7, 0.35), color, 0.25, (m) => { m.position.set(p.x, p.y + 0.95, p.z); m.rotation.y = p.face ?? 0; }, 0.22); }
  setBalls(list) {
    const seen = new Set();
    for (const b of list) {
      seen.add(b.id);
      let m = this.balls.get(b.id);
      if (!m) { m = makeBall(b.kind); this.scene.add(m); this.balls.set(b.id, m); }
      const dx = b.x - m.position.x, dz = b.z - m.position.z;
      m.position.set(b.x, b.y, b.z); m.rotation.y = Math.atan2(dx, dz) || m.rotation.y; m.children[0].rotation.x += 0.35;
      if (Math.random() < 0.6) this.burst(b, b.kind === 'soccer' ? '#ffb27a' : '#ffcf83', 1, 0.6, 0.1, 0.25, 0);
    }
    for (const [id, m] of this.balls) if (!seen.has(id)) { this.scene.remove(m); this.balls.delete(id); }
  }
  update(dt) {
    let n = 0;
    this.bits = this.bits.filter((b) => {
      b.life -= dt; if (b.life <= 0) return false;
      b.vy -= b.grav * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < 0.03 && b.grav) { b.y = 0.03; b.vy *= -0.4; }
      const k = b.life / b.max; dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(b.x * 5, b.y * 7, 0); dummy.scale.setScalar(b.size * k); dummy.updateMatrix();
      this.mesh.setMatrixAt(n, dummy.matrix); this.mesh.setColorAt(n++, b.c); return true;
    });
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
    this.fades = this.fades.filter((f) => {
      f.life -= dt; if (f.life <= 0) { this.scene.remove(f.m); f.m.material.dispose(); return false; }
      const k = 1 - f.life / f.max; f.step(f.m, k); f.m.material.opacity = f.opacity * (1 - k); return true;
    });
  }
  clear() { this.setBalls([]); this.bits = []; for (const f of this.fades) f.life = 0; }
}
function makeBall(kind) {
  const g = new Group(), spin = new Group(); g.add(spin);
  if (kind === 'soccer') {
    spin.add(new Mesh(new SphereGeometry(0.27, 18, 12), new MeshStandardMaterial({ color: '#f2f5fb', roughness: 0.5 })));
    const v = new IcosahedronGeometry(1, 0).attributes.position, seen = new Set(), dark = new MeshStandardMaterial({ color: '#1b2030' });
    for (let i = 0; i < v.count; i++) { const p = new Vector3().fromBufferAttribute(v, i), k = p.toArray().map((n) => n.toFixed(2)).join(); if (seen.has(k)) continue; seen.add(k); const s = new Mesh(new SphereGeometry(0.1, 8, 6), dark); s.position.copy(p.multiplyScalar(0.195)); spin.add(s); }
  } else {
    const b = new Mesh(new SphereGeometry(0.24, 16, 12), new MeshStandardMaterial({ color: '#8a4522', roughness: 0.6 })); b.scale.set(0.8, 0.8, 1.45); spin.add(b);
    const l = new Mesh(new BoxGeometry(0.05, 0.03, 0.26), new MeshStandardMaterial({ color: '#f2f5fb' })); l.position.y = 0.19; spin.add(l);
  }
  spin.traverse((o) => { o.castShadow = true; }); return g;
}
