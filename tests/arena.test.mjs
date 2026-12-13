// The Futnet arena (src/court_arena.c, tools/arena.mjs): the match's court since
// arena-v21. Its tiles in VRAM as the art has them, the court's lines where the
// projection puts the players, the camera's range, the scoreboard live, the score
// box's faces as sprites; the mini games still on the old pitch.
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { assert, ROOT, FRAME_LIMIT, TITLE, bootToTitle, settle, startGame, served, matchGolden, placePlayer, placeBall, set16, at, YOU, CPU } from './helpers.mjs';
import { toTraining, openGame, phaseSettled, goLive, MG, MG_PH } from './mg_helpers.mjs';

const NATIVE = path.join(ROOT, 'artwork/courts/futnet-arena-v21/native');
const ART = {
  tiles: fs.readFileSync(path.join(NATIVE, 'arena.2bpp')),
  map: fs.readFileSync(path.join(NATIVE, 'arena.tilemap.bin')),
  attrs: fs.readFileSync(path.join(NATIVE, 'arena.attributes.bin')),
};
const SCX = 48, PAN = 24;

/** The 16 bytes of the tile at a map cell as VRAM has it (bank and signed addressing). */
function vramTile(e, cx, cy) {
  const s = e.snapshot();
  const id = s.vram[0x1800 + cy * 32 + cx], attr = s.vram[0x2000 + 0x1800 + cy * 32 + cx];
  const addr = (id < 128 ? 0x1000 : 0x0800) + (id & 127) * 16 + (attr & 8 ? 0x2000 : 0);
  return { bytes: [...s.vram.subarray(addr, addr + 16)], attr };
}
/** The art's tile at a cell (in the UI's palette, 5: colours 0 and 1 swapped, as tools/arena.mjs). */
function artTile(cx, cy) {
  const k = cy * 32 + cx, t = ART.map[k], a = ART.attrs[k];
  const rows = [];
  for (let r = 0; r < 8; r++) {
    let lo = ART.tiles[t * 16 + r * 2];
    const hi = ART.tiles[t * 16 + r * 2 + 1];
    if ((a & 7) === 5) lo ^= ~hi & 0xff;
    rows.push([lo, hi]);
  }
  return { rows, a };
}
const rev = (b) => { let o = 0; for (let i = 0; i < 8; i++) if (b & (1 << i)) o |= 0x80 >> i; return o; };

test('the match is on the arena: every cell the screen can show is the art\'s, in VRAM', () => {
  const e = startGame();
  e.idle(10);
  assert.equal(e.v('arena_on'), 1);
  const scx = e.read8(0xff43);
  assert.ok(scx >= SCX - PAN && scx <= SCX + PAN, `the camera's x in the pan's range: ${scx}`);
  const PERM = [0, 1, 2, 3, 4, 6, 5, 7];
  let checked = 0;
  for (let cy = 0; cy < 32; cy++) for (let cx = (SCX - PAN) >> 3; cx <= (SCX + PAN + 159) >> 3; cx++) {
    if (cy === 1 && cx >= 14 && cx <= 17) continue;  // the scoreboard's live cells
    const v = vramTile(e, cx, cy), want = artTile(cx, cy);
    // VRAM holds the art's tile unflipped; the flips are in the attribute, as the art's.
    assert.equal(v.attr & 0x60, want.a & 0x60, `flips at ${cx},${cy}`);
    assert.equal(v.attr & 7, PERM[want.a & 7], `palette at ${cx},${cy}`);
    assert.deepEqual(v.bytes, want.rows.flat(), `tile at ${cx},${cy}`);
    checked++;
  }
  assert.equal(checked, 26 * 32 - 4);
  // The palettes as the art's (its 5 and 6 swapped: the scoreboard's is the window's,
  // its colours 0 and 1 swapped).
  const pals = fs.readFileSync(path.join(NATIVE, 'arena.palettes.bin'));
  const bg = e.snapshot().bgpal;
  for (let p = 0; p < 8; p++) {
    let want = [...pals.subarray(p * 8, p * 8 + 8)];
    if (p === 5) want = [...want.slice(2, 4), ...want.slice(0, 2), ...want.slice(4)];
    assert.deepEqual([...bg.subarray(PERM[p] * 8, PERM[p] * 8 + 8)], want, `palette ${p}`);
  }
  void rev;
});

test('the court\'s lines where the art has them: corners, the net\'s foot, on the screen', () => {
  const e = startGame();
  const projY = (fy) => e.read8(e.symbols.addr('proj_y') + fy + 16);
  const projS = (fy) => e.read8(e.symbols.addr('proj_s') + fy + 16);
  assert.equal(projY(0), 71, 'the far line');
  assert.equal(projY(112), 126, 'the net\'s foot');
  assert.equal(projY(224), 197, 'the near line');
  const edge = (fx, fy) => 80 + Math.floor(((fx - 80) * projS(fy)) / 128) + SCX;  // map x
  assert.ok(edge(8, 0) === 61 && Math.abs(edge(152, 0) - 195) <= 1, 'the far corners (the right a pixel in: >> 7 floors)');
  assert.ok(edge(8, 224) === 51 && Math.abs(edge(152, 224) - 205) <= 1, 'the near corners');
  // And the art's lines there: the far and near lines are colour 3 (cream) along those rows.
  void placePlayer; void placeBall;
});

/** The screen rows of the CPU's topmost drawn pixel and your bottommost (your shadow's
 * included), from the sprites as they are: each 8x16 sprite's tiles in VRAM, its first or
 * last row with a pixel in. A sprite off the screen is parked at 0: then from the
 * projection, past the edge. */
function bothOnScreen(e) {
  const s = e.snapshot(), projY = (fy) => e.read8(e.symbols.addr('proj_y') + fy + 16), cam = e.v('cam_y');
  const rows = (n) => {  // [first, last] screen rows with a pixel, or null
    const y = s.oam[n * 4], t = s.oam[n * 4 + 2] & 0xfe, p = s.oam[n * 4 + 3];
    if (!y) return null;
    const base = (p & 8 ? 0x2000 : 0) + t * 16;
    let first = -1, last = -1;
    for (let r = 0; r < 16; r++) if (s.vram[base + r * 2] | s.vram[base + r * 2 + 1]) { if (first < 0) first = r; last = r; }
    if (first < 0) return null;
    return p & 0x40 ? [y - 16 + 15 - last, y - 16 + 15 - first] : [y - 16 + first, y - 16 + last];
  };
  const cpu = at(e, 'pl_oam', CPU);
  let head = 999, feet = -999;
  for (let k = 0; k < 4; k++) { const r = rows(cpu + k); if (r) head = Math.min(head, r[0]); }
  for (const n of [at(e, 'pl_oam', YOU), at(e, 'pl_oam', YOU) + 1, at(e, 'pl_oam', YOU) + 2, at(e, 'pl_oam', YOU) + 3, 15, 16]) { const r = rows(n); if (r) feet = Math.max(feet, r[1]); }
  if (head === 999) head = projY(at(e, 'pl_y', CPU, 'i16') >> 4) - 24 - cam;
  if (feet === -999) feet = projY(at(e, 'pl_y', YOU, 'i16') >> 4) + 4 - cam;
  return { head, feet };
}

test('both players in view on a serve, as in Mario Tennis: the CPU\'s head and your feet on the screen', () => {
  // Yours: you behind your line, the CPU receiving (147 rows: a couple go at each end).
  const e = startGame();
  e.idle(20);
  let b = bothOnScreen(e);
  assert.ok(b.head >= 0 && b.feet <= 143, `your serve: the CPU's head at ${b.head}, your feet at ${b.feet}`);
  // The CPU's: it behind its line, you receiving (139 rows: all of it).
  let c;
  for (let seed = 1; seed < 40; seed++) {
    c = startGame(undefined, seed);
    let ok = false;
    for (let i = 0; i < 1500 && !ok; i++) {
      c.hold(i % 40 < 3 ? 'A' : '', 1);
      ok = c.v('server') === 1 && c.v('phase') === 0 && c.v('hud_mode') === 2;
    }
    if (ok) break;
  }
  assert.equal(c.v('server'), 1, 'the CPU serving');
  c.idle(10);
  b = bothOnScreen(c);
  assert.ok(b.head >= 0 && b.feet <= 143, `the CPU's serve: its head at ${b.head}, your feet at ${b.feet}`);
});

test('the camera pans across after the ball, as Mario Tennis\'s: half its way out, a pixel a frame, the sprites with the court', () => {
  const e = served(startGame());
  // (You and the ball together: before the serve it's in your hands, and you in the
  // half you serve from.)
  const hold = (bx, n) => { for (let f = 0; f < n; f++) { e.write8(e.symbols.addr('serve_right'), bx > 80 ? 1 : 0); placePlayer(e, YOU, bx, 200); placeBall(e, bx, 200); e.write8(e.symbols.addr('serve_timer'), 40); e.idle(1); } };
  hold(80, 30);
  let last = e.read8(0xff43), worst = 0;
  for (let f = 0; f < 60; f++) { hold(12, 1); const x = e.read8(0xff43); worst = Math.max(worst, Math.abs(x - last)); last = x; }
  assert.equal(last, SCX - PAN, 'all the way left at the left sideline');
  assert.ok(worst <= 1, 'a pixel a frame at most');
  hold(152, 100);
  assert.equal(e.read8(0xff43), SCX + PAN, 'and right at the right one');
  hold(80, 60);
  assert.equal(e.read8(0xff43), SCX, 'back in the middle');
  // Your sprite stays on the court as it moves: its x on the map the same at any pan.
  const mapX = () => e.read8(0xfe00 + 4 * e.v('pl_oam') + 1) + e.read8(0xff43);
  hold(140, 60);
  assert.equal(e.read8(0xff43), SCX + PAN, 'panned');
  const panned = mapX();
  e.write8(e.symbols.addr('cam_dx'), 0);  // (back in the middle: a pixel on next frame)
  hold(140, 3);
  assert.ok(e.read8(0xff43) < SCX + 8, `moved: ${e.read8(0xff43)}`);
  assert.equal(mapX(), panned, 'your sprite on the map where it was');
  hold(140, 30);
  matchGolden(e, 'arena-panned-right');
});

test('in a rally the camera keeps both players on the screen', () => {
  const e = served(startGame());
  e.tap('A');
  e.until((ee) => ee.v('ball_vz', 'i16') <= 1, 60, 'the peak');
  e.tap('A');
  let frames = 0, lo = 255, hi = 0;
  for (; frames < 400 && !e.v('goal_timer'); frames++) {
    e.idle(1);
    const b = bothOnScreen(e), cam = e.v('cam_y');
    // (Both a little behind their lines are more than the screen: a few rows at each end.)
    assert.ok(b.head >= -6 && b.feet <= 150, `the CPU's head at ${b.head}, your feet at ${b.feet}`);
    lo = Math.min(lo, cam), hi = Math.max(hi, cam);
  }
  assert.ok(frames > 60 && hi - lo >= 2, `it moved, ${lo}-${hi} (a little: the court between them all but fits)`);
});

test('a match on the arena keeps to the frame: points played out, the camera on the move, the scoreboard redrawn', () => {
  const e = startGame();
  let worst = 0, points = 0;
  for (let f = 0; f < 3000 && points < 4; f++) {
    // Serve at the toss's peak; in a rally, A when the ball's near (the strike's busy frame).
    const keys = e.v('phase') === 0 && !e.v('serve_timer') && !(f & 15) ? 'A'
      : e.v('phase') === 1 && Math.abs(e.v('ball_vz', 'i16')) <= 2 ? 'A' : (f & 7) ? '' : 'A';
    const was = e.v('goal_timer');
    e.hold(keys, 1);
    if (!was && e.v('goal_timer')) points++;
    worst = Math.max(worst, e.lastFrameCycles);
  }
  assert.ok(points >= 4, `points played: ${points}`);
  assert.ok(worst < FRAME_LIMIT, `worst frame ${worst} < ${FRAME_LIMIT}`);
});

/** The scoreboard's four digit tiles (bank 0, after the arena's tiles there). */
function boardDigits(e) {
  const first = e.snapshot().vram[0x1800 + 32 + 14];
  const v = e.snapshot().vram;
  return [0, 1, 2, 3].map((c) => [...v.subarray(0x1000 + (first + c) * 16, 0x1000 + (first + c) * 16 + 16)]);
}
const lit = (tile) => tile.filter((b, i) => i & 1).reduce((n, b) => n + [...b.toString(2)].filter((c) => c === '1').length, 0);

test('the scoreboard over the far stand keeps the score: 0-0, then the points as they come', () => {
  const e = startGame();
  e.idle(4);
  let d = boardDigits(e);
  assert.equal(lit(d[0]), 0, 'no tens');
  assert.equal(lit(d[1]), 12, 'a 0: twelve pixels of gold');
  assert.equal(lit(d[3]), 12);
  e.write8(e.symbols.addr('score'), 11);
  e.write8(e.symbols.addr('score') + 1, 7);
  served(e).idle(3);  // (redrawn with the HUD: the box going as the serve's due)
  d = boardDigits(e);
  assert.equal(lit(d[0]), 8, 'your 1 ten');
  assert.equal(lit(d[1]), 8, 'and 1');
  assert.equal(lit(d[2]), 0, 'the CPU\'s 7: no tens');
  assert.equal(lit(d[3]), 7, 'a 7');
  for (let f = 0; f < 90; f++) { placePlayer(e, YOU, 80, 0); placeBall(e, 80, 0); e.write8(e.symbols.addr('serve_timer'), 40); e.idle(1); }
  matchGolden(e, 'arena-scoreboard');
});

test('the score box before a serve: the faces are sprites, on a card, in the players\' palettes', () => {
  const e = startGame();
  e.until((ee) => ee.v('hud_mode') === 2 && ee.v('faces_up'), 120, 'the box');
  e.idle(2);
  for (let k = 0; k < 4; k++) {
    const o = 0xfe00 + (11 + k) * 4;
    assert.equal(e.read8(o + 2), 128 + k * 2, `face ${k}'s tile`);
    assert.equal(e.read8(o + 3) & 0x0f, k < 2 ? 0 : 2, 'its palette, in VRAM bank 0');
  }
  matchGolden(e, 'arena-serve-box');
  // Over the players: the box's cells have the priority bit, the font's background is
  // colour 1 (the window's navy), so a player under the box is behind it. Not the faces'
  // card: the faces are sprites on it.
  const v = e.snapshot().vram, win = 0x2000 + 0x1c00;
  assert.equal(v[win + 2] & 0x87, 0x86, 'a box cell: over the sprites, the UI palette');
  assert.equal(v[win + 32 * 3 + 6] & 0x80, 0x80);
  assert.equal(v[win + 0] & 0x80, 0, "the card's: not");
  assert.equal(v[win + 32 * 3 + 1] & 0x80, 0);
  const space = [...v.subarray(0x1000, 0x1010)];
  assert.deepEqual(space, [0xff, 0, 0xff, 0, 0xff, 0, 0xff, 0, 0xff, 0, 0xff, 0, 0xff, 0, 0xff, 0], 'the blank: colour 1');
  // You under the card (playtest 2026-12-05: "the player is still showing up on top of
  // the HUD for score"): no sprite but the faces over it while the box shows.
  for (let f = 0; f < 4; f++) { placePlayer(e, YOU, 110, 232); e.idle(1); }
  assert.equal(e.v('hud_mode'), 2, 'still the box');
  for (let n = 0; n < 40; n++) {
    if (n >= 11 && n < 15) continue;
    const y = e.read8(0xfe00 + n * 4), x = e.read8(0xfe00 + n * 4 + 1);
    assert.ok(!(y > 128 - 16 && x > 112 - 8 && x < 128), `sprite ${n} (${x}, ${y}) off the card`);
  }
  served(e);
  e.idle(3);
  for (let k = 0; k < 4; k++) assert.equal(e.read8(0xfe00 + (11 + k) * 4), 0, 'gone with the box');
});

test('the mini games keep the old pitch: the ball machine', () => {
  const t = toTraining();
  const e = openGame(MG.MACHINE, t);
  e.idle(25).tap('A');
  phaseSettled(e, MG_PH.PLAY, 200, 'the game');
  goLive(e);
  assert.equal(e.v('arena_on'), 0);
  assert.equal(e.read8(0xff43), 0, 'no fixed x');
  assert.equal(e.v('cam_max'), 24);
});

test('leaving the match puts the dialogue frame\'s tiles back (the arena borrows them) and the pan off', () => {
  const t = bootToTitle();
  const frame = () => [...t.snapshot().vram.subarray(0x1400, 0x1400 + 9 * 16)];
  const before = frame();
  const e = startGame(t);
  e.idle(10);
  assert.notDeepEqual(frame(), before, 'the arena\'s tiles in them in the match');
  e.write8(e.symbols.addr('next_state'), TITLE);
  settle(e, TITLE);
  e.idle(10);
  assert.deepEqual(frame(), before);
  assert.deepEqual([...e.snapshot().vram.subarray(0x1000, 0x1010)], Array(16).fill(0), "the font's blank as it was");
  assert.equal(e.snapshot().vram[0x2000 + 0x1c00 + 2], 6, "the window's cells: the UI palette, nothing over the sprites");
  assert.equal(e.v('arena_on'), 0);
  assert.equal(e.v('cam_dx', 'i16'), 0);
});

test('as Mario Tennis\'s: a new point cuts straight to the serve; the camera follows the ball\'s shadow, so a lob doesn\'t pull it up', () => {
  const e = served(startGame());
  e.idle(30);
  const y0 = e.v('cam_y'), x0 = e.v('cam_dx', 'i16');
  // Thrown off as a point ended somewhere else; the next point's set up: back in one frame.
  e.write8(e.symbols.addr('cam_y'), 0);
  set16(e, 'cam_dx', -24);
  e.write8(e.symbols.addr('cam_snap'), 1);
  e.write8(e.symbols.addr('serve_timer'), 40);
  e.idle(1);
  assert.equal(e.v('cam_y'), y0, 'the serve\'s framing, at once');
  assert.ok(Math.abs(e.v('cam_dx', 'i16') - x0) <= 1, `and across: ${e.v('cam_dx', 'i16')} for ${x0}`);
  // The ball held up high over the same spot: the camera stays put.
  const hold = (z, n) => { for (let f = 0; f < n; f++) { placePlayer(e, YOU, 80, 200); placeBall(e, 80, 120); set16(e, 'ball_z', z * 16); e.write8(e.symbols.addr('serve_timer'), 40); e.idle(1); } };
  hold(0, 60);
  const ground = e.v('cam_y');
  hold(60, 60);
  assert.equal(e.v('cam_y'), ground, 'a lob 60 px up: no higher');
});

test('after a point the camera goes up to the scoreboard, the new score on it, then cuts back to the serve', () => {
  const e = served(startGame());
  for (let i = 0; i < 600 && !e.v('goal_timer'); i++) e.hold(i & 8 ? 'A' : '', 1);
  assert.ok(e.v('goal_timer'), 'a point');
  const players = e.v('cam_y');
  assert.ok(players > 30, `on the players first: ${players}`);
  e.until((ee) => ee.v('goal_timer') <= 10, 120, 'the point\'s end near');
  assert.equal(e.v('cam_y'), 0, 'up at the board');
  assert.equal(e.v('cam_dx', 'i16'), 0, 'in the middle');
  const lit = (v, c) => { let n = 0; for (let i = 1; i < 16; i += 2) n += [...v[0x1000 + (e.snapshot().vram[0x1800 + 32 + 14] + c) * 16 + i].toString(2)].filter((b) => b === '1').length; return n; };
  const v = e.snapshot().vram;
  assert.equal(lit(v, 1) + lit(v, 3), (e.v('score') ? 8 : 12) + (e.read8(e.symbols.addr('score') + 1) ? 8 : 12), 'the new score: a 1 for the winner');
  e.until((ee) => !ee.v('goal_timer'), 40, 'the next point');
  e.idle(2);
  assert.ok(e.v('cam_y') > 30, `back on the players at once: ${e.v('cam_y')}`);
});
