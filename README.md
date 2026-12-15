# PocketFutsal

A Game Boy Color arcade **futnet** game (football-tennis) in the spirit of Mario
Tennis: singles against the CPU on a court seen in perspective, a net between you,
strikes you charge by pressing early. Built in C
with [GBDK-2020](https://gbdk.org/) 4.5.0 on the engine from
[RogueGB](https://github.com/MrBendel/RogueGB) (by way of Danger Noodle): its build,
VRAM queue, text, fades, sound engine, headless emulator harness, tests and playtest page.

**Status: v0.3, futnet rules.** One court, one CPU opponent, one set to 11 (or the
best of three or five). Proportions measured from Mario Tennis (GBC), rules from futnet: see
the design doc.
The design is in [docs/design/README.md](docs/design/README.md).

## Music workbench

Listen on [Soundcheck](https://mrbendel.github.io/PocketFutsal/music/).
See [MUSIC.md](MUSIC.md) for the BeatBax pipeline, Soundcheck web audition room,
UGE/WAV exports and hUGEDriver integration. Run `npm run music:serve` after
`npm run music:preview` to review tracks before assigning them to game scenes.

Menus play **Find Your Stride - MIDI Melody**; matches and drills play **Under
the Lights**. SELECT+B on the title toggles music. The ROM uses a quieter music
mix behind full-strength SFX, with crowd applause on scores and a rising charge
and impact for monster slams.

## Main menu

At boot, Spiky and Cap slide into an aerial-kick title scene, then fade into
the carousel's monochrome background. A or Start skips to the menu. The intro
plays once per boot; returning from another mode goes straight to the menu.
See [title intro artwork, hardware layout and validation](docs/TITLE_INTRO.md).

LEFT/RIGHT rotates through **Story Mode**, **Exhibition**, **Mini Games** and
**Options**; START/A opens the focused icon. Up/down are navigation aliases.

Exhibition opens a setup screen: **1v1 / 2v2**, **best of 1 / 3 / 5 sets**, and a
**difficulty slider from 1–8**. Up/down selects a setting, left/right changes it,
START proceeds to character selection, and B returns. Difficulty adjusts the
CPU's Speed, Control and Power while preserving your player's stats. Both 1v1 and 2v2 launch the current Futnet engine; doubles adds a CPU partner
and two CPU opponents, with three touches per side and alternating teammates. See [Exhibition setup](artwork/menus/exhibition-v1/README.md).

Options retains the audio and playtest controls. Story Mode opens the club/career
world; league matches are singles, one set each, with penalties at 10 all.

(The earlier 2v2 futsal mode was removed on 2026-12-04 with its engine, court,
goals and art. Its history is in git.)

## Training: mini games and your player's stats

The title's second mode, **Mini Games**, opens the training hub: your **player level**, four stats
(**POWER**, **CONTROL**, **AIM**, **REFLEX**) each with a level and an XP bar, and the
mini games with your best in each. UP/DOWN chooses, A plays, B goes back.

| Mini game | The idea | Trains |
|---|---|---|
| **Ball Machine** | A machine fires balls over the net; return them inside the lines. Three misses and you're out | REFLEX + CONTROL |
| **Target Wall** | Hit the ball at a wall: only the panel that lights up scores. Against the clock | AIM + POWER |
| **Keepy-Uppy** | Juggle: time A to your foot (B to your head) as it drops. How many in a row? | CONTROL + REFLEX |
| **Shootout** | Five penalties each against a rival with its own keeping style: aim and time your shot (or hold DOWN to chip it), watch the keeper lean, then read the kicker and dive | POWER + REFLEX |
| **Cone Slalom** | Dribble through timed cone gates; heavy touches knock the ball loose | REFLEX + CONTROL |

Every game runs through one shell (`src/minigame.c`, the contract in `src/minigame.h`): a
brief card, READY / GO!, START to pause (SELECT, paused, quits without XP), then a
results card with the score, your best and the XP won. A game's score is its XP (times
a per-game rate, plus bonuses for a new best or a win): all of it to the first stat it
trains, half to the second. Levels go to 20; the save is in battery RAM
(`src/progress.c`), so it survives power off. The match modes can read `stat_lv[]`
(`src/progress.h`) to make your player feel the levels.

Each game is `src/mg_<name>.c`, its art `tools/art/mg_<name>.mjs` and its tests
`tests/mg_<name>.test.mjs`; the shell's own tests are in `tests/minigames.test.mjs`.

## Quick start

Needs Node 22+.

```
npm run play     # build, open the playtest page, rebuild + reload on every change
npm test         # build, then run the headless tests
npm run build    # just the ROM: build/pocketfutsal.gb
```

GBDK is found in this order: `$GBDK_HOME`, `tools/gbdk/`, or a release archive
dropped in `tools/` (`gbdk-win64.zip` / `gbdk-linux64.tar.gz` / `gbdk-macos*.tar.gz`,
from <https://github.com/gbdk-2020/gbdk-2020/releases/tag/4.5.0>), which is
extracted on first build.

## How to play

You're blue, at the bottom; the CPU is red, at the top; a net between. Futnet singles:
two touches a side and one bounce, anything but your hands. Get the ball over the net
and in (a line is in); a second bounce on their side is your point. Into the net, out,
or a third touch, and it's theirs. Sets are first to 11 by two (15 at most). LEFT/RIGHT on
the title step through the difficulty (Casual, Normal, Expert: how hard the CPU hits, its
Power) and one set or the best of three.

| Button | What it does |
|---|---|
| D-pad | Run (eight ways) in your half. Ready (from the press), or with the ball tossed: it only aims. Before your toss: walk along the baseline |
| A | Ready a **power shot**, straight. Serving: toss the ball up, then kick it (a drive); at the top of the toss it's on fire, **NICE!** |
| B | Ready a **curve**, bending in to the side you hold. Serving: toss it, then kick it (a curve) |
| A, B / B, A in a quick roll | A **lob** over them / a **drop shot** just past halfway: the second button within a moment (12 frames) of the first; it stays one till it's struck |
| A flashing marker | A lob or pop-up coming to you: three tight rings round the spot, the light chasing in to it, quicker as it comes down (a drop shot: one small ring). Be there (queued, you're run there) and mash: with four presses you jump and bicycle-kick it, a **slam**, the fastest ball in the game (a lob floats down slowly to give you time). A for a red one (straight), B for blue (bending), both buttons for **gold** (faster; only a full meter meets it clean) |
| Up at the net, mash | A ball of the CPU's coming over high (14 px up or more) while you're within 30 px of the net: four presses and you leap and bicycle-kick it down, a **smash**: at a slam's speed, steep and short, kicking up high off its bounce. Like gold, only a full meter meets it clean: the CPU fends it up for you to slam |
| A or B again while ready | Tap for more power: the meter fills only as you press, and stays. The ball's speed follows it: a drive, then on fire (eight presses, a red trail), then a slam; you flash from half a meter |
| A + B, the power meter full | The **power slam**: your next clean strike goes gold and fast. Each clean strike in a rally fills the meter a little: four pips show under your feet for a second as it does, each one filled with a blip a note higher. Full, the pips stay, your outline glows gold and "A+B" shows over you the first time; armed, it all blinks faster. The CPU's is a bar under its feet, flashing when it's full |
| A or B as a power slam reaches you | Your one try: within 5 frames of it reaching you, you send it back on fire; too early, too late or never, it knocks you down |
| The other button while ready (or SELECT) | Call the strike off: readied with A, B cancels, and the other way round |
| LEFT / RIGHT while ready | Angle it that way; neutral goes half as far, away from the CPU (it sticks; a marker shows where it'll land) |
| UP / DOWN while ready | Play it deep / short; neutral, away from the CPU: short of it at the back, past it up close |
| START | Pause |

Press A or B to queue a strike, any time in a rally: each press fills the meter (you
flash brighter; holding doesn't, and it doesn't drain); once the ball comes your way, the game runs you
to it, then it goes by itself as the ball arrives. The ball's height picks the strike: a **kick** on the ground, a **volley** at
the waist, a **header**, or a **bicycle kick** for one that's just gone over your head.
Not ready when it reaches you, your first touch **controls** it, up in front of you:
ready a strike as it comes down, and with half a meter your second touch is a **slam**.
Planted out of reach, you **slide** for it: it pops up over the net, and you're on the
floor a moment. A pop-up met in the air is a slam too, on fire, as is a full-meter strike;
meeting a ball on fire takes three eighths of a meter, or it pops up off you (or knocks
you down, if you slide to it or aren't ready). The side that won the point serves, as in
real futnet: from behind the baseline, on the right with your own score even and the left
with it odd, across into the box diagonally opposite (that half of the other half: in, but
outside it, is a fault). Walk along the line, press A or B to toss, and again to kick:
the higher, the harder, and right at the top a **NICE!** serve on fire that only a full
meter meets clean (the CPU mostly pops it up). Leave the toss, and it drops for you to
toss again. The other side serves first in the next set.

## Code structure

| File | What it does |
|---|---|
| `src/main.c` | Boot and the main loop. One scene update per frame; scene changes fade out, `enter()` the new scene, fade in |
| `src/state.h` | Scene IDs (`STATE_TITLE`, `STATE_PLAY`, `STATE_GAME_OVER`), `state_change()`, `wait_frame()` |
| `src/game.h` | The match's watchable state, the court's measurements and its perspective |
| `src/play.c` | The match: the perspective, players, strikes, the CPU, the ball's physics, the futnet rules and scoring |
| `src/play_hud.c` | The score: the board in the court art, the box with the faces before each serve, the banner for a point's call, the power gauges |
| `src/title.c` | Title screen. START seeds the match from the frame it lands on |
| `src/game_over.c` | Full time: who won and the score; START returns to the title |
| `src/input.c` | Reads the joypad once per frame: `joy` (held), `joy_pressed`, `joy_released` |
| `src/gfx.c` | Bank 0: the VRAM write queue (`gfx_strip`, `gfx_vram_copy`), the vblank handler, `bkg_text`, banked copy helpers |
| `src/gfx_setup.c` | Banked: loading the font and frame tiles, clearing the screen, palette fades, framed boxes, numbers |
| `src/vram_queue.s` | Assembly: writes the queued VRAM updates and palettes during vblank |
| `src/text.c` | Banked: proportional text in three fonts (compact, display, italic) from `artwork/fonts/font-sheet.png` |
| `src/scene_text.h` | `draw()`: text from a banked scene's own string constants |
| `src/sfx.c` | Banked: register-level sound effects with priorities |
| `src/palettes.c` | Banked: each scene's Color palettes |
| `tools/build.mjs` | The build: assets, compile, link, bank 0 and work RAM checks |
| `tools/assets.mjs` | PNG → tiles and 16×16 sprite animations; ASCII-art tiles, and tile maps, from `tools/tile-art.mjs` |
| `tools/tile-art.mjs` | Placeholder art: the court drawn in perspective in code (cut into unique tiles and a map), ASCII sprites |
| `tools/fonts.mjs` | The font sheet → glyph tables for `text.c` |
| `tools/serve.mjs` | The local playtest server (live rebuild + reload, saves replays to `replays/`) |
| `tools/bundle.mjs` | The playtest page, emulator and ROM in one HTML file |
| `harness/` | The Boytacean emulator wrapper, CLI runner (`npm run run -- --help`) and CPU profiler |
| `tests/` | Headless tests (`node:test`) and golden screen hashes |

To add a scene: add a `STATE_*` ID and its `*_enter`/`*_update` to `state.h`, add
it to both switches in `main.c`, and to the scene IDs in `tests/helpers.mjs`.

## Engine rules (from RogueGB)

**Game Boy Color only, double speed.** `cpu_fast()` at boot: a frame is 140,448 CPU
cycles, 131,328 after vblank (`FRAME_LIMIT` in `tests/helpers.mjs`). Keep per-frame
code cheap: no 32-bit math or division per frame, VRAM writes through the vblank
queue (`gfx_strip`, `gfx_strip_attr`, `gfx_vram_copy`), not directly while the screen
draws. Profile with `npm run profile -- play`.

**ROM banks.** Bank 0 (0x0000-0x3FFF) is always visible and holds hot code; one
switchable bank at a time is visible at 0x4000-0x7FFF. Cold code goes in
`#pragma bank 255` files with `BANKED` entry points; assets marked `bank: true` in
`tools/assets.mjs` go in switchable banks. Banked code must not `SWITCH_ROM` itself:
use the bank-0 helpers `banked_memcpy`, `banked_sprite_data`, `banked_bkg_data`.
Text drawing reads strings from RAM: banked scenes copy their constants first
(`scene_text.h`). The build fails if bank 0 overflows or passes 90%.

**No HUD row in a match.** The court (160×168, scrolling up and down after the ball,
`cam_y`) has the whole screen. The score is on a board in the court's art, above the far
end, its digits swapped through the vblank queue (as Mario Tennis has it). The window
layer is an overlay along the bottom only for a moment: the score box with each
player's face before each serve, a banner for a point's call or PAUSED (`play_hud.c`).
The hardware draws the window to the bottom of the screen for free; at the top it would
need a scanline interrupt every frame. Other scenes keep a HUD row at `HUD_WY` (`gfx.h`).

**Palettes.** Scenes set `pal_base_bg`/`pal_base_obj` (via `palettes.c`) and call
`gfx_set_fade`; the vblank handler uploads them. The DMG palette registers do
nothing on the Color.

**Watchable state.** Keep game state in global, non-static variables: tests, the CLI
(`--watch`) and the playtest page read them by name from `build/pocketfutsal.noi`.
Set `cpu_idle` to 1 (the playtest page's watches can) to make the CPU stand still.

## Art

The illustrated title carousel is implemented in the ROM. Its controls, artwork
build, VRAM allocation and validation are documented in
[ROM-INTEGRATION.md](artwork/menus/carousel-v6/ROM-INTEGRATION.md).

The original 16-pixel **Rally Club Italic** neon sports font is used for Exhibition
and Options headings. See [italic samples and native assets](artwork/fonts/sports-menu-italic-v1/README.md).
The upright version remains available as `FONT_SPORTS`; the title logo and compact labels are separate.

- `artwork/fonts/font-sheet.png`: the three proportional fonts (from RogueGB).
- `artwork/Fonts for GB Studio/`: the 8×8 tile font and the dialog frame.
- `tools/tile-art.mjs`: placeholder art. The court is drawn a pixel at a time in code,
  in perspective (bands, lines, the net, boards), and cut into unique tiles. The player
  is a generic 16×24 ASCII sprite, Mario Tennis's size, in two views (from behind for
  you, from the front for the CPU) with ten poses each, plus a dive; they load into
  VRAM bank 1. The ball and its shadow are 8×8.
- `inspiration/` (not in the repo): Mario Tennis sheets, for proportions only.
