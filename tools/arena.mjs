// The Futnet arena (artwork/courts/futnet-arena-v21/native, made by
// tools/export-futnet-arena.mjs) laid out in VRAM for the match: build/gen/arena.c.
//
// The art is a 32x32 tile map, the size of the hardware's, so the match scrolls it
// with no streaming. The camera's x pans ARENA_PAN either side of ARENA_SCX (the
// courts' middle, x 128, on the screen's), after the ball, so only map columns 3-28
// are ever seen: their tiles are kept (190 of 227) and the columns outside point at
// their neighbours'. The VRAM they go in (src/court_arena.c loads it):
//   VRAM bank 1, BG tiles 0-127 (0x9000-0x97FF): free in a match (the players' sprite
//     tiles fill bank 1's 0-247, 0x8000-0x8F7F);
//   VRAM bank 0: the scoreboard's four live digit tiles and a plain cream card (the
//     score box's faces sit on it) at 80 (SCENE_TILES), then the rest in B0_POOL:
//     81-127; 64-79, the dialogue frame's and past it (no frame in a match: main.c
//     puts the frame back as the match is left, arena_leave); 136-139, sprite tiles
//     no match uses (128-135 hold the score box's faces, the gauges' start at 140).
// The palettes: all eight. The art's palette 5 (the scoreboard's navy, slate, gold,
// cream) goes in slot 6, BG_PAL_UI, so the window (the banner, the score box) shows
// in it; the art's 6 goes in slot 5. Its navy and slate swapped (UI_SWAP): navy is
// colour 1 there, so the window's navy (the font's background, redrawn so by
// court_arena.c) is a colour the BG-over-sprites priority counts, and the score box
// shows over the players. The roof's tiles (the only ones in that palette) swapped
// to match: they look the same.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'artwork/courts/futnet-arena-v21/native');
const GEN = path.join(ROOT, 'build/gen');
const FILES = ['arena.2bpp', 'arena.tilemap.bin', 'arena.attributes.bin', 'arena.palettes.bin', 'scoreboard-slots.json'];

export const ARENA_SCX = 48, ARENA_PAN = 24;
const COL0 = (ARENA_SCX - ARENA_PAN) >> 3, COL1 = (ARENA_SCX + ARENA_PAN + 159) >> 3;  // the columns the screen shows
const B1_MAX = 128, B0_FIRST = 80;
const B0_POOL = [[85, 43], [73, 7], [136, 4], [64, 9]];  // [first, count]: bank 0's free BG tiles, in the order used
const PERM = [0, 1, 2, 3, 4, 6, 5, 7];  // the art's palette p goes in slot PERM[p]
const UI_ART = 5;                       // the art's palette in the UI's slot: colours 0 and 1 swapped
const swap01 = (lo, hi) => { const m = ~hi & 0xff; return [lo ^ m, hi]; };  // colour 0 <-> 1 (a 2bpp row)

// 3x5 digits for the scoreboard, a row a string.
const DIGITS = [
  ['111', '101', '101', '101', '111'], ['010', '110', '010', '010', '111'],
  ['111', '001', '111', '100', '111'], ['111', '001', '111', '001', '111'],
  ['101', '101', '111', '001', '001'], ['111', '100', '111', '001', '111'],
  ['111', '100', '111', '101', '111'], ['111', '001', '001', '001', '001'],
  ['111', '101', '111', '101', '111'], ['111', '101', '111', '001', '111'],
];

export function buildArena({ quiet = false } = {}) {
  const c = path.join(GEN, 'arena.c'), h = path.join(GEN, 'arena.h');
  const inputs = [...FILES.map((f) => path.join(DIR, f)), fileURLToPath(import.meta.url)];
  const newest = Math.max(...inputs.map((f) => fs.statSync(f).mtimeMs));
  if (fs.existsSync(c) && fs.existsSync(h) && fs.statSync(c).mtimeMs > newest) return [c];
  const read = (f) => fs.readFileSync(path.join(DIR, f));
  const tiles = read('arena.2bpp'), map = read('arena.tilemap.bin'), attrs = read('arena.attributes.bin');
  const pals = read('arena.palettes.bin');
  const slots = JSON.parse(read('scoreboard-slots.json')).slots;
  if (map.length !== 1024 || attrs.length !== 1024 || pals.length !== 64) throw new Error('arena: unexpected sizes');

  // The cells the screen can show, and the columns outside copying the nearest.
  const cell = (x, y) => (y << 5) | Math.min(COL1, Math.max(COL0, x));
  const scoreCells = new Map(slots.map((s, i) => [(s.tileY << 5) | s.tileX, i]));
  const used = [];
  for (let y = 0; y < 32; y++) for (let x = COL0; x <= COL1; x++) {
    const k = (y << 5) | x;
    if (scoreCells.has(k)) continue;
    if (!used.includes(map[k])) used.push(map[k]);
  }
  used.sort((a, b) => a - b);
  const n1 = Math.min(B1_MAX, used.length), n0 = used.length - n1;
  const SCORE = B0_FIRST, CARD = SCORE + 4;
  const pool = B0_POOL.flatMap(([f, n]) => Array.from({ length: n }, (_, i) => f + i));
  if (n0 > pool.length) throw new Error(`arena: ${used.length} tiles don't fit (${n0} for bank 0, ${pool.length} free)`);
  const slot = new Map(used.map((t, i) => [t, i < n1 ? { id: i, bank: 1 } : { id: pool[i - n1], bank: 0 }]));
  // The pool's ranges as far as they're used: [first, count], loaded in order.
  const segs = [];
  for (let left = n0, k = 0; left > 0; k++) { const n = Math.min(left, B0_POOL[k][1]); segs.push([B0_POOL[k][0], n]); left -= n; }

  const outMap = [], outAttr = [];
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const k = cell(x, y), a = attrs[k];
    if (scoreCells.has(k)) {
      outMap.push(SCORE + scoreCells.get(k));
      outAttr.push(PERM[slots[scoreCells.get(k)].palette]);
      continue;
    }
    const s = slot.get(map[k]);
    outMap.push(s.id);
    outAttr.push(PERM[a & 7] | (a & 0x60) | (s.bank << 3));
  }
  // The tiles in the UI's palette, their colours 0 and 1 swapped (none's used in another).
  const uiTiles = new Set(), otherTiles = new Set();
  for (let k = 0; k < 1024; k++) ((attrs[k] & 7) === UI_ART ? uiTiles : otherTiles).add(map[k]);
  for (const t of uiTiles) if (otherTiles.has(t)) throw new Error(`arena: tile ${t} is in the UI's palette and another`);
  const tileBytes = (list) => list.flatMap((t) => {
    const b = [...tiles.subarray(t * 16, t * 16 + 16)];
    if (uiTiles.has(t)) for (let r = 0; r < 16; r += 2) [b[r], b[r + 1]] = swap01(b[r], b[r + 1]);
    return b;
  });
  const bases = slots.flatMap((s) => {
    const b = [];
    for (const row of s.baseRows) {
      let lo = 0, hi = 0;
      for (let x = 0; x < 8; x++) { const v = +row[x]; lo |= (v & 1) << (7 - x); hi |= (v >> 1) << (7 - x); }
      b.push(...(s.palette === UI_ART ? swap01(lo, hi) : [lo, hi]));
    }
    return b;
  });
  if (slots.some((s) => s.glyphY !== slots[0].glyphY || s.glyphColor !== 2)) throw new Error('arena: score glyphs differ');
  // A digit's 5 rows: its 3 pixels at the top of the byte (shifted to the cell's x when drawn).
  const digits = DIGITS.flatMap((d) => d.map((r) => parseInt(r, 2) << 5));
  const palWords = [];
  for (let slotIdx = 0; slotIdx < 8; slotIdx++) {
    const p = PERM.indexOf(slotIdx);
    for (let k = 0; k < 4; k++) palWords.push(pals.readUInt16LE((p * 4 + (p === UI_ART && k < 2 ? k ^ 1 : k)) * 2));
  }

  const hex = (v) => '0x' + v.toString(16).padStart(2, '0');
  const rows = (arr, w, f = hex) => Array.from({ length: Math.ceil(arr.length / w) }, (_, i) => '    ' + arr.slice(i * w, i * w + w).map(f).join(', ') + ',');
  fs.mkdirSync(GEN, { recursive: true });
  fs.writeFileSync(h, [
    '// Generated by tools/arena.mjs from artwork/courts/futnet-arena-v21/native. Do not edit.',
    '#ifndef GEN_ARENA_H', '#define GEN_ARENA_H', '#include <gb/gb.h>', '#include <stdint.h>',
    'BANKREF_EXTERN(arena)',
    `#define ARENA_SCX ${ARENA_SCX}       // the camera's x, the courts' middle on the screen's`,
    `#define ARENA_PAN ${ARENA_PAN}       // and how far either side it pans`,
    `#define ARENA_B1_COUNT ${n1}  // tiles in VRAM bank 1, BG 0 on`,
    `#define ARENA_B0_FIRST ${B0_FIRST}  // and in bank 0: the scoreboard's digits and the card, then the rest`,
    `#define ARENA_B0_COUNT ${n0}`,
    `#define ARENA_B0_SEGS ${segs.length}  // arena_b0_segs: the rest's [first, count] ranges`,
    `#define ARENA_SCORE_TILE ${SCORE}  // the scoreboard's four digit cells: your tens, units, the CPU's`,
    `#define ARENA_CARD_TILE ${CARD}   // plain colour 3: the score box's card`,
    `#define ARENA_SCORE_GY ${slots[0].glyphY}  // the digits' top row in their cells`,
    'extern const uint8_t arena_tiles_b1[], arena_tiles_b0[], arena_map[], arena_attr[], arena_b0_segs[];',
    'extern const uint8_t arena_score_bases[64], arena_score_gx[4], arena_digits[50];',
    'extern const uint16_t arena_palettes[32];',
    '#endif', '',
  ].join('\n'));
  fs.writeFileSync(c, [
    '// Generated by tools/arena.mjs. Do not edit.',
    '#pragma bank 255', '#include "arena.h"', 'BANKREF(arena)',
    'const uint8_t arena_tiles_b1[] = {', ...rows(tileBytes(used.slice(0, n1)), 16), '};',
    'const uint8_t arena_tiles_b0[] = {', ...rows([...bases, ...Array(16).fill(0xff), ...tileBytes(used.slice(n1))], 16), '};',
    `const uint8_t arena_b0_segs[] = {${segs.flat().join(', ')}};`,
    'const uint8_t arena_map[] = {', ...rows(outMap, 32, String), '};',
    'const uint8_t arena_attr[] = {', ...rows(outAttr, 32, hex), '};',
    'const uint8_t arena_score_bases[64] = {', ...rows(bases, 16), '};',
    `const uint8_t arena_score_gx[4] = {${slots.map((s) => s.glyphX).join(', ')}};`,
    'const uint8_t arena_digits[50] = {', ...rows(digits, 5), '};',
    'const uint16_t arena_palettes[32] = {', ...rows(palWords, 4, (v) => '0x' + v.toString(16).padStart(4, '0')), '};', '',
  ].join('\n'));
  if (!quiet) console.log(`[assets] arena -> build/gen/arena.c (${used.length} tiles: ${n1} in bank 1, 5 + ${n0} in bank 0: ${segs.map(([f, n]) => `${f}-${f + n - 1}`).join(', ')})`);
  return [c];
}
