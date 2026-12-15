import {test} from 'node:test';
import fs from 'node:fs';
import {assert,boot,bootToTitle,settle,TITLE,SELECT,TRAINING,WORLD,OPTIONS,EXHIBITION,FRAME_LIMIT} from './helpers.mjs';

const rotate=(e,direction)=>e.tap(direction).until(x=>!x.v('title_motion'),45,'carousel settled').idle(1);
const oam=(e,k)=>Array.from({length:4},(_,i)=>e.read8(0xfe00+k*4+i));

test('illustrated carousel wraps, hides its label in motion, and launches the arriving mode',()=>{
 const e=bootToTitle();
 assert.equal(e.v('title_selection'),1,'Exhibition is the initial quick-play selection');
 e.tap('LEFT');assert.ok(e.v('title_motion'));
 assert.equal(oam(e,0)[0],0,'bubble hidden while rotating');
 e.until(x=>!x.v('title_motion'),45).idle(1);
 assert.equal(e.v('title_selection'),0);
 rotate(e,'LEFT');assert.equal(e.v('title_selection'),3,'wrap left to Options');
 rotate(e,'RIGHT');assert.equal(e.v('title_selection'),0,'wrap right to Story');
 rotate(e,'RIGHT');assert.equal(e.v('title_selection'),1);
 e.tap('RIGHT').tap('A'); // accepting a press during rotation avoids lost input
 settle(e,TRAINING,'queued launch of Mini Games');
 settle(e.tap('B'),TITLE,'return from Mini Games');
 assert.equal(e.v('title_selection'),2,'return keeps the focused mode');
});

test('Story, Exhibition, Mini Games and Options connect to existing scenes',()=>{
 for(const [steps,state] of [[['LEFT'],WORLD],[[],EXHIBITION],[['RIGHT'],TRAINING],[['RIGHT','RIGHT'],OPTIONS]]){
  const e=bootToTitle();for(const step of steps)rotate(e,step);
  settle(e.tap('A'),state,`menu route ${state}`);
 }
});

test('menu bob and monochrome poster preserve resident tiles and stay inside hardware limits',()=>{
 const e=bootToTitle().idle(2);
 const tiles=()=>{const v=e.snapshot().vram;return Buffer.concat([Buffer.from(v.slice(0,0x1800)),Buffer.from(v.slice(0x2000,0x3800))]);};
 const before=tiles(),ys=new Set(),phases=new Set();let worst=0,maxScanline=0;
 const f0=e.v('frame_count','u16');
 for(let f=0;f<240;f++){
  e.idle();worst=Math.max(worst,e.lastFrameCycles);ys.add(oam(e,0)[0]);phases.add(e.v('title_palette_phase'));
  for(let y=16;y<160;y++){
   let count=0;for(let k=0;k<40;k++){const [sy]=oam(e,k);if(sy&&sy<=y&&y<sy+16)count++;}
   maxScanline=Math.max(maxScanline,count);
  }
 }
 assert.equal(ys.size,5,'five positions over the two-second bob');
 assert.equal(phases.size,1,'static monochrome poster palette');
 assert.equal(e.v('frame_count','u16')-f0,240,'one loop per video frame');
 for(let k=0;k<4;k++){
  e.tap('RIGHT');
  for(let f=0;f<36;f++){e.idle();worst=Math.max(worst,e.lastFrameCycles);}
 }
 assert.deepEqual(tiles(),before,'no tile uploads during hover or full carousel rotation');
 assert.ok(maxScanline<=10,`${maxScanline} sprites on a scanline`);
 assert.ok(worst<FRAME_LIMIT,`${worst}/${FRAME_LIMIT} CPU cycles`);
 fs.writeFileSync('build/title-menu-performance.json',JSON.stringify({worstCycles:worst,frameLimit:FRAME_LIMIT,maxScanline,hoverPositions:ys.size,palettePhases:phases.size},null,2));
 e.shot('title-carousel-rom');
});

test('Options retains settings when returning through the hardware menu',()=>{
 const e=bootToTitle();rotate(e,'RIGHT');rotate(e,'RIGHT');settle(e.tap('A'),OPTIONS);
 const music=e.v('music_enabled');
 for(let k=0;k<4;k++)e.tap('DOWN');
 e.tap('A');assert.equal(e.v('music_enabled'),music^1);e.idle(2);assert.equal(e.v('music_active'),music^1);
 settle(e.tap('B'),TITLE);assert.equal(e.v('title_selection'),3);
 assert.equal(e.v('title_intro_active'),0,'returning to the menu does not replay the intro');
 settle(e.tap('A'),OPTIONS);assert.equal(e.v('music_enabled'),music^1);
 e.shot('title-options-rom');
});

test('boot intro animates independently, fades to the poster, and meets the frame budget',()=>{
 const e=settle(boot(),TITLE); assert.equal(e.v('title_intro_active'),1);
 const tiles=()=>Buffer.from(e.snapshot().vram.slice(0x2000,0x3800));
 const before=tiles(); let worst=0;const scrolls=new Set(),windows=new Set(),balls=new Set();
 for(let f=0;f<180&&e.v('title_intro_active');f++){
  e.idle();worst=Math.max(worst,e.lastFrameCycles);
  scrolls.add(e.read8(0xff43));windows.add(e.read8(0xff4b));balls.add(oam(e,32).slice(0,2).join(','));
  if(f===76)e.shot('title-intro-approach-rom');
  if(f===96)e.shot('title-intro-contact-rom');
  if(f===154)e.shot('title-intro-fade-rom');
 }
 assert.equal(e.v('title_intro_active'),0); assert.equal(e.v('game_state'),TITLE);
 e.idle(1); // Shadow OAM reaches hardware in the following vblank.
 assert.ok(scrolls.size>20);assert.ok(windows.size>20);assert.ok(balls.size>20);
 assert.equal(e.read8(0xff40)&32,0,'window hidden at handoff');
 for(let k=32;k<38;k++)assert.equal(oam(e,k)[0],0,'ball OBJ hidden under the menu');
 assert.deepEqual(tiles(),before,'animation never streams tile data');
 assert.ok(worst<FRAME_LIMIT,`${worst}/${FRAME_LIMIT} CPU cycles`);
 e.idle(2).shot('title-intro-menu-rom');
 fs.writeFileSync('build/title-intro-performance.json',JSON.stringify({worstCycles:worst,frameLimit:FRAME_LIMIT,scrollPositions:scrolls.size,windowPositions:windows.size,ballPositions:balls.size},null,2));
});

test('A and Start skip the intro without launching a mode',()=>{
 for(const key of ['A','START']){
  const e=settle(boot(),TITLE).idle(20);
  e.tap(key).until(x=>!x.v('title_intro_active'),12).idle(2);
  assert.equal(e.v('game_state'),TITLE);assert.equal(e.v('in_transition'),0);
  settle(e.tap('A'),EXHIBITION);
  const v=e.snapshot().vram;
  for(let x=0;x<20;x++)assert.equal(v[0x3c00+x],6,'temporary window attributes restored for later HUDs');
 }
});

test('carousel movement restores the illustration under the departing icon',()=>{
 const r=JSON.parse(fs.readFileSync('artwork/menus/aerial-title-animation-v1/resident.json'));
 const e=bootToTitle().tap('RIGHT').idle(2),v=e.snapshot().vram;
 assert.ok(e.v('title_motion'));
 for(let y=9;y<15;y++)for(let x=7;x<13;x++){
  const cell=y*32+x;
  assert.equal(v[0x1800+cell],r.placements[r.maps.poster[y*20+x]].id,`restored tile ${x},${y}`);
  assert.equal(v[0x3800+cell],8,`poster VRAM bank/palette ${x},${y}`);
 }
});
