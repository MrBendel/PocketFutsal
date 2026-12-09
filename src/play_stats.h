#ifndef PLAY_STATS_H
#define PLAY_STATS_H
// The players' stats turned into the match's numbers, once as it starts (play_stats.c).
#include <gb/gb.h>
#include "teams.h"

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
extern uint8_t pl_speed_lv[MAX_PLAYERS], pl_control_lv[MAX_PLAYERS], pl_power_lv[MAX_PLAYERS];  // 1-8, [you, CPU]
extern uint8_t fn_pace;  // the difficulty: 0 Casual, 1 Normal, 2 Expert
extern int8_t pl_recover[MAX_PLAYERS];  // Speed: frames still after a strike (+), or its pose shorter (-)
extern uint8_t pl_lag[MAX_PLAYERS];     // frames left still, recovering from a strike
void stats_apply(void) BANKED;

// (Shared with play.c.)
#define SERVE_FRAMES 50
#define SERVE_BACK 8      // px: the server stands this far behind the baseline
#define HOME_CPU 24       // the CPU's depth, waiting
#define CONTROL_LIFT 28   // a control touch: about 32 px up, 74 frames
void serve_place(uint8_t side) BANKED;  // a point's start: everyone in place

// The set-up touch (B on the other side's ball), aimed by the d-pad held as you press:
// none or DOWN, up and just behind you (the bicycle kick); UP, forward to the net (a
// stamp, down steep and short); LEFT or RIGHT, out to that side (a volley, sharp).
#define POP_UP 0
#define POP_FWD 1
#define POP_BACK 2
#define POP_SIDE 3
#define POP_WIDE 4        // the side volley's extra angle (fc_wide, eighths)
extern uint8_t pop_way;   // the d-pad as you pressed B
extern uint8_t pop_set;   // the last control touch's (POP_*)
extern uint8_t cpu_pop_way[MAX_PLAYERS];  // each AI player's set (J_* as yours: UP toward the net)
extern uint8_t cpu_sets;     // its sets this match (tests)
void pop_aim(uint8_t i) BANKED;
#define CPU_START 8       // the CPU's meter as it readies
void cpu_ready(uint8_t i) BANKED;  // the CPU readies a strike, or a set
uint8_t pop_finish(uint8_t i, uint8_t move) BANKED;

#endif
