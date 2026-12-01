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
| **carries** | consumables: food, drinks, potions, elixirs, ammo, bait | holds, packs |
| **defeat / defeated** | beating an enemy; a hero beaten is Defeated | kill (so "Heal on Defeat", "XP per defeat") |
| **Idle** | a hero with no task (the one idle word) | needs a job, at the Guild Hall |

## Numbers

- **Verb first, then what, then the number**: "Increases Forestry node loot
  by 20% per cycle." "Decreases the chance to be caught by 10 points."
- **increases / decreases / reduces**, never raises, lowers, more, less,
  boosts.
- **"reduces … to X"** when the result is known ("Reduces Guild Hall cycle
  time to 54 s"), else "by 10%".
- Percent chances: "a 10% chance to …". Points (adding to a chance): "by 10
  points".
- **Be specific**: name the skill, node, item, kind or task the effect
  touches ("Cooking recipes consume fewer Wheat"), never "a Token", "an
  input" or "a little".

## Capitals

Capitalised: screens and places (Guild Hall, Bank, Shop, Atlas,
Encyclopedia, Guidebook, Settings), skills (Forestry), named things (Oak
Tree, Wheat Field, Copper Sword), effect and status names (Speed, Venom),
**Rare Loot**, **Defeated**, **Idle**. Lowercase: node, building, enemy,
event, loot, task, cycle, cycle time, hero, recipe, prayer, crop.

## Effect lines

Each effect shows **one specific line**, generated from the effect, its
target and its number, in these words ("Increases Forestry node loot by 20%
per cycle."). There is no second explanation line. Hovering the effect's
name shows its one-line **definition** (`docs/active/effect_explanations.md`).
