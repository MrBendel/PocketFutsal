// RPG World art helpers: 16x16 campus walking sprites (4 characters x 4 dirs x 3 frames)
// and 32x32 dialogue portraits (4 characters x 16 tiles each), loaded from the approved
// artwork/players/ JSON libraries.
import fs from 'node:fs';
import { CHARACTERS } from './player-art.mjs';

const read = (p) => JSON.parse(fs.readFileSync(new URL(`../artwork/players/${p}`, import.meta.url)));
const cut = (rows, x, y) => rows.slice(y, y + 8).map((r) => r.slice(x, x + 8));

// 16x16 campus walking sprites -> 8x16 sprite tile order:
// Per frame (4 tiles): [col0 top, col0 bot, col1 top, col1 bot].
// Order: character (spiky, cap, crop, bandana) -> dir (down, up, right, left) -> phase (0, 1, 2).
// Total: 4 * 4 * 3 * 4 = 192 tiles (fits in VRAM bank 1).
export function campusTiles() {
  const campus = read('campus/v2/campus.json');
  const out = [];
  for (const id of CHARACTERS) {
    const ch = campus.characters.find((c) => c.id === id);
    for (const dir of campus.directions) {
      for (const frame of ch.animations[dir]) {
        const rows = frame.rows.map((r) => r.replaceAll('0', '.'));
        out.push(cut(rows, 0, 0), cut(rows, 0, 8), cut(rows, 8, 0), cut(rows, 8, 8));
      }
    }
  }
  return out;
}

// 32x32 dialogue portraits -> 16 row-major 8x8 tiles per character (4x4 grid).
// Uses all 4 opaque colors (0..3) directly as background/window tiles.
// Total: 4 * 16 = 64 tiles.
export function portraitTiles() {
  const data = read('portraits/v2/portraits-32x33.json');
  const out = [];
  for (const id of CHARACTERS) {
    const ch = data.characters.find((c) => c.id === id);
    const rows = ch.rows.slice(0, 32);
    for (let ty = 0; ty < 4; ty++) {
      for (let tx = 0; tx < 4; tx++) {
        out.push(cut(rows, tx * 8, ty * 8));
      }
    }
  }
  return out;
}
