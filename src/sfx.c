#pragma bank 255
// Placeholder sound effects: see sfx.h. Banked (a short call a frame).
// From RogueGB's sfx.c, with PocketFutsal's sounds.
//
// Register reminders (Pan Docs, "Audio"): a square channel's period x gives
// 131072 / (2048 - x) Hz. NRx2 is the envelope: start volume (bits 7-4), up (bit
// 3), pace (bits 2-0, 0 = hold). NR10 is channel 1's sweep: pace (6-4), down
// (bit 3), step (2-0). NR43 is the noise: clock shift (7-4, higher = lower),
// 7-bit "metallic" mode (bit 3), divider (2-0). Writing bit 7 of NRx4 restarts
// the channel.
#include <gb/gb.h>
#include "sfx.h"
#include "music.h"

// A step: how many frames before the next one (for the last step: how long the
// sound holds its channel against lower priorities), then the channel's registers:
// sweep (channel 1 only), duty/length, envelope, period low, period high (or for
// noise: length, envelope, the noise setting, 0).
typedef struct {
    uint8_t frames;
    uint8_t sweep, duty, env, lo, hi;
} Step;

#define P(x) ((x) & 0xFF), (((x) >> 8) & 7)  // a period, low and high bits
#define DUTY12 0x00
#define DUTY25 0x40
#define DUTY50 0x80

// --- the sounds ---
static const Step start[] = {{5, 0, DUTY50, 0xA2, P(1849)}, {10, 0, DUTY50, 0xB3, P(1923)}};
// Noise: lo is the polynomial (NR43), hi unused.
static const Step kick[] = {{2, 0, 0, 0xF1, 0x51, 0}, {6, 0, 0, 0x92, 0x64, 0}};   // a thump
static const Step touch[] = {{3, 0, 0, 0x61, 0x42, 0}};                            // a soft tap
static const Step power[] = {{30, 0x17, DUTY50, 0xF6, P(1500)}};                   // a rising whoosh (sweep up)
static const Step goal[] = {  // a chime rising up a chord
    {5, 0, DUTY50, 0xB2, P(1798)}, {5, 0, DUTY50, 0xB2, P(1849)},
    {5, 0, DUTY50, 0xB2, P(1881)}, {24, 0, DUTY50, 0xC6, P(1923)}};
static const Step whistle[] = {{6, 0, DUTY25, 0xA1, P(1985)}, {2, 0, DUTY25, 0x00, P(1985)}, {16, 0, DUTY25, 0xA3, P(1985)}};
static const Step board[] = {{2, 0, 0, 0x81, 0x34, 0}, {4, 0, 0, 0x51, 0x45, 0}};  // a knock on wood
static const Step catch_[] = {{3, 0, DUTY50, 0x91, P(1650)}, {6, 0, DUTY50, 0x82, P(1750)}};
static const Step parry[] = {{3, 0, 0, 0xF1, 0x33, 0}, {10, 0, 0, 0xC3, 0x55, 0}};
static const Step charge[] = {{3, 0, DUTY25, 0x71, P(1923)}, {6, 0, DUTY25, 0x81, P(2004)}};
static const Step tick[] = {{3, 0, DUTY12, 0x51, P(1985)}};                        // a short high blip
static const Step half[] = {{3, 0, DUTY25, 0x81, P(1899)}, {5, 0, DUTY25, 0x91, P(1949)}};  // two notes up

static const Step pip1[] = {{2, 0, DUTY50, 0x61, P(1798)}, {4, 0, DUTY50, 0x41, P(1849)}};  // a pip: a step up
static const Step pip2[] = {{2, 0, DUTY50, 0x71, P(1849)}, {4, 0, DUTY50, 0x51, P(1899)}};
static const Step pip3[] = {{2, 0, DUTY50, 0x81, P(1899)}, {4, 0, DUTY50, 0x61, P(1923)}};
static const Step ready[] = {  // full: up four notes, the last held
    {3, 0, DUTY50, 0xA1, P(1798)}, {3, 0, DUTY50, 0xA1, P(1849)}, {3, 0, DUTY50, 0xB1, P(1899)}, {16, 0, DUTY50, 0xC3, P(1949)}};

// Papery transients with a short lower body, separated by real silence. The old
// low-clock, constantly retriggered noise read as a rolling hiss, not hands.
// 15-bit noise throughout: faster clocks give claps bite without a pitched buzz.
#define CLAP(v, body, gap, clock) \
    {2,0,0,((v)<<4)|1,clock,0}, \
    {1,0,0,((body)<<4)|1,0x23,0}, \
    {gap,0,0,0x08,0x23,0} // zero volume, DAC stays on during the gap
static const Step applause[] = {
    CLAP(10,5,4,0x13), CLAP(8,4,2,0x12), CLAP(11,5,6,0x13),
    CLAP(7,3,2,0x14), CLAP(9,4,5,0x12), CLAP(8,4,4,0x13),
    CLAP(6,3,3,0x14), CLAP(7,3,6,0x13), CLAP(5,2,5,0x12),
    CLAP(4,2,5,0x14)}; // 72 frames, tapering into space rather than a noise wash
static const Step slam_rise[] = {
    {6,0,DUTY25,0x92,P(1450)},{6,0,DUTY25,0xA2,P(1700)},
    {6,0,DUTY50,0xC2,P(1849)},{6,0,DUTY50,0xE2,P(1949)}};
static const Step slam_hit[] = {
    {3,0x1B,DUTY50,0xF2,P(1849)},{5,0,DUTY50,0xD2,P(1500)},
    {14,0,DUTY25,0xA2,P(1050)}};
static const Step slam_crash[] = {
    {3,0,0,0xF1,0x33,0},{5,0,0,0xC2,0x54,0},{14,0,0,0x82,0x65,0}};

// Each sound's channel (0 = channel 1, 1 = channel 2, 2 = channel 4), priority,
// step count and steps, as separate arrays: plain byte indexing (an array of
// structs would multiply, a slow routine on this CPU).
#define N(steps) (sizeof(steps) / sizeof(Step))
static const uint8_t snd_ch[SFX_COUNT] = {1, 2, 2, 0, 1, 1, 2, 1, 2, 1, 1, 1, 1, 1, 1, 0, 2, 0, 0, 2};
static const uint8_t snd_prio[SFX_COUNT] = {4, 4, 1, 5, 6, 5, 2, 3, 5, 2, 1, 2, 2, 2, 2, 5, 8, 7, 7, 7};
static const uint8_t snd_n[SFX_COUNT] = {N(start), N(kick), N(touch), N(power), N(goal), N(whistle), N(board), N(catch_), N(parry), N(charge), N(tick), N(half), N(pip1), N(pip2), N(pip3), N(ready), N(applause), N(slam_rise), N(slam_hit), N(slam_crash)};
static const Step *const snd_steps[SFX_COUNT] = {start, kick, touch, power, goal, whistle, board, catch_, parry, charge, tick, half, pip1, pip2, pip3, ready, applause, slam_rise, slam_hit, slam_crash};

uint8_t sfx_last = 0xFF;
uint16_t sfx_played;
// Per channel (0: channel 1, 1: channel 2, 2: channel 4), as plain globals (the
// compiler's array indexing is slow): the step playing, steps after it, frames
// left in it, the sound's priority (0 = free).
const Step *step0, *step1, *step2;
uint8_t more0, more1, more2;
uint8_t left0, left1, left2;
uint8_t prio0, prio1, prio2;
uint8_t sfx_busy;  // channels with a sound being stepped (a bit each)

#define WRITE0(s)     NR10_REG = (s)->sweep; NR11_REG = (s)->duty; NR12_REG = (s)->env; NR13_REG = (s)->lo;     NR14_REG = 0x80 | (s)->hi  /* restart, no length limit */
#define WRITE1(s)     NR21_REG = (s)->duty; NR22_REG = (s)->env; NR23_REG = (s)->lo; NR24_REG = 0x80 | (s)->hi
#define WRITE2(s)     NR41_REG = (s)->duty; NR42_REG = (s)->env; NR43_REG = (s)->lo; NR44_REG = 0x80

void sfx_init(void) BANKED {
    NR52_REG = 0x80;  // sound on
    NR50_REG = 0x77;  // full volume, both sides
    NR51_REG = 0xFF;  // every channel to both sides
    sfx_busy = 0;
    prio0 = prio1 = prio2 = 0;
}

#define START(n, st, prio, count)     if (prio##n > (prio)) return;     if(music_active) music_claim((n)==2?3:(n));     step##n = (st); more##n = (count) - 1; left##n = (st)->frames; prio##n = (prio);     sfx_busy |= 1 << n;     WRITE##n(st)

void sfx_play(uint8_t id) BANKED {
    const Step *st = snd_steps[id];
    uint8_t prio = snd_prio[id], n = snd_n[id];
    switch (snd_ch[id]) {
    case 0: START(0, st, prio, n); break;
    case 1: START(1, st, prio, n); break;
    default: START(2, st, prio, n); break;
    }
    sfx_last = id;
    sfx_played++;
}

void sfx_score(void) BANKED {
    sfx_play(SFX_APPLAUSE);
    sfx_play(SFX_GOAL);
}

// One channel's frame: count down its step; then the next step, or free the
// channel (the hardware envelope fades what's left).
#define STEP(n)     if ((sfx_busy & (1 << n)) && !--left##n) {         if (!more##n) {             sfx_busy &= ~(1 << n);             prio##n = 0;             if(music_active) music_release((n)==2?3:(n));         } else {             more##n--;             step##n++;             left##n = step##n->frames;             WRITE##n(step##n);         }     }

void sfx_update(void) BANKED {
    if (!sfx_busy) return;
    STEP(0)
    STEP(1)
    STEP(2)
}
