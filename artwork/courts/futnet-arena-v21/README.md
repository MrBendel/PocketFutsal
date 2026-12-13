# Clear walkways between courts

Revision of v20 removes the thin divider rails and their isolated bright post
dots from both shared walkways. The native floor texture/gradient, parallel
court edges, foreground seating and accepted referee-v8 remain unchanged.

Rebuild: `node tools/art/futnet-arena-large-study.mjs --clear-walkways`.

Review `scale-with-players-3x.png` or `study-1x.png` (background only).
Indexed background exports are `study.json` and `study.2bpp`; the separate
referee overlay is described by `referee-placement.json`.

Generation validates indexed pixels, tile-map reconstruction, and palette/tile
limits. This is still an artwork preview, not a gameplay integration.
