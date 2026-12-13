# Rally Club — original sports menu font

A rounded athletic block face for Futnet Legends, drawn from original native glyph masks. It does not reuse or trace letters from the inherited Skavengar/RogueGB font sheet. Heavy stems, clipped round corners, open counters and a small lower-face shade connect it to the game's cheerful sports artwork. The current neon sports palette uses fluorescent lime, electric cyan and a deep indigo outline.

The line/canvas and visible capital heights are **16 pixels**, matching the existing `FONT_DISPLAY`. Each glyph is at most eight pixels wide, so the existing text renderer can use it without a wider glyph buffer. Letter widths are proportional (narrow I/1/punctuation); baseline is row 13 with an outline and restrained lower extrusion. Spacing is zero extra pixels between outlined glyph canvases, with a four-pixel space. Lowercase input maps to uppercase.

## Files

- `samples-4x.png`: headings and slider numbers at an integer 4x enlargement.
- `alphabet-4x.png`: complete alphabet, digits and punctuation on a navy inspection background.
- `samples-1x.png`, `alphabet-1x.png`: corresponding native-size previews.
- `font.json`: editable native glyph rows, widths, advances and tile offsets; palette index 0 is transparent.
- `font.2bpp`: 42 glyphs, two tiles each, 1,344 bytes; column-major top/bottom tiles.
- `font.palettes.bin`: the four-color RGB555 preview palette (8 bytes).
- `exhibition-4x.png`: menu capture from the ROM using this heading.

Source: `tools/art/futnet-sports-menu-font.mjs`. Rebuild with:

```powershell
node tools/art/futnet-sports-menu-font.mjs
node tools/build.mjs
```

`tools/fonts.mjs` loads this upright font from native JSON independently of the old font sheet. C scenes can use `FONT_SPORTS` (ID 3) with `text_draw`. The approved [italic alternate](../sports-menu-italic-v1/README.md) is now used for Exhibition and Options headings through pre-baked native tiles. The upright font remains available. The title logo and compact labels are separate artwork.

The preview palette is transparent / lime (192,248,64) / cyan (32,216,232) / indigo (40,40,104), all exactly representable in RGB555. Colors can be changed through scene palettes without regenerating glyph shapes. Exhibition uses a dedicated heading palette; the control colors remain independent. Options assigns the same neon colors to its heading palette. Preview PNGs have an opaque navy inspection background; glyph data and the runtime renderer preserve color-zero transparency.

Validation checks all native dimensions and widths, distinct glyph shapes, lowercase mapping, menu string widths and exact 2bpp reconstruction. `tests/menu-font.test.mjs` covers these invariants.

The full suite passed 223 tests on the initial font integration. After matching the full visible 16px height and applying the neon palette, the font, Exhibition and title suites passed all 10 checks. Browser playtest and ROM captures were refreshed.
