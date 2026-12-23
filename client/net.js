import { INTERP_DELAY } from '../shared/constants.js';
import { encodeCmd } from '../shared/protocol.js';

/** The connection: joins, keeps the clock in step with the server, and buffers everyone's positions. */
export class Net {
  constructor(on) { this.on = on; this.ws = null; this.snaps = []; this.offset = null; this.rtts = []; this.out = []; this.join = null; this.tries = 0; }
  connect(join) {
    this.close();
    this.join = join; this.tries = 0; this.open();
  }
  open() {
    this.snaps = []; this.offset = null; this.rtts = []; this.out = []; this.id = 0;
    const ws = this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.onopen = () => { ws.send(JSON.stringify({ t: 'join', ...this.join })); this.ping(); this.pinger = setInterval(() => this.ping(), 1000); };
    ws.onmessage = (e) => { if (ws === this.ws) this.receive(JSON.parse(e.data)); };
    ws.onclose = () => {
      if (ws !== this.ws) return;
      clearInterval(this.pinger); this.ws = null; this.id = 0;
      if (!this.join) return;
      this.on.lost?.(++this.tries);
      this.retry = setTimeout(() => this.join && this.open(), Math.min(5000, 400 * 2 ** this.tries));
    };
  }
  close() { this.join = null; clearTimeout(this.retry); clearInterval(this.pinger); const w = this.ws; this.ws = null; this.id = 0; w?.close(); }
  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  ping() { this.send({ t: 'ping', n: performance.now() }); }
  command(cmd) {
    this.out.push(encodeCmd(cmd));
    if (this.out.length >= 2) { this.send({ t: 'c', c: this.out }); this.out = []; }
  }
  receive(m) {
    if (m.t === 's') {
      m.at = new Map(m.p.map((a) => [a[0], a]));
      this.snaps.push(m);
      if (this.snaps.length > 40) this.snaps.shift();
      if (this.offset === null) this.offset = m.T - performance.now() / 1000;
      this.on.snapshot(m);
    } else if (m.t === 'pong') {
      const now = performance.now(), rtt = (now - m.n) / 1000;
      if (!m.T) return;
      this.rtts.push({ rtt, off: m.T + rtt / 2 - now / 1000 });
      if (this.rtts.length > 8) this.rtts.shift();
      const best = this.rtts.reduce((a, b) => (b.rtt < a.rtt ? b : a));
      this.rtt = best.rtt;
      this.offset = this.offset === null || Math.abs(best.off - this.offset) > 0.25 ? best.off : this.offset + (best.off - this.offset) * 0.3;
    } else if (m.t === 'welcome') {
      this.id = m.id; this.tries = 0;
      if (m.mode === 'private') this.join.code = m.code; // rejoin the same room if the connection drops
      this.on.welcome(m);
    } else if (m.t === 'error') { this.join = null; this.on.error(m.error); }
    else this.on[m.t]?.(m);
  }
  get serverNow() { return performance.now() / 1000 + (this.offset ?? 0); }
  get viewTime() { return Math.max(0, this.serverNow - INTERP_DELAY); }

  /** Everyone as of `viewTime`: blended between the two snapshots around it. */
  sample(t = this.viewTime) {
    const s = this.snaps;
    if (!s.length) return [];
    let i = s.length - 1;
    while (i > 0 && s[i].T > t) i--;
    const a = s[i], b = s[i + 1];
    const k = b ? Math.max(0, Math.min(1, (t - a.T) / (b.T - a.T))) : 0, ahead = b ? 0 : Math.max(0, Math.min(0.1, t - a.T));
    const before = s[i - 1];
    return a.p.map((p) => {
      const q = b?.at.get(p[0]), same = q && q[11] === p[11];
      const r = { id: p[0], x: p[1], y: p[2], z: p[3], face: p[4], act: p[5] || null, actT: p[6], hp: p[7], flags: p[8], stun: p[9] || '', ult: p[10], tp: p[11], vx: 0, vy: 0, vz: 0 };
      if (same) {
        const dt = b.T - a.T || 0.05;
        r.vx = (q[1] - p[1]) / dt; r.vy = (q[2] - p[2]) / dt; r.vz = (q[3] - p[3]) / dt;
        r.x += (q[1] - p[1]) * k; r.y += (q[2] - p[2]) * k; r.z += (q[3] - p[3]) * k;
        let d = (q[4] - p[4]) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
        r.face += d * k;
        if (q[5] === p[5] && q[6] >= p[6]) r.actT += (q[6] - p[6]) * k;
        else if (q[5] && q[6] < (t - a.T) + 0.02) { r.act = q[5]; r.actT = Math.max(0, q[6] - (b.T - t)); }
        else r.actT += dt * k;
      } else if (!b) {
        const o = before?.at.get(p[0]);
        if (o && o[11] === p[11]) { const dt = a.T - before.T || 0.05; r.vx = (p[1] - o[1]) / dt; r.vy = (p[2] - o[2]) / dt; r.vz = (p[3] - o[3]) / dt; r.x += r.vx * ahead; r.z += r.vz * ahead; }
        r.actT += ahead;
      }
      return r;
    });
  }
  balls(t = this.viewTime) {
    const s = this.snaps;
    let i = s.length - 1;
    if (i < 0) return [];
    while (i > 0 && s[i].T > t) i--;
    const a = s[i], b = s[i + 1], k = b ? Math.max(0, Math.min(1, (t - a.T) / (b.T - a.T))) : 0;
    return a.q.map((o) => {
      const n = b?.q.find((m) => m[0] === o[0]);
      return { id: o[0], kind: o[1], x: o[2] + (n ? (n[2] - o[2]) * k : 0), y: o[3] + (n ? (n[3] - o[3]) * k : 0), z: o[4] + (n ? (n[4] - o[4]) * k : 0) };
    });
  }
}
