# Tabletop Guild — Architecture

**Status:** reference, the map of the code **as it is** on `main` (v0.8.0, save schema 0.8.2).
**Checked against code:** 2026-12-13 on the clean-up pass (branch `cleanup/1213-docs`, from
`3decfa514`): every path, name and count re-read, the sizes and the module graph re-measured.
Every claim below carries a `path`, a function name or a `path:line`; where something was reasoned
rather than read, it says **unverified**. Code wins if this document disagrees; fix the document.

Read this before reviewing or optimising. Many comments and older docs in this repo describe
machinery that is gone (§8); `CLAUDE.md`'s rule holds: a comment is a hypothesis, not evidence.

---

## 1. One-screen summary

```
Tauri window (src-tauri/, Rust)    save files, save-on-close, "window minimised" signal
 └─ WebView2 page: index.html → src/main.jsx
     ├─ Engine (src/systems, src/state, src/config)
     │    GameLoop: setInterval every 100 ms → 7 tick handlers, fixed order
     │    → mutate GameState.state IN PLACE → EventBus.publish(...)
     ├─ React UI (src/ui)
     │    reads GameState through hooks/subscriptions; Tokens, heroes, flags are DOM elements
     │    positioned on a free playmat; walkers move by CSS transform transitions
     ├─ Mat drawing clocks (ui/components/board/frameClock.js)
     │    10-a-second step for the work bars, per-sprite due times for animation frames;
     │    paused while the window is hidden or minimised (the tick keeps running)
     └─ Canvases: ground picture (TerrainCanvas, rebuilt only on change), ambient life (8/s),
          loot particles (only while flying), world map (painted in a Web Worker)
```

| Layer | One sentence |
|---|---|
| **Tauri shell** | A thin Rust host: one copy at a time (the single-instance plugin: a second launch brings the open window forward), eight save-file commands, a save-before-close handshake and a minimise event for the page (`src-tauri/src/lib.rs` `run`, `src-tauri/src/saves.rs`). |
| **Engine tick** | `GameLoop` runs registered handlers on `setInterval(…, 100)` (`src/systems/core/GameLoop.js:28`, `src/config/loopConstants.js:7`); seven handlers are registered, all in `EngineBootstrap._registerTickHandlers` (`src/systems/core/EngineBootstrap.js`). |
| **State** | One mutable object, `GameState.state`, owned by a singleton facade (`src/state/GameState.js`); its shape is `INITIAL_STATE` (`src/state/StateSchema.js:109`). |
| **Content** | `data/*.json` is bundled at build time by `import.meta.glob` (`src/config/DatabaseManager.js`) and turned into registries in `src/config/registries/`. |
| **Event bus** | One singleton pub/sub (`src/systems/core/EventBus.js:167`) with event names declared in two catalogues (`src/systems/core/engineEvents.js`, `src/systems/board/boardEvents.js`). |
| **React UI** | Mounted once after art preload (`src/main.jsx:104-117`); root component `src/ui/ReactRoot.jsx`. |
| **Drawing** | DOM elements per Token/hero (`src/ui/components/board/MatBoard.jsx`), a few canvases, and shared clocks that pause when the window is hidden (`src/ui/drawingPause.js`). |
| **Title's live mat** | A second page, `landing.html` → `src/landing.jsx`: a throwaway game in memory, played by the real engine behind the title (`src/systems/landing/LandingScene.js`), in a frame of its own (`ui/components/title/landingSceneHost.js`); its first import (`src/landingGuard.js`) refuses every storage write. |

Boot order (`src/main.jsx`): settings load (`:61`), SaveManager init (`:63`), save files
read (`:65`), `EngineBootstrap.init()` wires every engine subscription and the tick handlers
(`:95`), the drawing pause is installed (`:101`), React mounts once art, sprite effects and save
files are ready (`:104-117`). **The loop does not start at boot**: it starts when a save slot is
opened (`EngineBootstrap.startSlot` → `openSlot` → `onSlotSelected` → `GameLoop.start()`,
`src/systems/core/EngineBootstrap.js`), called from the slot screen
(`src/ui/ReactRoot.jsx:97`).

---

## 2. Module map

Sizes are non-test `.js`/`.jsx` lines on 2026-12-13. `src/` holds **133,753** such lines in 726
files outside `src/tests/` (1,029 files, ~230k lines, live in `src/tests/`, 979 of them
`*.test.js`). "Depends on" is the top folders by import count from `npm run depcruise` (JSON
output, about 745 modules and 4,520 edges).

| Folder | Files / lines | Owns | Entry file(s) | Depends on |
|---|---|---|---|---|
| `src/main.jsx` | 1 / 139 | Boot sequence (§1). | — | systems/core, ui |
| `src/landing.jsx`, `src/landingGuard.js`, `src/systems/landing/` | 3 / 698 | The title's live mat (§1): its page's boot, its storage guard, the scene (`LandingScene.js`). | `landing.jsx` | systems/board, config, core |
| `src/config/` | 79 / 14,000 | Content registries (`registries/`, 53 files), tuning tables, combat numbers (`FormulaRegistry.js`), the Hall upgrade web (`guildUpgrades.js`), the mat's dev tuning stored in localStorage, read only in dev and perf builds (`matTuning.js`). | `DatabaseManager.js`, `registries/tokenRegistry.js`, `registries/itemRegistry.js` | systems/effects (9 edges), systems/atlas (3) — see §7 |
| `src/i18n/` | 1 + `en.json` / 72 + 1,214 | On-screen strings, `t()`; every `*.json` beside it is a language (`src/i18n/index.js:5-8`). | `index.js` | utils |
| `src/state/` | 2 / 482 | The save's shape and validation (`StateSchema.js`), the live store and serialisation (`GameState.js`). | `GameState.js` | config, utils; nothing in systems (§7) |
| `src/utils/` | 7 / 739 | Logger, RNG, formatters, XP curve, sprite path resolution (`AssetManager.js`). | — | config (3 edges), i18n (1) |
| `src/systems/core/` | 45 / 8,971 | Loop, clocks, bus, saves, catch-up, settings, audio, content audits (`ContentAudit.js`, `lifecycleAudit.js`, `*Rule.js`). | `EngineBootstrap.js`, `GameLoop.js`, `SaveManager.js`, `CatchUp.js` | config, effects, board, utils |
| `src/systems/board/` | 90 / 21,634 | The playmat: Token storage (`BoardState.js`), placement rules and geometry (`Placement.js`, `MatPlacement.js`), hero orders (`Flags.js`), walking (`HeroMotion.js`, `EnemyMotion.js`), Summoned workers (`Summons.js`), work cycles (`BoardRunner.js`), modifier caches (`TileModifiers.js`), combat on the mat (`BoardCombat.js`), timed changes and spawners (`TimedChanges.js`, `SpawnerSystem.js`), planting on Farmland (`Planting.js`, its reads in `plantingState.js`), loot sprites (`SpriteLayer.js`). | `BoardRunner.js` | config (198), effects, core, hero, state |
| `src/systems/effects/` | 11 / 4,341 | The statement grammar (`statements.js`), its text (`statementText.js`), modifier math (`ModifierAggregator.js`), live statuses (`LiveEffects.js`), content id migrations. | `statements.js`, `LiveEffects.js` | config |
| `src/systems/hero/` | 21 / 2,429 | Hero records (`heroRecord.js`, the one raw roster lookup), generation, regen, skills, consumption, rehydration. | `HeroManager.js` | config, effects, core, board |
| `src/systems/combat/` | 10 / 1,892 | Attack resolution and the combat maths (`CombatFormulas.js`), loot rolls, wounded clock, defeat penalties. | `CombatProcessor.js`, `WoundedSystem.js` | config, board, hero, core |
| `src/systems/equipment/` | 7 / 754 | Gear and tools held by heroes, breakage, starter tools. | `EquipmentManager.js` | config, hero, core |
| `src/systems/inventory/` | 7 / 967 | The Bank: add/remove, tabs, rate tracking; the guild's coins (`Coins.js`). | `InventoryManager.js` | config, core, utils |
| `src/systems/atlas/` | 18 / 8,398 | Regions and travel (`Atlas.js`), Region generation from map ingredients (`Budget.js`, `Layout.js`, `WaterShapes.js`; a world place's ground by the terrain shares, `GroundMaker.js` and `FineGround.js`), the Starter Camp. | `Atlas.js` | config, board, core |
| `src/systems/world/` | 13 / 2,378 | The run's hex world map: rings 0 to 3 generated at a new game, each place past them when it comes into sight, as the whole world would hold it (`generate.js` `generateFarCells`, `Settling.js` `growWorld`); settling cells (`Settling.js`). | `World.js` | config, atlas, core, hero |
| `src/systems/progression/` | 10 / 3,084 | Guild Hall upgrades (`GuildUpgradeManager.js`), the collection log (`collectionLog.js`), Science's mastery (`Mastery.js`, `masteryLevels.js`), and **`ledger/`** (`engine.js`, `plan.js`): the Encyclopedia's reach engine, which the CMS's economy simulator (`cms/src/engine/ledger/`) also uses (§2.1). | `GuildUpgradeManager.js`, `ledger/engine.js` | config, effects, core, world, atlas (`TerrainMap`, for where an event's fishing spot may land) |
| `src/systems/quests/` | 6 / 750 | The lesson reports (`QuestManager.js`: the engine events Limes's lessons count); Limes the guide: its save section (`LimesGuide.js`), its lessons (`lessonPlan.js`, progress in `LimesLessons.js`) and every word it says (`limesText.js`, the Guidebook's in `guidebookText.js`). | `QuestManager.js` | core, config, board |
| `src/systems/events/` | 1 / 341 | Events (brief 640): the guild clock that lands a rich node or a buff Token on the mat every 45 to 75 minutes of play (a random wait drawn as each starts and saved, `state.events.waitMs`, so a reload, a catch-up or travel keeps it), drawn from `data/events.json` (`config/eventTable.js`, `registries/eventRegistry.js`). An event Token's way out lives in `board/EventTokens.js` and one `TimedChanges` row (`event_time_up`). Off until `main.jsx` turns it on (`EventClock.setEnabled`): the tests and the bench play without events. What the player sees is UI only: the arrival (`ui/components/board/fx/eventArrival.js`, on `EVENT_LANDED`), the `event` banner (`notifications/routing.js`) whose click asks `UI_EVENTS.SHOW_ON_MAT` (`ui/hooks/useShowOnMat.js`). | `EventClock.js` | board, config, state |
| `src/systems/notifications/` | 6 / 1,582 | Banners and item stubs as small module stores; `routing.js` decides where each engine event goes. | `routing.js` (wired by `core/NotificationSubscriptions.js`) | config, board, core |
| `src/ui/ReactRoot.jsx` + root files | 2 / 526 | Root component; `drawingPause.js`. | `ReactRoot.jsx` | ui/components (42), hooks |
| `src/ui/components/board/` | 167 / 28,824 | The mat as drawn: `MatBoard.jsx`, `MatToken.jsx`, `MatHero.jsx`, `TerrainCanvas.jsx`, `AmbientLife.jsx`, the frame clocks, flags, bubbles, fx; the ground-picture painters and their look numbers (`terrain/`, §5.3); also the Guild Hall sky (`GuildHallBoard.jsx`, `HallSky.jsx`). | `Board.jsx`, `MatBoard.jsx` | systems/board, config |
| `src/ui/components/` (other) | 157 / ~23,350 | `atlas/` (the World Map and its screens, 3,198), `base/` (shared widgets, 3,651), `combat/` (3,159), `encyclopedia/` (3,117), `drawer/` (Bank, 3,448), `dock/` (hero bar, 2,374), `notifications/` (1,478), `limes/` (Limes the guide: `NavLimes.jsx`, the one Limes, in the navigation bar, with the open screen's tip on hover (`limesTips.js`) and his bubble; the gold outline; and `LimesLessonSpeaker.jsx`, which speaks the lesson step from him in the open screen's words), `hud/`, `nav/`, `title/`, `TestDashboard.jsx` (the QA panel). | — | config (136 edges), systems/core (58), i18n (54) |
| `src/ui/dev/` | 11 / 1,693 | The QA panel's actions (`qaTools.js`: give items, the heroes buttons, place a Token or enemy, clear the board), its Starter Camp tools (`starterCampDev.js`: open the start ground, save the mat) and the Atlas ground's eye-check scene (`atlasGroundScene.js`), the Perf HUD and stress boards (`perf/`). The panel renders in dev and test builds (`QA_TOOLS`, `src/config/buildFlags.js`; off in a ship build); the perf harness only in dev or perf builds (`src/main.jsx:124-126`). | `perf/perfHarness.js` | systems/core, systems/board, config |
| `src/ui/hooks/`, `dnd/`, `modals/`, `utils/` | 27/1,499, 4/1,099, 4/996, 15/1,424 | Store hooks (`useGameState.js`, `structuralShare.js`), dnd-kit wiring (`DndKit.jsx`, its drop-target geometry in `dropGeometry.js`), slot/settings/hero modals, hit-testing and loot flight helpers. | `hooks/useGameState.js`, `dnd/DndKit.jsx` | systems/core, ui/components |
| `src/styles/`, `src/tailwind.css` | 3 CSS files / 1,619 | Tailwind v4 plus hand CSS; 27 `@keyframes`. | — | — |

### 2.1 What the tooling says about dead code

- **knip** (`npm run dead-code`, config `knip.json`, 2026-12-13): **0 unused files**, **14 unused
  exports** (10 in game code: `ledger/engine.js` `oneOffFindOf`, `mastery.js`
  `MASTERY_LADDER_FILE`, `NotificationSystem.js` `info`, `hallStars.js` `HALL_STARS_FILE`,
  `consumableRule.js` three, `eventTable.js` `EVENT_KIND_CHOICES`, `renameTable.js` two; 2 in
  `bench/`, 2 in test fixtures), **7 duplicate exports** (one value under two names), 0 unused
  dependencies, 1 unlisted (`esbuild`, in one test), 1 unlisted binary (`dot`, used by
  `npm run depcruise:graph`). Exit code 1. Nothing was deleted.
- **knip's two blind spots, measured.** (1) `knip.json` makes every test file an entry, so a
  module used only by tests counts as used. (2) It does not scan `cms/`, and the CMS imports **92
  distinct game modules** by relative path (counted from `cms/src` and `cms/*.js`), so an
  export the CMS alone uses is reported unused. `npm run dead-code:strict` (`knip.review.json`)
  covers both: the CMS's entries in, the tests out.
- **Reachable from `src/main.jsx`** (`node tools/reachability.mjs`): 720 of the 726 non-test
  `src` modules. The 6 that are not:
  - The title's live mat, its own page's entry (`landing.html`): `src/landing.jsx`,
    `src/landingGuard.js`, `src/systems/landing/LandingScene.js`,
    `src/ui/components/title/LandingMat.jsx`.
  - Loaded another way: `src/ui/components/atlas/worldPicture.worker.js` (a Worker made with
    `new URL(…)`, `src/ui/components/atlas/WorldMap.jsx:121`).
  - Read only by a test: `src/ui/components/base/textSizes.js` (the kit's text sizes,
    `TextSizes.test.js`).
  - CMS-only: none; the ledger's CMS half lives in `cms/src/engine/ledger/`.
    Candidates for the review, not verdicts.

---

## 3. The tick

### 3.1 How time advances

- **Wall clock → delta.** `TimeManager.update()` reads `performance.now()`, floors the delta at
  0 and clamps it to `MAX_TICK_DELTA_MS` = 1000 (`src/systems/core/TimeManager.js` `update`,
  `src/config/loopConstants.js:23`); the clipped remainder is parked as overflow
  (`overflowMs`).
- **The loop.** `GameLoop.start()` calls `setInterval(() => this.tick(), 100)`
  (`src/systems/core/GameLoop.js:28`). Each `tick()` takes the delta, publishes `TIME_OVERFLOW`
  when there is overflow, then `runHandlers(delta)` calls every handler in
  priority order inside its own `try/catch` (`GameLoop.js` `tick`, `runHandlers`). Older notes say "TICK_INTERVAL"; it is
  `TICK_INTERVAL_MS` in code.
- **Game time.** `state.time.gameTimeMs` grows by each delta in the first handler
  (`EngineBootstrap._registerTickHandlers`). Rules that compare moments read `GameClock.now()`, which is
  `Date.now()` live and a stepped clock during a catch-up (`src/systems/core/GameClock.js`;
  `src/tests/RulesUseGameClock.test.js` lists who may use `Date.now()`).
- **Fast-forward.** `GameLoop.runHandlers(delta)` is public so the catch-up (§4.4) feeds the same
  handlers synthetic deltas.

### 3.2 What runs per tick, in order

All registered in `EngineBootstrap._registerTickHandlers` (`src/systems/core/EngineBootstrap.js`); every handler is skipped until
`GameState.getIsInitialized()`. No other code calls `GameLoop.onTick` (grep, 2026-12-13).
Order is pinned by `src/tests/TickHandlerOrder.test.js`.

| Pri | Handler | What it does |
|---|---|---|
| 10 | `time_tracking` | `gameTimeMs += delta`, `meta.totalPlaytime += delta`, and the active Region's `playtimeMs` (`Atlas.addPlaytime`), so the catch-up counts time away to the place the guild was on. |
| 20 | `live_effects` | `LiveEffects.tick`: accumulates delta and fires statuses for all bearers once every 3 s, counting down a status's ticks; nothing ends by time (an instance lasts for its fight, swing, attack or work cycle, and ends with it; timed effects are retired) (`src/systems/effects/LiveEffects.js` `tick`, `STATUS_TICK_INTERVAL_MS` at `src/config/FormulaRegistry.js:171`). |
| 30 | `regen_system` | Hero regeneration (`src/systems/hero/RegenSystem.js` `tick`). |
| 40 | `board_runner` | `BoardRunner.tick` (`src/systems/board/BoardRunner.js`), below. |
| 55 | `event_clock` | `EventClock.tick`: the event clock (held at zero while an event Token stands on the mat), and a landing when due. Does nothing while events are off (`EventClock.setEnabled`; off in the tests and the bench). |
| 60 | `sprite_layer` | Loot sprites on the floor (`src/systems/board/SpriteLayer.js` `tick`). |
| 70 | `wounded_system` | Wounded heroes' recovery clock (`src/systems/combat/WoundedSystem.js` `tick`). |

Inside `BoardRunner.tick` (`src/systems/board/BoardRunner.js` `tick`): an older save's untethered
enemies join their nearest camp, a gone camp's enemies the next camp of their kind, and an older
save's trees their Forest (`EnemyMotion.attachUntethered`, `EnemyMotion.rehomeOrphans`,
`Groves.attachUntethered`; `EnemyMotion.tick` runs the first two again)
→ `TimedChanges.tick` (growth, Fields, refills and regrowth, **spawners** — a spawner's turn is a timed
change, the `spawner` row of `TimedChanges.HANDLERS`; Farmland growing what was picked for it, the
`planting` row, which turns it into that Token, and a Field going back to its Farmland after its last
harvest, the `return` row (`Planting.js`: the pick takes the seeds at once, no hero works it, and a
demolition of either leaves the Farmland, `BoardRunner`'s demolition step asking `Planting.finishClearing`
before `Demolition.finish`); an event Token's way out, a buff's time up or a
rich node leaving after its hour, worked or not, is one more row, `event_time_up`, and a
fishing spot leaving when its stay is up, worked or not, one more, `spot_time_up`: the only rows that take a Token off the mat;
a Token that came during the tick starts its cycle owing the part of the tick before it came,
`TimedChanges.arrivalsThisTick`)
→ `FishingSpots.tick` (each fishing spot kind's arrival clock, saved as `board.spotClocks`; a spot lands on water of
its kinds, faster and more often within the reach of a Token with a spot-rate block, and a mat
with no water does nothing) → `AutoPicks.tick` (a Hideout or Laboratory with one option in reach
takes it) → `Flags.assign` (heroes keep, change
or find work) → `HeroMotion.tick` → `EnemyMotion.tick` (enemies stand still; it moves only an
enemy stepping to open space before a crowded fight) → `TileModifiers.refreshLiveFilters` → then
one pass over every Token on the mat: effect-block upkeep, a shrine burning down, trigger
cooldowns; a Token in the player's hand is paused (a fought enemy lifted ends its fight); a
station holding a Token it made with no room to put it starts nothing; enemies run
`BoardCombat.tickToken`; demolition; otherwise the work cycle (start, progress, completion), and a
Many Hands station's second recipe after it (`tickSecondLane`). `BOARD_EVENTS.PROGRESS` is
published only every 3rd tick (`PROGRESS_EVERY = 3`, `BoardRunner.js:99`).

Other timers that are not the tick: the autosave `setInterval` (default 10 minutes,
`SaveManager.startAutoSave`, `AUTO_SAVE_DEFAULT_MINUTES` in `src/systems/core/SettingsManager.js`), the
notifications fade timer (`src/systems/notifications/routing.js`), the banners' own leave timer
(`banners.js`), and the UI's poll clock
(`frameClock.onPoll`, one timer for every readout that re-reads the game on a clock, §5.4).

### 3.3 The event bus

- **One bus**: `EventBus` (`src/systems/core/EventBus.js`), a `Map<name, Set<fn>>`,
  synchronous delivery in subscription order, each callback in `try/catch` (`publish`). There
  is no queue and no batching on the bus itself.
- **Names, two catalogues**: `ENGINE_EVENTS` (43 names), `UI_EVENTS` (9), `NO_LISTENER` (3
  published, never subscribed) in `src/systems/core/engineEvents.js`; every declared name has a
  publisher; `BOARD_EVENTS` (43 names) and
  `ALERT` (26) in `src/systems/board/boardEvents.js`. Raw-string event names are refused by
  `EngineEventNames.test.js` and `BoardEventNames.test.js`. Counts are from importing the
  modules.
- **Who publishes**: `EventBus.publish(` appears 241 times outside tests: 211 in
  the engine (`systems`, `state`, `config`, `utils`), 23 in `src/ui` outside `ui/dev` (UI events
  and `audio:play`), 7 in `src/ui/dev` (the QA panel's `qaTools.js` 3, the stress boards'
  `stressScenarios.js` 4). The rule "the UI never
  publishes an engine event" except dev panels is in the header of `engineEvents.js` and enforced by
  `UiEventOwnership.test.js`.
- **Who subscribes**: `EventBus.subscribe(` 77 times in the engine and 94 in the UI (none in
  `ui/dev`), plus every `useGameState` call (about 30 sites in 19 files) and the per-Token switchboard
  (`src/ui/components/board/tokenEvents.js`: one bus subscription per event type, routed by
  `instanceId`, `subscribeBy`).
- **Quiet mode** for the catch-up: UI listeners subscribe with `UI_LISTENER`
  (`EventBus.js:13`, enforced by `UiListenersTagged.test.js`); `setQuiet(true)` delivers only to
  untagged engine listeners, except `HEARD_WHILE_QUIET` = `catch_up_started`,
  `catch_up_progress` (`EventBus.setQuiet`, `engineEvents.js:217`).
- **The "everything changed" event** is `GAME_RESET` (`engineEvents.js:46`), published after
  a new game or load (`EngineBootstrap.onSlotSelected`), a catch-up (`CatchUp.js`), travel
  (`Atlas.js`), and dev tools (`qaTools.js`, `stressScenarios.js`).

### 3.4 How engine state reaches React

The engine mutates `GameState.state` in place and announces it on the bus. The UI reads it five
ways:

1. **`useGameState(selector, events, filter, options)`** (`src/ui/hooks/useGameState.js:51`).
   The selector receives the `GameState` facade (its getters, `src/state/GameState.js:50-64`),
   not `state`. Listed events queue one microtask per burst; the
   result is compared before `setState`, and unchanged parts keep their identity
   (`shareEqual`, `src/ui/hooks/structuralShare.js`). The selector contract (return primitives
   or flat projections) is in the hook's header comment.
2. **`useTokenState` / `useTokenEvent`** (`src/ui/components/board/tokenEvents.js:141,113`): one
   Token's slice, woken only by events naming that Token.
3. **Direct `EventBus.subscribe` in components** (94 sites), often writing the
   DOM without React: walking heroes and enemies get their `transform` written straight from
   `HEROES_WALKED` / `ENEMIES_WALKED` (`MatHero.jsx` `useHeroFollow`,
   `MatToken.jsx` `useWalkerFollow`, in `src/ui/components/board/`).
4. **Module stores read with `useSyncExternalStore`**: ~30 files keep a module-level `Set` of
   listeners (banners `src/systems/notifications/banners.js:29`, item stubs
   `src/systems/notifications/itemStubs.js:52`, drag hints, order and support highlights, fight
   panel, map mode, dev draw switches, …; grep `const listeners = new Set()`).
5. **Direct reads**: 20 UI files import `GameState` (17 outside `ui/dev`) and read it imperatively (render-time reads,
   event handlers, polling intervals, §5.4).

**React contexts carry no game state**: `MatFitContext` (a number, `MatFitContext.jsx:18`), the
dnd contexts (`src/ui/dnd/DndKit.jsx:39-161`), two camera contexts in `ui/components/atlas/WorldCamera.jsx`,
`MasteryHiddenContext` (a flag, `LaboratoryCard.jsx`) and `TopBarMiddleContext` (the top bar's
middle width, `MatTopBar.jsx`).

**Re-renders per tick (measured, not re-run here).** `node bench/tick-commits.mjs`
(`bench/README.md`, its `node bench/tick-commits.mjs` section) drives seeded ticks in the dev build and counts
React commits. Last recorded result, 2026-10-13, stress board S2: **0.57 commits and 3.89
component renders per tick**; a tick reaches React as one commit at most, and 48 % of ticks
commit nothing (`docs/reference/PERFORMANCE.md`, "P2-8 result"). UI work merged since may have moved
these numbers: **unverified**, re-run in a bench window.

---

## 4. State and saves

### 4.1 The shape

`INITIAL_STATE` (`src/state/StateSchema.js:109`) has these top-level sections: `meta`,
`heroes` (hero shape owned by `HeroGenerator`/`HeroRehydration`; a record carrying a `summon` block is a Summoned worker, ordered like a hero and refused by each hero-only path through `hero/summoned.js`), `inventory` (the Bank), `progress` (roster limit, Hall upgrade
ranks, the guild's coins, Science's mastery XP, the starter tools already given), `time` (`gameTimeMs`), `collection` (discoveries and counters), `ui` (pinned
stubs, unclicked knock-out and Bank Full banners), `board` (the active Region's mat, `createEmptyBoard`, `:24`), `events` (the
event clock, `{ clockMs, waitMs }`; the events themselves are Tokens carrying `instance.event`), `atlas`
(every Region; inactive ones hold a frozen board, `createRegionRecord`, `:65`), `guide` (Limes the
guide: his spot, the lessons switch, the lessons' progress), `world` (the
hex world, null before a world exists: the cells generated so far, rings 0 to 3 always and
past them those that came into sight; `wholeRings` 3 in a world made since, absent in an older one
that holds every ring). A board stores Tokens **by instance id at a mat
point** (`board.tokens`), heroes' orders in `board.flags`, floor loot in
`board.sprites`, each fishing spot kind's arrival clock in `board.spotClocks` (absent on an older
save's frozen Region board, which the load's back-fill does not reach, and read as empty). Player settings are **not** in the save: they live in localStorage under
`tabletop_guild_settings` (`src/systems/core/SettingsManager.js:7`).

### 4.2 Slots and storage

- **3 slots** (`SLOT_COUNT`, `src/systems/core/SaveSlotHelper.js:10`).
- **Browser and dev builds**: localStorage keys `tabletop_guild_slot_<n>` and
  `tabletop_guild_slot_<n>_backup` (`SaveSlotHelper.js`); each save rolls the previous
  one into the backup first (`SaveManager.save`), except while a "While you were away" summary is
  unanswered, when the backup holds the game as left (§4.4).
- **Desktop (Tauri) build**: one file per slot, `slot<n>.json` and `slot<n>.backup.json` in the
  app data folder's `saves/` (`src-tauri/src/saves.rs` `slot_path`, `saves_dir`), written whole via temp
  file and rename (`write_whole`). The page talks to it through `invoke`
  (`src/systems/core/SaveFiles.js` `tauriBackend`); the backend is active only in a non-dev build with
  `window.__TAURI__` (`detectBackend`).
- **When it saves**: autosave interval (`SaveManager.startAutoSave`), `beforeunload` in the browser
  (`installUnloadSave`), and in the desktop build a close handshake: the window asks the page to save, waits
  for the file, then closes; a failed save keeps the window open once, with its banner, and the
  next close goes through (`SaveManager.installCloseSave`; `saves.rs` `on_close_requested`,
  `close_after_save`, `cancel_close`).
- **Serialisation**: `GameState.serializeJson()` writes `{ version, savedAt, state }` with a
  `JSON.stringify` replacer, stripping each hero's runtime fields (`HERO_PROPS_TO_STRIP`), without
  deep-copying first (`src/state/GameState.js`).

### 4.3 The load path

`EngineBootstrap.startSlot(slot)` → `openSlot` → `SaveManager.loadSlot`:

1. Read the slot (file or localStorage), parse; unreadable or invalid → one retry from the
   backup (`loadDamaged`).
2. `migrateState` (`src/systems/core/SaveMigration.js`). **While the owner's switch is on, any save
   whose version is not exactly `GAME_VERSION` = `'0.8.2'` is refused** (`IncompatibleSaveError`,
   `StateSchema.js:16`): before the first public version reworks break saves on purpose. The switch is
   one constant, `REFUSE_OTHER_VERSIONS` in `src/systems/core/SaveSteps.js`, on until the owner turns it
   off at the first public version. **The carry-over rig** is built and waits behind it: the version
   steps, `SAVE_STEPS` in the same file (none yet), each taking a saved state of version `from` to the
   shape of version `to`. With the switch off, a save of an older version is carried by the chain of
   steps from its version to `GAME_VERSION` (`stepsFrom`), run in order on a copy, each stamping its
   version on `meta.version` (`carryForward`), before anything below; a version no chain reaches (an
   unknown one, or one newer than the game) is still refused. An update that reshapes the save moves
   `GAME_VERSION` and adds one step; `stepProblems` names a list that does not lead to `GAME_VERSION`.
   A save of this version runs no step: the same object goes on. The slot screen asks the same rule
   (`opensVersion`) and shows a save it refuses as an older version, with no Load
   (`SaveSlotHelper.getSlotInfo`'s `outdated`). Tests run the rig with the switch off
   (`SaveSteps.test.js`, `SaveCarryOver.test.js`), and real saves of each version are banked and
   loaded on every run (`SaveBank.test.js`; TESTING.md, "The save bank"). For a current
   save it first widens one made on the 12-step mat (no `meta.matSteps`) once, before the back-fill
   would stamp it: every point (Tokens, orders, floor loot, the Hall's spots, Limes's) moves 64 u right
   and each Region's stored ground grows by whole cells on both sides, its water and Stone records
   saying how far they moved (`dx`) (`src/systems/atlas/MatWidening.js`). Then it moves a field an older save holds under an old name to its new one
   (`RENAMED_FIELDS`: `collection.cardUseCounts` is now `cyclesByTokenType`), then back-fills missing keys two levels deep from `INITIAL_STATE`,
   lets go of a held mat from the retired arrival fight (`withoutHeldMats`), and renames a hero's
   portrait and icon from an old sprite name (a Summoned worker's come from content).
   A field no build has written since `GAME_VERSION` was set gets no clean-up here: no save that
   reaches it can hold one. Last, it follows the CMS's
   renames (`data/renames.json`, `src/systems/core/followRenames.js`): an item, Token or effect id
   the data no longer defines, renamed to one it does, is rewritten everywhere a save holds it.
3. `validateSaveData` (`StateSchema.js:275`).
4. `loadSavedState` (`src/systems/core/LoadedState.js`): `GameState.initFromSave` only
   stores the save; the helper then rehydrates each hero, their equipment modifiers and their carried effects' fight numbers (`LiveEffects.syncAggregator`), assigns
   flag colours, by static imports.
5. Bank normalised, shared gear copies reconciled, rate trackers cleared, autosave started, mat
   fitted to its current size (`MatResize.fitToMat`), then `GAME_LOADED`.
6. Back in `onSlotSelected`: `DiscoveryManager`, `AudioSystem`, `InventoryManager` init, the
   catch-up on load (§4.4), starter tools granted if missing, `GameLoop.start()`, then
   `GAME_RESET`, `HEROES_UPDATED`, `INVENTORY_UPDATED` (`EngineBootstrap.onSlotSelected`).

A new game: `SaveManager.newGame` (claims the slot in memory, writes nothing) →
`createDefaultGameData` (opening Bank, starter tools, Starter Camp Region, world, first hero,
modifier caches) → its one save, the finished opening (`onSlotSelected`). Settling a place
(`world/Settling.js` `settleCell`) likewise saves once, after the price is paid and the guild has
moved there: `Atlas.settle` and `Atlas.travel` take `save: false` for it. A Region the map wrote is
`unopened` until the guild first travels there: `Atlas.travel`, after `BOARD_SWAPPED`, then runs its
own clocks once (`board/FirstOpening.js`: 15 minutes of `TimedChanges.tick` with `opening` and
`FishingSpots.tick`, in 1 s steps, on a quiet bus, from a generator seeded by the Region's seed, the
new Tokens named after the Region), so it opens with its spawners full. No hero, fight, event, game
time, Passive Production, upkeep or growth cost runs in it. Its layout keeps a gap round every
Token and a spawner's ring clear (`Layout`'s `room`, `layoutInputs.mapRoom`), its trees laid as the
groves that plant them (`Cartography.withGroves`).

The Starter Camp Region's ground (`Atlas.createStarterRegion`): a camp file that names the start
ground (`ground: 'meadow_265'`, written by the QA panel's save when the mat is the start ground)
opens on the **start ground**, one Meadow stored whole in `config/startGround.js` (generated by
`docs/active/research/start_area/storeGround.mjs` from the owner's pick, never hand-edited, never
remade by the ground maker) and fitted to the mat's width as an older save is
(`atlas/StartGround.js`, `MatWidening.widenTerrain`); the same in every game, whatever the world
seed. A camp without it gets a ground grown round its Tokens (`StarterCamp.starterCampTerrain`).
The QA panel's **Open the start ground** (`ui/dev/starterCampDev.js`) makes a new Region on it to
lay the camp out on. The world reads the camp's Tokens, never its ground.

### 4.4 Catch-up after time away

`src/systems/core/CatchUp.js`. It plays missed time **through the real tick handlers**
(`GameLoop.runHandlers`, in `CatchUp.run`) in 1,000 ms steps, at most 24 hours, in slices of
~50 ms of work with a yield between them so a progress bar can draw (`CATCH_UP` in
`src/config/loopConstants.js:29-45`). While it runs: `GameClock`
runs from the save's `savedAt`, the bus is quiet, notifications are quiet, saving is suspended
(`enterQuiet`); at the end it saves once (unless `save: false`) and
publishes `CATCH_UP_FINISHED`, then `GAME_RESET` unless `reset: false`. Two entry
points:

- **On load**: `EngineBootstrap.catchUpOnLoad` plays from the
  loaded `savedAt` with `reset: false` (`onSlotSelected` publishes `GAME_RESET` itself
  once the loop has started). The untouched save is kept so the player can choose "Load as I
  left it" (`CatchUp.undoLast` → `SaveManager.restoreAndReload`); the kept save is let go only
  once its write-back succeeded, so a failed one can be tried again. A save written less than
  `CATCH_UP.SHOW_GAP_MS` (one minute) ago plays nothing (`minAwayMs`): the game resumes as saved,
  and every load that plays shows the summary.
- **Live gaps** (sleep, throttled background tab): the overflow from `TIME_OVERFLOW`
  (`CatchUp.js` `onOverflow`). A gap of a minute or more stops the loop and plays with the
  progress bar, first writing the game as it stands to the slot, dated when the gap began (so a
  window closed during the bar keeps it and the next load plays the gap again); a shorter one is
  played synchronously inside the tick that found it, in whole 1 s steps and without saving;
  under a second waits for more.
- `EngineBootstrap.startSlot` runs one start at a time: a second call while one is under way
  gets its promise (a double-click on Load).
- **An unanswered summary survives the page** (`src/systems/core/unansweredSummary.js`). From
  the end save of a catch-up that can be turned down until the player presses Return or Load as
  I left it, every save of the slot carries a mark in its envelope, beside `version`, `savedAt`
  and `state`: `unanswered: { since, check, result, earlier }` (`SaveManager.holdUnanswered`).
  The copy to go back to is the slot's backup (file or key), which after the end save is the game
  as left byte for byte; while the mark is held no save rolls it, and "Load as I left it" writes
  back without rolling. `check` is the copy's fingerprint: the next load reads the backup, and
  offers the undo only when it matches (`SaveManager.readUnanswered`); a mark in a save loaded
  from its backup is ignored. `CatchUp.slotLoaded` then re-arms the undo and publishes
  `CATCH_UP_OFFERED_AGAIN`, before the load's own catch-up, so a new time away that shows replaces
  the summary on screen and keeps the undo, as a second absence does live. Return saves at once
  without the mark (`CatchUp.keepCatchUp`), which rolls the copy away. The away page's X
  (`CatchUp.leaveForLater`) puts back both the save and the backup the load found
  (`SaveManager.loadedBackup`, read before the end save rolls it): a browser sets the backup key
  directly; the desktop build has no backup-only write, so `SaveFiles.writeSaveAndBackup` writes
  the old backup as the save, then the save rolling it into the backup.

The summary (items, level-ups, depletions other than enemies, wounds, breaks, fights, news) is counted from engine
events while it plays (`CatchUp.js` `startSummary`, described in the file's header).

### 4.5 Derived versus stored

| Derived at load or at runtime, never trusted from the save | Where |
|---|---|
| Hero `aggregator`, `className`, `traitName`, `level`, `_rev` (stripped on save) | `HERO_PROPS_TO_STRIP` in `GameState.js`, `hero/logic/HeroRehydration.js`; the aggregator's gear and carried effects in `LoadedState.js` |
| Hero `hp.max`, from the best combat skill on every load | `updateHeroMaxHp`, `HeroRehydration.js` |
| Roster limit, `inventory.maxSlots` and `inventory.maxTabs`, from upgrade ranks | `GuildUpgradeManager.recompute` on `GAME_LOADED` (`src/systems/progression/GuildUpgradeManager.js`) |
| the lesson step Limes is on, from `guide.progress.done` | `LimesLessons.currentStep` |
| Per-Token modifier caches ("tile aggregators") | `TileModifiers.rebuildAll` on `GAME_LOADED` and `BOARD_SWAPPED` (`BoardRunner.js` `boardInstalled`) |
| Which Token a hero's flag is working (only `workClaims` is saved) | `createEmptyBoard`'s `flags` and `workClaims` notes, and the `board` comment in `INITIAL_STATE` (`StateSchema.js`) |
| Settings, the mat's dev tuning | localStorage, per device (§4.1; `src/config/matTuning.js`, read only in dev and perf builds) |

Everything else in `GameState.state` is stored as is, including each inactive Region's whole
board.

### 4.6 The crash log

An uncaught error or unhandled rejection in the page, a render error a surface's `ErrorBoundary`
caught, or a panic in the desktop shell leaves a crash record: kind, message, stack, where,
`gameVersion`, time and the latest engine event names with how long before the crash each fired
(`src/systems/core/CrashLog.js`, installed at the top of `main.jsx`). The desktop build writes
`crash-<yyyymmdd-hhmmss-ms>-<kind>.json` beside the saves and keeps the newest 10
(`src-tauri/src/crashes.rs`, which adds `appVersion`; its panic hook writes a shell panic's file
itself, then tells the page, which adds its events with `crash_attach_events`). The browser and
dev builds keep the newest 5 under the localStorage key `tabletop_guild_crashes`. At most three
records a launch, one per message. The events come from a 128-slot ring inside
`EventBus.publish` (names and `performance.now()` only, never payloads), off unless `main.jsx`
turns it on, so the tests and the bench never pay for it. `CrashNotice` (beside the root
boundary) offers to save after a crash, through `saveAndConfirm` and only when the game passes
`validateSaveData` (`crashSave.js`), and at the next launch says once that a crash was recorded
and where, with the saves folder button. Home folders are cut out of every path; nothing is
sent anywhere. The QA panel's shell panic (`crash_test_panic`) is in dev and test builds only: the ship
config (`tauri.ship.conf.json`) that builds the page without the QA panel also turns on the
shell's `ship` Cargo feature, which leaves the command and its registration out (`ShipShellCommands.test.js`).

---

## 5. Drawing

### 5.1 The mat

The mat is a **free playmat**: Tokens stand at points in mat units, no grid, no snapping
(`src/config/matGeometry.js` header, `src/systems/board/MatPlacement.js` header). Its size is live
(13 × 6.5 steps of 160 u, 2080 × 1040 u by default, `matSize.js`; in dev and perf builds the stress
boards and tests resize it through `setMatTuning`), so code
must call `matW()`/`matH()` rather than cache them (`matGeometry.js`).

A Token has two sizes. Its **drawn body** (`artRadiusOf`) is what is drawn, clicked and stood
beside: its footprint's alone (1×1 or 2×2; every Token is one size, a leftover `artSize` is read
as standard and named by the boot audit). Its **room** (`MatPlacement.roomRadiusOf`) is the largest
body of its cycle: what it grows into, regrows as, or (a Foundation) can build. Every spacing gap,
the mat-edge test, every search and every push read the room, so a Foundation keeps room for its
largest build and a transform finds its own point free. Two rooms may meet edge to edge, never
overlap (`matTuning.js`: hitbox 100 %, overlap 0 %).

The mat is fitted to the window by **CSS `zoom`** (`Board.jsx` `matZoomStyle`, the fit from
`useBoardScale`), not a transform: Chrome lays it out at screen size, so every sprite, sized in
mat units by `boardScaleAt(fit)`, lands on exactly its whole multiple of the art and outlines
line up; under `transform: scale` Chrome rounded each sprite to whole mat units first and one art
row came out a pixel thin or thick. Sprites keep whole-step sizes while only the distances between
things shrink with the window, so reach and every rule are the same at any size.
`isolation: isolate` keeps the mat a stacking context. It stands centred in its column, which reaches under a left bubble menu to the resting orbs' drawn edge (`nav/Bubble.jsx` `MAT_COLUMN_REACH_CLS`), so the wood beside the orbs matches the screen's other edge, and is fitted to the column less that reach (`Board.MAT_FIT_BOX_STYLE`), so the reach moves it and never changes its fit; the menu's own box lets the pointer through to it. Screen-to-mat conversions read the mat's
`getBoundingClientRect()` and divide by `rect.width / matW()` (`matPoint.js`), as before.
`bench:crisp` checks every art pixel (`bench/browser/artPixels.mjs`).

`MatBoard.jsx` (`src/ui/components/board/MatBoard.jsx:83`, memoised) draws every Token
(`MatToken.jsx`), hero (`MatHero.jsx`) and flag (`FlagLayer.jsx`) as **positioned DOM elements**
keyed by instance id, in the z-layers set out in `matLayers.js` (`MAT_Z`: surface, ground,
ground fx, grid, Tokens (worked ones above those at rest), standing and walking heroes, the
inspected Token, hovered badges, sky, rings, loot, work bar, fight, fx, flags, callouts, hero
bubbles; the job areas take `taskRingZ`, below). One `pointermove` on the mat asks
the engine which Token is under the pointer (`Flags.tokenAtPoint`, the header of `MatBoard.jsx`). Other screens: the Guild
Hall's star web (`GuildHallBoard.jsx`, `HallSky.jsx`) and the World Map, the hex world
(`src/ui/components/atlas/`).

**Job areas** (`TaskRings.jsx`, `taskRing.js`): an area round every job in progress (a Token
with a hero standing beside it working it), centred on the middle of the Token's point and each
working hero's, its radius reaching the farthest corner of the Token's body and each hero's
figure (`taskRingOf`, pure maths in the engine's `systems/board/jobArea.js`, because loot lands
on the same edge: `SpriteLayer.landingAreaOf`). The Token a hero stands beside is their work
Token's **site** (`BoardState.workSiteOf`, the claim's `siteId` from `Flags.siteIdOf`): itself,
but a Hideout's thief stands at the camp it robs, so the area, the work bar and the loot are there. No line, working or stuck: the Token's reason bubble tells a stuck job. All the areas are **one** shape
(`dimRuns`, the union), the ground and the Tokens at rest in it muted alike by the layers of `TASK_AREA_LAYERS` (a grey in
`mix-blend-mode: saturation` at `TASK_AREA_DRAIN`, then a faint black at `TASK_AREA_SHADE`),
so overlaps are toned once; its outer edge fades in `TASK_FADE_STEPS` bands of
`TASK_FADE_STEP_PX` art pixels (`fadeBands`: each cell's four-neighbour distance from the ground
outside, by repeated `erodeRuns`), each layer drawing a band at that layer's opacity times the
band's strength. The areas are worked out and drawn group by group (`ringGroups`: groups that
never share or touch a cell; `createTaskShapes` keeps each group's strings), each group in paths
of its own, so a growing area sets only its own paths. Every layer shares one z
(`matLayers.taskRingZ`), the lowest worked Token's: worked Tokens stand above every resting one
in the stack, so the tone lies over the ground, the placing grid and every Token at rest (the part
of one inside an area muted) and under the worked Tokens and the heroes, who win the tie by coming
after them, so the work itself keeps its full colour. Drawn when a job starts or ends; nothing
runs at rest. A worked Token and its hero have no outline of their own any more (`spriteOutline.js`).

### 5.2 What moves and how

- **Walkers** (heroes, walking enemies) are moved by `transform: translate(…)` written straight
  to the element on each `HEROES_WALKED` / `ENEMIES_WALKED`, with a CSS transition that steps
  the box a screen pixel at a time for exactly one tick (`walkerGlide.js`: `steps(n, start)`),
  on the main thread (`will-change: contents`, so the walker is drawn crisp and nothing drawn
  over it is re-layered): heroes `MatHero.jsx` (`useHeroFollow`) and their speech stacks
  `HeroBubbleLayer.jsx`, enemies `MatToken.jsx` (`useWalkerFollow`).
- **Frame clocks** (`src/ui/components/board/frameClock.js`): `onStep` (every 100 ms, all
  subscribers in one frame; its one user is the work bars, `workBar.js`), `onDue` (each subscriber at its own
  next time: hero and enemy sprite frames, ambient life at 8/s, loot bob, token fx, clock poses,
  strike chips, pose pulses), `onFrameAt` (each subscriber in the first frame whose own time
  reaches its due time, asking for frames from 6 ms before: the names' rainbow sweep,
  `nameSweep.js`, which steps in the very frames the CSS animation it replaced did, its start and
  its edge frames kept by a Web Animation with no target). `onStep` and `onFrameAt` set a wait
  over 30 ms as two timers, as Windows times a longer one only to its 16 ms tick; `onDue` keeps
  one, whose late tick gathers sprites a few ms apart into one frame.
  `onFrame` (every frame, unsubscribed once nothing moves): while a ring grows or shrinks (`growRing.js`'s reach ring,
  `TaskRings`), a pop placed in the next frame (`fx/popPlace.js`), the level-up flash
  (`LevelUpFlashLayer.jsx`) and the order drag line (`OrderDragLine.jsx`).
- **One-shot animations** use the Web Animations API, each started through
  `fx/oneShot.js` `animateFx` (hit knocks, fx, loot arcs, spawns, settles; §5.4), or framer-motion
  (8 files).
- **CSS infinite animations**: the Hall sky's star and
  cloud drift (600 s, 300 s, `gi-sky-drift-stars`, `gi-sky-drift-clouds`), all in `src/tailwind.css`, and
  the catch-up sheen (`catch-up-sheen`, `src/styles/components.css`).

### 5.3 Canvases

| Canvas | Redraws when | Where |
|---|---|---|
| Ground picture | Only when the Region's ground or the fit changes (fit after 250 ms still); never per tick or frame. Built from a plan by `terrain/TerrainSurface.js` and a screen pass; the last plan is kept for the mat's return from the Guild Hall or the World Map, by the ground's content (`groundPlanCache.js`), so a return runs the screen pass alone. Kept in the mat's own compositing layer on purpose (`willReadFrequently`, no transform). | `TerrainCanvas.jsx` (header, `FIT_SETTLE_MS`) |
| Ambient life (water, grass gusts, lava; clouds, leaves, birds) | `onDue` at 8 a second, small boxes only; off under reduced motion. | `AmbientLife.jsx` (header) |
| Loot particles | `requestAnimationFrame` only while particles fly; sleeps after. | `ParticleOverlay.jsx` (its `loop`) |
| World map picture | Painted in a Web Worker on a new world, a new place in sight (the view's `pictureKey`), or a window grown past the frame already painted; never on a pan. The ground covers all the window can scroll to (`worldMapLayout.mapReach`), each cell's land read ahead from the seed where no place is made yet (`worldView.groundCells`, `world/generate.js` `peekKits`), without making one. | `atlas/worldPicture.worker.js`, `WorldMap.jsx` |
| Map previews, hit-testing | On demand. | `atlas/mapPreview.js`, `ui/utils/alphaHitTest.js` |

The ground-picture pipeline lives in **`src/ui/components/board/terrain/`** (9 files, ~4,300 lines:
`TerrainGrass`, `TerrainLattice`, `TerrainBlend`, `TerrainMargins`, `TerrainPatches`, `TerrainShade`,
`TerrainProps`, `TerrainBands`, `TerrainSurface`, with their look numbers in `playmatTuning.js`, a
frozen table read by name that only tests override): pure picture-making with no game state. Its entry, `TerrainSurface.js`, is imported by three UI files
(`TerrainCanvas.jsx`, `groundSheets.js`, `atlas/mapPreview.js`), and `TerrainGrass.js` by two
more; it reads `config/registries/terrainRegistry.js` and four Region-shape helpers in
`systems/atlas` (`TerrainMap`, `WaterShapes`, `GroundMaker`, `Layout`).

**Ground words and terrains.** A Region's stored cell map (`TerrainMap.encodeTerrain`) holds one
*ground word* per cell: what is drawn there (grass, rock, sand, stone, water). Every rule reads the
cell's *terrain*, one of three (`TerrainMap.terrainOfGround`: rock and sand are Stone): placement
(`GroundRules`, which decodes to terrains), events, Foundations, the layout's terrain seam. The
drawing gives each word a look from its Region's biomes (`regionGround.looksForGround`): each
biome's row in the world tables names its Grass, Stone and Water looks (`biomeTerrain.js`
`groundLooksOf`, authored on the CMS's Biome playmat look card, built-in ones in
`BIOME_GROUND_LOOKS`); a biome's own ground word takes its look for that terrain, and Stone
patches on a biome whose own ground is rock or sand keep the plain Stone look.

**Two ways a place's ground is made.** A world place (not a wild odd layout) is made by the
terrain-share recipe: its biome row's `shares` (`biomeTerrain.js`, the CMS's Biome ground shares
card) ride on its recipe with its cell's seed (`cellMat` → `cellRegion` → `Budget`'s
`ground.recipe`), and `Layout.shareGround` has `GroundMaker.js` (the owner's settled prototype,
`config/groundRecipe.js` holding each biome's water form and feature menu) make the whole ground
first, from that seed alone: the Tokens then stand on it and never change it. Its rivers are
ordinary water (`RiverWater.js`: the game's courses laid with ragged banks, mouths, pools, islands,
stopped where they enter a lake or the sea, before the water's last fit). Such a map stores,
beside its 32-unit cells, `fine` (the 8-unit map it is drawn from, `FineGround.js`, rivers in it as
water), `bars` (where sand or gravel lies in the rivers' bends, drawing only), `hall` (where the Hall lands: `GroundMaker.placeHall`'s
roaming spot, dry with dry neighbours on a stretch of dry land roomy enough to build round, leaning
to the middle; nothing cleared) and `recipe` (biome, seed, ranges, rolled shares, feature, attempts;
`v` 2). A map of `v` 1 (dev saves from before the rivers were water) also stores `rivers`, their
record, and is drawn from it with its stamped bars and its field kind by kind; from `v` 2 the
water's field is measured to the nearest land (`fineWaterField` joined). `regionGround` then
hands the painters 8-unit cells and a water field (`TerrainLattice` `fineWater`), and the world
map's dials show the rolled shares (`Layout.rolledShares`, no mat laid). On such a ground the layout
measures "further out" from the Hall, stands each natural node on its own terrain by its work skill
(`groundRecipe.WORK_TERRAIN`, any dry ground when squeezed out), and lays each enemy camp on its
fitting ground (the Token's `campGround`, no outer band); `cellMat` leans the kit's work by the same
rolled shares (`leanedWork`, the heroes kept busy held). Every other ground (a wild
odd layout, the dev maps, every place settled before) is the old water-then-Stone-then-follow-the-
nodes generator, unchanged; a stored map without `fine` is drawn and read as before.

**Transition ground (drawing only).** On a ground with `fine`, `resolveArtPixels` first has
`TerrainMargins.layMargins` lay broken margins on its own copy of the 8-unit cells, before the
ragged borders and the blends draw them: first the rivers' bars where the map stores them
(`margin:sand` on grass and sand, `margin:gravel` on rock, `terrainRegistry.barOn`), then mud and
reeds (`margin:mud`) on the grass beside water whose look has `margin` (the lakes, rivers and ponds,
read from the fine map alone; not the sea or a spring), scree (`margin:scree`) on the grass beside
rock (the Stone and Mountain looks; not sand or basalt). The looks are `terrainRegistry.MARGIN_LOOKS`
(code-made stand-ins, not offered to biomes). The beach
and shallows on such a ground take their own wider widths (`marginBeach`, `marginShallows`;
`TerrainMargins.shoreWidth`). Nothing stored or read by a rule changes; the switch is the look
number `marginsOn`.

### 5.4 drawingPause: what stops when minimised

`installDrawingPause` (`src/ui/drawingPause.js`) pauses on `document.hidden` or the
desktop app's `fg-window-minimised` event (sent from `src-tauri/src/lib.rs:56`, because
WebView2 is never told it is minimised). It calls `setDrawingPaused`
(`frameClock.js`), which stops the four frame clocks (`onFrame`, `onStep`, `onDue`, `onFrameAt`) and the
poll clock (`onPoll`). On resume each frame clock draws one frame, not the missed ones (the step
clock's in the first frame, then on its grid), and every poller runs once at once, so the readouts
are current.
Under the minimise event only (not a hidden tab), `drawingPause.js` also puts `data-paused` on the
body, where a rule in `tailwind.css` pauses every looping CSS animation (`MinimisedQuiet.test.js`
refuses a looping animation without its paused twin) and holds the names' sweep where it stands
(`nameSweep.js` watches the attribute), and holds the stores' commits
(`src/ui/hooks/commitHold.js`): `useGameState` and `useTokenState` read nothing on their events
while held, and on restore each store that heard one reads at once and React draws them all in one
commit inside the restore itself (`flushSync`), so the first restored frame is current. That commit
is the catch-up (`isCatchingUp()`): what it draws is drawn settled. The item stubs, the top banners
and the heroes' banners subscribe through `heldSubscribe` and so draw nothing while minimised; a stub
or banner first drawn in the catch-up has no slide-in, drop or shine, a stub that moved does not
glide, and a banner that went meanwhile is not drawn lifting away (`MinimisedNotifications.test.js`).
A hero's health bar (`VitalBar`) is drawn at its value in the catch-up, not eased there, and the step
clock draws a step in the first resumed frame, so the work bars are current in it
(`RestoredBars.test.js`). Other stores on `useSyncExternalStore` (fight panel, bubbles, speech columns) and components that
`setState` from their own `EventBus` listeners are not held. The walk followers (`MatHero`'s
`useHeroFollow`, `MatToken`'s `useWalkerFollow`), which write a walker's place and glide straight
into its box on each step, write nothing while held (a glide is a CSS transition, drawn every frame)
and, on restore, write the place once without a glide (`MinimisedWalkers.test.js`). So does the
speech over a walking hero (`HeroBubbleLayer`): it draws no step while held, is placed without a
glide if drawn for anything else, and stands over its hero in the catch-up
(`MinimisedSpeechStack.test.js`).

**The poll clock** (`onPoll(fn, everyMs)`): one `setTimeout` for whichever poller is due soonest,
no animation frame; due times fall on a grid of each period (`Date.now()`), so pollers of one
period run together. On it: `HeroBubbleLayer` (500 ms, while a moment or float is up), and at
1 s `WorldDrawer`'s live reads, `MatHero`'s doing line, `TokenCard`'s clock, `WorkBarLayer`'s
countdown, `MatCapBadge`'s summary, `FightPanelPopup`'s window check, `DockEquipmentGrid`'s badges,
`DockHeroFigure`'s status bubble, `HeroSkillPanel`'s XP rate and `ItemStubColumn`'s pinned and
open stubs; `SlotSelectionModal` (30 s). A test
(`PollClock.test.js`) refuses a new `setInterval` under `src/ui` outside dev tools and
`ArrowScrollList`'s held-arrow repeat (it runs only while a button is held, and stops on blur).
The Upkeep badge and summary poll nothing: they work out again on the events that can change what
they show (`UpkeepSummaryPanel.MAT_EVENTS`; the badge not on Bank changes, which cannot move its
total), and draw only when what they show changes.

Not paused by it (read from code; whether WebView2 throttles them when minimised is
**unverified**): the game tick (by design), CSS animations in a hidden tab (the browser stops them; minimised, see above),
Web Animations already running, and ParticleOverlay and camera glides (own rAF).
What reads `isDrawingPaused()`: **`fx/oneShot.js` `animateFx`**, through which every one-shot Web
Animation starts (effects, loot hops and slides, spawns, settles, the Hall's dip, the pickup
flight), makes none while paused and returns null, which each caller takes as "draw nothing"
(a test, `HiddenPageFx.test.js`, refuses `.animate(` anywhere else under `src/ui` but the glide the
two cameras share, `hooks/useCameraGlide.js`, which starts only from a drawn frame and lands by its
own timer). ⚠️ Chrome holds every
animation started in a hidden page, and the element it plays on, until the page draws again, even
once the element is taken away and the animation cancelled (a layout read does not let them go
either; measured in headless Chrome 156): a `bench:soak` heap snapshot after 20 minutes hidden held about
1,550 animations, 1,335 on the loot that had hopped out of its Tokens (and its shadows) and 88 on
the callouts' CSS `callout-pop` (started by a layout read in the hidden page), with nearly 5,000
detached elements under them. So `CalloutLayer` says nothing while paused either. Still made
while hidden: the heroes' walking glide (a CSS transition on each hero's box, about 6 a minute),
started by the same layout reads (the item stub column's `useStubGlide` and size check, and
`HeroBubbleLayer`'s measure, which still run on every update while hidden), held until the page
draws again but on live elements.
The one-shot effect watchers (`matFx.watchMatFx`, `fightFloats.watchFightFloats`, `TokenHitArt`'s hit, cycle-blink and
echo handlers, `tokenFx.later`) also make nothing while paused, and `ParticleOverlay.spawnCollected`
books no flight (the stub's count shows at once). An effect already playing when the window hides
is taken away by a timer a second after its end (`playAt`, `playIn`, `heroFlash`, `usedBubble`:
`fx/oneShot.js` `whenOver`), since a hidden page never finishes an animation.

**Every frame, always**: nothing in a ship build. In dev builds, test builds (a plain
`vite build`, which carries the QA panel) and perf builds with Debug Mode the
`FPSCounter` runs its own `requestAnimationFrame` loop and a React commit each second, unless
the Perf HUD is showing (`src/ui/components/base/FPSCounter.jsx`,
`src/ui/ReactRoot.jsx:431-439`); keep that in mind when profiling a dev build.

### 5.5 Notification layers

- **Banners** (things that must not be missed) and **item stubs** (items gained and spent):
  module stores in `src/systems/notifications/` fed by `routing.js` (its header says where each
  event goes), drawn by `ui/components/notifications/HeroBannerLayer.jsx`, `BannerStack.jsx` and
  `ItemStubColumn.jsx`. The item stubs sit on the mat's side of the cameras; the banners are drawn
  outside them (`ReactRoot.jsx`, after `HallCamera`), so they hold still while the view glides and
  show over the mat, the Hall and the World Map. The store (`banners.js`) is one list, newest
  first, shown in two places: a banner about a hero rises over that hero in the hero bar
  (`HeroBannerLayer`, at most `HERO_COLUMN_SHOWN` a hero), stays a few seconds and sinks back; every other
  banner sits at the top centre (`BannerStack`), only whole ones, the rest behind a "+N more"
  (`bannerCorner.wholeBannersFit`): a milestone leaves by itself once its time is up, with no
  history; a problem stays until clicked or fixed. A banner put back silently (a load, a standing
  event) is `quiet`: not news.
  Banners live in memory except the kinds marked `kept` (knock-out, Bank Full), which `routing.js`
  writes into `ui.banners` on every change and puts back silently on `GAME_LOADED`. Event banners
  are not saved: `GAME_LOADED` and `BOARD_SWAPPED` raise one for each event Token standing on the
  mat (`BOARD_SWAPPED` first withdraws those whose Token is not on the new mat), and
  `CATCH_UP_FINISHED` raises one for each event that landed in the catch-up and still stands, held
  with the rest of its news while the summary is open. A catch-up with no summary hands its news
  to the banners (`deliverCatchUpNews`); once a summary closes, no milestone is raised again,
  only the problems that still stand, read from the mat and the Bank (`deliverAfterSummary`).
  Bank-full and stack-full banners carry their item ids and go by themselves once the Bank would
  take those items (`settleProblemBanners`, on every Bank change, a guild upgrade and a load);
  every other problem stays until clicked.
- **Callouts**: refusals at a mat point (`ui/components/board/CalloutLayer.jsx`) and screen
  callouts (`ui/components/notifications/ScreenCalloutLayer.jsx`).
- **`NotificationSystem`** messages are drawn only on the slot screen
  (the header of `src/systems/core/NotificationSystem.js`).
- Level-ups stay on the hero (the header of `routing.js`; `heroBarBubbles.js`).

---

## 6. Content boundary

```
cms/ (separate app) ──Sync to Game──▶ data/*.json ──import.meta.glob (build time)──▶
src/config/DatabaseManager.js ──▶ src/config/registries/*.js ──▶ systems and UI
```

- **`data/`** holds `tokens.json`, `items.json`, `tokenRecipes.json`, `effects.json`,
  `starterCamp.json`, `skillPerks.json`, `hallStars.json`, `world.json`, `events.json`,
  `maps.json` and `palettes/` (`ls data`), and
  `renames.json` once the CMS first syncs a rename (old id to new id; a loaded save follows it), and
  `masteryLadder.json` once it first syncs Science's Mastery Ladder (the one ladder and XP curve
  every node and enemy kind climbs, `registries/masteryLadderRegistry.js`). Never hand-edit it
  (`CLAUDE.md`).
- **`DatabaseManager`** (`src/config/DatabaseManager.js`) globs eleven of them eagerly at
  build time (an absent one is an empty glob: no events, no perks, the built-in camp…); there is
  no runtime fetch. **`data/maps.json` (`{}`) and `data/palettes/` are read
  by no game code** (`src/tests/MapBurstRetired.test.js` guards maps).
- **Registries** turn the JSON into lookups and run content migrations once at import: e.g.
  `tokenRegistry.js` `loadJsonTokens` brings old statement shapes up to date, drops cut types
  (`effectMigration.admitStatements`) and expands effect-library references, through pure helpers
  in `src/systems/effects/`. That is why `config` imports a
  small kernel of `systems` (§7). Eleven registries read `DatabaseManager`.
- **Audits**: `ContentAudit.reportContentIntegrity` runs at boot and `reportSaveContent` on every
  load, reporting only (`EngineBootstrap.init`).
- **Test fixtures** add Token types through `registerTokenTypes`, which nothing in `systems` or
  `ui` may call (`tokenRegistry.js` `registerTokenTypes`).

**The CMS** (`cms/`) is a separate local React app, the only authoring surface; its **Sync to
Game** overwrites `data/` and commits it on the checked-out branch. It imports 92 game modules
directly (mostly `src/config/registries` (35), the content rules in `src/systems/core/*Rule.js`
(18), `src/systems/effects`, `src/systems/world`, `src/systems/progression/ledger/engine.js` and
`plan.js`, and one UI file,
`src/ui/components/atlas/worldMapLayout.js`), so a game-side change can break it. Its Recalculate
writes the derived fields the game reads (`cms/src/engine/sim/writeBack.js`): an item's `value` and
the `coinWorth` that follows from it once the content uses coins (`cms/src/engine/ledger/coins.js`,
kept as typed when pinned),
cycle times, output quantities and XP. Internals: see [`cms/README.md`](../../cms/README.md).

---

## 7. Intended layering versus reality

**Intended** (the header of `.dependency-cruiser.cjs`): utils < config < state < systems <
ui, lower never importing higher.

**Measured** (`npm run depcruise` JSON, folder-to-folder edges, 2026-12-13):

| Edge | Count | Verdict |
|---|---|---|
| systems → ui, state → ui, config → ui | 0 | holds |
| systems → React | 0 | holds |
| state → systems | 0 | holds |
| config → state | 0, not even transitively | holds |
| config → systems | 17 edges to 11 modules | **does not hold**: registries call pure helpers (`effects/*` migrations and statements, `atlas/TerrainMap`, `atlas/WaterShapes`, `core/wearRule`, `core/engineEvents`, `board/boardEvents`, `progression/hallStarText`, `hero/perkTable`) |
| utils → config | 3 | **does not hold**: `AssetManager` reads the sprite manifest, the old sprite names and the sprite effects |
| utils → i18n | 1 | `limesNumbers.js` reads `t()`; no rule covers it |
| utils → systems | 0 | holds |
| i18n → anything but utils | 0 | holds |
| ui/components → ui/dev | 20 | production components import `ui/dev/perf/drawSwitches.js` (14) and `PerfProfiler.jsx` (2); `TestDashboard.jsx` imports `qaTools.js`, `starterCampDev.js`, `atlasGroundScene.js` and the perf section |

**The real order** is: `utils` + `config` + a **pure kernel** of `systems` (the 11 modules above
and what they import: 17 `systems` modules plus `AssetManager`, `XPCurve` and `Formatters`, none touching
`state`) at the bottom; then `state`; then the stateful `systems`; then `ui`. `utils` and
`config` are one layer in practice.

**Cycles.** `npm run cycles` (`tools/cycles.mjs`) finds **0 cycle groups**: the one group of 16
modules ran through dynamic imports in `GameState`, and rebuilding a loaded save now lives in
`src/systems/core/LoadedState.js`. depcruise lists **0 cycle paths**. There are **0 layer errors**.

**The rules now in `.dependency-cruiser.cjs`** (edited 2026-11-06 to match the above; every new
rule was shown to fire on a scratch fixture tree before being kept, and reports 0 on `src`):

| Rule | Severity | Today |
|---|---|---|
| `no-static-cycle`: a cycle made only of static imports | error | 0 |
| `no-circular`: any cycle, dynamic links included | warn | 0 |
| `systems-not-from-ui`, `systems-no-react`, `state-not-from-ui` | error | 0 |
| `state-never-imports-systems`: state imports nothing from systems | error | 0 |
| `game-not-from-cms`: nothing under `src/` but tests imports `cms/` | error | 0 |
| `config-not-from-state-or-ui` | error | 0 |
| `config-never-reaches-state` (transitively) | error | 0 |
| `config-systems-kernel-only`: config imports from systems only `CONFIG_KERNEL` | error | 0 |
| `i18n-leaf` | error | 0 |
| `utils-only-utils` (utils → systems, state, ui; utils → config allowed) | warn | 0 |
| `no-tests-from-src` | error | 0 |
| `no-orphans` | info | — |

Run: `npm run depcruise` → `✔ no dependency violations found` (about 745 modules and 4,520
dependencies cruised).

Not encoded as a rule (a review decision, not a fact): whether production UI should import
`ui/dev/perf/*`.

---

## 8. Things that do not exist

Each checked by grep over non-test `src/`. "Residue" means the word survives in
names or comments only.

| Name in comments or docs | Reality |
|---|---|
| **Cards, decks, the Area Deck Loop** | Gone since the 0.6.0 playmat rework (no card section in `INITIAL_STATE`). Residue: `DeckDndProvider`/`DeckDndContext` (`src/ui/dnd/DndKit.jsx:189,39`). `TokenCard.jsx` and `ArrivalCard.jsx` are UI panels, not cards. |
| **Tiles as a grid on the mat** | No mat grid: Tokens sit at points (`createEmptyBoard`'s `tokens`, `StateSchema.js:26-28`; `MatPlacement.js` header). Residue: `TileModifiers`, `TILE_CHANGED`, `TILE_EVENT_ALERT`, "tile aggregators"; the word "tile" appears on 92 non-test lines in 29 files (case ignored, whole word). `FreeMatGuards.test.js` forbids a `tile` field in engine event payloads (the header of `boardEvents.js`). |
| **"Tile" caveat** (`docs/archive/review_v3/code_review_v3_master_plan.md` §2.D) | Legitimate grids still exist: the **terrain cell lattice** under the ground picture (`src/ui/components/board/terrain/TerrainLattice.js`, 32 u cells; it no longer uses the word "tile" at all, 0 hits, against 122 in that review), sprite sheets (`sprite-manifest.js` has 0 "tile" hits now too), and **the hex world map** (`src/systems/world/hex.js`; "tile" is its art word, `WorldMap.jsx`, `worldPicture.js`). **§2.D is stale on the Guild Hall**: it is no longer a 7×7 board but a web of stars at unit coordinates around the Hall (`GuildHallBoard.jsx` `WEB_W`/`WEB_UNIT_PX`, `config/guildUpgrades.js`); no 7×7 Hall grid was found. |
| **Exploration** | No system. Only a retired skill id "Explore" in a comment (`src/systems/core/unknownRefRule.js:21`) and the word "exploring" in a `QuestManager.js` comment. |
| **Themes** | No theme system and no theme setting (`themeMode` appears nowhere in `src/`); a Token `theme` field is written by test fixtures (`src/tests/fixtures/`) and one data entry; no `.theme` read was found in `src/` or `cms/src` (grep). |
| **Biomes** | **Live, not gone**: a Region records biome weights from the map kits it was written from (`createRegionRecord`'s `biome`, `StateSchema.js:78-80`; `src/systems/atlas/Budget.js` header), world cells carry a kit biome (`src/systems/world/cellMat.js` `kitBiome`). |
| **`quests.json`, bounties** | No such file and no loader. Bounties are cut: no quest Token, no bounty clock; no save of this version holds a bounty Token or a `quests` section. Limes's lessons are code (`lessonPlan.js`, `limesText.js`), counted from `QuestManager`'s reports. The cartographer's tutorial chain (`tutorialQuests.js`, `tutorialText.js`) is gone. |
| **`data/maps.json`, Map bursts, the Cartographer** | `maps.json` is `{}` and read by nothing; Map bursts and purchase are retired; no save of this version holds their fields. |
| **Gold, a Token's output currency** | Gold is retired. The guild's money is **coins**, live: `progress.coins` (`inventory/Coins.js`), paid by a collected coin pile (`SpriteLayer.js` `COIN_REFS`). Residue: `OUTPUT_CURRENCIES` still lists `gold` and `ContentAudit` still reads `output.currency` (`config/registries/tokenConstants.js:91`, `ContentAudit.js`); no shipped data uses it (0 hits in `data/`). |
| **Token Vault, Tray** | Gone (no files); no save of this version holds their fields. No residue left in `src/`. |
| **Projects** | Retired, replaced by the Guild Hall upgrades (no `projects` section in `INITIAL_STATE`). |
| **Areas, `areaStates`** | Gone (0 hits in `src/`). `config/areaBanners.js` is unrelated: Region banner pictures. |
| **The hero bench** | Gone since 0.4.0 (`StateSchema.js:125`: "there is no bench"). |
| **`EventBatch`** | Deleted (0 hits); batching now happens per hook in a microtask (§3.4). |
| **`registries/index.js` barrel** | Does not exist (`ls src/config/registries`). |
| **`inventory.slots.max/used`** | Gone from the save; the Bank's caps are `inventory.maxSlots` and `maxTabs`. |
| **`STATE_CHANGED`** | Retired event, deleted with its last publish; `GAME_RESET` is the one "everything changed" event (§3.3). |
| **Old-save load steps** | Deleted on the clean-up pass: the drops and renames of retired Hall ranks, retired sections and fields, and timed hero effects. No save of `GAME_VERSION` holds them (§4.3). The version steps of §4.3 are another thing, and number none yet. |
| **The ground-look tuner and the Mat Tuner** | No panel. `playmatTuning.js` is a frozen table whose `setTuning` only tests call; `matTuning.js` is set only by tests and stress boards (`setMatTuning`). |
| **The Atlas book** (`AtlasTome.jsx`) | Retired; the World Map replaced it. |
| **Unread helpers** (`cycleShare.js` the cycle share map, `ambientCues.js` the ambient now cues, `TopBarTip.jsx`, `drawer/itemTags.js` the item tag explanations) | Deleted: nothing read or sent them. Items keep their tags as data (the type word, the Bank search) but show no tag pills. |
| **QA panel extras** (the Regen star button, the Events section `EventsDevSection.jsx`, the Drop button) | Removed on the clean-up pass with the code only they used. |
| **The `@` import alias** | Gone from the game build, the test runner and the import tools; every import is relative. |

---

## 9. Measurement and tooling

| Tool | Command | What it answers | Where it is described |
|---|---|---|---|
| Engine bench | `npm run bench -- --compare` | Engine speed and the **work check** (exit 2 = the game did something different). Director only, in the owner's downtime. | `bench/README.md`, `docs/reference/TESTING.md` "The merge gate" |
| Draw, drag, profile benches | `npm run bench:draw`, `bench:drag`, `bench:profile`, `bench:crisp` | Frame cost, drag cost, layers | `bench/README.md` "Drawing and drag benches", `docs/reference/PERFORMANCE.md` |
| React commits per tick | `node bench/tick-commits.mjs` | Commits and renders a tick sets off (dev build) | `bench/README.md`, its `tick-commits` section |
| Catch-up timing | (see README) | Offline-progress speed | `bench/README.md` "Catch-up timing (offline progress)" |
| Perf HUD, stress boards | dev or perf build, `?stress=<name>` | Live frame and render counts | `src/ui/dev/perf/`, `PERFORMANCE.md` "How to measure" |
| Tests | `npm test` | Unit and guard tests, seeded `Math.random` | `docs/reference/TESTING.md` "The merge gate" |
| Import cycles | `npm run cycles` | Cycle groups, static versus dynamic | `tools/cycles.mjs` header; today 0 groups, 0 static |
| Module graph and layer rules | `npm run depcruise` (`npm run depcruise:graph` needs Graphviz `dot`, not installed per knip, and writes into `docs/active/review/`) | §7 | `.dependency-cruiser.cjs` |
| Dead code | `npm run dead-code` (knip) | Unused files, exports, dependencies | `knip.json`; §2.1 for its blind spots |
| Copy-paste | `npm run duplication` (jscpd, `.jscpd.json`: `src`, 60 tokens, 5 lines) | Duplicated logic | `.jscpd.json` (not run for this document) |
| Reachability | `node tools/reachability.mjs` | Files unreachable from `main.jsx` | `docs/reference/TESTING.md` "Code tools and their blind spots" |
| Lint | `npm run lint` | ESLint | `eslint.config.js` |

**Lint count.** On 2026-12-13 `npx eslint .` in this worktree reports **4 problems (0 errors,
4 warnings)**. `eslint.config.js` ignores `.claude/**` (the worktree checkouts),
`_art_leftovers/**`, `scripts/**` and `docs/**`, so the main folder no longer lints the worktrees.

---

## 10. Known gaps and stale docs noticed

For the doc audit; nothing below was edited.

1. `docs/archive/review_v3/code_review_v3_master_plan.md` §2.D: the Guild Hall is no longer 7×7
   (§8); `TerrainLattice.js` has 0 "tile" hits, not 122; the hex world map is a new legitimate
   grid it does not mention.
2. `docs/reference/GDD.md` §11 says Sync writes `maps.json` ("maps included"); the game reads no
   maps.
3. `docs/reference/GDD.md` header: "Last checked against code: 2026-10-06".
4. `package.json` `depcruise:graph` needs `dot` (not installed).
5. Commits per tick (§3.4) were last measured 2026-10-13, not re-checked here.
6. `.dependency-cruiser.cjs` `CONFIG_KERNEL` still names `effects/skillIdMigration`, a file that
   no longer exists; no rule covers `src/utils` importing `src/i18n` (§7).
