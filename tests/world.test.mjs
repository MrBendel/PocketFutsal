// RPG World (Phase 1: Clubhouse Lobby) & Dual-League Pyramid (Futsal 2v2 + Futnet 1v1):
//   - Title screen CLUB CAREER entry -> Clubhouse Lobby (16x16 campus sprites)
//   - 4-way movement, tile/counter/NPC collision, 32x32 portrait dialogue box
//   - Dual League Table (Futsal 2v2 & Futnet 1v1) & Trophy Case screens
//   - Launching league matches -> returning with XP, standings update, and Promotion (Div 3 -> Div 2)
//   - Training Gym door -> STATE_TRAINING and B back to Clubhouse
//   - SRAM persistence & GBC frame budget
import { test } from 'node:test';
import {
  assert, boot, settle, bootToTitle, matchGolden, FRAME_LIMIT,
  TITLE, PLAY, GAME_OVER, FUTSAL, TRAINING, WORLD,
} from './helpers.mjs';

const WUI = { WALK: 0, DIALOG: 1, TABLE: 2, TROPHIES: 3, MENU: 4 };
const LEAGUE_FUTSAL = 0, LEAGUE_FUTNET = 1;
const LE = { NONE: 0, WIN: 1, LOSS: 2, PROMOTED: 3, CHAMPION: 4, SEASON_END: 5 };

function enterClubhouse(e = bootToTitle()) {
  e.tap('DOWN').tap('DOWN').tap('DOWN').tap('A');
  return settle(e, WORLD, 'clubhouse lobby');
}

// Read LeagueState struct fields: division(0), matchday(1), wins[4](2..5), losses[4](6..9), gd[4](10..13), trophies(14), seasons(15)
const LEAGUE_SIZE = 16;
function readLeague(e, kind) {
  const base = e.symbols.addr('leagues') + kind * LEAGUE_SIZE;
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
  assert.equal(e.v('world_px'), 72);
  assert.equal(e.v('world_py'), 96);
  matchGolden(e, 'world-clubhouse');

  // Walk left and up to the Reception Counter (Coach Cap)
  e.hold('LEFT', 36).hold('UP', 48);
  assert.ok(e.v('world_px') < 50, `walked left to counter (px=${e.v('world_px')})`);
  assert.ok(e.v('world_py') >= 48, `counter blocks walking through it (py=${e.v('world_py')})`);

  // Interact with Coach Cap -> 32x32 portrait dialogue + Futsal/Futnet league choice!
  e.tap('A').idle(2);
  assert.equal(e.v('world_ui'), WUI.DIALOG);
  assert.equal(e.v('world_speaker'), 1, 'Coach Cap portrait (index 1)');
  matchGolden(e, 'world-dialog');

  // Toggle choice down to FUTNET 1V1, then cancel with B
  e.tap('DOWN');
  assert.equal(e.v('world_choice'), 1);
  e.tap('B');
  assert.equal(e.v('world_ui'), WUI.WALK);
});

test('League Table Board switches Futsal 2v2 / Futnet 1v1 and Trophy Case displays all 8 tiers', () => {
  const e = enterClubhouse();
  // Open Club Menu with START -> LEAGUE TABLE
  e.tap('START');
  assert.equal(e.v('world_ui'), WUI.MENU);
  e.tap('A').idle(2);
  assert.equal(e.v('world_ui'), WUI.TABLE);
  assert.equal(e.v('world_table_kind'), LEAGUE_FUTSAL);
  matchGolden(e, 'world-table');

  // Flip to Futnet 1v1 table with RIGHT
  e.tap('RIGHT').idle(2);
  assert.equal(e.v('world_table_kind'), LEAGUE_FUTNET);
  e.tap('B');
  assert.equal(e.v('world_ui'), WUI.WALK);

  // Open Trophy Case via START -> DOWN -> A
  e.tap('START').tap('DOWN').tap('A').idle(2);
  assert.equal(e.v('world_ui'), WUI.TROPHIES);
  matchGolden(e, 'world-trophies');
  e.tap('B');
  assert.equal(e.v('world_ui'), WUI.WALK);
});

test('winning 3 Futsal league matches promotes Div 3 -> Div 2, awards trophy & XP, and persists in SRAM', () => {
  const e = enterClubhouse();
  const xpBefore = e.v('stat_xp', 'u16');

  // Play 3 matchdays in Futsal 2v2 Division 3 (launch from League Table, force win on Game Over)
  for (let md = 0; md < 3; md++) {
    e.tap('START').tap('A').idle(2);           // open League Table (Futsal)
    assert.equal(e.v('world_ui'), WUI.TABLE);
    e.tap('A');                                // launch Futsal 2v2 league fixture
    settle(e, FUTSAL, `futsal league md ${md + 1}`);
    assert.equal(e.v('league_active'), 1);
    assert.equal(e.v('league_kind'), LEAGUE_FUTSAL);

    // Finish match as a 5-1 win for BLUE (you) -> STATE_GAME_OVER -> press START -> back to Clubhouse!
    e.write8(e.symbols.addr('score') + 0, 5);
    e.write8(e.symbols.addr('score') + 1, 1);
    e.write8(e.symbols.addr('winner'), 0);
    e.write8(e.symbols.addr('next_state'), GAME_OVER);
    settle(e, GAME_OVER, 'league full time');
    e.idle(35).tap('START');
    settle(e, WORLD, 'return to clubhouse after match');

    assert.equal(e.v('world_ui'), WUI.DIALOG, 'post-match dialog opens on return');
    e.tap('A');  // advances to updated League Table
    assert.equal(e.v('world_ui'), WUI.TABLE);
    e.tap('B');  // back to walking
    assert.equal(e.v('world_ui'), WUI.WALK);
  }

  // After 3-0 season in Div 3: promoted to Div 2, earned Div 3 trophy bit, gained XP!
  const futsal = readLeague(e, LEAGUE_FUTSAL);
  assert.equal(futsal.division, 1, 'promoted from Div 3 (0) to Div 2 (1)');
  assert.equal(futsal.trophies & 1, 1, 'earned Div 3 Futsal trophy');
  assert.equal(futsal.matchday, 0, 'new season reset to matchday 0');
  assert.equal(futsal.seasons, 1);
  assert.ok(e.v('stat_lv') > 1 || e.v('stat_xp', 'u16') > xpBefore, 'earned career match + promotion XP');

  // Also verify Futnet 1v1 league launches into STATE_PLAY cleanly and returns to Clubhouse!
  e.tap('START').tap('A').idle(2).tap('RIGHT').tap('A');
  settle(e, PLAY, 'futnet league md 1');
  assert.equal(e.v('league_active'), 1);
  assert.equal(e.v('league_kind'), LEAGUE_FUTNET);
  e.write8(e.symbols.addr('score') + 0, 11);
  e.write8(e.symbols.addr('score') + 1, 4);
  e.write8(e.symbols.addr('winner'), 0);
  e.write8(e.symbols.addr('next_state'), GAME_OVER);
  settle(e, GAME_OVER, 'futnet league full time');
  e.idle(35).tap('START');
  settle(e, WORLD, 'return from futnet league');
  assert.equal(readLeague(e, LEAGUE_FUTNET).wins[0], 1, 'Futnet league recorded 1 win');

  // Verify SRAM persistence: reboot fresh emulator with same SRAM!
  const sram = e.sram();
  const f = boot();
  f.setSram(sram);
  settle(f, TITLE, 'reboot with career sram');
  assert.equal(f.v('progress_from_save'), 1, 'loaded career save from SRAM');
  assert.equal(readLeague(f, LEAGUE_FUTSAL).division, 1, 'Div 2 promotion persisted in SRAM');
  assert.equal(readLeague(f, LEAGUE_FUTSAL).trophies & 1, 1, 'Div 3 trophy persisted in SRAM');
  assert.equal(readLeague(f, LEAGUE_FUTNET).wins[0], 1, 'Futnet win persisted in SRAM');
});

test('Training Gym door enters STATE_TRAINING and B returns to Clubhouse inside frame budget', () => {
  const e = enterClubhouse();
  // Walk down-left to Training Gym mat (cols 3..4, row 16)
  e.hold('LEFT', 48).hold('DOWN', 40);
  settle(e, TRAINING, 'gym door -> training hub');
  assert.equal(e.v('world_return_training'), 1);
  e.tap('B');
  settle(e, WORLD, 'B from training returns to clubhouse');

  // Check frame budget while walking around Clubhouse
  let worst = 0;
  for (let i = 0; i < 60; i++) {
    e.hold(i < 30 ? 'RIGHT' : 'UP', 1);
    if (e.lastFrameCycles > worst) worst = e.lastFrameCycles;
  }
  assert.ok(worst < FRAME_LIMIT / 2, `Clubhouse worst frame ${worst} exceeded half budget ${FRAME_LIMIT / 2}`);
});
