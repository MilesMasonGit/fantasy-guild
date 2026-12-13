# Lane L: the test suite, where its time goes and how to cut it without weakening it

Survey of worktree `cl2` (branch cleanup/1213). Read-only. No test was run. All timings come from
`scratchpad/vitest.json`, a run taken while the PC was busy. Read them as rankings and ratios, not
absolute numbers. One makeGround call measured ~150 to 200 ms in that run; the code comment says
~70 ms on a quiet machine, so the run is inflated about 2 to 3 times. Seconds below are **in this
run's units** unless they say "nominal".

Helper scripts (scratchpad): `L_pertest.cjs` (per-test times for the top files), `L_pertest.txt`
(its output), `L/allgraph.mjs` (static import-graph size per test file), `L/rivers.mjs` (which coast
seeds roll a river, without making any mat), `L_jsdom_nodom.txt`.

---

## 0. The headline: the test bodies are only about a quarter of the suite's cost

Before the per-file items: they matter less than this.

- The run's wall time was **657 s**. Up to **11 files ran at once** (12 CPUs; vitest 4.0.15 defaults
  to cores − 1 workers). So the capacity was about 11 × 657 ≈ **7,200 worker-seconds**.
- Only **1,758 s** of that was spent in the test phase (file `startTime` to `endTime` in the json,
  which covers hooks plus tests). The other **~5,400 worker-seconds (≈75 %)** went on per-file
  overhead the json does not record: starting the worker process, setting up the environment (jsdom
  for 455 files), transforming and **evaluating the import graph**, setup files, and collecting.
- The timeline shows it (30-s buckets, computed from the json): in the first minute ~6 to 9 files
  are in their test phase at a time. From 300 s on it is **under 1.5**, and from 450 s **under
  0.8**, while 30 to 200 files start per bucket. Late in the run a file spends roughly 1.5 to 4.5 s
  in a worker and **0.02 to 0.3 s** in its tests.
- Import graphs are large. A static count of relative imports from each test file (`L/allgraph.mjs`,
  approximate: no node_modules, no dynamic `import.meta.glob`) gives a **median of 220 project
  modules per test file**, p90 339, max 544 (ShopPanel). That is ~199,000 module evaluations and
  ~2 GB of source across the suite. `EngineBootstrap.js` alone pulls in 315 modules (3.2 MB), and
  most game-level tests import it for `createDefaultGameData`.
- So **item 3's question gets a yes, with a caveat**: import and environment cost per file is most
  likely the real cost of the suite. The json's "gap" (file time minus the sum of its tests) cannot
  show it, because the json's file `startTime` comes after import. Across all 981 files that gap is
  only **10.3 s in total, with a median of 0.9 ms**. It measures `beforeAll`/`afterAll` hooks, not
  imports. AtlasTravel (3.9 s) and CombatScreen (2.6 s) are the only files above 1.5 s. Both run
  `SettingsManager.init()` + `EngineBootstrap.init()` (+ `AudioSystem.init()`,
  `DiscoveryManager.init()` in CombatScreen) in `beforeAll`
  (`AtlasTravel.test.js:123-128`, `CombatScreen.test.js:141-151`). Other files make the same calls
  and spend under 1.5 s, so in these two the cost is probably load-dependent. Not worth chasing.

### L0. Measure the phases once, before touching config (do first)
- **What:** one full run with the default reporter (`npx vitest run`, in a bench window). Its last
  line, `Duration … (transform …, setup …, collect …, tests …, environment …, prepare …)`, splits
  the 5,400 s between transform, import/collect, jsdom setup and process start. Every suite-wide
  lever below depends on which phase is biggest.
- **Saves:** nothing by itself. **Risk:** none.

### L0a. Suite-wide levers, to try one at a time on a measured run (reasoned, not verified)
| Lever | What it would save | Risk |
|---|---|---|
| `experimental.fsModuleCache: true` (present in the installed 4.0.15, checked in `node_modules/vitest/dist/chunks/reporters.d.*.d.ts:3026`) | the **transform** phase on repeat runs (cached on disk in `node_modules/.experimental-vitest-cache`) | Low. It is marked experimental: if a change does not show up in a run, clear the cache. It does not reduce module **evaluation**. |
| `pool: 'threads'` instead of the default forks | process start-up per file (worker threads start faster than child processes) | Medium. `sharp` (SpriteFx tests), `process.abort` children, `child_process` spawns and any `process.chdir` need checking (none found: `grep process.chdir src/tests` → 0). Compare one run each way. |
| `pool: 'vmForks'` / `'vmThreads'` | Reuses each worker and gives every file a fresh VM context, so isolation stays. Often much faster when import graphs are heavy. | Medium-high: known quirks with `instanceof` across contexts and memory growth. Needs a full green run and an eye on memory. |
| `isolate: false` | the most (each worker evaluates the graph once) | **Reject.** 482 test files call `vi.mock` at top level and 543 mutate registries or mock at top level (e.g. `SettleGrown.test.js:64-79` registers fixture Tokens). `src/tests/fixtures/sourceScan.js:7` and `setup/seededRandom.js` assume one fresh module graph per file. Shared state would make results depend on file order. |
| Fewer jsdom files | jsdom setup per file (roughly 0.3 to 1 s each, not measured) | Low gain. The config already defaults to `node` (`vitest.config.js`), and 455 of 981 files opt in to jsdom. Only 17 jsdom files mention no DOM API in their own text (`L_jsdom_nodom.txt`). Most of those call `SettingsManager.init`/`AudioSystem`/`EngineBootstrap.init`, which use localStorage and Audio, so they need jsdom indirectly. Maybe 4 or 5 could switch (`HallStarRankClamp`, `CMSEconomyCutover`, `OneRuleOnePlace`, `RetireEnemyFlag`, `AssetManager`), saving a few seconds in total. Flip each and run that file. |

The setup files are cheap and do not load the game: `setup/*.js`, 165 lines in total, import only
vitest and `utils/Logger.js` (`quietLogger.js`). That is deliberate (`instantArrival.js` explains
why). `globals: true` and coverage (off unless asked) cost nothing.

**Smaller graphs per test file** would cut import time at the source. For example, tests that need
only `createDefaultGameData` pull all of `EngineBootstrap` (315 modules). That changes game module
structure, which is the import-cycle lane's work, not a test change. Listed only so it is not lost.

---

## 1. Assertion-preserving changes, ordered by seconds saved × safety

Every item here keeps the same assertions on the **same inputs**. Each is either a cheaper way to
pick the same seeds, or reuse of an identical result already computed.

### L1. RiversAsWater: pick river seeds without making 400 coast mats. Saves ~52 s, risk very low
- **Evidence:** `RiversAsWater.test.js:227`
  `seedsOf(160, 77).filter(s => groundOf('coast', s).feature === FEATURE.RIVER).slice(0, 4)` and
  `:378` `seedsOf(240, 91).filter(...).slice(0, 10)`. `filter` builds the whole mat for **every**
  candidate seed: 160 and 240 mats, ~150 to 200 ms each in this run. Each loop then builds the kept
  4 or 10 mats again. `makeGround`'s memo holds only 4 (`GroundMaker.js:1554`), so those rebuilds
  miss.
- **Why it is safe:** a mat's feature is rolled from its seed before any shape.
  `makeGround` → `make()` begins `const { targets, feature } = rollGround(recipe, ranges, seed)` and
  returns that same `feature` (`GroundMaker.js:1448`, returned at `:1494`; `rollGround` is exported
  at `:169`). `ShareGround.test.js:174-191` already asserts `rolled.feature === made.feature` for
  every biome. So `rollGround(BIOME_RECIPES.coast, rangesFor('coast'), s).feature` selects
  **exactly the same seeds** with no mat made. Checked with `L/rivers.mjs`, which only rolls:
  seedsOf(160,77) has 43 river seeds and the 4 kept are at indexes 0,4,11,17; seedsOf(240,91) has 64
  and the 10 kept are at indexes 3,6,7,8,12,13,18,21,23,24.
- **Change:** in those two filters (and the `.find` at `:411`), replace `groundOf('coast', s)` with
  `rollGround(BIOME_RECIPES.coast, rangesFor('coast'), s)`. Import `rollGround` from GroundMaker.
- **Saving:** test at `:226` is 23.8 s → ~1.5 s; test at `:375` is 32.0 s → ~2 s. **~52 s**
  (about 18 s nominal).
- **Proof:** for one run, keep the old filter beside the new one and `expect(newSeeds).toEqual(oldSeeds)`,
  then delete it. To show the tests still bite: neuter the cut (pass `null` as the sea test in the
  game's `layRivers` call) and the `underSea / cut` assertion at `:245` should fail, as before.

### L2. RiversAsWater: `riverSeeds` builds 8 mats for every one it keeps. Saves ~16 s, risk very low
- **Evidence:** `:75` `const riverSeeds = (biome, n, salt) => seedsOf(n * 8, salt).filter(s => groundOf(biome, s).rivers).slice(0, n);`
  It is used at `:156` (`'mountain', 3`: 24 mats for 3) and `:332` (`'mountain', 4` + `'meadow', 4`:
  64 mats for 8). Each loop then rebuilds them, mostly as memo misses.
- **Change:** take the first `n` in a loop that stops when it has them, and return the grounds with
  the seeds so the loop does not rebuild them. The seeds are identical by construction (same order,
  same test, first `n`). (`.rivers` needs the whole mat, so rollGround cannot stand in here. Mountain
  and meadow are expected to always have one: `ShareGround.test.js:201-207` asserts mountain does on
  6 seeds. If so the loop builds n mats; either way it never builds more than it does today.)
- **Saving:** pools test (`:327`, 14.9 s) loses ~64 of its ~72 builds → **~13 s**; banks test
  (`:153`, 3.7 s) → **~3 s**. Nominal ~5 s.
- **Proof:** compare old and new seed lists once, as in L1.

### L3. HallNodesCamps: the camps test builds each place's mat four times. Saves ~18 s, risk low
- **Evidence:** `HallNodesCamps.test.js:433-464`. The outer loop is over 4 passes (Stone, Grass,
  Shore, then the neutered one) and the inner loop over the same 40 cells. Each
  `layout(summary, { …, campGround })` makes the cell's mat inside, and with 40 cells between
  repeats the 4-entry memo always misses: 160 mat builds for 40 distinct mats. Solving two tests'
  times (rule-neutered: 40 mats + 80 layouts = 8.6 s; camps: 160 + 160 = 29.3 s) gives about 151 ms
  per mat and 32 ms per layout in this run. The mat is ~80 % of the cost.
- **Change:** swap the loops: cell outside, the 4 passes inside, with one tally per pass. The
  `campGround` option changes where camps go, not the mat (the memo key is recipe, ranges, seed and
  mat). So the 3 later layouts of a cell hit the memo. All assertions stay the same: the per-cell
  `unplaced` check (same pairs, different order) and the per-pass bars after the loop
  (`camps > 10`, `on / camps > 0.9`, neutered `< 0.75`).
- **Saving:** 120 mats → **~18 s** of 29 s (~6 s nominal).
- **Proof:** neuter `campGround` in `layoutInputs.layoutOptions` (return `[]`) and the 0.9 bar
  fails, as before. The test's numbers are unchanged: log the three tallies once before and after.

### L4. HallNodesCamps: one layout per place, shared by the tests that only read it. Saves ~12 s, risk low-medium
- **Evidence:** after `newGame()` (same `SEED = 4242`, `:55`), these tests each lay
  `layout(summary, layoutOptions(summary, cell.seed >>> 0))` with **default options** over the
  first N strict cells: "nothing is cleared" (6, `:198`), "rare node far out" (16, `:273`), "five
  kinds" (30, `:323`), the rule half of "rule neutered" (40, `:348`) and "no outer band" (20,
  `:466`). That is 112 layouts, each with a mat that misses the memo, for 40 distinct places. None
  of them writes to `laid`.
- **Change:** a file-level `defaultLayoutOf(cell)` cache keyed by `cell.id`, used only by those
  tests. **Not** by "made again from nothing" (`:628`), which must lay again to prove determinism,
  and not by layouts with changed options.
- **Saving:** 72 layouts and mats → **~12 s** (~4 s nominal).
- **Risk:** this relies on every `newGame()` giving an identical world and registries for the same
  seed. That is true today and covered by the determinism tests here and in ShareGround. A test that
  started writing to `laid` would poison later tests: freeze the cached result (`Object.freeze`
  deep) or note it. Medium-low.
- **Proof:** run the file with the cache and with it bypassed (env flag) and compare the assertion
  counts. Neuter as each test's own comment says.

### L5. SettleGrown: the gap test and its neutered twin each lay rings 1 to 3 from scratch. Saves ~7 s, risk low-medium
- **Evidence:** file-level `beforeEach(() => newGame())` (`SettleGrown.test.js:127`) makes a fresh
  world each test, so `placePlan`'s WeakMap cache (`systems/world/placeGround.js:88-105`, keyed by
  the cell object) is empty each time. `:299` (7.9 s) and `:311` (8.8 s) both call
  `placePlan(cell.id)` for every ring 1-3 cell of the same `SEED`. `:311` only reads
  `plan.layout.nodes`, `plan.summary` and `plan.seed`, and lays its own copy (`laying` is new).
- **Change:** a describe-level `Map` from cell id to plan, filled by whichever of the two runs
  first.
- **Saving:** **~7 s** (~2.5 s nominal). **Risk:** same as L4 (identical worlds by seed). Low-medium.

### L6. LedgerRateParts: both shipped-content tests build the same pace. Saves ≤2 s, risk low
- `LedgerRateParts.test.js:56-57` and `:73-75` each run `shippedWorkspace()` + `buildPace(...)`.
  Test 2 compares against its own fresh `buildRateBook(content)`, so sharing `ws`, `content` and
  `pace` lazily is safe. Test 2 is 2.5 s in total, so the shared part saves at most ~2 s. Test 1's
  16.4 s is the >1,000 whole-rate comparisons themselves and cannot be cut. Low value: do it only
  while in the file anyway.

### L7. CMSLedgerGate: the two gate children could run side by side. Saves ~15 s of this file's wall time, no CPU
- `CMSLedgerGate.test.js:240-266` runs `changePackTool.mjs gate` twice, one after the other, with
  `spawnSync`. Each child boots a Vite server to `ssrLoadModule` the ledger engines
  (`cms/changePackTool.mjs:55-64`), ~15 s each in this run. The good and bad packs are independent
  files in one temp dir. Spawning both asynchronously and awaiting both halves the file's wall time.
- **But** it saves no CPU, and when all workers are busy the suite's total does not move. It helps
  only if this file ends up last in the run (it does not today: slow files start first). **Low
  priority.** CMSCli's real-entry test (`CMSCli.test.js:395-404`, 20.9 s) cannot do the same:
  `recalc` needs `restore`'s output.

### L8. WorldGeneration: seeds 1 to 200 of the strict-only world are made twice. Saves ~1 s, skip
- `:113` makes seeds 1..3000 with `STRICT_ONLY`; `:132` makes seeds 1..200 with `STRICT_ONLY`
  again. Identical worlds. At ~4 ms a world this is under a second. Noted, not worth the change.

**Total for L1 to L6: ~105 to 110 s** of the 1,758 s test phase (~6 %, ~35 to 40 s nominal). All of
it in four files, and **L1 + L2 + L3 alone are ~86 s with very low risk.**

---

## 2. Files that are slow for reasons a test change cannot fix (no safe saving)

| File (s) | Why it is slow | Note |
|---|---|---|
| HallNodesCamps (136) | 16 places a biome sampled (`:146`, ~120 mats, 23.6 s); the neutered guard (240 mats, 51 s, see O1); camps (L3); lean sample over 5 worlds | L3, L4, O1 |
| ShareGround (89) | `:115` 12 places × 15 biomes = 180 mats (22.6 s); `:397` 24 pathological mats that run every retry (21.4 s) | the sample is the test's point. See O2 and the timing assertion in F1 |
| RiversAsWater (88) | mostly waste (L1, L2) | |
| CMSLedgerGate (46) | two Vite-booting children (31 s) | L7 |
| CMSCli (36) | two Vite-booting children in sequence (20.9 s), plus git repos in temp dirs | inherent |
| SettleGrown (35) | writes and travels every ring 1-2 place (6.2 s); placePlan for rings 1 to 3 several times | L5 |
| WorldGeneration (29) | 3,000 + 500 + many 100-300-seed sweeps of world generation (pure, ~4 ms a world) | O3 |
| WorldMap (28) | `:360` opens every cell and lays out each frontier place's preview (a mat each, 8.8 s); ~0.7 s of jsdom render + `newGame()` per test × 43 | inherent |
| AtlasLayout (28) | cap 256 × 4 seeds: a whole-mat scan for every node left out (20.8 s; `:343` comment) | O4. Layout's left-out path is game code |
| CMSGearAndKinds (27) | `beforeEach` hydrates the shipped content (`:57`) and many tests run `recalculateEconomy` twice (`expectStableRoundTrip`); TokenEditor/ItemEditor renders | Inherent. Per-test fresh store is required because tests edit it |
| GroundOnMat (21) | `:333`: 111 fits × a full screen redraw with grass details (13.6 s) | O5 |
| CMSLedgerPace/Page/Hall/World/Readout (10-20 each) | every "tab" test mounts `LedgerPanel`, which works out the reach engine, the pace and every check over the workspace | Memoising `workspaceReport` per workspace would be CMS code, not a test change |
| TerrainGrass (19), WaterShapes (13) | pixel-by-pixel comparison with slow reference renderers | inherent; the reference is the proof |
| LedgerRateParts (19) | >1,000 whole-rate comparisons | L6 |
| CMSEnemyHostile (17) | `:126` renders the whole TokenEditor once per shipped enemy (13 s); grows with content | inherent, unless narrowed (changes what is checked) |
| EncyclopediaChart (15) | `:848` lays out every chart of the shipped book and checks word overlaps | inherent |
| RulesLine, ShopPanel, SellQuantities, EncyclopediaScreen (12-14) | 20 to 50 tests at ~0.3 to 1 s, each a jsdom render plus `GameState.initNew()` | inherent per test |
| FightStepSpacing (12) | an hour of crowded hunting at 100 ms ticks (36,000 ticks, 7.1 s) | inherent |
| CatchUpNews (12) | plays the same time away twice and compares (4.8 s) | inherent |

**Cross-lane note.** `makeGround` (~70 ms a mat nominal) drives the four heaviest files: HallNodesCamps,
ShareGround, RiversAsWater and SettleGrown, ~350 s (~20 % of all test-phase time). It also shows up
in WorldMap, AtlasSettle and others through `placePlan`/`layout`. Any engine-side speed-up of
`makeGround` pays off again here. That is game code and needs the bench, so it is not this lane's
change.

---

## 3. Changes that check less: need the owner's OK (separate list)

These cut real time, but each runs fewer cases than today. Most follow a pattern the suite already
uses (`FG_HALL_SAMPLES`, `FG_GROUND_SAMPLES`, `FG_LEAN_WORLDS`): a smaller sample in the everyday
suite and the full sweep behind an env var.

| Id | What | Saves | What is lost |
|---|---|---|---|
| O1 | HallNodesCamps `:180` "the guard, neutered": make 240 meadow/bog mats to find those where the unguarded rule lands on a small island. Instead, pin the seeds where that happens today (found once with the current sweep) and keep the 240-seed sweep behind `FG_HALL_SAMPLES`. | ~48 s (~16 s nominal), the single largest | If the generator changes, a *new* seed that trips the rule would not be swept. The pinned list fails loudly (`caught > 0`) when its seeds stop tripping, so nothing degrades silently. |
| O2 | ShareGround `:397`: 6 pathological cases × 4 biomes. Two biomes (meadow plus `unknown_biome`) instead of four. | ~10 s | coverage of coast/mountain recipes under impossible ranges |
| O3 | WorldGeneration `:111` 3,000 strict seeds → 1,000 in the suite, 3,000 with an env var | ~8 s | rarer generator failures (1 in >1,000 seeds) would show only in the full sweep |
| O4 | AtlasLayout `:342` cap 256: 4 seeds → 2 | ~10 s | half the seeds at the over-cap layout |
| O5 | GroundOnMat `:333` every fit 0.50..1.60 in steps of 0.01 (111 redraws) → steps of 0.05 plus the edge fits | ~10 s | fits between the steps, where a rounding bug in `screenGrid` could hide; the 0.01 sweep is presumably there to catch exactly that |
| O6 | Near-duplicate determinism tests: "settled live, saved and loaded / catch-up moves nothing" in HallNodesCamps `:644`, ShareGround `:289` + `:319` and RiversAsWater `:435` + `:455` follow the same pattern (newGame, writePlace, ticks at two step sizes, save and load). HallNodesCamps' version compares terrain **and** board; ShareGround `:319` compares terrain only, on the same first two strict cells, but with 300 vs 200 ticks. **Not identical inputs**, so not provably redundant. | ~2 to 3 s | a different tick count and cell set |

---

## 4. Skipped, `it.fails`, and source-reading guard tests

**The 4 pending tests in the run:**
- `ContentRules.test.js:245` `it.skip('gives every resource Token an input-free route')` and `:276`
  `it.skip('makes every Market pay in goods and produce only currency (D-141)')`. Both were skipped
  in e6510d3b7 (2026-08-18, "Clear the remaining test failures: 37 deletions, 19 skips, 6 tickets")
  and have stayed skipped for 4 months, with no reason at the skip. **Ticket candidate:** the owner
  rules whether these content rules still stand. Un-skip and fix the content, or delete the rule
  and its test together. Not a speed issue.
- `artBench.test.js:76` `it.skipIf(!fs.existsSync(dist))`: runs only when a `dist/` build exists.
  Correct by design.
- `EconSimUse.test.js:341` `it.skipIf(!shippedRecipes.some(r => r.id === 'recipe_search_bird_nest'))`:
  depends on content. Correct by design.

**`it.fails`** (pass while a known gap stands, go red when it is fixed): `EconSimTime.test.js:146`
(23 config-less Tokens), `StarterCampGround.test.js:81` (the Starter Camp's water share), and
`ContentRules.test.js:133`. The last is generated per entry of `KNOWN_TOOL_MATERIAL_GAPS`, which is
empty (`:124`), so it generates nothing. Fine as they are. The comments say what to do when each
flips.

**Guard tests that read source:** a shared walker already exists, `fixtures/sourceScan.js`. It
walks `src/` once per file and caches each file's text. 39 test files use it. About 20 others walk
directories with their own `readdirSync` recursion (ArtBrighten, CMSBoundary,
CMSUnreadFieldsRetired, DragClassRestyle, TimeText, the CMS* pack tests and others; list from
`grep -l readdirSync | xargs grep -l "recursive|walk"`). Many walk `data/`, `cms/` or temp dirs, not
`src/`. A walk of `src/` costs well under a second. Moving those that walk `src/` onto
`sourceScan.js` is a **tidy-up (less code)**, not a speed win: under a second each, and the cache
does not cross files.

---

## 5. Flaky by design

- **F1. Clock-time assertions** (ticket candidates; changing them changes what is checked):
  `EconSimRunner.test.js:89` `expect(Date.now() - start).toBeLessThan(2000)`,
  `EconSimAdversarial.test.js:200` `expect(elapsed).toBeLessThan(5000)` and
  `ShareGround.test.js:412` `expect(Date.now() - t).toBeLessThan(20000)` time real code against the
  wall clock. On a loaded PC (several sessions share it; the json shows 2-3× inflation) the first
  two can fail with no code change. The project's own rule elsewhere is "counts, not times"
  (`LedgerRateParts.test.js:18`). They could assert an iteration/attempt count instead (ShareGround
  already asserts `g.attempt <= RECIPE.retries` right below). `FightStep:173` and `HallCeremony:118`
  measure *game* time, not the wall clock: fine.
- **F2. Real-timer waits:** ~12 drag test files wait 80 ms in `afterEach` for dnd-kit's 50 ms
  after-drag click guard (e.g. `DragRedraws.test.js:115-117`, `DropMissHandler.test.js:44-45`), and
  ItemDrawer/ItemDrawerUse wait 400 ms (`ItemDrawer.test.js:114`). About 60 tests × 80 ms ≈ 5 s of
  idle worker time. Fake timers there would touch dnd-kit's internals: low value, not recommended.
- **F3. The "sprite-fx-child" crash trace at the end of the log is expected, not a fault.**
  `SpriteFxPlugin.test.js:264-269` writes `crash.mjs` containing `process.abort();` into a
  `mkdtemp`'d `sprite-fx-child-*` dir and asserts the redraw promise **rejects**. That proves a
  native crash in the generator child does not take down the dev server. The trace leaks into the
  run's output because `runSpriteFxInChild` forks with `stdio: ['ignore', 'inherit', 'inherit', 'ipc']`
  (`scripts/spriteFx.mjs:366`), so the child's stderr goes straight to the terminal, past vitest's
  `silent: 'passed-only'`. It is cosmetic. An optional `stdio` parameter for the test would silence
  it (a script change; low priority).
- **F4. A fixed temp path:** `SpriteFxPlugin.test.js:45` uses `path.resolve(os.tmpdir(), 'fg-sprite-fx-plugin')`,
  not `mkdtemp`. Two suites running at once (several sessions and worktrees share this PC) share the
  folder. That is harmless only if the plugin tests never write there: **doubtful, not verified.**
  Switching to `mkdtemp` is a one-line test fix. All 35 other temp-dir users call `mkdtemp`.
- **Order dependence between files:** none possible in-process with `isolate` on (the default,
  not overridden in `vitest.config.js`). No test writes into the real `data/`, `src/` or `public/`
  that I found; the writers use temp roots. The seeded `Math.random` is reinstalled per file and
  re-seeded per test from the test's name (`setup/seededRandom.js`), so tests are independent of
  order within a file too.

---

## Ticket candidates (not clean-up items)
1. ContentRules' two `it.skip` content rules (skipped since 2026-08-18): the owner rules whether to
   keep or drop them.
2. Wall-clock bounds in EconSimRunner `:89`, EconSimAdversarial `:200` and ShareGround `:412`: make
   them counts.
3. SpriteFxPlugin's fixed temp folder (F4).
4. The owner's call on O1 to O5 (samples behind env vars), which would save ~85 s in this run.

## Suggested order
L0 (measure) → L1 + L2 (RiversAsWater, ~68 s, very low risk) → L3 (~18 s, low) → L4/L5 (~19 s,
low-medium) → try `fsModuleCache`, then `threads`/`vmForks`, each on a measured run. The suite-wide
overhead (~5,400 worker-s) is where the large win is, if there is one. The per-file items above are
worth ~6 % of test-phase time.
