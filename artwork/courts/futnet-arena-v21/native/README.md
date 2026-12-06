# Approved arena — native tile and sprite sheets

Lossless export of arena-v21 and referee-v8. The background is a 256x256 tile
map, not one large OBJ sprite. Players are excluded; the seated referee is
exported separately. Current gameplay remains unchanged.

Rebuild with `node tools/export-futnet-arena.mjs` from the repository root.
This reads existing native JSON and never reruns image generation/downscaling.

## Sheets for pixel editing

| File | Contents |
| --- | --- |
| `arena-tiles-indexed.png` | 128x120 indexed PNG; 16 columns of 8x8 tiles, 227 used tiles. Four grayscale colors represent pixel indices, not the final palette. |
| `arena-tiles-palette-0.png` … `-7.png` | The same tile indices previewed through each of the eight court palettes. |
| `arena-palettes-4x.png` | Palette rows 0–7, color indices 0–3 left to right. |
| `referee-sheet-indexed.png` | Transparent indexed PNG, 48x32: three 16x32 poses, up / straight / down. Six opaque colors. |
| `referee-layer-0-indexed.png`, `referee-layer-1-indexed.png` | Actual four-color hardware layers, transparent index 0. Composite them to reproduce the full referee. |
| `arena-reconstructed-1x.png` | Full background reconstructed from exported tiles, flip flags and palettes. |

All spritesheet PNGs are genuine indexed PNGs with preserved palette indices.
Referee PNGs have actual transparency; no checkerboard is baked in. Background
index 0 is opaque. PNG editing is supported by ordinary indexed-pixel editors,
but export is currently one-way: rebuilding overwrites edited generated PNGs.
Make persistent edits in the source indexed rows, or retain edited PNGs as
separate files until an importer is added.

Canonical source files are `../study.json` and
`artwork/characters/referee-v8/referee.json` from the repository root. A copy of
the referee source is supplied as `referee-editable.json` for convenience.
The procedural study generators can overwrite manual source changes, so save
post-production variants separately before invoking those generators.

## Court section guide

All coordinates are pixels in the full 256x256 map, origin at top left.

| Map rows | Section |
| --- | --- |
| Y 0–15 | Roof beam, light fixtures and blank scoreboard frame |
| Y 16–47 | Far grandstand and centered aisle |
| Y 48–63 | Far sponsor barrier |
| Y 64–215 | Playing courts, shared textured walkways and runoff |
| Y 116–125 | Net tape/mesh; ground and shadow follow below |
| Y 216–231 | Raised foreground sponsor barrier |
| Y 232–255 | Rear views of chairs and the near central aisle |

Main far baseline Y=71; near baseline Y=197. Referee cell origin (216,94),
16x32, facing left. The referee is absent from the background sheet/map.
No divider rails or isolated bright post dots remain in the walkways.

## Binary and C assets

- `arena.2bpp`: 229 unique tiles × 16 bytes = 3664 bytes.
- `arena.tilemap.bin`: 32x32 logical tile IDs, row-major, 1024 bytes.
- `arena.attributes.bin`: 1024 CGB attributes; palette bits 0–2, X flip bit 5,
  Y flip bit 6. VRAM bank and priority bits are unset for later allocation.
- `arena.palettes.bin`: eight four-color RGB555 palettes, little-endian, 64 bytes.
- `arena-map.json`, `arena-tiles.json`: editable map/palette and tile metadata.
- `referee.2bpp`: 12 deduplicated 8x16 tile pairs = 24 tiles = 384 bytes.
- `referee.palettes.bin`: two OBJ palettes, 16 bytes.
- `referee-metasprites.json`: three frames, eight objects each. Each record has
  absolute top-left `x,y` offsets, even first `tile` ID, and local `palette` 0/1.
- `futnet_arena_assets.c/.h`: GBDK autobanked data arrays. Object records are
  packed `[x,y,tile,palette]`; frame offsets count objects, not bytes. These are
  not GBDK delta-offset metasprite structs and require a small loader.

All IDs are logical/relocatable. Add the chosen VRAM tile and OBJ palette bases
in the loader. Both 8x8 tiles in an 8x16 pair remain adjacent, first ID even.
Horizontal/vertical flip reuse removes four background tiles without changing
any pixel. The combined referee PNG's six colors require both exported layers;
one OBJ palette cannot display all six.

## Validation and integration boundary

The exporter checks PNG color/alpha round-trips, lossless reconstruction of all
background pixels through exported tile IDs/flip attributes, and reconstruction
of both referee layers from packed 2bpp tile pairs and object records.
The generated C data also compiled successfully using the local GBDK compiler
as a standalone object; this does not link it into or test it in the game ROM.

The background uses all eight BG palettes and 227 tiles. The earlier safe scene
allocation provides 176 BG slots, so this exact export requires 51 more slots
or a streaming/reallocation strategy. It is deliberately not assigned into the
current OBJ/font VRAM caches. UI palette coexistence, static referee baking,
busy-scanline sprite budgets, camera/projection and collision changes need to
be handled during game integration. The scoreboard is blank; future digit rendering is not implemented.

These assets are ready for review and loader work, not installed in the ROM.

## Blank scoreboard for dynamic digits

The board has no baked-in numbers. Its inset occupies X=114�141, Y=8�14,
with the lower frame at Y=15. Four tile-aligned score cells support two digits
per team, so Futnet scores 10�15 fit without changing the background layout.

`scoreboard-slots.json` gives map coordinates, glyph offsets and the original
8x8 base pixels for all four cells. `scoreboard-blank-bases-indexed.png` shows
those bases left to right: left tens, left units, right tens, right units.
Future glyphs are 3x5, gold index 2 through BG palette 5, at local Y=1.
The C export includes 64 bytes of base tile graphics and four records in
`futnet_scoreboard_slots`, packed as `[mapX,mapY,glyphX,glyphY]`.

Reserve four unique mutable BG tiles during integration. Copy each blank base,
stamp its digit into the blank glyph area, and replace the relevant map cell
with the reserved tile ID. Keep blank tens when appropriate. Do not overwrite
the shared deduplicated blank tiles: other arena cells may reference them.
Preserve frame pixels and padding when composing numbers. These four runtime
tiles are additional allocation work, not preassigned VRAM slots in this package.
