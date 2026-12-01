# Authored Futnet headers — four-player roster

[Native contact sheet, 6×](roster-6x.png) · [1×](roster-1x.png) · [Front animation](header-front.gif) · [Back animation](header-back.gif)

Two new poses for Spiky, Cap, Crop and Bandana, in front and back views:

| Pose | Shape | Feet / ground baseline |
| --- | --- | --- |
| takeoff | Compressed knees, tucked chin, eyes up, arms low near hips | Last occupied row 22 |
| contact | Upward forehead snap, extended torso, low trailing arms, bent trailing legs | Last occupied row 20; two pixels of airtime |

Every pose is exactly 16×24. `.` is transparent, `1` skin, `2` team jersey/headband and `3` dark hair/outline/shorts/boots. The character's original palette is retained. Index 2 recolors at runtime. Cap keeps her light backwards cap and ponytail; Bandana keeps her tied band and ponytail; Crop keeps his darker skin and compact hair. There is no ball or ground shadow baked into these pixels.

## Files and format

`native.json` has `characters.<id>.frames`, an array of four objects ordered front takeoff, front contact, back takeoff, back contact. Each has `name` (`takeoff` or `contact`), `view` (`front` or `back`), and `rows` (24 strings of 16 palette indices). Select by both name and view. Dimensions, palette, baseline, scale and source bounds are included for reproducibility.

| Character | Source study | Exact prompt | Native preview |
| --- | --- | --- | --- |
| Spiky | [PNG](spiky/generated-source.png) | [Prompt](spiky/prompt.txt) | [2×2, enlarged](spiky/native-preview.png) |
| Cap | [PNG](cap/generated-source.png) | [Prompt](cap/prompt.txt) | [2×2, enlarged](cap/native-preview.png) |
| Crop | [PNG](crop/generated-source.png) | [Prompt](crop/prompt.txt) | [2×2, enlarged](crop/native-preview.png) |
| Bandana | [PNG](bandana/generated-source.png) | [Prompt](bandana/prompt.txt) | [2×2, enlarged](bandana/native-preview.png) |

Each character folder also has transparent native.png and its own native.json. Previews put front above back, takeoff left and contact right. The contact sheet orders Spiky, Cap, Crop, Bandana; the latter pair are previewed in red. GIFs use idle → takeoff → contact → existing land → existing ready → idle, with a fixed ground shadow. GIF timing rounds game ticks to hundredths of a second; source C timers are exact.

## Source and reduction

Four original source studies were generated individually with the built-in image generation tool, referencing each player's approved original preview-8x.png. Original generated PNGs and exact prompts are retained here. `node tools/reduce-player-headers.mjs` reproduces native data and previews using shared scale within each character, palette-area sampling and preservation of isolated source eye marks. It positions takeoff at baseline 22 and contact at 20; no per-pose enlargement or extra runtime lift is used.

## Runtime and export

`tools/player-art.mjs` reads the authored rows. Each view's pose index 6 is contact (tiles 48/128 back/front), and index 7 is takeoff (56/136), reusing the retired bicycle slot. The atlas remains 248 tiles and the knockdown bases stay 64, 144, 168. All tile pixels outside these two poses were compared with the previous atlas and are unchanged.

The 18-tick MOVE_HEADER selector in src/player_anim.c runs:

| Elapsed ticks | Countdown | Pose |
| --- | --- | --- |
| 0–2 | 18–16 | takeoff |
| 3–8 | 15–10 | contact |
| 9–13 | 9–5 | existing land |
| 14–17 | 4–1 | existing ready |

The ground shadow remains at the player's ground position. The other move selectors and match contact/collision logic are unchanged.

Run `node tools/export-player-moves.mjs` after reducing. It also refreshes the canonical complete sheets: front/back rows now contain eight poses including both header phases, for 78 authored frames in 17 sections per player. The packed authoring archive grows by two frames; the resident runtime atlas does not grow.
