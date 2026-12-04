// The drills (the training hub's first row; src/play_mini.c, cards in src/minigame.c):
// a skill each on the match, the ball machine feeding gentle drives to you. Passed,
// the next opens (saved); no score, no XP.
import { test } from 'node:test';
import { assert, matchGolden, px, at, YOU, TRAINING, settle } from './helpers.mjs';
import { toTraining, openGame, phaseSettled, goLive, toResults, MG, MG_PH, MG_RUN } from './mg_helpers.mjs';

const RETURN = 0, AIM = 1, POWER = 2;

/** The drills' brief, with the ones before `which` passed. */
function openDrill(which, seed = 4242) {
  const t = toTraining();
  t.write8(t.symbols.addr('drills_passed'), (1 << which) - 1);
  const e = openGame(MG.DRILL, t);
  e.writeBytes(e.symbols.addr('test_seed'), [seed & 255, seed >> 8]);
  return e.idle(25);
}
function playDrill(which, seed) {
  const e = openDrill(which, seed);
  assert.equal(e.v('drill_id'), which);
  e.tap('A');
  phaseSettled(e, MG_PH.PLAY, 200, 'the drill');
  return goLive(e);
}

/**
 * A frame of the bot: to where it means to meet the machine's ball, A once there;
 * readied, `ready` says what to hold (the way to aim; 'A' some frames, to power up).
 */
function botFrame(e, ready = () => '') {
  const x = px(at(e, 'pl_x', YOU, 'i16')), y = px(at(e, 'pl_y', YOU, 'i16'));
  const mx = at(e, 'meet_x', YOU, 'i16'), my = at(e, 'meet_y', YOU, 'i16');
  const coming = e.v('last_touch') === 1 && e.v('phase') === 2 && e.v('ball_vy', 'i16') > 0;
  const keys = [];
  if (at(e, 'pl_shot', YOU)) {
    const k = ready(e);
    if (k) keys.push(k);
  } else if (coming) {
    if (mx < x - 2) keys.push('LEFT'); else if (mx > x + 2) keys.push('RIGHT');
    if (my < y - 2) keys.push('UP'); else if (my > y + 2) keys.push('DOWN');
    if (Math.abs(mx - x) <= 4 && Math.abs(my - y) <= 4 && px(e.v('ball_y', 'i16')) > 112) keys.push('A');
  }
  e.hold(keys.join('+'), 1);
}
/** The bot until the drill's passed (or `frames`). */
function botUntilPassed(e, ready, frames = 4000) {
  for (let f = 0; f < frames && e.v('mg_run') === MG_RUN.LIVE; f++) botFrame(e, ready);
  return e;
}
/** The bot until a ball of yours is judged (back over and in, or not). */
function botOneBall(e, ready) {
  const balls = e.v('wall_shots');
  for (let f = 0; f < 600 && e.v('wall_shots') === balls; f++) botFrame(e, ready);  // (the next fed)
  for (let f = 0; f < 600 && e.v('wall_shots') === balls + 1 && e.v('mg_run') === MG_RUN.LIVE; f++) botFrame(e, ready);
  return e;
}

test('DRILLS head the training hub: the first opens, the rest wait their turn', () => {
  const t = toTraining();
  assert.equal(t.v('train_sel'), 0, 'the drills first');
  const e = openGame(MG.DRILL, t);
  assert.equal(e.v('mg_id'), MG.DRILL);
  assert.equal(e.v('drill_id'), RETURN, 'the first not passed');
  e.idle(25);
  matchGolden(e, 'drill-brief');
  e.tap('RIGHT').idle(30);
  assert.equal(e.v('drill_id'), RETURN, 'the next not open yet');
  settle(e.tap('B'), TRAINING, 'back to the hub');
  assert.equal(e.v('train_sel'), 0);
});

test('RETURN IT: three back over and in passes it, saved; A goes on to AIM', () => {
  const e = playDrill(RETURN);
  assert.equal(e.v('play_mode'), 1, 'on the ball machine');
  e.idle(140);
  matchGolden(e, 'drill-play');
  botUntilPassed(e);
  assert.equal(e.v('drill_count'), 3);
  assert.equal(e.v('mg_won'), 1);
  toResults(e);
  assert.equal(e.v('drills_passed') & 1, 1, 'passed');
  matchGolden(e, 'drill-passed');
  e.tap('A');
  phaseSettled(e, MG_PH.BRIEF, 200, 'the next drill');
  assert.equal(e.v('drill_id'), AIM);
  e.idle(25).tap('LEFT').idle(2);
  phaseSettled(e, MG_PH.BRIEF, 200, 'back a drill');
  assert.equal(e.v('drill_id'), RETURN, 'both open now: LEFT steps back');
});

test('AIM: a return the other way does not count; held to the ring\'s side, it does', () => {
  const e = playDrill(AIM);
  assert.equal(e.v('drill_target'), 0, 'the left first');
  botOneBall(e, () => 'RIGHT');
  assert.equal(e.v('drill_count'), 0, 'aimed right: not counted');
  botUntilPassed(e, (ee) => (ee.v('drill_target') ? 'RIGHT' : 'LEFT'));
  assert.equal(e.v('mg_won'), 1, 'four aimed in');
  assert.equal(e.v('drill_count'), 4);
});

test('POWER: a plain return does not count; on fire, it does', () => {
  const e = playDrill(POWER);
  botOneBall(e);
  assert.equal(e.v('drill_count'), 0, 'plain: not counted');
  botUntilPassed(e, (ee) => ((ee.v('frame_count') & 3) ? '' : 'A'), 6000);
  assert.equal(e.v('mg_won'), 1, 'two on fire');
});
