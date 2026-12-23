import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHARACTER_IDS } from '../shared/characters.js';
import { MOVES } from '../shared/moves.js';

const SHARED = ['idle', 'walk', 'run', 'jump', 'fall', 'land', 'dash', 'punch_l', 'punch_r', 'uppercut', 'kick_finish', 'block', 'hit', 'stunned', 'down', 'getup', 'ko', 'win', 'jumpscare'];
for (const id of CHARACTER_IDS) {
  test(`${id}'s model has every move and stays small`, () => {
    const b = readFileSync(new URL(`../client/public/models/${id}.glb`, import.meta.url)); assert.ok(b.length < 1.5e6, String(b.length));
    const g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()), clips = g.animations.map((a) => a.name);
    const own = Object.entries(MOVES).filter(([k]) => k.startsWith(id)).map(([, m]) => m.anim);
    for (const c of [...SHARED, ...own]) assert.ok(clips.includes(c), `${id} is missing ${c}`);
    for (const n of ['Head', 'Jaw', 'UpperTorso', 'LowerTorso', 'LeftHand', 'RightFoot']) assert.ok(g.nodes.some((o) => o.name === n), n);
  });
}
