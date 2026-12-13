// Native tiled Exhibition setup: shared tile atlas and small per-widget maps.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {decodePng} from './assets.mjs';
import {FONTS,sliceFont} from './fonts.mjs';
import {asciiTile} from './tile-art.mjs';
import {italicSportsFont} from './art/futnet-sports-menu-italic.mjs';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const N=[16,24,40],C=[248,240,208],G=[240,184,64];
const palettes=[[N,[40,64,96],C,G],[N,[88,128,176],C,G]];
const rgb=([r,g,b])=>(r>>3)|((g>>3)<<5)|((b>>3)<<10);
const arr=(name,v,type='uint8_t')=>`const ${type} ${name}[]={\n${Array.from({length:Math.ceil(v.length/20)},(_,i)=>' '+v.slice(i*20,i*20+20).join(',')+',').join('\n')}\n};\n`;
function write(p,s){if(!fs.existsSync(p)||fs.readFileSync(p,'utf8')!==s)fs.writeFileSync(p,s);}
export function buildExhibitionAssets({quiet=false}={}){
 const sheet=decodePng(fs.readFileSync(path.join(ROOT,'artwork/fonts/font-sheet.png')));
 const compact=sliceFont(sheet,FONTS.find(f=>f.name==='compact'));
 const display=italicSportsFont();
 const canvas=(w,h)=>({w,h,p:Array(w*h).fill(0)});
 const dot=(s,x,y,c)=>{if(x>=0&&x<s.w&&y>=0&&y<s.h)s.p[y*s.w+x]=c;};
 const rect=(s,x,y,w,h,c)=>{for(let j=0;j<h;j++)for(let i=0;i<w;i++)dot(s,x+i,y+j,c);};
 const rounded=(s,x,y,w,h,stroke,fill)=>{rect(s,x+2,y,w-4,h,stroke);rect(s,x,y+2,w,h-4,stroke);rect(s,x+1,y+1,w-2,h-2,stroke);rect(s,x+2,y+1,w-4,h-2,fill);rect(s,x+1,y+2,w-2,h-4,fill);};
 const text=(s,label,x,y,color=2,font=compact)=>{
  for(const ch of label){if(ch===' '){x+=4;continue;}
   const g=font===compact?font.glyphs[font.chars.get(ch)]:font.glyphs.find(g=>g.ch===ch);assert.ok(g,`Missing glyph ${ch}`);
   const width=g.width??g.w;
   g.rows.forEach((row,yy)=>{for(let xx=0;xx<width;xx++){const v=typeof row==='string'?+row[xx]:(row>>(14-xx*2))&3;if(v)dot(s,x+xx,y+yy,font===display?(v===1?2:v===2?3:1):color);}});x+=font===compact?g.w+1:g.advance;
  }
 };
 const dictionary=[],lookup=new Map();
 const pack=s=>{
  const map=[];assert.equal(s.w%8+s.h%8,0);
  for(let ty=0;ty<s.h/8;ty++)for(let tx=0;tx<s.w/8;tx++){
   const rows=Array.from({length:8},(_,y)=>s.p.slice((ty*8+y)*s.w+tx*8,(ty*8+y)*s.w+tx*8+8).join('')),key=rows.join('');
   if(!lookup.has(key)){lookup.set(key,dictionary.length);dictionary.push(rows);}map.push(lookup.get(key));
  }return map;
 };
 const base=canvas(160,144);
 for(let y=0;y<144;y++)for(let x=0;x<160;x++)if((x<8||x>=152)&&(x+2*y)%24<2)dot(base,x,y,1);
 text(base,'EXHIBITION',12,8,2,display);
 text(base,'VS',75,55,3); text(base,'B BACK',8,133,1);
 const baseMap=pack(base),formatMaps=[],setMaps=[],difficultyMaps=[],buttonMaps=[];
 for(let k=0;k<2;k++){
  const s=canvas(144,24);if(k)text(s,'2V2 IN DEVELOPMENT',29,0,1);
  rounded(s,0,8,144,16,1,0);text(s,'FORMAT',8,13);
  for(let i=0;i<2;i++){rounded(s,68+i*36,10,30,12,i===k?3:1,i===k?3:0);text(s,i?'2V2':'1V1',77+i*36,13,i===k?0:2);}
  formatMaps.push(...pack(s));
 }
 for(let k=0;k<3;k++){
  const s=canvas(144,16);rounded(s,0,0,144,16,1,0);text(s,'SETS',8,5);
  for(let i=0;i<3;i++){rounded(s,64+i*24,2,20,12,i===k?3:1,i===k?3:0);text(s,String(1+i*2),72+i*24,5,i===k?0:2);}
  setMaps.push(...pack(s));
 }
 for(let k=1;k<=8;k++){
  const s=canvas(144,24);rounded(s,0,0,144,24,1,0);text(s,'DIFFICULTY',8,3);text(s,`${k}/8`,126,3);
  for(let i=0;i<8;i++){rect(s,8+i*16,16,12,3,i<k?3:1);if(i===k-1){rect(s,12+i*16,12,4,9,2);dot(s,13+i*16,13,3);}}
  difficultyMaps.push(...pack(s));
 }
 for(let k=0;k<2;k++){
  const s=canvas(104,16);rounded(s,0,0,104,16,1,0);text(s,k?'COMING SOON':'PLAY MATCH',k?29:32,5,k?1:3);buttonMaps.push(...pack(s));
 }
 const heads=JSON.parse(fs.readFileSync(path.join(ROOT,'artwork/players/mugshots/v4/mugshots-16.json'))).characters;
 const objectRows=[];
 for(const head of heads)for(let col=0;col<2;col++)for(let ty=0;ty<2;ty++)objectRows.push(Array.from({length:8},(_,y)=>head.rows[ty*8+y].slice(col*8,col*8+8)));
 objectRows.push(['00000000','00000000','00000000','03000000','03300000','03330000','03300000','03000000'],Array(8).fill('00000000'));
 assert.ok(dictionary.length<=256,`${dictionary.length} Exhibition tiles exceed one BG bank`);
 const tileBytes=dictionary.flatMap(t=>asciiTile(t));
 for(let t=0;t<dictionary.length;t++)for(let y=0;y<8;y++)for(let x=0;x<8;x++)assert.equal(((tileBytes[t*16+y*2]>>(7-x))&1)|(((tileBytes[t*16+y*2+1]>>(7-x))&1)<<1),+dictionary[t][y][x]);
 // Pre-bake the wider italic Options word too, keeping the dynamic reader at 8px.
 const options=canvas(80,16);let pen=12;
 for(const ch of 'OPTIONS'){const g=display.glyphs.find(g=>g.ch===ch);
  for(let y=0;y<16;y++)for(let x=0;x<g.width;x++)if(+g.rows[y][x])dot(options,pen+x,y,+g.rows[y][x]);pen+=g.advance;
 }
 const optionsTiles=[];
 for(let ty=0;ty<2;ty++)for(let tx=0;tx<10;tx++)optionsTiles.push(...asciiTile(Array.from({length:8},(_,y)=>options.p.slice((ty*8+y)*80+tx*8,(ty*8+y)*80+tx*8+8).join(''))));
 const bytes={ex_tiles:tileBytes,ex_map:baseMap,ex_format_maps:formatMaps,ex_set_maps:setMaps,ex_difficulty_maps:difficultyMaps,ex_button_maps:buttonMaps,ex_objects:objectRows.flatMap(t=>asciiTile(t)),ex_options_heading_tiles:optionsTiles};
 const headingPalette=[N,display.palette[3],display.palette[1],display.palette[2]];
 const words={ex_palettes:[...palettes,headingPalette].flat().map(rgb),ex_obj_palettes:[...heads.flatMap(h=>h.palette.map(rgb)),...[[0,0,0],C,N,G].map(rgb)]};
 const dir=path.join(ROOT,'build/gen');fs.mkdirSync(dir,{recursive:true});
 write(path.join(dir,'exhibition_art.h'),`#ifndef EXHIBITION_ART_H\n#define EXHIBITION_ART_H\n#include <gb/gb.h>\n#include <stdint.h>\nBANKREF_EXTERN(exhibition_art)\n#define EX_TILE_COUNT ${dictionary.length}\n${Object.keys(bytes).map(n=>`extern const uint8_t ${n}[];`).join('\n')}\n${Object.keys(words).map(n=>`extern const uint16_t ${n}[];`).join('\n')}\n#endif\n`);
 write(path.join(dir,'exhibition_art.c'),`#pragma bank 255\n#include "exhibition_art.h"\nBANKREF(exhibition_art)\n${Object.entries(bytes).map(([n,v])=>arr(n,v)).join('\n')}${Object.entries(words).map(([n,v])=>arr(n,v,'uint16_t')).join('\n')}`);
 const report={bgTiles:dictionary.length,bgBytes:tileBytes.length,objectTiles:18,objectBytes:288,source:'Native menu tiles and approved transparent 16x16 heads',assetBytes:Object.values(bytes).reduce((n,v)=>n+v.length,0)+Object.values(words).reduce((n,v)=>n+v.length*2,0)};
 write(path.join(dir,'exhibition-art-report.json'),JSON.stringify(report,null,2)+'\n');
 if(!quiet)console.log('[exhibition]',report);
 return[path.join(dir,'exhibition_art.c')];
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))buildExhibitionAssets();
