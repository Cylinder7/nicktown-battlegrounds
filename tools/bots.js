// Fills a running server with bot players over real connections, to check how it copes.
// node tools/bots.js [players] [seconds] [ws url]
import WebSocket from 'ws';
import { BotBrain } from '../server/bots.js';
import { CHARACTER_IDS } from '../shared/characters.js';
import { NET_FIELDS } from '../shared/movement.js';
import { encodeCmd } from '../shared/protocol.js';

const N = Number(process.argv[2]) || 8, SECS = Number(process.argv[3]) || 30, url = process.argv[4] ?? 'ws://localhost:3000/ws';
let snaps = 0, bytes = 0, kos = 0, dropped = 0;
const all = Array.from({ length: N }, (_, i) => {
  const ws = new WebSocket(url), brain = new BotBrain(0.6); let id = 0, me = null, others = [], T = 0, seq = 0;
  ws.on('open', () => ws.send(JSON.stringify({ t: 'join', mode: 'private', code: 'LOAD' + Math.floor(i / 8), name: 'Load ' + i, char: CHARACTER_IDS[i % 7] })));
  ws.on('message', (d) => {
    const m = JSON.parse(d); bytes += d.length;
    if (m.t === 'welcome') id = m.id;
    if (m.t === 'e' && i % 8 === 0) kos += m.l.filter((e) => e.e === 'ko').length;
    if (m.t === 's') { snaps++; T = m.T; me = Object.fromEntries(NET_FIELDS.map((k, j) => [k, m.me[j]])); others = m.p.filter((a) => a[0] !== id).map((a) => ({ id: a[0], x: a[1], y: a[2], z: a[3], act: a[5] || null, actYaw: a[4], dead: !!(a[8] & 4), inv: a[8] & 8 ? 1 : 0, invis: a[8] & 16 ? 1 : 0 })); }
  });
  ws.on('error', () => {}); ws.on('close', () => { if (!over) dropped++; });
  const t = setInterval(() => { if (!me || ws.readyState !== 1) return; ws.send(JSON.stringify({ t: 'c', c: [0, 1].map(() => encodeCmd({ ...brain.next(me, others, T), seq: ++seq })) })); }, 1000 / 30);
  return { ws, t };
});
let over = false;
setTimeout(() => { over = true; for (const b of all) { clearInterval(b.t); b.ws.close(); } console.log(`${N} players, ${SECS} s: ${(snaps / N / SECS).toFixed(1)} updates a second each, ${(bytes / N / SECS / 1024).toFixed(1)} KB/s each, ${kos} KOs, ${dropped} dropped`); process.exit(dropped ? 1 : 0); }, SECS * 1000);
