// Plays bot-vs-bot duels for every pairing and prints the win rates.
// node tools/balance.js [fights per pairing]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { Room } from '../server/room.js';
import { BotBrain } from '../server/bots.js';
import { CHARACTER_IDS } from '../shared/characters.js';
import { resetPlayer } from '../shared/movement.js';
import { History } from '../server/history.js';

const map = { boxes: [{ x0: -200, x1: 200, y0: -1, y1: 0, z0: -200, z1: 200 },
  { x0: -14, x1: 14, y0: 0, y1: 9, z0: -15, z1: -14 }, { x0: -14, x1: 14, y0: 0, y1: 9, z0: 14, z1: 15 }, { x0: -15, x1: -14, y0: 0, y1: 9, z0: -14, z1: 14 }, { x0: 14, x1: 15, y0: 0, y1: 9, z0: -14, z1: 14 }], pads: [] };

/** One best-of-one duel. Returns 1 if the first character wins, 0 if the second, 0.5 for a draw. */
export function duel(c1, c2, seed) {
  let s = (Math.imul(seed ^ 0x5bd1e995, 0x9e3779b1) >>> 1) % 2147483646 + 1; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 5; i++) rnd();
  const room = new Room({ map, spawns: [[0, 0, 0]], rnd, respawnTime: 1e9 });
  const es = [c1, c2].map((char, i) => {
    const e = room.add({ name: char, char, brain: new BotBrain(0.6, rnd) });
    resetPlayer(e.p, 0, 0, i ? 6 : -6, i ? Math.PI : 0); e.history = new History(); e.history.push(0, e.p);
    e.p.ult = 30; return e;
  });
  while (room.time < 120 && !es[0].p.dead && !es[1].p.dead) room.tick(1 / 60);
  if (es[0].p.dead === es[1].p.dead) return 0.5;
  return es[1].p.dead ? 1 : 0;
}

if (isMainThread) {
  if (process.argv[1]?.endsWith('balance.js')) {
    const N = Number(process.argv[2]) || 800, ids = CHARACTER_IDS, jobs = [];
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) jobs.push([ids[i], ids[j]]);
    const wins = Object.fromEntries(ids.map((i) => [i, {}]));
    const n = Math.max(1, Math.min(6, os.cpus().length - 2));
    let left = jobs.length;
    for (let w = 0; w < n; w++) {
      const worker = new Worker(new URL(import.meta.url), { workerData: { N } });
      const next = () => { const j = jobs.shift(); if (j) worker.postMessage(j); else worker.terminate(); };
      worker.on('message', ([a, b, r]) => { wins[a][b] = r; wins[b][a] = 1 - r; if (!--left) report(wins, ids, N); next(); });
      next();
    }
  }
} else if (workerData?.N) {
  parentPort.on('message', ([a, b]) => {
    let t = 0;
    for (let i = 0; i < workerData.N; i++) t += i % 2 ? duel(a, b, i + 1) : 1 - duel(b, a, i + 1); // swap sides
    parentPort.postMessage([a, b, t / workerData.N]);
  });
}

function report(wins, ids, N) {
  console.log(`Win % of each row against each column, ${N} fights per pairing`);
  console.log(''.padEnd(11) + ids.map((i) => i.slice(0, 7).padStart(8)).join('') + '     avg');
  for (const a of ids) {
    const v = ids.filter((b) => b !== a).map((b) => wins[a][b]);
    console.log(a.padEnd(11) + ids.map((b) => (a === b ? '-' : (wins[a][b] * 100).toFixed(0)).padStart(8)).join('') + ((v.reduce((x, y) => x + y) / v.length) * 100).toFixed(0).padStart(8));
  }
  const isaac = ids.slice(1).every((b) => wins.isaac[b] >= 0.6 && wins.isaac[b] <= 0.7);
  const rest = ids.slice(1).every((a) => ids.slice(1).every((b) => a === b || (wins[a][b] >= 0.4 && wins[a][b] <= 0.6)));
  console.log(`Isaac 60-70% against everyone: ${isaac ? 'yes' : 'NO'}. Others 40-60% against each other: ${rest ? 'yes' : 'NO'}.`);
  process.exitCode = isaac && rest ? 0 : 1;
}
