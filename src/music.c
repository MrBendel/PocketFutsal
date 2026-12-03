// hUGEDriver stays in fixed ROM; only the currently playing song bank is switched.
// Called in the frame loop, not an interrupt: no VBlank queue or init reentrancy.
#include <gb/gb.h>
#include <gbdk/platform.h>
#include "music.h"
#include "sfx.h"
#include "hUGEDriver.h"
#include "music_catalog.h"

uint8_t music_active, music_command, music_selected, music_bank;
uint8_t music_sfx_mask;
uint8_t music_effect;
uint16_t music_frame, music_loop_frames, music_loops;
const hUGESong_t *music_song;
extern uint8_t sfx_busy;

static void cut(uint8_t channel) {
    if(channel==0) { NR10_REG=0; NR12_REG=0; }
    else if(channel==1) NR22_REG=0;
    else if(channel==2) NR30_REG=0;
    else NR42_REG=0;
}

void music_start(uint8_t track) {
    uint8_t bank=_current_bank;
    if(track>=MUSIC_TRACK_COUNT) return;
    MUSIC_SELECT_TRACK(track);
    music_selected=track;
    music_sfx_mask=(sfx_busy&3)|((sfx_busy&4)<<1);
    for(uint8_t ch=0;ch<4;ch++) if(!(music_sfx_mask&(1<<ch))) cut(ch);
    SWITCH_ROM(music_bank);
    hUGE_init(music_song);
    // Setting the exported mask directly here preserves effects already sounding.
    // hUGE_mute_channel(...MUTE) would cut the effect during song initialization.
    hUGE_mute_mask=music_sfx_mask;
    SWITCH_ROM(bank);
    music_frame=music_loops=0;
    music_active=1;
    music_command=MUSIC_RUNNING;
}

void music_stop(void) {
    music_active=0;
    music_command=0;
    for(uint8_t ch=0;ch<4;ch++) if(!(music_sfx_mask&(1<<ch))) cut(ch);
}

void music_claim(uint8_t channel) {
    uint8_t bank=_current_bank,mask=1<<channel;
    if(music_sfx_mask&mask) return; // replacing an effect already owns this voice
    music_sfx_mask|=mask;
    SWITCH_ROM(music_bank);
    hUGE_mute_channel(channel,HT_CH_MUTE);
    SWITCH_ROM(bank);
}

void music_release(uint8_t channel) {
    uint8_t bank=_current_bank;
    cut(channel); // don't leave a fading effect under a restored music voice
    music_sfx_mask&=~(1<<channel);
    SWITCH_ROM(music_bank);
    hUGE_mute_channel(channel,HT_CH_PLAY);
    SWITCH_ROM(bank);
    // Music resumes at the next authored note, not by restarting the whole song.
}

void music_update(void) {
    uint8_t bank;
    if(music_command==MUSIC_PLAY) music_start(music_selected);
    else if(music_command==MUSIC_STOP) music_stop();
    else if(music_command==MUSIC_AUDITION_SFX&&music_effect<SFX_COUNT) sfx_play(music_effect);
    music_command=music_active?MUSIC_RUNNING:0;
    if(!music_active) return;
    bank=_current_bank;
    SWITCH_ROM(music_bank);
    hUGE_dosound();
    SWITCH_ROM(bank);
    // Current mixer keeps all voices centered, including SFX-owned channels.
    NR51_REG=0xFF;
    if(++music_frame==music_loop_frames) { music_frame=0; music_loops++; }
}
