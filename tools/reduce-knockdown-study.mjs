// Technical reduction of the new generated slip/fall study; no synthetic limbs.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {decodePng} from './assets.mjs';
import {silhouettes,reducePose,spriteColumns,writePng,writeGif} from './study-raster.mjs';
const version=process.argv[2]??'study-v2';
assert.match(version,/^study-v[12]$/);
const dir=new URL(`../artwork/players/knockdown/${version}/`,import.meta.url);
const im=decodePng(fs.readFileSync(new URL('generated-source.png',dir)));
const {labels,frames:boxes}=silhouettes(im,1,3);
const width=24,height=24;
const scale=Math.min((width-2)/Math.max(...boxes.map(b=>b.right-b.left+1)),(height-1)/Math.max(...boxes.map(b=>b.bottom-b.top+1)));
const palette=[[0,0,0,0],[248,200,136,255],[40,120,232,255],[24,32,48,255]];
const names=version==='study-v1'?['slip','land','push-up']:['slip','fall','fully-down'];
const ticks=version==='study-v1'?[8,20,12]:[8,8,24];
const frames=boxes.map((b,i)=>{
 const rows=reducePose(im,labels,b,width,height,scale);
 const columns=spriteColumns(rows);
 assert.ok(columns.length<=6,`${names[i]}: ${columns.length} sprites exceeds six`);
 return {name:names[i],ticks:ticks[i],rows,spriteColumns8x16:columns,source:b};
});
fs.writeFileSync(new URL('native-24x24.json',dir),JSON.stringify({width,height,source:'generated-source.png',sourceScale:scale,direction:'right',palette,frames},null,2)+'\n');
for(const zoom of [1,6])writePng(new URL(zoom===1?'native-24x24.png':'native-preview.png',dir),width*3*zoom,24*zoom,(x,y)=>{
 x=Math.floor(x/zoom);y=Math.floor(y/zoom);const ink=Number(frames[Math.floor(x/width)].rows[y][x%width])||0;
 return ink?palette[ink]:(zoom===1?palette[0]:[48,144,184,255]);
});
const colors=[[48,144,184],[248,200,136],[40,120,232],[24,32,48],[32,96,112],[248,248,232],[0,0,0],[0,0,0]];
for(const left of [false,true]){
 const animation=frames.map(f=>{
  const pixels=new Uint8Array(40*32);
  for(let x=13;x<27;x++)pixels[28*40+x]=4;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const ink=Number(f.rows[y][left?width-1-x:x])||0;
   if(ink)pixels[(y+4)*40+x+8]=ink;
  }
  return {pixels,delay:Math.round(f.ticks*100/60)};
 });
 writeGif(new URL(`slip-${left?'left':'right'}-loop.gif`,dir),40,32,colors,animation,6);
}
console.log(JSON.stringify({source:[im.width,im.height],scale,sprites:frames.map(f=>f.spriteColumns8x16.length)}));

