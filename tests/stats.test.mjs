// The players' stats (play.c, "the players' stats"): Speed and Control, levels 1-8,
// written at the title before the match starts (as the RPG will set them).
import { test } from 'node:test';
import {
  assert, bootToTitle, toSetup, startGame, served, settle, OPTIONS, YOU, CPU, SHOT_POWER, MOVE_SLIDE, PHASE_RALLY,
  at, set16, placeBall, placePlayer,
} from './helpers.mjs';

/** A match started with these levels: { speed: [you, cpu], control: [you, cpu] }. */
function withStats({ speed = [4, 4], control = [4, 4], pace } = {}) {
  const emu = bootToTitle();
  if (pace !== undefined) emu.write8(emu.symbols.addr('fn_pace'), pace);
  emu.writeBytes(emu.symbols.addr('pl_speed_lv'), speed);
  emu.writeBytes(emu.symbols.addr('pl_control_lv'), control);
  return served(startGame(emu));
}

/** Mid-rally, the CPU (which struck last) standing still, you at (x, 190), the ball loose far off. */
function quiet(emu, x = 80) {
  emu.write8(emu.symbols.addr('cpu_idle'), 1);
  emu.write8(emu.symbols.addr('phase'), PHASE_RALLY);
  emu.write8(emu.symbols.addr('last_touch'), CPU);
  emu.write8(emu.symbols.addr('holder'), YOU);
  placePlayer(emu, CPU, 20, 20);
  placePlayer(emu, YOU, x, 190);
  placeBall(emu, 40, 140);
  for (const n of ['ball_z', 'ball_vx', 'ball_vy', 'ball_vz']) set16(emu, n, 0);
  return emu;
}

test('the middle levels are the old tuning: your 22 a frame, the CPU 20, fire met at 19 and 12 (yours 8 till presses went 4 to 11), on Normal', () => {
  const emu = withStats({ pace: 1 });
  assert.equal(at(emu, 'pl_top', YOU, 'i8'), 22);
  assert.equal(at(emu, 'pl_top', CPU, 'i8'), 20);
  assert.equal(at(emu, 'pl_fire_meet', YOU), 19);
  assert.equal(at(emu, 'pl_fire_meet', CPU), 12);
  assert.equal(emu.v('cpu_calm', 'i8'), 30);
});

test('Speed: a faster player runs further, and takes longer to stop', () => {
  const run = (lv) => {
    const emu = quiet(withStats({ speed: [lv, 4] }), 40);
    const x0 = at(emu, 'pl_x', YOU, 'i16');
    emu.hold('RIGHT', 24);
    const ran = at(emu, 'pl_x', YOU, 'i16') - x0;
    let coast = 0;
    while (at(emu, 'pl_vx', YOU, 'i8') && coast < 60) { emu.idle(1); coast++; }
    return { ran, coast };
  };
  const slow = run(1), mid = run(4), fast = run(8);
  assert.ok(slow.ran < mid.ran && mid.ran < fast.ran, `ran ${slow.ran} ${mid.ran} ${fast.ran}`);
  assert.ok(slow.coast < mid.coast && mid.coast < fast.coast, `coasted ${slow.coast} ${mid.coast} ${fast.coast} frames`);
});

test('Speed: up off a missed slide sooner (level 8) or later (level 1)', () => {
  const floor = (lv) => {
    const emu = quiet(withStats({ speed: [lv, 4] }));
    emu.write8(emu.symbols.addr('pl_move') + YOU, MOVE_SLIDE);
    emu.write8(emu.symbols.addr('pl_move_timer') + YOU, 64);
    let f = 0;
    while (at(emu, 'pl_move_timer', YOU) && f < 200) { emu.idle(1); f++; }
    return f;
  };
  const slow = floor(1), mid = floor(4), fast = floor(8);
  assert.equal(mid, 64, 'the middle: as before');
  assert.ok(fast <= 50 && slow >= 80, `on the floor ${slow} ${mid} ${fast} frames`);
});

test('Control, the defensive stat: the charge that meets a ball on fire cleanly', () => {
  // Your strike readied with this much charge, a ball on fire rolling at you.
  const meet = (lv, charge) => {
    const emu = quiet(withStats({ control: [lv, 4] }));
    emu.write8(emu.symbols.addr('pl_shot') + YOU, SHOT_POWER);
    emu.write8(emu.symbols.addr('pl_charge') + YOU, charge);
    placeBall(emu, 80, 150);
    set16(emu, 'ball_vy', 64);
    emu.write8(emu.symbols.addr('ball_power'), 1);
    emu.until((e) => at(e, 'pl_shots', YOU) > 0, 40, 'the touch');
    return emu.v('ball_pop') ? 'popped' : 'clean';
  };
  assert.equal(meet(4, 18), 'popped', 'the middle: 19 to meet it');
  assert.equal(meet(4, 19), 'clean');
  assert.equal(meet(8, 15), 'clean', 'level 8: 15 is enough');
  assert.equal(meet(1, 24), 'popped', 'level 1: it takes 25');
  assert.equal(at(withStats({ control: [4, 8], pace: 1 }), 'pl_fire_meet', CPU), 8, "the CPU's too");
  assert.equal(withStats({ control: [4, 1], pace: 1 }).v('cpu_calm', 'i8'), 18, 'and it mishits under less pressure');
});

// A learning curve (2026-12-06): Expert is what Normal was, Normal near what Casual was.
test('the difficulty (play_stats.c): Casual shaky under fire, slower, aiming further in and straighter; Expert steadier and set for fire with less meter', () => {
  const cpu = (pace) => { const e = withStats({ pace }); return [at(e, 'pl_fire_meet', CPU), e.v('cpu_calm', 'i8'), at(e, 'pl_top', CPU, 'i8'), at(e, 'pl_aim_in', CPU), e.v('cpu_straight')]; };
  assert.deepEqual(cpu(0), [12, -2, 18, 22, 5], 'Casual');
  assert.deepEqual(cpu(1), [12, 30, 20, 16, 3], 'Normal');
  assert.deepEqual(cpu(2), [9, 46, 20, 12, 2], 'Expert: as Normal was');
});

/** Your drive (a power shot, two presses' charge) from (x, 190), aimed LEFT: where it first lands, across. */
function driveLeft(control, x) {
  const emu = withStats({ control: [control, 4] });
  quiet(emu, x);
  emu.write8(emu.symbols.addr('pl_beaten') + CPU, 1);
  placePlayer(emu, CPU, 80, 2);
  placeBall(emu, x, 160);
  set16(emu, 'ball_vy', 32);
  set16(emu, 'ball_vx', 0);
  emu.write8(emu.symbols.addr('pl_shot') + YOU, SHOT_POWER);
  emu.write8(emu.symbols.addr('pl_charge') + YOU, 8);
  emu.until((e) => { e.hold('LEFT', 1); return at(e, 'pl_shots', YOU) > 0; }, 60, 'the strike');
  emu.until((e) => { e.write8(e.symbols.addr('pl_beaten') + CPU, 1); return e.v('ball_landings') > 0; }, 200, 'it landing');
  return emu.v('ball_x', 'i16') >> 4;
}

test('Control takes your aim to the line: at 8, from mid-court, a drive lands on it', () => {
  const mid = driveLeft(4, 80), top = driveLeft(8, 80);
  assert.ok(mid - 8 >= 8 && mid > top + 4, `Control 4: inside the sideline (${mid - 8} px), further in than Control 8`);
  assert.ok(top - 8 >= 0 && top - 8 <= 6, `Control 8: on the line, or nearly (${top - 8} px)`);
});

/** Your drive, two presses, at a ball coming, with Power `power` and the difficulty `pace`. */
function driveWithPower(power, pace = 1) {
  const emu = bootToTitle();
  emu.writeBytes(emu.symbols.addr('pl_power_lv'), [power, 4]);
  emu.write8(emu.symbols.addr('fn_pace'), pace);
  served(startGame(emu));
  emu.write8(emu.symbols.addr('cpu_idle'), 1);
  emu.write8(emu.symbols.addr('phase'), PHASE_RALLY);
  emu.write8(emu.symbols.addr('last_touch'), CPU);
  emu.write8(emu.symbols.addr('holder'), YOU);
  placePlayer(emu, CPU, 20, 20);
  placePlayer(emu, YOU, 80, 190);
  placeBall(emu, 80, 124);
  set16(emu, 'ball_vy', 36);
  emu.tap('A').tap('A');
  emu.until((e) => at(e, 'pl_shots', YOU) > 0, 60, 'the strike');
  return emu;
}

test('Power: a stronger player drives faster, landing sooner; the difficulty moves the CPU\'s two levels', () => {
  const pace = (e) => Math.abs(e.v('ball_vx', 'i16')) + Math.abs(e.v('ball_vy', 'i16'));
  const weak = driveWithPower(1), mid = driveWithPower(4), strong = driveWithPower(8);
  assert.ok(pace(weak) < pace(mid) && pace(mid) < pace(strong), `${pace(weak)} < ${pace(mid)} < ${pace(strong)}`);
  assert.ok(weak.v('arc_t', 'i16') > mid.v('arc_t', 'i16') && mid.v('arc_t', 'i16') > strong.v('arc_t', 'i16'), 'in the air longer, weaker');
  assert.equal(at(mid, 'pl_pace', YOU, 'i8'), 0, 'the middle level: the old tuning');
  assert.equal(at(mid, 'pl_pace', CPU, 'i8'), -12, 'Normal: the CPU two levels down');
  assert.equal(at(driveWithPower(4, 0), 'pl_pace', CPU, 'i8'), -18, 'Casual: four (at level 1)');
  assert.equal(at(driveWithPower(4, 2), 'pl_pace', CPU, 'i8'), 0, 'Expert: at its own level');
});

test('Speed: recovery, still after a strike a while longer (level 1) or off sooner (level 8): the early game slow and deliberate', () => {
  const still = (lv) => {
    const emu = quiet(withStats({ speed: [lv, 4] }));
    placeBall(emu, 80, 150);
    set16(emu, 'ball_vy', 30);
    emu.tap('A');
    emu.until((e) => at(e, 'pl_shots', YOU) > 0, 80, 'the strike');
    const x0 = at(emu, 'pl_x', YOU, 'i16');
    let f = 0;
    while (at(emu, 'pl_x', YOU, 'i16') === x0 && f < 60) { emu.hold('RIGHT', 1); f++; }
    return f;
  };
  const slow = still(1), mid = still(4), fast = still(8);
  assert.ok(slow >= mid + 10 && mid >= fast + 4, `still for ${slow} ${mid} ${fast} frames`);
});

test('Options player level steps Speed, Control and Power together, 1-8 round, yours and the CPU\'s', () => {
  const emu = bootToTitle();
  emu.tap('RIGHT').idle(34).tap('RIGHT').idle(34);
  settle(emu.tap('A'), OPTIONS, 'Options');
  emu.tap('DOWN').tap('DOWN').tap('DOWN');
  const lv = () => [0, 1].map((i) => ['pl_speed_lv', 'pl_control_lv', 'pl_power_lv'].map((n) => at(emu, n, i)).join(''));
  assert.deepEqual(lv(), ['444', '444']);
  emu.tap('RIGHT');
  assert.deepEqual(lv(), ['555', '555']);
  for (let k = 0; k < 4; k++) emu.tap('RIGHT');
  assert.deepEqual(lv(), ['111', '111'], 'past 8, round to 1');
});

test('the difficulty: after your flashing strike, with you up at the net, the CPU lobs you, more often the harder it is', () => {
  const lobs = (pace) => {
    let n = 0;
    for (let k = 0; k < 8; k++) {
      const emu = withStats({ pace });
      emu.idle(k * 7);  // (a different roll each time)
      emu.write8(emu.symbols.addr('phase'), PHASE_RALLY);
      emu.write8(emu.symbols.addr('last_touch'), YOU);
      emu.write8(emu.symbols.addr('holder'), YOU);
      placePlayer(emu, YOU, 80, 140);
      placePlayer(emu, CPU, 80, 40);
      placeBall(emu, 80, 100);
      set16(emu, 'ball_z', 16 * 12);
      set16(emu, 'ball_vy', -24);
      set16(emu, 'ball_vx', 0);
      emu.write8(emu.symbols.addr('ball_trail'), 1);  // struck flashing
      emu.write8(emu.symbols.addr('ball_flight'), emu.v('ball_flight') + 1);
      emu.until((e) => { placePlayer(e, YOU, 80, 140); return at(e, 'pl_shot', CPU) !== 0; }, 90, 'the CPU readying');
      if (at(emu, 'pl_shot', CPU) === 3) n++;  // SHOT_LOB
    }
    return n;
  };
  const casual = lobs(0), expert = lobs(2);
  assert.ok(expert >= 5, `Expert lobbed ${expert} of 8`);
  assert.ok(casual < expert, `Casual ${casual}, Expert ${expert}`);
});
