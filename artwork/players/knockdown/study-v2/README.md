# Slip, fall, fully down

Revised with built-in image generation from study-v1/generated-source.png.
Exact edit instructions are saved in prompt.txt; generated-source.png is the
untouched high-resolution output. The ending is fully grounded, with head,
shoulders and hips down, bent knees and naturally connected relaxed arms.
There is no kneeling or getting-up phase.

Run `node tools/reduce-knockdown-study.mjs` (or pass `study-v2`) to regenerate
native-24x24.json, native-24x24.png, native-preview.png and the left/right GIFs.
All poses share one reduction scale; the shorter final silhouette is not
enlarged. Each native frame has three visible colors plus transparency.

Preview timing: slip 8 ticks, fall 8, fully down 24. The GIF holds the fully-down
pose before replaying; the replay is not a get-up animation. This is still an
art review study, not a runtime replacement. Version 1 is kept separately.
