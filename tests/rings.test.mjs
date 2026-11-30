// Rings over the net (src/play_rings.c): kick your return through yours and a quarter
// of the power meter fills; four, and the power slam's ready. Clean strikes alone no
// longer fill it. The CPU's the same.
import { test } from 'node:test';
import { assert, matchGolden, startGame, served, at, px, set16, placePlayer, placeBall, YOU, CPU, PHASE_RALLY, FRAME_LIMIT } from './helpers.mjs';

const POWER_MAX = 64, OAM_RING = 38;

function rally() {
  const e = served(startGame());
  e.write8(e.symbols.addr('cpu_idle'), 1);
  e.write8(e.symbols.addr('phase'), PHASE_RALLY);
  placePlayer(e, CPU, 80, 30);
  placePlayer(e, YOU, 80, 190);
  return e;
}
/** A shot by `side` just short of the net, crossing next frame at (x, z). */
function crossing(e, side, x, z) {
  e.write8(e.symbols.addr('last_touch'), side);
  e.write8(e.symbols.addr('ball_serve'), 0);
  placeBall(e, x, side === YOU ? 114 : 110);
  set16(e, 'ball_z', z * 16);
  set16(e, 'ball_vx', 0);
  set16(e, 'ball_vy', side === YOU ? -40 : 40);
  set16(e, 'ball_vz', 0);
  e.idle(2);
}

test('the CPU\'s shot over the net puts up your ring, off to one side of where you\'ll meet it, floating just over the net\'s tape', () => {
  const e = rally();
  crossing(e, CPU, 80, 20);
  e.until((ee) => at(ee, 'hoop_on', YOU) === 1, 10, 'placed once the trace is in');
  const x = at(e, 'hoop_x', YOU), z = at(e, 'hoop_z', YOU), meet = at(e, 'meet_x', YOU, 'i16');
  const off = Math.abs(x - meet);
  assert.ok(off >= 12 && off <= 27 || x === 20 || x === 140, `beside where you meet it: ${x} against ${meet}`);
  assert.equal(z, 16, 'a drive\'s height, just over the tape');
  e.idle(2);
  assert.ok(e.read8(0xFE00 + OAM_RING * 4) > 0, 'drawn');
  matchGolden(e, 'ring-over-net');
});

test('through your ring: a quarter of the meter; four, full; a miss, nothing; a strike alone, nothing', () => {
  const e = rally();
  for (let k = 1; k <= 4; k++) {
    e.write8(e.symbols.addr('hoop_on') + YOU, 1);
    e.write8(e.symbols.addr('hoop_x') + YOU, 60);
    e.write8(e.symbols.addr('hoop_z') + YOU, 16);
    crossing(e, YOU, 62, 20);
    assert.equal(at(e, 'pl_power', YOU), Math.min(POWER_MAX, k * 16), `ring ${k}`);
    assert.equal(at(e, 'hoop_on', YOU), 0, 'one try a shot');
    if (k === 1) assert.equal(e.v('vfx_kind'), 3, 'gone in a sparkle (VFX_SPARK)');
  }
  assert.equal(at(e, 'hoop_hits', YOU), 4);
  const m = rally();
  m.write8(m.symbols.addr('hoop_on') + YOU, 1);
  m.write8(m.symbols.addr('hoop_x') + YOU, 60);
  m.write8(m.symbols.addr('hoop_z') + YOU, 16);
  crossing(m, YOU, 100, 20);
  assert.equal(at(m, 'pl_power', YOU), 0, 'wide of it: nothing');
  assert.equal(at(m, 'hoop_on', YOU), 0, 'and it\'s gone');
  // The CPU's shot coming, and a clean strike back with no ring up: the meter stays.
  const s = rally();
  s.write8(s.symbols.addr('last_touch'), CPU);
  placeBall(s, 80, 150);
  set16(s, 'ball_vy', 30);
  s.write8(s.symbols.addr('hoop_on') + YOU, 0);
  s.tap('A');
  s.until((ee) => at(ee, 'pl_shots', YOU) > 0, 80, 'the strike');
  assert.equal(at(s, 'pl_power', YOU), 0, 'strikes don\'t fill it');
});

test('the CPU fills its meter through its own rings; an AI match stays inside a frame (the smoke test scripted one: half)', () => {
  const e = served(startGame());
  e.write8(e.symbols.addr('you_ai'), 1);
  // (A frame counted once the next is still the match's: the last point's leads to the
  // game over screen loading, the screen off, which isn't the match.)
  let peak = 0, prev = 0;
  for (let f = 0; f < 6000 && e.v('game_state') === 1; f++) {
    e.idle(1);
    if (e.lastFrameCycles === 0) break;
    if (prev > peak) peak = prev;
    prev = e.lastFrameCycles;
  }
  assert.ok(at(e, 'hoop_hits', CPU) >= 1, `the CPU's rings (${at(e, 'hoop_hits', CPU)})`);
  assert.ok(peak < FRAME_LIMIT, `peak ${peak}`);
});
