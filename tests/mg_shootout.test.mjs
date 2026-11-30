// SHOOTOUT (src/futsal_mini.c, FM_SHOOTOUT): penalties on the futsal engine. Yours
// from the spot at the top goal with futsal's own shot, a red in goal (its dive is
// futsal's slide); then its kick at the bottom goal, you in goal. Five each, then
// sudden death; it stops once one side can't catch up. Your goals and saves score.
import { test } from 'node:test';
import { assert, matchGolden, FRAME_LIMIT, px, at } from './helpers.mjs';
import { startMinigame, goLive, toResults, MG, MG_PH, MG_RUN } from './mg_helpers.mjs';

const FM_SHOOTOUT = 2;
const SO_YOU = 0, SO_YOU_FLIGHT = 1, SO_CPU = 2, SO_CPU_FLIGHT = 3, SO_PAUSE = 4;
const GOAL = 1, SAVED = 2, MISS = 3;

function readDetail(e) {
  const base = e.symbols.addr('mg_detail');
  let s = '';
  for (let i = 0; i < 20 && e.read8(base + i); i++) s += String.fromCharCode(e.read8(base + i));
  return s;
}
/** Your kick: A held `frames` with `side` (or none), then let go; until it's called. */
function shoot(e, side, frames = 26) {
  for (let f = 0; f < frames; f++) e.hold(side ? `${side}+A` : 'A', 1);
  e.hold('', 1);  // let go: the shot
  e.until((ee) => ee.v('so_phase') === SO_PAUSE, 120, 'the call');
  return e.v('so_result');
}
/** Its kick: dive `side` ('LEFT', 'RIGHT', '' to stay) as it's struck; until it's called. */
function keep(e, side) {
  e.until((ee) => ee.v('so_phase') === SO_CPU_FLIGHT, 200, 'its kick');
  e.hold(side ? `${side}+A` : 'A', 1);
  e.hold('', 1);
  e.until((ee) => ee.v('so_phase') === SO_PAUSE, 120, 'the call');
  return e.v('so_result');
}
const next = (e) => e.until((ee) => ee.v('so_phase') !== SO_PAUSE, 120, 'the next kick');

test('SHOOTOUT is the futsal engine: you on the spot, a red in goal', () => {
  const e = startMinigame(MG.SHOOTOUT);
  assert.equal(e.v('fs_mode'), FM_SHOOTOUT);
  assert.equal(e.v('fs_show'), 0x05, 'you and one red');
  goLive(e);
  assert.equal(e.v('so_phase'), SO_YOU);
  assert.equal(e.v('fs_owner'), 0, 'your ball');
  e.idle(4);
  matchGolden(e, 'shootout-aim');
  // Pinned to the spot: the d-pad doesn't walk you off it.
  const x = at(e, 'fs_pl_x', 0, 'i16');
  e.hold('LEFT', 20);
  assert.equal(at(e, 'fs_pl_x', 0, 'i16'), x);
});

test('the keeper commits to its guess as you strike: the right way saves, the wrong way concedes', () => {
  for (const [guess, side, want] of [[-1, 'LEFT', SAVED], [1, 'LEFT', GOAL], [0, 'RIGHT', GOAL]]) {
    const e = startMinigame(MG.SHOOTOUT);
    goLive(e);
    e.write8(e.symbols.addr('so_dir'), guess & 255);
    const r = shoot(e, side);
    assert.equal(r, want, `guessed ${guess}, shot ${side}`);
    if (want === GOAL) assert.equal(at(e, 'score', 0), 1);
  }
});

test('in goal: dive the way it goes and save it; the wrong way, it\'s in', () => {
  for (const [right, want] of [[true, SAVED], [false, GOAL]]) {
    const e = startMinigame(MG.SHOOTOUT);
    goLive(e);
    e.write8(e.symbols.addr('so_dir'), 0);
    shoot(e, 'LEFT');
    next(e);
    assert.equal(e.v('so_phase'), SO_CPU);
    e.write8(e.symbols.addr('so_cpu_aim'), 0);  // its kick: to your left
    e.write8(e.symbols.addr('so_cpu_power'), 31);
    const r = keep(e, right ? 'LEFT' : 'RIGHT');
    if (want === SAVED) {
      assert.equal(r, SAVED);
      assert.equal(e.v('so_saves'), 1);
    } else assert.notEqual(r, SAVED, 'in, or off the post: not saved');
  }
});

test('a full shootout ends once it\'s settled, to the results; inside the frame budget', () => {
  const e = startMinigame(MG.SHOOTOUT);
  goLive(e);
  let peak = 0;
  const step = (keys) => { e.hold(keys, 1); if (e.lastFrameCycles > peak) peak = e.lastFrameCycles; };
  for (let f = 0; f < 8000 && e.v('mg_run') === MG_RUN.LIVE; f++) {
    const ph = e.v('so_phase');
    if (ph === SO_YOU) {
      e.write8(e.symbols.addr('so_dir'), 1);  // it guesses right: you go left
      for (let k = 0; k < 26; k++) step('LEFT+A');
      step('');
    } else if (ph === SO_CPU_FLIGHT && !e.v('so_dived')) {
      const a = e.v('so_cpu_aim');
      step(a === 0 ? 'LEFT+A' : a === 2 ? 'RIGHT+A' : 'A');
    } else step('');
  }
  assert.equal(e.v('mg_run'), MG_RUN.OVER);
  assert.ok(at(e, 'score', 0) > at(e, 'score', 1), 'you win');
  assert.equal(e.v('mg_won'), 1);
  assert.match(readDetail(e), /^YOU \d+ - \d+ CPU$/);
  assert.equal(e.v('mg_score', 'u16'), at(e, 'score', 0) + e.v('so_saves'));
  assert.ok(e.v('so_taken') <= 5, 'settled inside the five (your kicks)');
  assert.ok(peak < FRAME_LIMIT, `peak ${peak} < ${FRAME_LIMIT}`);
  toResults(e);
  assert.equal(e.v('mg_phase'), MG_PH.RESULT);
});
