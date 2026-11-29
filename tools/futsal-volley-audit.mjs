// Controlled one-guard comparison. Optional ROM path measures the older build.
import {assert,boot,settle,at,set16} from '../tests/helpers.mjs';
const rom=process.argv[2],games=[];
const put=(e,n,v,i=0)=>e.write8(e.symbols.addr(n)+i,v);
function player(e,i,x,y){
 for(const[n,v]of[['fs_pl_x',x*16],['fs_pl_y',y*16],['fs_ai_tx',x*16],['fs_ai_ty',y*16]])e.writeBytes(e.symbols.addr(n)+i*2,[v&255,v>>8]);
 put(e,'fs_vx',0,i);put(e,'fs_vy',0,i);put(e,'fs_think',200,i);
}
for(const pace of [0,1,2])for(const seed of [4242,2026,1234,9001])for(const attack of ['solo','pass-volley']){
 const e=settle(boot(rom?{rom}:{}),0);e.tap('DOWN').idle(40);put(e,'fs_pace',pace);
 e.writeBytes(e.symbols.addr('test_seed'),[seed&255,seed>>8]);settle(e.tap('START'),3);
 for(const[n,v]of[['fs_spectator',0],['fs_kickoff_wait',0],['fs_kick_grace',0],['fs_owner',0],['fs_ctrl',0],['fs_held_ticks',0]])put(e,n,v);
 player(e,0,48,70);player(e,1,112,40);player(e,2,56,43);player(e,3,145,210);
 put(e,'fs_think',0,2);put(e,'fs_cooldown',200,3);put(e,'fs_presser',2,1);
 set16(e,'fs_ball_x',48*16);set16(e,'fs_ball_y',65*16);
 for(const n of ['fs_ball_z','fs_ball_vz','fs_ball_vx','fs_ball_vy'])set16(e,n,0);
 e.tap(attack==='solo'?'A':'B');let worst=0;
 for(let f=0;f<160&&!at(e,'score',0)&&!at(e,'score',1);f++){
  if(attack==='pass-volley'&&!e.v('fs_shot_count','u16'))e.hold('A');else e.idle();
  if(!e.v('in_transition'))worst=Math.max(worst,e.lastFrameCycles);
 }
 const row={pace,seed,attack,goals:at(e,'score',0),completed:e.v('fs_completed_passes','u16'),shots:e.v('fs_shot_count','u16'),blocks:e.v('fs_blocks','u16'),volleys:e.symbols.get('fs_volley_count')?e.v('fs_volley_count','u16'):0,worst};
 games.push(row);console.log(JSON.stringify(row));
}
const totals=['solo','pass-volley'].map(attack=>{
 const rows=games.filter(g=>g.attack===attack);return {attack,cases:rows.length,goals:rows.reduce((n,r)=>n+r.goals,0),volleys:rows.reduce((n,r)=>n+r.volleys,0),completed:rows.reduce((n,r)=>n+r.completed,0),worst:Math.max(...rows.map(r=>r.worst))};
});
console.log(JSON.stringify({totals}));assert.ok(games.every(g=>g.worst<65664),'prototype stays within the active-frame budget');
