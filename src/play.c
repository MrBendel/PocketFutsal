#pragma bank 255
// Play: futnet singles (football-tennis) against the CPU, Mario Tennis style. You
// play the near half of a court seen in perspective, the CPU the far one, a net
// between. Two touches a side, one bounce; the ball must go over and land in (a
// line is in). Sets are first to 11 by two (15 at most); the match is one set or
// the best of three.
//
// The ball is always loose: you strike it rather than carry it. With the ball
// coming your way (or loose in your half), A readies a power shot, straight where
// the d-pad points, and B a curve, bending in to the side the d-pad holds; A then
// B in a quick roll is a lob, B then A a drop shot. Readying plants you: each press fills the meter (only presses,
// and it stays; the other button or SELECT calls it off), and the strike goes by itself as
// the ball arrives. Which strike depends on the ball's height: a kick on the
// ground, a volley at the waist, a header, or a bicycle kick for one that's just
// gone over your head. Planted out of reach, you slide for it, and lie there a
// while. A ball only just reached (a slide, a ball on fire met with less than
// three eighths of a meter) pops up over the net, where met in the air with half a
// meter it's a slam, on fire. A full meter sets the ball on fire too. Unready, your
// first touch controls it, up in front of you, to play with your second; on fire,
// it knocks you down and goes on.
//
// Each point starts with a serve (futnet's laws, UNIF 2017), by the side that won
// the last point (you first; the other side first in the next set), from behind the
// baseline: from the right with the server's own score even, the left with it odd,
// across into the box diagonally opposite (that half of the other half, lengthwise).
// Before the toss the server walks along the line, in that half of it. A or B tosses
// the ball up; A or B again kicks it (A a drive, B a curve), harder the higher it is;
// at the toss's peak it's on fire, and NICE! (Left alone, it drops, and they toss
// again.) START pauses.
#include <gb/gb.h>
#include <gb/cgb.h>
#include <rand.h>
#include <gb/metasprites.h>
#include "sfx.h"
#include "state.h"
#include "input.h"
#include "gfx.h"
#include "game.h"
#include "futnet_core.h"
#include "player_anim.h"
#include "slide_art.h"
#include "reaction_art.h"
#include "pitch.h"
#include "play_hud.h"
#include "vfx.h"
#include "proj.h"
#include "trace.h"
#include "sprites.h"
#include "play_chars.h"
#include "play_draw.h"
#include "play_ai.h"
#include "play_mini.h"
#include "play_rings.h"
#include "play_slam.h"
#include "play_stats.h"
#include "league.h"
#include "court_arena.h"

// Sprites: play_draw.c, but for the aim marker (drawn here, with aim_point).
#define S_AIM 6     // the aim marker
#define OAM_AIM 10    // where your queued strike will land

// --- tuning ---
// Running, as Mario Tennis's velocities show (build/scratch/mt/vel.mjs): to full speed
// in about 7 frames, a straight ramp; let go, a coast of about 20 frames, easing down
// evenly; turning round, a skid at the coasting rate for about 9 frames, then the full
// push the other way. Each player's speed, push and grip are their own (pl_top,
// pl_accel, pl_grip), to upgrade. The game running you to the ball, and the CPU, brake
// firmly instead (BRAKE): they stop where they mean to.
#define BRAKE 4           // firm: about 6 frames to a stop
#define SKID_FRAMES 9     // turning round: this long at the grip, then the full push
#define HOLD_MAX 90       // frames at a full meter before the CPU gives up the strike
#define YOU_TAP 4         // your meter: each press adds this (it fills only by pressing, and stays)
#define REACH_X 16        // court px either side a strike reaches (a body width)
#define SLIDE_Z 24        // px: a slide gets a ball this high (a diving header)
#define REACH_BACK 4      // behind (a bicycle kick reaches further)
#define SLIDE_SPEED 48
#define SLIDE_DIAG 34     // each way, a slide on the diagonal (48 / sqrt 2)
#define SLIDE_LUNGE 15    // frames of sliding
#define SLIDE_STRETCH 10  // got there within this many of them: a return; later, a pop-up
// The furthest a slide gets you: your reach plus the lunge (16 + 36 px). No other
// limit: you're run to the ball from anywhere; out of this at the last moment,
// you just miss.
#define SLIDE_REACH (REACH_X + ((SLIDE_SPEED * SLIDE_LUNGE) >> 4))
#define SLIDE_FRAMES 64   // a missed slide: on the floor until this runs out
#define SLIDE_REST 28     // a slide that got there: up sooner
// The ball's pace: Mario Tennis's, a little over a second from one player to the
// other. Gravity is 3/4 SUB a frame each frame (3 frames in 4: ball_fall), so
// speeds and lifts are half what they'd be at gravity 3: the same arcs, twice as long.
// The strikes' speeds and arcs (a drive, fire, a slam, a lob) are futnet_core.h's FC_*.
#define POP_LIFT 32       // a pop-up: about 43 px up, 84 frames
#define DROP_HOP 16       // a drop shot's: about 11 px, 43 frames
#define BOUNCE_DEAD 4     // a bounce lower than this: it rolls
#define POWER_FADE 20     // a ball on fire burns out below this speed (|vx| + |vy|)
#define SLAM_CHARGE FC_SLAM_CHARGE  // your charge for a slam off a pop-up or a lob: two presses (the CPU's: half a meter)
#define SLAM_LEAP_X 28    // px across: your slam's reach, charged, at a lob or a pop-up coming down (a strike's 16)
#define SLAM_LEAP_FWD 20  // px either way in depth (a strike's 4 behind, 8 in front); 12 px of it a leap
#define ZONE_PULL_X 40    // px across: powering up this near the slam zone, you're run to its middle
#define ZONE_PULL_Y 32    // px in depth
#define AIM_IN 16         // px: aimed this far inside the baselines (a long shot lands up to 10 px past its aim); the sidelines, by Control (control_aim_in)
// The power meter (pl_power): a clean strike in a rally adds POWER_GAIN; full, A+B
// together arms the power slam, struck at the next clean strike: SPECIAL_SPEED, gold,
// deep. Only a press timed to within SPECIAL_WINDOW frames of it reaching you (your
// first press after it's struck: no mashing) returns it, on fire; else it knocks you
// down. The CPU times it CPU_SP_TIMED times in 8.

// --- the players' stats (2026-11-26: the RPG's levers, Speed and Control first) ---
// Levels 1-8 (STAT_MID the old fixed tuning), set before the match (the RPG; tests
// write them at the title); play_enter turns them into the numbers below, through
// tables: nothing worked out each frame.
// Speed: top running speed (2 SUB a frame a level; ACCEL and GRIP fixed, so a faster
// player takes longer to get there and coasts further letting go), and getting up
// off a slide: after the lunge the floor time runs 1/16 faster or slower a step.
// Control, the defensive stat: the charge it takes to meet a ball on fire cleanly
// (less, a level up), and for the CPU how much running and pace it takes before it
// mishits (PRESSURE_FREE, 4 more a level). The CPU's side keeps its old handicaps
// at every level: 2 SUB a frame slower (SPEED_YOU - SPEED_CPU), and FIRE_MEET to your
// FIRE_MEET_YOU (its meter fills by itself).
uint8_t pl_speed_lv[2] = { STAT_MID, STAT_MID };
uint8_t pl_control_lv[2] = { STAT_MID, STAT_MID };
uint8_t pl_power_lv[2] = { STAT_MID, STAT_MID };
int8_t pl_pace[2];   // Power's pace for each side, the CPU's moved by the difficulty
uint8_t fn_pace = 1; // the difficulty: 0 Casual, 1 Normal, 2 Expert
int8_t pl_recover[2];
uint8_t pl_lag[2];
uint8_t pl_fire_meet[2];  // the charge that meets a ball on fire cleanly
uint8_t pl_aim_in[2];     // px: how far inside the sidelines a strike can be aimed (control_aim_in)
uint8_t pl_wide[2];       // the widest it angles, eighths of its length (control_wide)
uint8_t pl_true[2];       // how true across it flies, quarters (control_true)
int8_t pl_rise[2];        // Speed's floor time after a slide (speed_rise)
uint8_t pl_rise_acc[2];
int8_t cpu_calm;          // PRESSURE_FREE by the CPU's Control
#define SPECIAL_SPEED 88
#define SPECIAL_LEAP_Z 18  // px: the power slam kicked from the leap at least this high
#define SPECIAL_WINDOW 5
#define CPU_SP_TIMED 2
#define SCUFF 4           // a strike with less charge than this is scuffed into the net
#define KICK_FRAMES 14    // a strike's pose; no touches meanwhile
#define BICYCLE_FRAMES 24
#define BLOCK_FRAMES 16
#define DOWN_FRAMES 40    // knocked down by a ball on fire
#define TOSS_LIFT 27      // the serve's toss: about 30 px up
#define TOSS_STRIKE 20    // px: struck when it falls back to this
#define SERVE_FRAMES 50
#define SERVE_BACK 8      // px: the server stands this far behind the baseline
#define SERVE_IN 4        // px: a serve's aim kept this far (and Control's) inside its box's lines
#define NICE_VZ 4         // the serve's kick at the toss's peak (|vz| this or less, ~11 frames): on fire
#define BALL_R 3          // px: the ball's radius on the court
#define HOME_CPU 24       // the CPU's depth, waiting
#define CPU_PLANT 96      // px: the CPU readies when the ball's this close and it's in place
#define CPU_START 8       // its meter as it readies
#define CPU_LATE 40       // px: and this close, in place or not
#define CPU_REREAD 16     // px: planted, its spot moved this far in depth: it unreadies and runs
#define CONTROL_LIFT 28   // a control touch: about 32 px up, 74 frames
#define CONTROL_FRAMES 8  // its pose: then you can ready your second touch

uint16_t game_seed;
uint16_t test_seed;

uint8_t score[2];
uint8_t winner;
uint8_t last_scorer;
uint8_t server;
uint8_t phase;
uint8_t serve_timer;
uint8_t serve_right;  // the server stands right of the middle (on the screen): diagonal, by their score
uint8_t serve_box;    // the serve's not down yet: it must come down in the box diagonally across
uint8_t serve_nice;   // the serve was kicked at the toss's peak: on fire
uint8_t serve_kick;   // you've pressed to kick the toss: it's struck this frame
uint8_t serve_true;   // a serve struck last frame: trued to its aim now (aim_true)
uint8_t cpu_nice;     // the CPU means to kick its toss at the peak
uint8_t nice_timer;   // NICE! shows this many frames more (play_hud.c)
uint8_t big_word;     // which: WORD_NICE, WORD_ACE
uint8_t point_ace, point_call;  // how the point went, and the score called after it (game.h)
uint8_t server_hits;  // the server's strikes this point (the serve's 1): a return ace leaves it at 1
uint8_t ball_ace;     // a serve kicked at the toss's peak, untouched yet: a full meter meets it clean
#define ACE_PRESSURE 16  // and the CPU's likelier to mishit it (out of 64)
uint8_t goal_timer;
uint8_t point_reason;
uint8_t ball_landings;
uint8_t paused;
uint8_t cam_y;
uint8_t cam_max;  // its scroll's bottom: CAM_MAX, or ARENA_CAM_MAX on the arena

int16_t pl_x[2], pl_y[2];
int8_t pl_vx[2], pl_vy[2];
int8_t pl_top[2];                 // running speed (SUB a frame)
uint8_t pl_accel[2], pl_grip[2];  // speeding up; slowing (the coast, and a turn's skid)
uint8_t pl_skid[2];               // frames turning round so far
uint8_t pl_auto[2];          // the game's running player i to the ball this frame:
int8_t pl_wx[2], pl_wy[2];   // at this velocity (applied next frame, through the momentum)
uint8_t pl_face[2];
uint8_t pl_side[2];
uint8_t pl_shot[2];
uint8_t pl_charge[2];
uint8_t pl_hold[2];
uint8_t pl_move[2];
uint8_t pl_move_timer[2];
uint8_t pl_shots[2];
uint8_t pl_last_move[2];
uint8_t pl_taps[2];
uint8_t pl_combo[2];  // a lob or a drop shot armed: frames it stays armed
#define COMBO_FRAMES 24  // about 0.4 s: press the other button just before the ball arrives
uint8_t pl_flash[2];  // charging: 0 own colors, 1 white, 2 fire
uint8_t pl_aim[2];
uint8_t pl_depth[2];  // 0 short, 1 as charged, 2 deep: UP / DOWN while queued (it sticks)
uint8_t cpu_depth;
int16_t aim_tx, aim_land;  // aim_point()'s answer: where it's aimed to land (court px)
// And the way it's aimed (0 left, 1 straight, 2 right): a curve bends that way. (It
// bent toward the half its spot was in: serving into the left box, every curve bent
// left, RIGHT held or not; playtest 2026-11-29, "the curve doesn't curve the way I'm
// aiming, it goes left more than right".)
uint8_t aim_way;
int8_t pl_slide_vx[2], pl_slide_vy[2];
int16_t cpu_tx, cpu_ty;
int16_t meet_x[2], meet_y[2];  // where each side means to meet the ball (court px)
uint8_t meet_out[2];  // the ball's landing out: that side lets it go
uint8_t ball_flight;    // counts each change in the ball's flight (a touch, a bounce, the net)
uint8_t flight_frame;   // the frame it last changed on
int16_t ball_hx, ball_hwy;  // the ball's centre as last drawn: hardware x + pan, hardware y + camera (for effects)
uint8_t you_leap;  // you leapt at a slam last frame: strike it now
uint8_t meet_slam[2];   // meet_* is the slam spot: a lob or a pop-up, met coming down
uint8_t meet_flight[2]; // the flight each side's meet_* was traced for
uint8_t predict_frame;  // the frame a trace last ran on
uint8_t cpu_aim;
uint8_t cpu_straight;  // eighths of its strikes aimed straight (its Control: play_stats.c)
uint8_t pl_power[2];    // the power meter (game.h)
uint8_t pl_special[2];  // the power slam armed
int16_t you_sx, you_sy;  // where you're drawn this frame (play_hud.c: the meter's sparkle and hint)
uint8_t ball_special;   // the ball's a power slam
uint8_t sp_try[2];      // pressed since the power slam was struck at you (one try)
uint8_t sp_age[2];      // frames since that press
uint8_t sp_timed;       // the last power slam met was timed (tests)
uint8_t cpu_idle;  // non-zero: the CPU's player stands still (tests, the playtest page)

int16_t ball_x, ball_y, ball_z;
int16_t ball_vx, ball_vy, ball_vz;
uint8_t ball_power;
uint8_t ball_gold;    // a gold slam: on fire, and only a full meter meets it clean
int8_t ball_curve;
uint8_t ball_curve_t;
int16_t ball_cacc;  // the curve's push, building up to whole SUBs of speed
uint8_t ball_pop;
uint8_t ball_drop;
uint8_t ball_dropped;  // a drop shot that has bounced (its marker stays till it's met)
uint8_t ball_lob;
uint8_t ball_trail;   // the trail behind it: 0 none, TRAIL_POWER red, TRAIL_CURVE blue
uint8_t trail_len;    // dots in it (2..4, by charge); shrinks to nothing once it's over
uint8_t trail_n;      // frames recorded since the strike (older positions aren't its)
uint8_t trail_i;      // the ring's newest entry
uint8_t trail_pal;    // the last trail's palette (its color as it fades)
int16_t trail_x[16], trail_y[16];  // where the ball was drawn, a frame each (y on the court, not the screen)
uint8_t last_touch;
uint8_t sets[2];
uint8_t match_sets = 1;
uint8_t holder;
uint8_t touches;
uint8_t ball_netted;
uint8_t ball_serve;
uint8_t set_won;  // this point won the set
uint8_t ball_fall;  // counts frames in the air: gravity acts on 3 in 4
// Frames till it comes down again, off its last bounce (its arc, up * 8 / 3, near
// enough): a ball that's bounced in a half lands there a second time this soon.
uint8_t ball_air;

// Your shot on the HUD, where it says YOU (a debugging aid): the one queued, or for a
// moment after a strike what went (SEEN_*), else YOU.
#define SEEN_POP 6
#define SEEN_CONTROL 7
#define SEEN_SLAM 8
#define SEEN_HEADER 9
#define SEEN_BICYCLE 10
#define SEEN_SCUFF 11     // a strike with next to no charge: mishit, short of the net
#define SEEN_GO 12        // the CPU's struck it to you and nothing's queued: press!
#define SEEN_FRAMES 60
uint8_t go_cue;       // the ball's coming to you, nothing queued (watched by tests: no blink now)
// Under pressure the CPU mishits: how far it ran for your shot (from where it stood
// as you struck it) and how fast the shot came, past PRESSURE_FREE, out of 64.
int16_t cpu_from_x, cpu_from_y;
uint8_t cpu_rattled;  // the CPU's mishits so far (a pop-up, or scuffed)
uint8_t shot_seen;    // what your last touch was (SHOT_* or SEEN_*)
uint8_t shot_seen_t;  // frames left showing it
uint8_t note_timer;    // the HUD shows a note (GOAL!) while this counts down
uint8_t hud_pending;   // redraw the HUD at the start of the next frame

// The perspective, by depth from -16 to 239 (index depth + 16): the map row, and
// the width scale /128. The same formula as tools/tile-art.mjs, worked out once.
uint8_t proj_y[256];
uint8_t proj_s[256];

static int16_t abs16(int16_t v) {
    return v < 0 ? -v : v;
}

static int16_t max16(int16_t a, int16_t b) {
    return a > b ? a : b;
}

static int16_t min16(int16_t a, int16_t b) {
    return a < b ? a : b;
}

static int16_t clamp16(int16_t v, int16_t lo, int16_t hi) {
    return v < lo ? lo : v > hi ? hi : v;
}

// Slow a rolling ball: a sixteenth of a unit every other frame (a steady
// slowing), so a good drive crosses the court and a slow ball stops.
static int16_t drag(int16_t v) {
    if (frame_count & 1) return v;
    if (v > 0) v--;
    else if (v < 0) v++;
    return v;
}

// floor(a / b), b > 0, for the tables (once, at the start).
// (proj_init: proj.c.)

#define PROJ_I(fy) ((uint8_t)((fy) + PROJ_OFS))
// A court point -> screen x (px).
static int16_t proj_x(int16_t fx, int16_t fy) {
    return CENTER_X + (((fx - CENTER_X) * (int16_t)proj_s[PROJ_I(fy)]) >> 7);  // (unpanned: cam_dx)
}

// --- the HUD: YOU 0 [meter] 0 CPU (this set's points), or a note for a moment ---
// (hud_draw: play_hud.c.)

// The note's drawn at the start of the next frame (hud_pending): a point lands in
// the middle of a busy one, and drawing text is slow.
static void note(uint8_t frames) {
    note_timer = frames;
    hud_pending = 1;
}

// Your shot's label, where it says YOU: queued to the window's map when it changes.
static void seen(uint8_t what) {
    shot_seen = what;
    shot_seen_t = SEEN_FRAMES;
}

// --- setting up ---
#define ROLL_FRAMES 12  // the other button this soon after the first: a lob or a drop shot, not a cancel
uint8_t you_first;      // the button you readied with (0 A, 1 B)
uint8_t you_roll;       // frames left for the other button to make a lob or a drop shot
// Planted: your strike readied by a press while the ball's coming to you (the CPU
// struck it last). Queued earlier, while your own shot was still going over, you
// keep running (playtest 2026-11-26: queued straight after a kick you were stuck
// where you stood while the CPU lobbed it to the far side); the next press plants you.
// A press is a kick: planted for its swing. Powering up (the second press on) locks
// you once you're near where you'll meet it, run onto the spot, the d-pad only aiming
// (playtest 2026-11-26: "it should only lock if you're powering up"; 2026-12-05: "it
// locks as soon as you get into position": you_lock, play_ai.c). Out of reach as it
// comes, you slide for it.
uint8_t you_planted;
// A press is a kick, now (playtest 2026-11-26: "make it kick on press and only do
// power ups on repeated presses ... closer to the Mario Tennis model"): you swing for
// SWING_FRAMES, planted, and the ball in reach meanwhile is struck; if it never comes,
// a whiff, the strike gone. A second press in the swing (ROLL_FRAMES: the same
// button, or the other for a lob or a drop shot) calls the kick off for a power-up,
// queued till the ball comes, as before.
#define SWING_FRAMES ROLL_FRAMES
uint8_t you_swing;      // frames left of your kick (0: none)
static void unready(uint8_t i) {
    fc_unready(i);
    if (i == SIDE_YOU) you_leap = you_roll = you_planted = you_swing = 0;
}
static void ball_plain(void) { fc_ball_plain(); }

// Beaten: player i slid for this ball and missed it. They don't play it again, up
// or not, till the other side has struck it (playtest 2026-11-26: "if the CPU slides
// to save and misses, they shouldn't be able to get back up and save it again").
uint8_t pl_beaten[2];
extern uint8_t rally_n, rally_heat, rally_meet, ball_finisher;  // (below: what ends rallies)

static void serve_setup(uint8_t side) {
    server = side;
    cam_snap = 1;
    ball_special = 0;
    phase = PHASE_SERVE;
    for (uint8_t i = 0; i < 2; i++) {
        pl_vx[i] = pl_vy[i] = 0;
        pl_skid[i] = 0;
        unready(i);
        pl_move[i] = pl_move_timer[i] = 0;
        pl_beaten[i] = 0;
    }
    rally_n = rally_heat = rally_meet = ball_finisher = server_hits = 0;
    serve_box = serve_nice = serve_kick = cpu_nice = ball_ace = serve_true = 0;
    // From the right with their own score even (yours, on the screen; the CPU's, the
    // left), behind the baseline, near the middle line (clear of the score box, bottom
    // right); the receiver across from them, in the box it's to come down in.
    serve_right = (score[side] & 1) ^ (side == SIDE_YOU);
    int16_t sx = serve_right ? CENTER_X + 16 : CENTER_X - 16, rx = serve_right ? CENTER_X - 32 : CENTER_X + 32;
    if (side == SIDE_YOU) {
        pl_x[SIDE_YOU] = TO_SUB(sx);
        pl_y[SIDE_YOU] = TO_SUB(COURT_NEAR + SERVE_BACK);
        pl_x[SIDE_CPU] = TO_SUB(rx);
        pl_y[SIDE_CPU] = TO_SUB(HOME_CPU);
    } else {
        pl_x[SIDE_YOU] = TO_SUB(rx);
        pl_y[SIDE_YOU] = TO_SUB(COURT_NEAR - 24);
        pl_x[SIDE_CPU] = TO_SUB(sx - 8 + (rand() & 15));
        pl_y[SIDE_CPU] = TO_SUB(COURT_FAR - SERVE_BACK);
    }
    pl_face[SIDE_YOU] = pl_face[SIDE_CPU] = serve_right;  // facing across, into the box
    pl_side[0] = pl_side[1] = 0;
    ball_z = ball_vx = ball_vy = ball_vz = 0;
    ball_plain();
    last_touch = holder = side;
    touches = ball_landings = ball_netted = ball_serve = 0;
    meet_flight[0] = meet_flight[1] = ball_flight - 1;  // no trace of this point yet
    serve_timer = SERVE_FRAMES;
    note(SERVE_FRAMES);
}

static void load_pitch(void) {
    uint8_t buf[PITCH_MAP_W * PITCH_MAP_H];
    banked_memcpy(buf, pitch_map, sizeof(buf), BANK(pitch));
    set_bkg_tiles(0, 0, PITCH_MAP_W, PITCH_MAP_H, buf);
    banked_memcpy(buf, pitch_attr, sizeof(buf), BANK(pitch));
    VBK_REG = 1;
    set_bkg_tiles(0, 0, PITCH_MAP_W, PITCH_MAP_H, buf);
    VBK_REG = 0;
}

static void aim_point(uint8_t i);  // where a strike is aimed: with the strikes, below

// --- drawing: play_draw.c (its own bank), and the aim marker here ---
static void place(uint8_t n, int16_t x, int16_t y) {
    if (y < 0 || y > 160 || x < 0 || x > 168) {
        move_sprite(n, 0, 0);
        return;
    }
    move_sprite(n, (uint8_t)x, (uint8_t)y);
}

static void draw(void) {
    play_draw();
    // Your strike queued: a marker where it's aimed to land.
    // (Every other frame, and not a strike's: it's another aim_point; nor mid-move,
    // sliding: it stays where it was, the aim locked. The slide's frames were the
    // match's busiest. Nor a press's, A or B: readying's a busy frame, a ball coming;
    // with the marker one went 68.6k. It shows a frame or two on.)
    if (pl_shot[SIDE_YOU] && pl_shot[SIDE_YOU] != SHOT_POP && !goal_timer && (phase == PHASE_RALLY || server == SIDE_YOU)) {
        if ((frame_count & 1) || (uint8_t)frame_count == flight_frame || (joy_pressed & (J_A | J_B)) || pl_move_timer[SIDE_YOU]) return;
        aim_point(SIDE_YOU);
        set_sprite_tile(OAM_AIM, S_AIM);
        set_sprite_prop(OAM_AIM, SPR_PAL_UI);
        int16_t al = PM_FOLDED && aim_land < HALFWAY ? (HALFWAY << 1) - aim_land : aim_land;  // at the wall: folded back
        place(OAM_AIM, proj_x(aim_tx, al) + 4 - cam_dx, (int16_t)proj_y[PROJ_I(al)] - cam_y + 12);
    } else move_sprite(OAM_AIM, 0, 0);
}

// --- where the ball is ---
// The ball relative to player i: across, forward (toward the other half:
// positive in front of them), and up.
static int16_t rel_x, rel_fwd, rel_z;
static void relate(uint8_t i) {
    rel_x = PX(ball_x) - PX(pl_x[i]);
    rel_fwd = PX(pl_y[i]) - PX(ball_y);
    if (i == SIDE_CPU || play_mode == PM_JUGGLE) rel_fwd = -rel_fwd;  // (keepy-uppy: you face us)
    rel_z = PX(ball_z);
}

static int16_t ball_speed(void) {
    return abs16(ball_vx) + abs16(ball_vy);
}

// Coming this way (toward player i's baseline).
static uint8_t coming(uint8_t i) {
    return i == SIDE_YOU ? ball_vy > 0 : ball_vy < 0;
}

// The ball's over player i's half: theirs to play (no reaching over the net).
static uint8_t in_half(uint8_t i) {
    return i == SIDE_YOU ? PX(ball_y) >= HALFWAY : PX(ball_y) < HALFWAY;
}

// Slow, in player i's half: theirs to go and get.
static uint8_t loose_here(uint8_t i) {
    if (ball_speed() >= SLOW) return 0;
    return in_half(i);
}

// The ball's on its way to player i (or loose in their half): a queued strike
// charges, and the game runs them to it.
static uint8_t live_for(uint8_t i) {
    return coming(i) || loose_here(i);
}

// The depth of the other side's half that a lob or a pop-up drops into, by who struck it.
static int16_t other_y(uint8_t i, int16_t from_halfway) {
    return i == SIDE_YOU ? HALFWAY - from_halfway : HALFWAY + from_halfway;
}

// --- readying ---
// A press of A (b 0) or B (b 1): the first readies a power shot or a curve; the
// other button next makes it a lob (A, B) or a drop shot (B, A); after that, or
// the same button again, it's a tap: more charge.
// Rushing the net (playtest: "when you rush the net you should be able to bicycle
// kick to knock the ball out of the air for a smash"): up within NET_RUSH px of it,
// a ball of the CPU's over it at NET_SMASH_Z or higher is a slam at the slam's
// charge, as a lob or a pop-up is, leaping for it as for those. Not a power slam.
#define NET_RUSH 30
#define NET_SMASH_Z 14
#define NET_SMASH_LAND 36  // px past the net: steep, in front of a CPU back at its home
#define SMASH_BOUNCE 30    // SUB a frame up off its bounce: over the head of anyone near (a header reaches 36 px)
uint8_t ball_smash;        // smashed at the net (1; 2 bounced): it kicks up high off its bounce, and like gold only a full meter meets it clean
static uint8_t at_net(uint8_t i) {
    return i == SIDE_YOU && phase == PHASE_RALLY && last_touch != i && !ball_special &&
           PX(pl_y[i]) <= HALFWAY + NET_RUSH;
}

static void ready(uint8_t i, uint8_t b) {
    fc_ready(i, b, (meet_slam[i] && (ball_lob || ball_pop)) || at_net(i));
}

// --- strikes ---
static void point(uint8_t side, uint8_t reason);  // the ball's rules, below
static uint8_t in_court(int16_t px, int16_t py);
static void want_predict(uint8_t i);

// Set the ball going toward (dx, dy) px away at speed (SUB a frame, |vx| + |vy|,
// the same measure as ball_speed): exact, where the 32 directions would round a
// slight angle away. A division: only as it's struck.
static void launch(int16_t dx, int16_t dy, uint8_t speed) { fc_launch_vel(dx, dy, speed); }

// A touch by player i (in their half: they're the holder). A third is a fault.
// A burst effect at the ball; dust at a player's feet.
static void burst(uint8_t kind) {
    vfx_start(kind, ball_hx, ball_hwy);
}

static void dust(uint8_t i) {
    int16_t py = PX(pl_y[i]);
    vfx_start(VFX_DUST, proj_x(PX(pl_x[i]), py) + 8, (int16_t)proj_y[PROJ_I(py)] + 20);
}

uint8_t ball_slammed;  // struck as a slam, not landed yet: sparks fly where it lands
// What ends rallies (playtest 2026-11-26: "it's missing that thing that ends rallies").
// A finisher: a slam, till someone touches it. Only a player set for it (standing,
// a full meter) meets it clean; anyone else, a slide included, pops it up (another
// slam for the slammer), or on the floor.
uint8_t ball_finisher;
// Rally heat: each touch in a point adds to it (rally_n), and from it a drive goes
// faster (strike()), a ball on fire takes more meter to meet clean (rally_meet), and
// the CPU mishits sooner.
// Long rallies get harder till someone breaks. Back to nothing each point.
#define RALLY_HEAT_MAX 12   // at most (a touch adds half a point): a drive a fifth faster
uint8_t rally_n;     // touches this point
uint8_t rally_heat;  // min(rally_n / 2, RALLY_HEAT_MAX)
uint8_t rally_meet;  // rally_heat / 2: added to the charge that meets a ball on fire clean
static void new_flight(void) {
    ball_flight++;
    ball_trail = 0;
    ball_slammed = 0;
    flight_frame = (uint8_t)frame_count;
}

static void struck(uint8_t i, uint8_t move, uint8_t frames) {
    new_flight();
    serve_box = phase != PHASE_RALLY;  // the serve: it must go over, into the box
    ball_ace = serve_box && serve_nice;
    if (serve_box) ball_serve = 1;
    last_touch = i;
    if (i == SIDE_YOU) {  // where the CPU stood as you struck it (its run, if it mishits)
        cpu_from_x = PX(pl_x[SIDE_CPU]);
        cpu_from_y = PX(pl_y[SIDE_CPU]);
    }
    phase = PHASE_RALLY;
    if (++touches > 2 && !goal_timer && play_mode != PM_JUGGLE) point(i ^ 1, POINT_TOUCHES);
    if (move != MOVE_SLIDE) {
        pl_face[i] = PX(ball_x) < PX(pl_x[i]);
        pl_move[i] = move;
        // Speed's recovery: low, still a while after it (the early game slow and
        // deliberate, as Mario Tennis's is); high, the pose cut short.
        int8_t r = pl_recover[i];
        pl_move_timer[i] = r < 0 ? frames + r : frames;
        pl_lag[i] = r > 0 ? r : 0;
    }
    pl_last_move[i] = move;
    unready(i);
    ball_finisher = 0;  // touched: (strike() sets it again for a slam)
    if (rally_n < 255) rally_n++;
    if (i == server && server_hits < 255) server_hits++;
    rally_heat = rally_n >> 1;
    if (rally_heat > RALLY_HEAT_MAX) rally_heat = RALLY_HEAT_MAX;
    rally_meet = rally_heat >> 1;
    pl_beaten[0] = pl_beaten[1] = 0;  // a new ball
    pl_shots[i]++;
    ball_special = 0;
}

// Set ball_vz so the ball comes down at depth `land` (px): its time in the air t
// is the distance over its speed, and from height z0 it lands after t frames
// with vz = 3 (t + 1) / 8 - z0 / t (gravity 3/4, a frame at a time: after t
// frames it's z0 + vz t - 3 t (t + 1) / 8 up, near enough). Every strike arcs, so the ball is in the
// air, its shadow under it, and clears the net if it's meant to.
// If it's to go over (clear), it must be NET_H + 3 px up as it gets to the net,
// t_n frames on, so a fast flat strike is lifted, and lands deeper (or long).
int16_t arc_t;         // arc()'s time in the air, frames
uint8_t arc_clear;     // the arc just struck is to clear the net: net_clear() next frame
static uint8_t clear_frame;  // frame net_clear() ran on (spread predict() off it)
static void arc(int16_t land, uint8_t clear) { fc_arc(land, clear); }
static void net_clear(void) { fc_net_clear(); }

// Where player i's strike is aimed to land (aim_tx, aim_land): across, angled the
// way held (or last held while queued), else half as far across, away from the other
// player; in depth, deeper the more charged, UP deeper and DOWN shorter. A lob lands just behind the
// other player, a drop shot just over the net. The CPU picks its own as it readies.
// The serve: into the box diagonally across, its middle, or toward the sideline or
// the middle line the way held (Control's way in off them; the CPU's, more).
static void serve_aim(uint8_t i, uint8_t aim) {
    int16_t m = SERVE_IN + pl_aim_in[i];
    if (i == SIDE_CPU) m += SERVE_IN;
    int16_t lo = serve_right ? COURT_X0 + m : CENTER_X + m, hi = serve_right ? CENTER_X - m : COURT_X1 - m;
    aim_tx = aim == 0 ? lo : aim == 2 ? hi : (lo + hi) >> 1;
}

static void aim_point(uint8_t i) {
    uint8_t aim = pl_aim[i], depth = pl_depth[i], c = pl_charge[i], in = pl_aim_in[i];
    if (i == SIDE_YOU) {
        if (joy & J_LEFT) aim = 0;
        else if (joy & J_RIGHT) aim = 2;
        if (joy & J_UP) depth = 2;
        else if (joy & J_DOWN) depth = 0;
    } else {
        aim = cpu_aim;
        depth = cpu_depth;
    }
    int16_t d;
    if (i == SIDE_YOU) {
        // Yours (playtest: "it should always aim to shoot deep, deeper if there's more
        // power... B shots should curve mid field"): A deep, 64 .. 80 past the net by
        // the meter; B mid-court, 48 .. 56. UP 16 deeper (to 96: the baseline's 112,
        // AIM_IN inside it), DOWN 24 shorter.
        d = pl_shot[i] == SHOT_CURVE ? 48 + (c >> 2) : 64 + (c >> 1);
        if (depth == 2) d += 16;
        else if (!depth) d -= 24;
    } else {
        d = 24 + c + (c >> 1);  // the CPU's, past the net: 24 .. 72
        if (depth == 2) d += 24;
        else if (!depth) d = d > 40 ? d - 24 : 16;
    }
    if (pl_shot[i] == SHOT_LOB) {
        // Over their head, and deep: 24 px behind them, at least 60 past the net, so
        // a lob at a player up at the net sends them back for it (a bicycle kick).
        aim_land = i == SIDE_YOU ? min16(PX(pl_y[SIDE_CPU]) - 24, other_y(i, 60)) : max16(PX(pl_y[SIDE_YOU]) + 24, other_y(i, 60));
        aim_land = clamp16(aim_land, COURT_FAR + AIM_IN, COURT_NEAR - AIM_IN);
    }
    else if (pl_shot[i] == SHOT_DROP) aim_land = other_y(i, 18);
    else {
        // (Compares, not clamp16: a strike's frame is the match's busiest.)
        d = other_y(i, d);
        aim_land = d < COURT_FAR + AIM_IN ? COURT_FAR + AIM_IN : d > COURT_NEAR - AIM_IN ? COURT_NEAR - AIM_IN : d;
    }
    // LEFT or RIGHT: at that sideline (Control's way in off it), as sharp as the strike
    // angles (fc_launch_vel: Control's eighths of its length across, at most); neither
    // held, a quarter of its length across from where you are (as it was), away from
    // the other player (straight ahead is where they stand); kept in the court.
    int16_t x0 = PX(pl_x[i]), wide = abs16(aim_land - PX(pl_y[i])) >> 2;
    uint8_t held = aim != 1;
    if (aim == 1 && i == SIDE_YOU) aim = PX(pl_x[SIDE_CPU]) < x0 ? 2 : 0;
    aim_way = aim;
    if (phase != PHASE_RALLY) serve_aim(i, aim);
    else {
        if (held) x0 = aim == 0 ? COURT_X0 : aim == 2 ? COURT_X1 : x0;
        else x0 = aim == 0 ? x0 - wide : aim == 2 ? x0 + wide : x0;
        aim_tx = x0 < COURT_X0 + in ? COURT_X0 + in : x0 > COURT_X1 - in ? COURT_X1 - in : x0;
    }
}

// The pace across that lands the ball at true_tx in t frames, its curve's bend
// counted in, tru quarters of the way there from its own.
static int16_t true_tx;
static void aim_true(uint8_t tru, int16_t t) {
    int16_t d = TO_SUB(true_tx) - ball_x;
    if (ball_curve_t) {
        uint8_t ct = ball_curve_t, p = (uint8_t)(ball_curve < 0 ? -ball_curve : ball_curve);
        uint8_t n = t < ct ? (uint8_t)t : ct;
        int16_t bend = (int16_t)(((uint16_t)p * n * (uint16_t)(n + 1)) >> 5);
        if (t > ct) bend += (int16_t)((((uint16_t)p * ct) >> 4) * (uint16_t)(t - ct));
        d -= ball_curve < 0 ? -bend : bend;
    }
    d = d / t - ball_vx;  // the pace across it's short
    ball_vx += (d * (int16_t)tru) >> 2;
}

// A clean strike: the readied shot, shaped by the ball's height (move).
static void control(uint8_t i);
static void strike(uint8_t i, uint8_t move) {
    // B's pop (or keepy-uppy's every touch): the control touch, up in front of you.
    if (pl_shot[i] == SHOT_POP || play_mode == PM_JUGGLE) {
        control(i);
        if (play_mode == PM_JUGGLE) mini_touch(move);
        return;
    }
    ball_smash = 0;
    uint8_t was_pop = ball_pop, was_lob = ball_lob;
    // A good touch earns a ring for your next return (play_rings.c): met sliding, or
    // the other side's shot on fire (or gold) returned; a full charge, below.
    uint8_t good = pl_move[i] == MOVE_SLIDE || ball_power || ball_gold;
    aim_point(i);
    uint8_t aim = aim_way;
    uint8_t c = pl_charge[i], kind = pl_shot[i], frames = KICK_FRAMES;
    uint8_t scuff = c < SCUFF && phase == PHASE_RALLY;
    int16_t land = scuff ? other_y(i, -10) : aim_land;
    uint8_t smash = at_net(i) && ball_z >= TO_SUB(NET_SMASH_Z);  // at the net, out of the air
    uint8_t slam = move != MOVE_KICK && (was_pop || was_lob || smash) && c >= (i == SIDE_YOU ? SLAM_CHARGE : CHARGE_MAX / 2);
    uint8_t special = pl_special[i] && phase == PHASE_RALLY;
    // Off your own pop, in the air: a bicycle kick (playtest 2026-11-30: "if you
    // successfully pop the ball on your side (B), you should be able to bicycle kick it").
    if (was_pop && last_touch == i && move != MOVE_KICK) move = MOVE_BICYCLE;
    if (special) {
        // The power slam: gold, at SPECIAL_SPEED, deep (a bicycle kick, whatever the height).
        pl_shot[i] = kind = SHOT_GOLD;
        pl_charge[i] = c = CHARGE_MAX;
        scuff = 0;
        slam = 1;
        land = clamp16(other_y(i, 88), COURT_FAR + AIM_IN, COURT_NEAR - AIM_IN);
        fc_gold_speed = SPECIAL_SPEED;
        // Kicked from the leap, never off the ground: from low, at its speed, it couldn't
        // clear the net and come down in (lifted over, slowed: it floated).
        if (ball_z < TO_SUB(SPECIAL_LEAP_Z)) ball_z = TO_SUB(SPECIAL_LEAP_Z);
        frames = BICYCLE_FRAMES;
    } else if (slam) {
        land = other_y(i, smash && !was_pop && !was_lob ? NET_SMASH_LAND : 64);  // from the net: down, short
        frames = BICYCLE_FRAMES;
    } else if (move == MOVE_HEADER) frames = KICK_FRAMES + 4;
    else if (move == MOVE_BICYCLE) frames = BICYCLE_FRAMES;
    fc_wide = pl_wide[i];  // Control: how sharp an angle it takes
    // Rally heat: a drive (on fire or not) goes faster, a 64th a point (a fifth at most),
    // in its launch, arced to land where it was aimed; and the striker's Power, serves
    // too. (A curve, a lob, a drop shot: their arcs and bends are timed; left be:
    // fc_strike_ball heats only drives.)
    fc_heat = !special && !slam && !scuff ? (phase == PHASE_RALLY ? (int8_t)rally_heat : 0) + pl_pace[i] : 0;
    move = fc_strike_ball(i, move, aim_tx, land, FC_FLAGS(aim, scuff, slam, phase != PHASE_RALLY && !serve_nice));
    fc_wide = 4;
    fc_heat = 0;
    if (slam && smash && !special && !was_pop && !was_lob) {
        // Out of the air at the net: driven down onto where it's aimed, steep, but over
        // the net still. Gravity's 3/4 a frame.
        int16_t vy = abs16(ball_vy), dy = abs16(land - PX(ball_y));
        int16_t t = vy ? (int16_t)(((uint16_t)dy << 4) / (uint16_t)vy) : 12;
        t = clamp16(t, 6, 24);
        ball_vz = ((3 * (t + 1)) >> 3) - ball_z / t;
        arc_clear = 0;
        ball_smash = 1;
        if ((ball_vy < 0) == (PX(ball_y) > HALFWAY)) {
            // Not over yet: as much lift as clears the net, n frames on, and no more.
            int16_t n = (int16_t)(((uint16_t)abs16(HALFWAY - PX(ball_y)) << 4) / (uint16_t)vy) + 1;
            int16_t need = TO_SUB(NET_H + 2) + ((3 * n * (n + 1)) >> 3) - ball_z;
            if (ball_vz * n < need) ball_vz = need / n;
        }
    }
    // True to its aim across, by Control (pl_true): the launch's split of its speed
    // rounds short, ~10% across, and a curve's bend falls short of its offset. The pace
    // across that lands it at aim_tx (the bend's sum, p n(n+1)/32 SUB over n frames of
    // it, counted in), a quarter of the way there a level past the middle. At the middle
    // the shortfall stays: the old tuning (all of it there shortened the bots' rallies,
    // median 12 touches a point to 8). Once a strike: a division.
    // A serve's all the way true, whoever's (the box is small, and it's struck from far
    // back: a curve fell 15-30 px short of its bend); a frame on, from there (the
    // kick's frame was the match's busiest).
    true_tx = aim_tx;
    if (phase != PHASE_RALLY) serve_true = 1;
    else if (pl_true[i] && !scuff && !ball_smash && arc_t > 0) aim_true(pl_true[i], arc_t);
    uint8_t trail = ball_trail;  // struck() calls new_flight() which clears ball_trail
    struck(i, move, frames);
    ball_trail = trail;
    if (good || c == CHARGE_MAX) hoop_earn[i] = 1;
    // A drive charged past half (flashing as you struck it) leaves a trail too, as a
    // curve does: shorter than one on fire (playtest 2026-11-26: "my character is
    // flashing but the ball doesn't get trails"). (Here, not in futnet_core: the mini
    // games keep theirs.)
    if (!ball_trail && !scuff && kind == SHOT_POWER && c >= CHARGE_MAX / 2) {
        ball_trail = TRAIL_POWER;
        trail_len = 3;
        trail_n = 0;
    }
    if (special) {
        fc_gold_speed = FC_GOLD_SPEED;
        pl_special[i] = 0;
        ball_special = 1;
        sp_try[i ^ 1] = 0;
        slam_start(i);  // the moment: the match held, the court grey (play_slam.c)
    }  // (the power meter fills from rings now: play_rings.c)
    ball_slammed = slam;
    ball_finisher = slam;
    if (slam) burst(VFX_SLAM);  // an impact star: big for a slam, small on fire
    else if (ball_power) burst(VFX_FIRE);
    if (i == SIDE_YOU)
        seen(scuff ? SEEN_SCUFF : slam ? SEEN_SLAM :
             move == MOVE_HEADER ? SEEN_HEADER : move == MOVE_BICYCLE ? SEEN_BICYCLE : kind);
}

// Only just got there: it pops up high and drops just behind the other player,
// at head height as it reaches them, for them to slam.
static void pop_up(uint8_t i, uint8_t move, uint8_t frames) {
    int16_t bx = PX(ball_x), by = PX(ball_y);
    int16_t land = PX(pl_y[i ^ 1]) + (i == SIDE_YOU ? -10 : 10);
    aim_point(i);  // the way you're aiming, even so
    int16_t tx = aim_tx;
    ball_plain();
    ball_vz = POP_LIFT;
    ball_pop = 1;
    // 84 frames in the air: 3/16 of the distance a frame (the whole way, across too).
    int16_t dist = abs16(land - by);
    dist += min16(abs16(tx - bx), dist >> 1);
    launch(tx - bx, land - by, (uint8_t)clamp16((dist * 3) >> 4, 4, 30));
    sfx_play(SFX_TOUCH);
    struck(i, move, frames);
    hoop_earn[i] = 1;  // a scramble that got there: a ring for your next return
    if (i == SIDE_YOU) seen(SEEN_POP);
}

// Reached unready: a first touch, the ball up in front of you, to play again with
// your second (ready a strike as it comes down: half a meter makes it a slam).
// (struck() first: with it last, SDCC 4.5's code kept i in L, overwrote HL with
// &ball_vy, and passed struck() the address's low byte as i.)
static void control(uint8_t i) {
    struck(i, MOVE_CONTROL, CONTROL_FRAMES);
    if (i == SIDE_YOU) seen(SEEN_CONTROL);
    ball_plain();
    ball_vx = 0;
    ball_vy = last_touch == SIDE_YOU ? -2 : 2;  // 74 frames: 9 px ahead, still in reach
    ball_vz = CONTROL_LIFT;
    ball_pop = 1;
    sfx_play(SFX_TOUCH);
    if (!play_mode) hoop_on[i] = 2;  // a clean pop: a ring for the attack off it (play_rings.c)
}

static void knock_down(uint8_t i) {
    new_flight();
    serve_box = ball_ace = 0;  // (touched: a serve's box no longer counts)
    dust(i);
    // On fire, met unready or at full stretch: down they go, and it goes on, slowed.
    pl_move[i] = MOVE_DOWN;
    pl_move_timer[i] = DOWN_FRAMES;
    unready(i);
    ball_finisher = 0;
    ball_power = 0;
    ball_special = 0;
    ball_vx >>= 1;
    ball_vy >>= 1;
    sfx_play(SFX_PARRY);
}

// Planted and in reach: a clean strike, unless it's on fire and the meter isn't
// three eighths full, when it's all they can do to pop it up.
// The CPU, meeting your shot, may mishit it under pressure: the further it ran and
// the faster it came, the likelier: out of 64, a quarter of the run (px) plus half
// the speed, past PRESSURE_FREE. (It runs about 74 px for a shot at the median, at
// 28: none; a wide fast one, 100 px at 40, about a quarter.) Mostly it pops up (a
// slam for you); a quarter of the time, scuffed into its own half.
// The power slam reaching player i: timed (your first press since it was struck,
// within SPECIAL_WINDOW frames; the CPU by chance), they meet it with a full meter.
static uint8_t special_timed(uint8_t i) {
    sp_timed = i == SIDE_CPU ? (rand() & 7) < CPU_SP_TIMED : sp_try[i] && sp_age[i] <= SPECIAL_WINDOW;
    if (sp_timed) pl_charge[i] = CHARGE_MAX;
    return sp_timed;
}

static void meet(uint8_t i, uint8_t move) {
    if (ball_special) {
        if (special_timed(i)) strike(i, move);  // a counter, on fire
        else knock_down(i);
        return;
    }
    if (ball_power && (pl_charge[i] < (ball_gold || ball_smash || ball_finisher || ball_ace ? CHARGE_MAX : pl_fire_meet[i] + rally_meet) ||
                       (ball_finisher && (pl_vx[i] | pl_vy[i])))) {
        pop_up(i, move, KICK_FRAMES);  // (a finisher met on the move: not set for it)
        return;
    }
    if (i == SIDE_CPU && last_touch == SIDE_YOU) {
        int16_t p = ((abs16(PX(pl_x[i]) - cpu_from_x) + abs16(PX(pl_y[i]) - cpu_from_y)) >> 2) +
                    (ball_speed() >> 1) + rally_heat - cpu_calm + (ball_ace ? ACE_PRESSURE : 0);
        uint8_t r = rand() & 63;
        if (p > (int16_t)r) {
            cpu_rattled++;
            if (r >= (p >> 2)) {
                pop_up(i, move, KICK_FRAMES);
                return;
            }
            pl_charge[i] = 0;  // scuffed
        }
    }
    strike(i, move);
}

static void slide(uint8_t i, int8_t vx, int8_t vy) {
    pl_slide_vx[i] = vx;
    pl_slide_vy[i] = vy;
    pl_face[i] = vx < 0;
    pl_move[i] = MOVE_SLIDE;
    if (i == SIDE_YOU) you_swing = 0;  // the kick's a slide now: the strike stays readied
    pl_move_timer[i] = SLIDE_FRAMES;  // the strike stays readied: slide and return
    pl_rise_acc[i] = 0;
    if (i == SIDE_YOU) you_leap = 0;
    dust(i);
    sfx_play(SFX_CATCH);
}

// Keep player i in their half.
static void keep_in(uint8_t i) {
    int16_t y0 = i == SIDE_YOU ? TO_SUB(HALFWAY + 6) : TO_SUB(COURT_FAR + 4);
    int16_t y1 = i == SIDE_YOU ? TO_SUB(COURT_NEAR - 4) : TO_SUB(HALFWAY - 6);
    // (Compares, not clamp16: every frame of a slide.)
    int16_t v = pl_x[i];
    if (v < TO_SUB(COURT_X0 + 4)) pl_x[i] = TO_SUB(COURT_X0 + 4);
    else if (v > TO_SUB(COURT_X1 - 4)) pl_x[i] = TO_SUB(COURT_X1 - 4);
    v = pl_y[i];
    if (v < y0) pl_y[i] = y0;
    else if (v > y1) pl_y[i] = y1;
}

// Planted, the ball where it can be struck now: which strike, by its height
// (MOVE_NONE: not in reach).
static uint8_t in_reach(void) {
    int16_t ax = abs16(rel_x);
    if (ax <= REACH_X && rel_fwd >= -REACH_BACK && rel_fwd <= REACH_FWD) {
        if (rel_z < 5) return MOVE_KICK;
        if (rel_z < 16) return MOVE_VOLLEY;
        if (rel_z < REACH_Z) return MOVE_HEADER;
    } else if (ax <= REACH_X - 2 && rel_fwd < -2 && rel_fwd >= -14 && rel_z >= 10 && rel_z < REACH_Z + 4) {
        return MOVE_BICYCLE;  // just over your head: over it goes, backwards
    }
    return MOVE_NONE;
}

// A player's frame: move (dx, dy: -1, 0 or 1) unless planted, charge, then strike,
// slide, or take it unready.
static void player_update(uint8_t i, int8_t dx, int8_t dy) {
    // (No fc_combo_tick: a lob or a drop shot is made in a quick roll off the first
    // press now, and stays one till it's struck.)
    if (pl_move_timer[i]) {
        pl_vx[i] = pl_vy[i] = 0;  // mid-move: stopped (it starts again from still)
        pl_move_timer[i]--;
        if (pl_move[i] != MOVE_SLIDE) return;
        if (pl_move_timer[i] < SLIDE_FRAMES - SLIDE_LUNGE) {
            if (pl_shot[i]) {  // the lunge over, not there: missed, and beaten
                unready(i);
                pl_beaten[i] = 1;
            }
            // On the floor: Speed's sixteenths a frame off (or onto) the time left.
            // (Never back up into the lunge: it's 48 at most after this frame's tick.)
            int8_t r = pl_rise[i];
            if (r) {
                uint8_t a = pl_rise_acc[i] + (uint8_t)(r < 0 ? -r : r);
                if (a >= 16) {
                    a -= 16;
                    if (r > 0) { if (pl_move_timer[i]) pl_move_timer[i]--; }
                    else if (pl_move_timer[i] < SLIDE_FRAMES - SLIDE_LUNGE - 1) pl_move_timer[i]++;
                }
                pl_rise_acc[i] = a;
            }
            return;
        }
        // The slide: along the court, reaching for it, the strike still readied.
        pl_x[i] += pl_slide_vx[i];
        pl_y[i] += pl_slide_vy[i];
        keep_in(i);
        relate(i);
        if (in_half(i) && abs16(rel_x) <= REACH_X && rel_fwd >= -REACH_BACK - 2 && rel_fwd <= REACH_FWD && rel_z < SLIDE_Z) {
            // Got there: slide and return it, the strike by its height; at full
            // stretch (the lunge's last third), only a pop-up (on fire, without
            // the meter to meet it: down you go).
            if (ball_special ? !special_timed(i) : ball_power && pl_charge[i] < pl_fire_meet[i] + rally_meet) {
                knock_down(i);
                return;
            }
            if (ball_finisher || pl_move_timer[i] < SLIDE_FRAMES - SLIDE_STRETCH) pop_up(i, MOVE_SLIDE, 0);
            else meet(i, rel_z < 5 ? MOVE_KICK : rel_z < 16 ? MOVE_VOLLEY : MOVE_HEADER);
            pl_move[i] = MOVE_SLIDE;
            pl_move_timer[i] = SLIDE_REST;  // got there: up sooner
        }
        return;
    }
    // Recovering from a strike (Speed, play_stats.c): standing, a little longer.
    if (pl_lag[i]) {
        pl_lag[i]--;
        dx = dy = 0;
        pl_auto[i] = 0;
    }
    // Planted, readying a strike: still, and the d-pad only aims. You from the press
    // (playtest: "powering up doesn't feel like it's locking correctly"; the other
    // button calls it off, so pressing early no longer leaves you stuck); the CPU
    // once the ball's over the net into its half. Serving: along the line only.
    // You: from the kick's press, and powering up, once you're near the spot (you_lock),
    // not from half a meter (playtest 2026-11-29: you'd run on 20 px past it). Stopped quick, no skid on: a
    // run's speed halved a frame (it slid on 8 px more).
    if ((pl_shot[i] && phase == PHASE_RALLY && (i == SIDE_YOU ? you_lock() : in_half(i))) || (phase == PHASE_TOSS && server == i)) {
        dx = dy = 0;
        if (i == SIDE_YOU && !pl_auto[i]) {
            // (Shifts, toward 0: a signed division is a call.)
            int8_t v = pl_vx[i];
            pl_vx[i] = v < 0 ? -(int8_t)((uint8_t)-v >> 1) : v >> 1;
            v = pl_vy[i];
            pl_vy[i] = v < 0 ? -(int8_t)((uint8_t)-v >> 1) : v >> 1;
        }
    }
    if (phase == PHASE_SERVE && server == i) dy = 0;  // before the toss: along the baseline (kept to its half, below)
    // The toss plants the server, stopped dead (skidding on, you ran 14 px past the line
    // the serve's kept to, and out from under the ball).
    if (phase == PHASE_TOSS && server == i) pl_vx[i] = pl_vy[i] = 0;
    // Momentum: toward the speed held (or the auto-run's), through approach().
    int8_t speed = pl_top[i];
    int8_t tx = dx > 0 ? speed : dx < 0 ? -speed : 0;
    int8_t ty = dy > 0 ? speed : dy < 0 ? -speed : 0;
    uint8_t firm = i;  // the CPU (SIDE_CPU, 1)
    if (pl_auto[i]) {
        tx = pl_wx[i];
        ty = pl_wy[i];
        pl_auto[i] = 0;
        // Run for: it stops firmly where it means to, but yours still skids turning
        // round (firm 2), as when you steer: side to side costs you.
        firm = i == SIDE_YOU ? 2 : 1;
    }
    fc_min_x = TO_SUB(OUT_X0 + 8);
    fc_max_x = TO_SUB(OUT_X1 - 8);
    fc_min_y = i == SIDE_YOU ? TO_SUB(HALFWAY + 10) : TO_SUB(OUT_Y0 + 8);
    fc_max_y = i == SIDE_YOU ? TO_SUB(OUT_Y1 - 4) : TO_SUB(HALFWAY - 10);
    fc_step_move(i, tx, ty, firm);
    if (phase == PHASE_SERVE && server == i)
        pl_x[i] = serve_right ? clamp16(pl_x[i], TO_SUB(CENTER_X + 8), TO_SUB(COURT_X1 - 4))
                              : clamp16(pl_x[i], TO_SUB(COURT_X0 + 4), TO_SUB(CENTER_X - 8));

    // The CPU's meter fills as it waits (a point every 4 frames; taps add more), and it
    // gives up the strike held full too long. Yours fills only as you press (ready()).
    if (i == SIDE_CPU && pl_shot[i] && (phase != PHASE_RALLY || live_for(i))) {
        if (pl_charge[i] < CHARGE_MAX) {
            if (!((uint8_t)frame_count & 3)) ++pl_charge[i];
        } else if (phase == PHASE_RALLY && ++pl_hold[i] > HOLD_MAX) {
            unready(i);  // waited too long: the strike is given up
        }
    }
    if (goal_timer || phase == PHASE_SERVE) return;
    if (pl_beaten[i]) return;  // slid and missed it: it's gone past them
    if (phase == PHASE_TOSS) {
        // The serve: kicked on your second press; the CPU's at the peak if it means to,
        // else as the toss falls back.
        if (server == i && (i == SIDE_YOU ? serve_kick : cpu_nice ? ball_vz <= 0 : ball_vz < 0 && ball_z < TO_SUB(TOSS_STRIKE))) {
            serve_kick = 0;
            // At the toss's peak, on fire (yours: NICE!); else the higher, the harder.
            serve_nice = abs16(ball_vz) <= NICE_VZ;
            if (serve_nice) {
                pl_charge[i] = CHARGE_MAX;
                if (i == SIDE_YOU) nice_timer = NICE_FRAMES, big_word = WORD_NICE;
            } else if (i == SIDE_YOU) pl_charge[i] = YOU_TAP + (PX(ball_z) >> 1);
            strike(i, MOVE_KICK);
        }
        return;
    }
    relate(i);
    int16_t ax = abs16(rel_x);
    if (pl_shot[i]) {
        // Your own control, still going up: wait for it to come down (charging).
        if (ball_pop && last_touch == i && ball_vz > 0) return;
        // Leapt last frame (below): the slam now, a frame on (a strike and a leap in
        // one frame were the busiest frame of a match).
        if (i == SIDE_YOU && you_leap) {
            you_leap = 0;
            if ((ball_lob || ball_pop || at_net(i)) && rel_z < REACH_Z + 8) {
                meet(i, MOVE_HEADER);
                return;
            }
        }
        uint8_t move = in_half(i) ? in_reach() : MOVE_NONE;
        if (move) {
            meet(i, move);
            return;
        }
        // Your slam, charged: a leap at a lob or a pop-up coming down near you (the
        // ring's a zone, not a spot: playtest, "near impossible to get there"), or at
        // the net, at a ball going over high enough. Not in keepy-uppy, every touch a
        // pop-up: the leap carried you to each one, standing still (2026-12-04).
        if (i == SIDE_YOU && pl_charge[i] >= SLAM_CHARGE && in_half(i) && play_mode != PM_JUGGLE &&
            (((ball_lob || ball_pop) && ball_vz < 0 && rel_z >= 4) || (at_net(i) && rel_z >= NET_SMASH_Z)) &&
            rel_z < REACH_Z + 8 && ax <= SLAM_LEAP_X && abs16(rel_fwd) <= SLAM_LEAP_FWD) {
            pl_x[i] += TO_SUB(clamp16(rel_x, -12, 12));
            pl_y[i] -= TO_SUB(clamp16(rel_fwd, -12, 12));
            keep_in(i);
            you_leap = 1;
            return;
        }
        // Powering up near the slam zone (a lob or a pop-up coming down to you, its
        // rings showing): run to its middle, the lock or not (playtest 2026-11-26:
        // "it's really hard to line up and stay in it now ... if you are near by and
        // start powering up, we auto move you to the center of the zone"). Not in
        // keepy-uppy, every touch a pop-up: it ran you under each one (2026-12-04).
        if (i == SIDE_YOU && !you_swing && play_mode != PM_JUGGLE && meet_slam[i] && meet_flight[i] == ball_flight &&
            (ball_lob || ball_pop) && coming(i)) {
            int16_t dx = meet_x[i] - PX(pl_x[i]), dy = meet_y[i] - PX(pl_y[i]);
            if (abs16(dx) <= ZONE_PULL_X && abs16(dy) <= ZONE_PULL_Y && (dx || dy)) {
                int8_t sp = pl_top[i];
                pl_wx[i] = (int8_t)clamp16(dx << 2, -sp, sp);  // easing in: a quarter of the way (SUB) a frame, near
                pl_wy[i] = (int8_t)clamp16(dy << 2, -sp, sp);
                pl_auto[i] = 1;
            }
        }
        // Right over you, too high yet: wait for it.
        if (ax <= REACH_X && rel_fwd >= -14 && rel_fwd <= REACH_FWD && rel_z >= 16) return;
        uint8_t loose = loose_here(i);
        if (!loose && !coming(i)) return;  // queued: it waits for the ball to come
        // Queued, you're locked where you stood (playtest: "position after the kick
        // to where the ball's landing, power up, locked; near it you return, a bit
        // further you slide and return, too far you miss"): only a loose ball in
        // your half walks you to it. The CPU too: it gets there, then readies. (Not in
        // keepy-uppy: every touch there is slow, so "loose", and it walked you under
        // each one, standing still mashing A, 2026-12-04.)
        if (loose && play_mode != PM_JUGGLE) {
            int16_t dx = PX(ball_x) - PX(pl_x[i]);
            int16_t dy = PX(ball_y) + (i == SIDE_YOU ? 6 : -6) - PX(pl_y[i]);  // just behind it
            int8_t sp = pl_top[i];
            pl_wx[i] = (int8_t)clamp16(dx << 2, -sp, sp);  // a quarter of the way (SUB) a frame, near
            pl_wy[i] = (int8_t)clamp16(dy << 2, -sp, sp);
            pl_auto[i] = 1;
        }
        // About to go past, out of reach: slide for it, as soon as the slide only
        // just gets there in time (the ball's frames to reach you, rel_fwd / |vy|,
        // down to the slide's frames across, (ax - REACH_X + 2) / SLIDE_SPEED).
        // Toward where it'll cross your line (its trace), not where it is now: an
        // angled ball keeps going across while you lunge. Too far for a slide to
        // get there, you still try, at full stretch (playtest: "the player should
        // always make the attempt even if they're too far"); a ball going out, you
        // let go.
        // Bounced in your half already, and down again before it reaches you: slide
        // for where it lands, in time to get there first, on ahead as well if it dies
        // short (playtest 2026-11-29: "I'll be charged near the ball and the player
        // isn't sliding to hit the ball": it bounced twice beside you or in front,
        // the slide waiting for it to come level).
        if (!loose && ball_landings && ball_z && in_half(i)) {
            uint8_t t = ball_air;
            int16_t run = PX(abs16(ball_vy) * t);  // px it comes on before it lands
            if (run < rel_fwd) {
                int16_t lx = PX(ball_x + ball_vx * t) - PX(pl_x[i]);
                int16_t gx = abs16(lx) - REACH_X, gy = rel_fwd - run - (REACH_FWD - 2);  // out of reach there
                if (gx > 0 || gy > 0) {
                    uint8_t both = gx > 0 && gy > 0;
                    int16_t g = (gx > gy ? gx : gy) + 4;  // (a frame early: px rounding)
                    if (g > SLIDE_REACH - REACH_X) g = SLIDE_REACH - REACH_X;  // too far: at full stretch
                    // A frame's lunge: 3 px, or 2 each way on the diagonal, from the frame after
                    // this one (it lands in t frames: t - 1 of lunging).
                    t--;
                    if ((both ? t << 1 : t + (t << 1)) <= g) {
                        int8_t v = both ? SLIDE_DIAG : SLIDE_SPEED;
                        slide(i, gx > 0 ? (lx < 0 ? -v : v) : 0, gy > 0 ? (i == SIDE_YOU ? -v : v) : 0);
                    }
                }
                return;
            }
        }
        int16_t sx = meet_flight[i] == ball_flight ? meet_x[i] - PX(pl_x[i]) : rel_x, asx = abs16(sx);
        if (!loose && !meet_out[i] && asx > REACH_X && rel_fwd >= -REACH_BACK && rel_z < SLIDE_Z &&
            rel_fwd * SLIDE_SPEED <= (min16(asx, SLIDE_REACH) - REACH_X + 2) * abs16(ball_vy))
            slide(i, sx < 0 ? -SLIDE_SPEED : SLIDE_SPEED, 0);
        return;
    }
    // Unready, and it reaches you: you control it; on fire, it knocks you down.
    if (ax <= 6 && rel_fwd >= -3 && rel_fwd <= 4 && rel_z < 20 && coming(i) && in_half(i) && ball_speed() >= SLOW && play_mode != PM_JUGGLE) {
        if (ball_power) knock_down(i);
        else control(i);
    }
}

// --- where to meet it: predict() (trace.c) ---

// Trace it again when its flight has changed (not on the very frame: that's a
// strike's, busy already), now and then anyway (a placed ball, the curve), each
// side on its own frames.
// Trace side i's flight if it's changed (or now and then anyway: a placed ball,
// the curve), not on a frame the flight changed (busy already).
static void want_predict(uint8_t i) {
    uint8_t f = (uint8_t)frame_count;
    if (f == flight_frame || f == clear_frame || phase != PHASE_RALLY) return;
    // Going away from i over the other half: nothing to meet (only a strike turns
    // it round, a new flight), so no trace: fewer traces, the busiest frames lighter.
    // (Over i's own half, a control touch going up and away: still traced.)
    if (!coming(i) && !in_half(i)) {
        meet_flight[i] = ball_flight;
        meet_slam[i] = meet_out[i] = 0;
        return;
    }
    // (Now and then again while it's still to land, or curving: once it's bounced, its
    // flight is the bounce's trace, and tracing it from further on moved the spot.)
    if (meet_flight[i] != ball_flight || (((f >> 1) & 7) == 0 && (!ball_landings || ball_curve_t))) {
        predict_frame = f;
        predict(i);
    }
}

// --- the CPU ---
// Pick a strike: a lob over you if you're up near halfway, a drop shot if you're
// back on your line, else a curve one time in four, else power.
static void cpu_ready(void) {
    uint8_t r = rand();
    cpu_depth = (r >> 4) & 3;
    if (cpu_depth == 3) cpu_depth = 1;
    uint8_t k = cpu_pick(r);  // (play_ai.c) bit 0: B first; bit 1: the other after (a lob, a drop shot)
    ready(SIDE_CPU, k & 1);
    if (k & 2) ready(SIDE_CPU, !(k & 1));
    // Readied as it gets there (locked, as you are), not as the ball sets off: two
    // of your presses' worth to start (with less it netted half its strikes).
    if (pl_charge[SIDE_CPU] < CPU_START) pl_charge[SIDE_CPU] = CPU_START;
    // Its power meter full: the power slam, one time in two as it readies.
    if (pl_power[SIDE_CPU] == POWER_MAX && (r & 0x80)) {
        pl_power[SIDE_CPU] = 0;
        pl_special[SIDE_CPU] = 1;
        pl_charge[SIDE_CPU] = CHARGE_MAX;
    }
}

// The CPU: get across to where the ball's coming, plant in time, tap now and
// then, aim away from you. It slides by the same rules as you.
static void cpu_update(void) {
    if (cpu_idle) {
        player_update(SIDE_CPU, 0, 0);
        return;
    }
    int16_t cx = PX(pl_x[SIDE_CPU]), cy = PX(pl_y[SIDE_CPU]);
    int16_t bx = PX(ball_x), by = PX(ball_y);
    int16_t tx = CENTER_X, ty = HOME_CPU;
    // Aim at the corner away from you, now and then down the middle.
    // Its aim: angled away from you (to the side of it you're not), now and then straight.
    // (Its ring up: that way, for the meter, play_rings.c.)
    if (hoop_cpu_aim) cpu_aim = hoop_x[SIDE_CPU] < PX(pl_x[SIDE_CPU]) ? 0 : 2;
    else if (!pl_shot[SIDE_CPU]) cpu_aim = (rand() & 7) < cpu_straight ? 1 : PX(pl_x[SIDE_YOU]) < PX(pl_x[SIDE_CPU]) ? 2 : 0;
    if (phase != PHASE_RALLY && server == SIDE_YOU) {
        // Receiving (through your toss too: it walked off to the middle while you held
        // it up, and a serve from your sideline to its corner went out past it): in the
        // box it's to come down in, shaded out once you're wide (the wider you are, the
        // wider the angle you have on it).
        int16_t sx = abs16(PX(pl_x[SIDE_YOU]) - CENTER_X);
        sx = sx > 24 ? (sx - 24) >> 1 : 0;
        tx = serve_right ? CENTER_X - 32 - sx : CENTER_X + 32 + sx;
    } else if (phase == PHASE_SERVE) {
        if (server == SIDE_CPU) {
            tx = cx;
            ty = cy;
            if (!serve_timer) {
                unready(SIDE_CPU);
                pl_shot[SIDE_CPU] = (rand() & 3) == 0 ? SHOT_CURVE : SHOT_POWER;
                cpu_nice = (rand() & 7) <= fn_pace;  // a serve on fire: 1 in 8, 2, 3 by the difficulty
                phase = PHASE_TOSS;
                ball_vz = TOSS_LIFT;
                sfx_play(SFX_TOUCH);
            }
        }
    } else if (phase == PHASE_RALLY && !goal_timer && !pl_move_timer[SIDE_CPU]) {
        uint8_t loose = loose_here(SIDE_CPU);
        // Your control touch (B) drifts its way, still over your half: not coming, it's
        // for your slam. It waits back, not run up to the net to meet it (playtest
        // 2026-12-05: "the AI always rushes the net when I use B to pop up the shot").
        if (loose || (coming(SIDE_CPU) && !(last_touch == SIDE_YOU && pl_last_move[SIDE_YOU] == MOVE_CONTROL && !in_half(SIDE_CPU)))) {
            int16_t dist = by - cy;
            if (loose) {
                // Get behind it.
                tx = bx;
                ty = by - 6;
                dist = 0;
            } else {
                if (meet_out[SIDE_CPU]) {
                    // Going out: let it go (out of its way, back toward the middle).
                    tx = bx < CENTER_X ? CENTER_X + 24 : CENTER_X - 24;
                    ty = cy;
                    dist = 255;
                } else {
                    tx = meet_x[SIDE_CPU];
                    ty = meet_y[SIDE_CPU];
                    dist = abs16(by - cy);
                }
            }
            // There: lined up across, near enough in depth (where to meet it moves
            // with where it stands: exactly there, it readied late, scuffing).
            int16_t ox = abs16(tx - cx), oy = abs16(ty - cy);
            uint8_t there = ox <= 3 && oy <= 10;
            // Off: its spot far off in depth (a slow drive arcs high, its spot first read
            // near the net, then deep: planted on the first read, it was locked there and
            // the ball went over it, so Power ran backwards: progression 2026-12-02), or
            // off across with the ball too high to slide for. Then it runs on, unreadied.
            uint8_t off = oy > CPU_REREAD || (ox > REACH_X && PX(ball_z) >= SLIDE_Z);
            if (meet_out[SIDE_CPU]) {
                if (pl_shot[SIDE_CPU]) unready(SIDE_CPU);
            } else if (!pl_shot[SIDE_CPU]) {
                // By your rules: it gets there first, then readies (locked, as you
                // are); the ball close and not there yet, it readies anyway and
                // slides for it if it must.
                if (there || (dist < CPU_LATE && !off)) cpu_ready();
            } else if (off && !loose && !pl_move_timer[SIDE_CPU]) {
                unready(SIDE_CPU);
            } else if (!((uint8_t)frame_count & (ball_power ? 3 : 15)) && (rand() & 3)) {  // on fire: taps hard (to meet it clean)
                ready(SIDE_CPU, pl_shot[SIDE_CPU] == SHOT_CURVE);  // a tap
            }
        }
    }
    if (ball_finisher) cpu_brace();  // (play_ai.c) set for your slam, by the difficulty
    cpu_tx = tx;
    cpu_ty = ty;
    int8_t dx = tx > cx + 1 ? 1 : tx < cx - 1 ? -1 : 0;
    int8_t dy = ty > cy + 1 ? 1 : ty < cy - 1 ? -1 : 0;
    player_update(SIDE_CPU, dx, dy);
}

// --- the AI on your side: play_ai.c ---

// --- the ball ---
// A point to `side`. A set is first to SET_POINTS by two, or SET_CAP; set_won
// notes it for the end of the celebration.
static void point(uint8_t side, uint8_t reason) {
    uint8_t o = side ^ 1;
    score[side]++;
    last_scorer = side;
    point_reason = reason;
    goal_timer = GOAL_FRAMES;
    ball_power = 0;
    if (!play_mode && ((score[side] >= SET_POINTS && score[side] >= score[o] + 2) || score[side] >= SET_CAP)) {
        sets[side]++;
        set_won = 1;
    }
    // An ace: the serve bounced out of reach, never touched (or knocked them down); a
    // return ace: the return, the server not touching it again. Yours: ACE! big.
    point_ace = reason != POINT_BOUNCE ? 0 : side == server ? (rally_n == 1 ? ACE_SERVE : 0)
                                                            : (server_hits == 1 ? ACE_RETURN : 0);
    if (point_ace && side == SIDE_YOU) nice_timer = NICE_FRAMES, big_word = WORD_ACE;
    // The score, called: deuce (level from 10 all: two clear to win), set point, or
    // match point to whoever wins it with the next; at 14 all, the next point wins.
    point_call = 0;
    if (!set_won) {
        uint8_t a = score[SIDE_YOU] + 1, b = score[SIDE_CPU] + 1;
        uint8_t yw = a >= SET_CAP || (a >= SET_POINTS && a >= score[SIDE_CPU] + 2);
        uint8_t cw = b >= SET_CAP || (b >= SET_POINTS && b >= score[SIDE_YOU] + 2);
        if (yw && cw) point_call = CALL_DECIDER;
        else if (a == b && a >= SET_POINTS) point_call = CALL_DEUCE;
        else if (yw) point_call = CALL_YOU | (sets[SIDE_YOU] + 1 >= match_sets ? CALL_MATCH : 0);
        else if (cw) point_call = CALL_CPU | (sets[SIDE_CPU] + 1 >= match_sets ? CALL_MATCH : 0);
    }
    sfx_score();
    note(GOAL_FRAMES);
    if (play_mode) mini_point(side);
}

static uint8_t in_court(int16_t px, int16_t py) {
    return px >= COURT_X0 && px <= COURT_X1 && py >= COURT_FAR && py <= COURT_NEAR;  // lines are in
}

// The ball has come down (futnet singles: one bounce a side). Out on the full, it's
// the striker's fault; off the net, or a serve that didn't go over, it's dead on
// their side; in, it's a bounce in the holder's half, and a second (or a ball that
// dies there) is the other side's point.
static void landed(void) {
    uint8_t box = serve_box && !ball_landings;
    serve_box = 0;
    if (!in_court(PX(ball_x), PX(ball_y))) {
        if (ball_landings) point(holder ^ 1, POINT_BOUNCE);  // in, then out: never played
        else point(last_touch ^ 1, POINT_OUT);
    } else if (ball_netted) {
        point(holder ^ 1, POINT_NET);
    } else if (ball_serve || (box && (serve_right ? PX(ball_x) > CENTER_X : PX(ball_x) < CENTER_X))) {
        point(server ^ 1, POINT_FAULT);  // short, or in but not in the box diagonally across
    } else if (++ball_landings >= 2 - (play_mode == PM_JUGGLE) || !ball_vz) {  // keepy-uppy: down is out
        point(holder ^ 1, POINT_BOUNCE);
    }
}

static void ball_update(void) {
    if (serve_true && (uint8_t)frame_count != flight_frame) {
        serve_true = 0;
        if (arc_t > 1) aim_true(4, arc_t - 1);
    }
    if (arc_clear && (uint8_t)frame_count != flight_frame) {
        arc_clear = 0;
        clear_frame = (uint8_t)frame_count;
        net_clear();
    }
    if (phase == PHASE_SERVE) {
        // At the server's feet, in front of them and to the side.
        ball_x = pl_x[server] + TO_SUB(8);
        ball_y = pl_y[server] + (server == SIDE_YOU ? -TO_SUB(6) : TO_SUB(6));
        return;
    }
    // A curve: pushed across, a sixteenth of a SUB at a time.
    fc_curve_step();
    int16_t x = ball_x + ball_vx, y = ball_y + ball_vy;
    // (Compared in SUB, not by PX(): each PX() of a signed 16 bits is a loop of shifts,
    // and these ran every frame: a busy one went 69k.)
    if ((y < HALFWAY * SUB) != (ball_y < HALFWAY * SUB)) {
        if (ball_z < NET_H * SUB && x >= (COURT_X0 - 6) * SUB && x < (COURT_X1 + 6) * SUB) {
            // Into the net: stopped, it drops back, dead.
            y = ball_y;
            ball_vy = -(ball_vy >> 2);
            ball_vx >>= 1;
            ball_curve_t = 0;
            ball_netted = 1;
            new_flight();
            burst(VFX_SPARK);
            sfx_play(SFX_BOARD);
        } else {
            if (play_mode == PM_WALL && y < HALFWAY * SUB) {
                // Alone at the wall: off it, back (the wall's shot now, as the CPU's).
                wall_cross(x);
                y = (HALFWAY * SUB << 1) - y;
                ball_vy = (ball_vy >> 2) - ball_vy;  // back at three quarters of its pace
                last_touch = SIDE_CPU;
                pl_shots[SIDE_CPU]++;  // (the AI on your side reacts to it)
                new_flight();
            }
            if (!play_mode || drill_rings) ring_cross(x);  // through the striker's ring? (play_rings.c: the meter)
            // Over: the other side's ball now, their two touches and one bounce.
            holder = y < HALFWAY * SUB ? SIDE_CPU : SIDE_YOU;
            touches = ball_landings = 0;
            ball_serve = 0;
        }
    }
    // In the air: gravity, and a bounce as it lands: three quarters as high again.
    // The first bounce in a half always gets up a playable height (a futnet ball
    // bounces over half a metre); a drop shot's only just; a lob carries on back. A pop-up can only be
    // slammed before it lands.
    if (ball_z || ball_vz) {
        if (++ball_fall & 3) ball_vz--;  // gravity: 3/4 SUB a frame
        if (ball_air) ball_air--;
        ball_z += ball_vz;
        if (ball_z <= 0) {
            int16_t up = (-ball_vz * 3) >> 2;
            uint8_t first = !ball_landings;
            if (ball_slammed) {
                // A slam lands: sparks fly off the court, just over the ball.
                ball_slammed = 0;
                vfx_start(VFX_SPRAY, ball_hx, ball_hwy - 6);
            }
            ball_z = 0;
            ball_pop = 0;
            if (ball_drop) {
                ball_drop = 0;
                ball_dropped = 1;
                up = (-ball_vz) >> 2;
                if (up < DROP_HOP) up = DROP_HOP;
                ball_vx >>= 1;
                ball_vy >>= 1;
            } else if (ball_lob) {
                // Over their head, it carries on back off its bounce (playtest: "for
                // lobs and smash shots they should bounce further back"; it sat up,
                // slowed to a quarter, for the CPU to turn and reach): a court's bounce.
                ball_lob = 0;
                if (up < LOB_BOUNCE) up = LOB_BOUNCE;
                ball_vx -= ball_vx >> 2;
                ball_vy -= ball_vy >> 2;
            } else if (ball_smash == 1) {
                // Smashed down at the net: it kicks up high, over the head of anyone
                // near, at its full pace on back (a quarter off, it was there to return).
                ball_smash = 2;
                up = SMASH_BOUNCE;
            } else {
                if (first && up < BOUNCE_MIN) up = BOUNCE_MIN;
                ball_vx -= ball_vx >> 2;  // the court takes a quarter of its pace
                ball_vy -= ball_vy >> 2;
            }
            ball_vz = up > BOUNCE_DEAD ? up : 0;
            ball_air = ball_vz > 80 ? 255 : (uint8_t)((ball_vz << 1) + ((ball_vz * 11) >> 4));
            new_flight();
            if (phase == PHASE_RALLY && !goal_timer) landed();
            else if (phase == PHASE_TOSS) {
                // The toss dropped, unkicked: at their feet again, to toss again.
                phase = PHASE_SERVE;
                unready(server);
                serve_kick = 0;
                ball_vz = 0;
            }
        }
    }
    if (!ball_z) {
        if (!ball_curve_t) ball_vx = drag(ball_vx);  // a curve keeps its push across
        ball_vy = drag(ball_vy);
    }
    if (ball_power && ball_speed() < POWER_FADE) ball_power = 0;
    gfx_ball_step(ball_vx,ball_vy);
    // The floor round the court ends somewhere: the ball stops at its edge. Reaching it
    // in a rally, it's gone past: the point, as if it had come down there. (It used to
    // hang at the edge as it fell, 16 px behind the baseline: a spike's high kick sat
    // there for the CPU to run back to, "catching it on rebound".)
    uint8_t out_x = x < OUT_X0 * SUB || x >= (OUT_X1 + 1) * SUB, out_y = y < OUT_Y0 * SUB || y >= (OUT_Y1 + 1) * SUB;
    if (out_x || out_y) {
        if (out_x) x = ball_x, ball_vx = 0, ball_curve_t = 0;
        if (out_y) y = ball_y, ball_vy = 0;
        if (phase == PHASE_RALLY && !goal_timer && !ball_netted) {
            if (ball_landings) point(holder ^ 1, POINT_BOUNCE);  // in, then past them
            else point(last_touch ^ 1, POINT_OUT);              // out on the full
        }
    }
    ball_x = x;
    ball_y = y;
}

// --- the scene ---
void play_enter(void) BANKED {
    arena_on = !play_mode;  // the match on the arena; the mini games keep the old pitch
    cam_max = CAM_MAX;      // (arena_load: its own)
    palettes_play();
    gfx_ball_init(20);
    gfx_player_shadow_init(OAM_PLAYER_SHADOW);
    gfx_player_shadow_init(OAM_PLAYER_SHADOW + 2);
    if (!PM_FOLDED && !arena_on) banked_bkg_data(SCENE_TILES, PITCH_TILE_COUNT, pitch_tiles, BANK(pitch));
    banked_sprite_data(0, SPRITES_TILE_COUNT, sprites_tiles, BANK(sprites));
    vfx_load();
    play_draw_load();
    chars_load();  // each side its own character's (play_chars.c), their skin too
    if (PM_FOLDED) wall_load();
    else if (arena_on) arena_load();  // (its palettes over palettes_play's, chars_load's skins left out)
    else load_pitch();
    hud_init();  // the score board in the court art, the faces, the gauges
    proj_init();
    initrand(game_seed);
    stats_apply();  // play_stats.c
    score[0] = score[1] = 0;
    sets[0] = sets[1] = 0;
    set_won = 0;
    pl_shots[0] = pl_shots[1] = 0;
    ai_seen = ai_wait = ai_plan = ai_presses = 0;
    pl_power[0] = pl_power[1] = pl_special[0] = pl_special[1] = 0;
    pl_last_move[0] = pl_last_move[1] = MOVE_NONE;
    goal_timer = 0;
    paused = 0;
    winner = NOBODY;
    last_scorer = NOBODY;
    cam_y = cam_max;
    // No HUD row: the window is play_hud.c's overlay, shown before each serve and
    // for a point's call, sprites free to draw over it.
    HIDE_WIN;
    serve_setup(SIDE_YOU);
    ball_update();
    sfx_play(SFX_WHISTLE);
    draw();
}

void play_update(void) BANKED {
    if (joy_pressed & J_START && !goal_timer && !play_mode) {
        paused = !paused;
        hud_draw();
        return;
    }
    if (paused) return;
    if (hud_pending) {
        hud_pending = 0;
        hud_draw();
    }
    if (note_timer && !--note_timer) hud_draw();
    if (slam_freeze) {  // the power slam's moment: everything holds (play_slam.c)
        slam_tick();
        draw();
        slam_after_draw();  // the speed lines
        return;
    }

    if (goal_timer) {
        // The celebration, then the serve: the next set's, or the end of the match.
        ball_update();
        if (--goal_timer == GOAL_FRAMES / 2 && (set_won || point_call)) note(GOAL_FRAMES / 2);  // SET TO ..., DEUCE, ...
        if (!goal_timer) {
            uint8_t s = last_scorer;
            if (set_won) {
                set_won = 0;
                if (sets[s] >= match_sets) {
                    winner = s;
                    state_change(STATE_GAME_OVER);
                    return;
                }
                score[0] = score[1] = 0;
                s = (sets[0] + sets[1]) & 1;  // a new set: the first serve goes the other way (you, then the CPU)
            }
            if (league_active && score[0] == SET_POINTS - 1 && score[1] == SET_POINTS - 1) {
                league_go_to_penalties();  // a league match level at 10: penalties
                return;
            }
            serve_setup(play_mode == PM_WALL || (play_mode == PM_MACHINE && drill_serve) ? SIDE_YOU : play_mode == PM_MACHINE ? SIDE_CPU : s);  // the winner of the point serves (alone at the wall, you; the machine feeds)
        }
        draw();
        return;
    }
    if (serve_timer) serve_timer--;
    if (you_ai) ai_input();  // the AI's buttons in place of yours

    // You: the d-pad runs; A and B ready a strike (and combine, and tap); SELECT
    // calls it off.
    if (joy_pressed & J_SELECT && phase == PHASE_RALLY) unready(SIDE_YOU);
    if (you_roll) you_roll--;
    if (you_swing && !--you_swing) unready(SIDE_YOU);  // the kick over, nothing met: a whiff
    if (sp_age[SIDE_YOU] != 255) sp_age[SIDE_YOU]++;
    if ((joy_pressed & (J_A | J_B)) && ball_special && last_touch == SIDE_CPU && !sp_try[SIDE_YOU]) {
        sp_try[SIDE_YOU] = 1;  // your one try at timing the power slam
        sp_age[SIDE_YOU] = 0;
    }
    // The power meter full, A and B together (one pressed, the other held): the power
    // slam, armed for your next clean strike.
    if ((joy_pressed & (J_A | J_B)) && (joy & J_A) && (joy & J_B) && pl_power[SIDE_YOU] == POWER_MAX &&
        phase == PHASE_RALLY && !pl_move_timer[SIDE_YOU]) {
        pl_power[SIDE_YOU] = 0;
        pl_special[SIDE_YOU] = 1;
        if (!pl_shot[SIDE_YOU]) ready(SIDE_YOU, 0);
        pl_shot[SIDE_YOU] = SHOT_POWER;
        pl_charge[SIDE_YOU] = CHARGE_MAX;
        sfx_play(SFX_POWER);
    } else if (joy_pressed & (J_A | J_B)) {
        // A pop queued: A attacks instead (a first press again); B again, nothing.
        if (pl_shot[SIDE_YOU] == SHOT_POP) {
            if (joy_pressed & J_A) pl_shot[SIDE_YOU] = 0;
            else joy_pressed &= ~J_B;
        }
        uint8_t b = !(joy_pressed & J_A);
        if (phase == PHASE_SERVE) {
            if (server == SIDE_YOU && !serve_timer) {
                unready(SIDE_YOU);
                pl_shot[SIDE_YOU] = b ? SHOT_CURVE : SHOT_POWER;
                pl_charge[SIDE_YOU] = YOU_TAP;
                pl_aim[SIDE_YOU] = 1;
                pl_depth[SIDE_YOU] = joy & J_UP ? 2 : joy & J_DOWN ? 0 : 1;
                phase = PHASE_TOSS;
                ball_vz = TOSS_LIFT;
                sfx_play(SFX_TOUCH);
            }
        } else if (phase == PHASE_TOSS) {
            // The kick: A a drive, B a curve (player_update strikes it).
            if (server == SIDE_YOU && !serve_kick) {
                pl_shot[SIDE_YOU] = b ? SHOT_CURVE : SHOT_POWER;
                serve_kick = 1;
            }
        } else if (pl_shot[SIDE_YOU] && phase == PHASE_RALLY) {
            // Readied: the same button again fills the meter (a lob or a drop shot stays
            // one). The other, in a quick roll off the first (ROLL_FRAMES), makes it a lob
            // (A, B) or a drop shot (B, A); any later it calls the strike off (playtest:
            // "if you're locked into an A power up, B cancels and vice versa").
            uint8_t s = pl_shot[SIDE_YOU];
            you_swing = 0;  // a second press: not the kick, a power-up
            if (joy_pressed & (you_first ? J_B : J_A)) {
                ready(SIDE_YOU, you_first);
                if (s == SHOT_LOB || s == SHOT_DROP) pl_shot[SIDE_YOU] = s;
            } else if (you_roll) {
                you_roll = 0;
                ready(SIDE_YOU, !you_first);
            } else {
                unready(SIDE_YOU);
                sfx_play(SFX_TOUCH);
            }
        } else if (b && phase == PHASE_RALLY && last_touch != SIDE_YOU && !pl_move_timer[SIDE_YOU]) {
            // B on the other side's ball: pop it up in front of you (playtest 2026-11-29:
            // "the no but press return is not obvious and hard to pull off ... B pop the
            // ball and A attack"). Queued till it comes, you free to run to it; a curve's
            // B on your own pop coming down (the branch below, last_touch yours).
            pl_shot[SIDE_YOU] = SHOT_POP;
        } else if (phase == PHASE_RALLY && !pl_move_timer[SIDE_YOU]) {
            ready(SIDE_YOU, b);  // the kick (or the first press of a power-up)
            you_first = b;
            you_roll = ROLL_FRAMES;
            you_swing = SWING_FRAMES;
            if (!b && (joy_pressed & J_B)) {
                ready(SIDE_YOU, 1);  // A and B at once: a drop shot
                you_roll = you_swing = 0;
            }
        }
    }
    if (pl_shot[SIDE_YOU] && pl_shot[SIDE_YOU] != SHOT_POP && phase == PHASE_RALLY && (joy_pressed & (J_A | J_B)) && last_touch != SIDE_YOU)
        you_planted = 1;
    // Queued (or serving), LEFT or RIGHT sets your aim, UP or DOWN how deep, and
    // they stick.
    if (pl_shot[SIDE_YOU]) {
        if (joy & J_LEFT) pl_aim[SIDE_YOU] = 0;
        else if (joy & J_RIGHT) pl_aim[SIDE_YOU] = 2;
        if (joy & J_UP) pl_depth[SIDE_YOU] = 2;
        else if (joy & J_DOWN) pl_depth[SIDE_YOU] = 0;
    }
    int8_t dx = joy & J_RIGHT ? 1 : joy & J_LEFT ? -1 : 0;
    // (keepy-uppy: one line across, left and right only: playtest 2026-12-04)
    int8_t dy = play_mode == PM_JUGGLE ? 0 : joy & J_DOWN ? 1 : joy & J_UP ? -1 : 0;
    // No autopilot between shots (playtest: "the player auto moves after kicking",
    // then "can we stop the character auto moving to center"): you stand where you
    // are till the d-pad moves you, the CPU going home meanwhile.
    player_update(SIDE_YOU, dx, dy);
    cpu_update();
    ball_update();
    // The flight traces, last thing: after anything struck this frame (then none,
    // it's busy already), one side a frame.
    want_predict((uint8_t)frame_count & 1);
    go_cue = last_touch == SIDE_CPU && !pl_shot[SIDE_YOU] && !pl_move_timer[SIDE_YOU] && phase == PHASE_RALLY &&
             !goal_timer && coming(SIDE_YOU);
    draw();
    slam_after_draw();
}
