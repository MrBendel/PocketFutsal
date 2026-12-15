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

// Slow motion (playtest 2026-12-14: "the animations are happening so fast ... I just
// couldn't really see what was going on"): a slam crossed in ~17 frames, its trick in
// sight for ~8. From the let-go till it's SLOW_PAST px past the net, the match runs
// every other frame (all of it: players, ball, trick, all at half speed), then full
// speed for the last stretch, so the counter's timed as before.
#define SLOW_PAST 40
extern uint8_t slam_slow;  // frames of it so far (0: off)
uint8_t slam_skip(void) BANKED;  // play_update, each rally frame: 1 to hold this one

// Each character's power slam has its own trick (playtest 2026-12-12: "players can
// earn different power moves based on their abilities"), in how it's drawn only: the
// ball's path, where it lands and the timed counter are the gold slam's, so the CPU
// reads it as before. Snake: the ball swings side to side, a wave that dies as it
// comes down (true at the ground). Vanish: it blinks out after the kick and only its
// shadow goes on, back in sight well before it reaches you. Ghost: it splits in three,
// two of them ghosts with no shadow, see-through (paler: half their colour, half a pale cyan),
// that drift apart and fade past the net.
// Cannon (the one that's more than drawing): an iron ball, and it lands like one. The
// court shakes as it hits; whoever it knocks down stays down half as long again, and
// a timed counter only just stops it: the return goes back plain, not on fire, and
// the one who met it is shoved back.
#define TRICK_NONE 0
#define TRICK_SNAKE 1
#define TRICK_VANISH 2
#define TRICK_GHOST 3
#define TRICK_CANNON 4
#define TRICK_HIDE (-128)  // trick_step: don't draw the ball
extern uint8_t slam_trick;   // the slam in flight's trick (TRICK_*)
extern uint8_t trick_t;      // frames it's flown since the hold let go
extern uint8_t ghost_on;     // the ghosts drawn this frame
extern int8_t ghost_dx[2];   // their x off the ball's, as drawn
// In the career they're earned (playtest 2026-12-13): the gold slam till you've won a
// division (your first promotion), then your character's; your rivals throw theirs
// from Division 2 up. Everywhere else (exhibition, doubles) every one's open.
uint8_t power_earned(uint8_t i) BANKED;
void power_name(uint8_t ch, char *out) BANKED;  // a character's, as the banner names it
int8_t trick_step(uint8_t bz) BANKED;  // a frame of it (play_draw.c): the ball's x offset, or TRICK_HIDE
#endif
