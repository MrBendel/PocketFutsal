# PocketFutsal design

An arcade **futnet** game (football-tennis) for the Game Boy Color, played like Mario
Tennis: singles, top down, a net between the halves. The ball is always loose, every
touch is a strike, and the skill is in reading where the ball goes and charging the
right strike early. Proposals, not decisions: change freely.

## Drills: learning to play (2026-12-04)

Playtest: "I'd like to follow a similar pattern to Mario tennis where we teach how to
play through drills." DRILLS head the training hub's list: eight, a skill each, in
order, on the match with the ball machine feeding gentle drives to you (play_mini.c,
mg_id MG_DRILL; the cards in minigame.c). A card says how; the HUD counts toward the
goal; misses cost nothing; passed, the next opens (saved: drills_passed, a record of its
own in SRAM past the save) and A goes on to it. No score, no XP.

1. RETURN IT: to the ball, A, and it's struck as it reaches you. 3 back over and in.
2. AIM: LEFT or RIGHT held while ready, landing on the gold ring's side. 4, alternating.
3. POWER: A pressed again and again, on fire. 2 in.
4. POP & BICYCLE: B pops it up, A as it comes down kicks it over backwards. 3 in.
5. SERVE: you serve every point (the machine idle); NICE! ones (kicked at the toss's
   top) landing in. 2.
6. RINGS: a ring over the net for every return (as in a match once earned). 4 through
   fill the meter.
7. POWER SLAM: the meter's full at each ball; A+B, and the strike goes gold. 2 in.
8. DEFEND: the machine fires power slams (gold, on fire) right at you: A within 5
   frames of it reaching you returns it, else down you go. 2 returned.

## Rings over the net: the power meter (2026-11-29)

Playtest: "I'm trying to figure out how we make it a different game from Mario tennis
... the game could suggest zones to target returns ... rings you need to kick the ball
through. Each ring is what powers you up (instead of volleys). If you get 4 rings, you
get a slam ball. This might help progress long rallys." (src/play_rings.c)

- As the other side's shot comes over, a ring is due for your return; once the match's
  trace says where you'll meet the ball, it's placed 12-27 px to one side of there
  (away from the other player: an aimed return reaches it), floating just over the
  net's tape, its middle 16 px up (a drive's height). (2026-11-30: a ring 20 px over the
  tape read as on the far court, so it came down to the tape; the lob's ring went with
  it. Then "more sonic like, big and gold": a 16 px gold ring, spinning through four
  widths and bobbing; kicked through, it goes in a sparkle; missed, it stops turning and goes thinner and thinner, its three narrower widths, 5 frames each, then gone: playtest 2026-12-01.)
- Your return through it as it crosses the net (within 10 px across, 8 up and down):
  a quarter of the meter; four, full, and A+B arms the power slam as before. One try a
  shot. Clean strikes no longer fill the meter; the serve has no ring. Futnet only.
- Earned (2026-11-30: "maybe the rings should only appear when you do something good?"):
  a full charge, a slide or a scramble that got there, or the other side's fire (or gold)
  returned earns a ring for your next return; a clean pop (B) puts one up for the attack
  off it; past 6 touches in a rally, every return has one. The serve's return: none.
  (A bot match: about one return in three.)
- The CPU's the same (its rings not drawn): it goes for its ring 1, 2 or 3 times in 4
  by difficulty (Casual, Normal, Expert), aiming that way.

## B pops, A attacks (2026-11-29)

Playtest: "the no but press return is not obvious and hard to pull off. I wonder how we
can have B pop the ball and A attack." B on a ball from the other side (your first
touch) now queues a pop (SHOT_POP): when it reaches you, the match's control touch puts
it up in front of you; you aren't planted, so you run to it meanwhile, and there's no
landing marker. A attacks as before (A after B changes your mind). B on your own pop
coming down is the curve, so a curve is a second touch now (as are B-then-A drop shots
and blue slams); A and B together is still a drop shot, and the serve's B still a curve.
The free touch, letting it reach you with nothing readied, is still there.
A off your own pop, in the air, is a bicycle kick (2026-11-30: "if you successfully pop
the ball on your side (B), you should be able to bicycle kick it"): a tap, a plain one;
charged, the slam.

## The power slam lands in (2026-11-30)

Playtest: "I just A+B'd from mid field and it went out." Its speed (88) and its aim
(88 px deep) can't both clear the net from a ball near the ground: the net's lift
carried it long, or wide when aimed. It's kicked from the leap now, at least 18 px up,
and any fast shot (on fire, gold, the power slam) lifted over the net is slowed to keep
its landing (futnet_core.c's fc_net_clear).

## Progression: easy, medium and hard profiles (2026-12-02)

CPU tiers and human-skill bots crossed with your stat levels, measured by bot points
(tools/progression.mjs): [progression.md](progression.md). Control is the only stat that
wins points, Power works backwards, the easy and medium CPUs play alike, and levels 1-4
can't beat even the easy one.

## The power slam's moment (2026-12-01)

Playtest: "when you activate, we pause gameplay, desaturate the background ... I want
to do something to make these shots feel really special." As the power slam is kicked
(yours or the CPU's), the match holds for 24 frames (src/play_slam.c): the court's
palettes go a dark cool grey while the players, the ball and the board keep their
colours; the slammer's outline flashes white and gold; POWER SLAM! (CPU POWER SLAM!)
along the bottom on the window; a rising sting; speed lines, five white and gold streaks rushing past the slammer the way the ball will go (sprites 35-39, one 8x16 tile at 30). Then the colour snaps back as the ball
goes, a fire sound, and the court jolts under the players for 10 frames (the
background's scroll only). The shot itself is unchanged, and the counter's timing
starts at the release. Next, maybe: a move name per
character, a bigger landing.

## Character select (2026-11-29)

FUTNET on the title goes to PLAYER SELECT (src/select.c): the four characters' 16x16
avatars (each complete sheet's avatar row) in a row, names under them, the chosen one
bobbing with a ball under it and standing full size below in your blue. LEFT/RIGHT
chooses, A plays: the CPU takes one of the other three ("VS CPU: CAP"), then the match.
B goes back. Your pick is kept (pl_char).

Each side then plays its own character's art (src/play_chars.c): yours all of it in VRAM
bank 1; over its front views the CPU's (at the wall, where it faces the wall beside you,
its back views); the CPU's side runs and lying in bank 0's free tiles (176-191, 236-255);
its skin in its palette (Crop's darker). The big poses, slides, bicycle kicks, Codex's
slip-and-fall knockdown (slip, fall, fully down) and reactions, are generated for every
character (tools/export-slide.mjs, export-reactions.mjs) and stream from WRAM: slides,
bicycles and falls yours bank 2 and the CPU's 3, reactions yours 4 and the CPU's 5. A frame is
six sprites at most: five slide frames had a seventh 8x16 cell of 1-3 stray pixels,
dropped by the exporter.

## 2v2 futsal, the Mario Strikers pass (2026-11-27)

### Complete character sheets and retired pose cleanup (2026-11-29)

All four character libraries now have the same 17 sections / 76 frames,
including three-frame slip → fall → fully-down knockdowns and both eight-frame
keeper dives. Cap, Crop and Bandana received fresh high-resolution studies and
technical reductions using their original character references. Their generated
sources, prompts, native data and previews are under
`artwork/players/{knockdown,keeper-dive}/roster-v1/`. Spiky retains the approved
existing reductions. The complete PNG/JSON/2bpp archives and per-character MD
section maps regenerate with `node tools/export-player-library.mjs`.

Futnet now draws the approved 24×24 fall from resident bank-1 tiles 64, 144 and
168, retaining the 40-tick knockdown and the slide's two extra OAM slots. It no
longer substitutes a kneeling slide recovery or the rotated standing sprite.
Retired inverted bicycle/tuck/down cells are blank; dedicated bicycle and point
reaction streams retain their timing and lift. Mini games explicitly restore
authored reaction snapshots at their fixed frame numbers, preventing the reused
Futnet ranges from displaying falls as wins/losses. Resident atlas size stays
248 tiles; the mini-game snapshots cost 512 ROM bytes.

The canonical art library is complete; runtime coverage remains mode-specific.
2v2 keeps its compact per-character crouch/stumble and airborne-kick rendering
within the four-actor OAM/VRAM budget. Full 24×24 falls and dedicated full bicycle
poses need a separate integration there. Shootout continues to select Spiky;
the other characters now have keeper art ready without a new selection menu.
See `artwork/players/roster/sprite-sheet-guide.md` for active mappings and rows.
Validation: all 236 tests pass, including complete per-character coverage,
canonical-to-resident fall pixel packing, retired-slot checks, both players'
three-phase knockdown within the active frame budget, and mini-game VRAM
reaction restoration. In-game fall and win/loss captures were visually reviewed.

From the playtest: "It's kind of impossible to play right now. Looking for inspiration
from Mario Strikers", and "the net field we're using for foot net is probably too small
for two on two ... a taller field and keep the perspective fixed". A scripted player
(run at the goal, shoot close, slide at carriers) won its matches; the trouble was a
person's: always blue #1 (a runner when your partner had it, out of position on
defence, hidden behind whoever stood on you), a dribble that ran away between touches
(defenders faster than you, and poking it off you without a tackle), buttons that each
did three things by context, hidden timings, and shots whose spread was luck.

- **The court**: a fixed three-quarter view (no vanishing point, depth at 6/7), 160 x
  256 px, the camera following the ball the length of it. The old one: 160 x 200 with
  64 px of scroll, its far half squashed (running away read slower than toward you).
- **Control**: you play the blue with the ball, or the one a pass is going to; as the
  reds win it (or it comes loose from you), the nearer blue; B (without it) switches.
  A pass of yours leads its receiver a quarter as far (you take them over as it goes:
  stopped, a full lead sailed 40 px past).
- **The ball at the carrier's feet**: only a tackle, a pass or a shot moves it. A slide
  whose extended foot reaches the ball puts the carrier down (36 ticks) and pops it loose. The
  AI presser goes in the tick the carrier's within 18 px (between its decisions too:
  before, 11 slides in three matches; after, 20 of 25 land).
- **Strikers' buttons**: with the ball, A held charges a shot (slowed meanwhile), B a
  pass or (held) a lob, A+B a dodge; without, A slides, B switches.
- **Charged shots and runs of passes**: the charge sets the pace (64 SUB a tick to 128,
  on fire at full) and, under half, doubles the spread. Each completed pass in a row
  adds 8 to the next shot's charge (two at most).
- **No keepers** (playtest: "No goalkeepers they don't exist in futsal"; for a day
  there were: with the ball held and nothing in goal, 48 of 52 AI shots went in).
  What stops a shot instead: its aim (a snatched one sprays twice as wide, a part
  charge half as much again, a full one is true; ±3 px close in, ±7 to 96, ±15 past
  it and half as much again past 112; a volley is full only within 64 px of goal),
  and the defence: a carrier runs at 19 (22 before) to a defender's 24, so they get
  back; the AI carrier dodges only a slide it sees coming (half the time), not on a
  whim; a missed slide recovers in 40 ticks (65); and the last defender, a carrier
  within 80 px of goal, stands a quarter of the way out toward them on the line to
  the goal's middle; a shot short of full is blocked within 11 px (6 for a full one).
- **Numbers** (`node tools/futsal-balance.mjs 16`, all four AI): 123 goals from 157
  shots (78%), the wins 6-10; a match about 45 seconds (1,700-3,250 frames). Still
  high: with no keeper, a shot from inside 50 px finds a 40 px goal unless a body's
  in the way.
- **Frame budget**: the busiest frame stays under the half-frame line (64,752 of
  65,664). Making room: the AI's shot or pass on a tick of
  its own, as are a volley's strike, the restart after a goal or a frame hit, and the
  goal's reset; the score row and the goal's reset queued for vblank; a shot's launch
  with one division (no 16-bit multiply, a table for its flight); the end
  wall's crossing sweep only near the posts. `node harness/profile.mjs futsal --seed=N`
  profiles a match (its names for code in futsal's banks aren't reliable).

- **Easier against you** (first played by hand: "as soon as the game starts the AI
  runs up, steals the ball and scores"): a kickoff waits for its kick, as in futsal:
  everyone holds their place, and the kicker, rooted on the spot, can only play it back
  to the mate behind (A or B; the AI's after 30 ticks); then the other side can't slide
  for 40 ticks (FS_KICK_GRACE) while it closes. A red in range of your carrier slides
  on 1 tick in 8 (FS_REACT), not the first, a beat to pass or dodge; you carry at 22
  (the AI 19); and a slide that misses, either side's, leaves the slider down 20 ticks
  (FS_MISS_DOWN). The scripted human (build/scratch/fshuman.mjs, four seeds): 19-12
  before, the ball lost 17 ticks after winning it (median); 20-3 with a 60-tick
  stand-off at kickoffs instead; 20-11 with the kick back (more of the ball to the reds:
  they kick off as often, and keep it), held 35.
- **The pace is the reds' skill** (still "getting my butt kicked" on Casual): against
  you, `ai_react`, `ai_chase`, `ai_grace` and a wider spray for their shots by
  `fs_pace` (README, "Main menu"). A slower scripted human (build/scratch/fsnovice.mjs:
  its input changes every 8 frames, it runs at goal and shoots inside 80 px, four
  seeds) on Casual: 18-17 before, 20-7 after; Normal 20-13; Expert 16-16. Reacting
  every 14 frames and shooting inside 60 px, on Casual: 20-13 before, 20-12 after.

Not done: the stadium and scoreboard behind the far goal went with the old view.

### Readable pressure in human play (2026-11-28)

The next playtest still found the rush → steal → score loop too aggressive. This
revision supersedes the older per-tick random tackle and 20-tick missed-slide
recovery settings above **when playing**, keeping Watch's established physical
sequence and random decisions for its pacing/balance comparisons.

- Only the red presser closes; its partner keeps the existing cover role. Within
  36 px it contains around 22 px from the ball, then plants in the existing
  connected crouch. The approach takes 32/26/14 simulation ticks on
  Casual/Normal/Expert, with its final 12 ticks visibly planted. Aim locks at the
  plant. Moving away after that makes the slide miss rather than cancel or home
  in. Passing or changing the carrier cancels an unfinished press.
- Normal's chasing speed falls from 23 to 21 SUB/tick, below the human carrier's
  22; Casual stays 20 and Expert stays 24. Charging still slows the human, so a
  full-power shot needs space or a beaten defender.
- A missed slide in human play costs either side 32 ticks down and a fresh
  56-tick cooldown from landing: 24 ticks of standing recovery before another
  slide. Downed players cannot collect loose balls in player-controlled games.
- A completed blue pass grants 18/14/8 ticks of settling protection. The ball can
  still be intercepted before the trap; an interception grants no protection.
  Kicks, lost possession and restarts clear the window. Pressure can prepare
  during settling, but cannot launch or connect until it expires.
- After a red intercepts or collects a ball lost by blue, it takes a controlled
  first touch at reduced speed for 36/28/12 ticks before shooting/passing. Human
  input is never delayed by this timer. Casual reds do not auto-dodge; Normal's
  chance is one in eight per perceived crouch, Expert/Watch retain one in two.
- Pause freezes these timers; Watch/Play handoffs and kickoffs clear them.
  No new OBJ allocations or sprite tiles are needed for the plant. Ball-arrival
  ticks defer AI tactical replanning once to avoid combining it with a trap or
  end-wall sweep; cached movement and human inputs continue normally.

`node tools/futsal-pressure-audit.mjs [optional-ROM-path]` repeats standing,
straight running, cuts, quick passing and charging across four seeds at all three
paces. It reports first tackle timing, completed passes, goals and worst active
frame cycles; it is a deterministic regression exercise, not a substitute for a
person judging the feel. `node tools/futsal-balance.mjs 16` audits full Watch
matches. Behaviour tests cover committed aim, missed-slide recovery, expiring
receive protection, counterattack delay and Casual dodging.

First-pass readable-pressure validation: 214 tests pass. All 16 Watch audit matches finish,
with wins 7–9, goals 62–61 and a worst active frame of 63,924 cycles. The 60
human-input scenarios peak at 64,364 cycles, below 65,664. The close-pressure
quick pass on Normal completes in all four scenarios, versus one of four on the
pre-change ROM. These are scripted checks; player comfort and feel still need
a hands-on playtest.

### Secure dribbling near a defender (2026-11-28)

Playtest: moving away from a nearby defender made the ball suddenly disappear.
Movement alone retained possession across 4,320 isolated frames at all three
paces. The reproduced failure was a slide from behind: contact ran inside each
actor's movement update, against the previous tick's ball and a partly updated
carrier. Its broad contact box also fell back to tagging the carrier's body.

Tackle contact now resolves once after all actors move and the owned ball has
followed the carrier's current foot. Only the active sliding boot can win it,
within four pixels on each axis. The old body-contact fallback is removed. The
foot's offset represents the extended leg, not additional player movement.
Contact cannot collect the popped ball in that same update. This is shared
physics for both teams and all paces; it adds no new button or dribbling penalty.

Regression cases cover retreating from the defender in both actor update
orders, a body touch with the ball protected on the far side, clean contact that
still wins an exposed ball, and ordinary movement/turning at every pace.

Validation: 218 tests pass. All 16 full Watch matches finish (wins 9–7, goals
62–63) with a worst active frame of 63,528 cycles. The 60 human-input scenarios
peak at 64,572, below the 65,664 limit.

### Pass into a first-time finish prototype (2026-11-29)

The next playtest found possession manageable but solo dribble-and-shoot still
dominant. The approved focused prototype is draw a goal-side defender → pass to
the wide outlet → hold A while the delivery travels → strike first-time through
the new shooting angle. The focused test uses one active defender; the same
mechanic is available in normal 2v2 play with all four players.

- Quick passes give the intended receiver a 16 px trapping reach, while an
  opponent needs to be within 8 px of the ball. These are physical interception
  distances for both teams, not receiver invulnerability. Loose-ball and shot
  blocking distances retain their existing rules.
- Human quick passes assist the receiver's run toward the delivery target.
  D-pad movement without A overrides it. Holding A prepares the finish and
  re-enables assistance; left/right selects the shot corner while preparing.
  Releasing A before reception cancels the prepared finish. A during an incoming
  quick pass no longer starts a slide.
- A prepared, successfully received quick pass queues a full-power strike on
  the next simulation tick. That separate launch keeps contact, four actors and
  ball-flight work within the frame budget. Preparation uses the existing
  crouch/bright palette; the strike uses the existing impact burst, power trail
  and a temporary bottom-window `VOLLEY!` alert. The text event buffers quick
  follow-up A/B inputs. Normal passes do not pause play for a preparation label.
- The mandatory opening kick back grants neither this automatic volley nor a
  pass-chain bonus. Holding A across it can still begin ordinary shot charging
  once received. Lobs retain their existing aerial controls; this prototype
  establishes the ground-pass finish first.
- The red presser contains goal-side, toward the route between the ball and
  goal. Kickoff grace and slide cooldown stop tackles, while the defender can
  still screen a direct shot. After a wide pass it must physically rotate
  across. The second defender retains the existing cover role.

Pass/shot launches now live in `src/futsal_attack.c` with their existing vector,
arc, range/accuracy and ordinary charge calculations. That separate ROM bank
creates room in the previously full 16 KB movement/AI bank. The new globals and
entry points are in `src/futsal_attack.h`.

`node tools/futsal-volley-audit.mjs [optional-ROM-path]` compares direct snatched
shots with tap-B/hold-A finishes against the same one-guard setup, across four
seeds and all three paces. It reports goals, completed passes, prepared volleys
and worst active frame cycles. This checks a useful attacking opening; whether
the loop is satisfying still needs a person to play it.

Validation: all 231 tests pass. In the focused fixture, pass/volley scored in
12/12 cases versus 0/12 direct shots. Sixteen full Watch matches finished, with
9–7 wins and 71–62 goals. Worst active frames: 60,672 cycles in the volley
audit, 64,328 in Watch matches, and 64,324 across 60 human-input scenarios;
all stay below the 65,664-cycle budget. These are controlled checks, not proof
that the full match loop is fun.

## What ends rallies (2026-11-26)

Playtest: "the difficulty at this level is about what you'd expect for expert level but
it's missing that thing that ends rallies (either way, for CPU or player)". Two rules,
both sides alike (play.c, "what ends rallies"):

- **A slam is a finisher** (`ball_finisher`, till someone touches it): only a player set
  for it, standing with a full meter, meets it clean. Anyone else pops it up (another
  slam for the slammer), a slide that gets there included; short of the meter to meet
  fire, down they go. Gold and the smash at the net already worked this way.
- **Rally heat** builds with every touch in a point (`rally_n`; `rally_heat` is half
  that, 12 at most) and resets each point: a drive goes up to a fifth faster, arced again
  to land where it was aimed (curves, lobs and drop shots left be: their arcs and bends
  are timed); meeting a ball on fire clean takes up to 6 more charge (`rally_meet`);
  the CPU mishits sooner (heat adds to its pressure).

Bot matches (the AI on your side, 6 seeds), before and after: touches a point, median
10 then 10, 90th percentile 24 then 18, longest 42 then 25; slams won outright 9 of 15
(5 returned clean) then 18 of 20 (none clean).

## The match's stats (2026-11-26): the levers for each character

From the user: **Speed** (moving, and getting up off a slide), **Power** (the A shot:
its pace, how easily it charges, how far it goes), **Technique** (the B shot: how much
it curves, how easily it charges), **Control** (accuracy near the lines, and the
**defensive stat**: returning hard and spinning balls without popping them up). Hard
or spinning shots are tough to return: met short of the charge, they pop up, a lob to
the other side. Raising one stat costs another, through the physics where it can
(a faster player coasts further and turns wider; a harder hit strays further; a
bigger curve travels slower) and a shared budget of points.

Each player's levels are `pl_speed_lv`, `pl_control_lv`, `pl_power_lv` (1-8, 4 the old fixed
tuning; play.c, "the players' stats"), turned into numbers by tables as the match
loads. So far:

| stat | level 1 | 4 | 8 |
| --- | --- | --- | --- |
| Speed: top speed (SUB a frame; the CPU 2 less) | 16 | 22 | 30 |
| Speed: on the floor after a missed slide | ~93 frames | 64 | ~48 |
| Control: charge that meets a ball on fire clean (yours; the CPU's +4) | 14 | 8 | 4 |
| Control: the CPU's pressure before it mishits | 18 | 30 | 46 |
| Control: aimed this far inside the sidelines (px) | 28 | 16 | 3 |
| Control: the sharpest angle (across, eighths of the way down) | 4 | 4 | 8 |
| Control: how true across it flies (quarters) | 0 | 0 | 4 |
| Power: a drive's, header's or serve's pace (64ths, rally heat on top) | -18 | 0 | +16 |

**Power and the difficulty** (2026-11-28). Measured against Mario Tennis (GBC, an
exhibition on Easy): its drives cross in about 66 frames, hit to hit, nearly all deep;
ours took 54, and its players reach about 70% of the court's width in a flight to our
50%. Asked: "ball speed is one of those things that can scale with difficulty, it can be
based on power". So Power is a player's pace, and Futnet's difficulty (`fn_pace`, on the
title) moves the CPU's Power two levels: Casual's drives land in 54 frames on median,
Normal's 46 (the old tuning), Expert's 42. Lobs, drop shots, curves (timed arcs and
bends), slams and gold aren't scaled. The built-in AI against the CPU wins 29% on
Casual, 24% Normal, 22% Expert (12 seeds): it reads every ball, so pace matters less
to it than to a person.

**Control to the lines** (2026-11-27, from the playtest: "the aim doesn't quite go
edge to edge, and I think if you're a player that has maxed out control, you should
be able to hit shots right to the line"). Three things kept shots off the sidelines:
the aim stopped 16 px inside them; the launch angled at most half as far across as
down the court (fc_launch_vel), so from mid-court the line was out of reach; and a
strike flew short of its aim across, ~10% for a drive (the launch's split of its
speed rounds down) and more for a curve (its bend falls short of its offset). Up to
the middle, all three stay as they were: making every strike true at level 4
shortened the bots' points (median 12 touches to 8), the shortfall having been a
margin. Past it, each level aims nearer the line, angles wider (fc_wide, set for the
strike), and corrects a quarter more of the shortfall (the pace across that lands it
at its aim, the curve's bend counted in). At 8, from anywhere, a drive lands 0-5 px
from the line it's aimed at, a curve within a few px (one in 84 test shots
went a pixel out). Depth is left alone: a straight shot on fire aimed at the
baseline sails long. In the bot match, the bot at Control 8 beats the CPU 66-40
(at 4 it lost 7-46), points 3 touches long: the CPU can't reach the lines.

Next: Power and Technique, the budget, and reading the levels
from the saved progression (training's POWER, CONTROL, AIM, REFLEX: to reconcile
with these four).

## Training mode (2026-11-22): mini games and stats

The RPG side: your player has four stats, raised by playing training mini games, and
(next) the matches read them. Mini games aren't side content: they're how you level up.

- **Stats**: POWER (how hard you strike), CONTROL (touch: first touches, juggling), AIM
  (where the ball goes), REFLEX (getting there: returns, saves). Each has a level, 1 to
  20, and XP toward the next (30 XP from 1 to 2, 15 more each level after). Your
  **player level** is 1 plus every stat level gained.
- **XP**: a mini game's score times its rate (machine 3, wall 4, keepy-uppy 2, shootout
  5), +10 for a new best, +20 for a win, at most 400 from the score; all of it to the
  game's first stat, half to its second.
- **Feeding back**: each game gets a little kinder as its stats rise (wider timing
  windows, more reach), so the levels are felt in training too.
- **The save**: battery RAM, a tagged, versioned, checksummed block; a bad or old save
  starts a fresh player.
- **The games**, from the user's ideas (2026-11-22):
  1. **Ball Machine**: a machine shoots the ball; return it in bounds.
     Since 2026-11-29 the match itself (src/play_mini.c, PM_MACHINE): the CPU, hidden, is a
     machine at the far baseline feeding the match's own strikes (fc_strike_ball: drives,
     then curves, lobs and drop shots, quicker as it goes); a return in is a point, three
     in the gold ring; the match's rules call the misses.
  2. **Target Wall**: only the part of the wall that lights up scores (after Mario
     Tennis on the Game Boy Advance).
     Since 2026-11-29 it and **Wall Rally** run on the match itself (src/play_mini.c,
     playtest: "wallball doesn't feel like it's using the same game engine as Futnet"):
     the net is a wall, its red tin as high as the net (under it is the net, by the
     match's rule), the near half the court, the camera still. Against the CPU (Wall
     Rally, squash) nothing else changes: the CPU's half is drawn folded onto yours,
     depth y at 224 - y, so a ball over the net comes back off the wall and the CPU
     plays beside you, from behind; first to 5. Alone (Wall Rally solo, Target Wall),
     the ball comes back off the wall at three quarters of its pace, the wall playing
     the CPU's part; you serve every ball. Target Wall's six panels: drives and serves
     meet the wall 13-26 px up (the bottom row), lobs 43 (the top).
  3. **Keepy-Uppy**: juggle a consecutive number of times.
     Since 2026-11-29 the match itself, alone (src/play_mini.c, PM_JUGGLE): your strikes
     are the match's control touch, popping it up in front of you, the d-pad held steering
     it; a point a touch, two a header; down (the first bounce) ends it. Its 1v1 is off for
     now: no bounces at all needs a CPU that plays volleys, which the match's doesn't.
     Since 2026-12-04: you face the camera (your own front views, in the CPU's slot);
     each touch goes astray, one of eight ways, about 18 px at first and out to 37 px by
     touch 16, on away from you if you met it off to one side, and the d-pad held as you
     touch sends it that way instead. You chase it yourself: the match's walk to a loose
     ball, its pull into a pop-up's slam zone and its slam leap are all off here (every
     touch is a slow pop-up, so they ran you under each one, standing still mashing A).
     Later that day ("far too precise"): one line across, as the side-on original was:
     you move only left and right, and each touch strays only left or right.
     Met right in front of you, it goes up nearly straight (about 9 px off); and the ball
     stays in front of you, between you and the camera.
  4. **Shootout**: score on the CPU, then keep its shots out: timing, and guessing the
     direction it will shoot. Since 2026-11-29 on the futsal engine (src/futsal_mini.c,
     FM_SHOOTOUT): your kick from the spot at the top goal is futsal's own shot (A held
     charges, the d-pad aims), a red in goal committing to a guess as you strike (weighted
     to where you've shot) and diving with futsal's slide; a save if it's within 9 px as
     the ball crosses the line, so a full one in the corner beats it. Then its kick at the
     bottom goal, you in goal: the d-pad and A dive. The keeper-dive art below was the
     earlier version's: Low/high saves use the generated keeper cycle:
     ready, plant, push-off, reach, descent, landing and recovery. The leading hand
     meets the existing shot target; inputs and save deadlines retain their rules.
     Shooter and keeper use the generated win/loss reactions after each kick,
     with ground shadows separate from the airborne bodies.
     The indoor arena uses the approved broad, freestanding goal with roof and
     side nets, rounded joints and visible court through its mouth. A 103-tile
     background reuses seating, roof, wall and floor textures. Its exported art
     supplies the game's palette and goal/target coordinates together.

### More mini game ideas

- **Cone Slalom** (REFLEX + CONTROL): Timberman for dribbling (src/mg_slalom.c). A 40 m
  sprint up two lanes: LEFT or RIGHT (B or A) takes a step into that lane, and the cones
  come down at you, so you weave to whichever side is clear. Clean steps in a row build
  sprint speed (from 12 frames a step down to 1: past about ten clean steps only your
  tapping limits it); a cone stops you a moment and resets it (no time added). Two modes, on
  the brief's L/R: SOLO, practice against the clock for bronze (11 s), silver (8) or
  gold (6; flat out is under 5); VS CPU, the same course mirrored on a second track beside yours, first over
  the tape wins (the CPU quickens to 7 frames a step, about 8.5 a second): the story's races against other players. (2026-11-29 to 12-03 it was
  replaced by a gates-and-shoot run on the futsal engine; that changed the game, so it's
  back as designed.)
- **Crossbar Challenge** (AIM + POWER): chip from distance to ring the crossbar; wind
  and distance grow.
- **Rondo** (CONTROL + REFLEX): keep the ball from two CPU players in a circle with
  one-touch passes to teammates.
- **Cross & Volley** (POWER + AIM): crosses come in from the wings; volley or head them
  past a keeper before they land.
- **Rhythm Footwork** (REFLEX): a rhythm game of d-pad and button taps to the beat:
  training montage.
- **Futnet Serve Targets** (AIM): serve onto targets on the far court, using the match's
  own serve.

## v0.3 (2026-11-21): futnet

Decided 2026-11-21: the game follows the rules of futnet singles (UNIF, the governing
body; nohejbal in Czech, where it began in the 1920s). The goals and boards go; the
court has lines, and a ball landing out is a fault. Sources:
[UNIF, Futnet at a Glance](https://www.futnetworld.com/futnet.html),
[Football tennis (Wikipedia)](https://en.wikipedia.org/wiki/Football_tennis). The full
UNIF laws ([Laws of Futnet, 2017](https://www.futnetworld.com/attachments-download/&id=2&tk=4b141217f8db4d281c1d3ac2009143c4fc4a5885))
give the serve; where they're silent, our calls are marked *(ours)*.

| Futnet singles | PocketFutsal |
|---|---|
| Court 9 m x 12.8 m: each half a little wider than deep | 144 x 224 flat units (a half 144 x 112) |
| Net 1.10 m (about 0.6 of a player's height: 14 px at our scale) | 10 px, lower to play well on a small screen |
| One player, **two touches** (one after the other is fine in singles), **one bounce** | The same: `touches`, `ball_landings` per `holder` |
| Any part of the body but the hands and arms | Feet, volleys, headers, bicycle kicks |
| Faults: in the net, out of the court, touching the net, a third touch | Net, out, third touch (players can't reach the net) |
| A ball off the net can't be played again | `ball_netted`: dead, the other side's point when it lands |
| Sets to 11 by two, at most 15 (15-14); best of three sets | One set by default; LEFT/RIGHT on the title for the best of three |
| Serve (5.1-5.7): the last point's winner serves, from behind the baseline, any part but the arms; the ball dropped from the hands (a volley) or set on the ground; 5 seconds; off the net and in is good; no second serve | The winner serves (the other side first in the next set); a toss and a volley, A or B again to kick |
| Singles: each half split lengthwise into two service boxes; the serve goes diagonally, from the right with the server's own score even, the left with it odd | The same (`serve_right`, `serve_box`): in, but out of the box, is FAULT! |
| *(ours)* | Kicked at the toss's peak: on fire, NICE!, and only a full meter meets it clean (`ball_ace`). The toss left alone drops: toss again, no fault |
| A ball on a line: not in the sources | *(ours)* in, as in tennis |

The two touches give the game its set-up-and-attack move: reached unready, your first
touch **controls** the ball up in front of you (not over the net); ready a strike as
it comes down, and with four presses your second touch is a **slam**, on fire.

A banner along the bottom says how each point ended: NET!, OUT!, 2 BOUNCES!, 3 TOUCHES!, FAULT! (a serve
that didn't go over, or didn't come down in its box), ACE! (the serve never touched; yours
also big in the middle, like NICE!) or RETURN ACE! (the return never touched by the server),
and SET TO ... at the end of a set. Halfway through, it calls the score: DEUCE (level from
10 all: two clear to win), SET POINT or MATCH POINT, or NEXT POINT WINS at 14 all (the cap is 15).

## v0.2 (2026-11-21): the tennis-style rebuild

Decided 2026-11-21: the tennis version over a Super Dodge Ball-style passing game
(which needs teammates with real AI; it could be a later mode). v0.1 was a sideways
pitch with keepers; v0.2 drops the keepers, turns the court vertical and puts you at
the bottom.

### Proportions, measured from Mario Tennis (GBC)

From the sheets in `inspiration/` (reference only, never committed or copied):

| | Mario Tennis | PocketFutsal |
|---|---|---|
| Court on screen | 154 px wide at the near baseline, 134 at the far one (x 0.87) | 144 and 125 (`PROJ_S0` 111/128) |
| Near half | 71 px tall | 64 px |
| Far half | 47 px tall (the far half is squashed: perspective) | 48 px |
| Lines | 2 px in the near half, 1 px in the far | the same |
| Background | 256 x 256 map; the camera scrolls up and down after the ball | 160 x 168 map; scrolls 32 px |
| Players | 14-16 x 23 px standing; 29 x 21 diving | 16 x 24 standing (4 sprites, 8x16 mode); 24 x 16 diving (3) |
| Views | the near player from behind, the far one from the front | the same: two sets of frames |

### Pace, measured from the Mario Tennis ROM (2026-11-22)

From the cartridge run headless in our own emulator (`inspiration/rom/`, gitignored;
scripts in build/scratch/mt/): sprite positions plus scroll, a frame at a time, and a bot
that rallies against its CPU. Only measurements were taken; nothing was copied.

| | Mario Tennis | PocketFutsal |
|---|---|---|
| A rally shot, one player to the other | 60-80 frames (about 1.1 s); the shadow 1.1-1.6 px a frame down a court about 120 px long | 53 frames median, 74 at p90 (was 33: twice as fast) |
| A serve | about 49 frames, 2.75 px a frame | |
| Running | the same speed every way (it looks half as fast up and down: the perspective) | 1.4 px a frame (`SPEED_YOU` 22 SUB) |
| Starting | a straight ramp, full speed in 7 frames | 8 frames (`ACCEL` 3) |
| Letting go | a coast of 20 frames, easing down evenly | 22 frames, about 15 px (`GRIP` 1) |
| Turning round | a skid at the coasting rate for 8-10 frames, then the full push: about 20 frames | 9 frames' skid (`SKID_FRAMES`), then `ACCEL`: about 21 |
| A trail behind the ball | 5 afterimages | 4 dots, red or blue |

So the whole ball plays at half speed: gravity 3/4 SUB a frame and every speed and lift
halved, which keeps each arc's shape and height and doubles its time. Players accelerate,
coast and turn (`approach()`). The running rows come from the velocity itself, read
from its RAM a frame at a time (build/scratch/mt/vel.mjs, 2026-11-22: from the playtest,
"a real nice loose easing ... a real momentum to moving around the field"); the first
pass, from sprite positions, had the coast at 8 frames. Each player's speed, push and
grip (`pl_top`, `pl_accel`, `pl_grip`) are their own, for upgrades later (Mario
Tennis's RPG mode raises them). The auto-run (the game running you to the ball) and the
CPU brake firmly instead (`BRAKE` 4), so they stop where they mean to; it's your own
running that glides.

The court is played in flat coordinates (`game.h`) and drawn in perspective: each depth
has a screen row and a width scale (`proj_y`, `proj_s` in `play.c`, the same formula as
`tools/tile-art.mjs`). Heights aren't scaled.

### Moves

Mario Tennis's frames per character, per view: preparing to serve (2 x 3), idle (3),
running (4 directions x 2), hitting (forehand and backhand, 3 each), dive (dive, lying,
getting up), win, lose. PocketFutsal's, per view:

| Frame | Used for |
|---|---|
| stand | idle |
| run A / run B | running |
| ready | planted, charging a strike; also tossing the serve |
| kick | a ground strike (the ball under 5 px up) |
| volley | the ball 5-15 px up: faster and flatter |
| header | the ball 16-27 px up, in front: driven down at the other half |
| bicycle | the ball 10-31 px up and just *behind* you (a lob over your head): on fire if charged half way. Tuck, strike, recover (24x24, below) |
| slide | (one set, both views) feet first, for a ball out of reach: seven 32x24 frames, brake, plant, extend, contact, decelerate, kneel, ready (below) |
| lying | (one set, both views) knocked down |
| win / lose | a point: six-frame cycles, both players facing you (below) |

### Rules

Decided 2026-11-21 (the second pass): A and B are straight vs. curve, Mario Tennis's
topspin and slice turned into football; readying plants you; mashing adds power;
the game slides you to a ball out of reach; a ball only just reached pops up, to be
slammed (the Captain Tsubasa feel).

- **Queueing a strike** (2026-11-22, from the playtest: "I should be able to return the
  ball as long as I'm near it, as long as you queue it up"): A or B any time in a
  rally. **Queued, you're locked** where you stand, the d-pad only aiming (2026-11-23,
  from the playtest, replacing the game running you to the ball: "player positions
  himself after kick to where they think the ball is landing next, they press a key to
  power up A or B or both. The player is locked, when they're near the ball at return
  distance they either return or slide and return or if they're too far they miss").
  Getting there is yours, with the d-pad; only a ball loose in your half walks you to
  it. **The lock starts at the press** again (2026-11-24, playtest: "powering up
  doesn't feel like it's locking correctly. I think the rules we added broke it"). For a
  day it started as the ball came over the net (2026-11-23, playtest: "I keep getting
  stuck from the power up before I think I should"): queued while it was still over
  their side, you still ran. Now **the other button calls the strike off** instead
  ("if you're locked into an A power up, B cancels and vice versa"), so pressing too
  early costs a press, not the point. **Only a press with the ball coming plants you**
  (2026-11-26, playtest: "I keep getting stuck"; the recording: A pressed straight
  after your own kick, then the CPU lobbed it to the far side and you couldn't move for
  two seconds): queued while your shot's still going over (you struck it last), you
  keep running, the strike still queued, and any press after the CPU's touch locks
  you (`you_planted`). **And only powering up locks you** (2026-11-26, playtest:
  "it should only lock if you're flashing / powering up. Just pressing a or b should
  kick"): a press or two queues a kick and you run on to meet it; from half a meter,
  where you start flashing, the d-pad only aims. **A press is a kick, now; repeated
  presses power up** (2026-11-26, playtest: "make it kick on press and only do power
  ups on repeated presses ... closer to the Mario tennis model"): one press swings at
  once (the kick pose, planted, 12 frames, `you_swing`), and a ball in reach meanwhile
  is struck; too early, a whiff, the strike gone. A second press within those 12 frames
  (the same button, or the other for a lob or a drop shot) calls the kick off for a
  power-up, queued till the ball comes. **A missed slide is beaten** (2026-11-26,
  playtest: "if the CPU slides to save and misses, they shouldn't be able to get back
  up and save it again"): either side, up again, doesn't play that ball till the other
  side has struck it (`pl_beaten`). **Powering up near the slam zone runs you to its
  middle** (2026-11-26, playtest: "it's really hard to line up and stay in it now ...
  if you are near by and start powering up, we auto move you to the center of the
  zone"): within 40 px across and 32 in depth, a power-up (not a kick) runs you there,
  at your running speed, the lock or not (`ZONE_PULL_X`, `ZONE_PULL_Y`). The CPU plays by the same lock, from the ball
  crossing into its half: it gets there, then readies
  (or readies anyway with the ball 40 px off), its meter starting at 8 (two of your
  presses) and filling a point every 4 frames. The strike goes by itself as the ball arrives;
  the ball's height picks kick, volley, header or bicycle kick. Strikes go at most half
  as far across as down the court (about 27 degrees). You only play the ball over your
  own half: no reaching over the net.
- **The meter fills only as you press** (2026-11-22, from the playtest: "repeatedly
  pressing A should fill the gauge, not holding it, and it shouldn't go down"): each
  press of A or B adds 4, the first too, as many as you like; waiting and holding add
  nothing, and it never drains or gives up. SELECT calls the strike off. The CPU's
  still fills as it waits (a step every 4 frames, and up to 5 taps of 3) and gives up
  a strike held full for 90 frames. Meeting a ball on fire cleanly takes 8 (two
  presses; the CPU 12); less, and it pops up off you.
- **Aim** (2026-11-22, from the playtest: "it doesn't feel like I can control the
  ball", then "the reticle's left but the ball goes straight"): a direction from where
  you are. LEFT / RIGHT angle it as far across as a strike goes (half as far as down
  the court), kept in the court; UP plays it deep, DOWN short. Neutral goes away from
  the CPU (from the playtest: "no matter what, I always hit the ball to them"): half as
  far across, to the side it isn't on, and in depth short of it when it's back by its
  baseline (40 px past the net at most), past it when it's up near the net. Headers and
  bicycle kicks are aimed the same way (they used to land at a fixed depth).
  Held as it goes, or last held while queued (they stick). Queued (and serving), the
  d-pad only aims: it doesn't walk you, so aiming left never leaves you on the left
  sideline striking straight. A yellow marker on the CPU's side shows where it will land
  (lobs and drop shots too).
- **A: power**, straight where the d-pad points.
- **B: curve**: set off wide and bent back in to the side the d-pad holds.
- **A, B: lob**, over the other player and deep: 24 px behind them, at least 60
  past the net (a lob at a player up at the net sends them back for it). **B, A: drop shot**,
  dying just past halfway, as Mario Tennis has them (2026-11-27; until then they were
  the other way round, for no reason anyone wrote down). A quick roll:
  the second button within 12 frames (0.2 s) of the first (2026-11-24, when the other
  button became the cancel); it stays a lob or a drop shot till it's struck, and the
  first button again taps the charge up. The other button any later calls the strike
  off. (Before, the second button armed it for 24 frames, pressed just before the
  ball arrived, from the playtest: "every shot I shoot is a lob".)
- **A full meter** (on A or B, or a header) sets the ball on fire. Meeting a ball on
  fire cleanly takes 20 of the meter's 32.
- **The power meter and the power slam** (2026-11-23, playtest: "fill it up for successful
  rallies. When it's full you can press A + B to unleash a powerful slam that requires
  super precise timing to hit"). Each clean strike in a rally adds 1 to pl_power (64
  full: about one power slam a side every five points in the bot matches); the white
  bar under your charge on the HUD, flashing when full; a ! by CPU when its is. Full,
  A + B together (one pressed, the other held) arms it, SP! on the HUD; the next clean
  strike is the power slam: a gold bicycle kick at speed 64 (a gold slam is 56), deep.
  Reaching the other player it knocks them down unless their first press since it was
  struck came within 5 frames of it reaching them (one try: no mashing), when they
  send it back on fire. The CPU arms it one time in two as it readies with a full
  meter, and times the return 2 times in 8; the player AI one in two or so (it times
  its press, 0-7 frames out). Later: equippable power slams (pl_special holds which;
  fc_gold_speed already takes the speed).
- **The AI on your side** (2026-11-23): SELECT on the title (Futnet) switches YOU PLAY / AI PLAYS.
  The AI presses your buttons and nothing else (play.c ai_input): 12-27 frames after the
  CPU strikes it picks where it will meet the ball, walks there, presses A (B one time in
  four) then once or twice more, holding the d-pad away from the CPU. A fairness check:
  over four seeds it wins 65% of points, median point 45 s (build/scratch/aimatch.mjs).
- **Return, slide and return, or miss** (2026-11-23): you reach a body width either
  side (16 px), a header 35 px up (a jump), a bicycle kick 39. A ball going past out of
  reach (not going out, up to 23 px high), you always slide for it, toward where it'll
  cross your line, at the last moment (playtest: "the player should always make the
  attempt even if they're too far... err on the side of helping the player"). What the
  ball does is by the slide: got there in the lunge's first 10 frames (up to 46 px
  across), you return it with the strike you readied; in its last 5 (to 61 px), at full
  stretch, it pops up; further, you miss and you're down longer. On fire without the
  meter to meet it, you're knocked down. (Before, the game ran you to the
  ball from anywhere in your half, and a slide only popped it up.) (Measured with build/scratch/misses.mjs: balls getting past within
  30 px of a queued player went from 32 to 15 in seven matches.)
- **Slam spot** (2026-11-22, from the playtest: "you should be able to knock lobs out
  of the air"; Mario Tennis shows a flashing circle): a lob or a pop-up coming down over
  your half has a flashing marker where it drops to 26 px up. Get there (a charged slam
  leaps up to 28 px across to it); met in the air with two presses (8; the CPU half a meter) it's a **slam**, on fire, deep; with less, a
  header, still out of the air. A drop shot gets the marker too, off its bounce as well,
  and hops higher (about 11 px). The CPU taps hard against a ball on fire, so a slam can
  be met clean.
- **Slams by the button** (2026-11-22, from the playtest: "if it's A then it's a red
  slam, if it's B it's a blue slam, and if it's A+B it's a gold slam"): every slam is a
  jump into a bicycle kick. A: red, straight (48). B: blue, bending the curve's way, as
  fast. Both (the other button while the slam spot shows, or both at once): **GLD** on
  the HUD, gold, straight and faster (56), its trail in the fire's colors; only a full
  meter meets a gold slam clean, less pops it up (a slam back, if you're ready). A lob or
  drop shot queued slams red. Gold is yours: the CPU slams red or blue.
- **Bursts** (2026-11-22): an impact star where a slam is met (big) or a strike goes on
  fire (small), dust where a slide or a knockdown starts, sparks off the net. From the
  BURST_VFX pack (a paid pack: the PNGs stay out of the repo; tools/export-vfx.mjs turns
  the chosen sheets into src/vfx_tiles.c, which is committed). One at a time, sprites
  20-27, a row of sprites placed a frame at most (src/vfx.c). Where a slam lands, sparks
  fly off the court (2026-11-24, Sparks Small B, the playtest's pick: "there's another
  that has distinct lines"; Sparks Medium A was tried first). A frame's sprites go only
  to its drawn columns, and tiles past 127 go on from 160, after the HUD's, so a wider
  effect can come later.
- **The slide's frames** (2026-11-26, Codex's feet-first study, artwork/players/slide/study-v1,
  the playtest: "Sprites are all pushed ... make sure they're all working"): the
  spiky player's seven 32x24 frames (tools/export-slide.mjs makes src/slide_art.c) in
  place of the one lying pose. Brake, plant, extend as the lunge starts (the timer
  past 61, 58, 54), contact through the lunge and lying there, then decelerate (20),
  kneel (12), ready (4); the move's timers and reach are as they were. Facing the way
  you slide, mirrored for left. Up to six 8x16 sprites: the player's four and two
  more (OAM 31-32 you, 33-34 the CPU), so four on a line where lying was three.
  Their tiles are streamed: all seven frames (1152 bytes) copied to RAM as the match
  loads, and a frame's tiles sent by the GBC's general DMA in vblank (gfx_dma: whole
  tiles, 16 bytes in a few cycles where the byte queue takes ~25 a byte) into sprite
  tiles 192-203 (you) and 208-219 (the CPU), VRAM bank 0, free in Futnet. Drawn by
  metasprites generated both ways round (a C loop over the six sprites took ~4k
  cycles a frame). Worst Futnet frame 61,220 (the frame a slide starts; 58,060 with
  the lying pose). The other three players' slides are in the library
  (artwork/players/roster/COMPLETE-LIBRARY.md), not in Futnet (it plays spiky v
  spiky); Shootout has the keeper dives (Codex, a32a24e).
- **A point's reactions** (2026-11-26, the library's generated win and loss cycles,
  tools/export-reactions.mjs makes src/reaction_art.c): six 16x24 front-view frames
  each, in place of the one win or lose pose, both players turned to face you. The
  winner's (anticipate, a fist, take off, the top, come down, land) loops, its lift
  doubled (to 6 px at the top); the loser's stands, crouches, then shakes their head
  (turn, centre, turn back) to the end. A step every 8 frames of the point's 110.
  Streamed into the slide's tiles the same way (all twelve frames, 1536 bytes, in
  RAM; a frame's 8 tiles by DMA as it changes).
- **The bicycle kick's frames** (2026-11-26, the library's generated bicycle cycles,
  which replaced the malformed ones): tuck, strike, recover, 24x24, your back view
  and the CPU's front, with the slide's (tools/export-slide.mjs), drawn and streamed
  the same way: tucked past 20 of its 24 frames, striking past 10, recovering past 4,
  then ready. Its lift as before. **The streamed art lives in WRAM bank 2** (0xD000,
  the slide's and the bicycle's 2272 bytes, then the reactions' 1536 at 0xD900): the
  GBC's banks 2-7, which nothing else uses. src/art_ram.s copies it in as the match
  loads and starts the DMAs in vblank, switching bank 2 in only where it neither
  touches the stack nor a variable (GBDK's stack is at 0xD000-0xDFFF in bank 1). A
  DMA asked for with the queue full, or after a frame ran long, waits for the next
  frame (gfx_dma returns 0).
- **Pop-ups**: a slide at full stretch, a block, or a ball on fire met with too little meter pops the
  ball up high, to drop just behind the other player. Met in the air, it's a **slam**,
  on fire. A slam met with three eighths of a meter (a press and a moment) is returned clean; less, and it
  pops up again; slide to it, or meet it unready, and you're knocked down and it goes on.
- **Unready**, your first touch controls it (v0.3); a ball on fire knocks you down.
- **Bounces** (2026-11-22, from the playtest: some returns died where they landed): a
  bounce keeps three quarters of its height and the court takes a quarter of its pace;
  the first bounce in a half always gets up 9 px (a futnet ball bounces over half a
  metre), a drop shot's 6 px, and a **lob carries on back**: a 16 px bounce at three quarters of its pace, and a smash keeps all of its (2026-11-27: "they should bounce further back"; a lob had sat up, slowed to a quarter, for the CPU to reach).
- **The arc** (2026-11-21, after the first playtest: the ball went dead in play): every
  strike arcs, to come down at a depth set by its charge (deeper the more charged), so
  the ball is in the air with its shadow under it, and it's lifted to clear the net
  (fast flat strikes land deeper, or long). A strike with almost no meter (under 4:
  readied at the last moment) is scuffed: it comes down short, on your own side (MIS on
  the HUD). Drives, curves and headers arc for at most 60 frames (about 22 px up): a
  weak one is sped up instead of looping up like a pop-up; drop shots, 100.
- **The CPU under pressure** (2026-11-22, from "how can we improve playability": points
  went on and on, a player who didn't aim getting about 70 touches a point): the CPU,
  meeting your shot, may mishit it. Out of 64: a quarter of how far it ran for it (from
  where it stood as you struck it) plus half the shot's speed, past 30. It runs about
  74 px for a shot at the median, at speed 28: no chance; a wide fast one (100 px, 40)
  about a quarter. Mostly it pops up (a slam for you); a quarter of the time it's scuffed
  into its own half. Aiming bots now win their points in about 15 s, 11-8 or 9-6.
- **Cues** (the same playtest): the CPU's struck it to you and nothing's queued, your
  player blinks white and the HUD says **GO!** (a fire shot met unready knocks you down:
  the commonest lost point left). Each press of A or B ticks; two presses (a slam
  ready) and full have their own chimes (SFX_TICK, SFX_HALF, SFX_CHARGE). The slam spot
  is a 16x8 ring (two sprites, S_RING at tile 28, after the ball's spin tiles).
- **From two recorded matches** (2026-11-22, played on a phone, lost 3-11 and 1-11;
  tools/match-report.mjs replays a recording and breaks it down): you press 2 or 3 times
  before the ball arrives (first press about 35 frames after the CPU's strike, the ball
  there at about 55), so the meter sat at 4-8. At 12 to meet fire, a third of your
  touches popped up, and the CPU slammed them past you (half the points lost). Of 25
  slam chances you reached the ring for 9 and slammed 2: the rest were headers, short
  of half a meter. Three shots went out by the left sideline, aimed 6 px inside it: a
  long kick lands up to 10 px past its aim. So: two presses meet fire (FIRE_MEET_YOU 8)
  and slam (SLAM_CHARGE 8; the chime moved there), and aim stays 16 px inside the lines
  (AIM_IN). The CPU's thresholds are unchanged.
- **Deep by the button, a slam zone, the ball's spin** (2026-11-22, from the playtest:
  "near impossible to get the lob shots before they landed in the zone", "it always
  seems to shoot the balls short... A shots the deepest where B shots should aim to
  curve mid field", "the ball always rotates the same direction"):
  - Your A lands 64-80 px past the net by the meter (UP 16 deeper, to 96; DOWN 24
    shorter); B 48-56, mid-court. The CPU's depths are unchanged.
  - Charged for a slam (two presses), you leap at a lob or a pop-up coming down from
    up to 28 px across and 20 in depth (SLAM_LEAP_X, SLAM_LEAP_FWD; a strike reaches
    16 and 4-8), moving up to 12 px, and strike it the next frame (a leap and a strike
    in one frame was a match's busiest frame).
  - Shots landed long: arc() sped up a slow shot with >> on a negative, which rounds
    away from zero, so your shots (going up the court) went a tenth faster than their
    time in the air allowed: serves 20 px long. Sped up as a size now, the time cut by
    103/128 a step and z0 / t from a table: within 6 px, no division.
  - The ball's frames roll its face down the screen (toward you); going up it, they
    play backwards.
- **The slam zone** (2026-11-22, from the playtest: "something bigger that acts like a
  target to say get here now", then "we don't need the arrow"): round the slam spot's
  ring, 8 dots (sprites 29-36, tile 30, set once a match: a frame only moves them) as
  far out as your leap reaches while the ball's 64 px or more from the spot in depth,
  closing on the ring as it comes: closed, it's there. A drop shot's marker has none.
  (2026-11-24: replaced by three rings, below.)
- **The power slam's bar only when it's ready** (2026-11-24, playtest: "we don't need
  the power meter to be persistent, just something to indicate when your slam is
  ready"): the meter fills unseen; full or armed, a bar shows in the player's
  shadow (yours 16 px, the CPU's 8), blinking gold and dark; the shadow stays grey.
  (Later that day: your bar became pips, below.)
- **The net smash** (2026-11-24, playtest: "when you rush the net you should be able to
  bicycle kick to knock the ball out of the air for a smash"): within NET_RUSH (30 px)
  of the net, a ball of the CPU's at NET_SMASH_Z (14 px) or higher, met with a slam's
  charge (four presses), is a slam, leapt for as a lob is (SLAM_LEAP_X/FWD). Before,
  the same ball came back a header at 26-34 or a bicycle kick on fire at 60. The
  smash goes at your slam's 72, aimed NET_SMASH_LAND (36 px) past the net and driven
  down onto it (its own vz: fc_arc's net lift left it flat, landing 59 past), with
  only the lift that clears the net. Off its bounce it kicks up SMASH_BOUNCE (30). At
  first the CPU returned all 18 smashes of build/scratch/netsmash.mjs (it slid across
  and met it rising); now, like gold, only a full meter meets it clean, so it pops all
  18 up, a ball for you to slam. Two presses, or deeper than 30 px: as before. The
  late bot (which never comes to the net): the same scores either way.
- **A more modern power meter** (2026-11-24, playtest: "what else we can do to improve
  the power meter so it feels a little more modern"), all of it in play_hud.c:
  - Pips: your bar's four 3 px pips (16 strikes each), shown for a second when a
    clean strike adds to it, gold up to where it's filled (12 px at full), dark past;
    each pip filled plays a blip a step higher than the last (SFX_PIP).
  - Ready: the pips stay, your outline (colour 3 of your palette: it's your hair too)
    pulses dark to gold every 64 frames; a four-note run up (SFX_READY); a sparkle on
    you, once the strike's own burst is done (one effect plays at a time); and the
    first time in a match, "A+B" over your head for two seconds (sprites 35-37,
    tiles 154-159, drawn from a 5x6 font with an outline at the match's start).
  - Armed: the pips blink and the outline pulses fast and brighter; the power slam
    struck, it flashes white for 6 frames and snaps back to ink.
  - The CPU's stays a blinking bar, ready or armed.
  - A pulsing colour costs the vblank 8 bytes, not 128: gfx_obj_color sets one
    colour and marks its sprite palette, and the vblank uploads only marked ones
    (pal_write_obj in vram_queue.s). The slam zone uses it too. Worst Futnet frame:
    60,500 cycles (of 65,664), from 57,940.
- **The slam zone, by palette** (2026-11-24, the user's idea: "a single ring sprite and
  cycle the palette to make it look like it's moving"): three rings, one inside the
  other, 48x16 (six sprites in one row, the right three the left flipped; tiles from
  build/scratch/zoneart.mjs), the inner one the spot. Nothing moves: the lit ring steps
  in as the ball comes down (past 48 px of depth from the spot the outer, past 20 the
  middle, then the spot), flashing yellow and orange, the others a dim teal. Its
  palette is the curve trail's, borrowed while it shows (a lob or a pop-up leaves no
  trail; a last one fading out is cut) and given back after. With you on its lines and
  the outer ring no longer lit, the outer ring's two ends go: four sprites there. Rally
  frames past ten sprites a line: 101 with all six, 33 with that (0.24%), from 358 with
  the dots; what's left is both players on the same lines with an effect playing.
  **Smaller, and chasing in** (2026-11-25, playtest: "a smaller circle with 3 concentric
  rings and we can cycle the palette to make it look like it's moving inward"): 32x16,
  four sprites (build/scratch/zoneart2.mjs), so no ends to drop. The lit ring (yellow)
  steps in, outer, middle, the spot, and round again, the one it left orange behind it
  and the third dim: a step every 8 frames while the ball's more than 48 px deep from
  the spot, 6 past 20, then 4. Then smaller again, the rings 1 px apart (2026-11-25,
  playtest: "a smaller ring where the rings are all connected, 1px apart"): 16x11, two
  sprites (build/scratch/zoneart3.mjs).
- **Home between shots** (2026-11-22 until 2026-11-24, when the playtest said "the player
  seems to auto move still after kicking the ball": you stay put now, the d-pad yours):
  with nothing queued, the d-pad let go and the ball going away, you jog back to the
  middle, 196 deep (the CPU's home, mirrored). A bot that plays like a person (it reacts
  10-20 frames after the CPU's touch and presses three times; build/scratch/humanbot.mjs)
  was within 16 px of the net for three quarters of the CPU's strikes: the auto-run only
  ever takes you toward the ball, so a rally crept you up to the net, where lobs and
  drives went over your head. Half its lost points were its own volleys, out: struck
  right at the net, at its height, the net check (`net_clear`) asked for the clearance in
  one frame and launched the ball 111 px up and long. It now allows at least 6 frames.
  The bot went from losing every game to winning 31 points to 15.
- **Aim sticks**: LEFT or RIGHT while planted sets the aim until the strike goes.
- **Charging flashes** from half a meter (2026-11-24: a press or two stays in your own
  colors, and the blink as the CPU's ball came, GO!'s stand-in, is gone: "I seem to be
  flashing every time the ball is returned to me"): white and fire, faster as it fills.
- **Shot trails** (Mario Tennis style): a struck ball streaks a trail of dots, taper
  and fading behind it, only on the shots that earned one (2026-11-24, playtest: "it
  seems like every shot is a slam or curve with trails"; it was 85% of strikes, now
  15-20%): red on fire or a slam, blue off a curve charged past half, gold. Three dots,
  four on fire. The trail fades out at the bounce or the next touch.
- **Pace by power** (2026-11-24, playtest: "the ball never seems to change velocity ...
  a lob ... should be moving slower and if you hit a slam ball it should move with a lot
  more velocity"): every strike's time in the air was capped at 60 frames (`FC_ARC_FLAT`),
  slower ones sped up to it, so a two-press drive left at about 50 and a full-meter fire
  shot at 48. Now, in SUB a frame (|vx| + |vy|): a lob about 20 (lift 34: 48 px up, 91
  frames), a drive about 50, fire 60, your slam 72 (four presses, `FC_SLAM_CHARGE` 16;
  the CPU's slams go at fire's 60), a gold slam 80, the power slam 88. Bots
  (build/scratch/latebot2.mjs, speeds2.mjs, seeds 1 4242 777 99): a player pressing 2-3
  times late wins 12 points of 56 (10 of 54 before); one that mashes 6-9 times wins 25%
  to that one's 19%. A slower base drive (26, so a tap was slower) cost the late bot
  half its points (the CPU mishits less off a slow ball) and was dropped.
- **No HUD row** (2026-11-24, playtest: "do away with the persistent on-screen HUD to
  give more room for the gameplay", the score handled as Mario Tennis does): the court
  has the whole screen (`CAM_MAX` 24). The score's on a board in the court art, in the
  floor above the far end (YOU 03-09 CPU, SETS 1-0 on its top edge in a best of three),
  background tiles swapped through the vblank queue when it changes. Before each serve,
  until the server may toss (it would cover them, serving from the right), a box in the bottom-right corner shows each player's face (the front
  view's head, on a card in their colors), name, sets and points, a > by the server. A
  point's call (NET! POINT YOU ...) and PAUSED are a one-row banner along the bottom.
  Sprites draw over both. The power meter's a gauge under your feet (16 px, a pixel
  for every 4) and the CPU's under its (8 px), flashing full or armed. Gone with the
  row: the charge bar (your player flashes brighter as it fills), the shot label, GO!
  (you blink) and SP! (the gauge flashes).
- **Shot label** (2026-11-22, until the HUD row went on 2026-11-24, a debugging aid: "I'm hitting lobs when I mean curves"): the
  HUD says your shot where it says YOU: PWR, CRV, LOB or DRP while queued, then for a
  second what went (HDR and BIK go straight, SLM a slam, POP a pop-up, CTL a control).
- **Serve** (2026-11-28, the UNIF laws; playtest: "let the player move before they serve
  and then two presses, one to throw the ball up and one to kick. If they kick near the
  peak, they get a high fire serve and it shows NICE!"): the winner of the point serves
  (you first; the other side first in the next set), from 8 px behind the baseline, on
  the right with their own score even, the left with it odd, near the middle line. Before
  the toss you walk along the line in that half of it. A or B tosses (30 px up, 36 frames
  to the top); A or B again kicks it, a drive or a curve, harder the higher (a meter of 4
  plus half its height). Within 4 SUB a frame of the top (about 11 frames) it's on fire,
  NICE! shows in the middle of the screen (five 8x16 sprites, 35-39: the A+B hint's and
  the free three), and until it's touched only a full meter meets it clean, and the CPU
  is a quarter likelier to mishit it: of 16, it popped up 11 (3 before). It's aimed into
  the box diagonally across, its middle, or toward a line the way held (Control's margin
  and 4 px inside them; the CPU's 4 more), and flies true (a curve from back there fell
  15-30 px short of its bend). Not kicked, the toss drops: toss again. The CPU tosses as
  READY goes and kicks at the top 1 time in 8, 2 or 3 by the difficulty, else as it falls.
- **CPU**: traces the ball's flight 12 frames a step (gravity and a bounce, not the curve,
  so curves fool it) to where it lands and meets it just after the bounce; it lets a
  ball that will land out go. It plants once it's in place with the ball within 96 px
  (or within 40, in place or not), taps now and then (every 16 frames, 3 times in 4), lobs you if you're up near the
  net, drops it short if you're back on your line, curves one time in four, and aims
  away from you. Same slides, controls and pop-ups as you. A little slower than you.
- **Balance so far** (build/scratch/sim2.mjs, a bot that re-reads the ball every 12
  frames) and build/scratch/queuebot.mjs (one that queues early and taps, as you would
  now): against the queueing one, close sets, the CPU edging them (5-11 to 10-12), 6,000-
  9,000 frames (about 2 minutes). At half speed (2026-11-22): closer still (1-6, 4-5,
  5-5, 3-4, 7-6 after 15,000 frames each), rallies about 13 crossings. Not yet tested
  by hand.
- **Frame budget**: the busiest frame is right at half a frame (the tests' line, kept as
  headroom); the next per-frame feature needs room made first (`node harness/profile.mjs busy`).

## v0.1 (2026-11-21): first playable (replaced)

A sideways one-screen pitch, each side a player and an automatic keeper, first to five
goals. The keepers and the sideways view went in v0.2.

## Ideas for next

- **Characters** with stats (speed, power, curve) and a special strike each, Mario
  Tennis's roster idea, original characters.
- **Curve**: holding LEFT/RIGHT across the strike bends it.
- **Special meter**: well-timed strikes fill a special bar.
- **2-on-2 / Super Dodge Ball mode**: passing and positioning, once the strikes feel good.
- **Match timer**, a tournament ladder against harder CPUs, **link cable** versus.
- **Doubles and triples** (futnet has both: three touches a side, not two in a row by
  one player).
- Real art: more frames (serve, run sideways, get up, a control touch), a crowd.
- **The name**: PocketFutsal is now a futnet game.
- **See-through overlays** (milestone, 2026-11-24): the serve box and the point banner
  on sprites, so the court shows round the letters (the window layer is always solid).
  It needs a sprite budget first: ten a line is the hardware's limit, and a face plus
  YOU 03 is eight. Pack the text (two narrow glyphs a tile), share tiles, and keep
  players off the box's lines. Measured after the sprite pass below: in a serve 17 of
  the 40 are in use (23 free), the busiest line 6, so 4 a line to spare.
- **Sprite pass** (2026-11-24; build/scratch/oamscan.mjs counts sprites a line in bot
  matches). The game draws 8x16 sprites, so even a 3 px dot counts on 16 lines of the
  ten a line can show. Before: in a serve the bottom of the screen already had 8 a
  line; in a rally 3.3% of frames went past ten (up to 20), and the power gauges were
  what the hardware dropped. Now each player's power gauge is drawn into the blank
  lower half of their own copy of the shadow's tiles (sprite tiles 140-147), not three
  sprites of its own (37-39 were free; NICE! has them now): serves and tosses peak at 6 a line, rallies go
  past ten on 2.6% of frames. What was left was the slam zone: its 8 dots sat within
  16 lines of each other, ring and all ten a line by themselves (now three rings by
  palette, above: 0.24%). (Work RAM isn't tight: globals run on past 0xD000, 3.2 KB short of the stack.)
