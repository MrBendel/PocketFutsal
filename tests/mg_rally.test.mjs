// WALL RALLY (src/play_mini.c): the match at a wall. Against the CPU it's squash:
// the match as it is, the CPU's half drawn folded onto yours (the CPU beside you,
// facing the wall), first to 5. Alone, the ball comes back off the wall to you:
// rebounds in a row, three misses.
import { test } from 'node:test';
import { assert, matchGolden, FRAME_LIMIT, px, set16, at, placeBall, placePlayer, YOU, CPU, PHASE_RALLY } from './helpers.mjs';
import { startMinigame, goLive, toResults, MG, MG_PH, MG_RUN } from './mg_helpers.mjs';
import { fullTiles, CHARACTERS } from '../tools/player-art.mjs';
import { asciiTile } from '../tools/tile-art.mjs';

const PM_SQUASH = 3, PM_WALL = 4;
const OAM_PLAYER_SHADOW = 15;

function readDetail(e) {
  const base = e.symbols.addr('mg_detail');
  let s = '';
  for (let i = 0; i < 20 && e.read8(base + i); i++) s += String.fromCharCode(e.read8(base + i));
  return s;
}
const oam = (e, k) => ({ y: e.read8(0xFE00 + k * 4), x: e.read8(0xFE00 + k * 4 + 1), tile: e.read8(0xFE00 + k * 4 + 2) });

test('VS CPU is squash on the match: the CPU drawn beside you, from behind', () => {
  const e = startMinigame(MG.RALLY, 4242, { vs: true });
  assert.equal(e.v('play_mode'), PM_SQUASH);
  assert.equal(e.v('cpu_idle'), 0);
  goLive(e);
  e.write8(e.symbols.addr('cpu_idle'), 1);
  placePlayer(e, CPU, 120, 40);  // 72 from the net in its half: drawn 72 from the wall in yours
  e.idle(4);
  matchGolden(e, 'rally-vs-live');
  const cpu = at(e, 'pl_oam', CPU);
  const body = oam(e, cpu);
  // Its own slot (80 on, VRAM bank 1) holds its back views here: it faces the wall (play_chars.c).
  assert.ok(body.tile >= 80 && body.tile < 160, `the CPU's slot (tile ${body.tile})`);
  const id = CHARACTERS[at(e, 'pl_char', CPU)], v = e.snapshot().vram;
  assert.deepEqual(Buffer.from(v.subarray(0x2000 + 80 * 16, 0x2000 + 160 * 16)), Buffer.from(fullTiles(id).slice(0, 80).flatMap((t) => asciiTile(t))), `${id}'s back views`);
  const shadow = oam(e, OAM_PLAYER_SHADOW + 2);
  assert.ok(shadow.y - 16 + 16 > 80 - 16, `its shadow in your half, past the wall's foot (${shadow.y})`);
  // Folded: as deep from the wall as it is from the net.
  placePlayer(e, CPU, 120, 100);
  e.idle(2);
  const near = oam(e, OAM_PLAYER_SHADOW + 2).y;
  assert.ok(near < shadow.y, `nearer the net, nearer the wall (${near} < ${shadow.y})`);
});

test('VS CPU: the match plays it (the AI against the CPU) inside the frame budget; first to 5 wins', () => {
  const e = startMinigame(MG.RALLY, 4242, { vs: true });
  goLive(e);
  e.write8(e.symbols.addr('you_ai'), 1);
  let peak = 0, touches = 0;
  for (let f = 0; f < 1200; f++) {
    e.idle(1);
    if (e.lastFrameCycles > peak) peak = e.lastFrameCycles;
    touches = Math.max(touches, e.v('rally_n'));
  }
  assert.ok(at(e, 'pl_shots', CPU) >= 3 && at(e, 'pl_shots', YOU) >= 3, 'both play');
  assert.ok(touches >= 3, `a rally (${touches} touches)`);
  assert.ok(peak < FRAME_LIMIT, `peak ${peak} < ${FRAME_LIMIT}`);
  // 4-0 up, and the next to you.
  // (Your serve: the CPU's idle from here, and wouldn't serve.)
  e.until((ee) => ee.v('goal_timer') === 0 && ee.v('phase') !== PHASE_RALLY && ee.v('server') === YOU, 8000, 'between points, your serve');
  e.write8(e.symbols.addr('score'), 4);
  e.write8(e.symbols.addr('score') + 1, 0);
  e.write8(e.symbols.addr('cpu_idle'), 1);
  e.until((ee) => ee.v('mg_run') === MG_RUN.OVER, 3000, 'the fifth');
  assert.equal(e.v('mg_won'), 1);
  assert.equal(readDetail(e), 'YOU 5 - 0 CPU');
  toResults(e);
  assert.equal(e.v('mg_phase'), MG_PH.RESULT);
});

test('SOLO: off the wall it comes back to you, a point a rebound (two on fire); three misses end it', () => {
  const e = startMinigame(MG.RALLY, 4242, { vs: false });
  assert.equal(e.v('play_mode'), PM_WALL);
  goLive(e);
  e.idle(4);
  matchGolden(e, 'rally-solo-live');
  e.write8(e.symbols.addr('phase'), PHASE_RALLY);
  e.write8(e.symbols.addr('last_touch'), YOU);
  placeBall(e, 60, 116);
  set16(e, 'ball_z', 20 * 16);
  set16(e, 'ball_vy', -40);
  e.idle(3);
  assert.ok(e.v('ball_vy', 'i16') > 0, 'back toward you');
  assert.ok(px(e.v('ball_y', 'i16')) >= 112);
  assert.equal(e.v('wall_points', 'u16'), 1);
  assert.equal(e.v('wall_streak'), 1);
  // Its shadow's drawn in your half, the CPU's sprites hidden.
  assert.equal(oam(e, OAM_PLAYER_SHADOW + 2).y, 0, 'no CPU');
  e.write8(e.symbols.addr('last_touch'), YOU);
  e.write8(e.symbols.addr('ball_power'), 1);
  placeBall(e, 60, 116);
  set16(e, 'ball_z', 20 * 16);
  set16(e, 'ball_vz', 0);
  set16(e, 'ball_vy', -40);
  e.idle(3);
  assert.equal(e.v('wall_points', 'u16'), 3, 'on fire: two');
  // Let it go: misses.
  for (let k = 1; k <= 3; k++) {
    e.until((ee) => ee.v('goal_timer'), 600, `miss ${k}`);
    assert.equal(e.v('wall_misses'), k);
    if (k < 3) {
      assert.equal(e.v('wall_streak'), 0);
      e.until((ee) => !ee.v('goal_timer'), 140, 'the next ball');
      e.until((ee) => !ee.v('serve_timer'), 200, 'free to serve');
      e.tap('A');  // the toss
      e.idle(12).tap('A');  // the kick
    }
  }
  assert.equal(e.v('mg_run'), MG_RUN.OVER);
  assert.match(readDetail(e), /^BEST RALLY \d+$/);
});

test('SOLO: the AI keeps a rally going off the wall', () => {
  const e = startMinigame(MG.RALLY, 4242, { vs: false });
  goLive(e);
  e.write8(e.symbols.addr('you_ai'), 1);
  let peak = 0;
  for (let f = 0; f < 1500 && e.v('mg_run') === MG_RUN.LIVE; f++) {
    e.idle(1);
    if (e.lastFrameCycles > peak) peak = e.lastFrameCycles;
  }
  assert.ok(e.v('wall_best') >= 5, `a rally of 5 or more (${e.v('wall_best')})`);
  assert.ok(peak < FRAME_LIMIT, `peak ${peak} < ${FRAME_LIMIT}`);
});

test('SOLO: the wall sends it away from you, so standing still and mashing A loses', () => {
  // (It came straight back off the wall: stood near a sideline, a plain A ran forever.)
  for (const [x, y] of [[20, 150], [128, 165], [80, 180]]) {
    const e = goLive(startMinigame(MG.RALLY, 4242, { vs: false }));
    let f = 0;
    for (; f < 5000 && e.v('mg_run') === MG_RUN.LIVE; f++) {
      if (e.v('phase') !== PHASE_RALLY && f % 2) placePlayer(e, YOU, x, y);
      if (f % 4 === 0) e.tap('A'); else e.idle(1);
    }
    assert.equal(e.v('mg_run'), MG_RUN.OVER, `from ${x},${y}: three misses end it (rally ${e.v('wall_best')})`);
    assert.ok(e.v('wall_best') < 40, `from ${x},${y}: no endless rally (${e.v('wall_best')})`);
  }
});
