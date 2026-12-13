#pragma bank 255
// Each side of a Futnet match its own character (play_chars.h): the art Codex drew
// for all four (artwork/players/roster/<id>/complete.json), each side's from its own
// set (tools/player-art.mjs fullTiles, one asset a character). The big poses (slides,
// bicycle kicks, reactions) stream from WRAM, yours bank 2, the CPU's bank 3
// (play_draw.c's play_draw_load).
#include <gb/gb.h>
#include <gb/cgb.h>
#include "gfx.h"
#include "game.h"
#include "play_chars.h"
#include "play_mini.h"
#include "play_hud.h"
#include "court_arena.h"
#include "players_spiky.h"
#include "players_cap.h"
#include "players_crop.h"
#include "players_bandana.h"

uint8_t pl_char[MAX_PLAYERS] = {CHAR_SPIKY, CHAR_CAP, CHAR_CROP, CHAR_BANDANA};

// A character's tiles (the layout of fullTiles: back views 0-79, front 80-159, lying
// after a slide 160, transitions 168-215 (each pose back then front, 16), knocked
// down 216, side runs 224-247).
#define T_BACK 0
#define T_FRONT 80
#define T_LIE_SLIDE 160
#define T_TRANS 168
#define T_LIE_DOWN 216
#define T_SIDE 224
static const uint8_t *const tiles[CHAR_COUNT] = {players_spiky_tiles, players_cap_tiles, players_crop_tiles, players_bandana_tiles};
static uint8_t tiles_bank(uint8_t c) {
    return c == CHAR_CAP ? BANK(players_cap) : c == CHAR_CROP ? BANK(players_crop) : c == CHAR_BANDANA ? BANK(players_bandana) : BANK(players_spiky);
}
// Each one's skin (its palette's colour 1; the shirt's the side's team colour).
static const uint16_t skin[CHAR_COUNT] = {RGB8(248, 200, 136), RGB8(248, 200, 136), RGB8(184, 120, 72), RGB8(248, 200, 136)};

void chars_load(void) BANKED {
    uint8_t you = pl_char[SIDE_YOU] & 3, cpu = pl_char[SIDE_CPU] & 3;
    if (play_mode == PM_JUGGLE) cpu = you;  // keepy-uppy: no CPU; your front views there, to face us
    const uint8_t *y = tiles[you], *c = tiles[cpu];
    uint8_t yb = tiles_bank(you), cb = tiles_bank(cpu);
    banked_sprite_data_vbk1(0, PLAYERS_SPIKY_TILE_COUNT, y, yb);
    // The CPU's over the front views: facing you, or at the wall (beside you, facing
    // it) its back views.
    uint8_t view = PM_FOLDED ? T_BACK : T_FRONT;
    banked_sprite_data_vbk1(T_FRONT, 80, c + ((uint16_t)view << 4), cb);
    for (uint8_t p = 0; p < 3; p++) {
        uint8_t t = T_TRANS + (p << 4);
        banked_sprite_data_vbk1(t + 8, 8, c + ((uint16_t)(t + (PM_FOLDED ? 0 : 8)) << 4), cb);
    }
    banked_sprite_data(CPU_SIDE0, 16, c + ((uint16_t)T_SIDE << 4), cb);
    banked_sprite_data(CPU_SIDE2, 8, c + ((uint16_t)(T_SIDE + 16) << 4), cb);
    banked_sprite_data(CPU_LIE_SLIDE, 6, c + ((uint16_t)T_LIE_SLIDE << 4), cb);
    banked_sprite_data(CPU_LIE_DOWN, 6, c + ((uint16_t)T_LIE_DOWN << 4), cb);
    pal_base_obj[(SPR_PAL_YOU << 2) + 1] = skin[you];
    pal_base_obj[(SPR_PAL_CPU << 2) + 1] = skin[cpu];
    if (arena_on) return;  // the arena's all eight BG palettes: its faces are sprites, in these palettes
    pal_base_bg[(BG_PAL_FACE_YOU << 2) + 1] = skin[you];  // the score box's faces (play_hud.c)
    pal_base_bg[(BG_PAL_FACE_CPU << 2) + 1] = skin[cpu];
}

// The shootout (mg_shootout.c): both kickers' back views, yours over bank 1's
// back views, the rival's over its front views (T_FRONT), and their skins.
void chars_load_backs(uint8_t you, uint8_t rival) BANKED {
    you &= 3, rival &= 3;
    banked_sprite_data_vbk1(T_BACK, 80, tiles[you], tiles_bank(you));
    banked_sprite_data_vbk1(T_FRONT, 80, tiles[rival], tiles_bank(rival));
    pal_base_obj[(SPR_PAL_YOU << 2) + 1] = skin[you];
    pal_base_obj[(SPR_PAL_CPU << 2) + 1] = skin[rival];
}
