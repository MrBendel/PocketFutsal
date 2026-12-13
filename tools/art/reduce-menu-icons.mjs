// Component-aware reduction of generated menu masters, with actual CGB tile palettes.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {decodePng} from '../assets.mjs';
import {asciiTile} from '../tile-art.mjs';
import {encodePng} from '../../harness/node.mjs';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const DIR=path.join(ROOT,'artwork/menus/carousel-icons-v1');
const source=decodePng(fs.readFileSync(path.join(DIR,'master.png'))),N=[16,24,40];
const names=['story','exhibition','mini-games','options'];
const loss=(a,b)=>2*(a[0]-b[0])**2+4*(a[1]-b[1])**2+(a[2]-b[2])**2;
const rgb555=c=>c.map(v=>Math.max(0,Math.min(248,Math.round(v/8)*8)));
function chunk(type,data){const b=Buffer.alloc(data.length+12);b.writeUInt32BE(data.length);b.write(type,4);data.copy(b,8);let crc=0xffffffff;for(const v of b.subarray(4,-4)){crc^=v;for(let k=0;k<8;k++)crc=crc&1?0xedb88320^(crc>>>1):crc>>>1;}b.writeUInt32BE((crc^0xffffffff)>>>0,b.length-4);return b;}
function rgbaPng(w,h,rgba){const header=Buffer.alloc(13);header.writeUInt32BE(w);header.writeUInt32BE(h,4);header[8]=8;header[9]=6;const scan=Buffer.alloc((w*4+1)*h);for(let y=0;y<h;y++)scan.set(rgba.subarray(y*w*4,(y+1)*w*4),y*(w*4+1)+1);return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',zlib.deflateSync(scan)),chunk('IEND',Buffer.alloc(0))]);}
const sx=Math.round(source.width*.515),sy=Math.floor(source.height/2);
const regions=[[0,0,sx,sy],[sx,0,source.width,sy],[0,sy,sx,source.height],[sx,sy,source.width,source.height]];
const bounds=regions.map(([x0,y0,x1,y1])=>{
 let left=x1,top=y1,right=x0,bottom=y0;
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(source.rgba[(y*source.width+x)*4+3]>=128){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
 assert.ok(right>left&&bottom>top);return{left,top,right:right+1,bottom:bottom+1};
});
function resample(size,b){
 const w=b.right-b.left,h=b.bottom-b.top,scale=(size-2)/Math.max(w,h),dw=Math.max(1,Math.round(w*scale)),dh=Math.max(1,Math.round(h*scale));
 const ox=Math.floor((size-dw)/2),oy=size-dh-1,colors=Array.from({length:48*48},()=>N),alpha=Buffer.alloc(48*48);
 // Every size uses the original high-resolution source, not repeated reductions.
 for(let y=0;y<dh;y++)for(let x=0;x<dw;x++){
  const sum=[0,0,0];let a=0;
  for(let j=0;j<8;j++)for(let i=0;i<8;i++){
   const xx=Math.min(b.right-1,Math.floor(b.left+(x+(i+.5)/8)*w/dw)),yy=Math.min(b.bottom-1,Math.floor(b.top+(y+(j+.5)/8)*h/dh));
   const offset=(yy*source.width+xx)*4,weight=source.rgba[offset+3]/255;a+=weight;
   for(let c=0;c<3;c++)sum[c]+=source.rgba[offset+c]*weight;
  }
  const index=(1+(40-size)/2+oy+y)*48+(48-size)/2+ox+x;
  if(a/64>=.42){alpha[index]=255;colors[index]=rgb555(sum.map(v=>v/a));}
 }
 return{colors,alpha};
}
function palettePool(colors,alpha){
 const hist=new Map();colors.forEach((c,i)=>{if(alpha[i]){const key=c.join(',');if(!hist.has(key))hist.set(key,{color:c,count:0});hist.get(key).count++;}});
 const samples=[...hist.values()],centers=[N];
 while(centers.length<8){let best=samples[0],score=-1;for(const s of samples){const value=Math.min(...centers.map(c=>loss(s.color,c)))*Math.sqrt(s.count);if(value>score){score=value;best=s;}}centers.push(best.color);}
 for(let iteration=0;iteration<12;iteration++){
  const sums=centers.map(()=>({rgb:[0,0,0],n:0}));
  for(const s of samples){let best=0,error=Infinity;centers.forEach((c,i)=>{const d=loss(s.color,c);if(d<error){error=d;best=i;}});sums[best].n+=s.count;s.color.forEach((v,i)=>sums[best].rgb[i]+=v*s.count);}
  for(let i=1;i<8;i++)if(sums[i].n)centers[i]=rgb555(sums[i].rgb.map(v=>v/sums[i].n));
 }
 return [...new Map(centers.map(c=>[c.join(','),c])).values()];
}
function compile(size,index){
 const {colors,alpha}=resample(size,bounds[index]),pool=palettePool(colors,alpha),candidates=[];
 for(let a=1;a<pool.length;a++)for(let b=a+1;b<pool.length;b++)for(let c=b+1;c<pool.length;c++)candidates.push([N,pool[a],pool[b],pool[c]]);
 const cellPixels=Array.from({length:36},(_,cell)=>Array.from({length:64},(_,i)=>{
  const x=cell%6*8+(i&7),y=(cell/6|0)*8+(i>>3);return{color:colors[y*48+x],alpha:alpha[y*48+x]};
 }));
 const costs=candidates.map(pal=>cellPixels.map(pixels=>pixels.reduce((sum,p)=>sum+(p.alpha?Math.min(...pal.map(c=>loss(p.color,c))):0),0)));
 const selected=[],bestCosts=Array(36).fill(Infinity);
 for(let p=0;p<4;p++){
  let best=-1,error=Infinity;
  for(let i=0;i<candidates.length;i++)if(!selected.includes(i)){
   const value=costs[i].reduce((sum,c,j)=>sum+Math.min(bestCosts[j],c),0);if(value<error){error=value;best=i;}
  }
  assert.ok(best>=0);selected.push(best);bestCosts.forEach((v,j)=>bestCosts[j]=Math.min(v,costs[best][j]));
 }
 const palettes=selected.map(i=>candidates[i]),attributes=[],tiles=[],map=[],keys=new Map(),rgba=Buffer.alloc(48*48*4);
 for(let cell=0;cell<36;cell++){
  let pal=0,error=Infinity;selected.forEach((c,i)=>{if(costs[c][cell]<error){error=costs[c][cell];pal=i;}});attributes.push(pal);
  const values=cellPixels[cell].map(p=>{if(!p.alpha)return 0;let best=0,min=Infinity;palettes[pal].forEach((c,i)=>{const d=loss(c,p.color);if(d<min){min=d;best=i;}});return best;});
  const rows=Array.from({length:8},(_,y)=>values.slice(y*8,y*8+8).join('')),key=rows.join('');
  if(!keys.has(key)){keys.set(key,tiles.length);tiles.push(rows);}map.push(keys.get(key));
  values.forEach((v,i)=>{const x=cell%6*8+(i&7),y=(cell/6|0)*8+(i>>3),offset=(y*48+x)*4;rgba.set([...palettes[pal][v],alpha[y*48+x]],offset);});
 }
 const dir=path.join(DIR,`native-${size}`);fs.mkdirSync(dir,{recursive:true});const id=names[index];
 fs.writeFileSync(path.join(dir,`${id}.png`),rgbaPng(48,48,rgba));
 const binary=Buffer.from(tiles.flatMap(t=>asciiTile(t)));
 for(let cell=0;cell<36;cell++)for(let i=0;i<64;i++){
  const y=i>>3,x=i&7,off=map[cell]*16+y*2,b=7-x,v=((binary[off]>>b)&1)|(((binary[off+1]>>b)&1)<<1);
  const offset=(((cell/6|0)*8+y)*48+cell%6*8+x)*4;assert.deepEqual([...rgba.subarray(offset,offset+3)],palettes[attributes[cell]][v]);
 }
 const data={id,sourceBounds:bounds[index],contentSize:size,width:48,height:48,screenX:56,screenY:72,palettes,tiles,map,attributes,alpha:[...alpha],note:'BG-focused icon with four local palettes. Index zero is fixed navy; PNG alpha is separate. Do not load as a single OBJ palette.'};
 fs.writeFileSync(path.join(dir,`${id}.json`),JSON.stringify(data,null,2)+'\n');
 fs.writeFileSync(path.join(dir,`${id}.2bpp`),binary);fs.writeFileSync(path.join(dir,`${id}.tilemap.bin`),Buffer.from(map));fs.writeFileSync(path.join(dir,`${id}.attributes.bin`),Buffer.from(attributes));
 fs.writeFileSync(path.join(dir,`${id}.palettes.bin`),Buffer.from(palettes.flatMap(p=>p.flatMap(([r,g,b])=>{const w=(r>>3)|((g>>3)<<5)|((b>>3)<<10);return[w&255,w>>8];}))));
 return{rgba,data,tileBytes:binary.length};
}
const reports=[];
for(const size of [32,40]){
 const results=names.map((_,i)=>compile(size,i)),w=48*4,h=48,rgb=Buffer.alloc(w*h*3);
 results.forEach(({rgba},n)=>{for(let y=0;y<48;y++)for(let x=0;x<48;x++){
  const i=(y*48+x)*4,c=rgba[i+3]?[...rgba.subarray(i,i+3)]:((x>>2)+(y>>2))&1?[40,56,80]:[32,48,72];
  rgb.set(c,(y*w+n*48+x)*3);
 }});
 fs.writeFileSync(path.join(DIR,`reduction-${size}-5x.png`),encodePng(rgb,{width:w,height:h,scale:5}));
 reports.push({size,canvas:'48x48, native tile-aligned focus slot',paletteLimit:'Four palettes; four colors per 8x8 tile',icons:results.map(({data,tileBytes})=>({id:data.id,tiles:data.tiles.length,tileBytes,palettes:data.palettes.length}))});
}
fs.writeFileSync(path.join(DIR,'reduction-report.json'),JSON.stringify({sourceWidth:source.width,sourceHeight:source.height,sourceAlphaPreserved:true,method:'Premultiplied area sampling, binary alpha, RGB555 quantization, greedy per-tile CGB palette packing',reductions:reports,status:'Native reduction proof; manual detail cleanup and game integration pending'},null,2)+'\n');
console.log(JSON.stringify(reports));
