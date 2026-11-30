// STATE_WORLD: reusable top-down RPG room engine (interiors + future overworld),
// 16x16 campus walking sprites, 32x32 portrait dialogue box, and Dual League Table.
#ifndef WORLD_H
#define WORLD_H

#include <gb/gb.h>
#include <stdint.h>

// World UI sub-modes (watchable by tests).
#define WUI_WALK 0
#define WUI_DIALOG 1
#define WUI_TABLE 2
#define WUI_TROPHIES 3
#define WUI_MENU 4

extern uint8_t world_ui;          // WUI_*
extern uint8_t world_table_kind;  // LEAGUE_FUTSAL or LEAGUE_FUTNET in WUI_TABLE
extern uint8_t world_choice;      // selected choice index in dialog/menu
extern uint8_t world_speaker;     // portrait ID (0..3, or 0xFF for none)

void world_enter(void) BANKED;
void world_update(void) BANKED;

#endif
