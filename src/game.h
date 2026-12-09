// The match (play.c): futnet singles (football-tennis) against the CPU, Mario
// Tennis style: you and the CPU each in your own half, a net between. Watchable globals, for the tests and the playtest page.
#ifndef GAME_H
#define GAME_H

#include <stdint.h>

// Positions are in sixteenths of a unit (SUB) on the flat court: x across, y in
// depth from the far baseline (the CPU's) to the near one (yours). One unit is
// a pixel at the near end; the court is drawn in perspective (proj_y, proj_s in
// play.c), squashed toward the far end. Speeds are in sixteenths a frame. A
// player's position is the point under its feet; the ball's is the point under it
// on the court, with its height z (in screen pixels) above that.
#define SUB 16
#define PX(v) ((v) >> 4)
#define TO_SUB(px) ((int16_t)(px) << 4)

// The court (tools/tile-art.mjs draws it to match): futnet singles, 9 m x 12.8 m,
// so each half is a little wider than it's deep. A ball on a line is in.
#define COURT_X0 8     // the sidelines
#define COURT_X1 152
#define CENTER_X 80
#define COURT_FAR 0    // the CPU's baseline
#define COURT_NEAR 224 // yours
#define HALFWAY 112    // the net
#define NET_H 10       // px: the net's height (1.10 m is about 14 at this scale; lower
                       // to play well on a small screen). Lower than this, it's in the net.
#define OUT_X0 -24     // the floor round the court: a ball stops at these edges
#define OUT_X1 184
#define OUT_Y0 -16
#define OUT_Y1 236

// The perspective (tools/tile-art.mjs projY, projS).
#define COURT_SY 32    // the far baseline's map row, px
#define PROJ_K0 92     // rows per unit of depth, /256, at the far and near lines
#define PROJ_K1 164
#define PROJ_S0 111    // the width scale at the far line, /128 (128 at the near)
#define MAP_H 168      // the background: 160 x 168, scrolled up and down
#define CAM_MAX 24     // its scroll: MAP_H - the screen's 144 rows (no HUD row)
// The match's court since arena-v21 (src/court_arena.c): the same formula, fitted
// to the art: the far line on map row 71, the net's foot on 126, the near line on
// 197 (K0 + K1 = 288 makes the court 126 rows deep; 3 K0 + K1 = 504, 55 to the net).
#define ARENA_SY 71
#define ARENA_K0 108
#define ARENA_K1 180
#define ARENA_CAM_MAX 96   // the scroll at the near end: the barrier and the chairs' tops under you (the 256-row map less the screen's 144 would be 112)

// Sides. You (SIDE_YOU) play the near half.
#include "teams.h"  // players and teams: MAX_PLAYERS, SIDES, TEAM(i)
#define SIDE_YOU 0
#define SIDE_CPU 1
#define NOBODY 0xFF

// Scoring (futnet): a set is first to 11 by two, or to 15 (so 15-14 at most); the
// match is one set, or the best of three (match_sets, chosen on the title).
#define SET_POINTS 11
#define SET_CAP 15
#define GOAL_FRAMES 110  // a point's celebration, frames

// The rules of the rally (futnet singles), and how a point was won (point_reason):
// - two touches a side (both yours, one after the other if you like), one bounce;
// - the ball must go over the net and land in, on a line or inside it;
// - a ball off the net is dead: it can't be played again.
#define POINT_NET 1      // in the net
#define POINT_OUT 2      // struck out of the court
#define POINT_BOUNCE 3   // bounced twice (or died) in a half: the other side's point
#define POINT_TOUCHES 4  // a third touch
#define POINT_FAULT 5    // a serve that didn't go over, or didn't come down in the box diagonally across

// Strikes, readied before the ball arrives: A a power shot, straight where the
// d-pad points; B a curve, bending in to the side the d-pad holds. A then B is a
// lob over the other player; B then A a drop shot, dying just past halfway.
#define SHOT_NONE 0
#define SHOT_POWER 1
#define SHOT_CURVE 2
#define SHOT_LOB 3
#define SHOT_DROP 4
#define SHOT_GOLD 5  // both buttons, a slam coming: a gold slam
#define SHOT_POP 6   // B on the other side's ball: a control touch, up in front of you
// Readying a strike plants you until it goes, and you can only ready one with the
// ball coming your way (or loose in your half). Your meter fills only as you press
// (FC_YOU_TAP, 11, each press, the first too: two flash, three fill it) and stays till
// the strike or SELECT; the CPU's fills as it waits, and each tap adds more (up to
// TAP_MAX taps). A full meter on A or B sets the ball on fire.
#define CHARGE_MAX 32
#define TAP_CHARGE 3
#define TAP_MAX 5

// What a strike turned out to be, by the ball's height (pl_move, the pose).
#define MOVE_NONE 0
#define MOVE_KICK 1     // on the ground (and the serve)
#define MOVE_VOLLEY 2   // 5-15 px up
#define MOVE_HEADER 3   // head high, in front
#define MOVE_BICYCLE 4  // overhead and just behind
#define MOVE_SLIDE 5    // planted out of reach: a slide for it, then on the floor
#define MOVE_DOWN 6     // knocked down by a power shot
#define MOVE_CONTROL 7  // reached unready: a first touch, up in front of you, to play again
// A ball only just reached (a slide, or a ball on fire met with less than three
// quarters of a meter) pops up over the net. A pop-up (or your own control) met in
// the air with half a meter is a slam, on fire.

// The rally's phase.
#define PHASE_SERVE 0  // the server has the ball at their feet
#define PHASE_TOSS 1   // it's tossed up: kicked on the second press (at its peak: on fire)
#define PHASE_RALLY 2

// The seed for rand(): taken from frame_count when START is pressed on the title,
// or from test_seed when it's non-zero (tests and replays set it).
extern uint16_t game_seed;
extern uint16_t test_seed;

// --- the match ---
extern uint8_t score[SIDES];      // points, by side
extern uint8_t winner;        // the side that won (game over shows it)
extern uint8_t last_scorer;   // the side that scored last (NOBODY before the first)
extern uint8_t server;        // the player serving this point (TEAM(server): the side)
extern uint8_t phase;         // PHASE_*
extern uint8_t serve_timer;   // counts down before the server may toss (READY)
extern uint8_t serve_right;   // the server's right of the middle (on the screen): into the box left of it across
extern uint8_t serve_box;     // a serve not down yet: it must come down in that box
extern uint8_t serve_nice;    // the serve was kicked at the toss's peak: on fire
extern uint8_t nice_timer;    // frames NICE! still shows (your serve on fire)
extern uint8_t ball_ace;      // a serve kicked at the peak, untouched: only a full meter meets it clean
#define NICE_FRAMES 60
extern uint8_t big_word;      // the big word in the middle: WORD_NICE, WORD_ACE (yours, nice_timer)
#define WORD_NICE 0
#define WORD_ACE 1
extern uint8_t point_ace;     // the last point an ace: ACE_SERVE (the serve never touched), ACE_RETURN
#define ACE_SERVE 1
#define ACE_RETURN 2          // the return of serve never touched by the server
extern uint8_t point_call;    // the score after it, called in the banner's second half: CALL_*
#define CALL_DEUCE 1          // level, 10 all or more: two clear to win
#define CALL_DECIDER 2        // 14 all: the next point wins (the cap, SET_CAP)
#define CALL_YOU 4            // set point to you (with CALL_MATCH: match point)
#define CALL_CPU 8
#define CALL_MATCH 16
extern uint8_t goal_timer;    // a point's celebration counts down, then the serve
extern uint8_t point_reason;  // POINT_*: how the last point was won
extern uint8_t sets[SIDES];       // sets won, by side
extern uint8_t fn_pace;       // Futnet's difficulty, the CPU's Power: 0 Casual, 1 Normal, 2 Expert
extern uint8_t match_sets;    // sets it takes to win the match: 1, 2 (best of three) or 3 (of five)
extern uint8_t match_doubles; // 2v2 chosen on the exhibition setup (setup.c; not playable yet)
extern uint8_t holder;        // the side whose half the ball is in: its touches and bounces
extern uint8_t touches;       // the holder's touches so far
extern uint8_t ball_landings; // bounces in the holder's half
extern uint8_t ball_netted;   // it hit the net: dead
extern uint8_t ball_serve;    // a serve, not yet over the net
extern uint8_t paused;
extern uint8_t cam_y;         // the background's scroll, 0 .. cam_max
extern uint8_t cam_max;       // CAM_MAX, or ARENA_CAM_MAX on the arena
extern uint8_t cam_snap;       // a point's set up: the arena's camera cuts to the serve (play_draw)
extern int16_t cam_dx;        // the arena's pan: the screen this far right of ARENA_SCX
                              // (-ARENA_PAN..ARENA_PAN; 0 off the arena). Sprites' x less it.

// --- the players, by side ---
extern int16_t pl_x[MAX_PLAYERS], pl_y[MAX_PLAYERS];
extern int8_t pl_vx[MAX_PLAYERS], pl_vy[MAX_PLAYERS];  // this frame's step
extern uint8_t pl_face[MAX_PLAYERS];         // 0 right, 1 left (which way strikes and slides go)
extern uint8_t pl_shot[MAX_PLAYERS];         // SHOT_* readied (planted), or SHOT_NONE
extern uint8_t pl_charge[MAX_PLAYERS];       // 0 .. CHARGE_MAX
extern uint8_t pl_hold[MAX_PLAYERS];         // frames charged at the full meter (it gives up after a while)
extern uint8_t pl_move[MAX_PLAYERS];         // MOVE_*: the strike or dive in progress
extern uint8_t pl_move_timer[MAX_PLAYERS];   // its pose shows while this counts down; no touches meanwhile
extern uint8_t pl_power[MAX_PLAYERS];         // the power meter, 0 .. POWER_MAX: full, A+B arms the power slam
extern uint8_t pl_special[MAX_PLAYERS];       // armed: the next clean strike is the power slam
extern uint8_t ball_special;        // the ball's a power slam: only a timed press returns it
#define POWER_MAX 64
extern uint8_t you_ai;             // the AI plays your side (the title's PLAYER: AI)
extern uint8_t pl_shots[MAX_PLAYERS];        // strikes this match
extern uint8_t pl_last_move[MAX_PLAYERS];    // the last strike's MOVE_*, for the tests
extern uint8_t pl_taps[MAX_PLAYERS];         // taps added to this charge
extern uint8_t pl_aim[MAX_PLAYERS];          // 0 left, 1 middle, 2 right: the last way held while queued
extern uint8_t pl_depth[MAX_PLAYERS];        // 0 short, 1 as charged, 2 deep: UP / DOWN while queued
extern int16_t aim_tx, aim_land;   // where a strike's aimed to land (court px)
extern int8_t pl_slide_vx[MAX_PLAYERS], pl_slide_vy[MAX_PLAYERS];  // a slide's step a frame
extern int16_t cpu_tx, cpu_ty;     // where the CPU is heading (court px)
extern int16_t meet_x[MAX_PLAYERS], meet_y[MAX_PLAYERS];  // where each side means to meet the ball (court px)
extern uint8_t meet_out[MAX_PLAYERS];        // the ball's landing out: that side lets it go
extern uint8_t pl_ai_aim[MAX_PLAYERS];  // each AI player's next aim: 0 left corner, 1 middle, 2 right
extern uint8_t pl_ai_depth[MAX_PLAYERS];  // and depth: 0 short, 1 as charged, 2 deep
extern uint8_t cpu_idle;           // non-zero: the CPU's player stands still

// --- the ball ---
extern int16_t ball_x, ball_y, ball_z;
extern int16_t ball_vx, ball_vy, ball_vz;
extern uint8_t ball_power;  // a power shot, on fire until it slows or is met
extern int8_t ball_curve;   // a curve's sideways push a frame, in 1/16 SUB
extern uint8_t ball_curve_t; // frames of it left
extern uint8_t ball_pop;    // a pop-up: met in the air, a slam
extern uint8_t ball_drop;   // a drop shot: it barely bounces
extern uint8_t ball_trail;  // the trail behind it: 0 none, TRAIL_POWER (red), TRAIL_CURVE (blue)
#define TRAIL_POWER 1
#define TRAIL_CURVE 2
#define TRAIL_GOLD 3
extern uint8_t trail_len;   // its dots
extern uint8_t ball_lob;    // a lob: it sits up where it lands (slowed, a high bounce)
extern uint8_t last_touch;  // the side that touched it last
extern uint8_t last_hitter; // the player who did (doubles: never twice in a row)

// The title menu's mode (MODE_* in title.c), kept across scenes.
extern uint8_t game_mode;
#endif
