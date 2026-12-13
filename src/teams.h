// Players and teams (2v2 plan, phase 1: docs/design/2v2-futnet-plan.md).
//
// The match's state is kept per player (pl_*, meet_*: MAX_PLAYERS slots) and per side
// (score, sets, the rings: SIDES slots). The players are numbered so the team is the
// low bit: 0 you and 1 the CPU, as in 1v1, then 2 your partner and 3 the CPU's partner.
// So SIDE_YOU / SIDE_CPU (game.h) name a team and its first player both, and a 1v1
// match, n_players 2, uses the first two slots of everything exactly as before.
#ifndef TEAMS_H
#define TEAMS_H

#include <stdint.h>

#define MAX_PLAYERS 4   // doubles' four; singles uses players 0 and 1
#define SIDES 2         // the two teams (one a side of the net)
#define TEAM(i) ((i) & 1)        // player i's side: SIDE_YOU or SIDE_CPU
#define PARTNER(i) ((i) ^ 2)     // player i's teammate (doubles)
#define FOE(i) ((i) ^ 1)         // the player across from i (in 1v1 the only one)

extern uint8_t n_players;  // players in this match: 2 (singles) or 4 (doubles, to come)

#endif
