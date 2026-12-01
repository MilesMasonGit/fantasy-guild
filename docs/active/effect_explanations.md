# Effect explanations: draft for the owner's approval

*Drafted 2026-11-30 by the planning agent (T-836, for brief 1040 I3, T-831).
Each effect shows two lines wherever it appears: the **exact sentence**,
generated with its numbers ("Yield +20% on every nearby Mining Token"), then
this **explanation**, which says precisely what the effect does. Mark each
row **OK** or write the change; the builder puts the approved text into
`src/config/registries/modifierPalette.js` (`explains`).*

*How these are written: they say what the number acts on and when, in plain
words, without repeating the number (the sentence above has it). "Percent"
effects say what the percentage is of. Effects that roll a chance say "a
chance". At most about 15 words.*

## Production

| # | Effect | Today | Proposed |
|---|---|---|---|
| 1 | Yield | Each cycle gives a little more | More of the Token's output from each finished cycle. |
| 2 | Speed | A cycle takes less time | Each work cycle takes less time. |
| 3 | Efficiency | A recipe needs fewer of an input | A recipe uses fewer of each of its materials. |
| 4 | Growth | A resting Token refills sooner | A resting Token regrows or refills sooner (at most 80% faster in total). |
| 5 | Abundance | A Field gives more harvests when its crop ripens | A ripe Field gives more harvests before it is spent. |
| 6 | Camp Reach | Does nothing any more | Retired: does nothing. *(Suggest the builder hides it from players entirely.)* |

## Guild

| # | Effect | Today | Proposed |
|---|---|---|---|
| 7 | Recovery | A defeated hero recovers sooner | A defeated hero heals and returns to work sooner (at most 80% faster). |
| 8 | Loadout Slots | Every hero may carry more items of one kind | Every hero can carry more items of one kind. |
| 9 | Lap Speed | The Guild Hall's lap comes round sooner | The Guild Hall's lap is shorter, so its outputs arrive more often. |
| 10 | XP for Everyone | XP for every hero in every skill, once | XP given once to every hero in every skill; heroes who join later get it too. |
| 11 | Long-lasting Brews | A drink, potion or fight elixir lasts longer | Drinks, potions and elixirs last more work cycles or fights. |
| 12 | Strong Drink | Drinks, potions and fight elixirs give more | Every number a drink, potion or elixir gives is raised by this share. |

## Support

| # | Effect | Today | Proposed |
|---|---|---|---|
| 13 | XP | More XP from the work | More XP for the hero from each work cycle or kill. |
| 14 | Double Loot | A chance the whole cycle's output comes out doubled | A chance a finished cycle gives all of its output twice. |
| 15 | Coin Find | Enemies defeated in reach drop more coins, and a Hideout in reach steals more | More coins from enemies defeated in reach and from thefts by a Hideout in reach. |
| 16 | Failure | A chance a cycle makes nothing | A chance a cycle gives nothing; its materials and charges are still spent. |
| 17 | Double Item | A chance one named item comes out doubled | A chance one named item drops twice when a cycle or kill gives it. |
| 18 | Refresh | A chance a cycle spends none of the Token's charges | A chance a cycle uses none of the Token's charges. |
| 19 | Preservation | A chance a cycle uses none of its materials | A chance a cycle, shot or meal uses up nothing it would have spent. |
| 20 | Lucky | A higher chance on the Token's own rare drop table | Raises the chance of the Token's Rare Loot. |
| 21 | Giant Harvest | A chance a Farming cycle's drops come in at ten times | A chance a Farming cycle gives ten times its drops. |
| 22 | Quiet | A thief is caught less often | Lowers a thief's chance of being caught. |
| 23 | Catch Weight | One fish bites more often | One named fish bites more often in this water. |
| 24 | Free Replant | A chance a harvested-out Field sows its crop again with no seed | A chance a spent Field replants its crop at once, needing no seed. |
| 25 | Grove Felling | A chance a falling tree fells the touching trees of its kind, each paid | A chance a felled tree also fells the trees of its kind touching it, each paying its output. |
| 26 | Better Catch | A chance a catch is the next fish up that water holds | A chance a catch becomes the next better fish this water holds. |
| 27 | Salvage | A Token this hero demolishes gives back part of what it cost | Demolishing a bought or built Token gives back this share of its cost. |
| 28 | Build Discount | Foundations and the buildings made on them cost less while this hero is in the guild | Foundations and buildings cost less while this hero is in the guild (at most 50%). |
| 29 | Second Recipe | A station this hero works runs a second chosen recipe beside the first | This hero's station runs a second recipe of your choice alongside the first. |
| 30 | Bonus Drop | A chance a cycle also gives an extra item | A chance a finished cycle also gives an extra item the Token doesn't make. |
| 31 | Convert | Turns some items into others | Uses items from the Bank to make other items. |

## Blessings (shrines)

| # | Effect | Today | Proposed |
|---|---|---|---|
| 32 | Can't Run Out | A chance its work spends none of its charges, so it does not run out | A chance a Token in reach uses no charge, so it lasts longer; at 100% it never runs out. |
| 33 | Echo | A chance a finished cycle repeats at once, for free | A chance a finished cycle repeats at once for free: output and XP again, nothing spent. |
| 34 | Fortune | Every so many finished cycles, the Token gives its rarest drop for certain | Each cycle adds this much toward 100%; at 100% the Token gives its rarest drop. |
| 35 | Valiant | A hero brought down fighting here flees instead of being Defeated, losing nothing | A chance a hero beaten here flees instead of being Defeated, losing nothing. |
| 36 | Wisdom | Heroes working or fighting in its reach share a part of the XP each earns | Heroes working in this reach each get this share of the XP the others earn. |

## Combat

| # | Effect | Today | Proposed |
|---|---|---|---|
| 37 | Accuracy | The hero misses less often | Lowers the hero's chance to miss. |
| 38 | Damage | Every hit lands harder | Adds damage to every hit. |
| 39 | Dodge | Attacks on the hero miss more often | Raises the chance attacks on the hero miss (misses stay between 5% and 40%). |
| 40 | Crit Chance | A higher chance a hit lands double | Raises the chance a hit is a crit, which deals double damage (at most 75%). |
| 41 | Type Damage % | Hits of one damage type land harder | More damage on hits of one damage type. |
| 42 | Type Resistance % | Hits of one damage type hurt less | Less damage taken from one damage type; below zero is a weakness. |
| 43 | Sunder | Takes points off every resistance | Lowers each of the target's resistances, never below zero. |
| 44 | Attack Speed | Each attack comes sooner | Shortens the time between attacks. |
| 45 | Food Healing | A meal heals more in a fight | Changes how much a meal heals during a fight. |
| 46 | Regen | A hero heals faster out of a fight | The hero heals faster outside fights (normally 1 health every 10 s). |
| 47 | Heal on Kill | The hero heals a little on each kill | The hero heals this much health on each kill. |
| 48 | Last Stand | Once a fight, a blow that would defeat the hero leaves them at 1 health | Once a fight, a chance a defeating blow leaves the hero at 1 health instead. |
| 49 | Twin Strike | A chance an attack strikes twice, its arrow or Mote spent once | A chance an attack hits twice, using ammo only once. |
| 50 | Crit After Dodge | After the hero dodges, their next hit is a sure crit | A chance that after a dodge, the hero's next hit is a sure crit. |

## Protection

| # | Effect | Today | Proposed |
|---|---|---|---|
| 51 | Status Immunity | One status cannot land | One named status can't be applied to the hero. |
| 52 | Status Stack Limit | One status builds up fewer stacks | One named status stacks fewer times on the hero. |

*(The palette has 52 rows; the "53" counted earlier included the doc comment
that describes the field. Nothing is missing.)*

## Notes for the owner

- **Camp Reach** is retired and does nothing; the builder could hide it from
  every screen instead of explaining it.
- **Fortune** and **Wisdom** are the two that need a number to make sense;
  their exact sentence above them carries it ("Fortune 10: the rarest drop
  every tenth cycle").
