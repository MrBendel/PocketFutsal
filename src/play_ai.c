#pragma bank 255
// The AI on your side (from play.c, 2026-11-26, to make room in its bank): your
// buttons pressed for you, read by play_update when you_ai is set.
#include <gb/gb.h>
#include <rand.h>
#include "input.h"
#include "state.h"
#include "game.h"
#include "futnet_core.h"
#include "play_ai.h"
#include "play_mini.h"

static int16_t abs16(int16_t v) { return v < 0 ? -v : v; }
static int16_t clamp16(int16_t v, int16_t lo, int16_t hi) { return v < lo ? lo : v > hi ? hi : v; }
static uint8_t coming(uint8_t i) { return i == SIDE_YOU ? ball_vy > 0 : ball_vy < 0; }
// Loose in player i's half (play.c's loose_here).
static uint8_t loose_here(uint8_t i) {
    if (abs16(ball_vx) + abs16(ball_vy) >= SLOW) return 0;
    return i == SIDE_YOU ? PX(ball_y) >= HALFWAY : PX(ball_y) < HALFWAY;
}

// It plays with your buttons and nothing else, as a fair human might: 12-27 frames
// after the CPU strikes it picks where it'll meet the ball (the game's trace, from
// where it stands; a ball going out it lets go), walks there on the d-pad, and once
// there (or with the ball 40 px off) presses A, or B one time in four, then once or
// twice more, holding the d-pad away from the CPU (its aim) three times in four.
uint8_t you_ai;      // non-zero: the AI plays your side
uint8_t ai_seen;     // the CPU's strikes when it last looked
uint8_t ai_wait;     // frames until it reacts (0: not waiting)
uint8_t ai_plan;     // non-zero: it's walking to ai_tx, ai_ty
int16_t ai_tx, ai_ty;
uint8_t ai_btn;      // J_A or J_B
uint8_t ai_aim;      // J_LEFT, J_RIGHT or 0, held once queued
uint8_t ai_presses;  // presses still to make
uint8_t ai_next;     // frames to the next
uint8_t ai_sp_t;     // the power slam: it presses this many frames out (0-7; within 5 is timed)
// How well it plays, as a person might (tools/progression.mjs, 2026-12-02: profiles to
// measure the RPG's progression by): 0 as above; 1 weak, 2 average, 3 strong. How soon
// it reacts, how far off it reads where it'll meet the ball, how many presses it charges
// with, how near it times the power slam coming. Bots only: nothing reads it in play.
uint8_t ai_skill;
extern uint8_t ball_flight, meet_flight[MAX_PLAYERS];
static const uint8_t skill_react[4] = {12, 22, 14, 8};     // frames, + 0-15 (strong: 0-7)
static const uint8_t skill_misread[4] = {0, 15, 7, 3};     // px either way, across and in depth
static const uint8_t skill_presses[4] = {1, 0, 1, 1};      // after the first (+ 0-1, strong): a press is 11 of 32
                                                            // now (was 4, {1, 0, 1, 2} + 0-1): two flash, half a meter; weak, a kick
static const uint8_t skill_sp_mask[4] = {7, 15, 7, 3};     // the power slam's press, frames out
static int16_t misread(void) {
    uint8_t e = skill_misread[ai_skill & 3];
    return e ? (int16_t)(rand() % (e * 2 + 1)) - e : 0;
}

void ai_input(void) BANKED {
    uint8_t pad = 0, press = 0;
    if (pl_shots[SIDE_CPU] != ai_seen) {
        ai_seen = pl_shots[SIDE_CPU];
        ai_wait = play_mode == PM_WALL ? 4 + (rand() & 7) : skill_react[ai_skill & 3] + (rand() & (ai_skill == 3 ? 7 : 15));  // off the wall: quicker, it saw it coming
        ai_plan = ai_presses = 0;
        ai_btn = (rand() & 3) ? J_A : J_B;
        ai_aim = !(rand() & 3) ? 0 : PX(pl_x[SIDE_CPU]) < CENTER_X ? J_RIGHT : J_LEFT;
        ai_sp_t = rand() & skill_sp_mask[ai_skill & 3];
    }
    if (phase == PHASE_SERVE) {
        if (server == SIDE_YOU && !serve_timer && !((uint8_t)frame_count & 15)) press = J_A;
    } else if (phase == PHASE_TOSS) {
        // The kick: at the peak half the time (on fire), else as it falls back.
        if (server == SIDE_YOU && ((ai_sp_t & 1) ? ball_vz <= 0 : ball_vz < 0 && ball_z < TO_SUB(20))) press = J_A;
    } else if (phase == PHASE_RALLY) {
        // The power slam coming: one press, timed by its distance over its speed.
        if (ball_special && last_touch == SIDE_CPU && !sp_try[SIDE_YOU]) {
            int16_t d = PX(pl_y[SIDE_YOU]) - PX(ball_y) - REACH_FWD;
            if ((d << 4) <= (int16_t)ai_sp_t * abs16(ball_vy)) press = ai_btn;
        }
        if (ai_wait && !--ai_wait && coming(SIDE_YOU) && !meet_out[SIDE_YOU]) {
            ai_plan = 1;
            ai_tx = meet_x[SIDE_YOU] + misread();
            ai_ty = clamp16(meet_y[SIDE_YOU] + misread(), 140, 205);
        }
        if (pl_shot[SIDE_YOU] == SHOT_POP) {
            // A control touch queued: free to run, so on to where it'll meet it.
            if (meet_flight[SIDE_YOU] == ball_flight) {
                int16_t dx = meet_x[SIDE_YOU] - PX(pl_x[SIDE_YOU]), dy = meet_y[SIDE_YOU] - PX(pl_y[SIDE_YOU]);
                if (dx > 3) pad = J_RIGHT; else if (dx < -3) pad = J_LEFT;
                if (dy > 3) pad |= J_DOWN; else if (dy < -3) pad |= J_UP;
            }
        } else if (pl_shot[SIDE_YOU]) {
            pad = ai_aim;
            if (ai_presses && ai_next && !--ai_next && !ball_special) press = ai_btn, ai_presses--, ai_next = 8;
        } else if (loose_here(SIDE_YOU) && !pl_move_timer[SIDE_YOU] && !ball_special) {
            press = ai_btn;  // a loose ball: queue, and the game runs you to it
        } else if (ai_plan) {
            if (meet_out[SIDE_YOU] || !coming(SIDE_YOU)) {
                ai_plan = 0;
            } else {
                int16_t dx = ai_tx - PX(pl_x[SIDE_YOU]), dy = ai_ty - PX(pl_y[SIDE_YOU]);
                if (dx > 3) pad = J_RIGHT; else if (dx < -3) pad = J_LEFT;
                if (dy > 3) pad |= J_DOWN; else if (dy < -3) pad |= J_UP;
                // (The power slam coming, it saves its press for the timing, above.)
                // Powering up locks you (you_lock): there first, or near enough to be run onto
                // the spot, or the ball nearly on you (a last kick).
                int16_t near = abs16(PX(ball_y) - PX(pl_y[SIDE_YOU]));
                if (!ball_special && ((abs16(dx) <= 4 && abs16(dy) <= 6) || near < 20 ||
                                      (near < 40 && abs16(dx) <= LOCK_PULL_X && abs16(dy) <= LOCK_PULL_Y))) {
                    pad = 0;
                    press = pl_power[SIDE_YOU] == POWER_MAX ? J_A | J_B : ai_btn;  // full: the power slam
                    ai_presses = skill_presses[ai_skill & 3] + (ai_skill == 3 && (rand() & 1));
                    ai_next = 8;
                    ai_plan = 0;
                }
            }
        }
    }
    joy = pad | press;
    joy_pressed = press;
}


// Your lock, powering up (play.c's player_update, in this bank: play.c's is full).
// Mario Tennis's way: powering up with the ball coming, you're locked, the d-pad only
// aiming (playtest 2026-12-13: "while I'm charging I should be able to hold a direction
// pad to aim without moving the character"; from 2026-12-05 you'd steered on till near
// the spot). Near the spot you'll meet the ball at (meet_x, meet_y: trace.c), you're
// run onto it; further, you stay where you are (get there first, then power up). Your kick's swing locks you where you are; with no
// spot traced yet (or the ball going out), so does powering up; in the mini games,
// powering up locks you at once, as before. 1: locked.
extern uint8_t you_planted, you_swing, pl_auto[MAX_PLAYERS];
extern int8_t pl_wx[MAX_PLAYERS], pl_wy[MAX_PLAYERS];
uint8_t you_lock(void) BANKED {
    if (you_swing) return 1;
    if (!you_planted || play_mode) return you_planted;  // (the mini games: locked from the press, as they were)
    if (meet_flight[SIDE_YOU] != ball_flight || meet_out[SIDE_YOU] || !coming(SIDE_YOU)) return 1;
    int16_t dx = meet_x[SIDE_YOU] - PX(pl_x[SIDE_YOU]), dy = meet_y[SIDE_YOU] - PX(pl_y[SIDE_YOU]);
    if (abs16(dx) > LOCK_PULL_X || abs16(dy) > LOCK_PULL_Y) return 1;  // too far for the pull: locked where you are
    if (dx || dy) {
        int8_t sp = pl_top[SIDE_YOU];
        pl_wx[SIDE_YOU] = (int8_t)clamp16(dx << 2, -sp, sp);  // a quarter of the way (SUB) a frame, near
        pl_wy[SIDE_YOU] = (int8_t)clamp16(dy << 2, -sp, sp);
        pl_auto[SIDE_YOU] = 1;
    }
    return 1;
}

// The CPU's strike as it readies (play.c's cpu_ready, in this bank: play.c's is full).
// r: its roll (bits 0-1 the lob or the drop shot, 2-3 the curve, 4-5 the depth, play.c;
// 6-7 here). 0 a drive, 1 a curve, 2 a lob (A, B), 3 a drop shot (B, A).
// Before: a lob over you if you're up near halfway, a drop shot if you're back on your
// line, one time in four; else a curve one time in four, else power.
// Punishing power (playtest 2026-12-05: three presses made it easy, "it should scale
// with difficulty"): after a strike of yours struck flashing (its trail), one time in
// four, two, three by the difficulty, it plays where you aren't: over you up near the
// net, short with you back, else a drive to the far side from you.
#define PUNISH_UP 176    // px: you nearer the net than this, a lob over you
#define PUNISH_BACK 196  // further back than this, a drop shot
extern uint8_t ball_trail, ball_finisher, fn_pace;
uint8_t cpu_pick(uint8_t i, uint8_t r) BANKED {
    uint8_t o = TEAM(i) ^ 1;  // the other side (its first player)
    int16_t yy = PX(pl_y[o]);
    if (o == SIDE_CPU) yy = (HALFWAY << 1) - yy;  // (your partner's: as if it were across)
    uint8_t p = fn_pace > 2 ? 2 : fn_pace;
    if (last_touch == o && ball_trail && (r >> 6) < p) {  // 0, 1, 2 times in 4
        pl_ai_aim[i] = PX(pl_x[o]) < CENTER_X ? 2 : 0;
        return yy < PUNISH_UP ? 2 : yy > PUNISH_BACK ? 3 : 0;
    }
    if (yy < 160 && (r & 3) == 0) return 2;
    if (yy > 196 && (r & 3) == 1) return 3;
    return ((r >> 2) & 3) == 0;
}

// Your slam (a finisher: only a full meter meets it clean, play.c's meet), readied for:
// once a flight, set for it with a full meter one time in four on Normal, two on
// Expert (Casual never). (Each frame from cpu_update: it's often readied already, for
// the pop-up you slammed.)
static const uint8_t slam_ready[3] = { 0, 0, 2 };  // quarters
uint8_t brace_flight;
extern uint8_t ball_flight;
void cpu_brace(uint8_t i) BANKED {
    if (!ball_finisher || !pl_shot[i] || brace_flight == ball_flight) return;
    brace_flight = ball_flight;
    if ((rand() & 3) < slam_ready[fn_pace > 2 ? 2 : fn_pace]) pl_charge[i] = CHARGE_MAX;
}
