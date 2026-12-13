// Non-destructive italic alternate of the original Rally Club native font.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {sportsFont} from './futnet-sports-menu-font.mjs';
import {asciiTile} from '../tile-art.mjs';
import {encodePng} from '../../harness/node.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const OUT=path.join(ROOT,'artwork/fonts/sports-menu-italic-v1');
const N=[16,24,40];
function write(name,data){const p=path.join(OUT,name),b=Buffer.isBuffer(data)?data:Buffer.from(data);if(!fs.existsSync(p)||!fs.readFileSync(p).equals(b))fs.writeFileSync(p,b);}
function canvas(w,h){const rgb=Buffer.alloc(w*h*3);for(let i=0;i<w*h;i++)rgb.set(N,i*3);return{w,h,rgb};}
function draw(s,font,label,x,y,metadata=false){
 for(const ch of label){if(ch===' '){x+=font.space;continue;}const g=font.glyphs.find(g=>g.ch===ch);assert.ok(g,`Missing ${ch}`);
  for(let yy=0;yy<16;yy++)for(let xx=0;xx<g.width;xx++){
   const v=+g.rows[yy][xx];if(!v)continue;
   assert.ok(x+xx>=0&&x+xx<s.w&&y+yy>=0&&y+yy<s.h,'Preview must not clip ink');
   const c=metadata?(v===3?[40,64,96]:[168,192,208]):font.palette[v];s.rgb.set(c,((y+yy)*s.w+x+xx)*3);
  }x+=g.advance;
 }
}
export function italicSportsFont(){
 const upright=sportsFont(),offsets=Array.from({length:16},(_,y)=>Math.floor((15-y)*3/15));
 const glyphs=upright.glyphs.map(g=>{
  const width=g.width+3,rows=g.rows.map((row,y)=>'0'.repeat(offsets[y])+row+'0'.repeat(3-offsets[y]));
  assert.equal(rows.length,16);assert.ok(rows.every(row=>row.length===width));
  for(let y=0;y<16;y++){
   assert.equal(rows[y].slice(offsets[y],offsets[y]+g.width),g.rows[y]);
   assert.equal([...rows[y]].filter(v=>v!=='0').length,[...g.rows[y]].filter(v=>v!=='0').length);
  }
  return{...g,width,advance:g.advance,rows};
 });
 return{...upright,name:'Rally Club Italic',style:'italic alternate',slantPixels:3,shearOffsets:offsets,rightOverhang:3,glyphs,
  note:'Same 16px height, palette, baseline and pen advances as upright. Top leans right by 3px. Up to 11px-wide glyph canvases; pre-bake BG headings or extend the 8px runtime glyph reader before registering this alternate.'};
}
export function buildItalicSportsFont(){
 fs.mkdirSync(OUT,{recursive:true});const upright=sportsFont(),font=italicSportsFont(),tiles=[];
 for(const g of font.glyphs){g.tileOffset=tiles.length;g.tileCount=Math.ceil(g.width/8)*2;
  for(let col=0;col<Math.ceil(g.width/8);col++)for(let ty=0;ty<2;ty++)tiles.push(Array.from({length:8},(_,y)=>g.rows[ty*8+y].slice(col*8,col*8+8).padEnd(8,'0')));
 }
 const binary=Buffer.from(tiles.flatMap(t=>asciiTile(t)));
 for(const g of font.glyphs)for(let y=0;y<16;y++)for(let x=0;x<g.width;x++){
  const off=(g.tileOffset+(x>>3)*2+(y>>3))*16+(y&7)*2,b=7-(x&7);
  assert.equal(((binary[off]>>b)&1)|(((binary[off+1]>>b)&1)<<1),+g.rows[y][x]);
 }
 write('font.json',JSON.stringify(font,null,2)+'\n');write('font.2bpp',binary);
 write('font.palettes.bin',Buffer.from(font.palette.flatMap(([r,g,b])=>{const c=(r>>3)|((g>>3)<<5)|((b>>3)<<10);return[c&255,c>>8];})));
 const words=['EXHIBITION','STORY MODE','MINI GAMES','OPTIONS','12345678'];
 const comparison=canvas(320,152);
 draw(comparison,upright,'UPRIGHT',8,6,true);draw(comparison,upright,'ITALIC ALT',168,6,true);
 for(let k=0;k<words.length;k++){
  draw(comparison,upright,words[k],8,32+k*24);draw(comparison,font,words[k],168,32+k*24);
 }
 write('comparison-1x.png',encodePng(comparison.rgb,{width:comparison.w,height:comparison.h}));
 write('comparison-3x.png',encodePng(comparison.rgb,{width:comparison.w,height:comparison.h,scale:3}));
 const sample=canvas(160,128);draw(sample,font,'RALLY CLUB',8,2);
 words.forEach((word,k)=>draw(sample,font,word,8,24+k*20));
 write('samples-1x.png',encodePng(sample.rgb,{width:sample.w,height:sample.h}));
 write('samples-4x.png',encodePng(sample.rgb,{width:sample.w,height:sample.h,scale:4}));
 const atlas=canvas(160,96);
 font.glyphs.forEach((g,k)=>draw(atlas,font,g.ch,(k%8)*20+3,Math.floor(k/8)*16));
 write('alphabet-1x.png',encodePng(atlas.rgb,{width:atlas.w,height:atlas.h}));
 write('alphabet-4x.png',encodePng(atlas.rgb,{width:atlas.w,height:atlas.h,scale:4}));
 // Ready-to-load BG words avoid a wider runtime glyph renderer for menu headings.
 for(const label of words.filter(s=>!/^\d/.test(s))){
  const pen=[...label].reduce((n,ch)=>n+(ch===' '?font.space:font.glyphs.find(g=>g.ch===ch).advance),0);
  const width=Math.ceil((pen+3)/8)*8,rows=Array.from({length:16},()=>Array(width).fill('0'));let x=0;
  for(const ch of label){if(ch===' '){x+=font.space;continue;}const g=font.glyphs.find(g=>g.ch===ch);
   for(let y=0;y<16;y++)for(let xx=0;xx<g.width;xx++)if(g.rows[y][xx]!=='0')rows[y][x+xx]=g.rows[y][xx];x+=g.advance;
  }
  const packed=[];for(let ty=0;ty<2;ty++)for(let tx=0;tx<width/8;tx++)packed.push(...asciiTile(Array.from({length:8},(_,y)=>rows[ty*8+y].slice(tx*8,tx*8+8).join(''))));
  const id=label.toLowerCase().replaceAll(' ','-');write(`${id}.2bpp`,Buffer.from(packed));
  write(`${id}.json`,JSON.stringify({label,width,height:16,mapWidth:width/8,mapHeight:2,tileOrder:'row-major 8x8',map:Array.from({length:width/4},(_,i)=>i),palette:font.palette},null,2)+'\n');
 }
 console.log(JSON.stringify({font:font.name,height:16,slant:3,glyphs:font.glyphs.length,tileBytes:binary.length,defaultUnchanged:true}));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))buildItalicSportsFont();
