// The calls after a point: ACE! (and RETURN ACE!), then the score: DEUCE, SET POINT /
// MATCH POINT, NEXT POINT WINS.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startGame, served, at, matchGolden, YOU, CPU, PHASE_RALLY, POINT_BOUNCE } from './helpers.mjs';

const ACE_SERVE = 1, ACE_RETURN = 2;
const CALL_DEUCE = 1, CALL_DECIDER = 2, CALL_YOU = 4, CALL_CPU = 8, CALL_MATCH = 16;
const GOAL_FRAMES = 110;

/** Your serve from the score `you`-`cpu`, kicked at the toss's peak, the CPU standing still: an ace. */
function ace(you, cpu) {
  const emu = served(startGame());
  emu.write8(emu.symbols.addr('cpu_idle'), 1);
  emu.write8(emu.symbols.addr('score'), you);
  emu.write8(emu.symbols.addr('score') + 1, cpu);
  emu.tap('A');
  emu.until((e) => e.v('ball_vz', 'i16') <= 1, 60, 'the peak');
  emu.tap('A');
  assert.equal(emu.v('phase'), PHASE_RALLY);
  emu.until((e) => e.v('goal_timer'), 240, 'the point');
  return emu;
}

test('an ace: your serve never touched, ACE! big in the middle and in the call', () => {
  const emu = ace(0, 0);
  assert.equal(at(emu, 'score', YOU), 1);
  assert.equal(emu.v('point_reason'), POINT_BOUNCE);
  assert.equal(emu.v('point_ace'), ACE_SERVE);
  assert.equal(emu.v('point_call'), 0, '1-0: nothing to call');
  emu.idle(12);
  const oam = (k) => [emu.read8(0xFE00 + k * 4), emu.read8(0xFE00 + k * 4 + 1), emu.read8(0xFE00 + k * 4 + 2)];
  const letters = [35, 36, 37, 38].map(oam);
  assert.deepEqual(letters.map((l) => l[2]), [234, 228, 230, 232], 'A C E !');
  assert.deepEqual(letters.map((l) => l[1]), [72, 80, 88, 96], 'centred');
  assert.equal(oam(39)[0], 0, 'the fifth letter off the screen');
  matchGolden(emu, 'call-ace');
});

test('the score called in the banner\'s second half: deuce, match point, the decider', () => {
  for (const [you, cpu, call] of [[9, 10, CALL_DEUCE], [11, 12, CALL_DEUCE], [9, 9, CALL_YOU | CALL_MATCH],
    [13, 14, CALL_DECIDER], [3, 4, 0]]) {
    const emu = ace(you, cpu);
    assert.equal(emu.v('point_call'), call, `${you + 1}-${cpu}`);
    if (call === CALL_DEUCE && you === 9) {
      emu.until((e) => e.v('goal_timer') < GOAL_FRAMES / 2 - 2, GOAL_FRAMES, 'the second half');
      matchGolden(emu, 'call-deuce');
    }
  }
  const won = ace(10, 9);
  assert.equal(won.v('set_won'), 1, '11-9: the set');
  assert.equal(won.v('point_call'), 0, 'nothing called with the set won');
});

test('set point (a best of three, the first set) and the CPU\'s set point', () => {
  const emu = served(startGame());
  emu.write8(emu.symbols.addr('match_sets'), 2);
  emu.write8(emu.symbols.addr('cpu_idle'), 1);
  emu.write8(emu.symbols.addr('score'), 9);
  emu.write8(emu.symbols.addr('score') + 1, 9);
  emu.tap('A');
  emu.until((e) => e.v('ball_vz', 'i16') <= 1, 60, 'the peak');
  emu.tap('A');
  emu.until((e) => e.v('goal_timer'), 240, 'the point');
  assert.equal(emu.v('point_call'), CALL_YOU, '10-9, no set won yet: set point');
});

test('a return ace: the server never touches the return', () => {
  const emu = served(startGame());
  // Played by your side's AI, till a point with the CPU's server_hits at 1 goes to you.
  emu.write8(emu.symbols.addr('you_ai'), 1);
  let found = false;
  for (let k = 0; k < 40 && !found; k++) {
    emu.until((e) => e.v('goal_timer'), 1500, 'a point');
    if (emu.v('last_scorer') === YOU && emu.v('server') === CPU && emu.v('server_hits') === 1 && emu.v('point_reason') === POINT_BOUNCE) {
      assert.equal(emu.v('point_ace'), ACE_RETURN);
      found = true;
    }
    emu.write8(emu.symbols.addr('score'), 0);  // (no set won: the match goes on)
    emu.write8(emu.symbols.addr('score') + 1, 0);
    emu.until((e) => !e.v('goal_timer'), 200, 'the next serve');
  }
  assert.ok(found, 'a return ace in 40 points');
});
