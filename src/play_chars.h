// Each side of a Futnet match its own character (src/play_chars.c): you pick yours
// on the character select (select.c), the CPU plays one of the others.
#ifndef PLAY_CHARS_H
#define PLAY_CHARS_H
#include <gb/gb.h>
#include "teams.h"
#include <stdint.h>

#define CHAR_SPIKY 0     // tools/player-art.mjs CHARACTERS order
#define CHAR_CAP 1
#define CHAR_CROP 2
#define CHAR_BANDANA 3
#define CHAR_COUNT 4
extern uint8_t pl_char[MAX_PLAYERS];  // by side: yours, the CPU's

// The CPU's side-run poses and lying, its own character's, in VRAM bank 0's tiles
// free in a match (yours are in bank 1 with the rest: 224, 160, 216).
#define CPU_SIDE0 176    // three poses, 8 tiles each
#define CPU_SIDE1 184
#define CPU_SIDE2 236
#define CPU_LIE_SLIDE 244  // lying, as after a slide (6 tiles)
#define CPU_LIE_DOWN 250   // knocked down (6 tiles)

// The match's player art into VRAM, both sides', and their skin in their palettes
// (play_enter, after palettes_play). Bank 1: yours, all of it; over its front views
// (and front transitions) the CPU's: its front views, or at the wall its back views
// (it faces the wall beside you). Bank 0: the CPU's side runs and lying.
void chars_load(void) BANKED;
// The shootout's: your back views at 0, the rival's at T_FRONT (80), and skins.
void chars_load_backs(uint8_t you, uint8_t rival) BANKED;
#endif
