#pragma bank 255
// The mini games on the match (play_mini.h): BALL MACHINE, KEEPY-UPPY (alone), WALL RALLY (squash against the CPU, or alone), TARGET WALL. The players, their strikes, slides and
// aim, the ball and its rules are the match's (play.c); here only what each game
// adds: its art, the machine's feeds, the wall's panels, the scores, the clock, the
// HUD row, and the end.
//
// The wall stands on the net's line, its tin as high as the net: a ball under it is
// in the net, by the match's rule. Serves and drives meet the wall 13-26 px up (the
// bottom row of panels), lobs 43 (the top row): build/scratch/netz.mjs.
#include <gb/gb.h>
#include <gb/cgb.h>
#include <string.h>
#include <rand.h>
#include "gfx.h"
#include "game.h"
#include "input.h"
#include "sfx.h"
#include "state.h"
#include "minigame.h"
#include "progress.h"
#include "futnet_core.h"
#include "proj.h"
#include "play_mini.h"
#include "play_draw.h"
#include "wall_pitch.h"
#include "mg_machine_spr.h"
#include "play_rings.h"

extern uint8_t rally_n;  // touches this point (play.c)
extern uint8_t ball_flight, flight_frame, ball_trail, ball_serve, serve_box, ball_netted;
extern uint8_t pl_oam[2];  // play_draw.c

uint8_t play_mode;  // PM_*: 0, the match, everywhere else

// --- watchable state ---
uint16_t wall_points;     // the score so far (BALL MACHINE, TARGET WALL, solo rally)
uint8_t wall_mult;        // TARGET WALL: a lit hit scores this (+1 on fire); up to WALL_MULT_MAX
uint8_t wall_hits;        // lit panels hit; the machine's balls returned in
uint8_t wall_shots;       // balls that reached the wall from you; the machine's balls
uint8_t wall_time;        // seconds left (TARGET WALL)
uint8_t wall_tick;        // frames into this second
uint8_t wall_misses;      // solo rally, the machine: misses (MINI_LIVES end it)
uint8_t wall_streak;      // rebounds in a row (solo), or touches this point (squash)
uint8_t wall_best;        // the best of them
uint8_t wall_lit;         // the lit panel (row * 3 + col: 0-2 top, 3-5 bottom; WALL_NO_PANEL in a flash)
uint8_t wall_hit_panel;   // the panel the ball last met (WALL_NO_PANEL: none)
uint8_t wall_flash;       // frames left of a hit panel's flash
uint8_t wall_flash_panel;
uint16_t wall_lit_age;    // frames the lit panel has been lit
uint8_t machine_x;        // court px: the machine, along the far baseline
uint8_t machine_wait;     // frames to its next ball (0: not counting)
uint8_t ring_x, ring_y;   // court px: the gold ring in the far half (3 points in it)
uint8_t ring_judged;      // your return's first bounce over there seen
uint8_t ring_hit;         // ... in the ring
// The drills (mg_id MG_DRILL: the machine's, a skill each; minigame.c has their cards).
#define DRILL_RETURN 0
#define DRILL_AIM 1
#define DRILL_POWER 2
#define DRILL_POP 3
#define DRILL_SERVE 4
#define DRILL_RINGS 5
#define DRILL_SLAM 6
#define DRILL_DEFEND 7
extern uint8_t sp_try[MAX_PLAYERS];  // play.c: your one try at a power slam
uint8_t drill_serve, drill_rings;
uint8_t drill_move;       // your last strike's MOVE_*
uint8_t drill_nice;       // ... a NICE! serve
uint8_t drill_gold;       // ... the power slam
uint8_t drill_count;      // done so far
uint8_t drill_goal;       // to pass
uint8_t drill_target;     // DRILL_AIM: the side to land it (0 left, 2 right)
uint8_t drill_fire;       // your last strike: on fire
uint8_t drill_aim;        // ... the way held (0 left, 1 neither, 2 right)
uint8_t drill_seen;       // your strikes seen (pl_shots)
uint8_t drill_landed;     // your return's first bounce over there seen
int16_t drill_land_x;     // ... where (court px)
static const uint8_t drill_goals[DRILL_COUNT] = {3, 4, 2, 3, 2, 4, 2, 2};
static uint8_t shown[4];
static uint16_t shown_points;

#define WALL_RALLY_TO 5   // squash: first to 5
#define JUGGLE_SIDE 6     // SUB a frame: a touch with the d-pad held that way
#define MINI_LIVES 3      // solo rally, the machine: three misses
#define MINI_GOAL 50      // a point's pause alone (the match's is 110)
#define WALL_SECONDS 60   // TARGET WALL's clock
#define WALL_LATE 40      // from here on a lit panel left too long moves on
#define WALL_MULT_MAX 4
#define WALL_NO_PANEL 0xFF
#define FLASH_FRAMES 24
// A panel's court x at the wall (screen 56 and 104 at its scale, 119/128) and its
// height there (the ball's middle drawn at map row 78 - z): tools/tile-art.mjs
// WALL_PANEL_TY / _TX.
#define COL_X1 54
#define COL_X2 106
#define ROW_BOT_Z0 10     // map rows 48-68 (to the tin's top)
#define ROW_BOT_Z1 30
#define ROW_TOP_Z0 39     // map rows 24-39
#define ROW_TOP_Z1 54
#define PAN_UNLIT PLAY_PAL_WALL
#define PAN_LIT PLAY_PAL_PANEL
static const uint8_t panel_ty[2] = {3, 6}, panel_th[2] = {2, 3};  // top, bottom: tile rows, how many
static uint8_t panel_tiles[5][18];  // the panels' map rows (3-4, 6-8; columns 1-18)

// The machine (tools/art/mg_machine.mjs SPR: a 24 x 16 turret, three 8x16 columns,
// straight on, then turned): its tiles in sprite tiles free in a match.
#define S_MACHINE 176     // 12 tiles: past the bursts' 160-175, before the slides' 192
#define MACHINE_Y (-4)    // court px: just behind the far baseline
#define MACHINE_Z 6       // its barrel's height
#define MACHINE_WAIT 40   // frames between a ball's end and the next
#define OAM_RING 33       // the hidden CPU's slide sprites: the ring's two halves
#define S_RING 28         // play_draw.c's slam ring

// --- the art ---
static const uint16_t wall_pal[4] = {RGB8(216, 220, 228), RGB8(112, 120, 148), RGB8(200, 44, 56), RGB8(252, 252, 252)};
static const uint16_t panel_pal[4] = {RGB8(255, 212, 48), RGB8(112, 120, 148), RGB8(200, 44, 56), RGB8(255, 252, 220)};
#define LIT_FACE RGB8(255, 212, 48)
#define LIT_BLINK RGB8(255, 248, 196)
#define HIT_FACE RGB8(40, 224, 112)
extern uint16_t pal_bg[PAL_COUNT * 4];
extern volatile uint8_t pal_dirty;
static void lit_color(uint16_t c) {
    pal_base_bg[PAN_LIT * 4] = c;
    pal_bg[PAN_LIT * 4] = c;
    pal_dirty = 1;
}

void wall_load(void) BANKED {
    uint8_t buf[WALL_PITCH_MAP_W * WALL_PITCH_MAP_H];
    banked_bkg_data(SCENE_TILES, WALL_PITCH_TILE_COUNT, wall_pitch_tiles, BANK(wall_pitch));
    banked_memcpy(buf, wall_pitch_map, sizeof(buf), BANK(wall_pitch));
    set_bkg_tiles(0, 0, WALL_PITCH_MAP_W, WALL_PITCH_MAP_H, buf);
    for (uint8_t r = 0; r < 5; r++)
        memcpy(panel_tiles[r], buf + (r < 2 ? 3 + r : 4 + r) * WALL_PITCH_MAP_W + 1, 18);
    banked_memcpy(buf, wall_pitch_attr, sizeof(buf), BANK(wall_pitch));
    VBK_REG = 1;
    set_bkg_tiles(0, 0, WALL_PITCH_MAP_W, WALL_PITCH_MAP_H, buf);
    VBK_REG = 0;
    for (uint8_t k = 0; k < 4; k++) {
        pal_base_bg[PLAY_PAL_WALL * 4 + k] = wall_pal[k];
        pal_base_bg[PLAY_PAL_PANEL * 4 + k] = panel_pal[k];
    }
}

// --- the panels (TARGET WALL) ---
static void set_panel(uint8_t p, uint8_t pal) {
    uint8_t row = p >= 3, col = (uint8_t)((row ? p - 3 : p) * 6);
    for (uint8_t r = 0; r < panel_th[row]; r++) {
        uint8_t *b = gfx_strip_attr(1 + col, panel_ty[row] + r, 0, 6);
        memcpy(b, &panel_tiles[(row << 1) + r][col], 6);
        memset(b + STRIP_MAX_LEN, pal, 6);
    }
}
static void light_new(void) {
    uint8_t old = wall_lit == WALL_NO_PANEL ? wall_flash_panel : wall_lit, n;
    do n = (uint8_t)rand() & 7; while (n >= 6 || n == old);
    if (wall_lit != WALL_NO_PANEL) set_panel(wall_lit, PAN_UNLIT);
    wall_lit = n;
    wall_lit_age = 0;
    lit_color(LIT_FACE);
    set_panel(n, PAN_LIT);
}
static void panels_update(void) {
    if (wall_flash) {
        if (!--wall_flash) {
            set_panel(wall_flash_panel, PAN_UNLIT);
            light_new();
        }
        return;
    }
    wall_lit_age++;
    // Late on, a lit panel left too long moves on (not with a shot on its way to it).
    uint16_t limit = wall_time <= WALL_LATE ? 120 + ((uint16_t)wall_time << 2) : 0xFFFF;
    if (wall_lit_age >= limit && !(last_touch == SIDE_YOU && ball_vy < 0)) {
        light_new();
        sfx_play(SFX_TOUCH);
    }
    uint8_t rate = limit != 0xFFFF && wall_lit_age + 60 >= limit ? 4 : 16;  // blinking, faster its last second
    if (!((uint8_t)wall_lit_age & (rate - 1))) lit_color((uint8_t)wall_lit_age & rate ? LIT_BLINK : LIT_FACE);
}

// --- the ball at the wall (PM_WALL: play.c, as it comes back) ---
// The rally's rebound, as an opponent's shot: not straight back off the wall (stood in
// the one spot, a plain A came back to it forever) but to a spot away from where you
// are, further the longer the rally: 16 px off to start, 64 by rally 24, and a bit
// either side of that; the other way if that's off the court. Its pace across lands
// it there as it gets back to your line (play.c flips it, three quarters as fast). A
// division: only as it meets the wall. Not the serve's: it has its box to land in.
#define RETURN_MIN 16
#define RETURN_MAX 64
static void wall_return(int16_t x) {
    int16_t vy = ball_vy < 0 ? -ball_vy : ball_vy;
    vy -= vy >> 2;
    if (vy < 1) vy = 1;
    int16_t t = (pl_y[SIDE_YOU] - HALFWAY * SUB) / vy;
    if (t < 12) t = 12;
    uint8_t r = (uint8_t)rand();
    int16_t off = RETURN_MIN + (wall_streak < 24 ? wall_streak << 1 : RETURN_MAX - RETURN_MIN) + (r & 15) - 8;
    int16_t you = PX(pl_x[SIDE_YOU]), tx = (r & 0x80) ? you + off : you - off;
    if (tx < COURT_X0 + 8 || tx > COURT_X1 - 8) tx = (tx < you) ? you + off : you - off;
    tx = tx < COURT_X0 + 8 ? COURT_X0 + 8 : tx > COURT_X1 - 8 ? COURT_X1 - 8 : tx;
    ball_vx = (TO_SUB(tx) - x) / t;
}
void wall_cross(int16_t x) BANKED {
    if (last_touch != SIDE_YOU) return;  // (play.c makes it the wall's after this)
    wall_shots++;
    if (mg_id == MG_RALLY) {
        wall_streak++;
        if (wall_streak > wall_best) wall_best = wall_streak;
        wall_points += ball_power ? 2 : 1;
        if (!serve_box) wall_return(x);  // (a serve comes back as it would: it must land in the box)
        return;
    }
    int16_t fx = PX(x), z = PX(ball_z);
    uint8_t col = fx < COL_X1 ? 0 : fx < COL_X2 ? 1 : 2, p = WALL_NO_PANEL;
    if (z >= ROW_TOP_Z0 && z <= ROW_TOP_Z1) p = col;
    else if (z >= ROW_BOT_Z0 && z <= ROW_BOT_Z1) p = col + 3;
    wall_hit_panel = p;
    if (p != WALL_NO_PANEL && p == wall_lit) {
        wall_points += wall_mult + ball_power;
        wall_hits++;
        if (wall_mult < WALL_MULT_MAX) wall_mult++;
        wall_flash_panel = p;
        wall_flash = FLASH_FRAMES;
        wall_lit = WALL_NO_PANEL;
        lit_color(HIT_FACE);
        sfx_score();
    } else {
        wall_mult = 1;  // anywhere else on the wall: the run's over
        sfx_play(SFX_BOARD);
    }
}

// --- the machine (BALL MACHINE) ---
// A ball: the match's own strike (futnet_core's fc_strike_ball), as the CPU's, from
// the machine at the far baseline to somewhere in your half. Drives at first, then
// curves, lobs and drop shots too, quicker as it goes on (never on fire).
static void machine_feed(void) {
    uint8_t r = (uint8_t)rand();
    machine_x = 40 + (r & 63) + ((uint8_t)rand() & 15);
    int16_t tx = 24 + ((uint8_t)rand() & 63) + ((uint8_t)rand() & 31) + ((uint8_t)rand() & 15);
    int16_t land = HALFWAY + 36 + ((uint8_t)rand() & 63);
    uint8_t k = (r >> 5) & 7;
    pl_shot[SIDE_CPU] = wall_shots < 3 || k < 4 ? SHOT_POWER : k < 6 ? SHOT_CURVE : k < 7 ? SHOT_LOB : SHOT_DROP;
    pl_charge[SIDE_CPU] = wall_shots < 18 ? 6 + wall_shots : 24;
    if (mg_id == MG_DRILL) {
        // A drill's: a gentle drive, near you, landing a little in front of you.
        int16_t you = PX(pl_x[SIDE_YOU]), y = PX(pl_y[SIDE_YOU]) - 20;
        machine_x = 56 + (r & 31) + ((uint8_t)rand() & 15);
        tx = you + ((uint8_t)rand() & 15) - 8;
        tx = tx < 28 ? 28 : tx > 132 ? 132 : tx;
        land = y < HALFWAY + 40 ? HALFWAY + 40 : y > COURT_NEAR - 24 ? COURT_NEAR - 24 : y;
        pl_shot[SIDE_CPU] = SHOT_POWER;
        pl_charge[SIDE_CPU] = 6;
        if (drill_id == DRILL_DEFEND) {  // a power slam, right at you
            tx = you;
            pl_shot[SIDE_CPU] = SHOT_GOLD;
            fc_gold_speed = FC_GOLD_SPEED;
        }
        if (drill_id == DRILL_SLAM && !pl_special[SIDE_YOU]) pl_power[SIDE_YOU] = POWER_MAX;  // the meter full
    }
    pl_x[SIDE_CPU] = TO_SUB(machine_x);  // (a curve bends away from where it stands)
    phase = PHASE_RALLY;
    ball_x = TO_SUB(machine_x);
    ball_y = TO_SUB(MACHINE_Y);
    ball_z = TO_SUB(MACHINE_Z);
    ball_vx = ball_vy = ball_vz = 0;
    ball_flight++;  // play.c's new_flight
    flight_frame = (uint8_t)frame_count;
    ball_trail = 0;
    fc_wide = 8;
    fc_heat = 0;
    fc_strike_ball(SIDE_CPU, MOVE_KICK, tx, land, FC_FLAGS(r % 3, 0, 0, 0));
    fc_unready(SIDE_CPU);
    if (mg_id == MG_DRILL && drill_id == DRILL_DEFEND) {
        ball_special = ball_power = 1;  // (on fire too: unready, it knocks you down)
        sp_try[SIDE_YOU] = 0;
    }
    if (drill_rings) hoop_earn[SIDE_YOU] = 1;  // a ring for your return
    last_touch = holder = SIDE_CPU;
    touches = ball_landings = ball_netted = ball_serve = serve_box = 0;
    pl_shots[SIDE_CPU]++;  // (the AI on your side reacts to it)
    pl_x[SIDE_CPU] = TO_SUB(OUT_X0 + 8);  // the CPU stands aside, off the court, not drawn
    wall_shots++;
    ring_judged = ring_hit = 0;
    ring_x = 28 + ((uint8_t)rand() & 63) + ((uint8_t)rand() & 31) + ((uint8_t)rand() & 7);
    ring_y = 20 + ((uint8_t)rand() & 63);
    if (mg_id == MG_DRILL) {
        drill_landed = 0;
        ring_judged = drill_id != DRILL_AIM;  // (the ring only shows the aim drill's side)
        ring_x = drill_target ? COURT_X1 - 32 : COURT_X0 + 32;
        ring_y = 48;
    }
    sfx_play(SFX_KICK);
}
static void machine_update(void) {
    if (phase == PHASE_SERVE && !goal_timer && !drill_serve) {
        // Loaded: the next ball at the machine (the hidden CPU "serving" it there).
        pl_x[SIDE_CPU] = TO_SUB(machine_x);
        pl_y[SIDE_CPU] = TO_SUB(MACHINE_Y + 6);
        if (!machine_wait) machine_wait = MACHINE_WAIT;
        else if (!--machine_wait) machine_feed();
    }
    if (!drill_landed && last_touch == SIDE_YOU && holder == SIDE_CPU && ball_landings) {
        drill_landed = 1;
        drill_land_x = PX(ball_x);
    }
    // Your return's first bounce over there: in the ring?
    if (!ring_judged && last_touch == SIDE_YOU && holder == SIDE_CPU && ball_landings) {
        ring_judged = 1;
        int16_t dx = PX(ball_x) - ring_x, dy = PX(ball_y) - ring_y;
        ring_hit = dx >= -12 && dx <= 12 && dy >= -8 && dy <= 8;
        if (ring_hit) sfx_play(SFX_READY);
    }
}
static void place(uint8_t n, int16_t x, int16_t y) {
    if (y < 0 || y > 160 || x < 0 || x > 168) move_sprite(n, 0, 0);
    else move_sprite(n, (uint8_t)x, (uint8_t)y);
}
static int16_t proj_x(int16_t fx, int16_t fy) {
    return CENTER_X + (((fx - CENTER_X) * (int16_t)proj_s[(uint8_t)(fy + PROJ_OFS)]) >> 7);
}
// After play_draw: the machine in the hidden CPU's sprites, the ring in its slide's.
void mini_draw(void) BANKED {
    if (play_mode != PM_MACHINE) return;
    int16_t sx = proj_x(machine_x, MACHINE_Y) - 12 + 8, sy = (int16_t)proj_y[(uint8_t)(MACHINE_Y + PROJ_OFS)] - cam_y;
    uint8_t n = pl_oam[SIDE_CPU];
    for (uint8_t c = 0; c < 3; c++, n++, sx += 8) {
        set_sprite_tile(n, S_MACHINE + (c << 1));
        set_sprite_prop(n, SPR_PAL_CPU);
        place(n, sx, sy);
    }
    move_sprite(n, 0, 0);
    if (phase == PHASE_RALLY && !goal_timer && !(ring_judged && !ring_hit)) {
        uint8_t pal = ((uint8_t)frame_count & 8) ? SPR_PAL_POWER : SPR_PAL_UI;
        int16_t rx = proj_x(ring_x, ring_y), ry = (int16_t)proj_y[(uint8_t)(ring_y + PROJ_OFS)] - cam_y + 12;
        set_sprite_tile(OAM_RING, S_RING);
        set_sprite_prop(OAM_RING, pal);
        place(OAM_RING, rx, ry);
        set_sprite_tile(OAM_RING + 1, S_RING);
        set_sprite_prop(OAM_RING + 1, pal | S_FLIPX);
        place(OAM_RING + 1, rx + 8, ry);
    }
}

// --- keepy-uppy (PM_JUGGLE): your touch, play.c's control() just made: up again in
// front of you, the d-pad held steering it; its pose the strike's (a kick, a volley,
// a header: by the ball's height). A point a touch, two a header.
// Each touch goes a little astray (playtest 2026-12-04: "you can stand still and just
// keep pressing A"), but only left or right: you stay on one line across, facing us
// ("this version requires far too precise control ... the single plane left and right
// worked better"). Further the longer the run (4 SUB a frame, about 18 px over its 74
// frames up and down, past your reach, to 8, 37 px), on away from you if you met it
// off to one side, back the other way if that would take it off the court; LEFT or
// RIGHT held, that way instead. Met right in front of you, it goes up nearly straight
// (2 SUB a frame, about 9 px: "impossible to shoot the ball in a more vertical
// angle"), so staying under it pays; standing still, the next is off to one side. ---
void mini_touch(uint8_t move) BANKED {
    if (move == MOVE_BICYCLE) move = MOVE_HEADER;
    pl_move[SIDE_YOU] = move;
    int16_t bx = PX(ball_x), dx = bx - PX(pl_x[SIDE_YOU]);
    int16_t v = dx >= -3 && dx <= 3 ? 2 : 4 + (wall_streak < 16 ? wall_streak >> 2 : 4);
    int16_t vx = ((uint8_t)rand() & 1) ? v : -v;
    if ((dx > 3 && vx < 0) || (dx < -3 && vx > 0)) vx = -vx;
    if ((vx < 0 && bx < COURT_X0 + 36) || (vx > 0 && bx > COURT_X1 - 36)) vx = -vx;
    if (joy & J_LEFT) vx = -JUGGLE_SIDE; else if (joy & J_RIGHT) vx = JUGGLE_SIDE;
    ball_vx = vx;
    ball_vy = 0;
    wall_points += move == MOVE_HEADER ? 2 : 1;
    if (++wall_streak > wall_best) wall_best = wall_streak;
}

// --- a point: play.c's point() (side won it) ---
static uint8_t put_num(uint8_t at, uint16_t n) {
    char t[5];
    uint8_t k = 0;
    do t[k++] = '0' + n % 10, n /= 10; while (n);
    while (k) mg_detail[at++] = t[--k];
    return at;
}
static uint8_t put_str(uint8_t at, const char *s) {
    while (*s) mg_detail[at++] = *s++;
    return at;
}
// A drill's ball returned in: did it do the skill?
static void drill_pass(void) {
    uint8_t at;
    mg_won = 1;
    if (drill_serve) {
        at = put_str(0, "IN ");
        at = put_num(at, pl_shots[SIDE_YOU]);
        at = put_str(at, " SERVES");
    } else {
        at = put_str(0, "IN ");
        at = put_num(at, wall_shots);
        at = put_str(at, wall_shots == 1 ? " BALL" : " BALLS");
    }
    mg_detail[at] = 0;
    mg_finish(drill_count);
}
static void drill_judge(void) {
    uint8_t ok = 1;
    if (drill_rings) return;  // (counted as they're kicked through)
    if (drill_id == DRILL_AIM)
        ok = drill_aim == drill_target && (drill_target ? drill_land_x > CENTER_X : drill_land_x < CENTER_X);
    else if (drill_id == DRILL_POWER) ok = drill_fire;
    else if (drill_id == DRILL_POP) ok = drill_move == MOVE_BICYCLE;
    else if (drill_id == DRILL_SERVE) ok = drill_nice;
    else if (drill_id == DRILL_SLAM) ok = drill_gold;
    if (!ok) {
        sfx_play(SFX_BOARD);
        return;
    }
    sfx_play(SFX_READY);
    if (drill_id == DRILL_AIM) drill_target ^= 2;
    if (++drill_count >= drill_goal) drill_pass();
}
void mini_point(uint8_t side) BANKED {
    uint8_t at;
    if (mg_id == MG_DRILL) {  // no lives: on with the next ball
        goal_timer = MINI_GOAL;
        if (side == SIDE_YOU && last_touch == SIDE_YOU) drill_judge();
        return;
    }
    if (play_mode == PM_SQUASH) {
        if (rally_n > wall_best) wall_best = rally_n;
        if (score[side] < WALL_RALLY_TO) return;
        mg_won = side == SIDE_YOU;
        at = put_str(0, "YOU ");
        at = put_num(at, score[SIDE_YOU]);
        at = put_str(at, " - ");
        at = put_num(at, score[SIDE_CPU]);
        at = put_str(at, " CPU");
        mg_detail[at] = 0;
        mg_finish((uint16_t)score[SIDE_YOU] * 4 + wall_best);
        return;
    }
    goal_timer = MINI_GOAL;  // alone: on with the next ball sooner
    if (play_mode == PM_MACHINE && side == SIDE_YOU) {
        if (last_touch != SIDE_YOU) return;  // the machine's ball went out: no matter
        // Returned in (it bounced twice over there): a point, three in the ring.
        wall_hits++;
        wall_points += ring_hit ? 3 : 1;
        wall_streak++;
        if (wall_streak > wall_best) wall_best = wall_streak;
        return;
    }
    if (side == SIDE_YOU) return;  // the wall's rebound went out: no fault of yours, serve again
    if (play_mode == PM_JUGGLE) {  // down: the run's over
        at = put_str(0, "TOUCHES ");
        at = put_num(at, wall_streak);
        mg_detail[at] = 0;
        mg_finish(wall_points);
        return;
    }
    // A miss: in the net (or the tin), out, or let bounce twice.
    wall_streak = 0;
    wall_mult = 1;
    if (mg_id != MG_WALL && ++wall_misses >= MINI_LIVES) {
        if (play_mode == PM_MACHINE) {
            at = put_str(0, "RETURNS ");
            at = put_num(at, wall_hits);
            at = put_str(at, " OF ");
            at = put_num(at, wall_shots);
        } else {
            at = put_str(0, "BEST RALLY ");
            at = put_num(at, wall_best);
        }
        mg_detail[at] = 0;
        mg_finish(wall_points);
    }
}

// --- the HUD row (the shell's window) ---
static void hud_labels(void) {
    fill_win_rect(0, 0, SCREEN_TW, 1, 0);
    if (mg_id == MG_DRILL) {
        static const char *const label[DRILL_COUNT] = {"RETURNED IN", "AIMED IN", "ON FIRE, IN", "BICYCLES IN",
                                                       "NICE! SERVES IN", "RINGS", "SLAMS IN", "RETURNED IN"};
        win_text(0, 0, label[drill_id]);
        win_text(17, 0, "/");
        win_number(18, 0, drill_goal, 1, 0);
    } else if (mg_id == MG_WALL) {
        win_text(0, 0, "TIME");
        win_text(9, 0, "PTS");
        win_text(17, 0, "X");
    } else if (play_mode == PM_SQUASH) {
        win_text(0, 0, "YOU");
        win_text(7, 0, "RLY");
        win_text(15, 0, "CPU");
    } else {
        win_text(0, 0, "PTS");
        win_text(9, 0, play_mode == PM_WALL ? "RLY" : "RUN");
        if (play_mode != PM_JUGGLE) win_text(16, 0, "L");  // (keepy-uppy: one drop ends it)
    }
    shown[0] = shown[1] = shown[2] = 0xFF;
    shown_points = 0xFFFF;
}
static void hud_numbers(void) {
    if (mg_id == MG_DRILL) {
        if (shown[0] != drill_count) win_number(16, 0, shown[0] = drill_count, 1, 0);
    } else if (mg_id == MG_WALL) {
        if (shown[0] != wall_time) win_number(5, 0, shown[0] = wall_time, 2, 0);
        if (shown_points != wall_points) win_number(13, 0, shown_points = wall_points, 3, 0);
        if (shown[1] != wall_mult) win_number(18, 0, shown[1] = wall_mult, 1, 0);
    } else if (play_mode == PM_SQUASH) {
        if (shown[0] != score[SIDE_YOU]) win_number(4, 0, shown[0] = score[SIDE_YOU], 1, 0);
        if (shown[1] != rally_n) win_number(11, 0, shown[1] = rally_n, 2, 0);
        if (shown[2] != score[SIDE_CPU]) win_number(19, 0, shown[2] = score[SIDE_CPU], 1, 0);
    } else {
        if (shown_points != wall_points) win_number(4, 0, shown_points = wall_points, 3, 0);
        if (shown[1] != wall_streak) win_number(13, 0, shown[1] = wall_streak, 2, 0);
        if (play_mode != PM_JUGGLE && shown[2] != MINI_LIVES - wall_misses) win_number(18, 0, shown[2] = MINI_LIVES - wall_misses, 1, 0);
    }
}

// --- the scene ---
void mini_enter(void) BANKED {
    play_mode = mg_id == MG_MACHINE || mg_id == MG_DRILL ? PM_MACHINE : mg_id == MG_JUGGLE ? PM_JUGGLE
              : mg_id == MG_RALLY && mg_vs ? PM_SQUASH : PM_WALL;
    cpu_idle = PM_NO_CPU;  // alone (or the machine's): the CPU stands aside, not drawn
    wall_points = wall_hits = wall_shots = wall_misses = wall_streak = wall_best = 0;
    wall_mult = 1;
    wall_time = WALL_SECONDS;
    wall_tick = 0;
    wall_flash = 0;
    wall_flash_panel = 1;
    wall_hit_panel = WALL_NO_PANEL;
    wall_lit = WALL_NO_PANEL;
    machine_x = CENTER_X;
    machine_wait = 0;
    ring_x = CENTER_X;
    ring_y = 50;
    ring_judged = 1;
    drill_count = drill_target = drill_fire = drill_seen = 0;
    drill_aim = 1;
    drill_landed = 1;
    drill_goal = drill_goals[drill_id];
    drill_serve = mg_id == MG_DRILL && drill_id == DRILL_SERVE;
    drill_rings = mg_id == MG_DRILL && drill_id == DRILL_RINGS;
    drill_move = drill_nice = drill_gold = 0;
    play_enter();  // the match: its art (wall_load at the wall), players, the first serve
    // The shell's HUD row, not the match's overlay.
    move_win(7, HUD_WY);
    SHOW_WIN;
    if (play_mode == PM_MACHINE) {
        banked_sprite_data(S_MACHINE, 12, mg_machine_spr_tiles, BANK(mg_machine_spr));
        pl_x[SIDE_CPU] = TO_SUB(OUT_X0 + 8);
        if (!drill_serve) {
            phase = PHASE_SERVE;  // (the machine's: no serve, it feeds)
            server = SIDE_CPU;
            serve_timer = 0;
        }
    }
    if (play_mode == PM_JUGGLE) {
        // Dropped to you from up there, you near the middle of your half.
        pl_x[SIDE_YOU] = TO_SUB(CENTER_X);
        pl_y[SIDE_YOU] = TO_SUB(180);
        pl_x[SIDE_CPU] = TO_SUB(OUT_X0 + 8);
        phase = PHASE_RALLY;
        last_touch = SIDE_CPU;
        holder = SIDE_YOU;
        ball_x = TO_SUB(CENTER_X);
        ball_y = TO_SUB(184);  // in front of you (you face us)
        ball_z = TO_SUB(48);
        ball_vx = ball_vy = ball_vz = 0;
        ball_landings = touches = 0;
    }
    if (mg_id == MG_WALL) {
        wall_lit = 4;  // the first: the middle of the bottom row
        uint8_t a[6];
        memset(a, PAN_LIT, 6);
        VBK_REG = 1;
        set_bkg_tiles(7, 6, 6, 1, a);
        set_bkg_tiles(7, 7, 6, 1, a);
        set_bkg_tiles(7, 8, 6, 1, a);
        VBK_REG = 0;
    }
}

void mini_update(void) BANKED {
    if (mg_run == MG_RUN_READY) {
        play_draw();
        return;
    }
    if (mg_run == MG_RUN_OVER) {
        // Over: the point's celebration plays out, then it all stands still.
        joy = joy_pressed = 0;
        if (goal_timer > 1) play_update();
        else play_draw();
        return;
    }
    if (mg_hud_dirty) {
        mg_hud_dirty = 0;
        hud_labels();
    }
    play_update();
    if (mg_id == MG_DRILL && pl_shots[SIDE_YOU] != drill_seen) {
        // Your strike: what it was (on fire; the way you held).
        drill_seen = pl_shots[SIDE_YOU];
        drill_fire = ball_power;
        drill_aim = joy & J_LEFT ? 0 : joy & J_RIGHT ? 2 : pl_aim[SIDE_YOU];
        drill_move = pl_last_move[SIDE_YOU];
        drill_nice = serve_nice;
        drill_gold = ball_special;
    }
    if (drill_rings && hoop_hits[SIDE_YOU] != drill_count && mg_run == MG_RUN_LIVE) {
        drill_count = hoop_hits[SIDE_YOU];
        if (drill_count >= drill_goal) drill_pass();
    }
    if (play_mode == PM_SQUASH) wall_streak = rally_n;
    if (play_mode == PM_MACHINE) machine_update();
    if (mg_id == MG_WALL) {
        panels_update();
        if (++wall_tick >= 60) {
            wall_tick = 0;
            if (!--wall_time) {
                hud_numbers();
                uint8_t at = put_str(0, "TARGETS ");
                at = put_num(at, wall_hits);
                at = put_str(at, " OF ");
                at = put_num(at, wall_shots);
                mg_detail[at] = 0;
                mg_finish(wall_points);
                return;
            }
            if (wall_time <= 5) sfx_play(SFX_TOUCH);
        }
    }
    hud_numbers();
}
