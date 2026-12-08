// 2v2 futnet (docs/design/2v2-futnet-plan.md), built in phases. Phase 2: a doubles
// match draws four players, the partners in their teammates' art and palettes, in the
// sprites the bursts and the trail have in singles; singles draws as it did.
import { test } from 'node:test';
import { assert, matchGolden, bootToTitle, startGame, served, at, px, FRAME_LIMIT, YOU, CPU, CENTER_X, HALFWAY } from './helpers.mjs';

const OAM_PARTNER = 20, OAM_PARTNER_SHADOW = 11, PAL_YOU = 0, PAL_CPU = 2;
const oam = (e, k) => ({ y: e.read8(0xFE00 + k * 4), x: e.read8(0xFE00 + k * 4 + 1), tile: e.read8(0xFE00 + k * 4 + 2), prop: e.read8(0xFE00 + k * 4 + 3) });
const doubles = (seed = 4242) => {
  const t = bootToTitle();
  t.write8(t.symbols.addr('match_doubles'), 1);
  return startGame(t, seed);
};

test('doubles: four players, the partners across the middle from their teammates, the server\'s up at the net', () => {
  const e = served(doubles());
  assert.equal(e.v('n_players'), 4);
  assert.deepEqual([at(e, 'pl_char', 2), at(e, 'pl_char', 3)], [at(e, 'pl_char', YOU), at(e, 'pl_char', CPU)], 'in their teammates\' characters');
  for (const [i, t] of [[2, YOU], [3, CPU]]) {
    const x = px(at(e, 'pl_x', i, 'i16')), tx = px(at(e, 'pl_x', t, 'i16'));
    assert.equal(x - CENTER_X, CENTER_X - tx, `player ${i} mirrors ${t} across the middle`);
    const y = px(at(e, 'pl_y', i, 'i16'));
    assert.ok(t === YOU ? y > HALFWAY : y < HALFWAY, `player ${i} on its own side (${y})`);
  }
  assert.ok(px(at(e, 'pl_y', 2, 'i16')) < px(at(e, 'pl_y', YOU, 'i16')), 'your partner nearer the net while you serve');
  e.idle(2);
  for (const [k, pal] of [[0, PAL_YOU], [4, PAL_CPU]]) {
    for (let s = 0; s < 4; s++) {
      const o = oam(e, OAM_PARTNER + k + s);
      assert.ok(o.y > 0, `partner sprite ${k + s} shown`);
      assert.equal(o.prop & 7, pal, 'in the team\'s palette');
    }
  }
  for (let s = 0; s < 4; s++) assert.ok(oam(e, OAM_PARTNER_SHADOW + s).y > 0, `partner shadow sprite ${s} shown`);
  matchGolden(e, 'doubles-serve');
});

test('singles is two players, the bursts\' and trail\'s sprites still theirs', () => {
  const e = served(startGame());
  assert.equal(e.v('n_players'), 2);
  e.idle(2);
  for (let s = 0; s < 8; s++) assert.equal(oam(e, OAM_PARTNER + s).y, 0, `sprite ${OAM_PARTNER + s} free`);
});

test('doubles: a rally with four drawn stays inside the frame budget', () => {
  const e = served(doubles(0x1092));
  e.write8(e.symbols.addr('you_ai'), 1);
  let worst = 0;
  for (let f = 0; f < 1500; f++) {
    e.idle(1);
    worst = Math.max(worst, e.lastFrameCycles);
  }
  assert.ok(worst < FRAME_LIMIT, `worst frame ${worst}/${FRAME_LIMIT}`);
});
