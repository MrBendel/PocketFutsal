// Indoor Training Facility (20x18 GBC interior) for PocketFutsal RPG!
// Walk up to any of the 6 drill stations and press A to start that mini game:
//   - Top-left (cols 2..4, rows 3..4):   Ball Machine (MG_MACHINE)
//   - Top-mid-L (cols 6..9, rows 1..2):  Target Wall (MG_WALL)
//   - Center (cols 8..11, rows 8..11):   Keepy-Uppy Circle (MG_JUGGLE)
//   - Top-right (cols 14..17, rows 1..3):Penalty Shootout Goal (MG_SHOOTOUT)
//   - Mid-right (cols 15..17, rows 6..11):Cone Slalom Lane (MG_SLALOM)
//   - Bottom-right (cols 14..17, rows 13..15): Wall Rally Court (MG_RALLY)
//   - South door (cols 9..10, rows 16..17): Exit back to Clubhouse Lobby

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

function buildGym() {
  const px = Array.from({ length: PH }, () => new Array(PW).fill(0));
  const pal = Array.from({ length: H }, () => new Array(W).fill(4));
  const plot = (x, y, c) => { if (x >= 0 && x < PW && y >= 0 && y < PH) px[y][x] = c; };
  const rect = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) plot(x + i, y + j, c); };
  const setPal = (tx, ty, tw, th, p) => {
    for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) {
      if (tx + i >= 0 && tx + i < W && ty + j >= 0 && ty + j < H) pal[ty + j][tx + i] = p;
    }
  };

  // 1) Indoor green turf training floor (pal 4: striped green turf + white lines!)
  for (let y = 24; y < 136; y++) {
    const stripe = ((y >> 4) & 1) ? 2 : 1;
    for (let x = 8; x < 152; x++) plot(x, y, stripe);
  }
  // White pitch border inside gym
  rect(10, 26, 140, 1, 0);
  rect(10, 133, 140, 1, 0);
  rect(10, 26, 1, 108, 0);
  rect(149, 26, 1, 108, 0);

  // 2) Gym walls (pal 1: dark stadium concrete/wood)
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

  // 3) Station 1: Ball Machine (cols 2..3, rows 3..4) — pal 5 (red/gold launcher!)
  setPal(2, 3, 2, 2, 5);
  rect(16, 26, 16, 12, 3);
  rect(17, 27, 14, 10, 2);
  rect(20, 29, 8, 4, 1);   // hopper
  rect(22, 34, 4, 4, 3);   // chute

  // 4) Station 2: Target Wall (cols 6..9, rows 0..2) — pal 2 (blue/gold target panels!)
  setPal(6, 0, 4, 3, 2);
  rect(48, 3, 32, 19, 3);
  for (let i = 0; i < 4; i++) {
    rect(50 + i * 7, 5, 6, 7, i === 1 ? 1 : 2);
    rect(50 + i * 7, 13, 6, 7, i === 2 ? 1 : 2);
  }

  // 5) Station 3: Keepy-Uppy Center Circle (cols 8..11, rows 8..10) — pal 4 (white ring + ball)
  rect(66, 66, 28, 1, 0);
  rect(66, 85, 28, 1, 0);
  rect(66, 66, 1, 20, 0);
  rect(93, 66, 1, 20, 0);
  // Center ball icon on spot
  rect(78, 74, 4, 4, 3);
  rect(79, 75, 2, 2, 0);

  // 6) Station 4: Penalty Shootout Mini Goal (cols 14..17, rows 0..2) — pal 2 (white net/frame)
  setPal(14, 0, 4, 3, 2);
  rect(112, 4, 32, 18, 0);
  rect(114, 6, 28, 16, 3);
  for (let y = 7; y < 22; y += 3) rect(114, y, 28, 1, 2);
  for (let x = 116; x < 142; x += 4) rect(x, 6, 1, 16, 2);

  // 7) Station 5: Cone Slalom Lane (cols 15..17, rows 6..10) — pal 3 (orange/gold cones!)
  const cone = (tx, ty) => {
    setPal(tx, ty, 1, 1, 3);
    const x = tx * 8, y = ty * 8;
    rect(x + 2, y + 1, 4, 5, 3);
    rect(x + 3, y + 2, 2, 3, 1);
    rect(x + 1, y + 6, 6, 2, 2);
  };
  cone(15, 6);
  cone(17, 8);
  cone(15, 10);

  // 8) Station 6: Wall Rally Rebound Board (cols 14..17, rows 13..14) — pal 5 (red tin + gold wall)
  setPal(14, 13, 4, 2, 5);
  rect(112, 104, 32, 14, 3);
  rect(113, 105, 30, 7, 1);   // rebound wall
  rect(113, 112, 30, 5, 2);   // red tin strip

  // 9) South Exit Door back to Clubhouse (cols 9..10, rows 16..17)
  setPal(9, 16, 2, 2, 5);
  rect(72, 128, 16, 8, 3);
  rect(73, 129, 14, 6, 2);
  rect(75, 131, 10, 2, 1);
  rect(72, 136, 16, 8, 3);
  rect(74, 136, 12, 6, 1);

  return packBg(px, pal);
}

export const BG = buildGym();
