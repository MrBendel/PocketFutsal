// RPG World (4 Club Interiors + Travel Sub-Menu) & the Futnet league pyramid:
//   - Title screen CLUB CAREER -> Clubhouse Lobby (16x16 campus sprites)
//   - START -> TRAVEL sub-menu warps between Clubhouse, Locker Room, Training Gym, Match Tunnel
//   - 4-way movement, collision, 32x32 portrait dialogue, League Table & Trophy Case
//   - Training Gym interactive drill stations -> STATE_MINIGAME and B back to Gym
//   - Winning 3 Futnet league matches promotes Div 3 -> Div 2 + trophy + XP + SRAM persistence
import { test } from 'node:test';
import {
  assert, boot, settle, bootToTitle, matchGolden, FRAME_LIMIT,
  TITLE, PLAY, GAME_OVER, MINIGAME, WORLD,
} from './helpers.mjs';

const WUI = { WALK: 0, DIALOG: 1, TABLE: 2, TROPHIES: 3, MENU: 4, TRAVEL: 5 };
const ROOM = { CLUBHOUSE: 0, LOCKER: 1, GYM: 2, TUNNEL: 3 };

function enterClubhouse(e = bootToTitle()) {
  // Menu text redraws can span two video frames; hold and release long enough
  // for each edge to be sampled with the background music running too.
  for(let i=0;i<2;i++)e.hold('DOWN',2).idle(2);
  e.tap('A');
  return settle(e, WORLD, 'clubhouse lobby');
}

function travelTo(e, room) {
  e.tap('START').idle(2).tap('A').idle(2);  // CLUB MENU -> TRAVEL
  assert.equal(e.v('world_ui'), WUI.TRAVEL);
  while (e.v('world_travel_sel') !== room) e.tap('DOWN').idle(2);
  e.tap('A');
  e.idle(2);
  return settle(e, WORLD, `travel to room ${room}`);
}

// Read LeagueState struct fields: division(0), matchday(1), wins[4](2..5), losses[4](6..9), gd[4](10..13), trophies(14), seasons(15)
const LEAGUE_SIZE = 16;
function readLeague(e) {
  const base = e.symbols.addr('league');
  return {
    division: e.read8(base + 0),
    matchday: e.read8(base + 1),
    wins: [0, 1, 2, 3].map((i) => e.read8(base + 2 + i)),
    losses: [0, 1, 2, 3].map((i) => e.read8(base + 6 + i)),
    trophies: e.read8(base + 14),
    seasons: e.read8(base + 15),
  };
}

test('CLUB CAREER enters Clubhouse Lobby, supports walking, collision, and 32x32 portrait dialogue', () => {
  const e = enterClubhouse();
  assert.equal(e.v('world_ui'), WUI.WALK);
  assert.equal(e.v('world_room'), ROOM.CLUBHOUSE);
  assert.equal(e.v('world_px'), 72);
  assert.equal(e.v('world_py'), 96);
  matchGolden(e, 'world-clubhouse');

  // Walk left and up to the Reception Counter (Coach Cap)
  e.hold('LEFT', 36).hold('UP', 48);
  assert.ok(e.v('world_px') < 50, `walked left to counter (px=${e.v('world_px')})`);
  assert.ok(e.v('world_py') >= 48, `counter blocks walking through it (py=${e.v('world_py')})`);

  // Interact with Coach Cap -> 32x32 portrait dialogue + play-the-next-match choice!
  e.tap('A').idle(2);
  assert.equal(e.v('world_ui'), WUI.DIALOG);
  assert.equal(e.v('world_speaker'), 1, 'Coach Cap portrait (index 1)');
  matchGolden(e, 'world-dialog');

  e.tap('DOWN');
  assert.equal(e.v('world_choice'), 1);
  e.tap('B');
  assert.equal(e.v('world_ui'), WUI.WALK);
});

test('Travel sub-menu moves between all 4 interiors (Clubhouse, Locker Room, Training Gym, Match Tunnel)', () => {
  const e = enterClubhouse();

  // Open Travel sub-menu from START menu
  e.tap('START').idle(2).tap('A').idle(2);
  assert.equal(e.v('world_ui'), WUI.TRAVEL);
  matchGolden(e, 'world-travel');
  e.tap('B').idle(2).tap('B').idle(2);  // close back to walking

  // 1) Locker Room
  travelTo(e, ROOM.LOCKER);
  assert.equal(e.v('world_room'), ROOM.LOCKER);
  matchGolden(e, 'world-locker');

  // 2) Indoor Training Gym + launch Keepy-Uppy drill station -> B returns to Gym!
  travelTo(e, ROOM.GYM);
  assert.equal(e.v('world_room'), ROOM.GYM);
  matchGolden(e, 'world-gym');
  // Walk up to center Keepy-Uppy circle (spawn is 72, 112 -> walk up to y~80) and press A
  e.hold('UP', 30).tap('A').idle(2);
  assert.equal(e.v('world_ui'), WUI.DIALOG, 'Keepy-Uppy station prompt opens');
  e.tap('A');  // PLAY DRILL
  settle(e, MINIGAME, 'gym station -> mini game brief');
  assert.equal(e.v('world_return_mg'), 1);
  e.idle(20).tap('B');
  settle(e, WORLD, 'B from gym drill returns to Training Gym');
  assert.equal(e.v('world_room'), ROOM.GYM);

  // 3) Match Tunnel + talk to Rival Captain
  travelTo(e, ROOM.TUNNEL);
  assert.equal(e.v('world_room'), ROOM.TUNNEL);
  matchGolden(e, 'world-tunnel');
  e.hold('UP', 52).tap('A').idle(2);
  assert.equal(e.v('world_ui'), WUI.DIALOG, 'Rival Captain pre-match banter opens');
  e.tap('B');

  // 4) Walk out south door of Match Tunnel -> returns to Clubhouse Lobby!
  e.hold('DOWN', 70);
  settle(e, WORLD, 'tunnel south door -> clubhouse');
  assert.equal(e.v('world_room'), ROOM.CLUBHOUSE);
});

test('League Table Board shows the Futnet league and Trophy Case displays its 4 tiers', () => {
  const e = enterClubhouse();
  // Open Club Menu with START -> DOWN -> LEAGUE TABLE
  e.tap('START').tap('DOWN');
  assert.equal(e.v('world_ui'), WUI.MENU);
  e.tap('A').idle(2);
  assert.equal(e.v('world_ui'), WUI.TABLE);
  matchGolden(e, 'world-table');
  e.tap('B');
  assert.equal(e.v('world_ui'), WUI.WALK);

  // Open Trophy Case via START -> DOWN -> A (menu_sel stays at 1, DOWN -> 2)
  e.tap('START').tap('DOWN').tap('A').idle(2);
  assert.equal(e.v('world_ui'), WUI.TROPHIES);
  matchGolden(e, 'world-trophies');
  e.tap('B');
  assert.equal(e.v('world_ui'), WUI.WALK);
});

test('winning 3 league matches promotes Div 3 -> Div 2, awards trophy & XP, and persists in SRAM', () => {
  const e = enterClubhouse();
  const xpBefore = e.v('stat_xp', 'u16');

  for (let md = 0; md < 3; md++) {
    e.tap('START').tap('DOWN').tap('A').idle(2);  // menu_sel 0 (TRAVEL) -> 1 (LEAGUE TABLE)
    assert.equal(e.v('world_ui'), WUI.TABLE);
    e.tap('A');
    settle(e, PLAY, `futnet league md ${md + 1}`);
    assert.equal(e.v('league_active'), 1);
    assert.equal(e.v('fn_pace'), 0, 'Div 3 plays the Casual CPU');

    e.write8(e.symbols.addr('score') + 0, 11);
    e.write8(e.symbols.addr('score') + 1, 4);
    e.write8(e.symbols.addr('winner'), 0);
    e.write8(e.symbols.addr('next_state'), GAME_OVER);
    settle(e, GAME_OVER, 'league full time');
    e.idle(35).tap('START');
    settle(e, WORLD, 'return to clubhouse after match');

    assert.equal(e.v('world_ui'), WUI.DIALOG, 'post-match dialog opens on return');
    e.tap('A');
    assert.equal(e.v('world_ui'), WUI.TABLE);
    e.tap('B');
    assert.equal(e.v('world_ui'), WUI.WALK);
  }

  const league = readLeague(e);
  assert.equal(league.division, 1, 'promoted from Div 3 (0) to Div 2 (1)');
  assert.equal(league.trophies & 1, 1, 'earned Div 3 trophy');
  assert.equal(league.matchday, 0, 'new season reset to matchday 0');
  assert.equal(league.seasons, 1);
  assert.ok(e.v('stat_lv') > 1 || e.v('stat_xp', 'u16') > xpBefore, 'earned career match + promotion XP');

  // Div 2's first match: a Normal CPU, recorded in the new season's table.
  e.tap('START').tap('DOWN').tap('A').idle(2).tap('A');
  settle(e, PLAY, 'div 2 md 1');
  assert.equal(e.v('fn_pace'), 1, 'Div 2 plays the Normal CPU');
  e.write8(e.symbols.addr('score') + 0, 11);
  e.write8(e.symbols.addr('score') + 1, 4);
  e.write8(e.symbols.addr('winner'), 0);
  e.write8(e.symbols.addr('next_state'), GAME_OVER);
  settle(e, GAME_OVER, 'div 2 full time');
  e.idle(35).tap('START');
  settle(e, WORLD, 'return from div 2 match');
  assert.equal(readLeague(e).wins[0], 1, 'Div 2 recorded 1 win');

  // Verify SRAM persistence across reboot!
  const sram = e.sram();
  const f = boot();
  f.setSram(sram);
  settle(f, TITLE, 'reboot with career sram');
  assert.equal(f.v('progress_from_save'), 1, 'loaded career save from SRAM');
  assert.equal(readLeague(f).division, 1, 'Div 2 promotion persisted in SRAM');
  assert.equal(readLeague(f).trophies & 1, 1, 'Div 3 trophy persisted in SRAM');
  assert.equal(readLeague(f).wins[0], 1, 'Div 2 win persisted in SRAM');
});

test('Clubhouse Gym door walks into Training Gym and all rooms stay inside frame budget', () => {
  const e = enterClubhouse();
  e.hold('LEFT', 48).hold('DOWN', 40);
  settle(e, WORLD, 'clubhouse gym door -> indoor training gym');
  assert.equal(e.v('world_room'), ROOM.GYM);

  let worst = 0;
  for (let i = 0; i < 60; i++) {
    e.hold(i < 30 ? 'RIGHT' : 'UP', 1);
    if (e.lastFrameCycles > worst) worst = e.lastFrameCycles;
  }
  assert.ok(worst < FRAME_LIMIT / 2, `World worst frame ${worst} exceeded half budget ${FRAME_LIMIT / 2}`);
});

test('a league match level at 10 goes to penalties against the other side: its winner takes the match 11 - 10', () => {
  const e = enterClubhouse();
  e.tap('START').tap('DOWN').tap('A').idle(2).tap('A');
  settle(e, PLAY, 'league match');
  // 10 all, the point's celebration ending.
  e.write8(e.symbols.addr('score') + 0, 10);
  e.write8(e.symbols.addr('score') + 1, 10);
  e.write8(e.symbols.addr('set_won'), 0);
  e.write8(e.symbols.addr('last_scorer'), 1);
  e.write8(e.symbols.addr('goal_timer'), 2);
  settle(e, MINIGAME, 'penalties');
  assert.equal(e.v('league_penalties'), 1);
  assert.equal(e.v('mg_id'), 3, 'a shootout');
  assert.equal(e.v('mg_phase'), 1, 'straight in, no brief card');
  assert.equal(e.v('mg_shootout_rival'), e.read8(e.symbols.addr('pl_char') + 1), "the other side's character");
  e.until((x) => x.v('mg_run') === 1, 120, 'GO!');
  // Win it 4 - 2.
  e.write8(e.symbols.addr('mg_shootout_you_goals'), 4);
  e.write8(e.symbols.addr('mg_shootout_cpu_goals'), 2);
  e.write8(e.symbols.addr('mg_won'), 1);
  e.writeBytes(e.symbols.addr('mg_timer'), [0, 0]);
  e.write8(e.symbols.addr('mg_run'), 2);
  settle(e, GAME_OVER, 'full time, on penalties');
  assert.equal(e.v('winner'), 0);
  assert.deepEqual([e.read8(e.symbols.addr('score')), e.read8(e.symbols.addr('score') + 1)], [11, 10]);
  matchGolden(e, 'league-penalties-full-time');
  e.idle(35).tap('START');
  settle(e, WORLD, 'back to the clubhouse');
  assert.equal(e.v('league_penalties'), 0);
  const l = readLeague(e);
  assert.equal(l.wins[0], 1, 'the match won');
  assert.equal(e.read8(e.symbols.addr('league') + 10), 1, 'by a point');
});
