#pragma bank 255
// The power slam's moment (play_slam.h).
#include <gb/gb.h>
#include <gb/cgb.h>
#include "gfx.h"
#include "game.h"
#include "sfx.h"
#include "state.h"
#include "play_hud.h"
#include "play_slam.h"
#include "play_mini.h"

extern uint16_t pal_bg[PAL_COUNT * 4];  // gfx.c: on screen (uploaded in vblank with pal_dirty)
extern volatile uint8_t pal_dirty;

uint8_t slam_freeze, slam_shake, slam_side, slam_count;
static uint16_t outline;  // the slammer's outline as it was

// The court in a dark cool grey: each colour's brightness (g counted twice), halved,
// a little blue added. Shifts only. Not the UI's palette: the board and the banner
// keep theirs.
static void court_grey(void) {
    for (uint8_t k = 0; k < PAL_COUNT * 4; k++) {
        if ((k >> 2) == BG_PAL_UI) continue;
        uint16_t c = pal_base_bg[k];
        uint8_t r = c & 31, g = (c >> 5) & 31, b = (c >> 10) & 31;
        uint8_t l = (uint8_t)(r + (g << 1) + b) >> 2;
        uint8_t h = l >> 1;
        pal_bg[k] = RGB(h, h + (l >> 3), h + (l >> 2) + 2);
    }
    pal_dirty = 1;
}
static void court_colour(void) {
    for (uint8_t k = 0; k < PAL_COUNT * 4; k++) pal_bg[k] = pal_base_bg[k];
    pal_dirty = 1;
}

void slam_start(uint8_t i) BANKED {
    slam_side = i;
    slam_freeze = SLAM_FREEZE;
    slam_shake = 0;
    slam_count++;
    outline = pal_base_obj[((i == SIDE_YOU ? SPR_PAL_YOU : SPR_PAL_CPU) << 2) + 3];
    court_grey();
    sfx_play(SFX_READY);
}

static const uint16_t flash[2] = {RGB8(255, 255, 255), RGB8(255, 200, 40)};
void slam_tick(void) BANKED {
    uint8_t pal = slam_side == SIDE_YOU ? SPR_PAL_YOU : SPR_PAL_CPU;
    // The banner, a frame on (the strike's frame is busy enough).
    if (slam_freeze == SLAM_FREEZE && !play_mode) {
        move_win(7, (SCREEN_TH - 1) << 3);
        fill_win_rect(0, 0, SCREEN_TW, 1, 0);
        if (slam_side == SIDE_YOU) win_text(4, 0, "POWER SLAM!");
        else win_text(2, 0, "CPU POWER SLAM!");
        SHOW_WIN;
        hud_mode = HUD_BANNER;
    }
    if ((slam_freeze & 3) == 0) gfx_obj_color(pal, 3, flash[(slam_freeze >> 2) & 1]);
    if (--slam_freeze) return;
    // Let go: the colour back, the outline as it was (yours: the glow sets it again), the shake.
    court_colour();
    gfx_obj_color(pal, 3, outline);
    if (slam_side == SIDE_YOU) glow_level = 0xFF;
    slam_shake = SLAM_SHAKE;
    sfx_play(SFX_POWER);
}

void slam_after_draw(void) BANKED {
    if (!slam_shake) return;
    if (--slam_shake & 2) scroll_y += 2;  // the court jolts under the players
    if (!slam_shake) hud_draw();          // the banner off
}

void slam_load(void) BANKED {
    slam_freeze = slam_shake = slam_count = 0;
}
