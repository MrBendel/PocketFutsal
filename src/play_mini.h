// The mini games on the match (src/play_mini.c): the match itself (play.c,
// play_draw.c) with play_mode set, so they play exactly as Futnet does.
//
//   PM_MACHINE  BALL MACHINE: the CPU's a ball machine at the far end, feeding you
//               the match's own shots; return them in.
//   PM_JUGGLE   KEEPY-UPPY alone: your touches pop it up in front of you (the
//               match's control touch), the d-pad steering it; down, it's over.
//   PM_SQUASH   WALL RALLY against the CPU: the net's a wall, the match as it is,
//               the CPU's half drawn folded onto yours (a ball over the net comes
//               back off the wall, the CPU beside you).
//   PM_WALL     WALL RALLY alone, TARGET WALL: the ball comes back off the wall to
//               you (play.c's ball_update), the wall playing the CPU's part.
#ifndef PLAY_MINI_H
#define PLAY_MINI_H
#include <gb/gb.h>
#include <stdint.h>

#define PM_MATCH 0
#define PM_MACHINE 1
#define PM_JUGGLE 2
#define PM_SQUASH 3   // from here on: at a wall, the far half folded onto yours
#define PM_WALL 4
#define PM_NO_CPU ((0x16 >> play_mode) & 1)  // the machine's, alone: the CPU not drawn
#define PM_FOLDED (play_mode >= PM_SQUASH)
extern uint8_t play_mode;
extern uint8_t drill_serve;  // the SERVE drill: you serve every point (play.c), the machine idle
extern uint8_t drill_rings;  // the RINGS drill: rings over the net for your returns (play.c)

#define WALL_CAM 16   // at the wall the camera's still: the face from map row 16, its foot at 80

// From the mini game shell (minigame.c): enter (display off; mg_id, mg_vs) and a frame.
void mini_enter(void) BANKED;
void mini_update(void) BANKED;
// From play.c: the wall's art; the ball at the wall, coming back (PM_WALL; x in SUB,
// its height in ball_z); a point (side: who won it). From play_draw.c: the machine.
void wall_load(void) BANKED;
void wall_cross(int16_t x) BANKED;
void mini_point(uint8_t side) BANKED;
void mini_draw(void) BANKED;
void mini_touch(uint8_t move) BANKED;  // PM_JUGGLE: your touch (after play.c's control())
#endif
