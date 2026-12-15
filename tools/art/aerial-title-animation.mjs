// Exact layer export + native CGB palette study and independently moving intro.
// Approved source pixels are partitioned, never regenerated or re-posed.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {decodePng} from '../assets.mjs';
import {encodePng} from '../../harness/node.mjs';
import {asciiTile} from '../tile-art.mjs';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const OUT=path.join(ROOT,'artwork/menus/aerial-title-animation-v1');
const SOURCE=path.join(ROOT,'artwork/menus/aerial-duel-title-v1/master-v4.png');
const MENU=path.join(ROOT,'artwork/menus/carousel-v6');
const read=name=>JSON.parse(fs.readFileSync(path.join(MENU,name),'utf8'));
const W=160,H=144,N=[16,24,40],C=[248,240,208],D=[8,16,24],G=[240,184,64],B=[56,88,128];
const palettes=[[N,[248,208,152],[40,112,232],[40,48,80]],[N,[248,208,152],[232,56,80],[40,48,80]],[N,C,[112,144,168],[32,40,64]]];
const mono=[N,[56,80,104],[32,48,72],[24,32,56]];
function write(name,b){const p=path.join(OUT,name);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,b);}
function chunk(name,data){const out=Buffer.alloc(data.length+12);out.writeUInt32BE(data.length);out.write(name,4);data.copy(out,8);let crc=0xffffffff;for(const v of out.subarray(4,-4)){crc^=v;for(let k=0;k<8;k++)crc=crc&1?0xedb88320^(crc>>>1):crc>>>1;}out.writeUInt32BE((crc^0xffffffff)>>>0,out.length-4);return out;}
function rgbaPng(w,h,rgba){const ih=Buffer.alloc(13);ih.writeUInt32BE(w);ih.writeUInt32BE(h,4);ih[8]=8;ih[9]=6;const rows=Buffer.alloc((w*4+1)*h);for(let y=0;y<h;y++)rows.set(rgba.subarray(y*w*4,(y+1)*w*4),y*(w*4+1)+1);return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',zlib.deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);}
const rgb555=([r,g,b])=>(r>>3)|((g>>3)<<5)|((b>>3)<<10);
const mix=(a,b,t)=>a.map((v,i)=>Math.max(0,Math.min(248,Math.round((v+(b[i]-v)*t)/8)*8)));
const distance=(a,b)=>2*(a[0]-b[0])**2+4*(a[1]-b[1])**2+(a[2]-b[2])**2;
const clamp=t=>Math.max(0,Math.min(1,t));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const source=decodePng(fs.readFileSync(SOURCE)),sw=source.width,sh=source.height;
assert.equal(sw,1385);assert.equal(sh,1136);
// The only touching contours are the boots at the ball. This editable mask
// assigns the contact pixels to exactly one layer and preserves the source.
const ballMask={cx:660,cy:254,rx:101,ry:96};
const high=[0,1,2].map(()=>Buffer.alloc(sw*sh*4));
let count=0,left=sw,top=sh,right=0,bottom=0;
for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){
 const off=(y*sw+x)*4;if(!source.rgba[off+3])continue;
 const inBall=((x-ballMask.cx)/ballMask.rx)**2+((y-ballMask.cy)/ballMask.ry)**2<=1;
 const layer=inBall?2:x<ballMask.cx?0:1;
 high[layer].set(source.rgba.subarray(off,off+4),off);count++;
 if(source.rgba[off+3]>=160){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
}
for(let i=0;i<sw*sh;i++)if(source.rgba[i*4+3]){
 const owners=high.filter(b=>b[i*4+3]);assert.equal(owners.length,1);
 assert.deepEqual(owners[0].subarray(i*4,i*4+4),source.rgba.subarray(i*4,i*4+4));
}
const ids=['spiky','cap','ball'];
ids.forEach((id,i)=>write(`layers/${id}-source.png`,rgbaPng(sw,sh,high[i])));
const scale=152/(right-left+1),origin={x:4,y:38};
const native=high.map((rgba,k)=>{
 const out=new Uint8Array(W*H);
 for(let y=origin.y;y<H;y++)for(let x=origin.x;x<156;x++){
  const sum=[0,0,0];let alpha=0;
  for(let yy=0;yy<4;yy++)for(let xx=0;xx<4;xx++){
   const sx=Math.floor(left+(x-origin.x+(xx+.5)/4)/scale),sy=Math.floor(top+(y-origin.y+(yy+.5)/4)/scale);
   if(sx<0||sx>=sw||sy<0||sy>=sh)continue;
   const p=(sy*sw+sx)*4,a=rgba[p+3]/255;alpha+=a;
   for(let c=0;c<3;c++)sum[c]+=rgba[p+c]*a;
  }
  if(alpha/16<.48)continue;
  const color=sum.map(v=>v/alpha);let best=1,error=Infinity;
  for(let p=1;p<4;p++){const d=distance(color,palettes[k][p]);if(d<error){best=p;error=d;}}
  out[y*W+x]=best;
 }
 // Clear detached alpha specks, preserving facial ink inside connected shapes.
 const seen=new Uint8Array(W*H);
 for(let i=0;i<out.length;i++)if(out[i]&&!seen[i]){
  const q=[i];seen[i]=1;for(let j=0;j<q.length;j++)for(const n of [q[j]-1,q[j]+1,q[j]-W,q[j]+W])if(n>=0&&n<out.length&&!seen[n]&&Math.abs(n%W-q[j]%W)<=1&&out[n]){seen[n]=1;q.push(n);}
  if(q.length<3)for(const n of q)out[n]=0;
 }
 return out;
});
function pack(pixels){
 const tiles=[],map=[],lookup=new Map();
 for(let ty=0;ty<18;ty++)for(let tx=0;tx<20;tx++){
  const rows=Array.from({length:8},(_,y)=>Array.from(pixels.slice((ty*8+y)*W+tx*8,(ty*8+y)*W+tx*8+8)).join('')),key=rows.join('');
  if(!lookup.has(key)){lookup.set(key,tiles.length);tiles.push(rows);}map.push(lookup.get(key));
 }
 const bytes=Buffer.from(tiles.flatMap(t=>asciiTile(t)));
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const off=map[(y>>3)*20+(x>>3)]*16+(y&7)*2,b=7-(x&7);assert.equal(((bytes[off]>>b)&1)|(((bytes[off+1]>>b)&1)<<1),pixels[y*W+x]);}
 return{tiles,map,bytes};
}
native.forEach((p,k)=>{
 const rgba=Buffer.alloc(W*H*4);for(let i=0;i<p.length;i++)if(p[i]){rgba.set(palettes[k][p[i]],i*4);rgba[i*4+3]=255;}
 write(`layers/${ids[k]}-native.png`,rgbaPng(W,H,rgba));
 const packed=pack(p);write(`layers/${ids[k]}.2bpp`,packed.bytes);write(`layers/${ids[k]}.json`,JSON.stringify({width:W,height:H,palette:palettes[k],transparentIndex:0,tiles:packed.tiles,map:packed.map,rows:Array.from({length:H},(_,y)=>Array.from(p.slice(y*W,y*W+W)).join(''))},null,2)+'\n');
 write(`layers/${ids[k]}.tilemap.bin`,Buffer.from(packed.map));
 write(`layers/${ids[k]}.palettes.bin`,Buffer.from(palettes[k].flatMap(c=>{const v=rgb555(c);return[v&255,v>>8];})));
});
const combined=Uint8Array.from({length:W*H},(_,i)=>native[2][i]||native[1][i]||native[0][i]);
const packed=pack(combined),safeIds=[...Array.from({length:128},(_,i)=>i),...Array.from({length:72},(_,i)=>i+184)];
assert.ok(packed.tiles.length<=220,`Poster needs ${packed.tiles.length} tiles; maximum available is 220`);
const placements=packed.tiles.map((_,i)=>i<200?{bank:1,id:safeIds[i]}:{bank:0,id:236+i-200});
write('poster.2bpp',packed.bytes);write('poster.json',JSON.stringify({width:W,height:H,palette:mono,tiles:packed.tiles,map:packed.map,placements,note:'Bank-1 tile IDs avoid 8x16 OBJ data 0..183; overflow uses free bank-0 BG slots 236..255.'},null,2)+'\n');
write('poster.tilemap.bin',Buffer.from(packed.map.map(i=>placements[i].id)));
write('poster.attributes.bin',Buffer.from(packed.map.map(i=>placements[i].bank<<3)));
write('poster.palettes.bin',Buffer.from(mono.flatMap(c=>{const v=rgb555(c);return[v&255,v>>8];})));
// Union all resting layer maps and the final composite to budget the complete
// sequence, rather than counting only its finished poster.
const residentTiles=[],residentLookup=new Map(),residentMaps={};
for(const [name,pixels]of [...native.map((p,i)=>[ids[i],p]),['poster',combined]]){
 const local=pack(pixels),indices=local.tiles.map(rows=>{const key=rows.join('');if(!residentLookup.has(key)){residentLookup.set(key,residentTiles.length);residentTiles.push(rows);}return residentLookup.get(key);});
 residentMaps[name]=local.map.map(i=>indices[i]);
}
assert.ok(residentTiles.length<=220,'All separate layers and the poster must fit together');
const residentPlacements=residentTiles.map((_,i)=>i<200?{bank:1,id:safeIds[i]}:{bank:0,id:236+i-200});
write('resident.2bpp',Buffer.from(residentTiles.flatMap(t=>asciiTile(t))));
write('resident.json',JSON.stringify({tiles:residentTiles,maps:residentMaps,placements:residentPlacements},null,2)+'\n');
let bl=W,bt=H,br=0,bb=0;
for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(native[2][y*W+x]){bl=Math.min(bl,x);br=Math.max(br,x);bt=Math.min(bt,y);bb=Math.max(bb,y);}
const ballWidth=Math.ceil((br-bl+1)/8)*8,ballHeight=Math.ceil((bb-bt+1)/16)*16,ballObjects=[],ballTiles=[];
for(let col=0;col<ballWidth/8;col++)for(let row=0;row<ballHeight/16;row++){
 ballObjects.push({x:bl+col*8,y:bt+row*16,tile:ballTiles.length});
 for(let half=0;half<2;half++)ballTiles.push(Array.from({length:8},(_,y)=>Array.from({length:8},(_,x)=>native[2][(bt+row*16+half*8+y)*W+bl+col*8+x]||0).join('')));
}
assert.ok(ballObjects.length<=10);
write('ball-objects.2bpp',Buffer.from(ballTiles.flatMap(t=>asciiTile(t))));
write('ball-objects.json',JSON.stringify({width:ballWidth,height:ballHeight,objects:ballObjects,palette:palettes[2],tileOrder:'column-major 8x16 pairs',suggestedOamFirst:32,suggestedVramBank:0,suggestedTileFirst:0},null,2)+'\n');
const logo=JSON.parse(fs.readFileSync(path.join(ROOT,'artwork/fonts/futnet-legends-title-v1/title.json'))),bubble=read('bubble-hover.json'),profiles=read('transition-profiles.json');
const modes=['story','exhibition','mini-games','options'],icons=modes.map(id=>read(`${id}-icon.json`));
function render(frame,selected=1){
 const rgb=Buffer.alloc(W*H*3);for(let i=0;i<W*H;i++)rgb.set(N,i*3);
 const fade=clamp((frame-60)/24),ui=clamp((frame-86)/12),motion=[-Math.round(100*(1-smooth(frame/38))),Math.round(100*(1-smooth((frame-6)/36)))];
 const flash=frame>=42&&frame<45;
 const put=(x,y,c)=>{if(x>=0&&x<W&&y>=0&&y<H)rgb.set(c,(y*W+x)*3);};
 for(let k=0;k<3;k++){
  const dx=k<2?motion[k]:Math.round(20*(1-smooth((frame-10)/32))),dy=k===2?-Math.round(72*(1-smooth((frame-10)/32))):0;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const v=native[k][y*W+x];if(!v)continue;let c=mix(palettes[k][v],mono[v],fade);if(flash)c=mix(c,[248,248,240],.65);put(x+dx,y+dy,c);}
 }
 if(ui>0){
  const color=c=>mix(N,c,ui);
  const tile=(rows,pal,cx,cy)=>{for(let y=0;y<8;y++)for(let x=0;x<8;x++)put(cx+x,cy+y,+rows[y][x]?color(pal[+rows[y][x]]):N);};
  for(let ty=0;ty<5;ty++)for(let tx=4;tx<16;tx++)tile(logo.tiles[logo.map[ty*20+tx]],[N,...logo.palette.slice(1)],tx*8,ty*8);
  const icon=icons[selected];for(let y=0;y<48;y++)for(let x=0;x<48;x++){
   const cell=(y>>3)*6+(x>>3),v=+icon.tiles[icon.map[cell]][y&7][x&7];put(56+x,72+y,color(icon.palettes[icon.attributes[cell]][v]));
  }
  const bob=[0,-1,-1,-2,-2,-1,-1,0,0,1,1,2,2,1,1,0][Math.floor(Math.max(0,frame-100)/4)%16];
  const pose=bubble.poses.find(p=>p.id===modes[selected]&&p.offset===bob);
  for(let y=0;y<32;y++)for(let x=0;x<80;x++){const v=+bubble.tiles[pose.map[(y>>3)*10+(x>>3)]][y&7][x&7];if(v)put(x+40,y+40,color([N,C,D][v]));}
  for(const [cx,flip]of [[44,false],[116,true]])for(let y=0;y<24;y++)for(let x=0;x<16;x++){
   const v=+profiles.profiles[2][y][flip?15-x:x];if(v)put(cx-8+x,84+y,color(profiles.palette[v]));
  }
  for(let y=0;y<9;y++){const dx=Math.abs(y-4);for(const x of [17+dx,18+dx,142-dx,141-dx])put(x,88+y,color(C));}
  for(let k=0;k<4;k++)for(let y=134;y<137;y++)for(let x=65+k*8;x<69+k*8;x++)put(x,y,color(k===selected?G:B));
  put(66+selected*8,133,color(C));
 }
 return rgb;
}
write('color-4x.png',encodePng(render(50),{scale:4}));write('monochrome-4x.png',encodePng(render(84),{scale:4}));write('menu-4x.png',encodePng(render(118),{scale:4}));
const frameDir=path.join(ROOT,'build/aerial-title-preview');fs.mkdirSync(frameDir,{recursive:true});
const frames=[];for(let f=0;f<180;f++){const rgb=render(f);fs.writeFileSync(path.join(frameDir,`frame-${String(f).padStart(3,'0')}.png`),encodePng(rgb,{scale:4}));frames.push('data:image/png;base64,'+encodePng(rgb).toString('base64'));}
const idle=modes.map((_,i)=>Array.from({length:64},(_,f)=>'data:image/png;base64,'+encodePng(render(100+f,i)).toString('base64')));
write('preview.html',`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Aerial duel title animation</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;text-align:center;background:#101828;color:#dce8f0;font:15px system-ui}img{width:min(92vw,640px);image-rendering:pixelated}button{background:#203048;color:#dce8f0;border:1px solid #486080;padding:10px 18px;border-radius:8px;margin:8px;cursor:pointer}p{max-width:40em}</style><main><img id="screen" alt="Layered aerial-duel title animation"><div><button id="replay">Replay intro</button><button id="skip">Skip to menu</button></div><p>Left/right previews the four menu icons. Space replays; Enter skips.</p><small>160×144 art prototype. ROM integration: docs/TITLE_INTRO.md.</small></main><script>const frames=${JSON.stringify(frames)},idle=${JSON.stringify(idle)};let f=0,selected=1,t=0;const screen=document.querySelector('#screen');function draw(){screen.src=f<frames.length?frames[f]:idle[selected][t%64]}function replay(){f=0;t=0;draw()}function skip(){f=frames.length;t=0;draw()}setInterval(()=>{if(f<frames.length){f++;if(f===frames.length)t=f-100}else t++;draw()},1000/30);document.querySelector('#replay').onclick=replay;document.querySelector('#skip').onclick=skip;addEventListener('keydown',e=>{if(e.key===' '){e.preventDefault();replay()}if(e.key==='Enter'){e.preventDefault();skip()}if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();selected=(selected+(e.key==='ArrowRight'?1:3))%4;skip()}});draw();</script>`);
const report={source:'../aerial-duel-title-v1/master-v4.png',sourceSize:[sw,sh],sourceBounds:{left,top,right,bottom},ballMask,verifiedSourcePixels:count,nativeSize:[W,H],origin,scale,posterUniqueTiles:packed.tiles.length,posterTileBytes:packed.bytes.length,posterMapBytes:720,residentUniqueTiles:residentTiles.length,residentTileBytes:residentTiles.length*16,ballObjects:ballObjects.length,ballTileBytes:ballTiles.length*16,bank1Tiles:Math.min(200,residentTiles.length),bank0Overflow:Math.max(0,residentTiles.length-200),posterFitsAlongsideCurrentMenu:residentTiles.length<=220,introPaletteCount:3,finalPosterPaletteCount:1,colorsRepresentableInRGB555:palettes.flat(2).every(v=>v%8===0),animation:{fps:30,frames:180,contact:42,monoFade:[60,84],menuReveal:[86,98]},status:'Art prototype; ROM integration documented in docs/TITLE_INTRO.md'};
write('manifest.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
