# 2v2 Futnet: the plan (2026-12-06)

Doubles futnet: you and a CPU partner against two CPUs, on the arena, with the strikes,
sets and slams the 1v1 match already has. Written as a plan; what's built so far is in the
"Phase ..." sections under "How to build it" (playable from the exhibition setup since
2026-12-08). The user's decisions (2026-12-07) are in "The decisions, together" at the end.

(The removed 2v2 *futsal* mode, README "2v2 futsal ... removed", was a different game:
goals, passes, a long court. Nothing here brings it back; its git history before
2026-12-04 is worth reading for its teammate AI and sprite budget notes.)

## The rules

Futnet doubles, as far as checked (a French league's rules sheet, Côte-d'Or FFF; to
confirm against the current UNIF / FIFTA rulebook before tuning):

| | Singles (now) | Doubles |
| --- | --- | --- |
| Players | 1 a side | 2 a side, no keeper (there are none in futnet either) |
| Touches | 2, one player, back to back fine | **3 a side**, never the same player twice in a row |
| Bounces | 1 a side | 1 a side (to confirm) |
| Net | 1.10 m | the same |
| Court | ours: 144 x 224 px | real doubles courts are bigger than singles: **(decide)** keep ours, or widen |

What changes in play: the third touch is the point of doubles. Receive (touch 1),
set (touch 2, the partner), attack (touch 3, the first player again). Our set-up touch
(B with the d-pad, `pop_aim`) becomes the partner's job as often as yours: the set-and-
slam we just built is the heart of the mode.

**(decide) Recommendation:** 3 touches a side, not twice in a row, 1 bounce a side;
keep the court's size (the camera and the arena art stay as they are) and tune by
player speed and reach instead.

## Who you control

**(decide)** Three ways, in order of recommendation:

1. **You always play the same one; your partner is AI** (Mario Tennis doubles). Simple
   to read; the partner AI has to be good, and it's the biggest piece of work.
2. **Control switches to whoever's nearest the ball** (FIFA-style), the other on AI.
   More to do for you, less riding on the partner AI, but switching mid-rally on a
   small screen is easy to lose track of.
3. **Two players on a link cable** (one Game Boy each). Later: needs link code we don't
   have, and the partner AI is still needed for one-player games.

Commands for your partner, if (1): B with the d-pad already aims a set; in doubles a
B touch could **call for the set** ("set me up": your partner sets toward you) and A could
mean "you take it". One button each, no menus.

## The CPU in doubles

Each AI player (your partner and both opponents) needs, beyond the 1v1 CPU:

- **Who takes it.** The ball's coming: the nearer to where it'll come down takes it, the
  other covers. Touch 2 goes to whoever didn't take touch 1 (the rule).
- **Formation.** One up, one back, or side by side, switching as the rally goes. Mario
  Tennis's partners mostly go one up, one back; futnet teams set near the net and attack.
- **Roles in the three touches.** Receive soft and up (a control touch), set toward the
  partner (forward, `POP_FWD`, or along the net), attack from the set (header, volley,
  bicycle, slam). The CPU's sets (`cpu_ready`, `pop_aim`) are where this starts.
- **Covering.** After your team attacks, both back into position; where the other side's
  two stand decides the aim (the 1v1 CPU aims away from you; in doubles, at the gap).

The difficulty curve from today (play_stats.c) carries over per player; a partner AI
has its own skill (as the bots' `ai_skill`, src/play_ai.c).

## What 1v1 assumes, measured

The match is written for two players, one a side, and the index is both:

- **94 arrays of `[2]`** in src (positions, moves, meters, shots, stats...), and
  `SIDE_YOU` / `SIDE_CPU` used ~370 times (play.c 146, play_mini.c 57, play_ai.c 45,
  play_stats.c 41, play_draw.c 23, play_hud.c 16, and more). `i ^ 1` means "the other
  player" in 11 places in play.c.
- **Touches and the holder** (`touches`, `holder`, `last_touch`) count per side; doubles
  needs per side *and* who touched last.
- **The CPU** is one player's code (`cpu_update`, `cpu_ready`, `cpu_pick`), tied to
  `SIDE_CPU`.
- **Sprites:** a player is up to 8 of the 40 (4 for the body, 2 more for a slide or
  bicycle frame, 2 for the shadow with the power gauge). Four players: 32, plus the
  ball, its shadow, its trail (4), the slam ring (up to 10), the zone (2), NICE! and
  the A+B hint (5). Over 40, and ten a line is the hardware's limit: two players side
  by side at one depth are 8 of a line already.
- **Palettes:** all 8 sprite palettes are taken (you blue, the CPU red, flash, two
  trails, ball, fire, UI). Each character's skin is in its palette, so teammates share
  one: same skin tones, or a 2-colour team kit with skin in shared colours.
- **Pose art:** slides, bicycles, falls and reactions stream from work RAM banks 2-5,
  one bank per player per kind. GBC has banks 1-7: four players don't fit that way.
- **ROM:** banks 1-14 are full (bank 15 has 7 KB). The ROM sizes itself (MBC5, up to
  8 MB), so a doubles match in new banks costs nothing but care with `BANKED` calls.
  Bank 0: 2.5 KB free (84%).
- **RAM:** 1,968 bytes free above the globals. Doubling the per-player state is a few
  hundred.
- **Frame budget:** the busiest 1v1 frame measured lately was 88k of 131k cycles. Two more players
  (movement, AI, drawing) won't fit without care: the AI ones can think every other
  frame, staggered.

## How to build it (phases)

Each phase ships on its own, tests green, the 1v1 match unchanged.

1. **Players by index, sides by team** (no new gameplay). `NPLAYERS` 2 or 4,
   `team(i)`; arrays `[4]`; `SIDE_YOU` / `SIDE_CPU` become player 0 and the first
   opponent where they mean a player, team 0 / team 1 where they mean a side. 1v1 runs
   with two. The biggest, dullest step: do it by file, with the tests as the net, and a
   bot match before and after to show nothing moved.
2. **Drawing four**: the sprite budget first (`build/scratch/oamscan.mjs` counts a
   line). Likely: one shadow sprite for the far players, no gauge for AI players, the
   slam ring smaller in doubles, and flicker (alternate frames) as the last resort for
   lines past ten. Team palettes. Pose streaming: teammates as one character, or the
   big poses copied from ROM straight to VRAM through the vblank queue (measure it).
3. **Doubles rules**: three touches, not twice in a row, the banners (3 TOUCHES! now
   "4 TOUCHES!"/"TWICE!": **(decide)** wording), serving order (the server rotates
   within a team after each side-out, as in volleyball? **(decide)**).
4. **Team AI**: who takes it, formation, the three-touch roles, covering. Your partner
   first (it's the one you'll judge), then the opponents as the same code.
5. **Your controls** in doubles: the call for a set, the partner's set coming to you.
6. **Front end**: 2v2 on the title next to 1v1 (Casual / Normal / Expert apply), then
   picking a partner on the select screen, then, later, the career.

### Phase 1, done (2026-12-08)

`src/teams.h`: `MAX_PLAYERS` 4, `SIDES` 2, `n_players` (2 for now), `TEAM(i)`,
`PARTNER(i)`, `FOE(i)`. The players are numbered so the team is the low bit: 0 you, 1 the
CPU, 2 your partner, 3 the CPU's partner. So `SIDE_YOU` / `SIDE_CPU` stay right both as
a team and as its first player, and 1v1 uses slots 0 and 1 exactly as before: the ~370
uses of them didn't need to change.

- The match's per-player state (every `pl_*` and `meet_*`, `sp_try`/`sp_age`, the
  stats, `pl_char`) is sized `[MAX_PLAYERS]`; the per-side state (`score`, `sets`, the
  rings `hoop_*`) `[SIDES]`. About 110 bytes more work RAM (2.3 KB still free).
- The loops over players run to `n_players` (a point's reset, readying, the stats). The
  stats apply the CPU's difficulty to every CPU-team player.
- "The other one" is spelled by meaning: `TEAM(i) ^ 1` for the other side (a third
  touch's point), `FOE(i)` for the player across (in doubles, the one diagonally
  across; phase 4 can pick the nearer).
- Checked: all 233 tests and golden screens unchanged, and a bot match (casual and
  expert, average and strong bots, seeds 1-2) scores point for point the same as before.

Left for later phases, on purpose: the drawing's per-player arrays (`pl_oam`, the slide
and reaction art in WRAM banks, `knockdown_shown`) stay two until phase 2 budgets the
sprites; `touches` / `holder` / `last_touch` still count by side (phase 3 adds who
touched last); `cpu_update` still runs player 1 only (phase 4).

### Phase 2, first step done (2026-12-08): four drawn

A doubles match (`match_doubles`, set by the tests: the setup still says COMING SOON)
has `n_players` 4 (play_stats.c `stats_apply`). The partners stand across the middle
from their teammates at the serve (the server's 40 px off the net, the receiver's level
with theirs: `serve_place`) and don't move yet (phase 4).

- **Sprites:** the partners' bodies take the bursts' eight (OAM 20-27: no hit bursts in
  doubles yet), their shadows the trail's four (OAM 11-14: one 16 px shadow each, no
  gauge, hidden while the score box's faces borrow them; no trail in doubles yet).
- **Art and palettes:** each partner wears its teammate's character and palette (the
  tiles in VRAM are the first two players'). The streamed poses (slide, bicycle,
  knockdown, a point's reaction) need a player's own tiles and WRAM banks, so a partner
  shows the plain ones (`player_move_pose`'s lying, the bicycle's lift on its stand).
- **Measured:** 1,500 frames of a doubles rally stay inside the frame budget
  (tests/doubles.test.mjs); singles draws exactly as before.

Still to do in phase 2: the partners in their own characters and clothes (the user's
decision 4: VRAM for two more sets of poses, and two more palettes, e.g. the trails'),
the bursts and the trail back in doubles (fewer sprites each, or shared), depth order
among four (a partner nearer than its teammate still draws under it), and a check of
ten sprites a line with four players level.

### Phases 3-6, first pass (2026-12-08): the partners play, from the setup

Doubles starts from the exhibition setup (DOUBLES there; the career stays singles:
`stats_apply` only on the exhibition's `game_mode`).

- **Rules** (play.c): three touches a side (`touches` past 2 + 1 in doubles: 4 TOUCHES! on
  the banner), never the same player twice in a row: `last_hitter` (the player, beside
  `last_touch`, the side), and a player who touched it last on their own side can't play it
  again (player_update skips them), so it's never a fault, only a ball left for the partner.
- **Serves** (play_stats.c `serve_place`): round all four, a point each: you, the CPU,
  your partner, its partner (`serve_turn`). `server` is the player now (`TEAM(server)` the
  side). The server's opposite number (0 and 1, 2 and 3) receives in the box, both receivers
  back; the server's partner up at the net.
- **The AI** (src/play_team.c, new: play.c's bank was full, so `cpu_update` moved out as
  `ai_think(i)`, any AI player either side; singles runs it for the CPU alone, exactly as
  before, the bot match point for point the same): each team's `team_taker` goes for the
  ball, the one nearer where it'll meet it (12 px of hysteresis; your partner only when it's
  clearly theirs, and never once you've readied), and not the one who touched it last; the
  other waits on its own side of the court, 28 px off the middle. On a team's first touch
  the AI sets for its partner (4, 5, 6 in 8 by the difficulty: `duo_set_pace`); the
  partner runs under it and attacks (`pop_finish`: the bicycle, the side volley). A set
  in doubles goes to where the partner stands (`pop_aim`; playtest 2026-12-08: "assist
  the player in making sure pops go closer to the AI character"): your B pop with no
  d-pad, or LEFT/RIGHT held as you press for 26 px to that side of them (UP and DOWN are
  the forward and back sets as in singles). Your partner's sets come to you the same way. Your partner never spends your power meter.
- **Frame budget:** four players drawn and three AIs were over a frame on strikes (155k).
  In doubles each AI thinks every other frame (the CPU's side odd, yours even) and on no
  strike frame, keeping its way between; on a frame the flight changes the partners hold
  still and aren't redrawn. Worst over 36,000 frames of bot doubles: 126.5k of 131k
  (normal frames about 90k). Tight: anything more per frame in doubles needs room found.
- **Measured** (bot doubles, 4 seeds): every player touches the ball about as often, sets
  then attacks by the partner on both teams, no fourth touches; points mostly two to six
  touches. Tests: tests/doubles.test.mjs.

Still to do: the partners in their own characters (after the play's right, the user
2026-12-08), bursts and the trail back in doubles, depth order among four, ten sprites a
line, a call for the set (phase 5's B), the team aiming at the gap between the two
across, and playtests.

## How we'll know it plays

- Tests per phase as now (golden screens for four players, the touch rules, a partner
  set and slam).
- Bot matches: `tools/progression.mjs` with four bots; rally length (touches a point)
  should go up from 1v1's median 4, and the third touch should be an attack most of the
  time.
- Your playtests on Pages, phase 4 onward.

## The decisions, together (the user, 2026-12-07)

1. **Rules:** 3 touches a side, never the same player twice in a row, 1 bounce a side. Yes.
2. **Court:** keep our size. Yes.
3. **Control:** you only ever control your own player; your partner is always AI.
4. **Teammates' look:** a team kit in tournaments (the career); otherwise each in their own
   clothes. (Own clothes means each player's own palette, four in a match: phase 2 has to
   find them, e.g. by sharing the trails' two.)
5. **Serving order:** serves alternate (between the teams and, within a team, between its
   two players: the exact order to settle in phase 3).
6. **Where it lives first:** picking Exhibition opens a setup screen: singles or doubles,
   1, 3 or 5 sets, Easy, Medium or Hard. Built (src/setup.c, README "Exhibition setup");
   doubles there says COMING SOON until phase 6 starts it.
