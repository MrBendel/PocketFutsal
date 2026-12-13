// The Futnet arena (court_arena.c): the match's court since arena-v21, a 32x32 tile
// map laid out in VRAM by tools/arena.mjs (build/gen/arena.h). The wall and ball
// machine mini games keep the old pitch (tools/tile-art.mjs).
#ifndef COURT_ARENA_H
#define COURT_ARENA_H
#include <gb/gb.h>
#include "arena.h"

extern uint8_t arena_on;  // this match is on the arena (set by play_enter)
// The tiles, the map and its attributes, and all eight BG palettes (after palettes_play).
void arena_load(void) BANKED;
// Leaving the match (main.c, as the next scene's entered): the dialogue frame's tiles
// back (the arena's in them), the font's and the window's attributes as they were, the
// pan off.
void arena_leave(void) BANKED;
// The scoreboard over the far stand: your points left, the CPU's right, drawn into its
// four digit tiles at the next vblank (a copy of 64 bytes) when they change.
void arena_score(uint8_t you, uint8_t cpu) BANKED;
#endif
