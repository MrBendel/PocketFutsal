# Layered aerial-duel title animation — native prototype

Derived from the user-approved `../aerial-duel-title-v1/master-v4.png`. Spiky, Cap and the ball are separate layers. The approved high-resolution pose pixels are preserved; no regeneration or limb changes were made during export.

## Review

- `title-animation.gif`: six-second animation at 160x144, enlarged 4x without smoothing.
- `preview.html`: self-contained interactive preview. Replay/Space restarts; Skip/Enter reveals the menu; left/right previews menu icons. The menu stays visible after the intro.
- `color-4x.png`, `monochrome-4x.png`, `menu-4x.png`: key compositions.
- `layers-and-native-assets.zip`: aligned source cutouts and native asset data.

The animation is now integrated in the ROM. These HTML/GIF files remain the art prototype; see `../../../docs/TITLE_INTRO.md` for actual playback, build and emulator validation details.

## Layers and preservation

`layers/spiky-source.png`, `cap-source.png`, `ball-source.png` share the master's original 1385x1136 canvas and registration. They have real alpha, not a baked checkerboard. Recombining them reproduces every visible source RGBA pixel exactly (448,629 pixels checked). The ball mask and crop/placement settings are recorded in `manifest.json`; the only touching contours are the boot/ball contacts. The extraction preserves visible source pixels without inventing hidden parts behind the ball.

The `*-native.png` cutouts are aligned to the final 160x144 composition. Each has three visible colors plus transparent zero. Shape-aware alpha sampling and removal of detached alpha specks prevent background fringes; this remains a first native pass and supports further deliberate pixel cleanup.

## Motion and palette

At 30 fps, Spiky eases in from the left, Cap from the right and the ball descends independently. They meet on frame 42, followed by a brief palette flash and hold. Frames 60–84 fade the same indexed art to muted blue monochrome. Frames 86–98 reveal the existing logo, focused icon, speech bubble, arrows and pips. The bubble then retains its idle bob. All interpolated colors are snapped to RGB555.

The scene uses two character palettes and one ball palette in the color phase. Its final poster uses one four-color palette. The monochrome poster replaces the speed-line background treatment; the approved foreground menu palettes remain separate.

## Native budget

The finished poster needs **139 unique 8x8 tiles / 2,224 bytes**. Keeping the individual layer maps and finished poster resident together needs **147 tiles / 2,352 bytes**, plus **192 bytes / six 8x16 objects** for the moving ball. This fits alongside the existing title's 156 BG tiles and 184 OBJ tiles.

`resident.2bpp` and `resident.json` describe the shared tile pool, maps and placements for the complete sequence. All 147 tiles fit in VRAM bank 1 using BG IDs 0–127 and 184–202. IDs 128–183 are deliberately avoided because they overlap the existing bank-1 OBJ art. No bank-0 BG overflow is needed. The moving ball can use bank-0 OBJ tiles starting at 0 and OAM slots 32–37 while the menu sprites are hidden.

`poster.2bpp`, `.tilemap.bin`, `.attributes.bin`, `.palettes.bin` and `.json` are a standalone final-poster export. The poster and resident files have different deduplication orders: use each export's matching maps/placements. Layer exports have local tile indices and their own palette files. All binary glyph/tile data has been decoded and compared to the indexed pixels during generation.

For hardware integration, use BG scrolling for the left portrait and a horizontally positioned window for the right portrait during the entrance, with the ball as OBJ. At rest, switch to the composed BG poster before revealing the carousel, hide the window and the moving ball objects, and restore UI palettes. The ROM implements a three-vblank map handoff, consumes skip presses and hides the ball objects before showing the menu. Emulator tests cover playback, frame timing and menu return; physical hardware testing remains pending.

## Rebuild

```powershell
node tools/art/aerial-title-animation.mjs
ffmpeg -y -loglevel error -framerate 30 -i build/aerial-title-preview/frame-%03d.png -filter_complex '[0:v]split[a][b];[a]palettegen=stats_mode=full[p];[b][p]paletteuse=dither=none' -loop 0 artwork/menus/aerial-title-animation-v1/title-animation.gif
```

The generator validates source partitioning, native 2bpp reconstruction, RGB555 colors and safe tile allocation. A minimal-DOM execution of the embedded preview script passed the full sequence, idle continuity, replay, skip and menu wrapping. The ROM integration and its tests are documented in `../../../docs/TITLE_INTRO.md`.
