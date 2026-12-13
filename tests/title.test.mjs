import {test} from 'node:test';
import fs from 'node:fs';
import {assert,bootToTitle,settle,TITLE,SELECT,TRAINING,WORLD,OPTIONS,EXHIBITION,FRAME_LIMIT} from './helpers.mjs';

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

test('menu bob and palette cycling preserve resident tiles and stay inside hardware limits',()=>{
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
 assert.equal(phases.size,6,'six background palette phases');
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
 settle(e.tap('A'),OPTIONS);assert.equal(e.v('music_enabled'),music^1);
 e.shot('title-options-rom');
});
