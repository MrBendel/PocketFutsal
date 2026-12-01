import {test} from 'node:test';
import fs from 'node:fs';
import {assert,startGame,set16,at} from './helpers.mjs';
import {encodePng} from '../harness/node.mjs';
import {CHARACTERS,character,fullTiles,sideTiles,sideAtlas,miniReactionTiles,KNOCKDOWN_BASES} from '../tools/player-art.mjs';
import {ANIMATION_ROWS,playerAnimations} from '../tools/player-animation-library.mjs';
import {reactionFrames,reactionHeads,REACTION_TILES} from '../tools/reaction-art.mjs';

test('each roster character has distinct native win and lose cycles with their original head',()=>{
 assert.equal(REACTION_TILES.length,192,'four characters, two outcomes, three eight-tile frames');
 for(const id of CHARACTERS){
  const r=reactionFrames(id),head=character(id).basic[0];
  for(const outcome of ['win','lose']){
   assert.equal(r[outcome].length,3);assert.equal(new Set(r[outcome].map(p=>p.join(''))).size,3);
   for(const pose of r[outcome]){assert.equal(pose.length,24);for(const row of pose){assert.equal(row.length,16);assert.match(row,/^[.123]+$/);}}
  }
  for(const pose of r.win)for(let y=0;y<13;y++)for(let x=0;x<16;x++)if(head[y][x]!=='.')assert.equal(pose[y][x],head[y][x],'winning face stays intact');
  const heads=reactionHeads(id),count=rows=>[1,2,3].map(c=>[...rows.join('')].filter(v=>v===String(c)).length);
  assert.equal(new Set(heads.map(p=>p.join(''))).size,3,'front and two tilted three-quarter views');
  for(let f=0;f<3;f++){
   const original=character(id).basic[f?3:0].slice(0,13);
   assert.deepEqual(count(heads[f]),count(original),'tilt retains every approved head pixel');
   for(let y=0;y<16;y++)for(let x=0;x<16;x++)if(heads[f][y][x]!=='.')assert.equal(r.lose[f][y][x],heads[f][y][x]);
   assert.deepEqual(r.lose[f].slice(16),r.lose[0].slice(16),'crouched body stays still while the head turns');
  }
 }
});

test('side cycles preserve each approved profile head and fit the sprite budget',()=>{
 assert.equal(sideAtlas().length,28,'packed roster fits outside the court tile range');
 for(const id of CHARACTERS){
  const c=character(id);
  assert.equal(fullTiles(id).length,248);
  assert.equal(sideTiles(id).length,24);
  assert.equal(new Set(c.side.map(p=>p.join(''))).size,3,'three distinct poses');
  for(const pose of c.side){
   assert.equal(pose.length,24);
   for(const row of pose){assert.equal(row.length,16);assert.match(row,/^[.123]+$/);}
   assert.deepEqual(pose.slice(0,13),c.basic[3].slice(0,13),'head pixels remain intact');
   assert.deepEqual(pose.slice(0,16),c.side[0].slice(0,16),'upper tiles are shared across the cycle');
   assert.deepEqual(pose.slice(16),character('spiky').side[c.side.indexOf(pose)].slice(16),'lower tiles are shared across characters');
   assert.deepEqual(pose.slice(16),character('spiky').basic[c.side.indexOf(pose)].slice(16),'turned frames keep the approved running gait');
   assert.ok(pose[12].includes('1')&&pose[13].includes('1'),'jaw and neck connect');
  }
 }
});
function sequence(move,timer,name){
 const e=startGame().idle(60);
 const put=(n,v)=>e.write8(e.symbols.addr(n),v);
 put('phase',2);put('cpu_idle',1);put('pl_move',move);put('pl_move_timer',timer);
 set16(e,'ball_x',20*16);set16(e,'ball_y',20*16);set16(e,'ball_z',40*16);
 set16(e,'ball_vx',0);set16(e,'ball_vy',0);set16(e,'ball_vz',0);
 const tiles=new Set(),shots=[];
 for(let i=0;i<timer;i++){
  e.idle();const tile=e.read8(0xfe06)&248;tiles.add(tile+':'+at(e,'slide_shown',0));  // (the slide's frames stream into the same tiles: slide_shown tells them apart)
  if(i===1||i===Math.floor(timer/3)||i===timer-7||i===timer-3)shots.push(e.frameBuffer().slice());
 }
 assert.ok(tiles.size>=4,`${name} should show launch, action, landing and recovery`);
 assert.equal(at(e,'pl_move_timer',0),0,'visual sequence preserves move duration');
 const w=160*shots.length,rgb=new Uint8Array(w*144*3);
 for(let f=0;f<shots.length;f++)for(let y=0;y<144;y++)rgb.set(shots[f].subarray(y*480,(y+1)*480),(y*w+f*160)*3);
 fs.mkdirSync('build/test-output',{recursive:true});fs.writeFileSync(`build/test-output/${name}-sequence.png`,encodePng(rgb,{width:w,height:144,scale:2}));
}
test('bicycle has readable launch, airborne and recovery frames',()=>sequence(4,24,'bicycle'));
test('all four authored bicycle strikes are fully inverted in both views and stay within six sprites',()=>{
 const data=JSON.parse(fs.readFileSync(new URL('../artwork/players/bicycle/v2/native-24.json',import.meta.url)));
 assert.deepEqual(data.characters.map(c=>c.id),CHARACTERS);
 for(const c of data.characters)for(const view of ['front','back']){
  const frames=c[view],library=playerAnimations(c.id).animations.find(a=>a.name==='bicycle-'+view);
  assert.deepEqual(library.frames.map(f=>f.rows),frames.map(f=>f.rows),'canonical sheets use the new study');
  assert.equal(new Set(frames.map(f=>f.rows.join(''))).size,3);
  for(const f of frames){assert.equal(f.rows.length,24);f.rows.forEach(r=>assert.match(r,/^[.123]{24}$/));assert.ok(f.spriteColumns8x16.length<=6);}
  const p=frames[1].rows;
  const count=(x0,x1,y0,y1,k)=>p.slice(y0,y1).reduce((n,r)=>n+[...r.slice(x0,x1)].filter(v=>v===k).length,0);
  assert.ok(count(0,24,0,8,'1')>=3,'exposed kicking leg is above the torso');
  assert.ok(count(6,18,8,16,'2')>=5,'jersey torso lies below the raised leg');
  assert.ok(count(6,18,18,24,'3')>=10,'head/hair is at the bottom of the inversion');
  if(view==='front')assert.ok(count(6,18,16,24,'1')>=6,'upside-down face stays visible below the jersey');
 }
});

test('front and back inverted bicycles stream all three poses and retain their timing and frame budget',()=>{
 const e=startGame().idle(60),put=(n,v)=>e.write8(e.symbols.addr(n),v);
 put('phase',2);put('cpu_idle',1);set16(e,'pl_y',150*16);
 e.writeBytes(e.symbols.addr('pl_y')+2,[(90*16)&255,(90*16)>>8]);
 set16(e,'ball_x',20*16);set16(e,'ball_y',120*16);set16(e,'ball_z',40*16);
 set16(e,'ball_vx',0);set16(e,'ball_vy',0);set16(e,'ball_vz',0);
 for(let i=0;i<2;i++){e.write8(e.symbols.addr('pl_move')+i,4);e.write8(e.symbols.addr('pl_move_timer')+i,24);}
 const seen=[new Set(),new Set()],shots=[];let worst=0;
 for(let f=0;f<24;f++){
  e.idle();worst=Math.max(worst,e.lastFrameCycles);
  for(let i=0;i<2;i++)if(at(e,'pl_move_timer',i)>4)seen[i].add(at(e,'slide_shown',i));
  if([1,8,16,22].includes(f))shots.push(e.frameBuffer().slice());
 }
 assert.deepEqual([...seen[0]],[10,11,12]);assert.deepEqual([...seen[1]],[7,8,9]);
 for(let i=0;i<2;i++)assert.equal(at(e,'pl_move_timer',i),0,'24-tick bicycle duration');
 assert.ok(worst<65664,`simultaneous bicycle kicks fit frame budget: ${worst}`);
 const w=160*shots.length,rgb=new Uint8Array(w*144*3);
 for(let f=0;f<shots.length;f++)for(let y=0;y<144;y++)rgb.set(shots[f].subarray(y*480,(y+1)*480),(y*w+f*160)*3);
 fs.mkdirSync('build/test-output',{recursive:true});fs.writeFileSync('build/test-output/inverted-bicycle-sequence.png',encodePng(rgb,{width:w,height:144,scale:2}));
});

test('slide has crouch, extension and get-up frames',()=>sequence(5,64,'slide'));

test('header shows authored takeoff, contact, land and ready in both views without moving its shadow',()=>{
 const e=startGame().idle(60),put=(n,v)=>e.write8(e.symbols.addr(n),v);
 put('phase',2);put('cpu_idle',1);
 set16(e,'pl_y',150*16);e.writeBytes(e.symbols.addr('pl_y')+2,[(90*16)&255,(90*16)>>8]);
 set16(e,'ball_x',20*16);set16(e,'ball_y',120*16);set16(e,'ball_z',40*16);
 set16(e,'ball_vx',0);set16(e,'ball_vy',0);set16(e,'ball_vz',0);
 for(let i=0;i<2;i++){
  e.write8(e.symbols.addr('pl_move')+i,3);e.write8(e.symbols.addr('pl_move_timer')+i,18);
  e.write8(e.symbols.addr('pl_face')+i,0);
 }
 const seen=[new Set(),new Set()],shadows=[],anchors=[],shots=[];
 for(let frame=0;frame<18;frame++){
  e.idle();const base=e.symbols.addr('shadow_OAM');
  for(let i=0;i<2;i++){
   const timer=at(e,'pl_move_timer',i),n=at(e,'pl_oam',i),tile=e.read8(base+n*4+2);
   if(timer){const expected=timer>15?56+i*80:timer>9?48+i*80:timer>4?184+i*8:24+i*80;assert.equal(tile,expected,'correct resident pose at this timer');seen[i].add(tile);}
   const shadowY=e.read8(base+(15+i*2)*4),worldY=shadowY+e.v('cam_y','i16'),anchor=e.read8(base+n*4)-shadowY;
   if(frame===0){shadows[i]=worldY;anchors[i]=anchor;}
   else{assert.equal(worldY,shadows[i],'ground shadow stays fixed as camera scrolls');assert.equal(anchor,anchors[i],'airtime does not add an external body lift');}
  }
  if([0,4,10,15].includes(frame))shots.push(e.frameBuffer().slice());
 }
 assert.deepEqual([...seen[0]],[56,48,184,24]);assert.deepEqual([...seen[1]],[136,128,192,104]);
 assert.equal(at(e,'pl_move_timer',0),0);assert.equal(at(e,'pl_move_timer',1),0);
 const w=160*shots.length,rgb=new Uint8Array(w*144*3);
 for(let f=0;f<shots.length;f++)for(let y=0;y<144;y++)rgb.set(shots[f].subarray(y*480,(y+1)*480),(y*w+f*160)*3);
 fs.mkdirSync('build/test-output',{recursive:true});fs.writeFileSync('build/test-output/header-sequence.png',encodePng(rgb,{width:w,height:144,scale:2}));
});

test('knockdown slips, falls and stays fully down without a get-up frame',()=>{
 const e=startGame().idle(60),put=(n,v)=>e.write8(e.symbols.addr(n),v);
 put('phase',2);put('cpu_idle',1);
 set16(e,'ball_x',20*16);set16(e,'ball_y',120*16);set16(e,'ball_z',40*16);
 set16(e,'ball_vx',0);set16(e,'ball_vy',0);set16(e,'ball_vz',0);
 for(let i=0;i<2;i++){
  const y=(i?80:180)*16;
  e.writeBytes(e.symbols.addr('pl_y')+i*2,[y&255,y>>8]);
  e.write8(e.symbols.addr('pl_move')+i,6);
  e.write8(e.symbols.addr('pl_move_timer')+i,40);
  e.write8(e.symbols.addr('pl_face')+i,i);
 }
 const seen=[new Set(),new Set()],shots=[];
 let worst=0;
 for(let f=0;f<40;f++){
  e.idle();worst=Math.max(worst,e.lastFrameCycles);
  for(let i=0;i<2;i++)if(at(e,'pl_move_timer',i)){
   const shown=at(e,'knockdown_shown',i);seen[i].add(shown);
   const n=at(e,'pl_oam',i);
   const props=e.read8(e.symbols.addr('shadow_OAM')+n*4+3);
   assert.equal(props&8,0,'the fall streamed like a slide (VRAM bank 0), each side its own');
   assert.equal(props&32,i?32:0,'both facing directions render');
  }
  if(f===2||f===11||f===32)shots.push(e.frameBuffer().slice());
 }
 for(let i=0;i<2;i++){
  assert.deepEqual([...seen[i]],[0,1,2],'slip, fall, fully down');
  assert.equal(at(e,'pl_move_timer',i),0,'same 40-tick knockdown');
 }
 assert.ok(worst<65664,`simultaneous knockdowns fit the frame budget: ${worst}`);
 const w=160*shots.length,rgb=new Uint8Array(w*144*3);
 for(let f=0;f<shots.length;f++)for(let y=0;y<144;y++)rgb.set(shots[f].subarray(y*480,(y+1)*480),(y*w+f*160)*3);
 fs.mkdirSync('build/test-output',{recursive:true});
 fs.writeFileSync('build/test-output/knockdown-sequence.png',encodePng(rgb,{width:w,height:144,scale:2}));
});

test('complete sheets cover every character without retired rotated poses or missing keeper rows',()=>{
 const blank=t=>t.every(r=>/^\.+$/.test(r));
 for(const id of CHARACTERS){
  const c=character(id),a=playerAnimations(id),tiles=fullTiles(id);
  assert.equal(a.animations.length,ANIMATION_ROWS.length);
  for(const name of ANIMATION_ROWS){
   const section=a.animations.find(s=>s.name===name);
   assert.ok(section&&section.frames.length,`${id}: ${name}`);
   for(const f of section.frames){
    assert.ok(f.rows.join('').match(/[123]/),`${id}: ${name}/${f.name} is not blank`);
    for(const row of f.rows)assert.match(row,/^[.0123]+$/);
   }
  }
  assert.equal(a.animations.find(s=>s.name==='dive-low-right').frames.length,8);
  assert.equal(a.animations.find(s=>s.name==='dive-high-right').frames.length,8);
  const fall=a.animations.find(s=>s.name==='knockdown-right');
  assert.deepEqual(fall.frames.map(f=>f.name),['slip','fall','fully-down']);
  assert.deepEqual(fall.frameTicks,[8,8,24]);
  const height=p=>p.filter(r=>/[123]/.test(r)).length;
  assert.ok(height(fall.frames[2].rows)<height(fall.frames[0].rows),'last frame lies low instead of rising');
  assert.equal(tiles.length,248,'no extra resident VRAM');
  assert.ok(tiles.slice(216,224).every(blank),'retired lying pose remains cleared');
  const header=JSON.parse(fs.readFileSync(new URL('../artwork/players/header/roster-v1/native.json',import.meta.url))).characters[id];
  for(const [v,view]of ['front','back'].entries())for(const [slot,name]of [[6,'contact'],[7,'takeoff']]){
   const rows=header.frames.find(f=>f.view===view&&f.name===name).rows;
   assert.deepEqual(c.views[v][slot],rows,'resident slots use authored header poses');
   const last=rows.findLastIndex(r=>/[123]/.test(r));
   assert.equal(last,name==='contact'?20:22,'airtime comes from canvas pixels');
   assert.notDeepEqual(rows,c.basic[v?4:0],'header is not a shifted idle');
  }
  for(let phase=0;phase<3;phase++){
   const actual=Array.from({length:24},()=>Array(24).fill('.'));
   for(let cy=0;cy<2;cy++)for(let cx=0;cx<3;cx++)for(let y=0;y<(cy?8:16);y++)for(let x=0;x<8;x++)
    actual[cy*16+y][cx*8+x]=tiles[KNOCKDOWN_BASES[phase]+(cy*3+cx)*2+(y>>3)][y&7][x];
   assert.deepEqual(actual.map(r=>r.join('')),fall.frames[phase].rows,'runtime cells match canonical fall pixels');
  }
  const mini=miniReactionTiles(id);
  assert.equal(mini.length,32);assert.ok(mini.some(t=>!blank(t)),'mini game reactions remain authored and visible');
 }
});
test('futnet ball changes depth between the two players',()=>{
 const e=startGame();
 const put=(name,v)=>e.write8(e.symbols.addr(name),v);
 put('goal_timer',100);put('cpu_idle',1);put('phase',2);
 set16(e,'pl_y',190*16);e.writeBytes(e.symbols.addr('pl_y')+2,[(50*16)&255,(50*16)>>8]);
 set16(e,'ball_x',20*16);set16(e,'ball_vx',0);set16(e,'ball_vy',0);
 for(const [y,expected]of[[210,0],[120,4],[20,8]]){
  set16(e,'ball_y',y*16);e.idle(3);
  assert.equal(e.v('ball_oam'),expected);
 }
});

test('futnet horizontal movement selects side art in both directions',()=>{
 const e=startGame().idle(60),put=(n,v)=>e.write8(e.symbols.addr(n),v);
 put('phase',2);put('cpu_idle',1);
 set16(e,'ball_x',20*16);set16(e,'ball_y',20*16);set16(e,'ball_z',40*16);
 set16(e,'ball_vx',0);set16(e,'ball_vy',0);set16(e,'ball_vz',0);
 e.hold('RIGHT',10).tap('START').idle(3);
 let n=e.v('ball_oam')?0:1;
 assert.equal(e.v('pl_side'),1);
 assert.ok(e.read8(0xfe02+n*4)>=224&&e.read8(0xfe02+n*4)<248);
 assert.equal(e.read8(0xfe03+n*4)&32,0);
 e.shot('futnet-side-right');
 e.tap('START').hold('LEFT',25).tap('START').idle(3);
 n=e.v('ball_oam')?0:1;
 assert.equal(e.v('pl_side'),1);
 assert.ok(e.read8(0xfe02+n*4)>=224&&e.read8(0xfe02+n*4)<248);
 assert.equal(e.read8(0xfe03+n*4)&32,32);
});
