// CONE SLALOM (src/futsal_mini.c): the futsal engine, you alone with the ball. Six
// gates of cones up the court, then score; a clipped cone is a tackle (down, the
// ball loose), a missed gate two seconds. Bronze, silver, gold times.
import { test } from 'node:test';
import { assert, matchGolden, FRAME_LIMIT, px, at } from './helpers.mjs';
import { startMinigame, goLive, toResults, MG, MG_PH, MG_RUN } from './mg_helpers.mjs';

const FM_SLALOM = 1, NOBODY = 0xFF;
const GY = [186, 160, 134, 108, 82, 56], GX = [56, 104, 56, 104, 56, 104];

function readDetail(e) {
  const base = e.symbols.addr('mg_detail');
  let s = '';
  for (let i = 0; i < 20 && e.read8(base + i); i++) s += String.fromCharCode(e.read8(base + i));
  return s;
}
/** A frame of a run: to the next gate's middle (or `skip`: straight up), then at the goal and shoot. */
let aHeld = 0;
function runFrame(e, skip = -1) {
  const x = px(at(e, 'fs_pl_x', 0, 'i16')), y = px(at(e, 'fs_pl_y', 0, 'i16'));
  const g = e.v('sl_gate');
  const tx = g < 6 && g !== skip ? GX[g] : 80;
  const keys = [];
  if (x < tx - 3) keys.push('RIGHT'); else if (x > tx + 3) keys.push('LEFT');
  if (g >= 6 || g === skip || Math.abs(x - tx) < 8 || y - GY[g] > 14) keys.push('UP');
  if (e.v('fs_owner') !== 0) {
    const bx = px(e.v('fs_ball_x', 'i16')), by = px(e.v('fs_ball_y', 'i16'));
    keys.length = 0;
    keys.push(by < y ? 'UP' : 'DOWN');
    if (bx < x - 2) keys.push('LEFT'); else if (bx > x + 2) keys.push('RIGHT');
  } else if (g >= 6 && y < 50) {
    if (aHeld < 10) keys.push('A');
    if (++aHeld > 14) aHeld = 0;
  }
  e.hold(keys.join('+'), 1);
}

test('CONE SLALOM is the futsal engine: you alone at your end, the ball at your feet, six gates', () => {
  const e = startMinigame(MG.SLALOM);
  assert.equal(e.v('fs_mode'), FM_SLALOM);
  assert.equal(e.v('mg_vs'), 0, 'solo (its 1v1 for the story, later)');
  goLive(e);
  assert.equal(e.v('fs_owner'), 0, 'your ball');
  assert.equal(e.v('fs_spectator'), 0);
  e.idle(2);
  matchGolden(e, 'slalom-live');
  for (const k of [24, 25, 26]) assert.equal(e.read8(0xFE00 + k * 4), 0, 'no one else\'s shadow');
});

test('a clean run through the gates and in: the clock stops, a gold time', () => {
  const e = startMinigame(MG.SLALOM);
  goLive(e);
  let peak = 0, f = 0;
  aHeld = 0;
  for (; f < 1200 && e.v('mg_run') === MG_RUN.LIVE; f++) {
    runFrame(e);
    if (e.lastFrameCycles > peak) peak = e.lastFrameCycles;
  }
  assert.equal(e.v('sl_done'), 1, 'scored');
  assert.equal(e.v('sl_gate'), 6);
  assert.equal(e.v('sl_missed'), 0);
  assert.ok(e.v('sl_total', 'u16') <= 60, `gold (${e.v('sl_total', 'u16')} tenths)`);
  assert.equal(e.v('sl_medal'), 3);
  assert.match(readDetail(e), /^TIME \d\.\d GOLD$/);
  assert.equal(e.v('mg_score', 'u16'), 36);
  assert.ok(peak < FRAME_LIMIT, `peak ${peak} < ${FRAME_LIMIT}`);
  toResults(e);
  assert.equal(e.v('mg_phase'), MG_PH.RESULT);
});

test('a gate missed is two seconds on', () => {
  const e = startMinigame(MG.SLALOM);
  goLive(e);
  aHeld = 0;
  for (let f = 0; f < 1200 && e.v('mg_run') === MG_RUN.LIVE; f++) runFrame(e, 1);  // round the second gate
  assert.equal(e.v('sl_missed'), 1);
  const t = e.v('sl_secs') * 10 + e.v('sl_tenth');
  assert.equal(e.v('sl_total', 'u16'), t + 20);
  assert.match(readDetail(e), /^TIME \d+\.\d/);
});

test('a cone clipped is a tackle: down, the ball loose', () => {
  const e = startMinigame(MG.SLALOM);
  goLive(e);
  // Straight up the middle of the first gate's left cone.
  e.writeBytes(e.symbols.addr('fs_pl_x'), [(42 * 16) & 255, (42 * 16) >> 8]);
  let f = 0;
  while (!e.v('sl_clips') && f++ < 200) e.hold('UP', 1);
  assert.equal(e.v('sl_clips'), 1);
  assert.ok(at(e, 'fs_down', 0) > 0, 'down');
  assert.equal(e.v('fs_owner'), NOBODY, 'the ball loose');
});
