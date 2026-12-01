// New authored inversions; the earlier reclined scissor study stays archived.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {decodePng} from './assets.mjs';
import {silhouettes,materialColor,spriteColumns,writePng,writeGif} from './study-raster.mjs';
const root=new URL('../artwork/players/',import.meta.url),dir=new URL('bicycle/v2/',root);
const ids=['spiky','cap','crop','bandana'],phases=['tuck','strike','recover'],characters=[];
for(const id of ids){
 const folder=new URL(`${id}/`,dir),im=decodePng(fs.readFileSync(new URL('generated-source.png',folder)));
 const original=JSON.parse(fs.readFileSync(new URL(`roster/${id}/player.json`,root)));
 const {labels,frames:boxes}=silhouettes(im,2,3,240);
 const scale=Math.min(23/Math.max(...boxes.map(b=>b.right-b.left+1)),23/Math.max(...boxes.map(b=>b.bottom-b.top+1)));
 const poses=boxes.map((b,i)=>{
  const bw=b.right-b.left+1,bh=b.bottom-b.top+1,w=Math.round(bw*scale),h=Math.round(bh*scale),ox=Math.floor((24-w)/2),oy=24-h;
  const rows=Array.from({length:24},()=>Array(24).fill('.'));
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const votes=[0,0,0,0];for(let yy=Math.floor(b.top+y*bh/h);yy<Math.ceil(b.top+(y+1)*bh/h);yy++)for(let xx=Math.floor(b.left+x*bw/w);xx<Math.ceil(b.left+(x+1)*bw/w);xx++)votes[materialColor(im,labels,b,xx,yy)]++;
   if(votes[0]>votes.reduce((a,v)=>a+v,0)*.55)continue;
   let k=1;for(let v=2;v<4;v++)if(votes[v]>votes[k])k=v;rows[oy+y][ox+x]=String(k);
  }
  // Keep isolated source eyes at their projected centers. Narrow eye marks
  // can otherwise disappear in the palette-area majority vote.
  if(i<3){const seen=new Uint8Array(bw*bh);
   for(let yy=0;yy<bh;yy++)for(let xx=0;xx<bw;xx++){
    const key=yy*bw+xx;if(seen[key]||materialColor(im,labels,b,b.left+xx,b.top+yy)!==3)continue;
    const q=[[xx,yy]];seen[key]=1;let n=0,tx=0,ty=0,l=bw,r=0,t=bh,d=0;
    for(let a=0;a<q.length;a++){const [sx,sy]=q[a];n++;tx+=sx;ty+=sy;l=Math.min(l,sx);r=Math.max(r,sx);t=Math.min(t,sy);d=Math.max(d,sy);
     for(let ny=Math.max(0,sy-1);ny<=Math.min(bh-1,sy+1);ny++)for(let nx=Math.max(0,sx-1);nx<=Math.min(bw-1,sx+1);nx++){const k=ny*bw+nx;if(!seen[k]&&materialColor(im,labels,b,b.left+nx,b.top+ny)===3){seen[k]=1;q.push([nx,ny]);}}
    }
    if((r-l+1)*w/bw>2||(d-t+1)*h/bh>3||n*w/bw*h/bh<.2)continue;
    const cx=ox+Math.round(tx/n*w/bw-.5),cy=oy+Math.round(ty/n*h/bh-.5);if(rows[cy]?.[cx]==='1')rows[cy][cx]='3';
   }
  }
  const p={phase:phases[i%3],view:i<3?'front':'back',lift:[5,11,0][i%3],rows:rows.map(r=>r.join('')),source:b};
  p.spriteColumns8x16=spriteColumns(p.rows);assert.ok(p.spriteColumns8x16.length<=6);
  for(const row of p.rows)assert.match(row,/^[.123]{24}$/);
  return p;
 });
 const c={id,width:24,height:24,palette:original.palette,sourceScale:scale,front:poses.slice(0,3),back:poses.slice(3)};
 characters.push(c);fs.writeFileSync(new URL('native.json',folder),JSON.stringify(c,null,2)+'\n');
 for(const s of [1,8])writePng(new URL(s===1?'native.png':'native-preview.png',folder),72*s,48*s,(x,y)=>{x=Math.floor(x/s);y=Math.floor(y/s);const f=poses[Math.floor(y/24)*3+Math.floor(x/24)],v=Number(f.rows[y%24][x%24])||0;return v?c.palette[v]:s===1?[0,0,0,0]:[48,144,184,255];});
}
const data={version:2,width:24,height:24,alphaThreshold:240,phases,characters};
fs.writeFileSync(new URL('native-24.json',dir),JSON.stringify(data,null,2)+'\n');
for(const scale of [1,6])writePng(new URL(scale===1?'native-24.png':'native-24-preview.png',dir),72*scale,192*scale,(x,y)=>{x=Math.floor(x/scale);y=Math.floor(y/scale);const i=Math.floor(y/48),c=characters[i],f=c[y%48<24?'front':'back'][Math.floor(x/24)],v=Number(f.rows[y%24][x%24])||0;return v?(v===2&&i>=2?[232,64,72,255]:c.palette[v]):[48,144,184,255];});
const colors=[[48,144,184],[248,200,136],[184,120,72],[40,120,232],[232,64,72],[24,32,48],[32,96,112],[248,248,232]];
for(const view of ['front','back']){
 const sequence=[['ready',20,0],['tuck',4,4],['strike',8,12],['strike',2,8],['recover',2,8],['recover',4,2],['ready',4,0],['ready',18,0]];
 const frames=sequence.map(([name,ticks,lift])=>{
  const pixels=new Uint8Array(160*48);
  characters.forEach((c,i)=>{
   const original=JSON.parse(fs.readFileSync(new URL(`roster/${c.id}/player.json`,root))),idle=original.frames[view==='front'?0:4].rows;
   const p=name==='ready'?idle.map((r,y)=>y<20?(y?idle[y-1]:'.'.repeat(16)):r):c[view].find(f=>f.phase===name).rows;
   for(let x=12;x<28;x++)pixels[42*160+i*40+x]=6;
   for(let y=0;y<p.length;y++)for(let x=0;x<p[0].length;x++){const v=Number(p[y][x])||0,px=i*40+20-Math.floor(p[0].length/2)+x,py=40-23+y-lift;if(v)pixels[py*160+px]=v===1?(i===2?2:1):v===2?(i<2?3:4):5;}
  });return {pixels,delay:Math.round(ticks*100/60)};
 });writeGif(new URL(`bicycle-${view}.gif`,dir),160,48,colors,frames,5);
}
console.log('Reduced 24 new bicycle poses: four characters, front/back, three phases each; 24x24, at most six hardware sprites.');
