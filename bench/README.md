# Tabletop Guild — the headless engine benchmark (Tier A)

`npm run bench` boots the real game engine in plain Node — no React, no browser,
no jsdom — builds a board, runs thousands of game ticks as fast as it can, and
reports how long each tick took. It answers "how much of a frame does one engine
tick steal?" (plan §2.A, §4.1 of `docs/archive/review_v3/code_review_v3_master_plan.md`).

It does **not** measure drawing. Frame times, React commits and the browser's
layout/paint cost are Tier B (the in-game Perf HUD). `npm run bench:draw` and
`npm run bench:drag` measure those in a real browser: see
[Drawing and drag benches](#drawing-and-drag-benches) at the end.

## Running it

| Command | What it does | Time |
|---|---|---|
| `npm run bench` | S1–S8, C240, C256, FS, SR and RH, 3 timing runs each (S4 11, S6 and S8F once), profile passes for S2–S5, S7, C240, C256, FS, SR and RH | ~7 min (RH about 20 s of it, reckoned from its 4,800 ticks on an 11-Token board, not yet timed) |
| `npm run bench -- --only=S2,S3` | only some scenarios | |
| `npm run bench -- --compare` | also compare with `bench/baseline.json`: **exits 2** (WORK CHANGED) if any scenario did different work, **exits 1** if any checked number is more than 20 % slower — see below | |
| `npm run bench -- --accept-work-change=CR3-123` | compare, but let a deliberate, ruled change of work through: rewrites only the fingerprints in `bench/baseline.json` and records the ticket (implies `--compare`) | |
| `npm run bench -- --save-baseline` | write this run's medians and fingerprints as `bench/baseline.json` | |
| `npm run bench -- --long` | S6 for the full 8 game-hours (288,000 ticks) | ~8 min more |
| `npm run bench -- --repeats=5` | more timing runs per scenario (the median is reported); S4 never runs fewer than 11 | |
| `npm run bench -- --no-profile` | skip the profile passes | faster |
| `npm run bench -- --cpu-prof` | also write one V8 `.cpuprofile` per run to `bench/results/prof/`, named `<scenario>-<mode>-<run>-<time>.cpuprofile` (open in Chrome DevTools → Performance). Each run profiles into its own folder and only the main thread's file (the engine's) is kept; on Node 24 the module loader's thread writes a second, idle profile, which is dropped (`bench/lib/cpuprof.mjs`) | |
| `npm run bench -- --events` | let events land in the scenarios' play (brief 640). **Off by default**: the engine leaves events off unless something turns them on, so the work the gate compares never moves with `data/events.json`; a run with `--events` prints `not checked` against a baseline taken without it | |
| `npm run bench -- --inject-slow=0.5` | add a tick handler that busy-waits 0.5 ms — for proving `--compare` catches a slowdown | |
| `npm run bench:micro` | micro-benchmarks at 40 / 150 / 300 Tokens (Vitest `bench`, node environment) | ~15 s |
| `npm run bench:micro -- bench/micro/atlasWorld.bench.js` | what a player waits on at the world map: `Atlas.settle` for the first Region on an empty Atlas and for the sixth with five settled (medians over five fresh worlds, two dev recipes each), and `worldView()` on a fresh world and with the whole first ring settled (the lines print as `Atlas.settle, first Region …: median N ms`) | ~10 s |

Results go to `bench/results/` (git-ignored) as JSON, tagged with the commit,
whether `src/`, `data/` or `bench/` had uncommitted changes, the Node version,
the machine name and CPU.

### Reading the table

- **p50** is the typical tick, **p99** the one-in-a-hundred slow tick (ten times
  a second, that is one every 10 s), **max** the worst seen.
- **same work** — each scenario is run several times with the same seed; "yes"
  means every run ended with exactly the same fingerprint (below). "NO" means
  the runs did different work and their times are not comparable — investigate
  before trusting the numbers. (`--compare` then fails with exit 2.)
- **heap Δ** is the heap after a forced garbage collection, after the measured
  ticks minus before. S6's checkpoints show the trend over game time.
- The **profile** lines come from a separate run with probes switched on (see
  below), so its milliseconds are a little inflated; use them for "where does
  the time go", never for "how long is a tick". Under each one, **fights a
  game-hour at this rate**: fights engaged and won and heroes knocked out in the
  profile's measured ticks, scaled to an hour.

### `--compare` and the baseline

`--compare` checks two separate things against `bench/baseline.json`, and says
which one failed by its exit code:

| Exit | Means | What to do |
|---|---|---|
| **0** | same work, no timing regression | merge-ready (as far as the bench goes) |
| **1** | **REGRESSED** — slower, same work | run it again before believing it (timing is noisy), then find the slowdown |
| **2** | **WORK CHANGED** — the engine did different work from the baseline | a speed fix must not do this: find out why. A deliberate, ruled change: `--accept-work-change=<ticket>` |
| **3** | the bench itself failed (a worker crashed, a bad option, no baseline) | read the error |

Exit 2 wins over 1: when the work changed, the timings measure different work.
The merge rule for a speed fix is: the test baseline unchanged, **and**
`npm run bench -- --compare` exits 0.

#### The work: identical results as a gate (CR3-550)

Every timing run ends by taking a **fingerprint** of what the engine did
(`lib/fingerprint.mjs`), and the baseline stores each scenario's fingerprint
beside its timings. `--compare` prints `same` or `WORK CHANGED` per scenario,
names every field that differs and shows both values. The fingerprint is:

- readable totals: Tokens on the mat, charges left, Bank items, hero XP, loot
  sprites, game time;
- `tokensHash` — every Token's id, type, **exact** `x`,`y`, charges, arrival
  order and cycle progress, in arrival order;
- `bankHash` (every item and quantity), `heroHash` (each hero's status, HP,
  energy, skills and XP, statuses, equipment, flag, claimed Token and walking
  body), `spriteHash` (every loot sprite, exact point included), `binHash`
  (the discard bin's; the bin is gone, so it always reads the empty hash
  `811c9dc5`, kept so the baseline compares unchanged);
- **`randomDraws`** — how many numbers the seeded `Math.random` handed out
  (`lib/prelude.mjs`). The most sensitive single number: a change that consumes
  randomness in a different order changes it even when the end state happens
  to match;
- **S4 only**: the position hash after the arrivals, after the landing drops
  and after the shrink, the measured rim radius, and every count (arrivals
  landed, drops refused, landing drops placed / nudged / refused).

Totals alone are too weak — moving a Token or giving a buff to a different
Token can keep every total identical. The hashes are not.

What changes the work, and what does not:

- `--seed` changes every scenario's work, and `--long` S6's. A run with other
  values than the baseline's prints `not checked` for those scenarios instead
  of failing. So does `--events` (events off is the default and what the
  baseline holds; `bench/lib/harness.mjs` `boot(seed, { events })`). The browser
  benches' stress boards play without events too, unless the address carries
  `events=1` (`perfHarness.start`).
- `--repeats`, `--inject-slow`, `--no-profile` and `--cpu-prof` change only the
  time (proved: `--inject-slow` exits 1, never 2).
- A different **Node version** can change the work for reasons outside the
  code (it prints a warning and still fails). Re-take the baseline on a Node
  upgrade.
- Fingerprints come from the timing runs. The profile pass is not checked.

**`--accept-work-change=<ticket>`** is for a change of behaviour someone ruled
on (a ticket, an owner decision). It still runs the whole compare, but a
`WORK CHANGED` scenario is let through: its new fingerprint is written into
`bench/baseline.json` (the timing numbers are left alone), the ticket, commit
and changed fields are appended to `meta.workChanges` there, and the results
JSON records it as `acceptedWorkChange`. Commit the baseline with the change.
A run whose repeats disagree (not deterministic) is never accepted. Don't use
it to make a speed fix pass: a speed fix that changes the work is not identical.

**A new scenario** (RH, as SR and FS were) has no entry in `bench/baseline.json`, so `--compare` reads it
`NO FINGERPRINT` and exits **2** until its work is recorded once; the line under it says so
(`a scenario the baseline has never seen: record its work once, alone, with …`). Record it on its
own, so nothing else can be let through with it:

1. `npm run bench -- --compare`: every scenario the baseline knows reads `same`, and only the new
   one `NO FINGERPRINT` (the exit is 2 for that alone).
2. `npm run bench -- --compare --only=RH --accept-work-change=<ticket>`: writes RH's fingerprint
   and, as it had none, this run's timings as its baseline timings (the entry is copied whole from
   the run, `comparable(row)` in `bench/run.mjs`), and appends the ticket to `meta.workChanges`.
   Every other scenario's entry is left as it was. Take it on a quiet machine, since its timings
   become the baseline's.
3. Commit `bench/baseline.json` on its own; `git diff` on it shows one new `RH` entry and one new
   `workChanges` line, nothing else.

**Reading SR.** Its tick p50/p99 are the station's whole-mat search every tick on a mat that
mostly stands still. A memo of the search that holds while nothing on the mat changes shows as a
drop in p50 with p99 kept by the ticks the mat changes on; the work fingerprint must stay `same`.
The profile pass counts the calls and time of `Placement.hasRoomForProduct` and
`MatPlacement.findSpotAnywhere` (probes: the results JSON keeps each scenario's under
`profile.probes`, as calls and ms a tick; SR's should read about one call of each a tick).

**Reading RH.** Its tick p50 is a small board's ordinary tick plus what a Token that comes back and a
Guild Hall holding stars cost every tick (the resting rows of `TimedChanges`, the Hall's lap clock and
its Lap Time read); its p99 holds the ticks a vein rests or refills, an Oak falls or grows back, and the
three in the measured window when the Hall pays its lines. The profile pass counts the way back:
`Respawn.restInstead`, `Respawn.refill`, `Respawn.regrown` (calls) and `PassiveProduction.linesOf`
(calls and ms, once a lap), under `profile.probes` in the results JSON. Counted on 2026-12-14 with
the probes on and nothing timed (the scenario's ticks played as a worker plays them): over the measured
3,600 ticks 87 rests, 54 refills, 33 Oaks fallen to their Stump and 3 payouts.

#### The timings

`--compare` checks, per scenario, **p50 and p99** of the tick (S1–S3, S5–S7, C240, C256, FS, SR, RH),
for S4 the **worst arrival**, the **p50 landing drop**, the **worst
refused drop** and **the shrink**, each on its own, and for S8 the **wall time
of the catch-up hour**. A number fails when it is
more than **×1.2** the baseline **and** more than **0.02 ms** worse (the floor
stops sub-microsecond timer noise on S1 from failing a run). The landing drops
are checked on their p50 because the worst of fifty ~3 ms drops is whichever
one a GC pause hit: it moved 4.5–8.4 ms between runs on a quiet machine, while
the p50 stayed within 3.10–3.41 ms. Their worst is still printed.

The worst arrival stays a worst, because the slowest push is what a player
feels, but it is judged on the **median of at least 11 runs**: one run's worst
moved 10–25 ms on unchanged code, and the median of the old three still moved
enough to cross ×1.2 about one run in four. S4 is the cheapest scenario to
repeat (each run is a few seconds), so its other three numbers get the same 11.

S4 empties the young generation (`gc({ type: 'minor' })`, one scavenge) before
each of its four timed stages. A stage's first operation is the cold one and
usually its worst (the first arrival, about 9 ms, always). Without it, a
scavenge of the build's leftovers (5–10 ms) landed inside the first arrival in
some processes and not others, and how often hung on how much the process had
allocated before: code size, and even how many files `public/` holds, since
Vite lists them all when the worker starts (a worktree's generated art
counts). On 2026-11-08 one commit read a median worst arrival of 9 ms in one
worktree and 15–17 ms in another, with identical work; every slow process had
a scavenge inside arrival 0 and no fast one did. Two other versions were
measured and rejected: a full collection (`heapMb`) before the arrivals only
moved a ~1 ms scavenge into the refused or landing drops (inside their worst
operation in 4 to 8 processes of 11), and a full collection before every stage made the later stages slower (the
shrink's median 28 → 38 ms, the refused drops' worst 1.05 → 1.36 ms). The
scavenge leaves those three as they were.

⚠ Timing is noisy: another program using the CPU moves these numbers. Take the
baseline on a quiet machine, and when a compare fails, run it again before
believing it. Even quiet, a p99 or a worst-of-50 can land just over ×1.2 on
one run in three or so; a real regression fails every run. The work check is
not affected by load at all.

#### Reading a timing run on a busy machine

How much load moves the timings, measured on unchanged `main` (`933d12db`,
2026-10-08): a run beside a busy agent read **1.2–2.3× slower on every line**;
the next run, alone, matched the baseline on every p50 (0.94–1.05×), with only
two p99 tails over 20 %. So a REGRESSED verdict taken while anything else was
running is noise until shown otherwise. To read one:

1. **The work check decides.** WORK CHANGED (exit 2) is real whatever the load;
   the timings never are on their own. A run that says same work and only
   REGRESSED does not block anything by itself.
2. **Look at the shape.** Load makes *every* scenario slower by a similar
   factor. A real regression shows up in the scenarios that exercise the
   changed code and leaves the others near ×1.0.
3. **Tie-breaker: a control run of `main`.** Straight after the branch's run,
   with the machine in the same state, run the same `npm run bench -- --compare`
   on `main` (the main checkout stays on `main`). If `main` reads slower by
   about the same ratios, the slowdown is the machine: compare the branch with
   that control, line by line, not with the baseline. If `main` reads clean and
   the branch does not, it is the branch.
4. **Quiet confirms.** A suspected real regression is confirmed by a rerun on a
   quiet machine (no other agents, no dev servers, no builds), where a real
   regression fails every run and a noisy tail does not.

`bench/baseline.json` records the machine it was taken on; a baseline's
timings from one machine mean nothing on another.

## The scenarios

| Id | Name | Board | Ticks (warm-up + measured) |
|---|---|---|---|
| S1 | Quiet Hall | Hall, 1 hero, 5 Tokens (4 producers, 1 mill) — the floor | 2,000 + 5,000 |
| S2 | Realistic late game | S2's mat, 16 steps at 0.64 (2560 × 1638 u), Token cap lifted (the board is over the game cap of 128). Hall + 39 placed: 20 producers, 3 fed mills, 3 unfeedable smelters, 3 passives, 2 nearby buffs, 3 Forests + 3 Quarries (60 spawned trees/rocks), 2 goblin camps (6 goblins standing where they spawned). 8 heroes with flags, walking; one pinned to a smelter that runs dry (a stalled station with a hero on it). Quest Tokens from the Hall. Loot drops every cycle, auto-collect on. 106 Tokens as built, every spawner at its own cap (`BenchBoards.test.js`), about 100 once the hunters are at work. Heroes 1 and 2 are **sent at the goblin camps** (`Orders.orderAt` on the camp, the player's drop; enemies never start a fight) and hunt their goblins: each camp brings one back every 30 s, so about **240 kills a game-hour** and 0.6 goblins fighting at once (before brief 500 ended the ambushes: 240 an hour in this window, 0.69 at once). | 1,000 + 3,000 |
| S3 | Torture | The largest mat the Mat Tuner allows, 20 steps at 0.8 (3200 × 2560 u). 200 placed incl. Hall and **one board-reach aura**, 5 Forests + 5 Quarries, 4 war camps (20 goblins), 8 heroes, two of them hunting two of the war camps as S2's do (8 kills in the measured 50 s, about 580 a game-hour). Even this mat has no room for every spawner's clearing and the rest, so the last Quarry stands among the producers and finds no room (it tries once each 5 s): about 90 spawned, ~305 Tokens. | 300 + 500 |
| S4 | Push storm | 20-step mat, 60 placed + a Forest packed round with 24 trees. 50 **arrivals** at the Forest (`EffectActions.spawn`, which pushes); 50 **refused player drops** in the cluster's middle (`Placement.placeTokenAt` — every one flies back, **by design**: FP-46, a drop never pushes); 50 **landing player drops** aimed round the cluster's rim (the radius is measured: the farthest tree from the Forest; angles i × 2π/50), each landing with a nudge, then taken off again; then the mat **shrunk 20 → 6**. Each operation timed on its own (CR3-156). | — |
| S5 | Rebuild storm | S2 plus one board-reach aura: every kill and every respawn changes a neighbourhood, and each change rebuilds every Token's modifiers (0.020 whole-mat rebuilds a tick; 0.025 before the boards were rebuilt for the 128 u spacing, 0.034 before brief 500, 0.001 between brief 500 and the hunt) | 500 + 1,500 |
| S6 | Long idle | S2, 30 game-minutes with a checkpoint every 5 (`--long`: 8 game-hours, every 30) — heap after GC and the size of every runtime structure the bench can see | 1,000 + 18,000 |
| S7 | Waiting for room | 8-step mat packed with placed passives until not even a tree fits within 800 u of the two waiters: a **Forest under its cap with nowhere to spawn**, and a **Foundation building a 2×2 station with no room to stand**, a builder pinned to it. The Foundation re-runs its placement search every tick (CR3-201); the Forest searches once each 5 s interval, when its clock comes round, and misses that spawn (a spawner with no room waits a whole interval for its next try). Its own types and recipe are registered inside the scenario, so no other scenario's work changes. Added to `baseline.json` on its own (`meta.addedScenarios`). | 300 + 1,500 |
| S8 | Catch-up hour | S2 **without the shipped skill perks** (the tests' `withoutShippedPerks`, before the heroes are made: a perk that rolls makes the Bank a dice roll the fidelity gate cannot judge; see [the catch-up gates](#the-catch-up-gates-s8-s8l-s8f)), warmed up as S2 is (1,000 ticks), every hero then healed to full (the warm-up's back-to-back fights leave the two hunters at 5–9 HP of 35, where one knocked out by chance takes half the hour's kills with it), **saved and loaded** as a player's slot is, then one game-hour of the game's own catch-up (`CatchUp.run`): 1000 ms steps, the game clock, the bus quiet, toasts and sounds off, slices with yields. The virtual wall clock stands still through it, as the real one nearly does. The hour has 240 Tokens depleted, every one a goblin killed (printed: `240 Tokens depleted, 240 of them kills`; before brief 500 about 53, after it 2). | 1,000 + 3,600 steps |
| S8L | Same hour, plain 1000 ms steps | The same save and load, then 3,600 × `GameLoop.runHandlers(1000)` with the virtual clock moving, as live play's would. The reference S8 must equal. | 1,000 + 3,600 steps |
| S8F | Same hour, 100 ms ticks | The same save and load, then 36,000 ticks of 100 ms: the fidelity reference. Run once. | 1,000 + 36,000 |
| C240 | Cap 240, at the cap | S2's mix (89 placed, S2's share and order: `scenarios/cap.mjs`, `capPlaced`) on the cap mat, 20 steps at 0.68 (3200 × 2176 u), which holds about 250 of it, with the Token cap at 240: the board reaches its cap as built and stays there, the spawners held by it (cheap). Same 8 heroes and flags as S2; at the cap a killed goblin's place goes to a tree (a Forest tries every 5 s, a camp every 30 s), so the hunters wait: no kills in the measured window. | 1,000 + 3,000 |
| C256 | Cap 256, mat full first | As C240 at a stress cap of 256 (95 placed; `cap256`, the drawing bench's board), on the same mat. The mat fills before the cap does (about 250): the four Forests and Quarries it has no clearing for stand among the producers and miss every try for want of room, all run long: the cost of a spawner with no room on a big full mat. Their clocks start together, so they all try in the same tick once each 5 s interval. Below the cap a killed goblin's place stays free for its camp: about 130 kills a game-hour in the measured window. | 1,000 + 3,000 |
| FS | Fishing spots | The first board that fishes (brief 850 F1). The shipped 1920 × 1040 mat on a stored terrain map: a sea along its foot and a lake up on its left (`src/tests/fixtures/fishingWater.js`, the map the spot tests use), in a Coast Region. Only the two spot kinds registered in the scenario arrive (every shipped spot kind in `data/tokens.json` is held to never arriving by itself in this scenario, so a fishing content Sync never moves FS's work; T-712): a plain spot on sea and fresh water (one every 30 s or so, at most 6, 10 % to move on after a catch, gone after 3 minutes unworked; its catch by the water it sits on) and a rare one on the warm sea only (every 3 minutes or so, at most 1, a fixed catch). Two Fishing Huts (camps), one by the sea and one by the lake, with two heroes each holding a rod and carrying bait. Spots arrive, are fished, move on or drift off, and arrive again through the whole run; a hut's hero whose spot left takes the next in reach. `BenchFishing.test.js` checks the board still does all of that. Added under T-684 with `--accept-work-change` (no baseline before). | 3,000 + 3,000 |
| SR | Station waiting for room | A **station whose Token has nowhere to stand**. S2's mat (16 steps at 0.64, 2560 × 1638 u), Token cap lifted to 2000 (151 Tokens as built, so the station's ask never stops at the cap and always reaches the search). Placed passives fill the 160 u lattice; the only holes are the Hall's (its own and four side cells, as on S2) and a goblin camp's 3 × 3 (its eight cells free for its spawns), and no gap anywhere holds a 2×2. A 1×1 station (`bench_crate_bench`, three lattice cells right of the Hall) whose one recipe makes a **2×2 Token** (`bench_big_crate`), no inputs, so room is the only thing it waits on; one hero ordered onto it. After its first cycle (about 6 s in, inside the warm-up) the cycle holds full with the "no room" mark and the station **asks for room every tick** (`BoardRunner` → `Placement.hasRoomForProduct` → `MatPlacement.findSpotAnywhere`: the near search, then the whole mat on an 8 u grid; about 13 ms an ask measured in the test suite). A second hero is **sent at the camp** and hunts its goblins, so now and then a goblin leaves the mat and the camp lands another: ticks where the mat changes under the search, so a memo of the search must let go and search again. Its own types and recipe (the `crafting` pool, taken over) are registered inside the scenario, so no other scenario's work changes. `BenchStationRoom.test.js` checks the station holds no room from its first cycle on, is asked once a tick and each ask reaches the whole-mat search, and the mat changes under it. Recorded on its own under `cleanup1213-SR` (`meta.workChanges`). | 300 + 1,000 |
| RH | Respawns and Hall stars | **Tokens that come back and a Guild Hall holding ranked stars**, which no other board has. S1's mat (11 steps at 0.64). A Mining Camp with four **veins** in its reach (`bench_rh_vein`: 4 charges, then a **refill** rest of 20 s), two miners sent to it; a **grove** (`bench_rh_grove`, a spawner) with three **Oaks** of its own (`bench_rh_oak`: 3 charges, then a **regrow** into `bench_rh_stump`, which grows back in 20 s while its grove stands), planted 160 u from a Logging Camp and tied to the grove as its planting ties them, two foresters sent to the camp. A vein that runs out rests where it stands and its hero works the next one (`Charges` → `Respawn.restInstead`, `Flags`, `WorkCheck` `resting`); the way back is `TimedChanges`' `refill`, `regrow` and `grows` rows. The **Guild Hall's sky is the scenario's own** (`registerHallSky`, as the calibration setups do; never `data/hallStars.json`): a star paying two lines each Passive Production lap (held at rank 2 of 3: 2 Glowcap and 1 Spider Silk), a Lap Time star at its floor (rank 2 of 2: the 10-minute lap cut 80 % to 2 minutes, so it pays on the warm-up's last tick and three times measured), a Grow Time star aimed at the veins (−50 %: each rest 10 s) and a Mining XP star (rank 1 of 2), put in force as a load does (`HallRules.apply`). In the measured window about 87 rests, 54 refills, 33 Oaks fallen and 3 payouts. Its types and sky are registered inside the scenario, so no other scenario's work changes. `BenchRespawnHall.test.js` checks every vein rests and refills at least five times, each rest 10 s, every Oak falls and grows back, and the Hall pays at ticks 1,200, 2,400, 3,600 and 4,800; `BenchBoards.test.js` the board as built. **Not yet in `baseline.json`**: its first `--compare` reads `NO FINGERPRINT` and exits 2 (see below). | 1,200 + 3,600 |

Every spawner is filled to its cap before the heroes arrive (`prefillSpawners`,
through the real `SpawnerSystem.attemptSpawn`), so the warm-up warms the JIT
rather than waiting for the board to fill.

Every board sets its own mat before placing anything (`scenarios/referenceMat.mjs`), so a change
to the size the game ships changes no scenario's work. Tokens stand at least 128 u apart (edges
touching), so the shipped 1920 × 1040 mat holds about 130 even packed as a honeycomb: S1 stays on
the 11-step, 0.64 mat (1760 × 1126) the first baselines were taken on, S2 and the boards built on it
stand on S2's mat (16 steps at 0.64), the cap boards above the base cap on the cap mat (20 steps at
0.68) and S3 on the largest (20 steps at 0.8).

**S2's layout** (`scenarios/realistic.mjs`, `layoutSlots`; S3, the cap boards and the envelope boards
use it too). Placed Tokens stand on a 160 u lattice, so legally. At 128 u a Forest fits its ten trees
only with its reach free, so the spawners are placed first, each in a **clearing**: no other placed
Token within 352 u of a Forest or Quarry (alone, its ten land within 224 u; plus a Token's width),
within 256 u of an enemy camp (its spawns land one Token's width out). Spawners stand a reach in from
the mat's edge, two Forests or Quarries two reaches (480 u) apart, a camp 368 u from any other
spawner. The rest follow in list order on the "even" cells, leaving the odd ones for spawns, any
overflow on odd cells from the far end, never in a clearing. On a mat without room for every
clearing and the rest (S3, C256), the most spawners in list order that leave room for the rest get
theirs and the others stand among the producers: a full mat. `BenchBoards.test.js` checks each board
holds what this table says.

### The catch-up gates (S8, S8L, S8F)

Two checks between this run's own S8 rows, printed as "Catch-up gates", independent of the
baseline. Either failing exits **2** (WORK CHANGED), and `--accept-work-change` never lets it
through (the baseline is then left alone).

- **Identity**: S8 must end **exactly** as S8L: every fingerprint field, random draws included.
  It proves the catch-up mode itself (the quiet bus, the game clock, the silenced sounds and
  toasts, the slices, saving suspended) changes nothing about the game. Their fingerprints leave
  the wall-clock time out of ids (`fingerprint({ stableIds: true })`): a Token or loot id carries
  the real time it was made at, which differs by design; the rest of each id stays.
- **Fidelity**: what the hour produced in S8L (Bank items, hero XP, work cycles, Tokens depleted)
  must be within **±1 %** of S8F's 100 ms ticks, or within one for a count too small to judge
  in percent. 1000 ms steps can never equal 100 ms ticks exactly (fewer random draws), so this is
  a tolerance, not a fingerprint. The hour's 240 depletions are goblin kills paced by the camps'
  30 s respawns, so steps and ticks kill the same number (seeds 1–5: 240 and 240); hero XP and
  cycles are exact too, and the Bank is the closest field: +0.16, −0.03, +0.08, +0.05 and +0.05 %
  on seeds 1–5, at most 0.19 % on seeds 1–30 (T-735). When the gate fails it lists the Bank by
  item where steps and ticks differ.

**No luck in the hour (T-735).** Steps and ticks draw the same random numbers in a different order,
so whatever chance decides comes out as two independent samples, and their gap is luck, not a
step-size difference. With the shipped perks the bench heroes (Forestry 30) held Forestry's Clean
Felling, a 5 % Double Loot: about 77 of the hour's 1,533 producer cycles came in doubled, ±11,
all of it Oak Wood. That alone moved the Bank by −0.94, −0.34, −1.61, +0.13 and +1.00 % on seeds
1–5 and by 0.74 % (one standard deviation) over seeds 1–30, 5 of them outside ±1 %, while cycles,
kills, hero XP, each hero's cycles and the loot left on the floor matched on every seed and the
Double Loot hit rate was 5.0 % in both. So every scenario builds without the shipped perks (`buildScenario` in `bench/lib/harness.mjs` strips them before any board is made, so a new scenario gets it too; S8's own call stays for the test that builds it alone); the luck
left is the bench's own Yield Buff on one passive (a 5 % chance of a second Oak Wood on 120
cycles): 0.09 % over seeds 1–30, none outside. The old board read only −0.58 to +0.16 % on seeds
1–5 by the same luck: its steps and ticks happened to share more of their dice (their Double Loot
counts correlated 0.44, the rebuilt board's 0.14), and over seeds 1–20 one seed in twenty was
outside ±1 %. A perk edit in the CMS moves no scenario's work (T-750; `BenchNoPerks.test.js`).

Proven to bite (2026-10-08): a catch-up that skipped the game clock left 40 loot stacks on the
floor and 68 fewer items in the Bank than S8L (identity failed, exit 2); without the work
cycle's carried leftover, S8L made 4.59 % fewer Bank items and 4.10 % fewer cycles than S8F
(fidelity failed, exit 2). Measured: identical (all four within 0.00 %).

S8, S8L and S8F were added to `baseline.json` under T-080 (`meta.workChanges`, no fields: new
scenarios). Only S8 carries a timing.

## How it works

- `run.mjs` — the command. Runs each scenario in a **fresh Node process**
  (`worker.mjs`), a few times, takes medians, prints the table, writes JSON,
  compares (work first, then timings) and sets the exit code.
- `lib/fingerprint.mjs` — the work fingerprint (CR3-550): stable FNV-1a hashes
  of the end state, read through the same engine modules the run used.
- `worker.mjs` — one run. The engine uses Vite-only features
  (`import.meta.glob` in `DatabaseManager.js`), so plain Node cannot import it.
  The worker starts a Vite server in middleware mode (no HTTP, no watcher) and
  loads everything through Vite's SSR module loader — the same transform Vitest
  uses, in the plain Node environment. Started with `--expose-gc`.
- `lib/prelude.mjs` — the process boundary, loaded before any engine code:
  - **seeded `Math.random`** (mulberry32, reseeded per scenario — CR3-044), so
    two runs do the same work; it counts its draws for the fingerprint;
  - a **virtual wall clock**: `Date.now()` advances 100 ms per tick, as it does
    in the game, so loot absorption, effect expiry and the rate windows behave
    as they would in play (`performance.now()` is untouched — it is the timer);
  - in-memory `localStorage` (empty, so every setting is its default), and
    silent `Audio`, `Image` and `document` stand-ins.
- `lib/harness.mjs` — boots the engine as `main.jsx` → `EngineBootstrap.init()`
  → `onSlotSelected(new game)` do, minus React, the art preloader, autosave,
  `createDefaultGameData` (content Tokens) and the wall-clock `setInterval`.
  All 7 tick handlers are registered (it checks). Ticks are driven with
  `GameLoop.runHandlers(100)`, the entry point `DevTools.advanceTime` uses. The
  logger runs as in a production build (prints nothing) and its calls are
  counted.
- `lib/instrument-plugin.mjs` — **profile pass only.** ES-module exports cannot
  be patched from outside, so a Vite plugin rewrites a short named list of
  function declarations as they are loaded into the bench process (the files on
  disk are untouched): the original is renamed and a wrapper counts and times
  it. If a named function is ever renamed or duplicated in the game, the plugin
  fails loudly instead of reporting a silent zero. The profile pass also wraps
  each `GameLoop.tickHandlers` entry and `EventBus.publish` (events per tick by
  name, and the subscribers each one reached).
- `fixtures.mjs` and `scenarios/` — see below.
- `micro/` — `npm run bench:micro`: `BoardState.tokens()`, `nearby.tokensWithin`,
  the push solver via `MatPlacement.forceSpot`, Flags choosing (a re-plant, which
  releases and chooses) and `TileModifiers.rebuildAll` with and without a
  board-reach aura, each at 40, 150 and 300 Tokens; and the terrain's ground plan
  for the three dev hybrids on the shipped mat (`groundPlan.bench.js`, which also
  prints the first build of a cold module), and its screen pass at fits 0.74, 0.8
  and 1 (`groundScreen.bench.js`); and `Atlas.settle` and `worldView()` on a fresh world and one
  with six settled Regions (`atlasWorld.bench.js`).

### How fixtures are registered

A fresh game has no workable Token and a roster of 0, by design. So the bench
**never touches `data/*.json`**: `fixtures.mjs` imports the test suite's own
fixture Tokens (`src/tests/fixtures/testTokens.js` — stable instruments with
fixed numbers) and registers a handful more with `registerTokenTypes`, all in
memory, in the bench process only, prefixed `bench_`:

- `bench_hall` — an inert 2×2 with `isGuildHall` (the shipped Hall carries
  authored content that would move the bench whenever it is retuned);
- `bench_tree` / `bench_rock` — spawned logging / mining Tokens with 40 charges,
  so they run out and their spawners refill them;
- `bench_forest`, `bench_quarry`, `bench_camp`, `bench_warcamp` — spawners;
- `bench_goblin` — a level-1 melee enemy with one charge (its old `hostile` mark is read by nothing);
- `bench_mill` (fed by the producers) and `bench_smelter` (needs coal, which
  nothing makes: the stalled station);
- `bench_board_aura` — one `provides` rule with `reach: 'board'`.

Heroes are made with `generateHero`, given fixed ids (`hero_bench_0` …) and
fixed skills, and added with `HeroManager.addHero` after raising the roster
limit. Flags are planted with `Flags.plant`, as the player's drop does.

⚠ If a scenario's numbers move after a fixture edit, the fixture is the
suspect, not the engine. Keep them boring.

## What it cannot measure

- **Drawing.** No React, no DOM, no layout, paint or compositing — that is where
  the 6.06 ms frame budget is mostly spent (plan §2.A). Tier B measures it.
- **React work a tick triggers.** Events are counted, but the UI's listeners are
  not subscribed here, so "listener calls" counts engine subscribers only (a
  `board:tile_event_alert` with no engine listener still costs the UI in game: the callout layer hears it).
- **The browser's JIT and GC.** Node's V8 is close to Chromium's, not identical.
- **Wall-clock behaviour.** Ticks are fed a fixed 100 ms; the clamp and the time
  bank's overflow path in `GameLoop.tick()` are not exercised. `setTimeout`
  work does not run inside the tick loop (see below).
- **Two deliberate differences from the browser**, both in `prelude.mjs`:
  `window` is not defined, so SpriteLayer skips its 1.1 s absorb `setTimeout`
  (the tick absorbs on the virtual clock instead) and AudioSystem skips its
  autoplay-unlock listeners.
- **Hot functions called inside their own module** are counted only because the
  profile pass rewrites the declaration; a function not on the probe list is
  not counted. Push-solver *pair checks* are not counted (they are inside
  `relax`'s loop); `relax` calls and time are.
- **Heap growth that only shows after hours.** The default S6 is 30 game-minutes;
  certify with `--long`.
- **Anything the fixtures don't exercise** — shipped content with unusual
  rules (triggers, `Cannot`, statuses, promotions) is not on these boards.

## Catch-up timing (offline progress)

Two scripts in `bench/catchup/` time a long run of game time, for offline progress
(brief 40; the numbers and the plan are in `docs/active/concept_offline_progress.md`,
"Catch-up plan"). Neither is part of `npm run bench` or its `--compare` (S8 is: above).

| Command | What | Time |
|---|---|---|
| `node --expose-gc bench/catchup/time.mjs` | S2 headless for 1, 6 and 24 game-hours at 1000 ms steps: wall time, ms per step and the readable fingerprint totals at each checkpoint | ~1 min |
| `… time.mjs --step=100 --hours=1,6` | today's tick, or any step (`--out=run.json` keeps the full fingerprints) | 24 h at 100 ms: ~4 min |
| `node --expose-gc --cpu-prof --cpu-prof-dir=<dir> bench/catchup/time.mjs --hours=6` | a V8 profile of the engine (the `.0.` file; the other is the module loader's thread) | |
| `node bench/catchup/page.mjs` | the same in the **real page**: perf build, headless Chrome, S2 with the whole UI listening, 1 game-hour at 1000 ms, alternating `ui` and `muted` × 3 | ~4 min |
| `… page.mjs --hours=24 --modes=muted,ui --no-build` | a full 24 h in the page | ~2 min |
| `… page.mjs --hours=24 --modes=catchup,catchup` | **the 30 s target**: the game's own catch-up (`CatchUp.run`, slices and yields included) for 24 h, twice | ~2 min |
| `… page.mjs --hours=24 --modes=catchup --scene=cap128 --cpu=3.2` | another plain board (any `bench:draw` board, `cap<N>` included) and a CPU slowdown; the slowdown Chrome delivered before and after is printed. `--slowdown-target=4` judges it against that rate instead of the one asked (`bench:draw`, "Chrome's CPU throttle") and warns when more than 25 % off | |

- ⚠️ The headless numbers are about **twice** the page's for the same board (Vite's SSR
  loader turns every imported call into a property lookup; the shipped build is bundled).
  Judge "under 30 s" with `page.mjs`; use `time.mjs` for comparisons and fingerprints.
- `muted` in `page.mjs` is the bus gone quiet (`EventBus.setQuiet`), as a catch-up runs it:
  every listener tagged `UI_LISTENER` is skipped and the engine's own still run.
- `catchup` runs `CatchUp.run` itself: no virtual clock (the game clock does that job), the
  bus quiet, toasts and sounds off, 50 ms slices with a yield between them. Measured
  2026-10-08: 24 h in 23.9 s.
- `time.mjs` and the `ui` / `muted` modes put a virtual wall clock in place (Date.now() moves
  with game time), as the bench does.

## Calibrating the ledger's rate calculator

`npm run bench:calibrate` (`bench/calibrate.mjs`) is not a bench: it times nothing. It plays eight
small boards of **shipped** content (`bench/calibration/setups.mjs`: a vein, a vein and smelter, a
forest from its camp, drinks and potions, a Mining Camp over three veins, the Coast, a Wild Wheat
Patch) through the game's own catch-up, 3 seeds × 8 game-hours each, each in its own process, and
prints items and XP an hour, engine against the progression ledger's calculator. Exit 1 when a
number differs by more than 15 % (a known engine fault is marked, not counted), 3 when a run fails.
About a minute and a half. `--only=vein,coast --hours=4 --seeds=1,2` narrows it; `--trace` keeps a
run's board events.

A run of every setup writes `bench/calibration/stamp.json`: commit it. It holds each result and a
hash of every file the calculator imports or follows (`CALIBRATED_FILES` in
`cms/src/engine/ledger/calibration.js`); the CMS Ledger says the calibration is stale once
any of them changes. Heavy enough to move timing numbers: never beside a bench.

## Drawing and drag benches

Two commands drive the real game in the installed **Chrome, headless**, over the
DevTools protocol (`bench/browser/cdp.mjs`, no packages: Node 24's built-in
`WebSocket`). Chrome gets its own throwaway profile, the **real GPU** (the
graphics process was the S2 bottleneck in round 3, so software rendering would
measure something else), and background throttling off. Chrome, the profile and
any server the bench started are removed on every way out, Ctrl+C included (what still runs on
the profile after the browser exits is killed first, or Windows keeps the folder).

**Stopping a browser bench** (`bench:draw`, `bench:drag`, `bench:profile`, `bench:crisp`, `bench:soak`, the
`bench/catchup/page.mjs` and the `*-commits` and `stack-writes` tools; `bench/browser/benchHygiene.mjs`):

- **Ctrl+C** in its terminal is the clean way: it says it is stopping and removes everything.
- **Killing the `npm run`** (its node, or its cmd.exe) also stops it: the bench checks once a second
  that what started it is still there, then stops Chrome and its servers itself. It exits 3.
  A bench started straight with `node bench/draw.mjs` has no wrapper, so this does not apply.
- **`taskkill //PID <pid> //T //F`** on the bench's node process is the last resort: `/T` takes Chrome
  with it. It gets no chance to tidy up, so its profile stays behind until a later bench clears it.
  To find a leftover from PowerShell: `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'fg-bench-chrome|bench.(draw|drag|profile|crisp|soak)' } | Select-Object ProcessId, Name, CommandLine`.
  (A plain `tasklist` cannot tell the bench's Chrome from the owner's; never kill Chrome by name.)

Each browser bench, when it first starts Chrome, deletes `fg-bench-chrome-*` profiles more than a
day old from the temp folder and says how many; one a live Chrome still holds stays and is reported.

Both serve the game themselves on a free port (never 5173/5174): the **perf
build** by default (`vite build --mode perf` → `dist-perf/`, served by Vite's
preview), or the **dev build** (a Vite dev server with its own dependency cache,
`node_modules/.vite-bench-<checkout>-<hash>`, one per checkout because worktrees
share `node_modules` through a junction, so it never fights the owner's server or
another worktree's bench).

⚠️ **Drawing numbers are machine-specific.** `bench/draw-baseline.json` is the
owner's PC, taken on a quiet machine. A number from another machine, or from a
busy one, compares with nothing.

### `npm run bench:draw`: what drawing costs

For each scene: a fresh tab at **1600 × 1000, DPR 1**, the CPU slowdown set
(`Emulation.setCPUThrottlingRate`), the stress board loaded (`?stress=…`),
**20 s settle**, `__perf.reset()`, a **20 s window**, then `__perf.report()`.

| Scene | What |
|---|---|
| `S1` `S2` `S3` | the quiet, realistic and torture stress boards |
| `bank` | S2 with the Bank drawer open (a real click on the Item Bank button) |
| `shop` | S2 with the Shop drawer open (a real click on the Shop button) |
| `inspect` | S2 with the hero inspection sheet open (a real click on a dock hero) |
| `notify` | S2 with 20 notifications every 4 s (`NotificationSystem.info`, from a page timer) |
| `loot` | S2 with 30 loot sprites every 3 s (`SpriteLayer.addSprite`, as the QA panel's Scatter Loot does) |
| `cap128` | S2's mix filled to the base Token cap, 128 (Atlas D-9), on S2's mat (the shipped mat holds about 130 at the spacing, packed as a honeycomb): 129 on the mat with the Hall. Only with `--only` |
| `camp128` | The Starter Camp at the base cap: 128 plus its 25 uncounted endgame sites (Atlas D-1 B), drawn as S2's mix at 153, on the cap mat. Only with `--only` |
| `cap256` | S2's mix at a stress cap of 256, on the cap mat, which fills first at about 250 (C256). Only with `--only` |
| `hall` | S2 with the Guild Hall open in place of the mat (a real click on the Guild Hall bubble), its roster upgrade picked: the stress boards are still at the tutorial's recruit-hero step, so its two standing beacons show (on the roster node and the inspection's upgrade button). On every other scene they are mounted but their targets are missing. Only with `--only` |
| `atlas` | S2 with the Atlas opened and closed every 1.5 s (a click at the Atlas bubble's centre, from a page timer): each open glides the camera out to the world map (the mat leaves the page), each close glides back (the mat mounts again). A stress board has no world, so the scene first makes one the way a new game does (`Atlas.createStarterRegion`, then `World.createWorld`) in that tab only, with the seed fixed at 1 so every run draws the same map; its line says so (`made the Starter Camp and world 1 (N cells) first`). Without it the Atlas shows its "no world" page and the scene stops with `the world page shown: none`. For the Atlas's cost, `--only=S2,atlas` with `--ab` against `main`. Only with `--only` |
| `hallglide` | S2 with the Guild Hall opened and closed every 1.5 s (a click at the Guild Hall bubble's centre, from a page timer): each open and close the camera glides between the mat and the night sky, against a build that swaps. For the glide's cost line, `--only=S2,hall,hallglide` with `--ab` against `main` (`hall` shows the Hall at rest costs what it did). Only with `--only` |
| `title` | The title at rest, as a player first sees it: the game loaded with no stress board and no save open (`/?perf=1`), the title's menu over its live mat. The live mat is a page of its own in a frame (`landing.html`), on the same thread, so its work shows in the window's frames; the main page's own mat sits hidden beneath the title. The scene waits (up to 120 s) until the frame is shown (`[data-landing-frame]` faded in, which the game does once the frame's mat is drawn) and the menu is up (`[data-landing-panel]`). Its line names when the frame was shown and how long the frame took to build its scene, the boot marks, and the main page's ground builds since load (`· ground built since load: 1 plan (52 ms), 1 screen pass (14 ms)`): the hidden mat's ground, which a title that skips it brings to 0. For a change to the title, `--only=title --ab=<B's url>`; the A/B summary prints both sides' ground builds. No Tokens (the column reads —). Not for `bench:drag`, `bench:crisp` or the catch-up page bench (no board); `bench:profile -- --scene=title` and `bench:soak -- --scene=title` take it. Only with `--only` |
| `hoversweep` | `cap128` with the pointer sweeping across the mat without pressing, as a player looking over a busy board (the mat's pointer handling on every move; the Tokens, heroes and loot it crosses take their hover as for a player, and a loot pile is collected as the pointer moves off it). Real input from Node (`Input.dispatchMouseEvent`, no button), a move about every 16 ms along a fixed Lissajous path (3.1 s across, 2.3 s down) inside the part of the mat on screen, inset 15 % from its sides and 18 % from its top and bottom. A point of the path depends only on the time, so a page that answers moves slowly gets fewer moves along the same path. Each move waits for the browser to take it, so the rate is what Node's timers and the page allow (about 30 to 60 a second): the line prints the moves the window saw (`· 812 pointer moves in the window (40.6/s)`) and the results JSON keeps them (`pointerMoves`, `pointerMovesPerS`); with `--ab` the summary prints both sides' counts, and a side that took markedly fewer moves did less work. The scene first checks that most of the path lands on the mat (`… 100 % of it on the mat` in its line; under half stops it: something covers the mat) and that a move reaches the mat (`[data-mat-board]`). For a change to the pointer handling, `--only=hoversweep --ab=<B's url>`, read frame work p50/p99 and LoAF; `bench:profile -- --scene=hoversweep` shows where a move's time goes. Not for `bench:crisp` (the screen never rests) or the catch-up page bench. Only with `--only` |

**The Performance Envelope's scenes** (brief 90; `sceneFor` in `bench/browser/scenes.mjs`, the boards
in `bench/scenarios/envelope.mjs`). Named with a number, any number, so one limit can be swept while
everything else stays at the 128 board (`--only=cap96,cap128,cap160`). Only with `--only`. `bench:drag`
(`--board`), `bench:profile` and `bench:crisp` (`--scene`) take them too, one at a time.

| Scene | What |
|---|---|
| `cap<N>` | S2's mix filled to a Token cap of N, as `cap128` (`cap128` itself is the same board): on S2's mat up to 128, on the cap mat above. In game: `?stress=cap160` |
| `heroes<N>` | `cap128` with N heroes instead of 8 (planted as S2's: one pinned to a smelter, two sent at the goblin camps, the rest on producers). The roster's top is 8 (`ROSTER_MAX`); more is headroom |
| `enemies<N>` | `cap128` with producers (then Forests and Quarries) swapped for war camps until N goblins have room; the board still ends at the cap, so the round-robin fill can stop short of N: read the sampled count. The goblins stand where they spawn and no hero is sent at the new camps, so they do not fight |
| `fights<N>` | `cap128` with camps of four tough brutes that never run out (`env_brute`, a slow swinger, registered in the scenario only) and N heroes (at least 8) **sent at those camps**, four to a camp, as the player's drop sends them: N fights going on at once, up to **80** (`MAX_FIGHTS`: every spawned place under the cap a brute; more is refused before Chrome starts). Producers become the brute camps; only when the brutes would not all land before the cap fills (from fights37 up) do Forests and Quarries, then goblin camps, give way first, and the spawners left fill the board to the cap as on `cap128`. Measured 20–40 s after the build (`--settle=20 --window=10`, 1×): fights 8, 40 and 80, every sample. The first hero is knocked out about 70 s after the build, so on a long window read the sampled count |
| `floor<N>` | `cap128` with N loot piles resting on the floor: auto-collect off, the game's pile cap (`gameplay.maxItemStacks`, 40 shipped) set to N and the floor filled to it; the board's own drops then keep it at N, the oldest pile flying to the Bank |
| `floorstill<N>` | `floor<N>` with the piles' hover animation (`gi-sprite-hover`, a stepped transform on each pile's picture) stopped by a page style: what the hover costs |
| `notify<N>` | `cap128` with N notifications a minute on top of the board's own, from a page timer: every tenth a banner (`Banners.push`; the oldest on screen dismissed when three show, as a player clicking), the rest item flows into the Bank (`InventoryManager.addItem`, over 24 items in turn), which the item stubs show. `notify<N>i<K>`: over K items, so the column holds about K rows |

Each envelope scene samples the page every 500 ms (Tokens, enemies, fights going on, heroes, loot
piles, stub rows, banners on screen) and counts the item flows and banners of the window; the line
printed after each window shows the means (and the range when it moved), and the results JSON keeps
them as `envelope` per window.

The cap boards (`bench/scenarios/cap.mjs`) keep S2's share of placed Tokens (39 of the 105
that count) and its order, set the Token cap to the number, and let the spawners fill the mat
until the cap stops them; a used-up tree or a killed goblin frees a place and a spawner takes it,
as for a player at the cap (every spawner then shows its "Token cap full" mark). In game:
`?stress=cap128` (also `camp128`, `cap256`).

Columns: **fps** (frames ÷ window), **frame interval** p50/p95/p99 and
**p99.9/max** (the 1-in-1,000 frame and the worst), **frame work** p50/p95/p99
(rAF start to the first task after the frame: the main thread's cost of a frame),
**≤6.06 %** (frames whose work fits a 165 Hz frame), **≤16.7 %** (frames whose
work fits a 60 Hz frame: the line brief 60's "smooth" uses at 4×), **LoAF**
(long animation frames: count / worst ms), **engine tick** p50/p99, **Mat own/s**
(MatBoard's own renders), **mat sub/s** and **dock/s** (React commits in the mat
and dock subtrees), **Tokens** on the mat, **DOM** nodes and JS **heap**.

| Command | What it does | Time |
|---|---|---|
| `npm run bench:draw` | perf build, CPU 1× and 4× (asks Chrome for 3.2×, judged against 4×), all 8 scenes | ~12 min |
| `npm run bench:draw -- --quick` | S2 only, 6 s settle, 8 s window (agent checks; not comparable with full runs) | ~1 min |
| `npm run bench:draw -- --dev` | also the dev build (doubles the time) | |
| `npm run bench:draw -- --only=S2,bank` | some scenes | |
| `npm run bench:draw -- --cpu=1` | CPU slowdown **targets** to run (default `1,4`); a target above 1 asks Chrome for 0.8× of it (4× asks 3.2×) and judges the delivered slowdown against the target | |
| `npm run bench:draw -- --ask=4` | ask Chrome for exactly this rate at every target above 1, instead of 0.8× the target (for a PC whose throttle delivers what it is asked); the baseline records the rate asked and `--compare` refuses a baseline asked differently | |
| `npm run bench:draw -- --switches` | the **cost table** (below); perf, 1× unless `--cpu` is given | ~12 min |
| `npm run bench:draw -- --switches --cpu=4 --only=cap128` | the cost table on another board | ~15 min |
| `npm run bench:draw -- --only=heroes16 --switch-only=heroAnim,walkDraw` | the cost table with only some switches (implies `--switches`) | |
| `npm run bench:draw -- --only=S2,cap128,camp128,cap256` | the cap boards beside S2 | |
| `npm run bench:draw -- --repeats=3` | windows per scene; the median is reported with its min–max spread | |
| `npm run bench:draw -- --compare` | compare with `bench/draw-baseline.json` (2 windows per scene unless `--repeats`) | about twice the default |
| `npm run bench:draw -- --save-baseline` | write the medians as `bench/draw-baseline.json` (3 windows per scene unless `--repeats`) | about three times the default |
| `npm run bench:draw -- --ab=http://localhost:5391` | interleaved A/B per scene: A (this checkout's build) and B (a server someone else started), in the order A, B, B, A, after one unmeasured window of each | |
| `npm run bench:draw -- --ab-control --only=hoversweep --cpu=4` | the same A/B with B = this checkout's own build on a second server: what the A/B reads when nothing differs (it should read about 0) | |
| `npm run bench:draw -- --no-build` | reuse `dist-perf/` as it is | saves ~20 s |
| `--settle=20 --window=20` | seconds | |
| `npm run bench:draw -- --cpu=3.2 --slowdown-target=4` | the old spelling of the default, still working (`--cpu` is then the rate asked, the condition is named by it; not with `--ask`): ask Chrome for one slowdown, judge the delivered one against another: a window is kept when Chrome delivered within 25 % of the target. On the owner's PC on 2026-10-21, 4× asked delivered 4.1–5.2× and 3.2× asked 3.0–4.9×, so the Envelope asked 3.2× and kept windows delivered at 3–5× | |

**Boot marks.** `src/main.jsx` marks its steps with `performance.mark('fg:boot:<step>')`: `pageReady`
(DOMContentLoaded), `settings`, `engineInit`, `artReady` (art, the sprite-fx manifest and the saves
are in), `reactMounted` (`render` called) and `splashGone` (the splash removed, 350 ms after its
fade starts), in milliseconds since the navigation started. The Perf HUD's report carries them as
`boot` (and `__perf.bootMarks()`), and every `bench:draw` window prints them in its line
(`· boot ms: pageReady 41, settings 44, engineInit 310, …`) and keeps them in the results JSON
(`runs[…].boot`). Each window opens a fresh page, so a run's first window is the cold boot and the
later ones are warm (the HTTP cache and Chrome's code cache are filled).

**Ground builds.** The mat's ground is built in two stages, the plan and the screen pass
(`TerrainCanvas.jsx`), each timed by `groundBuilds.js` as a `performance.measure`
(`fg-perf:ground-plan`, `fg-perf:ground-screen`) in the dev and perf builds. After each window the
bench reads them (`GROUND_PROBE`, `bench/browser/scenes.mjs`): how many of each in the window and
their time (and the worst plan), and how many since the page loaded. A mat at rest builds none in
the window, so the line says nothing; a window that saw builds says so
(`· ground built in the window: 6 plans (312 ms, worst 61), 6 screen passes (95 ms)`). With `--ab`
the summary adds a line per scene that built any (`Per scene (medians): … A 6 plans in the
window (…) · B 0 plans …`). The results JSON keeps them per window (`groundPlans`, `groundPlanMs`,
`groundPlanMaxMs`, `groundScreens`, `groundScreenMs`, `groundPlansLoad`, `groundPlanLoadMs`, …) and
their medians; `--compare` never judges them and the baseline does not record them. ⚠️ A build from
before the ground builds were timed reads as none, and a frame's page (the title's live mat) keeps
its own timeline, which this does not read.

**The return to the mat** (the Guild Hall's and the Atlas's glide back, when the mat mounts again)
is measured by `hallglide` and `atlas`: each toggles every 1.5 s, so the mat comes back about every
3 s, six or seven times in a 20 s window. The number to read is the ground plans built in the
window (about one per return while the mat rebuilds its ground on every return; none once it keeps
it; read in the code, not yet seen in a run)
and their worst time, beside the LoAF max and frame work p99/max of the table:
`npm run bench:draw -- --only=hallglide,atlas --ab=<B's url>`.

Results go to `bench/results/draw/` (git-ignored) as JSON, tagged with the
commit, which of `src/` `data/` `bench/` `public/` had uncommitted changes, the
machine, CPU, Chrome version and the GPU / ANGLE backend Chrome reports.

| Exit | Means |
|---|---|
| 0 | fine (and, with `--compare`, no regression) |
| 1 | **REGRESSED**: a number is worse than the baseline beyond the tolerance |
| 3 | the bench failed: a scene drew nothing or was hidden, a page reloaded mid-run, a click opened nothing, there is no baseline, or the baseline used another settle or window |

**The cost table** (`--switches`): S2 (or the one board `--only` names) with everything drawn, then once with each
of the 25 drawing switches off (`?off=<name>`, `src/ui/dev/perf/drawSwitches.js`; the six `ambient…`
ones are the mat's ambient life, an effect each).
All-on is measured at the start, the middle and the end; its spread is the
**noise**, and a system's cost is all-on minus switch-off. A cost inside the
noise is printed but marked "above noise: no".

⚠️ **Chrome's CPU throttle does not always deliver what it is asked.** On the owner's PC, asked
for 4×, it delivered anywhere from 3.4× to 12.8× (2026-10-09), sometimes changing inside one
window: such a window runs three to eight times slower (or faster) than its twins, the engine tick
too (4–5 ticks a second instead of 10), while MatBoard's own renders stay normal. So each throttled
window times a fixed piece of JavaScript at 1× and at the throttle, before and after the window,
and prints the slowdown Chrome delivered (`slowdown 4.24× → 4.61×`); a window more than 25 % off
the slowdown asked is rejected and measured again, twice at most (then it counts as failed, exit
3). The delivered slowdowns are kept in the results JSON (`slowdown`) for every window.

On 2026-11-14 the owner's PC delivered 4.4× to 5.6× when asked for 4×, so the 25 % rule rejected
most slowed windows and `--save-baseline` refused. Since then the slowed condition keeps its name
(`perf@4x`, the target) but **asks Chrome for 3.2× (0.8 × the target) and judges the delivered
slowdown against 4×**. `--ask=N` asks exactly N instead. The rate asked is recorded in the
baseline (`settings.asked`) and the results; `--compare` refuses a baseline asked at another rate
(a baseline from before this recorded nothing counts as asked 4×).

**A/B** (`--ab=<url>`): for comparing two branches. The director starts the
second branch's server (its own worktree, port and Vite `cacheDir`); this
checkout's build is A. Only the A/B difference within one run means anything.

Both sides are served alike: B by `npm run build:perf` then `npm run preview:perf -- --port N` in
its worktree, A by the same `vite preview` command, from a process of its own
(`startPerfServerProcess` in `bench/browser/servers.mjs`; a run without `--ab` serves inside the
bench process as before). Before a scene's first measured window, each side gets **one unmeasured
window** (`AB_WARMUP` in `bench/draw.mjs`: 2 s settle, 3 s window, at the run's first CPU rate),
A then B.

Why (T-1024): the `hoversweep` A/B read A about 10 % slower with the same code on both sides.
Read from the code (not yet measured): A, B, B, A gives only A the run's **first window**, the
browser's first page and, after a fresh build, the first read of thousands of new files; with two
windows a side the median is their mean, so half of that window's extra cost landed on A. And A was
served **inside the bench process**, on one event loop with the devtools connection and the
pointer the sweep drives, while B had a process of its own.

**The control** (`--ab-control`): B is this checkout's build again, on a second server started the
same way; nothing differs but the port and the order. Its `B vs A` columns are the A/B's own bias
and noise: within a few per cent is a fair A/B. `--no-ab-warmup` drops the unmeasured windows, to
see what they change; it is for that check only. `--ab-control` takes no `--ab`, no dev build and
no `--save-baseline`.

#### Noise and the tolerance

Measured on the owner's PC (i7-8700, RTX 3060, Chrome 154) on 2026-10-07 with
the machine **under load** (other agents running; about 12 % CPU with the bench
idle), S2, perf build:

| | windows | fps | frame work p50 | frame work p99 | ≤6.06 % |
|---|---|---|---|---|---|
| CPU 1×, 10 s settle | 5 | 162.3–163.6 | 2.00–2.11 ms | 8.0–8.7 ms | 96.8–98.0 |
| CPU 1×, 25 s settle | 3 | 164.0–164.0 | 1.81–1.91 ms | | |
| CPU 4×, 10 s settle | 5 | 52.8–62.4 | 17.1–20.6 ms | 71.4–77.3 ms | 0.1–0.6 |
| CPU 4×, 20 s settle | 5 | 67.7–82.2 | 13.4–16.2 ms | | |

What that showed, and what was done about it:

- **The board is still settling for its first ~20 s** (heroes walking to their
  jobs): a 10 s settle read ~10 % more frame work than a 25 s one, and at 4× the
  fps jumped by a third. The settle is therefore **20 s**, and `--compare`
  refuses a baseline taken with another settle or window.
- **At 1× fps is pinned at ~164** (headless Chrome draws at about 164 Hz, the
  6.10 ms interval), so fps only moves once frames get expensive. **Frame work**
  is the sensitive number there.
- **At 4× the spread is several times wider.** Chrome's CPU throttle stretches
  everything the renderer does, including time lost to other programs, so other
  load is magnified. Hence a separate, wider tolerance.

`--compare` fails a number only when it is worse by more than **both** a ratio
and a floor (`TOLERANCE` in `bench/browser/drawLib.mjs`):

| | fps | frame work p50 | frame work p99 | ≤6.06 % |
|---|---|---|---|---|
| CPU 1× | −5 % and −3 fps | +20 % and +0.3 ms | +30 % and +2 ms | −5 % and −4 points |
| CPU slowed | −25 % and −5 fps | +35 % and +2 ms | +50 % and +10 ms | −25 % and −5 points |

The 1× set is about three times the measured spread; the 4× set about one and a
half times the spread measured under load, which should be tighter on a quiet
machine: re-check it when the baseline is taken. As with the engine bench, when
a compare fails, run it again before believing it.

#### What it cannot measure

- **React commits in the perf build.** React's production build never calls a
  `<Profiler>`'s `onRender`, so `mat sub/s` and `dock/s` are blank (`—`) for the
  perf build. `Mat own/s` works in both. Use `--dev` for commit counts.
- **The real window.** Headless Chrome is not the desktop app's WebView2, and
  its frame clock is not the owner's 165 Hz screen. The numbers are for
  comparing with each other, not for "is it smooth on my screen".
- **The GPU's own time.** The Perf HUD measures the main thread. Round 3's
  "GPU busy" came from a trace (`docs/archive/certification_checklist.md`,
  "real frame numbers without the owner", step 8); this bench does not trace.
- The Perf HUD is on screen during every run (it is the harness), the same in
  every run.

### `npm run bench:profile`: where a frame's time goes

`bench:draw` says how much a frame costs; this says what in it. One scene, settled as
`bench:draw` settles it (same Chrome, window, throttle and scenes), then two windows one after
the other, so neither tool's overhead lands in the other's numbers:

1. a **Chrome trace** (the Performance panel's categories, no JavaScript sampler): main-thread
   time by kind (script, style, layout, paint, GC, other); style passes per second and the
   elements each touched; the busiest threads (the GPU process included); the script entry points
   (timers, animation frames, events, React's scheduler) with their total time, mapped to
   `src/` file and line; style and layout forced inside script, by who forced them; and the
   **longest main-thread tasks**, each broken down the same way (spikes, not the average, decide
   the 1-in-1,000 frame);
2. a **V8 CPU profile**: JavaScript self time by function and by file.

Then the page's **composited layers**, with the reason each exists (`Overlap` means it is only a
layer because it is drawn over another one) and the element that owns it. The page is the perf
build **unminified with source maps**, in its own `dist-perf-prof/` (git-ignored), so names and
lines are the game's own; `bench:draw`'s `dist-perf/` is never replaced. Tracing slows the page
(the 128 board read 45 fps traced against 72 untraced): read shares and counts from it, frame
times from `bench:draw`.

| Command | What it does | Time |
|---|---|---|
| `npm run bench:profile -- --scene=cap128 --cpu=4` | build, settle 20 s, trace 6 s, CPU profile 8 s, layers | ~2 min |
| `npm run bench:profile -- --scene=S2 --off=bubbles` | with a drawing switch off | |
| `npm run bench:profile -- --scene=heroes16` | any `bench:draw` scene, the envelope's included; an envelope scene's counts over both windows are printed and kept as `envelope` in the summary | |
| `npm run bench:profile -- --cpu=3.2 --slowdown-target=4` | ask Chrome for one slowdown, judge the delivered one against another (`bench:draw`, "Chrome's CPU throttle"); it warns when more than 25 % off, and the profile is still written | |
| `npm run bench:profile -- --scene=cap128 --invalidations` | also which elements each style pass touched, and why (heavy) | |
| `--trace=15 --sample=10 --top=40 --settle=20 --no-build` | seconds, rows, reuse `dist-perf-prof/` | |

Raw files for DevTools (`.trace.json`, `.cpuprofile`) and a `.summary.json` go to
`bench/results/profile/`.

### `npm run bench:crisp`: do still Tokens stay crisp while something animates?

(It runs at 1× with no throttle and compares pixels rather than timing, so it takes no
`--slowdown-target`.)

T-145: Tokens on the mat twitched and went soft for a moment, again and again. The mat is scaled
to fit the window, so its sprites stand at fractional screen positions. Painted into the mat's own
layer they land crisp; but an animation Chrome runs on the compositor gets a layer of its own,
every sprite drawn after it must then be a layer too (`Overlap`), and Chrome draws them resampled:
soft, and a pixel off, until the animation ends. Two guards keep the resting Tokens in one piece:
- every animation that plays among the resting Tokens carries `will-change: contents`, so it runs
  on the main thread: the landing hop and the level-up float and roll (one rule in
  `src/tailwind.css`), a resting Token's art (its filter flash and hop) and an
  enemy's boxes (`MatToken.jsx`), the spawn pop while it plays (`spawnMotion.js`), a -1 on a
  Token no hero works (`TokenBadges.jsx`), a flag's fade (`FlagLayer.jsx`: flags sort in among the
  Tokens), and a hero's box (`MatHero.jsx`: the walk, stepped a screen pixel a jump as an enemy's
  by `walkerGlide.js`, and the limp filter fade) and speech stack (`HeroBubbleLayer.jsx`). What is
  drawn in front of every resting Token stays on the compositor: a worked Token's -1 and hit loop,
  floor loot.
  ⚠️ Not the whole mat: that repainted it on every frame of every animation and cost a third more
  frame work at 1×;
- a Token's name label is `invisible` while it is not showing (`TokenBadges.jsx`), so its drop
  shadow (a filter Chrome draws on a layer of its own) is not painted on every Token at rest.

This checks it in Chrome. A stress board is built, settled and **frozen** (the game loop stopped,
running animations left to finish). Screenshots for 2 s pick the **still** Tokens (drawn the same
in every one). Then each case starts one of the game's own animations where the game plays it,
by the game's own event or classes where it can: on the back-most Token, which every other Token is
drawn after (a -1 from a real charges event, the landing hop, the art's filter flash, the spawn pop,
a Token turning into another, its hover float: the art stepped through the loot bob's heights as
`lootBob` writes them, in place of the gear pulse the hover moment removed), an enemy walking, the back-most flag fading (its own
transition, to the 30 % of a drag) and the back-most hero going limp (its art's filter fade), and in
front of the resting Tokens (a -1 on a worked Token, a hero walking with the stepped glide the game
gives it, real loot thrown on the floor);
screenshots, and stops it. Two checks: how many still Tokens **changed** a pixel of their art (where their picture
is opaque: the mat shows through the rest), and how many of the still Tokens
nothing else covers are **drawn exactly** to their art (98 % of the opaque pixels in the middle of
the art where nearest-neighbour sampling of the picture puts them). A case fails when it changes
more than 5 % of the still Tokens or leaves one that was exact at rest no longer exact (a Token its
own movement passes over aside: a walking hero may come to stand over one); the rest fails when any
is not exact. The flag, limp and hero cases, which the game plays on the main thread, also fail when they
add a composited layer (`LAYERED`): at a fit of 1 a layer more moves no pixel, at any other fit it
does. **The walking hero itself** is judged too (`HERO`): the back-most hero drawn crisp at rest is
given a still portrait (one picture to judge it by, whatever its frame), and in the hero case at
least 98 % of its core pixels (the middle band of the figure, clear of its feet's work plate and
two pixels in from its edges) must show one of its picture's own colours: drawn pixel for texel they
all do, at any phase; resampled on the compositor, colours between texels blend into new ones
(2026-11-08, X1's tip: 33 to 69 % at fits 0.55 to 0.83). Not a timing tool: one run is ~1 min and
compares pixels only within itself.

**Floor loot itself** (T-393: items pinched during their bob, their shadow drifted): an item with a
hard shadow is thrown on a spot nothing drawn over loot reaches (work plates, fights, bubbles, other
loot), on bare ground where there is any, and screenshotted for 2.6 s, a whole bob (`bob`); then
another with reduced motion emulated (`hold`). Each shot finds the art at the whole-pixel corner
where most of its pixels show their texel (with whole screen pixels a texel, any sub-pixel phase is
one of these corners), and the shadow at the corner where most of its uncovered pixels are black.
It passes when the art keeps **one shape** (the same pixels off its picture in every shot, give or
take a stray pixel or two), the
shadow stays in **one place**, 2 art pixels right of the art, and the
art stands 1, 2, 3 and 4 **whole art pixels** above where it rests (`hold`: 3 in every shot); the
height is read against the shadow, which stands on the ground 2 art pixels down-right of where the
art rests. How exactly the art matches its picture is printed but not judged: Chrome draws a sprite
whose box lands on a fractional pixel a row or column off at some resting places, at every height
alike (a box's outer row is left out: Chrome blends it with what is behind). There the art is found a
pixel off, its gap to the shadow reads a pixel out and the few pixels off come and go between shots,
so the item is thrown again elsewhere, up to four times, until one rests with not a pixel off its
picture (the line says how many throws it took). `--keep` saves one clip
of each way the item was drawn (`bob-<n>_art<x>_<y>_shadow<x>_<y>.png`, in clip pixels).

**Every art pixel, at rest** (T-393's second half: uneven rows and slipping outlines). Before
anything else, each Token's picture is swapped in place for a 64 × 64 test picture in which every
pixel says where it is (red and green) and which Token it belongs to (blue), and the rest of the
mat is hidden meanwhile (`visibility`, so nothing moves and no badge or hero lies over the art). A
screen pixel counts only where it and its four neighbours are all that Token's picture, so what the
page draws over the mat (the top bar, the hero bar's names) never reads as art.
The screenshot is read along every screen row and column of each sprite: a run of one art pixel
bounded by its own neighbours must be exactly the sprite's whole step (its width / 64), so a thin,
thick or dropped row or column fails (`ART`). This is what caught the mat scaled by
`transform: scale(fit)`, which Chrome rounded to whole mat units before the scale (2026-11-08,
1920 × 1017: 22 of 106 Tokens uneven); the mat is now zoomed, and every Token passes.
`--neuter=zoom` swaps the transform back in the page and shows the fault; `--art-only` runs this
check alone (about a minute with `--dev`). A Token drawn resampled, or under a shadow from outside
the mat, reads "blended": said, not judged (the other checks judge softness).

The mat's fit follows the window: `--window=WxH`. On S2 (2026-11-08): 1200x770 is fit 0.55
(art 1×), 1600x1000 0.76, 1920x1080 0.83, 2060x1266 1.00 (art 2×); the maximised windows of the
common screens: 1366x705 is 0.50, 1920x1017 0.77, 2560x1377 1.09.

| Command | What it does | Exit |
|---|---|---|
| `npm run bench:crisp` | perf build, S2, every case | 0 all crisp, 1 an art row is thin or thick, a case changed them, the rest is soft or the loot does not float as it should, 3 failed |
| `--window=1920x1080` | another window, so another fit (above) | |
| `npm run bench:crisp -- --neuter` | both guards switched off in the page (every `will-change` on the mat back to auto, labels painted): shows the fault (2026-10-14, perf build, S2: the cases among the resting Tokens changed 62 of 69 still Tokens, 0 of 15 exact even at rest; with the guards on 0–2 of 67 and 14 of 14) | 1 |
| `--art-only` | only the art-pixel check (exit 1 on any thin or thick art row) | 0 or 1 |
| `--neuter=zoom` | the mat scaled by a transform again, in the page: shows the uneven art rows (`ART`) | 1 |
| `--neuter=anims`, `--neuter=labels` | one guard off (anims: the cases among the resting Tokens change 13 of 68; labels: 2 of 14 soft at rest, 26 layers at rest against 9) | 1 |
| `--dev --no-build --scene=cap128 --keep=<dir> --settle=10 --verbose` | the dev build; reuse `dist-perf/`; another board; keep the screenshots; each Token's exact share, and per case the Tokens it changed or left no longer exact | |
| `--scene=heroes12`, `--scene=floor60` | a plain board (`S1`, `S2`, `S3`, `cap128`, `camp128`, `cap256`) or an envelope scene, whose page timers stop when the board is frozen. Not the scenes that open a drawer or a sheet | |
| `--window=1536x864 --dpr=1.25` | a 1920 × 1080 screen at Windows' 125 %: the window in CSS px, every judgement in device pixels. At a dpr other than 1 only the art pixels and the moving cases run (the still-Token and floor-loot checks read CSS pixels) | 1 at 125 % today |
| `--moving-only`, `--no-moving`, `--moving=walk,drag` | only the moving cases, none of them, or some | |
| `--off=ambientBirds,ambientClouds` | drawing switches off on the stress board (`?off=`), to tell a case's change from the mat's own life passing over a Token | |

**The moving cases** (brief 1080, `browser/movingCases.mjs`, after the board's own): pictures judged
texel by texel while they move, on a **new guild made by real clicks** (the shipped mat at the
window's own fit), in a tab of their own. Each picture judged is swapped in place for a coded
picture of its own size (`browser/pixelKit.mjs`: every texel's red and green say where it is in its
64 × 64 cell, its blue which picture; a canvas is coded through `getImageData`/`putImageData` only,
since drawing it into another canvas moved it to the graphics card and put what is drawn after it on
layers of its own). Along every row and column a texel bounded by its two neighbours must be the
picture's whole step in device pixels (`uneven` when not: a size that is not whole can be nothing
else), and a colour no texel has is a blend (`blended`: a fault where the picture was exact at rest,
since a translucent layer over a picture reads as a blend too). Cases, each a count of faults:
`rest` (every picture on the mat, uneven only), `heroes` (every hero where it stands, nothing moved),
`spots` (the hero set down through the engine on 256 places: 16 phases a sixteenth of a device px
apart on each axis, the half included, from four places, with an animation sheet and with a still
portrait; the hero cases give the new guild's first hero an animation sheet, since a sheet's frame is
moved inside the box by a transform of its own and a box on a half device px drew its rows 1 and 3 px
tall, 2026-12-03), `walk` (the hero walking to far bare ground it was dropped on, 4 s), `drag` (a Token carried a device pixel a
step: its ghost; how often the ghost jumps more than 2 px is said, not judged), `wiggle` (the first
hero ordered onto a Redberry Bush and the game run until its hit loop plays, the farming sway on
the finest art that wiggles; the bush shot as fast as shots come for 4 s with the hero swinging and
the chips flying, a shot a fault when the bush is not drawn pixel for texel; the poses caught are
said. In the app, a Token a hero already works. Brief 1210 Q5, 2026-12-10: 0 at 1920 × 1017, every
pose, 32 sub-pixel places and 14 window sizes, and at 125 %, `docs/active/research/wiggle_moire/`), `sky` (the Hall's
drifting stars, 8 shots, by the share of pixels in the star tile's own colours), `pan-hall`,
`pan-atlas`, `pan-codex` (each view dragged a device pixel a step, 16 steps) and `glide-hall`,
`glide-codex` (the sky gliding onto a picked star, the chart gliding back to its start after a drag
away; every animation started in the view, transition or script, plays at a tenth of its rate so the
shots land in it).

**Inside the desktop app**: `node bench/crispApp.mjs --port=9333` attaches to a test build started
with `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9333` and runs, on the game in
play, the cases that change nothing in the game (`rest`, `heroes`, `spots` by moving the hero's box
only, the sky, the pans and glides) plus `shift` (the Atlas and the chart dragged a pixel at a time
must be the same picture moved, with the real looks); it prints the window's size and device pixel
ratio first. The steps are at the top of the file. Before figures (2026-12-03, Chrome 158, `docs/active/design_pixel_perfect.md`):
at 1920 × 1080, 100 %: `sky` 8 of 8, `glide-hall` 22 of 346, `glide-codex` 51 of 121, every other
case 0; at 1536 × 864, 125 %: every case faults (`rest` 23 of 25, `pan-atlas` 1,308 of 1,376 …).
Measured the same day: the stress board's `CHANGED` verdicts at the default window are the mat's
own life passing over a still Token (with `--off=` the six `ambient…` switches, every case changed 0),
and its `ART` faults are boxes 1/64 px short with their left edge on a half pixel.

### `npm run bench:soak`: does the page grow over hours? (Memory soak)

An idle game runs for hours beside other programs. The engine bench's S6 shows the engine's heap
alone stays steady; this soaks the **whole page** (React, the DOM, listeners, the canvases) on the
perf build in headless Chrome, served and loaded as `bench:draw` does, and checks that a hidden page
stops drawing, keeps playing and does not pile anything up.

1. One board (`cap128` by default, `--scene=` any `bench:draw` scene), settled 60 s.
2. A **sample** every `--every` seconds (60): the game's own counts through `window.__perf` (Tokens,
   heroes, loot piles, toasts, stubs, banners, EventBus subscribers by event, elements in the
   document, and the Perf HUD's frames, frame work and engine ticks since the last sample, whose
   window it then resets); then **two forced full garbage collections**
   (`HeapProfiler.collectGarbage`; the second lets the first one's swept DOM objects go); then
   Chrome's counters (`Performance.getMetrics`: JS heap used and total, DOM nodes live and detached,
   JS event listeners, documents, frames, layout objects, style passes, layouts, script and task
   time) and the private memory of the page's renderer and of the GPU process (Windows,
   `Get-Process`). The page's renderer is the one that has used the most CPU time by the end of the
   settle: Chrome keeps idle spare renderers, and the page can load into one that was there
   before it, so "the process that appeared with the page" picked a spare that then exited. Each
   row is printed as it is taken, and the results JSON is rewritten after every sample, so a soak
   cut short keeps its data.
3. A **hidden phase** in the middle, `--hidden` minutes (5), snapped to the sample grid, with a
   sample at each switch: the browser window is **minimised** (`Browser.setWindowBounds`). In
   headless Chrome that makes `document.visibilityState` hidden and fires `visibilitychange`, so
   `src/ui/drawingPause.js` pauses the mat's clocks; animation frames stop; timers keep their rate
   (the benches' Chrome runs without background timer throttling). Checked in Chrome 156: hidden
   within 0.3 s, animation frames 0 a second, a 100 ms timer still 10 a second, visible again on
   `normal`. Not used: a second tab hides the first only when made with `newWindow: false`, and
   `Page.setWebLifecycleState` freezes the page's timers (the game would stop).
4. A **least-squares line** per metric over the visible samples after the warm-up (`--warmup`: a
   tenth of the run, at most 5 minutes; the warm-up rows read `warm-up`). The hidden phase's samples
   are left out of that fit, but a step it leaves behind lands in it.

**Verdicts** (`CONFIG` at the top of `bench/browser/soakLib.mjs`, where the reasons are written out).
The page on `cap128` after GC: JS heap 16–17 MB, ~2,000 DOM nodes, ~850 listeners, ~520 EventBus
subscribers, 11 documents and 11 frames (the page and its 10 SVG pictures: each SVG drawn as a
picture is a document and a frame of its own, read from a heap snapshot). The rule of thumb: a growth
that would reach about five times the page in an 8-hour session fails.

| Metric | Fails when | Warns when |
|---|---|---|
| JS heap used | slope over 200 KB/min (about 94 MB in 8 h) | over 50 KB/min |
| DOM nodes (live and detached) | slope over 20/min, or up 200 and never falling back more than 20 | over 5/min |
| JS event listeners | slope over 10/min, or up 30 and never falling back more than 5 | over 2.5/min |
| EventBus subscribers | slope over 2/min, or up 10 and never falling back more than 2 | over 0.5/min |
| Documents, frames | slope over 0.5/min, or up 3 and never falling back (a picture shown for the first time adds one for good) | |
| heap total, elements, layout objects, Tokens, renderer and GPU memory | never: printed and fitted only | |

A slope is judged only from **5 samples over 10 minutes** of fit; a shorter run prints its slopes
as `short`. A count going up and down is a live board churning; one that only ratchets up is
something mounted and never let go.

**The hidden phase** passes when the document read hidden at every hidden sample, the drawing
clocks read paused (`window.__perf.drawingPaused`, a getter of the perf harness), fewer than one
frame a second was drawn, the page's own task time fell to 75 % of the visible phase's or less, the
engine kept 80 % of its tick rate, and afterwards the page was visible with its clocks running.
It also prints, for heap, nodes, listeners, subscribers and elements, the value before hiding, the
highest while hidden and the value after showing, and judges each judged metric's **own hidden
slope** by the same limits (from 3 samples over 2 minutes): a game left in a background tab for
hours must not pile up what it lets go of on return. Page task time is Chrome's `TaskDuration` less
`DevToolsCommandDuration` (the bench's own GCs, probes and snapshots).

**`--snapshot`**: a heap snapshot (`HeapProfiler.takeHeapSnapshot`) at the first fitted sample
(`start`), at the last hidden sample (`hidden`, taken while the window is still minimised, before
the pile-up of the one-shot effects is released; only with a hidden phase) and at the last sample
(`end`), saved as `bench/results/soak-<time>-start.heapsnapshot`, `-hidden` and `-end` (git-ignored; open
them in DevTools → Memory), and the 15 classes whose retained size grew most from `start` to `end`
and from `start` to `hidden`, with
their counts (`bench/browser/heapSnapshot.mjs`: the dominator tree from the root through every edge
but weak ones, a class's objects counted once when one dominates another, as DevTools does; DOM
elements grouped by tag, `Detached <img>`). About 45 MB and 2–3 s each on `cap128`; the time is
DevTools time, left out of the page's task time. ⚠️ Taking a snapshot leaves the renderer's private
memory higher for the rest of the run (+30 MB after the first, measured): read renderer memory from
a run without `--snapshot`. The run prints a header line saying at which minutes the snapshots are
taken.

**`--readable`**: builds the perf build unminified with source maps into `dist-perf-prof/` (what
`bench:profile` builds, never replacing `dist-perf/`) and soaks that, so a snapshot names the game's
own functions and closures instead of one-letter names. ⚠️ Its numbers are not the minified build's:
`--compare` says so and `--save-baseline` refuses it. With `--no-build` it reuses `dist-perf-prof/`.

**Compared rates.** Besides the slopes and levels, `--compare` and `--save-baseline` keep two rates
of the visible, fitted intervals: **page task time** (ms/s, floor 25 and 25 %) and **style passes**
(per second, floor 25 and 25 %); they are the idle page's cost, not its growth. A baseline taken
before they existed prints them as `no baseline`: take it again.

**Save size.** After the last sample the report prints `Save size at the end: N KB (… chars),
GameState.serializeJson N ms (median of 5)` and keeps it in the results JSON (`meta.save`). A dev
build (`npm run dev`) also logs `[SaveManager] save size N chars, serializeJson N ms` in the
console at every save; the shipped and perf builds carry no such log.

| Command | What it does | Time |
|---|---|---|
| `npm run bench:soak` | perf build, `cap128`, 30 min, a sample a minute, hidden 12–17 min | ~32 min |
| `npm run bench:soak -- --minutes=480 --hidden=30` | an 8-hour session | |
| `npm run bench:soak -- --scene=notify --every=30` | another board (a burst scene too); samples every 30 s (at least 10) | |
| `npm run bench:soak -- --hidden=0` | no hidden phase | |
| `npm run bench:soak -- --snapshot` | heap snapshots at the start of the fit, at the last hidden sample and at the end, diffed by class | +15 s |
| `npm run bench:soak -- --readable` | the unminified perf build (`dist-perf-prof/`), so snapshots name the game's functions; never a baseline | build +20 s |
| `npm run bench:soak -- --compare` | compare with `bench/soak-baseline.json`: each judged metric's slope (worse by more than its floor and 50 %: heap 100 KB/min, nodes 10/min, listeners 2/min, subscribers 1/min) and level (the median of the fitted samples, worse by more than its floor and 20 %: heap 5 MB, nodes 500, listeners 100, subscribers 20); another board is not comparable; a run too short to judge compares levels only | |
| `npm run bench:soak -- --save-baseline` | write this run as `bench/soak-baseline.json`; refused from a run that failed, is too short to judge or FAILED a metric | |
| `--no-build --settle=60 --warmup=3 --port=5400` | reuse `dist-perf/`; seconds before the first sample; minutes left out of the fit; the server's port | |

| Exit | Means |
|---|---|
| 0 | no metric over its limits, no regression against the baseline, the hidden phase behaved (WARN does not fail) |
| 1 | a metric FAILED, REGRESSED against the baseline, or the hidden page misbehaved (kept drawing, did not pause its clocks, stopped ticking, piled up, did not come back) |
| 3 | the soak failed: Chrome or the page went wrong, the page reloaded, headless Chrome did not hide the page, no baseline, another board than the baseline's |

Results: `bench/results/soak-<time>-<commit>.json` (git-ignored): every sample (Chrome's counters,
the page's counts, the renderer's memory), the intervals' rates, each metric's fits and verdict, the
hidden check, the snapshot diff and the compare. There is no `bench/soak-baseline.json` yet: take it
with `--save-baseline` on a quiet machine, a full 30-minute run.

**What it cannot measure**

- **The desktop app minimised.** WebView2 keeps the page visible when minimised (`drawingPause.js`);
  the game pauses its clocks through `fg-window-minimised` and frames keep coming. The hidden phase
  is a browser's hidden document, where frames stop.
- **A real background tab's throttling.** The benches' Chrome turns background timer throttling
  off; a normal Chrome slows a hidden tab's timers to once a second, and to once a minute after
  5 minutes, so the game would tick slower there than here.
- **GPU memory** only as the GPU process's private memory, which everything Chrome draws shares;
  canvases' pixels are in the renderer's.
- **Peak memory.** Every sample is after two forced GCs: what the page retains, not what it
  allocates between collections.
- **Hours by default.** 30 minutes; certify a session with `--minutes=480`.

**What the smoke runs measured** (2026-11-06, `c5092348` and `068d52f3`, `cap128`, the owner's PC
with other agents' work running; too short to judge any slope):

- 3 minutes, hidden 1 (`--minutes=3 --hidden=1 --settle=30 --snapshot`): heap after GC 15.97 →
  16.51 → 16.81 MB on the visible samples (149 KB/min over 2 minutes, mostly compiled code:
  `(compiled code)` +860 objects, +262 KB retained, between the snapshots), nodes 2,032 → 1,973 →
  1,963, listeners 864 → 843 → 839, EventBus subscribers 523–524 (`game_reset` 179 of them),
  documents and frames 11 throughout. 163 fps and 10 ticks a second visible; hidden the drawing
  clocks read paused, 0.3 layouts and 2.1 style passes a second against 9.7 and 123, page task time
  29 % of the visible phase's, engine ticks 96 %. **While hidden the page held 256 more DOM nodes
  and 113 more listeners after one minute** (1,973 → 2,229 nodes, 843 → 956 listeners) with only
  18 more elements in the document, so they were detached; all were let go once it was visible.
- 4 minutes, hidden 2, a sample every 20 s (`--minutes=4 --hidden=2 --every=20 --settle=20`):
  the pile-up is a **steady climb, not a step**: DOM nodes 1,970 → 2,055 → 2,162 → 2,265 → 2,342 →
  2,457 → 2,554 over six hidden samples (about **296 a minute**), listeners 842 → 1,115 (about 138
  a minute), elements in the document only about 27 a minute, heap about 130 KB a minute; back to
  1,994 nodes and 854 listeners at the first visible sample. Too short to judge (6 samples over
  1.7 min); if it keeps that rate, a default run's hidden phase (5 samples over 4 min) fails on
  nodes and listeners (limits 20 and 10 a minute). Hidden: 0 fps, page task time 8 % of the visible phase's
  (13.8 against 171 ms/s), 0.5 style passes a second against 127, engine ticks 100 %. Visible heap
  16.28 → 16.84 MB over 3.3 minutes (182 KB/min, r² 0.96): whether that is the warm-up's compiled
  code or a trend needs the 30-minute run. Exit 0.
- 1 minute with snapshots, after the renderer fix: renderer private memory 116 → 131 → 161 MB
  (the last after the first snapshot), GPU process 194 MB.

### `npm run bench:drag`: does dragging always work?

On a busy S2 mat, N **real drags** of each kind, sent as browser input
(`Input.dispatchMouseEvent`): the pointer rests on the source for 80 ms (as a
hand does), presses, makes one move under and one past the 8 px activation
distance, eases to the target in 10 steps a frame apart, wiggles, holds still for
50 ms after its own reads of the page, releases, and waits 450 ms. Because it is
real input, the browser's own hit-testing decides
what the press lands on, which is where "something is blocking the drag" bugs
live. Sources and targets are picked from the live DOM and state for every drag
(things move); targets are the best-cleared of 40 random points on the mat,
away from open drawers, where the mat (or something on it) is what the browser
hits all over the box a flag planted there is drawn in: none of the screen's own
furniture over it, such as the hero bar's level-up bubbles that reach up over
the mat's bottom edge and stay until clicked. Without that last rule a flag let
go under the bubbles could not be pressed again, and the flag kind ran dry. A
skip for want of a free spot records why the 40 points were turned down (`why`
in the JSON: under a drawer, on a Token, what of the screen covered it, or no
room).

**A Token kind's target is a spot with room for that Token** (Token → mat and
Shop row → mat): of the 40 points, only one where the game has room for the
Token in the hand within 140 u (`MatPlacement.findSpot`, which the drop and the
carried ghost both ask; the check's 150 u less a margin for the whole pixel the
release lands on) is taken. Clearance alone cannot say: it counts from Token
centres, every Token takes 128 u (T-722), and a drop at an aim with no room is
refused ("No room there.") or lands at the drag's last legal spot, both by design
(FP-46, brief 1020 H1). On 2026-12-01 the Shop kind failed 3 of 50 in the
overlays pass, the mat at 143 Tokens (two refused, one landed 295 u off).
Reproduced with the room recorded (Token and Shop kinds, 100 drags each, the mat
at 136 to 151 Tokens): 16 of the 18 failed drops had no room at the aim at the
pick, the other 2 had room only 156 and 160 u off, past the check's 150 u; none
failed with room at the aim. With this rule the same run read 100 % for the Shop
in both passes, the mat at up to 158. The harness hands out `MatPlacement` (`__perf.game`);
a build from before it is aimed as before. Each Token drop records the room at
its target at the pick (`target.room`) and just before the release
(`target.roomAtRelease`): `{ fits, nudge }`, and for no room the point and the
eight nearest Tokens. A failure's line ends with both ("at the aim: room at the
pick, no room at the release" is the scene changing under the drag, a spawn or
an arrival taking the spot).

| Kind | Source → target | Success (read from the game's state) |
|---|---|---|
| hero dock → mat | a dock hero → an open spot (the drag carries the hero's flag, as on the mat) | the hero's flag planted within 60 u of the aim (or pinned) |
| flag → mat | a planted flag → an open spot | the same |
| Token → mat | a Token on the mat → a spot with room for it | the Token stands within 150 u of the aim (it is then put back where it was: a spawner counts its family within its reach, so a tree or rock left away is replaced, and over a run the mat filled from 103 Tokens to 159, leaving the Shop's drops no room. ⚠️ Since a full spawner's clock is held full, it replaces a tree or rock moved out of its reach on the next tick, before the put-back: each such move still adds one, and S2 went from 106 Tokens to 143 over the two passes on 2026-12-01; `meta.tokenCounts` holds the Tokens by type before and after each kind) |
| Shop row → mat | an affordable Shop row → a spot with room for it | a new Token of that type stands within 150 u of the aim (it is then removed, so the mat cap never fills). Only rows the Bank's items pay for: the bench stocks items, not coins, so since the coin reset (27 Nov) only the Wood Foundation is dragged |
| Bank item → dock hero | an equippable Bank item → a hero who can wear it, on their figure in the hero bar or their portrait tab beside the Bank, where that is drawn on top at its centre (a figure the open Bank covers takes no drop, by design) | the hero wears it (their gear is cleared first), and one item, one hero holds: a gear copy left the Bank (one fewer there), a shared item (food, drink, potions) took no copy (its count is not checked: working heroes eat and drink from it meanwhile) |

Every kind runs twice: a **plain** pass, and an **overlays** pass with speech
bubbles over every hero (a level-up event for each hero every 2.5 s: the level
rolling over each hero on the mat and the hero bar's level-up bubbles) on top of
any callouts S2 is showing. The unlock banners those level-ups raise over the mat
are dismissed at once, as a player clicking them away (`startOverlays`): a banner
takes presses by design, and every burst raised them all again, so on 2026-12-10
eight heroes' columns stood over 59–68 % of the mat for the whole pass and the
flag and Token kinds skipped 30 and 34 of their 50 drags. A banner the bursts did
not raise or raise again (a fight lost, a hero's real level-up) stays, as in the
plain pass; `meta.overlays.heroBanners` counts the hero banners up. In both, every drag
must also pick up the right thing. The Perf HUD is hidden first (it is the
harness's own overlay and would cover the Shop's lower rows). Set-up is done
through the game's functions, never as a drag: Bank stock for the Shop's prices
and equippable items (six gear and six shared, each sort read from one trial
equip), unequipping before an equip, removing a bought Token, putting a moved
Token back. Each attempt records the Tokens on the mat at its pick (`tokens`) and
its target's clearance from the nearest Token centre (`target.clearance`, mat
units); the run records whether the board stands on a stored ground map
(`meta.ground`, null for the plain meadow). A hero sheet left
open by an equip drop is closed with Escape before the next kind, and only
while one is open: Escape closes the top-most layer, which is otherwise the
open drawer. Both passes run on one page, kinds in the order
of the table, so the overlays pass starts with whatever the plain pass left
behind (for example a hero sheet opened and closed by the equip drops). That is
deliberate: leftovers like that are how a player meets a drag bug. The "other
drop targets there" note on a failure tells such a cause apart from the bubbles.

Fairness rules, so that a failure is the game's and not the bench's:

The press points follow the game's own press rules (the owner's), read from the
page with the bench's own copy of them:

- **A Token** is pressed at its centre, or at another point of its round body
  (`data-token-hit`, its only part that takes a press), where the game gives the
  press to *this* Token: where round bodies overlap, the nearest centre
  (`Flags.tokenAtPoint`), and not where a flag's cloth is drawn in front. The point
  must be on the mat as drawn, not under the screen's furniture outside it (the
  hero bar's figures, a drawer), nor under a hero figure on the mat (one drawn
  solid there takes the press, by design, and which pixels are solid changes frame
  by frame). Anything else on the mat drawn on top there, a ring, a callout, a
  bubble, is kept: that is what the bench is looking for. An enemy in a fight is
  not picked: it refuses the drag. Nor is a fixed Token (`FixedTokens.isFixed`: a
  fixture, a landmark, a planted Sapling and what it grows into, a Stays where it
  stands type): it moves since every Token does, but builds before that refused it,
  so leaving it out keeps an A/B's drags the same on both sides.
- **A flag** shows only while its hero is hovered, on the mat or in the hero bar
  (`FlagLayer.jsx`); every other flag is invisible and takes no press. So the
  bench does what a player does: it rests the pointer on the hero's figure in the
  hero bar (300 ms), picks the press point while the flag shows, and goes
  straight to it (on the way the flag fades for 700 ms, still taking the pointer,
  and over it the flag shows again). Only a spot order's flag is dragged: a
  Token order's flag never takes the pointer, the Token's middle staying the
  Token's. With no spot order on the mat the attempt is skipped and, as set-up, a
  hero is sent to an open spot (`Orders.orderAt`): otherwise no drag of this kind
  makes one and the rest of the pass is skipped (since flags show only on hover,
  picking among the flags as drawn skipped 49 of 50). The flag is pressed at its
  highest point clear of every Token's round body (by design a flag over a Token
  lets the pointer through to the Token, `yieldToTokens`), where the flag, or its
  own hero, is what is drawn on top; when it has no such point, on its cloth
  where the flag is drawn in front (the cloth keeps a press over a Token,
  `flagCloth.js`). A flag with neither lies wholly under Tokens, flags or heroes
  drawn in front of it: nobody can press it on the mat (the player moves the
  hero), so the attempt is skipped, with what covers it in `why`, and as set-up
  the hero is sent to an open spot.
  First choice is a **clear** point: 8 px or more from every hero figure's box and
  health bar (its own hero's too) and from every Token's body, on no Token the
  game has there, and 8 px or more off the way a walking hero is going (its box slid
  along to its flag's point or Token): every flag drag sends a hero walking, and
  the next one presses another hero's flag while it walks.
  The scene moves on between the pick and the press (the bench's own reads, the
  rest before the press), and a hero walking in or a Token sliding or arriving
  there takes a press the pick saw free (T-132, T-187).

Per kind and pass it reports attempts, successes, success %, **pickup delay**
p50/p95, **frame stalls** per drag phase and the grouped **failure causes**:

- **press→start**: the press to the drag provider's start (`gi-dnd-active` on
  `<body>`, `DndKit.jsx`). It includes the bench's own 16 ms wait and two moves.
- **8px move→start**: from the move that crossed the activation distance to the
  start: the game's own pickup delay.
- **frames per drag phase**: every animation-frame interval (rAF to rAF, from a
  frame loop the bench runs in the page; the Perf HUD is off during this bench),
  in three phases that share no frame. **pickup**: the press to 100 ms after the
  drag starts; **carry**: from then to the last move, before the bench reads the
  page; **drop**: the frame the release lands in to 300 ms after it. Per phase:
  the longest frame of all drags / the median drag's longest frame, and the
  frames over **16.7 ms** (a missed frame at 60 Hz) out of all frames, with how
  many drags had one in brackets. A stall anywhere on the main thread (a React
  commit, a forced layout) shows as one long interval. In the overlays pass the
  level-up bursts add stalls of their own.
- a failure is one of: *never picked up* (with what `document.elementFromPoint`
  found at the press point after the hover: the nearest element with an
  identifying `data-` attribute, a banner by its kind (`[data-banner=unlockRecipe]`),
  and in the dev build the React component names; when the press itself landed on
  something else, what took it, read in the page at the press (`pressedOn`): "the
  press landed on [data-banner=…] instead" is a banner that rose or slid over the
  source in the few frames between, not a game fault),
  *picked up the wrong thing* (what was in the hand, read from what each source
  draws while carried), *dropped, refused by the game* (the warning it raised, or
  the reason it said on the mat: a refused drop is said as a callout there, never
  as a notification, by the drop (`dropOnMat.js`) or, when no spot was found
  within nudge reach, by the board's refused-drop mark (`Placement.js`,
  "No room there."), and makes the same "invalid" sound as a drop
  nothing took), *dropped, no target took it* (the drop made the drag system's
  "invalid" sound and the game said nothing; with what was under the drop
  point), or *state not as intended*. A missed
  flag press also says why, from what was at the press point and at the pick
  (`dragKit.pressScene`: every hero figure's box there with its art's alpha and
  z (a hero's health bar counts as solid: a press there is the hero's), the
  flags' give-way to Tokens, the Token the game has there and the Tokens
  drawn there; `flagPressWhy` in `dragLib.mjs`): a hero drawn solid over the flag
  (and whether it was there at the pick), a Token the game has there but draws
  elsewhere (sliding, walking or arriving), a Token's body, something else on top,
  or, when none of these explain it, *a game fault*. In the
  overlays pass each attempt also records how long before the release the last
  burst of level-ups went out (`msSinceOverlayBurst` in the JSON).

| Command | What it does | Time |
|---|---|---|
| `npm run bench:drag` | perf build, 50 drags per kind, both passes (500 drags) | ~14 min |
| `npm run bench:drag -- --n=10` | drags per kind and pass | |
| `npm run bench:drag -- --kinds=token,flag` | some kinds: `dockHero`, `flag`, `token`, `shop`, `equip` | |
| `npm run bench:drag -- --no-overlays` | the plain pass only | |
| `npm run bench:drag -- --dev` | the dev build: React component names for the blockers | |
| `npm run bench:drag -- --board=S3` | the torture board (~320 Tokens) instead of S2: carry stalls on a crowded mat | |
| `npm run bench:drag -- --board=cap128` | a cap board (`cap128`, `camp128`, `cap256`) or any envelope scene (`cap<N>`, `heroes<N>`, `enemies<N>`, `fights<N>`, `floor<N>`, `floorstill<N>`, `notify<N>`); on a full board the Shop kind is skipped (the cap refuses a purchase). An envelope scene's counts over the drags are printed and kept as `meta.envelope` | |
| `npm run bench:drag -- --cpu=4` | CPU slowdown; the slowdown Chrome delivered is printed per kind, with a warning (and `slowdownOff` in the results) when more than 25 % off the rate wanted | |
| `npm run bench:drag -- --cpu=3.2 --slowdown-target=4` | ask Chrome for one slowdown, judge the delivered one against another (`bench:draw`, "Chrome's CPU throttle"). A kind off target is warned about, not measured again: its drags are done | |
| `npm run bench:drag -- --no-build` | reuse `dist-perf/` | |

| Exit | Means |
|---|---|
| 0 | every kind succeeded every time |
| 1 | at least one kind, in either pass, is below 100 % (so it can gate later work) |
| 3 | the bench failed |

JSON with every attempt (source, target, what was under the pointer, what was in
the hand, the drop sound, the game's notifications) goes to `bench/results/drag/`.
⚠️ The bench reports drag bugs; it does not fix them.

### `node bench/tick-commits.mjs`: the React work an engine tick sets off

How many React commits and component renders each engine tick sets off, on a stress board in
the **dev build** (React's development build names every component). A stand-in for the React
DevTools hook, installed before the page's first script, hears every commit; each commit's
components are walked as the DevTools walk them, and a component that rendered while its parent
did not is that commit's **origin** (its own state, a context or a store woke it).

**The same work every run.** The tool stops the game loop and drives the ticks itself, 100 ms
of game time each, paced on the wall clock as the loop paces them. Inside a tick `Math.random`
is a seeded stream and `Date.now` moves 100 ms a tick (hero pottering is pointed at
it; a loot sprite's wall-clock absorption timer, which races the tick due at the same moment, is
dropped so absorption happens on the tick's own game-clock path). The engine events of the
measured ticks are counted and fingerprinted, and runs that did not do the same work say
**WORK DIFFERS** and name the events that differ. Notification events are left out: toasts are
dismissed on wall-clock timers, so how many a tick trims depends on when those fired. Commit and render counts are then exact, run to run; the milliseconds are the
dev build's and move with the machine's load.

Two windows: **driven** (the ticks) and **idle** (as long, no ticks: what commits on its own,
from timers and animations). Per tick = (driven − idle) ÷ ticks. It prints, per tick: commits,
component renders and mounts; the main thread split into the tick itself (engine and UI
listeners, exclusive), microtasks (the stores' selectors) and React's scheduler (render, commit
and effects); how many commits fell between one tick and the next; renders by component; and
commits by what woke them.

| Command | What it does | Time |
|---|---|---|
| `node bench/tick-commits.mjs` | this checkout, S2, 150 ticks to settle, 600 measured | ~4 min |
| `node bench/tick-commits.mjs --a=<before> --b=<after>` | two checkouts, A,B,B,A, each on its own dev server and Vite cache | ~13 min |
| `--scene=cap128 --ticks=300 --settle=100 --seed=2 --top=40 --dump=60` | any `?stress=` board; ticks; rows; the first commits of each window, one by one | |

### `node bench/drag-commits.mjs`: the React work a drag sets off

How many React commits, component renders and context changes each phase of a drag sets off,
on a stress board in the **dev build**, with the same stand-in for the React DevTools hook as
`tick-commits.mjs`. Per commit it also counts the **fibers touched** (every fiber React began
work on, rendered or not: the size of the walk a commit costs) and, for each context provider,
whether its value changed (a **context change**: every reader of that context is redrawn). The
drag system's own contexts are named (`useActiveDrag`, `useDragSurface`, `useDragPointer`);
dnd-kit's three are named by what reads them (its internal one: every holder of a drag or drop
hook; its public one: `useDndContext`; its transform: the source in the hand).

**The same drags every run.** The board is built and settled with the seeded engine of
`tick-commits.mjs`, then the game loop is stopped, so nothing but the drags commits (a 3 s quiet
window before them says how much does anyway). The drags are the drag bench's own kinds,
picked by its kit (`dragKit.mjs`) with `Math.random` a seeded stream while it picks, and driven
with real input (`Input.dispatchMouseEvent`). Each drag is split into **pickup** (the press and
the two moves that cross the 8 px threshold, then 250 ms still), **carry** (12 moves ~16 ms
apart; reported per move) and **drop** (the release, then 500 ms still). The pickup's stillness
keeps its commits apart from the carry's. For the Shop drags the Token cap is lifted (the Mat
Tuner's dev override), since a board at its cap refuses every purchase. The picks are
fingerprinted, and runs that did not make the same drags say **THE DRAGS DIFFER**; each drag
is checked as the drag bench checks it (`as intended`). Counts are exact run to run; the
milliseconds are the development build's.

| Command | What it does | Time |
|---|---|---|
| `node bench/drag-commits.mjs` | this checkout, cap128, 12 drags of each kind | ~4 min |
| `node bench/drag-commits.mjs --a=<before> --b=<after>` | two checkouts, A,B,B,A, each on its own dev server and Vite cache | ~15 min |
| `--scene=S2 --n=4 --kinds=token,flag --dump=1 --full --top=40` | any `?stress=` board; drags per kind; which kinds; every commit of the first N drags of each kind, with every component that rendered | |
### `node bench/stack-writes.mjs`: how much of the mat's stack a tick, a hover or a move rewrites

How many Token, badge, flag and hero boxes change their z-index, on a stress board in the **dev
build**: per engine tick, per hover (the pointer moved from one Token onto another) and per Token
moved (through `Placement.moveTokenTo`, as a drop moves it). A MutationObserver on the mat sees
every style write; a box whose z-index after a batch of writes differs from before is one change,
and a box's first z (a Token or hero arriving) is not one. React renders by component are counted
as `tick-commits.mjs` counts them, and `--trace` adds the elements Chrome restyled while hovering
and while moving, net of a window as long with nothing done.

Three phases on one board, the loop stopped throughout: **ticks** (driven by the tool, the same
deterministic engine as `tick-commits.mjs`, events fingerprinted); **hovers** (real mouse moves
from the browser onto the centres of Tokens spread over the mat, back to front); **moves** (Tokens
spread over the mat, each to the point mirrored top to bottom; refused moves are not counted).
It also prints the **census**: how many Tokens and flags the mat holds and on how many distinct z
values (any that share a z are tied, and page order decides between them). Counts are exact run
to run (the work check compares the ticks' fingerprint and where every moved Token landed); no
milliseconds are taken.

| Command | What it does | Time |
|---|---|---|
| `node bench/stack-writes.mjs` | this checkout, cap128, 100 ticks to settle, 300 measured, 60 hovers, 30 moves | ~3 min |
| `node bench/stack-writes.mjs --a=<before> --b=<after>` | two checkouts, A,B,B,A, each on its own dev server and Vite cache | ~12 min |
| `--scene=cap256 --trace --gap=120 --runs=2` | any `?stress=` board; restyled elements; ms after each hover or move; runs | |
