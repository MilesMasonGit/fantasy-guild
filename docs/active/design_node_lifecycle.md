Status: draft 2026-12-02 (brief 1140 L1, T-890; engineer). Awaiting the director's approval; two owner questions in §9.

# The node lifecycle: design note

*What L2 builds and in what order, read from the code at `5760871b6`. The rulings are the concept's
([concept_node_lifecycle.md](concept_node_lifecycle.md)) and the brief's
([1140](briefs/1140_node_lifecycle.md)); nothing here re-opens them. **Measured** means a script was
run over `data/`; everything else was read from the code, not run.*

## 0. What the code says that the concept and brief do not

1. **The wild Forests are real Tokens, not invisible ones.** `withWildForests` turns the middle tree of
   each clump of one species into that species' Forest and ties the rest of the clump to it
   (`src/systems/atlas/wildForests.js:65-74`). They are then laid as placed map Tokens
   (`src/systems/atlas/Cartography.js:128-139`).
2. **`needsNearby` never measures distance.** Both lists are checked against the Token's own owner,
   through its `tether` (`src/systems/board/Groves.js:22-26`, called from `Growth.js:34-35` and
   `Respawn.js:71-73`).
3. **The Forest tie can be worked out from the spawners.** Measured: the rule "a non-enemy spawner
   whose spawn regrows owns that spawn and what it regrows into" gives exactly the authored
   `grows.needsNearby` of all seven Stumps. The only authored owner it misses is the Apple Tree's
   refill gate.
4. **Today's lives are short.** Measured: 39 Tokens carry `endChance` (37.3 to 75.3 %), so a life
   averages 1.3 to 2.7 cycles, then a 60 s rest (180 s for the Apple Tree). A Respawns block turns
   even an authored count into a chance (`src/config/registries/tokenConstants.js:357-358`): the Scrap
   Heap's 10 is a 10 % roll today.
5. **Only one fruit tree has an Orchard.** The Apple Tree has one (its `respawn.needsNearby`); the
   seven other fruit trees rest in place with no owner. Every fruit tree today refills in place; none
   regrows.
6. **Event nodes end two ways today**: at 0 of their 100 `uses` (no Respawns block, so they leave,
   `src/systems/board/EventTokens.js:19-22`) and after a fixed hour (`src/config/eventTiming.js:13`,
   `src/systems/board/TimedChanges.js:272-281`).
7. **No bench scenario uses a chance end.** The bench's trees and rocks keep plain counts and have no
   Respawns block (`bench/fixtures.mjs:49,59`; `src/tests/fixtures/testTokens.js`). Only FS registers
   spots with a leave chance (`bench/scenarios/fs-fishing.mjs:65,76`). See §6.

## 1. The data

### 1.1 Three kinds, one reader

One new pure reader, `nodeKindOf`, decides the kind: the type-only part in `tokenConstants.js`, and
the instance part (a Token that landed as an event) in a new read-only `src/systems/board/NodeLife.js`.

| Kind | Which Tokens | What it reads |
|---|---|---|
| `lasting` | stations, supports, water: `wearRule.neverWearsReason` (`src/systems/core/wearRule.js:71-81`), unchanged | nothing new |
| `timed` | a spot kind (`spot` block), and any Token that landed as an event (`instance.event`) | its stay |
| `renewing` | a wearing Token with a Respawns block (veins, bushes, trees, fruit trees, the Geode and the rest), and a Field through its crop | charges + refresh |
| `once` | a wearing Token with no Respawns block: an enemy (one use, `wearRule.js:43`), a comet placed by hand, the bench's trees | leaves the mat at 0, as today (`Charges.destroyToken`, `src/systems/board/Charges.js:138-180`) |

### 1.2 The fields and where they live

| What | Field | Where | Notes |
|---|---|---|---|
| Charges of a renewing Token | `uses` (whole, at least 1) | Token type | **No new field.** `uses` is the one charge field (`tokenRegistry.js:194-200`). A top-level `charges` is stripped by every Recalculate (`cms/src/engine/sim/writeBack.js:39,123`). The CMS already labels `uses` "Charges" (`cms/src/components/editors/TokenEditor.jsx:395`). |
| Refresh of a vein, bush or other refill | `respawn.afterMs` | Token type | As today (`tokenConstants.js:311-322`). Growth already shortens it (`Respawn.js:60-64`). |
| Refresh of a tree | its Stump's `grows.afterMs` | the Stump | As today (`TimedChanges.js:71-73`). |
| Refresh of a fruit tree | its Bare Token's `grows.afterMs` | one new Bare Token per fruit tree | The fruit tree becomes `respawn: { mode: 'regrow', into: <its Bare Token> }`, by brief ruling 4 ("trees and fruit trees keep the tree and Stump cycle"). The content agent makes them (§10, C1 to C3). |
| Charges of a Field | `crop.harvests` (whole, at least 1) | crop recipe | Replaces `crop.load` and `crop.endChance` (`tokenConstants.js:502-527`). Its refresh is `crop.growMs`, as today. |
| Stay of a spot kind | `spot.stayMinutes` | Token type | Replaces `spot.leaveChance` and `spot.unworkedMinutes` (`src/config/registries/fishingSpots.js:56-65`). |
| Stay of an event (node or buff) | `durationMinutes` | the event's row (`data/events.json`) | Today buffs only (`src/systems/events/EventClock.js:235`, `src/config/eventTable.js:72-81`, `cms/src/engine/events.js:36`). Event nodes get it too. |
| The Forest or Orchard tie | none | worked out | A **grove** is a non-enemy spawner whose spawn regrows; it owns its spawn types and the chain they regrow into (§5). This replaces both `grows.needsNearby` and `respawn.needsNearby`. |

### 1.3 Instance state and saves

- `usesRemaining`: the charges left, as a count. Today a chance node holds 1 or 0 (`Charges.js:33-37`).
- `clocks.respawnMs`: the refresh, running while the node is at 0. Unchanged (`Respawn.js:40`).
- `clocks.growMs`: the regrowth of a Stump or a Bare tree. Unchanged.
- `field: { cropId, ripe, left, seedOwed }`. `left` replaces `full`, which held an average, and the
  older `load` (`Fields.js:38-46,113-116`).
- `clocks.spotMs`: the time since a spot landed. Today it counts unworked time and is held at zero
  while a hero works the spot (`TimedChanges.js:219-230`).
- `event.lastsMs` on every event Token (today buffs only); `clocks.eventMs` unchanged.
- An event node lands with `usesRemaining: null`. Today it lands with `tokenStartingUses`
  (`EventClock.js:233`).
- `tether` and `board.groveTethers` are unchanged. `Groves.attachUntethered` stays, because the Starter
  Camp lays its Oak Forest and four Oak Trees untethered (`data/starterCamp.json`) and they join the
  Forest on the first tick (`Groves.js:50-72`).

**Saves: no migration and no version bump.** Ruling 8 says old saves are not protected, and none
needs refusing: every old state reads through the defaults a new Token uses anyway. A node holding 1
has one charge left and then refreshes full. A ripe Field with no `left` has its full harvests. A spot
with an old `spotMs` has that much of its stay used. An event node with no `lastsMs` takes the default
stay. If a slice meets a state that cannot read sensibly, bump `GAME_VERSION`
(`src/state/StateSchema.js:17`; precedent `c67e94252`) and update `OldSaveRefused.test.js`,
`AtlasRegions.test.js` and `FreeMatStorage.test.js`.

### 1.4 The bridge until the content packs are Synced

L2 cannot wait on the data, because the CMS is the only author. So L2 reads the new field first and
the old one as a fallback; the last slice, L2.7, removes the fallbacks:

- charges: `uses`, else `max(1, round(100 / endChance))`. Measured on shipped data: 6 nodes get 1
  charge, 28 get 2 and 5 get 3; today's averages run from 1.33 to 2.68 cycles.
- harvests: `crop.harvests`, else `crop.load`. Measured: all 19 crops author a whole `load` today.
- a spot's stay: `stayMinutes`, else `unworkedMinutes`.
- an event node's stay: its row's `durationMinutes`, else 60 (today's hour).
- the Apple Tree's refill gate: `respawn.needsNearby` is still read (it alone differs from the
  worked-out tie, §0.3) until the fruit trees regrow into Bare Tokens.

While a field is bridged, the audit only **warns** about it. It must not raise an error, because
tests on shipped data assert there are no lifecycle errors (for example
`src/tests/ProcessingChain.test.js:351`).

## 2. What retires: every reader and writer (non-test code)

**`endChance`, `CHANCE_LIFE`, `endTermsOf`, `endChanceOf`, `endsNow`, `spendLife`**
- Engine: `tokenConstants.js:324-363`; `tokenRegistry.js:34,205-214`; `Charges.js:6,14,33-37,82-117,185-187,205-209`;
  `endRoll.js` (whole file; its other reader, `Fields.js:13,333`, goes in L2.2); `GroveFelling.js:100`;
  comments at `Respawn.js:20-21`, `CycleSavings.js:61-68` and `BoardRunner.js:606-611`;
  `lifecycleAudit.js:192-232,416-418`.
- UI: `tokenCard.js:11,219,221,564-575,658-666,714,777-781`; `TokenCard.jsx:182-195`; `ui/dev/scienceScene.js:75`.
- CMS and ledger: `TokenEditor.jsx:89-91,428-429,1222-1266`; `cms/src/utils/constants.js:117`;
  `cms/src/engine/ledger/rates.js:11,459,907-924`; `sim/fieldAdapter.js:6,20-26`;
  `numberPack.js:56-85,274,294`; `balanceRules.js:43-46`; `cms/schemas/tokens.schema.json:40`;
  `cms/README.md`.
- Data: 39 Tokens. Tests: `ChanceEnd.test.js` and about 15 others (§7).

**Crop `load` and `crop.endChance`, `CROP_DEFAULTS.load`, `field.full`, `harvestEndChance`, `loadAtRipening`**
- Engine: `tokenConstants.js:479-529`; `Fields.js:13,27-46,104-116,188-211,259-271,314-345,384-410`;
  `EffectBreakdown.js:295-313`; `modifierPalette.js:256-260`; `effects/constants.js:91-93`;
  `StateSchema.js:202` (comment); `lifecycleAudit.js:580-581`; `progression/ledger/engine.js:573-576`.
- UI: `tokenCard.js:463-487`; `RecipeList.jsx:118`.
- CMS and ledger: `RecipeEditor.jsx:528-562`; `LifecycleBlocks.jsx:663-668`; `rates.js:1025-1046,1475`;
  `sim/fieldAdapter.js:188-196`; `sim/chain.js:23`; `cms/schemas/tokenRecipes.schema.json:51`;
  `cms/src/utils/constants.js:120`.
- Data: 19 crop recipes.

**A spot's `leaveChance` and `unworkedMinutes`**, with `afterCatch`, `LEFT.MOVED_ON`, the
`spot_unworked` row and `Laboratories.isStudied`
- Engine: `fishingSpots.js:17-18,56-71`; `FishingSpots.js:47-55,60-67,92-95,326-353`;
  `BoardRunner.js:676`; `TimedChanges.js:30-32,219-230`; `Laboratories.js:221-229` (its only caller is
  `TimedChanges.js:226`); `boardEvents.js:192-195`.
- UI: `quests/guidebookText.js:94` (the writer's).
- CMS and ledger: `FishingSpotBlock.jsx:7,18,99-110`; `rates.js:969-1023`; `cms/schemas/tokens.schema.json` (spot).
- Bench: `bench/scenarios/fs-fishing.mjs:65,76`. Data: 5 spot kinds.

**The comets' count and the event node's hour**
- Data: `uses: 100` on the Copper, Iron and Mythril Comets, the Fallen Maple and the Berry Thicket.
- Engine: `config/eventTiming.js:12-13`; `EventTokens.js:7,24-26,37,87-96`; `TimedChanges.js:272-281`
  (`event_unworked`); `EventClock.js:229-235`; `eventTable.js:16,72-81,131-133`.
- UI: `notifications/routing.js:311-312`; `notifications/bannerKinds.js:157-160`;
  `hud/catchUpSummary.js:93-145`; `i18n/en.json:1035` (`nodeLine`, "if unworked": the writer's).
- CMS: `cms/src/engine/events.js:36`; `EventsPage.jsx:160`.

**`needsNearby` (both blocks), `ownerTypesOf`, `isGroveSpawnerDef`, and the refill gate**
- Engine: `tokenConstants.js:289-322,365-414,632-675`; `Groves.js:5,9-40`; `Growth.js:11-18,34-35,178`;
  `Respawn.js:9,11-16,66-83,164-203`; `TimedChanges.js:117-145,185,239`; `SpawnerSystem.js:5,117-131`;
  `Flags.js:997,1020`; `atlas/Cartography.js:6,77-81`; `boardEvents.js:228,503-506` (`GROW_NEEDS_NEARBY`);
  `lifecycleAudit.js:252,267-275,401-411`; `progression/ledger/engine.js:462`.
- UI: `tokenTimers.js:70-74,145,176-177`; `boardConstants.js:87`; `problemMark.js:43,192`;
  `encyclopedia/EncyclopediaChartView.jsx:195`.
- CMS and ledger: `LifecycleBlocks.jsx:205-240,546-620,777-781`; `cms/src/stores/useEntityStore.js:154,179-188`;
  `rates.js:866-870,927-928,947-949`; `ledger/profiles.js:346-347`; `numberPack.js:72-77,88-93`;
  `cms/schemas/tokens.schema.json:78,97`.
- Data: 7 Stumps and the Apple Tree.

**The wild Forests**: `wildForests.js` (whole file) and `Cartography.js:13,77-85,121-139`, all in L4.
`world.json` names trees, not Forests. Measured: 15 tree ids appear in `lines[].origins` and 3 in
`keys`. L4 should map each tree type to its grove in code and leave the world tables alone (§10, C6).

**The two effects merged** (`REFRESH` takes in `NEVER_RUNS_OUT`): `effects/constants.js:27-29,134-138`;
`CycleSavings.js:52-72`; `BoardRunner.js:606-619`; `EffectBreakdown.js:105-111,171-178`;
`effectBadgeText.js:24,28`; `modifierPalette.js:498,646`; `statementText.js:871,909`;
`tokenCard.js:220-221`; `ui/dev/faithScene.js:59`; `rates.js:76-77`. Data: measured, 4 effects use
`REFRESH` (Forester's Lodge, Deep Workings, Pier, Oak Mastery: Deep Roots) and 2 use `NEVER_RUNS_OUT`
(Nature's Blessing, Motherlode).

## 3. The CMS, Recalculate and the pack check

**The editors**
- **Token editor, Lifecycle** (`TokenEditor.jsx:392-450`):
  - A renewing Token gets the plain Charges input (`uses`, whole, at least 1) in place of
    `EndChanceField`. It has no "never" box: to make a node endless, remove its Respawns block. Beside
    the charges, a read-out of the refresh: "Refreshes after N s" (its `respawn.afterMs`), or
    "Regrows as Oak Stump in N s" (that Token's `grows.afterMs`).
  - A spot kind reads "Never wears out: stays N min".
  - A Token named by an event's node row reads "Lands as an event: stays its event's time". Its
    authored `uses` is flagged as ignored there.
- **The Respawns, Grows and Spawner blocks** (`LifecycleBlocks.jsx:205-240,546-620,130-160`): both
  `needsNearby` lists go. The Grows block shows the worked-out tie: "Regrows only while the Oak Forest
  that planted it stands". The Spawner block says when it is a Forest or Orchard: "plants for free,
  owns what it plants". Drop the `needsNearby` remaps in `useEntityStore.js:179-188`.
- **The Recipe editor's crop** (`RecipeEditor.jsx:528-562`): a "Harvests" input (whole) writes
  `crop.harvests`; "Grows in" stays `crop.growMs`.
- **The fishing spot block** (`FishingSpotBlock.jsx:99-110`): "Stays (minutes)" writes `stayMinutes`.
- **The Events page** (`EventsPage.jsx:160`, `engine/events.js:36`): `durationMinutes` on node rows too.

**Recalculate** writes no lifecycle numbers. It writes cycle times, output quantities, XP and values
(`docs/reference/ARCHITECTURE.md` §6). Two of its reads change: the sim's lifetime `liveCharges` reads
`uses` only (`sim/fieldAdapter.js:24-26`), and a crop's seed per harvest is divided by its harvests
(`fieldAdapter.js:195-196`). **After L2.7** it also strips the retired fields on every run: add
`endChance` to `RETIRED_TOKEN_FIELDS` (`writeBack.js:39`), and strip `respawn.needsNearby`,
`grows.needsNearby`, `spot.leaveChance`, `spot.unworkedMinutes`, `crop.load` and `crop.endChance`.
Not earlier: stripping `endChance` from a node with no `uses` would make it endless.

**The number pack writer** (`numberPack.js:67-85`, the balancer's). `restTerms` becomes `chargeTerms`.
It writes `uses` from the balancer's charges rule for the node's cycle time, and the refresh: on a
refill its `respawn.afterMs`, on a regrow the `grows.afterMs` of its Stump or Bare Token. Its
`needsNearby` branches (`:72-77`, `:88-93`) go. `restRuleEndChance` (`balanceRules.js:44-46`)
becomes `restRuleCharges(cycleMs)`, and `restRuleBusyShare` (read in `ledger/pace.js:10,1956`)
follows the new rule. The numbers are the balancer's (§10, B1).

**What the pack check refuses** comes in two layers:
1. **`validatePack`**, per entry (`cms/src/engine/changePacks.js:193`), each field from the slice that
   bridges it (L2.1 to L2.4, §7): a Token entry whose value carries `endChance`, `respawn.needsNearby`,
   `grows.needsNearby`, `spot.leaveChance` or `spot.unworkedMinutes`, and a recipe entry with
   `crop.load` or `crop.endChance`. This layer reads packs only, so the shipped data's own bridged
   fields block nothing. The content agent's cleanup pack (C4) passes because it deletes them.
2. **The lifecycle audit's errors.** In the pack gate an audit error is a Block finding, and a pack
   that adds one is blocked (`cms/src/engine/ledgerReport.js:79`, `packGate.js:7-12`). New errors:
   - a renewing Token whose `uses` is not a whole number of at least 1 (while the bridge stands, an
     authored `endChance` counts as having charges);
   - `crop.harvests` that is not a whole number of at least 1;
   - a spot kind with no positive stay;
   - an event node row whose `durationMinutes` is not above 0 (extend `eventTable.js:131-133` to
     node rows).

   New warnings, which are Info in the gate:
   - charges on a Token an event lands as a node;
   - a tree type that no Forest or Orchard plants, so its Stump never regrows;
   - a gathering node with charges and no Respawns block (it leaves when spent).

   The existing error for a regrow into a Token that never grows back (`lifecycleAudit.js:396-398`)
   stays.

## 4. The ledger

`lifecycleOf` (`cms/src/engine/ledger/rates.js:914-967`) is called once per rate (`:1472`). Its
result is the `lifecycle` block, `{ kind, cycles, restMs, growMs, steps, members, why }` (`:1523`),
which is read by:
- `ledger/pace.js:1029-1031`: a find that comes once;
- `pace.js:1097-1101`: a regrow's work before its Stump;
- `pace.js:3346`: how much a rest is sped up;
- `ledger/economy.js:124-125`;
- `ledger/balance.js:684`.

**The shape stays the same; `cycles` becomes an exact count instead of an average.** Branch by branch:
- **A renewing Token** (`:919-924`): `cycles = floor(charges / ownCycleCost)`. Charges are `uses` plus
  the Abundance in the setup. The chance arithmetic goes.
  - A **refill** (`:926-935`) has no owner gate any more: `hasNearby(setup, respawn.needsNearby)` goes.
    Its `restMs` is `afterMs` with Growth, as now.
  - A **regrow** (`:937-965`) gates on the worked-out owner types in the setup instead of
    `terms.needsNearby`. A fruit tree reads the same way through its Bare Token.
- **A spot** (`spotLifecycle`, `:987-1023`): `stayMs` comes from `spot.stayMs`, and
  `cycles = floor(stayMs / cycleMs)`, a hero fishing the whole stay. `restMs` is the wait for the next
  spot, as now. The "100 / leaveChance" line and the unlimited branch (`:1018`) go: a spot always
  leaves.
- **A Token an event lands as a node** (new): the same event branch as the spot's (`:1007-1014`),
  with its stay taken from the row. Without it, a comet whose `uses` the content pack clears would
  read as `UNLIMITED`.
- **A Field** (`fieldLifecycle`, `:1031-1046`): `cycles = crop.harvests` plus Abundance, a whole
  count. Everything else as now.
- **The merged Refresh stays unread** (`UNREAD_WORK_AXES`, `:76-80`), as both halves are today (§10, B7).

Other readers:
- `targetMatch` (`:459`) builds the worked instance with its full charges.
- `ledger/profiles.js:346-347` lists what a node needs to come back: the worked-out owner types.
- The game's reach engine, `src/systems/progression/ledger/engine.js:462`, reads a Stump's Forest as
  a "through" step: use the worked-out owners. At `:573-576` it reads seeds per harvest.

`npm run bench:calibrate` checks the engine against the ledger on shipped content, within 15 %
(`bench/README.md:389-401`). Its stamp goes stale when `rates.js` changes. The director re-runs it
after L2 and again after the numbers pack; it is heavy, so never beside a bench.

## 5. The tree, Stump and Forest (or Orchard) cycle

The states of one tree tethered to Forest F:

| State | What happens | Into |
|---|---|---|
| **Tree, n ≥ 1 charges** | A cycle that spends takes one charge (none on a Refresh hit) | Tree, n−1 |
| **Tree, 0 charges** | It rests for one tick (`Respawn.restInstead`, `Respawn.js:114-128`). Then the `regrow` row, due at once (`TimedChanges.js:247-261`), turns it into its Stump where it stands, carrying tether, origin and point (`EffectActions.js:430-435`), with fresh clocks; a cycle in progress is lost. In the player's hand it waits until put down (`TimedChanges.js:391-396`). | Stump |
| **Stump, F stands** (its tether names a grove that owns this family) | `growMs` counts to `grows.afterMs`, shortened by Growth down to the floor | Tree, full: `uses` plus the Abundance read now |
| **Stump, lone** (F gone; or tether null or absent) | The clock stands still and it never regrows ("Won't regrow: no Forest"). It still counts toward F's allowance and the Token cap; Stumps are `clearable`, so demolishing it is the way out. | stays |
| **Forest F** | While its tethered family (trees and Stumps) is under its allowance, it plants a full Tree in reach, free, tethered to itself (`SpawnerSystem.js:218-243,295,388-393`; the tether at `:392`) | Tree, full |

- **A lone tree** (placed by the QA panel after the first tick, or left by a demolished Forest)
  works through its charges like any tree, falls to a lone Stump and stays.
- **A moved tree** keeps its tether. Its Stump regrows wherever it stands while F stands, with no
  reach check (`Groves.js:22-26`).
- **Grove Felling** takes a touching tree of its kind to 0 at once (`spendLife` becomes `spendAll`,
  `GroveFelling.js:91-106`). See owner question 2.
- **Refresh at 100 %** (Motherlode, Nature's Blessing): the tree never spends, so never falls.
- **Marked for demolition**: its clocks stand still (`TimedChanges.js:464-467`).
- **A fruit tree and its Orchard** run the same machine, with its Bare Token as the Stump.
- **A vein or bush**: n charges → 0, then it rests in place (`respawnMs` counts to `afterMs` with
  Growth), then it is full again. It has no owner.
- **A Field**: empty → sown (the seed owed to the first harvest; Free Replant sows free) → growing
  (`fieldMs` counts to `growMs`) → ripe with `left` = harvests plus Abundance → each harvest takes one
  → at 0 it sows again, or stops without a seed (`Fields.js:241-257,325-345`).

**Abundance** is read whenever a node becomes full again: a refill (`Respawn.refill`,
`Respawn.js:143-154`), a regrowth into a renewing Token (`TimedChanges.growInto`, `:105-115`), and
a Field ripening (`Fields.ripen`, `:260-271`). A brand-new Token starts at its type's plain charges.
That keeps one cheap reading point, as the Field has today; it was a routine call. The card's "of N"
reads the full count live, never below the charges left.

**The merged Refresh** rolls once on every cycle that would spend, failed cycles included (otherwise
100 % could not mean "never runs out"). It draws nothing at 0 % or 100 % (`CycleSavings.sureOrRolled`,
`CycleSavings.js:39-42`). Echo is unchanged (`BoardRunner.js:591-595`). Free Replant fires when a
Field's `left` reaches 0 (`Fields.js:353-357`).

## 6. The engine bench

What I expect, reasoned from the code (not run):

- **S1 to S8, C240 and C256: `same`.** Their spawned trees and rocks (`bench_tree`, `bench_rock`) keep
  plain counts (40) with no Respawns block, and their producers come from `testTokens.js`, which also
  keeps counts. None of them carries a Refresh, Can't Run Out or Abundance rule, and the shipped perks
  are stripped (`bench/README.md:253-258`). The count path of `Charges.applyDelta` (`Charges.js:209`)
  draws nothing and does not change. **A WORK CHANGED in any of these is a bug**, not the expected
  change: the brief's "every gathering scenario" does not hold for the bench's own fixtures.
- **FS: `WORK CHANGED` at L2.4**, and only there. Its two spot kinds are rewritten to stay 3 and 5
  minutes (their old unworked times). Spots no longer leave after a catch: one random draw per catch
  goes (`FishingSpots.afterCatch`, called at `BoardRunner.js:676`). Expect `randomDraws`,
  `tokensHash`, `bankHash`, `heroHash`, `spriteHash` and the totals (Tokens, items, XP) to move.

**Evidence that justifies accepting FS** with `--accept-work-change=T-890`:
1. its repeats agree;
2. the rewritten `BenchFishing.test.js` shows spots still arrive, are fished, leave when their stay
   runs out (none because of a catch), and arrive again;
3. a unit test shows a spot fished to the end of its stay draws nothing for leaving;
4. every other scenario reads `same`;
5. the S8 catch-up gates still pass.

The fingerprint's `tokensHash` includes `usesRemaining` (`bench/lib/fingerprint.mjs`, `tokenLines`).
Count Tokens are unchanged, so it is not a source of change. The calibration stamp (§4) is separate
from the gate.

## 7. The build order for L2

Each slice leaves the suite green, rewrites (never weakens) the tests of the rule it changes, and
passes cycles, depcruise, lint and build. The slices run in order: they share `tokenConstants.js`,
`TimedChanges.js` and `rates.js`.

| Slice | What | Files | Tests rewritten | Bench |
|---|---|---|---|---|
| **L2.1** Charges, not chance | Renewing Tokens spend a count. `chargesOf(def)` bridges `endChance` (§1.4). `spendAll` replaces `spendLife`. The card falls back to its existing count line (`tokenCard.js:714-719`). `NodeLife.chargesOf`. `validatePack` refuses `endChance`. | `tokenConstants.js`, `tokenRegistry.js`, `Charges.js`, `GroveFelling.js`, `Respawn.js` (header), new `NodeLife.js`, `lifecycleAudit.js`, `tokenCard.js`, `TokenCard.jsx`, `ui/dev/scienceScene.js`; CMS `TokenEditor.jsx`, `rates.js`, `sim/fieldAdapter.js`, `numberPack.js`, `balanceRules.js`, `changePacks.js`, `tokens.schema.json`, `cms/src/utils/constants.js` | `ChanceEnd` (becomes a charges test), `CMSStaysPutAndWear`, `CMSNumberPack*`, `FaithBlessingsGathering`, `CampsCatchUp`, `Demolition`, `CardLayoutsPerSkill`, `Respawn`, `MiningChain`, `LedgerRates`, `TokenCard`, `GroveFeller` | same |
| **L2.2** Fields | Harvests are charges: `{ left }`; the last harvest sows again. `endRoll.js` deleted. `crop.harvests` bridges `load`. | `tokenConstants.js`, `Fields.js`, `EffectBreakdown.js`, `progression/ledger/engine.js`, `tokenCard.js`, `RecipeList.jsx`; CMS `RecipeEditor.jsx`, `LifecycleBlocks.jsx`, `rates.js`, `sim/fieldAdapter.js`, `tokenRecipes.schema.json`, `changePacks.js`, `lifecycleAudit.js` | `FarmingFields`, `FarmingHarvest`, `FarmingCatchUp`, `FarmingChain`, `EconSimCrop`, `CMSFieldBlock`, `Evergreen`, `RecipeList`, `EffectBreakdown` | same |
| **L2.3** The Forest tie, worked out | A grove index from the spawners. `ownerTypesOf`, `isGroveSpawnerDef` and `growsTermsOf` stop reading `grows.needsNearby`; the Apple Tree's refill gate stays on the bridge. | `tokenConstants.js`, `Groves.js`, `Growth.js`, `Respawn.js`, `TimedChanges.js`, `SpawnerSystem.js`, `atlas/Cartography.js`, `progression/ledger/engine.js`, `tokenTimers.js`, `boardConstants.js`, `problemMark.js`, `EncyclopediaChartView.jsx`, `lifecycleAudit.js`; CMS `LifecycleBlocks.jsx`, `useEntityStore.js`, `rates.js`, `profiles.js`, `numberPack.js`, `changePacks.js`, `tokens.schema.json` | `ForestsOwnTrees`, `ForestryRegrowth`, `ForestryWaiting`, `ForestryCatchUp`, `SaplingEdge`, `SpawnerWithinReach`, `LedgerForestSites`, `EncyclopediaChart`, `CMSForestry`, `CMSRespawnBlock`, `HeroBarAlerts`, `TetherCensus` | same (measured: worked-out tie = authored, §0.3) |
| **L2.4** Timed nodes stay | One `spot_time_up` row counts from landing; `afterCatch` and the Laboratory hold go. Every event leaves on `event_time_up`; event nodes land without charges. `NodeLife.leaveOf`. | `fishingSpots.js`, `FishingSpots.js`, `BoardRunner.js`, `TimedChanges.js`, `Laboratories.js`, `EventTokens.js`, `eventTiming.js`, `eventTable.js`, `EventClock.js`, `NodeLife.js`, `routing.js`, `tokenTimers.js`, `catchUpSummary.js`; CMS `FishingSpotBlock.jsx`, `engine/events.js`, `EventsPage.jsx`, `rates.js`, `tokens.schema.json`, events schema, `changePacks.js`; bench `fs-fishing.mjs` | `FishingSpots`, `CMSFishingSpots`, `LedgerSpotArrivals`, `Events`, `EventsShown`, `EventGoodbye`, `ScienceLaboratory`, `ScienceLaboratoryUi`, `BenchFishing` | **FS changes** |
| **L2.5** The effects | `NEVER_RUNS_OUT` is folded into `REFRESH` by a load-time statement migration, called where `migrateAppliesTarget` is (`effects/effectMigration.js:187`; `tokenRegistry.js:54,99`; the effect registry; the CMS migration). One roll a spending cycle. Abundance (`CROP_LOAD`, its id kept) reaches every renewing node at refresh. | `effectMigration.js`, the effect and Token registries, `effects/constants.js`, `modifierPalette.js`, `statementText.js`, `CycleSavings.js`, `BoardRunner.js`, `Respawn.js`, `TimedChanges.js`, `Fields.js`, `EffectBreakdown.js`, `effectBadgeText.js`, `ui/dev/faithScene.js`; CMS `rates.js`, `hall.js`, `balance.js`, `profiles.js`, `boostPack.js` | `Refresh`, `Motherlode`, `FaithBlessings`, `FaithBlessingsGathering`, `EffectBreakdown`, `EffectWords`, `Statements`, `NarrowedEffects`, `GatheringPerksCatchUp`, `GatheringPerksCms`, `CarriedRuleText`, `fixtures/renderGolden.json` | same |
| **L2.6** The strip's sources | The contract in §8: `progress` on each timer line, `intervalMs` on the spawner status. | `tokenTimers.js`, `SpawnerSystem.js`, `NodeLife.js` | `TokenTimers` | same |
| **L2.7** After the packs | Once T-891 and T-892 are Synced on `main`: remove the bridge (§1.4) and the refill gate; old fields become audit errors; Recalculate strips them; the schemas drop them; `cms/README.md` is updated. | the bridged readers above, `writeBack.js`, `lifecycleAudit.js`, the schemas | the shipped-data tests that read the bridged numbers | same |

**After L2.6**, L3 and L4 can run in parallel: their files do not meet.
- L3 touches the card and the mat: `tokenCard.js`, `TokenCard.jsx`, `tokenTimers.js`, `ringRow.js`,
  `MatToken.jsx`, `effectBadgeText.js`, and the GDD.
- L4 touches `atlas/Cartography.js`, `wildForests.js` (deleted), the layout and its tests
  (`WorldSettle`, `AtlasLayout`, `AtlasMapPreview`).

Brief 1150's F4 touches L3's three card files, so run F4 before L3, never beside it. L2.7 is
mechanical: L3's builder can take it once the owner has Synced. L4 can lay fruit-tree Orchards only
once the content pack gives every fruit tree one (C3); before that, a fruit tree with no grove is
laid as a tree, as today.

## 8. The status strip (brief 1150 F4)

The strip reads one list, `timerLines(instance, src)` (`src/ui/components/board/tokenTimers.js:217-239`),
one strip per line. Charges are not a strip.

```js
// a status line: one strip
{ kind,                      // TIMER_KIND: LEAVE, SPAWN, GROW, REGROW (new: a Stump or Bare tree coming back),
                             //   RIPEN, FIELD, REFRESH (renamed from RESPAWN: a depleted node), PRODUCE, LIT, DEMOLITION
  icon, label, text, tip, tone, alert,              // as today (tokenTimers.js:18-23)
  state: 'running' | 'paused' | 'stopped' | 'waiting',  // paused: its Forest or Orchard is gone (never back); stopped: short of an item
  progress: { inMs, totalMs } | null                // the bar fills 1 - inMs / totalMs; null when nothing counts down
}
```

- **Sources**, all already counting in the engine:
  - `Respawn.nextRespawn` `{ inMs, totalMs }` (`Respawn.js:191-203`);
  - `TimedChanges.nextGrowth` `{ inMs, totalMs, paused, stopped }` (`TimedChanges.js:83-97`), whose
    `needsNearby` becomes `owners`;
  - `Fields.nextRipening` `{ inMs, totalMs }` (`Fields.js:376-382`);
  - `NodeLife.leaveOf(instance)` `{ inMs, totalMs }` (new in L2.4: the stay of a spot or event,
    replacing `EventTokens.leavesInMs`);
  - `SpawnerSystem.spawnerStatus` `nextInMs`, plus a new `intervalMs`.
  
  Nothing shows when a node is simply ready: no line.
- **Charges**: `src.charges(instance)` is `NodeLife.chargesOf`, returning `{ left, full } | null`.
  - For a renewing Token: `left` is `usesRemaining`, `full` is its charges with the Abundance in
    reach, never below `left`.
  - For a ripe Field: its harvests.
  - Null for every other kind.

  The card's Charges cell in the 2×2 grid (brief 1150 F3) reads it. A depleted node shows its REFRESH
  or REGROW strip instead.

F4 can be built now on today's lines, with `progress` filled from the sources above. L2 changes which
lines exist (REGROW and REFRESH, spots' LEAVE), never their shape.

## 9. Questions for the owner

**1. A fishing spot a Laboratory is studying.** Today a studied spot never drifts off
(`Laboratories.js:221-229`). With a stay, does it still leave when its time is up?
- **(a) Yes, it leaves at its time like every spot (recommended).** One rule for every timed node
  ("however much it was worked"). The Laboratory waits and studies the next spot of that kind that
  lands.
- (b) No, a studied spot stays while studied. Science keeps its study going, but it is the only timed
  node with an exception, and a Laboratory could hold a rare spot forever.

**2. Grove Felling with charges.** Today a falling tree may fell the touching trees of its kind, and
each pays one cycle (`GroveFelling.js:91-106`). A tree held about 2.5 cycles; at about 10 charges, a
full neighbour felled for one cycle's pay loses about 9 cycles of wood.
- **(a) A felled neighbour pays every charge it had left, at once (recommended).** The perk stays a
  clear gain ("fell a whole grove in one swing"). The trade-off is a big burst of wood, which the
  balancer sizes.
- (b) Keep one cycle's pay. The words stay as they are, but the perk now costs wood.
- (c) Rework the perk later. Park it as a ticket for the planning agent and keep (b) until then.

## 10. Questions for the balancer (T-892) and the content agent (T-891)

**Balancer**
- **B1. The charges rule** replaces the rest rule (`REST_RULE = { workMs: 15000, restMs: 60000 }`,
  `balanceRules.js:41`). The owner's feel is "about 10 charges, a refresh of a few minutes, about a
  minute's work". Proposal: charges = `round(60 s / cycle time)` (10 at 6 s) and a refresh of 180 s,
  for veins, bushes and the Stump's or Bare Token's regrowth. A lone hero is then busy 25 % of the
  time, and a camp keeps one busy on 4 nodes.
- **B2. Crop harvests**: copy today's `load` as `harvests`. Today's average becomes the exact count,
  so a Field's ledger rate does not move.
- **B3. Spot stays** (`stayMinutes`) for the 5 spot kinds. Today a Fishing Spot gives about 33
  catches (3 %), about 3 minutes of fishing, and leaves after 20 minutes unworked.
- **B4. Event node stays.** **This matters:** with no count, a comet is endless for its whole stay.
  Today it is at most 100 cycles (about 5 minutes for the Copper Comet, 600 ore). Kept at an hour,
  one hero could take about 1,200 cycles. Recommended: size the stays to today's 100 cycles (about 5
  to 10 minutes).
- **B5. Abundance**: the Composter Load and Manor Farm values become whole harvests. Does any building
  give Abundance to veins or trees? None does today.
- **B6. The merged Refresh**: the 4 `REFRESH` and 2 `NEVER_RUNS_OUT` values stay. Note that failed
  cycles now roll too, and that two sources add up.
- **B7. Should the ledger read Refresh** (`cycles = charges / (1 − r)`) from buildings, Hall stars and
  mastery? It does not today; shrines would stay unread, because their lit time is unknown.
- **B8.** The bridge's interim counts (1 to 3, §1.4) hold only until your pack is Synced. Re-run the
  calibration after it.

**Content agent**
- **C1. Which fruit Tokens are trees** (an Orchard and a Bare Token each) and which are bushes
  (refresh in place)? Recommended: those resting as `t_tree_oak` are trees (Apple, Cherry, Lemon,
  Lime, Orange, Peach, Banana, Coconut); the Grapevine and Watermelon Patch rest as `t_garden` and are
  bushes.
- **C2. One Bare Token per fruit tree**: `grows: { into: <tree>, afterMs }`, its sprite today's
  resting sprite, `clearable`, `staysPut`. The writer names them.
- **C3. One Orchard per fruit tree** (seven new): allowance, interval and its Farmland build recipe.
  The Apple Orchard is the pattern.
- **C4. The cleanup pack**: delete `endChance` (39 Tokens), `needsNearby` (7 Stumps and the Apple
  Tree), `crop.load` (19 recipes), and `leaveChance` and `unworkedMinutes` (5 spots); clear `uses` on
  the 5 event node Tokens. It lands with or after T-892, never before.
- **C5. The orphans** `token_ripe_wheat` (3 uses) and `token_wheat_sprout`: L3 reports them; you
  decide.
- **C6. `world.json` stays as it is.** L4 maps each tree type to its grove in code; the place tables
  keep naming the resource.
- **C7. Gathering nodes with charges but no Respawns block** leave the mat when spent, for example the
  Adamantine Ore Vein (1,000 uses). This is unfinished content and the new audit warning lists it.
