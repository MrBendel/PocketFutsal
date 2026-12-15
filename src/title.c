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
#include "title_intro_art.h"

uint8_t game_mode; // legacy IDs: exhibition=0, mini games=1, story=2, options=3
uint8_t title_selection = 1; // Story, Exhibition (initial focus), Mini Games, Options
uint8_t title_timer, title_hover, title_palette_phase;
uint8_t title_motion; // 0 settled; 1..32 (16 poses, two frames each)
int8_t title_direction;
static uint8_t title_tick, title_target, title_launch_pending;
// Boot-only intro; returning from gameplay or Options keeps the static poster.
uint8_t title_intro_active, title_intro_seen, title_intro_frame;
extern uint16_t pal_bg[PAL_COUNT * 4];
extern uint16_t pal_obj[PAL_COUNT * 4];
extern volatile uint8_t pal_dirty;

static void poster_row(uint8_t row, uint8_t queued) {
    uint8_t buf[20], *t;
    if (queued) {
        t=gfx_strip_attr(0,row,0,20);
        banked_memcpy(t,intro_menu_map+row*20,20,BANK(title_intro_art));
        banked_memcpy(t+STRIP_MAX_LEN,intro_menu_attr+row*20,20,BANK(title_intro_art));
    } else {
        banked_memcpy(buf,intro_menu_map+row*20,20,BANK(title_intro_art));
        set_bkg_tiles(0,row,20,1,buf);
        banked_memcpy(buf,intro_menu_attr+row*20,20,BANK(title_intro_art));
        VBK_REG=1; set_bkg_tiles(0,row,20,1,buf); VBK_REG=0;
    }
}

static void intro_palette(const uint16_t *colors) {
    banked_memcpy(pal_base_bg,colors,16,BANK(title_intro_art));
    banked_memcpy(pal_base_obj+8,colors+8,8,BANK(title_intro_art));
    if (!in_transition) {
        memcpy(pal_bg,pal_base_bg,16); memcpy(pal_obj+8,pal_base_obj+8,8); pal_dirty=1;
    }
}

static void menu_palette(void) {
    banked_memcpy(pal_base_bg,menu_bg_palettes,32,BANK(title_menu));
    banked_memcpy(pal_base_bg,intro_mono,8,BANK(title_intro_art));
    if (!in_transition) { memcpy(pal_bg,pal_base_bg,32); pal_dirty=1; }
}

static void intro_pose(uint8_t frame) {
    uint8_t p[4], ball[18];
    banked_memcpy(p,intro_motion+(uint16_t)frame*4,4,BANK(title_intro_art));
    scroll_x=p[0]; move_win(p[1],0);
    banked_memcpy(ball,intro_ball_xy,18,BANK(title_intro_art));
    for (uint8_t i=0;i<6;i++) {
        int16_t y=(int16_t)ball[i*3+1]-p[3];
        set_sprite_tile(32+i,ball[i*3+2]); set_sprite_prop(32+i,2);
        move_sprite(32+i,ball[i*3]+p[2]+8,y<=-16 ? 0 : y+16);
    }
}

static void intro_enter(void) {
    uint8_t buf[20];
    title_intro_seen=title_intro_active=1; title_intro_frame=0;
    fill_bkg_rect(0,0,32,32,0); fill_win_rect(0,0,32,32,0);
    VBK_REG=1;
    fill_bkg_rect(0,0,32,32,8); fill_win_rect(0,0,32,32,9);
    VBK_REG=0;
    for (uint8_t row=0;row<18;row++) {
        banked_memcpy(buf,intro_left_map+row*20,20,BANK(title_intro_art));
        set_bkg_tiles(0,row,20,1,buf);
        banked_memcpy(buf,intro_right_map+row*10,10,BANK(title_intro_art));
        set_win_tiles(0,row,10,1,buf);
    }
    intro_palette(intro_palettes); intro_pose(0); SHOW_WIN;
}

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
            banked_memcpy(t,intro_menu_map+(9+row)*20+7,6,BANK(title_intro_art));
            banked_memcpy(t+STRIP_MAX_LEN,intro_menu_attr+(9+row)*20+7,6,BANK(title_intro_art));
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
    title_timer=title_hover=title_palette_phase=title_motion=title_tick=title_launch_pending=0;
    progress_load();
    league_active=league_penalties=world_return_training=world_return_mg=0;
    if (title_selection>3) title_selection=1;
    set_mode();
    banked_memcpy(pal_base_bg, menu_bg_palettes, 32, BANK(title_menu));
    banked_memcpy(pal_base_obj, menu_obj_palettes, 16, BANK(title_menu));
    banked_bkg_data(MENU_BG_BASE, MENU_BG_COUNT, menu_bg_tiles, BANK(title_menu));
    banked_sprite_data_vbk1(0, 184, menu_objects, BANK(title_menu));
    // Signed BG IDs 128..183 alias the menu's OBJ tiles: leave that hole alone.
    VBK_REG=1;
    banked_bkg_data(0,128,intro_tiles,BANK(title_intro_art));
    banked_bkg_data(184,19,intro_tiles+2048,BANK(title_intro_art));
    VBK_REG=0;
    banked_sprite_data(0,12,intro_ball_tiles,BANK(title_intro_art));
    if (!title_intro_seen) { intro_enter(); gfx_sprites(1); return; }
    title_intro_active=0;
    for (uint8_t row=0;row<18;row++) poster_row(row,0);
    menu_palette();
    icon_palette(); focus_map(1); pips(); gfx_flush();
    sides(); bubble(1); gfx_sprites(1);
}

void title_update(void) BANKED {
    if (title_intro_active) {
        uint8_t f=title_intro_frame;
        // A/Start skips into the menu, consuming the press rather than launching.
        if ((joy_pressed&(J_A|J_START)) && f<168) f=title_intro_frame=168;
        if (f<168) {
            intro_pose(f<84 ? f : 84);
            if (f==84) intro_palette(intro_flash);
            if (f==90) intro_palette(intro_palettes);
            if (f>=120 && (f-120)%3==0)
                intro_palette(intro_fade+(uint16_t)((f-120)/3)*12);
        } else if (f<171) {
            // Six queued rows per vblank; no live tile streaming or LCD reset.
            if (f==168) { intro_pose(84); intro_palette(intro_fade+16*12); }
            for (uint8_t row=(f-168)*6;row<(f-167)*6;row++) poster_row(row,1);
        } else {
            HIDE_WIN; scroll_x=0;
            for (uint8_t i=32;i<38;i++) move_sprite(i,0,0);
            menu_palette(); icon_palette(); focus_map(1); pips(); sides(); bubble(1);
            title_intro_active=0;
        }
        title_intro_frame++;
        return;
    }
    if ((joy&J_SELECT)&&(joy_pressed&J_B)) {
        music_enabled=!music_enabled;
        if (music_enabled) music_scene(STATE_TITLE); else music_stop();
        return;
    }
    title_timer++;
    title_tick+=8;
    if (title_tick>=60) {
        title_tick-=60;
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
