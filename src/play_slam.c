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
#include "play_chars.h"
#include "league.h"
#include "input.h"
#include <rand.h>

extern uint16_t pal_bg[PAL_COUNT * 4];  // gfx.c: on screen (uploaded in vblank with pal_dirty)
extern volatile uint8_t pal_dirty;

uint8_t slam_freeze, slam_shake, slam_side, slam_count;
static uint16_t outline;  // the slammer's outline as it was
int16_t slam_sx, slam_sy;  // the slammer on screen (hardware), as drawn (play_draw.c)

// Speed lines in the hold (playtest 2026-12-01, "let's try it"): five streaks rushing
// past the slammer the way the ball will go (up the court for you, down for the CPU),
// white and gold, in the sprites NICE!, the hint and your ring use (none of them shows
// in the hold: NICE! and the hint are called off, the ring isn't drawn in it). One 8x16
// tile, the free pair in sprite VRAM bank 0 past the ring's (28-29) and before the
// bursts' (32-): a bright 2 px head, a dimmer tail.
#define S_STREAK 30
#define OAM_STREAK 35
#define STREAKS 5
static const uint8_t streak_tile[32] = {
    0x10, 0x00, 0x18, 0x00, 0x18, 0x00, 0x18, 0x00, 0x18, 0x00, 0x18, 0x00, 0x18, 0x00, 0x18, 0x00,
    0x18, 0x00, 0x18, 0x00, 0x08, 0x10, 0x00, 0x18, 0x00, 0x18, 0x00, 0x10, 0x00, 0x10, 0x00, 0x10,
};
// Beside the slammer (16 px wide), clear of the body; spaced in time so no more than
// two share a line (ten sprites a line: the players, the ball, the burst).
static const int8_t streak_dx[STREAKS] = {-12, 22, -26, 36, -40};
static const uint8_t streak_phase[STREAKS] = {0, 77, 26, 103, 52};
static void streaks(void) {
    uint8_t t = (uint8_t)((SLAM_FREEZE - slam_freeze) << 4);  // 16 px a frame
    for (uint8_t k = 0; k < STREAKS; k++) {
        uint8_t p = (uint8_t)(t + streak_phase[k]) & 127;
        int16_t x = slam_sx + streak_dx[k];
        int16_t y = slam_side == SIDE_YOU ? slam_sy + 72 - p : slam_sy - 56 + p;
        // (Not over the banner on the bottom row. Its tile and colours each frame too: the ring's drawing sets its two.)
        set_sprite_tile(OAM_STREAK + k, S_STREAK);
        set_sprite_prop(OAM_STREAK + k, ((k & 1) ? SPR_PAL_POWER : SPR_PAL_FLASH) |
                                            ((k & 2) ? S_FLIPX : 0) | (slam_side == SIDE_YOU ? 0 : S_FLIPY));
        if (x < 8 || x > 160 || y < 8 || y > 136) move_sprite(OAM_STREAK + k, 0, 0);
        else move_sprite(OAM_STREAK + k, (uint8_t)x, (uint8_t)y);
    }
}
static void streaks_off(void) {  // and the hint's tiles back (NICE!'s are set as it starts)
    for (uint8_t k = 0; k < STREAKS; k++) move_sprite(OAM_STREAK + k, 0, 0);
    for (uint8_t g = 0; g < 3; g++) {
        set_sprite_tile(OAM_HINT + g, S_HINT + (g << 1));
        set_sprite_prop(OAM_HINT + g, SPR_PAL_UI);
    }
}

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

uint8_t slam_trick, trick_t, ghost_on;
int8_t ghost_dx[2];
extern uint8_t ball_gold;  // play.c
static uint8_t cannon_on;  // a cannon shot in flight: the power palette iron
static uint16_t cannon_saved[3];
static const uint16_t iron[3] = {RGB8(112, 116, 132), RGB8(56, 58, 72), RGB8(12, 12, 20)};
static void power_colors(const uint16_t *c) {
    for (uint8_t k = 0; k < 3; k++) gfx_obj_color(SPR_PAL_POWER, k + 1, c[k]);
}
// The ghosts see-through (playtest 2026-12-14: "the ones on the side would be more
// transparent than the main ball"): no alpha on the Game Boy, so their own colours,
// the fire's mixed half and half with a pale cyan, in the curve trail's palette
// (borrowed: a slam's trail is gold, and no zone shows for one), given back after.
#define GHOST_PAL SPR_PAL_TRAIL_CURVE
#define COURT_RGB RGB8(168, 224, 232)  // the court's light, not its teal: half fire, half that reads pale, not muddy
static uint8_t ghost_pal;
static uint16_t ghost_saved[3];
static void ghost_colors(void) {
    uint16_t *b = &pal_base_obj[GHOST_PAL << 2], *f = &pal_base_obj[SPR_PAL_POWER << 2];
    for (uint8_t k = 1; k < 4; k++) {
        ghost_saved[k - 1] = b[k];
        gfx_obj_color(GHOST_PAL, k, ((f[k] & 0x7BDE) >> 1) + ((COURT_RGB & 0x7BDE) >> 1));  // each 5-bit channel halved, summed
    }
    ghost_pal = 1;
}
static void ghost_colors_off(void) {
    for (uint8_t k = 0; k < 3; k++) gfx_obj_color(GHOST_PAL, k + 1, ghost_saved[k]);
    ghost_pal = 0;
}
#define CANNON_SHAKE 20
#define CANNON_SHOVE 10  // px back, met timed
#define DOWN_MORE 20     // frames more down (play.c's DOWN_FRAMES: 40)
// It's hit: met (the ball's no longer the slam), or the point won.
static void cannon_hit(void) {
    cannon_on = 0;
    power_colors(cannon_saved);
    if (!goal_timer) slam_shake = CANNON_SHAKE;  // (a point won: the celebration holds this, so no shake)
    sfx_play(SFX_SLAM_CRASH);
    uint8_t t = TEAM(slam_side);
    for (uint8_t i = 0; i < n_players; i++) {
        if (TEAM(i) == t) continue;
        if (pl_move[i] == MOVE_DOWN) pl_move_timer[i] += DOWN_MORE;
        else if (last_hitter == i && last_touch != t) {
            // Countered: back plain, and it pushed them back.
            ball_power = ball_gold = 0;
            pl_y[i] += t == SIDE_YOU ? -TO_SUB(CANNON_SHOVE) : TO_SUB(CANNON_SHOVE);
        }
    }
}
static uint8_t ghost_way;  // where the ball is among the three: 0 left, 1 the middle, 2 right
// Whose trick: Spiky's snake, Cap's vanish, Crop's ghost, Bandana's cannon.
static const uint8_t char_trick[CHAR_COUNT] = {TRICK_SNAKE, TRICK_VANISH, TRICK_GHOST, TRICK_CANNON};
// A wave a 16 frames, out of 8.
static const int8_t wave[16] = {0, 3, 6, 7, 8, 7, 6, 3, 0, -3, -6, -7, -8, -7, -6, -3};

static const char *const trick_name[5] = {"POWER SLAM!", "SNAKE SHOT!", "VANISH SHOT!", "GHOST SHOT!", "CANNON SHOT!"};

uint8_t power_earned(uint8_t i) BANKED {
    if (!league_active) return 1;
    return TEAM(i) == SIDE_YOU ? league.trophies != 0 : league.division >= DIV_2;
}

void power_name(uint8_t ch, char *out) BANKED {
    const char *s = trick_name[char_trick[ch & 3]];
    while ((*out++ = *s++)) {}
}

int8_t trick_step(uint8_t bz) BANKED {
    uint8_t t = trick_t;
    if (t != 255) trick_t++;
    ghost_on = 0;
    // How far it's come past the net (it's flown low: ~17 px up at most, so its
    // height can't time the fades), the gold slam landing ~88 px past.
    int16_t past = PX(ball_y) - HALFWAY;
    if (TEAM(slam_side) == SIDE_YOU) past = -past;
    if (slam_trick == TRICK_GHOST) {
        // Split 3 frames after the kick; apart 2 px a frame to 22 between each; in
        // sight to 24 px past the net, flickering out to 40, gone after.
        if (t < 3 || past >= 40 || (past >= 24 && (t & 1))) return 0;
        int8_t d = t < 14 ? (int8_t)((t - 3) << 1) : 22;
        ghost_on = 1;
        // The ball left, in the middle or right of the three, chosen as it's kicked.
        ghost_dx[0] = ghost_way == 0 ? d : -d;
        ghost_dx[1] = ghost_way == 2 ? -d - d : ghost_way == 0 ? d + d : d;
        return 0;
    }
    if (slam_trick == TRICK_SNAKE) {
        // Its swing: growing over the first frames, out to 12 px, and no more than half
        // its height (down at the ground, it's where it is).
        uint8_t amp = t < 12 ? t : 12;
        if (amp > (bz >> 1)) amp = bz >> 1;
        return (int8_t)((wave[t & 15] * (int8_t)amp) >> 3);
    }
    if (slam_trick != TRICK_VANISH) return 0;
    // Vanish: in sight 6 frames, flickering out over 6, gone; flickering back 24 px
    // past the net, in sight from 40 (~9 frames before it lands).
    if (t < 6 || past >= 40) return 0;
    if (t < 12 || past >= 24) return (t & 1) ? 0 : TRICK_HIDE;
    return TRICK_HIDE;
}

void slam_start(uint8_t i) BANKED {
    slam_side = i;
    slam_trick = play_mode || !power_earned(i) ? TRICK_NONE : char_trick[pl_char[i] & 3];
    trick_t = ghost_on = 0;
    ghost_way = (uint8_t)rand() & 3;
    if (ghost_way == 3) ghost_way = 1;
    slam_freeze = SLAM_FREEZE;
    slam_shake = 0;
    slam_count++;
    outline = pal_base_obj[((i == SIDE_YOU ? SPR_PAL_YOU : SPR_PAL_CPU) << 2) + 3];
    court_grey();
    nice_timer = hint_timer = 0;
    sfx_play(SFX_SLAM_RISE);
}

static const uint16_t flash[2] = {RGB8(255, 255, 255), RGB8(255, 200, 40)};
void slam_tick(void) BANKED {
    uint8_t pal = slam_side == SIDE_YOU ? SPR_PAL_YOU : SPR_PAL_CPU;
    // The banner, a frame on (the strike's frame is busy enough).
    if (slam_freeze == SLAM_FREEZE && !play_mode) {
        move_win(7, (SCREEN_TH - 1) << 3);
        fill_win_rect(0, 0, SCREEN_TW, 1, 0);
        const char *name = trick_name[slam_trick];
        uint8_t x = 4;
        if (slam_side != SIDE_YOU) win_text(2, 0, "CPU"), x = 6;
        win_text(x, 0, name);
        SHOW_WIN;
        hud_mode = HUD_BANNER;
    }
    if ((slam_freeze & 3) == 0) gfx_obj_color(pal, 3, flash[(slam_freeze >> 2) & 1]);
    if (--slam_freeze) return;
    // Let go: the colour back, the outline as it was (yours: the glow sets it again), the shake.
    court_colour();
    streaks_off();
    gfx_obj_color(pal, 3, outline);
    if (slam_side == SIDE_YOU) glow_level = 0xFF;
    slam_shake = SLAM_SHAKE;
    if (slam_trick == TRICK_CANNON && !cannon_on) {
        for (uint8_t k = 0; k < 3; k++) cannon_saved[k] = pal_base_obj[(SPR_PAL_POWER << 2) + 1 + k];
        power_colors(iron);
        cannon_on = 1;
    }
    if (slam_trick == TRICK_GHOST && !ghost_pal) ghost_colors();
    sfx_play(SFX_SLAM_HIT);
    sfx_play(SFX_SLAM_CRASH);
}

void slam_after_draw(void) BANKED {
    if (cannon_on && (!ball_special || goal_timer)) cannon_hit();
    if (ghost_pal && (!ball_special || goal_timer)) ghost_colors_off();
    if (slam_freeze) {
        streaks();
        return;
    }
    if (!slam_shake) return;
    if (--slam_shake & 2) scroll_y += 2;  // the court jolts under the players
    if (!slam_shake) hud_draw();          // the banner off
}

// The slow motion (play_slam.h). Presses on a held frame carry to the next run one.
uint8_t slam_slow;
static uint8_t slow_pressed;
extern uint8_t sp_try[MAX_PLAYERS], sp_age[MAX_PLAYERS];  // play.c's
uint8_t slam_skip(void) BANKED {
    joy_pressed |= slow_pressed;
    slow_pressed = 0;
    // Your one try at timing a slam struck at you (was play.c's, out of room there).
    if (sp_age[SIDE_YOU] != 255) sp_age[SIDE_YOU]++;
    if ((joy_pressed & (J_A | J_B)) && ball_special && last_touch == SIDE_CPU && !sp_try[SIDE_YOU]) {
        sp_try[SIDE_YOU] = 1;
        sp_age[SIDE_YOU] = 0;
    }
    if (!ball_special || play_mode) return slam_slow = 0;
    int16_t past = PX(ball_y) - HALFWAY;  // past the net, the way it's going
    if (ball_vy < 0) past = -past;
    if (past >= SLOW_PAST) return slam_slow = 0;
    if (++slam_slow & 1) return 0;  // a frame run, a frame held
    slow_pressed = joy_pressed;
    frame_count--;  // the match's clock holds too: its draws stay odd, even, odd (the trail, the flickers)
    return 1;
}

void slam_load(void) BANKED {
    if (cannon_on) power_colors(cannon_saved), cannon_on = 0;
    if (ghost_pal) ghost_colors_off();
    slam_freeze = slam_shake = slam_count = slam_trick = ghost_on = slam_slow = slow_pressed = 0;
    set_sprite_data(S_STREAK, 2, streak_tile);
}
