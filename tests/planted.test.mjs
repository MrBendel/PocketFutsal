// Readying a strike plants you only once the ball's coming: a tap is a kick, and you run on
// to meet it; powering up locks you, the d-pad only aiming, run onto the spot if you're near it
// (play.c, you_planted; play_ai.c, you_lock).
import { test } from 'node:test';
import { assert, startGame, served, YOU, CPU, PHASE_RALLY, at, set16, placeBall, placePlayer } from './helpers.mjs';

/** Mid-rally, your shot just struck and heading over the net to the CPU. */
function afterYourKick() {
  const emu = served(startGame());
  emu.write8(emu.symbols.addr('cpu_idle'), 1);
  emu.write8(emu.symbols.addr('phase'), PHASE_RALLY);
  emu.write8(emu.symbols.addr('last_touch'), YOU);
  placePlayer(emu, CPU, 80, 30);
  placePlayer(emu, YOU, 40, 180);
  placeBall(emu, 60, 150);
  set16(emu, 'ball_z', 16 * 10);
  set16(emu, 'ball_vy', -20);
  return emu;
}

test("queued while your own shot is going over, you still run; powering up with the ball coming, the d-pad only aims: far from the spot you stay, near it you're run onto it", () => {
  const emu = afterYourKick();
  emu.tap('A').tap('A');  // two presses: a power-up (one is a kick, at the air)
  assert.ok(at(emu, 'pl_shot', YOU), 'queued');
  let x0 = at(emu, 'pl_x', YOU, 'i16');
  emu.hold('RIGHT', 20);
  assert.ok(at(emu, 'pl_x', YOU, 'i16') - x0 > 16 * 20, 'ran right with the strike queued');
  assert.ok(at(emu, 'pl_shot', YOU), 'still queued');
  emu.idle(20);  // stopped
  // The CPU's return, over the net high and slow, coming down to the left of the middle:
  // you're over on the right, well away from where you'll meet it.
  emu.write8(emu.symbols.addr('last_touch'), CPU);
  placePlayer(emu, YOU, 100, 150);
  placeBall(emu, 60, 100);
  set16(emu, 'ball_z', 16 * 40);
  set16(emu, 'ball_vy', 12);
  emu.write8(emu.symbols.addr('ball_landings'), 0);
  emu.write8(emu.symbols.addr('ball_flight'), emu.v('ball_flight') + 1);  // a new flight: traced afresh
  emu.hold('A', 2);  // the third press: on, the ball coming
  emu.idle(4);       // (the spot traced)
  const spot = at(emu, 'meet_x', YOU, 'i16');
  assert.ok(at(emu, 'pl_charge', YOU) >= 16, 'three presses: half a meter or more, flashing');
  assert.ok(100 - spot > 30, `the spot (${spot}) well across`);
  x0 = at(emu, 'pl_x', YOU, 'i16');
  const y0 = at(emu, 'pl_y', YOU, 'i16');
  emu.hold('LEFT', 10);
  assert.ok(Math.abs(x0 - at(emu, 'pl_x', YOU, 'i16')) <= 16, 'far from it, powering up: the d-pad no longer runs you');
  assert.equal(at(emu, 'pl_aim', YOU), 0, 'it aims left');
  emu.hold('UP', 6);
  assert.ok(Math.abs(y0 - at(emu, 'pl_y', YOU, 'i16')) <= 16, 'nor up');
  assert.equal(at(emu, 'pl_depth', YOU), 2, 'it aims deep');
  // Near it: run onto it and locked there, RIGHT (back the way you came) only aiming.
  placePlayer(emu, YOU, spot + 20, at(emu, 'meet_y', YOU, 'i16'));
  emu.hold('RIGHT', 4);
  assert.equal(at(emu, 'pl_aim', YOU), 2, 'aimed right');
  emu.hold('RIGHT', 12);
  assert.ok(Math.abs((at(emu, 'pl_x', YOU, 'i16') >> 4) - spot) <= 2, `on the spot: ${at(emu, 'pl_x', YOU, 'i16') >> 4} for ${spot}`);
});

/** Mid-rally, the CPU's ball rolling at you from (80, y) at 2.25 px a frame; you at (80, 190). */
function coming(y) {
  const emu = served(startGame());
  emu.write8(emu.symbols.addr('cpu_idle'), 1);
  emu.write8(emu.symbols.addr('phase'), PHASE_RALLY);
  emu.write8(emu.symbols.addr('last_touch'), CPU);
  emu.write8(emu.symbols.addr('holder'), YOU);
  placePlayer(emu, CPU, 20, 20);
  placePlayer(emu, YOU, 80, 190);
  placeBall(emu, 80, y);
  set16(emu, 'ball_vy', 36);
  return emu;
}

test('a press is a kick, now: the ball there in time is struck; too early, a whiff', () => {
  const near = coming(172);  // a few frames off
  near.tap('A');
  assert.ok(near.v('you_swing'), 'swinging (the kick pose)');
  near.until((e) => at(e, 'pl_shots', YOU) > 0, 12, 'the kick meeting it');
  assert.ok(near.v('ball_vy', 'i16') < 0, 'returned');

  const early = coming(124);  // about 30 frames off: past the kick
  early.tap('A');
  assert.ok(early.v('you_swing'), 'swinging');
  early.idle(14);
  assert.equal(early.v('you_swing'), 0, 'the kick over');
  assert.equal(at(early, 'pl_shot', YOU), 0, 'a whiff: the strike gone');
  assert.equal(at(early, 'pl_shots', YOU), 0, 'nothing struck');
});

test('a second press in the kick makes it a power-up: queued till the ball comes, then struck', () => {
  const emu = coming(124);
  emu.tap('A').tap('A');
  assert.equal(emu.v('you_swing'), 0, 'the kick called off');
  emu.idle(14);
  assert.ok(at(emu, 'pl_shot', YOU), 'still queued past the kick');
  emu.until((e) => at(e, 'pl_shots', YOU) > 0, 80, 'the strike');
  assert.ok(emu.v('ball_vy', 'i16') < 0, 'returned');
});

test("your control touch (B) is for your slam: the CPU waits back, it doesn't rush the net for it", () => {
  const emu = served(startGame());
  emu.write8(emu.symbols.addr('phase'), PHASE_RALLY);
  emu.write8(emu.symbols.addr('last_touch'), CPU);
  emu.write8(emu.symbols.addr('holder'), YOU);
  placePlayer(emu, CPU, 80, 30);
  placePlayer(emu, YOU, 80, 170);
  placeBall(emu, 80, 130);
  set16(emu, 'ball_z', 16 * 4);
  set16(emu, 'ball_vy', 24);
  emu.write8(emu.symbols.addr('ball_flight'), emu.v('ball_flight') + 1);
  emu.tap('B');
  emu.until((e) => at(e, 'pl_shots', YOU) > 0, 60, 'the touch');
  assert.equal(at(emu, 'pl_last_move', YOU), 7, 'a control touch (MOVE_CONTROL)');
  let nearest = 0;
  for (let f = 0; f < 60; f++) { emu.idle(1); nearest = Math.max(nearest, at(emu, 'pl_y', CPU, 'i16') >> 4); }
  assert.ok(nearest < 40, `the CPU stayed back (came to ${nearest}; it ran to 91, by the net)`);
});
