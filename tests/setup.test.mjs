// The set-up touch (B on the other side's ball) goes where the d-pad held as you press
// says, and the attack off it follows from where it went (play_stats.c, pop_aim and
// pop_finish): UP, forward to the net, a stamp; LEFT or RIGHT, out to the side, a sharp
// volley; none or DOWN, up and just behind you, a bicycle kick.
import { test } from 'node:test';
import { assert, startGame, served, YOU, CPU, PHASE_RALLY, at, set16, placeBall, placePlayer } from './helpers.mjs';

const MOVE_VOLLEY = 2, MOVE_HEADER = 3, MOVE_BICYCLE = 4, MOVE_CONTROL = 7;

/** The CPU's ball coming at you; B pressed with `pad` held; the set; then two presses of A, run in under it. */
function setAndAttack(pad, presses = 2) {
  const emu = served(startGame());
  emu.write8(emu.symbols.addr('cpu_idle'), 1);
  emu.write8(emu.symbols.addr('phase'), PHASE_RALLY);
  emu.write8(emu.symbols.addr('last_touch'), CPU);
  emu.write8(emu.symbols.addr('holder'), YOU);
  placePlayer(emu, CPU, 80, 30);
  placePlayer(emu, YOU, 80, 170);
  placeBall(emu, 80, 130);
  set16(emu, 'ball_z', 16 * 4);
  set16(emu, 'ball_vy', 24);
  emu.write8(emu.symbols.addr('ball_flight'), emu.v('ball_flight') + 1);
  emu.tap(pad ? pad + '+B' : 'B');
  emu.until((e) => at(e, 'pl_shots', YOU) > 0, 60, 'the set');
  assert.equal(at(emu, 'pl_last_move', YOU), MOVE_CONTROL, 'a control touch');
  const set = { x: emu.v('ball_x', 'i16') >> 4, y: emu.v('ball_y', 'i16') >> 4, vx: emu.v('ball_vx', 'i16'), vy: emu.v('ball_vy', 'i16') };
  if (presses > 1) emu.idle(10);
  if (presses > 1) { for (let p = 0; p < presses; p++) emu.tap('A'); emu.idle(4); }
  let pressed = presses > 1;
  emu.until((e) => {
    // To where it's meeting it, traced (queued), or under the ball (not yet).
    const mx = presses > 1 ? at(e, 'meet_x', YOU, 'i16') : e.v('ball_x', 'i16') >> 4, my = presses > 1 ? at(e, 'meet_y', YOU, 'i16') : (e.v('ball_y', 'i16') >> 4) + 6;
    const px = at(e, 'pl_x', YOU, 'i16') >> 4, py = at(e, 'pl_y', YOU, 'i16') >> 4;
    const h = mx < px - 2 ? 'LEFT' : mx > px + 2 ? 'RIGHT' : '';
    const v = my < py - 2 ? 'UP' : my > py + 2 ? 'DOWN' : '';
    // One press is a kick, now: pressed as it comes down to you.
    const fire = !pressed && e.v('ball_vz', 'i16') < 0 && e.v('ball_z', 'i16') < 16 * 24;
    if (fire) pressed = true;
    e.hold([h, v, fire ? 'A' : ''].filter(Boolean).join('+'), 1);
    return at(e, 'pl_shots', YOU) > 1;
  }, 120, 'the attack');
  const move = at(emu, 'pl_last_move', YOU);
  let land = null;
  for (let f = 0; f < 120 && land === null; f++) { emu.idle(1); if (emu.v('ball_z', 'i16') <= 0) land = { x: emu.v('ball_x', 'i16') >> 4, y: emu.v('ball_y', 'i16') >> 4, f }; }
  return { set, move, land, smash: emu.v('ball_smash'), point: emu.v('point_reason') };
}

test('the set goes where you hold the d-pad as you press B: none, up in front; UP, on to the net; DOWN, behind you; LEFT or RIGHT, out that way', () => {
  const sets = Object.fromEntries(['', 'UP', 'DOWN', 'LEFT', 'RIGHT'].map((p) => [p || 'none', setAndAttack(p, 1)]));
  assert.deepEqual([sets.none.set.vx, sets.none.set.vy], [0, -2], 'none: up, a little ahead (as before)');
  assert.ok(sets.UP.set.vy <= -4 && sets.UP.set.vx === 0, `UP: forward (vy ${sets.UP.set.vy})`);
  assert.ok(sets.DOWN.set.vy > 0, 'DOWN: back');
  assert.ok(sets.LEFT.set.vx < 0 && sets.RIGHT.set.vx > 0, 'LEFT and RIGHT: out that way');
  // One press as it comes down: the attack follows from where it went.
  assert.equal(sets.none.move, MOVE_BICYCLE, 'none: a bicycle kick');
  assert.equal(sets.DOWN.move, MOVE_BICYCLE, 'DOWN: a bicycle kick');
  assert.equal(sets.LEFT.move, MOVE_VOLLEY, 'LEFT: a volley');
  assert.equal(sets.RIGHT.move, MOVE_VOLLEY, 'RIGHT: a volley');
  assert.equal(sets.UP.move, MOVE_HEADER, 'UP: in under it at the net, a header');
});

test('slammed (two presses), the set forward is a stamp, down steep and short; the side sets, a sharp angle to the line', () => {
  const back = setAndAttack('', 2), fwd = setAndAttack('UP', 2), left = setAndAttack('LEFT', 2), right = setAndAttack('RIGHT', 2);
  assert.ok(back.land.y < 60, `the bicycle kick, deep (${back.land.y})`);
  assert.ok(fwd.smash, 'a stamp');
  assert.ok(fwd.land.y >= 64 && fwd.land.y < 112, `the stamp, short (${fwd.land.y})`);
  assert.ok(fwd.land.f < back.land.f - 6, `and quicker down (${fwd.land.f} frames, the bicycle ${back.land.f})`);
  assert.ok(left.land.x >= 8 && left.land.x <= 152 && right.land.x >= 8 && right.land.x <= 152, 'in');
  assert.ok(Math.abs(left.land.x - right.land.x) > 100, `the side sets, angled to the lines (${left.land.x}, ${right.land.x})`);
});

/** Your ball going over to the CPU, you at (x, y); the CPU's touches, until it sets (tries a few). */
function cpuSets(youX, youY, pace = 2) {
  for (let wait = 1; wait < 40; wait++) {
    const emu = served(startGame());
    emu.write8(emu.symbols.addr('fn_pace'), pace);
    emu.idle(wait);  // (another roll of the dice)
    emu.write8(emu.symbols.addr('phase'), PHASE_RALLY);
    emu.write8(emu.symbols.addr('last_touch'), YOU);
    emu.write8(emu.symbols.addr('holder'), YOU);
    emu.write8(emu.symbols.addr('cpu_sets'), 0);
    placePlayer(emu, CPU, 80, 40);
    placePlayer(emu, YOU, youX, youY);
    placeBall(emu, 80, 110);
    set16(emu, 'ball_z', 16 * 8);
    set16(emu, 'ball_vy', -20);
    set16(emu, 'ball_vx', 0);
    emu.write8(emu.symbols.addr('ball_flight'), emu.v('ball_flight') + 1);
    const hits = [];
    let n = 0, land = null;
    for (let f = 0; f < 260 && land === null; f++) {
      emu.idle(1);
      if (at(emu, 'pl_shots', CPU) > n) {
        n = at(emu, 'pl_shots', CPU);
        hits.push({ power: emu.v('ball_power'), move: at(emu, 'pl_last_move', CPU), vx: emu.v('ball_vx', 'i16'), vy: emu.v('ball_vy', 'i16'), smash: emu.v('ball_smash'), slam: emu.v('ball_slammed'), f });
      }
      if (hits.length >= 2 && emu.v('ball_z', 'i16') <= 0) land = { x: emu.v('ball_x', 'i16') >> 4, y: emu.v('ball_y', 'i16') >> 4, f };
    }
    if (emu.v('cpu_sets')) return { hits, land };
  }
  assert.fail('the CPU never set');
}

// Its attack off the set goes at a drive's pace, not a slam on fire (playtest 2026-12-06:
// "the CPU shots all seem to die too quickly for me to respond").
test("the CPU sets too: you back, it sets forward and heads it short; you wide, out to the side and angled away; else up, a bicycle kick; none on fire", () => {
  const deep = cpuSets(80, 205), wide = cpuSets(130, 170), mid = cpuSets(80, 165);
  for (const [name, r] of Object.entries({ deep, wide, mid })) {
    assert.equal(r.hits[0].move, MOVE_CONTROL, `${name}: a set first`);
    assert.ok(r.hits.length >= 2 && !r.hits[1].slam && !r.hits[1].power, `${name}: then a strike off it, not a slam on fire`);
    assert.ok(r.land.f - r.hits[1].f >= 40, `${name}: time to get there (${r.land.f - r.hits[1].f} frames)`);
    assert.ok(r.land && r.land.y > 112 && r.land.y <= 224 && r.land.x >= 8 && r.land.x <= 152, `${name}: in your half (${JSON.stringify(r.land)})`);
  }
  assert.ok(deep.hits[0].vy > 2, 'you back: set forward');
  assert.ok(deep.hits[1].move === MOVE_HEADER && deep.land.y < 150, `headed short (${deep.land.y})`);
  assert.ok(wide.hits[0].vx !== 0, 'you wide: set out to the side');
  assert.ok(wide.land.x < 60, `angled away from you (${wide.land.x})`);
  assert.ok(mid.hits[0].vx === 0 && mid.hits[0].vy === 2 && mid.hits[1].move === MOVE_BICYCLE, 'else up in front: the bicycle kick');
});
