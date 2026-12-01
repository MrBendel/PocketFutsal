// Cheap visual phases; match timers and collision timing remain in play.c.
#include "game.h"
#include "player_anim.h"
uint8_t player_move_pose(uint8_t move, uint8_t timer, uint8_t front, uint8_t *lie, int8_t *lift) {
    uint8_t view=front?80:0, extra=front?8:0;
    *lie=0; *lift=0;
    if(move==MOVE_DOWN) return timer>32?64:timer>24?144:168;
    if(move==MOVE_BICYCLE) {
        // Authored frames are streamed by play_draw; retain the lift but never
        // select the retired rotated/tuck placeholders as a fallback.
        if(timer>20) { *lift=4; return 24+view; }
        if(timer>12) { *lift=12; return 24+view; }
        if(timer>8) { *lift=8; return 24+view; }
        if(timer>4) { *lift=2; return 24+view; }
        return 24+view;
    }
    if(move==MOVE_HEADER) {
        // 18 ticks: takeoff 0-2, contact 3-8, land 9-13, ready 14-17.
        // Airtime is drawn inside the contact canvas; shadows never move.
        if(timer>15) return 56+view;
        if(timer>9) return 48+view;
        if(timer>4) return 184+extra;
        return 24+view;
    }
    if(timer<=4) return 24+view;
    if(timer<=8) return 200+extra;
    if(move==MOVE_SLIDE && timer>60) return 24+view;
    *lie=1;
    return 160;
}
