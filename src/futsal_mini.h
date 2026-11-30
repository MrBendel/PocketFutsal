// The mini games on the futsal engine (src/futsal_mini.c): the 2v2 match itself
// (futsal.c, futsal_draw.c) with fs_mode set, so they play as futsal does.
//
//   FM_SLALOM    CONE SLALOM: you alone with the ball at your end; dribble through
//                six gates of cones up the court and score. Clip a cone and it's
//                as if you'd been tackled: down, the ball loose. A missed gate +2 s.
//   FM_SHOOTOUT  SHOOTOUT: penalties, you and a red. Your kick from the spot at the
//                top goal, futsal's own shot, the red in goal (a keeper: its dive is
//                futsal's slide); then its kick at the bottom goal, you in goal.
#ifndef FUTSAL_MINI_H
#define FUTSAL_MINI_H
#include <gb/gb.h>
#include <stdint.h>

#define FM_MATCH 0
#define FM_SLALOM 1
#define FM_SHOOTOUT 2
extern uint8_t fs_mode;
extern uint8_t fs_show;  // the players in it (bits by slot): the others off the court, not drawn

void fs_mini_enter(void) BANKED;   // from the shell (display off; mg_id)
void fs_mini_update(void) BANKED;  // a frame
void fs_mini_ai(uint8_t i) BANKED;   // futsal.c: a player in it but not you, a tick
void fs_step(uint8_t i, int16_t tx, int16_t ty) BANKED;  // futsal.c's step_player
void fs_dive(uint8_t i, int16_t tx, int16_t ty) BANKED;  // futsal.c's slide (tackle_at)
#endif
