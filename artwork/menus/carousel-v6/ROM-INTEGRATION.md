# ROM menu integration

The approved v6 design is implemented by `src/title.c`. The native ROM uses resident background tiles and hardware sprites. The aerial-duel intro now fades into a static monochrome background instead of cycling the speed-line palette. See [title intro integration](../../../docs/TITLE_INTRO.md) for its additional assets and hardware allocation. `src/options.c` keeps the match tuning controls accessible.

## Controls and destinations

- Left/right rotates through Story Mode, Exhibition, Mini Games and Options. Up/down are aliases. A or Start opens the focused mode.
- Story Mode opens the existing club/career world. Exhibition opens its format/sets/difficulty setup, then character selection. Mini Games opens the training hub. Options opens match/audio settings. See `../exhibition-v1/README.md` for the setup and playable doubles route.
- Exhibition is the initial selection to preserve quick access to matches. Returning from a scene retains the last focus.
- The bubble hides while rotating, then bobs as one object (box, pointer and label) when settled. A/Start pressed during rotation is remembered and opens the arriving mode.
- Options: up/down chooses a row; left/right or A changes difficulty, match length, player/AI control, player level or music. B returns. Settings persist across scene changes; no new settings save format was added.
- Select+B still toggles music from the carousel.

## Build and preview

```powershell
npm ci --ignore-scripts
node tools/build.mjs
node tools/test.mjs
node tools/bundle.mjs --standalone
```

The build automatically runs `tools/menu-assets.mjs` and writes `build/gen/title_menu.{c,h}` and `build/gen/title-menu-report.json`. It consumes this folder's native icon, speed-line, bubble and silhouette data plus `artwork/fonts/futnet-legends-title-v1/title.json`. Generated C and ROM outputs stay under ignored `build/`.

- `build/pocketfutsal.gb`: playable ROM.
- `build/playtest-standalone.html`: self-contained browser emulator with the ROM embedded.
- `build/title-menu-rom.gif`: recording captured from the running ROM, separate from the earlier artwork preview.

## Hardware allocation

| Resource | Allocation |
| --- | --- |
| Background tiles | 156 tiles / 2,496 bytes, VRAM bank 0, signed BG IDs 80–235 |
| Shared font/frame | BG IDs 0–79 preserved for subsequent screens |
| Bubble sprite tiles | Four labels, 40 tiles each, VRAM bank 1 OBJ IDs 0–159 |
| Silhouette sprite tiles | Three profiles, 24 tiles, bank 1 OBJ IDs 160–183 |
| Total OBJ art | 184 tiles / 2,944 bytes |
| Idle sprites | 20 bubble + 8 silhouettes = 28 |
| Rotating sprites | Bubble hidden, 12 silhouette sprites |
| Scanline maximum | 10; no room for extra overlapping sprites on bubble scanlines |
| BG palettes | 0 monochrome poster; 1 logo; 2 controls/pips; 3 blank; 4–7 focused icon |
| OBJ palettes | 0 bubble, 1 silhouettes |
| ROM asset data | 6,864 bytes including tile data, maps, palettes and movement tables |

All four icons and all bubble labels are loaded with the display off when entering the title. The 260-tile pre-baked BG bubble dictionary from the artwork prototype is **not** loaded: only each label's resting pose is used, in OAM. The hardware sprite positions provide its +/-2 pixel hover. There are zero tile-data uploads while hovering or rotating.

Focus changes queue six icon rows and two pip rows, within the existing eight-strip queue. The illustration is restored under a departing icon. A 16-phase bubble loop takes about two seconds. Rotation uses 16 smoothstep poses over 32 frames. The normal scene fades and music/SFX handling remain in use.

## Verification

`tests/title.test.mjs` checks boot animation, skipping, all routes, wrapping and return focus, input during rotation, music settings, five bob positions, a stable poster palette, unchanged tile data across a full rotation, sprite scanline limits and frame timing. Match/music tests set their match rules independently of menu navigation.

Measured in the headless Color emulator with music: worst sampled menu update 47,636 cycles, intro update 76,444 cycles, against the 131,328-cycle frame limit. Runtime reports are `build/title-menu-performance.json` and `build/title-intro-performance.json`. The combined ROM is 524,288 bytes. The build's fixed-bank and RAM headroom checks pass. Physical Game Boy Color testing is still needed for final display/flicker and timing confirmation.

The title and Mini Games menu screenshot baselines intentionally changed. Two gameplay snapshots (drill-play and slalom-clear) were visually reviewed and refreshed because the new menu changes the global animation phase at entry; gameplay code was not changed.

Current integration preserves the newer arena, playable doubles and its directional partner set attacks. Both Exhibition formats launch. The intro updates only the title and Mini Games menu screenshot baselines; existing gameplay snapshots remain unchanged.
