#pragma bank 255
// The players' stats turned into the match's numbers, once as it starts (out of
// play.c's bank, full). The levels and what they move: play.c's "the players' stats".
#include <gb/gb.h>
#include "game.h"
#include "play_stats.h"

extern uint8_t cpu_straight;
extern int8_t pl_top[2], pl_rise[2], pl_pace[2], cpu_calm;
extern uint8_t pl_accel[2], pl_grip[2], pl_fire_meet[2], pl_aim_in[2], pl_wide[2], pl_true[2];

// (2026-12-03, playtest at level 1: "movement is too fast at level 1. If that's the entry
// level this should be the slowest you'll move in the game": half the middle's, from 16,
// and slower to get going at 1 and 2.)
static const int8_t speed_top[8] = { 11, 14, 18, 22, 24, 26, 28, 30 };  // yours (SPEED_YOU at the middle)
static const uint8_t speed_accel[8] = { 2, 2, ACCEL, ACCEL, ACCEL, ACCEL, ACCEL, ACCEL };
static const int8_t speed_rise[8] = { -6, -4, -2, 0, 2, 4, 6, 8 };   // sixteenths a frame
// Speed's recovery (2026-12-02, "one of the things that makes Mario Tennis feel
// challenging early on is speed and recovery are low so early games are slow and
// deliberate"): frames stood still after a strike's pose (14 frames, a kick), or,
// past the middle, taken off the pose.
static const int8_t speed_recover[8] = { 12, 8, 4, 0, -2, -3, -4, -5 };
static const int8_t control_meet[8] = { 6, 4, 2, 0, -1, -2, -3, -4 }; // + FIRE_MEET(_YOU)
// Control's reach to the sidelines (2026-11-27, playtest: "if you're a player that has
// maxed out control, you should be able to hit shots right to the line"): how far
// inside them a strike can be aimed, the sharpest angle it takes, and how true across
// it flies (quarters: none at the middle, where a strike lands short of its aim, ~10%,
// a curve more; all of it at the top, landing within a few px of the line).
// (2026-11-29, playtest: "on the right and aiming right, I can't hit to the line, it
// goes almost straight": it was aimed 16 px inside at the middle, from where you
// stood, at most half its length across. Now LEFT and RIGHT aim at the line, 8 px
// inside at the middle, as much as three quarters of its length across.)
static const uint8_t control_aim_in[8] = { 20, 16, 12, 8, 6, 4, 2, 1 };
#define CPU_AIM_IN 12
static const uint8_t control_wide[8] = { 5, 5, 6, 6, 7, 8, 9, 10 };  // fc_wide, eighths: 6 at the middle
static const uint8_t control_true[8] = { 0, 0, 0, 0, 1, 2, 3, 4 };
// The CPU's aim: eighths of its strikes straight back down the middle, not angled away
// from you (2026-12-03, playtest at level 1: "the AI hits a lot of hard to return cross
// shots that I don't think are realistic for a level 1 player"). A quarter at the middle,
// the old tuning.
static const uint8_t control_straight[8] = { 6, 5, 3, 2, 2, 1, 1, 1 };
// Power (2026-11-28, after measuring Mario Tennis: its drives cross in about 66 frames
// on Easy, ours 54): how fast a player's drives, headers and serves go, in 64ths up or
// down (rally heat on top). The difficulty (fn_pace, the title's Futnet option) moves
// the CPU's Power two levels: Casual's drives cross in about Mario Tennis's time,
// Expert's an eighth faster than Normal (the old fixed tuning). Lobs, drop shots,
// curves (their arcs and bends are timed), slams and gold aren't touched.
static const int8_t power_pace[8] = { -18, -12, -6, 0, 4, 8, 12, 16 };

static const int8_t cpu_calm_pace[3] = { 0, 16, 40 };  // Casual, Normal, Expert: on its calm
static const uint8_t cpu_meet_pace[3] = { 0, 3, 8 };   // off the charge that meets fire clean
void stats_apply(void) BANKED {
    for (uint8_t i = 0; i < 2; i++) {
        uint8_t s = pl_speed_lv[i], c = pl_control_lv[i];
        if (s < 1 || s > 8) s = STAT_MID;
        if (c < 1 || c > 8) c = STAT_MID;
        pl_top[i] = speed_top[s - 1] - (i ? SPEED_YOU - SPEED_CPU : 0);
        pl_rise[i] = speed_rise[s - 1];
        pl_recover[i] = speed_recover[s - 1];
        pl_lag[i] = 0;
        pl_fire_meet[i] = (i ? FIRE_MEET : FIRE_MEET_YOU) + control_meet[c - 1];
        pl_aim_in[i] = control_aim_in[c - 1];
        // The CPU keeps off the lines (playtest 2026-12-05, "I can womp the CPU" at level
        // 8: a quarter of the points were its drives out, aimed a px inside and landing
        // 4-14 px off at Power 8): its aim at least CPU_AIM_IN inside.
        if (i == SIDE_CPU && pl_aim_in[i] < CPU_AIM_IN) pl_aim_in[i] = CPU_AIM_IN;
        pl_wide[i] = control_wide[c - 1];
        pl_true[i] = control_true[c - 1];
        int8_t p = (int8_t)pl_power_lv[i];
        if (p < 1 || p > 8) p = STAT_MID;
        if (i == SIDE_CPU) p += ((int8_t)fn_pace - 1) << 1;
        pl_pace[i] = power_pace[p < 1 ? 0 : p > 8 ? 7 : p - 1];
        pl_accel[i] = speed_accel[s - 1];
        pl_grip[i] = GRIP;
    }
    {
        uint8_t c = pl_control_lv[SIDE_CPU];
        cpu_straight = control_straight[(c < 1 || c > 8 ? STAT_MID : c) - 1];
    }
    cpu_calm = PRESSURE_FREE + (int8_t)((pl_control_lv[SIDE_CPU] - STAT_MID) << 2);
    if (pl_control_lv[SIDE_CPU] < 1 || pl_control_lv[SIDE_CPU] > 8) cpu_calm = PRESSURE_FREE;
    // The difficulty (playtest 2026-12-05: three presses to the ball on fire made the CPU
    // easy to beat): steadier under fire, and set for it with less meter.
    cpu_calm += cpu_calm_pace[fn_pace > 2 ? 2 : fn_pace];
    pl_fire_meet[SIDE_CPU] -= cpu_meet_pace[fn_pace > 2 ? 2 : fn_pace];
}
