# Rally Club Italic — alternate

Separate italic alternate of the original sports menu font. It retains the neon lime/cyan/indigo palette, full 16-pixel capital height, baseline, letter shapes and pen advances. Rows lean progressively right: zero pixels at the baseline to three pixels at the top (about an 11-degree oblique). No raster resampling or smoothing is used, and every ink pixel is preserved.

The upright assets are preserved. Following approval, italic is now the default heading in the ROM's Exhibition and Options screens. Other headings and the title logo remain separate artwork.

## Review and source

- `comparison-3x.png`: upright left, italic right, shown at an integer enlargement. `comparison-1x.png` is the native-size comparison.
- `samples-4x.png`, `samples-1x.png`: italic headings and numbers.
- `alphabet-4x.png`, `alphabet-1x.png`: all 42 glyphs.
- `exhibition-rom-4x.png`, `options-rom-4x.png`: captures of the integrated headings from the running ROM.
- `font.json`, `font.2bpp`, `font.palettes.bin`: native glyphs, column-major top/bottom tile pairs and RGB555 colors.
- `exhibition`, `story-mode`, `mini-games`, `options`: ready-to-load `.2bpp` word tiles and `.json` row-major maps.

Rebuild: `node tools/art/futnet-sports-menu-italic.mjs`. The source imports the original font factory, without modifying upright files.

## Integration

Italic canvases allow a three-pixel right overhang, giving widths up to 11 pixels. Pen advances remain the upright widths, so word spacing and overall line lengths stay close; reserve three extra pixels at the right of a line. Transparent overhangs may overlap adjacent glyph canvases normally.

The existing generic C glyph reader accepts only eight-pixel glyphs, so this alternate is deliberately not registered in `FONTS` as a drop-in runtime font. The build imports the original italic font factory in `tools/exhibition-assets.mjs`, bakes Exhibition into its BG atlas and emits an 80x16 Options word block. Options loads that block into scene tiles 80–99. Both screens preserve the three-pixel overhang. For other headings, use the supplied pre-baked BG word tiles, or extend the reader before using wider glyphs dynamically. The saved word tile maps start at tile zero and need remapping to allocated VRAM IDs.

Generation validates the exact 16-row shape, per-row preservation of all source pixels, no clipping in previews and pixel-for-pixel 2bpp reconstruction for every glyph.

`tests/menu-font.test.mjs` also reconstructs the running ROM's Exhibition and Options headings from VRAM, checking every pixel against the approved italic glyphs and verifying Exhibition's dedicated palette/bank attributes.

Integrated build validation: all 224 tests pass. The standalone browser playtest was rebuilt with the italic headings.

After merging the current arena/doubles main branch, all 251 integration tests pass; both formats launch from the illustrated setup.
