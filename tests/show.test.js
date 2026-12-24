import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHARACTERS, CHARACTER_IDS } from '../shared/characters.js';
import { MOVES } from '../shared/moves.js';

const show = readFileSync(new URL('../client/show.js', import.meta.url), 'utf8'), server = ['room', 'combat', 'projectiles'].map((f) => readFileSync(new URL(`../server/${f}.js`, import.meta.url), 'utf8')).join('\n');

test('every move a player can start has its own effect', () => {
  for (const id of Object.keys(MOVES)) if (id !== 'valentino1b') assert.match(show, new RegExp(`case '${id}':`), id); // the counter's effect comes from its event
  assert.match(show, /case 'counter':/);
});
test('every event the server sends has an effect', () => {
  const sent = new Set([...server.matchAll(/(?:room|this)\.event\('(\w+)'/g)].map((m) => m[1]));
  assert.ok(sent.size >= 9); for (const e of sent) assert.match(show, new RegExp(`case '${e}':`), e);
});
test('every fighter has effect colours and nobody is called a creep', () => {
  for (const id of CHARACTER_IDS) { assert.match(show, new RegExp(`${id}: \\['#`), id); assert.doesNotMatch(CHARACTERS[id].title, /creep/i); }
});
