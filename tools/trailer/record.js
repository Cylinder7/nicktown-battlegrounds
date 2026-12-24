// Films the stage. Usage: node tools/trailer/record.js <trailer|moves> <output folder> [--shots 0,1,2] [--jobs 3] [--stills]
// Needs playwright-core and Microsoft Edge or Chrome: npm install --no-save playwright-core
import http from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'vite';

const [list = 'trailer', dir = 'trailer-frames', ...rest] = process.argv.slice(2), opt = (n) => { const i = rest.indexOf('--' + n); return i < 0 ? null : rest[i + 1] ?? true; };
const { chromium } = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : 'playwright-core');
const T0 = Date.now(), base = resolve(dir), vite = await createServer({ configFile: fileURLToPath(new URL('./vite.config.js', import.meta.url)), logLevel: 'error', server: { port: 0 } }); await vite.listen(); const page0 = `http://localhost:${vite.httpServer.address().port}/`;
const box = http.createServer((q, r) => { r.setHeader('Access-Control-Allow-Origin', '*'); const m = /^\/(\w+)\/(\d+)\/(\d+\.jpg)$/.exec(q.url); if (q.method !== 'POST' || !m) return r.writeHead(404).end(); const c = []; q.on('data', (d) => c.push(d)); q.on('end', () => { const f = join(base, m[2], m[3]); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, Buffer.concat(c)); r.end(); }); }); await new Promise((ok) => box.listen(0, '127.0.0.1', ok)); const port = box.address().port;
const browser = await chromium.launch({ channel: process.env.BROWSER ?? 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const quit = async (code) => { const t = Date.now(); await browser.close().catch(() => {}); console.log('browser closed in', Date.now() - t, 'ms'); process.exit(code); };
for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, (x) => { console.error(x.message); quit(1); }); for (const e of ['SIGINT', 'SIGTERM']) process.on(e, () => quit(1)); if (opt('limit')) setTimeout(() => { console.error('ran out of time'); quit(1); }, opt('limit') * 1000);
const open = async () => { const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); p.on('pageerror', (e) => console.log('PAGE', e.message)); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 600)); }); await p.goto(page0, { waitUntil: 'commit' }); await p.waitForFunction(() => window.ready, null, { timeout: 90000 }); return p; };
const first = await open(), all = await first.evaluate((l) => window.shotList(l), list), todo = (opt('shots') ? opt('shots').split(',').map(Number) : all.map((_, i) => i)), jobs = Math.min(todo.length, Number(opt('jobs') ?? 3)), result = {};
await Promise.all(Array.from({ length: jobs }, async (_, j) => {
  const p = j ? await open() : first; let i;
  while ((i = todo.shift()) !== undefined) { const t = Date.now(), only = opt('stills') ? (all[i].look ?? [0, 0.33, 0.66, 0.95].map((k) => k * all[i].dur)).map((s) => Math.round(s * 60)) : null; const r = await p.evaluate(([l, i, o]) => window.film(l, i, o), [list, i, { only, port }]); result[i] = r; mkdirSync(join(base, String(i)), { recursive: true }); writeFileSync(join(base, String(i), 'shot.json'), JSON.stringify({ ...all[i], ...r })); console.log(i, all[i].name, r.frames, 'frames', ((Date.now() - t) / 1000).toFixed(1) + 's'); }
}));
await quit(0);
