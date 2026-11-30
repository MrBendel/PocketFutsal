// Futnet's big poses, for every character, from their complete libraries
// (artwork/players/roster/<id>/complete.json): Codex's feet-first slide (32x24,
// facing right: brake, plant, extend, contact, decelerate, kneel, ready; the
// approach is the run before it) and the bicycle kick (24x24, front and back views:
// tuck, strike, recover) and the fall (24x24: slip, fall, fully down). As 8x16
// sprites, only the occupied ones, into
// src/slide_art_<id>.c (each its own bank), with src/slide_art.c / .h choosing one.
// Run: node tools/export-slide.mjs
// The tiles go to WRAM (bank 2 your side's, 3 the CPU's) at SLIDE_ART_RAM as the
// match loads (art_copy, art_ram.s), for the DMA to send a frame at a time; the frame
// tables and the metasprites to the caller's RAM.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { CHARACTERS } from './player-art.mjs';

const FRAMES = [
  ...['brake', 'plant', 'extend', 'contact', 'decelerate', 'kneel', 'ready'].map((p) => ['slide-right', p, p]),
  ...['tuck', 'strike', 'recover'].map((p) => ['bicycle-front', p, 'bike_front_' + p]),
  ...['tuck', 'strike', 'recover'].map((p) => ['bicycle-back', p, 'bike_back_' + p]),
  // Codex's knocked-down fall (24x24): slip, fall, fully down (no get-up).
  ...[['slip', 'down_slip'], ['fall', 'down_fall'], ['fully-down', 'down_flat']].map(([p, n]) => ['knockdown-right', p, n]),
];
const MAX = 6;           // sprites a frame: the player's four and two more
const RAM = 0xD000;      // WRAM bank 2 or 3, all of it (reaction_art's are in 4, 5)
const RAM_SIZE = 0x1000;
const n = FRAMES.length;
const hex = (a) => { const out = []; for (let i = 0; i < a.length; i += 16) out.push('    ' + a.slice(i, i + 16).map((b) => '0x' + b.toString(16).padStart(2, '0')).join(', ') + ','); return out.join(String.fromCharCode(10)); };
const rows = (a) => { const o = []; for (let i = 0; i < a.length; i += 16) o.push('    ' + a.slice(i, i + 16).join(', ') + ','); return o.join(String.fromCharCode(10)); };

function build(id) {
  const lib = JSON.parse(fs.readFileSync(new URL(`../artwork/players/roster/${id}/complete.json`, import.meta.url)));
  assert.equal(lib.palette.length, 4, `${id}: four colours`);
  const bytes = [], first = [], count = [], xy = [];
  for (const [anim, phase] of FRAMES) {
    const f = lib.animations.find((a) => a.name === anim)?.frames.find((f) => f.name === phase);
    assert.ok(f, `${id} ${anim} ${phase}`);
    const w = f.rows[0].length, off = (32 - w) >> 1;  // centred in a 32-wide frame
    assert.equal(f.rows.length, 24); assert.ok(w === 32 || w === 24, `${id} ${anim} ${phase}: ${w} wide`);
    // Occupied 8x16 cells, worked out again from the pixels (the JSON's list is the check).
    let cells = [];
    for (const y of [0, 16]) for (let x = 0; x < w; x += 8) {
      let px = 0;
      for (let yy = y; yy < Math.min(y + 16, 24); yy++) for (let xx = x; xx < x + 8; xx++) if (f.rows[yy][xx] !== '.') px++;
      if (px) cells.push({ x, y, px });
    }
    assert.deepEqual(cells.map((p) => p.x + ',' + p.y).sort(), f.spriteColumns8x16.map((p) => p.x + ',' + p.y).sort(), `${id} ${anim} ${phase}: occupied cells`);
    // Six sprites a frame at most (the player's four and two more: OAM has no more).
    // Over, the emptiest go: a stray edge pixel or three (Cap's plant and contact,
    // Crop's kneel, Bandana's extend and contact: 1-3 px each).
    while (cells.length > MAX) {
      const least = cells.reduce((m, c) => (c.px < m.px ? c : m));
      assert.ok(least.px <= 3, `${id} ${anim} ${phase}: a cell of ${least.px} px over ${MAX} sprites`);
      cells = cells.filter((c) => c !== least);
    }
    first.push(count.reduce((a, b) => a + b, 0)); count.push(cells.length);
    for (const { x, y } of cells) {
      xy.push(x + off, y);
      for (let yy = y; yy < y + 16; yy++) {
        let lo = 0, hi = 0;
        for (let xx = 0; xx < 8; xx++) {
          const v = yy < 24 ? Number(f.rows[yy][x + xx]) || 0 : 0;
          lo |= (v & 1) << (7 - xx); hi |= (v >> 1) << (7 - xx);
        }
        bytes.push(lo, hi);
      }
    }
  }
  assert.ok(bytes.length <= RAM_SIZE, `${id}: ${bytes.length} bytes: past the WRAM bank`);
  // Metasprites (GBDK's {dy, dx, dtile, props}, each after the first relative to the
  // one before; METASPR_TERM is dy -128): for each frame, facing right then left, its
  // first four sprites (the player's own OAM) then the rest (two more). Origin: the
  // 32x24 frame's top-left, hardware (sx - 8, sy - 7) for feet at (sx, sy).
  const meta = [], at = [];
  for (let k = 0; k < n; k++) for (const left of [0, 1]) {
    const s0 = first[k], cells = [];
    for (let s = 0; s < count[k]; s++) cells.push([xy[(s0 + s) * 2 + 1], left ? 24 - xy[(s0 + s) * 2] : xy[(s0 + s) * 2], s * 2]);
    for (const part of [cells.slice(0, 4), cells.slice(4)]) {
      at.push(meta.length);
      let py = 0, px = 0;
      for (const [y, x, tile] of part) { meta.push(y - py, x - px, tile, 0); py = y; px = x; }
      meta.push(-128, 0, 0, 0);
    }
  }
  return { bytes, first, count, meta, at };
}

const all = CHARACTERS.map((id) => [id, build(id)]);
const metaMax = Math.max(...all.map(([, a]) => a.meta.length));
const nl = String.fromCharCode(10);
for (const [id, { bytes, first, count, meta, at }] of all) {
  fs.writeFileSync(new URL(`../src/slide_art_${id}.c`, import.meta.url), `// Generated by tools/export-slide.mjs: do not edit.
#pragma bank 255
#include <gb/gb.h>
#include <string.h>
#include "gfx.h"
#include "slide_art.h"
static const uint8_t slide_tiles[${bytes.length}] = {
${hex(bytes)}
};
static const uint8_t slide_first[${n}] = { ${first.join(', ')} };
static const uint8_t slide_count[${n}] = { ${count.join(', ')} };
static const int8_t slide_meta[${meta.length}] = {
${rows(meta)}
};
static const uint16_t slide_at[${at.length}] = { ${at.join(', ')} };
void slide_art_load_${id}(uint8_t wbank, uint8_t *first, uint8_t *count, uint8_t *meta, uint16_t *at) BANKED {
    art_copy_dst = SLIDE_ART_RAM;
    art_copy_src = slide_tiles;
    art_copy_len = sizeof slide_tiles;
    art_copy_bank = wbank;
    CRITICAL { art_copy(); }
    memcpy(first, slide_first, sizeof slide_first);
    memcpy(count, slide_count, sizeof slide_count);
    memcpy(meta, slide_meta, sizeof slide_meta);
    memcpy(at, slide_at, sizeof slide_at);
}
`);
  console.log(`big poses, ${id}: ${n} frames, sprites ${count.join(' ')}, ${bytes.length} bytes`);
}
fs.writeFileSync(new URL('../src/slide_art.h', import.meta.url), `// Generated by tools/export-slide.mjs: do not edit.
#ifndef SLIDE_ART_H
#define SLIDE_ART_H
#include <gb/gb.h>
#define SLIDE_ART_FRAMES ${n}
#define SLIDE_ART_MAX ${MAX}     // sprites a frame
${FRAMES.map(([, , name], i) => `#define SLIDE_${name.toUpperCase()} ${i}`).join(nl)}
#define SLIDE_ART_META ${metaMax}  // bytes of metasprites, the most of any character's
// The tiles (32 bytes a sprite, frame after frame): WRAM bank 2 (yours) or 3 (the CPU's).
#define SLIDE_ART_RAM ((uint8_t *)0x${RAM.toString(16).toUpperCase()})
// Copies character ch's tiles (CHARACTERS order: ${CHARACTERS.join(', ')}) to
// SLIDE_ART_RAM in WRAM bank wbank, each frame's first sprite to first, how many to
// count, and its metasprites to meta, with where each starts in it to at:
// [frame * 4 + left * 2 + part] (part 0: the first four sprites, 1: the rest).
void slide_art_load(uint8_t ch, uint8_t wbank, uint8_t *first, uint8_t *count, uint8_t *meta, uint16_t *at) BANKED;
${CHARACTERS.map((id) => `void slide_art_load_${id}(uint8_t wbank, uint8_t *first, uint8_t *count, uint8_t *meta, uint16_t *at) BANKED;`).join(nl)}
#endif
`);
fs.writeFileSync(new URL('../src/slide_art.c', import.meta.url), `// Generated by tools/export-slide.mjs: do not edit.
#pragma bank 255
#include <gb/gb.h>
#include "gfx.h"
#include "slide_art.h"
void slide_art_load(uint8_t ch, uint8_t wbank, uint8_t *first, uint8_t *count, uint8_t *meta, uint16_t *at) BANKED {
    switch (ch) {
${CHARACTERS.map((id, i) => `        ${i ? `case ${i}` : 'default'}: slide_art_load_${id}(wbank, first, count, meta, at); break;`).join(nl)}
    }
}
`);
