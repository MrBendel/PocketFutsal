// Reduce the character-specific generated fall and keeper studies, then build
// canonical data for the complete sheets. Preserve Spiky's approved reductions.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {decodePng} from './assets.mjs';
import {silhouettes,reducePose,spriteColumns,writePng,writeGif} from './study-raster.mjs';
const root=new URL('../artwork/players/',import.meta.url);
const read=p=>JSON.parse(fs.readFileSync(new URL(p,root)));
const ids=['spiky','cap','crop','bandana'];
const palette=id=>read(`roster/${id}/player.json`).palette;
const falls={},keepers={};
falls.spiky=read('knockdown/study-v2/native-24x24.json');
keepers.spiky=read('keeper-dive/study-v1/native-32x24.json');
for(const id of ids.slice(1))for(const kind of ['knockdown','keeper-dive']){
 const dir=new URL(`${kind}/roster-v1/${id}/`,root);
 const im=decodePng(fs.readFileSync(new URL('generated-source.png',dir)));
 const fall=kind==='knockdown',w=fall?24:32,h=24;
 const {labels,frames:boxes}=silhouettes(im,fall?1:4,fall?3:4);
 const scale=Math.min((w-(fall?2:0))/Math.max(...boxes.map(b=>b.right-b.left+1)),(h-1)/Math.max(...boxes.map(b=>b.bottom-b.top+1)));
 const poses=boxes.map(b=>{
  const rows=reducePose(im,labels,b,w,h,scale),columns=spriteColumns(rows);
  assert.ok(columns.length<=(fall?6:8),`${id} ${kind}: sprite budget`);
  return {rows,spriteColumns8x16:columns,source:b};
 });
 const data=fall?{width:w,height:h,palette:palette(id),sourceScale:scale,direction:'right',frames:poses.map((f,i)=>({...f,name:['slip','fall','fully-down'][i],ticks:[8,8,24][i]}))}:
  {width:w,height:h,palette:palette(id),sourceScale:scale,direction:'right',framesPerDive:8,savePose:4,phases:keepers.spiky.phases,low:poses.slice(0,8),high:poses.slice(8)};
 (fall?falls:keepers)[id]=data;
 fs.writeFileSync(new URL('native.json',dir),JSON.stringify(data,null,2)+'\n');
 const cols=fall?3:4,rows=fall?1:4;
 writePng(new URL('native-preview.png',dir),w*cols*5,h*rows*5,(x,y)=>{
  x=Math.floor(x/5);y=Math.floor(y/5);
  const v=Number(poses[Math.floor(y/h)*cols+Math.floor(x/w)].rows[y%h][x%w])||0;
  return v?data.palette[v]:[48,144,184,255];
 });
}
for(const [kind,characters]of [['knockdown',falls],['keeper-dive',keepers]])
 fs.writeFileSync(new URL(`${kind}/roster-v1/native.json`,root),JSON.stringify({version:1,characters},null,2)+'\n');
const colors=[[48,144,184],[248,200,136],[184,120,72],[40,120,232],[232,64,72],[24,32,48],[32,96,112],[248,248,232]];
for(const left of [false,true]){
 const frames=[0,1,2].map(phase=>{
  const pixels=new Uint8Array(160*32);
  ids.forEach((id,i)=>{
   const pose=falls[id].frames[phase].rows;
   for(let x=13;x<27;x++)pixels[28*160+i*40+x]=6;
   for(let y=0;y<24;y++)for(let x=0;x<24;x++){
    const v=Number(pose[y][left?23-x:x])||0;
    if(v)pixels[(y+4)*160+i*40+x+8]=v===1?(i===2?2:1):v===2?(i<2?3:4):5;
   }
  });
  return {pixels,delay:[13,13,40][phase]};
 });
 writeGif(new URL(`knockdown/roster-v1/falls-${left?'left':'right'}.gif`,root),160,32,colors,frames,4);
}
console.log(JSON.stringify(ids.map(id=>({id,fall:falls[id].frames.length,lowDive:keepers[id].low.length,highDive:keepers[id].high.length}))));
