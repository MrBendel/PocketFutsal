#pragma bank 255
// Attacking actions live in their own ROM bank; the movement/AI bank was full.
#include <gb/gb.h>
#include <rand.h>
#include "input.h"
#include "gfx.h"
#include "game.h"
#include "futsal.h"
#include "futsal_attack.h"
#include "futsal_draw.h"
#include "futsal_fx.h"
#include "sfx.h"
#define team(i) ((uint8_t)((i)>>1))
#define HUMAN(i) (!fs_spectator&&(i)==fs_ctrl)
extern uint8_t fs_ctrl,fs_chain,fs_shot_power,fs_shot_speed,fs_shot_range;
extern uint8_t fs_pickup_lock,fs_held_ticks,fs_last_kicker,fs_action[4];
extern uint8_t fs_air_shot,fs_ball_fall,fs_kicked,fs_view[4],fs_flip[4];
extern uint8_t fs_trail_n,fs_trail_i,fs_receive_grace,fs_counter_wait;
extern uint8_t fs_kickoff_wait,fs_hud_pending,fs_shot_charge;
extern int8_t fs_shot_error;
extern uint16_t fs_switches;
extern int16_t fs_ai_tx[4],fs_ai_ty[4];
uint8_t fs_pass_combo,fs_pass_opening,fs_receive_assist;
uint8_t fs_volley_ready,fs_volley_pending,fs_volley_flash,fs_volley_shooter;
int8_t fs_volley_aim;
uint16_t fs_volley_count;
static int16_t ab(int16_t n){return n<0?-n:n;}
static int16_t clamp(int16_t n,int16_t lo,int16_t hi){return n<lo?lo:n>hi?hi:n;}
// Futnet's launch model: a precise vector at a chosen court speed, then an arc
// calculated from travel time. No direction table and no fixed-duration flight.
// 4096 / a shot's speed (64, 66 .. 128): its flight, sum*16/speed, without a division.
// 256 / t (t 1..40): a volley's start height over its flight, without a division.
static const uint8_t air_rec[41]={0,255,128,85,64,51,43,37,32,28,26,23,21,20,18,17,16,15,14,13,13,12,12,11,11,10,10,9,9,9,9,8,8,8,8,7,7,7,7,7,6};
static const uint8_t shot_inv[33]={64,62,60,59,57,55,54,53,51,50,49,48,47,46,45,44,43,42,41,40,39,39,38,37,37,36,35,35,34,34,33,33,32};
static void kick(uint8_t i, int16_t tx, int16_t ty) {
    static int16_t dx,dy,sum,t;
    static uint8_t speed;
    // Passes clamp their destinations before launch; shot targets are already
    // on the court. Avoid three software clamp calls on busy shot frames.
    dx=tx-fs_ball_x;dy=ty-fs_ball_y;
    if(fs_lob){
        fs_ball_vx=dx<0?-((-dx)>>6):dx>>6;
        fs_ball_vy=dy<0?-((-dy)>>6):dy>>6;
        t=64;fs_ball_z=0;fs_ball_vz=48;
    }else{
    dx=dx<0?-((-dx)>>4):dx>>4;dy=dy<0?-((-dy)>>4):dy>>4;
    sum=ab(dx)+ab(dy);if(!sum)sum=1;
    speed=fs_is_shot?fs_shot_speed:64;
    // At full pace (one division, a shift's numerator), then scaled to this one's:
    // an 8-bit multiply, not a 16-bit one and a second division.
    fs_ball_vx=((uint16_t)ab(dx)<<7)/(uint16_t)sum;
    if(speed!=128)fs_ball_vx=(int16_t)(((uint16_t)(uint8_t)fs_ball_vx*speed)>>7);
    if(dx<0)fs_ball_vx=-fs_ball_vx;
    fs_ball_vy=(dx||dy)?speed-ab(fs_ball_vx):0;if(dy<0)fs_ball_vy=-fs_ball_vy;
    // Speeds are powers of two: distance / speed is a cheap shift. As in
    // Futnet, long deliveries get more air time and short exchanges stay low.
    t=fs_is_shot?(int16_t)(((uint16_t)sum*shot_inv[(speed-64)>>1]+128)>>8):(sum+2)>>2;
    if(t<4)t=4; // Court bounds keep even the longest quick pass below 96.
    fs_ball_vz=(3*(t+1))>>3;
    if(fs_air_shot)fs_ball_vz-=t<=40?(int16_t)(((uint16_t)fs_ball_z*air_rec[t])>>8):fs_ball_z/t;else fs_ball_z=0;
    }
    fs_target_x=tx;fs_target_y=ty;fs_flight_left=t;fs_ball_fall=0;
    fs_air_shot=0;
    fs_kicked=1;
    if(dx)fs_flip[i]=dx<0;if(dy)fs_view[i]=dy<0;
    fs_power_trail=fs_trail_n=0;
    shadow_OAM[18].y=0;shadow_OAM[19].y=0;shadow_OAM[20].y=0;
    fs_owner=NOBODY; fs_last_kicker=i; fs_pickup_lock=10; fs_held_ticks=0; fs_action[i]=10;
    fs_receive_grace=fs_counter_wait=0;
    fs_pass_combo=fs_pass_opening=fs_receive_assist=fs_volley_ready=0;
    fs_volley_pending=NOBODY;
    fs_touch_timer=0;
    sfx_play(SFX_TOUCH);
}
void futsal_pass(uint8_t i, int8_t dx, int8_t dy,uint8_t lob) BANKED {
    static uint8_t mate,human,opening;
    static int16_t tx,ty;
    mate=i^1;
    human=HUMAN(i);opening=fs_kickoff_wait;
    fs_receiver=mate;fs_is_shot=0;fs_lob=lob;
    // A direction sends the receiver into space; neutral leads their current run.
    tx=fs_pl_x[mate];ty=fs_pl_y[mate];
    if(dx||dy){tx+=dx*24*16;ty+=dy*24*16;}
    // (Yours: a quarter of the lead. You take the receiver over as it goes, and the
    // run you'd be led on was the AI's: stop, and a full lead sails past you.)
    else if(HUMAN(i)){tx+=fs_vx[mate]*8;ty+=fs_vy[mate]*8;}
    else {tx+=fs_vx[mate]*32;ty+=fs_vy[mate]*32;}
    kick(i,clamp(tx,14*16,146*16),clamp(ty,16*16,208*16));
    fs_pass_opening=opening;
    fs_pass_combo=human&&!lob&&!opening;
    fs_receive_assist=human&&!lob;
    fs_volley_aim=0;
    // React to the delivery immediately rather than following a stale support run.
    fs_ai_tx[mate]=fs_target_x;fs_ai_ty[mate]=fs_target_y;
    if(human){fs_ctrl=mate;fs_switches++;}  // you play the receiver as it goes
    fs_pass_count++;
    if(lob)fs_lob_count++;
}
void futsal_shoot(uint8_t i, int8_t aim) BANKED {
    static int16_t x;
    static uint8_t roll,power;
    power=fs_shot_power+fs_chain*FS_CHAIN_BONUS;if(power>FS_CHARGE_MAX)power=FS_CHARGE_MAX;
    fs_shot_speed=64+(power<<1);fs_shot_power=fs_chain=0;
    fs_shot_range=team(i)?224-(fs_ball_y>>4):(fs_ball_y>>4);
    x=80+aim*14;if(!aim)x=(rand()&1)?70:90;
    roll=rand();
    if(fs_shot_range>144){
        // Full-court efforts are wild clearances, not goal-seeking lasers.
        x=(roll&1)?128+(roll&7):32-(roll&7);fs_shot_error=x-80;
    }else{
        if(fs_shot_range>96){fs_shot_error=(roll&15)-(roll>>4);if(fs_shot_range>112)fs_shot_error+=fs_shot_error>>1;}
        else if(fs_shot_range>48)fs_shot_error=(roll&7)-((roll>>3)&7);
        else fs_shot_error=(roll&3)-((roll>>2)&3);
        // Futsal has no keepers: what stops a shot is its aim. A snatched one sprays
        // twice as wide, a part charge half as much again; only a full one is true.
        if(power<FS_CHARGE_MAX/2)fs_shot_error<<=1;
        else if(power<FS_CHARGE_MAX)fs_shot_error+=fs_shot_error>>1;
        // (The reds against you, by pace: Casual twice as wide again, Normal half again.)
        if((i&2)&&!fs_spectator&&fs_pace<2)fs_shot_error=fs_pace?fs_shot_error+(fs_shot_error>>1):fs_shot_error<<1;
        x+=fs_shot_error;
    }
    fs_receiver=NOBODY;fs_is_shot=1;fs_lob=0;
    kick(i,x*16,team(i)?224*16:0);fs_power_trail=power>=FS_CHARGE_MAX?48:0;fs_shot_count++;
    futsal_fx_start(fs_ball_x,fs_ball_y,fs_ball_z,fs_aerial[i]!=0);
}
// Called while the incoming delivery still names its receiver. A first-time
// strike is queued for next tick so contact, actors and launch fit the budget.
void futsal_receive(uint8_t i) BANKED {
    if(fs_receiver==i&&i<2&&!fs_spectator){
        if(fs_pass_combo&&fs_volley_ready&&(joy&J_A))fs_volley_pending=i;
        else{
            if(joy&J_A)fs_shot_charge=1; // ordinary shot preparation on a kickoff
        }
    }
    fs_pass_combo=fs_pass_opening=fs_receive_assist=fs_volley_ready=0;
}
