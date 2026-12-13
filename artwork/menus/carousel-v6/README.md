# Rounded hovering menu bubble

Revision of carousel-v5. Keeps the illustrated icons, title logo, tight carousel spacing and palette-cycled speed lines.

The speech bubble has a four-pixel corner radius. Body and pointer are unioned before outlining, leaving a continuous cream interior. The label, box and pointer bob together by two native pixels above/below their resting position; the icon stays still. Sixteen phases at 125 ms make a two-second loop. The bubble hides during rotation and resets when the next icon settles.

## Review

- `preview.html`: self-contained interactive preview; arrow keys/buttons/swipe rotate, A/Enter selects a preview label.
- `hover-demo.gif`: focused idle animation.
- `carousel-demo.gif`: all four modes and transitions.
- Mode PNGs: native and 4x static previews.

## Rebuild

Run `node tools/art/futnet-carousel-menu.mjs --bubble-hover` from the repository root.

Generate the idle GIF with:

```powershell
ffmpeg -y -loglevel error -framerate 16 -i build/palette-hover-preview/frame-%02d.png -filter_complex '[0:v]split[a][b];[a]palettegen=stats_mode=full[p];[b][p]paletteuse=dither=none' -loop 0 artwork/menus/carousel-v6/hover-demo.gif
```

For the carousel GIF, use `build/carousel-hover-preview/frame-%03d.png` and output `carousel-demo.gif` in this folder.

## Native assets and integration

`bubble-hover.json` and `bubble-hover.2bpp` describe twenty poses: four labels times five unique vertical offsets. Each is a 10x4 tile region (80x32 pixels) placed at (40,40). The shared ROM dictionary contains 260 tiles / 4,160 bytes. Map values are ROM dictionary indices, **not byte-sized VRAM tile IDs**. A game renderer must reserve a BG region and upload/remap the current pose, or design a smaller streaming/cache scheme. These assets do not establish the final combined menu VRAM budget.

Focused icon BG assets and shared generic side/transition OBJ assets retain the v5 format. The speed-line animation remains palette-only; bubble motion requires BG tile/map updates. The preview does not change game routes or the hardware renderer. Earlier revisions are preserved.

## Validation

The generator checks pointer/body continuity, clear rounded corners, exact native 2bpp reconstruction, RGB555 background colors and foreground stability through background palette phases. A minimal-DOM execution of the preview script passed hover ticks and wrapping, all four mode transitions, reverse rotation and selection. Static hover frames were visually reviewed. Hardware playback/performance remains an integration task.
