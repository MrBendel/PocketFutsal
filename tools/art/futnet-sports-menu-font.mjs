// Original native lettering for Futnet Legends: rounded athletic block caps.
// These masks are authored here, not derived from the inherited font sheet.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {encodePng} from '../../harness/node.mjs';
import {asciiTile} from '../tile-art.mjs';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const OUT=path.join(ROOT,'artwork/fonts/sports-menu-v1');
function write(name,data){const p=path.join(OUT,name),b=Buffer.isBuffer(data)?data:Buffer.from(data);if(!fs.existsSync(p)||!fs.readFileSync(p).equals(b))fs.writeFileSync(p,b);}
// Six-column body masks; extended stem rows below make full-height 16px caps.
const masks={
 A:['001100','011110','110011','110011','110011','111111','111111','110011','110011','110011','110011'],
 B:['111100','111110','110011','110011','111110','111110','110011','110011','110011','111110','111100'],
 C:['001110','011111','110001','110000','110000','110000','110000','110000','110001','011111','001110'],
 D:['111100','111110','110011','110011','110011','110011','110011','110011','110011','111110','111100'],
 E:['011111','111111','110000','110000','111110','111110','110000','110000','110000','111111','011111'],
 F:['011111','111111','110000','110000','111110','111110','110000','110000','110000','110000','110000'],
 G:['001110','011111','110001','110000','110000','110111','110111','110011','110011','011111','001110'],
 H:['110011','110011','110011','110011','111111','111111','110011','110011','110011','110011','110011'],
 I:['1111','1111','0110','0110','0110','0110','0110','0110','0110','1111','1111'],
 J:['001111','001111','000011','000011','000011','000011','000011','110011','110011','011110','001100'],
 K:['110011','110011','110110','111100','111000','111000','111100','110110','110011','110011','110011'],
 L:['110000','110000','110000','110000','110000','110000','110000','110000','110000','111111','011111'],
 M:['110011','111111','111111','110011','110011','110011','110011','110011','110011','110011','110011'],
 N:['110011','111011','111011','111011','111111','111111','110111','110111','110111','110011','110011'],
 O:['001100','011110','110011','110011','110011','110011','110011','110011','110011','011110','001100'],
 P:['111100','111110','110011','110011','110011','111110','111100','110000','110000','110000','110000'],
 Q:['001100','011110','110011','110011','110011','110011','110011','110011','110111','011110','001111'],
 R:['111100','111110','110011','110011','110011','111110','111100','110110','110011','110011','110011'],
 S:['001110','011111','110001','110000','011000','001100','000110','000011','100011','111110','011100'],
 T:['111111','111111','001100','001100','001100','001100','001100','001100','001100','001100','001100'],
 U:['110011','110011','110011','110011','110011','110011','110011','110011','110011','011110','001100'],
 V:['110011','110011','110011','110011','110011','110011','110011','011110','011110','001100','001100'],
 W:['110011','110011','110011','110011','110011','110011','110011','110011','111111','111111','010010'],
 X:['110011','110011','110011','011110','001100','001100','001100','011110','110011','110011','110011'],
 Y:['110011','110011','110011','110011','011110','001100','001100','001100','001100','001100','001100'],
 Z:['111111','111111','000011','000110','000110','001100','011000','011000','110000','111111','111111'],
 '0':['001100','011110','110011','110111','110111','111111','111011','111011','110011','011110','001100'],
 '1':['0110','1110','1110','0110','0110','0110','0110','0110','0110','1111','1111'],
 '2':['011110','111111','100011','000011','000110','001100','011000','110000','110000','111111','111111'],
 '3':['111110','111111','000011','000011','001110','001110','000011','000011','000011','111111','111110'],
 '4':['000110','001110','011110','110110','110110','110110','111111','111111','000110','000110','000110'],
 '5':['111111','111111','110000','110000','111110','111111','000011','000011','000011','111111','111110'],
 '6':['001110','011110','110000','110000','111110','111111','110011','110011','110011','011110','001100'],
 '7':['111111','111111','000011','000110','000110','001100','001100','011000','011000','011000','011000'],
 '8':['001100','011110','110011','110011','011110','011110','110011','110011','110011','011110','001100'],
 '9':['001100','011110','110011','110011','110011','111111','011111','000011','000011','011110','011100'],
 '!':['11','11','11','11','11','11','11','00','00','11','11'],
 '?':['011110','111111','100011','000011','000110','001100','001100','000000','000000','001100','001100'],
 '-':['0000','0000','0000','0000','1111','1111','0000','0000','0000','0000','0000'],
 '.':['00','00','00','00','00','00','00','00','00','11','11'],
 ':':['00','00','11','11','00','00','00','11','11','00','00'],
 '/':['000011','000011','000110','000110','001100','001100','011000','011000','110000','110000','110000'],
};
export function sportsFont(){
 const order='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?-.:/';
 const glyphs=[...order].map(ch=>{
  const body=masks[ch].flatMap((row,y)=>y===3||y===7?[row,row]:[row]),width=body[0].length+2,pixels=Array.from({length:16},()=>Array(width).fill(0));
  assert.equal(body.length,13);assert.ok(width<=8);
  for(let y=0;y<body.length;y++)for(let x=0;x<body[y].length;x++)if(body[y][x]==='1'){
   // Four-neighbor outline gives softly clipped corners without noisy diagonals.
   for(const [dx,dy]of [[0,0],[-1,0],[1,0],[0,-1],[0,1]])pixels[y+1+dy][x+1+dx]=3;
  }
  for(let y=0;y<body.length;y++)for(let x=0;x<body[y].length;x++)if(body[y][x]==='1')pixels[y+1][x+1]=y>=9?2:1;
  pixels[15]=pixels[14].map(v=>v?3:0); // restrained lower extrusion, 16px visible cap
  return{ch,width,height:16,advance:width,rows:pixels.map(r=>r.join(''))};
 });
 return{name:'Rally Club',height:16,capBodyHeight:13,baseline:13,transparentIndex:0,gap:0,space:4,palette:[[0,0,0],[192,248,64],[32,216,232],[40,40,104]],order,glyphs,source:'Original authored masks in tools/art/futnet-sports-menu-font.mjs; no inherited font outlines'};
}

export function buildSportsFont(){
 const font=sportsFont();fs.mkdirSync(OUT,{recursive:true});
 const tiles=[];
 for(const g of font.glyphs){g.tileOffset=tiles.length;for(let col=0;col<Math.ceil(g.width/8);col++)for(let ty=0;ty<2;ty++)tiles.push(Array.from({length:8},(_,y)=>g.rows[ty*8+y].slice(col*8,col*8+8).padEnd(8,'0')));}
 const binary=Buffer.from(tiles.flatMap(t=>asciiTile(t)));write('font.2bpp',binary);
 write('font.json',JSON.stringify(font,null,2)+'\n');
 write('font.palettes.bin',Buffer.from(font.palette.flatMap(([r,g,b])=>{const c=(r>>3)|((g>>3)<<5)|((b>>3)<<10);return[c&255,c>>8];})));
 const W=160,H=128,N=[16,24,40],canvas=Buffer.alloc(W*H*3);for(let i=0;i<W*H;i++)canvas.set(N,i*3);
 const draw=(label,x,y)=>{for(const ch of label){if(ch===' '){x+=4;continue;}const g=font.glyphs.find(g=>g.ch===ch);for(let yy=0;yy<16;yy++)for(let xx=0;xx<g.width;xx++)if(+g.rows[yy][xx])canvas.set(font.palette[+g.rows[yy][xx]],((y+yy)*W+x+xx)*3);x+=g.advance;}};
 draw('RALLY CLUB',8,2);draw('EXHIBITION',8,24);draw('STORY MODE',8,44);draw('MINI GAMES',8,64);draw('OPTIONS',8,84);draw('12345678',8,106);
 write('samples-1x.png',encodePng(canvas,{width:W,height:H}));
 write('samples-4x.png',encodePng(canvas,{width:W,height:H,scale:4}));
 const aw=128,ah=96,atlas=Buffer.alloc(aw*ah*3);for(let i=0;i<aw*ah;i++)atlas.set(N,i*3);
 font.glyphs.forEach((g,i)=>{const ox=(i%8)*16+4,oy=Math.floor(i/8)*16;for(let y=0;y<16;y++)for(let x=0;x<g.width;x++)if(+g.rows[y][x])atlas.set(font.palette[+g.rows[y][x]],((oy+y)*aw+ox+x)*3);});
 write('alphabet-1x.png',encodePng(atlas,{width:aw,height:ah}));
 write('alphabet-4x.png',encodePng(atlas,{width:aw,height:ah,scale:4}));
 for(let t=0;t<tiles.length;t++)for(let y=0;y<8;y++)for(let x=0;x<8;x++)assert.equal(((binary[t*16+y*2]>>(7-x))&1)|(((binary[t*16+y*2+1]>>(7-x))&1)<<1),+tiles[t][y][x]);
 console.log(JSON.stringify({font:font.name,height:16,glyphs:font.glyphs.length,bytes:binary.length}));
 return font;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))buildSportsFont();
