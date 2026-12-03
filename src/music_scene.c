#pragma bank 255
#include <gb/gb.h>
#include "music.h"
#include "music_ids.h"
#include "state.h"

uint8_t music_enabled = 1;

void music_scene(uint8_t scene) BANKED {
    uint8_t track = (scene == STATE_PLAY || scene == STATE_FUTSAL || scene == STATE_MINIGAME)
        ? MUSIC_UNDER_THE_LIGHTS : MUSIC_STRIDE_MIDI_MELODY;
    if (!music_enabled) return;
    // Menu-to-select and room-to-room travel carry on without restarting the song.
    if (!music_active || music_selected != track) music_start(track);
}
