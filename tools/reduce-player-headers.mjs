// Reproduce native header poses from the four generated source studies.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {decodePng} from './assets.mjs';
import {silhouettes,materialColor,writePng,writeGif} from './study-raster.mjs';
const root=new URL('../artwork/players/',import.meta.url),dir=new URL('header/roster-v1/',root);
const ids=['spiky','cap','crop','bandana'],characters={};
const colors=[[48,144,184],[248,200,136],[184,120,72],[40,120,232],[232,64,72],[24,32,48],[32,96,112],[248,248,232]];
for(const id of ids){
 const original=JSON.parse(fs.readFileSync(new URL(`roster/${id}/player.json`,root)));
 const folder=new URL(`${id}/`,dir),im=decodePng(fs.readFileSync(new URL('generated-source.png',folder)));
 const {labels,frames:boxes}=silhouettes(im,2,2);
 const scale=Math.min(15/Math.max(...boxes.map(b=>b.right-b.left+1)),21/Math.max(...boxes.map(b=>b.bottom-b.top+1)));
 const frames=boxes.map((b,i)=>{
  const name=i%2?'contact':'takeoff',view=i<2?'front':'back',bottom=name==='contact'?20:22;
  const bw=b.right-b.left+1,bh=b.bottom-b.top+1,w=Math.round(bw*scale),h=Math.round(bh*scale),ox=Math.floor((16-w)/2),oy=bottom+1-h;
  assert.ok(oy>=0);
  const rows=Array.from({length:24},()=>Array(16).fill('.'));
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const votes=[0,0,0,0];
   for(let yy=Math.floor(b.top+y*bh/h);yy<Math.ceil(b.top+(y+1)*bh/h);yy++)for(let xx=Math.floor(b.left+x*bw/w);xx<Math.ceil(b.left+(x+1)*bw/w);xx++)votes[materialColor(im,labels,b,xx,yy)]++;
   const total=votes.reduce((a,v)=>a+v,0);if(votes[0]>total*.55)continue;
   let k=1;for(let j=2;j<4;j++)if(votes[j]>votes[k])k=j;
   rows[y+oy][x+ox]=String(k);
  }
  // Preserve isolated source eyes when area sampling would erase a mark
  // narrower than one output pixel. Hair/outline components are excluded.
  if(view==='front'){
   const seen=new Uint8Array(bw*bh);
   for(let yy=0;yy<bh*.6;yy++)for(let xx=0;xx<bw;xx++){
    const z=yy*bw+xx;if(seen[z]||materialColor(im,labels,b,b.left+xx,b.top+yy)!==3)continue;
    const q=[[xx,yy]];seen[z]=1;let n=0,tx=0,ty=0,l=bw,r=0,t=bh,d=0;
    for(let a=0;a<q.length;a++){const [sx,sy]=q[a];n++;tx+=sx;ty+=sy;l=Math.min(l,sx);r=Math.max(r,sx);t=Math.min(t,sy);d=Math.max(d,sy);
     for(let ny=Math.max(0,sy-1);ny<=Math.min(bh-1,sy+1);ny++)for(let nx=Math.max(0,sx-1);nx<=Math.min(bw-1,sx+1);nx++){const k=ny*bw+nx;if(!seen[k]&&materialColor(im,labels,b,b.left+nx,b.top+ny)===3){seen[k]=1;q.push([nx,ny]);}}
    }
    if(t<bh*.12||d>bh*.6||(r-l+1)*w/bw>2||(d-t+1)*h/bh>3||n*w/bw*h/bh<.2)continue;
    const cx=ox+Math.round(tx/n*w/bw-.5),cy=oy+Math.round(ty/n*h/bh-.5);
    if(rows[cy]?.[cx]==='1')rows[cy][cx]='3';
   }
  }
  return {name,view,rows:rows.map(r=>r.join('')),source:b};
 });
 for(const f of frames){
  assert.equal(f.rows.length,24);f.rows.forEach(r=>assert.match(r,/^[.123]{16}$/));for(const k of ['1','2','3'])assert.ok(f.rows.join('').includes(k));assert.ok(f.rows[f.name==='contact'?20:22].includes('3'));
  const opaque=[...f.rows.join('')].flatMap((v,p)=>v==='.'?[]:[p]),seen=new Set([opaque[0]]),q=[opaque[0]];
  for(let i=0;i<q.length;i++){const x=q[i]%16,y=q[i]>>4;for(let yy=Math.max(0,y-1);yy<=Math.min(23,y+1);yy++)for(let xx=Math.max(0,x-1);xx<=Math.min(15,x+1);xx++){const p=yy*16+xx;if(!seen.has(p)&&f.rows[yy][xx]!=='.'){seen.add(p);q.push(p);}}}
  assert.equal(seen.size,opaque.length,`${id} ${f.view} ${f.name}: no detached body parts`);
 }
 const c={width:16,height:24,palette:original.palette,source:'generated-source.png',sourceScale:scale,baseline:22,contactLiftPixels:2,frames};
 characters[id]=c;fs.writeFileSync(new URL('native.json',folder),JSON.stringify(c,null,2)+'\n');
 for(const s of [1,8])writePng(new URL(s===1?'native.png':'native-preview.png',folder),32*s,48*s,(x,y)=>{x=Math.floor(x/s);y=Math.floor(y/s);const f=frames[Math.floor(y/24)*2+Math.floor(x/16)],k=Number(f.rows[y%24][x%16])||0;return k?c.palette[k]:s===1?[0,0,0,0]:[48,144,184,255];});
}
fs.writeFileSync(new URL('native.json',dir),JSON.stringify({version:1,width:16,height:24,views:['front','back'],poses:['takeoff','contact'],characters},null,2)+'\n');
for(const s of [1,6])writePng(new URL(`roster-${s}x.png`,dir),128*s,48*s,(x,y)=>{x=Math.floor(x/s);y=Math.floor(y/s);const id=ids[Math.floor(x/32)],c=characters[id],f=c.frames[Math.floor(y/24)*2+Math.floor(x%32/16)],k=Number(f.rows[y%24][x%16])||0;return k?(k===2&&ids.indexOf(id)>=2?[232,64,72,255]:c.palette[k]):[48,144,184,255];});
// Paused review GIFs use the exact runtime sequence and fixed ground shadow.
for(const view of ['front','back']){
 const phases=[['idle',18],['takeoff',3],['contact',6],['land',5],['ready',4],['idle',18]];
 const frames=phases.map(([name,ticks])=>{const pixels=new Uint8Array(160*32);
  ids.forEach((id,i)=>{const original=JSON.parse(fs.readFileSync(new URL(`roster/${id}/player.json`,root))),idle=original.frames[view==='front'?0:4].rows;
   const ready=idle.map((r,y)=>y<20?(y?idle[y-1]:'.'.repeat(16)):r);
   const land=ready.map((r,y)=>y<17?(y?ready[y-1]:'.'.repeat(16)):r);
   const p=name==='idle'?idle:name==='ready'?ready:name==='land'?land:characters[id].frames.find(f=>f.view===view&&f.name===name).rows;
   for(let x=12;x<28;x++)pixels[28*160+i*40+x]=6;
   for(let y=0;y<24;y++)for(let x=0;x<16;x++){const k=Number(p[y][x])||0;if(k)pixels[(y+4)*160+i*40+x+12]=k===1?(id==='crop'?2:1):k===2?(i<2?3:4):5;}
  });return {pixels,delay:Math.round(ticks*100/60)};
 });writeGif(new URL(`header-${view}.gif`,dir),160,32,colors,frames,5);
}
console.log('Reduced 16 authored header poses across four characters; fixed baseline 22, contact feet at 20.');
