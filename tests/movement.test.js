import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlayer, resetPlayer, stepPlayer, freeAt } from '../shared/movement.js';
import { MAP, SPAWNS } from '../shared/map.js';
import { BTN, DT, BODY } from '../shared/constants.js';
import { CHARACTER_IDS } from '../shared/characters.js';

const B = (cx, y, cz, w, h, d) => ({ x0: cx - w / 2, x1: cx + w / 2, y0: y, y1: y + h, z0: cz - d / 2, z1: cz + d / 2 });
const floor = B(0, -1, 0, 400, 1, 400);
const world = (...boxes) => ({ map: { boxes: [floor, ...boxes], pads: [] } });
const cmd = (o = {}) => ({ seq: 0, mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0, viewTime: 0, ...o });
const run = (p, w, secs, c, each) => { for (let i = 0; i < Math.round(secs / DT); i++) { stepPlayer(p, cmd(typeof c === 'function' ? c(i) : c), w); each?.(i); } };
const speed = (p) => Math.hypot(p.vx, p.vz);

test('full speed and a full stop each take at most 0.12 s', () => {
  for (const id of CHARACTER_IDS) {
    const p = createPlayer(1, id);
    run(p, world(), 0.12, { mz: 1 });
    const top = speed(p); assert.ok(top > 6.7, id + top);
    run(p, world(), 1, { mz: 1 }); assert.ok(Math.abs(speed(p) - top) < 0.01);
    run(p, world(), 0.12, {}); assert.equal(speed(p), 0);
  }
});
const apex = (hold) => { const p = createPlayer(1, 'abe'); let top = 0; run(p, world(), 1.2, (i) => ({ buttons: i < hold ? BTN.JUMP : 0 }), () => { top = Math.max(top, p.y); }); assert.ok(p.grounded); return top; };
test('a held jump rises 1.7-1.9 m and a tap much less', () => {
  const full = apex(60); assert.ok(full > 1.7 && full < 1.9, String(full)); assert.ok(apex(3) < full * 0.65);
});
test('jump still works just after leaving a ledge, without spending the double jump', () => {
  const p = createPlayer(1, 'abe'), w = world(B(0, 0, 0, 4, 4, 4)); p.y = 4;
  let i = 0; while (p.grounded && i++ < 200) stepPlayer(p, cmd({ mz: 1 }), w);
  run(p, w, 0.05, { mz: 1 }); stepPlayer(p, cmd({ mz: 1, buttons: BTN.JUMP }), w);
  assert.ok(p.vy > 8); assert.ok(p.airJump);
});
test('jump pressed just before landing counts', () => {
  const p = createPlayer(1, 'abe'); p.y = 1; p.grounded = false; p.airJump = false;
  while (p.y > 0.6) stepPlayer(p, cmd(), world());
  let jumped = false;
  for (let i = 0; i < 14; i++) stepPlayer(p, cmd({ buttons: BTN.JUMP }), world(), (_, e) => { if (e === 'jump') jumped = true; });
  assert.ok(jumped);
});
test('one double jump per time in the air', () => {
  const p = createPlayer(1, 'abe'); const got = [];
  for (let i = 0; i < 40; i++) stepPlayer(p, cmd({ buttons: i % 8 < 4 ? BTN.JUMP : 0 }), world(), (_, e) => got.push(e));
  assert.deepEqual(got.filter((e) => e.startsWith('jump')), ['jump', 'jump2']);
});
test('a dash covers 4 m, in the air too', () => {
  for (const y of [0, 5]) {
    const p = createPlayer(1, 'nick'); p.y = y; p.grounded = y === 0;
    for (let i = 0; i < 12; i++) stepPlayer(p, cmd({ mx: 1, buttons: BTN.DASH }), world());
    assert.ok(Math.abs(p.x - 4) < 0.3, String(p.x)); assert.ok(Math.abs(p.y - y) < 0.1); assert.equal(p.dashT, 0);
  }
});
test('slides along walls', () => {
  const p = createPlayer(1, 'abe');
  run(p, world(B(3, 0, 0, 1, 4, 200)), 2, { mx: 1, mz: 1 });
  assert.ok(Math.abs(p.x - (2.5 - BODY.r)) < 1e-3); assert.ok(p.z > 8);
});
test('walks up a 0.5 m step, not a 1 m wall, and back down without falling', () => {
  const p = createPlayer(1, 'abe'), w = world(B(0, 0, 4, 4, 0.5, 4));
  let air = 0;
  run(p, w, 0.6, { mz: 1 }); assert.equal(p.y, 0.5);
  run(p, w, 0.6, { mz: 1 }, () => { if (!p.grounded) air++; });
  assert.equal(p.y, 0); assert.equal(air, 0);
  const q = createPlayer(1, 'abe'); run(q, world(B(0, 0, 4, 4, 1, 4)), 1, { mz: 1 }); assert.equal(q.y, 0); assert.ok(q.z < 2);
});
test('never ends up inside anything on the real map', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 60; n++) {
    const p = createPlayer(1, CHARACTER_IDS[n % 7]); const s = SPAWNS[n % SPAWNS.length];
    assert.ok(freeAt(MAP, ...s), 'spawn ' + s); resetPlayer(p, ...s, 0);
    let c = cmd();
    for (let i = 0; i < 1200; i++) {
      if (i % 20 === 0) c = cmd({ mx: rnd() * 2 - 1, mz: rnd() * 2 - 1, yaw: rnd() * 6, buttons: Math.floor(rnd() * 128) });
      stepPlayer(p, c, { map: MAP });
      assert.ok(freeAt(MAP, p.x, p.y, p.z), `${p.x},${p.y},${p.z} ${p.act}`); assert.ok(p.y > -0.01 && Math.abs(p.x) < 30 && Math.abs(p.z) < 30);
    }
  }
});
test('the same commands always give the same result', () => {
  const go = () => { const p = createPlayer(1, 'isaac'); run(p, { map: MAP }, 5, (i) => ({ mx: Math.sin(i / 9), mz: Math.cos(i / 14), yaw: i / 30, buttons: (i * 37) % 128 })); return p; };
  assert.deepEqual(go(), go());
});
