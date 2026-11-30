#pragma bank 255
// PocketFutsal RPG World Engine (Multi-Room Interiors + Travel Sub-Menu):
//   - ROOM_CLUBHOUSE (0): Lobby, Coach Cap, Scout Crop, League Board, Trophy Case, doors
//   - ROOM_LOCKER    (1): Team Lockers, Tactics Whiteboard, Teammate Cap, Rest & Save
//   - ROOM_GYM       (2): Indoor Training Facility with all 6 drill stations + Coach Bandana
//   - ROOM_TUNNEL    (3): Match Tunnel, Rival Captain pre-match banter, Stadium Pitch exit
//   - START Club Menu includes a TRAVEL sub-menu to jump between any interior room!
#include <gb/gb.h>
#include <gb/cgb.h>
#include <string.h>
#include "world.h"
#include "league.h"
#include "minigame.h"
#include "progress.h"
#include "state.h"
#include "input.h"
#include "gfx.h"
#include "sfx.h"
#include "campus_sprites.h"
#include "portraits32.h"
#include "world_clubhouse_bg.h"
#include "world_locker_bg.h"
#include "world_gym_bg.h"
#include "world_tunnel_bg.h"

// Character indices in campus_sprites & portraits32 (spiky, cap, crop, bandana).
#define CHAR_SPIKY 0
#define CHAR_CAP 1
#define CHAR_CROP 2
#define CHAR_BANDANA 3
#define PORTRAIT_NONE 0xFF

// Tile indices:
//   VRAM bank 0: 0..63 font, 64..72 frame (3x3), 80.. room BG tiles
//   VRAM bank 1: 0..191 campus_sprites, 200..215 active 32x32 speaker portrait (4x4 tiles)
#define T_FRAME 64
#define T_PORTRAIT 200
#define PAL_UI 6
#define PAL_PORTRAIT 7

// Dialogue actions executed when a dialog / choice completes.
#define ACT_NONE 0
#define ACT_MATCH_PICK 1   // choice 0 = Futsal 2v2, choice 1 = Futnet 1v1
#define ACT_EXIT_TITLE 2   // choice 0 = YES, choice 1 = NO
#define ACT_OPEN_TABLE 3
#define ACT_START_MG 4     // launch mini game dlg_param

// Watchable state
uint8_t world_ui;
uint8_t world_table_kind;
uint8_t world_choice;
uint8_t world_speaker;
uint8_t world_travel_sel;

// Local state
static uint8_t walk_t;
static uint8_t portrait_loaded;
static uint8_t dlg_act;
static uint8_t dlg_param;
static uint8_t dlg_has_choice;
static const char *dlg_c0;
static const char *dlg_c1;
static char dlg_name[12];
static char dlg_lines[3][20];
static uint8_t menu_sel;

// --- Palettes ---
#define C(r, g, b) RGB8(r, g, b)
static const uint16_t room_bg_pals[7][4] = {
    // 0: Warm floor (hardwood / tiles / tunnel concrete)
    {C(216, 172, 112), C(184, 136, 80), C(148, 100, 56), C(72, 44, 24)},
    // 1: Walls, paneling, wooden doors & benches
    {C(244, 236, 212), C(192, 152, 104), C(128, 84, 48), C(40, 28, 24)},
    // 2: Royal blue & gold (crest carpet / team lockers / target panels / banners)
    {C(248, 248, 248), C(248, 200, 56), C(40, 96, 208), C(24, 40, 96)},
    // 3: Gold / orange (trophy case / cones / lounge bench)
    {C(224, 244, 252), C(252, 216, 64), C(208, 144, 32), C(56, 36, 24)},
    // 4: Green turf / League Board / tactics pitch / stadium pitch glow
    {C(248, 252, 240), C(120, 208, 96), C(40, 120, 64), C(24, 48, 32)},
    // 5: Red/gold stadium tunnel / ball machine / exit mats
    {C(252, 244, 224), C(248, 200, 56), C(200, 48, 56), C(32, 20, 36)},
    // 6: Dialogue & Menu Window (deep navy, mid blue, gold border, crisp white ink)
    {C(20, 28, 56), C(48, 72, 128), C(248, 200, 56), C(248, 252, 248)},
};
static const uint16_t locker_floor_pal[4] = {
    C(220, 228, 236), C(184, 196, 212), C(128, 144, 168), C(48, 56, 72),
};
static const uint16_t tunnel_floor_pal[4] = {
    C(160, 164, 176), C(112, 116, 128), C(72, 76, 88), C(32, 32, 44),
};

// 16x16 campus sprite palettes
static const uint16_t campus_obj_pals[4][4] = {
    {0, C(248, 200, 136), C(40, 120, 232), C(24, 32, 48)},  // 0: Spiky
    {0, C(248, 208, 144), C(40, 120, 232), C(24, 32, 48)},  // 1: Cap
    {0, C(200, 128, 80),  C(224, 56, 56),  C(24, 24, 32)},  // 2: Crop
    {0, C(248, 200, 136), C(224, 56, 56),  C(24, 24, 32)},  // 3: Bandana
};

// 32x32 portrait palettes
static const uint16_t portrait_pals[4][4] = {
    {C(176, 112, 72), C(248, 200, 136), C(40, 120, 232), C(24, 32, 48)},  // Spiky
    {C(176, 112, 72), C(248, 208, 144), C(40, 120, 232), C(24, 32, 48)},  // Cap
    {C(144, 88, 56),  C(200, 128, 80),  C(224, 56, 56),  C(24, 24, 32)},  // Crop
    {C(176, 112, 72), C(248, 200, 136), C(224, 56, 56),  C(24, 24, 32)},  // Bandana
};

// --- Per-Room NPCs (max 2 per room) ---
typedef struct {
    uint8_t ch;
    uint8_t x, y;
    uint8_t dir;
} Npc;

#define MAX_NPCS 2
static Npc room_npcs[MAX_NPCS];
static uint8_t room_npc_count;

// Default spawns when using the Travel sub-menu to jump to a room
static const uint8_t travel_spawn[ROOM_COUNT][3] = {
    {72, 96, DIR_UP},   // ROOM_CLUBHOUSE
    {72, 112, DIR_UP},  // ROOM_LOCKER
    {72, 112, DIR_UP},  // ROOM_GYM
    {72, 112, DIR_UP},  // ROOM_TUNNEL
};

static const char *const room_names[ROOM_COUNT] = {
    "CLUBHOUSE",
    "LOCKER ROOM",
    "TRAINING GYM",
    "MATCH TUNNEL",
};

// --- String formatting helpers ---
static uint8_t put_s(char *dst, uint8_t at, const char *s) {
    while (*s && at < 19) dst[at++] = *s++;
    dst[at] = 0;
    return at;
}

static uint8_t put_u8(char *dst, uint8_t at, uint8_t v) {
    if (v >= 100 && at < 19) { dst[at++] = '0' + v / 100; v %= 100; }
    if (v >= 10 && at < 19) { dst[at++] = '0' + v / 10; v %= 10; }
    if (at < 19) dst[at++] = '0' + v;
    dst[at] = 0;
    return at;
}

static uint8_t put_gd(char *dst, uint8_t at, int8_t v) {
    if (v > 0 && at < 19) dst[at++] = '+';
    else if (v < 0 && at < 19) { dst[at++] = '-'; v = -v; }
    else if (at < 19) dst[at++] = ' ';
    return put_u8(dst, at, (uint8_t)v);
}

static void warp_room(uint8_t room, uint8_t px, uint8_t py, uint8_t dir) {
    sfx_play(SFX_START);
    world_room = room < ROOM_COUNT ? room : ROOM_CLUBHOUSE;
    world_px = px;
    world_py = py;
    world_dir = dir;
    progress_save();
    state_restart();
}

static void launch_gym_mg(uint8_t id) {
    sfx_play(SFX_START);
    mg_id = id;
    mg_vs = (id == MG_RALLY) ? 1 : 0;
    mg_phase = MG_PH_BRIEF;
    world_return_mg = 1;
    progress_save();
    state_change(STATE_MINIGAME);
}

// --- Window Box Drawing ---
static void draw_win_box(uint8_t x, uint8_t y, uint8_t w, uint8_t h) {
    for (uint8_t r = 0; r < h; r++) {
        for (uint8_t c = 0; c < w; c++) {
            uint8_t t;
            if (r == 0) t = c == 0 ? T_FRAME + 0 : c == w - 1 ? T_FRAME + 2 : T_FRAME + 1;
            else if (r == h - 1) t = c == 0 ? T_FRAME + 6 : c == w - 1 ? T_FRAME + 8 : T_FRAME + 7;
            else t = c == 0 ? T_FRAME + 3 : c == w - 1 ? T_FRAME + 5 : 0;
            set_win_tile_xy(x + c, y + r, t);
            VBK_REG = 1;
            set_win_tile_xy(x + c, y + r, PAL_UI);
            VBK_REG = 0;
        }
    }
}

static void load_portrait(uint8_t who) {
    if (who >= 4) return;
    if (portrait_loaded != who) {
        portrait_loaded = who;
        banked_sprite_data_vbk1(T_PORTRAIT, 16, portraits32_tiles + ((uint16_t)who << 8), BANK(portraits32));
    }
    memcpy(&pal_base_bg[PAL_PORTRAIT << 2], portrait_pals[who], 8);
    gfx_set_fade(0);
}

static void close_win(void) {
    world_ui = WUI_WALK;
    HIDE_WIN;
    gfx_sprite_split(0);
}

static void render_dialog(void) {
    draw_win_box(0, 0, 20, 6);
    uint8_t tx = 1;
    if (world_speaker < 4) {
        load_portrait(world_speaker);
        for (uint8_t r = 0; r < 4; r++) {
            for (uint8_t c = 0; c < 4; c++) {
                set_win_tile_xy(1 + c, 1 + r, T_PORTRAIT + (r << 2) + c);
                VBK_REG = 1;
                set_win_tile_xy(1 + c, 1 + r, PAL_PORTRAIT | 0x08);
                VBK_REG = 0;
            }
        }
        tx = 6;
    }
    if (dlg_name[0]) win_text(tx, 1, dlg_name);
    if (dlg_has_choice) {
        win_text(tx, 2, dlg_lines[0]);
        win_text(tx + 1, 3, dlg_c0);
        win_text(tx + 1, 4, dlg_c1);
        win_text(tx, 3, world_choice == 0 ? ">" : " ");
        win_text(tx, 4, world_choice == 1 ? ">" : " ");
    } else {
        win_text(tx, 2, dlg_lines[0]);
        win_text(tx, 3, dlg_lines[1]);
        win_text(tx, 4, dlg_lines[2]);
    }
    move_win(7, 96);
    gfx_sprite_split(96);
    SHOW_WIN;
}

static void open_dialog(uint8_t speaker, const char *name, const char *l0, const char *l1, const char *l2, uint8_t act) {
    world_ui = WUI_DIALOG;
    world_speaker = speaker;
    world_choice = 0;
    dlg_act = act;
    dlg_has_choice = 0;
    put_s(dlg_name, 0, name ? name : "");
    put_s(dlg_lines[0], 0, l0 ? l0 : "");
    put_s(dlg_lines[1], 0, l1 ? l1 : "");
    put_s(dlg_lines[2], 0, l2 ? l2 : "");
    render_dialog();
}

static void open_choice(uint8_t speaker, const char *name, const char *prompt,
                        const char *c0, const char *c1, uint8_t act) {
    world_ui = WUI_DIALOG;
    world_speaker = speaker;
    world_choice = 0;
    dlg_act = act;
    dlg_has_choice = 1;
    dlg_c0 = c0;
    dlg_c1 = c1;
    put_s(dlg_name, 0, name ? name : "");
    put_s(dlg_lines[0], 0, prompt ? prompt : "");
    dlg_lines[1][0] = 0;
    dlg_lines[2][0] = 0;
    render_dialog();
}

// --- Dual League Table Screen (WUI_TABLE) ---
static void render_table(void) {
    draw_win_box(0, 0, 20, 18);
    uint8_t k = world_table_kind;
    const LeagueState *l = &leagues[k];
    char line[20], tmp[16];

    win_text(2, 1, k == LEAGUE_FUTSAL ? "< FUTSAL 2V2 >" : "< FUTNET 1V1 >");
    league_div_name(l->division, tmp);
    win_text(2, 3, tmp);
    uint8_t at = put_s(line, 0, "MATCHDAY ");
    at = put_u8(line, at, l->matchday + 1);
    put_s(line, at, " OF 3");
    win_text(2, 4, line);

    win_text(1, 6, "CLUB       WL GD P");
    uint8_t order[CLUB_COUNT];
    league_sort_order(k, order);
    for (uint8_t i = 0; i < CLUB_COUNT; i++) {
        uint8_t c = order[i];
        league_club_name(l->division, c, tmp);
        memset(line, ' ', 18);
        line[18] = 0;
        line[0] = c == 0 ? '>' : ' ';
        for (uint8_t j = 0; tmp[j] && j < 9; j++) line[1 + j] = tmp[j];
        line[11] = '0' + l->wins[c];
        line[12] = '0' + l->losses[c];
        char gbuf[5];
        put_gd(gbuf, 0, l->gd[c]);
        for (uint8_t j = 0; gbuf[j] && j < 3; j++) line[13 + j] = gbuf[j];
        uint8_t pts = l->wins[c] * 3;
        line[17] = '0' + (pts % 10);
        if (pts >= 10) line[16] = '0' + pts / 10;
        win_text(1, 8 + i, line);
    }

    uint8_t next_opp = l->matchday + 1;
    league_club_name(l->division, next_opp, tmp);
    at = put_s(line, 0, "NEXT: ");
    put_s(line, at, tmp);
    win_text(1, 13, line);

    win_text(1, 15, "L/R:LEAGUE  B:BACK");
    win_text(1, 16, "A: PLAY NEXT MATCH");
    move_win(7, 0);
    SHOW_WIN;
}

// --- Trophy Case & Stats Screen (WUI_TROPHIES) ---
static void render_trophies(void) {
    draw_win_box(0, 0, 20, 18);
    char line[20];
    win_text(4, 1, "TROPHY CASE");

    static const char *const tiers[4] = {"D3", "D2", "D1", "PR"};
    for (uint8_t k = 0; k < 2; k++) {
        win_text(2, 3 + k * 3, k == 0 ? "FUTSAL 2V2:" : "FUTNET 1V1:");
        uint8_t at = 0;
        for (uint8_t d = 0; d < 4; d++) {
            at = put_s(line, at, tiers[d]);
            at = put_s(line, at, (leagues[k].trophies & (1 << d)) ? "* " : "- ");
        }
        win_text(2, 4 + k * 3, line);
    }

    uint8_t at = put_s(line, 0, "PLAYER LV ");
    put_u8(line, at, player_level());
    win_text(2, 10, line);

    static const char *const sn[4] = {"PWR ", "CTL ", "AIM ", "RFX "};
    for (uint8_t s = 0; s < 4; s++) {
        at = put_s(line, 0, sn[s]);
        put_u8(line, at, stat_lv[s]);
        win_text((s & 1) ? 11 : 2, 12 + (s >> 1), line);
    }
    win_text(2, 15, "A/B: BACK");
    move_win(7, 0);
    SHOW_WIN;
}

// --- Start Menu (WUI_MENU) & Room Travel Sub-Menu (WUI_TRAVEL) ---
#define MENU_ITEMS 5
static void render_menu(void) {
    draw_win_box(0, 0, 20, 8);
    static const char *const items[MENU_ITEMS] = {
        "TRAVEL", "LEAGUE TABLE", "TROPHY CASE", "SAVE GAME", "TITLE MENU",
    };
    win_text(2, 1, "CLUB MENU");
    for (uint8_t i = 0; i < MENU_ITEMS; i++) {
        win_text(2, 2 + i, i == menu_sel ? ">" : " ");
        win_text(4, 2 + i, items[i]);
    }
    move_win(7, 80);
    gfx_sprite_split(80);
    SHOW_WIN;
}

static void render_travel(void) {
    draw_win_box(0, 0, 20, 7);
    win_text(2, 1, "TRAVEL TO:");
    for (uint8_t r = 0; r < ROOM_COUNT; r++) {
        win_text(2, 2 + r, r == world_travel_sel ? ">" : " ");
        win_text(4, 2 + r, room_names[r]);
    }
    move_win(7, 88);
    gfx_sprite_split(88);
    SHOW_WIN;
}

// --- Per-Room Collision Maps (20x18 tiles) ---
static uint8_t tile_solid(uint8_t tx, uint8_t ty) {
    if (tx == 0 || tx >= 19 || ty <= 2 || ty >= 17) return 1;

    if (world_room == ROOM_CLUBHOUSE) {
        if ((tx == 1 || tx == 18) && (ty == 3 || ty == 15)) return 1;
        if (tx >= 2 && tx <= 6 && (ty == 5 || ty == 6)) return 1;
        if (tx >= 15 && tx <= 17 && ty == 5) return 1;
    } else if (world_room == ROOM_LOCKER) {
        if ((tx == 1 || tx == 18) && ty >= 5 && ty <= 12) return 1;
        if (ty == 8 && ((tx >= 5 && tx <= 8) || (tx >= 11 && tx <= 14))) return 1;
        if (ty == 12 && tx >= 5 && tx <= 14) return 1;
    } else if (world_room == ROOM_GYM) {
        if (tx >= 2 && tx <= 3 && ty >= 3 && ty <= 4) return 1;    // Ball Machine
        if (tx >= 14 && tx <= 17 && ty >= 13 && ty <= 14) return 1; // Wall Rally board
        if ((tx == 15 && (ty == 6 || ty == 10)) || (tx == 17 && ty == 8)) return 1; // Slalom cones
    } else if (world_room == ROOM_TUNNEL) {
        if (tx <= 3 || tx >= 16) return 1;
    }

    for (uint8_t i = 0; i < room_npc_count; i++) {
        uint8_t nx = room_npcs[i].x >> 3, ny = room_npcs[i].y >> 3;
        if (tx >= nx && tx <= nx + 1 && ty >= ny && ty <= ny + 1) return 1;
    }
    return 0;
}

static uint8_t can_stand(uint8_t px, uint8_t py) {
    uint8_t x0 = (px + 2) >> 3;
    uint8_t x1 = (px + 13) >> 3;
    uint8_t y0 = (py + 8) >> 3;
    uint8_t y1 = (py + 15) >> 3;
    return !tile_solid(x0, y0) && !tile_solid(x1, y0) && !tile_solid(x0, y1) && !tile_solid(x1, y1);
}

// --- Sprite Drawing ---
static void draw_actor(uint8_t oam, uint8_t ch, uint8_t dir, uint8_t phase, uint8_t x, uint8_t y) {
    uint8_t tile = ch * 48 + dir * 12 + (phase << 2);
    uint8_t prop = ch | S_BANK;
    set_sprite_tile(oam, tile);
    set_sprite_prop(oam, prop);
    move_sprite(oam, x + 8, y + 16);
    set_sprite_tile(oam + 1, tile + 2);
    set_sprite_prop(oam + 1, prop);
    move_sprite(oam + 1, x + 16, y + 16);
}

static void draw_actors(void) {
    if (world_ui == WUI_TABLE || world_ui == WUI_TROPHIES) {
        for (uint8_t s = 0; s < 8; s++) move_sprite(s, 0, 0);
        return;
    }
    static const uint8_t cyc[4] = {0, 1, 0, 2};
    uint8_t phase = walk_t ? cyc[(walk_t >> 3) & 3] : 0;
    draw_actor(0, CHAR_SPIKY, world_dir, phase, world_px, world_py);
    for (uint8_t i = 0; i < MAX_NPCS; i++) {
        if (i < room_npc_count) {
            draw_actor(2 + (i << 1), room_npcs[i].ch, room_npcs[i].dir, 0, room_npcs[i].x, room_npcs[i].y);
        } else {
            move_sprite(2 + (i << 1), 0, 0);
            move_sprite(3 + (i << 1), 0, 0);
        }
    }
}

static uint8_t opp_dir(uint8_t d) {
    return d == DIR_LEFT ? DIR_RIGHT : d == DIR_RIGHT ? DIR_LEFT : d == DIR_UP ? DIR_DOWN : DIR_UP;
}

// --- Per-Room Interactions ---
static void interact_clubhouse(uint8_t tx, uint8_t ty) {
    if (tx >= 2 && tx <= 6 && ty >= 3 && ty <= 6) {
        sfx_play(SFX_TOUCH);
        open_choice(CHAR_CAP, "COACH CAP", "PICK LEAGUE:", "FUTSAL 2V2", "FUTNET 1V1", ACT_MATCH_PICK);
        return;
    }
    if (tx >= 14 && tx <= 17 && ty >= 6 && ty <= 9) {
        room_npcs[1].dir = opp_dir(world_dir);
        sfx_play(SFX_TOUCH);
        char l0[20], divn[16];
        league_div_name(leagues[LEAGUE_FUTSAL].division, divn);
        put_s(l0, 0, divn);
        open_dialog(CHAR_CROP, "SCOUT CROP", l0, "TRAIN TO WIN!", "TOP SPOT=UP!", ACT_NONE);
        return;
    }
    if (tx >= 2 && tx <= 3 && ty <= 3) {
        warp_room(ROOM_LOCKER, 72, 112, DIR_UP);
        return;
    }
    if (tx >= 6 && tx <= 9 && ty <= 3) {
        sfx_play(SFX_TOUCH);
        world_ui = WUI_TABLE;
        render_table();
        return;
    }
    if (tx >= 11 && tx <= 14 && ty <= 3) {
        warp_room(ROOM_TUNNEL, 72, 112, DIR_UP);
        return;
    }
    if (tx >= 16 && tx <= 18 && ty <= 3) {
        sfx_play(SFX_TOUCH);
        world_ui = WUI_TROPHIES;
        render_trophies();
        return;
    }
    if (tx >= 3 && tx <= 4 && ty >= 15) {
        warp_room(ROOM_GYM, 72, 112, DIR_UP);
        return;
    }
    if (tx >= 15 && tx <= 16 && ty >= 15) {
        sfx_play(SFX_TOUCH);
        open_choice(PORTRAIT_NONE, "CLUB EXIT", "GO TO TITLE?", "YES", "NO", ACT_EXIT_TITLE);
    }
}

static void interact_locker(uint8_t tx, uint8_t ty) {
    // Teammate Cap at (48, 40) -> tiles 6..7, rows 5..6
    if (tx >= 5 && tx <= 8 && ty >= 4 && ty <= 7) {
        room_npcs[0].dir = opp_dir(world_dir);
        sfx_play(SFX_TOUCH);
        char l0[20], divn[16];
        league_div_name(leagues[LEAGUE_FUTSAL].division, divn);
        put_s(l0, 0, divn);
        open_dialog(CHAR_CAP, "PARTNER CAP", "READY TO PLAY!", l0, "WE GOT THIS!", ACT_NONE);
        return;
    }
    // North Tactics Whiteboard (cols 8..11, rows 1..3)
    if (tx >= 8 && tx <= 11 && ty <= 3) {
        sfx_play(SFX_TOUCH);
        world_ui = WUI_TROPHIES;
        render_trophies();
        return;
    }
    // Lockers or benches -> Rest & Save!
    if (ty <= 3 || tx <= 2 || tx >= 17 || (ty == 12 && tx >= 5 && tx <= 14)) {
        sfx_play(SFX_TOUCH);
        progress_save();
        open_dialog(CHAR_SPIKY, "LOCKER ROOM", "RESTED &", "SAVED CAREER", "TO CARTRIDGE!", ACT_NONE);
        return;
    }
    if (tx >= 9 && tx <= 10 && ty >= 15) {
        warp_room(ROOM_CLUBHOUSE, 20, 32, DIR_DOWN);
    }
}

static void interact_gym(uint8_t tx, uint8_t ty) {
    // Coach Bandana at (24, 96) -> tiles 3..4, rows 12..13
    if (tx >= 2 && tx <= 5 && ty >= 11 && ty <= 14) {
        room_npcs[0].dir = opp_dir(world_dir);
        sfx_play(SFX_TOUCH);
        open_dialog(CHAR_BANDANA, "COACH BANDANA", "PICK A DRILL", "STATION TO", "LEVEL STATS!", ACT_NONE);
        return;
    }
    // 6 Interactive Mini-Game Drill Stations!
    if (tx >= 1 && tx <= 4 && ty >= 2 && ty <= 5) {
        sfx_play(SFX_TOUCH);
        dlg_param = MG_MACHINE;
        open_choice(CHAR_BANDANA, "BALL MACHINE", "TRAINS RFX+CTL", "PLAY DRILL", "NOT NOW", ACT_START_MG);
        return;
    }
    if (tx >= 6 && tx <= 9 && ty <= 3) {
        sfx_play(SFX_TOUCH);
        dlg_param = MG_WALL;
        open_choice(CHAR_BANDANA, "TARGET WALL", "TRAINS AIM+PWR", "PLAY DRILL", "NOT NOW", ACT_START_MG);
        return;
    }
    if (tx >= 7 && tx <= 12 && ty >= 7 && ty <= 11) {
        sfx_play(SFX_TOUCH);
        dlg_param = MG_JUGGLE;
        open_choice(CHAR_BANDANA, "KEEPY-UPPY", "TRAINS CTL+RFX", "PLAY DRILL", "NOT NOW", ACT_START_MG);
        return;
    }
    if (tx >= 14 && tx <= 17 && ty <= 3) {
        sfx_play(SFX_TOUCH);
        dlg_param = MG_SHOOTOUT;
        open_choice(CHAR_BANDANA, "SHOOTOUT", "TRAINS PWR+AIM", "PLAY DRILL", "NOT NOW", ACT_START_MG);
        return;
    }
    if (tx >= 14 && tx <= 18 && ty >= 5 && ty <= 11) {
        sfx_play(SFX_TOUCH);
        dlg_param = MG_SLALOM;
        open_choice(CHAR_BANDANA, "CONE SLALOM", "TRAINS RFX+CTL", "PLAY DRILL", "NOT NOW", ACT_START_MG);
        return;
    }
    if (tx >= 13 && tx <= 18 && ty >= 12 && ty <= 15) {
        sfx_play(SFX_TOUCH);
        dlg_param = MG_RALLY;
        open_choice(CHAR_BANDANA, "WALL RALLY", "TRAINS RFX+PWR", "PLAY DRILL", "NOT NOW", ACT_START_MG);
        return;
    }
    if (tx >= 9 && tx <= 10 && ty >= 15) {
        warp_room(ROOM_CLUBHOUSE, 24, 112, DIR_UP);
    }
}

static void interact_tunnel(uint8_t tx, uint8_t ty) {
    // Rival Captain at (72, 48) -> tiles 9..10, rows 6..7
    if (tx >= 8 && tx <= 11 && ty >= 5 && ty <= 8) {
        room_npcs[0].dir = opp_dir(world_dir);
        sfx_play(SFX_TOUCH);
        char prompt[20], opp[16];
        league_club_name(leagues[LEAGUE_FUTSAL].division, leagues[LEAGUE_FUTSAL].matchday + 1, opp);
        uint8_t at = put_s(prompt, 0, "VS ");
        put_s(prompt, at, opp);
        open_choice(room_npcs[0].ch, "RIVAL CAPT.", prompt, "FUTSAL 2V2", "FUTNET 1V1", ACT_MATCH_PICK);
        return;
    }
    // Glowing north pitch exit (cols 7..12, rows 1..3)
    if (tx >= 7 && tx <= 12 && ty <= 3) {
        sfx_play(SFX_TOUCH);
        open_choice(CHAR_CAP, "STADIUM PITCH", "KICK OFF:", "FUTSAL 2V2", "FUTNET 1V1", ACT_MATCH_PICK);
        return;
    }
    if (tx >= 9 && tx <= 10 && ty >= 15) {
        warp_room(ROOM_CLUBHOUSE, 96, 32, DIR_DOWN);
    }
}

static void interact(void) {
    uint8_t cx = world_px + 8;
    uint8_t cy = world_py + 10;
    if (world_dir == DIR_UP) cy -= 12;
    else if (world_dir == DIR_DOWN) cy += 12;
    else if (world_dir == DIR_LEFT) cx -= 12;
    else cx += 12;
    uint8_t tx = cx >> 3;
    uint8_t ty = cy >> 3;

    if (world_room == ROOM_CLUBHOUSE) interact_clubhouse(tx, ty);
    else if (world_room == ROOM_LOCKER) interact_locker(tx, ty);
    else if (world_room == ROOM_GYM) interact_gym(tx, ty);
    else if (world_room == ROOM_TUNNEL) interact_tunnel(tx, ty);
}

static void show_post_match_event(void) {
    uint8_t ev = league_last_event;
    league_last_event = LE_NONE;
    char l0[20], divn[16];
    league_div_name(leagues[league_kind].division, divn);
    if (ev == LE_PROMOTED) {
        put_s(l0, 0, divn);
        open_dialog(CHAR_CAP, "PROMOTED!", "1ST PLACE!", "WELCOME TO", l0, ACT_OPEN_TABLE);
    } else if (ev == LE_CHAMPION) {
        open_dialog(CHAR_CAP, "CHAMPIONS!", "PREMIER CUP", "IS OURS!", "UNREAL RUN!", ACT_OPEN_TABLE);
    } else if (ev == LE_SEASON_END) {
        uint8_t at = put_s(l0, 0, "RANK #");
        put_u8(l0, at, league_last_rank);
        open_dialog(CHAR_CAP, "SEASON END", l0, "NEW SEASON", "STARTS NOW!", ACT_OPEN_TABLE);
    } else if (ev == LE_WIN) {
        open_dialog(CHAR_CAP, "NICE WIN!", "+3 LEAGUE PTS", "XP EARNED!", "KEEP IT UP!", ACT_OPEN_TABLE);
    } else if (ev == LE_LOSS) {
        open_dialog(CHAR_CAP, "TOUGH LOSS", "KEEP TRAINING", "XP EARNED!", "NEXT MATCH!", ACT_OPEN_TABLE);
    }
}

static void load_room_bg(const uint8_t *tiles, uint8_t n, const uint8_t *map, const uint8_t *attr, uint8_t bank) {
    uint8_t buf[20 * 18];
    banked_bkg_data(SCENE_TILES, n, tiles, bank);
    banked_memcpy(buf, map, sizeof(buf), bank);
    set_bkg_tiles(0, 0, 20, 18, buf);
    banked_memcpy(buf, attr, sizeof(buf), bank);
    VBK_REG = 1;
    set_bkg_tiles(0, 0, 20, 18, buf);
    VBK_REG = 0;
}

static void set_npc(uint8_t i, uint8_t ch, uint8_t x, uint8_t y, uint8_t dir) {
    room_npcs[i].ch = ch;
    room_npcs[i].x = x;
    room_npcs[i].y = y;
    room_npcs[i].dir = dir;
}

void world_enter(void) BANKED {
    progress_load();
    world_return_training = 0;
    world_return_mg = 0;
    if (world_room >= ROOM_COUNT) world_room = ROOM_CLUBHOUSE;

    for (uint8_t p = 0; p < 7; p++) memcpy(&pal_base_bg[p << 2], room_bg_pals[p], 8);
    memcpy(&pal_base_bg[PAL_PORTRAIT << 2], portrait_pals[0], 8);
    for (uint8_t p = 0; p < 4; p++) memcpy(&pal_base_obj[p << 2], campus_obj_pals[p], 8);

    if (world_room == ROOM_CLUBHOUSE) {
        load_room_bg(world_clubhouse_bg_tiles, WORLD_CLUBHOUSE_BG_TILE_COUNT,
                     world_clubhouse_bg_map, world_clubhouse_bg_attr, BANK(world_clubhouse_bg));
        room_npc_count = 2;
        set_npc(0, CHAR_CAP,  32, 24, DIR_DOWN);
        set_npc(1, CHAR_CROP, 120, 56, DIR_LEFT);
    } else if (world_room == ROOM_LOCKER) {
        load_room_bg(world_locker_bg_tiles, WORLD_LOCKER_BG_TILE_COUNT,
                     world_locker_bg_map, world_locker_bg_attr, BANK(world_locker_bg));
        memcpy(&pal_base_bg[0], locker_floor_pal, 8);
        room_npc_count = 1;
        set_npc(0, CHAR_CAP, 48, 40, DIR_DOWN);
    } else if (world_room == ROOM_GYM) {
        load_room_bg(world_gym_bg_tiles, WORLD_GYM_BG_TILE_COUNT,
                     world_gym_bg_map, world_gym_bg_attr, BANK(world_gym_bg));
        room_npc_count = 1;
        set_npc(0, CHAR_BANDANA, 24, 96, DIR_RIGHT);
    } else {
        load_room_bg(world_tunnel_bg_tiles, WORLD_TUNNEL_BG_TILE_COUNT,
                     world_tunnel_bg_map, world_tunnel_bg_attr, BANK(world_tunnel_bg));
        memcpy(&pal_base_bg[0], tunnel_floor_pal, 8);
        room_npc_count = 1;
        uint8_t rival_ch = (leagues[LEAGUE_FUTSAL].matchday & 1) ? CHAR_BANDANA : CHAR_CROP;
        set_npc(0, rival_ch, 72, 48, DIR_DOWN);
    }

    banked_sprite_data_vbk1(0, CAMPUS_SPRITES_TILE_COUNT, campus_sprites_tiles, BANK(campus_sprites));

    scroll_x = 0;
    scroll_y = 0;
    walk_t = 0;
    portrait_loaded = 0xFF;
    world_ui = WUI_WALK;
    world_speaker = PORTRAIT_NONE;
    world_choice = 0;
    world_travel_sel = world_room;
    menu_sel = 0;
    if (world_px < 16 || world_px > 136 || world_py < 24 || world_py > 120) {
        world_px = travel_spawn[world_room][0];
        world_py = travel_spawn[world_room][1];
    }
    HIDE_WIN;
    gfx_sprite_split(0);

    if (league_last_event != LE_NONE) {
        world_table_kind = league_kind;
        show_post_match_event();
    }
    draw_actors();
}

void world_update(void) BANKED {
    if (world_ui == WUI_DIALOG) {
        if (dlg_has_choice && (joy_pressed & (J_UP | J_DOWN))) {
            world_choice ^= 1;
            sfx_play(SFX_TOUCH);
            render_dialog();
            return;
        }
        if (joy_pressed & J_B) {
            sfx_play(SFX_TOUCH);
            close_win();
            return;
        }
        if (joy_pressed & (J_A | J_START)) {
            sfx_play(SFX_TOUCH);
            uint8_t act = dlg_act;
            uint8_t ch = world_choice;
            close_win();
            if (act == ACT_MATCH_PICK) {
                progress_save();
                league_launch(ch == 0 ? LEAGUE_FUTSAL : LEAGUE_FUTNET);
            } else if (act == ACT_EXIT_TITLE) {
                if (ch == 0) {
                    progress_save();
                    state_change(STATE_TITLE);
                }
            } else if (act == ACT_OPEN_TABLE) {
                world_ui = WUI_TABLE;
                render_table();
            } else if (act == ACT_START_MG) {
                if (ch == 0) launch_gym_mg(dlg_param);
            }
            return;
        }
        draw_actors();
        return;
    }

    if (world_ui == WUI_TABLE) {
        if (joy_pressed & (J_LEFT | J_RIGHT)) {
            world_table_kind ^= 1;
            sfx_play(SFX_TOUCH);
            render_table();
        } else if (joy_pressed & J_A) {
            sfx_play(SFX_START);
            progress_save();
            league_launch(world_table_kind);
        } else if (joy_pressed & (J_B | J_START)) {
            sfx_play(SFX_TOUCH);
            close_win();
        }
        draw_actors();
        return;
    }

    if (world_ui == WUI_TROPHIES) {
        if (joy_pressed & (J_A | J_B | J_START)) {
            sfx_play(SFX_TOUCH);
            close_win();
        }
        draw_actors();
        return;
    }

    if (world_ui == WUI_TRAVEL) {
        if (joy_pressed & J_UP) {
            world_travel_sel = world_travel_sel ? world_travel_sel - 1 : ROOM_COUNT - 1;
            sfx_play(SFX_TOUCH);
            render_travel();
        } else if (joy_pressed & J_DOWN) {
            world_travel_sel = world_travel_sel + 1 < ROOM_COUNT ? world_travel_sel + 1 : 0;
            sfx_play(SFX_TOUCH);
            render_travel();
        } else if (joy_pressed & (J_B | J_START)) {
            sfx_play(SFX_TOUCH);
            world_ui = WUI_MENU;
            render_menu();
        } else if (joy_pressed & J_A) {
            uint8_t dest = world_travel_sel;
            close_win();
            if (dest != world_room) {
                warp_room(dest, travel_spawn[dest][0], travel_spawn[dest][1], travel_spawn[dest][2]);
            }
        }
        draw_actors();
        return;
    }

    if (world_ui == WUI_MENU) {
        if (joy_pressed & J_UP) {
            menu_sel = menu_sel ? menu_sel - 1 : MENU_ITEMS - 1;
            sfx_play(SFX_TOUCH);
            render_menu();
        } else if (joy_pressed & J_DOWN) {
            menu_sel = menu_sel + 1 < MENU_ITEMS ? menu_sel + 1 : 0;
            sfx_play(SFX_TOUCH);
            render_menu();
        } else if (joy_pressed & (J_B | J_START)) {
            sfx_play(SFX_TOUCH);
            close_win();
        } else if (joy_pressed & J_A) {
            sfx_play(SFX_TOUCH);
            close_win();
            if (menu_sel == 0) {
                world_travel_sel = world_room;
                world_ui = WUI_TRAVEL;
                render_travel();
            } else if (menu_sel == 1) {
                world_ui = WUI_TABLE;
                render_table();
            } else if (menu_sel == 2) {
                world_ui = WUI_TROPHIES;
                render_trophies();
            } else if (menu_sel == 3) {
                progress_save();
                open_dialog(CHAR_SPIKY, "SAVED!", "CAREER DATA", "SAVED TO", "CARTRIDGE!", ACT_NONE);
            } else {
                progress_save();
                state_change(STATE_TITLE);
            }
        }
        draw_actors();
        return;
    }

    // --- WUI_WALK: 4-way movement, room doors & interaction ---
    if (joy_pressed & J_START) {
        sfx_play(SFX_TOUCH);
        world_ui = WUI_MENU;
        render_menu();
        draw_actors();
        return;
    }
    if (joy_pressed & J_A) {
        interact();
        draw_actors();
        return;
    }

    int8_t dx = 0, dy = 0;
    if (joy & J_UP) { dy = -1; world_dir = DIR_UP; }
    else if (joy & J_DOWN) { dy = 1; world_dir = DIR_DOWN; }
    else if (joy & J_LEFT) { dx = -1; world_dir = DIR_LEFT; }
    else if (joy & J_RIGHT) { dx = 1; world_dir = DIR_RIGHT; }

    if (dx || dy) {
        walk_t++;
        uint8_t nx = (uint8_t)(world_px + dx);
        uint8_t ny = (uint8_t)(world_py + dy);
        if (can_stand(nx, ny)) {
            world_px = nx;
            world_py = ny;
        }
        // Walk-on door warps between interiors!
        uint8_t ftx = (world_px + 8) >> 3;
        uint8_t fty = (world_py + 14) >> 3;
        if (world_room == ROOM_CLUBHOUSE) {
            if (fty == 16 && ftx >= 3 && ftx <= 4 && (joy & J_DOWN)) {
                warp_room(ROOM_GYM, 72, 112, DIR_UP);
                return;
            }
        } else if (fty == 16 && ftx >= 9 && ftx <= 10 && (joy & J_DOWN)) {
            if (world_room == ROOM_LOCKER) warp_room(ROOM_CLUBHOUSE, 20, 32, DIR_DOWN);
            else if (world_room == ROOM_GYM) warp_room(ROOM_CLUBHOUSE, 24, 112, DIR_UP);
            else if (world_room == ROOM_TUNNEL) warp_room(ROOM_CLUBHOUSE, 96, 32, DIR_DOWN);
            return;
        }
    } else {
        walk_t = 0;
    }

    draw_actors();
}
