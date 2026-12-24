// The trailer, shot by shot. Times are in seconds of finished film, cut to "Rocket" by Kevin MacLeod: 116 beats a minute, first beat at 0.5 s.
import { BTN } from '../../shared/constants.js';
import { CHARACTERS } from '../../shared/characters.js';
import { LOOK } from '../../client/show.js';

const BEAT = 60 / 116, bar = (n, beat = 0) => 0.5 + (n * 4 + beat) * BEAT, RAD = Math.PI / 180;
const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (k) => { k = cl(k); return k * k * (3 - 2 * k); }, out = (k) => 1 - (1 - cl(k)) ** 3, mix = (a, b, k) => a + (b - a) * k, mix3 = (a, b, k) => a.map((v, i) => mix(v, b[i], k));
const at = (a, y = 0) => [a.now.x, a.now.y + y, a.now.z], mid = (a, b, y = 1.1) => [(a.now.x + b.now.x) / 2, (a.now.y + b.now.y) / 2 + y, (a.now.z + b.now.z) / 2];
const around = (c, r, h, deg) => [c[0] + Math.sin(deg * RAD) * r, h, c[2] + Math.cos(deg * RAD) * r];
/** Do things at set times: [[0.2, (S) => ...], ...] */
const cues = (list) => function (S, t) { for (const c of list) { const key = c; if (t >= c[0] - 1e-6 && !this.did.has(key)) { this.did.add(key); c[1](S, S.byName); } } };
/** Slow motion: full speed, except `to` between a and b. */
const slow = (a, b, to = 0.25) => (t) => (t < a || t > b + 0.12 ? 1 : t > b ? mix(to, 1, (t - b) / 0.12) : to);

// ---------------------------------------------------------------- lettering
const SLAB = '"Alfa Slab One"', PALE = '#e8edf7', NIGHT = '#12183a', AMBER = '#ffb547';
function word(g, text, x, y, size, { fill = PALE, block = NIGHT, depth = 0.05, align = 'center', max = 1760, alpha = 1, scale = 1 } = {}) {
  g.save(); g.globalAlpha = alpha; g.textAlign = align; g.textBaseline = 'alphabetic'; g.font = `${size}px ${SLAB}`; const w = g.measureText(text).width; if (w > max) size *= max / w; g.font = `${size}px ${SLAB}`;
  g.translate(x, y); g.scale(scale, scale); const d = Math.round(size * depth); g.fillStyle = block; for (let i = d; i > 0; i--) g.fillText(text, i, i); g.fillStyle = fill; g.fillText(text, 0, 0); g.restore();
}
/** A line that lands hard on the beat. */
const card = (text, t0, t1, { size = 170, y = 610, fill, block } = {}) => (g, t) => { if (t < t0 || t > t1) return; const k = (t - t0) / 0.13; word(g, text, 960, y, size, { fill, block, alpha: cl(k * 2), scale: 1 + 0.55 * (1 - out(k)) + (t - t0) * 0.02 }); };
/** A fighter's name, driven in from the left and held over two shots. */
const nameplate = (id, from = 0) => (g, t0) => {
  const t = t0 + from, C = CHARACTERS[id], [col] = LOOK[id], k = out((t - 0.04) / 0.2), x = mix(-900, 96, k) + t * 10; g.save(); g.globalAlpha = 0.93; g.fillStyle = col; const h = 26; g.fillRect(-20, 1000, out((t - 0.02) / 0.3) * 1100 + 20, h); g.restore();
  word(g, C.name, x, 968, 280, { align: 'left', block: NIGHT, max: 1300 }); word(g, C.title, x + 6, 720, 74, { align: 'left', fill: PALE, block: NIGHT, alpha: cl((t - 0.16) / 0.1) });
};
const fade = (g, k, color = '#000') => { if (k <= 0) return; g.save(); g.globalAlpha = cl(k); g.fillStyle = color; g.fillRect(0, 0, 1920, 1080); g.restore(); };
const bars = (g, k = 1) => { g.fillStyle = '#000'; g.fillRect(0, 0, 1920, 96 * k); g.fillRect(0, 1080 - 96 * k, 1920, 96 * k); };
const many = (...f) => (g, t, S) => f.forEach((q) => q(g, t, S));

// ---------------------------------------------------------------- one move filmed up close
const cast = async (S, list) => { for (const [n, c, x, z, yaw = 0, y = 0] of list) await S.add(n, c, x, z, yaw, y); };
const press = (n, b, target) => (S, A) => { if (target) S.aim(A[n], A[target]); S.press(A[n], b); };
const hold = (n, b) => (S, A) => { A[n].c.buttons = b ? BTN[b] : 0; };
const weak = (...n) => (S, A) => { for (const q of n) { A[q].safe = false; A[q].e.p.hp = 1; } };
const everyone = ['luke', 'abe', 'nick', 'valentino', 'elliot', 'dele', 'isaac'];

const S_ = [];
const shot = (start, name, o) => S_.push({ start, name, ...o });

// ---------------------------------------------------------------- the quiet part
shot(0, 'town', { cam: (S, t) => ({ at: [mix(-34, -20, t / 2.6), mix(19, 12, ease(t / 2.6)), mix(34, 25, t / 2.6)], look: [mix(2, 0, t), 3.5, mix(-6, 0, t / 2.6)], fov: 46 }), over: (g, t) => { bars(g); fade(g, 1 - (t - 0.1) / 0.9); } });
const lineup = (S) => cast(S, everyone.map((c, i) => [c, c, (i - 3) * 1.35, 8 + Math.abs(i - 3) * -0.28, 0]));
shot(bar(1), 'seven friends', { async setup(S) { await lineup(S); }, tick(S) { for (const a of S.actors.values()) S.go(a, 0, 0.17); }, pre: 0.5, cam: (S, t) => ({ at: [mix(-3.4, 3.4, ease(t / 2.07)), 0.5, 14.6], look: [mix(-0.8, 0.8, t / 2.07), 1.5, 9], fov: 44 }), over: many((g) => bars(g), card('SEVEN FRIENDS', 0.02, 9, { y: 960, size: 190 })) });
shot(bar(2), 'one town', { async setup(S) { await cast(S, [['a', 'luke', -1.1, 12, 90], ['b', 'isaac', 1.1, 12, -90]]); S.byName.a.charged = S.byName.b.charged = true; }, pre: 1, cam: (S, t) => ({ at: around([0, 0, 12], 4.6 - t * 0.5, 0.75, mix(-26, 20, t / 2.07)), look: [0, 1.45, 12], fov: 40 }), over: many((g) => bars(g), card('ONE TOWN', 0.02, 9, { y: 960, size: 190 })) });
shot(bar(3), 'run', { async setup(S) { await cast(S, [['a', 'luke', -7.5, 12, 90], ['b', 'isaac', 7.5, 12, -90]]); S.byName.a.charged = S.byName.b.charged = true; }, tick(S) { S.go(S.byName.a, 1, 0); S.go(S.byName.b, -1, 0); }, pre: 0.12, cam: (S, t) => ({ at: [0, 0.85, mix(18.5, 16.2, t / 0.85)], look: [0, 1.25, 12], fov: mix(56, 40, t / 0.85) }), over: (g) => bars(g) });
shot(7.55, 'silence', { cam: () => ({ at: [0, 60, 0], look: [0, 61, 1] }), over: (g, t) => { fade(g, 1); word(g, 'ONE WINNER', 960, 600, 150, { block: '#000', alpha: 1 }); } });
shot(8.27, 'clash', { async setup(S) { await cast(S, [['a', 'luke', -0.85, 12, 90], ['b', 'isaac', 0.85, 12, -90]]); S.me = S.byName.a.e.id; }, pre: 0.16, tick: cues([[-0.14, press('a', 'ATTACK', 'b')], [-0.12, press('b', 'ATTACK', 'a')]]), speed: () => 0.4, cam: (S, t) => ({ at: [mix(0.5, -0.5, t / 0.5), 1.1, 15.2 - t], look: [0, 1.3, 12], fov: 42, roll: 0.06 }) });

// ---------------------------------------------------------------- one bar for each fighter
/** a and b: two half-bar shots { cast, cue, cam, pre, speed }. */
const fighter = (n, id, a, b) => [a, b].forEach((q, i) => shot(bar(n, i * 2), `${id} ${i + 1}`, { ...q, setup: (S) => cast(S, q.cast).then(() => q.ready?.(S, S.byName)), tick: q.tick ?? cues(q.cue), over: nameplate(id, i * 2 * BEAT) }));
fighter(4, 'luke',
  { cast: [['h', 'luke', 0, 13, 0], ['x', 'nick', 2, 14.3, 230], ['y', 'dele', -2.1, 14.2, 130]], cue: [[-0.2, press('h', 'S1')]], pre: 0.3, speed: slow(0.24, 0.6, 0.3), cam: (S, t) => ({ at: around([0, 0, 13], 6.4 - t * 0.6, 0.8, mix(25, -8, t)), look: [0, 1.5, 13], fov: 52 }) },
  { cast: [['h', 'luke', -7, 14, 90], ['x', 'abe', 0.5, 14, -90], ['y', 'valentino', 2.4, 14.5, -90]], cue: [[-0.1, press('h', 'S2', 'x')]], pre: 0.2, speed: slow(0.42, 0.7, 0.35), cam: (S, t) => { const h = S.byName.h; return { at: [h.now.x + 4.4, 0.8, 14 - 3.4], look: [h.now.x + 0.6, 1.3, 14], fov: 56 }; } });
fighter(5, 'abe',
  { cast: [['h', 'abe', 13.2, 17.8, 90], ['x', 'nick', 24, 18.2, -90]], cue: [[-0.12, press('h', 'S1', 'x')]], pre: 0.2, speed: slow(0.12, 0.42, 0.45), cam: (S, t) => { const b = S.room.projectiles[0], x = b ? b.x : t < 0.2 ? 13.8 : 23.6; const k = (S._bx = mix(S._bx ?? 13.6, x, t < 0.03 ? 1 : 0.5)); return { at: [k - 3.3, 1.25, 20.1], look: [k + 1.4, 1.1, 18], fov: 58 }; } },
  { cast: [['h', 'abe', 15, 14.5, 90], ['x', 'elliot', 20.4, 14.5, -90], ['y', 'dele', 22, 15, -90]], cue: [[-0.08, press('h', 'S2', 'x')]], pre: 0.15, speed: slow(0.32, 0.62, 0.3), cam: (S, t) => ({ at: [S.byName.h.now.x + 3.6, 0.45, 17.6], look: [S.byName.h.now.x + 0.5, 0.9, 14.5], fov: 54 }) });
fighter(6, 'nick',
  { cast: [['h', 'nick', -16, 16.5, 0], ['x', 'luke', -15.4, 22.6, 180], ['y', 'elliot', -17.6, 22.4, 180]], cue: [[-0.35, press('h', 'S2', 'x')]], pre: 0.4, speed: (t) => (t < 0.18 ? 0.55 : t < 0.42 ? 1 : 0.4), cam: (S, t) => ({ at: [-10.8, mix(1.6, 1, t), 25.6], look: [mix(-15.5, -16.2, t), mix(3.4, 1.7, ease(t * 2.4)), S.byName.h.now.z * 0.7 + 21 * 0.3], fov: 60 }) },
  { cast: [['h', 'nick', -16, 14, 0], ['x', 'valentino', -16.6, 24, 180]], cue: [[-0.14, press('h', 'S1', 'x')]], pre: 0.2, speed: slow(0.5, 0.8, 0.4), cam: (S, t) => ({ at: [-14.1, 1.9, mix(11.4, 14.4, ease(t))], look: [-16.4, 1.5, 21], fov: 56 }) });
fighter(7, 'valentino',
  { cast: [['h', 'valentino', 17, -10.5, 90], ['x', 'luke', 18.7, -10.5, -90]], cue: [[-0.1, (S, A) => { S.aim(A.h, A.x); S.press(A.h, 'S1'); }], [0.02, press('x', 'ATTACK', 'h')]], pre: 0.2, speed: slow(0.16, 0.62, 0.32), cam: (S, t) => ({ at: around([17.8, 0, -10.5], 5, 1.5, mix(-42, -4, t)), look: [17.8, 1.25, -10.5], fov: 52 }) },
  { cast: [['h', 'valentino', 15.5, -10.2, 90], ['x', 'nick', 18.9, -10.6, -90], ['y', 'abe', 19.2, -9.3, -90]], cue: [[-0.18, press('h', 'S2', 'x')]], pre: 0.25, cam: (S, t) => ({ at: [mix(21.8, 21.2, t), 1.35, -7.3], look: [17, 1.2, -10.5], fov: 50 }) });
fighter(8, 'elliot',
  { cast: [['h', 'elliot', -1, -20, 0], ['x', 'dele', 0.8, -18.8, 240], ['y', 'abe', -2.8, -18.9, 130], ['z', 'luke', -0.6, -22.4, 0]], cue: [[-0.18, press('h', 'S1')]], pre: 0.25, speed: slow(0.18, 0.6, 0.35), cam: (S, t) => ({ at: around([-1, 0, -20], 7.4 - t, 2.6, mix(30, 4, t)), look: [-1, 1.2, -20], fov: 54 }) },
  { cast: [['h', 'elliot', -1, -20.5, 0], ['x', 'valentino', -0.9, -18.4, 180]], cue: [[-0.1, press('h', 'S2', 'x')]], pre: 0.15, tick: undefined, cam: (S, t) => ({ at: around([-1, 0, -19.4], 4.6, 1.5, mix(70, 110, t)), look: [-1, 1.3, -19.4], fov: 52 }) });
fighter(9, 'dele',
  { cast: [['h', 'dele', -14, 0, 90], ['x', 'isaac', -4.8, 0.3, 90]], cue: [[0.12, press('h', 'S1', 'x')], [0.42, press('h', 'ATTACK', 'x')]], pre: 0.2, cam: (S, t) => ({ at: [mix(-10.5, -4.2, ease((t - 0.08) / 0.3)), 1.3, 2.7], look: [mix(-13.4, -6, ease((t - 0.08) / 0.22)), 1.2, 0], fov: 72 }) },
  { cast: [['h', 'dele', -9.5, 0, 90], ['x', 'nick', -6.2, 0.6, -90], ['y', 'elliot', -6, -1, -90]], cue: [[-0.12, press('h', 'S2', 'x')]], pre: 0.2, speed: slow(0.16, 0.55, 0.35), cam: (S, t) => ({ at: [-11.8, 1.8, mix(2.6, 1.7, t)], look: [-6.5, 1.15, -0.3], fov: 56 }) });
fighter(10, 'isaac',
  { cast: [['h', 'isaac', -5, 13, 90], ['x', 'luke', 0.4, 13.2, -90], ['y', 'abe', 1.9, 12.7, -90], ['z', 'nick', 3.2, 13.3, -90]], cue: [[-0.05, press('h', 'S1', 'x')]], pre: 0.15, speed: slow(0.3, 0.6, 0.3), cam: (S, t) => ({ at: [mix(3.8, 5.8, t), 0.9, 16.6], look: [S.byName.h.now.x * 0.5 + 0.6, 1.3, 13], fov: 54 }) },
  { cast: [['h', 'isaac', -6, 16, 90], ['x', 'valentino', 1, 16, -90]], cue: [[0, press('h', 'S2', 'x')]], pre: 0.1, speed: slow(0.3, 0.7, 0.35), cam: (S, t) => ({ at: [mix(-2.6, -1.6, t), 1.5, 18.4], look: [1.4, 1.35, 16], fov: 50 }) });

// ---------------------------------------------------------------- the song holds its breath
shot(bar(11), 'alone', { async setup(S) { await cast(S, [['v', 'nick', -2.4, -25, 180], ['d', 'dele', -2.4, -20.6, 180]]); S.byName.v.hide = true; S.me = S.byName.v.e.id; S.byName.v.c.yaw = 0; }, pre: 0.2, tick: cues([[1.04 - 0.35, press('d', 'ULT', 'v')]]), speed: (t) => (t < 1.12 ? 1 : 0.3),
  cam: (S, t) => { const v = S.byName.v.now, d = S.byName.d, k = t > 1.04; const h = d.f.bone('Head'); return k ? { at: [mix(h.x, v.x, 0.8), h.y + 0.3, mix(h.z, v.z, 0.8)], look: [h.x, h.y + 0.26, h.z], fov: 54, roll: Math.sin(t * 70) * 0.03 } : { at: [-2.4 + Math.sin(t * 2) * 0.05, 1.6, -25 + t * 0.25], look: [-2.4, 1.35, -20], fov: 46 }; },
  over: (g, t) => { bars(g, t < 1.04 ? 1 : 0); if (t < 1.04) fade(g, 0.35 + 0.3 * (Math.sin(t * 47) > 0.6)); if (t > 0.8 && t < 1.04) fade(g, 1); } });

// ---------------------------------------------------------------- everybody fights
const brawl = (list) => async (S) => { for (const [c, x, z] of list) await S.bot(c, c, x, z); };
shot(bar(12), 'brawl', { setup: brawl([['luke', 18, 15], ['abe', 20, 15], ['nick', 16.5, 17], ['valentino', 21.5, 17], ['elliot', 18.5, 19], ['dele', 20.5, 19], ['isaac', 16, 15]]), pre: 0.75, seed: 21, cam: (S, t) => ({ at: around([19, 0, 16.5], 9.5, mix(4.4, 2.8, t / 2), mix(-62, -8, t / 2.07)), look: [19, 1, 16.5], fov: 52 }), over: card('UP TO 8 FIGHTERS ONLINE', 0.02, 1.95, { y: 960, size: 130 }) });
shot(bar(13), 'bowling', { async setup(S) { await cast(S, [['h', 'luke', -12, 9.8, 90], ['a', 'abe', -4.5, 9.6, -90], ['b', 'dele', -2.6, 10.2, -90], ['c', 'elliot', -0.9, 9.5, -90]]); }, pre: 0.05, tick: cues([[0, press('h', 'S2', 'a')], [0.95, press('h', 'S2', 'c')]]), speed: slow(0.55, 0.95, 0.4), cam: (S, t) => ({ at: [S.byName.h.now.x + mix(5.4, 4, t / 2), 1, 13.6], look: [S.byName.h.now.x + 0.8, 1.3, 9.8], fov: 58 }) });
shot(bar(14), 'meteor', { async setup(S) { await cast(S, [['h', 'nick', 19, 10.5, 0], ['a', 'luke', 19.4, 17.4, 180], ['b', 'isaac', 17.6, 17.6, 180], ['c', 'valentino', 20.8, 18.2, 180], ['d', 'abe', 18.6, 19, 180]]); }, pre: 0.02, tick: cues([[0.02, press('h', 'S2', 'a')]]), speed: (t) => (t < 0.45 ? 0.75 : t < 0.75 ? 0.5 : t < 1.02 ? 1 : 0.38), cam: (S, t) => { const h = S.byName.h.now; return { at: [mix(12.6, 13.6, t / 2), 1.1, mix(23.4, 22.4, t / 2)], look: [mix(h.x, 19, 0.4), mix(h.y + 1.2, 1.4, t > 1 ? 0.6 : 0.1), mix(h.z, 17, 0.35)], fov: 58 }; }, over: card('PLAY IN YOUR BROWSER', 0.02, 0.95, { y: 960, size: 130 }) });
shot(bar(15), 'free kick', { async setup(S) { await cast(S, [['h', 'abe', 12.4, 18.8, 90], ['v', 'valentino', 24.6, 18.8, -90]]); }, pre: 0.1, tick: cues([[-0.05, press('h', 'S1', 'v')], [0.36, press('v', 'S1', 'h')], [0.9, press('h', 'S1', 'v')], [1.2, hold('v', 'BLOCK')]]), speed: (t) => (t > 0.45 && t < 0.95 ? 0.45 : 1), cam: (S, t) => (t < 1.03 ? { at: [26.9, 1.7, mix(20.9, 20.2, t)], look: [18, 1.1, 18.8], fov: 46 } : { at: [10.4, 1.9, 20.6], look: [20, 1, 18.7], fov: 48 }) });
shot(bar(16), 'recital', { async setup(S) { await cast(S, [['h', 'elliot', -16, 19, 0], ...[['a', 'luke'], ['b', 'abe'], ['c', 'nick'], ['d', 'dele'], ['e', 'valentino']].map(([n, c], i) => [n, c, -16 + Math.sin(i * 1.257) * 2.7, 19 + Math.cos(i * 1.257) * 2.7, i * 72 + 180])]); }, pre: 0.1, tick: cues([[-0.05, press('h', 'S1')], [1.12, press('h', 'S1')]]), speed: slow(0.3, 0.85, 0.3), cam: (S, t) => ({ at: around([-16, 0, 19], mix(6, 9, t / 2), mix(4.6, 6.4, t / 2), mix(10, 55, t / 2)), look: [-16, 1, 19], fov: 52 }), over: card('PRIVATE ROOMS FOR FRIENDS', 0.02, 1.95, { y: 960, size: 130 }) });
shot(bar(17), 'blink', { async setup(S) { await cast(S, [['h', 'dele', -8, 20, 90], ['a', 'isaac', 1.6, 20, -90]]); }, pre: 0.05, tick: cues([[0.05, press('h', 'S1', 'a')], [0.24, hold('h', 'ATTACK')], [1.35, hold('h', null)], [1.4, press('h', 'S2', 'a')]]), cam: (S, t) => ({ at: [mix(-3, 1, ease((t - 0.05) / 0.25)), 1.35, mix(24.6, 23.6, t / 2)], look: [mix(-7, 1.2, ease((t - 0.05) / 0.2)), 1.2, 20], fov: 52 }) });
shot(bar(18), 'chase', { async setup(S) { await S.add('h', 'isaac', 0, 24, 180); await S.bot('a', 'abe', 1.6, 10); await S.bot('b', 'elliot', -2, 9); await S.bot('c', 'luke', 3.5, 7); }, pre: 0.3, seed: 8, tick(S, t) { const { h, a } = S.byName; S.go(h, 0, -1); if (t > 0.2 && !h.q1) { h.q1 = 1; S.press(h, 'DASH'); } if (t > 0.85 && !h.q2) { h.q2 = 1; S.aim(h, a); S.press(h, 'S1'); } if (t > 1.5) { S.aim(h, a); h.c.buttons = BTN.ATTACK; } }, cam: (S, t) => { const h = S.byName.h.now; return { at: [h.x + 0.75, h.y + 2.3, h.z + 4.7], look: [h.x + 0.3, h.y + 1.2, h.z - 5], fov: t > 0.2 && t < 0.5 ? 76 : 68 }; } });

// ---------------------------------------------------------------- one against six
const six = ['luke', 'abe', 'nick', 'valentino', 'elliot', 'dele'];
shot(bar(19), 'and isaac', { async setup(S) { await S.add('isaac', 'isaac', 0, 11.4, 0); for (const [i, c] of six.entries()) await S.add(c, c, (i - 2.5) * 1.7, 19.5 - Math.abs(i - 2.5) * 0.5, 180); S.byName.isaac.charged = true; }, pre: 1, tick(S) { for (const c of six) S.go(S.byName[c], 0, -0.16); }, cam: (S, t) => ({ at: [mix(0.9, 0.5, t / 2), mix(1.2, 1.5, t / 2), mix(8.7, 9.5, ease(t / 2))], look: [0.15, 1.62, 13], fov: 50 }), over: many((g) => bars(g), card('AND THEN THERE’S ISAAC', 0.02, 1.5, { y: 960, size: 140 })) });
const F = (n, beat = 0) => bar(20) + (n * 4 + beat) * BEAT;
shot(F(0), 'one slash', { async setup(S) { await cast(S, [['h', 'isaac', -8.5, 13, 90], ['a', 'luke', -2, 13.2, -90], ['b', 'abe', 0.2, 12.7, -90], ['c', 'nick', 2.2, 13.3, -90]]); weak('a', 'b', 'c')(S, S.byName); S.me = S.byName.h.e.id; }, pre: 0.05, tick: cues([[0.05, press('h', 'S1', 'a')], [0.5, press('h', 'S1', 'c')]]), speed: (t) => (t < 0.3 ? 1 : t < 1.9 ? 0.32 : 0.7), cam: (S, t) => ({ at: [mix(3.4, 6.2, t / 3), mix(0.7, 1.2, t / 3), mix(17.5, 18.8, t / 3)], look: [mix(-3, 1.2, ease(t / 1.4)), 1.4, 13], fov: 54 }) });
shot(F(1, 2), 'behind', { async setup(S) { await cast(S, [['h', 'isaac', 7, 21, -90], ['a', 'valentino', 0, 21, 90]]); weak('a')(S, S.byName); S.me = S.byName.h.e.id; }, pre: 0.02, tick: cues([[0.05, press('h', 'S2', 'a')]]), speed: slow(0.28, 0.75, 0.3), cam: (S, t) => ({ at: [mix(3.1, 2.4, t), 1.4, mix(23.4, 23, t)], look: [-0.4, 1.35, 21], fov: 50 }) });
const quick = (n, beat, name, h, a, move, spot, cam, o = {}) => shot(F(n, beat), name, { async setup(S) { const [x, z] = spot, gap = o.gap ?? 2; await cast(S, [['h', h, x, z, 90], ['a', a, x + gap, z, -90]]); weak('a')(S, S.byName); S.me = S.byName.h.e.id; }, pre: o.pre ?? 0.2, tick: cues([[-(o.lead ?? 0.12), press('h', move, 'a')]]), speed: o.speed ?? (() => 0.7), cam });
quick(2, 2, 'ko luke', 'elliot', 'luke', 'S1', [-17, 18], (S, t) => ({ at: around([-16, 0, 18], 5, 1.1, 20 + t * 30), look: [-16, 1.3, 18], fov: 52 }), { lead: 0.3, pre: 0.35 });
quick(2, 3, 'ko nick', 'abe', 'nick', 'S2', [17, 17], (S, t) => ({ at: around([19, 0, 17], 5, 0.8, -20 - t * 30), look: [19, 1.2, 17], fov: 54 }), { lead: 0.15, gap: 3 });
quick(3, 0, 'ko dele', 'valentino', 'dele', 'S2', [16, -10], (S, t) => ({ at: around([17.4, 0, -10], 4.6, 1.3, 25 - t * 30), look: [17.4, 1.3, -10], fov: 52 }), { lead: 0.18, pre: 0.25 });
quick(3, 1, 'ko elliot', 'dele', 'elliot', 'S2', [-2, -20], (S, t) => ({ at: around([-0.5, 0, -20], 5, 1.2, -15 + t * 30), look: [-0.5, 1.3, -20], fov: 54 }), { lead: 0.22, pre: 0.25, gap: 2.8 });
quick(3, 2, 'ko abe', 'luke', 'abe', 'S1', [-1, 13], (S, t) => ({ at: around([0, 0, 13], 6.4, 0.9, 10 - t * 25), look: [0, 1.5, 13], fov: 54 }), { lead: 0.34, pre: 0.4, speed: () => 0.8 });
shot(F(4), 'everything', { async setup(S) { await S.add('isaac', 'isaac', -16, 19, 0); S.me = S.byName.isaac.e.id; for (const [i, c] of six.entries()) { const a = i / 6 * Math.PI * 2; await S.add(c, c, -16 + Math.sin(a) * 4.6, 19 + Math.cos(a) * 4.6, a / RAD + 180); } S.byName.isaac.charged = true; }, pre: 0.6,
  tick: cues([[0, (S, A) => { S.press(A.luke, 'S1'); S.press(A.elliot, 'S1'); }], [0.14, (S, A) => { S.press(A.nick, 'S2'); S.press(A.dele, 'S2'); }], [0.3, (S, A) => { S.press(A.abe, 'S1'); S.press(A.valentino, 'S2'); }], [1.05, (S, A) => { S.press(A.isaac, 'S2', A.luke); }], [1.55, (S, A) => { weak(...six)(S, A); A.isaac.c.yaw = 0; S.press(A.isaac, 'S1'); }], [2.05, (S, A) => { for (const c of six) if (!A[c].e.p.dead) { A[c].e.p.hp = 0; } }]]),
  speed: (t) => (t < 1.9 ? 0.85 : t < 3.3 ? 0.3 : 0.6), cam: (S, t) => ({ at: around([-16, 0, 19], mix(8.8, 11.5, ease(t / 4)), mix(2.2, 8, ease(t / 4)), mix(50, 132, t / 4.1)), look: [-16, 1.2, 19], fov: 56 }), over: (g, t) => fade(g, (t - 3.85) / 0.28, '#fff') });

// ---------------------------------------------------------------- the title
const title = (g, t) => { const k = out(t / 0.16), s = 1 + 0.9 * (1 - k) + t * 0.006; word(g, 'NICKTOWN', 960, 300, 250, { fill: PALE, block: '#7d1f1a', depth: 0.06, scale: s, alpha: cl(t * 12) }); const q = out((t - BEAT) / 0.16); if (t > BEAT) word(g, 'BATTLEGROUNDS', 960, 455, 150, { fill: AMBER, block: '#5b2a00', depth: 0.06, scale: 1 + 0.9 * (1 - q), alpha: cl((t - BEAT) * 12) }); };
shot(F(6), 'title', { async setup(S) { for (const [i, c] of [...six.slice(0, 3), 'isaac', ...six.slice(3)].entries()) { const a = await S.add(c, c, (i - 3) * 1.28, 9 - Math.abs(i - 3) * 0.2 + (c === 'isaac' ? 0.5 : 0), 0); a.win = c === 'isaac'; a.charged = true; } }, pre: 1.2, clock: 100,
  cam: (S, t) => ({ at: [mix(-1.3, 1.3, t / 8.4), 1.5, mix(16.4, 15.7, t / 8.4)], look: [0, 1.95, 9], fov: 42 }),
  over: (g, t) => { fade(g, 1 - t / 0.25, '#fff'); title(g, t); if (t > 4 * BEAT) word(g, 'Fight your friends, right in your browser', 960, 1000, 60, { block: NIGHT, alpha: cl((t - 4 * BEAT) * 6) }); fade(g, (t - 7.3) / 0.9);
    if (t > 4.2) { g.save(); g.globalAlpha = cl((t - 4.2) * 2) * cl((8.2 - t) * 3); g.fillStyle = PALE; g.textAlign = 'center'; g.font = '26px "Public Sans Variable", sans-serif'; g.shadowColor = '#000'; g.shadowBlur = 8; g.fillText('Music: “Rocket” by Kevin MacLeod (incompetech.com), licensed under Creative Commons: By Attribution 4.0', 960, 1052); g.restore(); } } });

const END = F(8) + 4.25, f = (t) => Math.round(t * 60);
S_.sort((a, b) => a.start - b.start);
export const SHOTS = S_.map((s, i) => { const n = f(S_[i + 1]?.start ?? END) - f(s.start); return { ...s, first: f(s.start), dur: n / 60 }; });
