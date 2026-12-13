# FUTNET LEGENDS — overlapping bubble title

Requested two-line title using the native bubble-v1 alphabet:

```text
FUTNET
  LEGENDS
```

The second line is offset eight native pixels right. Letter bounding boxes
overlap by four pixels instead of the alphabet sample's one-pixel overlap.
Glyphs composite left to right, giving each following letter a visible outline
over the previous letter. Both lines stay on the native 16-pixel glyph grid.

Rebuild: `node tools/art/futnet-legends-title.mjs`.

- `title-indexed.png`: transparent indexed 160x40 logo canvas.
- `title-6x.png`: enlarged native preview on navy.
- `title.json`: glyph placements, line widths, palette, tiles and map.
- `title.2bpp`: 48 deduplicated 8x8 tiles (768 bytes).
- `title.tilemap.bin`: 20x5 logical tile IDs (100 bytes).

FUTNET is 70 pixels wide; LEGENDS is 76. The combined staggered composition is
84 pixels wide and centered within the 160-pixel canvas. Native glyph source
remains `artwork/fonts/bubble-v1/bubble.json`; earlier font study examples are
retained, but this is the requested game-title wording.

Generation checks bounds and decodes the 2bpp/map pixels for exact comparison.
Tile indices are relocatable; transparent palette index zero applies to PNGs
and sprites. BG usage needs a chosen panel/scene background for index zero.
No title-screen code or existing runtime font has been changed.
