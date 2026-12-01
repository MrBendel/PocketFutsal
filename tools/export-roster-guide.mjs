import fs from 'node:fs';
import {CHARACTERS} from './player-art.mjs';
import {ANIMATION_ROWS,playerAnimations} from './player-animation-library.mjs';
const root=new URL('../artwork/players/roster/',import.meta.url);
export function writeRosterGuide(){
 const table=id=>{
  const a=playerAnimations(id).animations;
  return ['| Row | Section | Native Y | Frame size | Frames, left to right |','| --- | --- | --- | --- | --- |',...ANIMATION_ROWS.map((name,i)=>{
   const s=a.find(a=>a.name===name),f=s.frames[0];
   return `| ${i+1} | \`${name}\` | ${i*32}–${i*32+31} | ${f.rows[0].length}×${f.rows.length} | ${s.frames.map(f=>f.name).join(' → ')} |`;
  })].join('\n');
 };
 const common=`All four characters have the same 17 sections and 78 authored frames. Each native sheet is 256×544: eight 32×32 cells per row. Native poses are centered and aligned to the bottom of their cells; crop using each frame's JSON rectangle. Only unused cells within a populated row are transparent.\n\n`+
 `Files: complete-blue.png / complete-red.png (native), complete-preview.png (labeled 3×), complete.json (rectangles, palettes, frame timing, byte offsets), complete.2bpp (packed frame archive). The archive is not a resident VRAM allocation. complete-review.html previews every section; directional match moves can be mirrored there.\n\n`+
 `Match/campus sprites use three visible colors plus transparency. Shirt and headband index 2 recolor with the team. The 16×16 avatar has its own transparent palette. The 32×32 avatar has four opaque colors: index 0 is visible background/shading, not alpha. The extra background-only 33rd source row is omitted.\n\n`+
 `The knockdown is slip → fall → fully-down, lasting 8/8/24 ticks. It has no get-up pose. Low/high dives each have eight phases. Campus cycles use idle → step-a → idle → step-b. Runtime timing is configured by mode.\n\n`+
 `Header contact and takeoff occupy columns 7 and 8 of the front/back rows (runtime pose slots 6 and 7). Their 18-tick sequence is takeoff 0–2, contact 3–8, existing land 9–13, existing ready 14–17. Contact airtime is drawn within the canvas; the ground shadow stays fixed.\n\n`+
 `Regenerate: node tools/reduce-roster-additions.mjs (falls/dives), node tools/reduce-player-headers.mjs (headers), node tools/export-player-library.mjs (canonical sheets and this guide), node tools/export-player-moves.mjs (legacy ABI exports). Raw generated sources and exact prompts live under ../knockdown/roster-v1/, ../keeper-dive/roster-v1/ and ../header/roster-v1/.\n`;
 for(const id of CHARACTERS)fs.writeFileSync(new URL(`${id}/README.md`,root),`# ${id[0].toUpperCase()+id.slice(1)} character sheet\n\nSee [the shared guide](../sprite-sheet-guide.md) for runtime mappings and cleanup notes.\n\n${table(id)}\n\n${common}`);
 fs.writeFileSync(new URL('sprite-sheet-guide.md',root),`# Complete character sprite-sheet guide\n\n${table('spiky')}\n\n${common}\n## Active runtime mappings and cleanup\n\n`+
 `Futnet loads Spiky's 248-tile atlas in VRAM bank 1. Idle/run/ready/kick/volley/header and side poses keep their original offsets. Dedicated authored bicycle and win/loss cycles stream through the existing bank-0 action slots. The new resident 24×24 fall uses bank-1 bases 64, 144 and 168, reusing retired placeholder ranges and the slide's two extra OAM slots. Both sides use their own blue/red palette and facing. Recovery remains 40 ticks.\n\n`+
 `The rotated standing knockdown at 216 and synthetic tuck frames remain cleared. The retired inverted-kick ranges at 56/136 now hold authored header takeoff; contact remains at 48/128. Do not restore the rotated bicycle. Knockdown bases 64, 144 and 168 remain unchanged. Mini games restore authored win/loss snapshots over 64..79 and 144..159 on entry: those fixed frame numbers must not accidentally show Futnet's falls. This costs 512 bytes of ROM data and no extra resident tiles.\n\n`+
 `2v2 keeps its budgeted per-character idle/run/kick/crouch/tackle/side atlas and compact airborne-kick rendering. New 24×24 falls and dedicated full bicycle/dive sequences are available in the authoring sheets; loading them for four simultaneous 2v2 actors needs a separate OAM/VRAM integration. Shootout currently selects Spiky's keeper data; every other character now has complete keeper artwork ready for a future character selector. Campus and portrait consumers retain their dedicated palettes.\n\n`+
 `Old generated studies remain archived as references. Canonical complete-* files are the source for art review; legacy review.html and transition-review.html redirect there. Do not restore rotated placeholders from older studies.\n`);
}
