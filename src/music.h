#ifndef MUSIC_H
#define MUSIC_H
#include <gb/gb.h>
#include <stdint.h>
// SELECT+B on the title menu toggles music; the choice persists across scenes.
// Scenes can call music_start(track id) / music_stop without touching APU globals.
#define MUSIC_RUNNING 4 // keeps the frame gate active without two RAM reads
#define MUSIC_PLAY 1
#define MUSIC_STOP 2
#define MUSIC_AUDITION_SFX 3
extern uint8_t music_active, music_command, music_selected, music_bank;
extern uint8_t music_sfx_mask; // native APU bits 0/1/2/3, unlike sfx_busy's 0/1/2
extern uint8_t music_effect; // audition request uses the existing SFX IDs/priorities
extern uint8_t music_enabled;
extern uint16_t music_frame, music_loop_frames, music_loops;
void music_start(uint8_t track);
void music_stop(void);
void music_update(void);
void music_claim(uint8_t channel);
void music_release(uint8_t channel);
void music_scene(uint8_t scene) BANKED;
#endif
