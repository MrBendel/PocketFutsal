#pragma bank 255
// Match tuning and audio kept accessible from the illustrated title menu.
#include <gb/gb.h>
#include <gb/cgb.h>
#include <string.h>
#include "state.h"
#include "input.h"
#include "gfx.h"
#include "sfx.h"
#include "music.h"
#include "game.h"
#include "play_stats.h"
#include "sprites.h"
#include "exhibition_art.h"

uint8_t options_cursor;
static const char *const difficulties[]={"CASUAL","NORMAL","EXPERT"};
static const uint16_t cursor_pal[]={0,RGB8(248,248,248),RGB8(96,96,112),RGB8(24,20,32)};

static void lines(void) {
    char level[]="PLAYER LEVEL  4    ";
    bkg_text(1,5,"DIFFICULTY         ");
    bkg_text(12,5,difficulties[fn_pace]);
    bkg_text(1,7,match_sets==3 ? "MATCH  BEST OF 5   " : match_sets==2 ? "MATCH  BEST OF 3   " : "MATCH  ONE SET     ");
    bkg_text(1,9,you_ai ? "PLAYER AI         " : "PLAYER YOU        ");
    level[14]='0'+pl_speed_lv[SIDE_YOU]; bkg_text(1,11,level);
    bkg_text(1,13,music_enabled ? "MUSIC  ON         " : "MUSIC  OFF        ");
    bkg_text(1,15,"BACK               ");
    move_sprite(0,8,5*8+16+options_cursor*16);
}

void options_enter(void) BANKED {
    uint8_t heading_map[20];
    palettes_menu();
    // Rally Club's neon heading theme; ordinary text and controls keep their palette.
    pal_base_bg[TITLE_PAL_GOLD*4+0]=RGB8(16,24,40);
    pal_base_bg[TITLE_PAL_GOLD*4+1]=RGB8(192,248,64);
    pal_base_bg[TITLE_PAL_GOLD*4+2]=RGB8(32,216,232);
    pal_base_bg[TITLE_PAL_GOLD*4+3]=RGB8(40,40,104);
    memcpy(pal_base_obj+(SPR_PAL_BALL<<2),cursor_pal,sizeof cursor_pal);
    banked_sprite_data(0,SPRITES_TILE_COUNT,sprites_tiles,BANK(sprites));
    // Native italic word tiles support the three-pixel overhang without
    // squeezing glyphs into the dynamic text reader's eight-pixel canvas.
    banked_bkg_data(SCENE_TILES,20,ex_options_heading_tiles,BANK(exhibition_art));
    for(uint8_t k=0;k<20;k++)heading_map[k]=SCENE_TILES+k;
    set_bkg_tiles(5,1,10,2,heading_map);
    VBK_REG=1;fill_bkg_rect(5,1,10,2,TITLE_PAL_GOLD);VBK_REG=0;
    bkg_text(1,17,"L/R CHANGE  B BACK");
    options_cursor=0;
    set_sprite_tile(0,0); set_sprite_prop(0,SPR_PAL_BALL);
    lines();
}

void options_update(void) BANKED {
    if (joy_pressed&J_B) { sfx_play(SFX_TOUCH); state_change(STATE_TITLE); return; }
    if (joy_pressed&(J_DOWN|J_UP)) {
        options_cursor=(joy_pressed&J_DOWN) ? (options_cursor+1)%6 : (options_cursor ? options_cursor-1 : 5);
        sfx_play(SFX_TOUCH); lines(); return;
    }
    if (!(joy_pressed&(J_LEFT|J_RIGHT|J_A|J_START))) return;
    uint8_t backward=joy_pressed&J_LEFT;
    switch(options_cursor) {
        case 0: fn_pace=backward ? (fn_pace ? fn_pace-1 : 2) : (fn_pace+1)%3; break;
        case 1: match_sets=backward ? (match_sets>1 ? match_sets-1 : 3) : (match_sets<3 ? match_sets+1 : 1); break;
        case 2: you_ai=!you_ai; break;
        case 3: {
            uint8_t lv=pl_speed_lv[SIDE_YOU];
            lv=backward ? (lv>1 ? lv-1 : 8) : (lv<8 ? lv+1 : 1);
            for(uint8_t k=0;k<MAX_PLAYERS;k++) pl_speed_lv[k]=pl_control_lv[k]=pl_power_lv[k]=lv;
            break;
        }
        case 4: music_enabled=!music_enabled; if(music_enabled) music_scene(STATE_OPTIONS); else music_stop(); break;
        case 5: state_change(STATE_TITLE); break;
    }
    sfx_play(SFX_TOUCH); lines();
}
