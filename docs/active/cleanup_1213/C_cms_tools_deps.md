# Lane C: the CMS, tooling folders and dependencies (survey, read-only)

Worktree `cl2`, branch `cleanup/1213`, 2026-12-13. Ordered by value. Nothing in the repo was changed.
(One slip: a copy of a scratch knip config was written to the worktree root by mistake and deleted
at once in the next command; `git status` was clean afterwards.)

Tools run: the knip outputs in the scratchpad; my own knip run with a scratch config (CMS root
files and `cms/src/**/*.mjs` added to the project, tests as entries):
`scratchpad/knip.cms.json` -> `scratchpad/knip_cms.txt`; jscpd over cms/bench/scripts/tools
(`scratchpad/jscpd_c/`) and over cms+src for clones that cross the boundary (`scratchpad/jscpd_x/`);
two node scripts that grep each name (`scratchpad/orphan.mjs` -> `orphan.txt`,
`scratchpad/testonly.mjs` -> `cms_testonly.txt`). R9 (`docs/active/review/R9_dead_code_duplicates_cycles_lint.md`)
already covered the game-side knip list and the bench "unused files"; I did not redo that work.

---

## Process warning for the whole pass (read this first)

### C0. A clean-up edit to any of 39 named files makes the CMS ledger say its calibration is out of date
- `cms/src/engine/ledger/calibration.js:20-60` `CALIBRATED_FILES`: the ledger hashes the full
  text of 39 files (rates.js, statements.js, effectLibrary.js, tokenConstants.js, filterRegistry.js,
  reachRegistry.js, rareTables.js, BoardRunner.js, TileModifiers.js, TimedChanges.js, Growth.js,
  Camps.js, LiveEffects.js, CatchUp.js, guildUpgrades.js, hallStars.js, ... and
  `bench/calibration/{setups,engine}.mjs`). It compares the hashes with
  `bench/calibration/stamp.json`. Any edit stales the stamp, even one that only touches a comment
  or an `export` keyword. Until `npm run bench:calibrate` runs again, the ledger says the
  calibration is stale.
- Effect: the game does not change. The owner/balancer sees a "calibration stale" finding in the CMS.
- Advice: give every lane's edits to these files to one group, then run `bench:calibrate` once in
  a bench window at the end of the pass. Several lane-C items below touch these files:
  `statements.js` and `filterRegistry.js` in C1, and R9's Growth/TimedChanges/Camps deletions.
- Verified: read calibration.js:1-60; `calibrationStatus.js:10,52` reads the same files with `import.meta.glob`.

---

## Findings

### C1. `cms/src/utils/constants.js`: 99 re-exports and 4 constants nothing reads; with them gone, 4 game functions are dead too. VALUE: high
- **What**: `constants.js` is the CMS's vocabulary barrel. It re-exports game registries. knip
  (tests counted as entries) lists **99 names in it that nothing imports**. 95 are re-exports from
  the game, e.g. `MODIFIER_PALETTE…describeModifierDirection` :14-23, `WHEN`, `newStatementId`,
  `blankPayload`, `statementsWith` :30-42, `upkeepLine`, `rulesTextOf` :48-50, `CHARGE_MOMENT*`
  :97-102, the role/reach/filter/magnitude/placement/restriction groups :272-328,
  `TEMPO_BANDS`, `isInBand` :373-376. The other 4 are CMS constants: `EQUIP_SLOTS` :364,
  `ENEMY_TIERS` :382, `EV_CURVE` :386, `EV_VARIANCE` :394. Full list: `scratchpad/knip_cms.txt`.
  Every CMS file that uses one of these words imports it straight from the game
  (e.g. `cms/src/engine/ledger/statementSlots.js:8-24`, `rates.js:3-29`, `changePacks.js:13-25`).
- **Knock-on (other lanes, after C1)**: four game functions are read only through this barrel. R9
  ("Keep: used by the CMS") kept them for that reason. Once the barrel drops them, nothing reads them:
  `src/systems/effects/statementText.js:1591` `rulesTextOf` (3 lines),
  `src/config/registries/crime.js:127` `hasStealTable`,
  `src/config/registries/modifierPalette.js:1534` `isAuthorableModifier` (its other mention, :5,
  is a comment),
  `src/config/registries/magnitudeRegistry.js:144` `magnitudePhrase` (~14 lines; its other
  mention, :160, is a comment). No test uses any of the four.
  After C1, three more need only the `export` keyword dropped: `newStatementId` (statements.js:383,
  used at :449; **calibrated file**), `filterPhrase` (filterRegistry.js:201, used at :226;
  **calibrated file**), `MOVE_LASTS` (enemyMoves.js:34).
  About 15 more game exports become test-only after C1: `MODIFIER_BUCKETS`,
  `modifierValueRange`, `blankPayload`, `upkeepLine`, `RETIRED_STATION_KINDS`,
  `OFFERING_DEFAULTS`, `ENEMY_OVERRIDE_FIELDS`, `gearLevelRequirement`, `SPECIALS_RULE`,
  `canBreak`, `masteryFindsOf`, `MAGNITUDE_STATS`, `getMagnitudeStat`. Before calling them dead,
  run each through the 3-way grep in their own lane (`scratchpad/orphan.txt`).
- **Order matters**: `src/tests/CMSBoundary.test.js:115-133` checks that every name the CMS imports
  still exists in the game. Remove the barrel lines first, then the game functions.
- **Also**: the comment at `constants.js:384` says the EV dials are "consumed by `useGlobalStore`".
  That is false: nothing reads `EV_CURVE` or `EV_VARIANCE` (grep `-w` over cms/src/tests: 0 hits).
- **Verified**: my knip run; then for each name a word-grep over cms, src, bench, scripts and tools
  (`orphan.mjs`), and a check of every test that imports from `cms/src/utils/constants`
  (31 files, all import names not on the list, e.g. `breakChanceOf`, `campOf`, `STATION_KINDS`).
  `cms/cliCommands.mjs:198` loads only `DEFAULT_GLOBALS` from the barrel, by path.
- **Size**: about 100 lines out of 473 in constants.js, 1 file. Knock-on: about 25 lines over 4 game files.
- **Risk**: low (exports only; the Boundary test catches a mistake). **Confidence**: high.

### C2. The draw bench's `atlas` scene times out because the stress board has no world. VALUE: high (gives back a measurement)
- **Cause (verified in code)**: the stress boards are built by `src/ui/dev/perf/stressScenarios.js:150-174`
  (`GameState.initNew()` + `scenario.build`). Nothing on that path calls `World.createWorld`, which
  only `EngineBootstrap.js:274` calls for a real new game, and `StateSchema.js:272` starts
  `world: null`. So `worldView()` returns null (`src/ui/components/atlas/worldView.js:125-127`
  -> `Settling.growWorld` -> `worldState.currentWorld()`). `WorldScreen` then draws its "no world"
  panel, `data-world-page="none"`, which has **no `data-atlas-screen`**
  (`src/ui/components/atlas/WorldScreen.jsx:103-109` against :117). `atlasToggle` waits for
  `[data-atlas-screen]` (`bench/browser/scenes.mjs:100`) and gives up after 4 s. The click itself works:
  the selectors exist (`BubbleMenu.jsx:63`), and the hall scene uses the same click.
- **Fix (bench only, nothing a player sees)**: before the first click in `atlasToggle`, make a world
  for the page if it has none: `const G = window.__perf.game; if (!G.GameState.state.world) G.World.createWorld({ seed: 1 });`
  (`World` is on the engine object, `EngineBootstrap.js:105`; `__perf.game` spreads it,
  `perfHarness.js:577`). One open question: the world is drawn around the Hall's cell and the
  stress board never runs `Atlas.createStarterRegion`. One `--only=S2,atlas` run must show a real
  map and not an error panel. *Reasoned, not run.* The alternative, giving every stress board a world in
  `stressScenarios.js` or the scenarios, touches what the engine bench builds: do not do that.
- **Size**: about 3 lines, 1 file (`bench/browser/scenes.mjs`). **Risk**: low (draw-bench scene only).
  **Confidence**: high on the cause, medium on the fix until one run is done.

### C3. `cms/src/engine/connectivityAuditor.js`: the same 10-line block written out 15 times. VALUE: medium
- **What**: `for (const f of xFindings(...)) issues.push({ entityId, entityName, entityType, issueType: 'Data Integrity', severity, details: f.message.charAt(0).toUpperCase() + f.message.slice(1) [+ '.'] })`
  appears 15 times (grep: 15 hits on `f.message.charAt(0).toUpperCase()`, 31 `issues.push`), e.g.
  :199-209, :211-221, :285-297, :297-309, :309-321, :321-334. One helper
  `pushFindings(issues, findings, { severity, period })` would keep the order and the text.
  The variations are fixed versus `f.severity` mapping, and whether a trailing '.' is added.
- **Size**: about 120 lines out of 550, 1 file. **Risk**: low. The audit rows must stay byte-identical; the CMS
  audit tests (`CMSConnectivityAudit.test.js`) cover them. **Confidence**: high (read the blocks).

### C4. Dead code in the CMS (the code goes, not only the `export`). VALUE: medium
Each one grepped as a word over cms, src (tests included), bench, scripts and tools, and checked
against the CLI's by-path `load()` calls (`cms/cliCommands.mjs:198-555`).
| id | where | what | lines |
|---|---|---|---|
| C4a | `cms/src/components/shared/EntitySelect.jsx` | whole file, no importer (docs/archive only) | 146 |
| C4b | `cms/src/components/shared/EditorLayout.jsx:139,151` | `Metric`, `IdSyncField`, no reader | ~55 |
| C4c | `cms/src/engine/fileUtils.js:42` | `importWorkspace` (the disk workspace and `workspaceFromImport` replaced it) | ~17 |
| C4d | `cms/src/engine/recalculate.js:211` | `auditSummary` (its comment says the CLI prints it; the CLI does not load it) | 6 |
| C4e | `cms/src/stores/useEntityStore.js:440` | `makeModifier` | 6 |
| C4f | `cms/src/engine/progressionRows.js:9` | `levelOf` (the other `levelOf`s are local lambdas) | 4 |
| C4g | `cms/src/engine/ledger/profiles.js:96` | `BOOST_KINDS` | 1 |
| C4h | `cms/src/engine/ledger/statementSlots.js:1078` | `SLOT_VOCABULARIES` (its comment says it is "re-checked here"; nothing reads it) | 4 |
| C4i | re-export lines nobody reads | `LedgerRates.jsx:210` `export { BOOST_KIND_TEXT }`; `calibrationStatus.js:77` `export { CALIBRATED_FILES }` (bench/calibrate.mjs:34 imports it from `ledger/calibration.js`); `ledgerPace.js:200` `factorId`, `recipeKey` from the re-export list | 3 |
- **False positive, keep**: `boostLines` (`boostPack.js:488`). knip flags it, but `cliCommands.mjs:550` loads it by path.
- **Size**: about 240 lines, 9 files. **Risk**: low. The CMS is not a player surface, and none of this is rendered.
  **Confidence**: high.

### C5. Code exported but read only inside its own file (drop the keyword). VALUE: low-medium
- About 85 names over 45 CMS files. List: `scratchpad/cms_testonly.txt`, the rows with `tests=0` and
  `inFile>=2`, excluding constants.js. Examples: `cms/gameData.js` `readPlanFile`, `readBranch`,
  `SYNC_BRANCH`; `descriptionDictionary.js` six `get*Clause`; `ledgerReadout.js`
  `READOUT_FORMAT/VERSION/PROFILES`, `NOTES`; `sim/dials.js` `GPH_PINS`,
  `PURPOSE_GOLD_FACTORS`, `TOLERANCE_BRACKETS`; `workspaceFile.js` `WORKSPACE_FORMAT`,
  `writeAtomically`.
- A scripted edit. Caveat: the grep is by word, so a name repeated in an unrelated file hides
  itself; the list errs on the side of keeping. Redo the check per name before the edit.
- **Risk**: low. Two calibrated files are among them (`rates.js` has none on this list; check
  `ledger/*` at edit time). **Confidence**: medium (name grep, not a parser).

### C6. `gphAt` and `xphAt` are the same interpolation written twice. VALUE: low-medium
- `cms/src/engine/sim/dials.js:134-150` and `cms/src/engine/sim/xpPass.js:27-45`: a 16-line
  piecewise-linear walk over pins, copied (jscpd). The `xpPass` comment says the two are
  "deliberately identical in shape". One `pinsAt(pins, level)` helper.
- **Watch out**: `xphAt` returns 0 for an empty pin set, while `gphAt` would read
  `pins[undefined]`. Keep each caller's guard.
- **Size**: about 14 lines, 2 files. **Risk**: low (pure math; `EconSimXP`/`CMSEconomyCutover` tests). **Confidence**: high.

### C7. `buildPace` is one function of 3,069 lines. VALUE: medium, but a project, not a clean-up line
- `cms/src/engine/ledger/pace.js:232` (the file is 3,378 lines; the next top-level function starts at 3301).
  It is the largest file in the CMS and the largest function I found anywhere in the lane. Splitting
  it into named phases would make the ledger readable. The ledger's output must stay identical: the
  pace tests and the balancer's readout fingerprints guard it. pace.js is **not** in `CALIBRATED_FILES`.
- Other big CMS files (top 15 by lines): rates.js 1718, RecolorEditor.jsx 1581, TokenEditor.jsx
  1265, AnimationEditor.jsx 1162, statementSlots.js 1080, useEntityStore.js 1015,
  profiles.js 965, LifecycleBlocks.jsx 906, vite-plugin-cms-api.js 849, RecipeEditor.jsx 841,
  balance.js 840, Statements.jsx 794, RulesLine.jsx 742, numberPack.js 740.
- **Risk**: medium-high (engineer tier). **Confidence**: high on the size. The split itself is not designed.

### C8. Copy-paste inside the CMS and tools (jscpd, 57 clones, 1.0 % of 61,705 lines). VALUE: low
- **CMS and game: 0 clones that cross the boundary** (jscpd over cms/src + src, tests excluded). The CMS
  imports game logic and does not copy it. That is a good result; nothing to do.
- Worth a helper:
  `tools/cycles.mjs:29-70` and `tools/reachability.mjs:13-52` (42 lines, the import
  resolver and comment stripper; a third copy is in `src/tests/fixtures/sourceScan.js`).
  `bench/drag-commits.mjs:43-80`, `bench/stack-writes.mjs:38-73` and `bench/tick-commits.mjs:39-74`
  (the dev-server-with-Tailwind setup, about 30 lines x 3, plus 15 more at :291-328 / :301-315).
  `cms/src/components/editors/ChestBlock.jsx` and `RareTableBlock.jsx` (three blocks, ~44
  lines). `ItemEditor.jsx:491-509` and `TokenEditor.jsx:105-123` (19). `Statements.jsx:195-216`
  and `:507-529` (22). `LedgerPace.jsx:39-51` and `LedgerTimeline.jsx:75-87` (13).
  `vite-plugin-cms-api.js:246-257` and `:265-276` (12).
- **Risk**: low (tools); low-medium (CMS editors, owner-facing UI). **Confidence**: high (jscpd output read).

### C9. Stale or dead tooling config. VALUE: low-medium (stops false alarms on every run)
- **C9a `knip.json:3-11`**: the entries are `bench/*.mjs` and `tools/*.mjs`, so every `npm run dead-code` lists
  the same 7 false "unused files": `bench/calibration/{engine,worker}.mjs` (spawned and
  ssr-loaded, `bench/calibrate.mjs:46`, `calibration/worker.mjs:35`),
  `bench/catchup/{time,page,harness}.mjs` (CLI tools documented in `bench/README.md:364-373`;
  harness loaded at `time.mjs:54`), and `tools/asset-rename/{check-list,generate-legacy-names}.mjs`
  (`tools/asset-rename/README.md:4`; the second one generates `src/config/registries/legacySpriteNames.js`).
  R9 confirmed all 7 as keep. Fix: add these 7 as entries. (The knip `$schema` is already @6, and
  `.jscpd.json`'s `//thresholds` key is already gone, so those R9 items are done.)
- **C9b `knip.review.json:14-15`**: `ignoreDependencies` still lists `@google/generative-ai`, which is in no
  package.json or lock file (knip's own hint says so). It also lists the CMS's own dependencies
  because knip does not see `cms/package.json`. Declaring `cms` as a knip workspace would check
  them properly (*reasoned, not verified*). `project` leaves out `cms/*.{js,mjs}` and
  `cms/src/**/*.mjs`, so unused exports in the CLI and server modules are never reported (C5 found
  `cms/gameData.js`, `workspaceFile.js` and others that way).
- **C9c `eslint.config.js:26-38` against :186-201**: the global `ignores` has `'scripts/**'`, and a flat-config
  global ignore wins, so the "Node-side scripts" block's `scripts/**/*.{js,mjs,cjs}` never applies.
  scripts/ is never linted, although the comment at :183-185 says otherwise. `'archive/**'` (:33)
  names a folder that does not exist. `_art_leftovers/**` does exist (untracked, the owner's): keep it.
  Turning on scripts/ linting may show errors: a tooling change, not player-visible.
  (*reasoned from flat-config semantics, not run*)
- **C9d the `@` alias**: `vite.config.js:136-140` and `vitest.config.js:36` define `@` -> `src`,
  and `tools/cycles.mjs:49-50`, `tools/reachability.mjs:33-34` and `src/tests/fixtures/sourceScan.js:112`
  resolve it. No file in src, cms/src, bench, scripts or tools imports `'@/…'` (git grep for
  `['"`]@/`: 0 import hits). All five can go. Risk low: an import that used it would fail to resolve at build.
- **C9e `.gitignore`**: `sd.webui/` (:33, "Local Stable Diffusion installation": no such folder) and
  `dist-ssr` (Vite template leftover) are stale. Harmless; optional.
  `_builds/` (the director's test builds) and `.claude/skills/content/__pycache__/` show as untracked in
  the main checkout. Adding them to the ignore list is optional and is the director's call.
- **C9f `vite.config.js:142-146`** `esbuild: { loader: 'jsx', include: /src\/.*\.jsx?$/ }`: no
  non-test `.js` file in src holds JSX (grep: only string literals in two tests). Probably dead
  config. *Doubtful*: drop it only if `dist/` comes out byte-identical.
- **Size**: about 30 config lines over 6 files. **Risk**: low.

### C10. Dependencies. VALUE: low
- **Root**: every runtime dependency has an importer (`@dnd-kit/core` 72, `framer-motion` 9,
  `lucide-react` 17, `nanoid` 2, `fast-deep-equal` 2, `@dnd-kit/utilities` 2, `clsx` and
  `tailwind-merge` in `src/ui/utils/cn.js`, `@headlessui/react` only in `GIModal.jsx`).
  The `@fontsource/*` packages are imported by nothing, but `CREDITS.md:37-53` names them as the
  source of `public/fonts/` and of the licence text to ship: **keep**, and keep knip's ignore.
- **C10a `autoprefixer`** (`postcss.config.js:4`, and the three `bench/*-commits.mjs:54-62`): Tailwind v4's
  `@tailwindcss/postcss` already adds vendor prefixes, so autoprefixer looks redundant (*from
  Tailwind v4's design, not verified here*). It is a clean-up only if `dist/assets/*.css` comes
  out byte-identical without it; otherwise it changes CSS (look) and is out of scope.
- **C10b `cms/package.json:26-27`** `@types/react` and `@types/react-dom`: the CMS has no TypeScript and no
  jsconfig (`checkJs`). Unused (editor hints at most). Low.
- **C10c unlisted**: `esbuild` is imported by `src/tests/LandingGuardFirst.test.js:5` but is not in
  package.json (it arrives with vite). Either list it as a devDependency or use vite's
  `transformWithEsbuild`. `dot` (Graphviz) for `depcruise:graph` is an external binary; ARCHITECTURE.md:775 already says so.
- **C10d undocumented npm scripts**: `test:ui` (with `@vitest/ui`) and `test:watch` are
  documented nowhere; harmless (director's call to keep). `fx` -> `scripts/generate-fx.mjs` has a
  header "REWORK FLAGGED … not suitable" (:1-14); see C12. All npm scripts point at files that exist.
- **C10e the same tools at two versions in two apps**: root `vite ^7.2` / CMS `vite ^8.0`;
  `@vitejs/plugin-react` 5 / 6; `lucide-react 0.575` / `1.14`; `tailwindcss 4.2` / `4.3`;
  `eslint 10.8` / `10.2`. This is by design (two Vite apps), but `vitest.config.js:33-34` points the
  CMS's `lucide-react` at the **game's 0.575** copy in tests. CMS components are therefore tested
  against a different icon library version from the one they run with. See ticket candidates.

### C11. Two tools doing one job (the merge gate runs both). VALUE: low, a director call
- `npm run cycles` (`tools/cycles.mjs`, 223 lines) and `npm run depcruise`
  (`.dependency-cruiser.cjs` rules `no-static-cycle`/`no-circular`) both find import cycles.
  `node tools/reachability.mjs` (81 lines) and depcruise `no-orphans` and knip's unused files all
  find unreachable files. TESTING.md:26-27 puts both cycle checks in the gate. Retiring
  `cycles.mjs` would change the gate and the docs (TESTING.md, ARCHITECTURE.md:673,739, 3 skills
  call `npm run cycles`). A smaller option: share the one resolver (C8). Not a clear win either way.

### C12. scripts/ files that no doc tells anyone to run: the owner's old art pipeline. VALUE: low, needs the owner
- `scripts/process_art.cjs` (621 lines) and `scripts/watch_assets.js` (133) are the 512 px-master
  art pipeline from Jul/Aug 2026 (last real change 804fe186d, 2026-08-12). They are referenced only by
  the tracked `.agent/` folder (old agent personas: `.agent/agents/Artist/persona.md:77`), by
  `docs/archive/*`, and by mentions in `docs/active/research/terrain_art_list.md:87` and
  `refinement_pass_todo.md:292`. The main checkout still has `raw_assets/` (git-ignored), so the
  owner may still use them. **Not dead by the rule ("a doc tells someone to run it")**:
  ask the owner whether the `.agent/` personas and these two scripts are retired.
- `scripts/generate-fx.mjs` (268, `npm run fx`): its header calls the text-to-VFX approach unsuitable,
  "slated for rework"; `animate-enemy.mjs` (`npm run animate`, documented in `.agent/`) is its
  successor. They share ~40 copied lines (jscpd). Ask the owner too.
- Keep: `scripts/generate-icons.mjs` (a one-off tool documented in its header; the only user of
  `png-to-ico`), and all of tools/ and bench/.

### C13. bench/: nothing dead. VALUE: none (a negative result, so nobody looks again)
- All 19 `bench/scenarios/*` are in `bench/run.mjs:55-75`, or are shared by them (`cap.mjs`,
  `realistic.mjs`, `referenceMat.mjs`, `spread.mjs`, `hour-after-load.mjs`), or loaded by
  `src/ui/dev/perf/stressScenarios.js:64-79` (`envelope.mjs`). Every `bench/browser/*` and `bench/lib/*`
  module has an importer. The 4 `bench/micro/*.bench.js` run under `bench:micro`. Every SCENES
  entry in `bench/browser/scenes.mjs:182-198` can be picked with `--only` (the `atlas` one is broken: C2).

### C14. src-tauri: 44 icon files the bundle never uses. VALUE: low, doubtful
- `src-tauri/tauri.conf.json:34-43` builds only `msi`/`nsis` with 5 icons; `generate-icons.mjs`
  also writes `64x64.png` and `icon.png` (the runtime icon). Tracked but unused for a Windows-only
  bundle: `icons/android/**` (16), `icons/ios/**` (18), `Square*Logo.png` and `StoreLogo.png` (10;
  those are for Windows Store appx). `npx tauri icon` writes them back if ever needed. Deleting them
  changes no build. *Reasoned from the config.* No Rust change proposed.
  `capabilities/default.json` and `tauri.ship.conf.json` are in use.

### C15. CMS functions only tests call. VALUE: none (leave)
- `diskWorkspace.js:387` `disconnectDiskWorkspace` ("(tests)"), `ledger/rates.js:1365`
  `axisResolverOf`, `ledger/settings.js:479` `stageBudgetMs`, `ledger/world.js:265`
  `originFindings`, `:536` `worldChecks`, `sim/xpPass.js:16` `PRINTED_XPH_PINS`, `:125`
  `hoursForGold`. These are test seams or checks the tests drive. They are not clean-up items unless the
  planning agent wants the checks gone (`cms_testonly.txt`, rows with inFile=1).

---

## Leads for other lanes (seen on the way; not checked to lane depth)
- **`src/ui/components/atlas/AtlasTome.jsx` (260 lines) is mostly test-only.** Outside the file only
  `prefersReducedMotion` and `POP_UP_S` are used (`ArrivalCard.jsx:9`, `EncyclopediaScreen.jsx:15`).
  `AtlasTome`, `TomeSpread`, `placeBook` and `tabsTucked` are used only by `src/tests/AtlasTome.test.js`.
  `BookTab`, `usePageRects`, `PAGE_TURN_STEPS` and `PAGE_TURN_HALF_S` are used nowhere (WorldScreen
  replaced the book). Move the two live names out and remove the rest with its test. For the UI lane.
- C1's knock-on game functions (above).

## Ticket candidates (behaviour, docs or tooling; not clean-up)
1. **Draw bench `atlas` scene** (C2): a bench fault, a 3-line fix, one bench run to confirm.
2. **CMS tests use a different lucide-react from the CMS** (C10e): the CMS has 1.14 and tests alias it to the
   game's 0.575. An icon renamed between versions would pass or fail differently in tests and in the real CMS.
   Align the versions, or give the CMS tests their own copy. Director, tooling.
3. **`npm run hooks:install` is documented nowhere.** The pre-commit content/code-split hook that CLAUDE.md
   relies on is installed only by this script (`scripts/install-hooks.mjs:21` is the only mention). A fresh
   clone or new worktree has no hook. Add one line to TESTING.md or CLAUDE.md. For: planning agent.
4. **scripts/ is never linted** (C9c), despite the comment. Fixing it may show errors.
5. **`DEFAULT_GLOBALS` in `cms/src/utils/constants.js:401-470`** carries ~30 card-economy dials
   "kept only so the existing Settings screen renders" (comment :440). If the Settings screen no longer
   shows them, they are dead. I did not trace it; this is an owner-facing CMS screen. Owner/planning.
6. **Owner question** (C12): are `.agent/`, `process_art.cjs`, `watch_assets.js` and `generate-fx.mjs` retired?

## Counts
- Dead files: 1 (EntitySelect.jsx, 146 lines); 2 owner-question scripts (754 lines) plus generate-fx (268).
- CMS dead code: ~240 lines over 9 files (C4), plus ~100 barrel lines (C1), plus ~120 lines from the helper (C3).
- Export keyword only: ~85 CMS names (C5).
- Game functions dead after C1: 4, plus 3 keyword-only.
- Config: 7 knip false positives, 1 stale knip ignore, 2 stale eslint entries (1 dead block), 1 unused alias (5 places), 2 stale gitignore lines.
- Dependencies: 0 unused runtime; `@types/react(-dom)` unused in cms; `autoprefixer` probably redundant (needs a CSS diff); `esbuild` unlisted.
