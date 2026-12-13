#pragma bank 255
// The players' stats turned into the match's numbers, once as it starts (out of
// play.c's bank, full). The levels and what they move: play.c's "the players' stats".
#include <gb/gb.h>
#include <rand.h>
#include "game.h"
#include "play_stats.h"
#include "futnet_core.h"
#include "play_mini.h"
#include "play_chars.h"

extern uint8_t cpu_straight, serve_turn;
extern int8_t pl_top[MAX_PLAYERS], pl_rise[MAX_PLAYERS], pl_pace[MAX_PLAYERS], cpu_calm;
extern uint8_t pl_accel[MAX_PLAYERS], pl_grip[MAX_PLAYERS], pl_fire_meet[MAX_PLAYERS], pl_aim_in[MAX_PLAYERS], pl_wide[MAX_PLAYERS], pl_true[MAX_PLAYERS];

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

// A learning curve (playtest 2026-12-06 at level 4: "4 is now about how hard expert should
// get... we need a bit more of a learning curve"): Expert is what Normal was, Normal
// near what Casual was, Casual gentler again (its Power two levels lower still, and
// shakier under pressure).
#define CPU_PACE_TOP 2  // fn_pace at the CPU's own Power: Expert
static const int8_t cpu_calm_pace[3] = { -32, 0, 16 };  // Casual, Normal, Expert: on its calm
static const uint8_t cpu_meet_pace[3] = { 0, 0, 3 };   // off the charge that meets fire clean
// Where it aims: its angles further in off the sidelines (a serve's box stays the right
// way round up to 22) and more of its strikes straight, eighths.
static const uint8_t cpu_in_pace[3] = { 10, 4, 0 };
static const uint8_t cpu_straight_pace[3] = { 3, 1, 0 };
static const uint8_t cpu_top_pace[3] = { 2, 0, 0 };  // SUB a frame off its top speed
void stats_apply(void) BANKED {
    // Singles, or doubles (2v2 plan) in an exhibition match (not the mini games on it). The partners
    // wear their teammates' characters (for now).
    n_players = match_doubles && !play_mode && !game_mode ? 4 : 2;  // (the exhibition's: not the career's)
    serve_turn = 0;
    pl_special[2] = pl_special[3] = pl_shots[2] = pl_shots[3] = 0;
    pl_char[2] = pl_char[SIDE_YOU], pl_char[3] = pl_char[SIDE_CPU];
    for (uint8_t i = 0; i < n_players; i++) {
        uint8_t s = pl_speed_lv[i], c = pl_control_lv[i];
        if (s < 1 || s > 8) s = STAT_MID;
        if (c < 1 || c > 8) c = STAT_MID;
        pl_top[i] = speed_top[s - 1] - (TEAM(i) ? SPEED_YOU - SPEED_CPU : 0);
        pl_rise[i] = speed_rise[s - 1];
        pl_recover[i] = speed_recover[s - 1];
        pl_lag[i] = 0;
        pl_fire_meet[i] = (TEAM(i) ? FIRE_MEET : FIRE_MEET_YOU) + control_meet[c - 1];
        pl_aim_in[i] = control_aim_in[c - 1];
        // The CPU keeps off the lines (playtest 2026-12-05, "I can womp the CPU" at level
        // 8: a quarter of the points were its drives out, aimed a px inside and landing
        // 4-14 px off at Power 8): its aim at least CPU_AIM_IN inside.
        if (TEAM(i) == SIDE_CPU && pl_aim_in[i] < CPU_AIM_IN) pl_aim_in[i] = CPU_AIM_IN;
        pl_wide[i] = control_wide[c - 1];
        pl_true[i] = control_true[c - 1];
        int8_t p = (int8_t)pl_power_lv[i];
        if (p < 1 || p > 8) p = STAT_MID;
        if (TEAM(i) == SIDE_CPU) p += ((int8_t)fn_pace - CPU_PACE_TOP) << 1;
        pl_pace[i] = power_pace[p < 1 ? 0 : p > 8 ? 7 : p - 1];
        pl_accel[i] = speed_accel[s - 1];
        pl_grip[i] = GRIP;
        if (TEAM(i) == SIDE_CPU) {  // the difficulty, below: every CPU player's
            uint8_t k = fn_pace > 2 ? 2 : fn_pace;
            pl_fire_meet[i] -= cpu_meet_pace[k];
            pl_aim_in[i] += cpu_in_pace[k];
            pl_top[i] -= cpu_top_pace[k];
        }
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
    // (its meet, aims and top speed: in the loop above, for each CPU player)
    cpu_straight += cpu_straight_pace[fn_pace > 2 ? 2 : fn_pace];
}

// --- A point's start (serve_setup's, out of play.c's bank) ---
extern int8_t pl_vx[MAX_PLAYERS], pl_vy[MAX_PLAYERS];
extern uint8_t pl_skid[MAX_PLAYERS], pl_move[MAX_PLAYERS], pl_move_timer[MAX_PLAYERS], pl_beaten[MAX_PLAYERS], pl_face[MAX_PLAYERS], pl_side[MAX_PLAYERS];
extern uint8_t rally_n, rally_heat, rally_meet, ball_finisher;
extern uint8_t server_hits, serve_kick, cpu_nice, ball_ace, serve_true, ball_serve, ball_landings, ball_netted;
extern uint8_t meet_flight[MAX_PLAYERS], ball_flight;

uint8_t serve_turn;  // doubles: the serves so far this match (the server goes round: you, the CPU, your partner, its partner)

void serve_place(uint8_t side) BANKED {
    if (n_players == 4) side = serve_turn++ & 3;
    server = side;
    cam_snap = 1;
    ball_special = 0;
    phase = PHASE_SERVE;
    for (uint8_t i = 0; i < n_players; i++) {
        pl_vx[i] = pl_vy[i] = 0;
        pl_skid[i] = 0;
        pl_move[i] = pl_move_timer[i] = 0;
        pl_beaten[i] = 0;
    }
    rally_n = rally_heat = rally_meet = ball_finisher = server_hits = 0;
    serve_box = serve_nice = serve_kick = cpu_nice = ball_ace = serve_true = 0;
    // From the right with their own score even (yours, on the screen; the CPU's, the
    // left), behind the baseline, near the middle line (clear of the score box, bottom
    // right); the receiver across from them, in the box it's to come down in.
    serve_right = (score[TEAM(side)] & 1) ^ (TEAM(side) == SIDE_YOU);
    int16_t sx = serve_right ? CENTER_X + 16 : CENTER_X - 16, rx = serve_right ? CENTER_X - 32 : CENTER_X + 32;
    if (n_players == 4) {
        // Doubles: the server behind its line, its partner up at the net across the
        // middle; the receiver (the server's opposite number: 0 and 1, 2 and 3) in the
        // box, its partner back level with it across the middle.
        uint8_t near = TEAM(side) == SIDE_YOU, r = side ^ 1;
        pl_x[side] = TO_SUB(sx);
        pl_y[side] = near ? TO_SUB(COURT_NEAR + SERVE_BACK) : TO_SUB(COURT_FAR - SERVE_BACK);
        pl_x[PARTNER(side)] = TO_SUB((CENTER_X << 1) - sx);
        pl_y[PARTNER(side)] = near ? TO_SUB(HALFWAY + 40) : TO_SUB(HALFWAY - 40);
        pl_x[r] = TO_SUB(rx);
        pl_y[r] = near ? TO_SUB(HOME_CPU) : TO_SUB(COURT_NEAR - 24);
        pl_x[PARTNER(r)] = TO_SUB((CENTER_X << 1) - rx);
        pl_y[PARTNER(r)] = pl_y[r];
    } else if (side == SIDE_YOU) {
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
    for (uint8_t i = 2; i < n_players; i++) {  // (doubles: the partners)
        pl_face[i] = serve_right;
        pl_side[i] = 0;
        meet_flight[i] = ball_flight - 1;
    }
    ball_z = ball_vx = ball_vy = ball_vz = 0;
    last_touch = holder = TEAM(side);
    last_hitter = side;
    touches = ball_landings = ball_netted = ball_serve = 0;
    meet_flight[0] = meet_flight[1] = ball_flight - 1;  // no trace of this point yet
    serve_timer = SERVE_FRAMES;
}

// --- The set-up touch (2026-12-06: "anything we can do to differentiate from Mario
// Tennis that is unique to futnet play": the two touches as a set and an attack, the
// set placed for the attack you want) ---
uint8_t pop_way;
uint8_t pop_set;
#define POP_T 74          // a control touch's frames in the air (CONTROL_LIFT)
#define POP_FWD_Y (HALFWAY + 22)  // set forward: down this close to the net
#define POP_SIDE_X 26     // px out to the side
#define POP_BACK_VY 4     // set back: 18 px behind you

uint8_t cpu_pop_way[MAX_PLAYERS];
uint8_t cpu_sets;

void pop_aim(uint8_t i) BANKED {
    int16_t bx = PX(ball_x), by = PX(ball_y);
    // Whoever's: yours from the d-pad, the CPU's from its choice (cpu_ready). Used once:
    // a control touch met unready, after, goes up in front (as it was).
    uint8_t w;
    if (i == SIDE_YOU) w = pop_way, pop_way = 0;
    else w = cpu_pop_way[i], cpu_pop_way[i] = 0;
    int8_t fwd = TEAM(i) == SIDE_YOU ? -1 : 1;  // toward the net
    ball_vx = 0;
    ball_vy = fwd * 2;  // 74 frames: 9 px ahead, still in reach
    ball_vz = CONTROL_LIFT;
    pop_set = POP_UP;
    if (w & J_UP) {
        // Forward: on to the net, to run in under it (once a touch: a division).
        pop_set = POP_FWD;
        int16_t d = TEAM(i) == SIDE_YOU ? by - POP_FWD_Y : (HALFWAY - (POP_FWD_Y - HALFWAY)) - by;
        if (d > 8) ball_vy = fwd * (int16_t)(((uint16_t)d << 4) / POP_T);
    } else if (w & J_DOWN) {
        pop_set = POP_BACK;
        ball_vy = -fwd * POP_BACK_VY;
    } else if (n_players == 4) {
        // Doubles (playtest 2026-12-08: "assist the player in making sure pops go closer
        // to the AI character"): a set for the partner, to where they stand, LEFT or
        // RIGHT that much to that side of them. Kept in its own half, inside the lines.
        uint8_t m = PARTNER(i);
        int16_t tx = PX(pl_x[m]) + (w & J_LEFT ? -POP_SIDE_X : w & J_RIGHT ? POP_SIDE_X : 0);
        int16_t ty = PX(pl_y[m]);
        if (tx < COURT_X0 + 12) tx = COURT_X0 + 12;
        if (tx > COURT_X1 - 12) tx = COURT_X1 - 12;
        if (TEAM(i) == SIDE_YOU) ty = ty < HALFWAY + 16 ? HALFWAY + 16 : ty > COURT_NEAR - 12 ? COURT_NEAR - 12 : ty;
        else ty = ty > HALFWAY - 16 ? HALFWAY - 16 : ty < COURT_FAR + 12 ? COURT_FAR + 12 : ty;
        ball_vx = (int16_t)((tx - bx) << 4) / POP_T;
        ball_vy = (int16_t)((ty - by) << 4) / POP_T;
        if (w & (J_LEFT | J_RIGHT)) pop_set = POP_SIDE;
    } else if (w & (J_LEFT | J_RIGHT)) {
        pop_set = POP_SIDE;
        int16_t tx = bx + (w & J_LEFT ? -POP_SIDE_X : POP_SIDE_X);
        if (tx < COURT_X0 + 12) tx = COURT_X0 + 12;
        if (tx > COURT_X1 - 12) tx = COURT_X1 - 12;
        ball_vx = (int16_t)(((tx - bx) << 4) / POP_T);
    }
}

// The attack off your own set, in the air (not on the ground: a kick).
// The CPU's attack off its own set goes at a drive's pace (playtest 2026-12-06: "the
// CPU shots all seem to die too quickly for me to respond"): its meter, filling as the
// set hung, made it a slam on fire nearly every time, one you meet only with a full
// meter, standing. Kept under half: no slam, no fire; the set's placement is the threat.
#define CPU_SET_CHARGE (CHARGE_MAX / 2 - 1)
uint8_t pop_finish(uint8_t i, uint8_t move) BANKED {
    if (TEAM(i) == SIDE_CPU && pl_charge[i] > CPU_SET_CHARGE) pl_charge[i] = CPU_SET_CHARGE;
    if (pop_set == POP_FWD) return move;  // a header or a volley, as high as it is: a stamp (play.c)
    if (pop_set == POP_SIDE) return MOVE_VOLLEY;
    return MOVE_BICYCLE;
}

// --- The CPU readies (out of play.c's bank): a strike, or now and then on its first
// touch a set (2026-12-06: "shouldn't we add setting the ball to the CPU's arsenal"),
// placed for the attack your place invites: you back, forward for the stamp; you wide,
// out to the side for the angle; else up for the bicycle kick. ---
extern uint8_t ball_finisher, ball_drop;

uint8_t cpu_pick(uint8_t i, uint8_t r) BANKED;
// Eighths of its first touches set, by the difficulty (Casual, Normal, Expert).
static const uint8_t cpu_set_pace[3] = { 1, 1, 2 };
static const uint8_t duo_set_pace[3] = { 4, 5, 6 };  // doubles: a team's first touch, set for the partner
#define SET_DEEP (COURT_NEAR - 44)  // you this deep or more: the stamp
#define SET_WIDE 28                 // px off the middle: the side volley

static void cpu_strike(uint8_t i, uint8_t b) {
    fc_ready(i, b, meet_slam[i] && (ball_lob || ball_pop));
}

extern uint8_t pl_beaten[MAX_PLAYERS];
void cpu_ready(uint8_t i) BANKED {
    uint8_t o = TEAM(i) ^ 1, r = rand();
    // Doubles: the team's first touch, set for the partner (more often, the harder),
    // to where it stands.
    uint8_t duo = n_players == 4 && !pl_beaten[PARTNER(i)];
    if (last_touch == o && !ball_trail && !ball_power && !ball_gold && !ball_special && !ball_finisher &&
        !ball_drop && !pl_special[i] && (rand() & 7) < (duo ? duo_set_pace : cpu_set_pace)[fn_pace]) {
        uint8_t w = 0;  // (doubles: to the partner, pop_aim)
        if (!duo) {
            int16_t yx = PX(pl_x[o]) - CENTER_X;
            if (PX(pl_y[o]) >= SET_DEEP) w = J_UP;
            else if (yx > SET_WIDE || yx < -SET_WIDE) w = pl_ai_aim[i] == 0 ? J_RIGHT : J_LEFT;  // across its body, to the way it aims
        }
        pl_shot[i] = SHOT_POP;
        pl_charge[i] = CPU_START;
        cpu_pop_way[i] = w;
        if (cpu_sets < 255) cpu_sets++;
        return;
    }
    uint8_t dp = (r >> 4) & 3;
    pl_ai_depth[i] = dp == 3 ? 1 : dp;
    uint8_t k = cpu_pick(i, r);  // (play_ai.c) bit 0: B first; bit 1: the other after (a lob, a drop shot)
    cpu_strike(i, k & 1);
    if (k & 2) cpu_strike(i, !(k & 1));
    // Readied as it gets there (locked, as you are), not as the ball sets off: two
    // of your presses' worth to start (with less it netted half its strikes).
    if (pl_charge[i] < CPU_START) pl_charge[i] = CPU_START;
    // Its power meter full: the power slam, one time in two as it readies.
    // (The CPU's side: your partner leaves yours to you.)
    if (TEAM(i) == SIDE_CPU && pl_power[SIDE_CPU] == POWER_MAX && (r & 0x80)) {
        pl_power[SIDE_CPU] = 0;
        pl_special[i] = 1;
        pl_charge[i] = CHARGE_MAX;
    }
}
