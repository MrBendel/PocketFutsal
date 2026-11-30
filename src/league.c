#pragma bank 255
// Dual-league career logic (league.h): fixture scheduling, CPU difficulty scaling,
// AI rival simulation, standings sorting, trophies, and promotion!
#include <gb/gb.h>
#include <string.h>
#include "league.h"
#include "progress.h"
#include "state.h"
#include "game.h"
#include "futsal.h"

LeagueState leagues[LEAGUE_COUNT];
uint8_t world_room;
uint8_t world_px;
uint8_t world_py;
uint8_t world_dir;

uint8_t league_active;
uint8_t league_kind;
uint8_t league_last_event;
uint8_t league_last_rank;
uint8_t world_return_training;
uint8_t world_return_mg;

static const char *const div_names[DIV_COUNT] = {
    "DIV 3 LOCAL",
    "DIV 2 REGIONAL",
    "DIV 1 NATIONAL",
    "PREMIER LEAGUE",
};

static const char *const club_names[DIV_COUNT][CLUB_COUNT] = {
    {"POCKET FC", "PARK UTD",  "RIVER SC",  "SUNNY FC"},
    {"POCKET FC", "METRO FC",  "HARBOR SC", "VALLEY XI"},
    {"POCKET FC", "ROYAL FC",  "APEX UTD",  "CROWN SC"},
    {"POCKET FC", "TITAN FC",  "NOVA XI",   "STRIKERS"},
};

static void copy_str(char *dst, const char *src) {
    while ((*dst++ = *src++)) {}
}

static int8_t clamp_gd(int16_t v) {
    if (v > 99) return 99;
    if (v < -99) return -99;
    return (int8_t)v;
}

static void reset_table(LeagueState *l) {
    l->matchday = 0;
    for (uint8_t c = 0; c < CLUB_COUNT; c++) {
        l->wins[c] = 0;
        l->losses[c] = 0;
        l->gd[c] = 0;
    }
}

void league_reset_all(void) BANKED {
    for (uint8_t k = 0; k < LEAGUE_COUNT; k++) {
        leagues[k].division = DIV_3;
        leagues[k].trophies = 0;
        leagues[k].seasons = 0;
        reset_table(&leagues[k]);
    }
    world_room = ROOM_CLUBHOUSE;
    world_px = CLUBHOUSE_SPAWN_X;
    world_py = CLUBHOUSE_SPAWN_Y;
    world_dir = DIR_UP;
    league_active = 0;
    league_last_event = LE_NONE;
    league_last_rank = 0;
    world_return_training = 0;
    world_return_mg = 0;
}

void league_div_name(uint8_t div, char *buf) BANKED {
    if (div >= DIV_COUNT) div = DIV_PREMIER;
    copy_str(buf, div_names[div]);
}

void league_club_name(uint8_t div, uint8_t club, char *buf) BANKED {
    if (div >= DIV_COUNT) div = DIV_PREMIER;
    if (club >= CLUB_COUNT) club = 0;
    copy_str(buf, club_names[div][club]);
}

void league_sort_order(uint8_t kind, uint8_t out[CLUB_COUNT]) BANKED {
    const LeagueState *l = &leagues[kind < LEAGUE_COUNT ? kind : 0];
    for (uint8_t i = 0; i < CLUB_COUNT; i++) out[i] = i;
    for (uint8_t i = 0; i < CLUB_COUNT - 1; i++) {
        for (uint8_t j = i + 1; j < CLUB_COUNT; j++) {
            uint8_t a = out[i], b = out[j];
            uint8_t swap = 0;
            if (l->wins[b] > l->wins[a]) swap = 1;
            else if (l->wins[b] == l->wins[a] && l->gd[b] > l->gd[a]) swap = 1;
            if (swap) { out[i] = b; out[j] = a; }
        }
    }
}

void league_launch(uint8_t kind) BANKED {
    if (kind >= LEAGUE_COUNT) kind = LEAGUE_FUTSAL;
    uint8_t div = leagues[kind].division;
    uint8_t pace = div == DIV_3 ? 0 : div == DIV_2 ? 1 : 2;
    league_active = 1;
    league_kind = kind;
    league_last_event = LE_NONE;
    game_seed = test_seed ? test_seed : (frame_count + (uint16_t)(div * 37 + leagues[kind].matchday * 13));
    if (kind == LEAGUE_FUTSAL) {
        game_mode = 1;
        fs_pace = pace;
        fs_spectator = 0;
        state_change(STATE_FUTSAL);
    } else {
        game_mode = 0;
        fn_pace = pace;
        match_sets = 1;
        you_ai = 0;
        state_change(STATE_PLAY);
    }
}

void league_record_match(uint8_t won, uint8_t you_pts, uint8_t opp_pts) BANKED {
    if (!league_active) return;
    league_active = 0;
    LeagueState *l = &leagues[league_kind];
    uint8_t opp = l->matchday + 1;
    if (opp >= CLUB_COUNT) opp = 1;

    int16_t diff = (int16_t)you_pts - (int16_t)opp_pts;
    if (won && diff <= 0) diff = 1;
    if (!won && diff >= 0) diff = -1;

    if (won) {
        l->wins[0]++;
        l->losses[opp]++;
    } else {
        l->losses[0]++;
        l->wins[opp]++;
    }
    l->gd[0] = clamp_gd((int16_t)l->gd[0] + diff);
    l->gd[opp] = clamp_gd((int16_t)l->gd[opp] - diff);

    // Simulate the other two clubs' match on this matchday so all 4 clubs play 3 games!
    uint8_t a = 0, b = 0;
    for (uint8_t c = 1; c < CLUB_COUNT; c++) {
        if (c == opp) continue;
        if (!a) a = c; else b = c;
    }
    if (a && b) {
        // Deterministic parity based on matchday + season + division so rivals split games naturally.
        uint8_t a_wins = ((l->matchday + l->seasons + l->division + league_kind) & 1) == 0;
        uint8_t w = a_wins ? a : b;
        uint8_t lo = a_wins ? b : a;
        int8_t margin = 1 + ((l->matchday + l->division) & 1);
        l->wins[w]++;
        l->losses[lo]++;
        l->gd[w] = clamp_gd((int16_t)l->gd[w] + margin);
        l->gd[lo] = clamp_gd((int16_t)l->gd[lo] - margin);
    }

    // Career match XP across all 4 stats (more for winning & higher divisions!).
    uint16_t xp = (won ? 20 : 10) + (uint16_t)l->division * 5;
    for (uint8_t s = 0; s < STAT_COUNT; s++) progress_award(s, xp);

    l->matchday++;
    if (l->matchday >= CLUB_COUNT - 1) {
        uint8_t order[CLUB_COUNT];
        league_sort_order(league_kind, order);
        uint8_t rank = 4;
        for (uint8_t i = 0; i < CLUB_COUNT; i++) {
            if (order[i] == 0) { rank = i + 1; break; }
        }
        league_last_rank = rank;
        l->seasons++;
        if (rank == 1) {
            l->trophies |= (uint8_t)(1 << l->division);
            for (uint8_t s = 0; s < STAT_COUNT; s++) progress_award(s, 30);
            if (l->division < DIV_PREMIER) {
                l->division++;
                league_last_event = LE_PROMOTED;
            } else {
                league_last_event = LE_CHAMPION;
            }
        } else {
            league_last_event = LE_SEASON_END;
        }
        reset_table(l);
    } else {
        league_last_event = won ? LE_WIN : LE_LOSS;
    }

    progress_save();
}
