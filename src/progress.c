#pragma bank 255
// Progression (progress.h): stat levels and XP, mini game bests, and the save in
// battery RAM. Cold code: runs when a mini game ends and in menus.
#include <gb/gb.h>
#include <string.h>
#include "progress.h"
#include "league.h"

uint8_t stat_lv[STAT_COUNT];
uint16_t stat_xp[STAT_COUNT];
uint16_t mg_best[MG_COUNT];
uint16_t mg_plays[MG_COUNT];
uint8_t progress_loaded;
uint8_t progress_from_save;
uint8_t drill_id;
uint8_t drills_passed;

// The drills passed: a record of their own, past the save (its layout untouched):
// 'D', 'R', the bits, their sum.
#define SRAM_DRILLS ((uint8_t *)0xA100)
uint8_t drills_open(void) BANKED {
    uint8_t n = 0;
    while (n < DRILL_COUNT && ((drills_passed >> n) & 1)) n++;
    return n < DRILL_COUNT ? n + 1 : DRILL_COUNT;
}

// The save, at the start of SRAM bank 0: a tag, a version, the data, a checksum.
// A new version (or a bad checksum) starts fresh: bump SAVE_VERSION when the
// layout changes.
#define SAVE_VERSION 4
typedef struct {
    char tag[4];  // "PFUT"
    uint8_t version;
    uint8_t lv[STAT_COUNT];
    uint16_t xp[STAT_COUNT];
    uint16_t best[MG_COUNT];
    uint16_t plays[MG_COUNT];
    LeagueState lg[LEAGUE_COUNT];
    uint8_t room;
    uint8_t px;
    uint8_t py;
    uint8_t dir;
    uint8_t sum;  // the bytes before it, added up, plus SUM_SEED
} Save;
#define SUM_SEED 0x5A
#define SRAM_SAVE ((Save *)0xA000)

uint16_t stat_xp_next(uint8_t lv) BANKED {
    // 30, 45, 60 ... 315 XP: a level or two a session early on, slower later.
    return 15 + 15 * (uint16_t)lv;
}

uint8_t player_level(void) BANKED {
    uint8_t lv = 1;
    for (uint8_t s = 0; s < STAT_COUNT; s++) lv += stat_lv[s] - 1;
    return lv;
}

uint8_t progress_award(uint8_t stat, uint16_t xp) BANKED {
    uint8_t gained = 0;
    if (stat >= STAT_COUNT) return 0;
    while (xp && stat_lv[stat] < STAT_LV_MAX) {
        uint16_t need = stat_xp_next(stat_lv[stat]) - stat_xp[stat];
        if (xp < need) {
            stat_xp[stat] += xp;
            return gained;
        }
        xp -= need;
        stat_xp[stat] = 0;
        stat_lv[stat]++;
        gained++;
    }
    return gained;
}

static uint8_t checksum(const Save *s) {
    const uint8_t *p = (const uint8_t *)s;
    uint8_t sum = SUM_SEED;
    for (uint8_t i = 0; i < sizeof(Save) - 1; i++) sum += p[i];
    return sum;
}

static void fresh(void) {
    drills_passed = 0;
    for (uint8_t s = 0; s < STAT_COUNT; s++) stat_lv[s] = 1, stat_xp[s] = 0;
    for (uint8_t g = 0; g < MG_COUNT; g++) mg_best[g] = mg_plays[g] = 0;
    league_reset_all();
}

void progress_load(void) BANKED {
    if (progress_loaded) return;
    progress_loaded = 1;
    progress_from_save = 0;
    Save s;
    ENABLE_RAM;
    SWITCH_RAM(0);
    memcpy(&s, SRAM_SAVE, sizeof(Save));
    uint8_t d[4];
    memcpy(d, SRAM_DRILLS, 4);
    DISABLE_RAM;
    fresh();
    if (d[0] == 'D' && d[1] == 'R' && (uint8_t)(d[2] + 0x5A) == d[3]) drills_passed = d[2];
    if (s.tag[0] != 'P' || s.tag[1] != 'F' || s.tag[2] != 'U' || s.tag[3] != 'T') return;
    if (s.version != SAVE_VERSION || s.sum != checksum(&s)) return;
    for (uint8_t i = 0; i < STAT_COUNT; i++) {
        uint8_t lv = s.lv[i];
        stat_lv[i] = lv < 1 ? 1 : lv > STAT_LV_MAX ? STAT_LV_MAX : lv;
        stat_xp[i] = s.xp[i];
    }
    for (uint8_t g = 0; g < MG_COUNT; g++) mg_best[g] = s.best[g], mg_plays[g] = s.plays[g];
    memcpy(leagues, s.lg, sizeof(leagues));
    for (uint8_t k = 0; k < LEAGUE_COUNT; k++) {
        if (leagues[k].division >= DIV_COUNT) leagues[k].division = DIV_3;
        if (leagues[k].matchday >= CLUB_COUNT - 1) leagues[k].matchday = 0;
    }
    world_room = s.room < ROOM_COUNT ? s.room : ROOM_CLUBHOUSE;
    world_px = s.px ? s.px : CLUBHOUSE_SPAWN_X;
    world_py = s.py ? s.py : CLUBHOUSE_SPAWN_Y;
    world_dir = s.dir < 4 ? s.dir : DIR_UP;
    progress_from_save = 1;
}

void progress_save(void) BANKED {
    Save s;
    s.tag[0] = 'P', s.tag[1] = 'F', s.tag[2] = 'U', s.tag[3] = 'T';
    s.version = SAVE_VERSION;
    for (uint8_t i = 0; i < STAT_COUNT; i++) s.lv[i] = stat_lv[i], s.xp[i] = stat_xp[i];
    for (uint8_t g = 0; g < MG_COUNT; g++) s.best[g] = mg_best[g], s.plays[g] = mg_plays[g];
    memcpy(s.lg, leagues, sizeof(leagues));
    s.room = world_room;
    s.px = world_px;
    s.py = world_py;
    s.dir = world_dir;
    s.sum = checksum(&s);
    ENABLE_RAM;
    SWITCH_RAM(0);
    memcpy(SRAM_SAVE, &s, sizeof(Save));
    SRAM_DRILLS[0] = 'D', SRAM_DRILLS[1] = 'R', SRAM_DRILLS[2] = drills_passed;
    SRAM_DRILLS[3] = drills_passed + 0x5A;
    DISABLE_RAM;
}

void progress_reset(void) BANKED {
    fresh();
    progress_loaded = 1;
    progress_save();
}
