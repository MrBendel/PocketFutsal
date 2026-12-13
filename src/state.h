// Game state machine. Each state is a scene with an enter() (runs once with
// the display faded out, loads tiles/maps) and an update() (runs once per
// frame). main.c owns the loop and performs transitions between frames.
//
// To add a scene: add a STATE_* ID and its *_enter/*_update here, then add it
// to both switches in main.c (and to tests/helpers.mjs's scene IDs).
#ifndef STATE_H
#define STATE_H

#include <stdint.h>

#define STATE_TITLE     0
#define STATE_PLAY      1
#define STATE_GAME_OVER 2
#define STATE_TRAINING  3  // the mini games' hub (training.c)
#define STATE_MINIGAME  4  // a mini game: its brief, the game, its results (minigame.c)
#define STATE_WORLD     5  // RPG club interiors & overworld (world.c)
#define STATE_SELECT    6  // the character select, before a Futnet match (select.c)
#define STATE_OPTIONS   7  // match tuning and music (options.c)
#define STATE_EXHIBITION 8 // format, sets and CPU difficulty (exhibition.c)
#define STATE_SETUP STATE_EXHIBITION // compatibility name for the existing setup route
#define STATE_NONE      0xFF  // before the first scene

// Watchable: the state currently running, and the one requested for next frame.
extern uint8_t game_state;
extern uint8_t next_state;
extern uint8_t in_transition;

// Counts every main-loop iteration (one per frame, including transitions).
extern uint16_t frame_count;

// Request a transition. It happens at the start of the next frame, with a fade.
void state_change(uint8_t state);
// Run the current scene's enter() again, with the same fade (the next room).
void state_restart(void);

// End the frame: count it and wait for vblank. Anything that spends frames
// outside the main loop (fades, etc.) should call this instead of vsync().
void wait_frame(void);

// Scenes live in switchable ROM banks (#pragma bank 255); main calls them with
// banked calls, which switch the right bank in and back out.
#include <gb/gb.h>
void title_enter(void) BANKED;
void title_update(void) BANKED;
void exhibition_enter(void) BANKED;
void exhibition_update(void) BANKED;
void options_enter(void) BANKED;
void options_update(void) BANKED;
void play_enter(void) BANKED;
void play_update(void) BANKED;
void game_over_enter(void) BANKED;
void game_over_update(void) BANKED;
void training_enter(void) BANKED;
void training_update(void) BANKED;
void minigame_enter(void) BANKED;
void minigame_update(void) BANKED;
void world_enter(void) BANKED;
void world_update(void) BANKED;
void select_enter(void) BANKED;
void select_update(void) BANKED;

#endif
