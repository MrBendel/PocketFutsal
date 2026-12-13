#pragma bank 255
#include <gb/gb.h>
#include <gb/cgb.h>
#include <string.h>
#include "state.h"
#include "gfx.h"
#include "input.h"
#include "sfx.h"
#include "game.h"
#include "play_stats.h"
#include "exhibition.h"
#include "exhibition_art.h"

uint8_t match_doubles; // shared with the current four-player engine
uint8_t exhibition_format, exhibition_sets, exhibition_cursor;
uint8_t exhibition_difficulty=4;
static uint8_t repeat_button, repeat_timer;
static const uint8_t row_y[]={24,72,96,128};

static void widget(uint8_t row) {
    uint8_t x=1,y=row_y[row]>>3,w=18,h=2;
    const uint8_t *source;
    switch(row) {
        case 0: source=ex_format_maps+exhibition_format*54; h=3; break;
        case 1: source=ex_set_maps+exhibition_sets*36; break;
        case 2: source=ex_difficulty_maps+(uint16_t)(exhibition_difficulty-1)*54; h=3; break;
        default: source=ex_button_maps+exhibition_format*26; x=6; w=13; break;
    }
    for(uint8_t k=0;k<h;k++) {
        uint8_t *t=gfx_strip_attr(x,y+k,0,w);
        banked_memcpy(t,source+k*w,w,BANK(exhibition_art));
        memset(t+STRIP_MAX_LEN,8+(row==exhibition_cursor),w); // BG tile bank 1
    }
}

static void actors(void) {
    for(uint8_t k=0;k<4;k++) {
        uint8_t shown=exhibition_format || k==0 || k==2;
        uint8_t x=exhibition_format ? (k<2 ? 22+k*18 : 104+(k-2)*18) : (k==0 ? 31 : 113);
        for(uint8_t col=0;col<2;col++) {
            uint8_t n=1+k*2+col;
            set_sprite_tile(n,k*4+col*2);set_sprite_prop(n,k);
            move_sprite(n,x+8+col*8,shown ? 66 : 0);
        }
    }
    set_sprite_tile(0,16);set_sprite_prop(0,4);
    move_sprite(0,9,(exhibition_cursor==0 ? 32 : row_y[exhibition_cursor])+18);
}

void exhibition_enter(void) BANKED {
    uint8_t buf[20];
    exhibition_cursor=repeat_button=repeat_timer=0;
    exhibition_format=match_doubles&1;
    if(match_sets<1||match_sets>3)match_sets=1;
    exhibition_sets=match_sets-1;
    if(exhibition_difficulty<1||exhibition_difficulty>8)exhibition_difficulty=4;
    banked_memcpy(pal_base_bg,ex_palettes,24,BANK(exhibition_art));
    banked_memcpy(pal_base_obj,ex_obj_palettes,40,BANK(exhibition_art));
    VBK_REG=1;
    banked_bkg_data(0,EX_TILE_COUNT,ex_tiles,BANK(exhibition_art));
    fill_bkg_rect(0,0,32,32,8);
    fill_bkg_rect(1,1,14,2,10); // independent neon heading palette; BG tile bank 1
    VBK_REG=0;
    banked_sprite_data(0,18,ex_objects,BANK(exhibition_art));
    for(uint8_t row=0;row<18;row++) {
        banked_memcpy(buf,ex_map+row*20,20,BANK(exhibition_art));set_bkg_tiles(0,row,20,1,buf);
    }
    for(uint8_t k=0;k<4;k++)widget(k);
    gfx_flush();actors();gfx_sprites(1);
}

static void start_match(void) {
    match_doubles=exhibition_format;
    match_sets=exhibition_sets+1; // sets required to win: 1, 2 or 3
    for(uint8_t i=0;i<MAX_PLAYERS;i++) {
        if(TEAM(i)==SIDE_CPU)pl_speed_lv[i]=pl_control_lv[i]=pl_power_lv[i]=exhibition_difficulty;
        else if(i!=SIDE_YOU) {
            pl_speed_lv[i]=pl_speed_lv[SIDE_YOU];pl_control_lv[i]=pl_control_lv[SIDE_YOU];pl_power_lv[i]=pl_power_lv[SIDE_YOU];
        }
    }
    fn_pace=2; // current engine's neutral power offset (Hard): slider maps directly to CPU stats
    game_seed=test_seed ? test_seed : frame_count;
    sfx_play(SFX_START);state_change(STATE_SELECT);
}

void exhibition_update(void) BANKED {
    uint8_t pressed=joy_pressed, horizontal=joy&(J_LEFT|J_RIGHT);
    if(horizontal && horizontal==repeat_button) {
        if(repeat_timer)repeat_timer--;
        else { pressed|=horizontal;repeat_timer=5; }
    } else { repeat_button=horizontal;repeat_timer=18; }
    if(pressed&J_SELECT) {you_ai=!you_ai;sfx_play(SFX_TOUCH);return;}
    if(pressed&J_B) { sfx_play(SFX_TOUCH);state_change(STATE_TITLE);return; }
    if(pressed&J_START) {start_match();return;}
    if(pressed&(J_DOWN|J_UP|J_A)) {
        if((pressed&J_A)&&exhibition_cursor==3) {start_match();return;}
        uint8_t old=exhibition_cursor;
        exhibition_cursor=(exhibition_cursor+((pressed&J_UP)?3:1))&3;
        widget(old);widget(exhibition_cursor);actors();sfx_play(SFX_TOUCH);return;
    }
    if(!(pressed&(J_LEFT|J_RIGHT))||exhibition_cursor==3)return;
    uint8_t left=pressed&J_LEFT;
    if(exhibition_cursor==0) {exhibition_format^=1;match_doubles=exhibition_format;widget(0);widget(3);actors();}
    else if(exhibition_cursor==1) {exhibition_sets=(exhibition_sets+(left?2:1))%3;match_sets=exhibition_sets+1;widget(1);}
    else {
        if(left&&exhibition_difficulty>1)exhibition_difficulty--;
        else if(!left&&exhibition_difficulty<8)exhibition_difficulty++;
        else return;
        widget(2);
    }
    sfx_play(SFX_TOUCH);
}
