Status: approved 2026-11-04, **amended 2026-11-24 by the owner's review** ([brief 860](briefs/860_gathering_rework.md); a CMS pack still to come)

# Content roadmap: Farming

*Part of session 2 of [concept_content_roadmap.md](concept_content_roadmap.md). Planning agent's list from the owner's answers, 2026-11-04. Names and rough levels are decided here; times and loads are the ledger's. A script takes each level from [the Cooking list](content_food_and_drink.md).*

**Up for review, 2026-12-16** (content review, every Farming entry on the Art Board; none of this is approved yet):

- **Seeds**: 17 seeds share one brown pile. Proposed: the three-seed drawing recoloured for 15 of them, Potato keeps the pile, and Voidcap Seed becomes Voidcap Spores with its own picture.
- **Looks** for Mint, Mandrake, Moonpetal, Starflower, Emberroot, Voidcap, Flax and the Beeswax Comb, which wear another item's picture or none.
- **Redberry becomes Redcurrant** (fruit, bush, tea): the drawing already fits.
- **Places**: the Herb Garden wears the Greenhouse's picture and the Field wears Farmland's. Banana, Coconut and Cherry Trees rest as an Oak Tree.
- **Cuts**: Ripe Wheat and Wheat Sprout (nothing places them) and the Berry Thicket event (ruling 7 of 2026-11-24).
- **For later reviews**: Turnip and Cabbage each go only into Garden Stew (Cooking). Only the Apple has an Orchard, though ruling 4 wants one per fruit tree; the levels from 81 hold only Voidcap (a later pass).

**The owner's pass over Farming, 2026-12-16**:

- **How Farmland works is ruled anew**: [concept_farmland_lifecycle.md](concept_farmland_lifecycle.md). ⚠️ Overrides points 1 to 4 of "Amended 2026-11-24" below where they clash (an emptied Field no longer replants itself).
- **Agreed, needs art**: the 15 recoloured seeds, Voidcap Spores, Mint, Mandrake, Moonpetal, Starflower, Emberroot, Voidcap, Flax, the Field and the Apple Orchard (a redraw).
- **Redberry keeps its name**, bush included. The Herb Garden splits into one garden per herb.
- **Cut**: Worm, Wild Wheat Patch, Ripe Wheat, Wheat Sprout, the Berry Thicket event. With the Worm goes the recipe Bait from Worm, the Frog's drop and the Worm every crop can give.
- **The Beeswax Comb was cut, then kept** (owner, in chat) with its own picture: a piece of golden honeycomb.
- **The Farmland pack is written** (2026-12-17; 110 entries; writer `.claude/skills/content/mk_farmland.py <out> <workspace.json>`, run it again on the newest workspace). Its check is clean and its gate passes on main since T-1066 (17 Dec). The skill drinks pack was Synced on 17 Dec; the Farmland pack, rebuilt and stamped on that workspace, waits in the CMS inbox since then.
  - **In it**: 8 Fields and 6 herb gardens, 9 bushes, patches, groves and vines, 4 orchards, the 7 forests; 10 new seeds, dropped by their wild plants; the Farmland builds and the Herb Garden go; the Starter Camp gets a Farmland for its Field; Farmland carries the Field tag, so the Well reaches it; 11 Fields, gardens and a bush with no crop in the game yet arrive as Planned, with their seeds.
  - **Two ids stay**: the Field becomes the Wheat Field (`token_wheat_field`) and Wild Lavender the Lavender Garden (`token_wild_lavender`), so code, the world map and the Hall need no change. The board's drafts `token_wheat_field_ripe` and `token_lavender_garden` go when the pack lands.
  - **For the balancer**: today's harvests, times and XP are kept, with 1 seed a Field and 3 for the rest. The gate says Farming then runs 2 to 3 times slower than its curve, since a Field no longer sows itself.
  - **After the director's trial in the game** (2026-12-17): the Cherry, Lemon and Orange Trees fruit again only while their own Orchard stands, as the Apple Tree does, so a new map lays them as Orchards. ⚠️ A tree already standing without an Orchard in an older save would stay bare.
  - **Every planting is listed from the first Farmland** (content agent's call): its Farming level and its seeds are the gate, and the far fruits' seeds come from their wild plants in ring 3. Nothing more locks them.
  - **Herbs places ask for Farming** (owner, 2026-12-17): the world map's Herbs line and the Wetland ask for Farming, the skill that picks them. Alchemy has no places of its own on the map; it is done at home. The Alchemy star Wild Herbs stays in Alchemy, since herbs feed it. In the pack as one change to the world tables (110 entries now): the Herbs line's skill is Farming, the Wetland's Alchemy hero counts as a second farmer, and no place specialises in Alchemy (content agent's call, since such a place would have nothing extra to give). ⚠️ A Farming speciality still adds only from the Crops line, never a herb.
- **Second look, same day: the Farmland list is agreed**, with one change: bananas, coconuts and pineapples grow in **Groves**, worked like bushes. The Banana Tree, Banana Orchard and Coconut Orchard go.
- **Fewer fruit and vegetables, more herbs** (owner): "Likely we will be cutting some fruits and vegetables later on, and creating more Herbs. We'll need a variety of Herbs for potions and other magic skills." The content agent's first suggestion, not ruled: cut **Celery, Turnip, Cabbage** (one dish each: Mirepoix takes Leek, Garden Stew takes Garlic and Tomato, so no dish is lost) and **Blueberry, Peach, Raspberry, Lime** (seven pies and drinks go with them; the Watermelon Cooler takes Lemon). That frees levels 16, 22, 42, 43, 44, 47 and 54, where herbs are thinnest (none from 41 to 59).
- **Pack** `2026-12-16-farming-review` (33 entries) waits in the CMS: the cuts, the three Groves and Voidcap Spores. Pickpocketing a Frog gives Lavender in the Worm's place.
- **No verdict**: Sage and Nightshade (Alchemy's review takes them). The other fruit, trees and bushes look right.

## The owner's rulings (2026-11-04)

- **A crop's Farming level matches its first Cooking recipe**, as with fish. **"Try and keep one unlock per level."** Where two would share a level, one comes a level or two sooner.
- **No tool**: progress is "crop levels and places, it'll have a variety of buildings to boost production."
- **Animal goods stay enemy drops**: Beef, Milk, Chicken, Eggs. "I'll think about what to do about Wool."
- **"I think we'll have quite a few herbs for alchemy."**
- **Kept**: Fields grow long, then give a load of harvests; the player picks the crop; Farming owns all planting.

## Unlocks

**One unlock per level** (owner, 2026-11-04), including the fruit trees and bushes. A planted unlock comes from its seed; wild ones also stand in places on the world map. Crop levels sit at or just before the first recipe that uses them, so a cook is never left waiting.

*This list (38 rows) now lives in the [content catalogue](content_catalogue.json); see it on the [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za), filtered to Farming. The rulings and reasoning stay on this page.*

**38 unlocks, 61 levels open** for anything later. Open: 7, 8, 10, 11, 13, 17, 18, 21, 23, 25, 26, 28, 29, 31, 33, 34, 36, 37, 38, 39, 45, 46, 48, 49, 50, 53, 55, 57, 58, 59, 61, 62, 63, 64, 67, 68, 70, 71, 72, 73, 74, 78, 79, 81, 82, 83, 84, 85, 86, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99.

Tree and bush pictures are drawn (`tree_apple`, `tree_cherry`, `bush_blue` and so on); the fruit trees here are the ones you have: Apple, Cherry, Lemon, Peach, Lime, Orange, Banana, Coconut. Fields use your shared growing picture, with a ripe picture per crop to draw or adapt. Pear, Plum or others aren't in the art, so aren't listed.

## Herbs

**Eight, in the catalogue** ([Alchemy](content_alchemy.md)): grown in Herb Gardens, or wild in fitting places.

## Buildings that boost production

From [Construction](content_construction.md): **Well** (shorter growth), **Composter** (bigger loads), **Beehive** (honey, doubling), **Windmill** (Flour), and the **Farmstead** with its Barn, Greenhouse and Manor Farm. Which others to add is open.

## What this changes

- ⚠️ **Sickles go**: Fields, Herb Gardens and Ripe Wheat ask for one today (`needsTool`), and those five Tokens drop that need. Redberry Bushes and Apple Trees already need no tool.
- **Today's Cow Pasture** stays as a lure; **Chicken Coop** on [Construction's open links](content_construction.md) isn't needed for now, and [Cooking](content_food_and_drink.md)'s pasture notes change.
- **Wool drops from a Sheep enemy** (owner, 2026-11-22, once Taming was cut): a level 1 Sheep from a Sheep Pasture camp in Highland lands, with a rare Pasture Map that builds one, as the Cow has. [Tailor](content_tailor.md)'s tier 2 and the Sail use it. Pack `2026-11-22-sheep-wool`.
- **Milk as an enemy drop**: Butter and Cheese rely on it; the enemy session gives it a source.
- **Seaweed**: the Composter could take it; otherwise it needs another user.

## Building it (2026-11-21, content agent)

The Sickle goes first (pack `2026-11-21-farming-no-sickle`). **The levels come with the new crops**, not before: alone, Wheat at 4 and Lavender at 5 leave a new hero nothing to train on until Potato (2) and Flax (3) exist, and the pack gate blocks it. The new crops come with the recipes that use them (Cooking, Tailor), so no crop arrives without a job.
- **The crops came with Cooking** (pack `2026-11-21-cooking-and-crops`): Potato to Voidcap, each a Field recipe from its seed, on the plan's levels with the bushes and trees. A Bird Nest can hold every new seed, Potato's always, so the first seed of each crop is a nest away; harvests keep seeds back after that. Flax waits for Tailor; the herb gardens for Alchemy.

## Amended 2026-11-24: Farming review (owner)

*The owner's review of the gathering skills, after Fishing, Mining and Forestry. Replaces the lines it
clashes with above and in [concept_skill_loops.md](concept_skill_loops.md) "Farming".*

1. **A ripe Field is harvested out by chance**: each harvest cycle has a chance to finish it (Wheat
   about 1 in 10, keeping today's average load), **no counter**; the last cycle replants. The
   **Composter** now lowers that chance (a bigger harvest on average) instead of adding to a count.
2. **Seeds stay for Fields**: each replant spends a seed of the picked crop; with none, the Field
   waits with its yellow '!'. Harvests give some seeds back. (Forestry dropped its seedlings; Farming
   keeps them as its own loop.)
3. **Farmland, Farming's gathering foundation, becomes a Field, an Orchard, a Herb Garden or a Forest (owner 2026-11-25, no Nursery)**
   ([concept_gathering_foundations.md](concept_gathering_foundations.md)). The supports (Well,
   Composter, Beehive, Windmill) stay on today's Foundations.
4. **Orchards follow Forests**: an Orchard plants a few fruit trees of its kind and refruits its own;
   fruit trees are picked, not felled (picked empty, they rest and fruit again). No boost to other
   trees, no seedling per tree ([content_mining_forestry.md](content_mining_forestry.md) "Forests are
   tree spawners").
5. **The supports stay** (owner: Farming's progress is crops, places and buildings that boost
   production): Well (faster growth, to the floor), Composter (bigger harvests), Beehive (a chance of
   bonus crops or seeds; honey and wax), Windmill (mills grain).
6. **Grow time stays 1 to 2 hours** per crop (Wheat about 1 hour).
7. **No special Farming event Tokens for now.**

