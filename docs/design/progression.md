# Futnet progression: easy, medium and hard profiles (2026-12-02)

Asked: "come up with profiles for easy medium and hard so we can evaluate how progression
in the RPG aspect of the game will work". Two kinds of profile, crossed:

- **CPU opponents**, three tiers. Proposals only, measured before anything in the game changes:
  the title's Casual / Normal / Expert and the league's divisions still set only `fn_pace`.
- **You, as a person**: the bot that plays your side (`you_ai`, src/play_ai.c) at three
  skills (`ai_skill`). The old bot (`ai_skill` 0) is unchanged, and the tests use it.

`tools/progression.mjs` plays bot points for every CPU tier, skill and level of yours, and
reports the share of points you win and from it the chance of taking a set (first to 11
by two). Your three match stats (Speed, Control, Power, 1-8) are all at the level unless
`STATS=` picks some. Run it with `node tools/progression.mjs` after a build (about 5
minutes on 22 cores for the whole grid; `FRAMES`, `SEEDS`, `LEVELS`, `SKILLS`, `PROFILES`
narrow it). Results go to build/progression.json.

## The profiles

| CPU | `fn_pace` | Speed | Control | Power (after `fn_pace`) | meant for |
| --- | --- | --- | --- | --- | --- |
| easy | 0 | 3 | 3 | 4 (2) | Div 3 |
| medium | 1 | 4 | 4 | 4 (4) | Div 2, the old Normal |
| hard | 2 | 6 | 6 | 5 (7) | Div 1 / Premier |

The CPU also keeps its old handicaps at every level: 2 SUB a frame slower, and 4 more
charge to meet a ball on fire.

| you play | reacts after the CPU strikes | reads where it'll meet the ball | presses after the first | times the power slam coming |
| --- | --- | --- | --- | --- |
| weak | 22-37 frames | ±15 px | 0-1 | 0-15 frames out (5 is the window) |
| average | 14-29 | ±7 px | 1-2 | 0-7 |
| strong | 8-15 | ±3 px | 2-3 | 0-3 |

The bot still reads the game's trace, so even "weak" knows where the ball's going.
It's a person with good instincts and bad execution, not a beginner.

## Results

Each cell is about 180 points (3 seeds x 30,000 frames). Each entry is points won / sets won.

| CPU | you play | L1 | L2 | L4 | L6 | L8 |
| --- | --- | --- | --- | --- | --- | --- |
| easy | weak | 24% / 0% | 16% / 0% | 15% / 0% | 34% / 5% | 33% / 5% |
| easy | average | 28% / 1% | 23% / 0% | 21% / 0% | 55% / 70% | 41% / 20% |
| easy | strong | 29% / 2% | 29% / 2% | 29% / 2% | 58% / 77% | 48% / 43% |
| medium | weak | 27% / 1% | 14% / 0% | 21% / 0% | 32% / 3% | 31% / 3% |
| medium | average | 26% / 1% | 28% / 1% | 33% / 5% | 57% / 74% | 46% / 35% |
| medium | strong | 41% / 18% | 33% / 4% | 40% / 17% | 59% / 81% | 44% / 27% |
| hard | weak | 22% / 0% | 15% / 0% | 21% / 0% | 30% / 2% | 29% / 2% |
| hard | average | 28% / 1% | 27% / 1% | 28% / 1% | 43% / 25% | 38% / 12% |
| hard | strong | 29% / 2% | 30% / 2% | 37% / 11% | 52% / 58% | 41% / 20% |

Points are short: a median of 3 touches, the 90th percentile 6. Almost every point ends with the
ball bouncing twice on the side that couldn't reach it (90%+). Nets, outs and faults are rare.

One stat at a time (the others at 4), an average player against the medium CPU, points won:

| your level | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| all three | 26% | 28% | 28% | 33% | 42% | 57% | 55% | 46% |
| Control | 15% | 17% | 28% | 33% | 46% | 54% | 50% | 51% |
| Power | 52% | 46% | 35% | 33% | 37% | 37% | 34% | 38% |
| Speed | 34% | 34% | 29% | 33% | 31% | 37% | 38% | 35% |

## What it says

1. **Control is the only stat that wins points.** It takes your aim to the lines, and the CPU
   can't reach them. Going from 1 to 6 takes you from 15% to 54% of points.
2. **Power works backwards.** At Power 1 you win 52% of points; from Power 3 up, about 35%.
   Weaker drives beat the CPU more often. A slower ball still lands where it's aimed, and the
   CPU seems to handle quick balls better than slow ones (its plant and ready distances are
   fixed, `CPU_PLANT` / `CPU_LATE`). This needs a look before Power can be something you train.
3. **Speed hardly matters**, because the bot reads every ball from the trace, so reach is never
   what it's short of. A person is. This is the one stat the bot can't measure well. It needs a
   human playtest, or a bot that starts late and runs.
4. **Level 8 is worse than level 6.** With Control and Power both high, your shots go
   out: 19% of points lost "you out" at level 8, 2% at level 6. Pace aimed at the line has no
   margin.
5. **The CPU tiers are too close together.** For an average player at level 6, sets won go
   70% (easy), 74% (medium), 25% (hard). Easy and medium are the same opponent.
   The CPU's Speed and Control levels move less than `fn_pace`'s two levels of Power, and Power
   barely matters (2).
6. **The start is a wall.** At level 1-4, even a strong player takes 2-17% of sets from the easy
   CPU. A new player in Div 3 would lose nearly every match until Control reaches 5-6.
7. **Skill matters less than stats.** A weak player loses to everyone at every level, but strong
   is only a little above average. The levels are doing most of the work, which is fine for an RPG
   if the curve is smooth. Right now it's a cliff at level 5-6.

## Round 2: Power's direction, and recovery (2026-12-02)

Asked: fix Power first. "One of the things that makes Mario tennis feel challenging early on
is speed and recovery are low so early games are slow and deliberate."

**Why slow drives beat the CPU.** A slow drive aimed at the same spot flies longer, so it arcs
higher. The trace first reads it as met at the CPU's own depth, about head height near the net.
The CPU planted there and readied. Then the read moved deep, but a readied player is locked, and
by then the ball was too high to slide for, so it sailed over. Now the CPU only readies, and
stays readied, while its spot is within 16 px of it in depth (`CPU_REREAD`) and, with the ball
above slide height, lined up across. Otherwise it unreadies and keeps running.

A stricter fix kept the CPU back until the ball crossed the net. It made the CPU far too good: an
average player at level 4 fell from 28% of points to 15%, and the CPU stopped losing points the
tests rely on. It's out.

**Recovery (Speed).** After a strike's pose (a kick, 14 frames), a player stands still for
`speed_recover` frames more: 12, 8, 4 at levels 1-3, none at 4. From level 5 up the pose itself
is cut short by 2, 3, 4 and 5 frames. Slides keep their own floor time (`speed_rise`). The stat
tables moved to `src/play_stats.c` (play.c's bank was full).

One stat at a time again, an average player against the medium CPU, points won:

| your level | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| all three | 30% | 24% | 19% | 28% | 43% | 50% | 52% | 39% |
| Control | 21% | 16% | 30% | 28% | 41% | 47% | 54% | 56% |
| Power | 39% | 36% | 25% | 28% | 39% | 36% | 39% | 33% |
| Speed | 33% | 33% | 38% | 28% | 33% | 24% | 23% | 21% |

The full grid (3 seeds x 30,000 frames a cell), points / sets won:

| CPU | you play | L1 | L2 | L4 | L6 | L8 |
| --- | --- | --- | --- | --- | --- | --- |
| easy | weak | 22% / 0% | 13% / 0% | 8% / 0% | 29% / 2% | 25% / 0% |
| easy | average | 27% / 1% | 19% / 0% | 24% / 0% | 56% / 74% | 42% / 20% |
| easy | strong | 24% / 0% | 23% / 0% | 31% / 3% | 48% / 40% | 43% / 26% |
| medium | weak | 18% / 0% | 15% / 0% | 13% / 0% | 22% / 0% | 31% / 3% |
| medium | average | 30% / 2% | 24% / 0% | 28% / 1% | 50% / 51% | 39% / 14% |
| medium | strong | 27% / 1% | 25% / 0% | 26% / 1% | 51% / 55% | 44% / 29% |
| hard | weak | 14% / 0% | 16% / 0% | 16% / 0% | 24% / 0% | 29% / 1% |
| hard | average | 17% / 0% | 20% / 0% | 31% / 3% | 40% / 16% | 33% / 4% |
| hard | strong | 20% / 0% | 28% / 1% | 32% / 4% | 42% / 23% | 32% / 4% |

What it says:

1. **Power is no longer backwards, but it doesn't help yet.** Power 1 used to win 52% of points.
   Now every level sits at 25-39%, which is inside this harness's noise (about ±5 points).
   The CPU is a little steadier overall: an average player at level 4 went from 33% to 28%.
2. **The bot can't measure Speed or recovery.** It reads every ball from the trace and is never
   short of reach, so standing still longer costs it nothing, and running faster only makes it
   overshoot (Speed 8 now wins 21%). Recovery is meant to be felt by a person.
   Judging it needs a playtest at low levels.
3. **The tiers now line up in order** (hard below medium below easy at level 6), but the
   low-level wall is still there, and easy is still too hard at levels 1-4.

**Playtesting it.** On the title, with Futnet Singles picked, B steps your level 1-8 (Speed,
Control and Power together; the line under the difficulty shows it). The CPU keeps its own
(the difficulty still moves its Power). The level stays set for the session, career matches too.

## Round 3: a slower level 1, and a CPU at your level (2026-12-03)

Playtest at level 1: "movement is too fast at level 1. If that's the entry level this should be
the slowest you'll move in the game", and "the AI hits a lot of hard to return cross shots
that I don't think are realistic for a level 1 player".

- Top speed at levels 1-3 is now 11, 14 and 18 SUB a frame (it was 16, 18 and 20; 22 at the middle).
  Levels 1 and 2 also get going slower (`speed_accel`, 2 a frame to the middle's 3).
- The title's playtest level now sets the CPU's levels too, to match yours.
- The CPU's Control decides how often it plays a strike straight back, not angled away from you
  (`control_straight`): 6 in 8 at level 1, 5 at 2, 3 at 3, 2 at the middle (the old quarter),
  1 from 6 up.

The matched CPU (`PROFILES=matched`), points / sets won:

| CPU | you play | L1 | L2 | L4 | L6 | L8 |
| --- | --- | --- | --- | --- | --- | --- |
| matched | average | 20% / 0% | 20% / 0% | 28% / 1% | 37% / 11% | 44% / 28% |
| matched | strong | 32% / 4% | 27% / 1% | 25% / 0% | 38% / 11% | 48% / 44% |

Points last longer at the low levels: a median of 4-5 touches at levels 1-2, against 2 at
level 8. Low-level points also take longer to play: 131-147 points in 90,000 frames, against
about 250 at level 8. So the low levels are slower and more deliberate. The bot still loses
most points at any matched level, so whether level 1 against level 1 feels even is a playtest
question.

## A target to tune towards

What progression could feel like: the share of sets an average player takes.

| CPU | L1-2 | L3-4 | L5-6 | L7-8 |
| --- | --- | --- | --- | --- |
| easy (Div 3) | 40-50% | 70% | 90% | 95% |
| medium (Div 2) | 15% | 40-50% | 70% | 85% |
| hard (Div 1 / Premier) | 2% | 15% | 40-50% | 70% |

A strong player gets each band about two levels early, and a weak one about two levels late.

## Next, in order

1. Fix Power's direction: find why slower drives win, and make pace pressure the CPU.
2. Make Control's top end keep a margin, so level 8 isn't worse than 6 (aim in a few px with
   pace, or let Power and Control trade).
3. Separate the CPU tiers: easy needs to be beatable at L1-2 (slower reactions, aims short of
   the lines, mishits sooner). Hard needs to reach the lines (its Speed and the plant
   distances), not just hit harder.
4. Map the training stats (POWER, CONTROL, AIM, REFLEX, 1-20) onto the match's (1-8): for
   example AIM to Control's lines, CONTROL to Control's meeting fire, REFLEX to Speed, POWER
   to Power, at `1 + (lv - 1) * 7 / 19`.
5. Rerun this grid after each step, checked against the target table.
