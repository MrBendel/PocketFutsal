import {test} from 'node:test';
import {assert,bootToTitle,settle,startGame,EXHIBITION,SELECT,PLAY,TITLE,GAME_OVER,YOU,CPU,at,FRAME_LIMIT} from './helpers.mjs';

const setup=()=>settle(bootToTitle().tap('A'),EXHIBITION,'Exhibition setup');
const put=(e,n,v)=>e.write8(e.symbols.addr(n),v);

test('Exhibition setup edits format, best of 1/3/5 and a clamped eight-step slider',()=>{
 const e=setup();
 assert.equal(e.v('exhibition_cursor'),0);
 e.tap('RIGHT');assert.equal(e.v('exhibition_format'),1);
 e.shot('exhibition-doubles-setup');
 e.tap('LEFT').tap('DOWN');assert.equal(e.v('exhibition_cursor'),1);
 for(const expected of [1,2,0]){e.tap('RIGHT');assert.equal(e.v('exhibition_sets'),expected);}
 e.tap('LEFT');assert.equal(e.v('exhibition_sets'),2);
 e.tap('DOWN').hold('LEFT',100).idle(2);assert.equal(e.v('exhibition_difficulty'),1);
 e.hold('RIGHT',100).idle(2);assert.equal(e.v('exhibition_difficulty'),8);
 e.shot('exhibition-setup');
 e.tap('DOWN').tap('UP');assert.equal(e.v('exhibition_cursor'),2,'focus goes both directions');
 settle(e.tap('B'),TITLE,'cancel setup');
 settle(e.tap('A'),EXHIBITION,'reopen setup');
 assert.equal(e.v('exhibition_difficulty'),8,'settings retained');
 assert.equal(e.v('exhibition_sets'),2);
});

test('both exhibition formats launch the current engine with two or four players',()=>{
 for(const [format,players] of [[0,2],[1,4]]){
  const e=setup();if(format)e.tap('RIGHT');settle(e.tap('START'),SELECT);settle(e.tap('A'),PLAY);
  assert.equal(e.v('n_players'),players);assert.equal(e.v('match_doubles'),format);
  if(format){assert.equal(at(e,'pl_speed_lv',3),4);assert.equal(at(e,'pl_control_lv',2),at(e,'pl_control_lv',0));}
 }
});

test('all set choices launch singles with the correct number of sets to win',()=>{
 for(let k=0;k<3;k++){
  const e=setup();e.tap('DOWN');for(let j=0;j<k;j++)e.tap('RIGHT');
  settle(e.tap('START'),SELECT,'character select');assert.equal(e.v('match_sets'),k+1);
  settle(e.tap('B'),EXHIBITION,'back to setup');assert.equal(e.v('exhibition_sets'),k);
 }
});

test('difficulty slider tunes the CPU across all eight levels without changing your stats',()=>{
 for(const [level,top,pace] of [[1,9,-18],[8,28,16]]){
  const e=setup();put(e,'pl_speed_lv',6);put(e,'pl_control_lv',5);put(e,'pl_power_lv',7);
  e.tap('DOWN').tap('DOWN').hold(level===1?'LEFT':'RIGHT',100).idle(2);
  settle(e.tap('START'),SELECT);settle(e.tap('A'),PLAY);
  assert.equal(at(e,'pl_speed_lv',CPU),level);assert.equal(at(e,'pl_control_lv',CPU),level);assert.equal(at(e,'pl_power_lv',CPU),level);
  assert.equal(at(e,'pl_top',CPU,'i8'),top);assert.equal(at(e,'pl_pace',CPU,'i8'),pace);
  assert.equal(at(e,'pl_speed_lv',YOU),6);assert.equal(at(e,'pl_control_lv',YOU),5);assert.equal(at(e,'pl_power_lv',YOU),7);
 }
});

test('best of five continues at two set wins and finishes at three',()=>{
 const e=startGame();put(e,'match_sets',3);
 e.write8(e.symbols.addr('sets'),2);put(e,'last_scorer',YOU);put(e,'set_won',1);put(e,'goal_timer',1);
 e.idle(2);assert.equal(e.v('game_state'),PLAY,'two set wins do not finish best of five');
 e.write8(e.symbols.addr('sets'),3);put(e,'set_won',1);put(e,'goal_timer',1);
 settle(e,GAME_OVER,'three set wins');assert.equal(e.v('winner'),YOU);
});

test('Exhibition widget updates stay inside the frame budget without uploading tiles',()=>{
 const e=setup().idle(2),v=e.snapshot().vram;
 const before=Buffer.from(v.slice(0x2000,0x3800));let worst=0;
 for(let i=0;i<120;i++){
  const pad=i%12===0?'DOWN':i%4===0?'RIGHT':[];
  e.hold(pad,1);worst=Math.max(worst,e.lastFrameCycles);
 }
 assert.ok(worst<FRAME_LIMIT,`${worst}/${FRAME_LIMIT} cycles`);
 assert.deepEqual(Buffer.from(e.snapshot().vram.slice(0x2000,0x3800)),before);
});
