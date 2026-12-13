// Lossless, reviewable native art package; deliberately separate from ROM build.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {asciiTile} from './tile-art.mjs';
import {decodePng} from './assets.mjs';
import {encodePng} from '../harness/node.mjs';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const DIR=path.join(ROOT,'artwork/courts/futnet-arena-v21/native');
const source=JSON.parse(fs.readFileSync(path.join(ROOT,'artwork/courts/futnet-arena-v21/study.json')));
const ref=JSON.parse(fs.readFileSync(path.join(ROOT,'artwork/characters/referee-v8/referee.json')));
fs.mkdirSync(DIR,{recursive:true});
const write=(name,data)=>fs.writeFileSync(path.join(DIR,name),data);
const json=(name,data)=>write(name,JSON.stringify(data,null,2)+'\n');
function chunk(type,data){
 const b=Buffer.alloc(data.length+12);b.writeUInt32BE(data.length);b.write(type,4);data.copy(b,8);
 let crc=0xffffffff;for(const v of b.subarray(4,-4)){crc^=v;for(let k=0;k<8;k++)crc=crc&1?0xedb88320^(crc>>>1):crc>>>1;}
 b.writeUInt32BE((crc^0xffffffff)>>>0,b.length-4);return b;
}
function indexed(name,w,h,pixels,palette,transparent=false){
 assert.equal(pixels.length,w*h);const header=Buffer.alloc(13);header.writeUInt32BE(w);header.writeUInt32BE(h,4);header[8]=8;header[9]=3;
 const scan=Buffer.alloc((w+1)*h);for(let y=0;y<h;y++)scan.set(pixels.slice(y*w,(y+1)*w),y*(w+1)+1);
 const parts=[Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('PLTE',Buffer.from(palette.flatMap(c=>c.slice(0,3))))];
 if(transparent)parts.push(chunk('tRNS',Buffer.from(palette.map((_,i)=>i?255:0))));
 parts.push(chunk('IDAT',zlib.deflateSync(scan)),chunk('IEND',Buffer.alloc(0)));const png=Buffer.concat(parts);write(name,png);
 const decoded=decodePng(png);assert.equal(decoded.width,w);assert.equal(decoded.height,h);
 for(let i=0;i<pixels.length;i++){
  assert.deepEqual([...decoded.rgba.subarray(i*4,i*4+3)],palette[pixels[i]].slice(0,3));
  assert.equal(decoded.rgba[i*4+3],transparent&&pixels[i]===0?0:255);
 }
 return png;
}
function flip(rows,flags){let out=flags&64?[...rows].reverse():rows;return flags&32?out.map(r=>[...r].reverse().join('')):out;}
const dictionary=[],lookup=new Map(),remap=[];
for(const rows of source.tiles){
 const key=rows.join('');let found=lookup.get(key);
 if(!found){
  const id=dictionary.length;dictionary.push(rows);
  for(const flags of [0,32,64,96]){const key=flip(rows,flags).join('');if(!lookup.has(key))lookup.set(key,{id,flags});}
  found=lookup.get(key);
 }
 remap.push(found);
}
assert.ok(dictionary.length<=256);
const map=source.map.map(id=>remap[id].id),attrs=source.map.map((id,i)=>source.attributes[i]|remap[id].flags);
const graphics=Buffer.from(dictionary.flatMap(t=>asciiTile(t)));
const packPalettes=palettes=>Buffer.from(palettes.flatMap(p=>p.flatMap(([r,g,b])=>{assert.ok([r,g,b].every(v=>v%8===0));const word=(r>>3)|((g>>3)<<5)|((b>>3)<<10);return[word&255,word>>8];})));
const bgPalettes=packPalettes(source.palettes);
write('arena.2bpp',graphics);write('arena.tilemap.bin',Buffer.from(map));write('arena.attributes.bin',Buffer.from(attrs));write('arena.palettes.bin',bgPalettes);
const aw=128,ah=Math.ceil(dictionary.length/16)*8,tilePixels=Buffer.alloc(aw*ah);
for(let t=0;t<dictionary.length;t++)for(let y=0;y<8;y++)for(let x=0;x<8;x++)tilePixels[((t>>4)*8+y)*aw+(t%16)*8+x]=+dictionary[t][y][x];
const gray=[[248,248,248],[168,168,168],[88,88,88],[0,0,0]];
indexed('arena-tiles-indexed.png',aw,ah,tilePixels,gray);
const atlasRgb=Buffer.alloc(aw*ah*3);for(let i=0;i<tilePixels.length;i++)atlasRgb.set(gray[tilePixels[i]],i*3);
write('arena-tiles-4x.png',encodePng(atlasRgb,{width:aw,height:ah,scale:4}));
// All eight palette versions allow recoloring shared tile patterns explicitly.
for(let p=0;p<source.palettes.length;p++)indexed(`arena-tiles-palette-${p}.png`,aw,ah,tilePixels,source.palettes[p]);
const reconstructed=Buffer.alloc(source.width*source.height*3);
for(let y=0;y<source.height;y++)for(let x=0;x<source.width;x++){
 const cell=(y>>3)*32+(x>>3),a=attrs[cell],tile=flip(dictionary[map[cell]],a),value=+tile[y&7][x&7];
 const expected=+source.tiles[source.map[cell]][y&7][x&7];assert.equal(value,expected);
 reconstructed.set(source.palettes[a&7][value],(y*source.width+x)*3);
}
write('arena-reconstructed-1x.png',encodePng(reconstructed,{width:256,height:256}));
write('arena-reconstructed-3x.png',encodePng(reconstructed,{width:256,height:256,scale:3}));
json('arena-tiles.json',{tileWidth:8,tileHeight:8,atlasColumns:16,count:dictionary.length,tiles:dictionary});
json('arena-map.json',{width:32,height:32,tileWidth:8,tileHeight:8,tileOrigin:0,relocatable:true,map,attributes:attrs,attributeBits:{palette:'0..2',vramBank:3,xFlip:5,yFlip:6,priority:7},palettes:source.palettes});
// Four tile-aligned, blank score-cell bases support two digits per team.
// Retain the frame pixels when future glyphs are stamped into these cells.
const scoreSlots=[
 {team:'left',place:'tens',tileX:14,tileY:1,glyphX:4},
 {team:'left',place:'units',tileX:15,tileY:1,glyphX:2},
 {team:'right',place:'tens',tileX:16,tileY:1,glyphX:2},
 {team:'right',place:'units',tileX:17,tileY:1,glyphX:1},
].map(slot=>{
 const cell=slot.tileY*32+slot.tileX,base=flip(dictionary[map[cell]],attrs[cell]);
 for(let y=0;y<5;y++)for(let x=0;x<3;x++)assert.equal(+base[y+1][slot.glyphX+x],0,'Digit area must be blank');
 return {...slot,palette:attrs[cell]&7,glyphY:1,glyphWidth:3,glyphHeight:5,glyphColor:2,baseRows:base};
});
json('scoreboard-slots.json',{frame:{x:112,y:7,width:32,height:9},digitsPerTeam:2,slots:scoreSlots,note:'Allocate four unique mutable BG tiles; compose glyphs over these bases to preserve frame pixels. Do not edit shared deduplicated blank tiles in place.'});
const scoreBases=Buffer.alloc(32*8);
scoreSlots.forEach((slot,i)=>{for(let y=0;y<8;y++)for(let x=0;x<8;x++)scoreBases[y*32+i*8+x]=+slot.baseRows[y][x];});
indexed('scoreboard-blank-bases-indexed.png',32,8,scoreBases,source.palettes[5]);
// Referee: indexed composite sheet plus two actual four-color layer sheets.
const rw=ref.frameWidth,rh=ref.frameHeight,combined=Buffer.alloc(rw*3*rh);
for(let p=0;p<3;p++)for(let y=0;y<rh;y++)for(let x=0;x<rw;x++)combined[y*rw*3+p*rw+x]=+ref.frames[p].rows[y][x];
indexed('referee-sheet-indexed.png',rw*3,rh,combined,ref.palette,true);
const refPreview=Buffer.alloc(rw*3*rh*64);
for(let y=0;y<rh*8;y++)for(let x=0;x<rw*3*8;x++)refPreview[y*rw*3*8+x]=combined[(y>>3)*rw*3+(x>>3)];
indexed('referee-sheet-8x.png',rw*3*8,rh*8,refPreview,ref.palette,true);
const pairs=[],pairKeys=new Map(),metasprites=[];
for(let p=0;p<3;p++){
 const objects=[];
 for(let l=0;l<ref.layers.length;l++){
  const layer=ref.layers[l],frame=layer.frames[p];
  for(let y=0;y<rh;y+=16)for(let x=0;x<rw;x+=8){
   const rows=frame.rows.slice(y,y+16).map(r=>r.slice(x,x+8).replaceAll('.','0'));if(rows.every(r=>r==='00000000'))continue;
   const key=rows.join('');if(!pairKeys.has(key)){pairKeys.set(key,pairs.length);pairs.push(rows);}
   objects.push({x,y,tile:pairKeys.get(key)*2,palette:l});
  }
 }
 metasprites.push({name:ref.names[p],objects});
}
for(let l=0;l<ref.layers.length;l++){
 const pixels=Buffer.alloc(rw*3*rh);
 for(let p=0;p<3;p++)for(let y=0;y<rh;y++)for(let x=0;x<rw;x++){
  const c=ref.layers[l].frames[p].rows[y][x];pixels[y*rw*3+p*rw+x]=c==='.'?0:+c;
 }
 indexed(`referee-layer-${l}-indexed.png`,rw*3,rh,pixels,ref.layers[l].palette,true);
}
const refGraphics=Buffer.from(pairs.flatMap(rows=>[...asciiTile(rows.slice(0,8)),...asciiTile(rows.slice(8))]));
write('referee.2bpp',refGraphics);write('referee.palettes.bin',packPalettes(ref.layers.map(l=>l.palette)));
json('referee-metasprites.json',{width:rw,height:rh,tileOrigin:0,paletteOrigin:0,objectMode:'8x16',coordinateOrigin:'top-left, absolute offsets per object',frames:metasprites});
// Decode packed object records back into both indexed layers, pixel for pixel.
for(let p=0;p<3;p++)for(let l=0;l<2;l++){
 const decoded=Array.from({length:rh},()=>Array(rw).fill(0));
 for(const o of metasprites[p].objects.filter(o=>o.palette===l))for(let y=0;y<16;y++)for(let x=0;x<8;x++){
  const offset=(o.tile+(y>>3))*16+(y&7)*2,bit=7-x;
  decoded[o.y+y][o.x+x]=((refGraphics[offset]>>bit)&1)|(((refGraphics[offset+1]>>bit)&1)<<1);
 }
 for(let y=0;y<rh;y++)for(let x=0;x<rw;x++)assert.equal(decoded[y][x],Number(ref.layers[l].frames[p].rows[y][x].replace('.','0')));
}
const palettePreview=Buffer.alloc(128*64*3);
for(let p=0;p<8;p++)for(let y=0;y<8;y++)for(let x=0;x<128;x++)palettePreview.set(source.palettes[p][x>>5],((p*8+y)*128+x)*3);
write('arena-palettes-4x.png',encodePng(palettePreview,{width:128,height:64,scale:4}));
const arrays=[],decl=[];
function cArray(type,name,values){
 decl.push(`extern const ${type} ${name}[${values.length}];`);
 arrays.push(`const ${type} ${name}[${values.length}] = {\n`+Array.from({length:Math.ceil(values.length/16)},(_,i)=>'    '+Array.from(values.slice(i*16,i*16+16),v=>'0x'+v.toString(16).padStart(type==='uint16_t'?4:2,'0')).join(', ')).join(',\n')+'\n};\n');
}
cArray('uint8_t','futnet_arena_tiles',graphics);cArray('uint8_t','futnet_arena_map',map);cArray('uint8_t','futnet_arena_attributes',attrs);
cArray('uint8_t','futnet_scoreboard_blank_bases',scoreSlots.flatMap(s=>asciiTile(s.baseRows)));
cArray('uint8_t','futnet_scoreboard_slots',scoreSlots.flatMap(s=>[s.tileX,s.tileY,s.glyphX,s.glyphY]));
cArray('uint16_t','futnet_arena_palettes',Array.from({length:32},(_,i)=>bgPalettes.readUInt16LE(i*2)));
cArray('uint8_t','futnet_referee_tiles',refGraphics);
const refPal=packPalettes(ref.layers.map(l=>l.palette));cArray('uint16_t','futnet_referee_palettes',Array.from({length:8},(_,i)=>refPal.readUInt16LE(i*2)));
const records=metasprites.flatMap(f=>f.objects.flatMap(o=>[o.x,o.y,o.tile,o.palette]));
cArray('uint8_t','futnet_referee_objects',records);
let offset=0;const frameOffsets=metasprites.map(f=>{const start=offset;offset+=f.objects.length;return start;});
cArray('uint8_t','futnet_referee_frame_offsets',frameOffsets);cArray('uint8_t','futnet_referee_frame_counts',metasprites.map(f=>f.objects.length));
write('futnet_arena_assets.h',`// Generated by tools/export-futnet-arena.mjs. Relocatable art data, no loader.\n#ifndef FUTNET_ARENA_ASSETS_H\n#define FUTNET_ARENA_ASSETS_H\n#include <gb/gb.h>\n#include <stdint.h>\nBANKREF_EXTERN(futnet_arena_assets)\n#define FUTNET_ARENA_TILE_COUNT ${dictionary.length}\n#define FUTNET_ARENA_MAP_WIDTH 32\n#define FUTNET_ARENA_MAP_HEIGHT 32\n#define FUTNET_ARENA_PALETTE_COUNT 8\n#define FUTNET_REFEREE_TILE_COUNT ${pairs.length*2}\n#define FUTNET_REFEREE_PALETTE_COUNT 2\n#define FUTNET_REFEREE_FRAME_COUNT 3\n${decl.join('\n')}\n#endif\n`);
write('futnet_arena_assets.c',`// Generated lossless native assets; add to ROM build only with scene integration.\n#pragma bank 255\n#include "futnet_arena_assets.h"\nBANKREF(futnet_arena_assets)\n\n${arrays.join('\n')}`);
fs.copyFileSync(path.join(ROOT,'artwork/characters/referee-v8/referee.json'),path.join(DIR,'referee-editable.json'));
fs.copyFileSync(path.join(ROOT,'artwork/courts/futnet-arena-v21/referee-placement.json'),path.join(DIR,'referee-placement.json'));
const report={background:{width:256,height:256,mapWidth:32,mapHeight:32,originalTiles:source.tiles.length,exportedTiles:dictionary.length,flipReuseSavings:source.tiles.length-dictionary.length,tileBytes:graphics.length,mapBytes:map.length,attributeBytes:attrs.length,paletteBytes:bgPalettes.length},referee:{frameWidth:rw,frameHeight:rh,frames:3,tilePairs:pairs.length,tileBytes:refGraphics.length,objectsPerFrame:metasprites.map(f=>f.objects.length),paletteBytes:refPal.length},validation:'Indexed PNG alpha/color round-trip, lossless BG tile/flip/map reconstruction, packed referee 2bpp/metasprite reconstruction',integration:{installed:false,allocation:'Logical tile/palette indices, not allocated to current VRAM',existingSafeBgSlots:176,extraBgTilesOverExistingAllocation:Math.max(0,dictionary.length-176),backgroundPalettesUsed:8,scoreboard:'Blank board; four tile-aligned digit bases for two digits per team; live updates not implemented'}};
json('report.json',report);console.log(JSON.stringify(report));
