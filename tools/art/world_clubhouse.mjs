// Clubhouse Lobby (20x18 GBC interior) for PocketFutsal RPG Phase 1!
// Warm Mario Tennis GBC style football clubhouse:
//   - North wall: Locker Room door (cols 1..4), League Table Board (cols 6..9),
//     Match Tunnel archway (cols 11..14), Trophy Case (cols 16..18)
//   - Reception / Manager counter (cols 2..6, row 5)
//   - Center blue/gold club crest carpet (cols 7..12, rows 8..12)
//   - Lounge bench & plants on right side (cols 15..17, rows 5..6)
//   - South wall: Training Gym door (cols 2..5) and Clubhouse Exit (cols 14..17)
//
// Background palettes (set in src/world.c):
//   0 = warm oak wood floor & dark trim
//   1 = cream/navy club walls, molding, wooden doors & reception desk
//   2 = royal blue & gold club crest carpet
//   3 = golden trophy case & warm brass lamps
//   4 = green League Table Board & potted plants
//   5 = red/gold Match Tunnel archway & stadium banner

const W = 20, H = 18;
const PW = W * 8, PH = H * 8;

function buildClubhouse() {
  const px = Array.from({ length: PH }, () => new Array(PW).fill(0));
  const pal = Array.from({ length: H }, () => new Array(W).fill(0));
  const plot = (x, y, c) => {
    if (x >= 0 && x < PW && y >= 0 && y < PH) px[y][x] = c;
  };
  const rect = (x, y, w, h, c) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) plot(x + i, y + j, c);
  };
  const setPal = (tx, ty, tw, th, p) => {
    for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) {
      if (tx + i >= 0 && tx + i < W && ty + j >= 0 && ty + j < H) pal[ty + j][tx + i] = p;
    }
  };

  // 1) Warm hardwood plank floor everywhere (rows 3..16)
  for (let y = 24; y < 136; y++) {
    for (let x = 8; x < 152; x++) {
      const plankY = y & 7;
      const offset = ((y >> 3) & 1) ? 8 : 0;
      const plankX = (x + offset) & 15;
      let c = 0;
      if (plankY === 0 || plankX === 0) c = 1;
      else if (plankY === 7) c = 1;
      else if (((x + y) & 15) === 3 && plankY === 3) c = 2;
      plot(x, y, c);
    }
  }

  // 2) Perimeter dark wood walls (left col 0, right col 19, north rows 0..2, south row 17)
  setPal(0, 0, 20, 3, 1);
  setPal(0, 17, 20, 1, 1);
  setPal(0, 3, 1, 14, 1);
  setPal(19, 3, 1, 14, 1);

  // North wall wainscoting (rows 0..2)
  rect(0, 0, PW, 24, 1);
  rect(0, 0, PW, 3, 3);       // ceiling cornice
  rect(0, 3, PW, 1, 2);
  rect(0, 14, PW, 2, 2);      // chair rail
  rect(0, 16, PW, 7, 2);      // lower wood paneling
  rect(0, 23, PW, 1, 3);      // baseboard shadow
  for (let x = 8; x < 152; x += 16) {
    rect(x + 2, 17, 12, 5, 1);
    rect(x + 3, 18, 10, 3, 0);
  }
  // Left & right side walls
  rect(0, 0, 8, PH, 2);
  rect(0, 0, 2, PH, 3);
  rect(7, 24, 1, 112, 3);
  rect(152, 0, 8, PH, 2);
  rect(158, 0, 2, PH, 3);
  rect(152, 24, 1, 112, 3);
  // South wall
  rect(0, 136, PW, 8, 2);
  rect(0, 136, PW, 1, 3);
  rect(0, 142, PW, 2, 3);

  // 3) North Wall: Locker Room Door (cols 2..3, rows 0..2)
  setPal(2, 0, 2, 3, 1);
  rect(16, 4, 16, 20, 3);
  rect(18, 6, 12, 18, 2);
  rect(20, 8, 8, 6, 1);
  rect(20, 16, 8, 6, 1);
  rect(27, 14, 2, 2, 0);  // doorknob

  // 4) North Wall: League Table Board (cols 6..9, rows 0..2) — pal 4 (green board)
  setPal(6, 0, 4, 3, 4);
  rect(48, 3, 32, 19, 3);  // dark border
  rect(50, 5, 28, 15, 2);  // green cork/chalkboard
  // Mini league table rows drawn on board
  rect(52, 7, 24, 1, 0);   // header line
  for (let r = 0; r < 4; r++) {
    rect(52, 10 + r * 2, 12, 1, 1);
    rect(68, 10 + r * 2, 6, 1, 0);
  }
  rect(48, 22, 32, 2, 3);  // chalk ledge

  // 5) North Wall: Match Tunnel Archway (cols 11..14, rows 0..2) — pal 5 (red/gold)
  setPal(11, 0, 4, 3, 5);
  rect(88, 2, 32, 22, 3);   // dark tunnel void
  rect(88, 2, 32, 4, 2);    // red header banner
  rect(90, 3, 28, 2, 1);    // gold stripe
  rect(88, 6, 3, 18, 2);    // left pillar
  rect(117, 6, 3, 18, 2);   // right pillar
  rect(91, 6, 1, 18, 1);    // gold inner trim
  rect(116, 6, 1, 18, 1);
  // Subtle stadium glow at top of tunnel
  rect(94, 8, 20, 2, 1);
  rect(96, 11, 16, 1, 2);
  // Floor welcome runner in front of tunnel (cols 11..14, row 3)
  setPal(11, 3, 4, 1, 5);
  rect(88, 24, 32, 8, 2);
  rect(89, 25, 30, 6, 1);
  rect(91, 26, 26, 4, 2);

  // 6) North Wall: Trophy Case (cols 16..18, rows 0..2) — pal 3 (gold trophies!)
  setPal(16, 0, 3, 3, 3);
  rect(128, 3, 24, 20, 3);  // cabinet frame
  rect(130, 5, 20, 16, 0);  // bright glass interior
  rect(130, 12, 20, 1, 3);  // shelf divider
  // Top shelf trophies
  for (const tx of [133, 141]) {
    rect(tx, 6, 4, 3, 1);
    rect(tx + 1, 9, 2, 2, 2);
    rect(tx, 11, 4, 1, 3);
  }
  // Bottom shelf trophies
  for (const tx of [133, 141]) {
    rect(tx, 14, 4, 3, 1);
    rect(tx + 1, 17, 2, 2, 2);
    rect(tx, 19, 4, 1, 3);
  }

  // 7) Reception / Manager Counter (cols 2..6, row 5) — pal 1
  setPal(2, 5, 5, 2, 1);
  rect(16, 40, 40, 14, 3);
  rect(17, 41, 38, 4, 0);   // counter top highlight
  rect(17, 45, 38, 8, 2);   // front wood panel
  for (let x = 20; x < 52; x += 8) rect(x, 46, 6, 6, 1);
  // Subtle floor shadow under counter
  rect(16, 54, 40, 2, 3);

  // 8) Potted plants in corners (1, 3) and (18, 3) and (18, 15) — pal 4
  const plant = (tx, ty) => {
    setPal(tx, ty, 1, 1, 4);
    const x = tx * 8, y = ty * 8;
    rect(x + 1, y + 1, 6, 4, 2);
    rect(x + 2, y + 0, 4, 3, 1);
    rect(x + 2, y + 5, 4, 3, 3);
    rect(x + 3, y + 6, 2, 1, 0);
  };
  plant(1, 3);
  plant(18, 3);
  plant(1, 15);
  plant(18, 15);

  // 9) Center Royal Blue & Gold Club Crest Carpet (cols 7..12, rows 8..12) — pal 2
  setPal(7, 8, 6, 5, 2);
  rect(56, 64, 48, 40, 3);   // dark outer border
  rect(57, 65, 46, 38, 1);   // gold trim
  rect(59, 67, 42, 34, 2);   // royal blue carpet field
  // Stylized football emblem in center of carpet
  rect(74, 78, 12, 12, 1);
  rect(75, 79, 10, 10, 0);
  rect(78, 82, 4, 4, 3);
  rect(76, 80, 2, 2, 3);
  rect(82, 80, 2, 2, 3);
  rect(76, 86, 2, 2, 3);
  rect(82, 86, 2, 2, 3);

  // 10) Lounge bench on right side (cols 15..17, row 5) — pal 3
  setPal(15, 5, 3, 1, 3);
  rect(120, 40, 24, 8, 3);
  rect(121, 41, 22, 4, 1);
  rect(121, 45, 22, 2, 2);

  // 11) South Wall Doors: Training Gym Door (cols 3..4, row 17) & Club Exit (cols 15..16, row 17)
  // Draw bright welcome mats in row 16 + open doorway thresholds in row 17!
  setPal(3, 16, 2, 2, 4);   // Green mat for Training Gym
  rect(24, 128, 16, 8, 3);
  rect(25, 129, 14, 6, 2);
  rect(27, 131, 10, 2, 0);
  rect(24, 136, 16, 8, 3);
  rect(26, 136, 12, 6, 1);

  setPal(15, 16, 2, 2, 5);  // Red/gold mat for Exit
  rect(120, 128, 16, 8, 3);
  rect(121, 129, 14, 6, 2);
  rect(123, 131, 10, 2, 1);
  rect(120, 136, 16, 8, 3);
  rect(122, 136, 12, 6, 1);

  // Pack into unique 8x8 tiles (same format as mg_*.mjs BG)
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

export const BG = buildClubhouse();
