# Notes for Claude sessions on PocketFutsal

- Music pipeline and mixer ownership: read [MUSIC.md](MUSIC.md) before editing
  BAX tracks, shared instruments, hUGEDriver integration or music build tools.

- Authored headers and fully inverted bicycle kicks: read
  [the animation handoff](docs/claude-header-bicycle-handoff.md) before editing
  those assets, pose slots or stream generators. It includes regeneration,
  timing, memory mappings and validation instructions for the integrated main version.

- A Game Boy Color arcade futsal game (Mario Tennis-style shots) on the engine from
  RogueGB (https://github.com/MrBendel/RogueGB), taken over from Danger Noodle
  (../DangerNoodle when checked out beside this one): look there for systems not
  carried over yet (sprite slots, camera/scrolling, actors, save files in SRAM, far
  RAM, dialogue, music hooks) before writing new ones.
- The design: `docs/design/README.md`. The match is `src/play.c` (its drawing in `src/play_draw.c`, the AI on
  your side in `src/play_ai.c`: one file can't pass its 16 KB bank; the wall mini games run on
  it, `src/play_mini.c`, `play_mode`; each side's character, `src/play_chars.c`, picked on
  `src/select.c`); its state and the
  court's measurements and perspective are in `src/game.h`. The match is drawn on the arena
  (`src/court_arena.c`, laid out in VRAM by `tools/arena.mjs` from
  `artwork/courts/futnet-arena-v21/native`; its fit is `ARENA_*` in game.h); the mini games
  on the match keep the old pitch (tools/tile-art.mjs draws it to match: change both together). `inspiration/` (gitignored) holds Mario Tennis
  sheets for proportions only: never copy from them.
- Engine: GBDK-2020 4.5.0. Reference docs are in `docs/gbdk/` (start with `docs/gbdk/README.md`).
- The user builds and tests with `npm run play` / `npm test` (Node 22+).
- In a cloud session: download GBDK into `tools/` first
  (`curl -fSL -o tools/gbdk-linux64.tar.gz https://github.com/gbdk-2020/gbdk-2020/releases/download/4.5.0/gbdk-linux64.tar.gz`);
  `node tools/build.mjs` extracts it on first use.
- Verify every change with `node tools/test.mjs`. Look at screenshots in
  `build/test-output/` with Read when visuals change; `node tools/test.mjs --update`
  accepts new golden screens.
- Balance changes (strike speeds, reach, the CPU): the tests pin a few outcomes
  (the strike for each ball height, a power shot knocks down an unready player, a dive
  reaches, the CPU returns a serve and scores). Try a spread of shots in a scratch
  script before and after, and a bot match against the CPU.
- The match has no HUD row: the score's on a board in the court art, and the window is an
  overlay along the bottom for a moment (`src/play_hud.c`). Overlays and other scenes' HUDs
  go at the bottom, on the window layer: free in hardware, where the top needs a scanline
  interrupt every frame. Don't move them to the top.
- Keep watchable game state in global, non-static variables.
- Positions are int16 in sixteenths of a pixel (`SUB`, `PX()`, `TO_SUB()` in game.h).
- Bank 0 is for hot code; cold code/data goes in `#pragma bank 255` files or `bank: true`
  assets (README, "Engine rules"). The build fails if bank 0 overflows or passes 90%.
- Game Boy Color only, double speed: a frame is 140,448 CPU cycles (131,328 after vblank,
  `FRAME_LIMIT` in tests/helpers.mjs). Palettes go through `pal_base_*` and `gfx_set_fade`.
- Frame budget: per-frame code avoids 32-bit math and division; VRAM writes go through the
  vblank queue (`gfx_strip`, `gfx_strip_attr`, `gfx_vram_copy`).
- Never commit build output or the extracted `tools/.gbdk-*` folders.

- Illustrated menu/font integration: read `artwork/menus/carousel-v6/ROM-INTEGRATION.md`,
  `artwork/menus/exhibition-v1/README.md` and `artwork/fonts/sports-menu-italic-v1/README.md`.
  `src/exhibition.c` replaces the old setup scene; STATE_SETUP aliases STATE_EXHIBITION.
  Preserve main's arena and four-player engine when changing these menus. The italic
  headings are pre-baked tiles, not widened runtime glyphs. `tools/menu-assets.mjs`
  and `tools/exhibition-assets.mjs` run automatically during the build.
