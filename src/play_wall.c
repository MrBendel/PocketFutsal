#pragma bank 255
// The wall mini games on the match (play_wall.h): WALL RALLY (squash against the
// CPU, or alone: rebounds in a row, three misses) and TARGET WALL (hit the lit panel,
// 60 seconds). The players, their strikes, slides and aim, the ball and its rules
// are the match's (play.c); here only what the wall adds: its art, the panels, the
// scores, the clock and the HUD row, and the end.
//
// The wall stands on the net's line, its tin as high as the net: a ball under it is
// in the net, by the match's rule. Serves and drives meet the wall 13-26 px up (the
// bottom row of panels), lobs 43 (the top row): build/scratch/netz.mjs.
#include <gb/gb.h>
#include <gb/cgb.h>
#include <string.h>
#include <rand.h>
#include "gfx.h"
#include "game.h"
#include "input.h"
#include "sfx.h"
#include "state.h"
#include "minigame.h"
#include "progress.h"
#include "play_wall.h"
#include "play_draw.h"
#include "wall_pitch.h"

extern uint8_t rally_n;  // touches this point (play.c)

uint8_t play_mode;  // PM_*: 0, the match, everywhere else
uint8_t wall_game;  // WG_*

// --- watchable state ---
uint16_t wall_points;     // the score so far (TARGET WALL, solo rally)
uint8_t wall_mult;        // TARGET WALL: a lit hit scores this (+1 on fire); up to WALL_MULT_MAX
uint8_t wall_hits;        // lit panels hit
uint8_t wall_shots;       // balls that reached the wall from you
uint8_t wall_time;        // seconds left (TARGET WALL)
uint8_t wall_tick;        // frames into this second
uint8_t wall_misses;      // solo rally: misses (WALL_LIVES end it)
uint8_t wall_streak;      // rebounds in a row (solo), or touches this point (squash)
uint8_t wall_best;        // the best of them
uint8_t wall_lit;         // the lit panel (row * 3 + col: 0-2 top, 3-5 bottom; WALL_NO_PANEL in a flash)
uint8_t wall_hit_panel;   // the panel the ball last met (WALL_NO_PANEL: none)
uint8_t wall_flash;       // frames left of a hit panel's flash
uint8_t wall_flash_panel;
uint16_t wall_lit_age;    // frames the lit panel has been lit
static uint8_t shown[4];
static uint16_t shown_points;

#define WALL_RALLY_TO 5   // squash: first to 5
#define WALL_LIVES 3      // solo: three misses
#define WALL_SECONDS 60   // TARGET WALL's clock
#define WALL_LATE 40      // from here on a lit panel left too long moves on
#define WALL_MULT_MAX 4
#define WALL_NO_PANEL 0xFF
#define FLASH_FRAMES 24
// A panel's court x at the wall (screen 56 and 104 at its scale, 119/128) and its
// height there (the ball's middle drawn at map row 78 - z): tools/tile-art.mjs
// WALL_PANEL_TY / _TX.
#define COL_X1 54
#define COL_X2 106
#define ROW_BOT_Z0 10     // map rows 48-68 (to the tin's top)
#define ROW_BOT_Z1 30
#define ROW_TOP_Z0 39     // map rows 24-39
#define ROW_TOP_Z1 54
#define PAN_UNLIT PLAY_PAL_WALL
#define PAN_LIT PLAY_PAL_PANEL
static const uint8_t panel_ty[2] = {3, 6}, panel_th[2] = {2, 3};  // top, bottom: tile rows, how many
static uint8_t panel_tiles[5][18];  // the panels' map rows (3-4, 6-8; columns 1-18)

// --- the art ---
static const uint16_t wall_pal[4] = {RGB8(216, 220, 228), RGB8(112, 120, 148), RGB8(200, 44, 56), RGB8(252, 252, 252)};
static const uint16_t panel_pal[4] = {RGB8(255, 212, 48), RGB8(112, 120, 148), RGB8(200, 44, 56), RGB8(255, 252, 220)};
#define LIT_FACE RGB8(255, 212, 48)
#define LIT_BLINK RGB8(255, 248, 196)
#define HIT_FACE RGB8(40, 224, 112)
extern uint16_t pal_bg[PAL_COUNT * 4];
extern volatile uint8_t pal_dirty;
static void lit_color(uint16_t c) {
    pal_base_bg[PAN_LIT * 4] = c;
    pal_bg[PAN_LIT * 4] = c;
    pal_dirty = 1;
}

void wall_load(void) BANKED {
    uint8_t buf[WALL_PITCH_MAP_W * WALL_PITCH_MAP_H];
    banked_bkg_data(SCENE_TILES, WALL_PITCH_TILE_COUNT, wall_pitch_tiles, BANK(wall_pitch));
    banked_memcpy(buf, wall_pitch_map, sizeof(buf), BANK(wall_pitch));
    set_bkg_tiles(0, 0, WALL_PITCH_MAP_W, WALL_PITCH_MAP_H, buf);
    for (uint8_t r = 0; r < 5; r++)
        memcpy(panel_tiles[r], buf + (r < 2 ? 3 + r : 4 + r) * WALL_PITCH_MAP_W + 1, 18);
    banked_memcpy(buf, wall_pitch_attr, sizeof(buf), BANK(wall_pitch));
    VBK_REG = 1;
    set_bkg_tiles(0, 0, WALL_PITCH_MAP_W, WALL_PITCH_MAP_H, buf);
    VBK_REG = 0;
    for (uint8_t k = 0; k < 4; k++) {
        pal_base_bg[PLAY_PAL_WALL * 4 + k] = wall_pal[k];
        pal_base_bg[PLAY_PAL_PANEL * 4 + k] = panel_pal[k];
    }
}

// --- the panels (TARGET WALL) ---
static void set_panel(uint8_t p, uint8_t pal) {
    uint8_t row = p >= 3, col = (uint8_t)((row ? p - 3 : p) * 6);
    for (uint8_t r = 0; r < panel_th[row]; r++) {
        uint8_t *b = gfx_strip_attr(1 + col, panel_ty[row] + r, 0, 6);
        memcpy(b, &panel_tiles[(row << 1) + r][col], 6);
        memset(b + STRIP_MAX_LEN, pal, 6);
    }
}
static void light_new(void) {
    uint8_t old = wall_lit == WALL_NO_PANEL ? wall_flash_panel : wall_lit, n;
    do n = (uint8_t)rand() & 7; while (n >= 6 || n == old);
    if (wall_lit != WALL_NO_PANEL) set_panel(wall_lit, PAN_UNLIT);
    wall_lit = n;
    wall_lit_age = 0;
    lit_color(LIT_FACE);
    set_panel(n, PAN_LIT);
}
static void panels_update(void) {
    if (wall_flash) {
        if (!--wall_flash) {
            set_panel(wall_flash_panel, PAN_UNLIT);
            light_new();
        }
        return;
    }
    wall_lit_age++;
    // Late on, a lit panel left too long moves on (not with a shot on its way to it).
    uint16_t limit = wall_time <= WALL_LATE ? 120 + ((uint16_t)wall_time << 2) : 0xFFFF;
    if (wall_lit_age >= limit && !(last_touch == SIDE_YOU && ball_vy < 0)) {
        light_new();
        sfx_play(SFX_TOUCH);
    }
    uint8_t rate = limit != 0xFFFF && wall_lit_age + 60 >= limit ? 4 : 16;  // blinking, faster its last second
    if (!((uint8_t)wall_lit_age & (rate - 1))) lit_color((uint8_t)wall_lit_age & rate ? LIT_BLINK : LIT_FACE);
}

// --- the ball at the wall (PM_WALL: play.c, as it comes back) ---
void wall_cross(int16_t x) BANKED {
    if (last_touch != SIDE_YOU) return;  // (play.c makes it the wall's after this)
    wall_shots++;
    if (wall_game == WG_RALLY) {
        wall_streak++;
        if (wall_streak > wall_best) wall_best = wall_streak;
        wall_points += ball_power ? 2 : 1;
        return;
    }
    int16_t fx = PX(x), z = PX(ball_z);
    uint8_t col = fx < COL_X1 ? 0 : fx < COL_X2 ? 1 : 2, p = WALL_NO_PANEL;
    if (z >= ROW_TOP_Z0 && z <= ROW_TOP_Z1) p = col;
    else if (z >= ROW_BOT_Z0 && z <= ROW_BOT_Z1) p = col + 3;
    wall_hit_panel = p;
    if (p != WALL_NO_PANEL && p == wall_lit) {
        wall_points += wall_mult + ball_power;
        wall_hits++;
        if (wall_mult < WALL_MULT_MAX) wall_mult++;
        wall_flash_panel = p;
        wall_flash = FLASH_FRAMES;
        wall_lit = WALL_NO_PANEL;
        lit_color(HIT_FACE);
        sfx_play(SFX_GOAL);
    } else {
        wall_mult = 1;  // anywhere else on the wall: the run's over
        sfx_play(SFX_BOARD);
    }
}

// --- a point: play.c's point() (side won it) ---
static uint8_t put_num(uint8_t at, uint16_t n) {
    char t[5];
    uint8_t k = 0;
    do t[k++] = '0' + n % 10, n /= 10; while (n);
    while (k) mg_detail[at++] = t[--k];
    return at;
}
static uint8_t put_str(uint8_t at, const char *s) {
    while (*s) mg_detail[at++] = *s++;
    return at;
}
void wall_point(uint8_t side) BANKED {
    uint8_t at;
    if (play_mode == PM_SQUASH) {
        if (rally_n > wall_best) wall_best = rally_n;
        if (score[side] < WALL_RALLY_TO) return;
        mg_won = side == SIDE_YOU;
        at = put_str(0, "YOU ");
        at = put_num(at, score[SIDE_YOU]);
        at = put_str(at, " - ");
        at = put_num(at, score[SIDE_CPU]);
        at = put_str(at, " CPU");
        mg_detail[at] = 0;
        mg_finish((uint16_t)score[SIDE_YOU] * 4 + wall_best);
        return;
    }
    if (side == SIDE_YOU) return;  // the wall's rebound went out: no fault of yours, serve again
    // A miss: in the net (the tin), out, or let bounce twice.
    wall_streak = 0;
    wall_mult = 1;
    if (wall_game == WG_RALLY && ++wall_misses >= WALL_LIVES) {
        at = put_str(0, "BEST RALLY ");
        at = put_num(at, wall_best);
        mg_detail[at] = 0;
        mg_finish(wall_points);
    }
}

// --- the HUD row (the shell's window) ---
static void hud_labels(void) {
    fill_win_rect(0, 0, SCREEN_TW, 1, 0);
    if (wall_game == WG_TARGET) {
        win_text(0, 0, "TIME");
        win_text(9, 0, "PTS");
        win_text(17, 0, "X");
    } else if (play_mode == PM_SQUASH) {
        win_text(0, 0, "YOU");
        win_text(7, 0, "RLY");
        win_text(15, 0, "CPU");
    } else {
        win_text(0, 0, "PTS");
        win_text(9, 0, "RLY");
        win_text(16, 0, "L");
    }
    shown[0] = shown[1] = shown[2] = 0xFF;
    shown_points = 0xFFFF;
}
static void hud_numbers(void) {
    if (wall_game == WG_TARGET) {
        if (shown[0] != wall_time) win_number(5, 0, shown[0] = wall_time, 2, 0);
        if (shown_points != wall_points) win_number(13, 0, shown_points = wall_points, 3, 0);
        if (shown[1] != wall_mult) win_number(18, 0, shown[1] = wall_mult, 1, 0);
    } else if (play_mode == PM_SQUASH) {
        if (shown[0] != score[SIDE_YOU]) win_number(4, 0, shown[0] = score[SIDE_YOU], 1, 0);
        if (shown[1] != rally_n) win_number(11, 0, shown[1] = rally_n, 2, 0);
        if (shown[2] != score[SIDE_CPU]) win_number(19, 0, shown[2] = score[SIDE_CPU], 1, 0);
    } else {
        if (shown_points != wall_points) win_number(4, 0, shown_points = wall_points, 3, 0);
        if (shown[1] != wall_streak) win_number(13, 0, shown[1] = wall_streak, 2, 0);
        if (shown[2] != WALL_LIVES - wall_misses) win_number(18, 0, shown[2] = WALL_LIVES - wall_misses, 1, 0);
    }
}

// --- the scene ---
void wall_enter(uint8_t game, uint8_t vs) BANKED {
    wall_game = game;
    play_mode = game == WG_RALLY && vs ? PM_SQUASH : PM_WALL;
    cpu_idle = play_mode == PM_WALL;  // alone: the CPU stands aside, not drawn
    wall_points = wall_hits = wall_shots = wall_misses = wall_streak = wall_best = 0;
    wall_mult = 1;
    wall_time = WALL_SECONDS;
    wall_tick = 0;
    wall_flash = 0;
    wall_flash_panel = 1;
    wall_hit_panel = WALL_NO_PANEL;
    wall_lit = WALL_NO_PANEL;
    play_enter();  // the match: its art (wall_load), players, the first serve, yours
    // The shell's HUD row, not the match's overlay.
    move_win(7, HUD_WY);
    SHOW_WIN;
    if (game == WG_TARGET) {
        wall_lit = 4;  // the first: the middle of the bottom row
        uint8_t a[6];
        memset(a, PAN_LIT, 6);
        VBK_REG = 1;
        set_bkg_tiles(7, 6, 6, 1, a);
        set_bkg_tiles(7, 7, 6, 1, a);
        set_bkg_tiles(7, 8, 6, 1, a);
        VBK_REG = 0;
    }
}

void wall_update(void) BANKED {
    if (mg_run == MG_RUN_READY) {
        play_draw();
        return;
    }
    if (mg_run == MG_RUN_OVER) {
        // Over: the point's celebration plays out, then it all stands still.
        joy = joy_pressed = 0;
        if (goal_timer > 1) play_update();
        else play_draw();
        return;
    }
    if (mg_hud_dirty) {
        mg_hud_dirty = 0;
        hud_labels();
    }
    play_update();
    if (play_mode == PM_SQUASH) wall_streak = rally_n;
    if (wall_game == WG_TARGET) {
        panels_update();
        if (++wall_tick >= 60) {
            wall_tick = 0;
            if (!--wall_time) {
                hud_numbers();
                uint8_t at = put_str(0, "TARGETS ");
                at = put_num(at, wall_hits);
                at = put_str(at, " OF ");
                at = put_num(at, wall_shots);
                mg_detail[at] = 0;
                mg_finish(wall_points);
                return;
            }
            if (wall_time <= 5) sfx_play(SFX_TOUCH);
        }
    }
    hud_numbers();
}
