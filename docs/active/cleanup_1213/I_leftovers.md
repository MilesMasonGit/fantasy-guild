# Lane I: leftovers (QA scenes, fixtures, dev tools, switches, compatibility code)

Worktree `cl2`, branch `cleanup/1213`, read-only survey, 2026-12-13.

## Two facts that decide most of this lane

1. **The save version.** `GAME_VERSION = '0.8.2'` (`src/state/StateSchema.js:18`) was set in exactly one
   commit, `c67e94252` (2026-11-26, "Token spacing ... old saves refused"); `git log -L` on that line shows
   no later change. `migrateState` refuses any other version (`SaveMigration.js:33`). A 0.8.2 save is
   written only by code that has `c67e94252` in its history. So an old shape is unreachable from a save
   **if the commit that stopped writing it is an ancestor of `c67e94252`** (`git merge-base --is-ancestor`).
   I used ancestry, not dates, for every save path below.
2. **The storage key rename.** Commit `995366c01` (2026-11-24) renamed every localStorage key from
   `fantasy_guild_*` to `tabletop_guild_*` with **no carry-over** (`grep -rn fantasy_guild src` = 0 hits).
   So nothing stored before 24 Nov is read any more, and a key with no writer since then holds nothing.

HANDOFF.md is stale (29 Nov; it says so itself). STATUS.md's newest summary is 7 Dec. The tabs it names
(`look-1207`, `wave-1204`) are archived (`docs/archive/eyecheck/2026-12-10_*.md`). The `mechanics-week`
tab from HANDOFF (19 checks, no verdicts) **does not appear in the archive**. I could not read the
Eye-checks page's database, so anything that tab might use is marked "ask".

Kept as instructed, not listed: `atlasGroundScene.js`, its TestDashboard section, `AtlasGroundScene.test.js`,
`starterCampDev.js` (Open the start ground, Save camp to CMS), the Remove landmarks checkbox (same tool).

---

## Findings: clean-ups that change nothing a player sees

### I1. Ambient "now" cues: a listener nothing can trigger (dead)
- What: `src/ui/components/board/ambientCues.js` (14 lines) holds a listener set and `onAmbientCue`. Its
  emitter was deleted in the 11-08 dead-export sweep (`116c49775`), along with the QA buttons that used
  it. `AmbientLife.jsx:5,243-244,291,297` still subscribes and checks `cues.current.gust/birds`, which
  never turn true.
- Verified: grep for `ambientCues|onAmbientCue|cueAmbient` in src, cms, bench, tools, research scripts:
  only the file and `AmbientLife.jsx`. `git log -S cueAmbient` shows the removal.
- Remove: the file; 4 lines in `AmbientLife.jsx`. `gust.now()` (`ambientGround.js:354`) and
  `visitNow()` (`ambientSky.js:437`) then have no game caller; `visitNow` is used by
  `src/tests/AmbientLife.test.js`. Keep them if that test needs them, or drop with the test lines.
- Size: ~20 lines, 2 to 4 files. Risk: low (nothing fires them). Confidence: high.

### I2. `STATE_CHANGED`: a retired event still published once (dead)
- What: `engineEvents.js:37-43` marks it retired ("delete it once that publish goes"). The only publisher
  is `Atlas.js:540`, right after `GAME_RESET` (`Atlas.js:539`). Nobody subscribes. `EventBus.js` has no
  wildcard listener.
- Verified: grep `STATE_CHANGED|'state_changed'` over src, cms/src, bench, tools: the declaration, its
  `NO_LISTENER` row (`engineEvents.js:273`), the publish, and three tests (`StateChangedRetired.test.js:61`
  expects exactly these two files; `BankOverflow.test.js:174`; `EnemyMotion.test.js:252`).
- Remove: the publish, the key, the `NO_LISTENER` row; update `StateChangedRetired.test.js` (expect no
  file) and the `EnemyMotion.test.js:252` list.
- Size: ~10 lines, 5 files. Risk: low. Run the engine work check, in case the bench counts publishes.
  Confidence: high.

### I3. Playmat look tuning: the localStorage half of a removed tuner (dead in the app)
- What: `src/ui/components/board/terrain/playmatTuning.js:528-560,581-630` loads
  `tabletop_guild_playmat_tuning` from localStorage at import, writes it on every `setTuning`, and has
  `resetTuning`, `isTuned`, `tuningReport` and `onTuningChanged` listeners. The Ground tuner UI was retired
  on 10-24 (`23ce56e51`). The key was renamed on 11-24 with no carry-over. **No game code calls
  `setTuning`.**
- Verified: grep `setTuning|resetTuning|isTuned|tuningReport` outside the file: only `src/tests/*`
  (18 files). `onTuningChanged` is subscribed in `AmbientLife.jsx` and `TerrainCanvas.jsx` but can only
  fire from `setTuning`. No `window.*` hook exposes it (grep of `window.|globalThis.__` assignments:
  `__perf`, `__landingScene`, `Game`, `GameState`). `stressScenarios.js:41` protects only
  `tabletop_guild_mat_tuning` and `tabletop_guild_settings`.
- Clean-up: drop the localStorage load and persist (about 30 lines). The values become `DEFAULTS`
  exactly as today. Keep `setTuning`/`resetTuning` as test seams, or turn the 18 tests' use into a
  narrower seam. `tuningReport` and `isTuned` are test-only (`PlaymatTuning.test.js`). The two
  `onTuningChanged` subscriptions can go once `setTuning` is test-only.
- Size: 30 to 80 lines, 1 to 3 files plus tests. Risk: low (the key has had no writer under its current
  name). Confidence: high on "never written". Whether to keep live re-tuning in the code at all is a
  design call, but it has no UI.

### I4. Settings: defaults nothing reads, and migrations that cannot fire any more
`src/systems/core/SettingsManager.js`
- **Unread defaults** (lines 33, 36-38, 49-50, 52): `notifications.bannersShown` (its reader
  `BANNERS_SHOWN_SETTING` was deleted on 12-10 in `344e6ffb8`), `ui.tooltipsCardBadges`,
  `ui.tooltipsBoostTiles`, `ui.compactMode`, `ui.leftPanelCollapsed`, `ui.rightPanelCollapsed`,
  `ui.instantPackReveal`. Verified: repo-wide grep (src, cms, bench, tools, scripts, CSS) finds each name
  only in this file. `SettingsModal.jsx:61` sets by path, but its `bind(...)` paths don't include them.
  Remove: 8 lines. Optionally add them to `RETIRED_KEYS` so stored copies are dropped.
- **`RETIRED_KEYS` (line 24, applied 147-151)**: retired 11-06, before the 11-24 key rename, so no file
  under `tabletop_guild_settings` holds them. The list and the loop can go (6 lines). This conflicts with
  the previous point's option: choose one.
- **One-time dev mute (`DEV_MUTE_MIGRATION_KEY`, lines 11, 114-122, 133-135)**: both keys were renamed in
  the same commit. The first load under the new key finds no settings, so it writes the marker
  (line 135), and the delete branch can never run again. Remove: ~12 lines.
  **Reasoned, not verified**: no code path saves settings before `load()`.
- **`backgroundTile` through `currentSpriteName` (line 129)**: the art renames are from 10-16, and the
  setting can only be written from `BACKGROUND_OPTIONS`, which uses the new names. 1 line.
- Keep `_tidyLoaded`'s auto-save clamp: it is live (dev versus ship choices).
- Risk: low (a localStorage file, not a save). Confidence: high, except the dev-mute point (medium).

### I5. The QA panel's CMS URL key: read, never written
- `TestDashboard.jsx:30-34`: `storedCmsUrl()` reads `tabletop_guild_dev_cms_url`. Its writer (the URL box)
  went in the 11-12 slim-down (`02b02e84f`), and the key was renamed on 11-24. Verified by grep in src,
  cms, bench, tools and scripts: no `setItem` for it. It always returns `DEFAULT_CMS_URL`.
- Remove: 5 lines; call `saveLiveMatToCms({ cmsUrl: DEFAULT_CMS_URL, ... })`. This is the Save camp
  button the owner keeps, and its behaviour does not change. Risk: low. Confidence: high.

### I6. Save loading: compatibility steps no 0.8.2 save can reach (dead)
In each case the commit that retired the shape is an **ancestor** of `c67e94252`. I also grepped
`bench/`, `data/`, `cms/src`, `tools/` and `starterCamp.json` for the old shape (none found), so no
other input reaches these steps. All in `src/systems/core/SaveMigration.js` unless noted.

| Step | Lines | Retired in | Old shape searched outside src/tests |
|---|---|---|---|
| `withoutDisallowMarks`, `boardWithoutDisallowMarks` | 78-80, 176-205 | `56a5d62a9` 11-06 | `disallowed`: 0 |
| `withoutQuestTokens`, `RETIRED_QUEST_TOKEN` | 81-82, 207-225 | `50de6cdd1` 11-22 | `token_quest`: 0 |
| `withoutRetiredWaters` (+ `RETIRED_WATER_TOKENS` in `fishingSpots.js:37`) | 83-84, 227-245 | content removed in the CMS sync `9ed92a872` 11-25 (ancestor) | `token_lake/river/bog_pool`: 0 in data; `token_coast` only in `legacySpriteNames.js` |
| `RETIRED_UPGRADES` | 88-93, 328-338 | 10-29 / 10-30 | 0 |
| `withRenamedUpgrades`, `RENAMED_UPGRADES` (`guildmasters_banner`) | 94, 340-357 | id gone from src on 11-21 `931da6446`; never in `data/` | 0 |
| hero sprite renames (`hasOldSpriteName`) | 96-106, 323-326 | renames 10-16 `0d85df817` | n/a |
| retired effect clock (`hasRetiredClock` etc.) | 108-112, 292-321 | `ce4cb19a5` 11-25 | 0 |
| `withoutRetiredFields`: `RETIRED_SECTIONS`, `RETIRED_FIELDS`, `isCustom`, Region `settledAt/rules/archived`, Token `biome` | 76-77, 384-456 | 11-08 and 11-22 | 0 |
| `migrateStateToOrders` / `migrateBoardToOrders` / `withoutFlagRules` | 37-39, 120-174 | `4c01196c2` 10-28 | `flagRules`: 0 |

- Size: about 250 of the file's 469 lines, plus their tests (`SaveMigration*.test.js` and others that call
  these exports; not counted). `RETIRED_WATER_TOKENS` can go if `Cartography.js:164` no longer needs it
  (check that comment's code).
- ⚠️ The orders step needs one more check before removal. `board.orders` is a stamp, and
  `createEmptyBoard` writes `orders: 1` (`StateSchema.js:40`). But `Atlas.js:301,523` take a stored
  Region board as it is. If any 0.8.2 path ever made a board without `createEmptyBoard`, the step would
  still convert its area flags. I found no such path (grep `orders:` and `createEmptyBoard`), but this is
  **reasoned, not verified**.
- Risk: **medium-high by the owner's rule**. Each step is a no-op on every 0.8.2 save, but it sits on the
  load path of slot 3. Recommend removing them in one commit, after a load of a copy of slot 3 compared
  before and after (the same JSON once loaded and re-saved). Owner question Q1.

### I7. Old-save branches outside SaveMigration that are unreachable
Same ancestry test (retired before `c67e94252`):
- **Villagers** (`isVillager`): the writer was removed on 10-07 (`ad362d0d6`, ancestor). Still read at
  `HeroRehydration.js:48`, `EquipmentValidator.js:19`, `HeroEffects.js:230,242` and `summoned.js:20`.
  Only tests set it (10 test files, including `src/tests/fixtures/worldQa.js`). Brief 735 V1 already said
  "only tests set `isVillager`, delete those tests with it"; the villagers' health path went, these reads
  stayed. ~10 lines plus test edits. Risk: low. Confidence: high.
- **Probably dead, not fully checked** (each is pre-bump; I did not check every non-save input such as
  tests writing the shape directly or catch-up snapshots):
  - `HeroRehydration.js:74-85` and `followRenames.js:225`: a loadout as a named-slot object (08-25, 11-17).
  - `StarterTools.js:27,40,46`: `progress.starterTools === true` (10-20). Only
    `StarterToolsOnLoad.test.js` writes `true`.
  - `EngineBootstrap.js:364`: a save from before tools were gear (10-20).
  - `EquipmentManager.js:376`: wipe of `equip:*` modifiers (10-06).
  - `PassiveProduction.js:86`: per-line clocks (10-08).
  - `InventoryStore.js:15`: legacy numbers (05-19).
  - `LimesLessons.js:27` (11-18), `LoadedState.js:27` flag colours (11-07), `Fields.js:39,111,202,346`
    ripe without `left` (11-24), `TimedChanges.js:377` (10-24), `InventoryManager.js:115` more than 64
    kinds in a tab (10-29).
  - `heldCopies.js:13,42` and `SaveManager.js:66`: the link to the Bank (10-23). The comment says tests
    also write that shape, so it may be load-bearing for tests.
- Risk: medium. These sit on load and tick paths. Each needs its own check that tests or bench fixtures
  don't build the old shape. Recommend a second, narrower pass, one item at a time.

### I8. The title screen's unpicked looks, and its whole top half (unreachable)
- What: `TITLE_LOOK` (`titleArt.js:27-28`) offers backdrop, strip and framed. The owner took A framed
  (`docs/archive/eyecheck/2026-11-06_merged_while_away.md` item 4: "ok"; STATUS row 450 S1). Since the
  landing scene (`9ffa12127`, 12-10), the title is `LandingPanel`. `TitleScreen` has **one caller**,
  `NewGameScreen.jsx:88`, which passes `showName={false}` and no `look`.
- So in the game, `TitleScreen.jsx:86-133` (the three looks), the backdrop picture (144-149), the
  `showName` true branch (150-154), `CoverPicture`, `TitleName`, and two `useOptionalImage` loads never
  render. The only exercise is `src/tests/TitleScreen.test.js`.
- Verified: grep `<TitleScreen|TitleScreen\b` in src (non-test): only NewGameScreen. Grep
  `TITLE_LOOK|showName`: no other caller.
- Remove: ~80 lines of `TitleScreen.jsx`, then `TITLE_LOOK`, `DEFAULT_TITLE_LOOK`, `coverScale`,
  `TITLE_PAINTING_SRC` and `titleBannerSrc` in `titleArt.js` if nothing else needs them (`fitScale` and
  `TITLE_LOGO_SRC` stay: used by `LandingPanel` and `MatTopBar`). Trim `TitleScreen.test.js`.
- Risk: low for the look branches. **Medium for the whole top**: the landing scene was "work in progress"
  on 12-10. Confirm with the director that its look is accepted and there is no fallback to the old title
  before deleting the `showName` path. Confidence: high on reachability.

### I9. Tracked scratch files
- `public/card-stack-test.html` (133 lines, last touched 2026-03-28): a "Card Stack Overlap Test" page.
  Cards are long gone. Grep in package.json, vite config, src, cms, scripts, tools, .claude and
  docs/reference: no reference. Because it sits in `public/`, **it is copied into every build**,
  ship included. Remove. Risk: low.
- `scripts/watch_assets.js` (133 lines, 08-12) and `scripts/process_art.cjs` (621 lines, 07-19): not in
  package.json. `process_art` is used only by `watch_assets`, and `watch_assets` by nothing but
  `.agent/agents/Artist/persona.md`. Possibly the owner's old art-drop pipeline
  (`docs/active/research/terrain_art_list.md:87` mentions it). Ask: Q4.
- `public/pixel_forge.html` (725 lines, from 2025-12; touched on 11-24 only by the rename): an art tool
  page, not referenced anywhere, and shipped in builds. Ask: Q4.
- `.agent/` (5 files: Animator and Artist personas, `guides/optimization_log.md`): the other personas were
  archived to `docs/archive/agent_personas/`; these two and the log were left. Nothing references the
  folder (the `.claude/skills` grep hits were regex false positives on ".agent"). Docs, not code:
  planning agent or owner.
- `cms/backups/*.json` (5 tracked files, 2026-05 to 2026-08, including `pre-rework-20260722.json` and
  `test.json`): the folder is the CMS's live backup directory (`vite-plugin-cms-api.js:195`), but these
  files are pre-rework workspaces. The owner's backups: Q4.
- No generated table or JSON under `src/` or `bench/` lacks a loader: every tracked JSON is referenced
  (`cms/schemas/*` are read by `readdir` in `cms/schemaCheck.js:40`).

### I10. Skipped tests
- `src/tests/ContentRules.test.js:245` ("every resource Token has an input-free route") and `:276`
  ("every Market pays in goods ... (D-141)"): both `it.skip` since 2026-08-18 (`e6510d3b7`, "19 skips").
  Content still has resource Tokens and one Market, so these are rules the content doesn't meet, not
  tests of removed modules. Delete them, or hand them to the content or balance agent as rules. Ask: Q5.
  ~25 lines. Risk: none to the game.
- `it.fails` (`ContentRules.test.js:133,363`, `EconSimTime.test.js:146`, `StarterCampGround.test.js:81`)
  and the `skipIf` cases guard themselves: each goes red when its gap closes. I did not run them, by the
  preamble's rule. The `skipIf(!shaped)` conditions in `EconSimDeadlock.test.js:357,367` are true on
  today's data (checked with node), so those tests run.
- Every file under `src/tests/fixtures/` and `src/tests/setup/` has at least one importer: no orphans.
  `qaRingStars.js` says it exists "so a dev build can show the locked rings before the pack is synced".
  It is now only a test fixture (via `worldQa.js`), which is fine; fix the comment if anyone is there.

---

## The QA panel against the rule (give items, heroes, place a Token or enemy)

Accepted on 11-12 (`2026-11-12_qa_panel_slim.md`): Give (search, Give, One of every item, Fill the Bank),
Heroes (Hire, Spawn a party, Level +1/+10, Knock out, Heal everyone), Place (Clear the board), Tools.

Added since, each a candidate to remove under the rule, with its evidence:

| Extra | Added by | Eye-check it served | Other users | Call |
|---|---|---|---|---|
| **Regen star +50%** (`qaTools.js:208-230`, `TestDashboard.jsx:154`, test in `RegenEffect.test.js:259-262`) | `c776c3734` 11-21, brief 735 V1 | Its own comment says delete once the Regen eye-check is accepted. **No archived eye-check mentions Regen** (grep "regen" over `docs/archive/eyecheck`: 0). It may be on the never-archived `mechanics-week` tab. | none | Ask: Q2. ~30 lines. |
| **Events section** (`EventsDevSection.jsx`, 57 lines) | `ca63044de` 11-13, brief 640 E1 | `2026-11-13_events_round1.md` and `wave-1204` check 17, both archived | `docs/active/audit/A4_events.md:133` names it; `EventClock.landNow` is then used only by tests (`landNext` stays, `EventClock.js:306`) | Leftover by the rule, but a standing event tool. Ask: Q3. |
| **Drop** (`qaTools.js:85-92`, button, test `QAPanelEssentials.test.js:110`) | `7fae04af4` 11-24, brief 840 F2 | `2026-11-24_playmat.md` line 61, archived | `docs/active/research/mat_width/w13_oldsave.mjs:88,93` | Fits "give items"; ask (Q3). |
| **Give the old starting kit** (`OLD_STARTING_KIT`, `qaTools.js:69-83`) | `1b1ff3997` 11-27, T-744 | none: it replaced the camp's emptied Bank | 3 research capture scripts (`hero_hover`, `one_hover`, `outlines`), `QAPanelEssentials.test.js:138` | Fits "give items"; keep unless the owner says otherwise. |
| Perf HUD and stress boards (`PerfDevSection`, dev and perf builds only) | 09-28 | none | the benches (`window.__perf`, `?stress=`, `?off=`, `?perf=1`, `events=1` all set by `bench/*`) | Keep: bench infrastructure. |
| Animation Studio (`AnimationStudioModal.jsx`, 666 lines, Shift+A) | 09-13; touched 12-03 | none | the owner's art tool (named in the panel's own doc comment) | Keep. |

`src/ui/dev/perf/*`: every module has a game or bench user. All 26 draw switches in `drawSwitches.js:15-22`
are read (`isDrawn`/`useDrawn`, the ambient ones through `AMBIENT_EFFECTS` in `AmbientLife.jsx:82-89`) and
named by `bench/browser/drawLib.mjs`. URL flags `?stress`, `?perf`, `?off`, `?events` are all set by the
benches. `window.Game` and `__perf` are live; `__landingScene` is read by `landingSceneHost.js:57`. Nothing
to remove here.

`src/config/matTuning.js` (mat-rule dials): used by the benches (`setMatTuning` in 12 bench files), live.
Its dev-only localStorage load (lines 155-173) and `RETIRED_DEFAULTS` (138-143) are probably dead in the
same way as I3 (the Mat dials UI went 11-12, the key was renamed 11-24, and `stressScenarios` puts the key
back after each board). **Reasoned, not verified**: the browser benches might rely on persistence across
a reload. Leave it unless the bench owner confirms.

`src/systems/atlas/devMaps.js` (184 lines): live through `Game.Atlas.devPreview/devSettle` and three bench
micro files. Its doc comment ("the QA panel's Terrain views", `devMaps.js:8-14`, and line 120 "for the
eye-check") is stale: that section was retired on 10-24. Comment fix only.

---

## Old-save paths that are LIVE (do not remove; owner question Q1)

A 0.8.2 save can hold each of these, because the shape was retired after `c67e94252`:
- `widenToShippedMat` (12-step mat to 13 steps, `MatWidening.js`): `102537550` 12-03, AFTER. Any 0.8.2 save
  made before 3 Dec, very likely slot 3. Fixture `saveOn12Steps.json`.
- `withRenamedFields` (`collection.cardUseCounts` to `cyclesByTokenType`): `eed7a5f2c` 11-27, AFTER, a
  day after the bump. Slot 3 may hold it.
- `withoutHeldMats` (the arrival fight): `44fd7f28b` 12-01, AFTER.
- Ground maps made before rivers were water (`FineGround.JOINED_VERSION = 2`, the version-1 branch at
  `regionGround.js:197-201`, `Layout.js:1210`): `d85c816e4` 11-29, AFTER. Any place settled before
  29 Nov is version 1. Fixtures `groundV1.json`, `riversBefore370.json`.
- `Studies.js:32` and `masteryLevels.js:13` (Laboratory by kind, 11-28), `EventTokens.js:35,81` (12-03),
  `World.js:30` (12-02): all AFTER.
- `followRenames` (CMS id renames): live by design.
- `LEGACY_SPRITE_NAMES` (747 generated lines): **live for content**. 738 old names include content ids
  such as `item_stone` and `token_copper_ore_vein`, which `resolveSpritePath` maps to sprites
  (`AssetManager.js:130`), and `cms/src/engine/spriteRenames.js` uses it. Only the save use (I6) is dead.
- `LEGACY_REACH` (`reachRegistry.js:118`): live: `data/effects.json` still holds an `adjacent` value.
- Promotion Token branches (`Flags.js:204`, `workSkillRule.js:37`, `tokenTypeDerivation.js:75`): live:
  `data/tokens.json` has one `"tokenType": "promotion"`.
- `enemyTethers` and `groveTethers`: they also run once on every new board, so they are not save-only.

---

## Ticket candidates (not clean-ups)
- **T-a.** `TestDashboard.jsx:304` and the `QA_TOOLS` comment (`buildFlags.js:5`) are right, but the
  `EventsDevSection.jsx:2` header says "TestDashboard renders this behind `QA_TOOLS && ...`". It is in
  fact rendered unconditionally inside the panel. A harmless comment drift.
- **T-b.** The Regen star's own comment demands deletion after an eye-check that has no archive record.
  Either that check was never run, or its record was lost. The director should look for the
  `mechanics-week` tab's verdicts and archive it.
- **T-c.** `qaTools.js:2` says the module is reached "from `TestDashboard`", but
  `systems/atlas/Atlas.js` imports `ui/dev/starterCampDev.js`, a systems module importing from
  `ui/dev`. A layering note for the architecture lane, not this one.

## Note: docs/active (not mine to move)
`docs/active/` holds 100 markdown files and 141 research entries. By their first-lines Status: 7 built,
1 done, 1 retired, 1 superseded (10 that describe finished or abandoned work); 42 briefed, 27 approved,
8 draft. For the planning agent.

## Owner questions (for the director to batch)
- **Q1. Old-save code for saves of this version.** About 250 lines of load steps (I6) can only run on
  saves older than this version, which the game already refuses.
  (A) Remove them after the director loads a copy of slot 3 before and after and checks it is
  identical **(recommended)**.
  (B) Leave them until the next save-version bump.
  The live ones (12-step mat, card counts, held mats, old river maps) stay either way.
- **Q2. The Regen star QA button** (+50% Regen, built for the Regen eye-check, 21 Nov).
  (A) The Regen check is done: delete it **(recommended if the mechanics-week tab has it ticked)**.
  (B) Still needed: keep it until that look.
- **Q3. Events section and Drop button in the QA panel.**
  (A) Keep both as standing tools; write them into the rule's list of essentials **(recommended: you
  use them for events and loot)**.
  (B) Delete the Events section, keep Drop.
  (C) Delete both.
- **Q4. Old files that ship or sit in the repo:** `pixel_forge.html` (an art tool page, shipped in
  builds), `watch_assets.js` + `process_art.cjs` (old art-drop scripts), five 2026 backups in
  `cms/backups/`.
  (A) Delete all; git keeps them.
  (B) Keep the tools you still use, delete the rest **(recommended: tell us which)**.
  (C) Keep all.
- **Q5. Two content rules skipped since August** (every resource Token works without inputs; a Market
  pays in goods).
  (A) Delete the skipped tests **(recommended)**.
  (B) Hand them to the content agent as rules to meet.
