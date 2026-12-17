Status: briefed (approved 2026-12-16; [brief 1260](briefs/1260_farmland_lifecycle.md))

# Farmland: what grows on it, and for how long

*Owner, 2026-12-16, after the Farming review (content agent). Ruled in chat, then filled in by multiple choice. Replaces the building and replanting parts of [content_farming.md](content_farming.md), [concept_skill_loops.md](concept_skill_loops.md) "Farming" and point 7 of [concept_gathering_foundations.md](concept_gathering_foundations.md) for Farmland.*

> "I want to buy a Farmland foundation, select the recipe, and then have either the Field or Orchard grow from that." (owner)

## The owner's rulings

1. **Buy Farmland, pick a recipe, it grows.** Picking takes the seeds from the Bank and growing starts at once. No hero plants and nobody builds.
2. **Growing is long and needs no hero.** The Farmland shows a shared Growing picture until it is done.
3. **What it becomes is one of three kinds**:

| Kind | Once grown | Afterwards |
|---|---|---|
| **Field** ("Wheat Field") | A Farming hero harvests it in a few quick goes, a lot at a time | Turns back into Farmland by itself |
| **Patch, Grove or Bush** ("Redberry Bush", "Banana Grove") | One Token that can be worked again and again, refreshing as the wild one does | Stays |
| **Orchard or Forest** ("Apple Orchard") | Spawns its trees and keeps them refreshed | Stays |

4. **An emptied Field waits for the player.** It is plain Farmland again and grows nothing until a recipe is picked.
5. **Forests follow the same rule as Orchards**: the long growing time instead of today's 30-second build.
6. **Clearing** an Orchard or a Forest gives the Farmland back, ready to plant. Its trees stay on the mat (owner, 2026-12-17).
7. **Herb gardens are named by their herb** ("Lavender Garden") and work like Fields. The general Herb Garden goes.

## What goes where (content agent)

- **Fields**: Potato, Flax, Wheat, Carrot, Onion, Celery, Leek, Turnip, Cabbage, Garlic, Tomato, Corn, Emberroot, Voidcap.
- **Herb gardens** (as Fields): Lavender, Mint, Sage, Rose, Nightshade, Mandrake, Moonpetal, Starflower, and since the Alchemy review Chamomile, Foxglove, Wolfsbane, Frostfern, Ghost Orchid and Dragon's Tongue.
- **Patches, Groves and Bushes**: Redberry, Blackberry, Grapevine, Blueberry, Strawberry, Raspberry, Watermelon; the **Banana, Coconut and Pineapple Groves** (owner, 2026-12-16: they are worked like bushes, with no Orchard); and Forestry's Bamboo Grove.
- **Orchards**: Apple, Cherry, Lemon, Peach, Lime, Orange.
- ⚠️ **This list will shrink**: the owner expects to cut some fruit and vegetables and add herbs (2026-12-16). Nothing in the build may depend on how many there are.
- **Forests**: the seven woods, as now.

## Details (content agent's calls, approved with the rest 2026-12-16)

- **Clearing a Patch, Grove or Bush** gives the Farmland back too, as for Orchards.
- **The recipe is a Farming one** at the plant's own level, Forests at their wood's Forestry level. Construction loses these builds and their XP.
- **Cost is the plant's seeds only**; the wood and stone in today's Field and Herb Garden go.
- **Wild plants stay** out in the world, and are where a plant's first seeds come from. **A wild field or orchard is the same Token as the grown one** (owner, 2026-12-16): wild lavender is a Lavender Garden. Not standing on Farmland, a wild Field grows back where it is after its harvest (content agent's default).
- **A ripe Field waits for ever**, as now. Nothing spoils.
- **Boosts stay**: the Well shortens growing (now for all three kinds), the Composter makes a harvest bigger.
- **The Starter Camp's Field** becomes a Farmland.

## What today's game does instead

A Construction hero turns Farmland into an empty Field, the player picks a crop on it, it grows without a hero, a Farming hero harvests it, and the last harvest sows the same crop again for ever. It never becomes Farmland again. Orchards, Forests and the Grapevine are 30-second builds with no growing time. Only the Apple has an Orchard.

So it already has: the growing clock, the harvest, the spawners, the wild bushes that refresh. New: growing on the Farmland itself, a Field ending as Farmland, clearing back to Farmland, and a growing time for the other two kinds.

## Pictures

- **Farmland** and **Growing Farmland**: the game shows the ploughed rows (`t_farmland`) and the planted box (`t_garden`) today. The owner redraws them as a pair.
- **Ripe Fields and gardens**: 22. Wheat and Lavender are drawn; every other crop wears one of those two today.
- **Orchards**: 6. Apple needs a redraw (owner's verdict), five are new.
- **Patches, Bushes and Groves**: all drawn except the Coconut and Bamboo Groves.
- **Seeds**: drawn but unused for Redberry, Blackberry, Blueberry, Strawberry, Raspberry, Watermelon, Cherry, Lemon, Lime, Orange and Banana, with a pit (Peach) and a Pineapple shoot. They become items. Coconut is planted from a Coconut.

## For the balancer

- ⚠️ **Fields stop replanting themselves**, so a Field gives one harvest per visit instead of one every hour or two while the player is away. Each harvest has to be worth much more, or crops fall far behind Orchards and Bushes.
- Growing times for the three kinds, seeds per planting, and how soon the first Forest and Orchard come. The Starter Camp already has an Oak Forest, so wood is not held up at the start.
- Construction's early levels lose the Farmland builds.
