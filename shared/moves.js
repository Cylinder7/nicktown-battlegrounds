// Every attack as data. Times are seconds from the start of the move.
// hits: { t, t1?, range, arc (degrees, 360 = all round), dmg, kb, up, stun, kind: hit|stun|down }
//   t1 makes the hit stay active from t to t1, hitting each person once.
// pierce: Valentino's Weave can't catch it.
// lunge: { t0, t1, speed } pushes the attacker forward.
export const MOVES = {
  p1: { anim: 'punch_l', dur: 0.36, chain: 0.27, scale: 0.55, upper: true, lunge: { t0: 0, t1: 0.12, speed: 4 },
    hits: [{ t: 0.12, range: 2.3, arc: 110, dmg: 4, kb: 2, up: 0, stun: 0.4 }] },
  p2: { anim: 'punch_r', dur: 0.36, chain: 0.27, scale: 0.55, upper: true, lunge: { t0: 0, t1: 0.12, speed: 4 },
    hits: [{ t: 0.12, range: 2.3, arc: 110, dmg: 4, kb: 2, up: 0, stun: 0.4 }] },
  p3: { anim: 'uppercut', dur: 0.4, chain: 0.3, scale: 0.5, upper: true, lunge: { t0: 0, t1: 0.12, speed: 4 },
    hits: [{ t: 0.14, range: 2.3, arc: 110, dmg: 5, kb: 2, up: 1.5, stun: 0.45 }] },
  p4: { anim: 'kick_finish', dur: 0.62, scale: 0.2, kick: true, lunge: { t0: 0.04, t1: 0.22, speed: 6 },
    hits: [{ t: 0.22, range: 2.5, arc: 110, dmg: 8, kb: 11, up: 5, stun: 0.8, kind: 'down' }] },

  isaac1: { anim: 'slash', dur: 0.5, pierce: true, cd: 6, scale: 0, ghost: true, lunge: { t0: 0.06, t1: 0.4, speed: 18 },
    hits: [{ t: 0.06, t1: 0.42, range: 1.7, arc: 360, dmg: 10, kb: 4, up: 3, stun: 0.5 }] },
  isaac2: { anim: 'ambush', dur: 0.65, cd: 11, scale: 0.1, behind: { t: 0.1, range: 14 },
    hits: [{ t: 0.28, range: 2.5, arc: 150, dmg: 8, kb: 1, up: 0, stun: 0.5, kind: 'stun' }] },
  luke1: { anim: 'pound', dur: 0.8, cd: 8, scale: 0.15, hits: [{ t: 0.4, range: 4.6, arc: 360, dmg: 16, kb: 7, up: 6, stun: 0.7, kind: 'down' }] },
  luke2: { anim: 'charge', dur: 0.9, cd: 9, scale: 0, armor: true, ghost: true, lunge: { t0: 0.14, t1: 0.74, speed: 14 },
    hits: [{ t: 0.14, t1: 0.76, range: 1.8, arc: 200, dmg: 14, kb: 15, up: 5, stun: 0.8, kind: 'down' }] },
  abe1: { anim: 'kick', dur: 0.6, cd: 5, scale: 0.2, proj: { t: 0.24, kind: 'soccer' } },
  abe2: { anim: 'slide', dur: 0.65, cd: 7, scale: 0, ghost: true, lunge: { t0: 0.04, t1: 0.48, speed: 14 },
    hits: [{ t: 0.04, t1: 0.5, range: 1.7, arc: 220, dmg: 12, kb: 3, up: 4, stun: 0.9, kind: 'down' }] },
  nick1: { anim: 'throw', dur: 0.6, cd: 5, scale: 0.4, upper: true, proj: { t: 0.26, kind: 'basket' } },
  nick2: { anim: 'dunk', dur: 1.4, cd: 9, scale: 0, slam: { rise: 10, fallAt: 0.42, fall: -24, recover: 0.25 }, lunge: { t0: 0, t1: 0.5, speed: 10 },
    hits: [{ slam: true, range: 4.2, arc: 360, dmg: 18, kb: 8, up: 5, stun: 0.7, kind: 'down' }] },
  valentino1: { anim: 'weave', dur: 0.75, cd: 8, scale: 0.4, counter: { t0: 0.03, t1: 0.62 }, hits: [] },
  valentino1b: { anim: 'counter', dur: 0.5, scale: 0.2, invuln: 0.4,
    hits: [{ t: 0.1, range: 3.2, arc: 360, dmg: 16, kb: 4, up: 2, stun: 1, kind: 'stun' }] },
  valentino2: { anim: 'spray', dur: 0.9, cd: 8, scale: 0.5, upper: true,
    hits: [0.2, 0.35, 0.5, 0.65].map((t) => ({ t, range: 5, arc: 60, dmg: 5, kb: 0.5, up: 0, stun: 0.12, slow: 2 })) },
  elliot1: { anim: 'blast', dur: 0.8, cd: 8, scale: 0.2, hits: [{ t: 0.35, range: 6, arc: 360, dmg: 12, kb: 16, up: 4, stun: 0.45 }] },
  elliot2: { anim: 'frenzy', dur: 1.15, cd: 8, scale: 0.6, upper: true,
    hits: [0, 1, 2, 3, 4, 5].map((i) => ({ t: 0.15 + i * 0.15, range: 2.9, arc: 130, dmg: 3.5, kb: i === 5 ? 8 : 0.8, up: i === 5 ? 3 : 0, stun: 0.3 })) },
  dele1: { anim: 'glitch', dur: 0.2, cd: 5, scale: 1, blink: { t: 0.05, dist: 8 }, hits: [] },
  dele2: { anim: 'burst', dur: 0.7, cd: 10, scale: 0.2, hits: [{ t: 0.28, range: 5.5, arc: 85, dmg: 12, kb: 0.5, up: 0, stun: 1.1, kind: 'stun' }] },

  ult: { anim: 'jumpscare', dur: 1.5, scale: 0, armor: true, scare: { t: 0.35, range: 6, arc: 130, dmg: 35, stun: 1.3 }, hits: [] },
};

export const PROJECTILES = {
  soccer: { speed: 27, up: 1.2, grav: 5, r: 0.4, dmg: 14, kb: 9, kbUp: 3, stun: 0.5, life: 1.6, bounce: 1 },
  basket: { speed: 20, up: 3, grav: 16, r: 0.42, dmg: 13, kb: 6, kbUp: 3, stun: 0.5, life: 2.4, bounce: 3 },
};
