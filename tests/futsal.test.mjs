import {test} from 'node:test';
import fs from 'node:fs';
import {assert,bootToTitle,at,set16,GAME_OVER,settle} from './helpers.mjs';
import {sideAtlas} from '../tools/player-art.mjs';
import {REACTION_TILES} from '../tools/reaction-art.mjs';
import {asciiTile,FUTSAL_GOAL,FUTSAL_ZONE} from '../tools/tile-art.mjs';
import {FUTSAL_COURT as FUTSAL_PITCH,courtTile as pitchTile,courtY} from '../tools/futsal-court-art.mjs';
import {GOAL_H} from '../tools/goal-art.mjs';
import {GOAL_BG,GOAL_TILES,goalPose,PATCH_Y,PATCH_W,PATCH_H} from '../tools/goal-background.mjs';
const PLAY=3;
// (kicked: the opening kickoff's kick taken, play on; the tests of play start there.)
function startGame(pace=2,seed=4242,kicked=true) {
 const e=bootToTitle();
 // Preserve the original half-frame simulation guard with audio off. The actual
 // music-on match and real video-frame deadline are covered in music.test.mjs.
 e.write8(e.symbols.addr('music_enabled'),0);e.write8(e.symbols.addr('music_command'),2);
 e.tap('DOWN').idle(40); settle(e,0,'menu mode');
 e.write8(e.symbols.addr('fs_pace'),pace);
 e.writeBytes(e.symbols.addr('test_seed'),[seed&255,seed>>8]);
 settle(e.tap('START'),PLAY,'futsal mode');
 if(kicked)e.write8(e.symbols.addr('fs_kickoff_wait'),0);
 return e;
}
const put=(e,n,v)=>e.write8(e.symbols.addr(n),v);
test('each player animates the correct win or lose reaction after either team wins',()=>{
 for(const winner of [0,1]){
  const e=startGame();e.write8(e.symbols.addr('score')+winner,5);e.write8(e.symbols.addr('score')+(winner^1),2);
  put(e,'fs_goal_timer',1);settle(e.idle(2),GAME_OVER,'animated futsal results');
  const v=e.snapshot().vram;
  for(let i=0;i<4;i++){
   const outcome=(i>>1)===winner?0:1;
   assert.equal(at(e,'fs_result_outcome',i),outcome);
   const expected=REACTION_TILES.slice(i*48+outcome*24,i*48+outcome*24+24).flatMap(t=>asciiTile(t));
   assert.deepEqual(Buffer.from(v.subarray(0x2000+i*384,0x2000+(i+1)*384)),Buffer.from(expected),'all three poses stay resident');
  }
  const seen=Array.from({length:4},()=>new Set()),bodyY=Array.from({length:4},()=>new Set()),ground=[];let peak=0;
  for(let f=0;f<64;f++){
   e.idle();const o=e.snapshot().oam;
   if(!winner&&f===20)e.shot('futsal-win-jump-apex');
   for(let i=0;i<4;i++){
    seen[i].add(at(e,'fs_result_frame',i));
    bodyY[i].add(o[i*16]);
    assert.equal(o[i*16+3]&15,8|i,'body keeps character palette and sprite bank');
    if(!f)ground[i]=o[(16+i)*4];else assert.equal(o[(16+i)*4],ground[i],'shadow stays grounded');
   }
   for(let y=0;y<144;y++){
    let n=0;for(let i=0;i<40;i++)if(y>=o[i*4]-16&&y<o[i*4])n++;
    peak=Math.max(peak,n);
   }
  }
  for(const poses of seen)assert.equal(poses.size,3,'every character loops through all three poses');
  for(let i=0;i<4;i++){
   const ys=[...bodyY[i]];
   assert.equal(Math.max(...ys)-Math.min(...ys),(i>>1)===winner?6:0,'winners jump six pixels; crouched losers stay grounded');
  }
  assert.ok(peak<=10,`results fit sprite scanline budget: ${peak}`);
  assert.equal(e.v('game_over_timer'),30,'reactions continue after the input delay');
  e.shot(winner?'futsal-red-win-reactions':'futsal-blue-win-reactions');
  settle(e.tap('START'),0,'results return to menu');
 }
});
test('four AI players pass, shoot, and finish a match',()=>{
 const e=startGame();
 assert.equal(e.v('fs_spectator'),1);
 let frames=0,worst=0;
 while(e.v('game_state')===PLAY && frames<24000){
  e.idle();frames++;
  if(e.v('game_state')===PLAY&&!e.v('in_transition'))worst=Math.max(worst,e.lastFrameCycles);
 }
 console.log({frames,passes:e.v('fs_pass_count','u16'),shots:e.v('fs_shot_count','u16'),completed:e.v('fs_completed_passes','u16'),blue:at(e,'score',0),red:at(e,'score',1)});
 assert.ok(e.v('fs_pass_count','u16')>0); assert.ok(e.v('fs_shot_count','u16')>0);
 assert.ok(worst<65664,`full-match frame budget: ${worst} cycles`);
 settle(e,GAME_OVER,'full time');
 assert.ok(at(e,'score',0)===5 || at(e,'score',1)===5);
 e.shot('futsal-full-time');
});
test('pause freezes simulation and SELECT takes over fixed slot zero',()=>{
 const e=startGame(); e.tap('START'); const tick=e.v('fs_sim_ticks','u16');
 e.idle(60); assert.equal(e.v('fs_sim_ticks','u16'),tick);
 e.tap('START'); e.tap('SELECT'); assert.equal(e.v('fs_spectator'),0);
 const x=at(e,'fs_pl_x',0,'i16'); e.hold('RIGHT',15); assert.ok(at(e,'fs_pl_x',0,'i16')>x);
 e.shot('futsal-play');
});
test('human possession passes and shoots; end walls only score inside goal',()=>{
 const e=startGame(); put(e,'fs_spectator',0); put(e,'fs_owner',0);
 e.tap('B'); assert.equal(e.v('fs_pass_count','u16'),1);
 put(e,'fs_owner',0); e.tap('A'); assert.equal(e.v('fs_shot_count','u16'),1);
 put(e,'fs_owner',255); set16(e,'fs_ball_x',20*16); set16(e,'fs_ball_y',2); set16(e,'fs_ball_vy',-76);
 e.idle(); assert.equal(at(e,'score',0),0); assert.ok(e.v('fs_ball_vy','i16')>0);
 set16(e,'fs_ball_x',80*16); set16(e,'fs_ball_y',2); set16(e,'fs_ball_vy',-76);
 e.idle(); assert.equal(at(e,'score',0),1); assert.ok(e.v('fs_goal_timer')>0);
 assert.equal(e.v('sfx_busy')&6,6,'score chime and crowd applause play together');
});
test('a slide that gets there puts the carrier down and pops the ball loose; several seeds finish',()=>{
 const e=startGame(); put(e,'fs_spectator',0); put(e,'fs_owner',2);
 const x=at(e,'fs_pl_x',0,'i16'), y=at(e,'fs_pl_y',0,'i16');
 e.writeBytes(e.symbols.addr('fs_pl_x')+4,[x&255,x>>8]);
 e.writeBytes(e.symbols.addr('fs_pl_y')+4,[(y-16*16)&255,(y-16*16)>>8]);
 set16(e,'fs_ball_x',x); set16(e,'fs_ball_y',y-9*16);
 e.write8(e.symbols.addr('fs_think')+2,40);e.write8(e.symbols.addr('fs_cooldown')+2,200);  // (no dodge)
 e.writeBytes(e.symbols.addr('fs_ai_tx')+4,[x&255,x>>8]);
 e.writeBytes(e.symbols.addr('fs_ai_ty')+4,[(y-16*16)&255,(y-16*16)>>8]);
 e.tap('A'); assert.equal(e.v('fs_tackle_count','u16'),0,'crouch is not instant possession');
 e.until(e=>e.v('fs_tackle_count','u16')>0,20,'sliding foot contacting the ball');
 assert.equal(e.v('fs_owner'),255,'the ball pops loose');
 assert.ok(at(e,'fs_down',2)>0,'the carrier is down');
 e.until(e=>e.v('fs_owner')===0,60,'the tackler collecting it');
 for(const seed of [7,123]) {
  const sim=startGame(undefined,seed);
  let worst=0;
  for(let f=0;f<18000&&sim.v('game_state')===PLAY;f++){
   sim.idle();
   if(sim.v('game_state')===PLAY&&!sim.v('in_transition'))worst=Math.max(worst,sim.lastFrameCycles);
  }
  settle(sim,GAME_OVER,'AI match completion');
  assert.ok(worst<65664,`seed ${seed} full-match budget: ${worst} cycles`);
 }
});

test('you play the blue with the ball: a pass hands you the receiver, and B without the ball switches',()=>{
 const e=humanSpace();
 assert.equal(e.v('fs_ctrl'),0);
 e.tap('B');
 assert.equal(e.v('fs_receiver'),1);assert.equal(e.v('fs_ctrl'),1,'the receiver, as the pass goes');
 e.until(e=>e.v('fs_owner')===1,90,'the pass arriving');
 const x=at(e,'fs_pl_x',1,'i16');e.hold('LEFT',10);
 assert.ok(at(e,'fs_pl_x',1,'i16')<x-4*16,'the d-pad runs the receiver now');
 put(e,'fs_owner',2);setPlayer(e,2,100,96);set16(e,'fs_ball_x',100*16);set16(e,'fs_ball_y',100*16);e.idle(2);
 const near=e.v('fs_ctrl');
 e.tap('B');assert.equal(e.v('fs_ctrl'),near^1,'B, defending: the other blue');
 e.tap('B');assert.equal(e.v('fs_ctrl'),near,'and back');
});

test('losing the ball hands you the nearer blue',()=>{
 const e=humanSpace();setPlayer(e,0,80,200);setPlayer(e,1,100,100);
 setPlayer(e,2,104,96);put(e,'fs_owner',2);set16(e,'fs_ball_x',104*16);set16(e,'fs_ball_y',100*16);
 e.idle(2);
 assert.equal(e.v('fs_ctrl'),1,'blue 2, by the red carrier');
});
test('menu exposes both modes and futsal returns to the menu',()=>{
 const e=bootToTitle();
 assert.equal(e.v('game_mode'),0);
 e.tap('DOWN').idle(40); assert.equal(e.v('game_mode'),1);
 e.shot('menu-futsal-watch');
 e.tap('SELECT').idle(15); assert.equal(e.v('fs_spectator'),0);
 e.shot('menu-futsal-play');
 settle(e.tap('START'),PLAY,'human futsal');
 assert.equal(e.v('fs_spectator'),0);
 put(e,'score',5); put(e,'fs_goal_timer',1);
 settle(e.idle(2),GAME_OVER,'futsal full time');
 e.idle(35); settle(e.tap('START'),0,'return to menu');
 assert.equal(e.v('game_mode'),1);
 e.tap('UP').idle(40); assert.equal(e.v('game_mode'),0);
 settle(e.tap('START'),7,'the character select');
 settle(e.tap('A'),1,'futnet after futsal');
 assert.equal(e.v('phase'),0);
});

test('new roster loads all four pixel sets into VRAM and uses each character palette',()=>{
 const e=startGame();
 const ids=['spiky','cap','crop','bandana'];
 const expected=Buffer.concat(ids.map(id=>fs.readFileSync(new URL(`../artwork/players/roster/${id}/player.2bpp`,import.meta.url))));
 assert.deepEqual(Buffer.from(e.snapshot().vram.subarray(0x2000,0x3000)),expected);
 put(e,'fs_goal_timer',80);
 e.writeBytes(e.symbols.addr('fs_action'),[0,0,0,0]);
 e.writeBytes(e.symbols.addr('fs_moving'),[0,0,0,0]);
 for(let i=0;i<4;i++) {
  const x=(i%2?116:44)*16,y=(i<2?174:64)*16;
  e.writeBytes(e.symbols.addr('fs_pl_x')+i*2,[x&255,x>>8]);
  e.writeBytes(e.symbols.addr('fs_pl_y')+i*2,[y&255,y>>8]);
 }
 e.idle(3);
 const palettes=[];for(let slot=0;slot<4;slot++)palettes.push(e.read8(0xfe00+(3+slot*4)*4+3)&7);
 assert.deepEqual([...palettes].sort(),[0,1,2,3]);
 e.shot('futsal-new-roster');
});
test('power shots leave a visible fading trail; player shadows stay on court',()=>{
 const e=humanSpace();
 e.hold('A',FULL).idle(6);  // a full charge: on fire
 e.tap('START').idle(3);
 assert.ok(e.v('fs_power_trail')>0);
 assert.equal(e.read8(0xfe03+e.v('fs_ball_oam')*4)&7,6,'bright ball palette');
 assert.ok(e.read8(0xfe00+20*4)>0,'first trail sprite visible');
 e.shot('futsal-power-trail');
 for(let i=0;i<4;i++) {
  const py=at(e,'fs_pl_y',i,'i16')>>4;
  const ground=e.read8(e.symbols.addr('fs_projection_y')+py)-e.v('fs_cam_y');
  assert.equal(e.read8(0xfe00+(23+i)*4),(ground+12)&255,'grounded player shadow');
 }
 e.tap('START');
 put(e,'fs_owner',0); e.idle(2);
 assert.equal(e.v('fs_power_trail'),0);
 assert.equal(e.read8(0xfe00+20*4),0,'trail hidden on possession');
});

test('ball is occluded by nearer players and draws over farther players',()=>{
 const e=startGame(); put(e,'fs_goal_timer',100);
 e.writeBytes(e.symbols.addr('fs_action'),[0,0,0,0]);
 e.writeBytes(e.symbols.addr('fs_tackling'),[0,0,0,0]);
 const ys=[190,150,70,30];
 for(let i=0;i<4;i++)e.writeBytes(e.symbols.addr('fs_pl_y')+i*2,[(ys[i]*16)&255,(ys[i]*16)>>8]);
 for(const [y,expected] of [[210,2],[170,6],[110,10],[50,14],[10,18]]){
  set16(e,'fs_ball_y',y*16);e.idle(3);
  assert.equal(e.v('fs_ball_oam'),expected);
  const phase=e.v('gfx_ball_phase'),tile=phase<2?phase*2:116+(phase-2)*2;
  assert.equal(e.read8(0xfe02+expected*4)&0xfe,tile,'ball occupies sorted OAM slot');
 }
});
function setPlayer(e,i,x,y){
 for(const [name,value]of[['fs_pl_x',x*16],['fs_pl_y',y*16]])e.writeBytes(e.symbols.addr(name)+i*2,[value&255,value>>8]);
 e.write8(e.symbols.addr('fs_vx')+i,0);e.write8(e.symbols.addr('fs_vy')+i,0);
}
const FULL=40;  // frames of A held: a full charge
test('a kickoff waits for its kick: everyone holds, and the kicker can only play it back',()=>{
 const e=startGame(2,4242,false);put(e,'fs_spectator',0);
 assert.equal(e.v('fs_kickoff_wait'),1);assert.equal(e.v('fs_owner'),0,'yours to kick');
 const where=()=>[0,1,2,3].map(i=>[at(e,'fs_pl_x',i,'i16'),at(e,'fs_pl_y',i,'i16')].join());
 const before=where();
 e.hold('UP',90);
 assert.deepEqual(where(),before,'no one moves, you included, and no red comes for it');
 assert.equal(e.v('fs_owner'),0);assert.equal(e.v('fs_tackle_count','u16'),0);
 e.tap('A');
 assert.equal(e.v('fs_shot_count','u16'),0,'not a shot');assert.equal(e.v('fs_receiver'),1,'back to the mate');
 assert.ok(e.v('fs_target_y','i16')>at(e,'fs_pl_y',0,'i16'),'backward');
 assert.equal(e.v('fs_kickoff_wait'),0,'play on');assert.equal(e.v('fs_ctrl'),1,'you play the mate');
 e.until(e=>e.v('fs_owner')!==255,60,'the kick back arriving');
 assert.equal(e.v('fs_owner'),1);
 // The reds' kickoff: the AI kicker plays it back after a moment.
 const r=startGame(2,4242,false);put(r,'fs_spectator',0);put(r,'fs_owner',2);
 r.idle(20);assert.equal(r.v('fs_kickoff_wait'),1,'it waits a moment');
 r.until(r=>r.v('fs_kickoff_wait')===0,40,'the red kick back');
 assert.equal(r.v('fs_receiver'),3);assert.equal(r.v('fs_shot_count','u16'),0);
});

function humanSpace(pace=2){
 const e=startGame(pace);put(e,'fs_spectator',0);put(e,'fs_owner',0);
 setPlayer(e,0,80,180);setPlayer(e,1,112,96);setPlayer(e,2,20,20);setPlayer(e,3,30,30);
 set16(e,'fs_ball_x',80*16);set16(e,'fs_ball_y',173*16);
 set16(e,'fs_ball_z',0);set16(e,'fs_ball_vz',0);set16(e,'fs_ball_vx',0);set16(e,'fs_ball_vy',0);
 // Keep defenders away from the lane when testing delivery mechanics.
 for(const i of [2,3]){
  e.write8(e.symbols.addr('fs_think')+i,200);
  for(const n of ['fs_ai_tx','fs_ai_ty']){
   const v=(i===2?20:30)*16;e.writeBytes(e.symbols.addr(n)+i*2,[v&255,v>>8]);
  }
 }
 e.idle(2);return e;
}

function simTicks(e,n){
 const target=e.v('fs_sim_ticks','u16')+n;
 e.until(e=>e.v('fs_sim_ticks','u16')>=target,n*2+10,'simulation ticks');return e;
}

test('tap B then hold A prepares an aimed first-time power finish at every pace',()=>{
 for(const pace of [0,1,2]){
  const e=humanSpace(pace);setPlayer(e,0,40,100);setPlayer(e,1,120,60);
  set16(e,'fs_ball_x',40*16);set16(e,'fs_ball_y',95*16);
  e.tap('B');assert.equal(e.v('fs_pass_combo'),1);assert.equal(e.v('fs_ctrl'),1);
  for(let f=0;f<100&&!e.v('fs_volley_count','u16');f++)e.hold('LEFT+A');
  assert.equal(e.v('fs_volley_count','u16'),1);assert.equal(e.v('fs_shot_count','u16'),1);
  assert.equal(e.v('fs_completed_passes','u16'),1);assert.equal(e.v('fs_shot_speed'),128);
  assert.equal(e.v('fs_target_x','i16'),(66+e.v('fs_shot_error','i8'))*16,'incoming D-pad aims instead of steering away');
  assert.ok(e.v('fs_power_trail')>0);assert.ok(e.v('fs_fx_timer')>0);assert.ok(e.v('fs_volley_flash')>0);
  assert.equal(at(e,'fs_tackling',1),0,'preparing an incoming strike never starts a slide');
  if(pace===2){e.idle(4);e.shot('futsal-first-time-volley');}
 }
});

test('letting A go before arrival traps normally; moving without A overrides receiver assistance',()=>{
 const e=humanSpace();e.tap('B').hold('A',3).idle();
 e.until(e=>e.v('fs_owner')===1,100,'ordinary reception');
 assert.equal(e.v('fs_volley_count','u16'),0);assert.equal(e.v('fs_shot_count','u16'),0);
 e.tap('A').idle(2);assert.equal(e.v('fs_shot_count','u16'),1);assert.ok(e.v('fs_shot_speed')<128);
 const manual=humanSpace();manual.tap('B');const x=at(manual,'fs_pl_x',1,'i16');
 manual.hold('RIGHT',4);assert.equal(manual.v('fs_receive_assist'),0);assert.ok(at(manual,'fs_pl_x',1,'i16')>x);
});

test('volley or score text cannot swallow the next quick shot or pass',()=>{
 for(const button of ['A','B']){
  const e=humanSpace();put(e,'fs_hud_pending',1);put(e,'fs_volley_flash',10);
  e.tap(button).idle(2);
  assert.equal(e.v(button==='A'?'fs_shot_count':'fs_pass_count','u16'),1,button+' survives the text event frame');
 }
});

test('the cap character keeps his own crouch artwork while charging after a pass',()=>{
 const e=humanSpace();put(e,'fs_owner',1);e.idle().hold('A',8);
 assert.equal(e.v('fs_ctrl'),1);assert.ok(e.v('fs_shot_charge')>4);
 let ownCrouch=false;for(let n=2;n<19;n++){
  const tile=e.read8(0xfe02+n*4),pal=e.read8(0xfe03+n*4);
  if((tile===52||tile===60)&&!(pal&8)&&(pal&7)===1)ownCrouch=true;
 }
 assert.ok(ownCrouch,'cap crouch tiles and palette, rather than the spiky character');
});

test('the opening kick back grants neither a pass-chain bonus nor an automatic power volley',()=>{
 const e=startGame(2,4242,false);put(e,'fs_spectator',0);e.tap('B');
 assert.equal(e.v('fs_pass_opening'),1);assert.equal(e.v('fs_pass_combo'),0);
 for(let f=0;f<100&&e.v('fs_owner')!==1;f++)e.hold('A');
 assert.equal(e.v('fs_owner'),1);assert.equal(e.v('fs_chain'),0);assert.equal(e.v('fs_volley_count','u16'),0);
 assert.equal(e.v('fs_shot_count','u16'),0);e.idle(4);
 assert.equal(e.v('fs_volley_count','u16'),0);assert.equal(e.v('fs_shot_count','u16'),1,'release still makes an ordinary shot');
 assert.ok(e.v('fs_shot_speed')<128);
});

test('passes need a real interception lane; a defender outside eight pixels cannot magnetically collect one',()=>{
 const e=humanSpace();put(e,'fs_owner',255);put(e,'fs_receiver',1);put(e,'fs_last_kicker',0);
 put(e,'fs_is_shot',0);put(e,'fs_pickup_lock',0);setPlayer(e,0,20,180);setPlayer(e,1,130,60);setPlayer(e,2,80,111);
 set16(e,'fs_ball_x',80*16);set16(e,'fs_ball_y',100*16);set16(e,'fs_ball_z',0);set16(e,'fs_ball_vz',0);
 set16(e,'fs_ball_vx',0);set16(e,'fs_ball_vy',0);
 for(const[n,v]of[['fs_ai_tx',80*16],['fs_ai_ty',111*16]])e.writeBytes(e.symbols.addr(n)+4,[v&255,v>>8]);
 e.write8(e.symbols.addr('fs_cooldown')+2,200);e.idle();assert.equal(e.v('fs_owner'),255);
 setPlayer(e,2,80,106);e.idle();assert.equal(e.v('fs_owner'),2,'standing in the actual lane still intercepts');
});

test('intercepting an armed pass cancels the prepared volley',()=>{
 const e=humanSpace();put(e,'fs_owner',255);put(e,'fs_receiver',1);put(e,'fs_last_kicker',0);
 put(e,'fs_pass_combo',1);put(e,'fs_receive_assist',1);put(e,'fs_pickup_lock',0);
 setPlayer(e,0,20,180);setPlayer(e,1,130,60);setPlayer(e,2,80,100);
 set16(e,'fs_ball_x',80*16);set16(e,'fs_ball_y',100*16);set16(e,'fs_ball_z',0);set16(e,'fs_ball_vz',0);
 set16(e,'fs_ball_vx',0);set16(e,'fs_ball_vy',0);
 for(const[n,v]of[['fs_ai_tx',80*16],['fs_ai_ty',100*16]])e.writeBytes(e.symbols.addr(n)+4,[v&255,v>>8]);
 put(e,'fs_ctrl',1);e.hold('A',4);
 assert.equal(e.v('fs_owner'),2);assert.equal(e.v('fs_volley_count','u16'),0);
 assert.equal(e.v('fs_volley_pending'),255);assert.equal(e.v('fs_pass_combo'),0);
});

function oneGuardAttack(){
 const e=humanSpace();setPlayer(e,0,48,70);setPlayer(e,1,112,40);setPlayer(e,2,56,43);setPlayer(e,3,145,210);
 set16(e,'fs_ball_x',48*16);set16(e,'fs_ball_y',65*16);
 for(const [i,x,y]of [[1,112,40],[3,145,210]]){
  e.write8(e.symbols.addr('fs_think')+i,200);
  for(const[n,v]of[['fs_ai_tx',x*16],['fs_ai_ty',y*16]])e.writeBytes(e.symbols.addr(n)+i*2,[v&255,v>>8]);
 }
 e.write8(e.symbols.addr('fs_think')+2,0);e.write8(e.symbols.addr('fs_cooldown')+2,0);
 e.write8(e.symbols.addr('fs_cooldown')+3,200);e.write8(e.symbols.addr('fs_presser')+1,2);return e;
}

test('one goal-side defender contests the solo lane while a wide pass creates a first-time scoring window',()=>{
 const solo=oneGuardAttack();solo.tap('A').idle(40);
 assert.equal(at(solo,'score',0),0,'the direct snatched shot is contested');
 assert.ok(solo.v('fs_blocks','u16')>0,'the guard physically blocks it');
 const combo=oneGuardAttack();combo.tap('B');
 for(let f=0;f<90&&!combo.v('fs_volley_count','u16');f++)combo.hold('A');
 assert.equal(combo.v('fs_volley_count','u16'),1);combo.idle(35);
 assert.equal(at(combo,'score',0),1,'switching the attacking lane beats the guard’s rotation');
});

test('Normal pressure contains first, plants visibly, and locks its slide aim before launch',()=>{
 const e=humanSpace(1);setPlayer(e,2,80,153);e.write8(e.symbols.addr('fs_presser')+1,2);
 simTicks(e,1);assert.equal(at(e,'fs_press_wait',2),26);
 assert.equal(at(e,'fs_tackling',2),0);assert.equal(e.v('fs_owner'),0);
 simTicks(e,14);assert.equal(at(e,'fs_press_wait',2),12);
 assert.equal(at(e,'fs_tackling',2),0,'the plant is not an active hitbox');
 const aim=e.read8(e.symbols.addr('fs_press_x')+4)|(e.read8(e.symbols.addr('fs_press_x')+5)<<8);
 e.tap('START').idle(3);e.shot('futsal-pressure-plant');e.tap('START');
 e.hold('RIGHT',12);
 assert.equal(at(e,'fs_press_x',2,'i16'),aim,'plant does not track a late direction change');
 e.until(e=>at(e,'fs_tackling',2)>0,8,'committed slide');
 assert.equal(at(e,'fs_slide_vx',2,'i8'),0,'slide targets the old vertical lane');
 e.hold('RIGHT',28);
 assert.equal(e.v('fs_tackle_count','u16'),0,'moving off the planted aim beats the slide');
 assert.ok(at(e,'fs_down',2)>0,'the missed defender has a recovery opening');
});

test('a missed slide has a full recovery and a standing cooldown before it can repeat',()=>{
 const e=humanSpace();e.write8(e.symbols.addr('fs_tackling')+2,1);put(e,'fs_slide_hit',0);
 e.idle();const down=at(e,'fs_down',2),cool=at(e,'fs_cooldown',2);
 assert.ok(down>=30);assert.ok(cool>=down+23,'fresh cooldown begins on landing');
 simTicks(e,down);assert.equal(at(e,'fs_down',2),0);
 assert.ok(at(e,'fs_cooldown',2)>=23,'standing back up is not an instant second slide');
});

test('a completed pass gives the new human receiver a short trap window, not permanent immunity',()=>{
 const e=humanSpace(1);e.tap('B');e.until(e=>e.v('fs_owner')===1,100,'completed pass');
 assert.equal(e.v('fs_receive_grace'),14);
 const slide=()=>{
  // A trap initially keeps the delivery's position; contact on the following
  // tick must use the receiver's current dribbling foot, not that old position.
  const x=at(e,'fs_pl_x',1,'i16')/16+at(e,'fs_dribble_x',1,'i8')*6;
  const y=at(e,'fs_pl_y',1,'i16')/16+at(e,'fs_dribble_y',1,'i8')*5;
  setPlayer(e,2,x,y);e.write8(e.symbols.addr('fs_tackling')+2,10);e.write8(e.symbols.addr('fs_cooldown')+2,100);
  e.write8(e.symbols.addr('fs_slide_vx')+2,0);e.write8(e.symbols.addr('fs_slide_vy')+2,0);
 };
 slide();simTicks(e,3);assert.equal(e.v('fs_tackle_count','u16'),0);assert.equal(e.v('fs_owner'),1);
 put(e,'fs_receive_grace',1);slide();simTicks(e,1);
 assert.equal(e.v('fs_tackle_count','u16'),1,'the same legal contact works when settling expires');
});

test('an intercepted delivery gets no receive shield and the red takes a touch before counterattacking',()=>{
 const e=humanSpace(1);put(e,'fs_owner',255);put(e,'fs_receiver',1);put(e,'fs_last_kicker',0);put(e,'fs_pickup_lock',0);
 setPlayer(e,0,16,50);setPlayer(e,1,140,50);setPlayer(e,2,80,190);setPlayer(e,3,120,140);
 e.write8(e.symbols.addr('fs_think')+2,0); // release humanSpace's frozen defender
 set16(e,'fs_ball_x',80*16);set16(e,'fs_ball_y',190*16);
 simTicks(e,1);assert.equal(e.v('fs_owner'),2);assert.equal(e.v('fs_receive_grace'),0);
 assert.equal(e.v('fs_counter_wait'),28);
 const shots=e.v('fs_shot_count','u16'),passes=e.v('fs_pass_count','u16');
 simTicks(e,20);assert.equal(e.v('fs_owner'),2);assert.ok(e.v('fs_counter_wait')>0);
 assert.equal(e.v('fs_shot_count','u16'),shots);assert.equal(e.v('fs_pass_count','u16'),passes);
 assert.ok(at(e,'fs_pl_y',2,'i16')>190*16,'a deliberate first touch, rather than a frozen carrier');
 e.until(e=>e.v('fs_shot_count','u16')>shots||e.v('fs_pass_count','u16')>passes,55,'counterattack after the touch');
});

test('Casual carriers do not automatically dodge a human tackle',()=>{
 for(const seed of [4242,2026,1234,9001]){
  const e=startGame(0,seed);put(e,'fs_spectator',0);put(e,'fs_owner',2);put(e,'fs_ctrl',0);
  setPlayer(e,0,80,180);setPlayer(e,1,140,210);setPlayer(e,2,80,164);setPlayer(e,3,140,40);
  set16(e,'fs_ball_x',80*16);set16(e,'fs_ball_y',169*16);
  e.write8(e.symbols.addr('fs_tackling'),18);e.write8(e.symbols.addr('fs_cooldown')+2,0);
  simTicks(e,1);assert.equal(e.v('fs_dodges','u16'),0);assert.equal(at(e,'fs_dodge',2),0);
 }
});
test('movement accelerates, carries momentum through a cut, and brakes to rest',()=>{
 const e=humanSpace();
 e.hold('RIGHT');const initial=at(e,'fs_vx',0,'i8');
 e.hold('RIGHT',8);const fast=at(e,'fs_vx',0,'i8');
 assert.ok(initial>0&&initial<fast,'speed ramps up');
 e.hold('LEFT');assert.ok(at(e,'fs_vx',0,'i8')>0,'reversal must shed existing momentum');
 const x=at(e,'fs_pl_x',0,'i16');e.idle();assert.ok(at(e,'fs_pl_x',0,'i16')>x,'release does not stop instantly');
 e.idle(12);assert.equal(at(e,'fs_vx',0,'i8'),0);
});
test('a lofted pass clears feet, has a ground shadow, and reaches its teammate',()=>{
 const e=humanSpace();setPlayer(e,1,128,48);e.tap('B').idle(12);
 assert.equal(e.v('fs_owner'),255,'airborne pass remains loose');
 assert.ok(e.v('fs_ball_z','i16')>2*16,'pass rises above the court');
 e.tap('START').idle(3);
 const ball=e.read8(0xfe00+e.v('fs_ball_oam')*4),shadow=e.read8(0xfe00+27*4);
 assert.ok(shadow-ball>3,'visible separation from court shadow');
 e.shot('futsal-lofted-pass');e.tap('START');
 e.until(e=>e.v('fs_owner')===1,100,'teammate receiving the pass');
 assert.ok(e.v('fs_completed_passes','u16')>=1);
 assert.ok(e.v('fs_ball_z','i16')<=8*16);
});
test('airborne balls cannot be collected at ground level or score above the crossbar',()=>{
 const e=humanSpace();put(e,'fs_owner',255);
 set16(e,'fs_ball_x',80*16);set16(e,'fs_ball_y',180*16);set16(e,'fs_ball_z',20*16);
 set16(e,'fs_ball_vx',0);set16(e,'fs_ball_vy',0);set16(e,'fs_ball_vz',0);
 e.idle();assert.equal(e.v('fs_owner'),255);
 set16(e,'fs_ball_x',80*16);set16(e,'fs_ball_y',224*16-2);set16(e,'fs_ball_z',30*16);set16(e,'fs_ball_vy',76);
 e.idle(2);assert.equal(at(e,'score',1),0);assert.ok(e.v('fs_ball_vy','i16')<0);
});
test('a slide commits to its launch direction instead of homing through a juke',()=>{
 const e=humanSpace();put(e,'fs_owner',2);setPlayer(e,2,100,180);
 set16(e,'fs_ball_x',93*16);set16(e,'fs_ball_y',180*16);e.idle(2);
 e.tap('A').hold('LEFT',6);
 assert.ok(at(e,'fs_vx',0,'i8')>0,'rightward slide stays committed despite left input');
});
test('2v2 momentum, aerial ball and AI remain within the frame budget',()=>{
 const e=startGame();let worst=0;
 for(let f=0;f<1000;f++){e.idle();if(e.v('game_state')===PLAY&&!e.v('in_transition'))worst=Math.max(worst,e.lastFrameCycles);}
 assert.ok(worst<65664,`worst 2v2 frame ${worst} cycles`);
});

test('directional B sends the pass into space ahead of the receiver, and you run them onto it',()=>{
 const e=humanSpace();setPlayer(e,1,96,112);
 const x=at(e,'fs_pl_x',1,'i16'),y=at(e,'fs_pl_y',1,'i16');
 e.hold('LEFT+B');
 const rx=at(e,'fs_pl_x',1,'i16'),ry=at(e,'fs_pl_y',1,'i16');e.idle();
 assert.equal(e.v('fs_target_x','i16'),rx-24*16);
 assert.equal(e.v('fs_target_y','i16'),ry);
 for(let f=0;f<90&&e.v('fs_owner')!==1;f++)e.hold('LEFT');
 assert.equal(e.v('fs_owner'),1,'the receiver meeting the directional pass');
 assert.ok(at(e,'fs_pl_x',1,'i16')<x-10*16,'receiver ran into the requested space');
 assert.equal(e.v('fs_completed_passes','u16'),1);
});
function launchPassTo(x,y){
 const e=humanSpace();setPlayer(e,1,x,y);
 e.write8(e.symbols.addr('fs_think')+1,40);
 for(const [n,v]of[['fs_ai_tx',x*16],['fs_ai_ty',y*16]])e.writeBytes(e.symbols.addr(n)+2,[v&255,v>>8]);
 set16(e,'fs_ball_x',80*16);set16(e,'fs_ball_y',180*16);
 e.tap('B');return e;
}

test('futsal launches precise non-eight-way vectors at a consistent passing speed',()=>{
 const velocities=[];
 for(const x of [101,118,132]){
  const e=launchPassTo(x,96),vx=e.v('fs_ball_vx','i16'),vy=e.v('fs_ball_vy','i16');
  assert.ok(vx>0&&vy<0&&vx!==-vy,'pass has its own slope rather than a diagonal');
  assert.equal(vx-vy,64,'distance changes flight time rather than passing speed');
  assert.ok(Math.abs(vx-((x-80)*64/(x-80+84)))<1,'angle follows the actual target vector');
  velocities.push(vx);
 }
 assert.equal(new Set(velocities).size,3,'nearby targets produce distinct angles');
});

test('long passes take longer and arc higher than short exchanges',()=>{
 const short=launchPassTo(100,156),long=launchPassTo(120,70);
 assert.ok(long.v('fs_flight_left')>short.v('fs_flight_left')*2);
 let shortPeak=0,longPeak=0;
 for(let f=0;f<80;f++){
  shortPeak=Math.max(shortPeak,short.v('fs_ball_z','i16'));
  longPeak=Math.max(longPeak,long.v('fs_ball_z','i16'));
  short.idle();long.idle();
 }
 assert.ok(longPeak>shortPeak*2,'height is derived from travel time');
});

test('futsal bounces shed horizontal and vertical energy like futnet',()=>{
 const e=humanSpace();put(e,'fs_owner',255);put(e,'fs_is_shot',1);
 set16(e,'fs_ball_x',80*16);set16(e,'fs_ball_y',80*16);
 set16(e,'fs_ball_z',1);set16(e,'fs_ball_vz',-20);
 set16(e,'fs_ball_vx',40);set16(e,'fs_ball_vy',20);
 e.idle();
 assert.equal(e.v('fs_ball_z','i16'),0);
 assert.ok(e.v('fs_ball_vx','i16')>=29&&e.v('fs_ball_vx','i16')<=30);
 assert.ok(e.v('fs_ball_vy','i16')>=14&&e.v('fs_ball_vy','i16')<=15);
 assert.ok(e.v('fs_ball_vz','i16')>0&&e.v('fs_ball_vz','i16')<20);
});

function humanActor(e){
 for(let n=2;n<19;n++)if((e.read8(0xfe03+n*4)&7)===0)return n;
 assert.fail('blue player sprite missing');
}
test('all four side cycles are resident in VRAM without replacing front/back or slides',()=>{
 const e=startGame();
 const expected=Buffer.from(sideAtlas().flatMap(t=>asciiTile(t))),vram=e.snapshot().vram;
 assert.deepEqual(Buffer.from(vram.subarray(214*16,242*16)),expected);
 for(let n=0;n<FUTSAL_PITCH.tiles.length;n++){
  const tile=pitchTile(n),offset=0x1000+(tile<128?tile:tile-256)*16;
  assert.deepEqual(Buffer.from(vram.subarray(offset,offset+16)),Buffer.from(asciiTile(FUTSAL_PITCH.tiles[n])),'court tile survives sprite uploads');
 }
});

test('horizontal running uses mirrored side strides, keeps side idle and yields to actions',()=>{
 const e=humanSpace(),poses=new Set();
 e.hold('RIGHT',8);
 for(let f=0;f<16;f++){
  e.hold('RIGHT');
  const n=humanActor(e),tile=e.read8(0xfe02+n*4),pal=e.read8(0xfe03+n*4);
  assert.equal(pal&8,0,'side art uses its bank-zero allocation');
  assert.equal(pal&32,0,'right-facing art is not mirrored');
  assert.equal(tile,214,'spiky profile head is shared across strides');
  poses.add(e.read8(0xfe02+(n+1)*4));
 }
 assert.equal(poses.size,3,'two strides and the passing-foot pose');
 e.idle(12).tap('START').idle(3);
 assert.equal(e.read8(0xfe02+humanActor(e)*4),214,'side view is retained after braking');
 assert.equal(e.read8(0xfe02+(humanActor(e)+1)*4),230,'idle legs after braking');
 e.tap('START').hold('LEFT',14).tap('START').idle(3);
 assert.equal(e.read8(0xfe03+humanActor(e)*4)&32,32,'leftward motion mirrors the side cycle');
 e.shot('futsal-side-left');
 e.tap('START');put(e,'fs_owner',0);
 set16(e,'fs_ball_x',at(e,'fs_pl_x',0,'i16'));set16(e,'fs_ball_y',at(e,'fs_pl_y',0,'i16'));
 set16(e,'fs_ball_vx',0);set16(e,'fs_ball_vy',0);
 e.tap('A').tap('START').idle(3);
 assert.equal(e.read8(0xfe03+humanActor(e)*4)&8,8,'kick keeps the existing action art');
 e.tap('START').hold('UP',24).tap('START').idle(3);
 assert.equal(e.v('fs_side'),0,'vertical movement returns to front/back');
 assert.equal(e.read8(0xfe03+humanActor(e)*4)&8,8);
});

test('a tapped A is a snatched shot; held, it charges: slowed meanwhile, faster, on fire full',()=>{
 const tap=humanSpace();tap.tap('A');
 assert.equal(tap.v('fs_shot_count','u16'),1,'a tap shoots on release');
 assert.ok(tap.v('fs_shot_speed')<=70,'snatched: slow');assert.equal(tap.v('fs_power_trail'),0,'no fire');
 const held=humanSpace();held.hold('A',12);
 assert.equal(held.v('fs_shot_count','u16'),0,'held: charging, not shot');
 assert.ok(held.v('fs_shot_charge')>=10,'the charge builds');
 const x=at(held,'fs_pl_x',0,'i16');held.hold('A+RIGHT',8);
 assert.ok(at(held,'fs_pl_x',0,'i16')-x<8*16,'charging slows you');
 held.hold('A',FULL).idle(1);
 assert.equal(held.v('fs_shot_count','u16'),1);
 assert.equal(held.v('fs_shot_speed'),128,'full: the fastest');assert.ok(held.v('fs_power_trail')>0,'on fire');
});

test('a run of passes powers up the next shot; the other side winning it ends the run',()=>{
 const e=humanSpace();
 e.tap('B');e.until(e=>e.v('fs_owner')===1,90,'pass one');
 assert.equal(e.v('fs_chain'),1);
 e.tap('B');e.until(e=>e.v('fs_owner')===0,90,'pass two');
 assert.equal(e.v('fs_chain'),2);
 e.tap('A');
 const sp=e.v('fs_shot_speed');assert.ok(sp>=64+2*(1+2*8)&&sp<=64+2*(3+2*8),'a tap, and two passes of power on it: '+sp);
 assert.equal(e.v('fs_chain'),0,'spent');
 const lost=humanSpace();lost.tap('B');lost.until(e=>e.v('fs_owner')===1,90,'pass');
 put(lost,'fs_owner',2);lost.idle(2);
 assert.equal(lost.v('fs_chain'),0,'the reds have it: the run is over');
});

test('A and B together dodge: a burst no slide can stop',()=>{
 const e=humanSpace();
 e.hold('A+B',2).idle(1);
 assert.ok(at(e,'fs_dodge',0)>0,'dodging');assert.equal(e.v('fs_shot_count','u16')+e.v('fs_pass_count','u16'),0,'not a shot or a pass');
 const x=at(e,'fs_pl_x',0,'i16'),y=at(e,'fs_pl_y',0,'i16');
 setPlayer(e,2,x>>4,(y>>4)-10);
 put(e,'fs_owner',0);e.write8(e.symbols.addr('fs_tackling')+2,14);
 e.write8(e.symbols.addr('fs_slide_vy')+2,36);e.idle(2);
 assert.equal(e.v('fs_owner'),0,'the slide passes through');
 assert.equal(e.v('fs_dodges','u16'),1);
});

test('the ball stays at the carrier’s feet, the way they face; standing on it doesn’t take it',()=>{
 const e=humanSpace();
 for(const [dir,dx,dy] of [['RIGHT',6,0],['LEFT',-6,0],['UP',0,-5]]){
  e.hold(dir,12);
  assert.equal(e.v('fs_owner'),0,'still yours');
  assert.equal(e.v('fs_ball_x','i16')-at(e,'fs_pl_x',0,'i16'),dx*16,dir+': across');
  assert.equal(e.v('fs_ball_y','i16')-at(e,'fs_pl_y',0,'i16'),dy*16,dir+': in depth');
 }
 const bx=e.v('fs_ball_x','i16')>>4,by=e.v('fs_ball_y','i16')>>4;
 setPlayer(e,2,bx,by);e.writeBytes(e.symbols.addr('fs_ai_tx')+4,[(bx*16)&255,(bx*16)>>8]);
 e.writeBytes(e.symbols.addr('fs_ai_ty')+4,[(by*16)&255,(by*16)>>8]);put(e,'fs_cooldown',0);
 e.write8(e.symbols.addr('fs_cooldown')+2,200);
 e.idle(4);
 assert.equal(e.v('fs_owner'),0,'only a tackle takes it');
});

function retreatingCarrier(order=0){
 const e=humanSpace();setPlayer(e,0,80,160);setPlayer(e,2,68,160);
 set16(e,'fs_sim_ticks',order);set16(e,'fs_ball_x',86*16);set16(e,'fs_ball_y',160*16);
 e.write8(e.symbols.addr('fs_vx'),22);e.write8(e.symbols.addr('fs_dribble_x'),1);e.write8(e.symbols.addr('fs_dribble_y'),0);
 e.write8(e.symbols.addr('fs_tackling')+2,10);e.write8(e.symbols.addr('fs_action')+2,18);
 e.write8(e.symbols.addr('fs_cooldown')+2,200);e.write8(e.symbols.addr('fs_slide_vx')+2,36);e.write8(e.symbols.addr('fs_slide_vy')+2,0);
 return e;
}

test('moving away from a nearby sliding defender keeps the ball until the boot actually reaches it, in either update order',()=>{
 for(const order of [0,2]){
  const e=retreatingCarrier(order);e.hold('RIGHT');
  assert.equal(e.v('fs_owner'),0,'no early steal through the carrier or last tick’s ball');
  assert.equal(e.v('fs_tackle_count','u16'),0);
  assert.equal(e.v('fs_ball_x','i16'),at(e,'fs_pl_x',0,'i16')+6*16,'ball follows the completed movement');
  e.hold('RIGHT',10);
  assert.equal(e.v('fs_owner'),0,'retreating clears the remaining slide');
 }
});

test('the same slide can win an exposed ball when its boot makes clean contact',()=>{
 const e=retreatingCarrier();setPlayer(e,2,101,160);e.write8(e.symbols.addr('fs_slide_vx')+2,220); // -36
 e.idle(2);assert.equal(e.v('fs_tackle_count','u16'),1);assert.equal(e.v('fs_owner'),255);
 assert.ok(at(e,'fs_down',0)>0,'a genuine tackle still knocks the carrier down');
});

test('a slide touching the carrier’s body cannot steal a ball protected on the far side',()=>{
 const e=retreatingCarrier();setPlayer(e,0,80,160);setPlayer(e,2,67,160);
 e.idle();assert.equal(e.v('fs_owner'),0);assert.equal(e.v('fs_tackle_count','u16'),0);
});

test('movement and sharp turns do not fumble possession at any pace without a tackle',()=>{
 for(const pace of [0,1,2]){
  const e=humanSpace(pace);
  for(const dir of ['RIGHT','LEFT','UP','DOWN','UP+RIGHT','DOWN+LEFT','UP+LEFT','DOWN+RIGHT','']){
   for(const i of [2,3])e.write8(e.symbols.addr('fs_cooldown')+i,255);
   dir?e.hold(dir,16):e.idle(16);
   assert.equal(e.v('fs_owner'),0);assert.equal(e.v('fs_tackle_count','u16'),0);
  }
 }
});
test('tap B delivers quickly; holding B charges a much higher lob on release',()=>{
 const quick=humanSpace();quick.hold('B');assert.equal(quick.v('fs_pass_count','u16'),0);
 quick.idle();assert.equal(quick.v('fs_pass_count','u16'),1);assert.equal(quick.v('fs_lob'),0);
 const e=humanSpace();e.hold('B',12);
 assert.equal(e.v('fs_pass_count','u16'),0,'holding sets up the delivery');
 assert.ok(e.v('fs_pass_charge')>=12);e.idle();
 assert.equal(e.v('fs_lob'),1);assert.equal(e.v('fs_lob_count','u16'),1);
 assert.ok(e.v('fs_flight_left')>=62,'lob gives time to run into the zone');
 let peak=0;for(let f=0;f<33;f++){e.idle();peak=Math.max(peak,e.v('fs_ball_z','i16'));}
 assert.ok(peak>40*16,'lob clears players well above a quick pass');
 e.tap('START').idle(3);assert.ok(e.read8(0xfe00+0*4)>0,'landing ellipse is visible');
 e.shot('futsal-high-lob');
});

test('the complete landing ring stays visible when lower rows exceed the sprite scanline limit',()=>{
 const e=humanSpace();
 for(const [name,value]of [['fs_lob',1],['fs_owner',255],['fs_receiver',255],['fs_flight_left',100],['fs_pickup_lock',100]])put(e,name,value);
 for(const [name,value]of [['fs_target_x',80*16],['fs_target_y',150*16],['fs_ball_z',80*16],['fs_ball_y',140*16],['fs_ball_vx',0],['fs_ball_vy',0],['fs_ball_vz',0]])set16(e,name,value);
 for(let i=0;i<4;i++){
  setPlayer(e,i,24+i*32,160);e.write8(e.symbols.addr('fs_think')+i,200);
  for(const [name,value]of [['fs_ai_tx',(24+i*32)*16],['fs_ai_ty',160*16]])e.writeBytes(e.symbols.addr(name)+i*2,[value&255,value>>8]);
 }
 e.idle(6);e.tap('START').idle(3);
 const o=e.snapshot().oam,frame=e.frameBuffer();
 const ringSlot=Array.from({length:40},(_,i)=>i).find(i=>o[i*4+2]===124&&!(o[i*4+3]&8));
 assert.notEqual(ringSlot,undefined,'landing ring is active');
 const top=o[ringSlot*4]-16,left=o[ringSlot*4+1]-8;
 let peak=0;
 for(let y=4;y<8;y++){
  let count=0;for(let i=0;i<40;i++)if(top+y>=o[i*4]-16&&top+y<o[i*4])count++;
  peak=Math.max(peak,count);
 }
 assert.ok(peak>10,`fixture reproduces lower-half OBJ pressure: ${peak}`);
 for(let y=0;y<8;y++)for(let x=0;x<16;x++){
  const ink=FUTSAL_ZONE[x<8?0:2][y][x%8];
  if(ink==='1'){
   const p=((top+y)*160+left+x)*3;
   assert.deepEqual([...frame.subarray(p,p+3)],[248,232,64],`complete ring at ${x},${y}`);
  }
 }
 assert.deepEqual(Buffer.from(e.snapshot().vram.subarray(124*16,128*16)),Buffer.from(FUTSAL_ZONE.flatMap(t=>asciiTile(t))),'ring art stays intact in VRAM');
 e.shot('futsal-target-ring-crowded');
});

test('holding B off the ball calls a lob return into the human finishing lane',()=>{
 const e=humanSpace();put(e,'fs_owner',1);setPlayer(e,1,112,176);
 set16(e,'fs_ball_x',112*16);set16(e,'fs_ball_y',176*16);
 e.hold('UP+B',12);assert.equal(e.v('fs_pass_count','u16'),0,'teammate waits for the call');
 e.hold('UP');
 assert.equal(e.v('fs_receiver'),0);assert.equal(e.v('fs_lob'),1);
 assert.ok(e.v('fs_target_y','i16')<at(e,'fs_pl_y',0,'i16')-16*16,'zone leads the runner toward goal');
});

function incomingLob(pace=2){
 const e=humanSpace(pace);put(e,'fs_owner',255);put(e,'fs_receiver',0);put(e,'fs_lob',1);
 put(e,'fs_flight_left',22);set16(e,'fs_target_x',80*16);set16(e,'fs_target_y',180*16);
 set16(e,'fs_ball_x',80*16);set16(e,'fs_ball_y',196*16);set16(e,'fs_ball_z',36*16);
 set16(e,'fs_ball_vx',0);set16(e,'fs_ball_vy',-12);set16(e,'fs_ball_vz',-16);
 return e;
}
test('a timed jump meets the descending lob with a bicycle kick and grounded shadow',()=>{
 const e=incomingLob();put(e,'fs_cooldown',50); // A recent burst must not block the jump.
 const x=at(e,'fs_pl_x',0,'i16'),y=at(e,'fs_pl_y',0,'i16');
 e.tap('A');assert.ok(e.v('fs_aerial')>0);assert.equal(e.v('fs_aerial_count','u16'),0,'windup before contact');
 e.until(e=>e.v('fs_aerial_count','u16')===1,18,'airborne foot meeting lob');
 assert.equal(e.v('fs_shot_count','u16'),1);assert.ok(e.v('fs_ball_z','i16')>0,'shot starts from actual contact height');
 assert.equal(e.v('fs_lob'),0);assert.equal(e.v('fs_shot_speed'),96,'from this far (180 px): a part charge');
 assert.ok(e.v('fs_fx_timer')>0,'pack impact starts on real airborne contact');
 assert.equal(at(e,'fs_pl_x',0,'i16'),x);assert.equal(at(e,'fs_pl_y',0,'i16'),y);
 e.idle(5).tap('START').idle(3);
 assert.ok(e.read8(0xfe03+humanActor(e)*4)&64,'bicycle uses the actual inverted character tiles');
 const ground=e.read8(e.symbols.addr('fs_projection_y')+(y>>4))-e.v('fs_cam_y');
 assert.equal(e.read8(0xfe00+23*4),ground+12,'shadow stays under the launch point');
 e.shot('futsal-bicycle-finish');
});

test('jumping outside the zone or missing the airborne ball cannot create a shot',()=>{
 const outside=incomingLob();setPlayer(outside,0,30,180);outside.tap('A');
 assert.equal(outside.v('fs_aerial'),0);assert.equal(outside.v('fs_shot_count','u16'),0);
 const miss=incomingLob();set16(miss,'fs_ball_x',140*16);set16(miss,'fs_ball_vy',0);
 miss.tap('A');assert.ok(miss.v('fs_aerial')>0);miss.idle(30);
 assert.equal(miss.v('fs_aerial_count','u16'),0);assert.equal(miss.v('fs_shot_count','u16'),0);
 assert.equal(miss.v('fs_fx_timer'),0,'missed jump does not create an impact');
});

test('one-two, charged lob return, run into zone and bicycle finish form a playable sequence',()=>{
 const e=humanSpace();setPlayer(e,0,48,160);setPlayer(e,1,112,176);
 set16(e,'fs_ball_x',48*16);set16(e,'fs_ball_y',153*16);
 let worst=0;
 const step=buttons=>{e.hold(buttons);worst=Math.max(worst,e.lastFrameCycles);};
 step('B');step(''); // Quick first pass: you play blue 2 now.
 for(let f=0;f<90&&e.v('fs_owner')!==1;f++)step('');
 assert.equal(e.v('fs_owner'),1,'blue 2 receives');
 for(let f=0;f<12;f++)step('UP+B');
 step('UP');
 for(let f=0;f<20&&!e.v('fs_lob');f++)step('UP');
 assert.equal(e.v('fs_lob'),1,'a held B: the lob back');
 assert.equal(e.v('fs_receiver'),0);assert.equal(e.v('fs_ctrl'),0,'you play blue 1 again');
 for(let f=0;f<65&&at(e,'fs_pl_y',0,'i16')>e.v('fs_target_y','i16')+6*16;f++)step('UP');
 for(let f=0;f<40&&!e.v('fs_zone_ready');f++)step('');
 step('A');assert.ok(e.v('fs_aerial')>0,'runner jumps from the finishing zone');
 for(let f=0;f<25&&!e.v('fs_aerial_count','u16');f++)step('');
 assert.equal(e.v('fs_aerial_count','u16'),1,'real returned lob is struck in the air');
 assert.ok(e.v('fs_completed_passes','u16')>=2,'both passes count, including the first-time finish');
 for(let f=0;f<80&&!at(e,'score',0);f++)step('');
 assert.equal(at(e,'score',0),1,'aerial strike can finish in the goal');
 assert.ok(worst<65664,`lob-to-bicycle sequence budget: ${worst}`);
});
test('releasing a charged pass during pause delivers it on resume without sticking in charge',()=>{
 const e=humanSpace();e.hold('B',12).tap('START').idle(10);
 assert.equal(e.v('fs_pass_count','u16'),0);
 e.tap('START').idle();
 assert.equal(e.v('fs_lob'),1);assert.equal(e.v('fs_pass_charge'),0);
});

test('BURST FX contact flash animates at the strike point, pauses and cleans up',()=>{
 const e=humanSpace();e.tap('B');assert.equal(e.v('fs_fx_timer'),0,'quick passing does not spam impact bursts');
 put(e,'fs_owner',0);set16(e,'fs_ball_x',80*16);set16(e,'fs_ball_y',173*16);
 set16(e,'fs_ball_vx',0);set16(e,'fs_ball_vy',0);set16(e,'fs_ball_z',0);
 e.tap('A').idle(2);assert.ok(e.v('fs_fx_timer')>0);
 const x=e.v('fs_fx_x','i16'),y=e.v('fs_fx_y','i16'),poses=new Set();
 for(let f=0;f<4;f++){e.idle();poses.add(e.read8(0xfe02+28*4));}
 assert.ok(poses.size>=2,'original pack animation advances');
 assert.equal(e.v('fs_fx_x','i16'),x);assert.equal(e.v('fs_fx_y','i16'),y,'flash stays at contact, not on moving ball');
 e.tap('START').idle(3);const timer=e.v('fs_fx_timer');
 assert.ok(e.read8(0xfe00+28*4)>0);assert.equal(e.read8(0xfe03+28*4)&7,6);
 assert.equal(e.read8(0xfe00+28*4),y-e.v('fs_cam_y'),'flash follows the camera');
 e.idle(5);assert.equal(e.v('fs_fx_timer'),timer,'pause freezes the effect');
 e.shot('futsal-burst-contact');e.tap('START').idle(20);
 assert.equal(e.v('fs_fx_timer'),0);assert.equal(e.read8(0xfe00+28*4),0);assert.equal(e.read8(0xfe00+29*4),0);
});

test('kickoff perception timing varies across seeds and reproduces the same seed',()=>{
 const seeds=[1,42,77,511,1024,2026,4242,6553];
 const phases=seeds.map(seed=>startGame(undefined,seed).v('fs_kickoff_phase'));
 assert.ok(new Set(phases).size>=4,'kickoffs must not repeat one fixed slot schedule');
 assert.equal(startGame(undefined,42).v('fs_kickoff_phase'),phases[1],'seeded timing is reproducible');
});

test('seeded Watch matches give both teams wins and comparable scoring opportunities',()=>{
 const wins=[0,0],goals=[0,0],shots=[0,0];let worst=0;
 for(const seed of [1,7,19,42,77,123,256,511,2026]){
  const e=startGame(undefined,seed);let previousShots=0;
  for(let f=0;f<18000&&e.v('game_state')===PLAY;f++){
   e.idle();if(e.v('game_state')!==PLAY||e.v('in_transition'))continue;
   worst=Math.max(worst,e.lastFrameCycles);
   const count=e.v('fs_shot_count','u16');if(count!==previousShots){shots[e.v('fs_last_kicker')>>1]+=count-previousShots;previousShots=count;}
  }
  settle(e,GAME_OVER,'balanced Watch match');
  for(let t=0;t<2;t++){const score=at(e,'score',t);goals[t]+=score;if(score===5)wins[t]++;}
 }
 console.log({balance:{wins,goals,shots,worst}});
 assert.ok(wins[0]>=2&&wins[1]>=2,'neither team should dominate the seeded sample');
 const blueShare=goals[0]/(goals[0]+goals[1]);
 assert.ok(blueShare>=.35&&blueShare<=.65,'neither side receives a persistent scoring advantage');
 assert.ok(shots[0]>=8&&shots[1]>=8,'both teams must create real shots, not just own goals');
 assert.ok(worst<65664,`balanced match frame budget: ${worst}`);
});


test('support opens a wide diagonal outlet instead of crowding a stationary carrier',()=>{
 const e=humanSpace();setPlayer(e,0,48,160);setPlayer(e,1,52,164);
 set16(e,'fs_ball_x',48*16);set16(e,'fs_ball_y',153*16);
 e.write8(e.symbols.addr('fs_think')+1,0);
 e.idle(48);
 assert.equal(e.v('fs_owner'),0,'support movement leaves human possession alone');
 assert.ok(at(e,'fs_pl_x',1,'i16')-at(e,'fs_pl_x',0,'i16')>48*16,'teammate creates real passing width');
 assert.ok(at(e,'fs_pl_y',1,'i16')<at(e,'fs_pl_y',0,'i16')-16*16,'outlet also advances toward goal');
});

function defensiveShape(mirror=false){
 const e=startGame();
 const id=i=>mirror?i^2:i;
 for(const [i,x,y] of [[0,80,160],[1,124,112],[2,80,110],[3,88,110]]){
  const n=id(i);setPlayer(e,n,mirror?160-x:x,mirror?224-y:y);
  e.write8(e.symbols.addr('fs_think')+n,200);
  for(const axis of ['x','y']){
   const v=at(e,'fs_pl_'+axis,n,'i16');
   e.writeBytes(e.symbols.addr('fs_ai_t'+axis)+n*2,[v&255,v>>8]);
  }
 }
 put(e,'fs_owner',id(0));put(e,'fs_receiver',255);
 set16(e,'fs_ball_x',80*16);set16(e,'fs_ball_y',(mirror?71:153)*16);
 for(const n of ['fs_ball_vx','fs_ball_vy','fs_ball_z','fs_ball_vz'])set16(e,n,0);
 e.write8(e.symbols.addr('fs_presser')+(mirror?0:1),id(2));
 e.write8(e.symbols.addr('fs_think')+id(2),0);e.idle();
 e.write8(e.symbols.addr('fs_think')+id(3),0);e.idle();
 return {e,id};
}

test('one defender presses while the partner covers the other attacker on either end',()=>{
 for(const mirror of [false,true]){
  const {e,id}=defensiveShape(mirror),direction=mirror?-1:1;
  assert.equal(at(e,'fs_role',id(2)),0);
  assert.equal(at(e,'fs_role',id(3)),3);
  const pressY=at(e,'fs_pl_y',id(2),'i16'),coverY=at(e,'fs_pl_y',id(3),'i16');
  e.idle(8);
  assert.ok((at(e,'fs_pl_y',id(2),'i16')-pressY)*direction>0,'presser closes the carrier');
  assert.ok((at(e,'fs_pl_y',id(3),'i16')-coverY)*direction<0,'cover drops goal-side of the off-ball attacker');
  assert.ok(Math.abs(at(e,'fs_pl_x',id(3),'i16')-at(e,'fs_pl_x',id(2),'i16'))>12*16,'defenders separate into different lanes');
 }
});

test('small changes in distance do not make both defenders chase; a clear advantage hands over the press',()=>{
 const {e}=defensiveShape();
 setPlayer(e,2,72,110);setPlayer(e,3,80,110);
 e.write8(e.symbols.addr('fs_think')+3,0);e.idle();
 assert.equal(at(e,'fs_presser',1),2,'eight pixels closer does not abandon cover');
 setPlayer(e,2,72,80);setPlayer(e,3,80,132);
 e.write8(e.symbols.addr('fs_think')+3,0);e.idle(2);
 assert.equal(at(e,'fs_presser',1),3,'clearly closer defender takes over');
 e.write8(e.symbols.addr('fs_think')+2,0);e.idle(2);
 assert.equal(at(e,'fs_role',2),3,'previous presser recovers into cover');
});


function sellCrossover(){
 const e=humanSpace(),rawHold=e.hold;
 e.crossWorst=0;
 e.hold=(buttons,n=1)=>{for(let f=0;f<n;f++){rawHold(buttons);e.crossWorst=Math.max(e.crossWorst,e.lastFrameCycles);}return e;};
 e.idle=(n=1)=>e.hold([],n);
 e.hold('LEFT',10).hold('RIGHT');
 assert.equal(e.v('fs_cut_count'),1,'first actual reversal sells the feint');
 for(let f=0;f<24&&at(e,'fs_vx',0,'i8')<8;f++)e.hold('RIGHT');
 assert.equal(e.v('fs_owner'),0,'ordinary crossover retains a reachable dribble');
 assert.ok(at(e,'fs_vx',0,'i8')>=8,'body really moved into the feint');
 return e;
}
function leaningPresser(e,{far=false,lean=12,sliding=false}={}){
 const x=at(e,'fs_pl_x',0,'i16')/16,y=at(e,'fs_pl_y',0,'i16')/16;
 setPlayer(e,2,far?140:x+16,y);setPlayer(e,3,x-16,y);
 e.write8(e.symbols.addr('fs_presser')+1,2);
 e.write8(e.symbols.addr('fs_vx')+2,lean&255);
 // (There to be wrong-footed: their slides on cooldown, or the presser goes in at once.)
 e.write8(e.symbols.addr('fs_cooldown')+2,200);e.write8(e.symbols.addr('fs_cooldown')+3,200);
 if(sliding)e.write8(e.symbols.addr('fs_tackling')+2,12);
}

test('a real double cut wrong-foots only the nearby presser and opens a recovery window',()=>{
 const e=sellCrossover();leaningPresser(e);e.hold('LEFT');
 assert.equal(e.v('fs_ankle_count','u16'),1);
 assert.equal(e.v('fs_stumble_player'),2);
 assert.ok(e.v('fs_stumble_timer')>=21);
 assert.ok(at(e,'fs_action',2)>10,'stumbling feet cannot steal immediately');
 assert.ok(e.v('fs_cut_cooldown')>=89);
 const x=at(e,'fs_pl_x',2,'i16');e.idle(8);e.shot('futsal-crossover');
 assert.ok(at(e,'fs_pl_x',2,'i16')>=x,'defender skids out of the old direction');
 assert.equal(at(e,'fs_vx',2,'i8'),0,'defender settles instead of tracking the new cut');
 const timer=e.v('fs_stumble_timer');e.tap('START');const paused=e.v('fs_stumble_timer');
 e.idle(15);assert.equal(e.v('fs_stumble_timer'),paused,'pause freezes recovery');
 e.tap('START');e.idle(timer+2);assert.equal(e.v('fs_stumble_timer'),0,'defender recovers');
 assert.equal(e.v('fs_ankle_count','u16'),1,'one crossover has one victim');
 assert.ok(e.crossWorst<65664,`crossover and recovery budget: ${e.crossWorst}`);
});

test('stationary direction spam and a single reversal cannot break ankles',()=>{
 const e=humanSpace();leaningPresser(e);
 for(let f=0;f<16;f++)e.hold(f&1?'LEFT':'RIGHT');
 assert.equal(e.v('fs_ankle_count','u16'),0,'button spam without body movement earns nothing');
 const one=humanSpace();one.hold('LEFT',10);leaningPresser(one,{lean:-12});one.hold('RIGHT');
 assert.equal(one.v('fs_ankle_count','u16'),0,'one cut only arms the feint');
});

test('crossovers cannot stun distant, balanced, or already sliding defenders',()=>{
 for(const setup of [{far:true},{lean:0},{sliding:true}]){
  const e=sellCrossover();leaningPresser(e,setup);e.hold('LEFT');
  assert.equal(e.v('fs_ankle_count','u16'),0,JSON.stringify(setup));
  assert.equal(e.v('fs_stumble_timer'),0);
 }
 const late=sellCrossover();late.hold('RIGHT',32);leaningPresser(late);late.hold('LEFT');
 assert.equal(late.v('fs_ankle_count','u16'),0,'widely separated cuts are not a combo');
});

test('a crossover does not trigger without possession and its cooldown prevents another stun',()=>{
 const loose=sellCrossover();leaningPresser(loose);put(loose,'fs_owner',255);loose.hold('LEFT');
 assert.equal(loose.v('fs_ankle_count','u16'),0);
 const e=sellCrossover();leaningPresser(e);e.hold('LEFT');
 const count=e.v('fs_ankle_count','u16');
 for(let f=0;f<45;f++)e.hold((f%24)<12?'LEFT':'RIGHT');
 assert.equal(e.v('fs_ankle_count','u16'),count,'cannot chain-lock a defender');
});


test('stumbling feet cannot intercept the dribble on the last recovery frame',()=>{
 const e=sellCrossover();leaningPresser(e);e.hold('LEFT');
 while(e.v('fs_stumble_timer')>1){
  set16(e,'fs_sim_ticks',1); // The next controlled-ball interception checks slot 2.
  set16(e,'fs_ball_x',at(e,'fs_pl_x',2,'i16'));
  set16(e,'fs_ball_y',at(e,'fs_pl_y',2,'i16'));
  set16(e,'fs_ball_vx',0);set16(e,'fs_ball_vy',0);put(e,'fs_touch_timer',10);
  e.idle();
  assert.equal(e.v('fs_owner'),0,'defender cannot collect even with ball at their feet');
 }
 assert.equal(e.v('fs_stumble_timer'),1,'checked through the final recovery frame');
});


test('futsal defaults to Casual; menu pace and Watch/Play are independent',()=>{
 const e=bootToTitle();
 // (Held two frames: the title takes one or two a loop after a press, so a one-frame tap can fall between its reads.)
 const press=b=>e.hold(b,2).idle(2);e.tap('DOWN').idle(40);
 assert.equal(e.v('fs_pace'),0);
 assert.equal(e.v('fs_spectator'),1);
 press('SELECT').idle(10);assert.equal(e.v('fs_spectator'),0);
 e.shot('menu-futsal-casual');
 press('RIGHT');assert.equal(e.v('fs_pace'),1);
 press('RIGHT');assert.equal(e.v('fs_pace'),2);
 assert.equal(e.v('fs_spectator'),0,'changing pace keeps the chosen player mode');
 press('RIGHT');assert.equal(e.v('fs_pace'),0,'pace wraps through three settings');
 press('LEFT');assert.equal(e.v('fs_pace'),2);
 press('LEFT');assert.equal(e.v('fs_pace'),1);
 press('SELECT');assert.equal(e.v('fs_pace'),1);
 assert.equal(e.v('fs_spectator'),1);
 settle(e.tap('START'),PLAY,'chosen futsal pace');assert.equal(e.v('fs_pace'),1);
});

test('Casual runs six simulation ticks per eight frames; Normal seven and Expert eight',()=>{
 for(const [pace,expected] of [[0,6],[1,7],[2,8]]){
  const e=startGame(pace),before=e.v('fs_sim_ticks','u16');e.idle(8);
  assert.equal(e.v('fs_sim_ticks','u16')-before,expected,`pace ${pace}`);
 }
});

test('pace changes reading time while preserving seeded movement, passing and ball arcs',()=>{
 const results=[];
 for(const pace of [0,1,2]){
  const e=startGame(pace);let frames=0,active=0;
  while(e.v('fs_sim_ticks','u16')<160&&frames<600){
   // Goal/restart presentation runs at 60Hz at every pace. Count only frames
   // eligible to simulate when comparing the three simulation speed ratios.
   if(!e.v('fs_goal_timer')&&!e.v('fs_frame_timer')&&!e.v('fs_hud_pending')&&!e.v('fs_redraw_only'))active++;
   e.idle();frames++;
  }
  assert.equal(e.v('fs_sim_ticks','u16'),160);
  results.push({frames:active,state:{
   positions:['fs_pl_x','fs_pl_y','fs_vx','fs_vy','fs_action'].map(n=>[0,1,2,3].map(i=>at(e,n,i,n==='fs_pl_x'||n==='fs_pl_y'?'i16':n==='fs_action'?'u8':'i8'))),
   ball:['fs_ball_x','fs_ball_y','fs_ball_z','fs_ball_vx','fs_ball_vy','fs_ball_vz'].map(n=>e.v(n,'i16')),
   owner:e.v('fs_owner'),passes:e.v('fs_pass_count','u16'),shots:e.v('fs_shot_count','u16')
  }});
 }
 assert.deepEqual(results[0].state,results[2].state,'Casual preserves the Expert physical sequence');
 assert.deepEqual(results[1].state,results[2].state,'Normal preserves the Expert physical sequence');
 assert.ok(results[0].frames>results[2].frames*1.3,'Casual gives about a third more real time');
 assert.ok(results[1].frames>results[2].frames*1.1);
});

test('quick shoot and pass taps on a paced-out frame retain their original aim',()=>{
 const shot=humanSpace(0);setPlayer(shot,0,80,40);set16(shot,'fs_ball_y',33*16);put(shot,'fs_pace_phase',3);
 shot.hold('LEFT+A');assert.equal(shot.v('fs_shot_count','u16'),0,'tap lands on a held simulation frame');
 shot.idle();assert.equal(shot.v('fs_shot_count','u16'),1);
 assert.equal(shot.v('fs_target_x','i16'),(66+shot.v('fs_shot_error','i8'))*16,'released directional aim is buffered with A');
 const pass=humanSpace(0);put(pass,'fs_pace_phase',3);
 const x=at(pass,'fs_pl_x',1,'i16');pass.hold('LEFT+B');
 assert.equal(pass.v('fs_pass_count','u16'),0);
 pass.idle();assert.equal(pass.v('fs_pass_count','u16'),1);
 assert.equal(pass.v('fs_target_x','i16'),x-24*16,'released directional aim is buffered with B');
 assert.equal(pass.v('fs_pass_charge'),0,'quick tap cannot stick in a charge');
});

test('paced play buffers a jump, pauses immediately, and clears old taps when changing control',()=>{
 const e=incomingLob(0);put(e,'fs_pace_phase',3);e.hold('A');assert.equal(e.v('fs_aerial'),0);
 e.idle();assert.ok(e.v('fs_aerial')>0,'jump tap survives a held frame');
 const paused=humanSpace(0);put(paused,'fs_pace_phase',3);paused.hold('A').tap('START');
 const ticks=paused.v('fs_sim_ticks','u16');paused.idle(12);
 assert.equal(paused.v('fs_sim_ticks','u16'),ticks);
 paused.tap('START').idle(8);assert.equal(paused.v('fs_shot_count','u16'),0,'paused queued input is cancelled');
 const switched=humanSpace(0);put(switched,'fs_pace_phase',3);switched.hold('A').tap('SELECT');
 assert.equal(switched.v('fs_input_pending'),0,'handoff cannot replay a stale tap');
});


test('slower pace settings finish the same match within the per-frame budget',()=>{
 let reference;
 for(const pace of [2,0,1]){
  const e=startGame(pace,2026);let worst=0;
  for(let f=0;f<24000&&e.v('game_state')===PLAY;f++){
   e.idle();if(e.v('game_state')===PLAY&&!e.v('in_transition'))worst=Math.max(worst,e.lastFrameCycles);
  }
  settle(e,GAME_OVER,'paced Watch match');
  const result=[at(e,'score',0),at(e,'score',1)];
  if(pace===2)reference=result;else assert.deepEqual(result,reference,'pace preserves seeded match decisions');
  assert.ok(worst<65664,`pace ${pace} full-match frame budget: ${worst}`);
 }
});


test('the court is a fixed view: depth at 6/7, every row the same width, matching the art',()=>{
 const e=startGame();
 for(let y=0;y<=224;y++){
  assert.equal(e.read8(e.symbols.addr('fs_projection_y')+y),courtY(y),`row for depth ${y}`);
  assert.equal(e.read8(e.symbols.addr('fs_projection_s')+y),128,'no narrowing with depth');
 }
 for(const y of [0,112,224])for(const x of [10,80,150]){
  put(e,'fs_goal_timer',200);set16(e,'fs_ball_x',x*16);set16(e,'fs_ball_y',y*16);set16(e,'fs_ball_z',0);e.idle();
  assert.equal(e.read8(e.symbols.addr('shadow_OAM')+e.v('fs_ball_oam')*4+1),x+4,`x ${x} at depth ${y}: as it is`);
 }
});

test('the camera follows the ball the length of the court, easing, and shows both goals',()=>{
 const e=startGame();put(e,'fs_goal_timer',250);
 const settleOn=(y)=>{set16(e,'fs_ball_y',y*16);set16(e,'fs_ball_z',0);e.idle(30);return e.v('fs_cam_y');};
 assert.equal(settleOn(0),0,'top goal: the top of the map');
 const bottom=settleOn(224);
 assert.ok(bottom>=100&&bottom<=112,`bottom goal: scrolled to ${bottom}`);
 assert.ok(courtY(224)-bottom<136,'the bottom goal line is on screen above the score row');
 set16(e,'fs_ball_y',0);e.idle(1);
 const step=e.v('fs_cam_y');
 assert.ok(step<bottom&&step>0,'eases rather than jumps');
 e.shot('futsal-fixed-view');
});


test('shooting accuracy tightens near goal and full-court attempts target well wide',()=>{
 const e=humanSpace(),errors=[];
 for(const range of [24,80,128,192]){
  let total=0;
  for(let n=0;n<24;n++){
   put(e,'fs_owner',0);put(e,'fs_frame_timer',0);put(e,'fs_goal_timer',0);
   setPlayer(e,0,80,range+5);set16(e,'fs_ball_x',80*16);set16(e,'fs_ball_y',range*16);  // (the ball at the feet, 5 ahead)
   for(const i of [2,3]){setPlayer(e,i,20+i*40,210);e.write8(e.symbols.addr('fs_cooldown')+i,255);}  // the reds out of it (a save can leave them the ball)
   for(const field of ['fs_ball_vx','fs_ball_vy','fs_ball_z','fs_ball_vz'])set16(e,field,0);
   e.hold('A',FULL).idle(1);assert.equal(e.v('fs_shot_range'),range);  // full: no spray
   const error=e.v('fs_shot_error','i8');total+=Math.abs(error);
   const tx=e.v('fs_target_x','i16')/16;
   if(range===24)assert.ok(Math.abs(error)<=3,'close finish stays precise (futsal has no keepers: aim is what stops it)');
   if(range===80)assert.ok(Math.abs(error)<=7);
   if(range===128)assert.ok(Math.abs(error)<=22);
   if(range===192)assert.ok(tx<=32||tx>=128,'full-court attempt cannot aim inside the goal');
  }
  errors.push(total);
 }
 assert.ok(errors[2]>errors[0]*3,'distance materially increases dispersion');
});

function goalCrossing(end,{x=80,z=0,vx=0}={}){
 const e=startGame();put(e,'fs_owner',255);put(e,'fs_pickup_lock',20);
 set16(e,'fs_ball_x',x*16);set16(e,'fs_ball_y',end?224*16-16:16);
 set16(e,'fs_ball_z',z*16);set16(e,'fs_ball_vz',0);
 set16(e,'fs_ball_vx',vx);set16(e,'fs_ball_vy',end?128:-128);
 e.idle();return e;
}

test('posts and crossbars rebound the ball, dislodge either goal, and reset without a score',()=>{
 for(const end of [0,1])for(const [kind,setup] of [['post',{x:60,z:4}],['post',{x:100,z:4}],['bar',{x:80,z:14}]]){
  const e=goalCrossing(end,setup);
  assert.equal(e.v('fs_frame_timer'),60,`${end} ${kind}`);
  assert.equal(at(e,'score',end),0,'frame contact is never a goal');
  assert.equal(e.v(kind==='post'?'fs_post_hits':'fs_bar_hits','u16'),1);
  assert.ok(e.v('fs_ball_vy','i16')*(end?-1:1)>0,'rebound returns toward the field');
  e.idle(38);
  checkGoalPatch(e,end,goalPose(at(e,'fs_goal_dx',end,'i8'),at(e,'fs_goal_dy',end,'i8')));
  assert.ok(Math.abs(at(e,kind==='post'?'fs_goal_dx':'fs_goal_dy',end,'i8'))>=4,'hit goal really moves');
  assert.equal(at(e,'fs_goal_dx',end^1,'i8'),0,'opposite goal stays anchored');
  e.shot(`futsal-goal-${end}-${kind}`);
  const timer=e.v('fs_frame_timer');e.tap('START').idle(8);
  assert.equal(e.v('fs_frame_timer'),timer,'pause freezes the stoppage');e.tap('START');
  e.until(e=>e.v('fs_frame_timer')===0,90,'reset after frame contact');
  e.idle(4);  // the restart, the row, then the goal's reset drawn: a frame each
  assert.equal(at(e,'fs_goal_dx',end,'i8'),0);assert.equal(at(e,'fs_goal_dy',end,'i8'),0);
  assert.equal(e.v('fs_owner'),(end^1)*2,'defending side restarts play');
  checkGoalPatch(e,end,0);
  assert.equal(at(e,'score',end),0);
 }
});

test('clean finishes, high misses and swept diagonal post contacts use the same geometry at both ends',()=>{
 for(const end of [0,1]){
  const clean=goalCrossing(end,{x:80,z:4});assert.equal(at(clean,'score',end),1);
  assert.equal(clean.v('fs_frame_timer'),0);
  const high=goalCrossing(end,{x:80,z:22});assert.equal(at(high,'score',end),0);
  assert.equal(high.v('fs_frame_timer'),0,'above the bar is a miss, not a frame hit');
  const wide=goalCrossing(end,{x:48,z:4});assert.equal(at(wide,'score',end),0);
  assert.equal(wide.v('fs_frame_timer'),0);
  const diagonal=goalCrossing(end,{x:59,z:4,vx:112});
  assert.equal(diagonal.v('fs_post_hits','u16'),1,'fast shot is tested at crossing, not its overshoot endpoint');
 }
});

function checkGoalPatch(e,end,pose=0){
 const v=e.snapshot().vram,cells=PATCH_W*PATCH_H,base=(end*16+pose)*cells;
 for(let local=0;local<cells;local++){
  const cell=(PATCH_Y[end]+Math.floor(local/PATCH_W))*32+6+local%PATCH_W;
  const tile=v[0x1800+cell],attr=v[0x3800+cell];
  assert.equal(attr,GOAL_BG.attrs[base+local]);
  if((attr&8)&&(attr&7)>=4&&(attr&7)<=6){
   assert.ok(tile<96,'goal BG tile is outside stadium and OBJ character memory');
   const ink=(end*16+pose)*GOAL_TILES+GOAL_BG.map[base+local]-end*GOAL_TILES;
   assert.deepEqual(Buffer.from(v.subarray(0x3000+tile*16,0x3010+tile*16)),Buffer.from(asciiTile(GOAL_BG.tiles[ink])),`goal ${end}, pose ${pose}, cell ${local}`);
  }else assert.equal(tile,GOAL_BG.map[base+local]);
 }
}
function backgroundPixel(e,x,y){
 const v=e.snapshot().vram,cell=(y>>3)*32+(x>>3),tile=v[0x1800+cell],attr=v[0x3800+cell];
 const offset=(attr&8?0x2000:0)+0x1000+(tile<128?tile:tile-256)*16+(y&7)*2;
 return ((v[offset]>>(7-(x&7)))&1)|(((v[offset+1]>>(7-(x&7)))&1)<<1);
}

test('both movable goals are centred on the court in BG tiles and use no OBJ slots',()=>{
 const e=startGame(),expected=Buffer.from(FUTSAL_GOAL.slice(4).flatMap(t=>asciiTile(t)));
 assert.deepEqual(Buffer.from(e.snapshot().vram.subarray(254*16,256*16)),expected,'compact shadow art stays resident');
 put(e,'fs_goal_timer',100);e.idle(3);
 for(const end of [0,1]){
  checkGoalPatch(e,end);
  const baseline=e.read8(e.symbols.addr('fs_projection_y')+(end?224:0));
  assert.equal(backgroundPixel(e,80,baseline-14),3,'crossbar stays centred at collision height');
  assert.equal(backgroundPixel(e,60,baseline-1),1,'bottom rail stays inside the baseline');
 }
 for(let i=30;i<40;i++)assert.equal(e.read8(0xfe00+i*4),0,'goal OBJ slot is free');
 const uploads=e.v('fs_goal_uploads','u16');
 for(const y of [0,112,224]){set16(e,'fs_ball_y',y*16);e.idle(3);}
 assert.equal(e.v('fs_goal_uploads','u16'),uploads,'scrolling moves the BG without per-frame tile uploads');
 e.shot('futsal-object-goals');
});

test('the complete goal remains visible when a crowded goalmouth exceeds ten sprites per scanline',()=>{
 const e=startGame();put(e,'fs_goal_timer',200);set16(e,'fs_ball_x',80*16);set16(e,'fs_ball_y',224*16);set16(e,'fs_ball_z',0);
 for(let i=0;i<4;i++)setPlayer(e,i,128+i*4,112);
 for(const n of ['fs_action','fs_tackling','fs_aerial','fs_moving','fs_side'])e.writeBytes(e.symbols.addr(n),[0,0,0,0]);
 e.idle(30);const before=Uint8Array.from(e.frameBuffer()),top=e.read8(e.symbols.addr('fs_projection_y')+224)-GOAL_H-e.v('fs_cam_y');
 for(let i=0;i<4;i++)setPlayer(e,i,128+i*4,216);
 e.idle(3);const after=e.frameBuffer(),o=e.snapshot().oam;
 let peak=0;
 for(let y=top;y<top+GOAL_H;y++){
  let count=0;for(let i=0;i<40;i++)if(y>=o[i*4]-16&&y<o[i*4])count++;
  peak=Math.max(peak,count);
  for(let x=60;x<100;x++)if(x<76||x>=84){
   const at=(y*160+x)*3;
   assert.deepEqual([...after.subarray(at,at+3)],[...before.subarray(at,at+3)],`goal remains intact at ${x},${y}`);
  }
 }
 assert.ok(peak>10,`fixture must reproduce OBJ pressure: ${peak}`);
 checkGoalPatch(e,1);e.shot('goal-scanline-overflow-after');
});

test('an unreceived delivery loses pace at its landing point and cannot roll into a distant goal',()=>{
 const e=humanSpace();put(e,'fs_owner',255);put(e,'fs_receiver',1);put(e,'fs_is_shot',0);
 put(e,'fs_flight_left',1);set16(e,'fs_ball_x',80*16);set16(e,'fs_ball_y',20*16);
 set16(e,'fs_ball_z',1);set16(e,'fs_ball_vz',-1);set16(e,'fs_ball_vx',0);set16(e,'fs_ball_vy',-64);
 for(let i=0;i<4;i++){setPlayer(e,i,20+i*32,150);e.write8(e.symbols.addr('fs_think')+i,200);}
 e.idle(30);
 assert.equal(at(e,'score',0),0,'overhit pass stops short of the goal');
 assert.ok(e.v('fs_ball_y','i16')>8*16);
 assert.equal(e.v('fs_ball_vy','i16'),0,'landing and rolling friction stop the delivery');
});
