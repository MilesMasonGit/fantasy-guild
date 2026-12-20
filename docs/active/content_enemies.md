Status: approved 2026-11-25 (pack `2026-11-26-enemy-roster` staged 2026-11-26: five enemies Live for Rule 1, twenty Planned; the new materials still need a job or a cut)

# Enemies: the roster up the tiers

*Owner interview 2026-11-25 (planning agent, standing in for the content agent): the "enemies
session" the content roadmap has waited on since 4 Nov. The content agent turns this into catalogue
entries and the CMS pack (T-663 for steal tables, T-706 for the roster). Levels, stats, drop
amounts and chances are the ledger's; enemy kinds and styles follow brief 740.*

## Drops review (2026-12-20)

The owner: "creating enemies based off drops we need to provide. Dragons are a good example, as they are the primary source of Dragonscales and Dragon Bones. Another example would be Chickens and Eggs." This is the list of items that need an enemy as their source, read from the board after the cuts; enemies are added from it next.

**Needed, and no enemy in the game drops it yet**

| Item | Who uses it | Planned source |
|---|---|---|
| Feather | 22 recipes, levels 3 to 89: every arrow and bolt, Feathered Hat, Apprentice's Cape, two elixirs, Fly Lure | Chicken (2), Planned, no camp |
| Raw Chicken | Roast Chicken, Chicken Soup, Honey Chicken (Cooking 39 to 55) | Chicken |
| Egg | Omelette, Carrot Cake, Pancakes (Cooking 9 to 46) | Chicken |
| Silk | Silk Cloth (Tailor 40) and the eight Silk pieces | Spider (20), Planned, no camp |
| Green, Blue, Red, Black Scale | the four Dragonscale sets, three elixirs, two blessings, the Dragon Bow | the twelve dragons, drafted |
| Dragon Bones | nothing yet: a new item, the owner's | dragons |

**Dropped today, but only by early enemies while recipes need it far later**

| Item | Dropped by | Needed up to |
|---|---|---|
| Leather | Cow (1), Wolf (4) | Crafting 33 directly, then Hard and Studded Leather into the 40s |
| Bones | Cow, Sheep, Goblin, Wolves, Void Beast | Wolf Hood 12, Elixir of Valor 18, the Composter |
| Raw Beef | Cow (1) | Cooking and Alchemy to 88 |
| Milk | Cow (1) | Cooking to 69 |
| Game Meat | Wolf (4), Wolf Alpha (10) | Full Moon blessing at 70 |
| Wool | Sheep (1) | Wool Cloth 15 to 20 |

Honey and Beeswax Comb come from Bees and from farming, so they are covered.

**Enemies kept whose own drop has no item or job**: Wraith (Ectoplasm), Salamander (Salamander Skin), Spider's second drop (Spider Fang). The Void Beast drops only Bones. Slimes, elementals and Goblins drop gathered goods, a second source, which is fine.

**No source at all, though not an enemy's by nature**: the eleven herb seeds (Chamomile to Dragon's Tongue), Flax Seed, Coffee Seed, Seaweed. Enemy drops are one way to give seeds a source.

⚠️ **Summoning**: five summons copy cut enemies (Frog, Treant, Rock Golem, Troll, Phoenix) and the Summoned Blue Dragon needs a place among the twelve; for the Summoning review.

## The owner's review (2026-12-18)

The owner went through the enemies on the board, "cut a lot and gave feedback related to the dragon sets". Drafted on the board; nothing is in a pack yet.

- **Kept** (Looks right or Needs Art): Cow, Sheep, Chicken, Small and Greater Slime, Thorn, Water, Wind and Fire Elemental, Wolf and Wolf Alpha, Goblin and Goblin Chief, Bee, Spider, Wraith, Void Beast, with their camps and maps. Salamander was left unmarked and stays.
- **Cut**: Frog and Toxic Frog, Sulphur Lizard and Big Lizard, Fire Elemental Chief, Bandit, Boar, Spider Queen, Rock Golem, Harpy, Bog Witch, Blue Drake and Drake Matriarch, Treant, Naga, Griffin, Minotaur and Minotaur Lord, Troll, Basilisk, Lich, Kraken, Phoenix, with their camps and maps; and the items **Hide** ("Should just drop Leather") and **Lizard Scale**.
- **Dragons** (owner's note): "Should be Young/Elder/Wyrm variants of the four dragon colors." Twelve dragons; scales "should be a drop from Red Dragon enemies" and so for each colour. Content agent's calls: Young four levels under the Elder, the Wyrm four over (Green 36/40/44, Blue 60/64/68, Red 74/78/82, Black 88/92/96); **one Dragon Lair per colour** sending all three ages, with a Lair Map like every camp; the old Elder Dragon and Drake Matriarch go. The owner has drawn young, grown and wings-up dragons in green, blue and red; black is a recolour. ⚠️ No camp sends more than one kind of enemy today, though the camp's list allows it: unchecked.
- **What the cuts touch**: Leather is dropped by Cows and Wolves (its tanning recipe goes; Parchment and the Wolf Hood take Leather); Elixir of Nimbleness takes a Feather and Elixir of Brambles a Green Scale in place of Lizard Scale. The cut camps stand in the world tables (`data/world.json`) and in some tests and saved-game fixtures: the pack must take them out of the tables, and the director is told at the Sync.
- **Open with the owner**: (settled: the Queen Bee, the Queen's Hive and its map are all cut, owner same day.) The Phoenix Nest Map and Troll Bridge Map were marked Needs Art while their enemies and camps are cut; proposed cut.
- ⚠️ **Thin stretch**: between Fire Elemental (17) and the first dragon (36) only the Spider (20) remains, and between the Green Wyrm (44) and the Blue dragons (60) only the Salamander (54). Chicken, Spider, Wraith and Salamander have no camp yet. Not padded.

## Rulings (owner 2026-11-25)

1. **Three regular camps and one boss per tier** above Copper: Iron, Silver, Mythril, Gold,
   Adamantine, Darkmetal. Copper keeps today's 20 enemies.
2. **By biome**: each camp belongs to biomes; further rings hold the higher tiers.
3. **Stranger as you climb**: familiar early, magical in the middle, fantastical late.
4. **The Elementals stay early** and live on as Summoning's Summoned versions.
5. Every regular camp gets a **steal table** (Crime, [content_crime.md](content_crime.md)); bosses
   none.

## The roster

Fight drops are body parts and what the enemy carries; steal tables are what it keeps.

| Tier (level) | Enemy | Biome | Fight drops | Steal table |
|---|---|---|---|---|
| Copper (2) | **Chicken** *(extra)* | Meadow | Raw Chicken, Feathers | Eggs, Wheat Seed |
| Iron (20) | **Spider** | Forest | Silk, Spider Fang | Silk (cocoons), Feathers |
| Iron (22) | **Bandit** | Meadow, Flower Meadow | Coins, Iron Ore | Coins, Iron Ingots, Bread |
| Iron (25) | **Boar** | Forest, Cherry Grove | Game Meat, Hide | Apples, Cherries |
| Iron (28) | ***Spider Queen*** (boss) | Forest | Silk, Spider Fang, a rare map | — |
| Silver (30) | **Rock Golem** | Mountain | Stone, Iron Ore, a rare Ore Prospecting Map | Silver Ore, Quartz |
| Silver (33) | **Harpy** | Mountain | Feathers, Harpy Talon | Feathers, Coins, shiny things (Silver Ingots) |
| Silver (36) | **Wraith** | Bog | Ectoplasm, a rare Dark Mote | Coins, Candles (Faith) |
| Silver (39) | ***Bog Witch*** (boss) | Bog | Ectoplasm, herbs, a rare map | — |
| Mythril (40) | **Blue Drake** | Coast, Mountain | Blue Scale, Drake Meat | Pearls, Coins |
| Mythril (44) | **Treant** | Forest | Maple and Cedar Wood, Heartwood | Seedlings, Honey |
| Mythril (47) | **Naga** | Coast | Naga Scale, fish | Pearls, Seaweed |
| Mythril (49) | ***Drake Matriarch*** (boss) | Coast | Blue Scale, Drake Meat, a rare map | — |
| Gold (50) | **Griffin** | Mountain | Griffin Feather, Game Meat | Gold Ore, Gold Ingots |
| Gold (54) | **Salamander** | Volcano | Salamander Skin, a rare Fire Mote | Coal, Coins |
| Gold (57) | **Minotaur** | Meadow (ruins) | Hide, Minotaur Horn | Coins, Wheat |
| Gold (59) | ***Minotaur Lord*** (boss) | Meadow | Minotaur Horn, Hide, a rare map | — |
| Adamantine (60) | **Troll** | Mountain, Bog | Troll Hide, Bones | Adamantine Ore, Coins |
| Adamantine (65) | **Basilisk** | Yellowstone | Basilisk Eye, Lizard Scale | Quartz, Coins |
| Adamantine (70) | **Lich** | Bog | Bone Dust, a rare Dark Mote | Coins, Parchment |
| Adamantine (75) | ***Kraken*** (boss) | Coast | Kraken Ink, fish, a rare map | — |
| Darkmetal (80) | **Phoenix** | Volcano, Flower Meadow | Phoenix Feather, a rare Fire Mote | Ash, Coins |
| Darkmetal (85) | **Void Beast** | far rings, any biome | Void Shard, a rare Dark Mote | Darkmetal Ore, Coins |
| Darkmetal (88) | **Red Dragon** | Volcano | Red Scale, Dragon Meat | Gold Ingots, Coins (its hoard) |
| Darkmetal (95) | ***Elder Dragon*** (boss) | Volcano | Red Scale, Dragon Heart, a rare map | — |

*Planning agent's calls:* the levels spread each tier so Crime and the combat styles climb level
by level; a Chicken joins Copper because seven dishes wait on Raw Chicken and Eggs (an addition to
ruling 1, flagged); each boss drops a rare map that builds its camp, as the Cow and Sheep do.

## Jobs the drops fill

- **Already waiting**: Silk (Tailor's fabrics), Blue Scale (Crafting's Drake armour), Red Scale
  (Dragonscale), Raw Chicken and Eggs (Cooking's held dishes), Feathers (Fletching, Alchemy),
  Pearls and Seaweed, Hide, Ore Prospecting Maps (brief 860), Coins (brief 870), Motes.
- **New materials, each needing a job or cut** (no clutter): Spider Fang, Harpy Talon, Ectoplasm,
  Heartwood, Naga Scale, Griffin Feather, Salamander Skin, Minotaur Horn, Troll Hide, Basilisk Eye,
  Bone Dust, Kraken Ink, Phoenix Feather, Void Shard, Dragon Heart, Ash. These are meant first for
  **Alchemy's late potions**, which wait on "enemy drops from the enemy session"; then Enchanting's
  special weapons and Tailor's top tiers. The content agent matches each one or cuts it.
- Drake Meat and Dragon Meat: Cooking's late dishes, or cut.

## Art

25 new enemies (N, new), each with a camp Token (A, from the enemy), and the new materials above.
Recolours are welcome where a kind fits (a Spider Queen from the Spider).

## Open

- The four new biomes (brief 765) get their own enemies later.
- Each enemy's kind and fighting style (brief 740), stats and drops: the content agent and ledger.
