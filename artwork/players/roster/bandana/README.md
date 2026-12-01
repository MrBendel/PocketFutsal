# Bandana character sheet

See [the shared guide](../sprite-sheet-guide.md) for runtime mappings and cleanup notes.

| Row | Section | Native Y | Frame size | Frames, left to right |
| --- | --- | --- | --- | --- |
| 1 | `front` | 0–31 | 16×24 | idle → run-a → run-b → ready → kick → volley → header-contact → header-takeoff |
| 2 | `back` | 32–63 | 16×24 | idle → run-a → run-b → ready → kick → volley → header-contact → header-takeoff |
| 3 | `bicycle-front` | 64–95 | 24×24 | tuck → strike → recover |
| 4 | `bicycle-back` | 96–127 | 24×24 | tuck → strike → recover |
| 5 | `side-right` | 128–159 | 16×24 | idle → run-a → run-b |
| 6 | `win` | 160–191 | 16×24 | anticipate → raise-fist → takeoff → apex → descend → land |
| 7 | `loss` | 192–223 | 16×24 | stand → crouch → turn → center → turn-back → settle |
| 8 | `slide-right` | 224–255 | 32×24 | approach → brake → plant → extend → contact → decelerate → kneel → ready |
| 9 | `dive-low-right` | 256–287 | 32×24 | ready → plant → push-off → airborne → reach → descend → land → recover |
| 10 | `dive-high-right` | 288–319 | 32×24 | ready → plant → push-off → airborne → reach → descend → land → recover |
| 11 | `campus-down` | 320–351 | 16×16 | idle → step-a → step-b |
| 12 | `campus-up` | 352–383 | 16×16 | idle → step-a → step-b |
| 13 | `campus-right` | 384–415 | 16×16 | idle → step-a → step-b |
| 14 | `campus-left` | 416–447 | 16×16 | idle → step-a → step-b |
| 15 | `avatar` | 448–479 | 16×16 | portrait |
| 16 | `avatar-32` | 480–511 | 32×32 | dialogue-portrait |
| 17 | `knockdown-right` | 512–543 | 24×24 | slip → fall → fully-down |

All four characters have the same 17 sections and 78 authored frames. Each native sheet is 256×544: eight 32×32 cells per row. Native poses are centered and aligned to the bottom of their cells; crop using each frame's JSON rectangle. Only unused cells within a populated row are transparent.

Files: complete-blue.png / complete-red.png (native), complete-preview.png (labeled 3×), complete.json (rectangles, palettes, frame timing, byte offsets), complete.2bpp (packed frame archive). The archive is not a resident VRAM allocation. complete-review.html previews every section; directional match moves can be mirrored there.

Match/campus sprites use three visible colors plus transparency. Shirt and headband index 2 recolor with the team. The 16×16 avatar has its own transparent palette. The 32×32 avatar has four opaque colors: index 0 is visible background/shading, not alpha. The extra background-only 33rd source row is omitted.

The knockdown is slip → fall → fully-down, lasting 8/8/24 ticks. It has no get-up pose. Low/high dives each have eight phases. Campus cycles use idle → step-a → idle → step-b. Runtime timing is configured by mode.

Header contact and takeoff occupy columns 7 and 8 of the front/back rows (runtime pose slots 6 and 7). Their 18-tick sequence is takeoff 0–2, contact 3–8, existing land 9–13, existing ready 14–17. Contact airtime is drawn within the canvas; the ground shadow stays fixed.

Regenerate: node tools/reduce-roster-additions.mjs (falls/dives), node tools/reduce-player-headers.mjs (headers), node tools/export-player-library.mjs (canonical sheets and this guide), node tools/export-player-moves.mjs (legacy ABI exports). Raw generated sources and exact prompts live under ../knockdown/roster-v1/, ../keeper-dive/roster-v1/ and ../header/roster-v1/.
