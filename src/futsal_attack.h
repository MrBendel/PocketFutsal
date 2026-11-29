#ifndef FUTSAL_ATTACK_H
#define FUTSAL_ATTACK_H
#include <gb/gb.h>
#define FS_CHAIN_MAX 2
#define FS_CHAIN_BONUS 8
extern uint8_t fs_pass_combo,fs_pass_opening,fs_receive_assist;
extern uint8_t fs_volley_ready,fs_volley_pending,fs_volley_flash,fs_volley_shooter;
extern int8_t fs_volley_aim;
extern uint16_t fs_volley_count;
void futsal_pass(uint8_t i,int8_t dx,int8_t dy,uint8_t lob) BANKED;
void futsal_shoot(uint8_t i,int8_t aim) BANKED;
void futsal_receive(uint8_t i) BANKED;
#endif
