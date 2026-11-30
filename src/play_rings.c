#pragma bank 255
// Rings over the net (play_rings.h). Playtest 2026-11-29: "the game could suggest
// zones to target returns ... rings you need to kick the ball through. Each ring is
// what powers you up ... If you get 4 rings, you get a slam ball. This might help
// progress long rallys."
#include <gb/gb.h>
#include <gb/cgb.h>
#include <rand.h>
#include "gfx.h"
#include "game.h"
#include "sfx.h"
#include "proj.h"
#include "play_rings.h"
#include "play_hud.h"

uint8_t hoop_on[2], hoop_x[2], hoop_z[2];
uint8_t hoop_hits[2];
uint8_t hoop_flash;
uint8_t hoop_shown;
uint8_t hoop_cpu_aim;  // the CPU goes for its ring this time (by difficulty: 1, 2, 3 in 4)
static uint8_t hoop_sx;    // yours on screen: x (hardware), and its map row (hardware y + cam_y)
static int16_t hoop_wy;

// The hoop: a 12 px ring on a 2 px post standing on the net's tape (playtest
// 2026-11-30: "supposed to be floating over the net not on the ground": a ring alone,
// a way over the tape, read as a mark on the far court). 16x16, its left half (the
// right, it flipped), in the sprite tiles free between the score box's faces and the
// gauges.
#define S_HOOP 138
#define OAM_RING 38      // NICE!'s last two (hidden while it shows)
static const uint8_t hoop_tiles[32] = {
    // .....### / ...##### / ..###... / ..## x6 / ..###... / ...##### / .....### /
    // .......# x3 (the post) / ......## (its foot, on the tape)
    0x07, 0x07, 0x1f, 0x1f, 0x38, 0x38, 0x30, 0x30, 0x30, 0x30, 0x30, 0x30, 0x30, 0x30, 0x30, 0x30,
    0x30, 0x30, 0x38, 0x38, 0x1f, 0x1f, 0x07, 0x07, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01, 0x03, 0x03,
};

static int16_t proj_x(int16_t fx, int16_t fy) {
    return CENTER_X + (((fx - CENTER_X) * (int16_t)proj_s[(uint8_t)(fy + PROJ_OFS)]) >> 7);
}
// Side i's ring, for its next shot: due (hoop_on 2) as the other side's shot comes
// over, placed once the match's trace says where i will meet it (meet_x: a frame or two
// on; no sum here): off to one side of there, the side away from the other player,
// 12-27 px, so an aimed return goes through it (a strike angles only so far). On its
// post on the tape: a drive's height.
extern uint8_t meet_flight[2], ball_flight;
static void ring_new(uint8_t i) {
    hoop_on[i] = 2;
}
static void ring_place(uint8_t i) {
    uint8_t r = (uint8_t)rand();
    int16_t at = meet_x[i], off = 12 + (r & 15);
    at += PX(pl_x[i ^ 1]) < at ? off : -off;
    hoop_x[i] = at < COURT_X0 + 12 ? COURT_X0 + 12 : at > COURT_X1 - 12 ? COURT_X1 - 12 : at;
    hoop_z[i] = RING_Z;
    hoop_on[i] = 1;
    if (i == SIDE_CPU) hoop_cpu_aim = ((r >> 3) & 3) <= fn_pace;
    if (i == SIDE_YOU) {  // where it's drawn, worked out once (a frame's drawing is busy)
        hoop_sx = (uint8_t)proj_x(hoop_x[i], HALFWAY);
        // Its foot on the tape (map row proj_y - 8, tools/tile-art.mjs): the sprite's
        // last row there (hardware y: its top + 16).
        hoop_wy = (int16_t)proj_y[(uint8_t)(HALFWAY + PROJ_OFS)] - 7;
    }
}

void ring_cross(int16_t x) BANKED {
    uint8_t s = last_touch;
    if (ball_serve) hoop_on[s] = 0;  // the serve: none (a rally's returns have them)
    if (hoop_on[s] == 1) {
        int16_t dx = PX(x) - hoop_x[s], dz = PX(ball_z) - hoop_z[s];
        if (dx >= -RING_R && dx <= RING_R && dz >= -RING_RZ && dz <= RING_RZ) {
            uint8_t p = pl_power[s] + RING_FILL;
            pl_power[s] = p > POWER_MAX ? POWER_MAX : p;
            hoop_hits[s]++;
            if (s == SIDE_YOU) hoop_flash = 20;
            sfx_play(SFX_TOUCH);
        }
    }
    hoop_on[s] = 0;  // one try a shot
    if (s == SIDE_CPU) hoop_cpu_aim = 0;
    ring_new(s ^ 1);
}

static void place(uint8_t n, int16_t x, int16_t y) {
    if (y < 0 || y > 160 || x < 0 || x > 168) move_sprite(n, 0, 0);
    else move_sprite(n, (uint8_t)x, (uint8_t)y);
}
void ring_load(void) BANKED {
    set_sprite_data(S_HOOP, 2, hoop_tiles);
    hoop_on[0] = hoop_on[1] = hoop_hits[0] = hoop_hits[1] = hoop_flash = hoop_shown = hoop_cpu_aim = 0;
}
// A frame (play_draw.c, while either's due or up, or yours flashing or shown): the due
// ones placed, once their trace is in; yours drawn.
void ring_draw(void) BANKED {
    for (uint8_t i = 0; i < 2; i++)
        if (hoop_on[i] == 2 && meet_flight[i] == ball_flight) ring_place(i);
    if (hoop_flash) hoop_flash--;
    if (nice_timer) {  // NICE! / ACE! has these sprites: leave them be
        hoop_shown = 0;
        return;
    }
    // Yours, while the rally's coming to you or your return's on its way (or just
    // kicked through: a moment's flash); not with NICE! / ACE! in its sprites.
    if (goal_timer || phase != PHASE_RALLY || !(hoop_on[SIDE_YOU] == 1 || hoop_flash)) {
        move_sprite(OAM_RING, 0, 0);
        move_sprite(OAM_RING + 1, 0, 0);
        hoop_shown = 0;
        return;
    }
    hoop_shown = 1;
    set_sprite_tile(OAM_RING, S_HOOP);
    set_sprite_tile(OAM_RING + 1, S_HOOP);
    uint8_t pal = hoop_flash ? ((hoop_flash & 4) ? SPR_PAL_UI : SPR_PAL_POWER) : SPR_PAL_POWER;
    int16_t sx = hoop_sx, sy = hoop_wy - cam_y;
    set_sprite_prop(OAM_RING, pal);
    set_sprite_prop(OAM_RING + 1, pal | S_FLIPX);
    place(OAM_RING, sx, sy);
    place(OAM_RING + 1, sx + 8, sy);
}
