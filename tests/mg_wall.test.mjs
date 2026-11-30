// TARGET WALL (src/play_mini.c): the match, alone, its net a wall with six panels.
// The ball comes back off the wall to you; the lit panel scores, hits in a row
// more; a miss serves again; a 60 second clock.
import { test } from 'node:test';
import { assert, matchGolden, FRAME_LIMIT, px, set16, at, placeBall, YOU, CPU, PHASE_SERVE, PHASE_RALLY } from './helpers.mjs';
import { startMinigame, goLive, toResults, MG, MG_PH, MG_RUN } from './mg_helpers.mjs';

const PM_WALL = 3, NO_PANEL = 0xFF;

function readDetail(e) {
  const base = e.symbols.addr('mg_detail');
  let s = '';
  for (let i = 0; i < 20 && e.read8(base + i); i++) s += String.fromCharCode(e.read8(base + i));
  return s;
}

/** Live, mid-rally: your shot on its way to the wall from (x, 120), `z` px up, at the wall next frame or two. */
function shotAt(e, x, z, vy = -40) {
  e.write8(e.symbols.addr('phase'), PHASE_RALLY);
  e.write8(e.symbols.addr('last_touch'), YOU);
  placeBall(e, x, 115);
  set16(e, 'ball_z', z * 16);
  set16(e, 'ball_vx', 0);
  set16(e, 'ball_vy', vy);
  set16(e, 'ball_vz', 0);
  e.idle(3);
}

test('TARGET WALL is the match at a wall: alone, the CPU not drawn, a panel lit', () => {
  const e = startMinigame(MG.WALL);
  assert.equal(e.v('play_mode'), PM_WALL);
  assert.equal(e.v('cpu_idle'), 1, 'the CPU stands aside');
  goLive(e);
  e.idle(10);
  assert.equal(e.v('wall_lit'), 4, 'the middle of the bottom row first');
  assert.equal(e.v('server'), YOU);
  assert.equal(e.v('phase'), PHASE_SERVE, 'you serve');
  matchGolden(e, 'wall-live');
});

test('the lit panel scores (more in a row, a ball on fire one more), flashes, and another lights', () => {
  const e = startMinigame(MG.WALL);
  goLive(e);
  e.idle(4);
  shotAt(e, 80, 16);  // the bottom row's middle: lit
  assert.equal(e.v('wall_hit_panel'), 4);
  assert.equal(e.v('wall_points', 'u16'), 1);
  assert.equal(e.v('wall_hits'), 1);
  assert.equal(e.v('wall_mult'), 2, 'two in a row scores two');
  assert.equal(e.v('wall_lit'), NO_PANEL, 'flashing');
  matchGolden(e, 'wall-hit');
  e.until((ee) => ee.v('wall_lit') !== NO_PANEL, 40, 'another lit');
  assert.notEqual(e.v('wall_lit'), 4);
  // Back off the wall: toward you at three quarters of its pace, the wall's shot.
  assert.ok(e.v('ball_vy', 'i16') > 0 && e.v('ball_vy', 'i16') <= 30, `coming back (${e.v('ball_vy', 'i16')})`);
  assert.equal(e.v('last_touch'), CPU);
  assert.ok(px(e.v('ball_y', 'i16')) >= 112, 'in your half');
  // The next lit one, on fire: the multiplier and one more.
  const lit = e.v('wall_lit');
  const x = [30, 80, 130][lit % 3], z = lit < 3 ? 45 : 16;
  e.write8(e.symbols.addr('ball_power'), 1);
  shotAt(e, x, z);
  assert.equal(e.v('wall_hit_panel'), lit);
  assert.equal(e.v('wall_points', 'u16'), 1 + 2 + 1);
  assert.equal(e.v('wall_mult'), 3);
  // Off the panels (the tin's over it, the panels under the bricks above): the run's over.
  e.write8(e.symbols.addr('ball_power'), 0);
  e.until((ee) => ee.v('wall_lit') !== NO_PANEL, 40, 'lit again');
  shotAt(e, 80, 34);  // between the rows
  assert.equal(e.v('wall_hit_panel'), NO_PANEL);
  assert.equal(e.v('wall_mult'), 1, 'back to one');
  assert.equal(e.v('wall_points', 'u16'), 4, 'nothing scored');
});

test('under the tin is the net; a miss ends the run and you serve again', () => {
  const e = startMinigame(MG.WALL);
  goLive(e);
  e.idle(4);
  e.write8(e.symbols.addr('wall_mult'), 3);
  shotAt(e, 80, 4);
  assert.equal(e.v('ball_netted'), 1, 'the tin');
  e.until((ee) => ee.v('goal_timer'), 120, 'the point');
  assert.equal(at(e, 'score', CPU), 1, 'a miss');
  assert.equal(e.v('wall_mult'), 1);
  e.until((ee) => !ee.v('goal_timer'), 140, 'the next ball');
  assert.equal(e.v('phase'), PHASE_SERVE);
  assert.equal(e.v('server'), YOU, 'you serve every ball');
});

test('the AI plays it (rebounds, hits), inside the frame budget; the clock ends it, to the results', () => {
  const e = startMinigame(MG.WALL);
  goLive(e);
  e.write8(e.symbols.addr('you_ai'), 1);
  let peak = 0;
  for (let f = 0; f < 1500; f++) {
    e.idle(1);
    if (e.lastFrameCycles > peak) peak = e.lastFrameCycles;
  }
  assert.ok(e.v('wall_shots') >= 8, `shots at the wall (${e.v('wall_shots')})`);
  assert.ok(e.v('wall_hits') >= 1, `a lit panel hit (${e.v('wall_hits')})`);
  assert.ok(peak < FRAME_LIMIT, `peak ${peak} < ${FRAME_LIMIT}`);
  e.write8(e.symbols.addr('wall_time'), 1);
  e.write8(e.symbols.addr('wall_tick'), 50);
  e.until((ee) => ee.v('mg_run') === MG_RUN.OVER, 20, 'the clock');
  assert.equal(e.v('mg_score', 'u16'), e.v('wall_points', 'u16'));
  assert.match(readDetail(e), /^TARGETS \d+ OF \d+$/);
  toResults(e);
  assert.equal(e.v('mg_phase'), MG_PH.RESULT);
});
