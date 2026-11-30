// Dual-league career progression for PocketFutsal RPG:
//   - LEAGUE_FUTSAL (0): 2v2 Club League (4 divisions x 4 clubs = 3 matchdays/season)
//   - LEAGUE_FUTNET (1): 1v1 Singles League (4 divisions x 4 clubs = 3 matchdays/season)
// Finish 1st after Matchday 3 to win the division trophy and earn Promotion!
#ifndef LEAGUE_H
#define LEAGUE_H

#include <gb/gb.h>
#include <stdint.h>

#define LEAGUE_FUTSAL 0
#define LEAGUE_FUTNET 1
#define LEAGUE_COUNT 2

#define DIV_3 0
#define DIV_2 1
#define DIV_1 2
#define DIV_PREMIER 3
#define DIV_COUNT 4

#define CLUB_COUNT 4  // 0 = POCKET FC (you), 1..3 = division rivals

// Post-match event shown on returning to the Clubhouse.
#define LE_NONE 0
#define LE_WIN 1
#define LE_LOSS 2
#define LE_PROMOTED 3
#define LE_CHAMPION 4
#define LE_SEASON_END 5

// Interior room IDs (and future overworld).
#define ROOM_CLUBHOUSE 0
#define ROOM_LOCKER 1
#define ROOM_GYM 2
#define ROOM_TUNNEL 3
#define ROOM_COUNT 4

#define CLUBHOUSE_SPAWN_X 72
#define CLUBHOUSE_SPAWN_Y 96
#define DIR_DOWN 0
#define DIR_UP 1
#define DIR_RIGHT 2
#define DIR_LEFT 3

typedef struct {
    uint8_t division;        // 0..3 (DIV_3 .. DIV_PREMIER)
    uint8_t matchday;        // 0..2 (next opponent is matchday + 1)
    uint8_t wins[CLUB_COUNT];
    uint8_t losses[CLUB_COUNT];
    int8_t gd[CLUB_COUNT];   // goal / point difference (-99..99)
    uint8_t trophies;        // bit 0..3 = Div 3, Div 2, Div 1, Premier won
    uint8_t seasons;         // seasons completed
} LeagueState;

// --- watchable state (saved in SRAM by progress.c) ---
extern LeagueState leagues[LEAGUE_COUNT];
extern uint8_t world_room;
extern uint8_t world_px;
extern uint8_t world_py;
extern uint8_t world_dir;

// --- session hooks (not saved) ---
extern uint8_t league_active;         // 1 while a league match is running
extern uint8_t league_kind;           // LEAGUE_FUTSAL or LEAGUE_FUTNET
extern uint8_t league_last_event;     // LE_* shown on returning to STATE_WORLD
extern uint8_t league_last_rank;      // 1..4 final rank when a season completes
extern uint8_t world_return_training; // 1 when Training was entered from STATE_WORLD
extern uint8_t world_return_mg;       // 1 when a Mini Game was launched from Training Gym room

void league_reset_all(void) BANKED;
void league_launch(uint8_t kind) BANKED;
void league_record_match(uint8_t won, uint8_t you_pts, uint8_t opp_pts) BANKED;
void league_sort_order(uint8_t kind, uint8_t out[CLUB_COUNT]) BANKED;
void league_div_name(uint8_t div, char *buf) BANKED;
void league_club_name(uint8_t div, uint8_t club, char *buf) BANKED;

#endif
