# Exhibition setup

Native Game Boy Color setup menu, reached from the Exhibition icon. Header, rounded segmented controls and an eight-step difficulty slider use a shared background tile atlas. The format preview uses the approved transparent 16x16 character heads, with two heads for singles and four for 2v2.

The header now uses the approved 16px neon [Rally Club Italic](../../fonts/sports-menu-italic-v1/README.md) font. Its wider glyphs are baked into the atlas with their full overhang; it is not squeezed into the generic text reader.

## Controls

Up/down moves between Format, Sets, Difficulty and Play Match. Left/right changes the focused setting. Hold left/right to adjust repeatedly. A advances to the next row, or launches from Play Match. Start launches from any row. B returns to the title; character selection's B returns to setup. Settings remain selected when returning.

- Format: 1v1 or 2v2 Futnet. Both launch the current engine. Doubles uses the existing four-player team AI, three-touch rules and rotating serve; the setup initializes the CPU team from the difficulty slider and your partner from your stats.
- Sets: best of 1, 3 or 5; internally `match_sets` is the number of sets needed to win, 1/2/3. Existing match scoring and result/HUD code support three set wins.
- Difficulty: clamped 1–8, applied to CPU Speed, Control and Power when the match launches. Player stats are preserved. `fn_pace=2` (the current engine's Hard tier) gives a neutral extra power offset, so the slider maps directly to all eight stat levels rather than stacking the previous three-tier power adjustment. Other AI behavior uses the existing stat-based tuning.

## Sources and build

- `src/exhibition.c`, `src/exhibition.h`: setup settings, controls, widget updates and launch.
- `tools/exhibition-assets.mjs`: native atlas, widget maps, character heads and palettes.
- Sources: existing compact/display fonts and `artwork/players/mugshots/v4/mugshots-16.json`.
- `node tools/build.mjs` automatically generates `build/gen/exhibition_art.{c,h}` and `exhibition-art-report.json`.
- `node tools/bundle.mjs --standalone` refreshes the browser ROM playtest.

Atlas: 180 BG tiles / 2,880 bytes in VRAM bank 1; 18 OBJ tiles / 288 bytes in bank 0. Background palettes 0/1 provide normal/focused controls; OBJ palettes 0–3 are the heads and 4 is the gold cursor. All tile artwork is loaded with the display off. Widget changes queue tilemap/attribute rows, without tile-data uploads. The shared bank-0 font is preserved on scene changes.

`tests/exhibition.test.mjs` covers format selection and playable singles/doubles launches, all set choices, slider endpoints and held adjustment, CPU stat effects, preserved player stats, return navigation, best-of-five completion, resident tile data and the CPU frame budget. Gameplay fixtures enter character selection directly to preserve their explicitly supplied tuning; UI tests separately exercise the full title/setup/select/match route.

Validation: full suite passed (222 tests). After the final header color polish, all five Exhibition tests passed again. `exhibition-1x.png` and `exhibition-4x.png` are captured from the running ROM, not a separate mockup. Physical hardware testing remains outstanding.

Integration with current main preserves the newer arena and doubles engine. `STATE_SETUP` aliases the illustrated `STATE_EXHIBITION` route; Select on setup retains the AI-playtest toggle. User-level tuning remains in Options.

The integrated main build passes all 251 tests, including the newer arena and doubles suites. The earlier 222-test validation above describes the original standalone UI pass.
