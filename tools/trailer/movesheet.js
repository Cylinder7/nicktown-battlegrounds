import { BTN } from '../../shared/constants.js';
import { CHARACTER_IDS } from '../../shared/characters.js';

// One short clip per move, for checking what each looks like.
const side = (S, a, b, d = 6.2, h = 2.1) => { const p = S.byName.a.now, q = S.byName.b.now; return { at: [(p.x + q.x) / 2 + d, h, (p.z + q.z) / 2 + 1.5], look: [(p.x + q.x) / 2, 1.15, (p.z + q.z) / 2], fov: 48 }; };
const clip = (name, char, btn, gap, look, extra = {}) => ({
  name, dur: 1.5, pre: 0.4, look, seed: 5,
  async setup(S) { const a = await S.add('a', char, 6, 3.5, 180, 0); const b = await S.add('b', char === 'luke' ? 'nick' : 'luke', 6, 3.5 - gap, 0); a.e.p.y = 0; this.done = false; extra.setup?.(S, a, b); },
  tick(S, t) { const { a, b } = S.byName; if (extra.tick) return extra.tick(S, t, a, b); if (t >= 0.1 && !this.done) { this.done = true; S.aim(a, b); S.press(a, btn); } },
  cam: extra.cam ?? ((S) => side(S)),
});
export const MOVESHEET = [
  { name: 'combo', dur: 1.7, pre: 0.4, look: [0.22, 0.5, 0.78, 1.12], async setup(S) { const a = await S.add('a', 'isaac', 6, 3.5, 180), b = await S.add('b', 'nick', 6, 1.9, 0); S.aim(a, b); }, tick(S, t) { const { a, b } = S.byName; S.aim(a, b); a.c.buttons = t > 0.05 ? BTN.ATTACK : 0; }, cam: (S) => side(S) },
  ...CHARACTER_IDS.flatMap((c) => [
    clip(c + '1', c, 'S1', { abe: 8, nick: 8, dele: 9, isaac: 5 }[c] ?? 2.2, { luke: [0.3, 0.52, 0.6, 0.85], isaac: [0.2, 0.34, 0.5, 0.62], abe: [0.33, 0.45, 0.55, 0.7], nick: [0.36, 0.5, 0.65, 0.8], elliot: [0.35, 0.45, 0.55, 0.75], dele: [0.12, 0.2, 0.26, 0.4], valentino: [0.2, 0.35, 0.5, 0.7] }[c],
      c === 'valentino' ? { tick(S, t, a, b) { S.aim(a, b); S.aim(b, a); if (t > 0.1 && !a.d) { a.d = 1; S.press(a, 'S1'); } b.c.buttons = t > 0.35 && t < 0.4 ? BTN.ATTACK : 0; } } : {}),
    clip(c + '2', c, 'S2', { luke: 6, abe: 5, nick: 4.5, isaac: 8 }[c] ?? 2.4, { isaac: [0.2, 0.28, 0.4, 0.55], luke: [0.35, 0.5, 0.65, 0.8], abe: [0.25, 0.4, 0.5, 0.7], nick: [0.3, 0.55, 0.75, 0.95], valentino: [0.35, 0.5, 0.65, 0.8], elliot: [0.3, 0.55, 0.8, 1.05], dele: [0.3, 0.37, 0.45, 0.6] }[c]),
  ]),
  clip('ult', 'dele', 'ULT', 4, [0.2, 0.45, 0.55, 0.8]),
  clip('ko', 'isaac', 'S1', 3.5, [0.3, 0.4, 0.5, 0.8], { setup(S, a, b) { b.safe = false; b.e.p.hp = 1; } }),
  { name: 'guard', dur: 1.2, pre: 0.5, look: [0.1, 0.3, 0.6, 0.72], async setup(S) { const a = await S.add('a', 'luke', 6, 3.5, 180), b = await S.add('b', 'elliot', 6, 1.7, 0); b.c.buttons = BTN.BLOCK; }, tick(S, t) { const { a, b } = S.byName; S.aim(a, b); if (t > 0.5) b.e.p.guard = Math.min(b.e.p.guard, 3); a.c.buttons = t > 0 ? BTN.ATTACK : 0; }, cam: (S) => side(S) },
  { name: 'dash and charged', dur: 1.2, pre: 0.6, look: [0.05, 0.2, 0.3, 0.5], async setup(S) { const a = await S.add('a', 'valentino', 6, 5, 180), b = await S.add('b', 'isaac', 8, 1.5, 90); b.charged = true; }, tick(S, t) { const { a } = S.byName; S.go(a, 0, -1); if (t > 0.1 && !a.d) { a.d = 1; S.press(a, 'DASH'); } }, cam: () => ({ at: [12, 2.2, 3], look: [6, 1.1, 1.8], fov: 50 }) },
];
