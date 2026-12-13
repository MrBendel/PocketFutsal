// Tightly kerned two-line logo using the native bubble alphabet.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {asciiTile} from '../tile-art.mjs';
import {encodePng} from '../../harness/node.mjs';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const OUT=path.join(ROOT,'artwork/fonts/futnet-legends-title-v1');
const font=JSON.parse(fs.readFileSync(path.join(ROOT,'artwork/fonts/bubble-v1/bubble.json')));
const glyphs=new Map(font.glyphs.map(g=>[g.ch,g])),W=160,H=40,overlap=4,indent=8;
function layout(str){
 let x=0;const placements=[];
 for(const ch of str){const g=glyphs.get(ch);assert.ok(g);placements.push({ch,x,width:g.width});x+=g.width-overlap;}
 return {text:str,width:x+overlap,placements};
}
const lines=[layout('FUTNET'),layout('LEGENDS')];
const totalWidth=Math.max(lines[0].width,lines[1].width+indent),left=Math.floor((W-totalWidth)/2);
const pixels=Buffer.alloc(W*H);
lines.forEach((line,i)=>{
 line.x=left+(i?indent:0);line.y=2+i*16;
 for(const item of line.placements){
  const g=glyphs.get(item.ch),ox=line.x+item.x,oy=line.y;
  g.rows.forEach((row,y)=>[...row].forEach((v,x)=>{if(v!=='0'){
   assert.ok(ox+x<W&&oy+y<H);pixels[(oy+y)*W+ox+x]=+v;
  }}));
 }
});
function chunk(type,data){
 const b=Buffer.alloc(data.length+12);b.writeUInt32BE(data.length);b.write(type,4);data.copy(b,8);
 let crc=0xffffffff;for(const v of b.subarray(4,-4)){crc^=v;for(let k=0;k<8;k++)crc=crc&1?0xedb88320^(crc>>>1):crc>>>1;}
 b.writeUInt32BE((crc^0xffffffff)>>>0,b.length-4);return b;
}
const head=Buffer.alloc(13);head.writeUInt32BE(W);head.writeUInt32BE(H,4);head[8]=8;head[9]=3;
const scan=Buffer.alloc((W+1)*H);for(let y=0;y<H;y++)scan.set(pixels.subarray(y*W,(y+1)*W),y*(W+1)+1);
fs.mkdirSync(OUT,{recursive:true});
fs.writeFileSync(path.join(OUT,'title-indexed.png'),Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',head),chunk('PLTE',Buffer.from(font.palette.flat())),chunk('tRNS',Buffer.from([0,255,255,255])),chunk('IDAT',zlib.deflateSync(scan)),chunk('IEND',Buffer.alloc(0))]));
const rgb=Buffer.alloc(W*H*3);for(let i=0;i<pixels.length;i++)rgb.set(pixels[i]?font.palette[pixels[i]]:[40,56,80],i*3);
fs.writeFileSync(path.join(OUT,'title-6x.png'),encodePng(rgb,{width:W,height:H,scale:6}));
const tiles=[],map=[],keys=new Map();
for(let ty=0;ty<5;ty++)for(let tx=0;tx<20;tx++){
 const rows=Array.from({length:8},(_,y)=>Array.from(pixels.subarray((ty*8+y)*W+tx*8,(ty*8+y)*W+tx*8+8)).join('')),key=rows.join('');
 if(!keys.has(key)){keys.set(key,tiles.length);tiles.push(rows);}map.push(keys.get(key));
}
const binary=Buffer.from(tiles.flatMap(t=>asciiTile(t)));
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 const off=map[(y>>3)*20+(x>>3)]*16+(y&7)*2,bit=7-(x&7);
 assert.equal(((binary[off]>>bit)&1)|(((binary[off+1]>>bit)&1)<<1),pixels[y*W+x]);
}
fs.writeFileSync(path.join(OUT,'title.2bpp'),binary);
fs.writeFileSync(path.join(OUT,'title.tilemap.bin'),Buffer.from(map));
fs.writeFileSync(path.join(OUT,'title.json'),JSON.stringify({width:W,height:H,lines,overlap,secondLineIndent:indent,palette:font.palette,transparentIndex:0,tiles,map,source:'artwork/fonts/bubble-v1/bubble.json',status:'Native logo artwork, not installed in title screen'},null,2)+'\n');
console.log(JSON.stringify({lines:lines.map(l=>({text:l.text,width:l.width,x:l.x,y:l.y})),overlap,uniqueTiles:tiles.length,tileBytes:binary.length}));
