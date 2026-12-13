// The character select (src/select.c) before a Futnet match, and each side playing
// its own character's art (src/play_chars.c): Codex's complete sheets for all four.
import { test } from 'node:test';
import { assert, matchGolden, bootToTitle, settle, startGame, served, at, TITLE, PLAY, SELECT, EXHIBITION, YOU, CPU } from './helpers.mjs';
import { fullTiles, CHARACTERS } from '../tools/player-art.mjs';
import { asciiTile } from '../tools/tile-art.mjs';

const toSelect = () => { const e=settle(bootToTitle().tap('START'),EXHIBITION); return settle(e.tap('START'),SELECT); };
const oam = (e, k) => ({ y: e.read8(0xFE00 + k * 4), x: e.read8(0xFE00 + k * 4 + 1), tile: e.read8(0xFE00 + k * 4 + 2), prop: e.read8(0xFE00 + k * 4 + 3) });
const tileBytes = (id, from, n) => Buffer.from(fullTiles(id).slice(from, from + n).flatMap((t) => asciiTile(t)));

test('FUTNET on the title goes to the character select: four avatars, the first chosen', () => {
  const e = toSelect();
  e.idle(20);
  matchGolden(e, 'select');
  for (let k = 0; k < 4; k++) {
    assert.equal(oam(e, k * 2).tile, 32 + k * 4, `${CHARACTERS[k]}'s avatar, left`);
    assert.equal(oam(e, k * 2 + 1).tile, 32 + k * 4 + 2, 'and right');
    assert.equal(oam(e, k * 2).prop & 7, k, 'in its own palette');
  }
  assert.equal(e.v('sel_cursor'), 0);
});

test('LEFT/RIGHT choose (round the ends); A plays it against one of the other three; B goes back', () => {
  const e = toSelect();
  e.tap('RIGHT').tap('RIGHT');
  assert.equal(e.v('sel_cursor'), 2);
  e.tap('LEFT').tap('LEFT').tap('LEFT');
  assert.equal(e.v('sel_cursor'), 3, 'round to the last');
  e.tap('A');
  assert.equal(at(e, 'pl_char', YOU), 3);
  assert.notEqual(at(e, 'pl_char', CPU), 3, 'the CPU another');
  settle(e, PLAY, 'the match');
  const b = toSelect();
  settle(b.tap('B'), EXHIBITION, 'back to Exhibition setup');
});

test('each side plays its own character: your art all of it, the CPU\'s over the front views and in bank 0', () => {
  for (const [you, cpu] of [[3, 2], [1, 0]]) {
    const e = served(startGame(undefined, 4242, [you, cpu]));
    const v = e.snapshot().vram, b1 = 0x2000;
    const Y = CHARACTERS[you], C = CHARACTERS[cpu];
    assert.deepEqual(Buffer.from(v.subarray(b1, b1 + 80 * 16)), tileBytes(Y, 0, 80), `${Y}'s back views`);
    assert.deepEqual(Buffer.from(v.subarray(b1 + 80 * 16, b1 + 160 * 16)), tileBytes(C, 80, 80), `${C}'s front views`);
    assert.deepEqual(Buffer.from(v.subarray(b1 + 224 * 16, b1 + 248 * 16)), tileBytes(Y, 224, 24), `${Y}'s side runs`);
    assert.deepEqual(Buffer.from(v.subarray(176 * 16, 192 * 16)), tileBytes(C, 224, 16), `${C}'s side runs, bank 0`);
    assert.deepEqual(Buffer.from(v.subarray(244 * 16, 250 * 16)), tileBytes(C, 160, 6), `${C} lying, bank 0`);
  }
});
