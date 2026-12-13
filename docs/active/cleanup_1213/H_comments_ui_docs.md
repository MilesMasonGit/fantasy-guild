# Lane H: UI comments that lie or break the comment rule, and the reference docs' truthfulness

Branch `cleanup/1213`, worktree `.claude/worktrees/cl2`. Read-only survey. Scope: `src/ui/`,
`src/styles/`, `src/tailwind.css`, `docs/reference/ARCHITECTURE.md` §5, §7 and §8, `docs/reference/WINDOW_GAME.md`.

Scripts (scratchpad): `h_scan.mjs` (comment lexer + pattern counts, output `h_scan.json`,
summary `h_scan_summary.txt`), `h_refs.mjs` (every backticked name, file name and `gi-` class in a
comment, checked against code with comments stripped, across `src`, `cms`, `bench`, `tools`,
`scripts`, `data`), `h_wg.mjs` (WINDOW_GAME.md methods against their modules).
Caveat: the files are CRLF. The first `h_refs` run silently matched nothing because of `\r`; it was
fixed and re-run.

---

## 1. Mechanical pass

394 files, 64,063 lines, 13,834 comment lines (22 %).

| Folder | files | lines | comment lines | ticket ids | ruling | dates | history words | TODO/temporary | commented-out code | JSDoc @param mismatch* |
|---|---|---|---|---|---|---|---|---|---|---|
| src/styles | 2 | 617 | 119 | 0 | 0 | 2 | 1 | 0 | 0 | 0 |
| src/tailwind.css | 1 | 1278 | 329 | **16** | 0 | 1 | 13 | 0 | 0 | 0 |
| src/ui (root) | 2 | 527 | 147 | 0 | 0 | 0 | 1 | 0 | 0 | 0 |
| components/TestDashboard.jsx | 1 | 326 | 17 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| components/atlas | 23 | 3651 | 736 | 0 | 0 | 0 | 3 | 0 | 0 | 0 |
| components/base | 34 | 3751 | 817 | 1 | 0 | 1 | 15 | 0 | 0 | 3 |
| components/board (incl. terrain, fx) | 170 | 30040 | 7123 | 19 | 1 | 13 | 90 | 1 | 0 | 8 |
| components/combat | 12 | 3176 | 529 | 0 | 0 | 6 | 11 | 0 | 0 | 0 |
| components/dev | 1 | 667 | 12 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| components/dock | 19 | 2401 | 490 | 0 | 0 | 1 | 12 | 0 | 0 | 0 |
| components/drawer | 23 | 3518 | 622 | 0 | 1 | 4 | 8 | 0 | 0 | 0 |
| components/encyclopedia | 10 | 3140 | 575 | 0 | 0 | 0 | 8 | 2 | 0 | 0 |
| components/hud | 2 | 822 | 109 | 0 | 0 | 0 | 6 | 0 | 0 | 0 |
| components/limes | 10 | 815 | 150 | 0 | 0 | 0 | 1 | 0 | 0 | 0 |
| components/nav | 2 | 351 | 88 | 0 | 0 | 0 | 2 | 0 | 0 | 0 |
| components/notifications | 12 | 1492 | 283 | 0 | 0 | 0 | 4 | 0 | 0 | 1 |
| components/title | 11 | 794 | 160 | 0 | 0 | 0 | 5 | 0 | 0 | 0 |
| src/ui/dev | 12 | 1798 | 313 | 10** | 0 | 0 | 9 | 1 | 0 | 0 |
| src/ui/dnd | 4 | 1103 | 291 | 2 | 0 | 0 | 12 | 0 | 0 | 0 |
| src/ui/hooks | 25 | 1391 | 402 | 0 | 0 | 1 | 8 | 0 | 0 | 1 |
| src/ui/modals | 4 | 1006 | 85 | 0 | 0 | 0 | 1 | 0 | 0 | 0 |
| src/ui/utils | 14 | 1399 | 437 | 2 | 2 | 0 | 4 | 0 | 0 | 0 |
| **TOTAL** | 394 | 64063 | 13834 | **50** | **4** | **29** | 214 | 4 | **0** | 13* |

\* No JSDoc names a parameter wrongly. All 13 hits are partial docs (props objects documented
field by field, one parameter left undocumented). Nothing to fix.
\*\* In `dev/perf/` the `S1`…`S5`, `C160`, `H16` hits are bench scenario names, not ticket ids. They are legitimate.

What the counts mean:
- **Ticket ids (real ones, 34):** `tailwind.css` 16 (`D-40`, `D-142`, `D-167`, `D-216` ×3, `D-221`,
  `D-158`, `D-217`, `D-230`, `D-143`, `D-267`, `CR3-350`, `Wave 5` ×2, `UI §5/§6`), `brief 190` ×3
  (AmbientLife.jsx:16, ambientGround.js:7, ambientSky.js:4), `brief 600` ×3 (PixelGlyph.jsx:150,
  EffectBadges.jsx:12, effectBadgeText.js:11), `brief 640` (fx/eventArrival.js:11), `brief 1060`
  (problemMark.js:40), `brief 370` (terrain/TerrainGrass.js:126), `brief 735` (dev/qaTools.js:212),
  `T-145` ×2 (AmbientLife.jsx:29, TerrainCanvas.jsx:27), `T-154` ×2 (dnd/DndKit.jsx:509,
  dnd/pickupFlight.js:6), `T-029` (utils/escapeLayers.js:4), `TD-5` (TerrainGridOverlay.jsx:13),
  "effect 5/10/18" numbering (MatToken.jsx:420, fx/rareTwinkle.js:8, fx/regionSettle.js:9). The
  concept-doc section pointers (`concept_playmat_declutter.md §3`, etc.) point to files that
  exist; they are borderline but allowed (a doc reference, not a ticket).
- **Dates (29) and owner-provenance (51 lines):** "(owner, 2026-11-05)", "owner's pick B",
  "look A, 2026-11-10", "owner's look A". Heaviest: combat/ (FightPanel.jsx:27,
  FightPanelPopup.jsx:125, fightPanelStore.js:4, FightTab.jsx:18-19, fightView.js:120),
  board/TokenCard.jsx:62,135,277, board/tokenCard.js:80,629,728, board/reachDot.js:4,7,
  HideoutCard.jsx:23, TargetSelector.jsx:47, healthBar.js:139, HealthBar.jsx:9,
  fx/fightFloats.js:17, drawer/LeaveMatControl.jsx:39, bombIcon.js:3,
  GuildUpgradeInspection.jsx:25, HeroInspectionSheet.jsx:193, dock/DockHeroFigure.jsx:82,
  hooks/useHeroSheetRequests.js:37, base/PixelBook.jsx:5, styles/main.css:275,363,
  tailwind.css:769. The fix in every case is to drop the parenthesis and keep the sentence.
- **History words (214):** 176 are "was/were" in ordinary narrative ("where it was let go"). This
  metric is noise. The real history comments are listed in §2 (tailwind.css orphan blocks,
  TerrainLattice.js:66,187, ringRow.js:3, heroBubbles.js:5, main.css "found … during").
- **Commented-out code: 0.** The lexer plus a regex cross-check (`^\s*//\s*(const|let|import|return|<[A-Z]…)`)
  found only prose. The UI side is clean here.
- **TODO/FIXME/HACK: 0.** 4 "for now"/"temporary": MatTopBar.jsx:25, EncyclopediaScreen.jsx:34,43,
  atlasGroundScene.js:2 (protected).

30 worst files by score (3×(ticket+ruling+date) + 2×(todo+code+jsdoc) + history). The full list
is in `h_scan_summary.txt`:
tailwind.css 64, dev/perf/stressScenarios.js 28 (false: scenario names), dnd/DndKit.jsx 13
("was" noise + T-154), terrain/TerrainGrass.js 11, board/TokenCard.jsx 11, board/tokenCard.js 10,
combat/fightPanelStore.js 8, combat/FightTab.jsx 8, board/AmbientLife.jsx 7, board/dropOnMat.js 7
(noise), encyclopedia/EncyclopediaScreen.jsx 7, styles/main.css 7, base/ParticleOverlay.jsx 6,
board/ambientSky.js 6, board/MatToken.jsx 6 (noise), board/reachDot.js 6,
terrain/TerrainPatches.js 6 (false: "R2 sequence" is maths), drawer/HeroInspectionSheet.jsx 6,
utils/escapeLayers.js 6, board/speechBubbles.js 5, terrain/TerrainLattice.js 5,
dev/perf/perfHarness.js 5, base/TokenSprite.jsx 4, board/ambientGround.js 4, board/capSeen.js 4,
board/HeroBubbleLayer.jsx 4, board/HideoutCard.jsx 4, board/TokenInspectPopup.jsx 4,
combat/FightPanelPopup.jsx 4, dock/dockEquip.js 4.

**Cited names that exist nowhere (h_refs):** 58 hits. All but these resolve to tests, research
docs, library APIs or examples:
- `tailwind.css:327` `--gi-fx` / `--gi-fy`: no such custom property anywhere (see H4).
- `title/LandingMat.jsx:30` `LandingScene.jsx`: no such file; the frame with `pointer-events-none`
  is `title/LandingSceneLayer.jsx:17`.
- `atlas/SettleTitle.jsx:25-26` `hallTop` / `hallBottom`: the parameter is `hall` with `.top` / `.bottom`.

---

## 2. Reading pass: false or stale comments (path:line, claim, evidence, fix)

Verification: every named symbol, file, event and class was checked with Grep across `src`,
`cms/src`, `bench`, `tools`, `scripts`. Numbers were checked against their constants. "Reasoned"
marks the few I did not exercise.

### Retired dev tools still described as live (biggest group)
The Ground tuner and Mat Tuner UIs were removed (commits 23ce56e51 "retire the Ground tuner", 02b02e84f
"QA panel slimmed…"). `setTuning` / `resetTuning` (playmatTuning) and `setMatTuning` are now called
only by tests and stress boards. Grep: `setTuning|resetTuning` → src/tests only; `setMatTuning` → `stressScenarios.js` + tests.

| # | path:line | claim | evidence | fix |
|---|---|---|---|---|
| H1 | board/AmbientLife.jsx:25 | "Each effect has its switch in the Ground tuner (Ambient life)" | no Ground tuner UI | "Each effect has a tuning switch (`playmatTuning`) and a drawing switch…" |
| H2 | board/AmbientLife.jsx:41 | "(a travel, a load, a Ground tuner slider)" | same | delete "a Ground tuner slider" |
| H3 | board/AmbientLife.jsx:75; ambientSettings.js:1,6; ambientGround.js:68,353; ambientSky.js:436 | "Ground tuner toggle", "the dev panel's button" | same; nothing calls `gust.now` / `visitNow` outside tests and the dead cue path (H17) | say "tuning key"; drop the "dev panel's button" phrases |
| H5 | board/TerrainCanvas.jsx:18,41,57,113,118 | rebuilds "when a tuning slider moves", "the Ground pixel size slider" | no slider; `onTuningChanged` fires only from `setTuning` (tests) | "when the tuning changes (tests)", or see ticket TC1 |
| H6 | board/Board.jsx:49; MatBoard.jsx:102; hooks/useMatSize.js:8-16; hooks/useBoardScale.js:27; drawer/ShopPanel.jsx:51,190; board/MatCapBadge.jsx:30,55; board/MatRings.jsx:31; atlas/mapPreview.js:20; atlas/useAtlasRefresh.js:9 | "the Mat Tuner can change it live", "the Mat Tuner's **Mat size** row", "moved the slider" | Mat Tuner UI gone; `setMatTuning` only in stress boards and tests | "a stress board or test may change it (`matTuning.js`)". 11 comment sites, one-word edits |
| H7 | board/fx/tokenFxPlay.js:10; board/TokenHitArt.jsx:122 | `UI_TOKEN_FX` comes from "the QA panel's effect buttons" | publishers: `matFx.js:338` (knockout blink), `regionSettle.js:55` only | "(a knockout, the Region settle)" |
| H8 | board/ambientCues.js:1,5 | "the dev panel's now buttons… the QA panel can ask for one" | nothing emits a cue (see H17) | delete with the file |

### Mechanisms the code no longer has
| # | path:line | claim | evidence | fix |
|---|---|---|---|---|
| H4 | tailwind.css:309-330 | "Loot flying out": a whole block about a loot animation, `--gi-fx`/`--gi-fy` carrying the offset | no rule follows the block; `--gi-fx` exists nowhere; loot flight is now `ParticleOverlay`/`lootArc.js` | **delete** (22 lines) |
| H9 | tailwind.css:332-355 | "Items hover, Tokens rest", a rule "applied to the sprite's IMAGE" | no rule follows; the comment itself says `lootBob.js` does it | **delete**, or reduce to one line at `lootBob.js` (24 lines) |
| H10 | tailwind.css:436-442 | "Working… now a sharp green OUTLINE… green working, white hovered, red alert (`spriteOutline.js`)" | no rule follows; `spriteOutline.js:1-10` says nothing is outlined while worked (job area instead); `'work'` now means "a carried hero could be ordered here" | **delete** (7 lines) |
| H11 | tailwind.css:357-373, 395-405 | D-ids, "Wave 5 (owner rulings Z §11)", "used to do the work" | history | keep the ⚠️ "never scale / steps" why; drop ids and history (~10 lines) |
| H12 | board/frameClock.js:5-6 | "The cycle rings (`TokenBubbles`) step here" | only `onStep` user is `workBar.js:1`; rings retired (`ringRow.js:3`) | "The work bars (`workBar.js`) step here." Header also omits `onPoll`: add one bullet |
| H13 | board/cycleShare.js:1-5 | "so the inspection's time and XP rings draw the very same fraction… `TokenBubbles` shares its reader" | `readCycle` has **0 callers** (src, cms, bench, tests); the rings it served are gone | delete the module and `shareCycle` in TokenBubbles.jsx:157 (dead machinery, see C3) |
| H14 | board/HeroBubbleLayer.jsx:79; SpeechFrame.jsx:55; lootBob.js:13 | "as the work plate's", "beside the work plate", "work plates" | no WorkPlate component; it is `WorkBarLayer` (`useDrawn('workPlate')` keeps the switch name for the bench) | "work bar" |
| H15 | dnd/DragGhost.jsx:18-20 | carried Token "is 128px from pick-up to release" | `TokenGhost` sizes by `tokenSizeFor(CARRY, typeId, boardArtSteps(fit))`, so it follows the fit and the footprint | "the size it is drawn on the mat" |
| H16 | base/ParticleOverlay.jsx:529, 360-410, 624 | hero flight to the dock: `[data-dock-hero-id]`, `[data-vertical-dock]`, `#vertical-dock-recall` | no element carries any of these (the dock uses `data-dock-hero`); `SPRITE_COLLECTED` is published only with `destination: 'bank'` (SpriteLayer.js:475,490,496) and item sprites; so `isHero` is never true | dead branch (C4); the comment at 624 "A hero's stays no longer" goes with it |
| H18 | heroBubbles.js:5-8 | sentences "stay in `blockedText` as the record of the retired lines" | `blockedText` used only by tests (CrimeHideoutUi, HeroBubbleLayer tests) | dead code kept as a record, which breaks the comment rule (C5) |
| H19 | ringRow.js:1-3 | "Rings… Tokens no longer draw them" | of 5 exports only `RING_D_U` is used (Bubble.jsx:1); `RING_STROKE_U`, `cycleSecondsText`, `ringCount` are test-only, `TURN_COUNTDOWN_REFRESH_MS` unused | history comment over dead code (C6) |
| H20 | terrain/TerrainLattice.js:66-67, 187 | "⚠️ The drawing no longer uses the strips… sliders move only `edgeProfile` and `edgeStrips`" | `edgeAmplitude` / `edgeProfile` / `edgeStrips` (lines ~68-154) used only by `TerrainLattice.test.js` | dead code (C7) |
| H21 | title/LandingMat.jsx:30 | "(`LandingScene.jsx`)" | file is `LandingSceneLayer.jsx` | rename the reference |
| H22 | atlas/SettleTitle.jsx:25-26 | "art spans `hallTop` to `hallBottom`" | parameter is `hall` `{top, bottom}` | "`hall.top` to `hall.bottom`" |
| H23 | hooks/useGameState.js:12,21,29-30,52 | the contract offers `{ deepClone: true }`, `{ bypassClone: true }`, `shallow` | **no caller anywhere** (src, tests) passes any of the three; the `_rev` trigger it mentions exists only in HeroRehydration | trim the contract to what is used, and drop the options (C1) |
| H24 | dnd/DndKit.jsx:705-710 | `keyboardAccessible` "kept for a keyboard sensor, should one come" | only tests pass `true` (DragSharedSource, MatTokenNotTabStop); no production caller | doubtful: it is a deliberate guard with a test. Leave it, or cut it with its tests (C8) |
| H25 | base/TokenSprite.jsx:22 / nav/BubbleMenu.jsx:13 | "glassmorphic bubble buttons" | no glass/backdrop in nav (grep `glass|backdrop-blur` → only this comment) | "round pixel orbs", or drop the adjective. Low value |
| H26 | fx/oneShot.js:8 | "Every one-shot animation in the game starts here" | true; the camera glides (WorldCamera.jsx:188, HallCamera.jsx:135) are the documented exceptions (HiddenPageFx test). OK | none |
| H27 | styles/main.css:275, 363; tailwind.css:111 | "(found 2026-07-11 during UI-overhaul Phase 1)", "(found 2026-08-02 auditing the Hero Dock)", "Legacy Colors" | history; the legacy vars are still used | drop the "found…" parentheses; rename "Legacy Colors" to "Older names, still used" |
| H28 | dev/qaTools.js:211-217, TestDashboard.jsx:154 | "⚠️ For the Regen eye-check only (brief 735 V1); delete … once accepted" | STATUS.md:279 shows 735 V1 built; I found no Regen verdict in `docs/archive/eyecheck/` | doubtful. **Check the eye-check page**: if Regen was accepted, delete `toggleQaRegenStar`, its button and RegenEffect.test.js:255-263 |

Checked and found **true** (sample, so the director knows the ground covered): MatBoard.jsx
header and all its `MAT_Z.*` JSX markers; MatToken.jsx (every named symbol: `walkerGlideAxes`,
`data-token-hit`, `TokenGlows`, `DeckDndProvider`, `DRAG_KIND.UNMOVABLE`, `Hand.js`,
`gi-token-resting`); MatHero.jsx (64 × 128 = `HERO_HIT_PX`/`HERO_BOX_PX` in `jobArea.js:12,15`;
`DOING_REFRESH_MS` 1000 "each second"); matLayers.js ("about thirty-four million": 2²⁵+10+8192+180
≈ 33.6 M, OK); stackPlaces.js; tokenEvents.js; TaskRings.jsx; FlagLayer.jsx; WorkBarLayer.jsx
(violet wait bar = `--color-wait-bar`); all of fx/*; drawingPause.js (`lib.rs:56` sends the event);
hooks/* other than useGameState/useMatSize/useBoardScale; dnd/* other than DragGhost; ReactRoot.jsx;
TestDashboard.jsx; dev/*.

---

## 3. Docs

### ARCHITECTURE.md §5 (Drawing): false now
Line refs throughout are stale (e.g. `lib.rs:31-47` → :56, `ReactRoot.jsx:427-436` → :429-439,
`DndKit.jsx:242,392`). I did not list them one by one.
1. §5.1, l.387: "resizable by the dev Mat Tuner". No Mat Tuner UI; only stress boards and tests set it.
2. §5.1, l.411: layer list ends "…loot, work plate". It is the work bar (`MAT_Z.WORK_BAR`), and
   `MAT_Z` also has `INSPECTED_TOKEN`, `HOVERED_BADGES`, `FIGHT`, `FX`, `FLAGS`, `CALLOUT`, `HERO_BUBBLE`.
   "Job areas" is not a `MAT_Z` entry; it is `taskRingZ`.
3. §5.2, l.448-449: `onFrame` "only while a ring grows or shrinks (`growRing.js`, `TaskRings`)".
   Also used by `fx/popPlace.js` (pops placed in the next frame), `LevelUpFlashLayer.jsx` and
   `OrderDragLine.jsx` (5 importers).
4. §5.2, l.453-455: the CSS infinite animations are now `gi-name-sweep` (tailwind.css:788), the
   two sky drifts (:1109, :1114) and the catch-up sheen (components.css:116). The "gear-alert
   blink" and "drifting bits" no longer exist (no matching `@keyframes`).
5. §5.3 table: Ground picture "a tuning slider". No slider (see TC1). "Map previews, star
   outlines": **`StarOutline.jsx` does not exist** (find → none).
6. §5.3, l.467-469: the terrain folder has "9 files, ~4,400 lines… with their dev tuner
   `playmatTuning.js`". Now 10 files, 5,062 lines incl. playmatTuning, and the tuner has no UI.
   l.518 "the switch is the tuner's Transition ground": no tuner UI.
7. §5.4, l.538-542: **the poll clock list is wrong.** It names `FlagLayer`'s tooltip,
   `IdlePlate`, `PassiveProductionTooltip` and `WorkPlateLayer`; none of those poll, and the last
   three files don't exist. The actual `onPoll` users are WorldDrawer, HeroBubbleLayer (500 ms),
   MatCapBadge, MatHero (`HeroDoingLine`, 1 s), TokenCard, WorkBarLayer (wait bar, 1 s),
   FightPanelPopup, DockEquipmentGrid, DockHeroFigure, HeroSkillPanel, ItemStubColumn,
   SlotSelectionModal.
8. §5.5, l.585-590: **the banner corner is gone.** "a show/hide icon at the top right…
   pops out for `PEEK_MS` (5 s)… a per-device setting (`notifications.bannersShown`)".
   `bannerCorner.js` now only holds `wholeBannersFit` (the top-centre stack's "+N more"). Since
   commit 344e6ffb8, hero banners rise over their hero (`HeroBannerLayer.jsx`) and guild/event
   banners pop at the top centre with no history (BannerStack.jsx:23-40). `PEEK_MS` exists nowhere.
   `bannersShown` survives only as a default in `SettingsManager.js:33` (engine lane: probably a
   dead setting).

### ARCHITECTURE.md §7: drifted counts (the conclusions still hold, as far as checked)
- "config → systems: 22 edges to 13 modules": now **18 import lines to 11 modules**
  (`skillIdMigration` and one other are no longer imported). Measured by grep of `from '../../systems/`
  in src/config, not depcruise.
- "ui/components → ui/dev 45: drawSwitches (13), PerfProfiler (2)": now drawSwitches has **16**
  importers outside ui/dev and PerfProfiler **3** (counting `Board.jsx`, `MatBoard`, `ReactRoot`).
- "604 modules, 3688 dependencies": stale (728 non-test JS/JSX modules now). depcruise was not run (heavy).

### ARCHITECTURE.md §8 (checked 2026-11-06): false now
- "**`registries/index.js` barrel**… though `TESTING.md:134-135` names it": TESTING.md no longer
  names it (grep → 0). The row (and §10.2's half) is resolved.
- "Biomes… Residue only: `progress.discoveredTasksByBiome` is declared and never read
  (`StateSchema.js:219`)": no longer in StateSchema (grep → 0). Resolved (also §10.3).
- "Tiles… 'tile' appears on 437 non-test lines in 111 files": now 163 lines / 47 files
  (case-insensitive whole word, non-test src).
- `DatabaseManager.js:13-14` is at `src/config/DatabaseManager.js`, fine. But §10.4's "globs a
  `data/items/` folder that does not exist" is resolved (it globs only `/data/items.json`).
- §10.6 `ORPHAN_EVENTS`: no longer in `engineEvents.js` (grep → 0).
- Still true: `OUTPUT_CURRENCIES` lists `gold` (tokenConstants.js:91-93), `maps.json` is `{}`,
  `EventBatch` 0 hits, `themeMode` retired (SettingsManager.js:24 `RETIRED_KEYS`), `STATE_CHANGED`
  retired.

### WINDOW_GAME.md
- The 30 entries match `EngineBootstrap.getEngine()` exactly.
- **7 listed methods do not exist** (grep over src/systems + src/state → 0 definitions):
  `SaveManager.exportSave`, `HeroManager.getIdleHeroes`, `WoundedSystem.isWounded` (only a private
  helper in HeroMotion.js:221), `LootSystem.previewDrops`, `EquipmentManager.getAllEquipment`,
  `BoardPlacement.recallHeroById`, `InputAllocator.getStarvationStats`.
- l.14-17: `window.__perf.game` adds 10, not 5: also `FixedTokens`, `MatPlacement`,
  `SettingsManager`, `ItemStubs`, `Banners` (perfHarness.js:577).
- l.52: "(brief 640)" is a ticket id in a reference doc; drop it.
- l.23: "prefer the dev panel": the QA panel now only gives items, heroes and places Tokens. OK as is.
- **Entries nothing uses** (no `Game.X` / `game.X` in bench, tools, scripts, src/tests,
  docs/reference, docs/active, .claude skills/agents; WINDOW_GAME.md itself excluded):
  `SkillSystem`, `WoundedSystem`, `LootSystem`, `BoardRunner`, `InputAllocator`, `RecipeResolver`,
  `Camps`, `EventClock`, `EnemyMotion`, `TimeManager`, plus `TileModifiers` (only an R2 review doc).
  The bench hits for BoardRunner/EventClock/TileModifiers/EnemyMotion are direct node imports, not
  `window.Game`. They cost nothing in a ship build (dev-only). Removing them is optional and they
  are documented for agents' console checks; I recommend leaving them and fixing the method names instead.

---

## 4. Clean-up candidates found while reading (UI, no player-visible change)

| id | what | evidence (greps) | size | risk | confidence |
|---|---|---|---|---|---|
| C1 | `useGameState` options `shallow`, `deepClone`, `bypassClone` (and `safeClone` branches) | `grep -rn "bypassClone\|deepClone: true\|shallow: true" src` → only useGameState.js itself | ~25 lines, 1 file | low; the default path is unchanged | high |
| C2 | `playmatTuning` `setTuning` / `resetTuning` / `isTuned` / `tuningReport` / `tuningDefault`-for-panel and the "panel builds itself" text | callers: tests only (10 test files); `tuningDefault` also TerrainGrass.js | keep `tuning()`; 30-60 lines, plus tests | medium: tests use setTuning to set up looks. Needs a replacement test hook, or keep it | medium |
| C3 | `cycleShare.js` + `shareCycle` in TokenBubbles.jsx:157 | `readCycle` 0 callers anywhere | 26 + 3 lines | low | high |
| C4 | ParticleOverlay hero-flight branch (`isHero`, `_dockRect`, hero template, `trail: !!b.heroId`) | `SPRITE_COLLECTED` only with `destination:'bank'`; selectors match no element | ~30 lines | low (reasoned from the publisher; not run) | medium-high |
| C5 | `heroBubbles.blockedText` (kept "as the record") | test-only | ~45 lines + 2 tests | low | high |
| C6 | ringRow.js unused exports (`RING_STROKE_U`, `cycleSecondsText`, `ringCount`, `TURN_COUNTDOWN_REFRESH_MS`) | only RING_D_U used in src | ~30 lines; move `RING_D_U` to Bubble.jsx | low | high |
| C7 | TerrainLattice `edgeAmplitude` / `edgeProfile` / `edgeStrips` (+ their sliders if unused elsewhere) | test-only | ~90 lines + tests | low | high |
| C8 | `useEntityDrag` `keyboardAccessible` | test-only; deliberate guard | ~12 lines + 2 tests | low | doubtful: a judgement call |
| C9 | `ambientCues.js` + its listener in AmbientLife.jsx:243-244,291,297 | nothing calls the emit side (the file has no emitter at all) | 14 + 5 lines | low | high |
| C10 | DragGhost `NOT_DIMMED` wrapper with `transition-opacity` on ItemGhost (opacity never changes) | DragGhost.jsx:43 | 1 line | low (no visible change) | high |
| C11 | `useTokenState` broadcast routes subscribe each Token directly to `GAME_RESET` (tokenEvents.js:181), though `subscribeEvery` exists for one-subscription-per-event | useTokenDetail.js:103 passes `GAME_RESET` for every Token | 1 line; perf (N subscriptions → 1) | medium: listener order on the bus changes; reasoned, not verified | medium |

## 5. Ticket candidates (behaviour, not clean-up)
- **TC1: stale Ground-tuner values still apply in every build.** `playmatTuning.js:528-545`
  reads `localStorage['tabletop_guild_playmat_tuning']` at import in **all** builds (no
  `import.meta.env` gate, unlike `matTuning.js:151` `TUNABLE`). The panel that wrote those values
  is gone, so a device where sliders were once moved (the owner's) keeps a different ground or
  ambient look forever, with no way to reset it but the console. Gating it like `matTuning` would
  change the look on such a device, so it needs the owner's say. Severity: low-medium. Confidence high (read).
- **TC2: ARCHITECTURE §5.4 / §5.5 and WINDOW_GAME** need the doc fixes in §3. They are doc only,
  but §5.5 now describes a banner UI that no longer exists, which misleads any agent.
- **TC3: `SettingsManager` default `notifications.bannersShown`** has no reader after the banner
  corner went (engine lane; reasoned from grep).
- **TC4 (doubtful): Regen QA button.** Confirm on the Guild Eye-checks page whether 735 V1 was
  accepted; if so, the button, `toggleQaRegenStar` and its test are due for deletion by their own comment.

## 6. Work size per folder, and which files need a careful hand pass
| Folder | work | estimate |
|---|---|---|
| src/tailwind.css | 3 orphan comment blocks (H4, H9, H10) + D-ids/Wave/rulings | **hand pass**, ~55 lines removed |
| components/board (+terrain, fx) | Ground/Mat tuner wording (H1-H6, ~15 sites), frameClock header, work plate, brief/T-ids (~10), dates/owner picks (~15), dead modules C3/C5/C6/C7/C9 | **hand pass** on AmbientLife.jsx, ambientSettings.js, TerrainCanvas.jsx, frameClock.js, TokenCard.jsx, tokenCard.js, TerrainLattice.js; mechanical elsewhere. ~40 comment edits, ~200 dead lines |
| components/combat | 6 dates / owner picks | mechanical, ~8 lines |
| components/drawer, dock, base | dates/owner picks (~8), ParticleOverlay C4 | **hand pass** on ParticleOverlay.jsx, else mechanical |
| hooks | useGameState contract + options (C1), useMatSize/useBoardScale Mat Tuner text | **hand pass** on useGameState.js |
| dnd | DragGhost 128px (H15), T-154 ×2 | small |
| dev | Regen button (TC4) only; perf S-ids are fine | none unless TC4 |
| utils, styles, title, atlas, nav, notifications, encyclopedia, limes, modals, hud | 1-3 edits each (escapeLayers T-029, closing "owner ruling", main.css "found…", LandingMat, SettleTitle) | mechanical |
| docs | ARCHITECTURE §5.1-5.5, §7 counts, §8 rows, §10; WINDOW_GAME 7 methods + __perf list | ~40 doc lines |

Overall the UI comments are in good shape. There is no commented-out code, no TODOs, no wrong
@param names, and nearly every named symbol exists. The real problems cluster in three places:
(1) tools that were retired (Ground tuner, Mat Tuner, the QA effect and cue buttons) but still
appear in comments, and a few modules kept alive only for them or for tests; (2) three orphaned
history blocks in tailwind.css; (3) about 80 provenance tags (ids, dates, "owner's pick") that
the comment rule forbids. The docs' drawing section has drifted further than the code comments.
