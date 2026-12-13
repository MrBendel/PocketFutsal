// Rings over the net (src/play_rings.c): the power meter's only fuel. As the other
// side's shot comes over, a ring hangs over the net for your return: where a good
// return goes (away from them), a gold ring spinning just over the tape. Kick it
// through as it crosses and a quarter of the meter fills; four, and the power slam's
// ready (A+B). The CPU's the same (its rings aren't drawn). Futnet matches only.
#ifndef PLAY_RINGS_H
#define PLAY_RINGS_H
#include <gb/gb.h>
#include "teams.h"
#include <stdint.h>

#define RING_R 10        // px across from its middle: through it
#define RING_RZ 8        // and up and down
#define RING_FILL 16     // of the meter's 64 a ring: four fill it
#define RING_Z 16        // px up: its middle, just over the tape (drives cross 13-26)
extern uint8_t hoop_on[SIDES], hoop_x[SIDES], hoop_z[SIDES];  // by side: its ring for its next shot
extern uint8_t hoop_hits[SIDES];  // rings kicked through this match
extern uint8_t hoop_flash;    // frames left of yours flashing, kicked through
extern uint8_t hoop_fade;     // frames left of yours fading away, missed
#define RING_FADE 15     // its three thinner frames, 5 frames each
extern uint8_t hoop_cpu_aim;  // the CPU going for its ring (play.c aims it)
extern uint8_t hoop_shown;    // yours drawn last frame (one more call hides it)
extern uint8_t hoop_earn[SIDES];  // by side: a good touch made (play.c), a ring for its next return
#define RING_RALLY 6     // touches in a rally: past them, every return has a ring

// The ball over the net (play.c's ball_update), x in SUB, its height in ball_z, the
// striker last_touch: the striker's ring judged, the other side's set up.
void ring_cross(int16_t x) BANKED;  // (hoop_on: 0 none, 2 due, 1 up)
// Its tiles, as the match loads (play_draw_load), and none yet.
void ring_load(void) BANKED;
// Your ring, drawn (play_draw.c): OAM_RING, OAM_RING + 1.
void ring_draw(void) BANKED;
#endif
