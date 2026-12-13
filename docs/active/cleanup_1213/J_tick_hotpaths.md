# Lane J — engine tick hot paths (read-only survey)

Worktree `cl2` (branch `cleanup/1213`). Nothing run but light node one-offs in the scratchpad: a
cpuprofile reader (`scratchpad/j/prof*.mjs`, `lines.mjs`) over a profile already on disk, and one
synthetic stand-in timing (`scratchpad/j/anywhere_standin.mjs`, not game code). No bench, no tests.

Legend: **(a) measured** = a number taken from `bench/baseline.json`, the baseline run's own results
JSON (`.claude/worktrees/b16/bench/results/bench-2026-12-05T12-14-40-971Z-e831c8607.json`, the run
`baseline.json` was saved from: same commit, same date, with the profile pass), the S3 CPU profiles on
disk (`.claude/worktrees/pf1/bench/results/prof/S3-timing-*.cpuprofile`, 5 Dec, the frame-cost night,
commit d568e3529 / d59c7ddad era) or `docs/reference/PERFORMANCE.md`. **(b) reasoned** = read from
the code, not measured. Profile-pass and cpuprofile milliseconds are inflated by the probes / Vite's
SSR loader (README: headless ≈ 2× the page): use them as shares, not times.

---

## 0. First: two of the brief's "known facts" are stale

1. **S7 is no longer the outlier.** The 1.909 ms / 189 Tokens figure is the 2026-10-07 table in
   `docs/reference/PERFORMANCE.md:193-200`. S7 was rebuilt for the 128 u spacing on 2026-11-05
   (`git log -- bench/scenarios/s7-waiting-room.mjs` → 23b710ca1) and is now an 8-step mat of 38
   Tokens. **Today's baseline (`bench/baseline.json`, 2026-12-05, e831c8607): S7 p50 0.221 ms, p99
   0.517 ms.** The scenarios over the 1.5 ms line today are **S3 p99 2.48 ms** and **C256 p99
   1.62 ms** (both p50 well under: 0.76 and 0.59). PERFORMANCE.md's engine table is the stale doc
   (ticket candidate TC1).
2. **"Enemies potter on the tick" is gone.** The Envelope's catch-up row "~70 goblins: 35.6 s"
   (`PERFORMANCE.md:1496`) and "enemies potter about their camps on the tick, `EnemyMotion`"
   (`:1393`) were measured 2026-10-21. Enemies stand still since ce9cb2a2c (2026-11-05, brief 500
   E1): `EnemyMotion.tick` now only walks fight steps (`src/systems/board/EnemyMotion.js:250-291`)
   and costs 1.4–3.2 µs a tick in every scenario (baseline profile). The 24 h enemy figure needs a
   re-run before anyone optimises for it.

## 1. Measured facts (a)

**Ticks** (`bench/baseline.json`, p50 / p99 ms): S1 0.037/0.128 · S2 0.312/0.832 (100 Tokens) · S3
0.764/2.484 (302) · S5 0.322/0.828 · S6 0.299/0.680 · S7 0.221/0.517 (38) · C240 0.555/0.907 (241) ·
C256 0.586/1.616 (250) · FS 0.126/0.375. **Catch-up**: S8, one game-hour (3,600 × 1 s steps) on S2
headless, 1,937 ms = 0.54 ms a step. In the page (Envelope, 2026-10-21): cap128 24 h in 19.1 s
(0.22 ms a step), cap256 38.3 s (over the 30 s target).

**Where a tick goes** (baseline profile pass, µs per tick; `board_runner` is 95–99 % of every tick:
the other six handlers sum to ≤ 0.02 ms):

| | S2 | S3 | S7 | C240 | C256 |
|---|---|---|---|---|---|
| BoardRunner.tick | 332 | 839 | 260 | 556 | 625 |
| TimedChanges.tick (stage) | 82.5 (25 %) | 211.5 (25 %) | 27.9 | 166.3 (30 %) | 193.2 (31 %) |
| SpawnerSystem.tryToSpawn (calls/tick) | 13.4 (6.0) | 39.2 (8.6) | 0.7 | 26.7 (17.0) | 35.3 (12.1) |
| Flags.assign | 31.1 | 48.2 | 7.8 | 38.3 | 38.9 |
| HeroMotion.tick | 14.9 | 28.8 | 4.6 | 15.3 | 15.9 |
| EnemyMotion.tick | 1.5 | 3.2 | 1.8 | 1.4 | 1.7 |
| WorkCheck.fixableReason (calls/tick) | 23.9 (9.1) | 56.0 (20.1) | 70.0 (36) | 29.8 (13.1) | 31.2 (13.1) |
| MatPlacement.forceSpot + relax | – | – | 30.2 + 12.0 (1/tick) | – | – |
| **unprobed rest** (the per-Token loop, filters, auto picks…) | ~200 (60 %) | ~550 (65 %) | ~190 | ~335 | ~370 |

Events: 4.2 (S2), 8.9 (S3), 12.2 (S7) published a tick against 1.0, 1.75, 1.3 listener calls: in
the headless bench, which hears like a catch-up's quiet bus, **75–90 % of published events reach
nobody**; `board:progress` is most of them (3.2 / 7.7 / 11.6 a tick).

**S3 CPU profile** (`pf1/.../S3-timing-4-1796461314165.cpuprofile`, runHandlers subtree 744 ms;
inclusive share): TimedChanges.tick 23.7 % (of which `advance` 9.5 %, `tryToSpawn` 5.4 %,
`syncAlerts` 4.3 % → `spawnerStatus` 3.8 %, `PassiveProduction.advance` 4.1 %, `activeHandlers`
2.8 %, `hallLinesOf` 1.7 %, `isGuildHall` 0.9 %); `tickFirstLane` 17.8 % (`fixableReason` 5.3 %,
`collectAxis` 4.2 % via `workTimeOf`, of which `heroContributions` 2.0 %, `completeCycle` 3.4 %);
BoardRunner.tick **self 17 %** (the per-Token loop with its inlined callees); `Flags.assign` 6.4 %;
`BoardCombat.tickToken` 4.2 %; `BoardState.board()` 4.1 % (self, called hundreds of times a tick);
HeroMotion 3.5 %; `hasFixableSkip` 2.1 %; `workConfigOf` 1.7 %; `BlockUpkeep.tickUpkeep` 1.6 %;
`EventBus.publish` 3.0 %.

**Saves** (`docs/reference/TICKETS.md:145`, T-353): cap128 with one Region saves 37 KB in
0.2–0.4 ms. The autosave stall is small today; six Regions not measured.

**bench:micro today** (`bench/micro/engine.bench.js`): `BoardState.tokens`, `nearby.tokensWithin`,
`MatPlacement.forceSpot` (push solver), Flags choosing, `TileModifiers.rebuildAll`; plus ground,
screen and Atlas benches. **Nothing** covers `findSpotAnywhere`, `hasRoomToBuild`, `workTimeOf`,
`syncAlerts`, `TimedChanges.tick` or `FirstOpening.openPlace`.

---

## 2. Candidates, ranked by expected gain × safety

Every candidate below keeps iteration order, random draws (none of them moves a `Math.random`
call), event order and every stored field. The gate for each: `npm run bench -- --compare` exits 0
(same fingerprint in every scenario, `randomDraws` included, and the S8/S8L/S8F gates), the test
baseline unchanged.

### J1 — A station waiting for room re-scans the whole mat every tick (`findSpotAnywhere` has no failure memo). Biggest single risk to the player.

- **Code.** `src/systems/board/MatPlacement.js:501-541` builds every grid point of the mat at
  `ANYWHERE_STEP = 8` (`:484`; on the shipped 1920 × 1040 mat ≈ 26,000 `{x, y, d2}` objects), sorts
  them, then tests each with `legalIn`. The failure memo (`:371-397`) covers `findSpot` (`:419-445`)
  but not this scan. Reached **every tick** by:
  - `BoardRunner.js:892-895` (`tickFirstLane`: a station holding a finished cycle with `NO_ROOM`) →
    `hasRoomForTokenOutputs` (`:215-222`) → `Placement.hasRoomForProduct` (`Placement.js:235-242`)
    → `findSpotAnywhere`;
  - `BoardRunner.js:767` (the same for a second lane) and `:477` (`completeCycle`'s own check);
  - `BoardRunner.js:253-268` (`landWaitingOutput`, a station holding a made Token).
  `hasRoomForProduct` short-circuits only at the Token cap (`MatCap.canPlaceMore`), so the dear case
  is a mat **physically full for that type but under the cap of 128**: likely for 2 × 2 output
  Tokens late in a Region. 98 shipped recipes output a Token (`data/tokenRecipes.json`, read only).
- **Why hot.** Allocation of ~26k objects + an O(n log n) sort + up to 26k legality tests, per tick,
  for as long as the mat stays full. A stand-in of just the build and sort (no legality tests) takes
  **7.9 ms a call** in Node on this PC (`scratchpad/j/anywhere_standin.mjs`, measured on the stand-in,
  not the game). Reasoned: one such station puts the tick at ~8–15 ms (5–10× the 1.5 ms line), and a
  24 h catch-up with it waiting would play 86,400 scans: **minutes** on the progress bar.
- **Change.** Put the whole-mat scan's failure in the same memo as `findSpot`'s, under its own key
  (`anywhere|typeId|x|y|excludeId|siteOf`), with the same exclusions (no `plan`, not when
  `ctx.cannotMatters`). Optionally, for the success path (every Token a recipe or the Shop lands via
  `placeArrivalNear`, `Placement.js:182-193`, which pays the scan once per landing): sort a
  `Uint32Array` of indices by `(d2, index)` over parallel typed arrays instead of 26k objects.
- **Same work.** The memo is exact by the argument the file already makes for `findSpot`: the scan
  reads only membership, the move journal, step plans, the Mat Tuner (mat size included), the
  registry, the recipe list and the ground, all in `roomVersion()`'s stamp (`:381-388`), and any
  change empties the memo; a failure draws nothing and changes nothing. The typed-array sort visits
  candidates in exactly the order of the stable object sort (ties by insertion index), so the first
  legal candidate is the same.
- **Bench.** No scenario exercises it (S7's waiters are a Forest, which uses `findSpot`, and a
  Foundation, which uses `forceSpot`). Write a `bench:micro` case (a packed mat, a 2 × 2 output
  type, repeat calls) and propose a new engine scenario "station waiting for room under the cap"
  (added under `meta.addedScenarios`, so no existing work changes).
- Size ~15 lines, 1 file. Risk **low** (copies an existing, tested memo rule). Confidence: high on
  the path and the per-tick repetition; the ms figure is a stand-in, **reasoned, not verified** in
  the game.

### J2 — A Foundation waiting for room runs the push solver every tick (`hasRoomToBuild`)

- **Code.** `BoardRunner.js:885-889` (and `:467`) → `Foundations.hasRoomToBuild`
  (`Foundations.js:44-52`) → `FixedTokens.unpushableIds` (`FixedTokens.js:113-120`, a walk of every
  Token and a new id array) → `MatPlacement.forceSpot` (`:580-595`: `new Set(fixedIds)`, `isLegal`
  building a full search context, then `relax` (`:751-…`) building a body object for **every Token
  on the mat**, then the memoised `findSpot`).
- **Why hot.** O(N) allocations per tick while the Foundation waits. **Measured on S7** (38 Tokens):
  forceSpot 30.2 µs + relax 12.0 µs a tick of 260 µs (≈ 12–16 %, profile pass). Reasoned: ~3× that
  on a 130-Token mat; in a 24 h catch-up ≈ 86,400 × 0.1 ms ≈ 9 s on top of 19 s.
- **Change.** Remember "no room to build" per `(instance.id, typeId, point)` while `roomVersion()`'s
  stamp is unchanged, and only when neither the build type nor any Token on the mat carries a
  `Cannot` (mirror `findSpot`'s `cannotMatters` exclusion: `relax` ends in
  `Restrictions.checkPlacement`).
- **Same work.** `forceSpot` reads the stamp's inputs plus the fixed set, which is derived from
  origin, type, `isPlanted` (origin + type + registry, `FixedTokens.js:40-46`) and the Hall: all
  membership/registry facts. No draw, no write on failure.
- **Bench.** S7 (the Foundation is its stated purpose). A micro case "hasRoomToBuild repeat on a
  packed mat". Size ~20 lines, 1–2 files. Risk **medium** (must get the Cannot exclusion and the key
  right). Confidence medium-high.

### J3 — Spawners: three counts and a full status object per spawner per tick

- **Code.** Every spawner at its cap is retried every tick by design (`TimedChanges` holds the clock
  full on HELD): `tryToSpawn` (`SpawnerSystem.js:~330`, **measured 6.0 / 8.6 / 17.0 calls a tick on
  S2 / S3 / C240**), an enemy camp's `idleWhile` → `isFullEnemyCamp` → `countsOf` again, then
  `syncAlerts` (`:534-560`) → `spawnerStatus` (`:425-…`) per spawner, which builds
  `{...countsOf(), familyLabel, intervalMs}` and spreads it again into the result, `familyLabel` (a
  registry read), `missingUpkeep` (`:301-305`: `upkeepOf` → a Map, an array, `filter`, `map`), plus
  per tick `new Set()` (`live`), `[...alerts.keys()]` and `[...noRoom]` copies.
- **Measured.** S3: `syncAlerts` 4.3 %, `tryToSpawn` 5.4 % of the tick; C240/C256 TimedChanges is
  30–31 % of the tick, spawners being most of it.
- **Change.** (a) `syncAlerts` asks a lean `alertOf(instance, def)` that walks the same four checks
  in the same order (count ≥ cap → none; mat full; missing upkeep; noRoom) and returns only the alert
  and `needs`; skip the two trailing copy loops when `alerts`/`noRoom` are empty. (b) Keep
  `upkeepOf(def)` per def (keyed on `registryVersion()`, as `familyOf` is). (c) Optional: remember
  `countsOf` per spawner on `(membershipVersion, tetherVersion, moveCount, registryVersion)`, so the
  three asks in one tick cost one.
- **Same work.** Same predicates, same order, same `SPAWNER_ALERT_CHANGED` publishes; none of it
  draws (`pickWeighted` runs only after every HELD check). `countNear` reads `neighbourIds`, which is
  keyed on layout, so the memo key must carry the move count.
- **Bench.** S2, S3, C240, C256 (C240's 17 spawner calls a tick). Micro case "syncAlerts with 14
  spawners". Size ~40 lines, 1 file. Risk **low** for (a)(b), **medium** for (c).

### J4 — Timed changes walk every Token every tick with redundant lookups; the Guild Hall rebuilds its star lines every tick

- **Code.** `TimedChanges.tick` (`TimedChanges.js:473-504`) per Token: `getTokenById`,
  `Demolition.isMarked`, `PassiveProduction.advance` (`PassiveProduction.js:113-135`: `getTokenType`,
  then `isGuildHall(instance)` (`MatCap.js:25-27`), which looks the type up again), then `advance`
  (`:360-435`) → `activeHandlers` (`:338-347`: `getTokenType` a third time, `registryVersion()`, a
  Map lookup). For a Token whose type has `respawn` (shipped veins and trees; **not** the bench
  fixtures, `bench/fixtures.mjs:47-64`) `activeHandlers` also allocates `plan.fixed.slice()` and runs
  two `applies` every tick (`:343-344`). On the Guild Hall, `PassiveProduction.advance` runs
  `linesOf` (`:64-79`: a Map, `authoredStars()`, `hallLinesOf` over every star with its held rank,
  another Map and array) and `lapMs()` (a guild-aggregator resolve) **every tick**, to pay once every
  10 minutes.
- **Measured (S3 profile).** `hallLinesOf` 1.7 %, `isGuildHall` 0.9 %, `activeHandlers`/`planOf`
  2.8 %, `PassiveProduction.advance` 4.1 % inclusive.
- **Change.** Look the type up once and pass it down (`PassiveProduction.advance(instance, delta,
  def)`, `isGuildHall` test as `typeId === 'token_guild_hall' || def?.isGuildHall`). On the Hall,
  test "pays anything" cheaply (any trickle line, or any held star rank with lines, early exit, no
  Map), advance the clock, and build `linesOf` only when `laps > 0`. In `activeHandlers`, keep the
  resting rows' answer without a slice when none applies (return `plan.fixed` itself).
- **Same work.** The clock writes (`clocks.passiveMs`, `delete clocks.trickle`) stay behind the
  same "has lines" condition; `linesOf` is pure; the handlers list keeps the same order. No draws.
- **Bench.** S3/C240/C256 for the walk; the Hall part shows in every scenario (bench_hall is a Hall
  with no stars held, so it pays `hallLinesOf` over the authored sky and gets nothing). The respawn
  slice shows only on shipped content (no scenario). Size ~30 lines, 3 files. Risk **low**.

### J5 — A worked Token's Work Time: three walks of each aggregator and five arrays a tick

- **Code.** `tickFirstLane` → `TileModifiers.workTimeOf` (`TileModifiers.js:1023-1025`) →
  `resolveAxis` → `collectAxis` (`:907-951`): per aggregator `getFlat`, `collectMultipliers`,
  `collectPercentages` (`ModifierAggregator.js:198-240`), each its own `_forEachMatching` walk with a
  fresh closure, then `buckets` with three spread arrays; `heroContributions` (`:1146-1163`) adds a
  `sums` object, two arrays, `usedToolStatements` and `LiveEffects.modifierStatements` (a `filter`
  each call). `_isParentOf` lower-cases two strings per non-matching modifier.
- **Measured (S3 profile).** `collectAxis` 5.2 % inclusive (4.2 % from `workTimeOf`), of which
  `heroContributions` 2.0 %. 7 worked Tokens → ≈ 5.6 µs per worked Token per tick.
- **Change.** (a) Fast path: when neither aggregator `hasType(effectType)` and the hero adds nothing,
  return `base` as `applyThreeBucket` would; (b) one `collectBuckets(effectType, category, trace)`
  walk on `ModifierAggregator` filling flat/multipliers/percentages together; (c) concat only
  non-empty parts.
- **Same work.** Each bucket keeps its contributions in the same order, so every float sum is
  bit-identical (`applyThreeBucket` sums in array order, `ModifierAggregator.js:68-72`;
  `combineMultipliers/Percentages` return 1 for empty, and `base*1*1 === base`). Traces (the effect
  breakdown) keep their order per bucket; check `explainAxis`'s trace order is per-bucket in callers
  before merging walks, or keep the three-walk path when `trace` is given. Do **not** memoise the
  final Work Time: a carried effect can lapse mid-cycle with no event (`TileModifiers.js:1155-1158`),
  so a memo would be a behaviour risk.
- **Bench.** S2/S3 (every worked Token), all `resolveAxis` callers (completeCycle, Flags). Micro
  case "workTimeOf on a worked Token". Size ~50 lines, 2 files. Risk **low-medium** (trace order).

### J6 — Per-Token allocations on every unstaffed or inert Token

- **Code / measured (S3 profile).**
  - `Flags.skipsOf` returns a fresh `[]` when a Token has no skips (`Flags.js:402-404`); the runner
    asks it twice per unstaffed workable Token per tick (`hasFixableSkip` `:427-429`, then via
    `setAlert(..., hasToolSkip)` `:437-440`, from `BoardRunner.js:1114-1119`): **2.1 %**.
  - `BlockUpkeep.costedStatements` (`BlockUpkeep.js:22-24`) `filter`s the type's statements into a
    new array for **every Token every tick** (`statementsOf` itself hands a fresh `[]` for a Token
    with none): **1.6 %**. For Tokens that do have upkeep, `upkeepState` (`:41-49`) also runs a
    regex over every key every tick.
  - `StationRecipe.workConfigOf` (`StationRecipe.js:247-264`) spreads `{...def.config,
    skillRequired}` every tick for a station whose recipe asks a higher level, and `selectedRecipe`
    `find`s in the pool: **1.7 %**.
- **Change.** A shared frozen empty array from `skipsOf` (callers only `.some()` it; tests compare
  with `toEqual([])`, which a frozen `[]` passes; no UI caller: `grep skipsOf src cms`); keep the
  costed statements per def (WeakMap, validated by the `statements` array's identity and length) and
  run the retired-key sweep once per instance (mark it done); keep the raised config per
  `(def.config, level)` in a WeakMap.
- **Same work.** Pure reads; no draw; returned objects are read, not mutated (check `workConfigOf`'s
  callers before sharing the object: grep shows reads only, but confirm in the build).
- **Bench.** S3 most (≈300 Tokens, 7 worked), C240/C256. Size ~25 lines, 3 files. Risk **low**.

### J7 — `BoardState.board()` is asked hundreds of times a tick

- **Code.** `BoardState.js:44-63`: seven identity/type checks per call. The runner's loop calls it
  through `getTokenById` (`:430-433`), `workerOf` (`:768-773`: `board()` then `heroOfInstance` →
  `flagRuntime()` → `board()` again), and every `Flags.rt()`/`skipsOf` (`Flags.js:100`).
- **Measured.** S3 profile: `board()` **4.1 % self** (plus a second copy at 0.7 %).
- **Change.** In `BoardRunner.tick`'s loop (`:1028-1142`), read the tokens map and the flag runtime
  once per tick and test membership as `tokensMap[id]`; give `workerOf` an internal variant taking
  the runtime. Keep `board()` itself as it is.
- **Same work.** Identical answers as long as the board object is not replaced mid-tick; nothing in
  the loop replaces it (travel and load happen outside the tick: `Atlas.travel`, `SaveManager`), but
  that is the claim to verify (grep for `state.board =` reachable from a cycle's rules).
- **Bench.** S3/C256 (per Token). Size ~15 lines, 2 files. Risk **medium** (a hidden mid-tick board
  swap would read stale). Confidence medium.

### J8 — Inert Tokens pay the whole per-Token guard chain

- **Code.** `BoardRunner.js:1028-1105`: a Token with no `config` (Hall, buffs, spawners, Forests,
  decorations: most placed non-stations) still pays `getTokenById`, `getTokenType`, `workerOf`,
  `tickUpkeep`, `isInHand` ×2, `Shrines.burn`, `tickCooldowns`, `waitingOutput`, `isEnemyToken`,
  `isMarked`, `workConfigOf` before `if (!config) continue`.
- **Change.** A per-type "inert" flag (no config, no costed upkeep, not a shrine, not an enemy, keyed
  on `registryVersion()`), checked after the demolition test and after `tickCooldowns` (cooldowns and
  upkeep live on instances and must still run), skipping the rest.
- **Same work.** Only checks that cannot pass for such a type are skipped; the carry-map writes in the
  in-hand branch (`:1062-1063`) are never read for a Token with no cycle. Needs care: a Token marked
  for demolition gets `DEMOLITION_CONFIG` (`StationRecipe.js:248`), so the flag must sit after
  `isMarked`.
- **Bench.** S3 (200 placed), C240/C256. Gain reasoned at 1–3 %. Risk **medium**. Confidence medium.

### J9 — Events published with nobody listening; the publish closure

- **Code.** `EventBus.publish` (`EventBus.js:84-108`) creates a closure per publish (`subs.forEach`).
  `board:progress` is built for every worked Token every 3rd tick (`BoardRunner.js:948-956`,
  `:716-722`, `:786-792`) and has **no engine listener** (grep: only `ui/` subscribes, all
  `UI_LISTENER`; `TokenBubbles.jsx:154`, `TokenCard.jsx:781`, `fightWatch.js:592`), so during a
  catch-up's quiet bus and the first opening every payload is garbage.
- **Change.** `for (const cb of subs)` (same live-iteration semantics as `Set.prototype.forEach`);
  in `BoardRunner.tick`, compute once per tick whether `PROGRESS` would be delivered (subscribers on
  the current bus mode, or `logEnabled`) and fold it into `publishProgress`.
- **Same work.** No engine state is touched by these publishes; `logEnabled` keeps the dev log
  identical. Gain **small** (< 1 % reasoned; S7 has 11.6 progress events a tick). Risk low.

### J10 — `serializeJson` uses a replacer function (the save path)

- **Code.** `GameState.js:116-131`: `JSON.stringify({version, savedAt, state}, replacer)`; the
  replacer is called for every key in the save and only ever changes `state.heroes` and
  `state.meta`. A replacer turns off V8's fast stringify path.
- **Change.** Build `{ version, savedAt, state: { ...state, heroes: stripped, meta: {...meta,
  lastSavedAt} } }` (spreading keeps key order, the two keys stay in place) and stringify with no
  replacer.
- **Same work.** Byte-identical output (assert it in a test against the current function on a real
  save). **Measured** today 0.2–0.4 ms for 37 KB (T-353): the gain is real in ratio (reasoned ~2×)
  but small in absolute terms until saves grow with Regions. Risk low.

---

## 3. Work that could be skipped while nothing can change

| Where | What runs every tick | Could skip when | Notes |
|---|---|---|---|
| `findSpotAnywhere` (J1) | whole-mat scan for a waiting station | room stamp unchanged | biggest |
| `hasRoomToBuild` (J2) | push solver for a waiting Foundation | room stamp unchanged, no Cannot | S7 |
| `tryToSpawn` at cap (J3c) | 6–17 calls a tick, by design | the spawner's count inputs unchanged | no draw before HELD |
| `syncAlerts` (J3) | every spawner's status | (no safe stamp: reads the Bank and floor) | trim instead |
| Guild Hall Passive Production (J4) | star lines rebuilt | until a lap completes | |
| `TileModifiers.refreshLiveFilters` (`TileModifiers.js:378-389`) | `readsLiveStateAnywhere` → `aimedModifiers().some(readsLiveState)`, each `filtersOf` a `filter` | the aimed list's identity unchanged | no shipped Token carries a live filter (`charges_below`/`worked`/`carrying`: 0 hits in `data/*.json`), so the expensive per-Token `liveKeyOf` string pass never runs today; only this gate does |
| Inert Tokens in the runner (J8) | the guard chain | type has nothing to tick | |
| `SpriteLayer.tick` (`SpriteLayer.js:607-650`) | `[...list]` copy each tick; with the floor over its cap a full `sort` each tick; three `SettingsManager.get` path reads | floor empty (already returns) / no sprite has `absorbAt` | `sprite_layer` is 2–9 µs a tick: low value |
| `RegenSystem.tick` (`RegenSystem.js:51-95`) | `ConsumptionSystem.tryEat` for every idle hero not in `mealWait`, every tick | — | 2–7 µs a tick: low value |
| `WoundedSystem.tick` | `getHeroesByStatus('wounded')` filter each tick | no wounded hero | < 1 µs |
| `EnemyMotion.attachUntethered` + `rehomeOrphans` | called twice a tick: `BoardRunner.js:976-977` and `EnemyMotion.js:256-257` | — | both are memo hits; dropping the second call could move an adoption one tick later (a camp that arrives in `TimedChanges` this tick): **not** an optimisation, see TC3 |

**Catch-up loop overhead** (`CatchUp.js:515-541`): per step only `GameClock.advance`,
`performance.now()` and `runHandlers` (7 handlers in try/catch closures, each asking
`GameState.getIsInitialized()`): sub-microsecond against 220–540 µs of game work a step. Per slice
(50 ms): one `CATCH_UP_PROGRESS` publish and a `MessageChannel` yield. **Nothing in the loop itself
is worth optimising; the catch-up is the tick.** What is per-step overhead inside the tick during a
catch-up: the unheard event payloads (J9), `syncAlerts`' per-step status objects (J3; its
`SPAWNER_ALERT_CHANGED` has only UI listeners, so it publishes into a quiet bus), and the display-only
rate tracker (`ItemRateTracker` → `rollingRate.record`, `rollingRate.js:34-41`, an entry and a prune
per Bank change; it must keep recording, since its window after the catch-up is read).

**First opening** (`FirstOpening.js:44-61`): 900 × (`TimedChanges.tick` with `opening` +
`FishingSpots.tick`) on a quiet bus. Per step it walks every Token (J4's walk) but skips Passive
Production and `syncAlerts` (`TimedChanges.js:493, 499`). Its cost is dominated (reasoned) by the
spawns themselves: each spawn bumps membership, which drops the token list, the census and the
neighbour caches. **Not measured anywhere**: propose a `bench:micro` case for `openPlace` on a fresh
fixture Region (no such case exists; `atlasWorld.bench.js` measures `Atlas.settle`, not travel).

---

## 4. Suggested measurement additions (for the director's bench windows)

1. `bench:micro`: `findSpotAnywhere` on a mat with no room for a 2 × 2 (first and repeat call);
   `Foundations.hasRoomToBuild` repeat on S7's board; `workTimeOf` on a worked Token;
   `SpawnerSystem.syncAlerts` with ~14 spawners; `TimedChanges.tick` over 300 Tokens with and without
   `respawn` types; `FirstOpening.openPlace`.
2. A new engine scenario "station waiting for room under the cap" (added on its own under
   `meta.addedScenarios`): today no scenario would show J1, the largest per-tick hazard found.
3. Re-run `node bench/catchup/page.mjs --hours=24 --modes=catchup --scene=enemies80` (and cap256):
   the 35.6 s enemy figure predates enemies standing still.
4. Each candidate: `npm run bench -- --compare` (work identical, exit 0) and the scenario named;
   J1/J2 need their micro cases since no scenario's timing moves for them.

---

## 5. Ticket candidates (not optimisations)

- **TC1 (docs).** `docs/reference/PERFORMANCE.md:193-202` (engine baseline table, 2026-10-07: S7
  1.909 ms / 189 Tokens) disagrees with `bench/baseline.json` (2026-12-05: S7 0.221 ms / 38 Tokens;
  C240, C256, FS missing from the table). Also `:1393` and `:1496` describe wandering enemies, gone
  since ce9cb2a2c. And `docs/reference/ARCHITECTURE.md:139,144-156` cite `BoardRunner.js:469`,
  `:478`, `:83` etc.; today `tick` is at `:965`, `PROGRESS_EVERY` at `:100`.
- **TC2 (perf bug the player can feel).** J1 itself, if not taken as a clean-up: a station whose
  Token output has no room on a mat under the cap costs a whole-mat scan per tick (reasoned
  ~8–15 ms) and per catch-up step.
- **TC3.** `EnemyMotion.attachUntethered`/`rehomeOrphans` run twice per tick (`BoardRunner.js:976-977`,
  `EnemyMotion.js:256-257`). Removing either changes when an orphan is adopted within a tick (work
  change): only with a ruling.
- **TC4.** Running `syncAlerts` once at the end of a catch-up instead of every step would save its
  per-step cost, but `markIfNoRoom` → `RoomWait.tell` publishes `NO_ROOM_WAIT` (possibly heard by the
  away summary's news) at a different moment: a display change, needs a ruling.
- **TC5 (bench coverage).** The bench fixtures have no `respawn` types, no Hall stars held, no
  station with a Token output and no live filters: four shipped-content paths (J4's slice, J4's Hall
  lines, J1, the live-filter pass) are invisible to the gate's timings. Worth a fixture or two.
