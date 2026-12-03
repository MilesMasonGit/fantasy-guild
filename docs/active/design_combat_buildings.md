Status: draft 2026-12-02, for the director's approval (brief 1110 phase C1, T-880)

# Combat buildings: the design note

*Engineer, brief [1110](briefs/1110_combat_buildings.md) C1, from [the concept](concept_combat_buildings.md)
(locked; not re-opened here). Read against the code on `docs/combat-buildings-note` (main
a26593a6 joined). Paths are from the repo root; §9 says what was measured and what was reasoned.*

## 0. In short

- A building's `Provides` already lands on every Token in its reach, **enemy Tokens included**
  (`TileModifiers`). A fight never reads an enemy Token's aggregator for a combat number: it reads
  the hero's and the fight's. C2 **copies a building's fight rules from the enemy Token's
  aggregator onto those two**, the road an enemy's own rules already take, so `CombatFormulas` and
  the fight window need no change.
- A building's fight rule says **which side** it changes: a new payload field
  `side: 'hero' | 'enemy'`, required on a non-enemy Token's combat rule.
- **Style XP for a defeat in reach already works** (a kill's XP is read at the enemy Token); C2 adds
  the test and the card links only.
- **Regen** and the new **Eat Threshold** (points added to the 25 % eat point) are read at the
  hero's **place**: the enemy Token in a fight, otherwise the Token they work or the camp they wait by.
- Every source adds in its one bucket; only the fight's existing limits clamp. No cap is invented:
  two are put to the owner (§8).
- Bench: **no scenario's work should change** (no bench Token carries a combat rule; bench heroes
  carry no food), and C2 is built so nothing is registered or read when nothing reaches.
- Order: **C2, then 1120 T1, then 1130 S1 and S3** (shared files: the palette, the effect lines,
  the audit).

## 1. How a building's rule reaches a Token today (work boosts)

1. Every Token on the mat has an aggregator built from the rules that reach it
   (`src/systems/board/TileModifiers.js:476-522`). A rule reaches when its reach covers where its
   source stands, centre to centre at the one standard reach (`TileModifiers.js:403-443`,
   `src/systems/board/nearby.js:27-29`), its `to` filter names the Token (`TileModifiers.js:461`)
   and its upkeep is paid (`:464`). The payload is copied whole into the modifier, with
   `fromTokenId` (`:498-503`). Copies of one building add up unless its type sets
   `noStackDuplicates` (`:435`); combat buildings must not set it.
2. It is rebuilt on every placement, removal, move or upkeep flip
   (`src/systems/board/BoardRunner.js:1030-1037, 1170-1172`) and when an enemy stops after its one
   step aside (`src/systems/board/EnemyMotion.js:31-35, 203`; enemies otherwise stand still), so an
   enemy Token's aggregator is a current record of the buildings reaching where it stands.
3. Work reads it at the worked Token, merging the Token's scope, the guild's and the working hero's
   loadout into one set of buckets (`TileModifiers.js:865-919`), e.g. a cycle's XP
   (`BoardRunner.js:414-423`).
4. Fights already read it at the enemy Token for: a kill's XP
   (`src/systems/combat/CombatResolutionProcessor.js:29-34`), Wisdom's share (`:51`), Coin Find
   (`src/systems/board/CoinDrops.js:19-23`), Valiant (`src/systems/board/CycleSavings.js:88-91`),
   Preservation of Food, elixirs and ammo (`src/systems/hero/ConsumptionSystem.js:82-91`,
   `src/systems/combat/CombatAttackProcessor.js:146, 164`).

## 2. What a fight reads, and why a building's combat rule misses it

- **Hero numbers** come off `hero.aggregator` plus the guild's
  (`src/systems/combat/CombatFormulas.js:156-186`; crit `:199-201`, damage % `:316-318`, attack
  speed `:136-144`). Three things write there: the loadout
  (`src/systems/equipment/EquipmentManager.js:382-394`, source `equip:loadout`), lingering effects
  (`src/systems/effects/LiveEffects.js:553-556`, `live:effects`) and the enemy's own rules for the
  fight (`src/systems/board/BoardCombat.js:235, 247-261`, `fight:<id>`, removed at `:264-268`).
- **Enemy numbers** come off the fight's aggregator (`BoardCombat.js:190-227`, re-joined each tick
  `:486-487`): its kinds (`src/systems/effects/enemyKindEffects.js:24, 42-44`) and lingering
  effects. Readers: `CombatFormulas.js:241-257, 305-310, 339-367, 460-462`; statuses
  `LiveEffects.js:264-266` (the fight is the enemy's target).
- Nobody reads an enemy Token's aggregator for a combat axis, so a building's Damage there reaches
  nobody: the boot audit says so (`src/systems/core/ContentAudit.js:332-345`) and the line ends
  "(on an item, …; on an enemy, …)" (`src/systems/effects/statementText.js:669, 1079`). Regen is
  never read from a Token (`src/systems/hero/regen.js:12, 28-52`; `heroOrGuild` in
  `src/config/registries/modifierPalette.js:1045-1062`; not offered on a Token,
  `src/systems/effects/statements.js:357`). The eat point is the constant 0.25
  (`src/config/loopConstants.js:55`, `ConsumptionSystem.js:41-44`).

## 3. The design

### 3.1 Which side: `side` on the rule

A combat axis reaching an enemy Token could mean the enemy or the hero fighting it, and today's
precedents split both ways: an enemy's own rules lend to its hero (`BoardCombat.js:238-261`), its
kinds move itself (`enemyKindEffects.js:19-21`). So a building's fight rule names its side in the
payload: `side: 'hero'` (heroes fighting an enemy standing in reach) or `'enemy'` (enemies standing
in reach), the words of `SIDE` (`src/systems/combat/FightHooks.js:13`). In the payload because
TileModifiers copies the payload into the modifier (`TileModifiers.js:498-503`), the CMS editor
patches the payload, and scaling keeps it (`src/systems/effects/effectLibrary.js:126-155, 169-179`).

- **Required** on a non-enemy Token's combat (`heroOnly`) rule, refused wherever it would be
  ignored (§4.3). No such rule exists in the data today (§9), so nothing migrates.
- Its presence is also what tells the effect line the rule is a building's (§4.2).

### 3.2 The hero side

A new module `src/systems/board/FightReach.js`, called by `BoardCombat`:

- **What it copies**: from the enemy Token's aggregator (`TileModifiers.getTokenAggregator`,
  `TileModifiers.js:62-69`), the modifiers that are (a) on a combat axis (`heroOnly`), (b) from a
  Token (`fromTokenId` set: a Guild Hall star aimed at Tokens and Science's enemy-kind rules,
  `src/systems/progression/Mastery.js:230-240`, stay as they are), (c) from a Token that is **not
  an enemy** (an enemy's own rules already reach its hero; a neighbouring enemy's must not start
  to), and (d) carrying a side. `side: 'hero'` goes onto the hero's aggregator under
  `reach:<enemy id>`, bucket and category kept; `side: 'enemy'` onto the fight's aggregator (§3.3).
- **When**: as the fight is created, beside `applyEnemyCombatModifiers` (`BoardCombat.js:477`), and
  then on any tick where the enemy Token's aggregator changed, compared by object **and** `version`
  (a full rebuild makes new aggregator objects, `TileModifiers.js:72-79`; `growTimeOf` keeps the
  same pair for the same reason, `:1013-1015`). A building placed, demolished or unpaid, or an
  enemy stepping out of reach mid-fight, counts from the next tick.
- **Gone with the fight**: `clearEnemyCombatModifiers` (`BoardCombat.js:264-268`, used by `endFight`
  and `clearAll`) also removes `reach:<id>`. Fights and hero aggregators are never saved, and the
  first tick after a load re-creates the fight, so a load needs nothing.
- **Nothing reaching, nothing done**: no source created and no modifier added (§5).

Every hero reader then counts it unchanged: crit (`CombatFormulas.js:199-201`, 5 plus the sum,
capped at 75), damage % (`:316-318`, one bucket with lingering effects and stars), flat damage
(`:403-407`), attack speed (`:136-144`), the tricks (`:205-223`), Food Healing in the fight
(`ConsumptionSystem.js:60-65`), Status Immunity and Stack Limit (`LiveEffects.js:264-266`). The
fight window and the hero bar read the same functions (`src/ui/components/combat/fightView.js:310-362`,
`src/ui/components/dock/heroCombatStats.js:60`), so they show the boost for the length of that fight.

### 3.3 The enemy side

The same copy, onto the fight's aggregator under `reach`. Readers: Dodge, Accuracy, Crit
(`CombatFormulas.js:241-252`), the hit and Damage % (`:460-462, 305-310`), Attack Speed
(`:121-130, 255-257`: the Barricade's +10 % joins Swift and an enrage in one bucket, the factor kept
within 0.25 to 4), Type Damage and Resistance (`:329-331, 365-367`), Sunder (`:339-350`: the Spike
Pit's 5 off every resistance, never below 0, a weakness untouched), Status Immunity and Stack Limit
(`LiveEffects.js:264-266`). Enemy readers pass no style (`CombatFormulas.js:156, 241-257`), so a
style-narrowed enemy-side rule would count on nothing (`src/systems/effects/ModifierAggregator.js:284-302`):
refused (§4.3). The fight window's live enemy reads `fight.enemy` with this aggregator
(`fightView.js:384-412`); the enemy's card before a fight reads its kinds alone
(`enemyKindEffects.js:51-56`): Q3.

### 3.4 Regen in reach

- "The hero is in reach" out of a fight is read at the hero's **place**: the Token they work
  (`src/systems/board/BoardState.js:758-765`), else the Token their flag is pinned to while it
  stands, as a camp they wait by between fights (`src/systems/board/Camps.js:171-175`). It is the
  point the mat draws them at (`BoardState.js:768-774`). New read seam `BoardState.placeTokenOf`, a
  fourth beside the three "where is the hero" questions (`BoardState.js:729-744`; flag storage is
  read only there, `src/tests/WorkerSeam.test.js:168`), with its case in that test.
- `regen.js` adds the place Token's Regen, filtered as §3.2 (b) and (c), as a new origin
  `REGEN_FROM.REACH` naming the building for the health tip
  (`src/ui/components/drawer/healthTip.js:27-52`), in the one three-bucket sum
  (`regen.js:59-69`). With no Regen anywhere it stays exactly the base 1 HP (`regen.js:75-78`).
- Palette: HP_REGEN loses `heroOrGuild` (`modifierPalette.js:1058`), so the editor offers it on a
  Token (`statements.js:357`) and the boot audit stops naming it (`ContentAudit.js:360-369`).
- Still never in a fight (`src/systems/hero/RegenSystem.js:75`). A hero on a bare spot, at the
  Hall, or walking with no pinned Token has no place and gets none.

### 3.5 Eat Threshold

- New `EFFECT_TYPES.EAT_THRESHOLD` (`src/systems/effects/constants.js`) and palette row: Eat
  Threshold, flat points (`buckets: ['flat']`), deterministic, `when: 'never'`, `scales: 'value'`,
  no category, not `heroOnly`. Explains: "When a hero eats Food (normally below 25% HP)".
- Read in `isLow` (`ConsumptionSystem.js:41-44`): the place's three scopes
  (`TileModifiers.resolveAxis(place, EAT_THRESHOLD, 0, ALL, heroId)`, `TileModifiers.js:917-919`;
  with no place, the guild's and the hero's own, `:927-935`); eat point = 25 % plus the points.
  The place is the fight's enemy Token when `tryEat` is handed one
  (`CombatAttackProcessor.js:146`), else `placeTokenOf` (§3.4): the concept's "in or out of a fight
  in reach". `CONSUME_THRESHOLD` stays the base.
- Read only for a hurt hero who has a meal to eat (`ConsumptionSystem.js:51-54`), and the constant
  itself is returned when nothing gives points. Ceiling: Q1.
- Preservation's place for a meal out of a fight stays `workTokenOf` (`ConsumptionSystem.js:89`):
  not this brief's.

### 3.6 Style XP for a defeat in reach

Already built. `killXp` reads XP at the enemy Token for the hero's style
(`CombatResolutionProcessor.js:29-34`); a building's "XP +10 % · Ranged" registers there
(`TileModifiers.js:498-503`), matches a Ranged kill only (`ModifierAggregator.js:291-297`) and
never a work cycle, which passes its own skill (`BoardRunner.js:416-418`). The editor already offers
the combat styles in XP's skill picker (`cms/src/engine/ledger/statementSlots.js:94-96, 398`). Tests
cover gear and stars only (`src/tests/CombatXpBonus.test.js:107-172`): C2 adds the building case.
One gap: an enemy's card and the drag highlight never list it (nor any fight rule), because
`narrowingFits` compares the style with the enemy's empty work skill
(`src/systems/board/supportLinks.js:65-75`): C2.5.

### 3.7 Stacking

| What | How several add | Limit, as today |
|---|---|---|
| Hero flat axes (Crit, Accuracy, Dodge, Type Damage/Resistance, the tricks) | one flat bucket: gear, perks, lingering, the enemy's lent rules, buildings, stars where `fromGuild` | crit 75 % (`src/config/FormulaRegistry.js:83-88`); miss chance clamped (`:64-68`) |
| Damage % (hero) | one bucket, (1 + sum): lingering, stars, buildings (`CombatFormulas.js:180-186`) | never below 0 (`ModifierAggregator.js:47-52`) |
| Attack Speed % (either side) | one bucket with kinds, enrage, mastery (`CombatFormulas.js:121-144`) | factor 0.25 to 4 (`FormulaRegistry.js:191`) |
| Sunder (enemy) | flat, with any Sunder status | resistance never below 0 (`CombatFormulas.js:347-350`) |
| Style XP | three buckets merged at the enemy Token (`TileModifiers.js:865-919`) | none |
| Regen | one three-bucket sum (`regen.js:59-69`) | never below 0 |
| Eat Threshold | points summed onto 25 % | Q1 |

Two Guard Towers at +5 % give +10 % (the brief's done-when). No new cap: Q2.

## 4. The CMS side

### 4.1 Palette (`src/config/registries/modifierPalette.js`)

- Each combat row declares `fightSides`, the sides that read it. **hero**: every `heroOnly` row.
  **enemy**: Accuracy, Damage, Dodge, Crit Chance, Type Damage %, Type Resistance %, Sunder, Attack
  Speed, Status Immunity, Status Stack Limit (readers in §3.3). **Not enemy** (no reader): Food
  Healing, Heal on Defeat, Last Stand, Twin Strike, Crit After Dodge.
- HP_REGEN legal on a Token (§3.4); the new Eat Threshold row (§3.5).
- The `heroOnly` and Combat-block notes (`:185-191, 888-896`) change from "a plain Token reaches
  nobody" to "a Token reaches the fights in its reach through its side".

### 4.2 Effect lines (`src/systems/effects/statementText.js`)

A rule with a `side` loses the "(on an item, …)" tail (`:669, 1079`), is not placeless (`:1046`),
and says who and "in reach" (TERMS: buildings say "in reach"). Drafted from the concept's words for
the writer, who owns the final words:

| Rule | Draft line |
|---|---|
| hero side | "Increases damage of heroes fighting in reach by 5%." / "Increases chance to crit of heroes fighting in reach by 3 points." |
| enemy side | "Increases time between attacks of enemies in reach by 10%." / "Decreases each resistance of enemies in reach by 5, never below 0." |
| Regen, building | "Increases healing outside fights of heroes in reach by 10%." |
| Eat Threshold | building: "Heroes in reach eat Food 5 points sooner (below 30% HP)."; carried: "Hero eats Food 5 points sooner." |
| Style XP | the existing row: "Increases Ranged XP per defeat by 10% in reach." (`:846-851`; the concept words it differently) |

Badges flip their good/bad colour on the enemy side (`src/config/registries/effectWords.js:97-118`
reads `inverted` from the hero's view: a slower enemy is good). `src/tests/fixtures/renderGolden.json`
is regenerated; the new lines go to the writer's Wording Review page.

### 4.3 What the check refuses

One shared rule module, `src/systems/core/fightReachRule.js` (the `hallStarRule.js` pattern), read
by the boot audit (replacing `ContentAudit.js:332-345`), the CMS's data integrity tab
(`cms/src/engine/connectivityAuditor.js`, beside `:173-182`) and the pack gate as **Block**
(`cms/src/engine/ledgerReport.js:59-83`; a new Block finding blocks a pack,
`cms/src/engine/packGate.js:57-60`).

| Refused (Block) | Why |
|---|---|
| A non-enemy Token's combat rule with no `side` | reaches nobody |
| `side: 'enemy'` on a row no enemy reads (§4.1) | reaches nobody |
| An enemy-side rule narrowed to a style | enemy readers pass no style |
| A `side` on a non-combat row (Regen, Eat Threshold, XP…) or on an enemy Token's rule | means nothing there |

Warned, not refused: a `side` inside an effect an item, perk, star or mastery step carries (ignored
there). Allowed: a fight rule with board reach (every fight on the mat, as a star would), Regen and
Eat Threshold on items and stars (read like any scope).

### 4.4 Editor (`cms/src/engine/ledger/statementSlots.js:330-405`)

For a combat row, a "who it changes" slot: the hero who has it or fights it (blank: items and
enemies), heroes fighting in reach, enemies in reach. The enemy choice only where the row's
`fightSides` has it; the style picker hidden on the enemy side. The rule is re-exported through
`cms/src/utils/constants.js` like the others.

## 5. The engine bench

- **Could change**: a scenario whose fight has a Token in reach carrying a sided combat rule,
  Regen, Eat Threshold or a style XP rule. **None today**: the bench's Tokens carry Yield and Work
  Time only (`bench/fixtures.mjs:133-140`, `src/tests/fixtures/testTokens.js:321-336`, placed by
  `bench/scenarios/realistic.mjs:24-33` and `bench/scenarios/s3-torture.mjs:16-25`), and its heroes
  carry nothing (`bench/fixtures.mjs:165-177`, `src/systems/hero/HeroGenerator.js:57`), so no meal
  and no eat-point read. Expect **same work everywhere**, S2's and S3's goblin fights included
  (`realistic.mjs:187-195`).
- **Kept the same by construction**: no source and no modifier when nothing reaches (existing sums
  keep their order); the eat point returns `CONSUME_THRESHOLD` itself; regen's base short-circuit
  kept; **no `Math.random` draw anywhere in C2** (every change is a read); the per-tick check is a
  Map read and two compares per fight.
- No new bench scenario in C2 (one would need its own baseline; only if fight costs should be tracked).
- After C2: ready for bench, `npm run bench -- --compare` in a window, exit 0 expected.

## 6. C2 build order

Tests first in each slice; each ends with the full suite green.

| Slice | What | Files |
|---|---|---|
| C2.1 | Groundwork, no behaviour: the Eat Threshold type and row (kept out of the editor until C2.4), `fightSides`, the `side` words, the shared rule module and its tests | `src/systems/effects/constants.js`, `src/config/registries/modifierPalette.js`, `src/systems/core/fightReachRule.js` (new) |
| C2.2 | Fight reach, both sides: Guard Tower +5 %, two +10 %, Barricade, Spike Pit, refresh mid-fight, removed at the fight's end, enemy-sourced rules ignored, nothing reaching leaves both aggregators untouched | `src/systems/board/FightReach.js` (new), `src/systems/board/BoardCombat.js` |
| C2.3 | Regen in reach | `src/systems/board/BoardState.js`, `src/systems/hero/regen.js`, palette HP_REGEN, `src/systems/effects/statements.js`, `src/ui/components/drawer/healthTip.js` |
| C2.4 | Eat Threshold: Tavern 30 %, two 35 %, at the enemy in a fight, at the place out of one, none gives 25 % exactly | `src/systems/hero/ConsumptionSystem.js`, palette row live |
| C2.5 | Style XP building test; fight rules and style XP listed on enemies' cards and the drag highlight | `src/systems/board/supportLinks.js` |
| C2.6 | Effect lines and badges | `src/systems/effects/statementText.js`, `src/config/registries/effectWords.js`, `src/tests/fixtures/renderGolden.json` |
| C2.7 | Audit and CMS | `src/systems/core/ContentAudit.js`, `cms/src/engine/ledgerReport.js`, `cms/src/engine/connectivityAuditor.js`, `cms/src/utils/constants.js`, `cms/src/engine/ledger/statementSlots.js` |

Then cycles, depcruise, lint, build: ready for bench. Watch `regen.js`, which gains board imports
(TileModifiers, BoardState): `npm run cycles` must stay at 0.

**With Thorns (1120 T1) and the combat specials (1130 S3).** C2 touches neither
`CombatAttackProcessor`, `CombatFormulas` nor `LiveEffects`; T1 (hits, statuses) and S3 (Vampiric,
Pickpocket in the attack; Berserk, Elemental Edge in the formulas; Bounty Hunter at the defeat) do.
All three share `modifierPalette.js`, `effects/constants.js`, `statementText.js`, `ContentAudit.js`
and `statementSlots.js`; 1130 S1 shares `ConsumptionSystem.js` (doses, beside C2.4's `isLow`).
Order **C2 → 1120 T1 → 1130 S1 → S3** (S2 beside S3, per its brief), one at a time (same files stay
sequential, TESTING). C2 first: its design is done, and it adds `fightSides`, so Thorns and each
special simply declare on their own row whether a building may give it, rather than C2 retrofitting
them later.

## 7. For the other agents

- **Content agent (T-881)**: give each fight rule its `side`; aim fight rules at enemies (`to`,
  kind enemy) so nodes' cards do not list them; never set `noStackDuplicates`; narrow the four XP
  buildings' XP to their style.
- **Balancer**: the boosts pack writer counts a building's XP (`cms/src/engine/boostPack.js:82`), so
  it will size the four style-XP buildings as building XP boosts; it skips combat axes (`:29`).
- **Writer**: the lines in §4.2; Food's Used line keeps "25%" (the base).

## 8. Questions for the owner

**Q1. How far may Taverns move the eat point?** (Each adds 5 points to 25 %; several add up.)
- **A (recommended)**: no limit of its own; the game only stops at 100 %, so a hero never eats at
  full HP. Five Taverns make heroes eat at 50 % and use more Food: the player's choice.
- B: at most 50 % in total. A hard stop the line's hover must state.
- C: at most 40 % in total (three Taverns). Same, tighter.

**Q2. Do buildings' fight boosts need a total limit of their own?**
- **A (recommended)**: no. They add up in full; only the fight's existing limits apply (crit at most
  75 %, attacks at most four times faster or slower, a resistance never below 0), and the balancer
  keeps each building small. Ten Guard Towers round a camp give +50 % damage; space and cost are
  the brake.
- B: a limit per effect on what buildings together add to one fight (the balancer sets each, say
  +25 % damage). One more rule to show on hover, and a cap table in C2.

**Q3. Before a fight, does an enemy's card show what buildings in reach do to it?**
- **A (recommended)**: no. The card shows the enemy's own numbers; the fight window shows the
  changed ones from the fight's first moment, and the building's card lists the enemies it reaches.
  A Goblin beside a Barricade reads "attacks every 3 s" on hover and 3.3 s in its fights.
- B: yes, the card shows the numbers its next fight will use (enemy side only: no hero yet). A small
  extra slice in C2.

## 9. Measured and reasoned

- **Measured**: a scan of `data/tokens.json` with `data/effects.json` (Node, 198 Tokens) found no
  non-enemy Token carrying a combat axis, and no combat building yet. Nothing was run: no test, no
  bench (docs phase).
- **Reasoned from the code**: everything else, notably that style XP for a defeat in reach already
  works (no test places a building yet) and that the bench keeps the same work.
