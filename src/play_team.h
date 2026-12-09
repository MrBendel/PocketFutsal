#ifndef PLAY_TEAM_H
#define PLAY_TEAM_H
#include <gb/gb.h>
#include "teams.h"
// The AI players (play_team.c): where player i heads this frame (ai_dx, ai_dy: -1, 0
// or 1, for play.c's player_update) and when it readies.
extern int8_t ai_dx, ai_dy;
extern uint8_t taker[SIDES];  // doubles: each team's player going for the ball
uint8_t ai_think(uint8_t i) BANKED;  // 0: the player holds this frame (doubles, a partner on a strike's)
#endif
