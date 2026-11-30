#pragma bank 255
// The mini games on the futsal engine (futsal_mini.h). SHOOTOUT: below. CONE SLALOM: the 2v2 match
// (futsal.c) with you alone on the court and the ball at your feet; the other three
// stand off it, not drawn. Six gates of two cones up the court, alternating sides:
// through each, then score in the far goal to stop the clock. A cone clipped is a
// tackle: you go down and the ball runs loose (futsal.c's own knock-loose). A gate
// missed is two seconds on. Bronze, silver and gold times.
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

// --- watchable state ---
uint8_t sl_secs, sl_tenth;  // the clock
uint8_t sl_tick;            // frames into this tenth
uint8_t sl_gate;            // gates passed (or missed): the next one's index
uint8_t sl_missed;          // gates missed (+2 s each)
uint8_t sl_clips;           // cones clipped
uint8_t sl_done;            // scored: the run's over
uint8_t sl_medal;           // SL_MEDAL_*
uint16_t sl_total;          // tenths, with the missed gates' time

#define SL_GATES 6
#define SL_GATE_HALF 14     // px either side of a gate's middle: its cones
#define SL_CONE_X 5         // a cone's reach: px across ...
#define SL_CONE_Y 4         // ... and in depth, from your feet
#define SL_MISS_TENTHS 20
#define SL_GOLD 60          // tenths (a clean scripted run, straight to each gate: 4.8 s)
#define SL_SILVER 80
#define SL_BRONZE 110
#define SL_MEDAL_NONE 0
#define SL_MEDAL_BRONZE 1
#define SL_MEDAL_SILVER 2
#define SL_MEDAL_GOLD 3
static const uint8_t gate_y[SL_GATES] = {186, 160, 134, 108, 82, 56};
static const uint8_t gate_x[SL_GATES] = {56, 104, 56, 104, 56, 104};

// The cone: an 8x16 sprite, orange with light stripes (the slam trail's palette, 4),
// in the bandana look's sprite tiles (VRAM bank 1; that player's off the court).
#define T_CONE 200
#define PAL_CONE (4 | S_BANK)
#define OAM_CONES 7   // 7-18: the hidden players' (futsal_draw.c)
#define OAM_CONES_N 12
static const uint8_t cone_tiles[32] = {
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x18, 0x18, 0x00, 0x18, 0x00, 0x3c, 0x3c, 0x00, 0x00, 0x3c,
    0x00, 0x7e, 0x7e, 0x00, 0x00, 0x7e, 0x00, 0xff, 0xff, 0xff, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00};

static int16_t ab(int16_t v) { return v < 0 ? -v : v; }

static void cones_draw(void) {
    uint8_t n = OAM_CONES;
    for (uint8_t g = 0; g < SL_GATES; g++) {
        int16_t y = (int16_t)fs_projection_y[gate_y[g]] - fs_cam_y + 4;
        if (y < 0 || y > 160) continue;
        for (int8_t s = -1; s <= 1; s += 2, n++) {
            set_sprite_tile(n, T_CONE);
            set_sprite_prop(n, PAL_CONE);
            move_sprite(n, (uint8_t)(gate_x[g] + s * SL_GATE_HALF + 4), (uint8_t)y);
        }
    }
    for (; n < OAM_CONES + OAM_CONES_N; n++) move_sprite(n, 0, 0);
}

// A cone clipped: down, the ball loose (futsal.c tackle_contacts, as a tackle).
static void clip(int8_t away) {
    fs_down[0] = fs_action[0] = 24;
    fs_vx[0] = fs_vy[0] = 0;
    fs_owner = NOBODY;
    fs_held_ticks = 0;
    fs_receiver = NOBODY;
    fs_last_kicker = 0;
    fs_pickup_lock = 24;
    fs_ball_vx = away * 16;
    fs_ball_vy = 8;
    fs_ball_z = 0;
    fs_ball_vz = 10;
    fs_ball_fall = 0;
    sl_clips++;
    sfx_play(SFX_BOARD);
}

static uint8_t shown_secs, shown_tenth, shown_gates;
static void hud_labels(void) {
    fill_win_rect(0, 0, SCREEN_TW, 1, 0);
    win_text(0, 0, "TIME");
    win_text(7, 0, ".");
    win_text(11, 0, "GATE");
    win_text(17, 0, "/6");
    shown_secs = shown_tenth = shown_gates = 0xFF;
}
static void hud_numbers(void) {
    if (shown_secs != sl_secs) win_number(5, 0, shown_secs = sl_secs, 2, 0);
    if (shown_tenth != sl_tenth) win_number(8, 0, shown_tenth = sl_tenth, 1, 0);
    if (shown_gates != sl_gate - sl_missed) win_number(16, 0, shown_gates = sl_gate - sl_missed, 1, 0);
}

static void finish(void) {
    static const char *const names[4] = {"", " BRONZE", " SILVER", " GOLD"};
    sl_done = 1;
    sl_total = (uint16_t)sl_secs * 10 + sl_tenth + (uint16_t)sl_missed * SL_MISS_TENTHS;
    sl_medal = sl_total <= SL_GOLD ? SL_MEDAL_GOLD : sl_total <= SL_SILVER ? SL_MEDAL_SILVER
             : sl_total <= SL_BRONZE ? SL_MEDAL_BRONZE : SL_MEDAL_NONE;
    // "TIME 12.3 GOLD"
    uint8_t at = 0;
    const char *s = "TIME ";
    while (*s) mg_detail[at++] = *s++;
    uint16_t t = sl_total;
    if (t >= 100) mg_detail[at++] = '0' + t / 100;
    mg_detail[at++] = '0' + (t / 10) % 10;
    mg_detail[at++] = '.';
    mg_detail[at++] = '0' + t % 10;
    s = names[sl_medal];
    while (*s) mg_detail[at++] = *s++;
    mg_detail[at] = 0;
    mg_won = sl_medal == SL_MEDAL_GOLD;
    mg_finish((uint16_t)sl_medal * 10 + SL_GATES - sl_missed);
}

static void slalom_enter(void) {
    // You alone at your end, the ball at your feet; the others off the court.
    for (uint8_t i = 1; i < 4; i++) fs_pl_x[i] = fs_pl_y[i] = 0;
    fs_pl_x[0] = TO_SUB(CENTER_X);
    fs_pl_y[0] = TO_SUB(208);
    fs_owner = 0;
    fs_ctrl = 0;
    fs_kickoff_wait = 0;
    fs_dribble_x[0] = 0;
    fs_dribble_y[0] = -1;
    fs_ball_x = fs_pl_x[0];
    fs_ball_y = fs_pl_y[0] - TO_SUB(5);
    VBK_REG = 1;
    set_sprite_data(T_CONE, 2, cone_tiles);
    VBK_REG = 0;
    sl_secs = sl_tenth = sl_tick = sl_gate = sl_missed = sl_clips = sl_done = sl_medal = 0;
    sl_total = 0;
    futsal_draw();
    cones_draw();
}

static void slalom_update(void) {
    if (mg_run != MG_RUN_LIVE || sl_done) {
        futsal_draw();
        cones_draw();
        return;
    }
    if (mg_hud_dirty) {
        mg_hud_dirty = 0;
        hud_labels();
    }
    futsal_update();
    if (++sl_tick >= 6) {
        sl_tick = 0;
        if (++sl_tenth >= 10) {
            sl_tenth = 0;
            if (sl_secs < 99) sl_secs++;
        }
    }
    int16_t x = fs_pl_x[0] >> 4, y = fs_pl_y[0] >> 4;
    // Through the next gate, or past it outside it.
    if (sl_gate < SL_GATES && y < gate_y[sl_gate]) {
        if (ab(x - gate_x[sl_gate]) >= SL_GATE_HALF) {
            sl_missed++;
            sfx_play(SFX_PARRY);
        } else sfx_play(SFX_TOUCH);
        sl_gate++;
    }
    // A cone clipped, the ball at your feet.
    if (fs_owner == 0 && !fs_down[0]) {
        for (uint8_t g = 0; g < SL_GATES; g++) {
            if (ab(y - gate_y[g]) > SL_CONE_Y) continue;
            int16_t d = x - gate_x[g];
            if (ab(d + SL_GATE_HALF) < SL_CONE_X) clip(d + SL_GATE_HALF < 0 ? -1 : 1);
            else if (ab(d - SL_GATE_HALF) < SL_CONE_X) clip(d - SL_GATE_HALF < 0 ? -1 : 1);
            break;
        }
    }
    if (fs_goal_timer && score[0]) {  // in: the clock stops
        hud_numbers();
        finish();
        return;
    }
    cones_draw();
    hud_numbers();
}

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
    fs_mode = mg_id == MG_SHOOTOUT ? FM_SHOOTOUT : FM_SLALOM;
    fs_show = 0x01;
    fs_pace = 2;  // full pace
    fs_spectator = 0;
    futsal_enter();
    if (fs_mode == FM_SHOOTOUT) shootout_enter();
    else slalom_enter();
}
void fs_mini_update(void) BANKED {
    joy &= ~J_B;  // no one to pass to
    joy_pressed &= ~J_B;
    if (fs_mode == FM_SHOOTOUT) shootout_update();
    else slalom_update();
}
