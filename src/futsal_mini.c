#pragma bank 255
// The mini games on the futsal engine (futsal_mini.h): SHOOTOUT. (CONE SLALOM is its own
// two-lane dribble, mg_slalom.c.)
#include <gb/gb.h>
#include <gb/cgb.h>
#include <string.h>
#include "gfx.h"
#include "game.h"
#include "input.h"
#include "sfx.h"
#include "state.h"
#include "minigame.h"
#include "futsal.h"
#include "futsal_draw.h"
#include "futsal_mini.h"
#include "futsal_attack.h"
#include "futsal_goals.h"
#include <rand.h>

extern uint8_t fs_down[4], fs_action[4], fs_tackling[4], fs_aerial[4], fs_pickup_lock, fs_last_kicker;
extern uint8_t fs_held_ticks, fs_ball_fall, fs_kickoff_wait, fs_ctrl;
extern int8_t fs_dribble_x[4], fs_dribble_y[4];

uint8_t fs_mode;  // FM_*: 0, the 2v2 match
uint8_t fs_show;  // the players in it, by slot

static int16_t ab(int16_t v) { return v < 0 ? -v : v; }

// --- SHOOTOUT ---
// Penalties, five each and then sudden death (to ten), stopping once one side can't
// catch up. Yours first: from the spot at the top goal, futsal's own shot (A held
// charges, the d-pad aims), pinned to the spot till it's struck. The red keeps goal:
// it commits to a side as you strike (weighted to where you've put them before) and
// dives, futsal's slide; it saves if it gets to the ball as it crosses the line,
// so a full one in a corner beats it, a soft one it's guessed doesn't. Then its kick
// at the bottom goal, you in goal: the d-pad and A dive that way (A alone: stay).
// Your score: your goals and your saves.
#define SO_KICKS 5
#define SO_ROUNDS 10
#define SO_SPOT_TOP 40      // court y: your spot, 40 px out from the top goal
#define SO_LINE_TOP 10      // its keeper's line
#define SO_SPOT_BOT 184
#define SO_LINE_BOT 214
#define SO_REACH 9          // px either side of a keeper: a save
#define SO_DIVE 40          // px: where a dive's aimed, from the middle
#define SO_PAUSE_FRAMES 70  // the call shown, then the next kick
#define SO_YOU 0            // so_phase
#define SO_YOU_FLIGHT 1
#define SO_CPU 2
#define SO_CPU_FLIGHT 3
#define SO_PAUSE 4
#define SO_GOAL 1           // so_result
#define SO_SAVED 2
#define SO_MISS 3
uint8_t so_phase, so_result, so_wait, so_next;
uint8_t so_taken[2];        // kicks taken, by side (the goals: score[])
uint8_t so_saves;           // yours
int8_t so_dir;              // the keeper's guess (-1, 0, 1)
uint8_t so_dived;
uint8_t so_hist[3];         // where you've put them: left, middle, right
uint8_t so_cpu_aim, so_cpu_power;
static uint8_t shown_so[3];
extern uint8_t fs_shot_power, fs_view[4], fs_lob;

static void so_place(uint8_t i, uint8_t x, uint8_t y) {
    fs_pl_x[i] = TO_SUB(x);
    fs_pl_y[i] = TO_SUB(y);
    fs_vx[i] = fs_vy[i] = 0;
    fs_tackling[i] = fs_down[i] = fs_action[i] = 0;
}
static void so_ball_at(uint8_t i, int8_t dy) {
    fs_owner = i;
    fs_held_ticks = 0;
    fs_receiver = NOBODY;
    fs_is_shot = fs_lob = 0;
    fs_ball_x = fs_pl_x[i];
    fs_ball_y = fs_pl_y[i] + TO_SUB(dy);
    fs_ball_z = fs_ball_vz = fs_ball_vx = fs_ball_vy = 0;
    fs_dribble_x[i] = 0;
    fs_dribble_y[i] = dy < 0 ? -1 : 1;
}
static void so_setup(void) {
    so_result = 0;
    so_dived = 0;
    fs_goal_timer = 0;
    if (so_phase == SO_YOU) {
        so_place(0, CENTER_X, SO_SPOT_TOP + 6);
        so_place(2, CENTER_X, SO_LINE_TOP);
        so_ball_at(0, -5);
        fs_view[0] = 1;  // facing the goal, up
        fs_view[2] = 0;  // facing you
        // Its guess: where you've put the most, half the time; else anywhere.
        uint8_t r = (uint8_t)rand();
        uint8_t most = so_hist[0] > so_hist[2] ? 0 : so_hist[2] > so_hist[0] ? 2 : 1;
        so_dir = (r & 1) && so_hist[most] ? (int8_t)most - 1 : (int8_t)((r >> 1) % 3) - 1;
    } else {
        so_place(2, CENTER_X, SO_SPOT_BOT - 6);
        so_place(0, CENTER_X, SO_LINE_BOT);
        so_ball_at(2, 5);
        fs_view[2] = 0;  // facing down, the goal you're in
        fs_view[0] = 1;
        so_wait = 50 + ((uint8_t)rand() & 31);
        so_cpu_aim = (uint8_t)rand() % 3;
        so_cpu_power = 16 + ((uint8_t)rand() & 15);
    }
}
// Over: one side can't catch up (in the five), or a round's settled it after them.
static uint8_t so_over(void) {
    uint8_t a = score[0], b = score[1], ta = so_taken[0], tb = so_taken[1];
    if (ta < SO_KICKS || tb < SO_KICKS) {
        uint8_t la = SO_KICKS - (ta < SO_KICKS ? ta : SO_KICKS), lb = SO_KICKS - (tb < SO_KICKS ? tb : SO_KICKS);
        return a + la < b || b + lb < a;
    }
    return ta == tb && (a != b || ta >= SO_ROUNDS);
}
static void so_finish(void) {
    uint8_t at = 0;
    const char *s = "YOU ";
    while (*s) mg_detail[at++] = *s++;
    if (score[0] >= 10) mg_detail[at++] = '1';
    mg_detail[at++] = '0' + score[0] % 10;
    s = " - ";
    while (*s) mg_detail[at++] = *s++;
    if (score[1] >= 10) mg_detail[at++] = '1';
    mg_detail[at++] = '0' + score[1] % 10;
    s = " CPU";
    while (*s) mg_detail[at++] = *s++;
    mg_detail[at] = 0;
    mg_won = score[0] > score[1];
    mg_finish((uint16_t)score[0] + so_saves);
}
static void so_call(uint8_t result) {
    so_result = result;
    so_taken[so_phase == SO_YOU_FLIGHT ? 0 : 1]++;
    so_next = so_phase == SO_YOU_FLIGHT ? SO_CPU : SO_YOU;
    so_phase = SO_PAUSE;
    so_wait = SO_PAUSE_FRAMES;
    if (result == SO_SAVED) sfx_play(SFX_PARRY);
    else if (result == SO_MISS) sfx_play(SFX_BOARD);
}
// The ball crossing a keeper's line this tick, near enough to it: saved, back out.
static uint8_t so_saved(uint8_t keeper, int8_t way) {
    int16_t ny = (fs_ball_y + fs_ball_vy) >> 4, bx = fs_ball_x >> 4, kx = fs_pl_x[keeper] >> 4;
    if (way < 0 ? ny > 1 : ny < 223) return 0;  // (at the goal line itself: across it this tick)
    if (ab(bx - kx) > SO_REACH || (fs_ball_z >> 4) > 24) return 0;
    fs_ball_vy = way < 0 ? 24 : -24;
    fs_ball_vx = bx < kx ? -16 : 16;
    fs_is_shot = 0;
    fs_power_trail = 0;
    return 1;
}
// After a shot: the post (futsal's FRAME!), or back off the end wall.
static uint8_t so_missed(int8_t way) {
    if (fs_frame_timer || (!fs_ball_vx && !fs_ball_vy)) return 1;  // (or it died short)
    return way < 0 ? fs_ball_vy > 0 : fs_ball_vy < 0;
}

static void so_hud_labels(void) {
    fill_win_rect(0, 0, SCREEN_TW, 1, 0);
    win_text(0, 0, "YOU");
    win_text(6, 0, "-");
    win_text(10, 0, "CPU");
    shown_so[0] = shown_so[1] = shown_so[2] = 0xFF;
}
static void so_hud(void) {
    static const char *const calls[4] = {"KICK! ", "      ", "KEEP! ", "      "};
    static const char *const results[4] = {"      ", "GOAL! ", "SAVED!", "MISS! "};
    if (shown_so[0] != score[0]) win_number(4, 0, shown_so[0] = score[0], 1, 0);
    if (shown_so[1] != score[1]) win_number(8, 0, shown_so[1] = score[1], 1, 0);
    uint8_t c = so_phase == SO_PAUSE ? 0x10 | so_result : so_phase;
    if (shown_so[2] != c) {
        shown_so[2] = c;
        win_text(14, 0, so_phase == SO_PAUSE ? results[so_result] : calls[so_phase]);
    }
}

static void shootout_enter(void) {
    fs_show = 0x05;  // you, and a red: slot 2
    fs_pl_x[1] = fs_pl_y[1] = fs_pl_x[3] = fs_pl_y[3] = 0;
    fs_ctrl = 0;
    fs_kickoff_wait = 0;
    so_phase = SO_YOU;
    so_taken[0] = so_taken[1] = so_saves = 0;
    so_hist[0] = so_hist[1] = so_hist[2] = 0;
    so_setup();
    futsal_draw();
}
static void shootout_update(void) {
    if (mg_run != MG_RUN_LIVE) {
        futsal_draw();
        return;
    }
    if (mg_hud_dirty) {
        mg_hud_dirty = 0;
        so_hud_labels();
    }
    if (so_phase == SO_PAUSE) {
        // The ball runs on (a save bounces away), no one playing it; nothing counts.
        uint8_t a = score[0], b = score[1];
        joy = joy_pressed = 0;
        futsal_update();
        score[0] = a;
        score[1] = b;
        fs_goal_timer = 0;
        if (!--so_wait) {
            if (so_over()) {
                so_hud();
                so_finish();
                return;
            }
            so_phase = so_next;
            so_setup();
        }
        so_hud();
        return;
    }
    if (so_phase == SO_YOU_FLIGHT && so_saved(2, -1)) so_call(SO_SAVED);
    if (so_phase == SO_CPU_FLIGHT && so_saved(0, 1)) {
        so_saves++;
        so_call(SO_SAVED);
    }
    // In goal: your dive (the d-pad's way and A, once), not futsal's slide at the ball.
    if (so_phase == SO_CPU || so_phase == SO_CPU_FLIGHT) {
        if ((joy_pressed & J_A) && !so_dived) {
            int8_t d = joy & J_LEFT ? -1 : joy & J_RIGHT ? 1 : 0;
            so_dived = 1;
            if (d) fs_dive(0, TO_SUB(CENTER_X + d * SO_DIVE), TO_SUB(SO_LINE_BOT));
        }
        joy &= ~J_A;
        joy_pressed &= ~J_A;
    }
    if (so_phase == SO_PAUSE) {
        futsal_draw();
        so_hud();
        return;
    }
    futsal_update();
    if (so_phase == SO_YOU) {
        if (fs_owner == 0) {  // on the spot till it's struck
            fs_pl_x[0] = TO_SUB(CENTER_X);
            fs_pl_y[0] = TO_SUB(SO_SPOT_TOP + 6);
            fs_vx[0] = fs_vy[0] = 0;
        } else if (fs_is_shot) {
            // Struck: where to (its aim), and the keeper goes the way it guessed.
            int16_t tx = fs_target_x >> 4;
            so_hist[tx < CENTER_X - 4 ? 0 : tx > CENTER_X + 4 ? 2 : 1]++;
            if (so_dir) fs_dive(2, TO_SUB(CENTER_X + so_dir * SO_DIVE), TO_SUB(SO_LINE_TOP));
            so_phase = SO_YOU_FLIGHT;
        }
    } else if (so_phase == SO_YOU_FLIGHT) {
        if (fs_owner == 2) so_call(SO_SAVED);  // gathered: its
        else if (fs_goal_timer) {
            fs_goal_timer = 0;
            so_call(SO_GOAL);
        } else if (so_missed(-1)) so_call(SO_MISS);
    } else if (so_phase == SO_CPU) {
        if (!fs_tackling[0]) fs_pl_y[0] = TO_SUB(SO_LINE_BOT);  // on your line
        if (fs_owner != 2 && fs_is_shot) so_phase = SO_CPU_FLIGHT;
    } else if (so_phase == SO_CPU_FLIGHT) {
        if (fs_owner == 0) {  // gathered: yours
            so_saves++;
            so_call(SO_SAVED);
        } else if (fs_goal_timer) {
            fs_goal_timer = 0;
            so_call(SO_GOAL);
        } else if (so_missed(1)) so_call(SO_MISS);
    }
    so_hud();
}
// The red, a tick (futsal.c, in its turn): in goal, on its line (or diving); taking
// its kick, on the spot, then the shot.
void fs_mini_ai(uint8_t i) BANKED {
    if (so_phase == SO_YOU || so_phase == SO_YOU_FLIGHT) {
        fs_step(i, fs_tackling[i] ? fs_pl_x[i] : TO_SUB(CENTER_X), TO_SUB(SO_LINE_TOP));
        return;
    }
    if (so_phase == SO_CPU && fs_owner == i) {
        fs_step(i, TO_SUB(CENTER_X), TO_SUB(SO_SPOT_BOT - 6));
        if (!--so_wait) {
            fs_shot_power = so_cpu_power;
            futsal_shoot(i, (int8_t)so_cpu_aim - 1);
        }
        return;
    }
    fs_step(i, fs_pl_x[i], fs_pl_y[i]);
}

// --- the scene ---
void fs_mini_enter(void) BANKED {
    fs_mode = FM_SHOOTOUT;
    fs_show = 0x01;
    fs_pace = 2;  // full pace
    fs_spectator = 0;
    futsal_enter();
    shootout_enter();
}
void fs_mini_update(void) BANKED {
    joy &= ~J_B;  // no one to pass to
    joy_pressed &= ~J_B;
    shootout_update();
}
