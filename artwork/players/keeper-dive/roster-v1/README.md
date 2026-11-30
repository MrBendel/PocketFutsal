# Keeper dives for the complete roster

Each character has eight low-dive and eight high-dive poses, native 32×24,
three visible colors plus transparency. Spiky's approved study-v1 reduction is
unchanged. Cap, Crop and Bandana have new high-resolution character-specific
variants generated with the built-in image tool using Spiky's study as a pose
reference and each original character sheet as an identity reference.

Exact prompts: [Cap](cap/prompt.txt), [Crop](crop/prompt.txt),
[Bandana](bandana/prompt.txt). Each folder preserves generated-source.png,
native.json and native-preview.png. The root native.json combines all four.

Run `node tools/reduce-roster-additions.mjs`, then
`node tools/export-player-library.mjs`. Every complete character sheet now has
populated low/high keeper rows. Shirt/headband colors support both team
palettes. With three visible colors, glove highlights share the skin/light
index; Crop's version uses his brown palette for that index.

This completes the artwork coverage. Shootout still selects Spiky at runtime;
this does not add a character-selection menu or change save timing/reach.
