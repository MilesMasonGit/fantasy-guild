# `window.Game`: the engine handle for checks in the running game

Agents checking the running game read and drive it from the browser console
(`javascript_tool`) through `window.Game`. **The game itself never reads it**:
it exists for debugging and checks, and nothing breaks if an entry is renamed,
except the checks and docs that use it. (For how to run a check in the game,
see [`TESTING.md`](TESTING.md), "Running the game for verification".)

## Where it comes from

- `src/main.jsx` sets `window.Game` to `EngineBootstrap.getEngine()` and
  `window.GameState` to the same `GameState` object, **in the dev build only**
  (`import.meta.env.DEV`). A production or perf build has neither.
- On the perf build the drawing and drag benches use `window.__perf.game`
  instead (`src/ui/dev/perf/perfHarness.js`, installed in dev and perf builds):
  every `window.Game` entry plus `NotificationSystem`, `Shop`, `MatCap`,
  `FixedTokens`, `MatPlacement`, `EquipmentValidator`, `getAllItems`,
  `SettingsManager`, `ItemStubs` and `Banners`. The rest of `window.__perf`
  is the harness itself: `start`, `stop`, `reset`, `report`, `bootMarks`,
  `snapshot`, `copyReport`, `showHud`, `hideHud`, `toggleHud`, `drive`,
  `scenarios`, `off`, `on`, `switches`, `running`, `drawingPaused` and
  `profilingArmed`.
- The list is `getEngine()` in `src/systems/core/EngineBootstrap.js`. To add an
  entry, add it there, then add its row below.
- Each entry is the **live module**, not a copy: what you change through it,
  the game sees. Calls that skip the game's own paths (adding a hero with
  `HeroManager.addHero` instead of recruiting) can produce states a player
  can't reach; prefer the dev panel or a QA fixture save for anything the
  owner will look at.

## The entries (30)

| Entry | What it is | Reached for most |
|---|---|---|
| `GameState` | the whole save in memory; `GameState.state` is the raw object | `.state`, `.heroes`, `.inventory`, `.board`, `serializeJson()` |
| `EventBus` | the engine's events | `subscribe(name, fn)`, `publish(name, payload)`, `setLogging(true)` then `getEventLog(50)`, `hasSubscribers(name)` |
| `SaveManager` | save slots | `save()`, `loadSlot(i)`, `newGame(i)`, `deleteSlot(i)`, `getCurrentSlot()` |
| `InventoryManager` | the Bank | `addItem(itemId, amount)`, `removeItem(itemId, amount)`, `getItemCount(itemId)` |
| `HeroManager` | the roster | `getAllHeroes()`, `getHero(id)`, `getHeroesByStatus(status)`, `modifyHeroHp(...)` |
| `SkillSystem` | hero skills and XP | `getSkillLevel(heroId, skillId)`, `addXP(heroId, skillId, amount)` |
| `WoundedSystem` | wounded heroes and recovery | `getWoundedHeroes()`, `recoverHero(heroId)` |
| `LootSystem` | kill loot rolls | `handleCombatVictory(data)`, `rollEachLine(entries, widen)` |
| `EquipmentManager` | hero gear | `equipItem(heroId, itemId, preferredSlot, from)`, `unequipItem(heroId, slot)`, `moveItem`, `reconcileHeldCopies()` |
| `BoardState` | what is on the mat | `tokens()`, `getTokenById(id)`, `tokensAtPoint(x, y)`, `heroesOnBoard()`, `createTokenInstance(typeId, uses, _unused, origin, id)` |
| `BoardPlacement` | putting things on the mat | `placeTokenAt(instance, point, options)`, `moveTokenTo(id, point)`, `removePlacedToken(id)`, `placeArrivalNear(instance, aim)`, `centreOfBoard()` |
| `SpriteLayer` | loot lying on the mat | `getSprites()`, `collectAll()`, `countOnBoard(itemId)` |
| `BoardRunner` | the per-Token work each tick | `isHeroIdle(heroId)` |
| `InputAllocator` | which inputs a Token can draw on | `checkInputs(inputs)`, `availableOf(itemId)`, `consumeInputs(inputs)` |
| `TileModifiers` | the cached effects Tokens put on their neighbours | `rebuildAll()`, `getTokenAggregator(instanceId)` |
| `RecipeResolver` | which recipe a Token runs, and why not | `resolveRecipe(instanceId, instance, lane)`, `getMissingRequirements(instanceId, instance, lane)` |
| `BoardCombat` | fights on the mat | `getFight(instanceId)`, `fightOfHero(heroId)`, `endFight(instanceId)` |
| `Orders` | the player's orders: a hero dropped on the mat | `orderAt(heroId, point)`, `sendHome`, `canOrderOnto`, `jobTokenOf` |
| `Camps` | camps: what a camp hands the heroes sent to it | `campOf(def)`, `campWork(camp)`, `isEnemyCamp(instance)`, `reachRingOf(instance)`, `campOfHero(heroId)` |
| `Flags` | heroes' orders, saved as flag records | `orderToken`, `orderSpot`, `sendHome`, `statusOf`, `waitingOf` |
| `Demolition` | taking Tokens down | `canDemolish`, `mark`, `unmark`, `markedTokens()` |
| `QuestManager` | the reports Limes's lessons count, made from the engine's events | `reportProgress(targetType, amount, metadata)` |
| `EventClock` | events landing on the mat every 45 to 75 minutes | `clockMs()`, `waitMs()`, `nextEventInMs()`, `eventTokenOnMat()`, `landNext(random)`, `landNow(eventId, random)`, `isEnabled()` |
| `EnemyMotion` | enemies' camps (tethers) and their step to open space before a crowded fight | `isWalking`, `bodyOf`, `tetherOf` |
| `Atlas` | Regions and travel | `list()`, `activeRegion()`, `travel(id, { save })`, `devCreateEmptyRegion()`, `devPreview(names, seed)`, `devSettle(names, seed)` |
| `World` | the run's hex world, generated at a new game, and settling its places | `currentWorld()`, `cellStatesNow()`, `shownCellIds()`, `growWorld()`, `priceOf(cell)`, `settleCell(id)`, `writePlace(cell, { cellId, save })`, `activeCellId()`, `previewWorld(seed)`, `describeWorld(world)`, `findingsOf(world)` |
| `TimeManager` | the delta between ticks (no pause; the game's clock is `time.gameTimeMs` in the save) | `update()`, `consumeOverflow()` |
| `GuildUpgradeManager` | the Guild Hall upgrade tree | `getRanks()`, `canAfford(upgradeId)`, `purchase(upgradeId)` |
| `GameLoop` | the tick loop | `runHandlers(delta)`, `stop()`, `start()`, `getTickCount()` |
| `CatchUp` | offline progress | `run({ savedAt, ... })` (async), `isRunning()`, `lastResult()` |

The middle column is a summary; check a function's arguments in its file
before relying on them (the file is the import in `EngineBootstrap.js`).

## Recipes agents use

- **Run game time without waiting** (the preview pane barely ticks):
  `for (let i = 0; i < 400; i++) Game.GameLoop.runHandlers(100)` runs 40 s of
  game time in 100 ms steps.
- **See which events fired**: `Game.EventBus.setLogging(true)`, do the
  thing, then `Game.EventBus.getEventLog()`. (`setLogging` has no caller in
  the code on purpose; don't delete it as dead.)
- **Catch a notification**: subscribe to `'notification_added'` on
  `Game.EventBus` before the action.
- **Stop the loop for a measurement**: `Game.GameLoop.stop()`, and `start()`
  after.
