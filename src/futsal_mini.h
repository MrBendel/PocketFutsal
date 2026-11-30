// The mini games on the futsal engine (src/futsal_mini.c): the 2v2 match itself
// (futsal.c, futsal_draw.c) with fs_mode set, so they play as futsal does.
//
//   FM_SLALOM    CONE SLALOM: you alone with the ball at your end; dribble through
//                six gates of cones up the court and score. Clip a cone and it's
//                as if you'd been tackled: down, the ball loose. A missed gate +2 s.
#ifndef FUTSAL_MINI_H
#define FUTSAL_MINI_H
#include <gb/gb.h>
#include <stdint.h>

#define FM_MATCH 0
#define FM_SLALOM 1
extern uint8_t fs_mode;

void fs_mini_enter(void) BANKED;   // from the shell (display off; mg_id)
void fs_mini_update(void) BANKED;  // a frame
#endif
