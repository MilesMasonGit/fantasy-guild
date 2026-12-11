# Tabletop Guild — Architecture

**Status:** reference, the map of the code **as it is** on `main` (v0.8.0, save schema 0.8.2).
**Checked against code:** 2026-11-06, commit `93338609` (branch `prep/ar`); the module map's sizes and the boot-order line numbers re-measured 2026-11-08 at `7796f8a9`. Every claim below
carries a `path:line` or `path`; where something was reasoned rather than read, it says
**unverified**. Code wins if this document disagrees; fix the document.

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
     │    10-a-second step for rings, per-sprite due times for animation frames;
     │    paused while the window is hidden or minimised (the tick keeps running)
     └─ Canvases: ground picture (TerrainCanvas, rebuilt only on change), ambient life (8/s),
          loot particles (only while flying), world map (painted in a Web Worker)
```

| Layer | One sentence |
|---|---|
| **Tauri shell** | A thin Rust host: one copy at a time (the single-instance plugin: a second launch brings the open window forward), eight save-file commands, a save-before-close handshake and a minimise event for the page (`src-tauri/src/lib.rs:10-62`, `src-tauri/src/saves.rs`). |
| **Engine tick** | `GameLoop` runs registered handlers on `setInterval(…, 100)` (`src/systems/core/GameLoop.js:34`, `src/config/loopConstants.js:7`); eight handlers are registered, all in `EngineBootstrap._registerTickHandlers` (`src/systems/core/EngineBootstrap.js`). |
| **State** | One mutable object, `GameState.state`, owned by a singleton facade (`src/state/GameState.js:19-167`); its shape is `INITIAL_STATE` (`src/state/StateSchema.js:138`). |
| **Content** | `data/*.json` is bundled at build time by `import.meta.glob` (`src/config/DatabaseManager.js:4-31`) and turned into registries in `src/config/registries/`. |
| **Event bus** | One singleton pub/sub (`src/systems/core/EventBus.js:167`) with event names declared in two catalogues (`src/systems/core/engineEvents.js`, `src/systems/board/boardEvents.js`). |
| **React UI** | Mounted once after art preload (`src/main.jsx:101-114`); root component `src/ui/ReactRoot.jsx`. |
| **Drawing** | DOM elements per Token/hero (`src/ui/components/board/MatBoard.jsx`), a few canvases, and shared clocks that pause when the window is hidden (`src/ui/drawingPause.js`). |

Boot order (`src/main.jsx:27-136`): settings load (`:60`), SaveManager init (`:62`), save files
read (`:64`), `EngineBootstrap.init()` wires every engine subscription and the tick handlers
(`:94`), the drawing pause is installed (`:98`), React mounts once art, sprite effects and save
files are ready (`:101-114`). **The loop does not start at boot**: it starts when a save slot is
opened (`EngineBootstrap.startSlot` → `onSlotSelected` → `GameLoop.start()`,
`src/systems/core/EngineBootstrap.js:293-354`), called from the slot screen
(`src/ui/ReactRoot.jsx:83`).

---

## 2. Module map

Sizes are non-test `.js`/`.jsx` lines on 2026-11-08. `src/` holds **106,761** such lines
outside `src/tests/` (635 test files, ~139k lines, live in `src/tests/`). "Depends on" is the
top folders by import count from `npm run depcruise` (JSON output, 604 modules, 3,688 edges).

| Folder | Files / lines | Owns | Entry file(s) | Depends on |
|---|---|---|---|---|
| `src/main.jsx` | 1 / 136 | Boot sequence (§1). | — | systems/core, ui |
| `src/config/` | 50 / 9,682 | Content registries (`registries/`, 38 files), tuning tables, combat numbers (`FormulaRegistry.js`), the Hall upgrade web (`guildUpgrades.js`), the mat-size dev tuner stored in localStorage (`matTuning.js`). | `DatabaseManager.js`, `registries/tokenRegistry.js`, `registries/itemRegistry.js` | systems/effects (14 edges), systems/atlas (3) — see §7 |
| `src/i18n/` | 1 + `en.json` / 72 + 568 | On-screen strings, `t()`; every `*.json` beside it is a language (`src/i18n/index.js:5-8`). | `index.js` | utils |
| `src/state/` | 2 / 489 | The save's shape and validation (`StateSchema.js`), the live store and serialisation (`GameState.js`). | `GameState.js` | utils; nothing in systems (§7) |
| `src/utils/` | 6 / 568 | Logger, RNG, formatters, XP curve, sprite path resolution (`AssetManager.js`). | — | config (2 edges) |
| `src/systems/core/` | 30 / 6,091 | Loop, clocks, bus, saves, catch-up, settings, audio, content audits (`ContentAudit.js`, `lifecycleAudit.js`, `*Rule.js`). | `EngineBootstrap.js`, `GameLoop.js`, `SaveManager.js`, `CatchUp.js` | config, board, effects, utils |
| `src/systems/board/` | 61 / 15,699 | The playmat: Token storage (`BoardState.js`), placement rules and geometry (`Placement.js`, `MatPlacement.js`), hero orders (`Flags.js`), walking (`HeroMotion.js`, `EnemyMotion.js`), Summoned workers (`Summons.js`), work cycles (`BoardRunner.js`), modifier caches (`TileModifiers.js`), combat on the mat (`BoardCombat.js`), timed changes and spawners (`TimedChanges.js`, `SpawnerSystem.js`), loot sprites (`SpriteLayer.js`). | `BoardRunner.js` | config (146), core, effects, hero, state |
| `src/systems/effects/` | 11 / 3,401 | The statement grammar (`statements.js`), its text (`statementText.js`), modifier math (`ModifierAggregator.js`), live statuses (`LiveEffects.js`), content id migrations. | `statements.js`, `LiveEffects.js` | config |
| `src/systems/hero/` | 15 / 1,561 | Hero records, generation, regen, skills, consumption, rehydration. | `HeroManager.js` | config, core, effects |
| `src/systems/combat/` | 9 / 1,152 | Attack resolution and the combat maths (`CombatFormulas.js`), loot rolls, wounded clock, defeat penalties. | `CombatProcessor.js`, `WoundedSystem.js` | config, core, utils, hero |
| `src/systems/equipment/` | 7 / 688 | Gear and tools held by heroes, breakage, starter tools. | `EquipmentManager.js` | config, state |
| `src/systems/inventory/` | 5 / 723 | The Bank: add/remove, tabs, rate tracking. | `InventoryManager.js` | utils, config, core |
| `src/systems/atlas/` | 17 / 6,600 | Regions and travel (`Atlas.js`), Region generation from map ingredients (`Budget.js`, `Layout.js`, `WaterShapes.js`; a world place's ground by the terrain shares, `GroundMaker.js` and `FineGround.js`), the Starter Camp. | `Atlas.js` | config, board, core |
| `src/systems/world/` | 13 / 2,172 | The run's hex world map: rings 0 to 3 generated at a new game, each place past them when it comes into sight, as the whole world would hold it (`generate.js` `generateFarCells`, `Settling.js` `growWorld`); settling cells (`Settling.js`). | `World.js` | config, atlas, board |
| `src/systems/progression/` | 8 / 1,955 | Guild Hall upgrades (`GuildUpgradeManager.js`), discoveries and the collection log, and **`ledger/`** (`engine.js`, `plan.js`): the Encyclopedia's reach engine, which the CMS's economy simulator (`cms/src/engine/ledger/`) also uses (§2.1). | `GuildUpgradeManager.js`, `ledger/engine.js` | config, effects, core, world, atlas (`TerrainMap`, for where an event's fishing spot may land) |
| `src/systems/quests/` | 5 / 484 | The lesson reports (`QuestManager.js`: the engine events Limes's lessons count); Limes the guide: its save section (`LimesGuide.js`), its lessons (`lessonPlan.js`, progress in `LimesLessons.js`) and every word it says (`limesText.js`). | `QuestManager.js` | config, board |
| `src/systems/events/` | 1 / ~300 | Events (brief 640): the guild clock that lands a rich node or a buff Token on the mat every 45 to 75 minutes of play (a random wait drawn as each starts and saved, `state.events.waitMs`, so a reload, a catch-up or travel keeps it), drawn from `data/events.json` (`config/eventTable.js`, `registries/eventRegistry.js`). An event Token's way out lives in `board/EventTokens.js` and two `TimedChanges` rows. Off until `main.jsx` turns it on (`EventClock.setEnabled`): the tests and the bench play without events. What the player sees is UI only: the arrival (`ui/components/board/fx/eventArrival.js`, on `EVENT_LANDED`), the `event` banner (`notifications/routing.js`) whose click asks `UI_EVENTS.SHOW_ON_MAT` (`ui/hooks/useShowOnMat.js`). | `EventClock.js` | config, board, state |
| `src/systems/notifications/` | 6 / 1,015 | Banners and item stubs as small module stores; `routing.js` decides where each engine event goes. | `routing.js` (wired by `core/NotificationSubscriptions.js`) | config, core, state |
| `src/ui/ReactRoot.jsx` + root files | 3 / 528 | Root component; `drawingPause.js`. | `ReactRoot.jsx` | ui/components (32), hooks |
| `src/ui/components/board/` | 133 / 23,102 | The mat as drawn: `MatBoard.jsx`, `MatToken.jsx`, `MatHero.jsx`, `TerrainCanvas.jsx`, `AmbientLife.jsx`, the frame clocks, flags, bubbles, fx; the ground-picture painters and their dev tuner (`terrain/`, §5.3); also the Guild Hall sky (`GuildHallBoard.jsx`, `HallSky.jsx`). | `Board.jsx`, `MatBoard.jsx` | systems/board, config |
| `src/ui/components/` (other) | 105 / 18,194 | `atlas/` (Atlas and world map, 3,054), `base/` (shared widgets, 2,615), `combat/` (2,410), `encyclopedia/` (2,485), `drawer/` (Bank, 2,373), `dock/` (hero bar, 1,955), `notifications/` (923), `limes/` (Limes the guide: `NavLimes.jsx`, the one Limes, in the navigation bar, with the open screen's tip on hover (`limesTips.js`) and his bubble; the gold outline; and `LimesLessonSpeaker.jsx`, which speaks the lesson step from him in the open screen's words), `hud/`, `nav/`, `title/`, `dev/` (the Sprite Animation Studio, 666), `TestDashboard.jsx` (the QA panel, 285). | — | config (201 edges), systems/board (170), systems/core (92) |
| `src/ui/dev/` | 10 / 1,580 | The QA panel's actions (`qaTools.js`: give items, the heroes buttons, place a Token or enemy, clear the board) and its Starter Camp tools (`starterCampDev.js`: open the start ground, save the mat), the Perf HUD and stress boards (`perf/`). The panel renders in dev and test builds (`QA_TOOLS`, `src/config/buildFlags.js`; off in a ship build); the perf harness only in dev or perf builds (`src/main.jsx:121-123`). | `perf/perfHarness.js` | systems/board, config, core |
| `src/ui/hooks/`, `dnd/`, `modals/`, `utils/` | 13/865, 4/944, 4/816, 8/843 | Store hooks (`useGameState.js`, `structuralShare.js`), dnd-kit wiring (`DndKit.jsx`), slot/settings/hero modals, hit-testing and loot flight helpers. | `hooks/useGameState.js`, `dnd/DndKit.jsx` | systems/core, ui/components |
| `src/styles/`, `src/tailwind.css` | 3 CSS files / 1,851 | Tailwind v4 plus hand CSS; 27 `@keyframes`. | — | — |

### 2.1 What the tooling says about dead code

- **knip** (`npm run dead-code`, config `knip.json`): **15 unused files** (all in `bench/` and
  `tools/`, none in `src/`), **201 unused exports** (98 in `src/ui/components`, 29 in
  `src/ui/dev`, 14 in `src/config/registries`, the rest spread), **158 duplicate exports**
  (mostly a named export beside `export default` of the same thing), 1 unused dependency
  (`@dnd-kit/modifiers`), 2 unlisted (`picomatch` in one test, `@vitest/coverage-v8`), 1 unlisted
  binary (`dot`, used by `npm run depcruise:graph`). Exit code 1. Nothing was deleted.
- **knip's two blind spots, measured.** (1) `knip.json` makes every test file an entry, so a
  module used only by tests counts as used. (2) It ignores `cms/**`, and the CMS imports **62
  distinct game modules** by relative path (counted from `cms/src` and `cms/*.js`), so an
  export the CMS alone uses is reported unused.
- **Reachable from `src/main.jsx`** (depcruise graph, static and dynamic edges): 584 of 599
  `src` modules (`tools/reachability.mjs` counts every file including tests, a different base). The 15 that are not, ~7,160 lines:
  - CMS-only: none since the twelve ledger files (`balance`, `pace`, `rates`, `profiles`,
    `world`, `checks`, `economy`, `settings`, `hall`, `calibration`, `statementSlots`,
    `tempoBands`) moved to `cms/src/engine/ledger/`; game tests still import some of them
    (`statementSlots` above all), but nothing under `src/` outside `src/tests/` does.
  - Loaded another way: `src/ui/components/atlas/worldPicture.worker.js` (a Worker made with
    `new URL(…)`, `src/ui/components/atlas/WorldMap.jsx:124`).
    Candidates for the review, not verdicts.

---

## 3. The tick

### 3.1 How time advances

- **Wall clock → delta.** `TimeManager.update()` reads `performance.now()`, floors the delta at
  0 and clamps it to `MAX_TICK_DELTA_MS` = 1000 (`src/systems/core/TimeManager.js:43-54`,
  `src/config/loopConstants.js:23`); the clipped remainder is parked as overflow
  (`TimeManager.js:50`).
- **The loop.** `GameLoop.start()` calls `setInterval(() => this.tick(), 100)`
  (`src/systems/core/GameLoop.js:34`). Each `tick()` takes the delta, publishes `TIME_OVERFLOW`
  when there is overflow (`GameLoop.js:66-71`), then `runHandlers(delta)` calls every handler in
  priority order inside its own `try/catch` (`GameLoop.js:85-96`). Older notes say "TICK_INTERVAL"; it is
  `TICK_INTERVAL_MS` in code.
- **Game time.** `state.time.gameTimeMs` grows by each delta in the first handler
  (`EngineBootstrap.js:166-172`). Rules that compare moments read `GameClock.now()`, which is
  `Date.now()` live and a stepped clock during a catch-up (`src/systems/core/GameClock.js:17-39`;
  `src/tests/RulesUseGameClock.test.js` lists who may use `Date.now()`).
- **Fast-forward.** `GameLoop.runHandlers(delta)` is public so the catch-up (§4.4) feeds the same
  handlers synthetic deltas (`GameLoop.js:76-85`).

### 3.2 What runs per tick, in order

All registered in `src/systems/core/EngineBootstrap.js:164-209`; every handler is skipped until
`GameState.getIsInitialized()`. No other code calls `GameLoop.onTick` (grep, 2026-11-06).
Order is pinned by `src/tests/TickHandlerOrder.test.js`.

| Pri | Handler | What it does |
|---|---|---|
| 10 | `time_tracking` | `gameTimeMs += delta`, `meta.totalPlaytime += delta`, and the active Region's `playtimeMs` (`Atlas.addPlaytime`), so the catch-up counts time away to the place the guild was on (`EngineBootstrap.js:166-174`). |
| 20 | `live_effects` | `LiveEffects.tick`: accumulates delta and fires statuses for all bearers once every 3 s, counting down a status's ticks; nothing ends by time (an instance lasts for its fight, swing, attack or work cycle, and ends with it; timed effects are retired) (`src/systems/effects/LiveEffects.js:568-574`, `STATUS_TICK_INTERVAL_MS` at `src/config/FormulaRegistry.js:182`). |
| 30 | `regen_system` | Hero regeneration (`src/systems/hero/RegenSystem.js:23`). |
| 40 | `board_runner` | `BoardRunner.tick` (`src/systems/board/BoardRunner.js:469`), below. |
| 55 | `event_clock` | `EventClock.tick`: the event clock (held at zero while an event Token stands on the mat), and a landing when due. Does nothing while events are off (`EventClock.setEnabled`; off in the tests and the bench). |
| 60 | `sprite_layer` | Loot sprites on the floor (`src/systems/board/SpriteLayer.js:518`). |
| 70 | `wounded_system` | Wounded heroes' recovery clock (`src/systems/combat/WoundedSystem.js:42`). |

Inside `BoardRunner.tick` (`src/systems/board/BoardRunner.js:469-…`): untethered enemies join
camps (`:478`) → `TimedChanges.tick` (growth, turning, **spawners** — a spawner's turn is a timed
change, `src/systems/board/TimedChanges.js:298`; an event Token's way out, a buff's time up or a
rich node leaving after its hour, worked or not, is two more rows, `event_time_up` and `event_unworked`, and a
fishing spot drifting off unworked one more, `spot_unworked`: the only rows that take a Token off the mat) (`:484`)
→ `FishingSpots.tick` (each fishing spot kind's arrival clock, saved as `board.spotClocks`; a spot lands on water of
its kinds, faster and more often within the reach of a Token with a spot-rate block, and a mat
with no water does nothing) → `Flags.assign` (heroes keep, change
or find work) (`:494`) → `HeroMotion.tick` (`:499`) → `EnemyMotion.tick` (`:503`) → then one pass
over every Token on the mat (`:511`): effect-block upkeep (`:522`), trigger cooldowns (`:529`),
enemies run `BoardCombat.tickToken` (`:550`), demolition, otherwise the work cycle (start,
progress, completion). `BOARD_EVENTS.PROGRESS` is published only every 3rd tick
(`PROGRESS_EVERY = 3`, `BoardRunner.js:83`, `:733`).

Other timers that are not the tick: the autosave `setInterval` (default 10 minutes,
`src/systems/core/SaveManager.js:204`, `src/systems/core/SettingsManager.js:18`), the
notifications fade timer (`src/systems/notifications/routing.js:54`), and the UI's poll clock
(`frameClock.onPoll`, one timer for every readout that re-reads the game on a clock, §5.4).

### 3.3 The event bus

- **One bus**: `EventBus` (`src/systems/core/EventBus.js:15-167`), a `Map<name, Set<fn>>`,
  synchronous delivery in subscription order, each callback in `try/catch` (`:96-107`). There
  is no queue and no batching on the bus itself.
- **Names, two catalogues**: `ENGINE_EVENTS` (43 names), `UI_EVENTS` (10), `NO_LISTENER` (7
  published, never subscribed) in `src/systems/core/engineEvents.js`; every declared name has a
  publisher; `BOARD_EVENTS` (32 names) and
  `ALERT` (17) in `src/systems/board/boardEvents.js`. Raw-string event names are refused by
  `EngineEventNames.test.js` and `BoardEventNames.test.js`. Counts are from importing the
  modules (2026-11-06).
- **Who publishes**: `EventBus.publish(` appears 216 times outside tests (2026-11-12): 184 in
  the engine (`systems`, `state`, `config`, `utils`), 25 in `src/ui` outside `ui/dev` (UI events
  and `audio:play`), 7 in `src/ui/dev` (the QA panel's `qaTools.js`). The rule "the UI never
  publishes an engine event" except dev panels is in `engineEvents.js:12-16` and enforced by
  `UiEventOwnership.test.js`.
- **Who subscribes**: `EventBus.subscribe(` 79 times in the engine and 79 in the UI (73 outside
  `ui/dev`), plus every `useGameState` call (about 25 sites in 16 files) and the per-Token switchboard
  (`src/ui/components/board/tokenEvents.js`: one bus subscription per event type, routed by
  `instanceId`, `:20-80`).
- **Quiet mode** for the catch-up: UI listeners subscribe with `UI_LISTENER`
  (`EventBus.js:13`, enforced by `UiListenersTagged.test.js`); `setQuiet(true)` delivers only to
  untagged engine listeners, except `HEARD_WHILE_QUIET` = `catch_up_started`,
  `catch_up_progress` (`EventBus.js:69-98`, `engineEvents.js:193`).
- **The "everything changed" event** is `GAME_RESET` (`engineEvents.js:44-53`), published after
  a new game or load (`EngineBootstrap.js:351`), a catch-up (`src/systems/core/CatchUp.js:385`),
  travel, and dev tools. `STATE_CHANGED` is retired but still published once by travel
  (`engineEvents.js:36-42`).

### 3.4 How engine state reaches React

The engine mutates `GameState.state` in place and announces it on the bus. The UI reads it five
ways:

1. **`useGameState(selector, events, filter, options)`** (`src/ui/hooks/useGameState.js:51-138`).
   The selector receives the `GameState` facade (its getters, `src/state/GameState.js:81-97`),
   not `state`. Listed events queue one microtask per burst (`useGameState.js:107-121`); the
   result is compared before `setState`, and unchanged parts keep their identity
   (`shareEqual`, `src/ui/hooks/structuralShare.js`). The selector contract (return primitives
   or flat projections) is at `useGameState.js:8-43`.
2. **`useTokenState` / `useTokenEvent`** (`src/ui/components/board/tokenEvents.js:82,110`): one
   Token's slice, woken only by events naming that Token.
3. **Direct `EventBus.subscribe` in components** (73 sites outside `ui/dev`), often writing the
   DOM without React: walking heroes and enemies get their `transform` written straight from
   `HEROES_WALKED` / `ENEMIES_WALKED` (`src/ui/components/board/MatHero.jsx:247-255`,
   `src/ui/components/board/MatToken.jsx:52-100`).
4. **Module stores read with `useSyncExternalStore`**: ~20 files keep a module-level `Set` of
   listeners (banners `src/systems/notifications/banners.js:24`, item stubs
   `src/systems/notifications/itemStubs.js:52`, drag hints, order and support highlights, fight
   panel, map mode, dev draw switches, …; grep `const listeners = new Set()`).
5. **Direct reads**: 25 UI files import `GameState` (13 outside `ui/dev`) and read it imperatively (render-time reads,
   event handlers, polling intervals, §5.4).

**React contexts carry no game state**: `MatFitContext` (a number, `MatFitContext.jsx:18`), the
dnd contexts (`src/ui/dnd/DndKit.jsx:242-364`), and two camera/page contexts in `ui/components/atlas`.

**Re-renders per tick (measured, not re-run here).** `node bench/tick-commits.mjs`
(`bench/tick-commits.mjs`, `bench/README.md:748`) drives seeded ticks in the dev build and counts
React commits. Last recorded result, 2026-10-13, stress board S2: **0.57 commits and 3.89
component renders per tick**; a tick reaches React as one commit at most, and 48 % of ticks
commit nothing (`docs/reference/PERFORMANCE.md:827-872`). UI work merged since may have moved
these numbers: **unverified**, re-run in a bench window.

---

## 4. State and saves

### 4.1 The shape

`INITIAL_STATE` (`src/state/StateSchema.js:138-320`) has these top-level sections: `meta`,
`heroes` (hero shape owned by `HeroGenerator`/`HeroRehydration`; a record carrying a `summon` block is a Summoned worker, ordered like a hero and refused by each hero-only path through `hero/summoned.js`), `inventory` (the Bank), `progress` (roster limit, Hall upgrade
ranks), `time` (`gameTimeMs`), `collection` (discoveries and counters), `ui` (New! badges, pinned
stubs, unclicked knock-out and Bank Full banners), `board` (the active Region's mat, `createEmptyBoard`, `:52-88`), `events` (the
event clock, `{ clockMs }`; the events themselves are Tokens carrying `instance.event`), `atlas`
(every Region; inactive ones hold a frozen board, `createRegionRecord`, `:94-132`), `world` (the
hex world, null before a world exists, `:315`: the cells generated so far, rings 0 to 3 always and
past them those that came into sight; `wholeRings` 3 in a world made since, absent in an older one
that holds every ring). A board stores Tokens **by instance id at a mat
point** (`board.tokens`, `:56`), heroes' orders in `board.flags` (`:63`), floor loot in
`board.sprites`. Player settings are **not** in the save: they live in localStorage under
`tabletop_guild_settings` (`src/systems/core/SettingsManager.js:8`).

### 4.2 Slots and storage

- **3 slots** (`src/systems/core/SaveSlotHelper.js:8`).
- **Browser and dev builds**: localStorage keys `tabletop_guild_slot_<n>` and
  `tabletop_guild_slot_<n>_backup` (`SaveSlotHelper.js:4,15-26`); each save rolls the previous
  one into the backup first (`SaveManager.save`), except while a "While you were away" summary is
  unanswered, when the backup holds the game as left (§4.4).
- **Desktop (Tauri) build**: one file per slot, `slot<n>.json` and `slot<n>.backup.json` in the
  app data folder's `saves/` (`src-tauri/src/saves.rs:33-40,120-124`), written whole via temp
  file and rename (`saves.rs:67-105`). The page talks to it through `invoke`
  (`src/systems/core/SaveFiles.js:20-36`); the backend is active only in a non-dev build with
  `window.__TAURI__` (`SaveFiles.js:39-43`).
- **When it saves**: autosave interval (`SaveManager.js:199-221`), `beforeunload` in the browser
  (`:210`), and in the desktop build a close handshake: the window asks the page to save, waits
  for the file, then closes; a failed save keeps the window open once, with its banner, and the
  next close goes through (`SaveManager.js:160-191`, `saves.rs:235-280`).
- **Serialisation**: `GameState.serializeJson()` writes `{ version, savedAt, state }` with a
  `JSON.stringify` replacer, stripping each hero's runtime fields, without deep-copying first
  (`src/state/GameState.js:14,148-164`).

### 4.3 The load path

`EngineBootstrap.startSlot(slot)` (`EngineBootstrap.js:293-311`) → `SaveManager.loadSlot`
(`SaveManager.js:322-398`):

1. Read the slot (file or localStorage), parse; unreadable or invalid → one retry from the
   backup (`loadDamaged`, `:406-423`).
2. `migrateState` (`:353` → `src/systems/core/SaveMigration.js:24-123`). **Any save whose
   version is not exactly `GAME_VERSION` = `'0.8.2'` is refused** (`SaveMigration.js:28-30`,
   `StateSchema.js:40`); reworks break saves on purpose (`StateSchema.js:8-39`). The slot screen
   shows such a save as an older version, with no Load (`SaveSlotHelper.getSlotInfo`'s `outdated`). For a current
   save it first widens one made on the 12-step mat (no `meta.matSteps`) once, before the back-fill
   would stamp it: every point (Tokens, orders, floor loot, the Hall's spots, Limes's) moves 64 u right
   and each Region's stored ground grows by whole cells on both sides, its water and Stone records
   saying how far they moved (`dx`) (`src/systems/atlas/MatWidening.js`). Then it moves a field an older save holds under an old name to its new one
   (`RENAMED_FIELDS`: `collection.cardUseCounts` is now `cyclesByTokenType`), then back-fills missing keys two levels deep from `INITIAL_STATE` (`:35-63`), converts
   old flags to orders, and drops retired fields (`currency`, `cartographer`, Vault/Tray board
   fields, retired upgrade ranks, old sprite names) (`:65-121`). Last, it follows the CMS's
   renames (`data/renames.json`, `src/systems/core/followRenames.js`): an item, Token or effect id
   the data no longer defines, renamed to one it does, is rewritten everywhere a save holds it.
3. `validateSaveData` (`:359` → `StateSchema.js:345-399`).
4. `loadSavedState` (`:366` → `src/systems/core/LoadedState.js`): `GameState.initFromSave` only
   stores the save; the helper then rehydrates each hero, their equipment modifiers and their carried effects' fight numbers (`LiveEffects.syncAggregator`), assigns
   flag colours, by static imports.
5. Bank normalised, shared gear copies reconciled, rate trackers cleared, autosave started, mat
   fitted to its current size (`SaveManager.js:369-382`), then `GAME_LOADED` (`:385`).
6. Back in `onSlotSelected`: `DiscoveryManager`, `AudioSystem`, `InventoryManager` init, the
   catch-up on load (§4.4), starter tools granted if missing, `GameLoop.start()`, then
   `GAME_RESET`, `HEROES_UPDATED`, `INVENTORY_UPDATED` (`EngineBootstrap.js:319-354`).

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
(`GameLoop.runHandlers`, `CatchUp.js:343,358`) in 1,000 ms steps, at most 24 hours, in slices of
~50 ms of work with a yield between them so a progress bar can draw (`CATCH_UP` in
`src/config/loopConstants.js:29-44`; loop at `CatchUp.js:339-361`). While it runs: `GameClock`
runs from the save's `savedAt`, the bus is quiet, notifications are quiet, saving is suspended
(`enterQuiet`, `CatchUp.js:252-263`); at the end it saves once (unless `save: false`) and
publishes `CATCH_UP_FINISHED`, then `GAME_RESET` unless `reset: false` (`:374-388`). Two entry
points:

- **On load**: `EngineBootstrap.catchUpOnLoad` (`EngineBootstrap.js:216-227`) plays from the
  loaded `savedAt` with `reset: false` (`:222`; `onSlotSelected` publishes `GAME_RESET` itself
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
events while it plays (`CatchUp.js:29-46`).

### 4.5 Derived versus stored

| Derived at load or at runtime, never trusted from the save | Where |
|---|---|
| Hero `aggregator`, `className`, `traitName`, `level`, `_rev` (stripped on save) | `GameState.js:14`, `HeroRehydration.js:46-49`; the aggregator's gear and carried effects in `LoadedState.js` |
| Hero `hp.max`, from the best combat skill on every load | `updateHeroMaxHp`, `HeroRehydration.js` |
| Roster limit, `inventory.maxSlots` and `inventory.maxTabs`, from upgrade ranks | `GuildUpgradeManager.recompute` on `GAME_LOADED` (`src/systems/progression/GuildUpgradeManager.js:25,138`) |
| the lesson step Limes is on, from `guide.progress.done` | `LimesLessons.currentStep` |
| Per-Token modifier caches ("tile aggregators") | `TileModifiers.rebuildAll` on `GAME_LOADED` and `BOARD_SWAPPED` (`BoardRunner.js:744-781`) |
| Which Token a hero's flag is working (only `workClaims` is saved) | `StateSchema.js:59-74,273-277` |
| Settings, dev tuners | localStorage, per device (§4.1, `src/ui/components/board/terrain/playmatTuning.js:494`, `src/config/matTuning.js:12`) |

Everything else in `GameState.state` is stored as is, including each inactive Region's whole
board.

---

## 5. Drawing

### 5.1 The mat

The mat is a **free playmat**: Tokens stand at points in mat units, no grid, no snapping
(`src/config/matGeometry.js:1-30`, `src/systems/board/MatPlacement.js` header). Its size is live
(13 × 6.5 steps of 160 u, 2080 × 1040 u by default; resizable by the dev Mat Tuner), so code
must call `matW()`/`matH()` rather than cache them (`matGeometry.js:16-30`).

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

`MatBoard.jsx` (`src/ui/components/board/MatBoard.jsx:62-…`, memoised) draws every Token
(`MatToken.jsx`), hero (`MatHero.jsx`) and flag (`FlagLayer.jsx`) as **positioned DOM elements**
keyed by instance id, in the z-layers set out in `matLayers.js` (`MAT_Z`: surface, ground,
ground fx, grid, Tokens, job areas, worked Tokens, heroes, sky, rings, loot, work plate). One `pointermove` on the mat asks
the engine which Token is under the pointer (`MatBoard.jsx:62-75`). Other screens: the Guild
Hall's star web (`GuildHallBoard.jsx`, `HallSky.jsx`) and the Atlas with the hex world map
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
  subscribers in one frame; the work bars, `workBar.js:57`), `onDue` (each subscriber at its own
  next time: hero and enemy sprite frames, ambient life at 8/s, loot bob, token fx, clock poses).
  `onFrame` (every frame): only while a ring grows or shrinks (`growRing.js`'s reach ring,
  `TaskRings`), unsubscribed once it stands still.
- **One-shot animations** use the Web Animations API, each started through
  `fx/oneShot.js` `animateFx` (hit knocks, fx, loot arcs, spawns, settles; §5.4), or framer-motion
  (9 files).
- **CSS infinite animations**: the gear-alert blink, drifting bits, the Hall sky's star and
  cloud drift (600 s, 300 s), the catch-up sheen (`src/tailwind.css:467,827,1110,1115`,
  `src/styles/components.css:96`).

### 5.3 Canvases

| Canvas | Redraws when | Where |
|---|---|---|
| Ground picture | Only when the Region's ground, a tuning slider or the fit changes (fit after 250 ms still); never per tick or frame. Built from a plan by `terrain/TerrainSurface.js` and a screen pass. Kept in the mat's own compositing layer on purpose (`willReadFrequently`, no transform). | `TerrainCanvas.jsx:13-40` |
| Ambient life (water, grass gusts, lava; clouds, leaves, birds) | `onDue` at 8 a second, small boxes only; off under reduced motion. | `AmbientLife.jsx:15-29,304` |
| Loot particles | `requestAnimationFrame` only while particles fly; sleeps after. | `ParticleOverlay.jsx:150-193` |
| World map picture | Painted in a Web Worker on a new world, a new place in sight (the view's `pictureKey`), or a window grown past the frame already painted; never on a pan. The ground covers all the window can scroll to (`worldMapLayout.mapReach`), each cell's land read ahead from the seed where no place is made yet (`worldView.groundCells`, `world/generate.js` `peekKits`), without making one. | `atlas/worldPicture.worker.js`, `WorldMap.jsx:153-199` |
| Map previews, star outlines, hit-testing | On demand. | `atlas/mapPreview.js`, `StarOutline.jsx`, `ui/utils/alphaHitTest.js` |

The ground-picture pipeline lives in **`src/ui/components/board/terrain/`** (9 files, ~4,400 lines:
`TerrainGrass`, `TerrainLattice`, `TerrainBlend`, `TerrainMargins`, `TerrainPatches`, `TerrainShade`,
`TerrainProps`, `TerrainBands`, `TerrainSurface`, with their dev tuner `playmatTuning.js`): pure
picture-making with no game state. Its entry, `TerrainSurface.js`, is imported by three UI files
(`TerrainCanvas.jsx`, `groundSheets.js`, `atlas/mapPreview.js`), and `TerrainGrass.js` by two
more; it reads `config/registries/terrainRegistry.js` and three Region-shape helpers in
`systems/atlas`.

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
and shallows on such a ground take their own wider sliders (`TerrainMargins.shoreWidth`). Nothing
stored or read by a rule changes; the switch is the tuner's Transition ground.

### 5.4 drawingPause: what stops when minimised

`installDrawingPause` (`src/ui/drawingPause.js:16-30`) pauses on `document.hidden` or the
desktop app's `fg-window-minimised` event (sent from `src-tauri/src/lib.rs:31-47`, because
WebView2 is never told it is minimised). It calls `setDrawingPaused`
(`frameClock.js`), which stops the three frame clocks (`onFrame`, `onStep`, `onDue`) and the
poll clock (`onPoll`). On resume each frame clock draws one frame, not the missed ones, and every
poller runs once at once, so the readouts are current.
Under the minimise event only (not a hidden tab), `drawingPause.js` also puts `data-paused` on the
body, where a rule in `tailwind.css` pauses every looping CSS animation (`MinimisedQuiet.test.js`
refuses a looping animation without its paused twin), and holds the stores' commits
(`src/ui/hooks/commitHold.js`): `useGameState` and `useTokenState` read nothing on their events
while held, and each store that heard one reads once on restore, all in one React commit. Stores on
`useSyncExternalStore` (fight panel, item stubs, bubbles, speech columns) and components that
`setState` from their own `EventBus` listeners are not held.

**The poll clock** (`onPoll(fn, everyMs)`): one `setTimeout` for whichever poller is due soonest,
no animation frame; due times fall on a grid of each period (`Date.now()`), so pollers of one
period run together. On it: `FlagLayer`'s tooltip (500 ms), `HeroBubbleLayer` (500 ms, while a
moment or float is up), `IdlePlate` (250 ms), `PassiveProductionTooltip`, `TokenCard`'s clock
(1 s, card open), `WorkPlateLayer` (open plate), `MatCapBadge`'s open summary,
`FightPanelPopup`'s window check (1 s), `DockHeroFigure`'s status bubble (1 s, hovered),
`ItemStubColumn`'s pinned and open stubs (1 s), `SlotSelectionModal` (30 s). A test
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
(a test, `HiddenPageFx.test.js`, refuses `.animate(` anywhere else under `src/ui` but the two camera
glides, which start only from a drawn frame and land by their own timer). ⚠️ Chrome holds every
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

**Every frame, always**: nothing in a production build. In dev and perf-with-Debug builds the
`FPSCounter` runs its own `requestAnimationFrame` loop and a React commit each second, unless
the Perf HUD is showing (`src/ui/components/base/FPSCounter.jsx:10-25`,
`src/ui/ReactRoot.jsx:427-436`); keep that in mind when profiling a dev build.

### 5.5 Notification layers

- **Banners** (things that must not be missed) and **item stubs** (items gained and spent):
  module stores in `src/systems/notifications/` fed by `routing.js` (`:17-30` says where each
  event goes), drawn by `ui/components/notifications/BannerStack.jsx` and `ItemStubColumn.jsx`.
  The item stubs sit on the mat's side of the cameras; the banners are one corner outside them
  (`ReactRoot.jsx`, after `HallCamera`), so they hold still while the view glides, and over the
  Hall and the World Map (`away`) show only kinds that point to a Token. The corner is a
  show/hide icon at the top right above the item stubs (it counts the banners up, red with a
  problem among them): shown, every banner is listed, with no limit; hidden, each new banner pops
  out for `PEEK_MS` (5 s) and tucks back in (`notifications/bannerCorner.js`). Shown or hidden is
  a per-device setting (`notifications.bannersShown`). The store (`banners.js`) is one list,
  newest first; a banner put back silently (a load, a standing event) is `quiet` and never pops.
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
  every other kind stays until clicked.
- **Callouts**: refusals at a mat point (`ui/components/board/CalloutLayer.jsx`) and screen
  callouts (`ui/components/notifications/ScreenCalloutLayer.jsx`).
- **`NotificationSystem`** messages are drawn only on the slot screen
  (`src/systems/core/NotificationSystem.js:4-11`).
- Level-ups stay on the hero (`routing.js:20-21`).

---

## 6. Content boundary

```
cms/ (separate app) ──Sync to Game──▶ data/*.json ──import.meta.glob (build time)──▶
src/config/DatabaseManager.js ──▶ src/config/registries/*.js ──▶ systems and UI
```

- **`data/`** holds `tokens.json`, `items.json`, `tokenRecipes.json`, `effects.json`,
  `starterCamp.json`, `skillPerks.json`, `hallStars.json`, `world.json`, `maps.json` and
  `palettes/` (`ls data`), `events.json` once the CMS first syncs an events table, and
  `renames.json` once it first syncs a rename (old id to new id; a loaded save follows it), and
  `masteryLadder.json` once it first syncs Science's Mastery Ladder (the one ladder and XP curve
  every node and enemy kind climbs, `registries/masteryLadderRegistry.js`). Never hand-edit it
  (`CLAUDE.md`).
- **`DatabaseManager`** (`src/config/DatabaseManager.js`) globs eleven of them eagerly at
  build time (an absent one is an empty glob: no events, no perks, the built-in camp…); there is
  no runtime fetch. **`data/maps.json` (`{}`) and `data/palettes/` are read
  by no game code** (`src/tests/MapBurstRetired.test.js:39` guards maps).
- **Registries** turn the JSON into lookups and run content migrations once at import: e.g.
  `tokenRegistry.js:42-63` expands effect-library references and rewrites renamed skill and
  effect ids through pure helpers in `src/systems/effects/`. That is why `config` imports a
  small kernel of `systems` (§7). Eight registries read `DatabaseManager`.
- **Audits**: `ContentAudit.reportContentIntegrity` runs at boot and `reportSaveContent` on every
  load, reporting only (`EngineBootstrap.js:149-153`).
- **Test fixtures** add Token types through `registerTokenTypes`, which nothing in `systems` or
  `ui` may call (`tokenRegistry.js:79-95`).

**The CMS** (`cms/`) is a separate local React app, the only authoring surface; its **Sync to
Game** overwrites `data/` and commits it on the checked-out branch. It imports 62 game modules
directly (mostly `src/config/registries`, `src/systems/progression/ledger/engine.js` and `plan.js`, `src/systems/effects`,
the content rules in `src/systems/core/*Rule.js`, and one UI file,
`src/ui/components/atlas/worldMapLayout.js`), so a game-side change can break it. Its Recalculate
writes the derived fields the game reads (`cms/src/engine/sim/writeBack.js`): an item's `value` and
the `coinWorth` that follows from it once the content uses coins (`cms/src/engine/ledger/coins.js`,
kept as typed when pinned),
cycle times, output quantities and XP. Internals: see [`cms/README.md`](../../cms/README.md).

---

## 7. Intended layering versus reality

**Intended** (the old header of `.dependency-cruiser.cjs`): utils < config < state < systems <
ui, lower never importing higher.

**Measured** (`npm run depcruise` JSON, folder-to-folder edges, 2026-11-06):

| Edge | Count | Verdict |
|---|---|---|
| systems → ui, state → ui, config → ui | 0 | holds |
| systems → React | 0 | holds |
| state → systems | 0 | holds |
| config → state | 0, not even transitively | holds |
| config → systems | 22 edges to 13 modules | **does not hold**: registries call pure helpers (`effects/*` migrations and statements, `atlas/TerrainMap`, `atlas/WaterShapes`, `core/wearRule`, `core/engineEvents`, `board/boardEvents`, `progression/hallStarText`, `hero/perkTable`) |
| utils → config | 2 | **does not hold**: `AssetManager` reads the sprite manifest |
| utils → systems | 0 | holds |
| i18n → anything but utils | 0 | holds |
| ui/components → ui/dev | 45 | production components import `ui/dev/perf/drawSwitches.js` (13) and `PerfProfiler.jsx` (2); `TestDashboard.jsx` imports `qaTools.js`, `starterCampDev.js` and the perf section |

**The real order** is: `utils` + `config` + a **pure kernel** of `systems` (the 13 modules above
and what they import: 18 `systems` modules plus `AssetManager` and `XPCurve`, none touching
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

Run: `npm run depcruise` → `✔ no dependency violations found (604 modules, 3688 dependencies
cruised)`

Not encoded as a rule (a review decision, not a fact): whether production UI should import
`ui/dev/perf/*`.

---

## 8. Things that do not exist

Each checked by grep over non-test `src/` on 2026-11-06. "Residue" means the word survives in
names or comments only.

| Name in comments or docs | Reality |
|---|---|
| **Cards, decks, the Area Deck Loop** | Gone since the 0.6.0 playmat rework (`StateSchema.js:13-21`). Residue: `DeckDndProvider`/`DeckDndContext` (`src/ui/dnd/DndKit.jsx:242,392`). `TokenCard.jsx`, `EnemyCard.jsx`, `ArrivalCard.jsx` are UI panels, not cards. A card-era `data/effects.json` must not return (`DatabaseManager.js:13-14`). |
| **Tiles as a grid on the mat** | No mat grid: Tokens sit at points (`StateSchema.js:28-35,56`, `MatPlacement.js` header). Residue: `TileModifiers`, `TILE_CHANGED`, `TILE_EVENT_ALERT`, "tile aggregators"; the word "tile" appears on 437 non-test lines in 111 files. `FreeMatGuards.test.js` forbids a `tile` field in engine event payloads (`boardEvents.js:8-11`). |
| **"Tile" caveat** (`docs/archive/review_v3/code_review_v3_master_plan.md` §2.D) | Legitimate grids still exist: the **terrain cell lattice** under the ground picture (`src/ui/components/board/terrain/TerrainLattice.js`, 32 u cells; it no longer uses the word "tile" at all, 0 hits, against 122 in that review), sprite sheets (`sprite-manifest.js` has 0 "tile" hits now too), and **the hex world map** (`src/systems/world/hex.js`; "tile" is its art word, `WorldMap.jsx`, `worldPicture.js`). **§2.D is stale on the Guild Hall**: it is no longer a 7×7 board but a web of stars at unit coordinates around the Hall (`GuildHallBoard.jsx` `WEB_W`/`WEB_UNIT_PX`, `config/guildUpgrades.js`); no 7×7 Hall grid was found. |
| **Exploration** | No system. Only a retired skill id "Explore" in a comment (`src/systems/core/unknownRefRule.js:20`) and the word "exploring" in a `QuestManager.js` comment. |
| **Themes** | No theme system. `gameplay.themeMode` is a retired setting dropped on load (`SettingsManager.js:24`); a Token `theme` field is written by test fixtures (`src/tests/fixtures/`) and one data entry; no `.theme` read was found in `src/` or `cms/src` (grep). |
| **Biomes** | **Live, not gone**: a Region records biome weights from the map kits it was written from (`StateSchema.js:107-109`, `src/systems/atlas/Budget.js:40-43`), world cells carry a kit biome (`src/systems/world/cellMat.js:107,306`). Residue only: `progress.discoveredTasksByBiome` is declared and never read (`StateSchema.js:219`). |
| **`quests.json`, bounties** | No such file and no loader. Bounties are cut: no quest Token, no bounty clock; an older save's bounty Tokens and `quests` section are dropped as it loads (`SaveMigration.withoutQuestTokens`, `RETIRED_SECTIONS`). Limes's lessons are code (`lessonPlan.js`, `limesText.js`), counted from `QuestManager`'s reports. The cartographer's tutorial chain (`tutorialQuests.js`, `tutorialText.js`) is gone. |
| **`data/maps.json`, Map bursts, the Cartographer** | `maps.json` is `{}` and read by nothing; Map bursts and purchase are retired, their save fields dropped (`SaveMigration.js:68-78`). |
| **Gold and currency** | Retired: no currency in the save (`StateSchema.js:204-207`, dropped in `SaveMigration.js:66`); collected coin sprites credit nothing (`SpriteLayer.js:397-401`). Residue: `OUTPUT_CURRENCIES` still lists `gold` and `ContentAudit` still validates `output.currency` (`config/registries/tokenConstants.js:88-95`, `ContentAudit.js:152-161`); no shipped data uses it (0 hits in `data/`). |
| **Token Vault, Tray** | Gone (no files); save fields dropped (`SaveMigration.js:85-98`, `StateSchema.js:80-83`). Residue in 13 files. |
| **Projects** | Retired, replaced by the Guild Hall upgrades (`StateSchema.js:210-214`). |
| **Areas, `areaStates`** | Gone (`StateSchema.js:18-21,389`). `config/areaBanners.js` is unrelated: Region banner pictures. |
| **The hero bench** | Gone since 0.4.0 (`StateSchema.js:14-17,153`). |
| **`EventBatch`** | Deleted (0 hits); batching now happens per hook in a microtask (§3.4). |
| **`registries/index.js` barrel** | Does not exist (`ls src/config/registries`), though `docs/reference/TESTING.md:134-135` names it. |
| **`inventory.slots.max/used`** | Inert, kept so old saves load (`StateSchema.js:176-183`). |

---

## 9. Measurement and tooling

| Tool | Command | What it answers | Where it is described |
|---|---|---|---|
| Engine bench | `npm run bench -- --compare` | Engine speed and the **work check** (exit 2 = the game did something different). Director only, in the owner's downtime. | `bench/README.md`, `docs/reference/TESTING.md:12-23` |
| Draw, drag, profile benches | `npm run bench:draw`, `bench:drag`, `bench:profile`, `bench:crisp` | Frame cost, drag cost, layers | `bench/README.md:351-…`, `docs/reference/PERFORMANCE.md` |
| React commits per tick | `node bench/tick-commits.mjs` | Commits and renders a tick sets off (dev build) | `bench/README.md:748-790` |
| Catch-up timing | (see README) | Offline-progress speed | `bench/README.md:308-334` |
| Perf HUD, stress boards | dev build, `?stress=<name>` | Live frame and render counts | `src/ui/dev/perf/`, `PERFORMANCE.md:24-44` |
| Tests | `npm test` | Unit and guard tests, seeded `Math.random` | `docs/reference/TESTING.md:3-50` |
| Import cycles | `npm run cycles` | Cycle groups, static versus dynamic | `tools/cycles.mjs` header; today 1 group, 0 static |
| Module graph and layer rules | `npm run depcruise` (`npm run depcruise:graph` needs Graphviz `dot`, not installed per knip, and writes into `docs/active/review/`) | §7 | `.dependency-cruiser.cjs` |
| Dead code | `npm run dead-code` (knip) | Unused files, exports, dependencies | `knip.json`; §2.1 for its blind spots |
| Copy-paste | `npm run duplication` (jscpd, `.jscpd.json`: `src`, 60 tokens, 5 lines) | Duplicated logic | `.jscpd.json` (not run for this document) |
| Reachability | `node tools/reachability.mjs` | Files unreachable from `main.jsx` | `docs/reference/TESTING.md:130-137` |
| Lint | `npm run lint` | ESLint | `eslint.config.js` |

**Lint count.** The director noted **581 errors** for `npm run lint` in the main checkout (2026-11-06). In a
clean worktree of the same commit it reports **79 problems (74 errors, 5 warnings)**: 64
`no-unused-vars`, 5 `react-hooks/rules-of-hooks`, 5 `react-hooks/exhaustive-deps`, 4
`no-useless-assignment`, 1 `no-constant-condition`, spread over `src/`, `src/tests/`,
`scripts/` and `docs/active/research/*/_tools/`. Likely cause of the difference (**unverified**):
`eslint.config.js:19-27` does not ignore `.claude/**` or `_art_leftovers/`, so the main folder
also lints the worktree checkouts under `.claude/worktrees/`.

---

## 10. Known gaps and stale docs noticed

For the doc audit; nothing below was edited.

1. `docs/archive/review_v3/code_review_v3_master_plan.md` §2.D: the Guild Hall is no longer 7×7
   (§8); `TerrainLattice.js` has 0 "tile" hits, not 122; the hex world map is a new legitimate
   grid it does not mention.
2. `docs/reference/TESTING.md:134-135`: "the CMS imports seven game modules" (it imports 62),
   and the `registries/index.js` barrel does not exist.
3. `src/state/StateSchema.js:322-333`: `cards` "kept only because saves still carry it", yet every save is 0.8.1 and nothing reads
   it. `discoveredTasksByBiome` (`:219`) is never read.
4. `src/config/registries/tokenRegistry.js:36-40`: says the loader "mirrors itemRegistry's … then
   the folder glob"; it reads only `tokens.json`. `DatabaseManager.js:11` globs a `data/items/`
   folder that does not exist.
5. `cms/README.md` and `docs/reference/GDD.md` §11 say Sync writes `maps.json` ("maps included");
   the game reads no maps.
6. `src/systems/core/engineEvents.js`: `STATE_CHANGED` retired but still published by travel;
   six `ORPHAN_EVENTS` are subscribed with no publisher, four of them by `AudioSystem`.
7. `docs/reference/GDD.md` header: "Last checked against code: 2026-10-06".
8. `package.json` `depcruise:graph` needs `dot` (not installed).
11. Commits per tick (§3.4) were last measured 2026-10-13; `PERFORMANCE.md` itself was flagged
    out of date by the round-3 review (§2.E there), not re-checked here.
12. (Resolved by brief 720: `onFrame` drives the growing and shrinking rings.)
