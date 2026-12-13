#pragma bank 255
// Resident BG artwork; the label bobs in OAM without streaming tile data.
#include <gb/gb.h>
#include <gb/cgb.h>
#include <string.h>
#include "state.h"
#include "input.h"
#include "gfx.h"
#include "sfx.h"
#include "music.h"
#include "game.h"
#include "league.h"
#include "progress.h"
#include "title_menu.h"

uint8_t game_mode; // legacy IDs: exhibition=0, mini games=1, story=2, options=3
uint8_t title_selection = 1; // Story, Exhibition (initial focus), Mini Games, Options
uint8_t title_timer, title_hover, title_palette_phase;
uint8_t title_motion; // 0 settled; 1..32 (16 poses, two frames each)
int8_t title_direction;
static uint8_t title_tick, title_target, title_launch_pending;
extern uint16_t pal_bg[PAL_COUNT * 4];
extern volatile uint8_t pal_dirty;

static void set_mode(void) {
    game_mode = title_selection == 0 ? 2 : title_selection == 1 ? 0 : title_selection == 2 ? 1 : 3;
}

static void focus_map(uint8_t show) {
    uint16_t offset = (uint16_t)title_selection * 36;
    for (uint8_t row=0; row<6; row++) {
        uint8_t *t = gfx_strip_attr(7, 9+row, 0, 6);
        if (show) {
            banked_memcpy(t, menu_icon_maps+offset+row*6, 6, BANK(title_menu));
            banked_memcpy(t+STRIP_MAX_LEN, menu_icon_attrs+offset+row*6, 6, BANK(title_menu));
        } else {
            memset(t, MENU_BLANK, 6);
            memset(t+STRIP_MAX_LEN, 3, 6);
        }
    }
}

static void pips(void) {
    for (uint8_t row=0; row<2; row++) {
        uint8_t *t = gfx_strip_attr(8, 16+row, 0, 4);
        banked_memcpy(t, menu_pips+title_selection*8+row*4, 4, BANK(title_menu));
        memset(t+STRIP_MAX_LEN, 2, 4);
    }
}

static void icon_palette(void) {
    banked_memcpy(pal_base_bg+16, menu_icon_palettes+((uint16_t)title_selection<<4), 32, BANK(title_menu));
    if (!in_transition) {
        memcpy(pal_bg+16, pal_base_bg+16, 32);
        pal_dirty=1;
    }
}

static void bubble(uint8_t on) {
    int8_t dy;
    banked_memcpy(&dy, menu_hover+title_hover, 1, BANK(title_menu));
    for (uint8_t col=0; col<10; col++) for (uint8_t row=0; row<2; row++) {
        uint8_t n=col*2+row;
        set_sprite_tile(n, title_selection*40+col*4+row*2);
        set_sprite_prop(n, S_BANK);
        move_sprite(n, 48+col*8, on ? 56+row*16+dy : 0);
    }
}

static void silhouette(uint8_t slot, uint8_t cx, uint8_t y, uint8_t pose) {
    uint8_t flip=pose&128, profile=pose&3;
    for (uint8_t col=0; col<2; col++) for (uint8_t row=0; row<2; row++) {
        uint8_t n=20+slot*4+col*2+row;
        set_sprite_tile(n, 160+profile*8+(flip ? 1-col : col)*4+row*2);
        set_sprite_prop(n, S_BANK|1|(flip ? S_FLIPX : 0));
        move_sprite(n, cx+col*8, y+16+row*16);
    }
}

static void sides(void) {
    silhouette(0,44,84,2); silhouette(1,116,84,130);
    move_sprite(28,0,0); move_sprite(29,0,0);
    move_sprite(30,0,0); move_sprite(31,0,0);
}

static void motion_pose(void) {
    uint8_t pose=(title_motion-1)>>1, positions[9];
    if (title_direction<0) pose=15-pose;
    banked_memcpy(positions, menu_motion+pose*9, 9, BANK(title_menu));
    for (uint8_t k=0; k<3; k++) silhouette(k,positions[k*3],positions[k*3+1],positions[k*3+2]);
}

static void launch(void) {
    game_seed=test_seed ? test_seed : frame_count;
    sfx_play(SFX_START);
    state_change(title_selection==0 ? STATE_WORLD : title_selection==1 ? STATE_EXHIBITION
                 : title_selection==2 ? STATE_TRAINING : STATE_OPTIONS);
}

void title_enter(void) BANKED {
    uint8_t rowbuf[20];
    title_timer=title_hover=title_palette_phase=title_motion=title_tick=title_launch_pending=0;
    progress_load();
    league_active=league_penalties=world_return_training=world_return_mg=0;
    if (title_selection>3) title_selection=1;
    set_mode();
    banked_memcpy(pal_base_bg, menu_bg_palettes, 32, BANK(title_menu));
    banked_memcpy(pal_base_obj, menu_obj_palettes, 16, BANK(title_menu));
    banked_bkg_data(MENU_BG_BASE, MENU_BG_COUNT, menu_bg_tiles, BANK(title_menu));
    banked_sprite_data_vbk1(0, 184, menu_objects, BANK(title_menu));
    for (uint8_t row=0; row<18; row++) {
        banked_memcpy(rowbuf, menu_bg_map+row*20, 20, BANK(title_menu));
        set_bkg_tiles(0,row,20,1,rowbuf);
        banked_memcpy(rowbuf, menu_bg_attr+row*20, 20, BANK(title_menu));
        VBK_REG=1; set_bkg_tiles(0,row,20,1,rowbuf); VBK_REG=0;
    }
    icon_palette(); focus_map(1); pips(); gfx_flush();
    sides(); bubble(1); gfx_sprites(1);
}

void title_update(void) BANKED {
    if ((joy&J_SELECT)&&(joy_pressed&J_B)) {
        music_enabled=!music_enabled;
        if (music_enabled) music_scene(STATE_TITLE); else music_stop();
        return;
    }
    title_timer++;
    title_tick+=8;
    if (title_tick>=60) {
        title_tick-=60;
        if (++title_palette_phase==6) title_palette_phase=0;
        banked_memcpy(pal_base_bg,menu_speed_palettes+title_palette_phase*4,8,BANK(title_menu));
        memcpy(pal_bg,pal_base_bg,8); pal_dirty=1;
        if (!title_motion) { title_hover=(title_hover+1)&15; bubble(1); }
    }
    if (title_motion) {
        if (joy_pressed&(J_A|J_START)) title_launch_pending=1;
        if (++title_motion>32) {
            title_motion=0; title_selection=title_target; title_hover=0; set_mode();
            icon_palette(); focus_map(1); pips(); sides(); bubble(1);
            if (title_launch_pending) launch();
        } else motion_pose();
        return;
    }
    if (joy_pressed&(J_RIGHT|J_LEFT|J_DOWN|J_UP)) {
        title_direction=(joy_pressed&(J_RIGHT|J_DOWN)) ? 1 : -1;
        title_target=(title_selection+title_direction+4)&3;
        title_motion=1; title_launch_pending=0;
        focus_map(0); bubble(0); motion_pose(); sfx_play(SFX_TOUCH);
        return;
    }
    if (joy_pressed&(J_START|J_A)) launch();
}
