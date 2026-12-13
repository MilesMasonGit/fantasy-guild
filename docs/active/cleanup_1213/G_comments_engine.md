# Lane G: comments that lie or break the comment rule, ENGINE side

Scope: src/systems, src/config, src/state, src/utils, src/main.jsx (334 non-test files, 74,450 lines).
Worktree cl2, branch cleanup/1213. Read-only: nothing in the repo was edited.

How the work was split:
- **Pass 1 (mechanical)**: Babel-parsed every file and scanned the comments only (`g_scan.mjs`). Raw hits are in `G_pass1_raw.md`.
- **Name check (mechanical)**: every name quoted in an engine comment (in backticks or `{@link}`) was checked against code with the comments stripped, across src, cms, bench, tools, scripts, src-tauri and data/*.json (`g_names.mjs`). Raw hits are in `G_names_raw.md`.
- **Pass 2 (reading)**: I read the tick path and the state files myself. Three read-only sub-surveys covered the rest of the core list; their full reports are appended at the end (sections S1-S3), and I spot-checked five of their items, which all held.

All scripts and raw outputs are in `C:\Users\16048\AppData\Local\Temp\claude\s\624048601009\scratchpad\`.

---

## 1. Pass 1: mechanical counts

Engine comments total **23,809 lines out of 74,450 (32 %)**.

| folder | files | lines | comment lines | ticket id | ruling | date | history word | TODO/FIXME | temporary | commented-out code | JSDoc @param mismatch |
|---|---|---|---|---|---|---|---|---|---|---|---|
| src/config | 79 | 14194 | 4969 | 14 | 6 | 5 | 70 | 0 | 0 | 0 | 0 |
| src/main.jsx | 1 | 140 | 36 | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 0 |
| src/state | 2 | 490 | 253 | 0 | 0 | 0 | 2 | 0 | 0 | 0 | 0 |
| systems/atlas | 18 | 8442 | 1978 | 1 | 1 | 1 | 18 | 0 | 0 | 0 | 0 |
| systems/board | 90 | 21802 | 8239 | 3 | 12 | 13 | 84 | 0 | 1 | 0 | 0 |
| systems/combat | 10 | 1904 | 631 | 0 | 0 | 0 | 2 | 0 | 0 | 0 | 0 |
| systems/core | 45 | 9365 | 2491 | 5 | 8 | 10 | 72 | 0 | 0 | 0 | 0 |
| systems/effects | 11 | 4357 | 1508 | 0 | 1 | 1 | 22 | 0 | 0 | 0 | 0 |
| systems/equipment | 7 | 783 | 214 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 |
| systems/events | 1 | 342 | 116 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| systems/hero | 20 | 2434 | 775 | 0 | 0 | 0 | 9 | 0 | 0 | 0 | 0 |
| systems/inventory | 7 | 1006 | 300 | 0 | 0 | 0 | 2 | 0 | 0 | 0 | 0 |
| systems/landing | 1 | 554 | 105 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| systems/notifications | 6 | 1588 | 357 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| systems/progression | 10 | 3100 | 769 | 1 | 0 | 0 | 3 | 0 | 0 | 0 | 0 |
| systems/quests | 6 | 756 | 148 | 0 | 0 | 2 | 0 | 0 | 1 | 0 | 0 |
| systems/world | 13 | 2393 | 639 | 3 | 1 | 1 | 2 | 0 | 0 | 0 | 0 |
| src/utils | 7 | 800 | 281 | 0 | 0 | 0 | 5 | 0 | 0 | 0 | 0 |
| **total** | 334 | 74450 | 23809 | **29** | **29** | **33** | 293 | **0** | 2 | **0** | **0** |

Reading the counts:
- **Ticket, ruling and date** hits overlap heavily: one line usually reads "(owner, 2026-11-25)". That is about **70 distinct lines**, almost all short parentheticals inside sentences that are otherwise valid "why" comments. The fix is mechanical: delete the parenthetical and keep the sentence.
  - The ticket regex catches any `X-123`, `XX-123` or `XX9-123` id and "brief N".
  - The id prefixes found are D-, T-, SP-, CR-, brief and "Free Playmat 1.4b".
  - The heaviest files: tokenConstants.js (12 ids, of the form `D-18`/`D-213`), consumableRule.js, wearRule.js, World.js, BoardRunner.js and Fields.js.
- **History words** ("no longer", "retired", "old", "legacy", "used to"): 293 lines, but I sampled about 150 and **most are legitimate**. They are compatibility warnings ("a pool still written with a `water` list is read with the list ignored", "an older save's untethered enemies join…") or plain state changes ("a Token that no longer fits").
  - I estimate about a third is real change history ("was removed as one more number to balance", "Wave 5:", "before damage types…").
  - This needs a hand pass, not a regex.
- **TODO/FIXME/HACK/XXX: 0. Commented-out code: 0** (also confirmed by grep).
- **JSDoc @param mismatch: 0** across 267 doc blocks matched to their function.
  - A first, looser matcher gave 24 hits. All were false positives: a doc block got paired with an arrow callback inside the next function.
- **Ticket ids inside strings** (outside comments, so not counted above), with the same fix:
  - `SpriteLayer.js:662`: debug log "(D-138)".
  - `lifecycleAudit.js:268`: boot-audit warning "SP-70 is decided per Token". That warning is CMS/console-facing text, so it is listed under ticket candidates.

### 30 worst files (flagged lines; history-word hits are mostly legitimate, see above)

| file | flagged | comment/lines | breakdown |
|---|---|---|---|
| config/registries/tokenConstants.js | 27 | 337/728 | history 15, ticket 12 |
| systems/core/SaveMigration.js | 24 | 117/469 | history 24 (nearly all legitimate migration "why") |
| systems/board/Flags.js | 14 | 399/1226 | history 14 |
| systems/core/ContentAudit.js | 12 | 347/1171 | history 12 |
| systems/core/consumableRule.js | 11 | 93/215 | ticket 2, date 5, ruling 4 |
| systems/board/BoardRunner.js | 8 | 460/1223 | history 4, ruling 2, date 2 |
| systems/core/lifecycleAudit.js | 8 | 84/693 | history 6, ruling 1, date 1 |
| systems/effects/statements.js | 7 | 261/622 | history 7 |
| config/registries/modifierPalette.js | 7 | 533/1549 | history 5, ruling 1, date 1 |
| systems/atlas/MatWidening.js | 6 | 67/261 | history 6 |
| systems/atlas/WaterShapes.js | 6 | 370/1887 | history 5, date 1 |
| systems/board/Fields.js | 6 | 151/423 | ticket 1, history 3, ruling 1, date 1 |
| systems/board/TileModifiers.js | 6 | 531/1215 | history 5, ticket 1 |
| systems/core/wearRule.js | 6 | 49/94 | date 3, ruling 2, ticket 1 |
| systems/effects/effectMigration.js | 6 | 99/297 | history 6 |
| systems/effects/statementText.js | 6 | 392/1594 | history 6 |
| config/registries/fishingSpots.js | 6 | 53/119 | history 6 |
| systems/board/BoardCombat.js | 5 | 283/736 | history 3, ruling 1, date 1 |
| systems/core/followRenames.js | 5 | 64/311 | history 5 |
| systems/core/spotRule.js | 5 | 16/65 | history 5 |
| config/registries/tokenRegistry.js | 5 | 165/335 | history 5 |
| utils/AssetManager.js | 5 | 44/153 | history 5 |
| systems/hero/logic/HeroRehydration.js | 4 | 39/153 | history 4 |
| systems/atlas/Layout.js | 3 | 354/1312 | history 2, ruling 1 |
| systems/board/BlockUpkeep.js | 3 | 44/113 | history 3 |
| systems/board/BoardState.js | 3 | 341/824 | history 3 |
| systems/board/Charges.js | 3 | 128/317 | ruling 1, date 1, history 1 |
| systems/board/CycleSavings.js | 3 | 69/131 | history 1, ruling 1, date 1 |
| systems/board/EffectActions.js | 3 | 191/480 | history 3 |
| systems/world/frontier.js | 0* | 60/153 | (*the loose matcher's 6 jsdoc hits were false positives) |

### Name check (names quoted in comments that no code contains)

134 hits: 113 found nowhere, 21 only in tests. Almost all are harmless:
- paths to test files (they exist);
- research scripts under `docs/active/research/ground_gen/` (every `.py`/`.mjs` named exists);
- art file patterns;
- env vars (`FG_BUILD_NAME` is set in `vite.config.js:131`);
- deliberate lists of retired field names.

The real hits are G16-G18 below, plus a typedef (`TokenEffects`, `EffectBreakdown.js:85`, fine).

The research-file pointers are a style question for the director: about 30 lines in terrainRegistry.js, WaterShapes.js, Layout.js, Budget.js and groundRecipe.js record where numbers came from. They are provenance, not "why", but they are true.

---

## 2. Pass 2: false or stale comments I verified (tick path, state, config)

The format for each item: path:line, the claim, the evidence, and the fix. Every item here is a comment-only change: risk low, confidence high, unless marked otherwise.

**G1. `src/config/loopConstants.js:94`**: "read by `TileModifiers.floorSpeedUp`".
- **Evidence:** `floorSpeedUp` is defined in `src/systems/board/workTime.js:24`. `MAX_SPEED_UP_CUT` is imported by `workTime.js:3`, `supportLinks.js:13` and `effectStackRule.js:7`. TileModifiers only re-exports it for a test (see S2 #11).
- **Fix:** "…read by `workTime.floorSpeedUp` (and the reach display and stack audit)."

**G2. `src/config/loopConstants.js:14-16`**: "`BoardRunner.tick` floors every work cycle at `Math.max(1000, …)`".
- **Evidence:** the floor is in `workTime.js:61` (`Math.max(1000, Math.round(ms / 1000) * 1000)`). The "completes at most one cycle per tick" half is true (`BoardRunner.js:940-947`: one `completeCycle`, with the overshoot carried).
- **Fix:** "Every work cycle is floored at 1000 ms (`workTime.js`) and `BoardRunner` completes at most one per tick, so…"

**G3. `src/systems/board/BoardRunner.js:1056-1059`**: lifting a fought enemy ends the fight "so the drop starts a fresh one against a whole enemy".
- **Evidence:** false. `endFight` → `settleHp` keeps `fightHp` (`BoardCombat.js:80-89`), and a new fight starts from the kept health (`BoardCombat.js:91-96, 153`). The file's own header says so (`BoardCombat.js:48-52`: "leaves the enemy as hurt as it was").
- **Fix:** "…so the drop starts a fresh fight against the enemy as hurt as it was (`fightHp`)." (S2 found the same.)

**G4. `BoardRunner.js:1083-1085`** (doubtful): "Guarding on `heroId` here would leave the old fight, and its damaged enemy, alive forever, so a player could chip a boss down across free retreats."
- **Evidence:** damage now persists across retreats on purpose and heals 5 % a second (`FormulaRegistry.js:208-212`, `BoardCombat.rest`). The live reason is only that `tickToken` must end a fight whose hero left.
- **Fix:** "Called unconditionally: `tickToken` also ends a fight whose hero has gone."

**G5. `src/systems/core/EngineBootstrap.js:183-184`**: "20: live effect instances — statuses, regenerations, anything with a clock on it."
- **Evidence:** `LiveEffects.js` has no regen (grep `regen` in it returns nothing). Hero regen is the priority-30 handler (`RegenSystem`).
- **Fix:** "20: carried effects and statuses, fired together every `STATUS_TICK_INTERVAL_MS` (3 s)."

**G6. `src/systems/board/TimedChanges.js:307-308`**: "(six `applies`, a new array)".
- **Evidence:** `HANDLERS` has seven rows (`:191-284`: grows, spawner, field, spot_time_up, refill, regrow, event_time_up).
- **Fix:** "(every row's `applies`, a new array)".

**G7. `TimedChanges.js:174-175`** (low): the resting rows "(they come last in the table)".
- **Evidence:** `event_time_up` (perInstance) comes after them (`:273-283`). The same file at `:335` says it correctly.
- **Fix:** "(they come after the fixed rows; only the per-instance rows follow)".

**G8. `src/state/GameState.js:9-12`**: "`hp`, `equipment`, `statuses`, `spriteId` and `icon` are NOT here: rehydration only fills those in when missing, so the saved value is the real one."
- **Evidence:** false for `statuses`. `HeroRehydration.rehydrateHero` sets `hero.statuses = []` unconditionally (`src/systems/hero/logic/HeroRehydration.js`, the "old status engine's list" block).
- **Fix:** "`hp`, `equipment`, `spriteId` and `icon` are NOT here: rehydration only fills those in when missing. `statuses` is saved but always emptied on load."

**G9. `src/state/StateSchema.js:180-182`**: an older save "may still carry the retired card-ownership fields (binders, playsets, packs…) … they ride along unread."
- **Evidence:** false twice:
  - every save not exactly `0.8.2` is refused (`SaveMigration.js:33`);
  - `cards` is dropped as a retired section (`SaveMigration.js:388`).
- **Fix:** delete.

**G10. `StateSchema.js:13-16`**: "The last bump: Tokens stand edges touching, 128 u apart at the closest, and an older board holds them closer."
- **Evidence:** change history (rule).
- **Fix:** delete that sentence and keep the rest.

**G11. `src/main.jsx:54, :60, :121`**: "Wave 5:", "(CR-004)", "(round-3 review, P3)".
- **Evidence:** ticket and plan references (rule).
- **Fix:** delete the three tags and keep the sentences. The "why" in each is true: `scripts/spriteFx.mjs` exists, SettingsManager before SaveManager, perf build only.

**G12. `src/config/loopConstants.js:85`, `BoardRunner.js:179`, `BoardCombat.js:576`**: "(owner 2026-12-02)", "(owner, 2026-11-25)", "(owner, 2026-10-24)".
- **Fix:** delete the parentheticals. This is the same mechanical fix as the ~70 lines in §1.

**G13. `BoardRunner.js:78-87, 949-950, 1172`** (low): "they work by adjacency", "the tile is quietly idle", "re-rendering every tile", "Tile aggregators".
- **Evidence:** grid-era words (ARCHITECTURE §8; Tokens stand at points and rules reach by distance).
- **Fix:** "work by reach", "the Token is quietly idle", "every Token", "Per-Token aggregators".

**G14. `src/config/registries/modifierPalette.js:67-69`**: "Entries carrying `triggeredOnly` are hidden from the palette until the block has a trigger".
- **Evidence:** `triggeredOnly` appears nowhere in src/ or cms/src outside this comment (grep).
- **Fix:** delete the sentence. I did not verify what, if anything, does that hiding now, so I am not proposing a rewrite.

**G15. `src/systems/board/RecipeResolver.js:158`**: "`BoardRunner` and `TileProgressBar` read it by that name".
- **Evidence:** `TileProgressBar` exists nowhere; `FreeMatGuards.test.js:80` asserts it is gone. `cycleTimeMs` is read in the UI by `workBar.js`, `tokenCard.js`, `ringRow.js`, `TokenBubbles.jsx` and `EncyclopediaPanel.jsx`.
- **Fix:** "…because `BoardRunner` and the UI (the work bar, the Token card) read it by that name…"

**G16. `src/systems/effects/GuildModifiers.js:14` and `:40`**: the example source id "`<tileIndex>:<tokenTypeId>`" and "a tile index".
- **Evidence:** the only caller builds `hall:<starId>#<index>` (`progression/hallModifiers.js:36,105`).
- **Fix:** "(`auraSourceId`, e.g. `hall:<star>#<i>:<rule>`, never the bare type id)" and "`ownerId` must identify the **copy** (a star's index), not the type".

Checked and found TRUE (no action):
- the `EngineBootstrap.js:136-137` ordering claim: TriggerSystem subscribes `COMBAT_ENGAGED` via `TRIGGER_EVENTS` (`triggerRegistry.js:150-170`) before LoadoutMoments;
- the TimeManager header;
- the GameLoop overflow flow;
- the CatchUp header, including "coins are not a Bank item" (`inventory/Coins.js:12`, `progress.coins`);
- every FormulaRegistry number (HP, crit, miss bands, enemy table, regen 1 HP per 10 s, enemy regen 5 % per s);
- `STATUS_TICK_INTERVAL_MS` = 3000;
- the event wait of 45-75 min (`eventTiming.js`);
- the Bank's 64 per tab;
- the DatabaseManager registry pointers (all five registries exist);
- the TimedChanges claim that the wall clock is never read (0 hits).

---

## 3. Sub-survey summaries (full text in S1-S3 below)

**S1. core folder (13 false or stale).** Highlights:
- `SaveManager.js:198`: "@returns True if a save was loaded", but every return is false. Verified.
- `SaveMigration.js:332`: "the items stay in their tabs", but `spillOverfullTabs` moves the overflow.
- `engineEvents.js:87` / `:100`: the `HERO_DOWNED` cause list and the `INVENTORY_OVERFLOW` payload do not match the publishers.
- `DevTools.js:1, 9-11, 51-55`: wrong caller, a "legacy ids" claim (all 387 item ids carry `item_`), and QA-panel text that does not exist.
- `AudioSystem.js:232` (no hover state), `EventBus.js:4`, `SettingsManager.js:185` (a non-existent setting), `ContentAudit.js:175` (currency).
- `workSkillRule.js:18,21` (combat flags, maps, pickaxes retired).
- `AssetPreloader.js:9-12`: see ticket candidates.

**S2. board core, 9 files (30 false or stale; EnemyMotion clean).** Highlights:
- `Flags.js:266-268, 1153-1154` ("whole" enemy again; same root as G3).
- `HeroMotion.js:56-57`: catch-up "one long tick" is false (1000 ms steps). `HeroMotion.js:577-579`: a hero sent home stands in the row before the Hall, not inside it.
- `BoardCombat.js:42-44`: "one the player lifts", but the player cannot lift a fought enemy.
- `Placement.js:270`: "two callers", but there are three (`LandingScene.js:242`). Verified.
- `BoardState.js`: the `selectedRecipeId` owner, `layoutVersion` readers (tests only), the Map-burst `terrain` stamp, runtime fields that do not exist, and "Free Playmat 1.4b".
- `MatPlacement.js` (five places): "four rules", but `legalIn`/`legalAt` check five (the near rule is missing).
- `TileModifiers.js`:
  - `:1045`: "two readers" of `growTimeOf`, but `Fields.js:183` is a third (verified);
  - `:318-320`: claims `GuildUpgradeManager.recompute` edits the Hall's definition;
  - `:298-307`: an orphan doc block;
  - about 20 lines using "tile" for Token.

**S3. effects, combat, Atlas, World, Settling (10 false or stale).** Highlights:
- `constants.js:101`: `Camps.reachOf` does not exist and CAMP_REACH is retired. Verified.
- `constants.js:159`: "`pending` in the palette", but no row carries it.
- `effectLibrary.js:233`: the guard key is wrong.
- `statements.js:116-117`: Converts picks the nearest match, not the lowest-indexed.
- `statements.js:64`: `Cannot` is read by Restrictions/MatPlacement, not Placement.
- `statements.js:374`: the importer is `cycleCharges.js`.
- `effectMigration.js:9-12`: `migrateBearers` is CMS-only.
- `CombatAttackProcessor.js:276`: "armour striking back", but ARMOR has no reader.
- `ModifierAggregator.js:312-313`: case-insensitivity overstated.
- Atlas, World and Settling describe no retired machinery as live. They have ruling/brief tags only.

**Total verified false or stale comments: 16 here + 13 + 30 + 10 = about 69 items**, plus about 70 mechanical tag lines.

---

## 4. Ticket candidates (behaviour or doc, NOT clean-up)

1. **AssetPreloader never gates on UI icons** (`src/systems/core/AssetPreloader.js:12`). `CRITICAL_RE = /^assets\/(playmat|tokens|heroes|icon)\//` has no matching folder for icons: `ls public/assets` shows `ui/`, `items/`, `skills/` and no `icon/`. The comment's intent (icons ready before first paint) is not met.
   - Fixing it changes boot timing and pop-in, so it is look-visible: ticket, not clean-up. Medium confidence that it matters to the player; verified that the regex misses.
2. **ARCHITECTURE.md is stale here** (doc fix, For: director/planning):
   - §8 "Gold and currency: collected coin sprites credit nothing (`SpriteLayer.js`)": they now pay `Coins.addCoins` (`SpriteLayer.js:468-476`), and coins live in `state.progress.coins` (`inventory/Coins.js:12`).
   - §3.2 names TimedChanges rows `event_unworked` and `spot_unworked`, which do not exist (the rows are `spot_time_up` and `event_time_up`, `TimedChanges.js:234,276`). It omits `AutoPicks.tick` from the BoardRunner order (`BoardRunner.js:1002`), and its BoardRunner line numbers have drifted (`tick` is at 965, not 469).
3. **`lifecycleAudit.js:268`**: a ticket id ("SP-70") inside a content-audit warning string that the CMS/console shows. Removing it is a text change, so the writer or director should decide. Low.
4. **`SaveManager.reset()`** (from S1, not re-verified by me): the browser path clears the slot but not its backup. No game code calls it. Low.
5. **`statements.js:418`** (from S3): `blankPayload(APPLIES)` still gives new CMS rules the retired `target: 'hero'`. It is stripped on load, so harmless. Low.
6. **`CombatAttackProcessor.js:303`** (from S3): every enemy swing draws a random target pick in a one-on-one fight. Removing the draw changes the RNG sequence, so the work check would change: a ticket, not clean-up. Low.
7. **`TimedChanges.js:287-291`**: a ⭐ comment holds a design how-to ("to let a studied spot stay… hold it here while `Laboratories.isStudied`"). This is a design option parked in code and belongs in a ticket or concept doc. Low.
8. **`tokenConstants.js:80-86`** (doubtful): "Adding a currency later is one row here plus a starting balance in `StateSchema`". Coins have since been added another way (`progress.coins`), so this advice is stale for the design. Planning should decide whether `OUTPUT_CURRENCIES`/`gold` goes.

---

## 5. Sizing

Comment-only edits cannot change behaviour, so the risk is in truth, not in breakage: a rewritten comment must be verified. The figures below are estimates, built from three things:
- the sub-surveys' per-file estimates: about 6 % of comment lines in the board core, 16 % in effects/combat, and about 150 lines in core;
- my own sampling of the tick path;
- the mechanical tag counts.

| folder | comment lines | would go if the rule were applied fully (est.) | of which mechanical (tags, banners, boilerplate JSDoc) |
|---|---|---|---|
| systems/board | 8239 | ~700-1000 | ~120 |
| config | 4969 | ~450-650 (incl. ~30 research-provenance lines if the director counts those) | ~80 |
| systems/core | 2491 | ~250-350 | ~60 |
| systems/atlas | 1978 | ~150-250 | ~30 |
| systems/effects | 1508 | ~240 | ~20 |
| systems/hero, combat, progression, inventory, equipment, notifications, quests, events, landing, world | ~4400 | ~400-550 | ~80 |
| state, utils, main.jsx | 570 | ~60 | ~25 |
| **total** | 23,809 | **~2,300-3,100 (10-13 %)** | **~400** |

**The mechanical pass** is safe for a cheap tier with a diff review:
- delete the ~70 "(owner, date)" / "(brief N)" / "(D-18)" / "Wave 5" parentheticals, keeping the sentence;
- delete section-banner and numbered-step comments that only restate code ("// === Core Accessors ===", "// 1. System Subscriptions", "/** Start the game loop */", "Initialize the Save Manager");
- leave the two strings (log D-138, audit SP-70) for the ticket list or the director.

**The careful hand pass** (Opus/engineer or the director; each rewrite verified) goes file by file. These files are dense with prose, and their errors are claims about mechanism, not tags:
- TileModifiers.js, BoardState.js, Flags.js, BoardCombat.js, MatPlacement.js, HeroMotion.js, BoardRunner.js;
- statements.js, statementText.js, ModifierAggregator.js, CombatFormulas.js;
- GameState.js, StateSchema.js, loopConstants.js, constants.js (effects), tokenConstants.js, modifierPalette.js;
- SaveManager.js, DevTools.js, engineEvents.js, AudioSystem.js, EventBus.js, SettingsManager.js.

The approximately 69 verified items above (each with its fix) are the first batch: about 69 edits across about 30 files, roughly 150 comment lines touched.

**Do not touch in a comment pass:**
- the history-sounding compatibility warnings in SaveMigration.js, followRenames.js, MatWidening.js, effectMigration.js, fishingSpots.js and catchPools.js: they are the "why" of live code paths;
- `legacySpriteNames.js`, which is generated.

---

# S1. Sub-survey: src/systems/core

# G_sub_core: false/stale comments in src/systems/core (minus EngineBootstrap, GameLoop, TimeManager, CatchUp)

Worktree: .claude/worktrees/cl2 (branch cleanup/1213). Read-only survey. Every item below was checked by grep or by reading the code it names.

## A. Verified false or stale comments

1. **AudioSystem.js:232** `Plays a global SFX regardless of hover state`
   - Evidence: no hover state anywhere in AudioSystem (the only "hover" in the file is this comment). `playContextualSfx` (308-314) is just `this.playSfx(clipName)`.
   - Fix: `/** Play one sound effect, a pool's variant picked by number or at random. */`. Also delete the 308-311 doc ("Plays SFX for an in-world event"): the method is a pass-through.

2. **DevTools.js:1** `helpers behind the QA panel (ui/components/TestDashboard.jsx)`. Partly stale.
   - Evidence: TestDashboard imports `../dev/qaTools.js` (TestDashboard.jsx:15). qaTools.js:8 is the only non-test importer of DevTools (`giveItem`, `listGivableItemIds`).
   - Fix: `// Engine-side helpers behind the QA panel's tools (ui/dev/qaTools.js), kept apart so tests and the console can call them.`

3. **DevTools.js:51-55** `getSpawnerKindCounts`: "Live Spawner counts for the QA panel ... the panel shows "No spawners yet""
   - Evidence: grep `getSpawnerKindCounts|No spawners` over src and cms/src finds only DevTools.js and 3 tests (EnemyCampCounts, SpawnerSystem, SpawnerWithinReach). No panel reads it, and the string "No spawners yet" does not exist.
   - Fix: `/** Live spawner counts as [{ id, kind, count, cap }], one row per spawner on the mat (tests read it). */`. Or move it to the tests (ticket).

4. **DevTools.js:9-11** `the registry also holds legacy ids without the prefix`
   - Evidence: `itemRegistry.loadJsonItems` reads data/items.json as written. Node check over data/items.json: 387 ids, 0 without `item_`. Only test fixtures (`fixture_*`, through `registerItems`) add other ids.
   - Fix: `Every item_* id, sorted (test fixtures register other ids; the QA panel offers only real items).`

5. **ContentAudit.js:175-177** `An output pays in an item OR in currency`
   - Evidence: ARCHITECTURE §8 "Gold and currency: Retired". Every reader of output rows drops currency lines: `!o.currency` in EffectBreakdown.js:357, dropBubble.js:34, RecipeList.jsx:166, recipeRows.js:97, tokenCard.js:358. Only `tokenTypeDerivation.js:88` and this audit read `.currency`. A currency row pays nothing.
   - Fix: comment `// A currency output is retired: nothing pays it.` The check at 182-185 should say so instead of "not a currency a Token may mint" (code change, ticket).

6. **EventBus.js:4-5** `Events are for NOTIFICATIONS and SIDE EFFECTS, not core game logic.`
   - Evidence: engine listeners drive rules. BoardCombat.js:725 `HERO_DOWNED` -> `resolveStatusDefeat`. GuildUpgradeManager.js:30 `GAME_LOADED` -> `recompute()`, which writes Bank size and roster limit. Mastery.js:279 and Studies.js:54 do the same. The file itself splits UI listeners (skipped while quiet) from engine listeners (always run).
   - Fix: `Pub/sub for game events. Engine listeners always run; UI_LISTENER ones are skipped while the bus is quiet (a catch-up).`

7. **SettingsManager.js:185** `dot notation (e.g., 'notifications.masterToggle')`
   - Evidence: grep `masterToggle` finds only this line. The notifications defaults are `itemStubs` and `bannersShown`.
   - Fix: `(e.g. 'audio.masterVolume')`.

8. **SaveManager.js:196-199** `init()`: `@returns {boolean} True if a save was loaded`
   - Evidence: both return paths are `return false` (215, 219). It never loads; the slot screen does.
   - Fix: `/** Read settings, hook the window-close save, and clear a reset tag. Loads nothing: the slot screen does. */`. Drop `@returns` or say "always false".

9. **SaveMigration.js:330-332** `Bank Slots ..., now that each Bank tab holds 64 kinds (the items stay in their tabs; InventoryManager.spillOverfullTabs)`
   - Evidence: `spillOverfullTabs` (InventoryManager.js:114-131) moves a tab's kinds past 64 into tabs with room. GuildUpgradeManager.recompute calls it on every load (line 228). Items stay in the Bank but not in their tabs.
   - Fix: `... 64 kinds (a fuller tab spills into tabs with room on load: InventoryManager.spillOverfullTabs) ...`

10. **engineEvents.js:100** `INVENTORY_OVERFLOW ... Payload: { itemId, amount }`, under the header claim (line 26) "Payloads below are what the publishers actually send".
    - Evidence: all three publishers add a `reason` (InventoryManager.js:165 `reason: 'slots'`, 182 and 187 `reason: 'stack'`).
    - Fix: `Payload: { itemId, amount, reason: 'slots' | 'stack' }.`

11. **engineEvents.js:87** `HERO_DOWNED ... { heroId, cause } ('effect' | 'status' | …)`
    - Evidence: the only publisher is DealDamage.js:101 `{ heroId, cause: 'effect' }`. 'status' is never sent.
    - Fix: `Payload: { heroId, cause: 'effect' }.`

12. **workSkillRule.js:18,21-22** `fought by combat flags` and `(maps, buffs, pickaxes, stations ...)`
    - Evidence: flags are orders now (StateSchema.js:38-40 `orders: 1`; SaveMigration `migrateStateToOrders`). Maps are retired (ARCHITECTURE §8). Tool Tokens are retired: toolRule.js:22 calls them "content still written the old way (a tool Token on the mat)".
    - Fix: `Enemies: they are fought, not worked.` and `Tokens with no work cycle (buffs, supports, stations drawing a recipe pool)`.

13. **AssetPreloader.js:9-12** `the playmat, tokens, hero portraits and UI icons` with `CRITICAL_RE = /^assets\/(playmat|tokens|heroes|icon)\//`
    - Evidence: `ls public/assets` shows audio, backgrounds, enemies, heroes, items, playmat, skills, tokens, ui. There is no `icon` folder, so UI icons (in `assets/ui/`, e.g. u_add_green.png) are not gated. Either the comment or the regex is wrong (see B1).
    - If the code stays: `the playmat, Tokens and hero portraits`.

## B. Code looks wrong, comment right (real-bug candidates)

1. **AssetPreloader.js:12**: the regex's `icon` matches no folder. The comment's "UI icons" probably meant `assets/ui/`. Today the boot gate skips UI icons and they load in the background. This is low risk, but it is probably a stale folder name.
2. **SettingsManager.js:190** `get()`: `obj[key] !== 'undefined'` compares against the string 'undefined'. It is harmless (it returns `obj[key]` either way), but the intent was clearly `!== undefined`.
3. **SaveManager.js:772-793** `reset()`: "clear current slot", but the browser path removes only the slot key and leaves `getBackupKey(slot)`. A later damaged save in that slot would then restore the reset game's backup (`loadDamaged`). The desktop path (`deleteSave`) removes both. No non-test caller found (grep `SaveManager.reset`), so it may be dead code. Doubtful: worth a ticket either way.
4. **DevTools.js:153** `inventory.addItem(id, n, 'dev_give_item')`: `addItem(itemId, amount)` takes two arguments (InventoryManager.js:148), so the reason string is silently ignored. Harmless.
5. **lifecycleAudit.js:268**: an author-facing finding message contains a ticket id, `(allowed; SP-70 is decided per Token)`. It is a message, not a comment, but the CMS shows it to the owner.

## C. Comments against the history rule (dates, rulings, briefs, ticket ids). Delete the parenthetical, keep the rule.
- lifecycleAudit.js:509 `(owner, 2026-11-25)`; lifecycleAudit.js:23-24 points into docs/archive (`token_lifecycle_roadmap_v1.md` §3.1; the file exists, but it is history).
- wearRule.js:12 `Owner rulings (2026-10-24)`, 26 `(owner, 2026-10-24)`, 31 `(owner, 2026-10-24, brief 230 S5)`.
- consumableRule.js:12 `(2026-10-24, brief 230 S6b)`, 21 `(owner 2026-11-21, brief 750 S3 ...)`, 25 `(owner 2026-11-26)`, 28 `(owner 2026-12-02)`.
- scrollRule.js:10 `(owner 2026-12-02)`; 20-21 `the content pack moving XP to the scrolls lands after the slot` (temporal).
- crimeRule.js:7 `(brief 810 K4)`.
- summonRule.js:10-11 `against the owner's rulings for summons`. A borderline why; keep "(gathering only, one trait each)".
- ContentAudit.js:373, 910-916 `until the content pack lands`: temporal. Doubtful: whether the pack has landed was not checked.
- SaveManager.js:187 `Proxy SlotHelper methods for backward compatibility`. These are live API (tests and EngineBootstrap.js:327 call `SaveManager.hasSlot`/`getSlotKey`). Fix: `// Slot helpers, re-exported for callers that hold SaveManager.`

## D. Checked and TRUE (no action)
- SaveManager: default 10 min (SettingsManager.js:68), slots 0-2 (SLOT_COUNT=3), `src-tauri/src/saves.rs`, `EngineBootstrap.onSlotSelected`, "GAME_LOADED clears the banners" (routing.js:258 `to: 'reset'`).
- SaveMigration: GAME_VERSION gate, `createEmptyBoard` writes `orders: 1`, 64-slot tabs, token cap 128 (MatCap.js:22), `inventory.groupDefs` in INITIAL_STATE.
- LoadedState: all three calls exist.
- ContentAudit: `return X[id] || null` (itemRegistry:93, tokenRegistry:122), `blockUpkeep`/`blockCooldowns` keyed by statement id, `FightMoments`, `Placement.js`, `matchesFilters`, `LiveEffects.tick`, `StarterCamp.starterCamp()`, CMS shares lifecycleAudit through cms/src/utils/constants.js:180, the live Region's `board = null` (Atlas.js:524), `reportContentIntegrity` called once from EngineBootstrap:157.
- lifecycleAudit: nine blocks, `connectivityAuditor`, `SpawnerSystem.familyOf`, `Respawn.respawnOf`, Fields/Camps/Shrines.js, `GroundRules.siteRulesFor`.
- DiscoveryManager: `ENEMY_DISCOVERED` has no listener (NO_LISTENER lists it).
- NotificationSubscriptions: imported once by EngineBootstrap.js:10.
- NotificationSystem: only SlotSelectionModal reads the queue.
- SettingsManager: autoCollect/maxItemStacks match SpriteLayer.tick (600-640); the Dev tab is gated by isDevBuild.
- SaveFiles: Tauri command names, temp-file + sync_all + rename (saves.rs:101-110), the focus re-read (SaveFolderButton.jsx:40).
- engineEvents: STATE_CHANGED's one publisher (Atlas.js:540), GAME_RESET reasons (all six found), `startSlot`, `CatchUp.slotLoaded`, `Shop.refund`, `LimesLessons.js`, every named test file exists, `window.Game` in main.jsx.
- GameClock: `RulesUseGameClock.test.js` exists. The "~22 s per 24 h" figure is a measurement, not checkable by grep (doubtful, left).
- Rule-file references exist: thornsRule `LiveEffects.thornsOf`; perkRule `perkTable.perkRowsOf`, perks 2-99; hallStarRule `setHallSky`/`hallRulesOf`; effectStackRule `gearDefenceRule.bestPieces`; masteryRule `masteryLadderOf`; fightReachRule `board/FightReach.js`; consumableRule's engine users (HeroEffects, ConsumptionSystem, LoadoutMoments); toolRule `itemBreak.js`; specialsRule `lootLinks.refineProblemOf`; unknownRefRule `Shop.GENERAL_SECTION`.
- Nit: unknownRefRule.js:29 Input lists `{ tokens, items, recipes }`, but the signature (line 208) also takes `effects` (and Output names 'Effect'). Fix: `{ tokens, items, recipes, effects }`.

## E. What-not-why narration and history: rough per-file estimate (comment lines that would go)
Estimates from reading, not counted.
- SaveManager.js ~25 (JSDoc like "Initialize the Save Manager", "Start auto-save loop", "Get current active slot index", "Delete a save slot", the numbered "// 1. Sync with SettingsManager", "Silent save", "Re-start timer if active").
- AudioSystem.js ~22 ("Initialize the system", "Get the entire playlist", "Update volumes", "Refill and shuffle").
- EventBus.js ~25 (per-method JSDoc restating the signature).
- SettingsManager.js ~18 ("Initialize SettingsManager", "Load settings", "Save current settings", "Helper for deep merging", "Export singleton").
- DiscoveryManager.js ~10. SaveSlotHelper.js ~10. NotificationSystem.js ~2.
- consumableRule.js ~5, wearRule.js ~4, scrollRule.js ~3, lifecycleAudit.js ~3, crimeRule.js 1 (history above).
- ContentAudit.js ~10 (section banners, "Belt and braces").
- SaveMigration.js, followRenames.js, SaveFiles.js, unansweredSummary.js, engineEvents.js, GameClock.js, LoadedState.js: ~0-3 each. These are mostly why-comments and accurate.
- Small rule files (spot, fish, summon, mastery, gear, effectStack, fightReach, hallStar, specials, tool, thorns, perk, chest, GuildName, levelNeed, rollingRate): ~0-2 each.

# S2. Sub-survey: board core

# Survey G: false or stale comments in src/systems/board/ (9 files)

Worktree: `.claude/worktrees/cl2` (branch cleanup/1213). Read-only. Line numbers are as of that tree.
"Verified" means I checked the claim against the code or a grep. Uncertain items are marked DOUBTFUL.

## A. False or stale comments (verified)

### Placement.js
1. **Placement.js:270-272.** Claim: "Two callers only: the dev layout tool's Remove button ... and `Shop.refund`". False:
   `grep removePlacedToken src` also finds `src/systems/landing/LandingScene.js:242` (setDownBuildings takes back a camp that has no work in reach).
   Fix: "Three callers: the dev layout tool's Remove button (`LeaveMatControl`), `Shop.refund` (an unbuilt Foundation), and `LandingScene` taking back a camp with no work in reach."
2. **Placement.js:199-201.** Claim: the claim follows "even outside their flag's radius". Stale: orders have no radius any more. A flag is pinned to a Token or is a spot (`Flags.isSpot`, :139-145; old area flags are migrated to spots, `SaveMigration.migrateStateToOrders`).
   Fix: delete ", even outside their flag's radius".

### BoardState.js
3. **BoardState.js:68-74.** Claim: "`terrain` is the Map's stamp: the terrain of whichever Map burst...". Stale (§8: Map bursts are retired). Every `createTokenInstance(` caller passes `null` or nothing as the 3rd argument (grep: Cartography:171, EffectActions:349/429, FishingSpots:265, Placement:256, Shop:222, Thefts:45, EventClock:235, LandingScene:199, StarterCamp:356, qaTools:243). The block also sits above `newTokenId`, not above `createTokenInstance`.
   Fix: replace with "/** A fresh, unique Token instance id: a counted prefix inside {@link namingTokens}, else clock and random. */". The dead `terrain` parameter is a code cleanup (see C).
4. **BoardState.js:192-196.** Claim: readers "like the neighbour-id cache in `nearby.js`, key their cache on" `layoutVersion`. False: `nearby.js:185-193` keys on `membershipVersion` plus `moveCount`/`eachMoveSince`. `grep layoutVersion src cms/src` finds only `AtlasSettle.test.js:425,429` outside BoardState.
   Fix: "Bumped by every add, move and remove. Read only by tests today (`AtlasSettle.test.js`); caches use {@link membershipVersion} and the move journal."
5. **BoardState.js:213-214** "(walking enemies bump it almost every tick)" and **:338-339** "a walking enemy steps every tick". Stale: enemies stand still and move only on a fight step (`EnemyMotion.js:15-18`). The only `setTokenPoint` callers are EnemyMotion:237 (fight steps), MatResize:83, Restrictions:262 and applyPushes.
   Fix :213-214: "which also counts moves (a fight step moves an enemy every tick of its step)". Fix :338: "Keyed, not `Object.values`: a stepping enemy moves every tick of its step."
6. **BoardState.js:17-20.** Claim: "`StationRecipe.js` is the only thing that reads or writes it". False: `Fields.js:238` writes `instance.selectedRecipeId`. Fields:139, SecondRecipe:48, Shrines:97, SiteRules:102 and TokenCard.jsx:1045/1077 read it. The claim that "nobody works it until the player picks" is also partly stale: `AutoPicks` picks for a Hideout or Laboratory with one option (BoardRunner comment before `AutoPicks.tick()`) (DOUBTFUL on that half; I did not open AutoPicks).
   Fix: "`StationRecipe.js` owns setting it (a Field also seeds it when planted, `Fields.js`); absent means not chosen yet."
7. **BoardState.js:546.** Claim: "the rest (`skips`, retry times, notices, cycle ends, clock) belong to `Flags.js`". Stale: `runtimeOf` (:556-568) holds claims, skips, skipsByHero, nextTryAt, bodies, clock, dirty, claimIndex. There are no notices and no cycle ends, and `bodies` belongs to HeroMotion.
   Fix: "- the rest (`skips`, `skipsByHero`, `nextTryAt`, `clock`, `dirty`) belong to `Flags.js`; `bodies` to `HeroMotion.js`."
8. **BoardState.js:160.** Claim: `placedTokenIds` is "what a spawn may not push". Stale: the push guard is `FixedTokens.unpushableIds` (EffectActions:175, Foundations:36), which also adds planted, stays-put and Hall Tokens. `grep placedTokenIds` finds only tests (AtlasSettle:381, TimedChanges:229).
   Fix: "The ids of every `placed` Token on the mat (tests; the push guard is `FixedTokens.unpushableIds`)."
9. **BoardState.js:361-362.** "(Free Playmat 1.4b)" is a ticket/plan reference (rule). Fix: delete the parenthesis.

### TileModifiers.js
10. **TileModifiers.js:1043-1045.** Claim: "`TimedChanges` (growth) and `Respawn.restMsOf` (a refill) are the two readers." False: `grep "growTimeOf(" src` also finds `Fields.js:183` (`growMsOf`, a crop ripening).
    Fix: "Readers: `TimedChanges` (growth), `Respawn.restMsOf` (a refill) and `Fields.growMsOf` (a crop ripening)." The first line ":1043 its `grows` change or its refill" should add "or a Field's crop".
11. **TileModifiers.js:998.** Claim: re-exported "for every older reader". Stale: no non-test file imports `floorSpeedUp`/`MIN_WORK_CYCLE_MS` from TileModifiers (grep of named and namespace imports). EffectBreakdown imports them from `workTime.js`. Only `SpeedUpFloor.test.js:128-133` uses `TileModifiers.floorSpeedUp`.
    Fix: "Re-exported for `SpeedUpFloor.test.js`; the floors live in `workTime.js`." (Or drop the re-export and repoint the test.)
12. **TileModifiers.js:318-320.** Claim: a definition is "edited in place ... (what `GuildUpgradeManager.recompute` does to the Guild Hall)". Stale: `recompute()` (GuildUpgradeManager.js:219-238) edits no definition. It calls `HallRules.apply`, which calls `rebuildAll()` only when the aimed rules' key changes (HallRules.js:50-54).
    Fix: "{@link rebuildAll} also drops it (a Hall star's aimed rules changing calls it, `HallRules.apply`)."
13. **TileModifiers.js:881.** Claim: `rebuildAll` runs "on boot and after a save load". Incomplete: callers also include HallRules:54, Mastery:269, LandingScene:453, BoardRunner `boardInstalled` (a Region swap) and the reach tuner (:184).
    Fix: "Rebuild every Token on the mat: a board installed, Near retuned, or a guild rule aimed at Tokens changing."
14. **TileModifiers.js:983.** "(brief 600's badges)" is a brief id (rule). Fix: "for the effect breakdown (`EffectBreakdown`)".
15. **TileModifiers.js:298-307.** An orphan JSDoc that is attached to nothing; the next block is `isAmbient`'s. It describes `rebuildToken` ("Rebuild one tile's inbound modifiers..."). Fix: merge its stacking rule (duplicates stack, `noStackDuplicates` opts out) into `rebuildToken`'s doc at :517, saying "Token", and delete the orphan.
16. **TileModifiers.js:873-876.** The "tile number" guard and its comment: "a caller still holding a tile fails loudly". Stale (§8: no grid tiles). No caller passes a number (all 8 `rebuildAround(` call sites pass arrays of points). Fix: delete the guard and the comment (code change), or keep the guard with "a number is a caller bug: it would read as no point".
17. **"Tile" vocabulary for a Token** (§8 residue) at TileModifiers.js:127, 129, 216, 299, 419, 495, 575, 578-579, 601, 625, 657, 667, 673, 1132, 1134-1136, 1142; also local names `tile*` at :908-937. Each line is a plain word swap: "tile" becomes "Token" (or "this Token"). Same residue in BoardCombat.js:173 ("per fighting tile") and :632-633 ("never on the tile, so the tile is immediately free"), and in SpriteLayer.js:143 ("~2 tiles") and :329 ("about two tiles"). SpriteLayer fix: "(2¼ mat steps, 360 u)", since `MAT_STEP_U = 160` (matSize.js:10).

### MatPlacement.js
18. **The rule count is wrong in 5 places.** `legalIn` (:338-351) and `legalAt` (:454-463) test FIVE things: edge, crowding, ground, **near** (`SiteRules.nearMetAt`), Cannot. The comments say four and never mention the near rule:
    - :19-29: "The four rules a spot has to pass" (1 edge, 2 crowding, 3 ground, 4 Cannot), plus "breaks rule 3 or 4". Fix: insert "4. It stands within Near of what its site rules ask for (`SiteRules`, a Foundation's build included)." Renumber Cannot to 5 and change "rule 3 or 4" to "rule 3, 4 or 5".
    - :326-328 (`isLegal`): add "near what its site asks for".
    - :432-434: "the same four tests" becomes "the same five tests".
    - :449-450: "The four tests `legalIn` makes (mat edge, crowding, the ground, then `Cannot`)" becomes "The five tests (mat edge, crowding, the ground, what it must stand near, then `Cannot`)".
    - :495-496: "(mat edge, crowding, the ground, `Cannot`)" gets "what it must stand near" added.
19. **MatPlacement.js:839-840.** Claim: "A push is rare (bursts and spawns)". Stale: Map bursts are retired (§8). The `forceSpot` callers are EffectActions spawn (:183,205), transform (:422) and Foundations:47.
    Fix: "A push is rare (spawns, transforms and builds)".
20. **MatPlacement.js:748.** Claim: "(an enemy strolling over a tree, ...)". Stale: enemies never stroll (EnemyMotion.js:15-18).
    Fix: "(a pair a mat shrink left crowded)".

### HeroMotion.js
21. **HeroMotion.js:56-57.** Claim: "Offline catch-up: one very long tick covers the whole walk in one step: the hero simply arrives". False: catch-up plays the real tick in `CATCH_UP.STEP_MS = MAX_TICK_DELTA_MS = 1000` ms steps (loopConstants.js:23,36; ARCHITECTURE §4.4). At `walkSpeed` 120 u/s (matTuning.js:52-56), each step walks 120 u, so a hero walks step by step.
    Fix: "Catch-up plays 1 s ticks, so a hero walks there at their own speed, as live."
22. **HeroMotion.js:577-579** (`sendHome` doc). Claim: "Their figure walks back into the Guild Hall and disappears there." Stale: on arrival a homeward body becomes `home` and stands in the row (`step` :407-411, `homeSpot`). It vanishes only with no Hall or with instant arrival.
    Fix: "Their figure walks (or limps) back to their place in the row by the Guild Hall. With no Hall on the mat, or instant arrival (tests), they are simply gone."

### BoardCombat.js
23. **BoardCombat.js:42-44.** Claim: "One the player lifts does not: the board runner ends its fight". False: the player cannot lift a fought enemy. `Placement.moveTokenTo` refuses it via `Movable.moveRefusal` (Placement.js:196,207), and BoardRunner's own comment says "The player cannot lift one (`Movable`)".
    Fix: "A fought enemy cannot be lifted (`Movable`); should anything else put it in hand, `BoardRunner` ends its fight."
24. **BoardCombat.js:181.** Claim: "The card-shaped object the ported engine works on". Card residue (§8).
    Fix: "The fight object `CombatProcessor` works on: only the fields it, `CombatAttackProcessor` and `CombatResolutionProcessor` read." (All three files exist.)
25. **BoardCombat.js:188-189.** Claim: "`enemyId` is the Token's id". Misleading: it is `enemy.id`, which is `def.id`, the Token **type** id (enemyProfile.js:125). The instance id is `instanceId`.
    Fix: "`enemyId` is the Token's type id: what the Bestiary, the kill counts and discovery key on."
26. **BoardCombat.js:576.** "(owner, 2026-10-24)" is a ruling date (rule). Fix: delete the parenthesis.
27. **BoardCombat.js:32-34** says the combat systems "carry over unchanged" and that "only the trigger differs". This is change-history narration from the card era. Fix: "Combat on the board: an adapter over the combat engine (`CombatProcessor`); a hero's order on an enemy Token starts a fight."

### Flags.js
28. **Flags.js:266-268.** Claim: "ending their fight at once ... so the enemy is whole the next time anyone engages it". False: `endFight` keeps the enemy's health (BoardCombat.js:348 and :48-52 `fightHp`), and a new fight starts from the kept health (:470-473).
    Fix: "...ending their fight at once, so a hero ordered back starts a new fight (the enemy keeps its wounds, `BoardCombat`)."
29. **Flags.js:1153-1154.** Claim: "A fight in progress still restarts: the hero is back at the enemy, which is whole again." False: the saved `fightHp` naming the hero resumes the fight from its health (BoardCombat.js:474-476). BoardCombat's GAME_LOADED comment (:714-715) says "A load keeps them ... the fight it saved goes on."
    Fix: "A fight in progress goes on from the enemy's saved health; its swing timers and statuses start again."

### SpriteLayer.js
30. **SpriteLayer.js:662** has "(D-138)" in a log string. It is not a comment, but it is the same kind of ruling id. Fix: drop the "(D-138)".

### EnemyMotion.js
No false claims found. Checked: ENEMIES_WALKED, `setTokenPoint` journals, `board.enemyTethers`, the `FightRoom.*` exports, the tick order in BoardRunner (:1011-1015), and that `Camps` exists.

## B. Docs found stale on the way (not in scope; for the caller)
- ARCHITECTURE.md §8 "Gold and currency" says collected coin sprites "credit nothing (`SpriteLayer.js:397-401`)". The code is now different: `collectSprite` pays a coin pile with `addCoins` (SpriteLayer.js:469-477, `inventory/Coins.js`), and the line numbers have moved.
- BoardRunner.js (not mine), in the in-hand branch near :1057: "the drop starts a fresh one against a whole enemy". This contradicts BoardCombat's kept `fightHp` (same issue as items 28-29).
- loopConstants.js:94 says the floor is "read by `TileModifiers.floorSpeedUp`". It lives in `workTime.js`.

## C. Code looks wrong, comment right (real-bug candidates)
No behaviour bugs found: in every mismatch above, the code is the current truth and the comment is stale. These are dead-code candidates with evidence:
- `Placement.placeTokenAt` returns `displacedToken: null` (:162). `grep displacedToken src` finds only that line, so nothing reads it. Drop it.
- `BoardState.createTokenInstance`'s `terrain` parameter (:148,156): every caller passes null (see item 3). `grep "\.terrain\b"` finds no read of an instance's terrain.
- `BoardState.layoutVersion` / `bumpLayout`, and `BoardState.placedTokenIds`: test-only exports (items 4 and 8).
- `TileModifiers.rebuildAround`'s number guard (item 16).
- DOUBTFUL: `matchesTokenTarget`'s doc (:223-226) lists three modes. `targetModeMatches` (filterRegistry.js:139-154) also has `all`, and :423 lists "tag, id, or `all`" without `tokenType`. The two lists disagree; the code handles all four, so there is no bug, only incomplete lists. Fix :223: "Four modes: `all`, `tag`, `id`, `tokenType`."

## D. Comment lines that are pure narration or history (rough estimate, by eye)
"Narration" means restating what the next line does, or change history ("as it did when...", "older reader", "ported", "the way it was").
| File | Comment lines (approx, grep of `//`, `*`, `/*`) | Narration or history (estimate) |
|---|---|---|
| Flags.js | ~400 | ~25 (e.g. :1129, :1136, :1220-ish one-liners; the history in :204-206) |
| HeroMotion.js | ~200 | ~15 (one-line getters :264-287, :300, :403) |
| EnemyMotion.js | ~80 | ~5 |
| BoardState.js | ~340 | ~25 (:1 header, "Free Playmat 1.4b", trivial getter docs :499, :524, :609, :615) |
| Placement.js | ~110 | ~5 |
| MatPlacement.js | ~370 | ~15 (:271, :276, :266; the V8 history in :711-713 is a real why, keep it) |
| TileModifiers.js | ~530 | ~30 (the stale tile vocabulary in item 17 is separate; :998 "older reader"; :1155-1158 "Cookout" history) |
| BoardCombat.js | ~280 | ~20 (:32-34 "carry over unchanged", :181 "ported engine", :495-497 "engine is a port") |
| SpriteLayer.js | ~215 | ~10 (:266-267 "as it did when the distance was random", :361 "Find primary stacks") |
These are estimates from reading, not a line-by-line tally.

# S3. Sub-survey: effects, combat, Atlas, World, Settling

# Comment survey G: effects/, combat/, Atlas.js, World.js, Settling.js

Worktree: `.claude/worktrees/cl2` (branch cleanup/1213). Read-only. Every item below was checked against code by grep or read.
Known item not repeated: GuildModifiers.js:14 `<tileIndex>:<tokenTypeId>`.

## A. False or stale comments (verified)

1. **src/systems/effects/constants.js:101** "How far a camp hands out work ... — Camps.reachOf."
   - Evidence: no `reachOf` in `src/systems/board/Camps.js` (grep). Camps.js:21 says a `reach` in a camp block "is not read: every camp works the standard reach". modifierPalette.js:318-324 marks CAMP_REACH `retired: true`, "no code reads this axis". hallStarRule.js:23 and statementText.js:846 both say it does nothing.
   - Fix: `// Retired: every camp works the one standard reach, so nothing reads it. Kept so old stars still read as a sentence and the audits can name it.`

2. **src/systems/effects/constants.js:159** "The scroll and drink specials, each `pending` in the palette until its reader is built."
   - Evidence: `grep "pending" modifierPalette.js` finds only the doc block at :157; no row carries `pending`. Every axis below has a reader: OVERREACH doseSpecials.js:200, TRANSMUTE/REFINE/GOLDEN_TOUCH LootSpecials.js:104-106, TREASURE_FIND chestChance.js:17, WALK_SPEED doseSpecials.js:211, BERSERK/ELEMENTAL_EDGE/VAMPIRIC/PICKPOCKET/BOUNTY CombatFormulas.js:247-313.
   - Fix: `// The scroll and drink specials.` (or delete the line).

3. **src/systems/effects/effectLibrary.js:233** "`TriggerSystem`'s re-entry guard keyed `tile:id`"
   - Evidence: TriggerSystem.js:285 `const key = \`${instance.id}:${statement.id}\`` (also :219). No tile key.
   - Fix: `` `TriggerSystem`'s loop guard keyed `<instanceId>:<statementId>` ``.

4. **src/systems/effects/statements.js:116-117** "`TriggerSystem` takes the lowest-indexed match. An absent filter means the firing tile."
   - Evidence: TriggerSystem.js:429-439: "the nearest matching Token wins, then the earliest placed"; `to.mode === 'all'` (what `makeStatement` stamps) or no filter → `bearerSource(instance)`, the firing Token. No index.
   - Fix: `` `TriggerSystem` picks the nearest match, then the earliest placed; no filter, or `all`, means the firing Token. ``

5. **src/systems/effects/statements.js:64** "`Cannot` (a placement restriction read once by `Placement.js`)"
   - Evidence: `grep CANNOT src/systems/board/Placement.js` gives 0 hits. The readers are `Restrictions.js` (its header: "placement restrictions, the `Cannot` keyword") and MatPlacement.js:164,350.
   - Fix: `` `Cannot` (a placement restriction read by `Restrictions.js`) ``.

6. **src/systems/effects/statements.js:374** "`Charges` imports the constant from here"
   - Evidence: Charges.js imports nothing from statements.js (its imports :3-12). `cycleCharges.js:3` imports `DEFAULT_STATEMENT_CHARGE_DELTA` and uses it at :23.
   - Fix: `` -1. `cycleCharges` imports it from here rather than declaring its own: ... `` (rest of the sentence stands).

7. **src/systems/effects/GuildModifiers.js:40** "`ownerId` must identify the copy (a tile index, an upgrade rank)"
   - Same root as the known :14 item, different line. hallModifiers.js:105 passes `ownerOf(star.id, index)`; no tile index anywhere.
   - Fix: `` `ownerId` must identify the copy (a Hall star's rank, `hall:<star>#<i>`), not the type ``.

8. **src/systems/effects/effectMigration.js:9-12** "must run over two copies ... the game's `data/` and the CMS workspace (`cms/src/stores/useEntityStore.js`)"
   - Evidence: `migrateBearers` (the inline to library move this header describes) is called only by `cms/src/engine/workspaceSeeds.js:33`. The game's loaders call `admitStatements` alone (effectRegistry.js:21, tokenRegistry.js:54,99), and `useEntityStore` reaches it through `workspaceSeeds.js`.
   - Fix (header, one line): `Statement migrations shared by the game's loaders (admitStatements) and the CMS workspace (workspaceSeeds.js): if the two differed, a Sync to Game would unwind them.` Optionally keep the line saying `migrateBearers` is the CMS's one-time library move.

9. **src/systems/combat/CombatAttackProcessor.js:276** "The hero's Thorns and armour striking back"
   - Evidence: `prick` (:94-109) reads only `LiveEffects.thornsOf`, which counts statuses only. ARMOR has no reader (constants.js:18-20, 0 non-test hits).
   - Fix: `// The hero's Thorns striking back, once the hit's own rules have run.`

10. **src/systems/effects/ModifierAggregator.js:312-313** "Categories are compared case-insensitively (modifier targets are often uppercased)."
    - Evidence: only `_isParentOf` lower-cases. The direct match in `_forEachMatching` (:297 `targetCat === category`) is case-sensitive. `data/*.json` has 0 upper-case `category` values (grep), and no `category: 'X…'` literal in src. So "often uppercased" is stale and the sentence overstates the scope.
    - Fix: `` The parent check is case-insensitive; the exact match in `_forEachMatching` is not. ``

11. **Vocabulary residue: "tile" or "square" used for a Token** (§8: no mat grid). The meaning is right and only the word is stale:
    - statements.js:171 "targets a ROLE, not a tile" → "not a Token".
    - statements.js:205 "Targets a tile, not a person" → "Targets a Token, not a person".
    - statements.js:468 "a role rather than a tile filter" → "rather than a Token filter".
    - statements.js:472 "resolve a TILE from the role" → "resolve a TOKEN from the role".
    - statements.js:269 "a transform acts on a Token's square" → "acts on a Token".
    - LiveEffects.js:96 "`self` is the PERSON, not a square" → "not a Token".
    - effectMigration.js:178 "the old flag preferred the enemy on the filtered tiles": this is history. Delete the first clause and keep "Migrated, it means the creature the hero in this moment is fighting."

12. **Rule breaks: ticket, brief or ruling ids and history in comments**
    - constants.js:141 "(owner, 2026-11-25)": delete the parenthesis.
    - World.js:26 "(brief 330)": delete.
    - World.js:33-34 "old saves are abandoned (owner, 2026-10-30)": fix to `A save without a world has state.world null; nothing is generated for it.`
    - World.js:30-31 "A save from before holds every ring, as it was made.": history, delete.
    - Settling.js:44 "free and instant, as before, with neither": delete "as before".

## B. Doubtful (worded loosely; check before editing)

- effectLibrary.js:10 "no registry imports": the file imports `config/registries/modifierPalette.js` (:2). The palette's own imports are pure (constants, skillRegistry, carriedKinds, effectWords, FormulaRegistry and similar), so the intent holds and the wording doesn't. Suggest "no data-loading imports".
- LiveEffects.js:17 "never a stretch of time": a status with `ticks` ends after N effect ticks of 3 s each (:500-506), and the header's own :26-27 says so. Suggest "never a clock time: ... (a status may also end after its `ticks`)".
- LiveEffects.js:14 instance shape `{ effectId, scale, sourceId, forFight | forCycle }` is incomplete: instances also carry forSwing, forAttack, stacks, strength, boost, poison and ticksLeft (:207-215, :288-294). Not false, just partial.

## C. Code looks wrong, comment right (bug candidates)

1. **statements.js:418**: `blankPayload(APPLIES)` returns `target: 'hero'`, the retired flag that `effectMigration.migrateAppliesTarget` (:168-200) exists to strip. The CMS calls `makeStatement` (Statements.jsx:195, statementSlots.js), so every new Applies rule is born in the retired shape and is cleaned only on the next load. It's harmless because the migration is idempotent and runs on every load, but a new statement shouldn't need migrating. Low severity.
2. **CombatAttackProcessor.js:303**: `assignedHeroIds[Math.floor(Math.random() * assignedHeroIds.length)]` draws a random number every enemy swing. `assignedHeroIds` is always `[heroId]` (CombatProcessor.js:32, "every fight is one-on-one", CombatResolutionProcessor.js:26). The draw is deterministic and consistent between live play and catch-up, so this isn't a correctness bug, but it is a wasted draw that comments on draw order (CombatFormulas.js:361-363, CombatAttackProcessor.js:21-22) never mention. Removing it changes the random stream (WORK CHANGED on the bench). Doubtful, low.
3. Not a comment: the engine event payloads still use `cardId: fight.id` (CombatResolutionProcessor.js:72, CombatAttackProcessor.js:100+, CombatTricks.js:74, LootSystem.js:37,41,92). This is card-era naming residue in code (§8), so it's out of scope for a comment pass.

## D. Narration and history estimate (comment lines that would go under the rule; estimates, by eye)

Total comment lines per file (grep count) followed by an estimate of pure what-not-why or history lines:

| File | Comment lines | Narration/history (est.) |
|---|---|---|
| effects/GuildModifiers.js | 57 | ~8 (one-line JSDoc restating the function name) |
| effects/LiveEffects.js | 200 | ~25 (`The same for a hero, by id.` x4, end*Effects one-liners) |
| effects/ModifierAggregator.js | 153 | ~35 (JSDoc on add/remove/clearAll/getFlat alias, `@param` boilerplate, "UMI" jargon :100,:125) |
| effects/constants.js | 128 | ~15 (many one-word trailing comments: `// Bonus XP gain`, `// Chance for failure/debuff`); 1 ruling date |
| effects/effectLibrary.js | 133 | ~15 |
| effects/effectMigration.js | 99 | ~20 (several migration-history notes, the "old flag" clause) |
| effects/enemyKindEffects.js | 30 | ~3 |
| effects/providesModifiers.js | 14 | ~2 |
| effects/statementText.js | 392 | ~90 (many `// "example sentence"` lines that just show output; fine as golden hints but mostly what) |
| effects/statements.js | 261 | ~40 (keyword-table blurbs that duplicate `blurb`, legacy notes :595, :607-608) |
| effects/toolNames.js | 28 | ~5 |
| combat/Ammo.js | 77 | ~10 |
| combat/CombatAttackProcessor.js | 88 | ~10 |
| combat/CombatFormulas.js | 240 | ~45 (`// Combat Formulas` header, short getters' JSDoc) |
| combat/CombatProcessor.js | 15 | ~4 (`// 1. Hero Attacks`, `// 2. Enemy Attacks`) |
| combat/CombatResolutionProcessor.js | 24 | ~3 |
| combat/CombatTricks.js | 64 | ~10 |
| combat/DefeatPenalties.js | 20 | ~3 (`// Defeat penalties` header, step numbering) |
| combat/FightHooks.js | 27 | ~3 |
| combat/LootSystem.js | 44 | ~8 (`// Loot System`, `Rolls one entry's item and quantity`, `@private`) |
| combat/WoundedSystem.js | 33 | ~12 (`// Wounded System`, `Main tick function - called by the engine each tick`, `Recover a hero from wounded state`, `Get all wounded heroes`) |
| atlas/Atlas.js | 165 | ~20 (section banners, `@param` boilerplate) |
| world/World.js | 41 | ~6 (incl. 3 history/ruling lines above) |
| world/Settling.js | 88 | ~10 |

Rough total: ~400 of ~2,450 comment lines (~16%). These are estimates, not counted line by line.

## E. Checked and true (spot list, so nobody re-checks them)

ARCH §3.2 claims match LiveEffects (3000 ms, `STATUS_TICK_INTERVAL_MS` FormulaRegistry.js:190; nothing ends by clock time apart from the status `ticks` count). Weapon speeds 2/3/4 s (FormulaRegistry.js:40). Max HP is 10 plus the best of four combat levels. Crit is 5 %. +1 damage per 20 levels. Matchup ±25 %. Wound base 5 min. Defeat costs 25 % of consumables and a 10 % chance per gear piece. The Infirmary is a Hall star (data/hallStars.json:2340). The LootSystem output order matches its comment. All named helpers exist: resolveDefeat, workerOf, carriedStop, heroBlow/NO_AMMO_DAMAGE_FACTOR, forgetFight/endFight, FightMoments.init, enemyAtRest, applyEnemyCombatModifiers, encodeTerrain, previewSeed, createDefaultGameData to createWorld, walkIn, placePriceGrowth, cms ledger/world.js. Nothing in Atlas.js or Settling.js describes cards, areas, vault, exploration or themes as live. "Coins" there are the live coin item, not the retired currency.
