Status: draft 2026-12-03 (brief 1130 S2 and S3, T-885 and T-886; engineer). Awaiting the director's approval; three owner questions in §8.

# Scroll and drink specials: the design note

*What S2 (work specials) and S3 (combat specials) build and in what order, read from the code at
`4acc1bf1c` (eye1204-02: the Scroll slot, Thorns, combat buildings, coins). The rulings are the
concept's ([concept_scrolls_and_specials.md](concept_scrolls_and_specials.md)) and the brief's
([1130](briefs/1130_scrolls_and_specials.md)); nothing here re-opens them. **Measured** means a script
was run over `data/` (§10); everything else was read from the code, not run.*

## 0. In short

1. **A dose's effect lives only inside a cycle or a fight.** A drink or scroll fires its rules as a
   work cycle starts and puts its effect on the hero "for the cycle"; it ends as that cycle completes
   (`src/systems/board/LoadoutMoments.js:113-131, 144-146, 201-203`). Everything read at a cycle's
   end or in a fight sees it. **Overreach and Swift Feet are read between cycles** (the level gate,
   walking), when no dose effect is on the hero. They need one new reader, "what the hero's standing
   dose gives" (§1.2), the only real design problem in S2.
2. **Transmute and Refine: a CMS link per item**, `nextTier` (an item) and `refinedBy` (a recipe),
   proposed by the CMS from the data and confirmed by the content agent. Measured, neither can be
   derived safely: "same skill, same tags, next level up" gives one candidate for 52 of 72 raw items
   but some are wrong (Clay → Bones); "the recipe that consumes it" gives one for only 22 of 72, and
   the best derived rule (56 of 72) picks dishes and potions for 25 of them (§3).
3. **Golden Touch, Transmute and Refine act at one place**, the line landing of a work cycle
   (`OutputRules.landItemLine`, called by `BoardRunner.landOutputs`), through an optional argument
   so Grove Felling and kills keep their path.
4. **The combat specials ride the hero's aggregator** like every combat trick: the elixir's effect
   is registered there for the fight (`src/systems/effects/providesModifiers.js:18-33`). Berserk and
   Elemental Edge are read in the blow (`CombatFormulas`), Vampiric and Pickpocket after a landed hit
   (`CombatAttackProcessor.strike`), Bounty Hunter at the kill's coin pile (`CoinDrops`). Status
   wards need no code: Status Immunity already blocks a status as it lands
   (`src/systems/effects/LiveEffects.js:266`).
5. **The engine bench: same work everywhere.** No bench hero carries a drink or a scroll
   (`bench/fixtures.mjs:165-177`, `src/systems/hero/HeroGenerator.js:57`; FS carries a rod, Bait and a
   lure, `bench/scenarios/fs-fishing.mjs:137-139`), and every special draws and writes nothing when it
   is absent (§6). The brief's "the bench carries drinks" does not match the code.
6. **Build order**: one groundwork slice holds the five shared files (after the node lifecycle's
   L2.5 releases them, and before anything else here); then an S2 track and an S3 track in parallel,
   two builders, no shared file between them except each track's one-line "go live" edit at its end
   (§7). S2's loot slice waits for S4 (S4's chest roll sits in the same cycle landing,
   `BoardRunner.js`).
7. **The Treasure Chest** needs the `TREASURE_FIND` row (a chance, by skill, hero-held) and one line;
   S4's `chestChanceOf(hero, skill)` must also take the Token (`at`), or a scroll's effect is not
   counted (§2.6).

## 1. What the specials ride on today

### 1.1 Doses and their effects

- A scroll is read, a drink drunk, at a work cycle's start; each lasts `SCROLL_CYCLES` and
  `DRINK_CYCLES`, 25 cycles of its skill (`src/config/loopConstants.js:75,88`;
  `src/systems/hero/ConsumptionSystem.js:422-459`). A combat scroll or an elixir starts as a fight
  starts and lasts 10 fights (`loopConstants.js:68,89`; `ConsumptionSystem.js:268-306`). The count
  left is `hero.drinkCycles[item]` or `hero.elixirFights[item]`, saved.
- On each cycle (or fight) of the dose its rules fire uncharged (`LoadoutMoments.js:113-131`). The
  content's pattern is "On Work Start: applies X to the hero for the cycle" (measured, `data/effects.json`
  `effect_water_drink`) or "On Combat Engaged: applies X for the fight" (`effect_elixir_of_valor`).
  X is a library effect whose Provides carry the numbers.
- A work number is read live through `TileModifiers.resolveAxis` or `resolveHeroAxis`, which add the
  hero's loadout, their tool and their live effects bound to that Token
  (`src/systems/board/TileModifiers.js:959-977, 1132-1153`; the binding, `LiveEffects.js:546-556`). A
  combat number (`heroOnly` row) is registered on the hero's aggregator from gear (`equip:loadout`) and
  live effects (`live:effects`) (`providesModifiers.js:24`, `LiveEffects.js:599-602`).
- The effect for the cycle ends on `CYCLE_COMPLETE`, after every reader of that cycle
  (`LoadoutMoments.js:191-203`, `BoardRunner.js:646`). The fight's ends in `resolveVictory`, after
  `COMBAT_VICTORY` and the kill's loot (`src/systems/combat/CombatResolutionProcessor.js:71-74`,
  `src/systems/board/BoardCombat.js:557-562`). An elixir starts at the fight's first tick, before any
  swing (`BoardCombat.js:495-516`; a first swing needs at least 2 s, `CombatProcessor.js:54-61`).
- XP and Rare Loot on a scroll already work: XP is read at the cycle's Token with the hero
  (`BoardRunner.js:414-423`), Lucky by `RareTables` likewise. Nothing new for them here.

### 1.2 The gap, and the standing-dose reader

The level gate runs before a cycle starts and again on every tick a hero works
(`src/systems/board/WorkCheck.js:73-94`, called at `BoardRunner.js:1109` and by `Flags`), and walking
happens between cycles (`src/systems/board/HeroMotion.js:382-394`). At those moments no dose effect is
on the hero. A new pure reader, **`src/systems/hero/doseSpecials.js`**, answers what a hero's work
doses give on one axis:

- **Which items**: each equipped work-dose item (`ConsumptionSystem.workDoseKindOf`: drink, work
  potion, scroll) whose On Work Start rules fire for the skill (`consumableRule.workSkillMatches`).
  Its value is the Provides of that axis in the effects its rules apply, scaled by the reference and,
  for a drink, by Strong Drink while that exists (`ConsumptionSystem.js:242-245`; T-870 removes it).
- **When it stands**: its dose has cycles left (`drinkCycles[item] > 0`); or the Bank holds one, so
  the next cycle start reads one; or its applied effect is on the hero for the cycle at `at` (the
  dose's last cycle, under way: the count already reads 0, `ConsumptionSystem.js:452-455`). Without
  the third clause a hero would be stopped mid-cycle in a dose's last cycle with an empty Bank.
- **Total** = this standing value + the same axis from worn gear, perks and the guild with live
  effects left out (a `resolveHeroAxis` variant), so the dose is counted once.
- Kept per item definition, as `HeroEffects.workToolStatements` keeps tools
  (`src/systems/hero/HeroEffects.js:91-121`): walking asks it on every tick for every walking hero.
  `HeroEffects.itemStatements` (`:348-360`) is not kept and allocates. Watch `npm run cycles`: the
  module imports `ConsumptionSystem`, which imports the board.

## 2. The specials

| Special | Carried on (concept) | Dose | Reused | New | Read at |
|---|---|---|---|---|---|
| Overreach | work scroll | 25 cycles | the level gate | `OVERREACH`, `doseSpecials` | `WorkCheck.skillFailure`, `Fishing.js:133` |
| Swift Feet | work drink | 25 cycles | walking | `WALK_SPEED` | `HeroMotion.step` (`:393`) |
| Transmute | work scroll | 25 cycles | line landing, proc roll | `TRANSMUTE`, item `nextTier` | `OutputRules.landItemLine` |
| Refine | work scroll | 25 cycles | line landing, `getRecipe` | `REFINE`, item `refinedBy` | same |
| Golden Touch | work scroll | 25 cycles | coin piles, `coinWorth` | `GOLDEN_TOUCH` | same, one pile a cycle |
| Treasure Find | work scroll | 25 cycles | S4's roll | `TREASURE_FIND` | `chestChanceOf` (S4) |
| Berserk | elixir | 10 fights | the blow | `BERSERK` | `heroBlow`, `enemyBlow` |
| Elemental Edge | elixir | 10 fights | damage types | `ELEMENTAL_EDGE` | `heroHitParts` |
| Vampiric | elixir | 10 fights | `COMBAT_TRICK` | `VAMPIRIC` | `strike`, after the damage |
| Pickpocket | elixir | 10 fights | enemy loot lines | `PICKPOCKET` | `strike`, after On Hit |
| Bounty Hunter | combat scroll | 10 fights | kill coin pile | `BOUNTY` | `CoinDrops.dropKillCoins` |
| Status wards | elixir | 10 fights | Status Immunity | nothing | `LiveEffects.js:266` |

A combat special must sit on an elixir (a Consumable with a fight-start rule): a Drink-category item
has no fight dose (`src/systems/core/consumableRule.js:157-169`; the Drink category is Sustenance,
`src/config/registries/equipmentCategories.js:63-86`). The type word still reads Drink (TERMS). A
special works the same from a drink or a scroll; only the dose differs, and the drink stars (Long-lasting
Brews, Strong Drink) move a drink's or elixir's dose, never a scroll's (`consumableRule.js:83-92`).

### 2.1 Overreach

- **The gate.** Nodes, recipes, builds and a Laboratory's study all fold their level into
  `config.skillRequired` (`src/systems/board/StationRecipe.js:247-264`), and one function compares it
  with the hero's level: `WorkCheck.skillFailure` → `SkillSystem.requirementFailure`
  (`WorkCheck.js:89-94`, `src/systems/hero/SkillSystem.js:188-197`). Fish have a second gate, the
  hero's level read raw in `Fishing.js:133` (each fish asks its own level, `:146-151`). Overreach
  enters both through one call, `doseSpecials.overreachOf(heroId, skill, at)`: a hero passes when
  level + Overreach ≥ the level asked. `skillFailure` gains the Token (`heroReason` has it,
  `WorkCheck.js:73`); the drag hints pass none (`src/ui/components/board/dragHints.js:51-52`) and still
  read the first two clauses.
- **Read only when the plain level fails**, so a hero who qualifies never reads it. Not touched: the
  tool gate (`needsTool` tiers stay), a gear piece's level, the Hideout's caught chance by Crime level
  (`src/systems/board/Hideouts.js:137-140`: a curve, not a gate). Enemies ask no level
  (`WorkCheck.js:74`: no skill on an enemy), so Overreach on a combat style reaches nothing (warned).
- **Fish too** (routine call): at a water the fish's level is the real gate; without it a Fishing
  scroll would do almost nothing.
- **Stacks**: levels in one flat bucket, from the scroll's dose, worn gear, perks and Hall stars
  (`heroOrGuild`: no building gives it). No ceiling.

### 2.2 Swift Feet

- **Walking speed's one reader** is `HeroMotion.step` (`HeroMotion.js:393`): `walkSpeed()` (the Mat
  Tuner's 120 u/s, `src/config/matTuning.js:57-63`) times the limp or stroll factor. Swift Feet
  multiplies the plain walk only, by (1 + n/100) from `doseSpecials.walkFactorOf(heroId)`; a defeated
  hero's limp and an idle stroll keep their factors. The multiply is skipped at a factor of 1.
- **No skill**: walking is to whatever task. The row has no category; a Swift Feet drink should name
  no skill ("Used in tasks"). It holds while the drink stands (§1.2), so a hero walks fast to the
  first task, and a dose is counted only by cycles, never by walking.
- **For brief 1080 (pixel-perfect movement)**: (a) speed is now per hero and changes between ticks,
  when a dose starts or ends or the Bank runs dry; (b) at 3× a hero steps 36 u a tick, about 29 screen
  pixels at a fit of 0.8, so the glide's `steps()` count (`src/ui/components/board/walkerGlide.js:14-18`)
  triples and outruns the frame rate: X1's crisp cases should include a fast walker, and X3's rounding
  must not assume a fixed distance a tick; (c) the engine's position stays exact (1080 ruling 2), and
  that is all Swift Feet changes.

### 2.3 Transmute, Refine and Golden Touch: the line landing

All three are scroll specials on a gathering or making skill, read at the cycle's Token with the
hero (`resolveHeroAxis(at, …, skill, heroId)`), where the scroll's effect for the cycle is on. A new
`src/systems/board/LootSpecials.js` resolves them once per landing in `BoardRunner.landOutputs`
(`BoardRunner.js:312-388`, run once per cycle and once per Echo) and hands them to
`OutputRules.landItemLine` (`src/systems/board/OutputRules.js:101-109`) as an optional argument. Grove
Felling's felled trees (`GroveFelling.js:80,83`) and a kill's loot (`LootSystem.js:44-75`, its own
path) pass none: work specials never touch kill loot (Bounty Hunter is the fighter's coin special).

Per line, in this order:
1. **Transmute** swaps the line's item for its `nextTier` before the quantity is rolled, so Yield and
   Double Item read the new item. One roll a cycle ("a cycle's loot", like Double Loot,
   `OutputRules.js:29-36`), after `rollMultipliers` and before the lines' own chance rolls, drawn only
   when the hero has a chance and one of the cycle's lines has a link. On a hit every linked line
   turns; the rare find too, if linked.
2. **Refine** converts the landed quantity of an item with a `refinedBy` recipe, after Double Item: q
   raw make q × (the recipe's first output, average) ÷ (the item's input quantity), made whole by
   chance (`src/utils/RNG.js:29`; one draw only with a fraction). Copper Ore 2 : 1 Copper Ingot, so 2
   ore land as 1 ingot and 1 ore as an ingot half the time. The recipe is read with
   `getRecipe` (`src/config/registries/recipePoolRegistry.js:93`). Its other inputs (Coal) are not
   taken and its skill gets no XP: Q1. Applied once: a refined item is never refined again.
3. **Golden Touch** sells what landed: coins = q × coin worth × (1 + n/100), summed over the cycle's
   converted lines and landed as one coin pile after them (one landing draw); an item with no coin
   worth lands as itself. Which lines: Q2.

What changes beside: `landItemLine` returns the item that landed, so `made.produced` (On Neighbour
Produces) and a theft's word name it (`BoardRunner.js:332-338`); coins join `produced` as
`item_coins`, as a theft's do. XP is the cycle's own, unchanged.

**Stacks**: Transmute's chances add, clamped to 100 by its proc shape; Refine is a switch; Golden
Touch's points add. All `heroOrGuild` (dose, gear, perks; stars for Transmute and Refine; never a
building); Golden Touch also `neverOnGuild` ("no Guild Hall star touches coins", the Coin Find ruling,
`src/config/registries/modifierPalette.js:476-477`).

### 2.4 Berserk and Elemental Edge (the blow)

- **Berserk** is a switch (the concept fixes it: double): a factor `BERSERK_FACTOR` = 2 in
  `src/config/FormulaRegistry.js`. Read off the hero's aggregator, no style. Dealt: in `heroBlow`'s
  multiplier (`src/systems/combat/CombatFormulas.js:450-456`), apart from the Damage % bucket, so
  Well Fed's +10 % makes 2.2× rather than 2.1×. Taken: in `enemyBlow`'s multiplier when its target
  carries it (`:470-476`). In `landedBlow` (`:430-448`) the multiplier comes before the crit and the
  type factor, so a Berserk crit is 4×, and resistances cut the doubled hit. Last Stand reads the
  doubled blow (`CombatAttackProcessor.js:251`). Thorns, statuses and rule damage: Q3. Shown: the
  fight window's hit (`src/ui/components/combat/fightView.js:318-324` multiplies the same factor in)
  and a line in the hero's resist lines.
- **Elemental Edge** is a switch per damage type (`categories: 'damageType'`). `heroHitParts`
  (`CombatFormulas.js:415-418`) turns every part of the hit, the arrow's too (the concept: "the hero's
  hits deal a chosen type"), into the Edge's type, so Type Damage % for that type, the enemy's
  resistance or weakness to it and Sunder apply (`:329-367`), and the event's `types` and `verdict`
  already show it (`CombatAttackProcessor.js:138-142`). Two Edges: the highest value, then the order of
  `DAMAGE_TYPES` (`src/config/registries/damageTypes.js:24-34`). Gated by `aggregator.hasType`, so a
  hero without it queries nothing. The fight window reads `heroHitParts` (`fightView.js:323`) and shows
  it unchanged.
- **Stacks**: switches, on is on. Gear, perks, the elixir and a building lending to heroes in reach
  (`fightSides: hero`, `FightReach`) all count. Neither takes a star (`fromGuild` off: a star
  carrying one reaches nobody, as for any `heroOnly` row without it, `modifierPalette.js:170-174`).

### 2.5 Vampiric, Pickpocket, Bounty Hunter, wards

The order of a hero's strike after this (new in bold; `CombatAttackProcessor.js:115-155`): miss and
crit roll → blow (Berserk, Edge, boosts, resistance, crit) → fraction sub-roll → enemy HP down → hit
event → **Vampiric heal** → if both stand: On Hit rules → **Pickpocket roll** → the enemy's Thorns
(`prick`, `:92-105`) → its When Struck. Twin Strike repeats the whole strike. An enemy's swing changes
only by Berserk taken.

- **Vampiric**: heals n % of the health the hit took off (after crit and resistance, never the
  overkill), on every landed hit including the defeating one, before the enemy's Thorns can prick. A
  fraction is carried on the fight's tallies (`FightHooks.talliesOf`, not saved) and paid as whole HP,
  so it draws nothing; a load mid-fight loses under 1 HP. Not from Thorns the hero deals, statuses or
  rules. Said as a combat trick (`COMBAT_TRICK`, `trick: 'vampiric'`, `amount`,
  `src/systems/combat/CombatTricks.js:25-31, 63-67`); the fight window gives it a heal line and a heal
  float as Heal on Defeat's (`src/ui/components/combat/fightWatch.js:368-384`). Several sources add
  (flat points, by style, gear, perks, elixir, stars, buildings); at most 100.
- **Pickpocket**: on a landed hit both survive, one chance roll (`CycleSavings.sureOrRolled`,
  `src/systems/board/CycleSavings.js:39-42`: none at 0 or 100). On a hit, one unit of one of the
  enemy's loot lines (`enemyDropsOf`, `src/config/registries/enemyProfile.js:174-183`), picked by the
  lines' chances as weights (no draw for one line), lands at the enemy as a sprite like any drop. The
  kill's own loot is read afresh at the kill (`LootSystem.js:44`) and is untouched: nothing is taken off
  a table. Not the rare table, not coins, no Yield or Double Item. Each hit rolls (the concept; measured,
  every enemy has 1 to 6 lines). Said as `trick: 'pickpocket'` with the item; the sprite's own landing is
  the moment, the log a line with the bag icon.
- **Bounty Hunter**: flat coins a defeat, read off the hero for their style at `COMBAT_VICTORY`, when
  the combat scroll's effect is still on (§1.1). `LootSystem` passes the hero to
  `CoinDrops.dropKillCoins` (`src/systems/board/CoinDrops.js:34-39`), which adds the bounty, whole, after
  Coin Find (Coin Find raises the enemy's drop, not the bounty) and lands one pile, so an enemy that
  drops none draws a landing only for a Bounty Hunter. The drop line gains `bounty` for the Drops line
  (`fightWatch.js:453`). `neverOnGuild`.
- **Status wards**: an elixir applying, for the fight, an effect that provides Status Immunity for one
  status. `applyStatus` already refuses it and says `STATUS_BLOCKED` (`LiveEffects.js:256-267`), and
  the log has a line (`fightWatch.js:414`). Watch item: an enemy's On Engaged status would land before
  the elixir (both on `COMBAT_ENGAGED`, the loadout's last, `LoadoutMoments.js:191-200`); measured, no
  enemy has one today.

### 2.6 Treasure Find (for S4)

Row `TREASURE_FIND`: a chance (proc, flat points), `categories: 'skill'`, `heroOrGuild`, `scales:
'value'`, group Support; explains "A chance a cycle also gives a Treasure Chest". Its reader is S4's
`chestChanceOf(hero, skill, at)` = `resolveHeroAxis(at, TREASURE_FIND, 0, skill, hero.id)`, rolled with
`sureOrRolled`. **S4 must pass the Token** (or leave it undefined, never null): with `at` null the
scroll's effect bound to the cycle's Token is skipped (`LiveEffects.js:549`) and the chance reads 0.

## 3. Transmute and Refine in depth

### 3.1 Measured over `data/`

*Raw loot*: what a work cycle at a gathering node, a Field or a water gives (`tokens.json` resource
outputs and catch pools, `tokenRecipes.json` crops; enemies and rare tables left out): **113 items, 72
on a sure line** (chance 100) somewhere. The other 41 are side lines: every seed, Bird Nest, the
Geode's six gems, the Scrap Heap's rusty tools, Worm, Red Scale, Beeswax Comb.

**"Next tier", derived** (the 72 sure-line items; level = the lowest level a sure line gives it at,
events left out):

| Rule | One | None | Several |
|---|---|---|---|
| Same skill, same item tags, next gathering level up | 52 | 19 | 1 |
| Same skill, next level up (tags ignored) | 66 | 5 | 1 |

- Several (both rules): **Trout → Anchovy | Oyster** (both Fishing 25).
- None (tags rule): Quartz, Coal, Water, Wheat, Honey, Mushroom, Bones, Raw Shrimp, Lobster (no peer);
  Raspberry, Lime, Orange, Watermelon, Ebony Wood, Darkmetal Ore, Basalt, Voidcap, Starflower,
  Anglerfish (the top of their group).
- Clean chains among the 52: Copper → Iron → Silver → Mythril → Gold → Adamantine → Darkmetal Ore; Oak →
  Fir → Birch → Maple → Cedar → Mahogany → Ebony Wood; Stone → Marble → Basalt; the herbs (Lavender →
  … → Starflower) and the vegetables (Potato → … → Voidcap) by level.
- Wrong or arbitrary: **Clay → Bones** (both tagged only Material); fruit by level alone (Apple →
  Grapes → Cherry → Peach → Pineapple → Banana); fish by level alone (Tropical Fish → Salmon → Tuna).

**"One step processed", derived** (the 72):

| Rule | One | None | Several |
|---|---|---|---|
| Every recipe consuming it | 22 | 0 | 50 (2 to 63 recipes: Oak Wood 63, Water 25, Stone 21) |
| Recipes whose only input it is (no builds) | 22 | 41 | 9 |
| Lowest-level recipe with it as the first input (no builds, offerings or Bait recipes) | 56 | 16 | 0 |

- Several (only-input rule): Oak Wood (Charcoal | Oak Plank), Grapes (Grape Juice | Wine), and Trout,
  Raw Shrimp, Salmon, Lobster, Swordfish, Tropical Fish, Shark (cooked | Bait from it).
- None (best rule): Quartz, Coal, Blackberry, Birch Wood, Cedar Wood, Anchovy, Tuna, Sturgeon,
  Anglerfish, Stingray, Oyster, Bones, Mushroom, Celery, Leek, Turnip (no plank recipe for Birch or
  Cedar yet; the fish have only Bait).
- Of the best rule's 56, **31 are clean** (the item alone, or with Coal): the seven ores to ingots, Oak
  Wood to Charcoal (not Oak Plank), Fir, Maple, Mahogany and Ebony Wood to planks, Apple, Grapes, Lemon,
  Lime, Orange and Coconut to drinks, Stone, Marble, Basalt, Clay, Wheat to Cut Stone, Blocks, Roof
  Tiles, Flour, the seven fish to cooked, Potato to Baked Potato. **25 are dishes or potions** with
  other inputs: Lavender → Birdwatcher, Moonpetal → Greater Ironskin, Water → Dough, Garlic → Sofrito,
  Redberry → Redberry Tea. None of the 56 has a second output, a chance under 100 or a Token output.

### 3.2 The options

| Option | For | Against |
|---|---|---|
| **A. A CMS link per item** (`nextTier`, `refinedBy`) | Exact; the author's call per item; cheap to read; one place to change | 72 fields to author; a new item needs its links |
| B. Derive from recipes | Nothing to author; follows recipe edits | Measured, wrong or ambiguous for most items (above); a new recipe silently changes what Refine makes; useless for "next tier" |
| C. Derive from tiers (skill, tags, level) | Nothing to author for ores and woods | Clay → Bones; fruit and fish arbitrary; one new node moves every chain under it; tags were never written for this |

**Recommended: A, with C and B as the CMS's proposals.** The item editor shows each link's suggested
value (Transmute: rule C's candidate; Refine: the best derived recipe, marked when it has other
inputs), and the content agent confirms or clears it. `refinedBy` names a recipe, not an item, so the
rate (3 Wheat : 1 Flour) stays the recipe's, and the balancer moving a recipe moves Refine with it.
Recipe ids are stable (`StationRecipe.js:19-21`); `nextTier` joins the CMS's item-id fields so a rename
follows it (`ITEM_ID_FIELDS`, `cms/src/stores/useEntityStore.js:29`). An item without a link is never
transmuted or refined, and draws nothing.

### 3.3 What the content agent authors, and what the check refuses

- **Authors** (T-888): `nextTier` where a tier up makes sense (the clean chains above, gems if wanted;
  their judgement for fruit and fish), `refinedBy` on the 31 clean items (fish: the cooking recipe,
  never Bait). Recalculate writes neither.
- One new pure rule module, **`src/systems/core/specialsRule.js`** (the `fightReachRule.js` pattern),
  read by the boot audit (`src/systems/core/ContentAudit.js`, beside `:875-898`), the CMS's data tab
  (`cms/src/engine/connectivityAuditor.js:196-197`) and the pack gate (`cms/src/engine/ledgerReport.js:83-85`;
  a Block finding blocks a pack, `cms/src/engine/packGate.js:57-60`).

| Refused (Block) | Warned (Info) |
|---|---|
| `nextTier` naming no item, itself, or an item linking back to it | a link on an item no work cycle gives (never read) |
| `refinedBy` naming no recipe, or one that does not consume the item | `nextTier` to an item gathered at the same or a lower level, or by another skill |
| `refinedBy` naming a build, crop or offering recipe, or one whose first output is not an item at 100 % | a work special narrowed to a combat style; Overreach on a combat style |
| a rule using a row still marked `pending` (§7) | a Swift Feet drink naming a skill |

The existing drink-and-scroll check (`src/systems/core/scrollRule.js:72-94`) already refuses a special
on both a drink and a scroll: each special is one modifier type.

## 4. Coins: Golden Touch and Bounty Hunter

- **How coins are paid today.** Coins are a number on the guild (`state.progress.coins`,
  `src/systems/inventory/Coins.js:18-33`), never banked. A kill's Coin drop and a theft's coins land as
  a pile of `item_coins` (`CoinDrops.js:34-62`), raised by Coin Find in reach, and pay when collected
  (`src/systems/board/SpriteLayer.js:468-474`), counted by the rate tracker. Selling from the Bank pays
  `coinWorth` a copy (`Coins.js:110-123`, `src/config/registries/itemCoins.js:18-27`), which Recalculate
  writes from the item's value (`cms/src/engine/ledger/coins.js:50-63`).
- **The premium on the worth rule.** Golden Touch n pays (1 + n/100) × `coinWorth` a copy, made whole
  by chance over the cycle (§2.3). Measured: **27 of the 72 sure-line raw items have no coin worth**
  (every fruit and fish: no value yet), so today they would land as items.
- **Bounty Hunter** is flat coins a defeat (§2.5).
- **The ledger** reads neither: it rates work by setups of buildings, gear, drinks and potions
  (`cms/src/engine/ledger/rates.js:552-573`; scrolls not yet, S1 left it) and does not read the specials.
  S2.5 adds the five work specials to `UNREAD_WORK_AXES` (`rates.js:76-80`) so a setup that reaches one
  is reported, not silently mis-rated; combat axes are skipped by the ledger already.
- **The balancer's read-out** (only if T-889 asks): beside `coinDrops()` (`cms/src/engine/ledger/pace.js:2337-2368`,
  which already sets `coinsPerHour` against `halfSellingPerKill`, BALANCE_RULES section 7), a row for
  Bounty Hunter (kills an hour × bounty) and one for Golden Touch (a worker's selling an hour ×
  (1 + n)). A CMS ledger slice, not engine work.

## 5. Palette rows and effect lines

All in `src/config/registries/modifierPalette.js` (flags documented at `:74-219`), types in
`src/systems/effects/constants.js`, lines in `src/systems/effects/statementText.js`, short tags in
`src/config/registries/effectWords.js`. `when: 'never'` on every row.

| Row (`EFFECT_TYPES`) | Shape, buckets | `scales` | `categories` | Flags | Several sources |
|---|---|---|---|---|---|
| Overreach (`OVERREACH`) | deterministic, flat levels | value | skill | `heroOrGuild` | add |
| Transmute (`TRANSMUTE`) | proc, flat | value | skill | `heroOrGuild` | add, at most 100 |
| Refine (`REFINE`) | deterministic, flat (a switch) | none | skill | `heroOrGuild` | on is on |
| Golden Touch (`GOLDEN_TOUCH`) | deterministic, flat points | value | skill | `heroOrGuild`, `neverOnGuild` | add |
| Treasure Find (`TREASURE_FIND`) | proc, flat | value | skill | `heroOrGuild` | add, at most 100 |
| Swift Feet (`WALK_SPEED`) | deterministic, flat points | value | none | `heroOrGuild` | add |
| Berserk (`BERSERK`) | deterministic, flat (a switch) | none | none | `heroOnly`, `fightSides: hero` | on is on |
| Elemental Edge (`ELEMENTAL_EDGE`) | deterministic, flat (a switch) | none | damageType | `heroOnly`, hero | highest wins |
| Vampiric (`VAMPIRIC`) | deterministic, flat points | value | combatStyle | `heroOnly`, hero, `fromGuild` | add, at most 100 |
| Pickpocket (`PICKPOCKET`) | proc, flat | value | combatStyle | `heroOnly`, hero, `fromGuild` | add |
| Bounty Hunter (`BOUNTY`) | deterministic, flat coins | value | combatStyle | `heroOnly`, hero, `neverOnGuild` | add |

Drafts for the writer, by TERMS.md (clipped, verb first, "hero", a moment line where the effect has a
moment of its own, as Heal on Defeat):

| Row | Effect line | Hover definition | Short tag |
|---|---|---|---|
| Overreach | Hero works {skill} tasks up to {n} levels above their level. | Tasks above the hero's level. | Overreach +8 · Mining |
| Transmute | {n}% chance a {skill} cycle's loot comes one tier up. | Loot comes as the next tier (Copper Ore as Iron Ore). | Transmute 10% · Mining |
| Refine | Hero's {skill} loot comes processed. | Raw loot arrives one step processed, without the station (Wheat as Flour). | Refine · Mining |
| Golden Touch | Turns hero's {skill} loot into coins, {n}% over its sell price. | Loot comes as coins, over its sell price. | Golden Touch +25% · Mining |
| Treasure Find | {n}% chance a {skill} cycle also gives a {skill} Treasure Chest. | A chance to find a Treasure Chest, opened from the Bank. | Treasure Find 2% · Mining |
| Swift Feet | Hero walks three times as fast. (A number not a whole multiple: Increases hero's walking speed by {n}%.) | Faster walking. | Swift Feet +200% |
| Berserk | Hero deals and takes twice the damage. | Double damage dealt and taken. | Berserk |
| Elemental Edge | Hero's hits deal {type} damage. | Hits deal one damage type. | Elemental Edge · Fire |
| Vampiric | Used on hit / Hero heals {n}% of the damage dealt. | Healing from damage dealt. | Vampiric 20% |
| Pickpocket | Used on hit / {n}% chance hero takes an item from the enemy's loot. | A chance to take an item from the enemy's loot. | Pickpocket 10% |
| Bounty Hunter | Used on defeat / Gives the guild {n} coins. | Coins on each defeat. | Bounty Hunter +5 |
| Status ward | {status} can't be applied to hero. (existing row) | Blocks one status. | — |

Fight log lines (`src/i18n/en.json`, the writer's file; drafts): Vampiric "{hero} heals {n} from the
hit", Pickpocket "{hero} takes {item} from {enemy}", the Drops line naming a bounty "({n} bounty)".

## 6. The engine bench

**Expected: same work in every scenario.** No bench hero carries a drink, scroll or elixir (§0.5);
no bench item or Token carries a special; nothing new is saved or hashed (the links are item fields,
which no fingerprint reads; Vampiric's fraction lives on the fight's tallies, which are not in the
state; `bench/lib/fingerprint.mjs:58-81` hashes heroes' HP, equipment and body). Special by special,
why a hero without it does the same work:

| Special | Without it |
|---|---|
| Overreach | read only after the plain level fails; a pure read (equipped items, a Bank count, the hero's effects); returns 0, so the same 'LEVEL' answer |
| Swift Feet | factor 1, and the multiply is skipped at 1: body positions (hashed) identical |
| Transmute | no chance, or no linked line: no draw, the item unchanged |
| Refine | off: no conversion, no draw |
| Golden Touch | off: no pile, no landing draw |
| Treasure Find | chance 0: no draw (S4's roll) |
| Berserk, Elemental Edge | factor 1 skipped; no Edge, parts unchanged (`hasType` gate) |
| Vampiric | 0: nothing; with it, still no draw |
| Pickpocket | `sureOrRolled(0)`: no draw |
| Bounty Hunter | 0 added: the same pile, or none |
| Wards | no new code |

None of them cannot guarantee it, provided the three guards hold: skip a factor of exactly 1, roll a
chance only through `sureOrRolled`, gate Transmute and Refine on a link. The extra reads (the work
specials once per landed cycle, Overreach only for a hero below a level) cost time, not work; the bench
window measures it. **A WORK CHANGED after any slice is a bug.** Ready for bench after each track.

## 7. Build order

Tests first in each slice (the brief's done-when as unit tests: Overreach lets a level-10 hero work a
level-18 node, Transmute turns Copper Ore to Iron Ore, Refine sends Copper Ingots, Golden Touch pays
more than selling, Swift Feet triples walking, Vampiric heals, Berserk doubles both ways, an
Antivenom blocks Venom, Pickpocket takes an item, a Bounty Hunter defeat pays). Each slice ends with the
full suite green; cycles, depcruise, lint, build after each track.

**The held files** (`modifierPalette.js`, `effects/constants.js`, `statementText.js`,
`ContentAudit.js`, `statementSlots.js`) are touched only by S0 and by each track's last slice.

| Slice | What | Files | Tier |
|---|---|---|---|
| **S0** Groundwork, after L2.5 merges | 11 types and rows, all marked `pending` (a new flag: never offered by `paletteForKeyword`, a Block in the pack gate, an error in the boot audit); lines, tags, golden; the pure link readers and `specialsRule.js` | `effects/constants.js`, `modifierPalette.js`, `effects/statements.js` (`:350-358`), `statementText.js`, `effectWords.js`, `ContentAudit.js`, new `config/registries/lootLinks.js`, new `core/specialsRule.js`, `tests/fixtures/renderGolden.json`; `statementSlots.js` only if a switch row needs it | builder |
| **S2.1** Standing doses: Overreach, Swift Feet | §1.2, §2.1, §2.2 | new `hero/doseSpecials.js`, `WorkCheck.js`, `Fishing.js`, `HeroMotion.js`, `ui/components/board/dragHints.js` | engineer |
| **S2.2** Loot links in the CMS | the two pickers with proposals, schema, rename follow, the check's three readers | `cms/src/components/editors/ItemEditor.jsx`, `cms/schemas/items.schema.json`, `cms/src/stores/useEntityStore.js`, `cms/src/engine/connectivityAuditor.js`, `cms/src/engine/ledgerReport.js`, `cms/src/utils/constants.js` | builder |
| **S2.3** Transmute, Refine, Golden Touch, after S4 merges | §2.3 | new `board/LootSpecials.js`, `OutputRules.js`, `BoardRunner.js` | engineer |
| **S2.4** Treasure Find reader | §2.6 | S4's chest module | builder-lite |
| **S2.5** Ledger, go live | the five work rows into `UNREAD_WORK_AXES`; S2's rows lose `pending` | `cms/src/engine/ledger/rates.js`, `modifierPalette.js` | builder-lite |
| **S3.1** Berserk, Elemental Edge | §2.4 | `CombatFormulas.js`, `FormulaRegistry.js`, `fightView.js` | builder |
| **S3.2** Vampiric, Pickpocket | §2.5 | `CombatAttackProcessor.js`, `CombatTricks.js`, `fightWatch.js`, `engineEvents.js` (the trick list), `i18n/en.json` | builder |
| **S3.3** Bounty Hunter | §2.5 | `CoinDrops.js`, `LootSystem.js`, `fightWatch.js` | builder |
| **S3.4** Wards, go live | an Antivenom elixir blocks Venom from an enemy's move (test only); S3's rows lose `pending` | `src/tests/`, `modifierPalette.js` | builder-lite |

- **Parallel**: after S0, the S2 track (S2.1 → S2.3 → S2.4 → S2.5; S2.2 may run beside S2.1) and the S3
  track (S3.1 → S3.4) share no file except the two go-live edits to `modifierPalette.js`, which run one
  after the other. At most two code builders.
- **Waits**: S0 on L2.5 (it holds the five files now). S2.3 on S4 and on L2's `BoardRunner.js` slices.
  S3.1 to S3.3 on brief 1100's combat card if it is still editing `fightView.js` or `fightWatch.js`
  (the director checks).
- **Merges**: each track merges whole, so `main` never holds a reader without its row or a row without
  its reader; the `pending` flag covers the time between.
- **Eye-check**: the brief's one look needs every special reachable by clicking before T-888 is Synced:
  a QA scene registering one test scroll or elixir per special (`src/ui/dev/`), deleted with its tests
  once the eye-check is accepted.

## 8. Questions for the owner

**Q1. Refine on the spot: how much does raw loot make?** (Copper Ingot is 2 Copper Ore and 1 Coal at
the Smithy.)
- **A (recommended)**: at the recipe's own rate, its other ingredients skipped and no Smithing XP:
  2 ore come as 1 ingot. The hero saves the trip and the Coal; the scroll is strong without making
  metal from nothing.
- B: one raw item becomes one processed item: 2 ore come as 2 ingots, 3 Wheat as 3 Flour. Much
  stronger, and breaks every recipe's rate while it lasts.
- C: the recipe's rate, and its other ingredients taken from the Bank (the Coal); without them the
  loot stays raw. Fairest, but a hero's loot then depends on the Bank, and the player cannot see why
  one cycle refined and the next did not.

**Ruled (owner, 4 Dec): Q1 A, as recommended. Q2 B: every line but Rare Loot (seeds and side finds
too); an item with no coin worth still lands as itself.**

**Q2. Golden Touch: which loot turns to coins?**
- **A (recommended)**: the cycle's sure loot only (the ore, the wood, the crop). Seeds, side finds
  (Bird Nests, gems) and Rare Loot stay items. Measured: every seed is a side line, so a Field never
  runs out of seed because of it.
- B: every line but Rare Loot. Seeds are sold too, and a Field can stop for want of seed.
- C: everything, Rare Loot included. A rare map the player was hunting is sold on sight.

**Q3. Berserk's "double damage taken": which damage?**
- **A (recommended)**: hits only, both ways: the hits the hero lands and the hits enemies land on them.
  Venom, Burn and Thorns hurt as before. One rule: Berserk doubles the hits.
- B: every damage the hero takes doubles (hits, statuses, Thorns, rules); damage dealt is hits only.
  Riskier, and two different rules for the two halves.

## 9. For the balancer (T-889) and the content agent (T-888)

**Balancer**
- **B1. Sizes**: Overreach levels per scroll tier, Transmute chance, Golden Touch premium (against the
  half-selling rule, BALANCE_RULES section 7), Swift Feet (the concept's 3× is +200), Vampiric share,
  Pickpocket chance, Bounty Hunter coins (against `halfSellingPerKill`, `pace.js:2337-2368`), Treasure
  Find chance. Berserk is a switch: only its length is yours. Dose lengths are S1's constants (25
  cycles, 10 fights).
- **B2.** The ledger does not read scrolls (`rates.js:571-573`, drinks and potions only), nor any
  special. XP moving to scrolls is invisible to it until it reads them: ask for that slice if the pace
  re-check needs it.
- **B3.** Refine skips the making skills' work and XP (Smithing, Crafting, Cooking for the 31 clean
  items); Transmute brings higher tiers early; Overreach brings higher-level XP early. All three move
  pace for a scroll's share of cycles.
- **B4.** A coin read-out for Golden Touch and Bounty Hunter (§4), only if you ask.

**Content agent**
- **C1.** `nextTier` links: the clean chains (ores, woods, stones, herbs, vegetables) as measured; your
  call for fruit, fish (Trout is ambiguous) and gems; not Clay → Bones.
- **C2.** `refinedBy` on the 31 clean items (§3.1); fish to their cooking recipe, never Bait. Birch and
  Cedar Wood have no plank recipe yet.
- **C3.** How each special is carried: work specials on a scroll's effect, applied "for the cycle" on
  On Work Start, the scroll naming its skill; combat specials on an elixir (a Consumable with a
  fight-start rule), applied "for the fight"; Bounty Hunter on a combat scroll; Swift Feet on a drink
  naming no skill; one ward per status (Venom, Burn and Sunder are the statuses in `data/effects.json`);
  one Elemental Edge per type. Never one special on both a drink and a scroll (blocked).
- **C4.** Golden Touch pays nothing for loot with no coin worth (27 of 72 sure-line raw items: every
  fruit and fish) until those get values.
- **C5.** Overreach on a gathering or making skill only; a combat style has no level gate.
- **C6.** The chest tables per skill (S4).

## 10. Measured and reasoned

- **Measured** (Node over `data/tokens.json`, `items.json`, `tokenRecipes.json`, `effects.json` at
  `4acc1bf1c`; script kept in the engineer's scratchpad, not committed): the Transmute and Refine
  counts and lists (§3.1), the 27 items with no coin worth, the 25 enemies' loot lines (1 to 6 each,
  every one with a Coin drop), no enemy with an On Engaged status, the three statuses.
- **Read, not run**: everything else, notably the dose timing (§1.1), that the bench keeps the same work
  (§6) and that no bench hero carries a dose. No test, build or bench was run (docs phase).

## 11. S0 as built (where it differs from the note)

- **No "tier" in a player's words** (the no-tier-labels guard walks every rules sentence): Transmute
  reads "{n}% chance a {skill} cycle's loot comes one step up." and its definition "Loot comes one
  step up (Copper Ore as Iron Ore)".
- **Moment lines** (Vampiric, Pickpocket: "Used on hit"; Bounty Hunter: "Used on defeat") are declared
  beside their lines and read by `statementText.momentLineOf`; no screen shows a moment line yet
  (T-874). Each effect line says only what happens, as drafted.
- **Short tags** are name and number ("Golden Touch +25%"); the " · Mining" part is TERMS's general
  suffix, built for no effect yet (T-874).
- **The check's readers are wired in S0**, not S2.2: the boot audit, the CMS data tab
  (`connectivityAuditor.js`), the ledger's game rules (the pack gate) and the CMS's own pack refusal
  (`changePacks.validatePack`), because a pending row must be refused there from the start. S2.2 keeps
  the item editor, the schema and the rename follow.
- **The owner's three open questions** are set, each to its recommended answer, in one module,
  `src/config/specialsChoices.js` (`REFINE_CHOICE`, `GOLDEN_TOUCH_CHOICE` with `goldenTouchSells`,
  `BERSERK_CHOICE`); the palette's hints read their words from there, and the readers are to.
- **The "never read" warning** counts what a work cycle gives as a node's lines, a water's catches, a
  non-enemy Token's rare table and every recipe's outputs.

## 12. S2 as built (where it differs from the note)

- **The standing-dose reader** (`src/systems/hero/doseSpecials.js`) adds the standing doses to the hero's
  own axis in one three-bucket sum (`TileModifiers.resolveHeroAxis` gained an optional `extra`), with live
  effects kept in rather than left out: a dose whose effect is on the hero at the Token is read as that
  live effect and skipped as standing, so it counts once, and any other live effect still counts. A dose
  rule counts when it is an On Work Start Applies aimed at the worker or the hero at a chance of 100. A
  Token not yet worked is asked with `at` null (a cycle-bound effect elsewhere does not count there).
- **Overreach at a water** widens the fish a hero may land, not only the gate: once any fish there is
  above the hero's level, the level a fish may ask is the hero's plus their Overreach, and Better Catch's
  "next fish up" reads that level too.
- **Swift Feet** has a floor, 0.1 of a walk, so a drawback never stops a hero; walking reads it only for a
  hero not yet at their spot.
- **The loot landing**: `OutputRules.landItemLine` keeps returning the quantity that landed as an item and
  takes an optional `settle(itemId, quantity)` after Double Item (Refine, then Golden Touch); the caller
  learns the landed item from it. Transmute swaps the line before the call. `LootSpecials.forLanding`
  returns null for a hero with none of the three (no further read, no draw); a cycle with no hero reads
  none. Transmute's roll counts the cycle's own lines' links (not the rare table's); the rare find turns
  on the same hit if linked. Golden Touch's coins are made whole per landing (a cycle, or its Echo).
- **Golden Touch is on** at any total but 0, and pays (1 + points / 100) of the worth, never below 0.
- **Treasure Find** (`chestChance.js`): no hero, no chance; a Guild Hall star counts.
- **The CMS**: the Loot links block (`cms/src/components/editors/LootLinksBlock.jsx`), suggestions in
  `cms/src/engine/lootLinkProposals.js` (rule C for the next tier with tag sets compared whole; the
  lowest-level recipe taking the item first for Refined by, never one making a fishing Bait).
- **Owner rulings (4 Dec)**: Q1 A (Refine at the recipe's rate, no other items, no XP), Q2 B (Golden
  Touch sells every line but Rare Loot). Q3 is the S3 track's.
- **A quick no for nobody**: `doseSpecials` answers 0 at once when no Guild Hall star holds the special
  and no library entry provides it (`effectRegistry.effectsVersion`, bumped by `registerEffects`), so
  walking, the level gate and each landing cost one look until content carries a special.
- **Gone live (S2.5)**: the six work rows lost `pending`; the five loot and level specials joined the
  ledger's `UNREAD_WORK_AXES` (Swift Feet is walking, which no rate reads). Golden Touch's hover
  definition reads "All loot but Rare Loot comes as coins, over its sell price". The groundwork test's
  pending examples moved to Pickpocket, held pending inside the test, so they outlive the S3 go-live.

## 13. S3 as built (where it differs from the note)

- **Berserk's open question** reads `BERSERK_CHOICE.doubles` through one function,
  `CombatFormulas.berserkTakenFactor(hero, source)`: an enemy's hit always doubles; Thorns
  (`CombatAttackProcessor.prick`) and a rule's damage on the hero (`DealDamage`, which a status tick
  runs through) double only under `ALL_TAKEN`. The owner ruled hits only (3 Dec); a test mocks the
  other answer to prove it is read from that one place. Dealt is hits only under either answer.
- **Elemental Edge** with two sources: the highest value, then the first in `DAMAGE_TYPES`, as the note
  says (the palette hint's "the first in the type list" holds while every Edge is a switch of 1). The
  fight window's weapon line keeps the weapon's own type; the Edge has its own line.
- **Vampiric** reads `heroVampiric` after the hit's event, before On Hit, guarded by the hero still
  standing; the fraction is `tallies.vampiric` on `fight.combat.moments` (never saved, never present
  without the special). **Pickpocket** checks the chance, then the lines, then rolls: no draw at 0, at
  100, or with nothing to take. Both readers ask the hero's and the guild's aggregators `hasType` first.
- **Bounty Hunter**: `LootSystem` reads `heroBounty` off the victor and passes it to
  `CoinDrops.dropKillCoins(…, bounty)`; the drop line carries `bounty` only when there is one. The
  Drops line appends "(n bounty)" (`fight.log.bounty`).
- **The Vampiric heal splash** waits for the hero's strike frame, as Thorns on the hero does
  (`hitLook.landedDelayMs`, a moment marked `fromBlow`): seen in the running game, a hero and an enemy
  swinging at the same speed land in one engine step, and the enemy's hit took the hero's splash slot
  before the heal was drawn. Heal on Defeat shows at once, as before.
- **Moment lines on an item**: `ItemTip.effectRow` puts `momentLineOf`'s line ("Used on hit", "Used on
  defeat") as a line of its own right above the effect line that has one, in the same effects part
  `ItemInfo` draws (the Bank's tooltip, the Item drawer, the Encyclopedia); it is plain text, as the
  lines around it. Only Vampiric, Pickpocket and Bounty Hunter declare one. TERMS's full layout (T-874)
  is not built: the item's own Used line stays where it was.
- **Go live**: the five combat rows lost `pending`, the three with a moment line only once it shows on
  an item. With S2.5 every one of the eleven rows is live.
- **Not built**: the time-away summary counts a kill's loot (`LOOT_GENERATED`) but not a pick; the
  picked item does show in the Bank's gains once collected.
- **QA scenes** (`src/ui/dev/combatSpecialsScene.js`, the Combat specials section): one Test elixir a
  special (a Test scroll for Bounty Hunter), deleted with `CombatSpecialsScene.test.js` once the look
  is accepted.
