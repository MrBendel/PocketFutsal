# Rounded slanted title font — first native pass

Native 16-pixel-high bubble/display font based on the rounded, heavy,
forward-leaning lettering in `inspiration/font.png` (the first font reference).
This is separate from the compact HUD labels and the scoreboard's sports digits.

The requested game-title composition is now **FUTNET / LEGENDS**, with tighter
overlapping lettering, in `../futnet-legends-title-v1/`. The POCKET/FUTSAL images
here are earlier alphabet/style samples, not the current requested title.

40 glyphs: uppercase A–Z, digits 0–9, exclamation, question mark, hyphen and
period. Rendering maps lowercase input to uppercase. Letter widths vary, with
broader M/W and narrow I. Rounded stroke corners, a restrained forward shear,
dark outline and pale lower-face shading provide the title treatment.

Rebuild: `node tools/art/futnet-bubble-font.mjs`.

## Files

- `title-samples-4x.png`: POCKET / FUTSAL, MATCH POINT! and YOU WIN! at native
  pixel size enlarged four times. Every sample fits a 160-pixel-wide screen.
- `alphabet-indexed.png`: transparent indexed PNG atlas, 192x80, eight columns
  of 24x16 cells. Palette index zero is genuinely transparent.
- `alphabet-4x.png`: enlarged alphabet preview on a navy inspection background.
- `pocket-futsal-title.png`: transparent 160x40 two-line title composition.
- `bubble.json`: editable glyph rows, widths, advances, palette and tile offsets.
- `bubble.2bpp`: glyph graphics, 2592 bytes. Each glyph occupies padded 8-pixel
  columns, ordered top/bottom 8x8 tiles per column. Tile offsets/counts are in JSON.
- `bubble.palettes.bin`: one RGB555 palette, transparent/cream/shade/outline.
- `report.json`: dimensions, glyph count and measured sample widths.

The native source shapes and rounding/shear rules are in the generator. Editing
generated JSON/PNGs will be overwritten on regeneration, so save manual variants
separately or update the source before rebuilding.

## Validation and integration

Generation checks native source dimensions, nonempty glyphs, sample line widths,
RGB555 alignment and pixel-for-pixel decoding of every packed 2bpp glyph.

This is a first title-font art pass, not installed in the title screen or the
text renderer. The current proportional font pipeline accepts glyphs at most
eight pixels wide; this font's wider glyphs need a tile-based title layout or
a renderer extension. Pre-render selected title strings and deduplicate tiles
instead of loading the full alphabet at once. Colors can be palette-swapped.
No existing fonts, HUD art, runtime code or approved court assets were replaced.
