# Aerial-duel title intro

The ROM plays the approved Spiky/Cap aerial-kick illustration once after boot.
Spiky slides in from the left, Cap from the right, and the ball descends between
them. Contact flashes briefly, then the artwork fades to blue monochrome and
becomes the background of the existing four-option carousel. A or Start skips
to the menu and consumes that press. Returning from another scene does not
replay the intro; resetting the ROM does.

`gfx_clear` also resets the window tile map and attributes between scenes, so
the intro's temporary character layer cannot leak into mini-game HUD text.

## Sources and build

- Approved high-resolution drawing: `artwork/menus/aerial-duel-title-v1/master-v4.png`.
- Registered native layers and shared tile pool: `artwork/menus/aerial-title-animation-v1/`.
- Art extraction/prototype: `tools/art/aerial-title-animation.mjs` (only rerun when changing art).
- Build-time export: `tools/title-intro-assets.mjs`, called automatically after `tools/menu-assets.mjs`.
- Playback, skip, palette changes and menu handoff: `src/title.c`.

Run `node tools/build.mjs --quiet` to compile the ROM. No image generator or
image editor is needed for a normal build. Generated C/header assets and the
budget report live in `build/gen/title_intro_art.*` and `build/gen/title-intro-report.json`.
The HTML/GIF in the artwork directory is the earlier art prototype; the ROM
is the authoritative implementation.

## Hardware layout

The intro adds 147 resident BG tiles (2,352 bytes), six 8x16 ball objects
(192 bytes), and 4,986 bytes of banked asset data including maps, motion and
palette tables. The existing 512 KiB ROM allocation has room for these assets.
The only additional persistent state is three bytes: `title_intro_seen`,
`title_intro_active` and `title_intro_frame`.

Bank-1 signed BG IDs 0–127 and 184–202 hold the illustration. IDs 128–183
are deliberately skipped because they alias the menu's bank-1 OBJ tile data.
Shared bank-0 font tiles and the menu's bubble/silhouette graphics stay intact.
The ball uses bank-0 OBJ tiles 0–11 and OAM entries 32–37.

BG scrolling moves Spiky; the hardware window moves Cap. Spiky's last visible
pixel is x70 and Cap's first is x82, so the window's final x80 edge hides no
Spiky pixels. Initial BG scroll is 96 pixels to avoid wrapping an illustration
fragment onto the right edge. Offscreen ball objects are clipped before writing
their unsigned hardware coordinates.

At 60 Hz, contact is frame 84; the color-to-monochrome fade runs frames 120–168.
Three frames queue six rows each of the composed poster/menu map. The next
frame hides the window and ball objects and restores the UI palettes and OAM.
No tile data is streamed during playback and the LCD stays enabled. The moving
ball is hidden before the bubble appears, preserving its ten-object scanline
budget. The menu's former speed-line palette cycle is disabled. Removing a
focused icon restores the poster underneath, rather than erasing it to navy.

## Validation

`node tools/test.mjs` runs the full emulator suite, including boot motion,
skip on A/Start, frame budget, resident tile stability, menu routes and return
without replay. `build/title-intro-performance.json` and
`build/title-menu-performance.json` contain the measured frame budgets.
ROM screenshots are written to `build/test-output/title-intro-*-rom.png`.

Validated: 254 emulator tests pass. The worst sampled intro update is 76,444
cycles (58% of the 131,328-cycle budget); the menu is 47,636 cycles, with at
most ten objects on a scanline. Fixed-bank usage is 14,211 bytes; globals end
at 0xD6E6, leaving 1,818 bytes free after reserving 512 bytes for the stack.
Only the title and Mini Games menu screenshot baselines changed. All existing
gameplay screenshots pass unchanged.

The shared `bootToTitle` test fixture exercises the skip path and restores its
previous fixture clock, preserving deterministic gameplay tests whose AI uses
the global frame counter. The cinematic tests boot independently and exercise
the full real-time sequence.

Physical GBC/flash-cart testing remains necessary, particularly the moving
window edge and the three-vblank map handoff. Hardware-specific LCD color
response may make the muted poster darker than an emulator preview.
