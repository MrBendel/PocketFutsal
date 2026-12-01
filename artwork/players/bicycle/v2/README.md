# Fully inverted bicycle kick — v2

[Front animation](bicycle-front.gif) · [Back animation](bicycle-back.gif) · [Native contact sheet](native-24-preview.png) · [Indexed data](native-24.json)

All four original players have separately authored front/back tuck, strike and recovery poses: 24 frames total, each 24×24 with three visible colors plus transparency. On the contact sheet, each character occupies two rows (front, then back); columns are tuck, strike, recover. Character order is Spiky, Cap, Crop, Bandana. The latter pair are previewed in red.

The strike is fully upside down: raised boot and leg at the top, hips above jersey, attached neck and inverted head below the torso. Both feet are above the head. Arms connect to the lower shoulders and spread for balance. These are fresh acrobatic drawings, not rotated copies of idle. The earlier reclined scissor poses remain archived in ../v1/.

## Sources and native export

| Player | Generated source | Exact prompt | Native preview |
| --- | --- | --- | --- |
| Spiky | [PNG](spiky/generated-source.png) | [Prompt](spiky/prompt.txt) | [PNG](spiky/native-preview.png) |
| Cap | [PNG](cap/generated-source.png) | [Prompt](cap/prompt.txt) | [PNG](cap/native-preview.png) |
| Crop | [PNG](crop/generated-source.png) | [Prompt](crop/prompt.txt) | [PNG](crop/native-preview.png) |
| Bandana | [PNG](bandana/generated-source.png) | [Prompt](bandana/prompt.txt) | [PNG](bandana/native-preview.png) |

Four individual source sheets were generated with the built-in image generation tool. Spiky used the original approved roster preview as a reference. The other three used Spiky's pose study plus their own original roster preview for identity. Cap keeps her backwards cream cap and ponytail; Crop his dark skin and compact hair; Bandana her tied team-colored headband and ponytail. generation.json records source provenance. Original generated pixels, including their ambient translucent haze, are retained; the derived sprites have binary transparency.

Run `node tools/reduce-inverted-bicycles.mjs` to reproduce the native JSON, transparent PNGs, enlarged previews and GIFs. A shared scale within each character preserves proportions across all six poses. Palette-area reduction preserves isolated source eye marks. All poses use `.` transparent, `1` skin, `2` jersey/headband/socks, `3` dark outline/hair/shorts/boots. The runtime swaps team colors through index 2. Each character folder also contains native.json and native.png.

## Game integration

tools/player-animation-library.mjs selects this version. Run `node tools/export-player-moves.mjs`, then `node tools/export-slide.mjs` to refresh the complete roster sheets and Futnet's streamed big-pose data. Main's character-aware loader is retained: each Futnet side uses its selected character's artwork. The existing 2v2 bicycle rendering is unchanged. See [the Claude handoff](../../../../docs/claude-header-bicycle-handoff.md) for current runtime mappings.

The live sequence retains its 24-tick duration: tuck at countdown 24–21, strike at 20–11, recovery at 10–5, then existing ready at 4–1. Existing lift values remain 4/12/8/2 pixels; the ground shadow stays fixed. GIFs follow those pose/lift boundaries with rounded display timing and an idle hold between cycles. No ball is baked into the sprites.

Every new pose fits the existing maximum of six 8×16 hardware sprites. On current main, each character's big-pose stream has 16 frames including falls, using 2816 bytes for Spiky/Crop or 2752 for Cap/Bandana within a 4096-byte WRAM bank. The two sides use banks 2/3; reactions use 4/5. The resident 248-tile atlas, header slots and canonical knockdown bases are unchanged. Frame-budget and gameplay regression checks remain part of `node tools/test.mjs` (GBDK_HOME required).
