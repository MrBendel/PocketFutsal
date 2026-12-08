#pragma bank 255
// The exhibition setup (2026-12-07, the user: "when you pick exhibition... a new screen
// where you can configure singles or doubles, 1 3 or 5 sets and difficulty easy medium
// hard"): one screen between the title and the character select. UP/DOWN picks a row,
// LEFT/RIGHT changes it, A/START goes on to the character select, B back to the title.
// SELECT has the AI play your side (a playtest), as it did on the title, and the last
// row is the playtest level (your Speed, Control and Power, and the CPU's, 1-8).
// Doubles is the 2v2 mode still to come (docs/design/2v2-futnet-plan.md): it can be
// chosen, but A says it's coming instead of starting.
#include <gb/gb.h>
#include <gb/cgb.h>
#include <string.h>
#include "state.h"
#include "input.h"
#include "gfx.h"
#include "sfx.h"
#include "game.h"
#include "sprites.h"
#include "play_stats.h"
#include "scene_text.h"

uint8_t match_doubles;  // 0 singles, 1 doubles (2v2: not playable yet)
uint8_t setup_row;      // the row under the cursor (ROW_*)
uint8_t setup_note;     // frames left showing "DOUBLES: COMING SOON" (0: the prompt)
uint8_t setup_val_tile; // each row's value: VAL_TILES tiles from here
uint8_t setup_hint_tile;

#define ROWS 4
#define R_MATCH 0
#define R_SETS 1
#define R_LEVEL 2
#define R_LV 3

#define ROW_TITLE 1
#define ROW_FIRST 5      // tile row of the first option; each 2 rows on
#define ROW_PROMPT 14
#define ROW_HINT 16
#define LABEL_X 24       // pixel x of the labels
#define VAL_X 80         // pixel x of the values ("SINGLES")
#define VAL_TILES 11     // the longest, "BEST OF 5"
#define CURSOR_X 10
#define NOTE_FRAMES 90

#define C(r, g, b) RGB8(r, g, b)
static const uint16_t ball_pal[4] = {0, C(255, 255, 255), C(96, 96, 112), C(24, 20, 32)};

static const char *const labels[ROWS] = {"MATCH", "SETS", "LEVEL", "YOUR LV"};
static const char *const match_names[2] = {"SINGLES", "DOUBLES"};
static const char *const set_names[3] = {"1 SET", "BEST OF 3", "BEST OF 5"};
static const char *const level_names[3] = {"EASY", "MEDIUM", "HARD"};

static uint8_t row_y(uint8_t r) { return ROW_FIRST + (r << 1); }

static void draw_cursor(void) {
    move_sprite(0, CURSOR_X + 8, (row_y(setup_row) << 3) + 16);
}

static void draw_value(uint8_t r) {
    uint8_t y = row_y(r);
    fill_bkg_rect(VAL_X >> 3, y, SCREEN_TW - (VAL_X >> 3), 1, 0);
    uint8_t t = setup_val_tile + r * VAL_TILES;
    if (r == R_MATCH) draw(FONT_COMPACT, VAL_X, y, match_names[match_doubles], t, TITLE_PAL_TEXT);
    else if (r == R_SETS) draw(FONT_COMPACT, VAL_X, y, set_names[match_sets - 1], t, TITLE_PAL_TEXT);
    else if (r == R_LEVEL) draw(FONT_COMPACT, VAL_X, y, level_names[fn_pace], t, TITLE_PAL_TEXT);
    else {
        char line[] = "4";
        line[0] = '0' + pl_speed_lv[SIDE_YOU];
        text_draw(FONT_COMPACT, VAL_X, y, line, t, TITLE_PAL_TEXT);
    }
}

// The line under the options: the prompt, or the note that doubles isn't here yet.
static void draw_prompt(void) {
    fill_bkg_rect(0, ROW_PROMPT, SCREEN_TW, 1, 0);
    draw(FONT_COMPACT, TEXT_CENTER, ROW_PROMPT,
         setup_note ? "DOUBLES: COMING SOON" : "A: PLAY  B: BACK",
         setup_hint_tile, setup_note ? TITLE_PAL_GOLD : TITLE_PAL_PROMPT);
}

static void draw_hint(void) {
    fill_bkg_rect(0, ROW_HINT, SCREEN_TW, 1, 0);
    draw(FONT_COMPACT, TEXT_CENTER, ROW_HINT, you_ai ? "SEL: AI PLAYS" : "SEL: YOU PLAY",
         setup_hint_tile + 14, TITLE_PAL_HINT);
}

void setup_enter(void) BANKED {
    palettes_title();
    memcpy(&pal_base_obj[SPR_PAL_BALL << 2], ball_pal, sizeof(ball_pal));
    banked_sprite_data(0, SPRITES_TILE_COUNT, sprites_tiles, BANK(sprites));
    VBK_REG = 1;
    fill_bkg_rect(0, 0, 32, 32, TITLE_PAL_TEXT);
    VBK_REG = 0;
    if (match_sets < 1 || match_sets > 3) match_sets = 1;
    if (fn_pace > 2) fn_pace = 1;
    match_doubles &= 1;
    setup_row = setup_note = 0;
    uint8_t t = SCENE_TILES;
    t += draw(FONT_DISPLAY, TEXT_CENTER, ROW_TITLE, "EXHIBITION", t, TITLE_PAL_GOLD);
    for (uint8_t r = 0; r < ROWS; r++)
        t += draw(FONT_COMPACT, LABEL_X, row_y(r), labels[r], t, TITLE_PAL_TEXT);
    setup_val_tile = t;
    t += ROWS * VAL_TILES;
    setup_hint_tile = t;
    for (uint8_t r = 0; r < ROWS; r++) draw_value(r);
    draw_prompt();
    draw_hint();
    set_sprite_tile(0, 0);
    set_sprite_prop(0, SPR_PAL_BALL);
    draw_cursor();
}

void setup_update(void) BANKED {
    if (setup_note && !--setup_note) draw_prompt();
    if (joy_pressed & (J_UP | J_DOWN)) {
        if (joy_pressed & J_DOWN) setup_row = setup_row + 1 < ROWS ? setup_row + 1 : 0;
        else setup_row = setup_row ? setup_row - 1 : ROWS - 1;
        sfx_play(SFX_TOUCH);
        draw_cursor();
        return;
    }
    if (joy_pressed & (J_LEFT | J_RIGHT)) {
        uint8_t up = joy_pressed & J_RIGHT;
        if (setup_row == R_MATCH) match_doubles ^= 1;
        else if (setup_row == R_SETS) match_sets = up ? (match_sets < 3 ? match_sets + 1 : 1) : (match_sets > 1 ? match_sets - 1 : 3);
        else if (setup_row == R_LEVEL) fn_pace = up ? (fn_pace < 2 ? fn_pace + 1 : 0) : (fn_pace ? fn_pace - 1 : 2);
        else {
            uint8_t lv = pl_speed_lv[SIDE_YOU];
            lv = up ? (lv < 8 ? lv + 1 : 1) : (lv > 1 ? lv - 1 : 8);
            for (uint8_t i = 0; i < MAX_PLAYERS; i++) pl_speed_lv[i] = pl_control_lv[i] = pl_power_lv[i] = lv;
        }
        sfx_play(SFX_TOUCH);
        draw_value(setup_row);
        return;
    }
    if (joy_pressed & J_SELECT) {
        you_ai = !you_ai;
        sfx_play(SFX_TOUCH);
        draw_hint();
        return;
    }
    if (joy_pressed & J_B) {
        sfx_play(SFX_TOUCH);
        state_change(STATE_TITLE);
        return;
    }
    if (joy_pressed & (J_A | J_START)) {
        if (match_doubles) {  // not built yet: say so and stay
            setup_note = NOTE_FRAMES;
            sfx_play(SFX_TOUCH);
            draw_prompt();
            return;
        }
        sfx_play(SFX_START);
        state_change(STATE_SELECT);
    }
}
