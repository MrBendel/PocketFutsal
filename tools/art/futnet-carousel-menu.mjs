// Faux-3D icon carousel: native sprites and pre-rendered perspective transitions.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {encodePng} from '../../harness/node.mjs';
import {decodePng} from '../assets.mjs';
import {FONTS,sliceFont} from '../fonts.mjs';
import {asciiTile} from '../tile-art.mjs';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const FLOATING_BUBBLE=process.argv.includes('--bubble-hover');
const ILLUSTRATED=FLOATING_BUBBLE||process.argv.includes('--illustrated');
const SOFT_DEPTH=ILLUSTRATED||process.argv.includes('--soft-depth');
const TIGHT=SOFT_DEPTH||process.argv.includes('--tight');
const SPEED_LINES=TIGHT||process.argv.includes('--speed-lines');
const OUT=path.join(ROOT,'artwork/menus',FLOATING_BUBBLE?'carousel-v6':ILLUSTRATED?'carousel-v5':SOFT_DEPTH?'carousel-v4':TIGHT?'carousel-v3':SPEED_LINES?'carousel-v2':'carousel-v1');
const carouselStep=TIGHT?36:48;
const W=160,H=144,N=[16,24,40],D=SOFT_DEPTH?[8,16,24]:[24,32,48],C=[248,240,208],G=[240,184,64],B=[56,88,128];
// One fixed 32x16 indexed texture (eight source tiles), plus a blank tile for
// static UI islands. Only its dedicated BG palette changes during animation.
const speedColors=[[16,32,56],[24,48,80],[40,72,112]];
const speedPalettes=Array.from({length:6},(_,phase)=>[N,...Array.from({length:3},(_,i)=>{
 const step=Math.floor(phase/2),fraction=(phase%2)/2,a=speedColors[(i+step)%3],b=speedColors[(i+step+1)%3];
 return a.map((v,c)=>Math.round((v+(b[c]-v)*fraction)/8)*8);
})]);
const speedPattern=Array.from({length:16},(_,y)=>Array.from({length:32},(_,x)=>{
 const lane=(x+2*y)%32,along=(2*x-y+512)%16;
 return lane<4||(lane>=16&&lane<18&&along<12)?1+Math.floor(along*3/16):0;
}));
const speedStatic=(x,y)=>(x>=32&&x<128&&y<40)||
 (ILLUSTRATED&&x>=56&&x<104&&y>=72&&y<120)||
 (FLOATING_BUBBLE?(x>=40&&x<120&&y>=40&&y<72):(x>=48&&x<112&&y>=48&&y<72))||
 ((TIGHT?(x>=16&&x<32)||(x>=128&&x<144):(x<16||x>=144))&&y>=88&&y<104)||
 (!ILLUSTRATED&&(SOFT_DEPTH?(x>=64&&x<96&&y>=112&&y<120):(x>=(TIGHT?24:16)&&x<(TIGHT?136:144)&&y>=112&&y<128)))||
 (x>=64&&x<96&&y>=128);
const speedIndices=Array.from({length:H},(_,y)=>Array.from({length:W},(_,x)=>speedStatic(x,y)?0:speedPattern[y%16][x%32]));
const logo=JSON.parse(fs.readFileSync(path.join(ROOT,'artwork/fonts/futnet-legends-title-v1/title.json')));
const font=sliceFont(decodePng(fs.readFileSync(path.join(ROOT,'artwork/fonts/font-sheet.png'))),FONTS.find(f=>f.name==='compact'));
const modes=[{id:'story',label:'STORY MODE',color:[56,136,160]},{id:'exhibition',label:'EXHIBITION',color:[112,152,184]},{id:'mini-games',label:'MINI GAMES',color:[216,144,40]},{id:'options',label:'OPTIONS',color:[96,136,176]}];
const compiledIcons=ILLUSTRATED?modes.map(m=>JSON.parse(fs.readFileSync(path.join(ROOT,`artwork/menus/carousel-icons-v1/native-40/${m.id}.json`)))):[];
function sprite(w=32,h=32){return {width:w,height:h,rows:Array.from({length:h},()=>Array(w).fill(0))};}
function point(s,x,y,v){if(x>=0&&x<s.width&&y>=0&&y<s.height)s.rows[y][x]=v;}
function rect(s,x,y,w,h,v){for(let j=0;j<h;j++)for(let i=0;i<w;i++)point(s,x+i,y+j,v);}
function polygon(s,ps,v){for(let y=0;y<s.height;y++)for(let x=0;x<s.width;x++){
 let hit=false;for(let i=0,j=ps.length-1;i<ps.length;j=i++){
  const [xi,yi]=ps[i],[xj,yj]=ps[j];if((yi>y+.5)!==(yj>y+.5)&&x+.5<(xj-xi)*(y+.5-yi)/(yj-yi)+xi)hit=!hit;
 }if(hit)point(s,x,y,v);
}}
function circle(s,cx,cy,r,v){for(let y=0;y<s.height;y++)for(let x=0;x<s.width;x++)if((x-cx)**2+(y-cy)**2<=r*r)point(s,x,y,v);}
function line(s,x0,y0,x1,y1,v){const n=Math.max(Math.abs(x1-x0),Math.abs(y1-y0));for(let i=0;i<=n;i++)point(s,Math.round(x0+(x1-x0)*i/n),Math.round(y0+(y1-y0)*i/n),v);}
const icons=modes.map(()=>sprite());
{
 const s=icons[0];
 // Campus building: broad lit facade, shaded side, overlapping roof and steps.
 polygon(s,[[4,11],[21,13],[29,10],[29,25],[21,29],[4,25]],1);
 polygon(s,[[5,12],[21,14],[21,27],[5,24]],3);
 polygon(s,[[22,14],[28,11],[28,24],[22,27]],2);
 polygon(s,[[1,10],[13,2],[31,9],[21,15]],1);
 polygon(s,[[3,10],[13,4],[28,9],[21,13]],2);line(s,4,9,13,4,3);
 for(const [x,y]of [[7,14],[14,15]]){rect(s,x,y,4,4,1);rect(s,x+1,y+1,2,2,2);}
 rect(s,12,21,5,5,1);rect(s,13,22,1,3,2);
 polygon(s,[[8,26],[19,28],[26,26],[26,28],[19,31],[8,29]],1);
 line(s,9,27,19,29,3);line(s,19,29,25,27,2);
 rect(s,13,0,1,4,3);rect(s,14,0,5,2,2);
}
{
 const s=icons[1];circle(s,16,14,13,1);circle(s,16,14,12,3);
 for(let y=3;y<27;y++)for(let x=3;x<29;x++)if((x-16)**2+(y-14)**2<=144&&x+y>34)point(s,x,y,2);
 polygon(s,[[13,9],[19,10],[21,15],[16,19],[11,15]],1);
 polygon(s,[[8,3],[13,2],[12,6],[8,8],[5,7]],1);
 polygon(s,[[26,8],[29,13],[26,16],[23,13]],1);
 polygon(s,[[23,23],[19,27],[16,24],[18,21]],1);
 polygon(s,[[4,17],[8,19],[8,23],[5,23]],1);
 line(s,12,6,14,9,1);line(s,21,14,24,13,1);line(s,16,19,18,22,1);line(s,8,19,11,15,1);
 line(s,7,9,9,6,3);polygon(s,[[3,28],[21,28],[29,25],[27,29],[10,32],[2,30]],2);
 line(s,6,28,19,28,3);
}
{
 const s=icons[2];
 polygon(s,[[2,5],[10,5],[10,16],[7,18],[3,15]],1);polygon(s,[[4,7],[8,7],[8,14],[6,15],[4,13]],2);
 polygon(s,[[22,5],[30,5],[29,15],[25,18],[22,16]],1);polygon(s,[[24,7],[28,7],[27,13],[25,15],[24,14]],2);
 polygon(s,[[8,2],[24,2],[23,16],[19,21],[13,21],[9,16]],1);
 polygon(s,[[10,4],[22,4],[21,15],[18,19],[14,19],[11,15]],2);
 rect(s,10,3,13,2,3);line(s,11,5,12,14,3);rect(s,14,21,4,5,2);rect(s,14,21,1,4,3);
 polygon(s,[[8,26],[24,26],[26,31],[6,31]],1);rect(s,9,27,14,2,3);rect(s,8,29,16,1,2);
 polygon(s,[[16,7],[17,10],[20,10],[18,12],[19,15],[16,13],[13,15],[14,12],[12,10],[15,10]],1);
}
{
 const s=icons[3];
 for(const ps of [[[12,0],[20,0],[21,9],[11,9]],[[24,3],[29,8],[23,14],[18,9]],[[31,12],[31,20],[23,21],[23,11]],[[29,24],[24,29],[18,23],[23,18]],[[20,31],[12,31],[11,23],[21,23]],[[8,29],[3,24],[9,18],[14,23]],[[0,20],[0,12],[9,11],[9,21]],[[3,8],[8,3],[14,9],[9,14]]])polygon(s,ps,1);
 circle(s,16,16,12,1);circle(s,16,15,10,2);
 for(const [x,y,w,h]of [[14,1,4,6],[26,14,5,4],[14,26,4,5],[1,14,5,4]])rect(s,x,y,w,h,2);
 line(s,8,8,12,5,3);line(s,13,4,18,4,3);rect(s,14,1,4,1,3);
 circle(s,16,15,5,1);circle(s,15,14,3,3);circle(s,16,15,2,2);
}
if(SOFT_DEPTH){
 // Story art is front-facing rather than an isometric building/card.
 const s=icons[0];s.rows.forEach(row=>row.fill(0));
 polygon(s,[[3,11],[16,3],[29,11]],1);polygon(s,[[6,10],[16,5],[26,10]],2);
 rect(s,6,11,21,17,1);rect(s,7,12,19,14,3);
 for(const x of [9,19]){rect(s,x,15,4,4,1);rect(s,x+1,16,2,2,2);}
 rect(s,13,21,7,6,1);rect(s,14,22,2,4,2);
 rect(s,5,28,24,2,1);rect(s,7,28,20,1,3);
 // Ball remains a clean flat emblem instead of a sphere on an extruded plinth.
 for(let y=0;y<32;y++)for(let x=0;x<32;x++){
  if(y>=28)icons[1].rows[y][x]=0;
  else if(icons[1].rows[y][x]===2)icons[1].rows[y][x]=3;
 }
 // Bake a two-pixel offset silhouette into the same three-color sprite. No
 // extra shadow OBJ or additional palette is required for this shallow depth.
 for(const icon of icons){
  const small=sprite(),shadow=sprite();
  for(let y=0;y<28;y++)for(let x=0;x<28;x++)small.rows[y+1][x+1]=icon.rows[Math.floor(y*32/28)][Math.floor(x*32/28)];
  for(let y=0;y<32;y++)for(let x=0;x<32;x++)if(small.rows[y][x])point(shadow,x+2,y+2,1);
  for(let y=0;y<32;y++)for(let x=0;x<32;x++)if(small.rows[y][x])shadow.rows[y][x]=small.rows[y][x];
  icon.rows=shadow.rows;
 }
}
const generic=sprite(16,24);
polygon(generic,[[2,4],[8,0],[14,3],[14,20],[8,24],[2,20]],1);
polygon(generic,[[3,5],[8,2],[8,21],[3,18]],2);
polygon(generic,[[9,3],[12,4],[12,19],[9,21]],1);
line(generic,8,2,8,21,3);line(generic,3,5,7,3,3);
if(SOFT_DEPTH){
 generic.rows.forEach(row=>row.fill(0));
 circle(generic,9,12,7,1);circle(generic,7,10,7,1);circle(generic,7,10,6,2);
 line(generic,4,5,8,5,3);
}
const genericPalette=[[0,0,0],D,SOFT_DEPTH?[56,80,112]:[96,128,160],SOFT_DEPTH?[96,120,152]:C];
const genericProfiles=[8,12,16].map(width=>{
 const s=sprite(16,24),offset=(16-width)/2;
 for(let y=0;y<24;y++)for(let x=0;x<width;x++)s.rows[y][offset+x]=generic.rows[y][Math.floor(x*16/width)];
 return s;
});
const widthText=str=>[...str].reduce((n,ch)=>n+(ch===' '?4:font.glyphs[font.chars.get(ch)].w+1),0)-1;
const hoverOffsets=[0,-1,-1,-2,-2,-1,-1,0,0,1,1,2,2,1,1,0];
function bubbleRaster(label,dy=0){
 const width=80,height=32,bx=8,by=7+dy,bw=64,bh=16,mask=Array(width*height).fill(false),pixels=Array(width*height).fill(0);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const rx=x-bx,ry=y-by,xx=Math.max(4,Math.min(bw-5,rx)),yy=Math.max(4,Math.min(bh-5,ry));
  const body=rx>=0&&rx<bw&&ry>=0&&ry<bh&&(rx-xx)**2+(ry-yy)**2<=16;
  // Tail overlaps the body before outlining, so there can be no divider/gap.
  const tail=ry>=13&&ry<=21&&Math.abs(x-40)<=Math.floor((21-ry)/2);
  mask[y*width+x]=body||tail;
 }
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(mask[y*width+x]){
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)if(x+i>=0&&x+i<width&&y+j>=0&&y+j<height)pixels[(y+j)*width+x+i]=2;
 }
 for(let i=0;i<mask.length;i++)if(mask[i])pixels[i]=1;
 let ox=Math.floor((width-widthText(label))/2);
 for(const ch of label){if(ch===' '){ox+=4;continue;}const g=font.glyphs[font.chars.get(ch)];
  g.rows.forEach((row,y)=>{for(let x=0;x<g.w;x++)if((row>>(14-x*2))&3)pixels[(by+4+y)*width+ox+x]=2;});ox+=g.w+1;
 }
 for(let y=by+11;y<=by+21;y++)assert.equal(pixels[y*width+40],1,'Bubble body and tail must share one uninterrupted fill');
 assert.equal(pixels[by*width+bx],0,'Rounded corner must remain clear');
 return{width,height,pixels,x:40,y:40};
}
function render(selected,progress=0,transition=false,palettePhase=0,hoverPhase=0){
 const rgb=Buffer.alloc(W*H*3);for(let i=0;i<W*H;i++)rgb.set(N,i*3);
 if(SPEED_LINES)for(let y=0;y<H;y++)for(let x=0;x<W;x++)rgb.set(speedPalettes[palettePhase%6][speedIndices[y][x]],(y*W+x)*3);
 const put=(x,y,c)=>{if(x>=0&&x<W&&y>=0&&y<H)rgb.set(c,(y*W+x)*3);};
 const box=(x,y,w,h,c)=>{for(let j=0;j<h;j++)for(let i=0;i<w;i++)put(x+i,y+j,c);};
 if(!SPEED_LINES)for(let y=0;y<45;y++)for(let x=0;x<W;x++)if((x+y*2)%48<2)put(x,y,D);
 for(let y=0;y<logo.height;y++)for(let x=0;x<logo.width;x++){
  const cell=(y>>3)*20+(x>>3),v=+logo.tiles[logo.map[cell]][y&7][x&7];if(v)put(x,y,logo.palette[v]);
 }
 // Perspective is conveyed by stage/shadows, size and faceted side silhouettes.
 if(!ILLUSTRATED){
  const stageWidth=SOFT_DEPTH?28:TIGHT?104:126,stageHalf=stageWidth/2,stageHeight=SOFT_DEPTH?4:11;
  for(let y=0;y<stageHeight;y++)for(let x=0;x<stageWidth;x++)if(((x-stageHalf)/stageHalf)**2+((y-stageHeight/2)/(stageHeight/2))**2<=1)put(80-stageHalf+x,113+y,D);
  if(!SOFT_DEPTH)for(let y=0;y<4;y++)for(let x=0;x<38;x++)if(((x-19)/19)**2+((y-2)/2)**2<=1)put(61+x,112+y,B);
 }
 const draw=(s,cx,oy,palette,mirror=false,width=s.width)=>{
  for(let y=0;y<s.height;y++)for(let x=0;x<width;x++){
   let sx=Math.min(s.width-1,Math.floor(x*s.width/width));if(mirror)sx=s.width-1-sx;
   const v=s.rows[y][sx];if(v)put(Math.round(cx-width/2)+x,oy+y,palette[v]);
  }
 };
 const drawFocused=(index,cx)=>{
  if(!ILLUSTRATED){draw(icons[index],cx,77,[[0,0,0],D,modes[index].color,C]);return;}
  const icon=compiledIcons[index];assert.equal(cx,80,'Illustrated BG icon appears only in its aligned focus slot');
  for(let y=0;y<48;y++)for(let x=0;x<48;x++)if(icon.alpha[y*48+x]){
   const cell=(y>>3)*6+(x>>3),v=+icon.tiles[icon.map[cell]][y&7][x&7];
   put(56+x,72+y,icon.palettes[icon.attributes[cell]][v]);
  }
 };
 if(!transition){
  draw(generic,80-carouselStep,84,genericPalette,false);draw(generic,80+carouselStep,84,genericPalette,true);
  drawFocused(selected,80);
 }else{
  const eased=progress*progress*(3-2*progress),offset=eased*carouselStep;
  const positions=[-1,0,1,2].map(slot=>({slot,cx:80+slot*carouselStep-offset}));
  const visible=TIGHT?positions.sort((a,b)=>Math.abs(a.cx-80)-Math.abs(b.cx-80)).slice(0,3).reverse():positions;
  for(const {slot,cx}of visible){
   if(cx<-8||cx>168)continue;
   const centerDistance=Math.abs(cx-80),index=(selected+slot+4)%4;
   if(centerDistance<7&&(!ILLUSTRATED||progress===0||progress===1)){drawFocused(index,cx);}
   else draw(genericProfiles[TIGHT?(centerDistance>40||centerDistance<18?0:centerDistance<30?1:2):(centerDistance<24?0:centerDistance<40?1:2)],cx,82+Math.round(Math.min(3,centerDistance/20)),genericPalette,cx>80);
  }
 }
 const focus=transition&&progress>.5?(selected+1)%4:selected;
 // A rounded speech balloon appears only when an icon is front-facing/focused.
 if(!transition||progress===1||(!FLOATING_BUBBLE&&progress===0)){
  if(FLOATING_BUBBLE){
   const bubble=bubbleRaster(modes[focus].label,hoverOffsets[hoverPhase%hoverOffsets.length]),pal=[N,C,D];
   for(let y=0;y<bubble.height;y++)for(let x=0;x<bubble.width;x++)if(bubble.pixels[y*bubble.width+x])put(bubble.x+x,bubble.y+y,pal[bubble.pixels[y*bubble.width+x]]);
  }else{
  const text=modes[focus].label,bw=Math.max(64,widthText(text)+16),bx=Math.floor((W-bw)/2),by=49;
  box(bx+2,by,bw-4,1,D);box(bx+1,by+1,bw-2,15,D);box(bx+2,by+2,bw-4,12,C);
  for(let y=0;y<6;y++){const half=4-Math.floor(y/2);box(80-half,by+16+y,half*2+1,1,D);if(half>1)box(81-half,by+16+y,half*2-1,1,C);}
  let ox=Math.floor((W-widthText(text))/2);
  for(const ch of text){if(ch===' '){ox+=4;continue;}const g=font.glyphs[font.chars.get(ch)];g.rows.forEach((row,y)=>{for(let x=0;x<g.w;x++)if((row>>(14-x*2))&3)put(ox+x,by+4+y,D);});ox+=g.w+1;}
  }
 }
 // Direction arrows and position pips; there are no option labels under icons.
 for(let y=0;y<9;y++){
  const dx=Math.abs(y-4),left=TIGHT?17:7,right=TIGHT?142:152;
  put(left+dx,88+y,C);put(left+1+dx,88+y,C);put(right-dx,88+y,C);put(right-1-dx,88+y,C);
 }
 for(let i=0;i<4;i++){box(65+i*8,134,4,3,i===focus?G:B);if(i===focus)put(66+i*8,133,C);}
 return rgb;
}
fs.mkdirSync(OUT,{recursive:true});
const animationDir=path.join(ROOT,FLOATING_BUBBLE?'build/carousel-hover-preview':ILLUSTRATED?'build/carousel-illustrated-preview':SOFT_DEPTH?'build/carousel-soft-menu-preview':TIGHT?'build/carousel-tight-menu-preview':SPEED_LINES?'build/carousel-speed-menu-preview':'build/carousel-menu-preview');fs.mkdirSync(animationDir,{recursive:true});
const idleImages=[],animations=[];
const cycleFrames=FLOATING_BUBBLE?48:SPEED_LINES?24:22;
for(let i=0;i<4;i++){
 const rgb=render(i);const png=encodePng(rgb,{width:W,height:H});idleImages.push('data:image/png;base64,'+png.toString('base64'));
 fs.writeFileSync(path.join(OUT,`${modes[i].id}-1x.png`),png);fs.writeFileSync(path.join(OUT,`${modes[i].id}-4x.png`),encodePng(rgb,{width:W,height:H,scale:4}));
 const frames=[];
 for(let f=0;f<16;f++){
  const frame=render(i,f/15,true,SPEED_LINES?Math.floor((i*cycleFrames+f)/2)%6:0),p=encodePng(frame,{width:W,height:H});frames.push('data:image/png;base64,'+p.toString('base64'));
  fs.writeFileSync(path.join(animationDir,`frame-${String(i*cycleFrames+f).padStart(3,'0')}.png`),encodePng(frame,{width:W,height:H,scale:4}));
 }
 for(let f=16;f<cycleFrames;f++)fs.writeFileSync(path.join(animationDir,`frame-${String(i*cycleFrames+f).padStart(3,'0')}.png`),encodePng(render((i+1)%4,0,false,SPEED_LINES?Math.floor((i*cycleFrames+f)/2)%6:0,FLOATING_BUBBLE?Math.floor((f-16)/2)%16:0),{width:W,height:H,scale:4}));
 animations.push(frames);
}
function tiles(s){
 const rows=s.rows.map(r=>r.join('')),height=Math.ceil(s.height/16)*16;
 return Array.from({length:Math.ceil(s.width/8)},(_,column)=>Array.from({length:height/8},(_,ty)=>Array.from({length:8},(_,y)=>rows[ty*8+y]?.slice(column*8,column*8+8).padEnd(8,'0')??'00000000'))).flat();
}
function encodeSprites(sprites){
 const expected=sprites.flatMap(s=>tiles(s)),binary=Buffer.from(expected.flatMap(t=>asciiTile(t)));
 for(let t=0;t<expected.length;t++)for(let y=0;y<8;y++)for(let x=0;x<8;x++){
  const off=t*16+y*2,b=7-x;assert.equal(((binary[off]>>b)&1)|(((binary[off+1]>>b)&1)<<1),+expected[t][y][x]);
 }
 return binary;
}
for(let i=0;i<4;i++){
 if(ILLUSTRATED){
  for(const extension of ['2bpp','tilemap.bin','attributes.bin','palettes.bin','json','png'])fs.copyFileSync(path.join(ROOT,`artwork/menus/carousel-icons-v1/native-40/${modes[i].id}.${extension}`),path.join(OUT,`${modes[i].id}-icon.${extension}`));
 }else fs.writeFileSync(path.join(OUT,`${modes[i].id}-icon.2bpp`),encodeSprites([icons[i]]));
}
fs.writeFileSync(path.join(OUT,'side-transition.2bpp'),encodeSprites([generic]));
fs.writeFileSync(path.join(OUT,'side-transition-profiles.2bpp'),encodeSprites(genericProfiles));
fs.writeFileSync(path.join(OUT,'transition-profiles.json'),JSON.stringify({canvasWidth:16,canvasHeight:24,hardwareHeight:32,widths:[8,12,16],palette:genericPalette,profiles:genericProfiles.map(s=>s.rows.map(r=>r.join('')))},null,2)+'\n');
fs.writeFileSync(path.join(OUT,'icons.json'),JSON.stringify({modes:modes.map((m,i)=>({...m,width:32,height:32,palette:[[0,0,0],D,m.color,C],rows:icons[i].rows.map(r=>r.join(''))})),side:{width:16,height:24,palette:genericPalette,rows:generic.rows.map(r=>r.join(''))},transparentIndex:0,tileOrder:'8x8 columns; two vertically adjacent tiles form each 8x16 object',note:'Only focused mode needs its real icon tiles; side silhouettes are shared.'},null,2)+'\n');
if(ILLUSTRATED)fs.writeFileSync(path.join(OUT,'icons.json'),JSON.stringify({modes:modes.map(m=>({id:m.id,file:`${m.id}-icon.json`})),focus:{x:56,y:72,width:48,height:48,contentSize:40,renderAs:'Static BG tiles only while settled'},sideSource:'transition-profiles.json',note:'Four local BG palettes per full icon; not the previous single-palette OBJ format.'},null,2)+'\n');
const report={width:W,height:H,modeCount:4,iconSize:'32x32',sideSize:'16x24 padded to 16x32',realIconBytesEach:256,sharedSideBytes:128,sharedProfileBytes:384,loadedIconBytesWithTransitionProfiles:640,transition:'Three shared pre-baked generic profiles; unscaled real mode art appears near center; bubble hides while moving',status:'Native-resolution interactive art prototype; no game routes or hardware renderer changed'};
if(TIGHT)report.layout={iconCenters:[44,80,116],step:36,previousStep:48,stageWidth:104,previousStageWidth:126,arrows:'10 pixels inward',visibleIcons:3};
if(SOFT_DEPTH){report.depth='Flat front-facing emblems with a two-pixel baked shadow; small dim round silhouettes replace the faceted side slabs';report.layout.stageWidth=28;}
if(ILLUSTRATED){report.depth='High-resolution illustrated masters reduced with tile-aware palette packing; focused art is static BG, moving states use shared silhouettes';report.layout.stageWidth=0;report.iconSize='40x40 content in a 48x48 aligned BG slot';report.realIconBytesEach=Object.fromEntries(compiledIcons.map(i=>[i.id,i.tiles.length*16]));report.focusIconBgPalettes=4;report.loadedIconBytesWithTransitionProfiles=Math.max(...compiledIcons.map(i=>i.tiles.length*16))+384;}
if(FLOATING_BUBBLE)report.bubble={roundedRadius:4,tail:'Unioned into the body before outlining',hoverOffsets,stepMs:125,cycleMs:2000,amplitude:2};
fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
fs.writeFileSync(path.join(OUT,'preview.html'),`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Futnet Legends — icon carousel</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;background:#101828;color:#f8f0d0;font:15px system-ui;text-align:center}#screen{position:relative;width:min(90vw,640px);aspect-ratio:160/144}img{width:100%;height:100%;image-rendering:pixelated}button{position:absolute;top:52%;height:34%;width:19%;background:transparent;border:0;cursor:pointer}button:focus-visible{outline:2px solid #f0b840}#left{left:0}#right{right:0}#select{left:32%;width:36%}p{font-size:14px;max-width:40em;margin:16px auto}small{color:#9aaac0}</style><main><div id="screen"><img id="image" alt="Icon carousel"><button id="left" aria-label="Previous mode"></button><button id="select" aria-label="Select focused mode"></button><button id="right" aria-label="Next mode"></button></div><p>Left / right to rotate. A / Enter selects the focused icon.</p><small id="status" aria-live="polite">Art prototype — game modes are not connected.</small></main><script>const idle=${JSON.stringify(idleImages)},animations=${JSON.stringify(animations)},names=${JSON.stringify(modes.map(m=>m.label))};let selected=0,busy=false;const image=document.querySelector('#image'),status=document.querySelector('#status');function draw(){image.src=idle[selected];image.alt=names[selected]+' focused';}async function rotate(direction){if(busy)return;busy=true;const base=direction>0?selected:(selected+3)%4;let frames=animations[base];if(direction<0)frames=[...frames].reverse();for(const frame of frames){image.src=frame;await new Promise(r=>setTimeout(r,30));}selected=(selected+direction+4)%4;busy=false;draw();}function choose(){if(!busy)status.textContent=names[selected]+' selected — preview only; game route not connected.';}document.querySelector('#left').onclick=()=>rotate(-1);document.querySelector('#right').onclick=()=>rotate(1);document.querySelector('#select').onclick=choose;addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();rotate(e.key==='ArrowRight'?1:-1)}if(e.key==='Enter'||e.key.toLowerCase()==='a'){e.preventDefault();choose()}});let touchStart;image.addEventListener('touchstart',e=>touchStart=e.touches[0].clientX,{passive:true});image.addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-touchStart;if(Math.abs(dx)>25)rotate(dx<0?1:-1)},{passive:true});draw();</script></html>`);
if(SPEED_LINES){
 const dictionary=[],map=[],keys=new Map();
 for(let ty=0;ty<18;ty++)for(let tx=0;tx<20;tx++){
  const rows=Array.from({length:8},(_,y)=>speedIndices[ty*8+y].slice(tx*8,tx*8+8).join('')),key=rows.join('');
  if(!keys.has(key)){keys.set(key,dictionary.length);dictionary.push(rows);}map.push(keys.get(key));
 }
 const binary=Buffer.from(dictionary.flatMap(t=>asciiTile(t)));
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const off=map[(y>>3)*20+(x>>3)]*16+(y&7)*2,b=7-(x&7);
  assert.equal(((binary[off]>>b)&1)|(((binary[off+1]>>b)&1)<<1),speedIndices[y][x]);
 }
 for(const p of speedPalettes)for(const c of p)for(const v of c)assert.ok(v>=0&&v<=248&&v%8===0);
 const paletteBytes=Buffer.from(speedPalettes.flatMap(p=>p.flatMap(([r,g,b])=>{const v=(r>>3)|((g>>3)<<5)|((b>>3)<<10);return[v&255,v>>8];})));
 fs.writeFileSync(path.join(OUT,'speed-lines.2bpp'),binary);
 fs.writeFileSync(path.join(OUT,'speed-lines.tilemap.bin'),Buffer.from(map));
 fs.writeFileSync(path.join(OUT,'speed-lines.palettes.bin'),paletteBytes);
 fs.writeFileSync(path.join(OUT,'speed-lines.json'),JSON.stringify({width:W,height:H,patternWidth:32,patternHeight:16,pattern:speedPattern,tiles:dictionary,map,paletteFrames:speedPalettes,phaseMs:125,stableIndex:0,cyclingIndices:[1,2,3],note:'Static tile data and map; one dedicated BG palette changes. UI islands use separate fixed palettes.'},null,2)+'\n');
 // Assert the actual rendered foreground stays unchanged across palette phases.
 const initial=render(0,0,false,0);
 for(let phase=1;phase<6;phase++){
  const next=render(0,0,false,phase);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(speedStatic(x,y)||
   (x>=64&&x<96&&y>=77&&y<109&&icons[0].rows[y-77][x-64])){
    const offset=(y*W+x)*3;assert.deepEqual([...next.subarray(offset,offset+3)],[...initial.subarray(offset,offset+3)]);
  }
 }
 const idlePhases=modes.map((_,i)=>Array.from({length:6*(FLOATING_BUBBLE?16:1)},(_,p)=>'data:image/png;base64,'+encodePng(render(i,0,false,p%6,Math.floor(p/6)),{width:W,height:H}).toString('base64')));
 const motionPhases=modes.map((_,i)=>Array.from({length:16},(_,f)=>speedPalettes.map((_,p)=>'data:image/png;base64,'+encodePng(render(i,f/15,true,p),{width:W,height:H}).toString('base64'))));
 const speedDir=path.join(ROOT,FLOATING_BUBBLE?'build/palette-hover-preview':ILLUSTRATED?'build/palette-speed-illustrated-preview':SOFT_DEPTH?'build/palette-speed-soft-preview':TIGHT?'build/palette-speed-tight-preview':'build/palette-speed-preview');fs.mkdirSync(speedDir,{recursive:true});
 for(let f=0;f<(FLOATING_BUBBLE?96:24);f++)fs.writeFileSync(path.join(speedDir,`frame-${String(f).padStart(2,'0')}.png`),encodePng(render(0,0,false,Math.floor(f/2)%6,FLOATING_BUBBLE?Math.floor(f/2)%16:0),{width:W,height:H,scale:4}));
 report.background={pattern:'One fixed 32x16 diagonal speed-line pattern',tiles:dictionary.length,tileBytes:binary.length,palettePhases:6,paletteRomBytes:paletteBytes.length,paletteUpdateBytes:8,phaseMs:125,tileUploadsDuringAnimation:0,validation:'Packed background round-trip; RGB555 colors; logo, bubble and center icon unchanged through all phases'};
 fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
 fs.writeFileSync(path.join(OUT,'preview.html'),`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Futnet Legends — palette speed lines</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;background:#101828;color:#f8f0d0;font:15px system-ui;text-align:center}#screen{position:relative;width:min(90vw,640px);aspect-ratio:160/144}img{width:100%;height:100%;image-rendering:pixelated}button{position:absolute;top:52%;height:34%;width:19%;background:transparent;border:0;cursor:pointer}button:focus-visible{outline:2px solid #f0b840}#left{left:0}#right{right:0}#select{left:32%;width:36%}p{font-size:14px;margin:16px auto}small{color:#9aaac0}</style><main><div id="screen"><img id="image" alt="Icon carousel"><button id="left" aria-label="Previous mode"></button><button id="select" aria-label="Select focused mode"></button><button id="right" aria-label="Next mode"></button></div><p>Left / right to rotate. A / Enter selects.</p><small id="status" aria-live="polite">Palette-cycle background preview — game modes are not connected.</small></main><script>const idle=${JSON.stringify(idlePhases)},motion=${JSON.stringify(motionPhases)},names=${JSON.stringify(modes.map(m=>m.label))};let selected=0,phase=0,hover=0,busy=false,motionStep=-1,motionBase=0;const image=document.querySelector('#image'),status=document.querySelector('#status');function draw(){image.src=motionStep<0?idle[selected][hover*6+phase]:motion[motionBase][motionStep][phase];image.alt=names[selected]+' focused'}function tick(){phase=(phase+1)%6;if(!busy)hover=(hover+1)%${FLOATING_BUBBLE?16:1};draw()}setInterval(tick,125);async function rotate(direction){if(busy)return;busy=true;motionBase=direction>0?selected:(selected+3)%4;for(let f=0;f<16;f++){motionStep=direction>0?f:15-f;draw();await new Promise(r=>setTimeout(r,30))}selected=(selected+direction+4)%4;hover=0;motionStep=-1;busy=false;draw()}function choose(){if(!busy)status.textContent=names[selected]+' selected — preview only; game route not connected.'}document.querySelector('#left').onclick=()=>rotate(-1);document.querySelector('#right').onclick=()=>rotate(1);document.querySelector('#select').onclick=choose;addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();rotate(e.key==='ArrowRight'?1:-1)}if(e.key==='Enter'||e.key.toLowerCase()==='a'){e.preventDefault();choose()}});let start;image.addEventListener('touchstart',e=>start=e.touches[0].clientX,{passive:true});image.addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-start;if(Math.abs(dx)>25)rotate(dx<0?1:-1)},{passive:true});draw();</script></html>`);
}
if(FLOATING_BUBBLE){
 const dictionary=[],lookup=new Map(),poses=[];
 for(const mode of modes)for(const offset of [...new Set(hoverOffsets)]){
  const bubble=bubbleRaster(mode.label,offset),map=[];
  for(let ty=0;ty<4;ty++)for(let tx=0;tx<10;tx++){
   const rows=Array.from({length:8},(_,y)=>bubble.pixels.slice((ty*8+y)*80+tx*8,(ty*8+y)*80+tx*8+8).join('')),key=rows.join('');
   if(!lookup.has(key)){lookup.set(key,dictionary.length);dictionary.push(rows);}map.push(lookup.get(key));
  }
  poses.push({id:mode.id,offset,map});
 }
 // ROM dictionary indices are not VRAM tile IDs. Upload/remap the current
 // 40-tile pose into a reserved BG region when integrating the renderer.
 assert.ok(poses.every(p=>p.map.length===40));
 const data=Buffer.from(dictionary.flatMap(t=>asciiTile(t)));
 for(const pose of poses){const expected=bubbleRaster(modes.find(m=>m.id===pose.id).label,pose.offset).pixels;
  for(let y=0;y<32;y++)for(let x=0;x<80;x++){
   const off=pose.map[(y>>3)*10+(x>>3)]*16+(y&7)*2,b=7-(x&7);
   assert.equal(((data[off]>>b)&1)|(((data[off+1]>>b)&1)<<1),expected[y*80+x]);
  }
 }
 fs.writeFileSync(path.join(OUT,'bubble-hover.2bpp'),data);
 fs.writeFileSync(path.join(OUT,'bubble-hover.json'),JSON.stringify({x:40,y:40,width:80,height:32,mapWidth:10,mapHeight:4,palette:[N,C,D,B],tiles:dictionary,poses,hoverOffsets,phaseMs:125,cycleMs:2000,bodyRadius:4,tail:'Unioned with rounded body before outline',note:'Maps contain ROM dictionary indices, not byte VRAM IDs. Upload/remap each current 40-tile pose into a reserved BG region during integration.'},null,2)+'\n');
 report.bubble.uniqueTiles=dictionary.length;report.bubble.tileBytes=data.length;report.bubble.poseCount=poses.length;
 fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
}
console.log(JSON.stringify(report));
