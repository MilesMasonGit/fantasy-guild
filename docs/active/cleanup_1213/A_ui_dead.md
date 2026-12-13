# Lane A: dead code in the game's UI (src/ui JS/JSX, src/main.jsx)

Survey only: nothing in the repo was changed. Worktree `cl2`, branch `cleanup/1213`.

## Inputs and method

- `knip.json` (tests are entries) and `knip_strict.txt` (knip.review.json) were read. **knip_strict does
  not show exports that only tests use.** Its `ignore: src/tests/**` keeps test files out of the report
  but the vitest plugin still counts them as entries. So I ran a third pass:
  `scratchpad/knip.notests.json`, which sets `vitest: false`, makes `src/main.jsx` + CMS + bench +
  scripts + tools the entries and leaves tests out of the project. Its output is
  `scratchpad/A_knip_notests.txt`.
- Then a scripted grep for each of the 124 UI entries (`scratchpad/A_exports_scan.txt`): how many
  times the name appears in its own file, in test files, and in src (not tests) / cms / bench /
  tools / scripts.
- Every finding below was checked three ways: (1) importers in src outside tests, (2) the string or
  dynamic form (data attributes, `import.meta.glob`, `window.*`, the bench's `import('/src/...')`
  strings, CSS), (3) cms/, bench/, tools/, scripts/, docs/reference. The last check was one grep of
  every dead name in bench, tools, scripts, cms and docs/reference: none found. `git log -S` shows
  when each item's last real caller was removed.

## Summary, ordered by lines removed

| id | what | code lines out | plus | risk | confidence |
|---|---|---|---|---|---|
| A1 | Playmat tuner leftover: sliders table, storage, listeners, setters (tuner UI retired, T-238) | ~300–400 | 18 test files use `setTuning`/`resetTuning` | **medium** | high that it's dead; a decision is needed |
| A2 | `export default` + named export of the same component, 46 pairs: settle on named only | ~44 (+ blank lines) | ~130 import lines rewritten (32 outside tests) | low | high |
| A3 | `RecipeBubble.jsx`: `RecipeBubble`, `SpriteBubble`, `bubbleOutputOf` dead since brief 830 | ~41 | ~6 test lines | low | high |
| A4 | `recipeText.js`: four recipe summaries, one used by nothing and three by tests only | ~33 | parts of 3 tests | low/med | high |
| A5 | `drawer/itemTags.js`: unused file (tag pills were removed, T-828) | 30 | ~15 test lines; en.json `itemTags` section (56 keys, ~58 lines) | low | high |
| A6 | `board/cycleShare.js`: written but never read since 830 D3 | ~30 | — | low | high |
| A7 | `ringRow.js`: everything except `RING_D_U` (the rings are gone) | ~28 | ring tests in TokenBubbles.test | low | high |
| A8 | `WorldMap.jsx`: `WorldCellDemo` + `DEMO_CELLS` (style-sheet demo, page removed) | 24 | — | low | high |
| A9 | Small dead exports: `SIDE_COLUMN_PX`, `hpToneOf`, `enemyRestNumbers`, `TURN_COUNTDOWN_REFRESH_MS`, `SLIDE_MS` re-export, test-only aliases `MARK_SCREEN_PX`, `ATTACK_ONCE_MS` | ~23 | 2 test lines | low | high |
| A10 | `hideoutCard.js`: `lastTheftText` + `stolenWords`, used only by tests | ~16 | parts of 2 tests | low | high |
| A11 | `board/TopBarTip.jsx`: unused file | 10 | — | low | high |
| A12 | `base/textSizes.js`: only its test uses it | 0 net (move it into the test) | — | low | high, low value |
| A13 | Exports that only tests use (test seams, test checks, export keyword only needed for tests) | keep | — | — | grouped, see below |

**Total that could go:** about **235 lines** across A3–A11 (solid, low risk), plus **~44** from A2,
plus **~300–400** from A1 if the director agrees. That is **~580–680 lines** of game code. Tests
shrink by about 60–80 lines, plus whatever A1's tests need. en.json could also lose about 58 lines
(A5, writer's file, and only "delete a key proven unused" is allowed there).

---

## A1. Playmat tuner leftover (`terrain/playmatTuning.js`): the biggest item, and it needs a decision

- **What:** `src/ui/components/board/terrain/playmatTuning.js` (622 lines) is a developer tool for
  live sliders: `TUNABLES` holds 66 rows, each with key, group, label, hint, min, max, step and def
  (`:91-445`, plus `cleanRows()` `:60-89` and `ambientRows()` `:449-517`). Around the table sit
  localStorage load and persist (`:526-562`), a listener set, `setTuning`, `resetTuning`, `isTuned`,
  `tuningReport` and `onTuningChanged` (`:569-622`). The header still says "The panel builds itself
  from this table" (`:17`).
- **Evidence it's dead:** the panel was removed in `23ce56e51` "Dev tools tidied: retire the Ground
  tuner and the QA Terrain section (T-238)". Today nothing in src outside tests, cms, bench or tools
  calls `setTuning`, `resetTuning`, `isTuned` or `tuningReport` (knip with tests excluded, plus grep).
  So in the running game:
  - `tuning(key)` always returns `DEFAULTS[key]`, except for a value left in localStorage
    `tabletop_guild_playmat_tuning` from before T-238.
  - `onTuningChanged` never fires. Its listeners in `AmbientLife.jsx:78-80` and in
    `TerrainCanvas.jsx:59-75` (`useTuningRevision` with its settle timer) are unreachable.
  - In `TerrainGrass.js:183`, `offset(key) = tuning(key) - tuningDefault(key)` is always 0. It is
    used at `:516, :629, :630, :648, :1234`.
- **The clean-up:** replace the table with a frozen `{ key: def }` table. Keep `tuning(key)` as a
  plain lookup so the ~55 call sites in 13 files don't change. Drop the storage, the listeners, the
  setters, the report, `isAmbientKey` (if it's then unused), the `useTuningRevision` and AmbientLife
  listeners, and the always-zero `offset`. That's ~300 lines if each slider's `hint` is kept as a
  one-line comment (they're the only notes on what each number means), ~400 if not.
- **Risk: medium.**
  1. If the owner's machine still has old slider values in localStorage, their ground looks
     different from the shipped look today, and after the clean-up it would snap back to the
     shipped look. Check that key in the owner's game first (one console line), or accept it.
  2. 18 test files call `setTuning`/`resetTuning` to test the drawing with other values. They would
     need a small test-only override (for example `setTuningForTests`), which brings back ~10 lines.
  3. `min`/`max` clamping only affected stored values. The defaults are within range, so no look
     changes for a fresh install.
- **Verified:** grep for `playmatTuning`, `setTuning`, `onTuningChanged`, `tuningDefault` and
  `TUNABLES` in src, cms, bench and tools; `git log -S "setTuning("`. The line counts are reasoned
  estimates, not measured.
- **Out of lane, for the systems lane:** `src/config/matTuning.js` has the same shape, but its QA "Mat
  dials" section is still live, so it isn't dead.

## A2. Named + default export of the same thing (46 pairs in src/ui)

- **Count:** knip lists 46 UI duplicates.
  - **43** are a component with `export const X` and `export default X`.
  - **14** of those have a default nobody imports, not even tests: `GroundDials`, `KitSearch`,
    `KitTab`, `ScrollingName`, `SideDrawer`, `SkillIconText`, `HeroCombatView`, `HeroSkillPanel`,
    `ItemDrawer`, `ItemHoverTip`, `ItemInfo`, `SellSelectedPopup`, `EncyclopediaPane` (as `EntryPane`)
    and `nav/Bubble`. Their `export default` line can simply go.
  - The other 29 are imported by default from 32 lines outside tests (`ReactRoot.jsx` alone has 26;
    also `main.jsx` for ReactRoot, `BankDrawer`, `CatchUpOverlay`, `LandingMat`, `SettingsModal`).
    Tests import them both ways.
  - **3** are value aliases, not real duplicates: `MARK_ART_PX|MARK_SCREEN_PX` (DragMarks.jsx:14,17),
    `HIT_PERIOD_MS|ATTACK_ONCE_MS` (hitAnimations.js:31,253), `RING_REST_MS|LOOT_NAME_REST_MS`
    (hoverRest.js:11,14). `MARK_SCREEN_PX` and `ATTACK_ONCE_MS` are used only by tests (see A9).
    `LOOT_NAME_REST_MS` is used by `SpriteLayerView.jsx`, so keep it as a named meaning.
- **Convention I'd settle on: named exports only.** Reasons: 118 of the 162 `.jsx` files in src/ui
  already export named only; src/systems, src/config and src/utils have no default exports at all;
  nothing uses `React.lazy`, which would need defaults; and named imports keep one spelling per
  component, which grep and rename can follow. `ReactRoot.jsx:470` (default only) would get a named
  export too.
- **Size:** −44 `export default` lines (often with a blank line before them), and ~130 import lines
  rewritten from `import X from` to `import { X } from`. The rewrite is mechanical, so a runner tier
  could do it. Rollup/Vite fails the build on a missing default, so any miss shows up at once.
  Risk low.

## A3. `board/RecipeBubble.jsx`: the recipe bubble itself is dead

- `RecipeBubble` (`:79-84`), `SpriteBubble` (`:55-77`, used only by `RecipeBubble`) and
  `bubbleOutputOf` (`:11-19`, only `RecipeBubble` and `TokenBubbles.test.js:113-117`) have no user in
  the game. `TokenBubbles.jsx:13` imports only `BubbleSprites` and `hasBubbleSprite`, which stay.
  The imports `SpeechFrame`, `speechTailDrop` and `SPEECH_TONE` (`:2-3`) go with them.
- **Checks:** grep for `RecipeBubble`, `SpriteBubble`, `bubbleOutputOf` and the string
  `recipe-bubble` / `data-recipe-bubble`: nothing outside the file and that test. Last caller
  removed in `4fadd741e` (brief 830 D3). `MatMarks.test.js:183` lists the file path in a "no
  tooltip" guard; the file stays, so the guard still works.
- **Optional:** the file could be renamed `BubbleSprites.jsx`, but a rename touches importers.
  ~41 lines; low risk.

## A4. `board/recipeText.js`: three recipe summaries only tests use, one nothing uses

- `inputSummary` (`:17-21`): no user anywhere, tests included.
- `contextSummary` (`:23-29`), `foundationTierSummary` (`:31-36`) and `outputSummary` (`:38-50`):
  only `ChanceText.test`, `BareStringContext.test` and `NoTierLabels.test` use them. Their game
  caller (the gear badge hover, comment at `:9`) went in `4fadd741e`.
- The game uses only `skillLabel` (`RecipeList.jsx:10`). `itemLabel` would then be used by nothing.
- ~33 lines, plus the imports that only these use (`contextRequirementsOf`, `foundationMinTierOf`,
  `toolNamer`, `foundationPhrase`, `withArticle`, `chanceText`, `getAllTokenTypes`, `tokenName`;
  check each one).
- **Risk low/medium:** `BareStringContext` and `NoTierLabels` look like wording guards. Their cases
  on these functions would be deleted; the guards over other code stay. "Reasoned, not verified"
  for which test cases exactly.

## A5. `drawer/itemTags.js`: unused file (tag pills removed)

- `tagKey` and `tagExplanation` have no user in the game. Users: `DrinkStars.test.js:40,388-389,594-598`,
  `ItemDrawer.test.js:19,326-333` (a whole `describe`), `ScrollSlotUi.test.js:16,107`. The tags were
  taken out in `83d6ca0fc` "Item info I1: … no tags, effect titles or explanation lines (T-828)".
- **The strings:** `en.json` section `itemTags` (`en.json:327`, 56 keys) is read only through
  `tagExplanation`, which builds `t('itemTags.<key>')`. There's no other `itemTags` reader in src,
  cms, tools or scripts (the CMS's `itemTagsLower` is an unrelated local). Under the writer's
  rule this is a "key proven unused", so it may be deleted, but leave that to the writer and owner.
- `doseLengthText` (systems) stays: `heroCombatStats.js:124` also uses it.
- 30 lines + ~15 test lines (+ ~58 en.json lines). Low risk.
- **Doc disagreement:** `docs/reference/UI_STYLE.md:439` still describes "the tags as pills, each
  explaining itself on hover". See Ticket candidates.

## A6. `board/cycleShare.js`: written but never read

- `shareCycle` (`:15`) is called at `TokenBubbles.jsx:157-159` and fills a map. `readCycle` (`:23`),
  the only reader, has no caller anywhere, tests included. Its callers (the plate tooltip and timer
  cell) were removed in `4fadd741e`. The header still says "the inspection's time and XP rings"
  read it; the inspection was retired in `47aac08b6` (T-275).
- The clean-up deletes the file (26 lines), the import at `TokenBubbles.jsx:23` and the
  `shareCycle(...)` entry in the `unsubs` list (3 lines).
- `workBar.read()` (`workBar.js:183-185`) is then used only by `ManyHandsCard.test.js:256-258`;
  keep it for that test or let the test read the bar another way.
- ~30 lines, low risk (the map was never read, so behaviour can't change).

## A7. `board/ringRow.js`: the rings are gone, only one constant is used

- Its own header (`:1-3`) says the mat no longer draws the rings. The game uses only `RING_D_U`
  (`Bubble.jsx:1,17`).
- `RING_STROKE_U` (`:13`), `cycleSecondsText` (`:19-22`) and `ringCount` (`:27-35`) are used only by
  `TokenBubbles.test.js:22-23`. `TURN_COUNTDOWN_REFRESH_MS` (`:37-38`) has no user at all.
- Either move `RING_D_U` into `Bubble.jsx` and delete the file, or keep the file with one constant.
- ~28–33 lines + the ring test cases. Low risk.

## A8. `atlas/WorldMap.jsx`: `WorldCellDemo` and `DEMO_CELLS` (`:544-567`)

- This was the style sheet's sample of four cells (`data-kit-world-cells`). It has no importer, no
  string use (`kit-world-cells` appears only here), and no test. The page that showed it went when
  the QA panel was slimmed (`02b02e84f`). `CELL_LOOK`, `FOG_CSS`, `Tiles`, `HereGlow`, `Outlines` and
  `Contents` are still used elsewhere in the file.
- 24 lines, low risk.

## A9. Small dead exports (each grep-checked: no user in src, tests, cms, bench or tools unless stated)

| symbol | where | users | lines |
|---|---|---|---|
| `SIDE_COLUMN_PX` | `board/boardConstants.js:10-17` | none (the CSS has its own value) | 8 |
| `hpToneOf` | `board/healthBar.js:47-50` | none (`VitalBar`/`HealthBar` call `hpToneName` directly) | 4 |
| `enemyRestNumbers` | `combat/fightView.js:389-392` | none (`enemySide` inlines the same) | 4 |
| `TURN_COUNTDOWN_REFRESH_MS` | `board/ringRow.js:37-38` | none (counted in A7) | (2) |
| `SLIDE_MS` re-export | `notifications/BannerStack.jsx:21` | none; `slidesBetween` on the same line is used only by `EventsShown.test.js:33`. Point the test at `bannerMotion.js` and drop the line | 1 |
| `MARK_SCREEN_PX` | `board/DragMarks.jsx:16-17` | tests only (`DragMarks.test`, `DragRequirements.test`); alias of `MARK_ART_PX` | 2 |
| `ATTACK_ONCE_MS` | `board/hitAnimations.js:252-253` | `HitAnimations.test` only; alias of `HIT_PERIOD_MS` | 2 |

~23 lines, low risk.

## A10. `board/hideoutCard.js`: `lastTheftText` + `stolenWords` (`:128-142`)

- Used only by `CrimeCoins.test` and `CrimeHideoutUi.test`. `stolenWords` is used only by
  `lastTheftText`. The last game use went in `41307fab3` (the card look of 2026-11-30). The strings
  are hard-coded English that the player no longer sees.
- ~16 lines + those test cases. Low risk.

## A11. `board/TopBarTip.jsx`: unused file (10 lines)

- No importer anywhere; both knip runs agree. Its attribute `data-top-bar-tip` appears only in
  `MatTopBar.test.js:207`, which checks that no such tip shows, so that check passes either way.
  The last game caller went in `116c49775` (T-379) or earlier. Low risk.

## A12. `base/textSizes.js`: used only by its test (12 lines)

- `TEXT_SIZES` is imported only by `TextSizes.test.js:5`, which compares it with the CSS. It's
  test data, so moving it into the test gives the same lines, just in a clearer place. Low value.

## A13. Exports only tests use (grouped; recommendation: keep)

- **Test seams, 36:** reset, clear and prime hooks plus "is it open" checks for module state, e.g.
  `resetCapSeen`, `resetGroundSheets`, `primePreviewArt`, `resetFightWatch`, `resetBankInspection`,
  `resetGuidebook`, `resetLimes`, `resetDrawSwitches`, `setAlphaMaskForTests`,
  `resetLiveMatEdgesForTests`, `escapeLayerCount`, `showerSparkleCount`, `fightPanelState`,
  `isHeroBubbleOpen`, `isDemolishMode`, `landingSceneShowing`. Tests need these to isolate module
  state. Keep.
- **Only the `export` keyword is extra, 8:** the function is used in its own file and exported so a
  test can reach it: `TomeSpread`, `boardPointToScreen`, `blockedText`, `edgeStrips`,
  `LOGO_WORDS_MIN_BAR_PX`, `surfaceAtPoint`, `dragSourceId`, and the `BUBBLE_TUCK_CLS` re-export in
  `BubbleMenu.jsx:10`. Low value; keep.
- **Code only tests run, about 22, ~100 lines in all:** mostly checks used by tests on drawing
  internals: `titleClashes`, `litPixels`, `grassShapeAt`, `poolRingAt`, `distanceFromSeeds`,
  `patchNoise`, `shadeNoise`, `findNode`, `litLabels`, `litWords`, `entryKey`, `spotFishIds`,
  `LIMES_INK`, `KNOCKOUT_MS`, `LAND_MS`, `rosterBubbleLine`, `skillPerkView`, `stubScreenSpot`,
  `hasBubble`, `bubbleKeysOf`, `isLit` (supportLit.js), `snapShift`. Each has 0 users in the game.
  `skillPerkView` and `stubScreenSpot` look like leftovers whose game caller went, rather than test
  checks. I did not check them one by one ("reasoned, not verified"), so the list is in
  `scratchpad/A_exports_scan.txt` if the director wants a second pass.

## Not removable / checked and kept

- TestDashboard, GroundDials and the Atlas QA scene are excluded by the preamble. Only the unused
  `export default` lines are proposed (A2).
- `src/main.jsx`: the `window.Game` block (dev only) and the perf harness import (dev or perf mode)
  are live switches. Nothing dead found.
- `LOOT_NAME_REST_MS`: a live alias (`SpriteLayerView.jsx`).

## Ticket candidates (not clean-up; would change docs or behaviour)

1. **Doc disagreement:** `docs/reference/UI_STYLE.md:439` describes tag pills with hover
   explanations in the Item drawer. They were removed in T-828 (`83d6ca0fc`). Fix the doc. Ask
   the writer whether en.json `itemTags` (56 lines the player never sees) should go.
2. **Owner check before A1:** in the owner's game console,
   `localStorage.getItem('tabletop_guild_playmat_tuning')`. If it isn't null, their ground may not
   match the shipped look today, because old slider values are still applied silently.
3. **Stale comments** (fix them with the code they describe): `cycleShare.js:1-5` (the "inspection's
   rings"), `playmatTuning.js:15-18` ("The panel builds itself from this table").
