// The wall mini games (src/play_wall.c): the match itself (play.c, play_draw.c),
// its net a wall. WALL RALLY against the CPU is squash: the match as it is, the
// CPU's half drawn folded onto yours (a ball going over the net comes back off the
// wall, the CPU beside you). Alone (WALL RALLY solo, TARGET WALL), the ball comes
// back off the wall to you (play.c's ball_update), the wall playing the CPU's part.
#ifndef PLAY_WALL_H
#define PLAY_WALL_H
#include <gb/gb.h>
#include <stdint.h>

#define PM_MATCH 0
#define PM_SQUASH 1   // vs the CPU: the far half folded onto yours
#define PM_WALL 2     // alone: the ball comes back off the wall
extern uint8_t play_mode;
// The game in it: wall_game.
#define WG_RALLY 0    // squash, or solo: rebounds in a row
#define WG_TARGET 1   // hit the lit panel, against the clock
extern uint8_t wall_game;

#define WALL_CAM 16   // the camera, fixed: the wall's face from map row 16, its foot at 80

// From the mini game shell (minigame.c): enter (display off) and a frame.
void wall_enter(uint8_t game, uint8_t vs) BANKED;
void wall_update(void) BANKED;
// From play.c: the court's art; the ball at the wall, coming back (PM_WALL; x in
// SUB, its height in ball_z); a point (side: who won it).
void wall_load(void) BANKED;
void wall_cross(int16_t x) BANKED;
void wall_point(uint8_t side) BANKED;
#endif
