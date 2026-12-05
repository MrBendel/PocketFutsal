# PocketFutsal music

The soundtrack is authored as text, exported through BeatBax into hUGETracker, and played by the official hUGEDriver. Start here before changing music, the mixer, or audio build tools.

## Hear it before integration

From this checkout (Node 22+):

```sh
npm ci --ignore-scripts --omit=optional
npm run music:tools
npm run music:preview -- second_wind
npm run music:serve
```

Open http://127.0.0.1:8081/ and press Play. Soundcheck offers seek, looping, arrangement sections, master volume, four synchronized channel stems with mute/solo, and source/UGE/WAV downloads. Edit the BAX source and click **Rebuild from BAX**. This regenerates the composition preview without building a ROM. The server binds localhost by default. This is a local workbench, not a hosted phone URL.

**Composition preview** uses BeatBax's renderer. **hUGEDriver recording** uses the actual game ROM in Boytacean. **Music + game effects** captures real SFX interruptions. Channel controls apply to composition stems only. Rebuilding invalidates driver recordings if the UGE hash changes; run `npm run music:record -- second_wind` to refresh them. Recording requires GBDK. Don't regard a software preview as proof of hardware envelope/sweep behavior.

## Listening on a phone

The hosted listening edition is https://mrbendel.github.io/PocketFutsal/music/. It is published alongside the game on GitHub Pages and needs no sign-in. It serves rendered WAVs and sources independently of the development PC. Runtime rebuilding remains in the local workbench.

Run `npm run music:preview` and `npm run music:bundle` to produce a static edition in `build/music-site`. `tools/music-site.mjs` exports only rendered audio, composition downloads, the catalog and UI; it excludes the local rebuild endpoint. Refresh driver captures with `music:record` first if the UGE changed. The Pages workflow renders the composition, records the game driver and effects, then bundles Soundcheck into `build/pages/music` on every main-branch deployment. All bundled asset URLs are relative so the repository subpath works. The older private Sites copy is independent.

## Files and commands

- `music/second-wind.bax`: authoritative editable composition.
- `music/instruments/stadium-80s.ins`: shared four-channel native instrument kit.
- `music/manifest.json`: track catalog, form, native timing, pinned tool versions/checksums.
- `music/exports/second_wind.uge`: generated editable tracker interchange, versioned.
- `build/gen/music_*.c`, `music_catalog.h`: generated ROM assets, ignored.
- `build/music/`: ignored WAV mixes, channel stems, validation/measurement JSON.
- `third_party/hugedriver/`: official v6.1.3 library, header, reference source and provenance.

```sh
npm run music:check                  # validate all tracks, no output changes
npm run music:build -- second_wind   # UGE + ROM C for one track
npm run music:preview -- second_wind # also listening WAV + four stems
npm run music:build                  # rebuild entire catalog
npm run music:preview                # preview entire catalog
npm run music:record -- second_wind  # build ROM and capture APU + SFX reference
node tools/test.mjs music            # focused source, mixer, loop and performance tests
node tools/test.mjs                  # complete project checks
```

Set `GBDK_HOME` to GBDK 4.5.0, as for normal game builds. The pinned converter is hUGETracker 1.0.11, found via `HUGE2SOURCE`, `HUGETRACKER_HOME`, the local tools cache, or `tools/.hUGETracker-1.0.11-windows`. The supplied Windows copy is reused after SHA-256 verification. `music:tools` can download verified official Windows or Linux archives. Linux bootstrap is implemented but was not run on this Windows host; macOS needs a reviewed checksum. CI installs the pinned npm lockfile without install scripts or optional native audio packages and bootstraps the converter before tests.

BeatBax CLI is pinned to 0.6.2 and engine to 0.28.0. Do not upgrade either silently: regenerate UGE, inspect warnings, listen, rerun playback tests, review converter and driver hashes.

## Rise Together

`music/rise-together.bax` is a second original audition: bright D-major 80s arena pop with a warm reed lead, clipped offbeat chord stabs and an open brass chorus. The broad reference is the uplifting training-montage energy of Man in Motion; no melody, lyrics or source recording is quoted. Form: Spark (4 bars), Determination (8), Open chorus (8), Breath (4), Final lift (4). At native speed 7 it runs 128 BPM / 52.505 seconds. Use `#rise_together` on the Soundcheck URL to open it directly.

`npm run music:record` records every catalog track; pass a track id to record just one.

## Find Your Stride: MIDI phrasing study

`music/find-your-stride.bax` responds to the six-bar MIDI reference supplied in chat: a four-bar chorus followed by a two-bar verse, in 4/4 at 120 BPM. The file contains a piano part combining short bass taps on quarter-note beats and a middle-register melody; the verse is much sparser than the chorus. Its highest note is G4.

The new original arrangement uses G-major / E-minor harmony, a G3Ã¢â‚¬â€œG4 lead, repeated-note hooks, quiet pulse-2 replies, steady bass and a restrained backbeat. Four-bar chorus phrases contrast with two-bar verse statements. It uses native speed 7 (~128 BPM), the closest supported fixed native tempo to the reference; the 28-bar loop is 52.505 seconds. Open Soundcheck with `#find_your_stride`. Track-local gentle pulse/noise patches keep the other tracksÃ¢â‚¬â„¢ instrument tables unchanged.

## Find Your Stride - MIDI Melody

`music/stride-midi-melody.bax` uses the supplied MIDI's actual melody and bass notes in a 48-bar / 90.009-second arrangement at native ~128 BPM. Form: sparse intro (4 bars), verse (8), original pre-chorus (4), chorus twice (8), varied verse return (8), pre-chorus (4), chorus twice (8), quiet outro (4). The supplied pitches and relative rhythms stay intact; human timing offsets are lightly quantized to sixteenths and overlapping monophonic notes retrigger.

The new pre-chorus is an original Em/G/Asus/A build. The verse uses a softer 25% pulse, the chorus a fuller 50% pulse, and the second pulse voice supplies capped volume swells and quiet chord replies. Swells are 31-tick native volume programs, capped at volume 4 and fading to zero; there are still only four APU voices. Sparse hats and brushed snares develop into chorus backbeats, with short tom/snare fills marking transitions. Instrumental breathing room sits at the opening and loop tail.

`music/references/six-bar-midi.json` records the 36 melody and 24 bass attacks from the supplied six-bar MIDI, plus its source hash. Manifest `midiReference` positions identify every quoted phrase. Tests compare every quoted chorus/verse pitch, attack, gate and rest against the actual UGE, verify both chorus repeats, and check native background volume swells and verse/chorus duty registers. The earlier Find Your Stride is the separate original phrasing study. Open Soundcheck with `#stride_midi_melody`.

Track duration is an arrangement choice, not a 50-second hardware limit. Each manifest track has its own duration bounds; pattern reuse keeps this longer arrangement within one song bank. Soundcheck versions its decoded audio, WAV fetches and source downloads by UGE hash, so an updated arrangement loads fresh audio under the same track id.

## In-game soundtrack and SFX mix

Music now starts automatically. `src/music_scene.c` assigns **Find Your Stride - MIDI Melody** to the title, character selection, training hub, campus and results menus, and **Under the Lights** to Futnet and active training minigames. Moving between scenes using the same track preserves its position. SELECT+B at the title toggles music; muting persists through subsequent scene changes. SFX remain enabled.

The Game Boy mixes four native voices, shared by music and effects. NR50 is a master level for both, so lowering it cannot create an independent music/SFX balance. Instead `music/manifest.json` sets `gameMixGain: 0.5`: the build halves music envelope starts and volume programs, and compresses wave samples around their midpoint. Quantized quiet notes retain a minimum nonzero level; hardware envelopes may fade faster from their lower starting volume. Upward envelopes and explicit volume slides require review before using this mix. This is an offline transformation with no per-frame mixing cost. SFX retain their authored levels and priorities; the existing claim/release mechanism borrows pulse/noise voices while protecting wave bass.

The original `.bax`, editable `music/exports/*.uge`, software previews and stems retain the approved listening master. `build/music/*.game.uge` and generated C contain the quieter ROM version. The summary records both `ugeSha256` and `gameUgeSha256`; driver captures and Soundcheck cache versions also identify the ROM recording, so mix/SFX changes do not reuse stale audio. Choose the driver recording or SFX demo in Soundcheck to assess the **game** balance.

`sfx_score()` combines the existing pulse-2 scoring chime with 72 frames of uneven noise claps/crowd decay in either sport. The monster slam uses `SFX_SLAM_RISE` for its 24-frame visual hold, then `SFX_SLAM_HIT` plus `SFX_SLAM_CRASH` at release. These are native register sequences, with no sampled audio. Their voices return to the uninterrupted music timeline after the effects expire. `npm run music:record` includes applause, charge and release examples in each SFX demo. Physical GBC listening remains necessary to judge crowd texture, envelope balance and speaker distortion.

The applause revision uses short 15-bit noise transients, a lower noise body and irregular zero-volume gaps instead of a continuous low-clock wash. Its final claps taper in level. Gap envelope `0x08` holds zero amplitude with the DAC enabled; the first transient holds for two step frames so it survives `sfx_update()` on a gameplay-triggered scoring frame. `music:record` also exports `build/music/score-applause.wav`, a short isolated native-APU audition; `music:bundle` publishes it as `audio/score-applause.wav`. Use this clip for timbre feedback, then check the scoring chime and music together in the game. Tests check separation, taper and channel release, not subjective realism.

## Under the Lights: tournament gameplay

`music/under-the-lights.bax` is an original 56-bar / 105.010-second D-minor synthwave cue for tournament matches. Its broad groove/texture reference is the verse around 0:32 in the supplied [CFC compilation](https://www.youtube.com/watch?v=N8_4SpF4Huw&t=32s), identified as [Night Ride by Aries Beats](https://www.youtube.com/watch?v=AOvr_57BMZo). The artist lists 120 BPM and the verse at 0:31; analysis of the excerpt's onset pulse also found 120 BPM. The new score uses native ~128 BPM, its own notes, and no sampled source audio.

The protected wave-bass channel supplies eighth-note momentum through every bar. Pulse 1 alternates short, low-register calls with substantial instrumental passages; pulse 2 switches between offbeat chord tones and capped 31-tick pad swells. The noise voice varies backbeats, open-hat accents and short transition fills. Form: Set the pace (4 bars), Drive (8), Rise (4), Lift (8), Drive return (8), Open court (4), Lift return (8), Home stretch (8), Loop return (4). The rhythm continues through the lighter passages so it supports play while keeping the melody from becoming intrusive.

Build/preview/record this cue with `under_the_lights`; open Soundcheck with `#under_the_lights`. It is a separate tournament candidate alongside the MIDI-based montage arrangement. Reference audio and analysis caches stay in ignored development output and are not included in the exported listening site.

## Compose intentionally

Second Wind is an original E-minor sports-action anthem inspired by the energy of 1980s training montages. It does not quote a film melody. Its 32 bars develop a hook through ignition (4), main hook (8), lifted chorus (8), half-time bridge (4), and final push (8), with a dominant pickup into the loop. Target tempo 149 BPM quantizes to speed 6 / 149.319 BPM on GBC: 512 rows, 3072 frames, 51.4336 seconds.

Use the existing BAX as a complete syntax example. Import the shared kit with `import "local:instruments/stadium-80s.ins"`. Write named phrases and deliberate chord/bass/drum relationships; reuse source patterns, then vary rhythm, register or response across sections. Avoid random note generators. Put the melody on pulse 1, harmonic rhythm on pulse 2, bass on wave, and **one** percussion part on noise. Kicks and snares cannot overlap separate noise voices.

The kit supplies brass/guitar leads, a pulse-1 sweep riser, power-fifth accompaniment and major/minor arpeggios, rubber/metallic bass and an air pad, plus kick/snare/closed/open hat/tom. Duty macros, pitch attacks, native envelopes, arpeggios and sparse vibrato provide movement. Keep the core rhythm recognizable if a lead, harmony or drum voice is briefly borrowed by a game effect.

Each manifest entry needs a unique C-safe id, source filename, rows, ticksPerRow, allowed duration, title and description. Optional sections are `[name,startRow,endRow]`. Rebuild the catalog; generated bank relocations and track-selection code follow manifest order. Keep each compiled song under one 16 KiB bank; the linker enforces bank fit. Second Wind's initial measured build was 11,712 bytes; recheck each revision. Songs are autobanked rather than assigned hardcoded ROM banks.

Validation rejects non-Game-Boy or wrong-channel instruments, missing voices, unequal channel lengths, notes outside C2ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“B7, incorrect 32-nibble wave tables, sweep outside pulse 1, invalid/competing hardware macros, lossy export warnings, unsupported note effects, and mismatched UGE loop timing. Global volume, tracker panning, routines, jumps and tempo changes are forbidden until the mixer supports their register ownership. Use native volume envelopes rather than software-only shaping. The pinned uge2source converter emits only 32 instrument ticks, with a 5-bit jump field. Author macros of at most 31 ticks so a final-value hold is representable; later UGE rows and out-of-range jumps are rejected instead of silently truncating. These checks are guardrails; listening and emulator/hardware checks still matter.

## hUGETracker editing

Open `music/exports/second_wind.uge` in hUGETracker 1.0.11. This is a **one-way export**: tracker changes do not update the BAX. Save experiments under a separate filename before rebuilding; port accepted changes into BAX so future builds reproduce them. The current catalog builds from BAX. A manually edited UGE can be compiled for an experiment with the official converter:

```sh
uge2source input.uge -b 255 song_symbol output.c
```

The bank option and number must be separate arguments. Do not replace checked-in exports with unvalidated manual edits and assume the text source matches.

## Runtime and sound-effect ownership

`src/music.c` wraps official hUGEDriver in fixed ROM. Song data is autobanked, and every driver call saves/restores the current ROM bank. Playback ticks once per frame in `wait_frame`, outside the interrupt. Initialization cannot interleave with playback. The title shortcut **SELECT+B** toggles music without changing menu options. Music starts enabled; the banked scene policy uses generated `music_ids.h` constants to assign tracks without depending on catalog order.

The public audition command byte accepts 1=start, 2=stop, 3=play `music_effect`; value 4 is the internal running sentinel, not a new user command. A single-byte frame gate minimizes the music-off cost.

Existing SFX priority wins before ownership changes. SFX pulse 1/pulse 2/noise map to driver voices 0/1/3. Accepted SFX mute the borrowed voice through the official API; other music voices continue. On release the residual effect is cut and the voice unmutes. **Restoration occurs at the next authored note**, not by reconstructing a sustained note or restarting the song. Starting/stopping music preserves already sounding effects. Current effects never use wave; any future wave effect needs explicit wave-RAM/reset arbitration. NR51 remains centered for all channels; music cannot repan borrowed effects.

## Measurements and remaining checks

The scene-integration build passes **252 tests**. With automatic gameplay music enabled, a complete seeded Futsal match peaks at **66,544 / 131,328** available CPU cycles; its simulation-only regression suite retains the original **65,664** guard (measured worst 65,656). The 1,500-frame Futnet trace peaks at 69,280 cycles with music and 66,652 without. ROM remains 256 KiB with 247,798 occupied ROM-section bytes, 14,415 fixed-bank bytes, and static RAM ending at 55,455. Under the Lights remains 10,890 bytes of song data and its driver worst tick is 6,748 cycles. Current recordings and hashes are in `music/reports/*.json`; older baseline measurements below describe the original pipeline integration.

Since 2026-12-04 (2v2 Futsal removed) the music-on full-match check in `tests/music.test.mjs` plays a seeded Futnet match with the AI on your side; it peaks at **83,324 / 131,328** cycles.

`music:record` produces `build/music/second_wind.hardware.json`, including ROM/UGE hashes, driver timings, loop duration, memory figures and WAV statistics. Optional `--baseline path/to/baseline.gb` compares matching baseline `.noi` and a deterministic 1500-frame gameplay trace. `music/reports/second-wind.json` records the reviewed build; regenerate when source/build changes.

The reviewed Windows build keeps the ROM at 256 KiB. Driver code is 1947 bytes and 100 bytes static RAM; the complete wrapper/driver adds 114 bytes RAM. Song data is 11,712 bytes; the complete added occupied ROM sections are about 14 KiB. Fixed ROM remains under the existing 90% limit, but is close enough that future engine features should recheck banking. The measured driver worst tick is 7948 double-speed CPU cycles (5.66% of a 140448-cycle video frame); average is about 3227 cycles. These are driver-call costs, not a claim that all gameplay takes that little time. Active-music gameplay tests also enforce the existing full-frame guard; the ordinary music-off gameplay tests keep their stricter half-frame guards.

Tests verify two **actual driver** loops, all four APU voices, priority rejection, interruption/restoration, start/stop over live effects, bank restoration and the title shortcut. WAV captures use the same fixed raw-sample gain as the existing web emulator (1/48), not per-track normalization. Boytacean's captured sample clock currently produces about 53.1 seconds for the 51.4336-second hardware-frame loop; this is a known emulator capture timing discrepancy. The reference demonstrates channel behavior and timbre, not calibrated physical-hardware timing. Section seeking scales to the selected recording's length.

Physical GBC testing is still required: long-loop timing, envelope/sweep quirks, clicks around channel mute/restore and wave retriggers, speaker/headphone balance, maximum simultaneous SFX, and gameplay stress. Audition the quieter game mix and crowd/monster-slam effects critically on the target speaker. No physical-hardware or subjective listening approval is claimed by automated tests.

## Upstream references

- [BeatBax](https://github.com/kadraman/beatbax), [UGE export](https://beatbax.com/docs/exports/uge/), [CLI](https://beatbax.com/docs/tools/cli/), [instrument macros](https://beatbax.com/docs/language/instrument-macros/).
- [hUGEDriver integration and channel muting](https://superdisk.github.io/hUGETracker/hUGEDriver/integration.html).
- [hUGEDriver v6.1.3](https://github.com/SuperDisk/hUGEDriver/releases/tag/v6.1.3), [hUGETracker v1.0.11](https://github.com/SuperDisk/hUGETracker/releases/tag/v1.0.11).
