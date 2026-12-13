#ifndef EXHIBITION_H
#define EXHIBITION_H
#include <stdint.h>
extern uint8_t exhibition_format; // 0 singles, 1 doubles (setup preview until engine exists)
extern uint8_t exhibition_sets; // 0/1/2 -> best of 1/3/5
extern uint8_t exhibition_difficulty; // 1..8, CPU stats; your stats stay unchanged
extern uint8_t exhibition_cursor;
#endif
