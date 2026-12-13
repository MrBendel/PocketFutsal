#pragma bank 255
// The AI players' minds (play.c's cpu_update, moved out of its full bank, 2026-12-08):
// where each AI player heads and when it readies, any player on either team. In
// singles that's the CPU alone, as it always was; in doubles the CPU, its partner and
// yours, each team sharing the ball out: who takes it (the nearer, never the one who
// touched it last), the other covering its side of the court. play.c's ai_update runs
// ai_think(i) and then the player's frame with ai_dx, ai_dy.
#include <gb/gb.h>
#include <rand.h>
#include "input.h"
#include "sfx.h"
#include "state.h"
#include "game.h"
#include "futnet_core.h"
#include "play_ai.h"
#include "play_stats.h"
#include "play_rings.h"
#include "play_mini.h"
#include "play_team.h"

#define REACH_X 16     // play.c's: court px either side a strike reaches
#define SLIDE_Z 24     // a slide gets a ball this high
#define TOSS_LIFT 27   // the serve's toss
#define CPU_LATE 40    // px: the ball this close, it readies, in place or not
#define CPU_REREAD 16  // px: planted, its spot moved this far in depth: it unreadies and runs
#define COVER_X 28     // doubles: px off the middle the player not taking it waits at
#define TAKE_MARGIN 12 // px: the other teammate takes over once this much nearer

int8_t ai_dx, ai_dy;
uint8_t taker[SIDES];  // doubles: the player of each team going for the ball
extern uint8_t cpu_nice, cpu_straight, cpu_idle, pl_beaten[MAX_PLAYERS];
extern uint8_t ball_flight, meet_flight[MAX_PLAYERS];
extern uint8_t ball_finisher, ball_pop, flight_frame;

static int16_t abs16(int16_t v) { return v < 0 ? -v : v; }
static uint8_t coming(uint8_t i) { return TEAM(i) == SIDE_YOU ? ball_vy > 0 : ball_vy < 0; }
static uint8_t in_half(uint8_t i) { return TEAM(i) == SIDE_YOU ? PX(ball_y) >= HALFWAY : PX(ball_y) < HALFWAY; }
static uint8_t loose_here(uint8_t i) {
    if (abs16(ball_vx) + abs16(ball_vy) >= SLOW) return 0;
    return in_half(i);
}

// Doubles: player p may play the ball (not down, not beaten by it, and not the one
// who touched it last on this side: never twice in a row).
static uint8_t can_play(uint8_t p) {
    if (pl_beaten[p] || (pl_move[p] == MOVE_DOWN && pl_move_timer[p])) return 0;
    return !(touches && holder == TEAM(p) && last_hitter == p);
}

// How far player p is from where they'd meet it (px, across plus in depth).
static int16_t dist_to(uint8_t p) {
    int16_t mx = PX(ball_x), my = PX(ball_y);
    if (meet_flight[p] == ball_flight && !meet_out[p]) mx = meet_x[p], my = meet_y[p];
    return abs16(mx - PX(pl_x[p])) + abs16(my - PX(pl_y[p]));
}

// Which of team t's two goes for it. Yours (you, 0, and your partner, 2): your partner
// only when it's clearly theirs, or yours can't be, and never once you've readied for it.
uint8_t team_taker(uint8_t t) {
    uint8_t a = t, b = t + 2, cur = taker[t];
    if (!can_play(a)) cur = b;
    else if (!can_play(b)) cur = a;
    else if (t == SIDE_YOU) cur = pl_shot[SIDE_YOU] ? a : dist_to(b) + TAKE_MARGIN < dist_to(a) ? b : a;
    else {
        uint8_t o = cur == a ? b : a;
        if (cur != a && cur != b) cur = a;
        else if (dist_to(o) + TAKE_MARGIN < dist_to(cur)) cur = o;
    }
    taker[t] = cur;
    return cur;
}

static void think(uint8_t i) {
    uint8_t t = TEAM(i), o = t ^ 1, mate = PARTNER(i);
    uint8_t duo = n_players == 4;
    if (cpu_idle && t == SIDE_CPU) {
        ai_dx = ai_dy = 0;
        return;
    }
    int16_t home = t == SIDE_CPU ? HOME_CPU : (HALFWAY << 1) - HOME_CPU;
    int16_t cx = PX(pl_x[i]), cy = PX(pl_y[i]);
    int16_t bx = PX(ball_x), by = PX(ball_y);
    int16_t tx = CENTER_X, ty = home;
    // Doubles: each its own side of the court, waiting (the one nearer the left, left).
    if (duo) tx = cx < PX(pl_x[mate]) || (cx == PX(pl_x[mate]) && i < mate) ? CENTER_X - COVER_X : CENTER_X + COVER_X;
    // Aim at the corner away from the other side, now and then down the middle.
    // Its aim: angled away from them (to the side of it they're not), now and then straight.
    // (Its ring up: that way, for the meter, play_rings.c.)
    if (hoop_cpu_aim && i == SIDE_CPU) pl_ai_aim[i] = hoop_x[t] < PX(pl_x[i]) ? 0 : 2;
    else if (!pl_shot[i]) pl_ai_aim[i] = (rand() & 7) < cpu_straight ? 1 : PX(pl_x[o]) < PX(pl_x[i]) ? 2 : 0;
    if (phase != PHASE_RALLY && TEAM(server) == o) {
        // Receiving (through the toss too: it walked off to the middle while the server
        // held it up, and a serve from the sideline to its corner went out past it): in
        // the box it's to come down in, shaded out once the server's wide (the wider they
        // are, the wider the angle they have on it). In doubles, the other one of the two
        // waits on the other side.
        int16_t sx = abs16(PX(pl_x[server]) - CENTER_X);
        sx = sx > 24 ? (sx - 24) >> 1 : 0;
        tx = serve_right ? CENTER_X - 32 - sx : CENTER_X + 32 + sx;
        if (duo && abs16(PX(pl_x[mate]) - tx) < abs16(cx - tx)) tx = (CENTER_X << 1) - tx;
        if (t == SIDE_YOU) ty = COURT_NEAR - 24;
    } else if (phase != PHASE_RALLY && server != i && t == TEAM(server)) {
        tx = cx;  // the server's partner: stays where it's put
        ty = cy;
    } else if (phase == PHASE_SERVE) {
        if (server == i) {
            tx = cx;
            ty = cy;
            if (!serve_timer) {
                fc_unready(i);
                pl_shot[i] = (rand() & 3) == 0 ? SHOT_CURVE : SHOT_POWER;
                cpu_nice = (rand() & 7) < fn_pace;  // a serve on fire: 0 in 8, 1, 2 by the difficulty
                phase = PHASE_TOSS;
                ball_vz = TOSS_LIFT;
                sfx_play(SFX_TOUCH);
            }
        }
    } else if (phase == PHASE_RALLY && !goal_timer && !pl_move_timer[i]) {
        uint8_t loose = loose_here(i);
        // The other side's control touch (B) drifts this way, still over their half: not
        // coming, it's for their slam. It waits back, not run up to the net to meet it
        // (playtest 2026-12-05: "the AI always rushes the net when I use B to pop up the shot").
        uint8_t live = loose || (coming(i) && !(last_touch == o && pl_last_move[last_hitter] == MOVE_CONTROL && !in_half(i)));
        // Doubles: the ball's its teammate's (or it touched it last): it covers its side.
        if (live && duo && team_taker(t) != i) {
            live = 0;
            if (pl_shot[i]) fc_unready(i);
        }
        // Your own team's set (a control touch, yours or its own going up): its partner's
        // to attack, and it runs under it, the ball in its own half (not coming).
        uint8_t set_up = !live && duo && last_touch == t && ball_pop && in_half(i) && team_taker(t) == i;
        if (set_up) live = 1;
        if (live) {
            int16_t dist = by - cy;
            if (loose) {
                // Get behind it.
                tx = bx;
                ty = t == SIDE_CPU ? by - 6 : by + 6;
                dist = 0;
            } else {
                if (meet_out[i]) {
                    // Going out: let it go (out of its way, back toward the middle).
                    tx = bx < CENTER_X ? CENTER_X + 24 : CENTER_X - 24;
                    ty = cy;
                    dist = 255;
                } else {
                    tx = meet_x[i];
                    ty = meet_y[i];
                    dist = set_up ? 255 : abs16(by - cy);  // (a set: ready once under it)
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
            if (meet_out[i]) {
                if (pl_shot[i]) fc_unready(i);
            } else if (!pl_shot[i]) {
                // By your rules: it gets there first, then readies (locked, as you
                // are); the ball close and not there yet, it readies anyway and
                // slides for it if it must.
                if (there || (dist < CPU_LATE && !off)) cpu_ready(i);
            } else if (off && !loose && !pl_move_timer[i]) {
                fc_unready(i);
            } else if (!((uint8_t)frame_count & (ball_power ? 3 : 15)) && (rand() & 3)) {  // on fire: taps hard (to meet it clean)
                fc_ready(i, pl_shot[i] == SHOT_CURVE, meet_slam[i] && (ball_lob || ball_pop));  // a tap
            }
        }
    }
    if (ball_finisher) cpu_brace(i);  // (play_ai.c) set for the other side's slam, by the difficulty
    if (i == SIDE_CPU) {
        cpu_tx = tx;
        cpu_ty = ty;
    }
    ai_dx = tx > cx + 1 ? 1 : tx < cx - 1 ? -1 : 0;
    ai_dy = ty > cy + 1 ? 1 : ty < cy - 1 ? -1 : 0;
}

// Doubles: three AI players and four drawn are more than a frame has room for, so
// each thinks every other frame (the CPU's side on odd frames, your partner on even),
// none on a frame the ball's flight changed (a strike's, the busiest), keeping its
// way between.
int8_t pl_ai_dx[MAX_PLAYERS], pl_ai_dy[MAX_PLAYERS];
// A partner holds still a frame the ball's flight changed on, not drawn either
// (play_draw): four players and a strike are more than a frame has room for.
uint8_t ai_think(uint8_t i) BANKED {
    uint8_t f = (uint8_t)frame_count;
    if (n_players == 4 && (((f + i) & 1) || f == flight_frame)) {
        ai_dx = pl_ai_dx[i];
        ai_dy = pl_ai_dy[i];
        return i < 2 || f != flight_frame;
    }
    think(i);
    pl_ai_dx[i] = ai_dx;
    pl_ai_dy[i] = ai_dy;
    return 1;
}
