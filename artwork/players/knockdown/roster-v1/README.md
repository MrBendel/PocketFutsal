# Complete roster: slip, fall, fully down

All four characters now have three distinct, generated fall poses, reduced to
24×24 using three visible colors plus transparency. Phases last 8/8/24 ticks.
There is no get-up frame. `falls-right.gif` and `falls-left.gif` compare Spiky,
Cap, Crop and Bandana in that order, blue/blue/red/red.

Spiky uses the approved [study-v2](../study-v2/README.md) unchanged. The other
three received new high-resolution studies using that pose sheet and their
original character art as references, through the built-in image generation
tool. Exact prompts: [Cap](cap/prompt.txt), [Crop](crop/prompt.txt),
[Bandana](bandana/prompt.txt). Each folder preserves generated-source.png,
native.json and native-preview.png.

Run `node tools/reduce-roster-additions.mjs` to reproduce native.json and GIFs,
then `node tools/export-player-library.mjs` to update all four complete sheets.
One shared scale within each character preserves proportions across its poses;
the fully-down pose is not enlarged to fill the height. Six hardware sprites
maximum per pose. Futnet now uses these pixels for Spiky in both team palettes.
The other three are included in the complete sheets; 2v2 retains compact
crouch/stumble rendering until a separate four-actor sprite-budget integration.
