#pragma bank 255
// SHOOTOUT: penalties against the CPU (see minigame.h for the shell's contract).
//
// The camera stands behind the penalty spot, facing the goal. Five kicks each,
// you first, then sudden death if level (up to MAX_ROUNDS); it stops early once
// one side can't catch up. The score is your goals plus your saves.
//
// You play as your character (pl_char[SIDE_YOU]) against a rival, one of the other
// three, each its own kind of keeper (named on the brief card): Spiky reads where
// you've shot, Cap loves a dive (quick, rarely stays), Crop waits late and goes
// where the ball goes (beat it with pace), Bandana copies your last kick. A league
// match level at 10 comes here too (league_go_to_penalties), against its captain.
//
// Shooting: the d-pad picks one of six spots in the goal (3 across, 2 high), A
// starts the power meter sweeping, A again locks it and you shoot. Too weak and the
// keeper reads it; too strong and it flies over (a low aim rises first); the gold
// sweet spot makes a fast ball the keeper can't reach in a corner. In sudden death
// the meter wobbles, a little more each round (POWER steadies it). Hold DOWN as you
// lock it to chip it softly down the middle: a goal if the keeper dives, an easy
// catch if it stays. The keeper guesses a side and a height as you lock it, from
// where you've shot before, and leans its way in the last frames of your run-up
// (REFLEX shows it earlier and bigger; Spiky and Bandana sometimes feint): LEFT or
// RIGHT then switches your aim once, but the late change costs the shot its pace.
// It dives after a reaction delay: it saves when it went the right way and height
// and gets there before the ball. After the kick a reticle shows where it guessed.
//
// Keeping: the CPU runs up, its target picked from a favorite side for the match.
// In the last frames of its run it gives itself away (it drifts away from the side
// it means, and turns toward it): higher REFLEX shows that earlier and clearer.
// Sometimes it stutters, stopping mid-run to draw an early dive. Hold LEFT or RIGHT
// (and UP for a high dive) and press A to dive; A alone stays in the middle (and
// catches a chip). Dive more than the tell before the kick and the CPU may see you
// and switch; too late and you don't get there before the ball. It misses more
// when the kick matters: to stay in the shootout, or to win it.
//
// POWER (all the XP) widens the sweet spot, slows the meter and speeds your shot.
// REFLEX (half) makes the CPU's tell earlier and bigger, and your dives quicker.
#include <gb/gb.h>
#include <gb/cgb.h>
#include <rand.h>
#include <string.h>
#include "gfx.h"
#include "input.h"
#include "sfx.h"
#include "minigame.h"
#include "progress.h"
#include "mg_shootout_bg.h"
#include "mg_shootout_spr.h"
#include "game.h"
#include "play_chars.h"
#include "shootout_keeper_spiky.h"
#include "shootout_keeper_cap.h"
#include "shootout_keeper_crop.h"
#include "shootout_keeper_bandana.h"
#include "shootout_reactions_spiky.h"
#include "shootout_reactions_cap.h"
#include "shootout_reactions_crop.h"
#include "shootout_reactions_bandana.h"

// Geometry is generated from the same approved arena as the background tiles.
#define GOAL_LINE MG_SHOOTOUT_BG_GOAL_LINE
#define SPOT_X 80
#define SPOT_Y 118
#define KEEPER_FEET MG_SHOOTOUT_BG_KEEPER_FEET
#define MAX_ROUNDS 10
#define REGULATION 5

// --- phases ---
#define P_INTRO 0   // the next kick lines up
#define P_AIM 1     // you: pick a spot with the d-pad, A
#define P_POWER 2   // you: the meter sweeps, A locks it (B back to aiming)
#define P_RUNUP 3   // you run up to the ball
#define P_CPURUN 4  // the CPU runs up; you may dive
#define P_FLIGHT 5  // the ball is on its way
#define P_RESULT 6  // GOAL! / SAVED! / OVER! / WIDE!
#define P_DONE 7

#define KICK_YOU 0
#define KICK_CPU 1

#define R_NONE 0
#define R_GOAL 1
#define R_SAVED 2
#define R_OVER 3
#define R_WIDE 4
#define R_BAR 5    // off the crossbar

// How a kick that's too strong (or the CPU's off target) misses.
#define MISS_OVER 0  // over the bar, onto the goal's roof net
#define MISS_BAR 1   // off the crossbar, back out onto the court
#define MISS_WIDE 2  // past the post
// The goal's frame (the arena's measurements), as heights over the goal line: the
// ball's bottom meets the crossbar at BAR_Z, clears it at OVER_Z, and rests on the
// roof net at ROOF_Z; past the posts it's at WIDE_L / WIDE_R.
#define BAR_Z (GOAL_LINE - MG_SHOOTOUT_BG_GOAL_TOP - 6)
#define OVER_Z (GOAL_LINE - MG_SHOOTOUT_BG_GOAL_TOP + 3)
#define ROOF_Z (GOAL_LINE - MG_SHOOTOUT_BG_GOAL_TOP)
#define ROOF_BACK (GOAL_LINE - 7)  // the ball rolls no further back on the roof than this
#define WIDE_L (MG_SHOOTOUT_BG_GOAL_LEFT - 8)
#define WIDE_R (MG_SHOOTOUT_BG_GOAL_RIGHT + 9)

#define MARK_NONE 0
#define MARK_GOAL 1
#define MARK_MISS 2

// --- the meter (0 .. 63) ---
#define METER_MAX 63
#define WEAK_BELOW 18    // under this: the keeper reads it
#define SWEET_TOP 55     // the sweet spot's top; over it: too strong
#define SWEET_BOTTOM 48  // at POWER level 1 (lower with POWER)
#define OVER_FROM_LOW 60 // a low aim this strong goes over too (56..59 rise to high)
#define T_WEAK 40
#define T_SWEET 16
#define T_RISE 18

// --- timing ---
#define INTRO_FRAMES 40
#define RUNUP_FRAMES 24  // the keeper may lean in its last frames: a late switch
#define LATE_FRAMES 6    // a late switch's cost: this much slower
#define CHIP_FLIGHT 36   // a chip: slow, and it drops in
#define CHIP_G 3         // its gravity, sixteenths a frame a frame
// The chip's rise, to reach the high target's height after CHIP_FLIGHT frames.
#define CHIP_VZ ((MG_SHOOTOUT_BG_TARGET_HIGH_Z * 16 + CHIP_G * CHIP_FLIGHT * (CHIP_FLIGHT - 1) / 2) / CHIP_FLIGHT)
#define CROP_REACT 14    // Crop waits: no guess, then late to the ball
#define RESULT_FRAMES 80
#define EARLY_WIN 10     // dive earlier than this before the CPU's kick and it may switch
#define CPU_KEEPER_REACT 8

// --- OAM (minigame.h: 14..39 are the game's) ---
#define OAM_AIM 14
#define OAM_METER 15     // 4 sprites
#define OAM_CURSOR 19
#define OAM_TICK 20      // 2
#define OAM_MARKS 22     // 10: yours 22..26, the CPU's 27..31
#define OAM_BANNER 32    // 6
#define BANNER_MAX 6
#define OAM_KEEPER_SHADOW 38
#define OAM_SHOOTER_SHADOW 39
// Stream only the current pose into unused bank-0 sprite tiles. Other mini games
// retain the shared resident player bank and their four-sprite actor helpers.
#define T_KEEPER 64        // 16 tiles, four 8px columns
#define T_SHOOTER_REACT 80 // 8 tiles, two columns
#define T_KEEPER_REACT 88  // 8 tiles
// Bank-0 sprite tiles 128..255 alias signed background tiles: stay below 128.
#if T_KEEPER < MG_SPR_TILES + MG_SHOOTOUT_SPR_TILE_COUNT || T_KEEPER_REACT + 8 > 128
#error Shootout animation streams overlap scene tiles
#endif

// --- sprite tiles (tools/art/mg_shootout.mjs SPR order) ---
#define T_MARK_GOAL (MG_SPR_TILES + 0)
#define T_MARK_MISS (MG_SPR_TILES + 2)
#define T_METER (MG_SPR_TILES + 4)
#define T_CURSOR (MG_SPR_TILES + 12)
#define T_TICK (MG_SPR_TILES + 14)
#define T_LETTERS (MG_SPR_TILES + 16)  // "GOAL!SVEDRWICHPB", 2 tiles each

#define PAL_MARKS 3  // our own: the trail palettes, overwritten
#define PAL_METER 4

#define METER_X 144
#define METER_BOTTOM 130  // the meter's bottom row (power 0)
#define BANNER_Y 94

// --- watchable state ---
uint8_t mg_shootout_phase;
uint8_t mg_shootout_t;          // frames in the phase
uint8_t mg_shootout_kicker;     // KICK_YOU / KICK_CPU
uint8_t mg_shootout_you_goals, mg_shootout_cpu_goals;
uint8_t mg_shootout_you_kicks, mg_shootout_cpu_kicks;
uint8_t mg_shootout_saves;
uint8_t mg_shootout_marks_you[MAX_ROUNDS], mg_shootout_marks_cpu[MAX_ROUNDS];
uint8_t mg_shootout_col, mg_shootout_row;  // the kick's target (0..2, 0 low / 1 high)
uint8_t mg_shootout_power;      // the meter, 0 .. METER_MAX
uint16_t mg_shootout_power_sub; // ... in sixteenths
uint8_t mg_shootout_power_up;   // sweeping up
uint8_t mg_shootout_sweet_lo;   // the sweet spot's bottom (POWER)
uint8_t mg_shootout_flight;     // frames from the kick to the goal
uint8_t mg_shootout_over;       // the shot goes over / wide
uint8_t mg_shootout_miss_kind;  // ... how: MISS_*
uint8_t mg_shootout_result;     // R_*
uint8_t mg_shootout_hist[3];    // your shots to each column (the keeper learns)
uint8_t mg_shootout_kguess;     // the keeper's column (CPU keeper, or your dive)
uint8_t mg_shootout_kup;        // the keeper dives high
uint8_t mg_shootout_kmove;      // frames from starting the dive to getting there
uint8_t mg_shootout_dived;      // the keeper has committed
int16_t mg_shootout_dive_at;    // clock when the keeper started to dive
uint8_t mg_shootout_fav;        // the CPU's favorite side this match (0 or 2)
uint8_t mg_shootout_run;        // the CPU's run-up, frames
uint8_t mg_shootout_tell;       // frames of tell before the kick (REFLEX)
uint8_t mg_shootout_switched;   // the CPU saw your early dive and switched
uint8_t mg_shootout_miss;       // the CPU's kick is off target
int16_t mg_shootout_clock;      // frames since the kick's run-up started
int16_t mg_shootout_contact;    // clock at the kick (or -1 before it)
// The ball, in sixteenths: x, its ground line y, its height z, and their speeds.
int16_t mg_shootout_bx, mg_shootout_by, mg_shootout_bz;
int16_t mg_shootout_bvx, mg_shootout_bvy, mg_shootout_bvz;
uint8_t mg_shootout_keeper_anim;       // 0..7 low, 8..15 high; 255 standing
uint8_t mg_shootout_shooter_reaction;  // 0..5 win, 6..11 loss; 255 normal
uint8_t mg_shootout_keeper_reaction;
uint8_t mg_shootout_rival;             // the CPU's character (CHAR_*): set on the brief card
uint8_t mg_shootout_you_ch;            // yours
uint8_t mg_shootout_hist_row[2];       // your shots low and high (the keeper learns)
uint8_t mg_shootout_last_col = 255, mg_shootout_last_row;  // your last kick (Bandana copies it)
uint8_t mg_shootout_lean_col;          // the CPU keeper leans this way in your run-up (1: none)
uint8_t mg_shootout_lean_from;         // ... from this many frames before the kick (0: never)
int8_t mg_shootout_lean;               // its lean now, px
uint8_t mg_shootout_late;              // you switched your aim in the run-up
uint8_t mg_shootout_chip;              // the kick is a chip
uint8_t mg_shootout_runpos;            // the CPU's run-up, frames run (stops in a stutter)
uint8_t mg_shootout_stut_at;           // ... it stutters at this runpos
uint8_t mg_shootout_stut_len;          // ... for this many frames (0: no stutter)
uint8_t mg_shootout_stut_t;
uint8_t mg_shootout_wobble;            // the meter's wobble, px either way (sudden death)
uint8_t mg_shootout_pressure;          // the CPU's kick matters: it misses more

static uint8_t hud_shown;      // what the HUD shows (redraw on change)
static uint8_t shooter_x, shooter_feet;
// 4096 / n (n 0: 4096): speeds without dividing a frame. In ROM, not work RAM.
static const uint16_t recip[49] = {
    4096, 4096, 2048, 1365, 1024, 819, 682, 585, 512, 455,
    409, 372, 341, 315, 292, 273, 256, 240, 227, 215,
    204, 195, 186, 178, 170, 163, 157, 151, 146, 141,
    136, 132, 128, 124, 120, 117, 113, 110, 107, 105,
    102, 99, 97, 95, 93, 91, 89, 87, 85,
};
static uint8_t banner_n;
static uint8_t keeper_loaded, shooter_react_loaded, keeper_react_loaded;  // pose | character << 4
// Each character's dives and reactions (tools/shootout-player-art.mjs), and the 8x16
// columns each dive pose uses.
static const uint8_t *const keeper_tiles[CHAR_COUNT] = {
    shootout_keeper_spiky_tiles, shootout_keeper_cap_tiles, shootout_keeper_crop_tiles, shootout_keeper_bandana_tiles};
static const uint8_t *const react_tiles[CHAR_COUNT] = {
    shootout_reactions_spiky_tiles, shootout_reactions_cap_tiles, shootout_reactions_crop_tiles,
    shootout_reactions_bandana_tiles};
static const uint8_t keeper_masks[CHAR_COUNT][16] = {
    SHOOTOUT_KEEPER_SPIKY_MASKS, SHOOTOUT_KEEPER_CAP_MASKS, SHOOTOUT_KEEPER_CROP_MASKS, SHOOTOUT_KEEPER_BANDANA_MASKS};
static uint8_t keeper_bank(uint8_t c) {
    return c == CHAR_CAP ? BANK(shootout_keeper_cap) : c == CHAR_CROP ? BANK(shootout_keeper_crop)
         : c == CHAR_BANDANA ? BANK(shootout_keeper_bandana) : BANK(shootout_keeper_spiky);
}
static uint8_t react_bank(uint8_t c) {
    return c == CHAR_CAP ? BANK(shootout_reactions_cap) : c == CHAR_CROP ? BANK(shootout_reactions_crop)
         : c == CHAR_BANDANA ? BANK(shootout_reactions_bandana) : BANK(shootout_reactions_spiky);
}
static const char *const char_names[CHAR_COUNT] = {"SPIKY", "CAP", "CROP", "BANDANA"};
static const char *const styles[CHAR_COUNT] = {"READS YOU", "LOVES A DIVE", "WAITS LATE", "COPIES YOU"};
static const uint8_t win_lift[6] = {0,0,1,3,0,0};

static const uint8_t col_x[3] = {52, 80, 108};
static const uint8_t row_z[2] = {MG_SHOOTOUT_BG_TARGET_LOW_Z, MG_SHOOTOUT_BG_TARGET_HIGH_Z};
static const uint8_t slot_x[5] = {24, 34, 44, 54, 64};

static const uint16_t marks_pal[4] = {0, RGB8(72, 216, 96), RGB8(240, 56, 56), RGB8(20, 20, 32)};
static const uint16_t meter_pal[4] = {0, RGB8(120, 224, 120), RGB8(240, 64, 48), RGB8(20, 24, 48)};

// --- small helpers ---
static uint8_t lv(uint8_t s) {
    return stat_lv[s];
}
// A random number below n (n > 0), without dividing.
static uint8_t below(uint8_t n) {
    uint8_t r = rand();
    while (r >= n) r -= n;
    return r;
}
// v * recip[n] >> 8: v / n in sixteenths (v px, |v| < 64, n 8..48).
static int16_t per_frame(int16_t v, uint8_t n) {
    return (int16_t)((v * (int16_t)recip[n]) >> 8);
}

// The characters kicking and keeping this kick.
static uint8_t kicker_ch(void) {
    return mg_shootout_kicker == KICK_YOU ? mg_shootout_you_ch : mg_shootout_rival;
}
static uint8_t keeper_ch(void) {
    return mg_shootout_kicker == KICK_YOU ? mg_shootout_rival : mg_shootout_you_ch;
}

// --- the HUD ---
#define HUD_SCORE 0
static const char *hint(void) {
    switch (mg_shootout_phase) {
        case P_INTRO: return mg_shootout_kicker == KICK_YOU ? "YOUR KICK" : " SAVE IT!";
        case P_AIM: return "  AIM + A";
        case P_POWER: return " A: SHOOT";
        case P_RUNUP: return mg_shootout_late || mg_shootout_chip ? "         " : "L/R: SWAP";
        case P_CPURUN: return " DIVE: A!";
        default: return "         ";
    }
}
static uint8_t put_num(char *b, uint8_t at, uint8_t n) {
    if (n >= 10) b[at++] = '0' + (n >= 20 ? 2 : 1), n -= (n >= 20 ? 20 : 10);
    b[at++] = '0' + n;
    return at;
}
static void hud_draw(void) {
    char b[SCREEN_TW + 1];
    uint8_t n = 0;
    const char *h = hint();
    memset(b, ' ', SCREEN_TW);
    b[SCREEN_TW] = 0;
    b[n++] = 'Y', b[n++] = 'O', b[n++] = 'U', b[n++] = ' ';
    n = put_num(b, n, mg_shootout_you_goals);
    b[n++] = '-';
    n = put_num(b, n, mg_shootout_cpu_goals);
    b[n++] = ' ', b[n++] = 'C', b[n++] = 'P', b[n++] = 'U';
    n = SCREEN_TW - 9;
    while (*h) b[n++] = *h++;
    win_text(0, 0, b);
}
static void hud_update(void) {
    uint8_t key = (uint8_t)(mg_shootout_phase | (mg_shootout_kicker << 3) | (mg_shootout_late << 6));
    key ^= (uint8_t)((mg_shootout_you_goals << 4) + mg_shootout_cpu_goals * 37);
    if (mg_hud_dirty || key != hud_shown) {
        mg_hud_dirty = 0;
        hud_shown = key;
        hud_draw();
    }
}

// --- the scoreboard's marks ---
static void marks_draw(void) {
    // Rounds 1-5 on the first page; sudden death pages through 6-10.
    uint8_t page = (mg_shootout_you_kicks > REGULATION || mg_shootout_cpu_kicks > REGULATION ||
                    (mg_shootout_you_kicks == REGULATION && mg_shootout_cpu_kicks == REGULATION &&
                     mg_shootout_phase == P_INTRO))
                       ? REGULATION
                       : 0;
    for (uint8_t i = 0; i < 5; i++) {
        uint8_t m = mg_shootout_marks_you[page + i], c = mg_shootout_marks_cpu[page + i];
        if (m) mg_sprite(OAM_MARKS + i, m == MARK_GOAL ? T_MARK_GOAL : T_MARK_MISS, PAL_MARKS, slot_x[i], 4);
        else move_sprite(OAM_MARKS + i, 0, 0);
        if (c) mg_sprite(OAM_MARKS + 5 + i, c == MARK_GOAL ? T_MARK_GOAL : T_MARK_MISS, PAL_MARKS, slot_x[i] + 64, 4);
        else move_sprite(OAM_MARKS + 5 + i, 0, 0);
    }
}

// --- the banner ---
static uint8_t letter_tile(char ch) {
    static const char order[] = "GOAL!SVEDRWICHPB";
    for (uint8_t i = 0; order[i]; i++)
        if (order[i] == ch) return T_LETTERS + (i << 1);
    return 0xFF;
}
static void banner_show(const char *s, uint8_t pal) {
    uint8_t n = 0;
    while (s[n]) n++;
    int16_t x = 80 - (n << 2);
    banner_n = n;
    for (uint8_t i = 0; i < BANNER_MAX; i++) {
        if (i < n) mg_sprite(OAM_BANNER + i, letter_tile(s[i]), pal, x + (i << 3), BANNER_Y);
        else move_sprite(OAM_BANNER + i, 0, 0);
    }
}
static void banner_hide(void) {
    mg_hide(OAM_BANNER, OAM_BANNER + BANNER_MAX - 1);
    banner_n = 0;
}

// --- the meter ---
static void meter_show(uint8_t on) {
    if (!on) {
        mg_hide(OAM_METER, OAM_TICK + 1);
        return;
    }
    for (uint8_t s = 0; s < 4; s++)
        mg_sprite(OAM_METER + s, T_METER + (s << 1), PAL_METER, METER_X, METER_BOTTOM - 63 + (s << 4));
    mg_sprite(OAM_CURSOR, T_CURSOR, SPR_PAL_UI, METER_X - 8, METER_BOTTOM - mg_shootout_power - 3);
    mg_sprite(OAM_TICK, T_TICK, SPR_PAL_UI, METER_X + 8, METER_BOTTOM - SWEET_TOP - 2);
    mg_sprite(OAM_TICK + 1, T_TICK, SPR_PAL_UI, METER_X + 8, METER_BOTTOM - mg_shootout_sweet_lo - 2);
}

// --- the rules (each pinned by tests/mg_shootout.test.mjs) ---

// Frames for a keeper to get from the middle to (col, row) once it moves.
// The CPU's keeper.
static uint8_t cpu_keeper_move(uint8_t col, uint8_t row) {
    if (col == 1) return row ? 8 : 0;
    return row ? 16 : 12;
}
// Yours: quicker with REFLEX; UP makes high dives quicker and low ones slower.
static uint8_t your_keeper_move(uint8_t col, uint8_t row, uint8_t up) {
    uint8_t m, bonus = (uint8_t)(((uint16_t)lv(STAT_REFLEX) * 86) >> 8);
    if (col == 1) return 3;
    if (row) m = up ? 12 : 18;
    else m = up ? 18 : 14;
    return m > bonus + 6 ? m - bonus : 6;
}

// Your shot leaves the foot: its flight time from the meter, whether it goes over.
static void shot_from_power(void) {
    uint8_t p = mg_shootout_power, t;
    mg_shootout_over = 0;
    if (p < WEAK_BELOW) {
        t = T_WEAK;
    } else if (p > SWEET_TOP) {
        if (mg_shootout_row || p >= OVER_FROM_LOW) mg_shootout_over = 1;
        mg_shootout_row = 1;
        t = T_RISE;
        // Just too strong, it clips the bar; well over, it clears it (down the
        // middle onto the roof net, from a corner past the post).
        mg_shootout_miss_kind = p < OVER_FROM_LOW ? MISS_BAR : mg_shootout_col == 1 ? MISS_OVER : MISS_WIDE;
    } else if (p >= mg_shootout_sweet_lo) {
        t = T_SWEET - (lv(STAT_POWER) >> 2);
    } else {
        t = 34 - (uint8_t)(((uint16_t)(p - WEAK_BELOW) * 13) >> 5);
        t -= lv(STAT_POWER) >> 2;
    }
    if (t < 12) t = 12;
    mg_shootout_flight = t;
}

// The CPU keeper guesses a column and a height as you lock the meter: it learns
// where you like to shoot (each its own way), and leans that way in your run-up.
static void cpu_keeper_guess(void) {
    uint8_t w[3], total = 0, ch = mg_shootout_rival;
    if (ch == CHAR_BANDANA && mg_shootout_last_col < 3 && (rand() & 3)) {
        // Copies you: where you shot last time.
        mg_shootout_kguess = mg_shootout_last_col;
        mg_shootout_kup = mg_shootout_last_row;
    } else {
        for (uint8_t c = 0; c < 3; c++) {
            uint8_t h = mg_shootout_hist[c] > 8 ? 8 : mg_shootout_hist[c];
            // Cap loves a dive: it seldom stays in the middle.
            w[c] = c != 1 ? 3 + h * 3 : ch == CHAR_CAP ? 1 : 2 + h * 3;
            total += w[c];
        }
        uint8_t r = below(total);
        mg_shootout_kguess = r < w[0] ? 0 : r < w[0] + w[1] ? 1 : 2;
        uint8_t lo = mg_shootout_hist_row[0] > 8 ? 8 : mg_shootout_hist_row[0];
        uint8_t hi = mg_shootout_hist_row[1] > 8 ? 8 : mg_shootout_hist_row[1];
        mg_shootout_kup = below(2 + lo + hi) < 1 + hi;
    }
    // Its lean: from earlier with REFLEX. Crop gives nothing away; Spiky and
    // Bandana sometimes lean the wrong way.
    mg_shootout_lean_col = mg_shootout_kguess;
    mg_shootout_lean_from = 4 + (lv(STAT_REFLEX) >> 1);
    if (mg_shootout_lean_from > 14) mg_shootout_lean_from = 14;
    if (ch == CHAR_CROP) mg_shootout_lean_from = 0;
    else if (mg_shootout_kguess != 1 && (ch == CHAR_SPIKY ? (rand() & 3) == 0 : ch == CHAR_BANDANA ? below(3) == 0 : 0))
        mg_shootout_lean_col = 2 - mg_shootout_kguess;
}

// At the kick it commits: a weak one (or, for Crop, any) it reads, after its reaction.
static void cpu_keeper_commit(void) {
    uint8_t ch = mg_shootout_rival;
    // It reacts a little quicker as the shootout goes on.
    uint8_t ramp = mg_shootout_you_kicks > 6 ? 3 : mg_shootout_you_kicks >> 1;
    uint8_t react = CPU_KEEPER_REACT - ramp;
    if (!mg_shootout_chip && (mg_shootout_power < WEAK_BELOW || ch == CHAR_CROP)) {
        mg_shootout_kguess = mg_shootout_col;  // it has time to read it
        mg_shootout_kup = mg_shootout_row;
        if (ch == CHAR_CROP && mg_shootout_power >= WEAK_BELOW) react = CROP_REACT - ramp;
    }
    if (ch == CHAR_CAP) react -= 2;
    mg_shootout_kmove = cpu_keeper_move(mg_shootout_kguess, mg_shootout_kup);
    mg_shootout_dive_at = mg_shootout_contact + react;
    mg_shootout_dived = 1;
}

// The outcome when the ball reaches the goal line (from the globals, so a test can
// set up any kick): over / wide, saved, or a goal.
static uint8_t outcome(void) {
    if (mg_shootout_over)
        return mg_shootout_miss_kind == MISS_BAR ? R_BAR : mg_shootout_miss_kind == MISS_WIDE ? R_WIDE : R_OVER;
    if (!mg_shootout_dived) {
        // Your keeper never moved: it stands in the middle and stops what hits it.
        return mg_shootout_col == 1 ? R_SAVED : R_GOAL;
    }
    // A chip: caught by a keeper who stayed, over one who went.
    if (mg_shootout_chip) return mg_shootout_kguess == 1 ? R_SAVED : R_GOAL;
    if (mg_shootout_kguess != mg_shootout_col) return R_GOAL;
    // The CPU keeper went the right way at the wrong height.
    if (mg_shootout_kicker == KICK_YOU && mg_shootout_col != 1 && mg_shootout_kup != mg_shootout_row) return R_GOAL;
    uint8_t move = mg_shootout_kicker == KICK_YOU
                       ? cpu_keeper_move(mg_shootout_col, mg_shootout_row)
                       : your_keeper_move(mg_shootout_col, mg_shootout_row, mg_shootout_kup);
    return mg_shootout_dive_at + move <= mg_shootout_contact + mg_shootout_flight ? R_SAVED : R_GOAL;
}

// Your dive, keeping: the d-pad picks the side, A goes.
static void your_dive(void) {
    mg_shootout_kguess = (joy & J_LEFT) ? 0 : (joy & J_RIGHT) ? 2 : 1;
    mg_shootout_kup = (joy & J_UP) ? 1 : 0;
    mg_shootout_dive_at = mg_shootout_clock;
    mg_shootout_dived = 1;
    mg_shootout_kmove = your_keeper_move(mg_shootout_kguess, mg_shootout_kup, mg_shootout_kup);
    sfx_play(SFX_CATCH);
    // Too early (before the tell flashes), and the right way: the CPU sees you go and (mostly) switches.
    if (mg_shootout_contact < 0 && mg_shootout_runpos + mg_shootout_tell < mg_shootout_run &&
        mg_shootout_kguess == mg_shootout_col && (rand() & 3) != 0) {
        mg_shootout_switched = 1;
        mg_shootout_chip = 0;
        if (mg_shootout_col == 1) mg_shootout_col = (rand() & 1) ? 2 : 0;
        else mg_shootout_col = (rand() & 1) ? 2 - mg_shootout_col : 1;
        if ((rand() & 3) == 0) mg_shootout_col = 2 - mg_shootout_kguess == 1 ? 0 : 2 - mg_shootout_kguess;
    }
}

static uint8_t decided(void);
// Does the CPU's next kick matter: a miss, or a goal, would decide the shootout?
static uint8_t pressure_kick(void) {
    uint8_t p;
    mg_shootout_cpu_kicks++;
    p = decided();  // a miss decides it (you win)
    mg_shootout_cpu_goals++;
    p |= decided();  // a goal does (it wins)
    mg_shootout_cpu_goals--;
    mg_shootout_cpu_kicks--;
    return p;
}

// The CPU's plan for its kick: its favorite side mostly, the other, or the middle;
// now and then a chip.
static void cpu_plan(void) {
    uint8_t r = rand() & 15;
    if (r < 7) mg_shootout_col = mg_shootout_fav;
    else if (r < 12) mg_shootout_col = 2 - mg_shootout_fav;
    else mg_shootout_col = 1;
    mg_shootout_row = below(3) == 0 ? 1 : 0;
    // Off target now and then: more often when it matters.
    mg_shootout_pressure = pressure_kick();
    mg_shootout_miss = below(mg_shootout_pressure ? 5 : 14) == 0;
    mg_shootout_chip = !mg_shootout_miss && below(mg_shootout_cpu_kicks >= REGULATION ? 6 : 12) == 0;
    if (mg_shootout_chip) mg_shootout_col = 1, mg_shootout_row = 1;
    mg_shootout_run = 44 + (rand() & 15) + (rand() & 7);
    // The tell: REFLEX makes the aim cue flash earlier.
    mg_shootout_tell = 18 + lv(STAT_REFLEX);
    if (mg_shootout_tell > 34) mg_shootout_tell = 34;
    mg_shootout_switched = 0;
    // A stutter, one kick in four: it stops short of the tell to draw your dive.
    mg_shootout_runpos = mg_shootout_stut_t = mg_shootout_stut_len = 0;
    if ((rand() & 3) == 0) {
        int16_t at = (int16_t)mg_shootout_run - mg_shootout_tell - 4 - (rand() & 7);
        if (at >= 10) {
            mg_shootout_stut_at = (uint8_t)at;
            mg_shootout_stut_len = 18 + below(13);
        }
    }
}

// The CPU's flight time: quicker as the shootout goes on.
static void cpu_flight(void) {
    uint8_t ramp = mg_shootout_cpu_kicks > 4 ? 4 : mg_shootout_cpu_kicks;
    mg_shootout_flight = mg_shootout_chip ? CHIP_FLIGHT : 20 + (rand() & 3) - ramp;
    if (mg_shootout_miss) {
        mg_shootout_over = 1;
        // Low to a corner: wide; otherwise off the bar, or over (wide from a corner).
        if (mg_shootout_row == 0 && mg_shootout_col != 1) mg_shootout_miss_kind = MISS_WIDE;
        else if (rand() & 1) mg_shootout_miss_kind = MISS_BAR;
        else mg_shootout_miss_kind = mg_shootout_col == 1 ? MISS_OVER : MISS_WIDE;
    }
}

// After a kick: has the shootout been decided?
static uint8_t decided(void) {
    uint8_t yk = mg_shootout_you_kicks, ck = mg_shootout_cpu_kicks;
    uint8_t yg = mg_shootout_you_goals, cg = mg_shootout_cpu_goals;
    if (yk <= REGULATION && ck <= REGULATION) {
        uint8_t yleft = REGULATION - yk, cleft = REGULATION - ck;
        if (yg + yleft < cg || cg + cleft < yg) return 1;
        if (yk == REGULATION && ck == REGULATION) return yg != cg;
        return 0;
    }
    // Sudden death: after each pair of kicks.
    if (yk == ck) return yg != cg || yk >= MAX_ROUNDS;
    return 0;
}

static uint8_t cat(char *d, uint8_t n, const char *s) {
    while (*s) d[n++] = *s++;
    d[n] = 0;
    return n;
}
// "123" at d + n; returns the new length.
static uint8_t put_u16(char *d, uint8_t n, uint16_t v) {
    char t[5];
    uint8_t k = 0;
    do t[k++] = '0' + v % 10, v /= 10; while (v);
    while (k) d[n++] = t[--k];
    d[n] = 0;
    return n;
}

static void finish(void) {
    char *d = mg_detail;
    uint8_t n = 0;
    mg_won = mg_shootout_you_goals > mg_shootout_cpu_goals;
    // YOU 4 - 3 CAP
    d[n++] = 'Y', d[n++] = 'O', d[n++] = 'U', d[n++] = ' ';
    n = put_num(d, n, mg_shootout_you_goals);
    d[n++] = ' ', d[n++] = '-', d[n++] = ' ';
    n = put_num(d, n, mg_shootout_cpu_goals);
    d[n++] = ' ';
    cat(d, n, char_names[mg_shootout_rival]);
    // Your record: SAVES 2  BEST 3  SCORED 37 OF 46 (best and scored: all time)
    if (so_kicks > 900) so_kicks >>= 1, so_goals >>= 1;  // keeps the rate; the line short (3 digits)
    so_kicks += mg_shootout_you_kicks;
    so_goals += mg_shootout_you_goals;
    if (mg_shootout_saves > so_best_saves) so_best_saves = mg_shootout_saves;
    d = mg_detail2;
    n = cat(d, 0, "SAVES ");
    n = put_u16(d, n, mg_shootout_saves);
    n = cat(d, n, "  BEST ");
    n = put_u16(d, n, so_best_saves);
    n = cat(d, n, "  SCORED ");
    n = put_u16(d, n, so_goals);
    n = cat(d, n, " OF ");
    put_u16(d, n, so_kicks);
    mg_shootout_phase = P_DONE;
    mg_finish(mg_shootout_you_goals + mg_shootout_saves);
}

// --- drawing ---
static void stream_pose(uint8_t tile, const uint8_t *data, uint8_t bank, uint8_t wide) {
    uint8_t *dst = (uint8_t *)(0x8000u + ((uint16_t)tile << 4));
    gfx_vram_copy(dst, data, 128, bank);
    if (wide) gfx_vram_copy(dst + 128, data + 128, 128, bank);
}
static void actor_pose(uint8_t first, uint8_t tile, uint8_t cols, uint8_t mask,
                       int16_t x, int16_t y, uint8_t pal, uint8_t flip, uint8_t short_lower) {
    for (uint8_t c = 0; c < cols; c++) {
        uint8_t source = flip ? cols - 1 - c : c, n = first + (c << 1);
        uint8_t t = tile + (source << 2), prop = pal | (flip ? S_FLIPX : 0);
        if (mask & (1 << (source << 1))) mg_sprite(n, t, prop, x + (c << 3), y);
        else move_sprite(n, 0, 0);
        if (mask & (2 << (source << 1))) mg_sprite(n + 1, t + 2, prop, x + (c << 3), y + (short_lower ? 8 : 16));
        else move_sprite(n + 1, 0, 0);
    }
    if (first == 6 && cols == 2) mg_hide(10, 13);
}
static void ground_shadow(uint8_t n, int16_t x, int16_t feet) {
    mg_sprite(n, MG_T_SHADOW, SPR_PAL_UI, x - 4, feet - 4);
}
static void reaction(uint8_t keeper, uint8_t won, int16_t x, int16_t feet, uint8_t pal) {
    uint8_t t = mg_shootout_t + (mg_run == MG_RUN_OVER ? (uint8_t)mg_timer : 0);
    uint8_t phase = t >> 3;
    while (phase >= 6) phase -= 6;
    uint8_t pose = phase + (won ? 0 : 6);
    uint8_t *loaded = keeper ? &keeper_react_loaded : &shooter_react_loaded;
    uint8_t tile = keeper ? T_KEEPER_REACT : T_SHOOTER_REACT;
    uint8_t ch = keeper ? keeper_ch() : kicker_ch(), key = pose | (ch << 4);
    if (*loaded != key) {
        stream_pose(tile, react_tiles[ch] + ((uint16_t)pose << 7), react_bank(ch), 0);
        *loaded = key;
    }
    if (keeper) mg_shootout_keeper_reaction = pose;
    else mg_shootout_shooter_reaction = pose;
    ground_shadow(keeper ? OAM_KEEPER_SHADOW : OAM_SHOOTER_SHADOW, x, feet);
    actor_pose(keeper ? 6 : 2, tile, 2, 15, x - 8, feet - 23 - (won ? win_lift[phase] : 0), pal, 0, 1);
}
static void keeper_pose(uint8_t anim, int16_t x, int16_t y, uint8_t pal, uint8_t flip) {
    uint8_t ch = keeper_ch(), key = anim | (ch << 4);
    mg_shootout_keeper_anim = anim;
    if (keeper_loaded != key) {
        stream_pose(T_KEEPER, keeper_tiles[ch] + ((uint16_t)anim << 8), keeper_bank(ch), 1);
        keeper_loaded = key;
    }
    ground_shadow(OAM_KEEPER_SHADOW, x, KEEPER_FEET);
    actor_pose(6, T_KEEPER, 4, keeper_masks[ch][anim], x - 16, y, pal, flip, 1);
}
static void shooter_result(void) {
    reaction(0, mg_shootout_result == R_GOAL, shooter_x, shooter_feet,
             mg_shootout_kicker == KICK_YOU ? SPR_PAL_YOU : SPR_PAL_CPU);
}
static void draw_shooter(uint8_t frame, uint8_t flip) {
    mg_shootout_shooter_reaction = 255;
    ground_shadow(OAM_SHOOTER_SHADOW, shooter_x, shooter_feet);
    // The rival's back views are over the front views' tiles (chars_load_backs).
    mg_player(0, MG_FRAME(mg_shootout_kicker == KICK_YOU ? MG_VIEW_BACK : MG_VIEW_FRONT, frame), shooter_x, shooter_feet,
              mg_shootout_kicker == KICK_YOU ? SPR_PAL_YOU : SPR_PAL_CPU, flip);
}

// The keeper: standing ready, or on its way along the dive.
static void draw_keeper(void) {
    uint8_t pal = mg_shootout_kicker == KICK_YOU ? SPR_PAL_CPU : SPR_PAL_YOU;
    int16_t since = mg_shootout_clock - mg_shootout_dive_at;
    mg_shootout_keeper_anim = mg_shootout_keeper_reaction = 255;
    if (!mg_shootout_dived || since < 0) {
        // A little sway from side to side while it waits.
        int8_t sway = ((uint8_t)mg_shootout_clock & 32) ? 1 : -1;
        uint8_t rise = 0, ph = mg_shootout_phase;
        if (ph == P_INTRO || ph == P_AIM || ph == P_POWER) sway = 0;
        // The CPU keeper's lean in your run-up: toward its guess, up on its toes for
        // a high one. REFLEX: earlier, and further.
        mg_shootout_lean = 0;
        if (mg_shootout_kicker == KICK_YOU && mg_shootout_lean_from &&
            ((ph == P_RUNUP && RUNUP_FRAMES - mg_shootout_t <= mg_shootout_lean_from) || ph == P_FLIGHT)) {
            uint8_t amp = 2 + (lv(STAT_REFLEX) >> 2);
            if (amp > 5) amp = 5;
            sway = mg_shootout_lean_col == 0 ? -(int8_t)amp : mg_shootout_lean_col == 2 ? (int8_t)amp : 0;
            mg_shootout_lean = sway;
            rise = mg_shootout_kup ? 2 : 0;
        }
        if (ph == P_RESULT && mg_shootout_t >= 46) reaction(1, mg_shootout_result != R_GOAL, 80, KEEPER_FEET, pal);
        else {
            keeper_pose(0, 80 + sway, KEEPER_FEET - 23 - rise, pal, 0);
            mg_shootout_keeper_anim = 255;
        }
        return;
    }
    uint8_t m = mg_shootout_kmove ? mg_shootout_kmove : 1;
    uint8_t k = since >= m ? m : (uint8_t)since;  // 0 .. m
    uint16_t frac = k == m ? 256 : ((uint16_t)k * recip[m]) >> 4;
    uint8_t col = mg_shootout_kguess, up = mg_shootout_kup;
    if (col == 1) {
        if (mg_shootout_phase == P_RESULT && mg_shootout_t >= 46) {
            reaction(1, mg_shootout_result != R_GOAL, 80, KEEPER_FEET, pal);
            return;
        }
        uint8_t lift = up ? (uint8_t)((23 * frac) >> 8) : 0;
        if (mg_shootout_phase == P_RESULT && mg_shootout_t > 30) lift = 0;
        keeper_pose(0, 80, KEEPER_FEET - 23 - lift, pal, 0);
        mg_shootout_keeper_anim = 255;
        return;
    }
    // The full-extension hand meets the existing shot target. The body travels
    // behind it; mirroring the source's rightward dive also mirrors this anchor.
    int16_t end_x = col_x[col] + (col == 0 ? (up ? 10 : 11) : -(up ? 9 : 10));
    int16_t x = 80 + (int16_t)(((end_x - 80) * (int16_t)frac) >> 8);
    int16_t end_y = up ? MG_SHOOTOUT_BG_KEEPER_HIGH_TOP : MG_SHOOTOUT_BG_KEEPER_LOW_TOP;
    int16_t start_y = KEEPER_FEET - 23;
    int16_t y = start_y + (int16_t)(((end_y - start_y) * (int16_t)frac) >> 8);
    uint8_t pose = frac >> 6;
    if (mg_shootout_phase == P_RESULT) {
        uint8_t t = mg_shootout_t;
        if (t >= 46) {
            reaction(1, mg_shootout_result != R_GOAL, end_x, KEEPER_FEET, pal);
            return;
        }
        if (t >= 34) pose = 7;
        else if (t >= 22) pose = 6;
        else if (t >= 10) pose = 5;
        if (t > 10) {
            uint8_t drop = t - 10, fall = start_y - end_y;
            if (drop > fall) drop = fall;
            y += drop;
        }
    }
    uint8_t anim = pose + (up ? 8 : 0);
    keeper_pose(anim, x, y, pal, col == 0);
}

static void draw_ball(void) {
    mg_ball(mg_shootout_bx >> 4, mg_shootout_by >> 4, mg_shootout_bz >> 4, mg_shootout_phase >= P_FLIGHT,
            mg_shootout_kicker == KICK_YOU && mg_shootout_flight <= T_SWEET && mg_shootout_phase == P_FLIGHT
                ? SPR_PAL_POWER
                : SPR_PAL_BALL);
}

static void draw_aim(uint8_t on) {
    if (!on || (mg_shootout_phase == P_AIM && ((uint8_t)mg_timer & 8))) {  // (mg_timer: mg_shootout_t stops at 255)
        move_sprite(OAM_AIM, 0, 0);
        return;
    }
    mg_sprite(OAM_AIM, MG_T_AIM, SPR_PAL_UI, col_x[mg_shootout_col] - 4,
              GOAL_LINE - row_z[mg_shootout_row] - 8);
}

// --- the phases ---
static void ball_on_spot(void) {
    mg_shootout_bx = SPOT_X << 4;
    mg_shootout_by = SPOT_Y << 4;
    mg_shootout_bz = 0;
    mg_shootout_bvx = mg_shootout_bvy = mg_shootout_bvz = 0;
}

static void begin_kick(void) {
    mg_shootout_kicker = mg_shootout_you_kicks == mg_shootout_cpu_kicks ? KICK_YOU : KICK_CPU;
    mg_shootout_phase = P_INTRO;
    mg_shootout_t = 0;
    mg_shootout_result = R_NONE;
    mg_shootout_dived = 0;
    mg_shootout_dive_at = 0;
    mg_shootout_over = 0;
    mg_shootout_clock = 0;
    mg_shootout_contact = -1;
    mg_shootout_col = 1;
    mg_shootout_row = 0;
    mg_shootout_power = 0;
    mg_shootout_power_sub = 0;
    mg_shootout_power_up = 1;
    mg_shootout_kup = 0;
    mg_shootout_chip = mg_shootout_late = 0;
    mg_shootout_lean_from = 0;
    mg_shootout_lean = 0;
    mg_shootout_wobble = 0;
    mg_shootout_stut_len = 0;
    mg_shootout_runpos = 0;
    ball_on_spot();
    banner_hide();
    meter_show(0);
    move_sprite(OAM_AIM, 0, 0);
    if (mg_shootout_kicker == KICK_CPU) cpu_plan();
    shooter_x = 62;
    shooter_feet = 150;
    marks_draw();
}

// Launch the ball at its target: velocity over the flight's frames.
static void launch(void) {
    int16_t tx = col_x[mg_shootout_col], tz = row_z[mg_shootout_row];
    if (mg_shootout_over) {
        uint8_t k = mg_shootout_miss_kind;
        if (k == MISS_BAR) tz = BAR_Z;
        else if (k == MISS_OVER) tz = OVER_Z;
        else tx = mg_shootout_col == 0 ? WIDE_L : WIDE_R;  // MISS_WIDE: at its height, past the post
    }
    mg_shootout_contact = mg_shootout_clock;
    mg_shootout_bvx = per_frame(tx - SPOT_X, mg_shootout_flight);
    mg_shootout_bvy = per_frame(GOAL_LINE - SPOT_Y, mg_shootout_flight);
    mg_shootout_bvz = mg_shootout_chip ? CHIP_VZ : per_frame(tz, mg_shootout_flight);
    mg_shootout_phase = P_FLIGHT;
    mg_shootout_t = 0;
    sfx_play(mg_shootout_kicker == KICK_YOU && mg_shootout_flight <= T_SWEET ? SFX_POWER : SFX_KICK);
}

static void update_intro(void) {
    // The kicker walks up behind the ball.
    if (shooter_feet > 132) shooter_feet--;
    draw_shooter(shooter_feet > 132 ? ((mg_shootout_t & 8) ? MG_F_RUN_A : MG_F_RUN_B) : MG_F_STAND, 0);
    if (mg_shootout_t == 1) sfx_play(SFX_WHISTLE);
    if (mg_shootout_t >= INTRO_FRAMES) {
        shooter_feet = 132;
        mg_shootout_t = 0;
        if (mg_shootout_kicker == KICK_YOU) {
            mg_shootout_phase = P_AIM;
            meter_show(1);
        } else {
            mg_shootout_phase = P_CPURUN;
            shooter_feet = 150;
        }
    }
}

static void update_aim(void) {
    uint8_t p = joy_pressed;
    if ((p & J_LEFT) && mg_shootout_col > 0) mg_shootout_col--, sfx_play(SFX_TOUCH);
    if ((p & J_RIGHT) && mg_shootout_col < 2) mg_shootout_col++, sfx_play(SFX_TOUCH);
    if ((p & J_UP) && !mg_shootout_row) mg_shootout_row = 1, sfx_play(SFX_TOUCH);
    if ((p & J_DOWN) && mg_shootout_row) mg_shootout_row = 0, sfx_play(SFX_TOUCH);
    draw_shooter(MG_F_STAND, 0);
    draw_aim(1);
    if (p & J_A) {
        mg_shootout_phase = P_POWER;
        mg_shootout_t = 0;
        mg_shootout_power = 0;
        mg_shootout_power_sub = 0;
        mg_shootout_power_up = 1;
        // Sudden death: the meter wobbles, more each round; POWER steadies it.
        if (mg_shootout_you_kicks >= REGULATION) {
            uint8_t a = 2 + ((mg_shootout_you_kicks - REGULATION) << 1), steady = lv(STAT_POWER) >> 2;
            if (a > 8) a = 8;
            mg_shootout_wobble = a > steady ? a - steady : 0;
        }
        sfx_play(SFX_TOUCH);
    }
}

static void update_power(void) {
    // The meter sweeps up and down: slower with POWER.
    uint8_t lv_p = lv(STAT_POWER);
    uint8_t step = lv_p < 24 ? 40 - lv_p : 16;
    if (mg_shootout_power_up) {
        mg_shootout_power_sub += step;
        if (mg_shootout_power_sub >= (METER_MAX << 4)) mg_shootout_power_sub = METER_MAX << 4, mg_shootout_power_up = 0;
    } else {
        if (mg_shootout_power_sub <= step) mg_shootout_power_sub = 0, mg_shootout_power_up = 1;
        else mg_shootout_power_sub -= step;
    }
    {
        int16_t p = mg_shootout_power_sub >> 4;
        if (mg_shootout_wobble) {
            // A triangle wave either side, 16 frames round.
            uint8_t w = (uint8_t)mg_timer & 15;  // (mg_timer runs on: mg_shootout_t stops at 255)
            int8_t tri = (int8_t)((w < 8 ? w : 15 - w) << 1) - 7;  // -7 .. 7
            p += (tri * (int8_t)mg_shootout_wobble) >> 3;
            if (p < 0) p = 0;
            if (p > METER_MAX) p = METER_MAX;
        }
        mg_shootout_power = (uint8_t)p;
    }
    draw_shooter(MG_F_READY, 0);
    draw_aim(1);
    meter_show(1);
    if (joy_pressed & J_A) {
        // Lock it: the run-up, then the kick. DOWN held: a chip down the middle.
        if (joy & J_DOWN) {
            mg_shootout_chip = 1;
            mg_shootout_col = mg_shootout_row = 1;
            mg_shootout_over = 0;
            mg_shootout_flight = CHIP_FLIGHT;
        } else {
            shot_from_power();
        }
        cpu_keeper_guess();
        mg_shootout_phase = P_RUNUP;
        mg_shootout_t = 0;
        shooter_feet = 146;
        if (mg_shootout_power >= mg_shootout_sweet_lo && mg_shootout_power <= SWEET_TOP) sfx_play(SFX_CHARGE);
        else sfx_play(SFX_TOUCH);
    } else if (joy_pressed & J_B) {
        mg_shootout_phase = P_AIM;
        mg_shootout_t = 0;
        mg_shootout_power = 0;
        mg_shootout_power_sub = 0;
        meter_show(1);
    }
}

static void update_runup(void) {
    uint8_t t = mg_shootout_t;
    // Seen the keeper lean? LEFT or RIGHT switches your aim, once: late, and slower.
    if (!mg_shootout_late && !mg_shootout_chip && (joy_pressed & (J_LEFT | J_RIGHT))) {
        uint8_t c = mg_shootout_col;
        if ((joy_pressed & J_LEFT) && c > 0) c--;
        else if ((joy_pressed & J_RIGHT) && c < 2) c++;
        if (c != mg_shootout_col) {
            mg_shootout_col = c;
            mg_shootout_late = 1;
            mg_shootout_flight += LATE_FRAMES;
            if (mg_shootout_flight <= T_SWEET) mg_shootout_flight = T_SWEET + 1;  // no fire on it
            sfx_play(SFX_TOUCH);
        }
    }
    draw_aim(0);
    if (t < RUNUP_FRAMES) {
        // From behind and to the left, up to the ball.
        shooter_feet = 146 - ((t * 11) >> 4);
        shooter_x = 58 + ((t * 7) >> 4);
        draw_shooter((t & 4) ? MG_F_RUN_A : MG_F_RUN_B, 0);
        return;
    }
    draw_shooter(MG_F_KICK, 0);
    meter_show(0);
    launch();
    cpu_keeper_commit();
    // The keeper learns from this one after it's gone.
    mg_shootout_hist[mg_shootout_col]++;
    mg_shootout_hist_row[mg_shootout_row]++;
    mg_shootout_last_col = mg_shootout_col;
    mg_shootout_last_row = mg_shootout_row;
}

static void update_cpurun(void) {
    uint8_t stutter = 0;
    // A stutter: it stops in its run for a moment.
    if (mg_shootout_stut_len && mg_shootout_runpos == mg_shootout_stut_at && mg_shootout_stut_t < mg_shootout_stut_len)
        mg_shootout_stut_t++, stutter = 1;
    else if (mg_shootout_runpos < mg_shootout_run) mg_shootout_runpos++;
    int16_t left = (int16_t)mg_shootout_run - mg_shootout_runpos;  // run-up frames to the kick
    uint8_t t = (uint8_t)mg_shootout_runpos;
    int16_t x, feet;
    uint8_t flip = 0;
    if (!mg_shootout_dived && (joy_pressed & J_A)) your_dive();
    // Straight up from behind: x 58 -> 70, feet 150 -> 128.
    {
        int16_t done = mg_shootout_runpos;
        int16_t run = mg_shootout_run;
        // feet: 22 px over the run; x: 12 px. (run <= 66: 22 * 66 fits easily.)
        int16_t f = done * 22, g = done * 12;
        // f / run without dividing: subtract.
        int16_t fy = 0, gx = 0;
        while (f >= run) f -= run, fy++;
        while (g >= run) g -= run, gx++;
        feet = 150 - fy;
        x = 58 + gx;
    }
    // The tell: flashes a target warning reticle in the goal corner + kicker leans into the shot!
    if (left <= (int16_t)mg_shootout_tell) {
        if (left == (int16_t)mg_shootout_tell) sfx_play(SFX_TOUCH);
        uint8_t cpal = (t & 2) ? SPR_PAL_POWER : SPR_PAL_UI;
        mg_sprite(OAM_AIM, MG_T_AIM, cpal, col_x[mg_shootout_col] - 4,
                  GOAL_LINE - row_z[mg_shootout_row] - 8);
        if (mg_shootout_col != 1) {
            uint8_t e = mg_shootout_tell - (uint8_t)left;
            uint8_t amp = 6 + (lv(STAT_REFLEX) >> 2);
            uint8_t off = (e + 1) >> 1;
            if (off > amp) off = amp;
            if (mg_shootout_col == 2) x -= off;
            else x += off;
            flip = mg_shootout_col == 0;
        }
    } else {
        move_sprite(OAM_AIM, 0, 0);
    }
    shooter_x = (uint8_t)x;
    shooter_feet = (uint8_t)feet;
    draw_shooter(left <= 2 ? MG_F_KICK : stutter ? MG_F_READY : (t & 4) ? MG_F_RUN_A : MG_F_RUN_B, flip);
    if (left <= 0) {
        move_sprite(OAM_AIM, 0, 0);
        cpu_flight();
        launch();
    }
}

static void update_flight(void) {
    // You may still dive after the kick, keeping.
    if (mg_shootout_kicker == KICK_CPU && !mg_shootout_dived && (joy_pressed & J_A)) your_dive();
    // The CPU keeper's dive starts after its reaction.
    if (mg_shootout_kicker == KICK_YOU && mg_shootout_clock == mg_shootout_dive_at && mg_shootout_kguess != 1)
        sfx_play(SFX_CATCH);
    mg_shootout_bx += mg_shootout_bvx;
    mg_shootout_by += mg_shootout_bvy;
    mg_shootout_bz += mg_shootout_bvz;
    if (mg_shootout_chip) mg_shootout_bvz -= CHIP_G;  // it drops in
    if (mg_shootout_t >= mg_shootout_flight) {
        uint8_t r = outcome();
        mg_shootout_result = r;
        mg_shootout_phase = P_RESULT;
        mg_shootout_t = 0;
        if (r == R_GOAL) {
            // Snap into the net; it drops to the net's floor.
            mg_shootout_bx = col_x[mg_shootout_col] << 4;
            mg_shootout_by = (GOAL_LINE - 4) << 4;
            mg_shootout_bz = (row_z[mg_shootout_row] - 0) << 4;
            mg_shootout_bvx = 0, mg_shootout_bvy = 0, mg_shootout_bvz = 0;
            sfx_play(SFX_GOAL);
        } else if (r == R_SAVED) {
            // Palmed away: back out and to the side.
            mg_shootout_bvx = mg_shootout_col == 0 ? -20 : mg_shootout_col == 2 ? 20 : ((rand() & 1) ? 14 : -14);
            mg_shootout_bvy = 18;
            mg_shootout_bvz = 24;
            sfx_play(SFX_PARRY);
        } else {
            // A miss: off the bar it comes back out and drops; over, it loops onto
            // the roof net; wide, it carries on past the post and falls.
            if (r == R_BAR) {
                mg_shootout_bvx >>= 2;
                mg_shootout_bvy = 12;  // back toward us
                mg_shootout_bvz = 14;
                sfx_play(SFX_PARRY);
            } else {
                if (r == R_OVER) mg_shootout_bvx >>= 2, mg_shootout_bvy = -4, mg_shootout_bvz = 10;
                else mg_shootout_bvx >>= 3, mg_shootout_bvy = -6, mg_shootout_bvz = mg_shootout_bvz > 8 ? 8 : mg_shootout_bvz;
                sfx_play(SFX_BOARD);
            }
        }
        if (mg_shootout_kicker == KICK_YOU) {
            mg_shootout_marks_you[mg_shootout_you_kicks] = r == R_GOAL ? MARK_GOAL : MARK_MISS;
            mg_shootout_you_kicks++;
            if (r == R_GOAL) mg_shootout_you_goals++;
            banner_show(r == R_GOAL ? (mg_shootout_chip ? "CHIP!" : "GOAL!") : r == R_SAVED ? "SAVED!" : r == R_BAR ? "BAR!" : r == R_WIDE ? "WIDE!" : "OVER!",
                        r == R_GOAL ? SPR_PAL_POWER : SPR_PAL_CPU);
        } else {
            mg_shootout_marks_cpu[mg_shootout_cpu_kicks] = r == R_GOAL ? MARK_GOAL : MARK_MISS;
            mg_shootout_cpu_kicks++;
            if (r == R_GOAL) mg_shootout_cpu_goals++;
            if (r == R_SAVED) mg_shootout_saves++;
            banner_show(r == R_GOAL ? (mg_shootout_chip ? "CHIP!" : "GOAL!") : r == R_SAVED ? "SAVED!" : r == R_BAR ? "BAR!" : r == R_WIDE ? "WIDE!" : "OVER!",
                        r == R_GOAL ? SPR_PAL_CPU : SPR_PAL_YOU);
        }
        marks_draw();
    }
}

static void update_result(void) {
    uint8_t r = mg_shootout_result;
    if (r == R_GOAL) {
        // Drop to the floor of the net.
        if (mg_shootout_bz > 0) {
            mg_shootout_bvz -= 3;
            mg_shootout_bz += mg_shootout_bvz;
            if (mg_shootout_bz < 0) mg_shootout_bz = 0;
        }
    } else {
        mg_shootout_bx += mg_shootout_bvx;
        mg_shootout_by += mg_shootout_bvy;
        mg_shootout_bz += mg_shootout_bvz;
        mg_shootout_bvz -= 2;
        // It bounces on the court, or (over the bar) on the goal's roof net.
        int16_t floor = 0;
        if (r == R_OVER) {
            floor = ROOF_Z << 4;
            if (mg_shootout_by < (ROOF_BACK << 4)) mg_shootout_by = ROOF_BACK << 4, mg_shootout_bvy = 0;
        }
        if (mg_shootout_bz < floor) {
            mg_shootout_bz = floor;
            mg_shootout_bvz = (-mg_shootout_bvz) >> 1;
            if (mg_shootout_bvz < 10) mg_shootout_bvz = 0;  // at rest
            mg_shootout_bvx >>= 1;
            mg_shootout_bvy >>= 1;
        }
    }
    // Keep the ball on the screen's sprites only while it's there.
    if (mg_shootout_bx < 0 || mg_shootout_bx > (168 << 4) || mg_shootout_bz > (100 << 4)) {
        mg_shootout_bvx = mg_shootout_bvy = mg_shootout_bvz = 0;
        mg_shootout_by = -1 << 4;  // hides the shadow
        mg_shootout_bz = 0;
        mg_shootout_bx = -16 << 4;
    }
    // Where the CPU keeper guessed, once it's back up (its dive fills the line before
    // that): learn how it reads you.
    if (mg_shootout_kicker == KICK_YOU && mg_shootout_t >= 46 && (mg_shootout_t & 4))
        mg_sprite(OAM_CURSOR, MG_T_AIM, SPR_PAL_CPU, col_x[mg_shootout_kguess] - 4,
                  GOAL_LINE - row_z[mg_shootout_kup] - 8);
    else move_sprite(OAM_CURSOR, 0, 0);
    // The kicker celebrates or hangs its head.
    shooter_result();
    if (mg_shootout_t >= RESULT_FRAMES) {
        banner_hide();
        if (decided()) finish();
        else begin_kick();
    }
}

// --- the entry points ---
// The brief card's line: the next rival (one of the other three), and its style.
void mg_shootout_brief(char *buf) BANKED {
    uint8_t you = pl_char[SIDE_YOU] & 3, r = mg_shootout_rival;
    do r = (r + 1) & 3; while (r == you);
    mg_shootout_rival = r;
    uint8_t n = cat(buf, 0, "VS ");
    n = cat(buf, n, char_names[r]);
    n = cat(buf, n, ": ");
    cat(buf, n, styles[r]);
}

void mg_shootout_enter(void) BANKED {
    keeper_loaded = shooter_react_loaded = keeper_react_loaded = 255;
    mg_shootout_you_ch = pl_char[SIDE_YOU] & 3;
    mg_shootout_rival &= 3;
    if (mg_shootout_rival == mg_shootout_you_ch) mg_shootout_rival = (mg_shootout_rival + 1) & 3;
    chars_load_backs(mg_shootout_you_ch, mg_shootout_rival);
    mg_shootout_keeper_anim = mg_shootout_keeper_reaction = mg_shootout_shooter_reaction = 255;
    banked_memcpy(pal_base_bg, mg_shootout_bg_palette,
                  MG_SHOOTOUT_BG_PALETTE_COUNT * 4 * sizeof(uint16_t), BANK(mg_shootout_bg));
    memcpy(&pal_base_obj[PAL_MARKS << 2], marks_pal, sizeof(marks_pal));
    memcpy(&pal_base_obj[PAL_METER << 2], meter_pal, sizeof(meter_pal));
    mg_load_bg(mg_shootout_bg_tiles, MG_SHOOTOUT_BG_TILE_COUNT, mg_shootout_bg_map, mg_shootout_bg_attr,
               MG_SHOOTOUT_BG_MAP_W, MG_SHOOTOUT_BG_MAP_H, BANK(mg_shootout_bg));
    mg_load_spr(mg_shootout_spr_tiles, MG_SHOOTOUT_SPR_TILE_COUNT, BANK(mg_shootout_spr));
    mg_shootout_you_goals = mg_shootout_cpu_goals = 0;
    mg_shootout_you_kicks = mg_shootout_cpu_kicks = 0;
    mg_shootout_saves = 0;
    memset(mg_shootout_marks_you, 0, sizeof(mg_shootout_marks_you));
    memset(mg_shootout_marks_cpu, 0, sizeof(mg_shootout_marks_cpu));
    memset(mg_shootout_hist, 0, sizeof(mg_shootout_hist));
    memset(mg_shootout_hist_row, 0, sizeof(mg_shootout_hist_row));
    mg_shootout_last_col = 255;
    mg_shootout_fav = (rand() & 1) ? 2 : 0;
    {
        uint8_t bonus = (lv(STAT_POWER) - 1) >> 1;
        mg_shootout_sweet_lo = bonus > 14 ? SWEET_BOTTOM - 14 : SWEET_BOTTOM - bonus;
    }
    hud_shown = 0xFF;
    begin_kick();
    shooter_feet = 132;
    draw_shooter(MG_F_STAND, 0);
    draw_keeper();
    draw_ball();
}

void mg_shootout_update(void) BANKED {
    if (mg_run == MG_RUN_READY) {
        draw_shooter(MG_F_STAND, 0);
        draw_keeper();
        draw_ball();
        return;
    }
    if (mg_run == MG_RUN_OVER) {
        shooter_result();
        draw_keeper();
        draw_ball();
        return;
    }
    hud_update();
    if (mg_shootout_t < 255) mg_shootout_t++;
    switch (mg_shootout_phase) {
        case P_INTRO: update_intro(); break;
        case P_AIM: update_aim(); break;
        case P_POWER: update_power(); break;
        case P_RUNUP: update_runup(); break;
        case P_CPURUN: update_cpurun(); break;
        case P_FLIGHT: update_flight(); break;
        case P_RESULT: update_result(); break;
    }
    if (mg_shootout_phase == P_CPURUN || mg_shootout_phase == P_FLIGHT || mg_shootout_phase == P_RESULT ||
        mg_shootout_phase == P_RUNUP)
        mg_shootout_clock++;
    if (mg_shootout_phase != P_DONE) {
        draw_keeper();
        draw_ball();
    }
}
