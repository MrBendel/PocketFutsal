// The power slam's moment (src/play_slam.c). Playtest 2026-12-01: "when you activate,
// we pause gameplay, desaturate the background using a color palette and then perform
// the slam ... I want to do something to make these shots feel really special."
// Kicked, the match holds still SLAM_FREEZE frames: the court goes a dark cool grey
// (the players, the ball and the board keep their colours), the slammer's outline
// flashes, POWER SLAM! along the bottom; then the colour snaps back as the ball goes,
// and the court shakes. Nothing about the shot changes: the other side's counter is
// timed from the release, as before.
#ifndef PLAY_SLAM_H
#define PLAY_SLAM_H
#include <gb/gb.h>
#include <stdint.h>

#define SLAM_FREEZE 24  // frames held
#define SLAM_SHAKE 10   // frames of the shake after
extern uint8_t slam_freeze;  // frames of the hold left (play_update holds while set)
extern uint8_t slam_shake;   // frames of the shake left
extern uint8_t slam_side;    // whose
extern uint8_t slam_count;   // held this match (tests)
extern int16_t slam_sx, slam_sy;  // the slammer on screen, as drawn (play_draw.c sets it)

void slam_start(uint8_t i) BANKED;  // the slam kicked (play.c's strike)
void slam_tick(void) BANKED;        // a frame of the hold, before its draw
void slam_after_draw(void) BANKED;  // after a frame's draw: the shake, the banner off
void slam_load(void) BANKED;        // the match loading: none
#endif
