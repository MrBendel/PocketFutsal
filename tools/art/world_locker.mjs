// Locker Room (20x18 GBC interior) for PocketFutsal RPG!
//   - Cool tiled locker-room floor
//   - Blue/gold team lockers along left, right, and north walls
//   - North-center tactics whiteboard (inspect for Squad & Stats)
//   - Center wooden locker-room benches (rest/save + Teammate Cap)
//   - South exit door back to Clubhouse Lobby
//
// Background palettes (shared with world.c):
//   0 = cool slate/cream locker tiles
//   1 = walls, wooden benches & doors
//   2 = royal blue & gold team lockers
//   3 = gold accents & trophies
//   4 = green tactics pitch diagram on whiteboard
//   5 = red/gold exit mat

const W = 20, H = 18;
const PW = W * 8, PH = H * 8;

function packBg(px, pal) {
  const tiles = [];
  const seen = new Map();
  const map = [];
  const attrs = [];
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      const rows = [];
      for (let j = 0; j < 8; j++) {
        let s = '';
        for (let i = 0; i < 8; i++) s += String(px[ty * 8 + j][tx * 8 + i]);
        rows.push(s);
      }
      const key = rows.join('|');
      let id = seen.get(key);
      if (id === undefined) {
        id = tiles.length;
        seen.set(key, id);
        tiles.push(rows);
      }
      map.push(id);
      attrs.push(pal[ty][tx]);
    }
  }
  return { w: W, h: H, tiles, map, attrs };
}

function buildLocker() {
  const px = Array.from({ length: PH }, () => new Array(PW).fill(0));
  const pal = Array.from({ length: H }, () => new Array(W).fill(0));
  const plot = (x, y, c) => { if (x >= 0 && x < PW && y >= 0 && y < PH) px[y][x] = c; };
  const rect = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) plot(x + i, y + j, c); };
  const setPal = (tx, ty, tw, th, p) => {
    for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) {
      if (tx + i >= 0 && tx + i < W && ty + j >= 0 && ty + j < H) pal[ty + j][tx + i] = p;
    }
  };

  // 1) Checkered locker-room tile floor (rows 3..16)
  for (let y = 24; y < 136; y++) {
    for (let x = 8; x < 152; x++) {
      const cx = (x >> 3) & 1, cy = (y >> 3) & 1;
      let c = (cx ^ cy) ? 1 : 0;
      if ((x & 7) === 0 || (y & 7) === 0) c = 2;
      plot(x, y, c);
    }
  }

  // 2) Perimeter walls
  setPal(0, 0, 20, 3, 1);
  setPal(0, 17, 20, 1, 1);
  setPal(0, 3, 1, 14, 1);
  setPal(19, 3, 1, 14, 1);
  rect(0, 0, PW, 24, 1);
  rect(0, 0, PW, 3, 3);
  rect(0, 22, PW, 2, 3);
  rect(0, 0, 8, PH, 2); rect(7, 24, 1, 112, 3);
  rect(152, 0, 8, PH, 2); rect(152, 24, 1, 112, 3);
  rect(0, 136, PW, 8, 2); rect(0, 136, PW, 1, 3);

  // 3) Blue & gold team lockers along north wall: left bank (cols 2..6) & right bank (cols 13..17)
  const drawLockerBank = (tx0, count) => {
    setPal(tx0, 0, count, 3, 2);
    for (let i = 0; i < count; i++) {
      const x = (tx0 + i) * 8;
      rect(x, 4, 8, 20, 3);
      rect(x + 1, 5, 6, 18, 2);
      rect(x + 2, 7, 4, 1, 1);   // top vent
      rect(x + 2, 9, 4, 1, 1);   // second vent
      rect(x + 5, 13, 1, 3, 0);  // handle
      rect(x + 1, 22, 6, 1, 3);
    }
  };
  drawLockerBank(2, 5);
  drawLockerBank(13, 5);

  // 4) North-center Tactics Whiteboard (cols 8..11, rows 0..2) — pal 4 (green pitch diagram!)
  setPal(8, 0, 4, 3, 4);
  rect(64, 3, 32, 19, 3);
  rect(66, 5, 28, 15, 2);  // green pitch tactics board
  rect(67, 6, 26, 13, 0);  // white outline
  rect(68, 7, 24, 11, 2);  // pitch interior
  rect(79, 7, 2, 11, 0);   // halfway line
  // X and O formation markers
  rect(71, 9, 2, 2, 1);
  rect(74, 13, 2, 2, 1);
  rect(84, 9, 2, 2, 0);
  rect(87, 13, 2, 2, 0);
  rect(64, 22, 32, 2, 3);

  // 5) Side kit lockers along west (col 1, rows 5..12) and east (col 18, rows 5..12)
  setPal(1, 5, 1, 8, 2);
  setPal(18, 5, 1, 8, 2);
  for (let ty = 5; ty <= 12; ty++) {
    const y = ty * 8;
    rect(8, y, 8, 8, 3); rect(9, y + 1, 6, 6, 2); rect(11, y + 2, 3, 2, 1);
    rect(144, y, 8, 8, 3); rect(145, y + 1, 6, 6, 2); rect(146, y + 2, 3, 2, 1);
  }

  // 6) Center wooden locker-room benches (cols 5..14, row 8 and row 12)
  const bench = (tx, ty, tw) => {
    setPal(tx, ty, tw, 1, 1);
    const x = tx * 8, y = ty * 8, w = tw * 8;
    rect(x, y + 1, w, 6, 3);
    rect(x + 1, y + 2, w - 2, 2, 0);
    rect(x + 1, y + 4, w - 2, 2, 2);
  };
  bench(5, 8, 4);
  bench(11, 8, 4);
  bench(5, 12, 10);

  // 7) South Exit Door back to Clubhouse (cols 9..10, rows 16..17)
  setPal(9, 16, 2, 2, 5);
  rect(72, 128, 16, 8, 3);
  rect(73, 129, 14, 6, 2);
  rect(75, 131, 10, 2, 1);
  rect(72, 136, 16, 8, 3);
  rect(74, 136, 12, 6, 1);

  return packBg(px, pal);
}

export const BG = buildLocker();
