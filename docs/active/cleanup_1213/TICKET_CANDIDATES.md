# Ticket candidates from the clean-up pass (13 Dec)

For: planning agent. The clean-up pass may not change behaviour, look or
text, so these were written down and left alone. Each names the survey
report in this folder that holds the evidence. None is verified beyond the
survey's own check unless it says so.

## Would change what the player sees or reads

- **Guidebook promises a "No Salmon here" bubble that never shows.** The
  event `LURE_FISH_ABSENT` is published but nothing listens. (I_leftovers)
- **`SHRINE_LIT` has no listener.** Either a cue was meant or the event can
  go. (I_leftovers)
- **Grey filters on resting Tokens, limping heroes and Atlas cells** use CSS
  filters, which drawing rule 7 forbids for cost. (K_draw_hotpaths)
- **TaskRings sets `mix-blend-mode` across the whole mat.** Same cost rule.
  (K_draw_hotpaths)
- **Guild Hall drag starts after 4 px, everywhere else after 5 px.**
  (E_duplication)
- **Micro 5 can still sit in a saved font setting.** (D_text_css)
- **`.ui-frame-chamfer-purple` is reserved by UI_STYLE.md but unused.** Keep
  the reserve or drop it. (D_text_css)
- **The Atlas uses `z-[105]` beside the `--z-atlas` variable.** (D_text_css)
- **UI_STYLE.md:439 still describes tag pills** whose code and text are
  gone. (H_comments_ui_docs)

## Engine rules that look inconsistent

- **"Is this an enemy" is decided three ways** (`enemy.level`, `def.enemy`,
  an object check). (E_duplication)
- **The CMS boost pack's growing-skill rule differs from
  `TileModifiers`.** (C_cms_tools_deps)
- **`EnemyMotion` runs `attachUntethered` and `rehomeOrphans` twice a
  tick.** Removing one changes the bench's work fingerprint, so it needs a
  ruling. (J_tick_hotpaths)
- **`board.orders` is stored in every save but never read.** Removing it is
  a save-shape change. (B_engine_dead)
- **`HeroRehydration` deletes retired fields and reads `isVillager`**; not
  proven dead. (I_leftovers)
- **`statements.js` `blankPayload` writes the retired `target: 'hero'`.**
  (C_cms_tools_deps)
- **`SettingsManager.get` compares against the string `'undefined'`.**
  (B_engine_dead)
- **`SaveManager.reset` leaves the backup save in place.** (I_leftovers)
- **The hideout card model's `last` field may be dead.** (A_ui_dead)
- **`DEFAULT_GLOBALS` still carries card-economy dials.** (I_leftovers)
- **`Atlas.js` (engine) imports `ui/dev/starterCampDev.js`.** (B_engine_dead)
- **AssetPreloader's critical list names an `icon` folder that does not
  exist**, so UI icons in `assets/ui` are not held for the first screen.
  (I_leftovers)

## Tests and tooling

- **Two content-rule tests have been skipped since 18 Aug**
  (`ContentRules.test.js:245`, `:276`). (L_tests)
- **Wall-clock assertions** that can fail on a busy PC:
  `EconSimRunner:89`, `EconSimAdversarial:200`, `ShareGround:412`. (L_tests)
- **`ItemDrawer.test` is flaky under load** (the Select-mode click case).
  (L_tests)
- **`SpriteFxPlugin` tests share one fixed temp folder.** (L_tests)
- **CMS tests alias `lucide-react` to the game's copy.** (C_cms_tools_deps)
- **`scripts/` is never linted** (a global ignore in the eslint config).
  (C_cms_tools_deps)
- **`npm run hooks:install` is not documented.** (C_cms_tools_deps)
- **Bench fixtures lack respawn types, Hall stars and a station whose
  output is a Token**, so those paths are not measured. (J_tick_hotpaths)
- **The draw bench's `atlas` scene cannot open the Atlas** (stress boards
  have no world) **and there is no `title` scene.** The clean-up pass will
  repair the bench side; listed here so it is tracked. (C_cms_tools_deps,
  K_draw_hotpaths)
- **Ticket ids inside strings**: `SpriteLayer.js` log "(D-138)",
  `lifecycleAudit.js` "SP-70", `matTuning.js` "HM-1". Changing a string is
  a text change. (G_comments_engine)

## Docs out of date

- `ARCHITECTURE.md` §3.2, §5.4, §5.5, §7, §8. (H_comments_ui_docs)
- `WINDOW_GAME.md` lists seven methods that do not exist.
  (H_comments_ui_docs)
- `PERFORMANCE.md` engine table and line 709. (J_tick_hotpaths)

## Owner questions

- **Old art tooling**: `scripts/process_art.cjs`, `watch_assets.js`,
  `pixel_forge.html`, `.agent/`, `cms/backups`. Still used? Left alone.
  (I_leftovers)
- **Animation Studio modal**: keep? (A_ui_dead)
- **The title screen's unreachable looks** can go once the landing
  eye-check is accepted. (A_ui_dead)
- **T-195's remaining leftovers.** (I_leftovers)

## Added while building (slices 5 to 11 and the speed-up branches)

### Small trade-offs that are the owner's call (recommended: leave as is)

- **World Map hover areas re-render on every pan move.** Skipping that work
  would let an open tip re-clamp one pointer move late after a window resize.
- **Limes's mark watches every change on the page.** Narrowing it could land
  the mark a frame earlier or later in rare cases.

### Drawing and engine cost, not fixed

- The Atlas "you are here" glow animates while the window is minimised; a
  pause that restores its phase looks possible.
- The title screen draws a hidden meadow; whether it shows during a load's
  catch-up needs a look on a desktop build before anything changes.
- The mat's box is read on every pointer move; a cache needs scroll, zoom
  and resize invalidation.
- The World Map camera measures after every render.
- A whole-mat or push search that misses its memo still costs milliseconds
  on a busy mat (4 to 20 ms); spatial pruning would help.
- `registerRecipePools({ takeOver })` can change a Foundation's recipes
  without changing the recipe count that two memos key on (test and dev
  paths only today); `recipePoolsVersion()` should be the key.
- The hero loadout freshness check is about a third of a Work Time read.
- The skip badges cost 55 to 78 µs a tick on a 300-Token mat.
- The ground painters' on/off switches can never be off in the game, but
  live tests use the off position as a reference: keep or delete with tests.

### Copies that differ, so were not folded (wording or behaviour decisions)

- List joiners: `TerrainMap.needsText`, `fishRule.listOf`, `SiteRules`
  ('a Token'), `toolKinds` (`labels[0]`) read differently from the shared
  `joinWords`.
- Hero lookups: `Orders.heroOf`, `routing.heroOf`, `HeroMotion.isWounded`,
  `CatchUp.heroName` (throws on a null roster entry).
- Hashes: `fxRandom.seedOf` and `seedFromText` disagree on null and on
  characters outside the BMP; `levelUpFlash.hash` differs from a mulberry
  step on NaN, negative fractions and Infinity.
- `WorldScreen.useViewportWidth` tracks width only and skips equal widths.
- Reduced-motion reads still inline: `lootBob.js:42`, `stubGlide.js:13`,
  `OrderDragLine.jsx:31`, `EncyclopediaChartView.jsx:73`.

### Tests and tooling

- `heroBubbles.blockedText` is kept as "the record" of retired hero lines
  (`speech_bubble_lines.md:88`); decide where that record lives.
- `HallCamera.test.js:483` pins ReactRoot's source text exactly.
- RiversAsWater's banks test passes with the least-width clamp removed and
  with the bank noise off; a loop over no river places would pass empty.
- No test pins the "node fully mastered" wait in the tick runner.
- Nothing fails now if a ground look number stops being read.
- About 25 test titles and two identifiers still say "slider".
- `src/config/matTuning.js:9-11` and `:163` still describe the ground
  numbers as a tuner.
- `vite.config.js` runs plain `.js` files through the jsx loader; removing
  that block changes the build, so it is live: find out why it is needed.
- `src/tests/fixtures/sourceScan.js:112` still resolves the retired `@/`.
- The strict dead-code check with tests excluded now lists about 183
  test-only exports, `textSizes.js` and 3 dev dependencies: needs triage.
- The CMS's own lint shows old errors in `vite-plugin-cms-api.js`,
  `descriptionDictionary.js`, `pace.js:2949`, `LedgerTree.jsx`.
- `createTokenInstance` keeps an empty third argument because the bench,
  the QA panel and about 60 tests pass an origin after it.
- T-316 is done by removal (edge strips); T-391 (two tuner stores) is moot.
- `docs/active/research/terrain_art_list.md:398` cites removed functions;
  a research harness that sets a removed look number now gets an error.

## Added while building (slice 12, styles, docs and the comment passes)

### Would change what the player sees or reads

- The boot loader's "critical art" pattern names an `icon` folder that
  matches nothing, so UI icons never hold back the loading screen
  (`AssetPreloader`, `CRITICAL_RE`).
- The content audit warns that only one Mythic may be on the mat, and
  `tokenConstants.js` said rarity gates it; nothing in the engine enforces
  such a rule. Decide: build the rule or drop the warning.
- The content audit's "not a currency a Token may mint" message is stale
  (currency outputs pay nothing), and two finding strings still say
  "(allowed until the content pack lands)".
- Ticket ids inside strings a person can read: `SpriteLayer.js:662`
  ("D-138", a log line) and `lifecycleAudit.js` near 268 ("SP-70").
- `quests/guidebookText.js` is player text: the writer's file by nature,
  though it is not on the writer's list.

### Engine and code slips (harmless today)

- `SaveManager.reset` in the browser leaves the slot's backup; no caller.
- `SettingsManager.get` compares against the string 'undefined'.
- `DevTools.giveItem` passes an argument `addItem` ignores.
- `statements.js:418` `blankPayload(APPLIES)` writes the retired
  `target: 'hero'`.
- `BoardRunner`'s `cyclesByTokenType` tally is written and never read.
- `tokenConstants.js:80-87`: the advice on adding a currency is stale.

### Styles

- Ten old colour names in `tailwind.css`'s theme (`--color-bg-tertiary`,
  `bg-panel`, `bg-card`, `bg-card-hover`, `accent-primary-hover`,
  `success`, `warning`, `error`, `hp`, `xp`) have no reader in the built
  stylesheet; removing them removes a root variable, so it was left.
- The four theme radii (`--radius-sm` to `-xl`) are shadowed by
  `main.css`; removing them makes Tailwind write its own defaults into the
  theme layer (the used values stay 4/6/8/12 px). Left.
- The shared gold filter is written twice, in two files.

### Tests and tooling

- ⚠️ `preview_start` with `dev` from a worktree serves the MAIN checkout,
  not the worktree (seen 13 Dec: the server returned a file that only
  `main` has). `TESTING.md`'s "Running the game for verification" should
  say so; to look at a worktree's game, build it and run
  `npx vite preview --port <free port> --strictPort` inside the worktree.
- `DragDropAftermath.test.js:54` calls `dismissAll?.()` on a mock that has
  it; the `?.` only hides a missing export.
- Of the 23 catch-up equivalence tests on the counted random stream, one
  fails when the generator's constant changes; none pins the bench's exact
  numbers.
- 14 test files keep an inline alert or registry mock (odd export lists);
  GrowTime and BuildInPlace can take the shared one-liner once the
  speed-up branches join.
- `.dependency-cruiser.cjs`: `CONFIG_KERNEL` lists `skillIdMigration`,
  which is gone; no rule covers `src/utils` importing `src/i18n`.
- `OUTPUT_CURRENCIES` still lists gold.
- knip: 10 unused exports and `esbuild` unlisted; `textSizes.js` is used
  by tests only; `atlasGroundScene` is imported by the test dashboard.
- `perfHarness`'s header is stale; Graphviz is not installed, so the
  dependency graph picture cannot be drawn.
- The register functions say the UI never calls them; the dev stress page
  does (`src/ui/dev/perf/stressScenarios.js`).

### Docs out of date

- `TESTING.md` says the CMS imports "about 60 game modules"; it is 92.
- `GDD.md:2297` and `UI_STYLE.md` near 426 and 445 (item tag mentions).
- `PERFORMANCE.md`'s walking-enemy cost figures predate the current
  baseline.

### Comments left because they could not be checked

- `GameClock.js:5` ("~22 s per 24 h"), `Respawn.js:73` (the bridge
  warning), `Charges.js:51`, "the Dock" in `Flags.js:867`, `BoardState`
  and `Atlas.js:41`, `TerrainMap.js:243` ("Stone art to come"),
  `statementText.js:940` (a parked design note),
  `InventoryManager.js:344-347`, `StarterTools.js:21-30`.

## Added by the screen-side comment pass

- ⚠️ Needs a look in the game: `bubbleLayout.js` leaves a fixed 6 units
  for a speech bubble's tail (`BUBBLE_TAIL_PX`), but the drawn tail hangs
  10 units (`SpeechFrame.jsx`, `speechTailDrop`), so a bubble may sit on
  its own tail.
- `useTokenDetail.js:42` works out `heroSide` for every routed Token
  event; nothing reads it.
- `tokenFxPlay.js`: the `flash`, `hit`, `transform` and `hide` cases have
  no publisher outside tests (left from the old QA buttons).
- `stubGeometry.js`: `BANNER_CORNER_TOP_PX` names a banner corner that no
  longer exists.
- `useUIModals`' `openDrawerTab` / `drawer.open` may have no caller left;
  `BubbleMenu.jsx:18-20` still describes one.
- `catchUpSummary.js`: `awayFraction` has no reader.
- Comments left because they could not be checked:
  `AnimatedEnemySprite.jsx:29`, `MatToken.jsx:310` and `MatHero.jsx:346`
  ("3x slower", a measurement), `TokenInspectPopup.jsx:18` ("220ms"),
  `tokenCard.js:109`, `dockHeroView.js:20`, `BankDrawer.jsx:26`,
  `lootSparkles.js:152`.

## Added by the CMS and tools comment pass

- ⚠️ Trap for anyone deleting CMS comments: Tailwind reads class names
  out of any text under `cms/`, comments included. Removing one comment in
  `cms/vite-plugin-cms-api.js` that holds the word "static" drops
  `.static` from the CMS stylesheet (unused, but the build changes).
- `scripts/process_art.cjs`: `if (args.smart)` is always false (`args` is
  an array), so the whole smart-sampling branch never runs.
- `scripts/generate-fx.mjs`: the usage text says `--frames` defaults to 6;
  the code's default is 8.
- `eslint.config.js` ignores `scripts/**` globally, so its Node block for
  scripts never applies and `scripts/` is never linted.
- `cms/src/utils/constants.js` `DEFAULT_GLOBALS`: about 30 dials have no
  reader (only `heroProfiles` and `sellModifiers` are read).
- `cms/src/engine/sim/dryRun.mjs` prints stale text ("passes 1-4", "Not
  wired to the CMS", "plan 13.2").
- `descriptionDictionary.js` `getProductionClause` takes a `recipePools`
  parameter it never reads.
- `RecipeEditor.jsx` `CropMasteryRow`: its Add branch is reachable only
  when `recipe.mastery` is truthy but not an object.
- The CMS's own lint (not part of the gate) reports about 155 errors.
- `workspaceSeeds.js:15` names `cms/cli.mjs`; the calls are in
  `cliCommands.mjs`.

## Added 14 Dec: structure slices, speed-up measurements, held-file comments

Measurements (quiet PC, owner away; logs were in the session scratchpad):

- Kept, each measured alone: whole-mat no-room memo (bench scenario SR,
  10.8 ms to 0.6 ms a tick), Foundation no-room memo (S7 p50 -13 %),
  lean spawner alert sync (micro bench +8 to +20 % calls a second), Hall
  passive lines only on a lap's end and timed changes without a copy
  (S3, S6, C240 p50 about -5 %), upkeep fast path (micro bench 2.3x),
  ground plan kept for the return from the Guild Hall or World Map (6
  whole ground builds in the draw bench window became 0).
- Not joined, no measurable gain: one walk of each aggregator per axis
  (J5; three alternating with/without runs of S2, S3, S5 read the same),
  mat hover pass once (K3a), flag cloth lookup without a copy (K3b), hero
  banner layer quiet read (K6). They remain on branches
  `cleanup/1213-j1` and `cleanup/1213-k` in case a profile later says
  otherwise.
- Draw bench `--ab`: side A (this checkout's build) reads about 10 %
  slower than side B (the served build) on `hoversweep` at 4x even when
  both are the same commit (three control runs: A 101 to 104 fps, B 108
  to 115). Until that bias is found, a hoversweep A/B gain under about
  15 % proves nothing. For: director (bench).
- `bench:draw` same-code control on S2 at 1x read work p50 0.66 vs 0.80
  ms: sub-millisecond p50s at 1x are too small to compare.

From the ledger rules split:

- No test and no content exercises three branches of the ledger's
  `buildWorld`: a recipe with no id, a station's rare-table rule, and a
  theft's rare-table gives. A small fixture test for each would close
  the gap. For: director (tests).
- `CMSChangePackStarterCamp` test: whether its first ledger build runs
  before or after the pack applies depends on timing; it never fails,
  but it is not deterministic about what it builds first.

From the held-file and bench comment pass:

- `src/config/matTuning.js` `MAT_TUNABLES`: each row's `label`, `group`,
  `hint` and `format` have no reader (no panel renders the rows), and the
  hint strings carry history. The `nearRadius` and `matCap` keys and
  `RETIRED_DEFAULTS` exist only for devices that stored old values.
  Trim, or restore a dev panel: a design call.
- `bench/scenarios/fs-fishing.mjs` pins the mat to 1920 x 1040; the game
  ships 2080 x 1040. Harmless (the mat is pinned).
- Bench cap scenarios describe a Token cap that grows by rank to 256;
  `MatCap.matCap()` has no rank growth today (128 unless the dev override
  is set). Comment corrected; the planned growth is not built.

## Ledger calibration: not retaken, one line is outside tolerance (pre-existing)

- `npm run bench:calibrate -- --hours=24` on this branch reads every
  setup within tolerance except the Field's worms: the engine gives 1.5
  an hour, the calculator says 1.2 (-17.9 %, tolerance 15 %; all three
  seeds agree). The same run on the starting point `eye1210-25` reads
  the same numbers to the digit, so the clean-up did not cause it; the
  stamp of 26 Nov read -9.7 % on other content. The stamp
  (`bench/calibration/stamp.json`) was therefore left as it was: stale,
  as it already was before this pass. Someone who owns the calculator
  should look at the worm rate (a chance drop on the Wild Wheat Patch),
  then retake the stamp at 24 game-hours. For: balancer, then director.
- The default of `bench:calibrate` is 8 game-hours, but the committed
  stamp is taken at 24 (8 leaves the Field to luck). The default or the
  README should say so.
