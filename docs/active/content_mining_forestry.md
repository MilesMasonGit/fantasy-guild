Status: approved 2026-11-04, **Mining and Forestry amended 2026-11-24 by the owner's review** ([brief 860](briefs/860_gathering_rework.md); a CMS pack still to come)

# Content roadmap: Mining and Forestry Tokens

*Mining is open again in the full content review (owner, 2026-12-16; [the rules](../reference/CONTENT_PHILOSOPHY.md)). The proposals are in [content_drafts.json](content_drafts.json).*

**The owner's first pass over Mining, 2026-12-16:**

- **Looks right**: the seven ores and their veins, Coal, Clay, Quartz, Stone, Marble, Basalt and their nodes, the six uncut gems, the Fallen Star.
- **Salt and the Salt Deposit (level 25) join**; Salt goes into Cheese and Boiled Egg. A use in magic is decided with Alchemy, Summoning and Enchanting.
- **Emberstone is cut** (an idea for level 75; don't bring it back).
- **Bones come from enemies and Red Scale from Red Dragons.** The Fossil Bed stays and gives a mix of bones, scales and fossils; new kinds of fossil and bone come in a later pass. For Combat's review: the Red Dragon is level 88, but Dragonscale is made at Crafting 81.
- **No more rusty items, and no Scrap Heap**: they leave with the opening pack (T-785), since Limes's lessons still name them (T-786).
- **New art**: the Geode, the Fossil Bed, the three comets, and every map (below).
- **Maps, undecided**: all 32 map items show a Token's 64 px picture. Either they get 32 px pictures of their own, or the game gains "large items" shown at a bigger size, because maps are special. The owner decides later; nothing is built for it until then.
- **Empty levels 71 to 79 and 91 to 98** wait for a later pass.

*Part of the gathering sessions of [concept_content_roadmap.md](concept_content_roadmap.md). From the owner's picks, 2026-11-04. Levels are the planning agent's and rough; yields and timings are the ledger's.*

## The owner's rulings (2026-11-04)

"Forestry doesn't really have an item chain progression like the others... Same with Mining. For these, I think we could try coming up with some creative tokens to practice these skills on. They have big gaps between tiers, and we could put a couple interesting resources in there, such as Clay and Quartz for Mining."

**Picked**: Clay, Quartz, Geode, Fallen Star, Fossil Bed; Hollow Tree, Driftwood Logjam (the owner's idea), Giant Mushroom, Bamboo Grove. **One Geode gives all the gems.** Metals and woods stay on their 20-level tiers. Tokens don't use up a recipe level.

**Bold** names are new. Art: H have, A adapt, N new.

## Mining

*This list (14 rows) now lives in the [content catalogue](content_catalogue.json); see it on the [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za), filtered to Mining and Forestry. The rulings and reasoning stay on this page.*

**Stone**: three tiers, Stone, Marble and Basalt (owner, 2026-11-04; [Construction](content_construction.md)). Granite and Sandstone are cut or go to another skill.

## Forestry

**Better trees need better axes** (owner, 2026-11-05), as better metals need better picks: Copper for Oak and Fir, Iron for Birch and Maple, Mythril for Cedar, Adamantine for Mahogany, Darkmetal for Ebony.

*This list (11 rows) now lives in the [content catalogue](content_catalogue.json); see it on the [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za), filtered to Mining and Forestry. The rulings and reasoning stay on this page.*

**Forestry up for review, 2026-12-16** (the content review, Forestry after Mining). All 37 entries and the seven Forests are on the board; proposals are in [content_drafts.json](content_drafts.json), none approved yet:

- **Feather** has finished art already; the plan said it was still to draw.
- **Bird Nest** breaks into a few Feathers (ruled 2026-11-21, never carried into the plan).
- **Bamboo** also goes into the Silver Arrow, in place of Fir Wood, since a Fine Fishing Rod is only made once.
- **Cedar Forest** gets a clump of cedars; today it shows one tree.
- **Mahogany Seedling** gets a look of its own; today it nearly matches the Cedar Seedling.

For other reviews: the Adept staffs (Enchanting 24 to 28) need Birch Wood, which opens at Forestry 30; the five logging buildings share one picture (Construction).

**The owner's pass over Forestry, 2026-12-16** (the seven Forests and the Quarry still to come: the board had filed them under Construction):

- **Looks right**: all seven woods and seedlings, every tree but Cedar, Bird Nest (breaks into Feathers), Feather.
- **Agreed, waiting for art**: Bamboo, Bamboo Grove, Mushroom, Giant Mushroom; from Mining, Salt, Salt Deposit, Geode, Fossil Bed and the three comets.
- **The Hollow Tree is cut**: "Not needed. We'll have a Chicken enemy for early feathers." The Chicken is planned at level 2, so it has to land before the first arrows do.
- **The Fallen Maple is cut** (the event and its Token). It was Forestry's only live event.
- **The Driftwood Logjam** "should just produce Driftwood and other junk fishing items." Proposed: Driftwood (into Charcoal), Old Boot (into Leather), Tangled Net (into String). Whether ordinary fishing pulls junk too is for the Fishing review.
- **Stumps**: the owner's 64 px stumps replace the 32 px ones (T-1048); Cedar has no 64 px stump yet.
- **Cedar Forest** needs a 64 px picture; today's is one tree at 128 px. The Cedar Tree already shows its 64 px file.

**Settled after that, 2026-12-16** (pack `2026-12-16-mining-forestry-review`, accepted and Synced the same day, `45cc8b9e9`):

- **Looks right**: the Oak, Fir, Birch, Maple, Mahogany and Ebony Forests, the Cedar Tree, the new stumps. **Needs art**: Cedar Forest, Driftwood Logjam, Old Boot.
- **Driftwood** has its picture already (`i_wood_drift`).
- **No Tangled Net**: "Should be a different kind of junk, I don't want it to seem useful as a net." Proposed instead: a Cracked Pot, ground down for Clay.
- **Quarries name their stone**: "needs to specify the kind of Quarry. Either Stone Quarry, or Marble Quarry etc. These will be the equivalent of Stone Outcrops, that the player can build." Proposed: Stone Quarry (today's), Marble Quarry (Construction 46) and Basalt Quarry (Construction 86).
- **The rest, agreed 2026-12-16** (pack `2026-12-16-fishing-review`): the Silver Arrow, Boiled Egg and Adept Wand recipes, the three cut blocks' pictures, the spare Adamantine Ore Vein's cut, the Stone, Marble and Basalt Quarries and the Cracked Pot. Cheese takes Salt once Salt is live. Bones and Red Scale come from enemies first, which waits for the Combat review.
- A Bird Nest can give Feathers only once Feathers are live, since a live item can't give a planned one.
- For the balancer: the Fossil Bed's new Lizard and Blue Scales copy the Red Scale's 30 %.

## What this changes

- **Metals and woods move to the 20-level tiers**: today's veins and trees ask for 15, 30, 45, 60, 75 and 90 (world tables and CMS, T-294).
- **Silk** stays with spiders (enemy session). **Mushrooms** go to Alchemy's and Cooking's lists when those sessions take them up.
- **One Geode for all gems**: it opens at 15, so ⚠️ a Diamond can come very early by luck, and Crafting's and Enchanting's gem levels have to allow that. Rare enough that the ledger treats it as a bonus.
- **Late Forestry has no special Tokens** after level 35.
- **Trees change**: every tree asks for a copper axe today, or none. The higher trees move up to the axes above, and the game can already ask for that.
- **New behaviours** (a burst, a rich one-off, standing on water, a tiny fast yield) are Token rules. Which exist today hasn't been checked; each needs checking when it's briefed.

## Amended 2026-11-21 (content agent, building T-624)

- **A vein asks the pickaxe of the metal before its own**, not its own: a Mythril Vein that asked the Mythril Pickaxe would need mythril to get mythril, a loop the pack gate caught. Copper, Coal, Stone, Clay, Quartz and Iron: Copper Pickaxe; Silver and Mythril: Iron; Gold and Adamantine: Mythril; Darkmetal: Adamantine. The Darkmetal Pickaxe opens Basalt and the Fossil Bed when they come. Trees keep the owner's axe list (2026-11-05), which has no loop.
- **Adamantine, not Adamantium**: the pickaxe and the vein take the ore's name (ids unchanged).

## Amended 2026-11-24: Mining review (owner)

*The owner's review of the gathering skills, after Fishing ([content_fishing.md](content_fishing.md)).
Replaces the lines it clashes with above and in [concept_skill_loops.md](concept_skill_loops.md)
"Mining" (the count of about 5 ore).*

1. **A vein goes to rest by chance**: each cycle has a chance the vein empties (Copper about 1 in 5,
   keeping today's average), **no counter**; the rest and the refill all at once stay. Nothing counts
   down on the mat (playmat declutter §15); a resting vein shows its resting look.
2. **The pickaxe gate stays**: each ore asks the pickaxe of the tier below (21 Nov); a better pick is
   also faster (730 D6). Fishing's kind-only rule is Fishing's own.
3. **Veins stay put**: they come from the map (or an Excavation) and never drift like fishing spots.
4. **Excavation, Mining's gathering foundation, digs a new vein**
   ([concept_gathering_foundations.md](concept_gathering_foundations.md)). Building it needs an
   **Ore Prospecting Map** for that ore (one item per ore, spent on the build): a **rare drop from
   mining that ore**, or from other sources (a Rock Golem's drops). Any Region; **as many as the
   Token cap allows**. Mines and Minecarts stay on today's Foundations.
5. **Geode, Fallen Star and Fossil Bed are rich event nodes**: they land now and then like the Fish
   Shoal, give a rich rush, and go when worked out ([content_events.md](content_events.md)). Clay and
   Quartz are ordinary veins.

## Amended 2026-11-24: Forestry review (owner)

*Replaces the lines it clashes with above and in [concept_skill_loops.md](concept_skill_loops.md)
"Forestry" (logs per tree as a count; a seedling per new Sapling).*

1. **A tree is felled by chance**: each chop has a chance it becomes a Stump (an Oak about 1 in 5,
   keeping today's average of 5 logs), **no counter**.
2. **The axe gate stays** (5 Nov): Copper for Oak and Fir, Iron for Birch and Maple, Mythril for
   Cedar, Adamantine for Mahogany, Darkmetal for Ebony; a better axe is also faster.
3. **Farmland becomes a Forest** (owner 2026-11-25: no Nursery; Farmland on grass builds Forests as well as Fields) of a chosen species, paid in that
   species' seeds as a Forest is today
   ([concept_gathering_foundations.md](concept_gathering_foundations.md)). Wild Forests on the map stay.
4. **No seedling per Sapling**: a Forest in reach regrows Stumps and plants Saplings for free; the
   seeds are paid once, to build the Forest. ⚠️ Overturns 2026-10-22 and 2026-10-24 ("a Stump spends
   one seedling", "every new Sapling costs one seedling").
5. **A Stump with no Forest of its kind in reach still never regrows** (kept); it can be demolished.
6. **Hollow Tree, Driftwood Logjam, Giant Mushroom and Bamboo Grove are rich event nodes**: they land
   now and then, give a rich rush, and go when worked out ([content_events.md](content_events.md)).

### Forests are tree spawners (owner, 2026-11-24, same review)

*Replaces "Forests speed up nearby regrowth", "Forests stack fully, down to a floor" and the 2026-10-22
"a Forest both plants and regrows" mechanics in [concept_skill_loops.md](concept_skill_loops.md); "less
complicated" (owner).*

7. **A Forest is a tree spawner**: it plants **a few trees of its species** within its reach (about 4
   or 5, per species in the CMS), and **regrows the trees it spawned**: its own Stumps come back on
   their own. **No speed boost to other trees, no stacking, no floor.** Spawned trees count toward the
   Token cap (T-102).
8. **Every tree a Region starts with belongs to one of its wild Forests**: one rule for all trees.
9. **Regrow time is fixed per species** (an Oak about 5 minutes, felled to harvestable), **and can be
   shortened by later upgrades** (a Guild Hall star or a Forestry building, to be designed). **The first is the Hall star Green Thumb** (owner 2026-11-24): its Grow Time shortens a Forest's own regrowth (T-698).
10. **A demolished Forest's trees stay** as lone trees; once felled, their Stumps never regrow (point 5;
    clear them with Demolish).

**The pack** (content agent, 2026-11-24; `2026-11-24-forests-own-trees`, 23 entries, lands with brief
860 R2's code): each Forest plants **5 trees for Oak, Fir and Birch, 4 for Maple, Cedar, Mahogany and
Ebony** (the slower woods a little fewer); no seedling upkeep, no Growth boost (the eight Growth
effects go), and its Stumps regrow free at today's times (Oak 5 minutes, up to 10 for the late woods).
The Apple Orchard keeps its 2 Apple Trees, free, which fruit again while it stands.

