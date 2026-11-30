// BALL MACHINE (src/play_mini.c): the match, the CPU a machine at the far end
// feeding you the match's own shots. Return them in: a point, three in the gold
// ring; three misses end it.
import { test } from 'node:test';
import { assert, matchGolden, FRAME_LIMIT, px, set16, at, placeBall, placePlayer, YOU, CPU, PHASE_SERVE, PHASE_RALLY } from './helpers.mjs';
import { startMinigame, goLive, toResults, MG, MG_PH, MG_RUN } from './mg_helpers.mjs';

const PM_MACHINE = 1;

function readDetail(e) {
  const base = e.symbols.addr('mg_detail');
  let s = '';
  for (let i = 0; i < 20 && e.read8(base + i); i++) s += String.fromCharCode(e.read8(base + i));
  return s;
}
/** Live, until the machine's next ball is on its way. */
function nextFeed(e) {
  const n = e.v('wall_shots');
  return e.until((ee) => ee.v('wall_shots') !== n, 200, 'a ball fed');
}

test('BALL MACHINE is the match: the machine at the far end feeds the match\'s shots', () => {
  const e = startMinigame(MG.MACHINE);
  assert.equal(e.v('play_mode'), PM_MACHINE);
  assert.equal(e.v('cpu_idle'), 1);
  goLive(e);
  assert.equal(e.v('phase'), PHASE_SERVE, 'waiting on the machine');
  nextFeed(e);
  assert.equal(e.v('phase'), PHASE_RALLY);
  assert.equal(e.v('last_touch'), CPU, 'the machine\'s ball, as the CPU\'s');
  assert.ok(e.v('ball_vy', 'i16') > 0, 'coming to you');
  assert.equal(at(e, 'pl_shots', CPU), 1);
  e.idle(8);
  matchGolden(e, 'mg-machine-firing');
  // It lands in your half (the match's trace says where).
  assert.equal(at(e, 'meet_out', YOU), 0);
});

test('returned in: a point; in the gold ring, three', () => {
  const e = startMinigame(MG.MACHINE);
  goLive(e);
  nextFeed(e);
  // Your return, as if struck: over the net into the far half, the ring where it lands.
  for (const [inRing, pts] of [[false, 1], [true, 4]]) {
    e.write8(e.symbols.addr('last_touch'), YOU);
    e.write8(e.symbols.addr('ring_judged'), 0);
    placeBall(e, 60, 60);
    set16(e, 'ball_z', 4 * 16);
    set16(e, 'ball_vx', 0);
    set16(e, 'ball_vy', -4);
    set16(e, 'ball_vz', -4);
    e.write8(e.symbols.addr('holder'), CPU);
    e.write8(e.symbols.addr('ball_landings'), 0);
    e.write8(e.symbols.addr('ring_x'), inRing ? 60 : 130);
    e.write8(e.symbols.addr('ring_y'), 58);
    e.until((ee) => ee.v('goal_timer'), 200, 'the point');
    assert.equal(at(e, 'score', YOU), pts === 1 ? 1 : 2);
    assert.equal(e.v('ring_hit'), inRing ? 1 : 0);
    assert.equal(e.v('wall_points', 'u16'), pts);
    nextFeed(e);
  }
});

test('three misses end it, to the results', () => {
  const e = startMinigame(MG.MACHINE);
  goLive(e);
  for (let k = 1; k <= 3; k++) {
    nextFeed(e);
    e.until((ee) => ee.v('goal_timer'), 400, `miss ${k}`);
    assert.equal(e.v('wall_misses'), k);
  }
  assert.equal(e.v('mg_run'), MG_RUN.OVER);
  assert.equal(readDetail(e), 'RETURNS 0 OF 3');
  toResults(e);
  assert.equal(e.v('mg_phase'), MG_PH.RESULT);
});

test('the AI returns the machine\'s balls inside the frame budget', () => {
  const e = startMinigame(MG.MACHINE);
  goLive(e);
  e.write8(e.symbols.addr('you_ai'), 1);
  let peak = 0;
  for (let f = 0; f < 1500 && e.v('mg_run') === MG_RUN.LIVE; f++) {
    e.idle(1);
    if (e.lastFrameCycles > peak) peak = e.lastFrameCycles;
  }
  assert.ok(e.v('wall_hits') >= 4, `returned in (${e.v('wall_hits')} of ${e.v('wall_shots')})`);
  assert.ok(peak < FRAME_LIMIT, `peak ${peak} < ${FRAME_LIMIT}`);
});
