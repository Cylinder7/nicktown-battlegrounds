import http from 'node:http';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, extname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { WebSocketServer } from 'ws';
import { DT } from '../shared/constants.js';
import { decodeCmd } from '../shared/protocol.js';
import { Lobby } from './lobby.js';

const DIST = join(fileURLToPath(new URL('..', import.meta.url)), 'dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };
const MAX_CONNECTIONS = 160;
const MAX_MESSAGES = 150; // per second, per person

/** Every built file, read once. Only these paths can ever be served. */
function loadFiles(dir) {
  const files = new Map();
  if (!existsSync(dir)) return files;
  for (const f of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!f.isFile()) continue;
    const full = join(f.parentPath, f.name), url = '/' + relative(dir, full).split(sep).join('/'), ext = extname(f.name);
    const body = readFileSync(full);
    files.set(url, { body, gz: ext === '.woff2' || ext === '.png' ? null : gzipSync(body), type: TYPES[ext] ?? 'application/octet-stream', forever: url.startsWith('/assets/') });
  }
  if (files.has('/index.html')) files.set('/', files.get('/index.html'));
  return files;
}

export function startServer({ port = 3000, dist = DIST, lobby = new Lobby() } = {}) {
  const files = loadFiles(dist);
  const server = http.createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0];
    if (path === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('ok'); return; }
    const f = files.get(path);
    if (!f || (req.method !== 'GET' && req.method !== 'HEAD')) { res.writeHead(f ? 405 : 404, { 'content-type': 'text/plain' }); res.end(f ? 'Method not allowed' : 'Not found'); return; }
    const gz = f.gz && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    const body = gz ? f.gz : f.body;
    res.writeHead(200, {
      'content-type': f.type, 'content-length': body.length, vary: 'accept-encoding', 'x-content-type-options': 'nosniff',
      'cache-control': f.forever ? 'public, max-age=31536000, immutable' : 'no-cache', ...(gz && { 'content-encoding': 'gzip' }),
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  });

  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096, perMessageDeflate: false });
  wss.on('connection', (ws) => {
    if (wss.clients.size > MAX_CONNECTIONS) { ws.close(1013, 'busy'); return; }
    let room = null, me = null, count = 0, since = Date.now();
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', () => {});
    const send = (m, droppable) => {
      if (ws.readyState !== 1 || (droppable && ws.bufferedAmount > 200_000)) return;
      ws.send(typeof m === 'string' ? m : JSON.stringify(m));
    };
    const leave = () => { if (room && me) lobby.leave(room, me.id); room = me = null; };
    ws.on('close', leave);
    ws.on('message', (data, binary) => {
      const now = Date.now();
      if (now - since > 1000) { since = now; count = 0; }
      if (++count > MAX_MESSAGES) { ws.close(1008, 'too many messages'); return; }
      let m;
      try { m = binary ? null : JSON.parse(data.toString()); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'c') {
        if (me && Array.isArray(m.c) && m.c.length <= 12) room.command(me.id, m.c.map(decodeCmd));
      } else if (m.t === 'ping') {
        send({ t: 'pong', n: Number(m.n) || 0, T: room ? room.time + (performance.now() - lastTick) / 1000 : 0 });
      } else if (m.t === 'join') {
        leave();
        const r = lobby.join(m, send);
        if (r.error) { send({ t: 'error', error: r.error }); return; }
        ({ room, me } = r);
        send({ t: 'welcome', id: me.id, code: room.code, mode: room.mode, T: room.time });
        send(room.roster());
      } else if (m.t === 'char') { if (me) room.setChar(me.id, m.char); }
      else if (m.t === 'bots') { if (me && room.mode !== 'public' && Number.isInteger(m.n)) room.setBots(m.n); }
      else if (m.t === 'leave') leave();
    });
  });

  let lastTick = performance.now(), debt = 0;
  const loop = setInterval(() => {
    const now = performance.now();
    debt = Math.min(0.25, debt + (now - lastTick) / 1000);
    lastTick = now;
    while (debt >= DT) { debt -= DT; lobby.tick(DT); }
  }, 1000 / 60);
  const beat = setInterval(() => {
    for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
  }, 15000);
  const close = () => new Promise((done) => {
    clearInterval(loop); clearInterval(beat);
    for (const ws of wss.clients) ws.terminate();
    wss.close(); server.close(() => done());
  });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, '0.0.0.0', () => ok({ port: server.address().port, lobby, close, files }));
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const s = await startServer({ port: Number(process.env.PORT) || 3000 });
  console.log(`Nicktown Battlegrounds on http://localhost:${s.port}`);
  if (!s.files.size) console.log('No website build found. Run: npm run build');
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => s.close().then(() => process.exit(0)));
}
