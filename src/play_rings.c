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
#include "vfx.h"
#include "state.h"
#define RING_FLASH 20
extern uint8_t vfx_kind;

uint8_t hoop_on[SIDES], hoop_x[SIDES], hoop_z[SIDES];
uint8_t hoop_hits[SIDES];
uint8_t hoop_flash;
uint8_t hoop_fade;  // frames left of yours fading, missed
uint8_t hoop_earn[SIDES];
extern uint8_t rally_n;
uint8_t hoop_shown;
uint8_t hoop_cpu_aim;  // the CPU goes for its ring this time (by difficulty: 1, 2, 3 in 4)
static uint8_t hoop_sx;    // yours on screen: x (hardware), and its map row (hardware y + cam_y)
static int16_t hoop_wy;

// The ring: gold, spinning, floating just over the net's tape (playtest 2026-11-30:
// "supposed to be floating over the net not on the ground"; "more sonic like, big and
// gold"). 16x16, four widths as it turns (face on, 12, 7, edge on), each by its left
// half (the right, it flipped): eight tiles in sprite VRAM bank 1, past the players'
// 248 (play_chars.c). In the fire palette: a dark rim, gold, orange inside.
#define T_HOOP 248
#define OAM_RING 38      // NICE!'s last two (hidden while it shows)
static const uint8_t hoop_tiles[4 * 32] = {
    0x07, 0x07, 0x1f, 0x1e, 0x3f, 0x30, 0x7f, 0x61, 0x7e, 0x46, 0xf8, 0xc8, 0xf8, 0xc8, 0xf0, 0x90, 0xf0, 0x90, 0xf8, 0xc8, 0xf8, 0xc8, 0x76, 0x4e, 0x61, 0x7f, 0x30, 0x3f, 0x1e, 0x1f, 0x07, 0x07,
    0x03, 0x03, 0x07, 0x06, 0x0f, 0x08, 0x1f, 0x11, 0x1e, 0x12, 0x3c, 0x24, 0x3c, 0x24, 0x38, 0x20, 0x38, 0x20, 0x3c, 0x24, 0x3c, 0x24, 0x1a, 0x16, 0x11, 0x1f, 0x08, 0x0f, 0x06, 0x07, 0x03, 0x03,
    0x01, 0x01, 0x03, 0x03, 0x07, 0x04, 0x07, 0x04, 0x07, 0x04, 0x07, 0x01, 0x0e, 0x08, 0x0e, 0x08, 0x0e, 0x08, 0x0e, 0x08, 0x07, 0x01, 0x04, 0x07, 0x04, 0x07, 0x04, 0x07, 0x03, 0x03, 0x01, 0x01,
    0x03, 0x03, 0x03, 0x02, 0x03, 0x02, 0x03, 0x02, 0x03, 0x02, 0x03, 0x02, 0x03, 0x02, 0x03, 0x02, 0x03, 0x02, 0x03, 0x02, 0x03, 0x02, 0x02, 0x03, 0x02, 0x03, 0x02, 0x03, 0x02, 0x03, 0x03, 0x03,
};
// The turn: face on, narrowing to its edge and back (a step every 4 frames).
static const uint8_t spin[8] = {0, 0, 1, 2, 3, 2, 1, 0};

static int16_t proj_x(int16_t fx, int16_t fy) {
    return CENTER_X + (((fx - CENTER_X) * (int16_t)proj_s[(uint8_t)(fy + PROJ_OFS)]) >> 7);
}
// Side i's ring, for its next shot: due (hoop_on 2) as the other side's shot comes
// over, placed once the match's trace says where i will meet it (meet_x: a frame or two
// on; no sum here): off to one side of there, the side away from the other player,
// 12-27 px, so an aimed return goes through it (a strike angles only so far). Just
// over the tape: a drive's height.
extern uint8_t meet_flight[MAX_PLAYERS], ball_flight;
static void ring_new(uint8_t i) {
    hoop_on[i] = 2;
}
static void ring_place(uint8_t i) {
    uint8_t r = (uint8_t)rand();
    int16_t at = meet_x[i], off = 12 + (r & 15);
    at += PX(pl_x[FOE(i)]) < at ? off : -off;
    hoop_x[i] = at < COURT_X0 + 12 ? COURT_X0 + 12 : at > COURT_X1 - 12 ? COURT_X1 - 12 : at;
    hoop_z[i] = RING_Z;
    hoop_on[i] = 1;
    if (i == SIDE_CPU) hoop_cpu_aim = ((r >> 3) & 3) <= fn_pace;
    if (i == SIDE_YOU) {  // where it's drawn, worked out once (a frame's drawing is busy)
        hoop_sx = (uint8_t)proj_x(hoop_x[i], HALFWAY);
        // Its last row 2 px over the tape (map row proj_y - 8, tools/tile-art.mjs;
        // hardware y: its top + 16), bobbing a pixel up from there.
        hoop_wy = (int16_t)proj_y[(uint8_t)(HALFWAY + PROJ_OFS)] - 9;
    }
}

void ring_cross(int16_t x) BANKED {
    uint8_t s = last_touch;
    if (ball_serve) hoop_on[s] = hoop_earn[0] = hoop_earn[1] = 0;  // the serve: none, and nothing earned yet
    if (hoop_on[s] == 1) {
        int16_t dx = PX(x) - hoop_x[s], dz = PX(ball_z) - hoop_z[s];
        if (dx >= -RING_R && dx <= RING_R && dz >= -RING_RZ && dz <= RING_RZ) {
            uint8_t p = pl_power[s] + RING_FILL;
            pl_power[s] = p > POWER_MAX ? POWER_MAX : p;
            // (The flash first: after the count, SDCC 4.5 tested s against the count it
            // had just added to, (hl), and never set it.)
            if (s == SIDE_YOU) hoop_flash = RING_FLASH;
            hoop_hits[s]++;
            sfx_play(SFX_TOUCH);
        } else if (s == SIDE_YOU) hoop_fade = RING_FADE;  // missed: it fades
    }
    hoop_on[s] = 0;  // one try a shot
    if (s == SIDE_CPU) hoop_cpu_aim = 0;
    // The other side's next return: a ring if it's earned one (a good touch: play.c),
    // or the rally's long. (A clean pop puts one up for the attack off it: play.c.)
    // (Playtest 2026-11-30: "maybe the rings should only appear when you do something
    // good?")
    s ^= 1;
    if (hoop_earn[s] || rally_n >= RING_RALLY) ring_new(s);
    hoop_earn[s] = 0;
}

static void place(uint8_t n, int16_t x, int16_t y) {
    if (y < 0 || y > 160 || x < 0 || x > 168) move_sprite(n, 0, 0);
    else move_sprite(n, (uint8_t)x, (uint8_t)y);
}
void ring_load(void) BANKED {
    VBK_REG = VBK_BANK_1;
    set_sprite_data(T_HOOP, 8, hoop_tiles);
    VBK_REG = VBK_BANK_0;
    hoop_fade = hoop_earn[0] = hoop_earn[1] = hoop_on[0] = hoop_on[1] = hoop_hits[0] = hoop_hits[1] = hoop_flash = hoop_shown = hoop_cpu_aim = 0;
}
// A frame (play_draw.c, while either's due or up, or yours flashing or shown): the due
// ones placed, once their trace is in; yours drawn.
void ring_draw(void) BANKED {
    for (uint8_t i = 0; i < SIDES; i++)
        if (hoop_on[i] == 2 && meet_flight[i] == ball_flight) ring_place(i);
    if (hoop_flash) {
        // Kicked through: gone in a sparkle (the burst's sprites free), else a flash.
        if (hoop_flash == RING_FLASH && vfx_kind == 0xFF) {
            vfx_start(VFX_SPARK, hoop_sx + 8, hoop_wy + 8);
            hoop_flash = 1;
        }
        hoop_flash--;
    }
    if (nice_timer) {  // NICE! / ACE! has these sprites: leave them be
        hoop_shown = 0;
        return;
    }
    // Yours, while the rally's coming to you or your return's on its way (or just
    // kicked through: a moment's flash); not with NICE! / ACE! in its sprites.
    if (goal_timer || phase != PHASE_RALLY || !(hoop_on[SIDE_YOU] == 1 || hoop_flash || hoop_fade)) {
        hoop_fade = 0;
        move_sprite(OAM_RING, 0, 0);
        move_sprite(OAM_RING + 1, 0, 0);
        hoop_shown = 0;
        return;
    }
    hoop_shown = 1;
    uint8_t t = T_HOOP + (spin[((uint8_t)frame_count >> 2) & 7] << 1);
    // Missed: no more spin, thinner and thinner (the turn's three narrower widths,
    // RING_FADE / 3 frames each), then gone. (Playtest 2026-12-01: "if you miss it ...
    // three frames where it just gets thinner and thinner and then it's gone".)
    if (hoop_fade && hoop_on[SIDE_YOU] != 1) {
        hoop_fade--;
        t = T_HOOP + (hoop_fade >= RING_FADE * 2 / 3 ? 2 : hoop_fade >= RING_FADE / 3 ? 4 : 6);
    } else hoop_fade = 0;
    set_sprite_tile(OAM_RING, t);
    set_sprite_tile(OAM_RING + 1, t);
    uint8_t pal = ((hoop_flash & 4) ? SPR_PAL_UI : SPR_PAL_POWER) | S_BANK;
    int16_t sx = hoop_sx - cam_dx, sy = hoop_wy - cam_y - (((uint8_t)frame_count >> 4) & 1);
    set_sprite_prop(OAM_RING, pal);
    set_sprite_prop(OAM_RING + 1, pal | S_FLIPX);
    place(OAM_RING, sx, sy);
    place(OAM_RING + 1, sx + 8, sy);
}
