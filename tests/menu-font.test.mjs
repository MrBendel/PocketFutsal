import {test} from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {FONTS,sliceFont} from '../tools/fonts.mjs';
import {bootToTitle,settle,EXHIBITION,OPTIONS} from './helpers.mjs';

test('original sports font fits the 16px text renderer and preserves every native pixel',()=>{
 const font=JSON.parse(fs.readFileSync('artwork/fonts/sports-menu-v1/font.json'));
 const binary=fs.readFileSync('artwork/fonts/sports-menu-v1/font.2bpp');
 const spec=FONTS.find(f=>f.name==='sports'),loaded=sliceFont(null,spec);
 assert.equal(font.height,FONTS.find(f=>f.name==='display').cellH);
 assert.equal(font.glyphs.length,42);
 const seen=new Set();
 for(const g of font.glyphs){
  assert.equal(g.height,16);assert.equal(g.rows.length,16);assert.ok(g.width<=8);
  if(/[A-Z0-9]/.test(g.ch)){assert.ok(/[1-3]/.test(g.rows[0]));assert.ok(/[1-3]/.test(g.rows[15]),'visible cap height is 16px');}
  assert.ok(!seen.has(g.rows.join('')),`${g.ch} must have a distinct silhouette`);seen.add(g.rows.join(''));
  for(let y=0;y<16;y++)for(let x=0;x<g.width;x++){
   const tile=g.tileOffset+(x>>3)*2+(y>>3),off=tile*16+(y&7)*2,b=7-(x&7);
   assert.equal(((binary[off]>>b)&1)|(((binary[off+1]>>b)&1)<<1),+g.rows[y][x]);
  }
  if(/[A-Z]/.test(g.ch))assert.equal(loaded.chars.get(g.ch),loaded.chars.get(g.ch.toLowerCase()));
 }
 for(const label of ['EXHIBITION','STORY MODE','MINI GAMES','OPTIONS','PLAYER SELECT']){
  const width=[...label].reduce((n,c)=>n+(c===' '?font.space:font.glyphs.find(g=>g.ch===c).advance),0);
  assert.ok(width<=144,`${label} is ${width}px wide`);
 }
});

test('approved italic headings render every pixel and overhang in Exhibition and Options',()=>{
 const font=JSON.parse(fs.readFileSync('artwork/fonts/sports-menu-italic-v1/font.json'));
 const pixels=(label,w,left,remap)=>{
  const out=Array.from({length:16},()=>Array(w).fill(0));let pen=left;
  for(const ch of label){const g=font.glyphs.find(g=>g.ch===ch);
   for(let y=0;y<16;y++)for(let x=0;x<g.width;x++)if(+g.rows[y][x])out[y][pen+x]=remap[+g.rows[y][x]];
   pen+=g.advance;
  }return out;
 };
 const e=settle(bootToTitle().tap('A'),EXHIBITION).idle(2),v=e.snapshot().vram;
 const expected=pixels('EXHIBITION',104,4,[0,2,3,1]);
 for(let y=0;y<16;y++)for(let x=0;x<104;x++){
  const sx=x+8,sy=y+8,cell=(sy>>3)*32+(sx>>3),t=v[0x1800+cell],attr=v[0x3800+cell];
  assert.equal(attr,10,'italic header uses its neon palette and BG bank 1');
  const off=0x2000+0x1000+(t<128?t:t-256)*16+(sy&7)*2,b=7-(sx&7);
  assert.equal(((v[off]>>b)&1)|(((v[off+1]>>b)&1)<<1),expected[y][x],`Exhibition ${x},${y}`);
 }
 const o=bootToTitle();o.tap('RIGHT').idle(34).tap('RIGHT').idle(34);settle(o.tap('A'),OPTIONS).idle(2);
 const ov=o.snapshot().vram,word=pixels('OPTIONS',80,12,[0,1,2,3]);
 for(let row=0;row<2;row++)for(let col=0;col<10;col++){
  const cell=(row+1)*32+col+5;
  assert.equal(ov[0x1800+cell],80+row*10+col,'Options word is centered in scene tiles');
  assert.equal(ov[0x3800+cell],1,'Options uses its neon heading palette');
 }
 for(let y=0;y<16;y++)for(let x=0;x<80;x++){
  const off=0x1000+(80+(y>>3)*10+(x>>3))*16+(y&7)*2,b=7-(x&7);
  assert.equal(((ov[off]>>b)&1)|(((ov[off+1]>>b)&1)<<1),word[y][x],`Options ${x},${y}`);
 }
});
