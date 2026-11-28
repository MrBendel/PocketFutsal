// Reproducible human-input scenarios; optional ROM path compares older builds.
import {assert,boot,settle,at,set16} from '../tests/helpers.mjs';
const rom=process.argv[2],results=[];
const put=(e,n,v,i=0)=>e.write8(e.symbols.addr(n)+i,v);
function player(e,i,x,y){
 for(const [n,v]of [['fs_pl_x',x*16],['fs_pl_y',y*16]])e.writeBytes(e.symbols.addr(n)+i*2,[v&255,v>>8]);
 for(const n of ['fs_vx','fs_vy','fs_think'])put(e,n,0,i);
}
for(const pace of [0,1,2])for(const seed of [4242,2026,1234,9001])for(const input of ['stand','run','cut','pass','charge']){
 const e=settle(boot(rom?{rom}:{}),0);e.tap('DOWN').idle(40);put(e,'fs_pace',pace);
 e.writeBytes(e.symbols.addr('test_seed'),[seed&255,seed>>8]);settle(e.tap('START'),3);
 for(const [n,v]of [['fs_spectator',0],['fs_kickoff_wait',0],['fs_kick_grace',0],['fs_owner',0],['fs_ctrl',0],['fs_held_ticks',0]])put(e,n,v);
 player(e,0,80,170);player(e,1,125,120);player(e,2,80,140);player(e,3,125,40);
 set16(e,'fs_ball_x',80*16);set16(e,'fs_ball_y',165*16);
 for(const n of ['fs_ball_z','fs_ball_vz','fs_ball_vx','fs_ball_vy'])set16(e,n,0);
 let lose=-1,worst=0,blue=0,red=0;
 for(let f=0;f<300&&e.v('game_state')===3;f++){
  let buttons='';if(input==='run')buttons='UP';
  if(input==='cut')buttons='UP+'+(Math.floor(f/12)%2?'RIGHT':'LEFT');
  if(input==='pass'&&f===12)buttons='B';
  if(input==='charge'&&f<32)buttons='A';
  buttons?e.hold(buttons):e.idle();
  if(lose<0&&e.v('fs_tackle_count','u16'))lose=f+1;
  if(!e.v('in_transition'))worst=Math.max(worst,e.lastFrameCycles);
  blue=Math.max(blue,at(e,'score',0));red=Math.max(red,at(e,'score',1));
 }
 results.push({pace,seed,input,firstTackleFrame:lose,passes:e.v('fs_pass_count','u16'),completed:e.v('fs_completed_passes','u16'),shots:e.v('fs_shot_count','u16'),blue,red,worst});
}
for(const pace of [0,1,2])for(const input of ['stand','run','cut','pass','charge']){
 const rows=results.filter(r=>r.pace===pace&&r.input===input),tackles=rows.filter(r=>r.firstTackleFrame>=0);
 console.log(JSON.stringify({pace,input,firstTackleFrames:rows.map(r=>r.firstTackleFrame),averageFirstTackle:tackles.length?Math.round(tackles.reduce((s,r)=>s+r.firstTackleFrame,0)/tackles.length):null,completed:rows.reduce((s,r)=>s+r.completed,0),redGoals:rows.reduce((s,r)=>s+r.red,0),worst:Math.max(...rows.map(r=>r.worst))}));
}
assert.ok(results.every(r=>r.worst<65664),'human scenarios must fit the active-frame budget');
