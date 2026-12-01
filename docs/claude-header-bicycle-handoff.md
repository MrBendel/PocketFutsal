# Claude handoff: authored headers and inverted bicycle kicks

This update is integrated on top of main's current gameplay and character-aware loaders (base 65e5bf9). It ports the animation work from a39eb88 and 6b9ec22 without bringing in the separate cast/avatar/body studies. Do not cherry-pick those original commits again after pulling this update.

## Start here

Fetch origin and integrate origin/main into your working branch when your local work is saved. Other worktrees and uncommitted gameplay/HUD work exist in this repository: do not reset or discard them. Use a clean worktree if you need to inspect this update independently. The character-aware stream generator from main is retained; do not replace it with the older single-Spiky exporter.

## Headers: two poses, four players, both views

- Canonical art: artwork/players/header/roster-v1/native.json.
- Schema: characters.<id>.frames is four objects with name (takeoff/contact), view (front/back) and rows (24 strings of 16 characters). Match on BOTH name and view.
- Per-player source PNGs, native previews and exact imagegen prompts are in that directory; README.md links them. header-front.gif and header-back.gif preview the two views.
- tools/player-art.mjs loads these rows into each view's slot 6 (contact) and slot 7 (takeoff). Back/front tile bases are 48/128 for contact and 56/136 for takeoff. Slot 7 was the retired bicycle placeholder.
- src/player_anim.c selects takeoff at countdown 18–16, contact at 15–10, existing land at 9–5 and existing ready at 4–1. Total remains 18 ticks. Contact boots are drawn at canvas row 20 versus baseline 22, so there is NO added runtime header lift. Ground shadows remain at ground position.
- Do not restore shifted idle headers or boxes stamped beside the head. Arms and head/neck are drawn as connected silhouettes.
- The resident atlas stays 248 tiles. The canonical atlas's knockdown bases remain 64, 144, 168. Preserve main's separate streamed per-character knockdown integration.

## Bicycle kicks: fully inverted strike

- Active art: artwork/players/bicycle/v2/native-24.json. Version 1 stays archived.
- Four characters, front and back, three phases each (tuck/strike/recover): 24 poses, all 24×24 with palette indices . / 1 / 2 / 3. In the strike, the boot is at the top and the head is below hips and jersey. These are fresh source drawings, not rotated idle sprites.
- tools/player-animation-library.mjs reads v2. All four canonical sheets are refreshed, including 78 frames across 17 sections per character. Header phases occupy columns 7/8 in the front/back authoring rows.
- Futnet's existing 24-tick bicycle selector and lift values are unchanged. The game streams the new poses through the existing big-pose slots, using each side's selected character. Existing 2v2 bicycle rendering is unchanged.
- Preserve main's tools/export-slide.mjs: it exports 16 frames per character (seven slide, six bicycle, three fall), src/slide_art.c/.h, and src/slide_art_<id>.c. WRAM banks 2/3 hold the two sides' big poses; reactions remain in banks 4/5. The new streams use 2816 bytes for Spiky/Crop and 2752 for Cap/Bandana, below the 4096-byte per-bank budget. At most six hardware sprites per pose. Do not revert to the old 13-frame, 0x900-byte, single-Spiky layout described by the original study branch.

## Regenerate

From the repository root:

```powershell
node tools/reduce-player-headers.mjs
node tools/reduce-inverted-bicycles.mjs
node tools/export-player-moves.mjs
node tools/export-slide.mjs
$env:GBDK_HOME = 'C:/Users/andre/Documents/Claude/PocketFutsal/tools/.gbdk-win64/gbdk'
node tools/test.mjs
```

Only run reducers when changing/reproducing native art; routine gameplay changes do not require regenerating source PNGs. Use the built-in imagegen workflow and original identity references for new artwork, with a native-size readability check. The PNG sources and exact prompts are retained beside both studies.

## Verification

tests/player-animation.test.mjs covers authored header slots/airtime, both-view header timing and fixed ground shadows, fully inverted strikes for all four players, and simultaneous front/back bicycle streaming within the frame budget. Build screenshots are written to build/test-output/header-sequence.png and inverted-bicycle-sequence.png; inspect those after visual changes.

Validated after integration with main: `node tools/test.mjs` passes all 228 tests. Header and inverted-bicycle sequence screenshots were inspected. Main's newer screenshot baselines were retained; only the header golden changed after inspection. Update that baseline selectively after future header edits, not the rest of the suite indiscriminately.
