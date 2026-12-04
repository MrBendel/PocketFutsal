// KEEPY-UPPY (src/play_mini.c, PM_JUGGLE): the match, alone. The ball's dropped to
// you; your strikes (A or B, by the ball's height a kick, a volley or a header) pop it
// up again in front of you (the match's control touch), the d-pad steering it. It
// touching down ends it. A point a touch, two a header.
import { test } from 'node:test';
import { assert, matchGolden, FRAME_LIMIT, px, at, YOU, PHASE_RALLY } from './helpers.mjs';
import { startMinigame, goLive, toResults, MG, MG_PH, MG_RUN } from './mg_helpers.mjs';

const PM_JUGGLE = 2, MOVE_KICK = 1, MOVE_HEADER = 3;

function readDetail(e) {
  const base = e.symbols.addr('mg_detail');
  let s = '';
  for (let i = 0; i < 20 && e.read8(base + i); i++) s += String.fromCharCode(e.read8(base + i));
  return s;
}
/** A frame of keeping it up: under it, and A as it comes down to `at` px (the d-pad let go
 * for the touch, or it steers it on that way). */
function juggleFrame(e, at_ = 22, extra = '') {
  const bx = px(e.v('ball_x', 'i16')), by = px(e.v('ball_y', 'i16')), bz = px(e.v('ball_z', 'i16'));
  const x = px(at(e, 'pl_x', YOU, 'i16')), y = px(at(e, 'pl_y', YOU, 'i16'));
  const keys = extra ? [extra] : [];
  if (!extra) {
    if (bx < x - 2) keys.push('LEFT'); else if (bx > x + 2) keys.push('RIGHT');
    if (by + 4 < y - 2) keys.push('UP'); else if (by + 4 > y + 2) keys.push('DOWN');
  }
  if (e.v('ball_vz', 'i16') < 0 && bz < at_ && bz > 6 && !at(e, 'pl_shot', YOU) && !(e.v('frame_count') & 1)) {
    e.hold(extra ? `${extra}+A` : 'A', 1);
    return;
  }
  e.hold(keys.join('+'), 1);
}

test('KEEPY-UPPY is the match, alone: the ball dropped to you', () => {
  const e = startMinigame(MG.JUGGLE);
  assert.equal(e.v('play_mode'), PM_JUGGLE);
  assert.equal(e.v('mg_vs'), 0);
  goLive(e);
  assert.equal(e.v('phase'), PHASE_RALLY);
  e.idle(20);
  matchGolden(e, 'juggle-play');
});

test('your touches keep it up, a point each (two a header), steered by the d-pad; down, it\'s over', () => {
  const e = startMinigame(MG.JUGGLE);
  goLive(e);
  let f = 0;
  while (e.v('wall_streak') < 6 && f++ < 1500) juggleFrame(e);
  assert.equal(e.v('wall_streak'), 6, 'six touches');
  assert.equal(at(e, 'pl_shots', YOU), 6);
  assert.ok(e.v('wall_points', 'u16') >= 6);
  assert.equal(e.v('ball_landings'), 0, 'never down');
  // A touch with RIGHT held sends it right.
  while (!(e.v('ball_vz', 'i16') < 0 && px(e.v('ball_z', 'i16')) < 22) && f++ < 1500) juggleFrame(e);
  const n = e.v('wall_streak');
  while (e.v('wall_streak') === n && f++ < 1500) juggleFrame(e, 22, 'RIGHT');
  assert.ok(e.v('ball_vx', 'i16') > 0, 'steered right');
  // Let it drop.
  e.until((ee) => ee.v('mg_run') === MG_RUN.OVER, 400, 'down');
  assert.equal(e.v('ball_landings'), 1, 'the first bounce ends it');
  assert.match(readDetail(e), /^TOUCHES \d+$/);
  assert.equal(e.v('mg_score', 'u16'), e.v('wall_points', 'u16'));
  toResults(e);
  assert.equal(e.v('mg_phase'), MG_PH.RESULT);
});

test('each touch goes astray: standing still mashing A, down after the first', () => {
  // (Playtest 2026-12-04: "you can stand still and just keep pressing A".)
  for (const seed of [1, 2, 3, 4]) {
    const e = startMinigame(MG.JUGGLE, seed);
    goLive(e);
    const x = at(e, 'pl_x', YOU, 'i16'), y = at(e, 'pl_y', YOU, 'i16');
    let f = 0;
    while (e.v('mg_run') === MG_RUN.LIVE && f < 3000) e.hold(f++ & 4 ? 'A' : '', 1);
    assert.equal(e.v('mg_run'), MG_RUN.OVER, 'down');
    assert.ok(e.v('wall_streak') <= 2, `seed ${seed}: ${e.v('wall_streak')} touches`);
    assert.equal(at(e, 'pl_x', YOU, 'i16'), x, 'never moved for you');
    assert.equal(at(e, 'pl_y', YOU, 'i16'), y);
  }
});

test('a header scores two; a long run stays inside the frame budget', () => {
  const e = startMinigame(MG.JUGGLE);
  goLive(e);
  let peak = 0, f = 0, headers = 0, kicks = 0, last = 0;
  while (e.v('wall_streak') < 20 && e.v('mg_run') === MG_RUN.LIVE && f++ < 4000) {
    juggleFrame(e, (f >> 8) & 1 ? 22 : 14);  // headers, then lower: kicks and volleys
    if (e.v('wall_streak') !== last) {
      last = e.v('wall_streak');
      const m = at(e, 'pl_move', YOU);
      if (m === MOVE_HEADER) headers++;
      if (m === MOVE_KICK) kicks++;
    }
    if (e.lastFrameCycles > peak) peak = e.lastFrameCycles;
  }
  assert.ok(e.v('wall_streak') >= 20, `20 touches (${e.v('wall_streak')})`);
  const pts = e.v('wall_points', 'u16'), n = e.v('wall_streak');
  assert.ok(pts > n && pts < 2 * n, `headers two, kicks one (${pts} for ${n} touches)`);
  assert.ok(peak < FRAME_LIMIT, `peak ${peak} < ${FRAME_LIMIT}`);
});
