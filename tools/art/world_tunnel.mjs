// Match Tunnel (20x18 GBC interior) for PocketFutsal RPG!
// Dramatic players' tunnel leading out to the floodlit pitch:
//   - North glowing stadium pitch archway (cols 7..12, rows 0..3): walk in or press A to play!
//   - Red/gold checkered tunnel carpet down the center (cols 7..12, rows 4..16)
//   - Dark concrete stadium walls with sponsor panels on left & right
//   - Rival Captain waiting in the tunnel for pre-match banter
//   - South exit back to Clubhouse Lobby (cols 9..10, rows 16..17)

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

function buildTunnel() {
  const px = Array.from({ length: PH }, () => new Array(PW).fill(3));
  const pal = Array.from({ length: H }, () => new Array(W).fill(1));
  const plot = (x, y, c) => { if (x >= 0 && x < PW && y >= 0 && y < PH) px[y][x] = c; };
  const rect = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) plot(x + i, y + j, c); };
  const setPal = (tx, ty, tw, th, p) => {
    for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) {
      if (tx + i >= 0 && tx + i < W && ty + j >= 0 && ty + j < H) pal[ty + j][tx + i] = p;
    }
  };

  // 1) Dark tunnel concrete floor (cols 4..15, rows 3..16)
  setPal(4, 3, 12, 14, 0);
  for (let y = 24; y < 136; y++) {
    for (let x = 32; x < 128; x++) {
      plot(x, y, ((x & 7) === 0 || (y & 7) === 0) ? 2 : 1);
    }
  }

  // 2) Thick concrete side tunnel walls (cols 0..3 and 16..19)
  setPal(0, 0, 4, 18, 1);
  setPal(16, 0, 4, 18, 1);
  rect(0, 0, 32, PH, 2);
  rect(0, 0, 16, PH, 3);
  rect(30, 0, 2, PH, 3);
  rect(128, 0, 32, PH, 2);
  rect(144, 0, 16, PH, 3);
  rect(128, 0, 2, PH, 3);

  // Stadium banners on side walls (pal 2 blue/gold, pal 5 red/gold)
  for (let ty = 4; ty <= 12; ty += 4) {
    setPal(2, ty, 2, 2, ty === 8 ? 5 : 2);
    rect(18, ty * 8 + 1, 11, 14, 3);
    rect(19, ty * 8 + 2, 9, 12, 2);
    rect(21, ty * 8 + 4, 5, 8, 1);

    setPal(16, ty, 2, 2, ty === 8 ? 5 : 2);
    rect(131, ty * 8 + 1, 11, 14, 3);
    rect(132, ty * 8 + 2, 9, 12, 2);
    rect(134, ty * 8 + 4, 5, 8, 1);
  }

  // 3) Center red & gold stadium carpet runner (cols 7..12, rows 3..16)
  setPal(7, 3, 6, 14, 5);
  rect(56, 24, 48, 112, 2);
  rect(57, 24, 2, 112, 1);   // gold trim
  rect(101, 24, 2, 112, 1);
  for (let y = 28; y < 132; y += 16) {
    rect(62, y, 36, 2, 1);
  }

  // 4) North wall & bright glowing stadium pitch exit (cols 7..12, rows 0..2) — pal 4 (bright green turf!)
  setPal(4, 0, 12, 3, 1);
  rect(32, 0, 96, 24, 2);
  rect(32, 0, 96, 4, 3);
  setPal(7, 0, 6, 3, 4);
  rect(56, 2, 48, 22, 3);
  rect(58, 4, 44, 20, 0);   // bright stadium floodlight glare
  rect(60, 8, 40, 16, 1);   // bright green pitch beyond tunnel
  rect(62, 14, 36, 10, 2);  // turf stripe
  rect(60, 18, 40, 2, 0);   // pitch touchline

  // 5) South wall + Exit back to Clubhouse (cols 9..10, rows 16..17)
  setPal(0, 17, 20, 1, 1);
  rect(0, 136, PW, 8, 2);
  rect(0, 136, PW, 1, 3);
  setPal(9, 16, 2, 2, 2);
  rect(72, 128, 16, 8, 3);
  rect(73, 129, 14, 6, 2);
  rect(75, 131, 10, 2, 1);
  rect(72, 136, 16, 8, 3);
  rect(74, 136, 12, 6, 1);

  return packBg(px, pal);
}

export const BG = buildTunnel();
