// The AI on your side: play_ai.c.
#ifndef PLAY_AI_H
#define PLAY_AI_H
#include <gb/gb.h>
#include "teams.h"
// Tuning shared with play.c (the minigames have their own REACH_FWD).
#define REACH_FWD 8       // px in front a strike reaches
#define SLOW 8            // a ball slower than this (|vx| + |vy|) is loose
void ai_input(void) BANKED;  // sets joy and joy_pressed for you
// Your lock powering up: near the spot you'll meet the ball, run onto it and locked;
// further, the d-pad still yours. 1: locked (play_ai.c).
#define LOCK_PULL_X 24    // px across: this near the spot, you're run onto it (a reach and a half)
#define LOCK_PULL_Y 16    // px in depth
uint8_t you_lock(void) BANKED;
uint8_t cpu_pick(uint8_t i, uint8_t r) BANKED;
void cpu_brace(uint8_t i) BANKED;
extern uint8_t ai_seen, ai_wait, ai_plan, ai_presses, ai_sp_t;
extern uint8_t ai_skill;  // 0 the bot as it was; 1 weak, 2 average, 3 strong (tools/progression.mjs)
extern uint8_t sp_try[MAX_PLAYERS];  // play.c's: pressed since the power slam was struck at you
#endif
