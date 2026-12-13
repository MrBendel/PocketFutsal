// Native rounded/forward-leaning title alphabet inspired by inspiration/font.png.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {asciiTile} from '../tile-art.mjs';
import {encodePng} from '../../harness/node.mjs';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const OUT=path.join(ROOT,'artwork/fonts/bubble-v1');
const base={
 A:['01110','11011','11011','11111','11011','11011','11011'],
 B:['11110','11011','11011','11110','11011','11011','11110'],
 C:['01111','11000','11000','11000','11000','11000','01111'],
 D:['11110','11011','11011','11011','11011','11011','11110'],
 E:['11111','11000','11000','11110','11000','11000','11111'],
 F:['11111','11000','11000','11110','11000','11000','11000'],
 G:['01111','11000','11000','11011','11011','11011','01111'],
 H:['11011','11011','11011','11111','11011','11011','11011'],
 I:['11','11','11','11','11','11','11'],
 J:['00011','00011','00011','00011','11011','11011','01110'],
 K:['11011','11011','11110','11100','11110','11011','11011'],
 L:['11000','11000','11000','11000','11000','11000','11111'],
 M:['1100011','1110111','1111111','1101011','1100011','1100011','1100011'],
 N:['110011','111011','111011','110111','110111','110011','110011'],
 O:['01110','11011','11011','11011','11011','11011','01110'],
 P:['11110','11011','11011','11110','11000','11000','11000'],
 Q:['01110','11011','11011','11011','11011','11110','01111'],
 R:['11110','11011','11011','11110','11110','11011','11011'],
 S:['01111','11000','11000','01110','00011','00011','11110'],
 T:['111111','111111','001100','001100','001100','001100','001100'],
 U:['11011','11011','11011','11011','11011','11011','01110'],
 V:['1100011','1100011','0110110','0110110','0011100','0011100','0001000'],
 W:['1100011','1100011','1100011','1101011','1111111','1110111','1100011'],
 X:['1100011','0110110','0011100','0011100','0011100','0110110','1100011'],
 Y:['110011','110011','011110','001100','001100','001100','001100'],
 Z:['11111','00011','00110','01100','11000','11000','11111'],
 '0':['01110','11011','11011','11011','11011','11011','01110'],
 '1':['0110','1110','0110','0110','0110','0110','1111'],
 '2':['11110','00011','00011','01110','11000','11000','11111'],
 '3':['11110','00011','00011','01110','00011','00011','11110'],
 '4':['11011','11011','11011','11111','00011','00011','00011'],
 '5':['11111','11000','11000','11110','00011','00011','11110'],
 '6':['01111','11000','11000','11110','11011','11011','01110'],
 '7':['11111','00011','00110','00110','01100','01100','01100'],
 '8':['01110','11011','11011','01110','11011','11011','01110'],
 '9':['01110','11011','11011','01111','00011','00011','11110'],
 '!':['11','11','11','11','11','00','11'],
 '?':['11110','00011','00110','01100','01100','00000','01100'],
 '.':['00','00','00','00','00','00','11'],
 '-':['0000','0000','0000','1111','1111','0000','0000'],
};
const order='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?-.',H=16,palette=[[0,0,0],[248,248,232],[184,208,216],[24,32,48]];
const glyphs=[...order].map(ch=>{
 const src=base[ch],sw=src[0].length;assert.ok(src.length===7&&src.every(r=>r.length===sw));
 const raw=Array.from({length:14},(_,y)=>Array.from({length:sw*2},(_,x)=>+src[y>>1][x>>1]));
 const rounded=raw.map((row,y)=>row.map((v,x)=>{
  if(!v)return 0;
  if(ch==='.'||(ch==='!'&&y>=12))return 1;
  const n=raw[y-1]?.[x]||0,s=raw[y+1]?.[x]||0,w=raw[y][x-1]||0,e=raw[y][x+1]||0;
  return(!n&&!w)||(!n&&!e)||(!s&&!w)||(!s&&!e)?0:1;
 }));
 const width=sw*2+4,mask=Array.from({length:H},()=>Array(width).fill(0));
 for(let y=0;y<14;y++)for(let x=0;x<sw*2;x++)if(rounded[y][x])mask[y+1][x+1+Math.floor((13-y)/5)]=1;
 const rows=Array.from({length:H},()=>Array(width).fill(0));
 for(let y=0;y<H;y++)for(let x=0;x<width;x++)if(mask[y][x])for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
  if(y+dy>=0&&y+dy<H&&x+dx>=0&&x+dx<width)rows[y+dy][x+dx]=3;
 }
 for(let y=0;y<H;y++)for(let x=0;x<width;x++)if(mask[y][x])rows[y][x]=y>=12?2:1;
 assert.ok(rows.some(r=>r.includes(1)||r.includes(2)));return{ch,width,height:H,advance:width-1,rows:rows.map(r=>r.join(''))};
});
const byChar=new Map(glyphs.map(g=>[g.ch,g]));
function crc(buffer){let c=0xffffffff;for(const v of buffer){c^=v;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;}return(c^0xffffffff)>>>0;}
function chunk(name,data){const b=Buffer.alloc(data.length+12);b.writeUInt32BE(data.length);b.write(name,4);data.copy(b,8);b.writeUInt32BE(crc(b.subarray(4,-4)),b.length-4);return b;}
function png(w,h,pixels){
 const head=Buffer.alloc(13);head.writeUInt32BE(w);head.writeUInt32BE(h,4);head[8]=8;head[9]=3;
 const scan=Buffer.alloc((w+1)*h);for(let y=0;y<h;y++)scan.set(pixels.slice(y*w,(y+1)*w),y*(w+1)+1);
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',head),chunk('PLTE',Buffer.from(palette.flat())),chunk('tRNS',Buffer.from([0,255,255,255])),chunk('IDAT',zlib.deflateSync(scan)),chunk('IEND',Buffer.alloc(0))]);
}
function rgb(w,h,pixels){const b=Buffer.alloc(w*h*3);for(let y=0;y<h;y++)for(let x=0;x<w;x++)b.set(pixels[y*w+x]?palette[pixels[y*w+x]]:[40,56,80],(y*w+x)*3);return b;}
fs.mkdirSync(OUT,{recursive:true});
const aw=192,ah=80,atlas=Buffer.alloc(aw*ah);
glyphs.forEach((g,i)=>g.rows.forEach((r,y)=>[...r].forEach((v,x)=>atlas[(Math.floor(i/8)*16+y)*aw+i%8*24+x]=+v)));
fs.writeFileSync(path.join(OUT,'alphabet-indexed.png'),png(aw,ah,atlas));
fs.writeFileSync(path.join(OUT,'alphabet-4x.png'),encodePng(rgb(aw,ah,atlas),{width:aw,height:ah,scale:4}));
const packed=[],metrics=[];
for(const g of glyphs){
 const tileOffset=packed.length/16,columns=Math.ceil(g.width/8);
 for(let column=0;column<columns;column++)for(let ty=0;ty<2;ty++){
  const tile=Array.from({length:8},(_,y)=>g.rows[ty*8+y].slice(column*8,column*8+8).padEnd(8,'0'));
  packed.push(...asciiTile(tile));
 }
 metrics.push({ch:g.ch,width:g.width,advance:g.advance,tileOffset,tileCount:columns*2});
}
fs.writeFileSync(path.join(OUT,'bubble.2bpp'),Buffer.from(packed));
fs.writeFileSync(path.join(OUT,'bubble.palettes.bin'),Buffer.from(palette.flatMap(([r,g,b])=>{
 assert.ok([r,g,b].every(v=>v%8===0));const word=(r>>3)|((g>>3)<<5)|((b>>3)<<10);return[word&255,word>>8];
})));
fs.writeFileSync(path.join(OUT,'bubble.json'),JSON.stringify({height:H,transparentIndex:0,palette,order,glyphs,metrics,space:6,source:'inspiration/font.png',style:'Rounded heavy strokes, forward lean, pale lower-face shading and dark outline',tileLayout:'Columns left-to-right, top/bottom 8x8 tile per column'},null,2)+'\n');
function text(text){
 const letters=[...text.toUpperCase()],width=letters.reduce((sum,ch)=>sum+(ch===' '?6:byChar.get(ch).advance),0)+1;
 const pixels=Buffer.alloc(width*H);let ox=0;
 for(const ch of letters){if(ch===' '){ox+=6;continue;}const g=byChar.get(ch);
  g.rows.forEach((r,y)=>[...r].forEach((v,x)=>{if(v!=='0')pixels[y*width+ox+x]=+v;}));ox+=g.advance;
 }return{width,pixels};
}
const samples=['POCKET','FUTSAL','MATCH POINT!','YOU WIN!'];
const preview=Buffer.alloc(160*96),samplesInfo=[];
for(const [i,str]of samples.entries()){
 const result=text(str);assert.ok(result.width<=160,str+' must fit Game Boy width');
 const ox=Math.floor((160-result.width)/2),oy=i*24+4;
 for(let y=0;y<H;y++)result.pixels.copy(preview,(oy+y)*160+ox,y*result.width,(y+1)*result.width);
 samplesInfo.push({text:str,width:result.width});
}
fs.writeFileSync(path.join(OUT,'title-samples-4x.png'),encodePng(rgb(160,96,preview),{width:160,height:96,scale:4}));
const logo=Buffer.alloc(160*40);for(let i=0;i<2;i++){const t=text(samples[i]),ox=Math.floor((160-t.width)/2);for(let y=0;y<H;y++)t.pixels.copy(logo,(i*20+y)*160+ox,y*t.width,(y+1)*t.width);}
fs.writeFileSync(path.join(OUT,'pocket-futsal-title.png'),png(160,40,logo));
// Verify every packed glyph pixel, including the padded tile columns.
for(const m of metrics){const g=byChar.get(m.ch);for(let y=0;y<H;y++)for(let x=0;x<g.width;x++){
 const t=m.tileOffset+(x>>3)*2+(y>>3),offset=t*16+(y&7)*2,bit=7-(x&7);
 assert.equal(((packed[offset]>>bit)&1)|(((packed[offset+1]>>bit)&1)<<1),+g.rows[y][x]);
}}
fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify({glyphs:glyphs.length,height:H,tileBytes:packed.length,colors:3,transparent:true,samples:samplesInfo,status:'Native title-font study, not installed into text renderer'},null,2)+'\n');
console.log(JSON.stringify({glyphs:glyphs.length,height:H,tileBytes:packed.length,samples:samplesInfo}));
