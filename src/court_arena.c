#pragma bank 255
// The Futnet arena (court_arena.h). Cold: loaded as a match starts; the scoreboard
// redrawn when a point's won.
#include <gb/gb.h>
#include <string.h>
#include "gfx.h"
#include "game.h"
#include "court_arena.h"
#include "frame.h"
#include "font.h"

uint8_t arena_on;
static uint8_t score_tiles[64];  // the four digit cells as drawn (a copy waits on them till the vblank)
uint8_t arena_shown[2];          // the score drawn (0xFF: none yet)

void arena_load(void) BANKED {
    VBK_REG = 1;
    banked_bkg_data(0, ARENA_B1_COUNT, arena_tiles_b1, BANK(arena));
    VBK_REG = 0;
    banked_bkg_data(ARENA_B0_FIRST, 5, arena_tiles_b0, BANK(arena));  // the scoreboard's digits, the card
    const uint8_t *t = arena_tiles_b0 + 5 * 16;
    uint8_t segs[ARENA_B0_SEGS * 2];
    banked_memcpy(segs, arena_b0_segs, sizeof(segs), BANK(arena));
    for (uint8_t k = 0; k < ARENA_B0_SEGS * 2; k += 2) {
        banked_bkg_data(segs[k], segs[k + 1], t, BANK(arena));
        t += (uint16_t)segs[k + 1] << 4;
    }
    uint8_t row[32];
    for (uint8_t y = 0; y < 32; y++) {
        banked_memcpy(row, arena_map + ((uint16_t)y << 5), 32, BANK(arena));
        set_bkg_tiles(0, y, 32, 1, row);
        banked_memcpy(row, arena_attr + ((uint16_t)y << 5), 32, BANK(arena));
        VBK_REG = 1;
        set_bkg_tiles(0, y, 32, 1, row);
        VBK_REG = 0;
    }
    banked_memcpy(pal_base_bg, arena_palettes, sizeof(arena_palettes), BANK(arena));
    // The font's background redrawn in colour 1 (the UI palette's navy here, tools/arena.mjs)
    // and the window's cells over the sprites (the priority bit: colours 1-3 over them):
    // the score box shows over a player under it. Not the faces' card (its first two
    // columns' four rows): the faces are sprites on it.
    for (uint8_t k = 0; k < FONT_TILE_COUNT; k++) {
        uint8_t g[16];
        banked_memcpy(g, font_tiles + ((uint16_t)k << 4), 16, BANK(font));
        for (uint8_t r = 0; r < 16; r += 2) g[r] |= ~(g[r] | g[r + 1]);
        set_bkg_data(FONT_TILES + k, 1, g);
    }
    VBK_REG = 1;
    fill_win_rect(0, 0, 32, 32, BG_PAL_UI | 0x80);
    fill_win_rect(0, 0, 2, 4, BG_PAL_UI);
    VBK_REG = 0;
    arena_shown[0] = arena_shown[1] = 0xFF;
    cam_max = ARENA_CAM_MAX;
    cam_dx = 0;
    scroll_x = ARENA_SCX;  // the courts' middle on the screen's, panning from there (play_draw; gfx_clear puts it back)
}

void arena_leave(void) BANKED {
    arena_on = 0;
    cam_dx = 0;
    banked_bkg_data(FRAME_TILES, FRAME_TILE_COUNT, frame_tiles, BANK(frame));
    banked_bkg_data(FONT_TILES, FONT_TILE_COUNT, font_tiles, BANK(font));
    VBK_REG = 1;
    fill_win_rect(0, 0, 32, 32, BG_PAL_UI);  // (gfx_init's: the UI's palette, nothing over the sprites)
    VBK_REG = 0;
}

// A digit's five rows (3 px, at the top of the byte) into cell c's tile at its x, in
// colour 2 (the second plane).
static void stamp(uint8_t c, uint8_t d, const uint8_t *digits, const uint8_t *gx) {
    uint8_t *t = score_tiles + (c << 4) + (ARENA_SCORE_GY << 1);
    const uint8_t *g = digits + d * 5;
    uint8_t sh = gx[c];
    for (uint8_t r = 0; r < 5; r++, t += 2) {
        uint8_t m = g[r] >> sh;
        t[0] &= ~m;
        t[1] |= m;
    }
}

void arena_score(uint8_t you, uint8_t cpu) BANKED {
    if (you == arena_shown[0] && cpu == arena_shown[1]) return;
    arena_shown[0] = you;
    arena_shown[1] = cpu;
    uint8_t digits[50], gx[4];
    banked_memcpy(score_tiles, arena_score_bases, 64, BANK(arena));
    banked_memcpy(digits, arena_digits, 50, BANK(arena));
    banked_memcpy(gx, arena_score_gx, 4, BANK(arena));
    // Tens only from 10 (a set goes to 15 at most).
    uint8_t n = you;
    if (n >= 10) stamp(0, 1, digits, gx), n -= 10;
    stamp(1, n, digits, gx);
    n = cpu;
    if (n >= 10) stamp(2, 1, digits, gx), n -= 10;
    stamp(3, n, digits, gx);
    gfx_vram_copy((uint8_t *)(0x9000 + ((uint16_t)ARENA_SCORE_TILE << 4)), score_tiles, 64, 0);
}
