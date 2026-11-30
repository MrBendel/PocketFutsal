#pragma bank 255
// The mini games on the futsal engine (futsal_mini.h). CONE SLALOM: the 2v2 match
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

extern uint8_t fs_down[4], fs_action[4], fs_tackling[4], fs_aerial[4], fs_pickup_lock, fs_last_kicker;
extern uint8_t fs_held_ticks, fs_ball_fall, fs_kickoff_wait, fs_ctrl;
extern int8_t fs_dribble_x[4], fs_dribble_y[4];

uint8_t fs_mode;  // FM_*: 0, the 2v2 match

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

void fs_mini_enter(void) BANKED {
    fs_mode = FM_SLALOM;
    fs_pace = 2;  // full pace: the clock's the game
    fs_spectator = 0;
    futsal_enter();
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

void fs_mini_update(void) BANKED {
    if (mg_run != MG_RUN_LIVE || sl_done) {
        futsal_draw();
        cones_draw();
        return;
    }
    if (mg_hud_dirty) {
        mg_hud_dirty = 0;
        hud_labels();
    }
    joy &= ~J_B;  // no one to pass to
    joy_pressed &= ~J_B;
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
