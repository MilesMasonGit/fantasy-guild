# Lane E: duplicated logic (survey, read-only)

Worktree `C:\Users\16048\Projects\fantasy_guild_v2\.claude\worktrees\cl2` (branch cleanup/1213), 2026-12-13.

## How this was measured

- `npx jscpd` with the repo config (`.jscpd.json`: src/ without tests, minTokens 60, minLines 5):
  **42 clones, 379 duplicated lines (0.28 % of 135,892)**. Raw output:
  `C:\Users\16048\AppData\Local\Temp\claude\s\624048601009\scratchpad\E_jscpd_default.txt`.
- `npx jscpd --min-tokens 40`: **110 clones, 888 lines (0.65 %)**:
  `C:\Users\16048\AppData\Local\Temp\claude\s\624048601009\scratchpad\E_jscpd_40.txt`.
- The game code has very little textual duplication. Most of the real gain is in the **tests**
  (226,810 lines across 981 top-level test files), which jscpd's config leaves out.
- Semantic duplicates came from greps for small helpers, plus three scratch scripts:
  - `e_tools\fnfam.mjs`: groups test helper functions by name and body. Output in `e_testfam.txt`.
  - `e_tools\blocks.mjs`: finds repeated test blocks (vi.mock, beforeEach/afterEach, consts). Output in `e_testblocks.txt`.
  - `e_tools\crossnames.mjs`: finds functions defined in both cms/ and src/. Output in `e_cms_cross.txt`.
  - All of these sit under the scratchpad folder above.

The jscpd families, sorted:

| Verdict | Families |
|---|---|
| Real logic, worth one function | WorldCamera/HallCamera glide; terrainRegistry/TerrainGrass colour conversions; matTuning/playmatTuning stores; Fishing/Flags/FlagColours/Summons/HeroTools/Breakage `heroRecord`; GroundMaker/WaterShapes chaikin and math one-liners; mapPreview/groundSheets image decode; LandingMat/TitleScreen `useViewport`; scrollRule/specialsRule `listText`/`nameOf`/`asList`; module-store subscribe boilerplate (worldInspection/bankInspection, banners/itemStubs, fightPanelStore, CampReachRing/TaskRings/LevelUpFlashLayer) |
| Data or markup, leave | statements.js keyword rows; modifierPalette rows; chestTables/rareTables/itemUse doc blocks; FightPanel/FightTab icon buttons; DockEquipmentGrid/BankTab memo bodies; tokenCard/tokenTimers line lists; statementText; SaveMigration steps; Layout.js; bannerKinds |
| Performance-shaped, leave | TerrainBlend.walkSides / TerrainLattice.walk / TerrainMap.shoreDistance / TerrainLattice flood fill (8-neighbour bucket loops whose inner tests differ; a callback per neighbour would slow the ground build); WaterShapes/GroundMaker/RiverWater inline point-to-segment projections (7 sites; each also needs `t`; inline on purpose in pixel loops) |
| Coincidence | DealDamage/EffectActions; Growth/TileModifiers; weaponStyles/CombatFormulas; hallStars/ledger plan |

---

## Findings, ordered by lines saved × safety

### E1. Test mocks of NotificationSystem and RegistryManager: one shared module each (about 1,900 lines)

- **What.**
  - 422 test files repeat `vi.mock('../systems/core/NotificationSystem.js', () => ({ notify: vi.fn(), … }))`. Each is about 4 formatted lines.
  - 310 test files repeat `vi.mock('../systems/progression/RegistryManager.js', () => ({ RegistryManager: { recordItemGain: vi.fn() } }))`. Each is about 3 lines.
- **Evidence.** `e_testblocks.txt` and a node count over `src/tests/*.test.*`. There are 9 distinct bodies:

  | Copies | Body |
  |---|---|
  | 317 | NotificationSystem: `notify, warning, info, success, error, getQueue` |
  | 80 | NotificationSystem: the above plus `dismissAll, setQuiet` |
  | 14 | NotificationSystem: the 317 body plus `setQuiet` only |
  | 8 | NotificationSystem: no `getQueue` |
  | 2 | NotificationSystem: no `getQueue` |
  | 1 | NotificationSystem: no `getQueue`, no `notify` |
  | 301 | RegistryManager: `recordItemGain` |
  | 8 | RegistryManager: plus `recordKill`, `recordEnemyKill` |
  | 1 | RegistryManager: plus `recordEnemyKill` |

  Examples: `src/tests/AbundanceCharges.test.js:30` and `:34`, `src/tests/AtlasBanners.test.js:30`.
- **Proposed home.**
  - `src/tests/setup/mocks/notificationSystem.js` exports a superset (`notify, warning, info, success, error, getQueue: vi.fn(() => []), dismissAll, setQuiet`).
  - `src/tests/setup/mocks/registryManager.js` exports `{ RegistryManager: { recordItemGain, recordKill, recordEnemyKill } }`.
  - Each file then keeps one line: `vi.mock('../systems/core/NotificationSystem.js', () => import('./setup/mocks/notificationSystem.js'))`. Vitest accepts a factory that returns a module promise.
  - Do not use a global `setupFiles` mock. 559 test files do not mock NotificationSystem at all, and 9 of them import the real one.
- **Saved.** About 1,260 + 620 ≈ **1,900 lines** across 732 files. The edit is mechanical, a scripted replace.
- **Risk: low.** Tests only, no game code. The subtle difference is that the superset gives `getQueue`/`dismissAll`/`setQuiet` to the 11 files whose mock lacks them. That matters only if game code feature-detects those exports (for example `typeof getQueue === 'function'`); I did not check that. A `vi.fn` per file stays per file, because the module registry resets per test file.
- **Confidence:** high on the counts. The factory-import form is reasoned from vitest's documented API and has not been run.

### E2. Test fixture builders copy-pasted across files (about 1,500 lines)

`fnfam.mjs` grouped the top helpers by name and normalised body (`e_testfam.txt`). The biggest families:

| Helper | Copies | Distinct bodies | Biggest identical group | Notes |
|---|---|---|---|---|
| `seeded()` (mulberry32 stream) | 43 | 11 | 23 (`stream.draws++` form, e.g. `BuildPerksCatchUp.test.js:86-93`, `CampsCatchUp.test.js:112-119`) | 4 + 4 + 3 more are the closure form. The same generator already sits in `src/tests/setup/seededRandom.js:24` and `src/systems/atlas/seededRandom.js:13` (`mulberry32`) |
| `makeHero` | 79 | 47 | 7 + 5 + 4 + 4 | All-skills-at-50 hero, `generateHero` + level 50, with a level argument, 60 + equipment |
| `hero(id, skills)` | 54 | 28 | 12 (level 10) + 10 (level 50) + 5 (default forestry) | Only the level differs: one builder with a `level` option |
| `place(tile, typeId, heroId)` | 56 | 31 | 12 + 5 (with `uses`) + 4 (no rebuild) | e.g. `CombatEngaged.test.js:58-64` |
| `put(typeId, at)` | 52 | 30 | 7 + 5 + 4 + 3 | |
| `workspaceFromFiles(files)` | 33 | 6 | 23 + 4 + 2 + 2 | All six bodies do the same thing and differ only in braces and trailing commas, so 33 → 1 (CMS tests) |
| `newGame()` | 31 | 19 | 7 + 3 + 2 + 2 | |
| `freshBoard()` | 12 | 6 | 6 | |

Repeated blocks (`e_testblocks.txt`):

| Block | Copies | Notes |
|---|---|---|
| `afterEach(() => { SaveManager.currentSlot = null; …clearInterval…; GameLoop.stop(); localStorage.clear(); })` | 28 × 7 lines, plus 6 without `localStorage.clear()` | |
| CMS `afterEach(cleanup + clearResults + storedBefore check)` | 27 × 5 lines | |
| `const item = (id, name) => ({…material…})` | 21 × 4 lines | |
| `const C = (i) => …160 px grid` | 50 | One line each |
| `const run = (ms) => …BoardRunner.tick(100)` | 55 | One line each |
| `const tokenAt = …` | 27 | One line each |
| `const read = (file) => …` | 33 | One line each |
| `const store = () => useEntityStore.getState()` | 38 | One line each |

- **Proposed home.** `src/tests/fixtures/` already exists, with 50 modules such as `mat.js` (`placeAt`, used by 156 files), `noPerks.js` and `enemyCamp.js`. Add:
  - `fixtures/heroes.js`: `heroWith(id, skills, { level = 50 })`, `allSkillsHero(id, level = 50)`.
  - `fixtures/board.js`: `newGame()`, `freshBoard()`, `place()`, `put()`, `C`, `run`, `tokenAt`, `stopSaveLoop()` for the afterEach.
  - `fixtures/stream.js`: `makeStream(seed)` returns `{ state, draws, next }`.
  - `fixtures/cmsWorkspace.js`: `workspaceFromFiles`, `loadShipped`.
  - Note that `bench/fixtures.mjs` `makeHeroes` is already used by 74 files.
- **Saved.** About **1,500 lines** if only the identical sub-families move (rough sum of the counts above). Non-identical copies stay or take options.
- **Risk: low to medium, tests only.**
  - The `seeded`/`stream` copies drive `Math.random` in the catch-up equivalence tests. A shared `makeStream` must keep **per-file state** and the same `stream.state`/`draws` fields those tests reset and assert on. With identical bodies the draws are identical.
  - `place` variants differ in whether they call `TileModifiers.rebuildAround`. That changes what a test sees, so keep the variants as options, never merge them silently.
- **Confidence:** high on the counts. Savings are estimates.

### E3. One tiny store kernel for the ~38 hand-written listener stores (about 150–200 lines)

- **What.** 38 module-level `const listeners = new Set()` stores in src. Each repeats `subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }` (60 add/delete sites) plus an `emit`. 43 `useSyncExternalStore(` calls sit on top. Examples:
  - `src/ui/components/board/lookHere.js:16,58-61`
  - `src/ui/components/board/supportLit.js:10-26`
  - `src/ui/components/dock/heroDrawerCover.js:8-20`
  - `src/ui/components/limes/guidebookStore.js:8-15`
  - `src/ui/components/atlas/worldInspection.js:12-30` and `src/ui/components/drawer/bankInspection.js:24,108-119` (a jscpd clone)
  - `src/systems/notifications/banners.js:29,40-53` and `itemStubs.js:52,73-84` (a jscpd clone)
  - `src/config/matTuning.js:175`, `src/ui/components/board/terrain/playmatTuning.js:548`
  - The full list came from `grep -rnE "^(export )?const \w*(listeners|Listeners)\w* = new Set\(\)"`.
- **Proposed home.** `src/utils/signal.js` (no imports): `createSignal()` returns `{ subscribe(fn), emit(...args), get size() }`. Optionally add `useSignalValue(signal, getSnapshot)` in `src/ui/hooks/`.
- **Saved.** About 4–6 lines per store, so **150–200 lines**.
- **Risk: medium-low. The copies DIFFER in how they emit:**
  - 13 files iterate a copy (`for (const fn of [...listeners])`).
  - 15 iterate the live Set.
  - 6 use `listeners.forEach`.
  - With a live Set, a listener added during emit is called in the same emit, and one removed before its turn is skipped. With a copy it is the reverse.
  - Some pass arguments (`recipeFlip.js:13`, `matTuning.js` `fn(key, next)`).
  - `encyclopediaLink.js:61` uses the listener count as state (`isEncyclopediaOpen = () => listeners.size > 0`).

  A kernel must take the iteration mode per store, or each live-iteration store must be checked for a listener that subscribes or unsubscribes during emit. This does not touch engine work or random draws, since these are all UI or notification stores.
- **Confidence:** high on the pattern counts. The behaviour impact is reasoned, not verified.

### E4. WorldCamera and HallCamera: one camera-glide hook (about 70 lines)

- **What.** The glide state machine is copied:
  - arrive or skip
  - WAAPI keyframes on the camera plus a second layer
  - "settle" wait for steady frames (`SETTLE.frames/gapMs/maxMs`)
  - key-to-finish, with Escape left to the other view
- **Members.** `src/ui/components/atlas/WorldCamera.jsx:126-228` against `src/ui/components/board/HallCamera.jsx:80-177` (jscpd at 40 tokens finds 7 clone pieces, about 75 lines).
- **What differs (keep as parameters):**
  - phase names (`WORLD_CAMERA.TO_WORLD/WORLD` against `CAMERA.TO_SKY/SKY`)
  - direction sign (`-height` against `height`)
  - the second animated layer (`layerRef` against `tableRef`)
  - World measures the table anchor and sets `woodAt`, and uses the anchor's height
  - Hall's phase follows `open`/`away` props
- **Proposed home.** `src/ui/hooks/useCameraGlide.js`: `useCameraGlide({ phase, setPhase, toFar, far, toNear, near, cameraRef, layerRef, distance(el), escapeLeftTo })`.
- **Risk: medium.** The code is drawn: animation timing and the frame-settle workaround for the Hall's first-open stall. Behaviour should be identical if it is moved verbatim, but it must be checked in the running game: open and close the Hall and the World Map, with a key pressed mid-glide and with reduced motion. No engine or random-draw impact.
- **Confidence:** high that it is real shared logic. Reasoned, not verified that a hook keeps every effect-dependency subtlety (World's effect depends on `tableAnchor`).

### E5. Raw hero-record lookup copied ~22 times (about 60 lines)

- **What.** `(GameState.state?.heroes || []).find(h => h?.id === heroId) || null`. This reads the record without `HeroManager.getHero`'s rehydrate side effect.
- **Members.**
  - Named helpers:
    - `src/systems/board/Fishing.js:62-65`
    - `src/systems/board/FlagColours.js:69-72`
    - `src/systems/board/Flags.js:108-111` (already **exported** as `heroRecord`, but imported by nobody else)
    - `src/systems/board/Summons.js:51-54` (`recordOf`)
    - `src/systems/equipment/Breakage.js:33-36`
    - `src/systems/equipment/HeroTools.js:22-25`
    - `src/systems/combat/Ammo.js:45`
    - `src/systems/board/Orders.js:41`
    - `src/systems/notifications/routing.js:39` (via the `GameState.heroes` getter)
    - `src/ui/components/board/dragHints.js:145`
    - `src/ui/components/board/heroNeeds.js:25`
    - `src/ui/components/board/problemMark.js:184`
  - Inline: `HeroMotion.js:222`, `CatchUp.js:289`, `flagText.js:39,61,85`, `useHeroSheetRequests.js:10`, `ParticleOverlay.jsx:376`.
  - Name lookups: `hideoutCard.js:34`, `laboratoryCard.js:29`, `tokenCard.js:201`.
  - Found by grep for `heroes || []).find(`.
- **Proposed home.** A `heroRecord(id)` method next to the getter at `src/state/GameState.js:50` (`get heroes()`). Every member already imports GameState, so this adds no new import edge.
- **Saved.** About **60 lines** and 6 duplicate doc comments.
- **Risk: low.** Subtle differences:
  - `CatchUp.js:289`, `ParticleOverlay.jsx:376` and the `state.heroes` selectors in `DockEquipmentGrid.jsx:109`, `ItemDrawer.jsx:118,130` and `HeroInspectionSheet.jsx:41` use `h.id`, not `h?.id`, so they throw on a null roster entry. The selectors read from a store snapshot, not `GameState`, so leave them.
  - `HeroMotion.js:222` and `flagText` return `undefined`, not `null`. The callers only test truthiness (reasoned).
  - It is a read only, so it does not change engine work.

### E6. Atlas generation math one-liners and Chaikin smoothing (about 35 lines)

- **Members:**
  - `clamp`: `GroundMaker.js:68`, `RiverWater.js:22`, `WaterShapes.js:1156`
  - `dist`: `GroundMaker.js:69`, `WaterShapes.js:285`
  - `smooth`: `GroundMaker.js:70`, `WaterShapes.js:173`
  - Chaikin: `GroundMaker.js:321-335` (`chaikin`, whose comment says "as `WaterShapes.smoothPath`") is byte-identical to `WaterShapes.js:268-283` (`smoothPath`)
  - Direction: `GroundMaker.js:82-94` (`rng.dir`) duplicates `WaterShapes.directionSample/directionOf` (`:1843-1857`). It makes the same 2 draws per try and the same rejection test, and returns `[x/l, y/l]` the same way.
- **Proposed home.** Export them from `src/systems/atlas/WaterShapes.js`. `GroundMaker.js:3` and `RiverWater.js:3` already import from it, so this adds no new edge. `dir: () => directionOf(next)`.
- **Risk: low.** The arithmetic is identical, so the floats come out bit-identical. Region layouts are seeded with their own mulberry32, never `Math.random`, so the engine bench is unaffected. Region generation could be compared before and after (`AtlasGround` tests).
- The UI terrain copies of `smooth` (`TerrainGrass.js:175`, `TerrainPatches.js:43`, `TerrainLattice.js:166` as `smoothstep`, `ambientSky.js:86`, `HitboxRings.jsx:43`) could share one `src/utils/easing.js`. They are one line each, so the gain is consistency, not size.
- **Confidence:** high (read side by side).

### E7. hlsToRgb and rgbToHls copied between config and the terrain renderer (28 lines)

- **Members.** `src/config/registries/terrainRegistry.js:415-443` and `src/ui/components/board/terrain/TerrainGrass.js:271-299` are byte-identical (jscpd).
- **Proposed home.** Export both from terrainRegistry. `TerrainGrass.js:5` already imports `generatedOf, DEFAULT_LOOK` from it. Alternatively use a pure colour leaf, `src/config/colourSpace.js`, together with TerrainGrass's `rgbToHsv/hsvToRgb` (`:336-358`).
- **Risk: very low** (pure functions, identical). Confidence high.

### E8. matTuning and playmatTuning: one tuning-store factory (about 45 lines)

- **Members.** `src/config/matTuning.js:156-215` and `src/ui/components/board/terrain/playmatTuning.js:529-580` (jscpd). Both do load-clamp-from-localStorage, `persist`, a `listeners` Set, `set` clamped to range, `reset` and `isTuned`.
- **What differs:**
  - matTuning reads storage and accepts `set` only when `TUNABLE` (dev or perf builds). It skips `RETIRED_DEFAULTS`, and `reset` emits only when something changed.
  - playmatTuning reads storage and accepts `set` in **every** build, and `reset` always emits.
- **Proposed home.** `createTuningStore({ tunables, storageKey, enabled = true, retired = {}, emitOnNoopReset })` in a leaf module under `src/config/`. matTuning is a config leaf imported by the CMS, so the factory must be pure, with no UI imports.
- **Risk: low.** Keep the differences as options. See ticket candidate TC3 for the gate difference.

### E9. Repeated "and/or list" joiners (about 35 lines)

- **Members** (plain-text versions, "a, b and c"):
  - `systems/core/scrollRule.js:49`
  - `systems/core/specialsRule.js:59`
  - `systems/progression/hallStarText.js:133-136` (`andList`)
  - `systems/core/ContentAudit.js:1135-1138` (`joinPlaces`)
  - `ui/components/board/heroBubbles.js:12-15` (`joinNames`, already exported)
  - `systems/board/Orders.js:86` (inline)
  - `systems/core/fishRule.js:30` (maps names first)
- **Members** ("or" versions):
  - `config/registries/toolKinds.js:154`
  - `systems/atlas/TerrainMap.js:136`
  - `systems/board/SiteRules.js:21`
  - `systems/core/ContentAudit.js:227`
- **Members** (i18n versions, which build through `t()` and must stay with their keys):
  - `ui/components/drawer/ItemInfo.jsx:19-22`
  - `ui/components/board/problemMark.js:168`
  - `ui/components/board/tokenTimers.js:106`
  - `systems/atlas/regionNames.js:41-44` (`TEXT.AND`)
- **Proposed home.** `joinWords(list, conj = 'and')` in `src/utils/Formatters.js`. It has no imports, so the CMS-loaded core rules can take it.
- **Risk: low, but the output is player and author text**, so it must stay byte-identical:
  - `SiteRules.js:21` falls back to `'a Token'` for an empty list.
  - `toolKinds.js:154` returns `labels[0]` (undefined for an empty list) where the others return `''`.

  Keep those fallbacks at the call sites.

### E10. FNV-1a and the single-step mulberry hash, ~7 copies (about 25 lines)

- **FNV-1a members:**
  - `src/systems/atlas/seededRandom.js:29-36` (`seedFromText`)
  - `src/systems/board/HeroMotion.js:232-236` (`seedOf`)
  - `src/ui/components/board/fx/fxRandom.js:9-17` (`seedOf`)
  - `src/systems/core/unansweredSummary.js:29-36` (inside `fingerprint`)
  - `src/ui/components/board/terrain/TerrainBlend.js:99-105` (`pairHash`)
- **Single-step mulberry members:** `HeroMotion.js:238-243` (`homeRandom`) and `ui/components/board/levelUpFlash.js:90-96` (`hash`) are one step of `seededRandom.mulberry32`.
- **Proposed home.** `src/systems/atlas/seededRandom.js` (already pure). Add `fnv1a(text)` and `mulberryStep(state)`.
- **Risk: low to medium.**
  - **The copies differ:** `seedFromText` iterates **code points** (`for…of`, `codePointAt`) while the others use **UTF-16 units** (`charCodeAt`). The results differ for characters outside the BMP. Ids are ASCII today, but a merge must keep both forms or prove the inputs are ASCII.
  - `HeroMotion.homeRandom` runs on the engine tick, so the engine bench's work check must pass. The arithmetic is identical, so the draws should be too.
- The other hashes (`WaterShapes.hash32`, `TerrainLattice.hash01`, `worldPicture.hash`, `lootSparkles.hash`, `fxRandom.fxNoise`) are **different functions**. Merging them would change pictures, so leave them.

### E11. "Is this an enemy?" defined in 10+ places (about 15 lines, one definition)

- **Copies of `def?.enemy?.level != null`:**
  - `config/registries/enemyProfile.js:55` (the canonical `isEnemyDef`)
  - `config/registries/summonLook.js:20`
  - `config/registries/mastery.js:250`
  - `config/registries/tokenRegistry.js:212`
  - `systems/core/crimeRule.js:24`
  - `systems/core/lifecycleAudit.js:71`
  - `systems/core/specialsRule.js:55`
  - `systems/core/wearRule.js:74`
  - `systems/progression/Mastery.js:92`
  - `ui/components/board/tokenCard.js:121`
  - `cms/src/engine/lootLinkProposals.js:24`
- **Why they are copies.** The comments give import cycles as the reason: enemyProfile imports the Token registry, and the CMS plain-Node pack check cannot load registries.
- **Proposed home.** A leaf with no imports, `src/config/registries/enemyKind.js` (`isEnemyDef`), re-exported from enemyProfile so the existing imports keep working.
- **Risk: very low** (identical expression). But see TC1: other code uses a *different* test for "enemy".

### E12. Viewport and resize-measure hooks (about 20–60 lines)

- **Viewport hooks.** `useViewport` in `src/ui/components/title/LandingMat.jsx:15-24` and `TitleScreen.jsx:11-20` is identical (jscpd). `useViewportWidth` in `src/ui/components/atlas/WorldScreen.jsx:32-40` is a variant. Move them to `src/ui/hooks/useViewport.js`, next to the existing `useElementSize.js`. That saves about 20 lines at low risk.
- **Resize-measure effects.** About 20 components hand-write the same `measure(); window.addEventListener('resize', measure); return () => removeEventListener` effect, for example `MatControls.jsx:171-181`, `MatTopBar.jsx:227-237`, `nav/Bubble.jsx:175-187`, `BankTab.jsx:363-369` and `ItemDrawer.jsx:286-292` (jscpd pairs).
  - A `useResizeMeasure(measure, deps)` would save about 3 lines each, roughly 40–60 lines.
  - Risk: medium-low. The deps arrays differ (one has an eslint-disable), and some also attach a ResizeObserver.

### E13. Image to pixels decode (about 15 lines)

- `src/ui/components/atlas/mapPreview.js:158-175` and `src/ui/components/board/groundSheets.js:50-66` are the same canvas decode. One returns `{width, height, data}`, the other `data`.
- `src/ui/components/atlas/WorldMap.jsx:52-82` is close.
- **Proposed home.** `src/ui/utils/decodePixels.js`. **Risk: low.**

### E14. CMS re-implementing game helpers (small)

- `cms/src/components/editors/RecipeEditor.jsx:268` `buildsOnFoundation` is byte-identical to `src/config/registries/recipePoolRegistry.js:125`.
  - Its comment says the CMS cannot import that file because of Vite globs. That is a hypothesis: the CMS already imports ~60 game modules.
  - The cheap fix is to move the one-liner into a pure leaf that both import.
- `cms/src/engine/numberPack.js:29` `isPlanned` re-implements `src/systems/progression/ledger/plan.js:163`, and numberPack already imports from plan.js (`:25`).
  - They are equal only if `statusOrNull` does no normalising (trim or case). I did not check that, so it is doubtful.
- `cms/src/engine/ledger/rates.js:849` `growSkillOf` mirrors `src/systems/board/TileModifiers.js:1032` through a "book" reader. It is fine as is, since the signatures differ.
- `isPlainObject`/`isObject`/`text`/`whole`/`asList`/`nameOf`/`skillName` one-liners are repeated about 25 times in src and about 25 in cms (`e_cms_cross.txt`; e.g. `config/registries/{catchPools,chestTables,crime,fishingSpots,fishRules,itemUse,rareTables}.js` `text`).
  - **Net saving is about 0 lines**: a one-line definition becomes a one-line import.
  - Variants differ: `text` returns `null` in some files, `''` in `hallStars.js:60` and `mastery.js:42`, and does not trim in `ledger/engine.js:225`. `syncGuard.js:38` returns a truthy value, not a boolean.
  - **Recommend: do not unify** unless a file is touched anyway.

---

## Parallel systems checked (point 4): mostly already unified, leave

- **HeroMotion and EnemyMotion** (`systems/board/HeroMotion.js` 661 lines, `EnemyMotion.js` 291 lines): the shared part, stepping toward a point, is already `walking.js` `stepToward`, imported by EnemyMotion:12. The rest is different behaviour (pottering, walk-in and home for heroes; tethers and spawner re-homing for enemies). No unification.
- **AnimatedHeroSprite and AnimatedEnemySprite** (147 and 182 lines): the sheet grids differ (8×3, one row per state, against 4×4, two rows per cycle). Rendering differs on purpose (an img transform against `background-position`, with a ⚠️ comment on a flip bug). Only the outline-ring update (~6 lines) is shared. Leave.
- **Tooltips and popovers**: already one `FloatingTip`/`Tooltip` (`ui/components/base/Tooltip.jsx`, 26 importers). `TopBarTip` is a 3-line wrapper. The badge popovers share `placeUnder`. GuildHallEffectsPopover has its own placement (`effectsPopoverPlace`) plus a ResizeObserver, which is a different job (centred on the star). Leave.
- **Bars and rings**: `VitalBar` (6 users), `HealthBar` (mat), `ProgressBar` (1 user) and `WorkBarLayer` have different looks. Only the `cur/max` text is shared (`healthBar.js:74-78` `matHealthText` against `VitalBar.jsx:41`). VitalBar could call `matHealthText`, but that adds rounding/clamp-to-0 that VitalBar lacks, which would change the text for fractional or negative values. Leave.
- **Event catalogues**: `systems/core/engineEvents.js`, `systems/board/boardEvents.js`, `ui/hooks/heroHpEvents.js` and others. A script cross-checked every string value: none appears in two catalogues. This is a domain split, not duplication.
- **Poll and timer wrappers**: already one (`ui/components/board/frameClock.js` `onPoll`/`onDue`). Only 8 raw `setInterval` uses remain (GameLoop, SaveManager, LandingScene, routing, dev tools).
- **Upkeep number formatters** (`UpkeepSummary.formatRate` against `MatUpkeepBadge.formatTotal`) round differently on purpose (the badge shows one decimal and `<0.1`). Leave.

---

## Ticket candidates (behaviour differences found; not clean-ups)

- **TC1. "Enemy" means different things in different places.**
  - The engine and rules say a Token is an enemy when `def.enemy?.level != null` (E11).
  - The mat UI uses a truthy `def.enemy`: `ui/components/board/hitAnimations.js:113` (combat hit animation), `MatToken.jsx:232` (enemy animation sheet), `MatToken.jsx:315` (walker), `TokenCard.jsx:929` (card clock).
  - The ledger and encyclopedia use `isObject(def.enemy)`: `systems/progression/ledger/engine.js:296,427,1021`, `ui/components/encyclopedia/encyclopediaModel.js:180`, and in the CMS `boostPack.js:140,245`, `ledger/pace.js:2353`, `ledger/profiles.js:288,294`, `rates.js:1288` and `world.js:187`.
  - Result: a Token with an `enemy` block but no level walks and animates like an enemy and is filed as an enemy by the ledger, but is not fightable. Low severity, because half-authored content is expected, but the definition should be one. Found by grep, not verified in the running game.
- **TC2. The CMS boost pack's "growing skill" differs from the game's.**
  - `cms/src/engine/boostPack.js:124-129` uses `config.skill || camp.skill`, then the `respawn` regrow target.
  - The game's `TileModifiers.js:1032-1040` (and the ledger's `rates.js:849`) follows the `grows.into` chain through `config.skill` and falls back to `ALL`.
  - A boost aimed at a crop may be classified differently by the pack tool than by the game. Reasoned, not verified.
- **TC3 (doubtful, dev-only).** `playmatTuning.js:531-546,568` loads stored tuning and accepts `setTuning` in every build, including the shipped build. `matTuning.js:151,173,201` gates both on dev and perf builds. It only matters if a ship build ever has stored playmat tuning, which affects looks only.
- **TC4 (comment check).** `RecipeEditor.jsx:265` claims the CMS cannot import `recipePoolRegistry.js`. Check this before acting on E14.

## Totals

| Finding | Lines saved |
|---|---|
| E1 | ≈ 1,900 (tests) |
| E2 | ≈ 1,500 (tests) |
| E3 | 150–200 |
| E4 | ≈ 70 |
| E5 | ≈ 60 |
| E6 | ≈ 35 |
| E7 | 28 |
| E8 | ≈ 45 |
| E9 | ≈ 35 |
| E10 | ≈ 25 |
| E11 | ≈ 15 |
| E12 | 20–60 |
| E13 | ≈ 15 |

**Game code: about 500–600 lines. Tests: about 3,400 lines.**
