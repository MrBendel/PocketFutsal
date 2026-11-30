# Four-player pixel roster

The canonical complete sheets now contain **76 frames in 17 sections for every
character**: Spiky, Cap, Crop and Bandana. All four include match movement,
front/back bicycles, win/loss cycles, slides, low/high keeper dives, the new
slip/fall/fully-down sequence, campus walks and both avatar sizes.

Start with [the sprite-sheet guide](sprite-sheet-guide.md) for the complete row
map, native dimensions, palettes, runtime mappings and cleanup notes. Each
character folder has its own generated section map. Open complete-review.html
to preview the current animations; older review pages redirect there.

- complete-blue.png / complete-red.png: native 256x544 authoring sheets.
- complete-preview.png: labeled enlargement for each character.
- complete.json / complete.2bpp: crop rectangles, timing, palettes, packed frames.
- complete-roster.png: all four native sheets side by side.

The new [fall studies](../knockdown/roster-v1/README.md) and
[keeper studies](../keeper-dive/roster-v1/README.md) preserve generated sources,
exact prompts and reproducible reductions. Spiky's approved pixels are retained.

Cleanup retires the rotated standing knockdown, inverted-kick bicycle and
synthetic tuck placeholders from the active Futnet atlas. Mini games retain
valid authored reaction snapshots at their fixed frame numbers. Historical
studies remain archived; use complete-* for the current character artwork.

Regenerate with node tools/reduce-roster-additions.mjs, then
node tools/export-player-library.mjs. node tools/export-player-moves.mjs also
refreshes compatibility exports with retired cells empty. Gameplay-specific
VRAM/OAM layouts are documented in the guide; a full authoring sheet is not
loaded wholesale into sprite memory.
