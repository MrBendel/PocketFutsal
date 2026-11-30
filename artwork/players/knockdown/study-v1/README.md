# Slip and fall study

Freshly generated with the built-in image generation tool, using the spiky
player's complete preview only as a character/style reference. The exact prompt
is in [prompt.txt](prompt.txt); the untouched output is generated-source.png.
These are new poses, not the old slide frames or a rotated standing character.

Three phases: slip (8 ticks), land seated (20), push up to a kneel (12).
The larger study shows shoulder, elbow, wrist and palm connections, with one
bracing hand behind the hip and bent knees ahead. Head and neck stay upright.

Run `node tools/reduce-knockdown-study.mjs study-v1` to regenerate:

- native-24x24.json: exact rows, source boxes, scale and occupied sprite cells.
- native-24x24.png: three frames at actual size, three colors plus transparency.
- native-preview.png: nearest-neighbor 6x comparison of those same pixels.
- slip-right-loop.gif / slip-left-loop.gif: motion previews at 6x.

One shared scale preserves head/body size across frames. Technical reduction
votes source pixels into skin, team blue and dark outlines; it does not invent
replacement arms or hands. Each frame uses six 8x16 sprites. The final native
canvas is 24x24; the trial 32x24 alignment needed seven sprites for the slip.

This is a review study, not yet loaded by the game. The current local runtime
still uses the earlier slide-pose substitution, which this study is intended to
replace after visual review. No runtime timing or collision changes are made by
the reduction tool.
