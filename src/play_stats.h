#ifndef PLAY_STATS_H
#define PLAY_STATS_H
// The players' stats turned into the match's numbers, once as it starts (play_stats.c).
#include <gb/gb.h>

#define STAT_MID 4
// (Shared with play.c.)
#define SPEED_YOU 22      // a frame, in SUB
#define SPEED_CPU 20
#define ACCEL 3           // SUB a frame each frame: about 8 frames to full speed
#define GRIP 1            // letting go: a coast of 22 frames from full speed (about 15 px)
#define FIRE_MEET 12      // the charge it takes to meet a ball on fire cleanly (the CPU's)
#define FIRE_MEET_YOU 19  // yours: two presses (playtests: people press two or three times before it arrives;
                          // 19 of 32 with 11 a press, 2026-12-05: was 8 with 4. Control moves it 15-25: 2-3 presses)
#define PRESSURE_FREE 30
extern uint8_t pl_speed_lv[2], pl_control_lv[2], pl_power_lv[2];  // 1-8, [you, CPU]
extern uint8_t fn_pace;  // the difficulty: 0 Casual, 1 Normal, 2 Expert
extern int8_t pl_recover[2];  // Speed: frames still after a strike (+), or its pose shorter (-)
extern uint8_t pl_lag[2];     // frames left still, recovering from a strike
void stats_apply(void) BANKED;

#endif
