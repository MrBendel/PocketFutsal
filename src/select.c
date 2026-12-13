#pragma bank 255
// The character select, before a Futnet match: the four players' 16x16 avatars
// (their complete sheets' avatar row: tools/assets.mjs avatarTiles) in a row, their
// names under them; the chosen one bobs, a ball under it, and stands full size below
// in your blue. LEFT/RIGHT chooses, A plays (the CPU takes one of the other three, and
// the line under says who), B goes back to the exhibition setup (setup.c). Your last pick is kept.
#include <gb/gb.h>
#include <gb/cgb.h>
#include <string.h>
#include <rand.h>
#include "state.h"
#include "input.h"
#include "gfx.h"
#include "sfx.h"
#include "game.h"
#include "sprites.h"
#include "play_chars.h"
#include "avatars.h"
#include "players_spiky.h"
#include "players_cap.h"
#include "players_crop.h"
#include "players_bandana.h"
#include "scene_text.h"

uint8_t sel_cursor;  // the character under the cursor (CHAR_*)
uint8_t sel_timer;   // frames since A (0: still choosing): who you're playing shows, then the match
uint8_t sel_vs_tile; // the "VS" line's tiles

#define ROW_TITLE 1
#define AVATAR_Y 56      // screen px: the avatars' top
#define AVATAR_X0 24     // the first's left edge; each 32 px on (the row centred)
#define AVATAR_DX 32
#define ROW_NAMES 10     // tile row of the names under them
#define PREVIEW_Y 120    // the full-size one's feet, screen px
#define ROW_VS 15
#define ROW_HINT 17
#define REVEAL 50        // frames from A to the match
#define OAM_AVATAR 0     // 2 each: 0-7
#define OAM_PREVIEW 8    // 4
#define OAM_BALL 12
#define T_AVATAR 32      // sprite tiles (VRAM bank 0): 4 a character
#define T_PREVIEW 0      // VRAM bank 1: each character's front idle, 8 tiles
#define PAL_PREVIEW 4

static const char *const names[CHAR_COUNT] = {"SPIKY", "CAP", "CROP", "BANDANA"};
#define C(r, g, b) RGB8(r, g, b)
// The avatars' own palettes (colour 0 see-through), from the sheets.
static const uint16_t avatar_pal[CHAR_COUNT][4] = {
    {0, C(248, 200, 136), C(48, 56, 80), C(24, 32, 48)},
    {0, C(248, 200, 136), C(248, 232, 192), C(24, 32, 48)},
    {0, C(184, 120, 72), C(48, 56, 80), C(24, 32, 48)},
    {0, C(248, 200, 136), C(232, 64, 72), C(24, 32, 48)},
};
static const uint16_t skin[CHAR_COUNT] = {C(248, 200, 136), C(248, 200, 136), C(184, 120, 72), C(248, 200, 136)};
static const uint16_t ball_pal[4] = {0, C(255, 255, 255), C(96, 96, 112), C(24, 20, 32)};

static uint8_t avatar_x(uint8_t k) { return AVATAR_X0 + k * AVATAR_DX; }

static void draw_sprites(void) {
    for (uint8_t k = 0; k < CHAR_COUNT; k++) {
        uint8_t y = AVATAR_Y - (k == sel_cursor && ((frame_count >> 4) & 1) ? 2 : 0);
        uint8_t n = OAM_AVATAR + (k << 1);
        move_sprite(n, avatar_x(k) + 8, y + 16);
        move_sprite(n + 1, avatar_x(k) + 16, y + 16);
    }
    move_sprite(OAM_BALL, avatar_x(sel_cursor) + 4 + 8, (ROW_NAMES << 3) + 12 + 16);
}

extern uint16_t pal_obj[PAL_COUNT * 4];
extern volatile uint8_t pal_dirty;
static void draw_preview(void) {
    // Its skin (the palette as shown too, once the screen's faded in).
    pal_base_obj[(PAL_PREVIEW << 2) + 1] = skin[sel_cursor];
    if (!in_transition) {
        pal_obj[(PAL_PREVIEW << 2) + 1] = skin[sel_cursor];
        pal_dirty = 1;
    }
    gfx_actor(OAM_PREVIEW, T_PREVIEW + (sel_cursor << 3), 0, 80, PREVIEW_Y, PAL_PREVIEW | S_BANK, 0);
}

void select_enter(void) BANKED {
    uint8_t t = SCENE_TILES;
    palettes_menu();
    for (uint8_t k = 0; k < CHAR_COUNT; k++) memcpy(&pal_base_obj[k << 2], avatar_pal[k], sizeof avatar_pal[k]);
    memcpy(&pal_base_obj[PAL_PREVIEW << 2], avatar_pal[0], sizeof avatar_pal[0]);
    pal_base_obj[(PAL_PREVIEW << 2) + 2] = C(40, 120, 232);  // your blue
    memcpy(&pal_base_obj[SPR_PAL_BALL << 2], ball_pal, sizeof ball_pal);
    banked_sprite_data(0, SPRITES_TILE_COUNT, sprites_tiles, BANK(sprites));
    banked_sprite_data(T_AVATAR, AVATARS_TILE_COUNT, avatars_tiles, BANK(avatars));
    // Each one's front idle (fullTiles: the front views from tile 80), 8 tiles.
    banked_sprite_data_vbk1(T_PREVIEW + 0, 8, players_spiky_tiles + (80 << 4), BANK(players_spiky));
    banked_sprite_data_vbk1(T_PREVIEW + 8, 8, players_cap_tiles + (80 << 4), BANK(players_cap));
    banked_sprite_data_vbk1(T_PREVIEW + 16, 8, players_crop_tiles + (80 << 4), BANK(players_crop));
    banked_sprite_data_vbk1(T_PREVIEW + 24, 8, players_bandana_tiles + (80 << 4), BANK(players_bandana));
    VBK_REG = 1;
    fill_bkg_rect(0, 0, 32, 32, TITLE_PAL_TEXT);
    VBK_REG = 0;
    t += draw(FONT_DISPLAY, TEXT_CENTER, ROW_TITLE, "PLAYER SELECT", t, TITLE_PAL_GOLD);
    for (uint8_t k = 0; k < CHAR_COUNT; k++) {
        char name[8];  // (text_width is in its own bank: a copy in RAM it can read)
        strcpy(name, names[k]);
        uint8_t w = text_width(FONT_COMPACT, name);
        t += draw(FONT_COMPACT, avatar_x(k) + 8 - (w >> 1), ROW_NAMES, names[k], t, TITLE_PAL_TEXT);
        uint8_t n = OAM_AVATAR + (k << 1);
        set_sprite_tile(n, T_AVATAR + (k << 2));
        set_sprite_prop(n, k);
        set_sprite_tile(n + 1, T_AVATAR + (k << 2) + 2);
        set_sprite_prop(n + 1, k);
    }
    t += draw(FONT_COMPACT, TEXT_CENTER, ROW_HINT, "D-PAD: CHOOSE  A: PLAY  B: BACK", t, TITLE_PAL_HINT);
    sel_vs_tile = t;
    set_sprite_tile(OAM_BALL, 0);
    set_sprite_prop(OAM_BALL, SPR_PAL_BALL);
    sel_cursor = pl_char[SIDE_YOU] & 3;
    sel_timer = 0;
    draw_sprites();
    draw_preview();
}

void select_update(void) BANKED {
    if (sel_timer) {
        if (++sel_timer >= REVEAL) state_change(STATE_PLAY);
        return;
    }
    if (joy_pressed & (J_LEFT | J_RIGHT)) {
        sel_cursor = (sel_cursor + (joy_pressed & J_LEFT ? CHAR_COUNT - 1 : 1)) & 3;
        sfx_play(SFX_TOUCH);
        draw_preview();
    }
    if (joy_pressed & (J_A | J_START)) {
        // Yours; the CPU one of the other three.
        pl_char[SIDE_YOU] = sel_cursor;
        pl_char[SIDE_CPU] = (sel_cursor + 1 + (uint8_t)rand() % 3) & 3;
        char line[24];
        uint8_t at = 0;
        const char *s = "VS CPU: ";
        while (*s) line[at++] = *s++;
        s = names[pl_char[SIDE_CPU]];
        while (*s) line[at++] = *s++;
        line[at] = 0;
        text_draw(FONT_COMPACT, TEXT_CENTER, ROW_VS, line, sel_vs_tile, TITLE_PAL_PROMPT);
        sfx_play(SFX_START);
        sel_timer = 1;
        return;
    }
    if (joy_pressed & J_B) {
        sfx_play(SFX_TOUCH);
        state_change(STATE_SETUP);
        return;
    }
    draw_sprites();
}
