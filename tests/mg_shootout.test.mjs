// SHOOTOUT (src/mg_shootout.c): aiming, power meter, shooting outcomes,
// goalkeeping dives/timing/tell, stat scaling, full shootout completion,
// sudden death, frame budget, and golden screens; the keeper's guesses (side and
// height) and lean, the late switch, chips, the stutter, the sudden-death wobble,
// the CPU's pressure misses, rivals and characters, and the results' record.
import { test } from 'node:test';
import fs from 'node:fs';
import { assert, matchGolden, FRAME_LIMIT, set16, settle, boot, TRAINING, TITLE } from './helpers.mjs';
import { openGame, phaseSettled, startMinigame, goLive, toResults, toTraining, MG, MG_PH, MG_RUN, STAT } from './mg_helpers.mjs';

// Must match src/mg_shootout.c.
const P = { INTRO: 0, AIM: 1, POWER: 2, RUNUP: 3, CPURUN: 4, FLIGHT: 5, RESULT: 6, DONE: 7 };
const KICK = { YOU: 0, CPU: 1 };
const R = { NONE: 0, GOAL: 1, SAVED: 2, OVER: 3, WIDE: 4, BAR: 5 };
const CHAR = { SPIKY: 0, CAP: 1, CROP: 2, BANDANA: 3 };
const RIVAL_NAMES = ['SPIKY', 'CAP', 'CROP', 'BANDANA'];
const RUNUP_FRAMES = 24, LATE_FRAMES = 6, CHIP_FLIGHT = 36;
const MARK = { NONE: 0, GOAL: 1, MISS: 2 };
const arena=JSON.parse(fs.readFileSync(new URL('../artwork/shootout/background/native-v2/arena.json',import.meta.url)));
const keeperArt=JSON.parse(fs.readFileSync(new URL('../artwork/players/keeper-dive/study-v1/native-32x24.json',import.meta.url)));

function liveShootout(seed = 4242) {
  return goLive(startMinigame(MG.SHOOTOUT, seed));
}

function untilPhase(e, phase, frames = 200) {
  return e.until((x) => x.v('mg_shootout_phase') === phase, frames, `phase ${phase}`);
}

/** Read a null-terminated C string from WRAM. */
function readCString(e, sym, max = 24) {
  const base = e.symbols.addr(sym);
  let s = '';
  for (let i = 0; i < max; i++) {
    const ch = e.read8(base + i);
    if (!ch) break;
    s += String.fromCharCode(ch);
  }
  return s;
}

/** From P_AIM, aim at (col, row), press A, wait until power reaches targetPower, press A. */
function takeKick(e, col, row, targetPower, { steady = false } = {}) {
  untilPhase(e, P.AIM, 120);
  while (e.v('mg_shootout_col') > col) e.tap('LEFT');
  while (e.v('mg_shootout_col') < col) e.tap('RIGHT');
  if (row && !e.v('mg_shootout_row')) e.tap('UP');
  if (!row && e.v('mg_shootout_row')) e.tap('DOWN');
  e.tap('A');
  assert.equal(e.v('mg_shootout_phase'), P.POWER);
  if (steady) e.write8(e.symbols.addr('mg_shootout_wobble'), 0);
  e.until((x) => x.v('mg_shootout_power') >= targetPower, 120, `power >= ${targetPower}`);
  e.tap('A');
  assert.equal(e.v('mg_shootout_phase'), P.RUNUP);
}

test('shooting: d-pad aims all 6 spots, A sweeps power, B cancels back to aim', () => {
  const e = liveShootout();
  untilPhase(e, P.AIM);
  assert.equal(e.v('mg_shootout_kicker'), KICK.YOU);
  assert.deepEqual([e.v('mg_shootout_col'), e.v('mg_shootout_row')], [1, 0]);

  e.tap('LEFT').tap('LEFT');
  assert.equal(e.v('mg_shootout_col'), 0, 'clamps at left post');
  e.tap('UP').tap('UP');
  assert.equal(e.v('mg_shootout_row'), 1, 'clamps at top');
  e.tap('RIGHT').tap('RIGHT').tap('RIGHT');
  assert.equal(e.v('mg_shootout_col'), 2, 'clamps at right post');
  e.tap('DOWN');
  assert.equal(e.v('mg_shootout_row'), 0);

  // A starts power sweep; B returns to aim and resets power.
  e.tap('A');
  assert.equal(e.v('mg_shootout_phase'), P.POWER);
  e.idle(10);
  assert.ok(e.v('mg_shootout_power') > 10, 'meter is sweeping up');
  e.tap('B');
  assert.equal(e.v('mg_shootout_phase'), P.AIM);
  assert.equal(e.v('mg_shootout_power'), 0, 'power reset on cancel');
});

test('shooting: sweet-spot corner beats keeper, weak shot is read and saved, overpower goes over', () => {
  // 1) Sweet-spot corner shot -> GOAL even if keeper guesses right.
  let e = liveShootout(101);
  untilPhase(e, P.AIM);
  takeKick(e, 2, 1, 50);  // top right, sweet spot (48..55)
  untilPhase(e, P.FLIGHT, 40);
  assert.equal(e.v('mg_shootout_over'), 0);
  assert.ok(e.v('mg_shootout_flight') <= 16, `fast sweet-spot flight: ${e.v('mg_shootout_flight')}`);
  // Force keeper to guess the exact right column to prove sweet spot beats it in a corner.
  e.write8(e.symbols.addr('mg_shootout_kguess'), 2);
  untilPhase(e, P.RESULT, 60);
  assert.equal(e.v('mg_shootout_result'), R.GOAL);
  assert.equal(e.v('mg_shootout_you_goals'), 1);
  assert.equal(e.v('mg_shootout_you_kicks'), 1);
  assert.equal(e.read8(e.symbols.addr('mg_shootout_marks_you')), MARK.GOAL);
  assert.equal(e.read8(e.symbols.addr('mg_shootout_hist') + 2), 1, 'history recorded');

  // 2) Weak shot (< 18) -> CPU keeper reads it and saves.
  e = liveShootout(102);
  takeKick(e, 0, 0, 5);
  untilPhase(e, P.FLIGHT, 40);
  assert.equal(e.v('mg_shootout_flight'), 40, 'weak flight');
  assert.equal(e.v('mg_shootout_kguess'), 0, 'keeper read weak shot');
  untilPhase(e, P.RESULT, 60);
  assert.equal(e.v('mg_shootout_result'), R.SAVED);
  assert.equal(e.v('mg_shootout_you_goals'), 0);
  assert.equal(e.read8(e.symbols.addr('mg_shootout_marks_you')), MARK.MISS);

  // 3) Overpowered high shot (> 55): just too strong, off the bar.
  e = liveShootout(103);
  takeKick(e, 1, 1, 56);
  untilPhase(e, P.FLIGHT, 40);
  assert.equal(e.v('mg_shootout_over'), 1);
  untilPhase(e, P.RESULT, 40);
  assert.equal(e.v('mg_shootout_result'), R.BAR);
  assert.equal(e.v('mg_shootout_you_goals'), 0);

  // 4) Low aim with slight overpower (56..59) rises to high without going over.
  e = liveShootout(104);
  untilPhase(e, P.AIM);
  e.tap('A');
  e.until((x) => x.v('mg_shootout_power') >= 56 && x.v('mg_shootout_power') <= 59, 120, 'power 56..59');
  e.tap('A');
  untilPhase(e, P.FLIGHT, 40);
  assert.equal(e.v('mg_shootout_over'), 0, 'slight overpower from low stays under bar');
  assert.equal(e.v('mg_shootout_row'), 1, 'rose to high');
});

test('goalkeeping: timely dive saves, wrong side concedes, staying still saves center only', () => {
  // Helper: skip straight to CPU run-up with deterministic target.
  function setupCpuKick(col, row, miss = 0, seed = 202) {
    const e = liveShootout(seed);
    untilPhase(e, P.AIM);
    // Advance to CPU's turn by finishing kick 0 quickly.
    e.write8(e.symbols.addr('mg_shootout_you_kicks'), 1);
    e.write8(e.symbols.addr('mg_shootout_phase'), P.RESULT);
    e.write8(e.symbols.addr('mg_shootout_t'), 79);
    untilPhase(e, P.CPURUN, 80);
    assert.equal(e.v('mg_shootout_kicker'), KICK.CPU);
    e.write8(e.symbols.addr('mg_shootout_col'), col);
    e.write8(e.symbols.addr('mg_shootout_row'), row);
    e.write8(e.symbols.addr('mg_shootout_miss'), miss);
    e.write8(e.symbols.addr('mg_shootout_chip'), 0);
    return e;
  }

  // 1) Timely dive to the right corner & height -> SAVED!
  let e = setupCpuKick(0, 0);
  const run = e.v('mg_shootout_run');
  const tell = e.v('mg_shootout_tell');
  assert.ok(tell >= 18, `readable goalie tell window (${tell}f)`);
  e.until((x) => x.v('mg_shootout_runpos') >= run - tell + 2, 160, 'into tell window');
  const cueY = e.read8(0xFE00 + 14 * 4);
  assert.ok(cueY > 0 && cueY < 160, `goalie aim cue reticle visible during tell (OAM y=${cueY})`);
  e.until((x) => x.v('mg_shootout_runpos') >= run - 4, 160, 'just before kick');
  e.hold('LEFT+A', 1);
  assert.equal(e.v('mg_shootout_dived'), 1);
  assert.equal(e.v('mg_shootout_kguess'), 0);
  assert.equal(e.v('mg_shootout_switched'), 0, 'within tell window: CPU did not switch');
  untilPhase(e, P.RESULT, 60);
  assert.equal(e.v('mg_shootout_result'), R.SAVED);
  assert.equal(e.v('mg_shootout_saves'), 1);
  assert.equal(e.v('mg_shootout_cpu_goals'), 0);

  // 2) Wrong direction -> GOAL!
  e = setupCpuKick(2, 1);
  const run2 = e.v('mg_shootout_run');
  e.until((x) => x.v('mg_shootout_runpos') >= run2 - 3, 160, 'just before kick');
  e.hold('LEFT+A', 1);
  untilPhase(e, P.RESULT, 60);
  assert.equal(e.v('mg_shootout_result'), R.GOAL);
  assert.equal(e.v('mg_shootout_cpu_goals'), 1);

  // 3) No dive on center shot -> SAVED; no dive on corner shot -> GOAL.
  e = setupCpuKick(1, 0);
  untilPhase(e, P.RESULT, 120);
  assert.equal(e.v('mg_shootout_result'), R.SAVED, 'standing center stops center shot');

  e = setupCpuKick(2, 0);
  untilPhase(e, P.RESULT, 120);
  assert.equal(e.v('mg_shootout_result'), R.GOAL, 'standing center concedes corner shot');

  // 4) CPU off-target low corner -> WIDE!
  e = setupCpuKick(0, 0, 1);
  untilPhase(e, P.RESULT, 120);
  assert.equal(e.v('mg_shootout_result'), R.WIDE);
  assert.equal(e.v('mg_shootout_cpu_goals'), 0);
});

test('stat scaling: POWER widens sweet spot & speeds shots; REFLEX lengthens tell & speeds dives', () => {
  // Low stats (level 1).
  const e1 = liveShootout(303);
  const sweet1 = e1.v('mg_shootout_sweet_lo');
  untilPhase(e1, P.AIM);
  takeKick(e1, 2, 0, 50);
  untilPhase(e1, P.FLIGHT, 40);
  const flight1 = e1.v('mg_shootout_flight');

  // High POWER & REFLEX (level 12): set stats on the brief card before entering play.
  const e2 = openGame(MG.SHOOTOUT);
  e2.writeBytes(e2.symbols.addr('test_seed'), [303 & 255, 303 >> 8]);
  e2.write8(e2.symbols.addr('stat_lv') + STAT.POWER, 12);
  e2.write8(e2.symbols.addr('stat_lv') + STAT.REFLEX, 12);
  e2.idle(25).tap('A');
  phaseSettled(e2, MG_PH.PLAY, 200, 'play with high stats');
  goLive(e2);

  const sweet2 = e2.v('mg_shootout_sweet_lo');
  assert.ok(sweet2 < sweet1, `higher POWER widens sweet spot: ${sweet2} < ${sweet1}`);
  untilPhase(e2, P.AIM);
  takeKick(e2, 2, 0, 50);
  untilPhase(e2, P.FLIGHT, 40);
  const flight2 = e2.v('mg_shootout_flight');
  assert.ok(flight2 < flight1, `higher POWER speeds shot: ${flight2} < ${flight1}`);

  // Advance to CPU run-up and verify REFLEX gives earlier tell and faster dive.
  e2.write8(e2.symbols.addr('mg_shootout_you_kicks'), 1);
  e2.write8(e2.symbols.addr('mg_shootout_phase'), P.RESULT);
  e2.write8(e2.symbols.addr('mg_shootout_t'), 79);
  untilPhase(e2, P.CPURUN, 80);
  const tellHigh = e2.v('mg_shootout_tell');
  assert.ok(tellHigh >= 18, `REFLEX 12 gives early tell: ${tellHigh}`);
  e2.hold('LEFT+A', 1);
  const moveHigh = e2.v('mg_shootout_kmove');
  assert.ok(moveHigh <= 10, `REFLEX 12 gives quick dive: ${moveHigh}`);
});

test('full shootout: scripted win reaches MG_PH.RESULT with mg_won, mg_score, and mg_detail', () => {
  const e = liveShootout(777);
  // Play out kicks until early clinch (e.g. 3-0 after 3 rounds).
  for (let round = 0; round < 5 && e.v('mg_run') === MG_RUN.LIVE; round++) {
    // Your kick: sweet-spot corner!
    untilPhase(e, P.AIM, 160);
    takeKick(e, round & 1 ? 0 : 2, 1, 50);
    untilPhase(e, P.RESULT, 80);
    assert.equal(e.v('mg_shootout_result'), R.GOAL, `round ${round + 1} goal`);
    if (e.v('mg_run') !== MG_RUN.LIVE) break;

    // CPU kick: read its target and dive at the right moment to save it.
    untilPhase(e, P.CPURUN, 160);
    const col = e.v('mg_shootout_col');
    const row = e.v('mg_shootout_row');
    const run = e.v('mg_shootout_run');
    e.until((x) => x.v('mg_shootout_runpos') >= run - 3, 160, 'dive window');
    const keys = [];
    if (col === 0) keys.push('LEFT');
    else if (col === 2) keys.push('RIGHT');
    if (row) keys.push('UP');
    keys.push('A');
    e.hold(keys.join('+'), 1);
    untilPhase(e, P.RESULT, 80);
    // Wait for result to transition (either next kick or finish).
    e.until((x) => x.v('mg_shootout_phase') !== P.RESULT || x.v('mg_run') === MG_RUN.OVER, 100, 'next or over');
  }
  assert.equal(e.v('mg_run'), MG_RUN.OVER, 'shootout clinched early');
  const goals = e.v('mg_shootout_you_goals');
  const saves = e.v('mg_shootout_saves');
  const cpuGoals = e.v('mg_shootout_cpu_goals');
  toResults(e);
  assert.equal(e.v('mg_phase'), MG_PH.RESULT);
  assert.equal(e.v('mg_won'), 1);
  assert.equal(e.v('mg_score', 'u16'), goals + saves);
  assert.equal(readCString(e, 'mg_detail'), `YOU ${goals} - ${cpuGoals} CAP`, 'the rival by name');
  const kicks = e.v('mg_shootout_you_kicks');
  assert.equal(readCString(e, 'mg_detail2', 34),
    `SAVES ${saves}  BEST ${saves}  SCORED ${goals} OF ${kicks}`, 'the record line');
  assert.equal(e.v('so_kicks', 'u16'), kicks, 'all-time kicks');
  assert.equal(e.v('so_goals', 'u16'), goals);
  assert.equal(e.v('so_best_saves'), saves);
});

test('sudden death: tied 5-5 continues to round 6 and decides after the pair of kicks', () => {
  const e = liveShootout(888);
  untilPhase(e, P.AIM);
  // Set up tied 5-5 after regulation, about to start kick 6.
  e.write8(e.symbols.addr('mg_shootout_you_goals'), 5);
  e.write8(e.symbols.addr('mg_shootout_cpu_goals'), 5);
  e.write8(e.symbols.addr('mg_shootout_you_kicks'), 5);
  e.write8(e.symbols.addr('mg_shootout_cpu_kicks'), 5);
  // Score kick 6 (6-5, CPU still gets its reply!). (The meter wobbles: steady it.)
  takeKick(e, 2, 1, 50, { steady: true });
  untilPhase(e, P.RESULT, 80);
  assert.equal(e.v('mg_shootout_you_goals'), 6);
  untilPhase(e, P.CPURUN, 160);
  assert.equal(e.v('mg_run'), MG_RUN.LIVE, 'sudden death waits for CPU reply');
  // Save CPU kick 6 -> YOU WIN 6 - 5!
  e.write8(e.symbols.addr('mg_shootout_col'), 0);
  e.write8(e.symbols.addr('mg_shootout_row'), 0);
  e.write8(e.symbols.addr('mg_shootout_miss'), 0);
  e.write8(e.symbols.addr('mg_shootout_chip'), 0);
  const run = e.v('mg_shootout_run');
  e.until((x) => x.v('mg_shootout_runpos') >= run - 3, 160, 'dive window');
  e.hold('LEFT+A', 1);
  e.until((x) => x.v('mg_run') === MG_RUN.OVER, 160, 'sudden death win');
  assert.equal(e.v('mg_won'), 1);
  assert.equal(readCString(e, 'mg_detail'), 'YOU 6 - 5 CAP');
});

test('a busy shootout stays inside the frame budget', () => {
  const e = liveShootout(555);
  let worst = 0;
  for (let f = 0; f < 400; f++) {
    const ph = e.v('mg_shootout_phase');
    let pad = '';
    if (ph === P.AIM) pad = f & 1 ? 'RIGHT' : 'A';
    else if (ph === P.POWER && e.v('mg_shootout_power') >= 45) pad = 'A';
    else if (ph === P.CPURUN && e.v('mg_shootout_runpos') >= e.v('mg_shootout_run') - 4) pad = 'LEFT+A';
    e.hold(pad, 1);
    if (e.v('mg_phase') !== MG_PH.PLAY || e.v('in_transition')) continue;
    worst = Math.max(worst, e.lastFrameCycles);
  }
  assert.ok(worst < FRAME_LIMIT / 2, `worst frame ${worst} cycles (limit ${FRAME_LIMIT})`);
});

test('shootout: low/high keeper dives play every new pose, mirror, recover and react', () => {
  for (const [col,row] of [[0,0],[2,1]]) {
    const e=liveShootout(4242);
    e.write8(e.symbols.addr('mg_shootout_rival'),CHAR.SPIKY);  // the study's reach anchors are Spiky's
    takeKick(e,2,row,50);
    untilPhase(e,P.FLIGHT,40);
    e.write8(e.symbols.addr('mg_shootout_kguess'),col);
    e.write8(e.symbols.addr('mg_shootout_kup'),row);
    e.write8(e.symbols.addr('mg_shootout_kmove'),row?16:12);
    set16(e,'mg_shootout_dive_at',e.v('mg_shootout_clock','i16'));
    const seen=new Set(),oam=e.symbols.addr('shadow_OAM');
    for(let f=0;f<70;f++) {
      e.idle(1);
      const pose=e.v('mg_shootout_keeper_anim');
      if(pose!==255) {
        if(pose-row*8===4&&!seen.has(4)){
          e.shot(row?'shootout-high-extended':'shootout-low-extended');
          const reach=keeperArt[row?'high':'low'][4].reach,sourceCol=reach.x>>3;
          const column=col===0?3-sourceCol:sourceCol,n=6+column*2+(reach.y>=16?1:0);
          const handX=e.read8(oam+n*4+1)-8+(col===0?7-(reach.x&7):reach.x&7);
          const handY=e.read8(oam+n*4)-16+(reach.y>=16?8+reach.y-16:reach.y);
          assert.equal(handX,arena.geometry.targets.x[col],'full-extension hand meets the shot column');
          assert.equal(handY,arena.geometry.targets.y[row],'full-extension hand meets the new target height');
        }
        seen.add(pose-row*8);
        const visible=Array.from({length:8},(_,i)=>6+i).filter(n=>e.read8(oam+n*4));
        assert.ok(visible.length>=4&&visible.length<=7,'only occupied keeper columns use OAM');
        for(const n of visible) {
          const tile=e.read8(oam+n*4+2),prop=e.read8(oam+n*4+3);
          assert.ok(tile>=64&&tile<80,'new keeper stream occupies its reserved tiles');
          assert.equal(prop&8,0,'keeper uses its bank-0 stream');
          assert.equal(!!(prop&32),col===0,'left dive mirrors the rightward source');
        }
      }
      if(e.v('mg_shootout_phase')===P.RESULT&&e.v('mg_shootout_t')===48) {
        assert.notEqual(e.v('mg_shootout_keeper_reaction'),255,'keeper rises into its result animation');
        assert.notEqual(e.v('mg_shootout_shooter_reaction'),255,'shooter uses the generated result animation');
        assert.equal(e.v('mg_shootout_keeper_reaction')<6,e.v('mg_shootout_result')!==R.GOAL);
        assert.equal(e.v('mg_shootout_shooter_reaction')<6,e.v('mg_shootout_result')===R.GOAL);
        break;
      }
    }
    assert.deepEqual([...seen].sort(),[0,1,2,3,4,5,6,7]);
  }
});

test('shootout arena: native palettes, aim reticle and ball endpoint agree with the new goal',()=>{
  assert.ok(arena.tiles.length<=176,'scene tile budget');
  assert.equal(arena.palettes.length,6,'UI palettes remain reserved');
  for(const row of [0,1]){
    const e=liveShootout(4242);untilPhase(e,P.AIM);
    const paletteBase=e.symbols.addr('pal_base_bg');
    arena.palettes.flat().forEach(([r,g,b],i)=>{
      assert.equal(e.read8(paletteBase+i*2)|(e.read8(paletteBase+i*2+1)<<8),(r>>3)|((g>>3)<<5)|((b>>3)<<10),'runtime uses the exported arena palette');
    });
    e.tap('RIGHT');if(row)e.tap('UP');e.tap('A').idle(2);
    const aim=e.symbols.addr('shadow_OAM')+14*4;
    assert.equal(e.read8(aim+1)-8+4,arena.geometry.targets.x[2]);
    assert.equal(e.read8(aim)-16+8,arena.geometry.targets.y[row]);
    e.until(x=>x.v('mg_shootout_power')>=50,120,'sweet spot');e.tap('A');
    untilPhase(e,P.FLIGHT,40);e.write8(e.symbols.addr('mg_shootout_kguess'),0);
    untilPhase(e,P.RESULT,80);assert.equal(e.v('mg_shootout_result'),R.GOAL);
    assert.equal(e.v('mg_shootout_by','i16')>>4,arena.geometry.goal.line-4,'ball settles behind the front goal plane');
    assert.equal(e.v('mg_shootout_bz','i16')>>4,arena.geometry.goal.line-arena.geometry.targets.y[row]);
  }
});

test('shootout: extended dives and result banners stay within the ten-sprites-per-line limit',()=>{
  const e=liveShootout(4242);
  takeKick(e,2,0,50);untilPhase(e,P.FLIGHT,40);
  e.write8(e.symbols.addr('mg_shootout_kguess'),0);
  e.write8(e.symbols.addr('mg_shootout_kup'),0);
  e.write8(e.symbols.addr('mg_shootout_kmove'),12);
  set16(e,'mg_shootout_dive_at',e.v('mg_shootout_clock','i16'));
  const oam=e.symbols.addr('shadow_OAM');
  for(let f=0;f<85;f++){
    e.idle(1);
    const lines=new Uint8Array(136);
    for(let n=0;n<40;n++){
      const y=e.read8(oam+n*4)-16,x=e.read8(oam+n*4+1)-8;
      if(x<=-8||x>=160||y<=-16)continue;
      for(let line=Math.max(0,y);line<Math.min(136,y+16);line++)lines[line]++;
    }
    assert.ok(Math.max(...lines)<=10,`frame ${f}: too many sprites on a scanline`);
  }
});

test('screen: shootout aiming and power meter', () => {
  const e = liveShootout(4242);
  untilPhase(e, P.AIM);
  // Score round 1 and save CPU round 1 so both green & red marks show on the scoreboard.
  takeKick(e, 2, 1, 50);
  untilPhase(e, P.CPURUN, 180);
  e.write8(e.symbols.addr('mg_shootout_col'), 0);
  e.write8(e.symbols.addr('mg_shootout_row'), 0);
  e.write8(e.symbols.addr('mg_shootout_miss'), 0);
  const run = e.v('mg_shootout_run');
  e.until((x) => x.v('mg_shootout_runpos') >= run - 3, 160, 'dive window');
  e.hold('LEFT+A', 1);
  untilPhase(e, P.AIM, 180);
  // Round 2: aim top-right and start power meter sweeping near the sweet spot.
  e.tap('RIGHT').tap('UP').tap('A');
  e.until((x) => x.v('mg_shootout_power') >= 44, 80, 'power near sweet spot');
  matchGolden(e, 'shootout-aim');
});

test('screen: shootout mid-flight with keeper diving', () => {
  const e = liveShootout(4242);
  untilPhase(e, P.AIM);
  takeKick(e, 2, 1, 50);
  untilPhase(e, P.FLIGHT, 40);
  e.write8(e.symbols.addr('mg_shootout_kguess'), 0);
  set16(e, 'mg_shootout_dive_at', e.v('mg_shootout_contact', 'i16') + 2);
  e.idle(9);
  matchGolden(e, 'shootout-dive');
});

test('screen: shootout GOAL! banner', () => {
  const e = liveShootout(4242);
  untilPhase(e, P.AIM);
  takeKick(e, 2, 1, 50);
  untilPhase(e, P.RESULT, 80);
  e.idle(12);
  matchGolden(e, 'shootout-goal');
});

// --- the keeper's guesses, the chip, the stutter, the wobble, pressure, rivals ---

/** On your kick: back to the power meter and lock it again, n times; what the keeper guessed each time. */
function lockMany(e, n, keys = 'A') {
  const out = [];
  for (let i = 0; i < n; i++) {
    e.write8(e.symbols.addr('mg_shootout_phase'), P.POWER);
    e.write8(e.symbols.addr('mg_shootout_t'), 0);
    e.write8(e.symbols.addr('mg_shootout_chip'), 0);
    e.write8(e.symbols.addr('mg_shootout_col'), 2);
    e.write8(e.symbols.addr('mg_shootout_row'), 0);
    e.idle(1).hold(keys, 1);
    assert.equal(e.v('mg_shootout_phase'), P.RUNUP);
    out.push({ col: e.v('mg_shootout_kguess'), up: e.v('mg_shootout_kup'), lean: e.v('mg_shootout_lean_col') });
  }
  return out;
}

test('the keeper guesses your height from where you have shot, and the wrong height concedes', () => {
  const e = liveShootout(1201);
  untilPhase(e, P.AIM);
  const hr = e.symbols.addr('mg_shootout_hist_row');
  e.write8(hr, 0); e.write8(hr + 1, 8);
  e.tap('A');
  const highs = lockMany(e, 40).filter((g) => g.up).length;
  assert.ok(highs >= 28, `shot high 8 times: it guesses high (${highs}/40)`);
  e.write8(hr, 8); e.write8(hr + 1, 0);
  const highs2 = lockMany(e, 40).filter((g) => g.up).length;
  assert.ok(highs2 <= 12, `shot low 8 times: it guesses low (${highs2}/40 high)`);

  // The right side at the wrong height: a goal; the right height: saved.
  for (const [kup, want] of [[1, R.GOAL], [0, R.SAVED]]) {
    const f = liveShootout(1202);
    takeKick(f, 0, 0, 30);
    untilPhase(f, P.FLIGHT, 40);
    f.write8(f.symbols.addr('mg_shootout_kguess'), 0);
    f.write8(f.symbols.addr('mg_shootout_kup'), kup);
    set16(f, 'mg_shootout_dive_at', f.v('mg_shootout_contact', 'i16'));
    untilPhase(f, P.RESULT, 60);
    assert.equal(f.v('mg_shootout_result'), want, `keeper up=${kup} on a low corner`);
  }
});

test('the keeper leans toward its guess in your run-up, and a late switch costs the shot its pace', () => {
  const e = liveShootout(1301);
  takeKick(e, 2, 0, 50);
  const from = e.v('mg_shootout_lean_from');
  assert.ok(from >= 4, `Cap leans (from ${from} frames)`);
  e.write8(e.symbols.addr('mg_shootout_lean_col'), 0);
  e.until((x) => x.v('mg_shootout_t') >= RUNUP_FRAMES - from + 1, 30, 'into the lean');
  assert.ok(e.v('mg_shootout_lean', 'i8') < 0, 'leans left, toward its guess');

  const flight = e.v('mg_shootout_flight');
  e.tap('LEFT');
  assert.equal(e.v('mg_shootout_col'), 1, 'switched one column');
  assert.equal(e.v('mg_shootout_late'), 1);
  assert.ok(e.v('mg_shootout_flight') >= flight + LATE_FRAMES, 'slower');
  assert.ok(e.v('mg_shootout_flight') > 16, 'no fire on it');
  e.tap('LEFT');
  assert.equal(e.v('mg_shootout_col'), 1, 'once only');
  untilPhase(e, P.FLIGHT, 40);
  assert.equal(e.read8(e.symbols.addr('mg_shootout_hist') + 1), 1, 'the keeper learns the kick as it went');

  // Crop gives nothing away.
  const f = liveShootout(1302);
  f.write8(f.symbols.addr('mg_shootout_rival'), CHAR.CROP);
  takeKick(f, 2, 0, 50);
  assert.equal(f.v('mg_shootout_lean_from'), 0, 'Crop: no lean');
});

test('a chip (DOWN as you lock it) beats a diving keeper and is caught by one who stays', () => {
  for (const [guess, want] of [[0, R.GOAL], [1, R.SAVED]]) {
    const e = liveShootout(1401);
    untilPhase(e, P.AIM);
    e.tap('RIGHT').tap('A');
    e.until((x) => x.v('mg_shootout_power') >= 40, 120, 'power');
    e.hold('DOWN+A', 1);
    assert.equal(e.v('mg_shootout_phase'), P.RUNUP);
    assert.equal(e.v('mg_shootout_chip'), 1);
    assert.deepEqual([e.v('mg_shootout_col'), e.v('mg_shootout_row')], [1, 1], 'down the middle');
    assert.equal(e.v('mg_shootout_flight'), CHIP_FLIGHT);
    untilPhase(e, P.FLIGHT, 40);
    e.write8(e.symbols.addr('mg_shootout_kguess'), guess);
    let top = 0;
    while (e.v('mg_shootout_phase') === P.FLIGHT) {
      top = Math.max(top, e.v('mg_shootout_bz', 'i16') >> 4);
      e.idle(1);
    }
    assert.ok(top > arena.geometry.goal.line - arena.geometry.targets.y[1], `it loops up (${top}px) and drops in`);
    assert.equal(e.v('mg_shootout_result'), want, `keeper at ${guess}`);
  }
  // The CPU's chip: standing still catches it.
  const f = liveShootout(1402);
  untilPhase(f, P.AIM);
  f.write8(f.symbols.addr('mg_shootout_you_kicks'), 1);
  f.write8(f.symbols.addr('mg_shootout_phase'), P.RESULT);
  f.write8(f.symbols.addr('mg_shootout_t'), 79);
  untilPhase(f, P.CPURUN, 80);
  for (const [k, v] of [['col', 1], ['row', 1], ['miss', 0], ['chip', 1]]) f.write8(f.symbols.addr(`mg_shootout_${k}`), v);
  untilPhase(f, P.FLIGHT, 160);
  assert.equal(f.v('mg_shootout_flight'), CHIP_FLIGHT);
  untilPhase(f, P.RESULT, 60);
  assert.equal(f.v('mg_shootout_result'), R.SAVED);
});

test('the CPU stutters in its run-up: the run stops while the clock runs, and the kick waits', () => {
  const e = liveShootout(1501);
  untilPhase(e, P.AIM);
  e.write8(e.symbols.addr('mg_shootout_you_kicks'), 1);
  e.write8(e.symbols.addr('mg_shootout_phase'), P.RESULT);
  e.write8(e.symbols.addr('mg_shootout_t'), 79);
  untilPhase(e, P.CPURUN, 80);
  e.write8(e.symbols.addr('mg_shootout_stut_at'), 10);
  e.write8(e.symbols.addr('mg_shootout_stut_len'), 20);
  e.write8(e.symbols.addr('mg_shootout_stut_t'), 0);
  e.write8(e.symbols.addr('mg_shootout_miss'), 0);
  const run = e.v('mg_shootout_run');
  e.until((x) => x.v('mg_shootout_runpos') === 10, 20, 'to the stutter');
  const clock = e.v('mg_shootout_clock', 'i16');
  e.idle(15);
  assert.equal(e.v('mg_shootout_runpos'), 10, 'stopped');
  assert.equal(e.v('mg_shootout_clock', 'i16'), clock + 15, 'the clock runs on');
  untilPhase(e, P.FLIGHT, 120);
  assert.ok(e.v('mg_shootout_contact', 'i16') >= run + 19, 'the kick comes after the stutter');
});

test('sudden death: the meter wobbles more each round; POWER steadies it', () => {
  const amp = (kicks, power = 1) => {
    const e = openGame(MG.SHOOTOUT);
    e.writeBytes(e.symbols.addr('test_seed'), [1601 & 255, 1601 >> 8]);
    e.write8(e.symbols.addr('stat_lv') + STAT.POWER, power);
    e.idle(25).tap('A');
    phaseSettled(e, MG_PH.PLAY, 200, 'play');
    goLive(e);
    untilPhase(e, P.AIM);
    for (const k of ['you', 'cpu']) {
      e.write8(e.symbols.addr(`mg_shootout_${k}_kicks`), kicks);
      e.write8(e.symbols.addr(`mg_shootout_${k}_goals`), kicks);
    }
    e.tap('A');
    let off = 0;
    for (let f = 0; f < 40; f++) {
      e.idle(1);
      const base = e.v('mg_shootout_power_sub', 'u16') >> 4;
      if (base > 10 && base < 53) off = Math.max(off, Math.abs(e.v('mg_shootout_power') - base));
    }
    return { wobble: e.v('mg_shootout_wobble'), off };
  };
  assert.deepEqual(amp(4), { wobble: 0, off: 0 }, 'none in regulation');
  const r6 = amp(5), r8 = amp(7);
  assert.equal(r6.wobble, 2);
  assert.equal(r8.wobble, 6);
  assert.ok(r8.off >= 4, `the meter moves off its sweep (${r8.off})`);
  assert.equal(amp(7, 12).wobble, 3, 'POWER 12 takes 3 off');
});

test('the CPU misses more when its kick decides the shootout', () => {
  const plan = (you, yg, cpu, cg) => {
    const e = liveShootout(1701);
    untilPhase(e, P.AIM);
    for (const [k, v] of [['you_kicks', you], ['you_goals', yg], ['cpu_kicks', cpu], ['cpu_goals', cg]])
      e.write8(e.symbols.addr(`mg_shootout_${k}`), v);
    e.write8(e.symbols.addr('mg_shootout_phase'), P.RESULT);
    e.write8(e.symbols.addr('mg_shootout_t'), 79);
    untilPhase(e, P.CPURUN, 80);
    return e.v('mg_shootout_pressure');
  };
  assert.equal(plan(1, 1, 0, 0), 0, 'the first kick: no pressure');
  assert.equal(plan(5, 4, 4, 3), 1, 'it must score to stay in');
  assert.equal(plan(6, 5, 5, 5), 1, 'sudden death: it must score');
  assert.equal(plan(3, 1, 2, 2), 0, 'level, early on');
});

test('rivals: the brief card names the next rival (never you) and its style; you play as your character', () => {
  const e = openGame(MG.SHOOTOUT);
  assert.equal(e.v('mg_shootout_rival'), CHAR.CAP, 'Spiky faces Cap first');

  // As Cap: the rival skips you (Crop), then rotates (Bandana) on the next visit.
  const f = toTraining();
  f.write8(f.symbols.addr('pl_char'), CHAR.CAP);
  openGame(MG.SHOOTOUT, f);
  assert.equal(f.v('mg_shootout_rival'), CHAR.CROP, 'not Cap: Crop');
  f.idle(25).tap('B');
  settle(f, TRAINING, 'back to the hub');
  f.idle(25);
  openGame(MG.SHOOTOUT, f);
  assert.equal(f.v('mg_shootout_rival'), CHAR.BANDANA, 'then Bandana');
  f.write8(f.symbols.addr('mg_shootout_rival'), CHAR.CROP);
  f.idle(25).tap('A');
  phaseSettled(f, MG_PH.PLAY, 200, 'play as Cap against Crop');
  assert.equal(f.v('mg_shootout_you_ch'), CHAR.CAP);
  const obj = f.symbols.addr('pal_base_obj') + (2 * 4 + 1) * 2;  // SPR_PAL_CPU, colour 1
  assert.equal(f.read8(obj) | (f.read8(obj + 1) << 8), (184 >> 3) | ((120 >> 3) << 5) | ((72 >> 3) << 10), "the rival's skin: Crop's");
});

test('every rival keeps goal: dives stream into the keeper tiles and its OAM fits its columns', () => {
  for (const rival of [CHAR.CAP, CHAR.CROP, CHAR.BANDANA]) {
    const e = liveShootout(1801);
    e.write8(e.symbols.addr('mg_shootout_rival'), rival);
    takeKick(e, 2, 1, 50);
    untilPhase(e, P.FLIGHT, 40);
    e.write8(e.symbols.addr('mg_shootout_kguess'), 2);
    e.write8(e.symbols.addr('mg_shootout_kup'), 1);
    set16(e, 'mg_shootout_dive_at', e.v('mg_shootout_clock', 'i16'));
    const oam = e.symbols.addr('shadow_OAM');
    let poses = 0;
    for (let f = 0; f < 20; f++) {
      e.idle(1);
      if (e.v('mg_shootout_keeper_anim') === 255) continue;
      poses++;
      for (let n = 6; n < 14; n++) {
        if (!e.read8(oam + n * 4)) continue;
        const tile = e.read8(oam + n * 4 + 2);
        assert.ok(tile >= 64 && tile < 80, `${RIVAL_NAMES[rival]}: keeper tiles`);
      }
    }
    assert.ok(poses > 5, `${RIVAL_NAMES[rival]} dives`);
  }
});

test('after your kick a reticle shows where the keeper guessed', () => {
  const e = liveShootout(1901);
  takeKick(e, 2, 1, 50);
  untilPhase(e, P.FLIGHT, 40);
  e.write8(e.symbols.addr('mg_shootout_kguess'), 0);
  e.write8(e.symbols.addr('mg_shootout_kup'), 0);
  untilPhase(e, P.RESULT, 40);
  const oam = e.symbols.addr('shadow_OAM') + 19 * 4;
  let seen = false;
  for (let f = 0; f < 78; f++) {
    e.idle(1);
    if (e.read8(oam)) {
      seen = true;
      assert.equal(e.read8(oam + 1) - 8 + 4, arena.geometry.targets.x[0], 'at its column');
      assert.equal(e.read8(oam) - 16 + 8, arena.geometry.targets.y[0], 'at its height');
    }
  }
  assert.ok(seen, 'the guess reticle shows');
});

test("a version-5 save still loads, with the shootout's record starting at nothing", () => {
  // A finished shootout saves (version 6) with a record...
  const e = liveShootout(2001);
  untilPhase(e, P.AIM);
  for (const [k, v] of [['you_goals', 4], ['cpu_goals', 1], ['you_kicks', 4], ['cpu_kicks', 4], ['saves', 3], ['phase', P.RESULT], ['t', 79]])
    e.write8(e.symbols.addr(`mg_shootout_${k}`), v);
  e.until((x) => x.v('mg_run') === MG_RUN.OVER, 200, 'over');
  toResults(e);
  const sram = e.sram();
  assert.equal(sram[4], 6, 'save version 6');
  // ...made into the version-5 layout: its sum where the record begins (byte 61).
  const V5 = 61;
  sram[4] = 5;
  let sum = 0x5a;
  for (let i = 0; i < V5; i++) sum = (sum + sram[i]) & 255;
  sram[V5] = sum;
  const f = boot();
  f.setSram(sram);
  settle(f, TITLE, 'boot with a version-5 save');
  assert.equal(f.v('progress_from_save'), 1, 'it loads');
  assert.ok(f.v('stat_lv') >= 1);
  assert.equal(f.read8(f.symbols.addr('mg_plays') + 2 * MG.SHOOTOUT), 1, 'its plays kept');
  assert.deepEqual([f.v('so_kicks', 'u16'), f.v('so_goals', 'u16'), f.v('so_best_saves')], [0, 0, 0], 'no record yet');
});

test('misses look like misses: off the bar and out, over onto the roof net, or past the post', () => {
  const g = arena.geometry.goal;
  const kick = (col, power) => {
    const e = liveShootout(2101);
    untilPhase(e, P.AIM);
    while (e.v('mg_shootout_col') > col) e.tap('LEFT');
    while (e.v('mg_shootout_col') < col) e.tap('RIGHT');
    e.tap('UP').tap('A');
    e.until((x) => x.v('mg_shootout_power') >= power, 120, `power ${power}`);
    e.tap('A');
    untilPhase(e, P.RESULT, 60);
    const ballY = () => (e.v('mg_shootout_by', 'i16') >> 4) - (e.v('mg_shootout_bz', 'i16') >> 4);
    const at = { x: e.v('mg_shootout_bx', 'i16') >> 4, top: ballY() - 8, r: e.v('mg_shootout_result') };
    let highest = 999;
    for (let f = 0; f < 70; f++) { e.idle(1); highest = Math.min(highest, ballY() - 8); }
    return { ...at, highest, end: { x: e.v('mg_shootout_bx', 'i16') >> 4, y: e.v('mg_shootout_by', 'i16') >> 4, z: e.v('mg_shootout_bz', 'i16') >> 4 } };
  };
  const bar = kick(1, 56);
  assert.equal(bar.r, R.BAR);
  assert.ok(bar.top <= g.top + 4 && bar.top + 8 >= g.top, `meets the crossbar (ball ${bar.top}, bar ${g.top})`);
  assert.ok(bar.end.y > g.line + 10 && bar.end.y < 130 && bar.end.z <= 6, `comes back out onto the court (${JSON.stringify(bar.end)})`);
  const over = kick(1, 61);
  assert.equal(over.r, R.OVER);
  assert.ok(over.top + 8 <= g.top, 'clears the bar');
  assert.ok(over.highest > 16, `never flies off into the roof (${over.highest})`);
  assert.ok(over.end.y < g.line && over.end.z === g.line - g.top, 'rests on the roof net');
  const wide = kick(2, 61);
  assert.equal(wide.r, R.WIDE);
  assert.ok(wide.x > g.right, 'past the post');
  assert.ok(wide.highest > 16 && wide.end.z === 0, 'and down beside the goal');
});

test('the aim reticle keeps blinking however long you aim, and the wobble keeps moving', () => {
  const e = liveShootout(2201);
  untilPhase(e, P.AIM);
  e.idle(400);  // past the phase counter's 255
  const oam = e.symbols.addr('shadow_OAM') + 14 * 4;
  let shown = 0, hidden = 0;
  for (let f = 0; f < 32; f++) { e.idle(1); if (e.read8(oam)) shown++; else hidden++; }
  assert.ok(shown >= 12 && hidden >= 12, `still blinking (${shown} shown, ${hidden} hidden)`);
  // Sudden death, the meter held a long time: it still wobbles.
  for (const k of ['you', 'cpu']) e.write8(e.symbols.addr(`mg_shootout_${k}_kicks`), 7);
  e.tap('A').idle(300);
  const offs = new Set();
  for (let f = 0; f < 16; f++) { e.idle(1); offs.add(e.v('mg_shootout_power') - (e.v('mg_shootout_power_sub', 'u16') >> 4)); }
  assert.ok(offs.size >= 3, `the wobble moves (${[...offs]})`);
});
