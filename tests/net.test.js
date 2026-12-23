import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { Room } from '../server/room.js';
import { Lobby } from '../server/lobby.js';
import { startServer } from '../server/index.js';
import { Prediction } from '../client/prediction.js';
import { decodeCmd, encodeCmd, cleanName } from '../shared/protocol.js';
import { MAP } from '../shared/map.js';
import { DT, BTN, PUBLIC_FILL } from '../shared/constants.js';

test('with 150 ms lag and 5% lost messages, you and the server agree after you stop', () => {
  let s = 3; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const room = new Room({ rnd }); const down = [], up = []; let now = 0;
  const e = room.add({ name: 'a', char: 'isaac', send: (m) => { if (typeof m === 'string' && m.startsWith('{"t":"s"') && rnd() > 0.05) down.push([now + 0.075, JSON.parse(m)]); } });
  const pr = new Prediction(e.id, 'isaac', MAP); let seq = 0, c0 = {}, worst = 0;
  for (let i = 0; i < 60 * 12; i++) {
    now += DT; if (i % 25 === 0) c0 = { mx: rnd() * 2 - 1, mz: rnd() * 2 - 1, yaw: rnd() * 6, buttons: [0, BTN.JUMP, BTN.DASH, BTN.ATTACK][Math.floor(rnd() * 4)] };
    const c = decodeCmd(encodeCmd({ mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0, ...(i < 600 ? c0 : {}), seq: ++seq, viewTime: 0 }));
    if (pr.ready) pr.step(c); if (rnd() > 0.05) up.push([now + 0.075, c]);
    while (up[0]?.[0] <= now) room.command(e.id, [up.shift()[1]]);
    room.tick(DT);
    while (down[0]?.[0] <= now) { const m = down.shift()[1]; const d = pr.reconcile(m.ack, m.me); if (i > 60) worst = Math.max(worst, d); }
  }
  assert.ok(Math.hypot(pr.p.x - e.p.x, pr.p.y - e.p.y, pr.p.z - e.p.z) < 0.01);
});
test('with lag but no loss, predictions are never corrected', () => {
  const room = new Room({ rnd: () => 0.5 }); const down = [], up = []; let now = 0, worst = 0, seq = 0;
  const e = room.add({ name: 'a', char: 'abe', send: (m) => { if (typeof m === 'string' && m.startsWith('{"t":"s"')) down.push([now + 0.075, JSON.parse(m)]); } });
  const pr = new Prediction(e.id, 'abe', MAP);
  for (let i = 0; i < 900; i++) {
    now += DT; const c = decodeCmd(encodeCmd({ seq: ++seq, mx: Math.sin(i / 40), mz: Math.cos(i / 55), yaw: i / 50, pitch: 0, buttons: i > 60 && i % 70 < 6 ? [BTN.JUMP, BTN.DASH, BTN.ATTACK, BTN.S2][Math.floor(i / 70) % 4] : 0, viewTime: 0 }));
    if (pr.ready) { pr.step(c); up.push([now + 0.075, c]); }
    while (up[0]?.[0] <= now) room.command(e.id, [up.shift()[1]]);
    room.tick(DT);
    while (down[0]?.[0] <= now) { const m = down.shift()[1], first = !pr.ready; const d = pr.reconcile(m.ack, m.me); if (!first) worst = Math.max(worst, d); }
  }
  assert.ok(worst < 0.01, 'worst correction ' + worst);
});
test('sending commands too fast does not make you faster', () => {
  const go = (n) => { const room = new Room({ rnd: () => 0.5 }); const e = room.add({ name: 'a', char: 'abe', send() {} }); e.p.x = 0; e.p.z = 8; let seq = 0;
    for (let i = 0; i < 120; i++) { const l = []; for (let k = 0; k < n; k++) l.push({ seq: ++seq, mx: 0, mz: 1, yaw: 0, pitch: 0, buttons: 0, viewTime: 0 }); room.command(e.id, l); room.tick(DT); } return e.p.z - 8; };
  assert.ok(go(4) < go(1) * 1.2, `${go(4)} vs ${go(1)}`);
});
test('a frozen tab just stops, and the room carries on', () => {
  const room = new Room({ rnd: () => 0.5 }); const e = room.add({ name: 'a', char: 'abe', send() {} });
  e.p.y = 6; e.p.grounded = false; for (let i = 0; i < 180; i++) room.tick(DT); assert.ok(e.p.grounded);
});
test('bots fill the public match and leave as people join', () => {
  const l = new Lobby(); const a = l.join({ mode: 'public', name: 'a', char: 'abe' }, () => {}); assert.equal(a.room.players.size, PUBLIC_FILL);
  const b = l.join({ mode: 'public', name: 'b', char: 'nick' }, () => {}); assert.equal(b.room, a.room); assert.equal(a.room.players.size, PUBLIC_FILL); assert.equal(a.room.humans, 2);
  for (let i = 0; i < 6; i++) assert.equal(l.join({ mode: 'public', name: 'c', char: 'luke' }, () => {}).room, a.room);
  assert.equal(a.room.players.size, 8); assert.notEqual(l.join({ mode: 'public', name: 'z', char: 'luke' }, () => {}).room, a.room);
  l.leave(a.room, a.me.id); assert.equal(a.room.humans, 7);
});
test('practice starts with the bots you asked for; private rooms can add some', () => {
  const l = new Lobby(); assert.equal(l.join({ mode: 'practice', bots: 5, name: 'a', char: 'abe' }, () => {}).room.players.size, 6);
  const p = l.join({ mode: 'private', name: 'a', char: 'abe' }, () => {}).room; assert.equal(p.players.size, 1); p.setBots(99); assert.equal(p.players.size, 8);
  assert.ok(l.join({ mode: 'private', code: p.code, name: 'b', char: 'abe' }, () => {}).me); assert.equal(p.players.size, 8); p.setBots(0); assert.equal(p.players.size, 2);
});
test('an old room link opens that room again; a full room and a bad code say so', () => {
  const l = new Lobby(); const j = (code) => l.join({ mode: 'private', code, name: 'a', char: 'abe' }, () => {});
  assert.equal(j('ABCDE').room.code, 'ABCDE'); for (let i = 0; i < 7; i++) j('abcde'); assert.equal(j('ABCDE').error, 'full'); assert.equal(j('../x').error, 'badcode');
});
test('names are trimmed, and blank ones become Player', () => {
  assert.equal(cleanName('   '), 'Player'); assert.equal(cleanName({}), 'Player'); assert.equal([...cleanName('😀'.repeat(40))].length, 16); assert.equal(cleanName('a\u202e\n b\0'), 'a b'); assert.equal(cleanName('<b>x</b>'), '<b>x</b>');
});
test('junk, huge messages and dropped connections hurt nobody else', async () => {
  const s = await startServer({ port: 0 }); const url = `ws://127.0.0.1:${s.port}/ws`;
  const open = () => new Promise((ok) => { const w = new WebSocket(url); w.got = []; w.on('message', (d) => w.got.push(JSON.parse(d))); w.on('error', () => {}); w.on('open', () => ok(w)); });
  const wait = (f) => new Promise((ok, no) => { const t0 = Date.now(), i = setInterval(() => { if (f()) { clearInterval(i); ok(); } else if (Date.now() - t0 > 4000) { clearInterval(i); no(new Error('timed out')); } }, 10); });
  try {
    const good = await open(), bad = await open(), big = await open();
    for (const w of [good, bad]) w.send(JSON.stringify({ t: 'join', mode: 'private', code: 'JUNK1', name: 'x', char: 'abe' }));
    await wait(() => good.got.some((m) => m.t === 'roster' && m.p.length === 2));
    for (const m of ['{', 'null', '[]', '{"t":"c"}', '{"t":"c","c":[[1,2]]}', '{"t":"c","c":[null,{}]}', '{"t":"char","char":"__proto__"}', '{"t":"join","mode":"private","code":{}}', '{"t":"c","c":[[1,9e999,0,0,0,0,0]]}']) bad.send(m);
    bad.send(Buffer.from([1, 2, 3])); big.send('x'.repeat(100000)); await wait(() => big.readyState === 3);
    bad.terminate(); await wait(() => good.got.filter((m) => m.t === 'roster').at(-1).p.length === 1);
    const n = good.got.length; await wait(() => good.got.length > n + 5); assert.equal(good.readyState, 1);
    assert.equal(await (await fetch(`http://127.0.0.1:${s.port}/healthz`)).text(), 'ok');
    assert.equal((await fetch(`http://127.0.0.1:${s.port}/..%2fpackage.json`)).status, 404);
  } finally { await s.close(); }
});
test('made-up fighter names never reach the game', () => {
  for (const bad of ['__proto__', 'constructor', ['isaac'], {}, null, 7, 'nobody']) {
    const room = new Room({ rnd: () => 0.5 }); const e = room.add({ name: 'a', char: bad, send() {} });
    assert.equal(e.char, 'isaac', String(bad)); room.setChar(e.id, bad); assert.equal(e.nextChar, null, String(bad)); assert.ok(e.p.hp > 0);
  }
});
test('eight bots play a whole match, and it ends with a winner', () => {
  let s = 9; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const room = new Room({ mode: 'practice', rnd }); room.add({ name: 'host', char: 'luke', send() {} }); room.setBots(7);
  while (room.phase === 'fight' && room.time < 900) { room.tick(DT); for (const e of room.players.values()) assert.ok(Number.isFinite(e.p.x + e.p.y + e.p.z + e.p.hp + e.p.ult)); }
  assert.equal(room.phase, 'over'); assert.ok(room.players.get(room.winner).kos >= 10); assert.ok(room.time > 40, 'took ' + room.time);
});
