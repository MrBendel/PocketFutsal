# Illustrated menu icons — high-resolution masters and native reductions

`master.png` is a new transparent high-resolution icon sheet generated with the
built-in image_gen tool. The project's original Spiky sprite art and character
portrait study supplied the style references: midnight outlines, warm ivory,
team blues/reds, confident rounded shapes and restrained dimensional shading.
Exact prompt: `prompt.txt`. Order: Story / Exhibition / Mini Games / Options.

User requested a higher-fidelity artwork-first workflow after the procedural
icons missed the desired quality. These new assets preserve shallow graphic
depth instead of faceted physical tiles. Existing characters/logo are unchanged.

## Reduced-size proofs

Run `node tools/art/reduce-menu-icons.mjs` after the master is present.

- `reduction-32-5x.png`: all four 32x32 content proofs.
- `reduction-40-5x.png`: all four 40x40 content proofs, preferred for legibility.
- `native-32/` / `native-40/`: transparent PNGs, native JSON, 2bpp dictionaries,
  maps, attributes and palettes for each icon.
- `reduction-report.json`: source bounds/method and per-icon resource counts.

Every icon has a 48x48 tile-aligned canvas. Actual content is fitted to 32 or
40 pixels with clear margins, preserving aspect ratio and source alpha. Both
sizes sample directly from the master. Premultiplied area sampling avoids dark
alpha halos; alpha is thresholded for clean native sprite-shaped silhouettes.
RGB555 quantization and per-tile palette packing then enforce four colors per
8x8 tile, using up to four local BG palettes for each focused icon. This proof
is not merely a full-color raster shown small. Fine detail can still receive
targeted pixel cleanup after the design is approved.

## Hardware format and renderer change

These are BG-focused icons, not the old one-palette OBJ sprites. Color zero in
each palette is fixed navy. `attributes.bin` holds local palette indices 0–3;
maps are 6x6. PNG alpha is preserved separately in JSON for the prototype;
hardware BG color zero is opaque navy. The focused BG slot starts at (56,72).
Only the settled selected icon is drawn there; movement uses generic OBJ poses.

The 40-pixel versions cost 23–25 unique tiles (368–400 bytes), plus four
palettes and 36-byte map/attribute arrays. Keep those icon palettes separate
from the cycling speed-line palette. Four icon BG palettes + cycling palette
+ three fixed UI palettes fit the eight-palette CGB budget in principle; actual
UI composition, VRAM allocation and VBlank uploads still require integration.

Generation checks native 2bpp/map reconstruction. Transparent PNG alpha was
checked against the exported masks for every icon at both sizes.

Carousel placement: `node tools/art/futnet-carousel-menu.mjs --illustrated`.
See `../carousel-v5/` for the updated interactive/animated preview. Nothing is
installed into gameplay or the title renderer yet.
