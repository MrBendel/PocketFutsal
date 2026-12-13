# Compact three-quarter referee

Native 16x32 authored umpire/chair study, based on close examination of the
user's reference pose and the local native Mario Tennis court sheet. The image
generator's enlarged side-profile concept is not used as the geometric source.
The character has a compact cap/face, a short diagonal chest highlight, visible
hands, overlapping knee/shin silhouettes and a slender sloped chair support.

Rebuild: `node tools/art/futnet-referee-compact-native.mjs`.

`referee.json` stores all native pixels and hardware layer definitions.
`poses-1x.png` / `poses-10x.png` show up / straight / down head poses. Neck,
body and chair pixels stay fixed from row 10 downward. Both `layer-*.2bpp`
files contain three eight-tile 16x32 frames, column-major left then right.

Six opaque colors are split across two four-color sprite layers. A naive
runtime implementation requires at most eight objects and two palettes;
static chair/body baking can reduce the cost during integration. Generation
checks fixed body pixels, reconstructs all composed indices from both layers,
and decodes the exported 2bpp pixels for exact comparison.

This remains a native art study. No reference-game sprite pixels were copied
into the asset. The arena preview is generated with:
`node tools/art/futnet-arena-large-study.mjs --compact-ref`.
