import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.js';
import { BTN, KOS_TO_WIN, RESULTS_TIME } from '../shared/constants.js';
import { CHARACTERS } from '../shared/characters.js';
import { freeAt } from '../shared/movement.js';
import { MAP } from '../shared/map.js';
import { Room } from '../server/room.js';

const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} should be ${b}`);
const lost = (e) => CHARACTERS[e.char].hp - e.p.hp;

test('the four-hit combo does 4 + 4 + 5 + 8 and then knocks back', () => {
  const { es: [a, b], run } = setup(['dele', 0, 0], ['luke', 0, 1.5]);
  const steps = []; a.keys.buttons = BTN.ATTACK;
  run(1.4, () => { if (steps.at(-1) !== lost(b)) steps.push(lost(b)); if (lost(b) >= 21) a.keys.buttons = 0; });
  assert.deepEqual(steps, [0, 4, 8, 13, 21]); assert.ok(b.p.z > 2.5);
});
test('blocking works from the front, not from behind', () => {
  for (const [yaw, dmg] of [[Math.PI, 4 * 0.15], [0, 4]]) {
    const { es: [a, b], run, press } = setup(['dele', 0, 0], ['luke', 0, 1.5, yaw]);
    b.keys.buttons = BTN.BLOCK; run(0.1); press(a, BTN.ATTACK); run(0.2); near(lost(b), dmg);
  }
});
test('blocking too much breaks the guard and stuns', () => {
  const { es: [a, b], run, log } = setup(['dele', 0, 0], ['luke', 0, 1.5, Math.PI]);
  b.keys.buttons = BTN.BLOCK; a.keys.buttons = BTN.ATTACK; run(5, () => { if (log.some((l) => l.e === 'guardbreak')) a.keys.buttons = 0; });
  assert.ok(log.some((l) => l.e === 'guardbreak'));
});
test('attacks miss someone who is dashing', () => {
  const { es: [a, b], run } = setup(['dele', 0, 0], ['luke', 0, 1.5]);
  a.keys.buttons = BTN.ATTACK; run(0.05); b.keys = { mx: 0, mz: -1, yaw: 0, buttons: BTN.DASH }; run(0.12); assert.equal(lost(b), 0);
});
test('a hit counts where the attacker saw the target, up to a limit', () => {
  for (const [lag, hit] of [[0.15, true], [0, false], [2, false]]) {
    const { room, es: [a, b], run } = setup(['dele', 0, 0], ['luke', 0, 1.5]);
    run(1); room.command = new Proxy(room.command, { apply: (f, self, [id, cs]) => f.call(self, id, id === a.id ? cs.map((c) => ({ ...c, viewTime: room.time - lag })) : cs) });
    b.p.x = 30; run(lag === 2 ? 0.4 : 0.02); a.keys.buttons = BTN.ATTACK; run(0.14);
    if (lag === 0.15) { assert.equal(lost(b) > 0, hit); } else assert.equal(lost(b) > 0, hit, 'lag ' + lag);
  }
});
test('KO credit goes to the last person who hit them within 8 s', () => {
  for (const [wait, kos] of [[1, 1], [9, 0]]) {
    const { es: [a, b], run, press } = setup(['dele', 0, 0], ['luke', 0, 1.5]);
    press(a, BTN.ATTACK); run(wait); b.p.hp = 0; run(0.05); assert.equal(a.kos, kos); assert.equal(b.deaths, 1); assert.ok(b.p.dead);
    run(3.1); assert.ok(!b.p.dead); assert.equal(b.p.hp, CHARACTERS.luke.hp);
  }
});
test('two people can KO each other at the same moment', () => {
  const { es: [a, b], run } = setup(['dele', 0, 0, 0], ['dele', 0, 1.5, Math.PI]);
  a.p.hp = b.p.hp = 1; a.keys.buttons = b.keys.buttons = BTN.ATTACK; run(0.2); assert.deepEqual([a.kos, b.kos, a.p.dead, b.p.dead], [1, 1, true, true]);
});
test('being hit forever is impossible', () => {
  const { es: [a, b], run } = setup(['isaac', 0, 0], ['luke', 0, 1.4], ['nick', 0, 2.8, Math.PI]);
  let longest = 0, now = 0; a.keys.buttons = BTN.ATTACK; b.p.hp = 1e6;
  run(12, () => { a.p.x = 0; a.p.z = b.p.z - 1.4; a.p.y = b.p.y; now = b.p.stun > 0 ? now + 1 : 0; longest = Math.max(longest, now); });
  assert.ok(longest / 60 < 3.2, String(longest / 60));
});
test('first to 10 KOs wins, then a new match starts', () => {
  const { room, es: [a], run } = setup(['isaac', 0, 0], ['luke', 5, 5]);
  a.kos = KOS_TO_WIN; run(0.05); assert.equal(room.phase, 'over'); assert.equal(room.winner, a.id);
  run(RESULTS_TIME + 0.1); assert.equal(room.phase, 'fight'); assert.equal(a.kos, 0);
});

// ---- perks
test('Isaac does 10% more damage and heals 15% of it', () => {
  const { es: [a, b], run, press } = setup(['isaac', 0, 0], ['luke', 0, 1.5]); a.p.hp = 50; press(a, BTN.ATTACK); run(0.15); near(lost(b), 4.4); near(a.p.hp, 50.66);
});
test('Luke is knocked back half as far', () => {
  const push = (c) => { const { es: [a, b], run, press } = setup(['elliot', 0, 0], [c, 0, 2]); press(a, BTN.S1); run(1.5); return b.p.z - 2; };
  const r = push('luke') / push('nick'); assert.ok(r > 0.15 && r < 0.6, String(r));
});
test('Abe kicks 35% harder', () => {
  const { es: [a, b], run } = setup(['abe', 0, 0], ['luke', 0, 1.5]); a.keys.buttons = BTN.ATTACK; run(1.4, () => { if (lost(b) > 15) a.keys.buttons = 0; }); near(lost(b), 13 + 8 * 1.35);
});
test('Nick reaches 0.6 m further', () => {
  for (const [c, hit] of [['nick', true], ['dele', false]]) { const { es: [a, b], run, press } = setup([c, 0, 0], ['luke', 0, 3.2]); press(a, BTN.ATTACK); run(0.15); assert.equal(lost(b) > 0, hit); }
});
test('Valentino dashes again after 0.7 s, others after 1.5 s', () => {
  for (const [c, cd] of [['valentino', 0.7], ['nick', 1.5]]) { const { es: [a], press } = setup([c, 0, 0]); press(a, BTN.DASH, 1 / 60); near(a.p.dashCd, cd, 0.02); }
});
test('Elliot heals 2 a second', () => { const { es: [a], run } = setup(['elliot', 0, 0]); a.p.hp = 50; run(3); near(a.p.hp, 56, 0.1); });
test('Dele turns nearly invisible after a dash, until he attacks', () => {
  const { es: [a], run, press } = setup(['dele', 0, 0]); press(a, BTN.DASH); run(0.8); assert.ok(a.p.invis > 0); press(a, BTN.ATTACK); assert.equal(a.p.invis, 0);
});

// ---- specials: [character, button, distance, damage, seconds]
const S = { isaac: 1.1 };
for (const [c, b, d, dmg, secs, extra] of [
  ['isaac', 'S1', 3, 10], ['isaac', 'S2', 9, 8, 0.5, 'stun'], ['luke', 'S1', 3.5, 16, 0.6, 'down'], ['luke', 'S2', 5, 14, 1, 'down'],
  ['abe', 'S1', 10, 14, 1.2], ['abe', 'S2', 4, 12, 0.7, 'down'], ['nick', 'S1', 9, 13, 1.2], ['nick', 'S2', 5, 18, 1.1, 'down'],
  ['valentino', 'S2', 4, 20, 1], ['elliot', 'S1', 5, 12, 0.6], ['elliot', 'S2', 1.8, 21, 1.3], ['dele', 'S2', 4, 12, 0.5, 'stun'],
]) {
  test(`${c} ${b} does ${dmg}`, () => {
    const { es: [a, v], run, press, log } = setup([c, 0, 0], ['luke', 0, d]); a.keys.buttons = 0; press(a, BTN[b]); run(secs ?? 0.8);
    near(lost(v), dmg * (S[c] ?? 1)); if (extra) assert.ok(log.some((l) => l.e === 'hit' && l.k === extra));
    const cd = b === 'S1' ? a.p.cd1 : a.p.cd2; assert.ok(cd > 2, 'recharging');
  });
}
test('Isaac lands behind the person he aims at', () => {
  const { es: [a, v], run, press } = setup(['isaac', 0, 0], ['luke', 0, 9, Math.PI]); press(a, BTN.S2); run(0.1); assert.ok(a.p.z > v.p.z, `${a.p.z} ${v.p.z}`);
});
test('Luke cannot be interrupted while charging', () => {
  const { es: [a, v], run, press } = setup(['luke', 0, 0], ['dele', 1.2, 0.5, -1.6]); press(a, BTN.S2); press(v, BTN.ATTACK); run(0.15); assert.equal(a.p.act, 'luke2');
});
test('Valentino weaves a hit and strikes back for 16', () => {
  const { es: [a, v], run, press } = setup(['valentino', 0, 0], ['luke', 0, 1.5, Math.PI]); press(a, BTN.S1); press(v, BTN.ATTACK); run(0.5); assert.equal(lost(a), 0); near(lost(v), 16);
});
test('soda slows people', () => { const { es: [a, v], run, press } = setup(['valentino', 0, 0], ['luke', 0, 3]); press(a, BTN.S2); run(0.8); assert.ok(v.p.slow > 1); });
test('Dele blinks 8 m', () => { const { es: [a], run, press } = setup(['dele', 0, 0]); press(a, BTN.S1); run(0.1); near(a.p.z, 8, 0.1); });
test('teleports never land inside a wall', () => {
  let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const room = new Room({ rnd }); const a = room.add({ name: 'a', char: 'isaac', send() {} }), b = room.add({ name: 'b', char: 'dele', send() {} });
  let seq = 0, tp = 0; const was = a.p.tp;
  for (let i = 0; i < 8000; i++) {
    a.p.cd2 = b.p.cd1 = 0; seq++;
    const yaw = Math.atan2(b.p.x - a.p.x, b.p.z - a.p.z), c = { seq, mx: rnd() * 2 - 1, mz: rnd() * 2 - 1, pitch: 0, viewTime: 1e9 };
    room.command(a.id, [{ ...c, yaw, buttons: i % 50 < 5 ? BTN.S2 : 0 }]); room.command(b.id, [{ ...c, yaw: rnd() * 6, buttons: i % 60 < 5 ? BTN.S1 : 0 }]);
    room.tick(1 / 60); for (const e of [a, b]) assert.ok(freeAt(MAP, e.p.x, e.p.y, e.p.z));
  }
  tp = a.p.tp - was; assert.ok(tp > 40, 'teleported ' + tp);
});

// ---- ultimate
test('the ultimate needs a full charge, hits only the closest person and ignores blocking', () => {
  const { es: [a, v, w], run, press, log } = setup(['isaac', 0, 0], ['luke', 0, 3, Math.PI], ['nick', 0.5, 5]);
  a.p.ult = 99; press(a, BTN.ULT); run(0.5); assert.equal(lost(v), 0);
  a.p.ult = 100; v.keys.buttons = BTN.BLOCK; press(a, BTN.ULT); run(0.5); near(lost(v), 38.5); assert.equal(lost(w), 0); assert.ok(a.p.ult < 50); assert.ok(log.some((l) => l.e === 'scare' && l.id === v.id));
});
test('a well-timed dash avoids the ultimate', () => {
  const { es: [a, v], run, press } = setup(['abe', 0, 0], ['luke', 0, 3, Math.PI]); a.p.ult = 100; press(a, BTN.ULT); run(0.2); press(v, BTN.DASH); run(0.3); assert.equal(lost(v), 0);
});
test('ultimate charges from dealing and taking damage', () => {
  const { es: [a, v], run, press } = setup(['dele', 0, 0], ['luke', 0, 1.5]); press(a, BTN.ATTACK); run(0.15); near(a.p.ult, 4); near(v.p.ult, 2);
});
test('Weave only catches hits from in front', () => {
  const { es: [a, v], run, press } = setup(['valentino', 0, 0], ['luke', 0, -1.5, 0]); press(a, BTN.S1); press(v, BTN.ATTACK); run(0.3); assert.ok(lost(a) > 0);
});
test('Sprint Slash goes straight through Weave', () => {
  const { es: [a, v], run, press } = setup(['valentino', 0, 0], ['isaac', 0, 3, Math.PI]); press(a, BTN.S1); press(v, BTN.S1); run(0.4); near(lost(a), 11);
});
