# Terms: the words players read

*The standard vocabulary for every player-facing line: UI labels, effect
lines, tooltips, banners, Limes, the Guidebook. Owner interview 2026-12-01,
from the review of the drafted effect explanations. A builder or writer
uses these words and no synonyms. Code and CMS names may differ (the code
says Token, charges, lap); only what the player reads follows this page.
Voice and tone: `docs/active/concept_tone_and_world.md`.*

## Things on the mat

| Say | Means | Never say |
|---|---|---|
| **node** | a piece heroes gather from: a tree, vein, Field, fishing spot, bush | Token, resource, tile |
| **building** | a piece that is built or bought: a station, camp, shrine, Foundation, the Guild Hall | Token, structure |
| **enemy** | a foe on the mat, from a camp | monster, mob |
| **event** | a piece that arrives for a while and leaves | — |
| (the kind's own name) | when one is meant: an Oak Tree, the Smithy | — |

**"Token" never appears in player text** (it stays the code's and the CMS's
word). The mat's Search reads Heroes, Nodes, Buildings, Enemies, Items.

## Work

| Say | Means | Never say |
|---|---|---|
| **task** | what a hero does at a node or building: "a Forestry task" | job (except "Idle"), work order |
| **cycle** | one finished round of a task | turn, tick, action |
| **cycle time** | how long one cycle takes | work time, duration |
| **works** (verb) | "Aela works the Oak Tree" | gathers, harvests (as a general verb) |
| the task by building kind | **recipe** (making stations), **prayer** (shrine), **crop** (Field), **building** (Foundation), **research** (Laboratory), **heist** (Hideout), **summon** (Summoning Circle), **catch** (fishing spot) | "recipe" for all of them |

**The Guild Hall has a cycle too** (its passive loot arrives once a cycle):
never "lap". The Lap Speed effect is renamed (proposed: **Hall Speed**).

## What things give and take

| Say | Means | Never say |
|---|---|---|
| **loot** | everything a cycle or a defeated enemy gives | output, drops, yield (as a noun), finds |
| **Rare Loot** | the rare table and what it gives | rare finds, rare drops |
| **makes** | what a recipe produces: "the Smithy makes a Copper Sword" | loots |
| **consumes** | items used up by a recipe, bait, ammo, food, drinks | spends, uses, eats |
| **Bank** | where the guild's items are | inventory, storage |

## Running out and coming back

**Pending the node lifecycle session** (owner 2026-12-01: the game has
partly moved away from charges with no settled replacement). Until then:
a node **depletes** when it runs out and **recharges** when it comes back
(a vein refills, a Stump regrows); a Field "can be **harvested** N more
times". Never "charges" in player text. Lines that depend on this are
marked *(lifecycle)* and are rewritten after that session.

## Heroes and fighting

| Say | Means | Never say |
|---|---|---|
| **hero** | a guild member | adventurer, unit, worker |
| **equips** | gear in a slot: weapons, armour, tools, trinkets | wears, holds |
| **carries** | consumables: food, drinks, ammo, bait | holds, packs |
| **Drink** | every drinkable, and its slot. "Potion" and "Elixir" are only names of items (a Healing Potion is a Drink) | potion, elixir, brew (as a kind) |
| **defeat / defeated** | beating an enemy; a hero beaten is Defeated | kill (so "Heal on Defeat", "XP per defeat") |
| **Idle** | a hero with no task (the one idle word) | needs a job, at the Guild Hall |
| **HP** | a hero's or enemy's life total: "Restores 14 HP", "Used when HP drops below 25%" | health, hit points, life |

## Numbers

- **Time** (owner 2026-12-06, T-913; settles T-488): anything ticking or on a bar reads compact (`4m 57s`, `34s`, `2.5s`); sentences and item lines read "54 s", "2 min". Never the clock spelling (`2:10`).

- **Verb first, then what, then the number**: "Increases Forestry node loot
  by 20% per cycle." "Decreases the chance to be caught by 10 points."
- **increases / decreases / reduces**, never raises, lowers, more, less,
  boosts.
- **"reduces … to X"** when the result is known ("Reduces Guild Hall cycle
  time to 54 s"), else "by 10%".
- Percent chances: "10% chance to …" (no "a": lines are clipped). Points
  (adding to a chance): "by 10 points".
- **Be specific**: name the skill, node, item, kind or task the effect
  touches ("Cooking recipes consume fewer Wheat"), never "a Token", "an
  input" or "a little".
- **Times**: short units after a space: "54 s", "2 min", "1 h"; mixed,
  "1 min 30 s". Counted lengths in words: "for one cycle", "for 3 cycles",
  "for one fight". Never "54s", "2m" or "54 seconds".
- **Words in lines, signs only on badges**: a line says increases,
  decreases, twice, ten times. A badge or chip with no room for a sentence
  may read "XP +10%". Never "×", never a bare minus in a sentence.

## Capitals

Capitalised: screens and places (Guild Hall, Bank, Shop, Atlas,
Encyclopedia, Guidebook, Settings), skills (Forestry), named things (Oak
Tree, Wheat Field, Copper Sword), effect and status names (Speed, Venom),
**Rare Loot**, **Defeated**, **Idle**. Lowercase: node, building, enemy,
event, loot, task, cycle, cycle time, hero, recipe, prayer, crop.

## Item lines

*Owner interview 2026-12-01 (writer). What an item shows on hover and in its
drawer, in this order. All of it is generated; nothing is hand-written.*

1. **Name, count, coin worth.**
2. **Type word**: "Drink", "Sword", "Ore", "Tier 3 Fishing tool".
3. **Slot line** (gear and consumables only): where it goes.
4. **Used line**: where and when the item works, opening "Used" (a weapon
   names its combat style instead). The owner approved these on the review
   page, 2026-12-01:

   | Kind | Slot line | Used line |
   |---|---|---|
   | Drink (potions and elixirs are Drinks) | Carried one at a time in the Drink slot. | Used in tasks. / Used in Forestry tasks. / Used in combat. Then: Lasts 5 cycles. / Lasts one fight. |
   | Food | Carried in the Food slot. | Used when HP drops below 25%. Then: Restores 14 HP. |
   | Weapon | Equipped in the Hand slot. | Uses Melee combat style. |
   | Armour, trinket | Equipped in the {slot} slot. | Used in combat. (A work trinket: Used in Forestry tasks.) |
   | Tool | none | Used in Fishing tasks. (No list of nodes.) |
   | Material (a Map and an Oak Plank alike) | none | none: owner, "Materials have many uses, and the encyclopedia teaches exactly what" |

5. **Effect lines** (next section).

**Items have no description and no flavour text** (owner: "No descriptions
at all", "No flavour text, just the effect"). An item explains itself by
the lines above. What an ingredient goes into is the Encyclopedia's job
(owner: a Map is "no different than an Oak Plank. If the player needs to
know what it is used for, they will go to the encyclopedia entry"). Nodes,
buildings and Hall stars are not covered by this ruling yet.

## Effect lines

*Owner interview 2026-12-01 (writer), on top of the approved list
(`docs/active/effect_explanations.md`).*

- **One specific line per effect**, generated from the effect, its target
  and its number. No second explanation line.
- **Clipped, with a full stop**: drop "the" and "a" where the line still
  reads. "Hero heals 5 HP." "10% chance a Forestry cycle gives all its loot
  twice." "Increases hero's damage by 2 per hit."
- **Who**: the hero with the item is "hero" ("Increases hero's damage");
  guild-wide effects say "every hero"; buildings and shrines say "in reach".
- **No moment inside a line.** When an item works is its Used line. An
  effect with a moment of its own gets a **moment line** right above it, in
  the same "Used ..." form, and the effect line says only what happens:

  > Used on defeat
  > Hero heals 5 HP.

  Moment lines: Used when a fight starts, Used on hit, Used when hit, Used
  on defeat, Used after a dodge, Used on a defeating blow, Used when HP
  drops below 30%, Used on a finished cycle, Used every 10 s. Effects with no moment of
  their own sit directly under the item's Used line.
- **A named status**: name it with how long it lasts, then its own line,
  indented:

  > Gives hero Merry for one cycle.
  > Merry: Increases XP from hero's tasks by 10%.

- **Order on an item**: benefits, then statuses it gives, then drawbacks
  (a decrease, a chance to break).
- **Conditions close the line; limits stay on hover**: "Increases hero's
  damage by 10% with Melee." A ceiling or normal value ("at most 80% sooner
  in total") is in the definition only.
- **Hover definition** (hovering the effect's or status's name): what the
  effect is anywhere. One short phrase, no target, never the item's number;
  it may hold the effect's ceiling or normal value. An effect whose line
  already says everything (Regen) has no definition. The same text wherever
  the name is hovered.
- **What is hovered in a line**: the **key noun only**, one marked phrase
  per line ("cycle time", "loot", "Rare Loot", "damage"); the hover reads
  "Speed: Shorter cycle time." In a status line the status's name (Merry)
  is the target. Never the verb as well.
- **Short tags** (a Guild Hall star's tag, a badge, a chip): effect name,
  signed number, then what it touches: "Heal on Defeat +2 · Melee", "Speed
  +5% · Mining". The full clipped line shows beneath or on hover. Never
  "Token".
