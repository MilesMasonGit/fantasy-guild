# Lane F: oversized files, functions and components

Branch `cleanup/1213`, worktree `.claude/worktrees/cl2`. Read-only survey; nothing in the repo was changed.

## How this was measured

- `F_measure.cjs` (scratchpad) parses every non-test `src/**/*.{js,jsx,mjs}` with the repo's own `@babel/parser` and
  reports: function length (all functions, incl. inner ones), hooks per component (useState/useReducer, effects,
  memo/callback, refs), named exports per file, deepest control-flow nesting per function, positional parameter count,
  and the largest destructured props object. Raw output: `F_measure_out.txt`.
- `F_importers.cjs` counts importers of a module (static, re-export and dynamic `import()` by relative path) across
  `src/` (split into non-test and tests), `cms/`, `bench/`, `tools/`, `scripts/`.
- `F_props.cjs` lists every attribute passed to `<Component …>` across `src/` (non-test vs tests), and any spreads.

### Longest functions (non-test src, lines incl. comments)

| lines | where | name |
|---|---|---|
| 1317 | src/systems/atlas/GroundMaker.js:186 | buildMaker (closure over one mat size) |
| 756 | src/systems/atlas/Layout.js:451 | layout |
| 691 | src/ui/components/board/MatBoard.jsx:83 | MatBoard |
| 646 | src/ui/components/dev/AnimationStudioModal.jsx:21 | AnimationStudioModal |
| 541 | src/systems/core/lifecycleAudit.js:141 | auditLifecycleBlocks |
| 484 | src/ui/components/board/MatToken.jsx:169 | MatToken |
| 454 | src/systems/progression/ledger/engine.js:332 | buildWorld |
| 385 | src/systems/atlas/GroundMaker.js:769 | layoutOnce |
| 384 | src/ui/ReactRoot.jsx:85 | ReactRoot |
| 373 | src/ui/components/board/GuildHallBoard.jsx:195 | GuildHallBoard |
| 303 | src/ui/components/drawer/BankTab.jsx:42 | BankTab |
| 299 | src/ui/components/base/EntityRibbon.jsx:28 | EntityRibbon |
| 291 | src/ui/components/hud/CatchUpOverlay.jsx:320 | Summary |
| 272 | src/ui/components/board/ambientSky.js:194 | createSky |
| 261 | src/ui/modals/SlotSelectionModal.jsx:94 | SlotSelectionModal |
| 257 | src/ui/components/board/TokenBubbles.jsx:82 | TokenBubbles |
| 240 | src/ui/components/board/HeroBubbleLayer.jsx:68 | HeroBubbleLayer |
| 239 | src/ui/components/encyclopedia/encyclopediaChart.js:908 | layoutChart |
| 236 | src/systems/effects/statementText.js:1262 | bodySegments |
| 236 | src/ui/components/TestDashboard.jsx:88 | (anon component) |
| 231 | src/systems/board/BoardRunner.js:459 | completeCycle |
| 220 | src/ui/components/encyclopedia/encyclopediaModel.js:174 | buildEncyclopedia |
| 217 | src/ui/components/board/terrain/TerrainBlend.js:325 | blendBorders |
| 206 | src/ui/components/atlas/WorldCamera.jsx:83 | WorldCamera |
| 205 | src/ui/components/drawer/GuildUpgradeInspection.jsx:64 | GuildUpgradeInspection |
| 196 | src/ui/components/encyclopedia/EncyclopediaScreen.jsx:355 | EncyclopediaScreen |
| 196 | src/ui/dnd/DndKit.jsx:502 | DeckDndProvider |
| 196 | src/ui/modals/SettingsModal.jsx:45 | SettingsModal |
| 194 | src/ui/components/dock/DockHeroFigure.jsx:146 | DockHeroFigureBody |
| 192 | src/ui/components/board/TokenCard.jsx:915 | TokenCard |
| 192 | src/ui/components/board/TokenInspectPopup.jsx:27 | TokenInspectPopup |
| 187 | src/ui/components/board/CalloutLayer.jsx:75 | CalloutLayer |
| 186 | src/ui/components/board/MatHero.jsx:242 | MatHeroBody |
| 184 | src/ui/hooks/useUIModals.js:25 | useUIModals |
| 179 | src/systems/board/BoardRunner.js:965 | tick |
| 177 | src/ui/components/board/terrain/TerrainGrass.js:1168 | buildGrassPlan |
| 174 | src/ui/components/encyclopedia/EncyclopediaChartView.jsx:380 | ChartView |
| 172 | src/ui/components/board/HallCamera.jsx:69 | HallCamera |
| 159 | src/systems/world/cellMat.js:147 | cellMat |
| 158 | src/systems/board/BoardRunner.js:801 | tickFirstLane |

### Components with the most hooks

| hooks | state | effects | memo/cb | refs | lines | component |
|---|---|---|---|---|---|---|
| 65 | 7 | 9 | 25 | 5 | 691 | MatBoard.jsx:83 |
| 40 | 4 | 9 | 10 | 5 | 484 | MatToken.jsx:169 |
| 35 | 5 | 6 | 6 | 2 | 384 | ReactRoot.jsx:85 |
| 28 | 7 | 5 | 1 | 10 | 373 | GuildHallBoard.jsx:195 |
| 27 | 8 | 3 | 13 | 2 | 196 | EncyclopediaScreen.jsx:355 |
| 26 | 7 | 9 | 5 | 3 | 257 | TokenBubbles.jsx:82 |
| 24 | 3 | 10 | 0 | 8 | 240 | HeroBubbleLayer.jsx:68 |
| 21 | 3 | 5 | 3 | 10 | 174 | EncyclopediaChartView.jsx:380 (ChartView) |
| 19 | 15 | 3 | 0 | 0 | 646 | AnimationStudioModal.jsx:21 (dev tool) |
| 19 | 4 | 6 | 3 | 4 | 192 | TokenInspectPopup.jsx:27 |

### Most named exports

CombatFormulas.js 59 · BoardState.js 52 (106 src importers) · tokenConstants.js 45 (38 src, 11 cms) ·
encyclopediaChart.js 38 · TerrainGrass.js 36 · Flags.js 35 · HeroMotion.js 33 · ledger/engine.js 32 (17 cms) ·
guildUpgrades.js 31 · spriteFx.js 29 · itemStubs.js 29 · FormulaRegistry.js 28 · TileModifiers.js 29 (34 src, 306 tests).

### Deepest nesting (control-flow depth inside one function)

7 TerrainLattice.js:239 · 6 CombatAttackProcessor.js:279, worldPicture.js:363, AmbientLife.jsx:165, groundScreen.js:510 ·
5 for ~16 others (atlas makers, effectRegistry.js:56, tokenRegistry.js:49, UpkeepSummary.js:120, crimeRule.js:54, …).
All the depth-6/7 spots are painter or geometry loops (pixel/cell walks); none is a ladder that a table would flatten.

### Longest parameter lists

Positional: encyclopediaChart.js:966 `mark` (10), StarterCamp.js:298 `stoneOf` (9), TerrainLattice.js:190
`raggedBorders` (9), several terrain painters at 7-8, BoardRunner.js:459 `completeCycle` (7). All but `completeCycle`
are local helpers inside one painter or layout closure.
Destructured props: EntityRibbon (28), MatToken (21), MatHeroBody (20), TokenBubbles (15), DockHeroFigureBody (15).

### Importers of the files discussed (src non-test / tests / cms / tools+scripts+bench)

| file | src | tests | cms | other |
|---|---|---|---|---|
| TerrainGrass.js | 4 | 6 | 0 | 0 |
| WaterShapes.js | 15 | 15 | 0 | 0 |
| ledger/engine.js | 6 | 50 | 17 | 0 |
| statementText.js | 7 | 66 | 1 | 0 |
| GroundMaker.js | 4 | 5 | 0 | 0 |
| modifierPalette.js | 25 | 48 | 4 | 0 |
| Layout.js | 8 | 28 | 0 | 2 |
| Flags.js | 12 | 179 | 0 | 1 |
| BoardRunner.js | 1 | 176 | 0 | 0 |
| TileModifiers.js | 34 | 306 | 0 | 3 |
| encyclopediaChart.js | 4 | 5 | 0 | 0 |
| ContentAudit.js | 1 | 38 | 0 | 0 |
| TokenCard.jsx | 2 | 19 | 0 | 0 |
| BoardState.js | 106 | 360 | 0 | 7 |
| DndKit.jsx | 22 | 78 | 0 | 0 |
| MatBoard.jsx | 1 | 50 | 0 | 0 |
| SaveManager.js | 11 | 98 | 0 | 0 |
| tokenConstants.js | 38 | 39 | 11 | 0 |
| MatToken.jsx | 1 | 6 | 0 | 0 |
| lifecycleAudit.js | 1 | 16 | 1 | 0 |
| AnimationStudioModal.jsx | 1 | 0 | 0 | 0 |
| ReactRoot.jsx | 1 | 0 | 0 | 0 |
| GuildHallBoard.jsx | 1 | 7 | 0 | 0 |
| BankTab.jsx | 1 | 8 | 0 | 0 |
| EntityRibbon.jsx | 10 | 2 | 0 | 0 |
| CatchUpOverlay.jsx | 1 | 6 | 0 | 0 |
| useUIModals.js | 1 | 9 | 0 | 0 |
| TokenBubbles.jsx | 1 | 16 | 0 | 0 |
| legacySpriteNames.js | 1 | 2 | 0 | 0 (generated by tools/asset-rename) |

---

## Proposals, ordered by value

Value means: code that gets shorter or simpler, at low risk. "Moved" lines are not counted as saved.

### F1. EntityRibbon: seven props no caller passes (dead options) — DO

- **Where**: `src/ui/components/base/EntityRibbon.jsx:28-56` (props), `:58`, `:76-110`, `:175-223`.
- **Evidence**: `F_props.cjs … EntityRibbon` over all of `src/` (10 importing files, 24 call sites, tests too): the
  props `refId`, `itemId`, `typeId`, `interval`, `have`, `required`, `isDiscovered` are never passed. The only spread,
  `CatchUpOverlay.jsx:227`, spreads `{ [idAttr]: … }` where `idAttr` is always a `data-*` name (`:396`, `:492`, `:545`).
  No cms importer (0). The tests (`ItemTipsEverywhere.test.js`, `ScrollingNames.test.js`) pass none of them either.
- **Plan**: drop the seven props; `rawId = id`; remove the `!isDiscovered` branches (name `'???'`, sub-label
  `'Undiscovered'`, muted italic name class, the `PixelGlyph unknown` sprite branch, `isDiscovered` passed to
  `ItemIcon`, whose own default is `true`); remove `have/required` → `haveNeedText` quantity branch and `isRequirement`/
  `isShort` (always false, so the danger bar class at `:190` and the two `isShort ?` count classes at `:282`, `:304`
  always take their else side). `interval ||` drops from `subLabel`. Drop `haveNeedText` and `PixelGlyph` imports if
  nothing else in the file uses them (ShopPanel still uses `haveNeedText`, so the Formatters export stays).
- **Size**: about 25-30 lines removed, 1 file.
- **Not proposed** (doubtful): the `'xp'` kind branch. `id="xp"` could come from data at a call site
  (`CostLine`, `HideoutCard` pass ids from content); not proven unused.
- **Risk**: low; every removed branch is unreachable from today's callers. Hot path: no (drawn in cards/panels).
- **Proof unchanged**: `src/tests/ItemTipsEverywhere.test.js`, `ScrollingNames.test.js`, the CatchUp tests (6 files),
  TokenCard tests (19 files render it). Confidence high.

### F2. lifecycleAudit `auditLifecycleBlocks`: 541-line function, five copies of one item-list check — DO

- **Where**: `src/systems/core/lifecycleAudit.js:141-680`.
- **Seams**: the per-Token loop `:208-528` is one block per Token field, each independent (spawner `:250-274`, grows
  `:276-298`, foundation `:300-314`, shop `:316-372`, trickle `:374-387`, respawn `:389-436`, field `:438-460`,
  camp `:462-481`, shrine `:483-507`, blessings `:509-518`, enemy spawns `:520-527`), then four recipe passes
  `:536-680`. They share only the read-only maps, the label helpers and `err/warn`.
- **Repetition**: the pattern `list.forEach((entry, i) => { checkItemRef(err, `${base}[${i}].itemId`, …); checkPositive(err,
  `${base}[${i}].quantity`, `… quantity of ${show(entry?.itemId ?? '?')}`, entry?.quantity); })` appears five times
  (`:262-265` spawner.upkeep, `:292-295` grows.cost, `:319-322` shop.price, `:327-330` shop.bands price, `:377-379`
  trickle). The station-recipe filter `r?.skill === skill && !(Array.isArray(r.foundationKinds) && r.foundationKinds.length
  > 0) && stationKindOffers(kind, r)` appears twice (`:448`, `:494`) and the same "not a foundation recipe" test a third
  time as `isStationRecipe` (`:638`).
- **Plan**: (1) one `checkItemLines(report, base, namesWhat, qtyWhat, list)` helper replaces the five loops; (2) one
  `stationRecipesOf(skill, kind)` closure replaces the two filters, reusing `isStationRecipe` (hoisted); (3) optionally
  lift each block into `checkSpawner(ctx, id, def)` … functions in the same file, called in today's order, so the
  findings array keeps its order (tests use `toEqual` on whole arrays, e.g. `LifecycleAudit.test.js:118,134`).
- **Size**: (1)+(2) about 20 lines removed; (3) moves ~320 lines into ~11 named functions, no further saving.
- **Risk**: low. Messages must stay byte-identical (the CMS shows them; `cms/src/utils/constants.js` imports the
  module). Not a hot path (audit only).
- **Proof unchanged**: `src/tests/LifecycleAudit.test.js` (84 cases) plus the 15 chain/pack tests that import it
  (`MiningChain`, `FarmingChain`, `ForestsOwnTrees`, `FoundationsPack`, `CMSShrineBlock`, `ShopBandsLedger`, …).

### F3. CatchUpOverlay `Summary`: nine hand-written copies of one staggered row — DO (carefully)

- **Where**: `src/ui/components/hud/CatchUpOverlay.jsx:320-612`; rows at `:369-384`, `:401-416` (an IIFE), `:423-440`,
  `:445-460`, `:465-479`, `:497-511`, `:524-540`, plus `CountBars :221-239` and `ItemRows :248-268`.
- **Repetition**: every row is `const e = enter(); return <EntityRibbon … size="sm" className={e.className}
  style={e.style} />`.
- **Plan**: a plain function (NOT a component) `row(enter, props)` that calls `enter()` and returns the
  `<EntityRibbon size="sm" {...props} className=… style=… />`. Each site becomes one call; the IIFE at `:401` goes.
  ⚠️ It must stay a function called inline: `enter()` advances a stagger counter, and the row enters are taken during
  `Summary`'s render, before `Section`/`HeroGroup`/`CountBars` (which are components) take theirs. Turning rows into a
  component would move their `enter()` calls later and change every animation delay.
- **Size**: about 25-30 lines removed, 1 file.
- **Risk**: low-medium (the stagger order above). Not hot.
- **Proof unchanged**: `src/tests/CatchUpOverlay.test.js:478-486` reads the per-row `animationDelay`s; plus
  `CatchUpUndo`, `CatchUpOfferedAgain`, `CatchUpLeaveForLater`, `LevelUpFloat`, `ToolsBreakUi` tests.

### F4. ledger `buildWorld`: 454 lines, one function per rule family — SPLIT (readability; few lines saved)

- **Where**: `src/systems/progression/ledger/engine.js:332-788`.
- **Seams**: set-up `:333-386` (maps, `add`, `inputsOf`, `needKeys`, `coinGives`, `noteNeed`, `heroToolOf`); starter
  camp and Hall `:388-417`; per-Token rules `:419-565` (shop, spawner, grow, regrow, trickle, enemy drop, catch pools,
  work); recipes `:567-630`; theft `:631-661`; selling `:662-671`; item Use/chests `:672-699`; spots `:700-706`; rule
  grants `:708-751`; tools `:752-758`; one-off finds `:759-781`; tool names `:782`.
- **Plan**: build one `ctx = { add, inputsOf, needKeys, coinGives, noteNeed, heroToolOf, items, tokens, recipes, names,
  groves, … }` and move each family into a module-level `starterRules(ctx, content)`, `tokenRules(ctx, id, def)`,
  `recipeRules(ctx)`, `theftRules(ctx)`, … called in today's order. ⚠️ Rule order is meaning here ("reach keeps the
  first of equals", `:419-421`, and the spot-catch reordering `:565`), so the call order must not change. Also fold the
  repeated output-give literal `{ key, chance: chanceOf(o), perCycle: quantityOf(o) * chanceOf(o), ...amountOf(o) }`
  (`:505`, `:560`) into one `outputGive(key, o)`.
- **Size**: ~5-10 lines saved; ~400 lines moved into ~10 functions in the same file. Public surface unchanged
  (`buildWorld` signature and result).
- **Risk**: low-medium (ordering). Not a game hot path (CMS/balancer/encyclopedia tooling; 17 cms importers read
  only the exports, which stay).
- **Proof unchanged**: 50 test files import the module (e.g. `LedgerEngine*`, `ShopBandsLedger.test.js`, the chain
  tests); a deep-equal of `buildLedger(content)` before/after on the real content would be the strongest check.

### F5. MatBoard: the three engine readers and the hover picker move out — SPLIT (hot: keep identities)

- **Where**: `src/ui/components/board/MatBoard.jsx:185-212` (Tokens selector), `:232-289` (heroes selector), `:321-333`
  (flag points), `:361-404` (pointer-move hover picker), `:797-809` (`activeGroundSource`, `heroPlacement`).
- **Plan**: move the three selector bodies to a plain module `matBoardReads.js` as `readMatTokens()`,
  `readMatHeroes(state)`, `readFlagPoints()` (pure reads of BoardState/Flags/HeroMotion/EnemyMotion; they use no
  component state), passed to `useGameState` exactly as now. Optionally a `useMatHover(rootRef)` hook for the hover
  state + `handlePointerMove` + `clearHover` + the drag-clears-hover block (`:105-106`, `:120`, `:171-175`, `:294-300`,
  `:361-419`). The component keeps its memo layering (`plated`/`barred`/`taskJobs`/`campRingShown` keyed by value).
  `heroPlacement` (`:807`) is a one-line wrapper of `heroBoxAt`; it is imported only by `src/tests/MatRenderer.test.js`
  — keep the export or point the test at `heroBoxAt`.
- **Size**: ~0 saved, ~150 lines moved; MatBoard falls to ~520 lines and reads as "what is on the mat" + "how it is
  stacked".
- **Hot path**: yes (drawing). A module-level selector is at least as stable as today's inline arrow
  (`useGameState` keeps the latest selector in a ref, `useGameState.js:56-61`), and no extra work per frame is added.
  Do not add a context or a new subscription.
- **Layering**: `matBoardReads.js` would import only systems modules MatBoard already imports; no cycle.
- **Risk**: medium-low (the selectors' return shapes and the event lists must stay exactly the same).
- **Proof unchanged**: 50 test files import MatBoard (e.g. `MatRenderer.test.js`); plus the drag/draw benches on the
  director's schedule.

### F6. DndKit.jsx: drop-target geometry vs React providers — SPLIT (moves only)

- **Where**: `src/ui/dnd/DndKit.jsx:21-350` (scroll following, measuring, `smallestWithin` collision, surfaces,
  drop interceptors, `MEASURING`) and `:352-816` (contexts, `DragPointerProvider`, entity drags, `DeckDndProvider`,
  `useEntityDrag/Drop`, `DropTarget`, `mergeRefs`).
- **Plan**: move `:21-350` to `src/ui/dnd/dropGeometry.js` (pure DOM geometry + module state, no React). DndKit
  re-exports what it exports today (`followDropTargetScroll`, `measureDropTarget`, `smallestWithin`, `surfaceAtPoint`,
  `snapshotDndRegions`, `surfaceWithinRegions`, `interceptDrops`, `interceptedDrop`, `measureDragSource`), so the 22
  src and 78 test importers are untouched. `dropGeometry.js` must not import DndKit (it does not need to), so no cycle.
- **Size**: 0 saved, ~330 moved. Hot during a drag (collision per pointer move): an ESM re-export adds no per-call work.
- **Risk**: low. **Proof**: the 78 test files (e.g. `DragSurfaceSnapshot.test.js`, `DrawersExclusive.test.js`).
- Value is clarity only; do it only if the pass wants files under ~500 lines.

### F7. encyclopediaChart.js: model vs geometry, and a duplicated bounds grower — SPLIT (small saving)

- **Where**: model `src/ui/components/encyclopedia/encyclopediaChart.js:29-779` (ways in/out, words, `chartOf`);
  geometry `:781-1200` (metrics, widths, `layoutChart`, `grownBox`, `keepInSight`, `centreOn`, `clampPan`).
- **Repetition**: the min/max box grower is written twice (`layoutChart :1133-1137`, `grownBox :1150-1154`).
- **Plan**: one `boundsOf()` helper (`{ box, grow }`) used by both (~5 lines saved). Optionally move `:781-1200` to
  `encyclopediaLayout.js`; it needs `isPass`, `within`, `heldWord`, `pathIds`/`parentOf` from the model, and the model
  needs nothing back, so no cycle. Importers: 4 src (`EncyclopediaChartView`, `EncyclopediaPanel`, `encyclopediaParts`,
  `EncyclopediaScreen`) + 5 tests; keep re-exports or update the 9 import lines.
- **Risk**: low. Not hot (layout runs on open/expand). **Proof**: the 5 encyclopedia chart tests.

### F8. Pan-drag handlers written three times — SMALL DEDUPE + ticket

- **Where**: `EncyclopediaChartView.jsx:467-492` and `atlas/WorldMap.jsx:496-512` both hand-write the same
  `dropClick` ref + `onPointerDown → panDrag(…)` + `onWheel (shift swaps axes)` trio with their own
  `DRAG_START_PX = 5` (`EncyclopediaChartView.jsx:68`, `WorldMap.jsx:38`). `GuildHallBoard.jsx:278-307` rolls its own
  pointer-capture pan with `PAN_SLOP_PX = 4` (`:53`) instead of `ui/utils/panDrag.js`.
- **Plan**: a `usePanDrag({ get, set, clamp, scale })` hook in `ui/utils/panDrag.js` returning `{ onPointerDown,
  onWheel, dropClick }` for the two that already share `panDrag` (~15 lines saved). Leave GuildHallBoard's pan as is:
  moving it onto `panDrag` changes its threshold and its capture model (behaviour) → ticket candidate T1 below.
- **Risk**: low for the two; **Proof**: `EncyclopediaChart*` and `WorldMap*` tests (2 + 1 files).

### F9. GuildHallBoard: pan and title-measuring as hooks — SPLIT (moves)

- **Where**: `src/ui/components/board/GuildHallBoard.jsx:246-269` (title measuring + `staggerStars` nudges) and
  `:272-345` (pan state, drag handlers, centre-on-pick, glide animation).
- **Plan**: `useStarTitleNudges(ranks, skyVer, placed)` and `useSkyPan({ boardW, boardH, selected, at })` in the same
  file or a sibling. 0 lines saved; the 373-line component splits into three readable parts. Not a tick/frame hot
  path (the Hall screen). **Risk**: low-medium (effect ordering of the glide layout effect).
  **Proof**: 7 test files import it (`GuildHallBoard*`, `HallSky*`).

### F10. Small sure simplifications in hot or busy files — DO (tiny)

- `BoardRunner.js:838-840`: seven `check.reason === ALERT.X ||` comparisons → a module-level
  `const WAITS_SAYING_SO = new Set([...])` and `WAITS_SAYING_SO.has(check.reason)`. Same cost per tick (one Set lookup
  vs up to seven compares). Saves 2 lines, reads as a list.
- `BoardRunner.js:825, 877, 878`: `def?.name || tokenName(instance.typeId) || instance.typeId` three times → one
  local `nameOf()` (only evaluated on the alert paths, so no extra work on the fast path).
- `BoardRunner.js:459`: `config = def.config, overMs = 0` defaults are dead: both callers (`:784`, `:943`) pass
  them; `completeCycle` is not exported. Drop the defaults (keep `lane = LANE.FIRST`, which `:943` relies on).
- `TokenBubbles.jsx:182-199`: the spawner-alert and growth-alert channels are the same 8-line state+effect pattern →
  `useAlertChannel(instanceId, BOARD_EVENTS.X, readNow)`; `:203-214` still sets both on reset. ~8 lines saved; same
  subscriptions per Token (hot-ish: every mat Token mounts it — no added work).
- `BankTab.jsx:115-160`: the three drop handlers each repeat `if (payload?.kind !== 'item') return; if (payload.fromHeroId
  != null && payload.fromSlot != null) return unequipOrAnnounce(…)` → one `heroItemFirst(payload)` guard (~6 lines).
- `ReactRoot.jsx:117-138`: three settings `useState`s + one subscription → `useTableSettings()`; the `away` expression
  is written twice (`:252`, `:279`) and `corner={menuRight ? 'top-left' : 'top-right'}` four times. ~12 lines saved.
- Risk low for all; proof: BoardRunner's 176 test importers + the bench work check (`npm run bench -- --compare`,
  director's window) for the BoardRunner items; TokenBubbles 16 tests; BankTab 8 tests.

### F11. MatToken: four self-contained effect groups as hooks — OPTIONAL

- **Where**: `src/ui/components/board/MatToken.jsx:263-277` (slide skip after a drag), `:279-291` (landing hop),
  `:376-406` (settle / spawn / event-arrival mount FX), `:420-432` (Hall dip).
- **Plan**: `useSlideSkip(dragging)`, `useLandingHop(id)`, `useMountFx(id, refs, px, py, artScale)`,
  `useHallDip(isHall, innerRef, artScale)`, beside the existing `useWalkerFollow`/`useOpaqueBounds` in the file.
  0 saved, ~70 moved. Hot (one per mat Token): hooks add no work, but hook ORDER inside MatToken must stay the same
  for the mount-time layout effects (`settle` before spawn before arrival). **Risk**: medium-low.
  **Proof**: `MatRenderer.test.js` and the 6 MatToken test importers; the draw bench.

### F12. useUIModals: members only tests read — NOTE (dead-code lane may own it)

- `inspect.getByPane` and the whole `inspectByPane` state (`src/ui/hooks/useUIModals.js:35-39`, `:129`, `:145-151`,
  `:155`), and `fullscreen.open` (`:121`): grep of non-test `src/` for `getByPane|inspectByPane|fullscreen.open` finds
  only the hook itself; users are `src/tests/UIModalsStable.test.js:24,29` and a stub in `ShopPanel.test.js:78`.
  Removing them saves ~15 lines and one state update per inspect. Verified one way (src grep) plus cms (0 importers);
  reasoned, not verified for string/dynamic use. If removed, `UIModalsStable.test.js` loses those two assertions.

---

## Leave as is (a split would only move lines)

| file | why leave |
|---|---|
| `atlas/GroundMaker.js` (1578; `buildMaker` 1317) | One closure per mat size: every helper reads `MAT/COLS/ROWS/NX/NY/LATTICE/cellOfSample`. Lifting them out means threading 6-8 values through ~40 functions. Determinism-critical (header ⚠️ `:42-46`). Pure picture/terrain maths. |
| `atlas/Layout.js` (1311; `layout` 756) | Same shape: one closure over a seeded `random`, a spatial grid and placement state (`:563-889`). Order of random draws is the output. |
| `ui/components/board/terrain/TerrainGrass.js` (2096), `TerrainLattice.js`, `TerrainBlend.js`, `groundScreen.js`, `atlas/WaterShapes.js` (1886) | Painter/geometry maths; the deep nesting and 7-9-parameter helpers are local pixel walks. Splitting adds files, saves nothing. |
| `systems/effects/statementText.js` (1593) | Player-visible wording; `bodySegments` is a switch whose cases are each a different sentence, already backed by an `EFFECT_LINES` table (`:816-1205`). A table would not shorten it. At most move `EFFECT_LINES` to its own file (moves only). 66 test importers. |
| `config/registries/modifierPalette.js` (1548) | A data table (63 entries). Defaulting `when:'never'`/`scales:'value'` would change the objects the CMS reads. |
| `config/registries/legacySpriteNames.js`, `sprite-manifest.js` | Generated (`tools/asset-rename/generate-legacy-names.mjs`); whether the legacy table can go is a dead-code/migration question, not a split. |
| `systems/board/BoardRunner.js` `completeCycle`/`tick` | Long because each step's order is load-bearing (random draws, pay-then-fail, the bench's work check) and is commented as such. Only F10's small items. |
| `systems/board/TileModifiers.js` (1214) | A seam exists (axis resolution `:891-1225` vs aggregator rebuild `:1-890`), but the axis half reads the module's `aggregators` map; splitting needs a third module for the state, or `TileModifiers` re-exporting a file that imports it back = a **cycle** (gate fails). 34 src + 306 test importers. Not worth it. |
| `systems/board/Flags.js`, `HeroMotion.js`, `BoardState.js`, `SaveManager.js` | Every function shares the module's runtime state (`rt()`, bodies, the singleton). BoardState has 106 src importers. Splitting = churn. |
| `config/registries/tokenConstants.js` (45 exports) | Seams exist (station kinds `:131-270`, lifecycle terms `:280-590`, outputs `:600-660`, groves `:660-727`) but it has 38 src + 11 cms + 39 test importers; a facade with re-exports would only add files. |
| `ui/components/board/TokenCard.jsx` + `tokenCard.js` | Already split model (`tokenCard.js`) vs view (small section components). |
| `ui/components/dev/AnimationStudioModal.jsx` (666, 15 useStates) | A dev tool reached from `TestDashboard.jsx:316` only. Restructuring it buys nothing; whether to keep it is an owner question (ticket candidate T2). |
| `systems/core/ContentAudit.js` | Already one function per audit. |
| `ui/components/base/ParticleOverlay.jsx`, `combat/FightPanel.jsx`, `HeroBubbleLayer.jsx` | Long but already decomposed into named helpers; no repeated blocks found worth a finding. |

## Import-layering notes (ARCHITECTURE.md §7)

- None of F1-F12 adds an import edge across layers. F5 (`matBoardReads.js`) and F6 (`dropGeometry.js`) only take edges
  their parent already has; F4 stays inside one file; F7's geometry file imports the model one-way.
- The only split that would trip the gate is TileModifiers (see "Leave"): a re-export back into the source module
  makes a static cycle.
- MatBoard imports `ui/dev/perf/PerfProfiler.jsx` and `drawSwitches.js` (`MatBoard.jsx:59-60`), the known
  `ui/components → ui/dev` edge (45 of them); no split here changes that.

## Ticket candidates (behaviour would change; not clean-up)

- **T1** GuildHallBoard pans with its own pointer-capture code and a 4 px slop (`GuildHallBoard.jsx:53, 278-307`) while
  the Encyclopedia and World Map use `ui/utils/panDrag.js` with 5 px. Unifying them would change how the Hall sky drag
  starts. For: director, only if the owner wants one feel.
- **T2** `AnimationStudioModal.jsx` (666 lines) is a dev-only tool behind the QA panel; ask whether it is still used
  before any work on it (the QA panel rule is "only the essentials", CLAUDE.md). For: planning agent.

## Files written

- `C:\Users\16048\AppData\Local\Temp\claude\s\624048601009\scratchpad\F_oversized.md` (this report)
- `C:\Users\16048\AppData\Local\Temp\claude\s\624048601009\scratchpad\F_measure.cjs`, `F_measure_out.txt`, `F_top40.txt`
- `C:\Users\16048\AppData\Local\Temp\claude\s\624048601009\scratchpad\F_importers.cjs`, `F_props.cjs`
