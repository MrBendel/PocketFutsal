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

test('earned, the CPU\'s shot over the net puts up your ring, off to one side of where you\'ll meet it, floating just over the net\'s tape', () => {
  const e = rally();
  e.write8(e.symbols.addr('hoop_earn') + YOU, 1);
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

test('rings only for something good: none unearned; a full charge, a clean pop or a long rally earns one (a slide or a fire shot returned too: play.c)', () => {
  // Unearned, a short rally: none.
  const e = rally();
  crossing(e, CPU, 80, 20);
  e.idle(4);
  assert.equal(at(e, 'hoop_on', YOU), 0, 'nothing earned: no ring');
  // A long rally: every return.
  const l = rally();
  l.write8(l.symbols.addr('rally_n'), 6);
  crossing(l, CPU, 80, 20);
  assert.ok(at(l, 'hoop_on', YOU) > 0, 'six touches on: a ring');
  // A full charge: earned for the next return, not this one.
  const c = rally();
  c.write8(c.symbols.addr('last_touch'), CPU);
  placeBall(c, 80, 150);
  set16(c, 'ball_vy', 30);
  c.write8(c.symbols.addr('pl_shot') + YOU, 1);
  c.write8(c.symbols.addr('pl_charge') + YOU, 32);
  c.until((ee) => at(ee, 'pl_shots', YOU) > 0, 80, 'the strike');
  assert.equal(at(c, 'hoop_earn', YOU), 1, 'a full charge: earned');
  // A clean pop: a ring for the attack off it.
  const p = rally();
  p.write8(p.symbols.addr('last_touch'), CPU);
  placeBall(p, 80, 150);
  set16(p, 'ball_vy', 30);
  p.tap('B');
  p.until((ee) => ee.v('last_touch') === YOU, 80, 'the pop');
  assert.ok(at(p, 'hoop_on', YOU) > 0, 'popped: a ring for the attack');
  // Earned, the serve's return: none (it clears).
  const sv = rally();
  sv.write8(sv.symbols.addr('hoop_earn') + YOU, 1);
  sv.write8(sv.symbols.addr('last_touch'), CPU);
  sv.write8(sv.symbols.addr('ball_serve'), 1);
  placeBall(sv, 80, 110); set16(sv, 'ball_z', 320); set16(sv, 'ball_vx', 0); set16(sv, 'ball_vy', 40); set16(sv, 'ball_vz', 0);
  sv.idle(2);
  assert.equal(at(sv, 'hoop_on', YOU), 0, 'the serve: none');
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
  // ... in a fade: no spin, thinner and thinner (the turn's three narrower frames), then none.
  assert.ok(m.v('hoop_fade') > 0, 'fading');
  // (Drawn where it was placed: one put up the real way, then missed.)
  const fd = rally();
  fd.write8(fd.symbols.addr('hoop_earn') + YOU, 1);
  crossing(fd, CPU, 80, 20);
  fd.until((ee) => at(ee, 'hoop_on', YOU) === 1, 10, 'placed');
  fd.idle(2);
  const hx = at(fd, 'hoop_x', YOU);
  crossing(fd, YOU, hx > 80 ? hx - 40 : hx + 40, 20);
  const tiles = [];
  for (let f = 0; f < 18; f++) {
    fd.idle(1);
    const y = fd.read8(0xFE00 + OAM_RING * 4), t = fd.read8(0xFE00 + OAM_RING * 4 + 2);
    tiles.push(y ? t - 248 : '-');
  }
  const seq = tiles.filter((t, k) => t !== tiles[k - 1]).join(' ');
  assert.match(seq, /^(0 )?2 4 6 -$/, `thinner, thinner, gone: ${tiles.join(' ')}`);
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
