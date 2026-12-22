Status: draft (2026-12-20). Nothing here is agreed: it is a pile to cut from.

# Supply chain overhaul

The owner, 2026-12-20: "I want you to completely overhaul our supply chains, using our existing
structure as the foundation. Invent new items/equipment/consumables, develop their inputs, expand the
supply chains, create ultra-rare items that only drop 0.1% of the time from dangerous enemies, ensure
that later stage items have complex and expensive supply chains. I want you to 10x our existing content.
[...] Once we're done, we'll pair things down to what makes thematic sense, and reduce overcomplication."

## What was made

9,829 new entries, beside about 1,050 the game and the plan already had. All of them are proposals on
the Guild Art Board, under the review group "Supply chain overhaul". None is in the catalogue, the CMS
or a pack.

They were written in three waves, each built on the one before, so a finished piece sits three or four
steps from its source.

| Wave | What | Entries |
|---|---|---|
| 1. Raw things | 148 enemies with their camps and drops; places to mine; trees and wild places; waters; plants and animal pens | 1,911 |
| 2. Parts | Metal (347), stone, gems, glass and clay (322), wood, resin, paper and fuel (290), fibre, leather and dye (294), reagents and magic parts (296), kitchen staples (291) | 1,840 |
| 3. Finished goods | Melee weapons (402), metal armour (423), tools (381), jewellery (397), leather and creature gear (381), Tailor (465), Fletching (376), Enchanting (406), Alchemy (403), meals (461), drinks, baking and feasts (417), Construction (421), Faith, Crime and Science (420), Summoning (380), special places (345) | 6,078 |

- **0.1 % finds**: 141 items are a 0.1 % drop or find. Their cards carry a "Rarity" line. 827 other
  entries are built on one of them, directly or through a part made from one.
- **Depth**: counting only the new steps, 955 made things are one step from a raw thing, 1,402 two,
  1,741 three, 1,314 four, 949 five and 1,500 six or more.
- **Cost by level**: of the 7,861 entries that are made from something, 360 take one input, 2,209 two,
  3,741 three, 1,252 four and 299 five or more. From level 60 up nearly every piece takes three to five,
  and the best pieces at 90 and up are built from other finished or legendary parts.
- **Special places** (new, the owner has not seen the idea): 60 places a guild opens with a key, map,
  lure or expedition kit assembled from several skills' goods: dungeons, far places, festivals, trade
  caravans, giant versions of existing creatures.

## What is not checked

- **Rules the game may not have**: 736 entries say so on their cards ("needs a rule"). The big groups:
  keys that open places, lures that change what a camp sends, gear for summons and mounts, effects on
  the whole party or guild, set bonuses, Bank room per kind of item, housing more heroes, transmuting
  one material into another, heists that pay a treasure, treasure maps that place a cache. The owner
  reviews new mechanics before anything goes to the director.
- **Effects** were written one sentence each and not weighed against each other. The effects review
  comes later (owner).
- **Levels** are intended places only. A script raised any piece to the level of its dearest input, so
  some sit later than they read. Levels and amounts are the balancer's.
- **Overlap**: the fifteen wave 3 writers worked at once. Ids and names do not clash, but themes do:
  jewellery turns up in five files, bags in three, banners and lanterns in two, fur hoods beside fur
  capes. One owner per kind of thing is the first cut to make.
- **Loose ends**:
  - 29 of the 0.1 % finds from the special places are used by nothing yet (crowns and hearts meant as
    trophies or for a later use).
  - Raw Mutton names the Sheep and Dragon Tail names the young Blue, Red and Black Dragons as its source;
    those entries already exist, so the drop is written on the item's card only.
  - No enemy or pen gives pork or duck.
  - Ballista parts (Fletching) have no building to go into.
  - Collection Plate and Temple Gold Plate say they can be melted down; no recipe does it.

## Where it lives

- `docs/active/content_drafts_overhaul.json`: every proposal, one per line, each with a `part` field
  naming the working file it came from (for example `goods_tailor`). The board builder reads it beside
  `content_drafts.json`.
- `.claude/skills/content/mk_overhaul.py` wrote that file from the working files. The working files and
  the writers' own generator scripts were in a session scratchpad and are not kept; the proposals file
  is the record.

## The pass (how the owner pares it down)

The Art Board opens on a **Pass** view (owner, 2026-12-20: keep, change theme or cut, seeing what feeds
what). One entry sits in the middle; what it is made with and where it comes from are on its left, what
it drops, gives and is used to make on its right. Clicking either side walks the chain.

- **Keep** saves the verdict `ok`, **Change theme** saves `change` with the owner's note, **Cut** saves
  `cut`, in the board's `verdicts` collection as before. Keys: K, T, X, arrows, Backspace to go back.
- Cutting something that other things are made with, or that was the only use or source of something,
  lists those and offers to cut them too. "Broken by a cut" in the Show box lists what a cut left
  without an ingredient, a source or a use.
- The boxes at the top narrow the list by skill, part of the chain, kind and verdict; a search of 80
  entries or fewer can be kept or cut in one go.

## Next

The owner pares it down on the board, skill by skill, to what makes thematic sense. What survives goes
into the catalogue and then into packs, one skill at a time, as before.

## Enemy tidy and the by-enemy view (21 Dec)

After the owner's first pass over about half the enemies (1,138 verdicts). The rule, as the first enemies review set it: **one enemy, one camp that sends it, one map that builds the camp** (a dragon lair sends three ages; a special camp is built with a lure instead of a map). The camp and map follow the enemy's verdict.

- `tidy_enemies.py` patches the two draft files: 86 camps that had no map got one; every proposed camp with a map is now built with it. Rat moved to the Sewer Grate (its Rat Hole was cut, the Rat King was cut) and Great Hare to the Rabbit Warren (Moonlit Warren and Wild Rabbit were cut): content agent's calls.
- `build_board.py` marks each enemy's family (`fam`, `famRole`: enemy, camp, map, drop). A drop is the enemy's own when nothing else gives it.
- The board's Pass view has **By enemy** (`#enemies`): one enemy with its camp, map, drops and what is made straight from them; K or X keeps or cuts the whole enemy; an "Out of step" filter; a **Tidy up** button that marks every undecided entry that follows from a decided enemy.
- Verdicts the content agent wrote (60, each noted "Tidy: ..." and flagged `tidy`): 39 camps and maps kept with a kept enemy, Goat Crag restored (the Wild Goat is kept), Empty Barracks cut (Haunted Armour is cut), and the camps and own drops of the three demons and the Great Yeti cut.
- Left for the owner: about 360 undecided things made straight from cut enemies' drops (the Tidy up button); Antler, Grave Collar, Tourney Ribbon and Tourney Prize Purse are kept but only a cut enemy drops them; Honey Clearing (Great Grizzly) is built with a cut bait.

## Thinning from the owner's first 40% (21 Dec)

The owner had marked 3,922 of the 10,178 new ideas (1,043 kept, 27%) and asked for the rest to be thinned by the same taste, to about a quarter.

- **How**: each undecided idea was scored by how the owner treated ideas like it (kind, skill, chain part, words in the name and effect, how many ingredients, whether an ingredient was cut). Tested against the owner's own marks, the score ranks a kept idea above a cut one 91% of the time. The best-scoring ideas stay, with whatever they need to be made.
- **What the marks say**: kept most often are enemies with their drops and maps, raw finds from Mining, capes, focuses and essences, and goods made from one ingredient. Cut most often: food and drink (2% kept), buildings (3%), summons, tools, shields, extra woods and metals, and in-between parts (straps, handles, wire, glue).
- **Recipes got simpler**: a kept thing no longer dies with a part the owner cut; the part leaves its recipe (744 recipes, shown on the entry as "simpler now"). A thing named after what was cut (a Crab Shell Cuirass) goes with it. 27 kept things lost every ingredient and need a new recipe (shown on the entry).
- **Result**: 2,376 new ideas on the board (23%): the owner's 1,043 and 1,333 the agent suggests keeping, still undecided. 7,802 are off the board in `content_drafts_thinned.json` (2,879 the owner cut, 4,923 thinned), listed by skill and reason in `content_thinned.md`. Any can be brought back by name.
- **Still open**: 29 things the owner kept have no source left (Antler, Chalk, Bat Guano, Raw Cod, Maple Sap and others); crops whose seed was cut went with the seed; the owner's notes on names (Sulphur, Glass, Sugar, Shadow Quartz, simpler cape names, Flint Bed as a fishing-style spot) are not yet carried out.

## Naming notes, new recipes and sources (21 Dec)

The owner's notes from the first pass, carried out, and the loose ends of the thinning closed. All calls below are the content agent's simplest pick; none is locked.

- **Merged**: Brimstone into Sulphur (the Imp now drops Sulphur), Smoky Quartz into Shadow Quartz, Bat Guano into Guano (the Cave Bat's drop).
- **Renamed**: Green Glass to Glass (it makes Glass Bottles and Glass Vials), Cane Sugar to Sugar, Banner-Blessed Knight's Cape to Banner Cape, Quickstep Duelist's Cape to Quickstep Cape, Pixie Wing Cape to Pixie Wings.
- **Flint Bed** is now a fishing-style spot worked with Mining and no tool. That is a new rule (`needsRule`), for the owner to review before it goes to the director.
- **Chalk** drops from the Garden Gnome and is for Faith, Enchanting and Summoning; Fine Parchment is Parchment and Chalk.
- **Tangled Net** stays cut: the plan already has Old Boot as the junk catch.
- **Granite** is not in the game yet (only Stone, Basalt and Marble are); it stays a new idea from the Granite Quarry.
- **27 new recipes** for kept things that had lost every ingredient, from things in the game or kept (shown on each entry as "new recipe"). Three were named after something cut and took a new name: Otter Skin Gloves to Fish Scale Gloves, Juniper Incense to Cedar Incense, Raven Quill to Black Quill. Rainbow Bait's effect moved from the cut Leprechaun to Rainbow Falls. The Wizard's Tower got a map, dropped by the Tower Wizard.
- **28 new sources** for kept things whose place was cut, each hung on a kept or in-game place or enemy (Antler from the Dryad, sea fish from the Fishing Spot, Maple Sap and Golden Maple Leaf from the Maple Tree, Fireclay from the Clay Deposit, Gold Dust from Black Sand Beach, and so on; see each entry's "Comes from").
- **Still open**: the Willow Tree is kept but its Willow Forest was cut, so nothing grows it yet.

## Second pass and material types (21 Dec)

The owner's second pass, by hand: Mining and Forestry items looked at one by one (65 kept, 14 cut, 3 renamed), and every Blessing, Summon and Building accepted for now. The owner's words on what the keeps mean: the kept items are "specialty" items, the result of a rare drop or of a recipe such as a potion, and may be trimmed later. Blessings and Summons are reviewed much later. Buildings need a theming rework as physical structures or places, done together. Some already-decided enemies were not showing and need a review.

- **Carried out**: the 14 cuts and 5 things left with no ingredient (Gold Inlay, Gold Ink, Star Chart Sample, Star Rune Ink, Polished Ancient Amber); Bug in Amber is Amber Fossil, Volcanic Ash is Ash, Bleached Driftwood is the plan's Driftwood. Nothing else was trimmed: 1,383 new items, 102 enemies and 203 places carry no mark this round and wait for the topic passes.
- **Sungold and Moonsilver** (owner): Sungold Ore from the Sungold Ore Vein (was Sun Ore Vein) and a Sungold Ingot, beside Moonsilver Ore and its ingot.
- **Material types**: every item has one type (`item_types.py`: Wood, Plank and frame, Ore, Ingot, Metal part, Gem, Stone and earth, and so on) and game-style tags; in-game items keep their real tags. The board's Pass view filters by type and now starts on everything, in the game or new; the Review view groups by type. A draft may carry its own `mat` or `tags` to override the rules.
- **Next**: topic passes with the owner, material types first (Wood, Gems, Metal), then enemy types and buildings.

## Topic pass 1: Gems (21 Dec)

How the topic passes run (owner): one area at a time, talked through together, starting from the base items and working out to the sets made from them; careful with cuts, since nothing that could fit the game should go.

The owner's gem rule: **six valuable gems** (Amethyst, Topaz, Ruby, Sapphire, Emerald, Diamond), used sparingly for things like jewellery, and **low-value gems** that are easier to get and used up in bulk (100 Rose Quartz for a wand).

- **Low-value gems, seven**: Quartz, Rose Quartz, Amber, Jade, Turquoise, Onyx, and Pearl (owner: Pearl is a low-value gem; Black Pearl stays an ultra-rare drop). One plain item each, no cutting step: Uncut and Cut belong to the valuable six only.
- **Folded in**: Garnet into Rose Quartz, Peridot into Jade, Aquamarine into Turquoise, Moonstone and Opal into Quartz, Mother of Pearl into Pearl (the content agent's call). Gear made from them is renamed to fit; Garnet Rock, Moonstone Seam and Opal Field are archived.
- **Magic stones** (Storm Crystal, Glow Crystal, Shadow Quartz, Moon Tear, Sun Shard, Void Shard, Voidstone, Black Star Shard and their cut forms) are their own type, reviewed later with motes and cores.
- **Next in this topic**: the sets made from gems (rings, amulets, wands, bolts), then Wood and Metal.

### Gem sets (21 Dec, owner approved the direction)

Single-gem jewellery belongs to the six valuable gems, which already have their Silver and Gold rings and amulets, a staff line, a bolt and a focus each. Each low-value gem has a small set of things made in bulk instead: a **Wand** (gem and a wood), an **Orb** (an off-hand, gem and wire) and a **Bolt** (a metal bolt tipped with the gem).

- **Archived, 15**: the low-value gem rings, lockets, earrings and bracelets (Silver Quartz Ring, Jade Bracelet, Rose Quartz Earrings and the like).
- **New, 13**: a Wand for Turquoise, Pearl, Amber, Rose Quartz, Jade and Onyx; an Orb for Turquoise, Pearl, Amber, Jade and Onyx; a Jade Bolt and an Onyx Bolt. Quartz's wand is the plan's Adept Wand; Pearl has no bolt.
- **Renamed**: Quartz Focus Crystal and Rose Quartz Focus are Orbs; Amber Arrow is Amber Bolt; Quartz Sabre (once Fire Opal Sabre) is Ember Sabre, made with a Mythril Ingot and a Fire Focus.
- **Kept as they were**: charms and decorated gear that use a gem as one part (Turquoise Sky Charm, Jade Thumb Ring, Jade Cicada Charm, Forest King's Crown, Gold Cufflinks).

## Topic pass 2: Jewellery (21 Dec)

The owner's rules:

- **Metals**: Silver and Gold only. Moonsilver and Sungold are crafting components for late-game special items, not jewellery metals.
- **Shapes**: the base set is Rings, Amulets and Circlets. Other shapes (earrings and the like) can exist, but only as the theming of a special trinket.
- **The base set**: six valuable gems, two metals, three shapes: 36 base pieces, and at least 36 unique enchanted pieces from them.
- **Lifecycle**: make the base piece first, then enchant it with additional components to make it useful. A player-enchanted piece is named like **Ring of Wealth**.
- **Found and stolen jewellery** is its own set with its own naming: **Duelist's Ring** is a rare ring stolen from a Champion's spawner.
- **Early on**: charms from finds and monster parts, and jewellery can also start earlier than it does now.
- Every piece needs an effect (the effects review comes later).

Carried out so far: White Gold, Rose Gold, Moonsilver and Bronze jewellery archived with their bands and chains (12 entries; White Gold itself stays for the Paladin bar and boots); twelve base Circlets added, Silver and Gold for each valuable gem; Gold Headband merged into Gold Topaz Circlet; Moonsilver Diamond Ring kept as a late special item made straight from the ingot.

### The enchanted grid (owner approved the shape, 21 Dec)

Rings help with work, amulets help in a fight, circlets help with magic; the gem gives the flavour, and the Silver and Gold versions are different pieces. Silver circlets follow the element each gem has in the Focus recipes.

| Gem | Silver Ring | Gold Ring | Silver Amulet | Gold Amulet | Silver Circlet | Gold Circlet |
|---|---|---|---|---|---|---|
| Ruby | Quick Hands | the Forge | Valour | Fury | Flame | Command |
| Sapphire | Learning | the Tides | Warding | the Glacier | Frost | Wisdom |
| Emerald | Growth | the Woods | Second Wind | Life | Thorns | Renewal |
| Topaz | Prospecting | Wealth | the Keen Eye | Evasion | Storms | Insight |
| Amethyst | Thrift | Shadows | Appetite | the Leech | Shadow | Binding |
| Diamond | Fortune | Plenty | Brilliance | Protection | Light | Devotion |

- The 24 planned Enchanted rings and amulets are renamed to these (their ids stay); 12 enchanted circlets are new. Each is made from its base piece and the gem's mote; **a themed third ingredient is still to pick**.
- **Still to do as a change pack**: the rings and amulets in the game carry their effect on the base piece; by the owner's lifecycle the base does nothing until enchanted, so those effects move to the enchanted pieces.
- **Effects need the owner's review** before anything goes to the director; several may need rules the game lacks (dodging, healing on a hit, stronger magic by element).
- **Found and stolen** (possessive names, cannot be made): Duelist's Ring from the Grand Champion, Pickpocket's Ring from the Thieves' Guild Vault, Summoner's Ring from the Tower Wizard, Ashen King's Ring from the Ashen King, Soldier's Medal from the Fallen Knight. Signet Ring stays a found ring with no recipe use.
- Ring of Binding folded into Circlet of Binding.

### Found jewellery (owner, 21 Dec: an even mix of theft and enemy drops, plus fishing treasure, and one or two ultra-rare trinkets from Forestry, perhaps in a bird nest)

Found pieces cannot be made and carry a possessive name. The set, by level:

| Level | Piece | Where |
|---|---|---|
| 1 | Magpie's Ring (ultra-rare) | Oak Tree, Forestry |
| 12 | Goblin Chief's Necklace | Goblin Chief |
| 15 | Gambler's Ring | Goblin Dice Den, theft |
| 17 | Traveller's Ring | Buried Chest, Mining |
| 27 | Smuggler's Earring | Smugglers' Cellar, theft |
| 42 | Pharaoh's Amulet | Mummy |
| 45 | Merchant's Ring | Smuggler's Cache, theft |
| 48 | Barrow King's Arm Ring | Barrow Cache, theft |
| 54 | Pickpocket's Ring | Thieves' Guild Vault, theft |
| 63 | Summoner's Ring | Tower Wizard |
| 65 | Djinn's Bracelet | Sand Djinn |
| 67 | Berserker's Arm Ring | Hill Giant |
| 72 | Captain's Earring | Pirate Cache, theft |
| 72 | Mermaid's Pendant (ultra-rare) | Sunken Galleon, Fishing |
| 73 | Soldier's Medal | Fallen Knight |
| 79 | Paladin's Medal | Fallen Paladin |
| 80 | Raven's Locket (ultra-rare) | Ebony Tree, Forestry |
| 90 | Sea King's Circlet (ultra-rare) | Sunken Temple, Fishing |
| 93 | Ashen King's Ring | The Ashen King |
| 95 | Dwarf King's Ring (ultra-rare) | Dwarven Hoard, theft |
| 98 | Duelist's Ring | Grand Champion |

Gaps filled the same day (owner: fill the gaps): Sailor's Ring from the Harbour (Fishing 18), Gravekeeper's Ring from the Crypt Keeper (34), Islander's Necklace from the Warm Lagoon (Fishing 35); 24 found pieces in all. Fang Pendant folded into Fang Amulet. The crafted charms and specialty pieces (Antler Charm, Sun Ring, Poison Ring, the archer's rings and the rest) are left as they are for the effects review.

## Topic pass 3: Wood (21 Dec)

The owner's rules:

- **Nine main woods**: the seven in the game (Oak 1, Fir 20, Birch 30, Maple 40, Cedar 50, Mahogany 60, Ebony 80) plus **Yew and Willow as mid-to-late woods**; the content agent may change the levels at which woods become available. Placed for now at Yew 45 and Willow 70 (the content agent's call).
- **Every main wood makes a Plank and a Bow**, nothing more as a fixed set. Added: Yew Plank, Yew Bow, Willow Plank, Birch Bow; Willow Short Bow became the Willow Bow.
- **Specialty woods, each with one job**: Bamboo is the light early wood for traps and simple weapons (it now makes the Harvest Basket); Driftwood is the Fishing wood (Driftwood Fishing Rod added); Petrified Wood is a Mining find for a few stone-hard things (Petrified Club and Petrified Wood Shield added).
- **No in-between parts**: arrows, bolts, bows and staffs are made straight from the wood. Archived: Birch and Cedar Arrow Shafts, Fletched Cedar Shafts, Oak Bolt Shafts, Ebony Staff Blank, Willow Stave, Yew Stave.
- Moved off Willow, which is no longer an early wood: Boomerang and Horn Bow are made from Oak.

## Topic pass 4: Metal (21 Dec)

The owner's rules:

- **Main metals**: Copper 1, Iron 20, Mythril 40, Adamantine 60, Darkmetal 80. Silver and Gold are the jewellery metals. **Bronze is cut.**
- **Special metals**: Moonsilver and Sungold only, as components for late special items. Star Metal, Lodestone and White Gold are archived.
- **Every main metal makes the core set** (pickaxe, woodaxe, sword, dagger, helmet, chestplate, shield, gloves, boots, arrow, crossbow, bolt) **plus two or three weapons of its own**: Copper Battleaxe, Kunai, Spear; Iron Cleaver, Mace, Halberd; Mythril Scimitar, Rapier, Shuriken; Adamantine Warhammer, Claws, War Pick; Darkmetal Chakram, Scythe, Katana.
- **Parts**: Nails, Gears, Ring Bands, Chains and Arrowheads (built or planned) stay, with Wire and Gold Leaf. Rivets, Blade Blanks, Hammer Heads, Brackets, Foil, Filigree, Armour Plate and Moonsilver Leaf are archived; their recipes use the ingot (Filigree's use Gold Wire).

Carried out (45 entries archived): 14 Bronze weapons and armour pieces that copied other gear; Bronze tools and trinkets renamed to Copper (Felling Wedge, Smith's Hammer, Chisel, Mortar, Arm Ring, Brooch, Headband), Bronze Spear to Copper Spear; other things that used a Bronze Ingot now use Copper (below level 20) or Iron; Small Bronze Bell is Small Bell, Barrow Bronze is Barrow Iron, Bronze War Crown is Barrow War Crown. Star Core Blade is made with Sungold, Star Circle Plate with Moonsilver, the Paladin Gilt Bar with Gold. Iron War Pick moved to Adamantine. Open: Sungold has one use.

## Topic pass 5: Stone (21 Dec)

The owner's rules:

- **Five building stones**: Stone 1, Sandstone 15, Granite 21, Marble 45, Basalt 85. Limestone is folded into plain Stone. Levels left where they were; the long gap between Marble and Basalt is still open.
- **Each building stone makes a Block and nothing else** (Stone's is Cut Stone). Granite and Marble Columns archived; the buildings that used them take Blocks. The special late blocks (Rune, Sentinel Rune, Voidstone, Titan Stone) stay.
- **Sharp stones**: Flint early (Flint Arrow, and a new Flint Knife), Obsidian later. Rainbow Obsidian folded into Obsidian. No in-between parts: Obsidian Edge, Magma Glass Edge, Obsidian Mirror Disc, Rainbow Obsidian Mirror and Sulphur Crystal Point archived. Chalk stays.
- **Made materials**: Glass and Bricks. **No Cement and no Roof Tiles**, and one glass container, the **Glass Bottle** (Glass Vial folded in).
- **Roof Tiles is in the game**, used by 30 buildings there: it carries a Cut mark on the board, and the two draft buildings already take Bricks. **Still to do as a change pack**: switch the 30 buildings to Bricks (Bricks is itself only a draft, so it must go in first) and check the game code for the Roof Tiles id before the Sync.

## Topic pass 6: Cloth and Leather (21 Dec)

The owner's rules:

- **Three main cloths**: Linen 2, Wool Cloth 20, Silk Cloth 40. No late plain tier; late cloth wearers use the special cloths.
- **No dyed materials.** In the owner's words: items like a Violet Robe can have an interesting crafting component or just be found. Archived: Violet Silk, Sky Blue Silk, Forest Green Cloth, Scarlet Wool, Ranger Green Leather, Black Leather, Iris Dye. Their gear is made from the plain cloth or leather; the violet pieces take an Iris as their component. The plain Dye item is left (three uses).
- **Special cloths**: those with three or more uses stay; near-twins are folded. Archived: Sun Cloth, Tapestry Cloth, Silk Fishing Line, Frost Wool, Frost Wool Cloth, Frost Silk (its things use Moon Cloth), Lotus Silk (its robes use Silk Cloth and a Thousand-Petal Lotus), Blood Velvet (into Shadow Silk), Quilted Silk (into Silk Cloth).
- **Threads**: String, Silk Thread, Gold Thread and Silver Thread. Silk Cord, Silk Ribbon, Silk Rope and both Bowstrings archived; bows take String or Silk Thread.
- **Monster skins are used directly**: Snakeskin, Salamander Skin, Storm Eel Skin, Pelt and Tentacle make their gear with no tanning step. Hide into Leather, and Scale into Dragonscale, are in the game and stay.

Leftovers fixed the same day (owner: fix leftovers), each given a component of its own, a found source, or folded into its twin:

- **Component added**: the Greenwood set and Ranger's Quiver take Moss; Scarlet Cap a Rose; Black Leather Mask and Executioner's Hood Charcoal; Picklock Gloves Copper Wire; Burglar's Roll Iron Wire; Loot Bag and Bowyer's Arm Wraps String; the Quilted Silk set Wool; Forge Gauntlets and Salamander Hood Hard Leather; Snakeskin Gloves, Python Quiver and Snakeskin Whip Leather; Wolf Banner a Fang.
- **Now found**: Guard's Disguise (stolen from the Smuggler's Cache), Leather Eyepatch (Pirate Captain).
- **Folded into a twin**: Greenleather Cap, Greenleather Vest and Ranger Bracers into the Greenwood set; Quiver Sling into Ranger's Quiver; Python Hood, Vest and Gloves into the Snakeskin set; Salamander Leather Hood into Salamander Hood.

## Topic pass 7: Food and Drink, part 1: base ingredients (21 Dec)

Food and Drink is taken in sections, base ingredients first (owner).

- **Fruit**: all stay, the thirteen in the game plus Raspberry and Peach, and a new **Lime** with its Lime Tree (level 46, the content agent's placing). The owner: fruit gets more uses on later passes.
- **Vegetables**: Potato, Wheat, Carrot, Onion, Garlic and Tomato from the game, plus **Cabbage moved to 25 and Corn to 35** to fill the empty stretch. Corn makes Corn on the Cob and Cornbread. Turnip is folded into Potato (Buttered Turnip Mash is Buttered Mash).
- **Cooking crops**: Coffee Beans and Sugar Cane stay. **Hops is cut: beer-like drinks are made with Wheat.** Peppercorns, and the Molasses, Cane Wash and Cane Spirit steps, were not ruled on and are left for the cooked-dishes section.
- **Mushrooms**: Mushroom, Glowcap, Truffle (was Black Truffle, a Pig Sty find) and Voidcap. Archived: Ink Cap, Glowing Toadstool, Death Cap, Fairy Ring Mushroom, White Truffle, with the patches, seeds and spores that only served a cut crop.

Next sections: meat and fish, dairy and made ingredients, herbs and flowers, then cooked dishes and drinks.

### Food and Drink, part 2: meat and fish (21 Dec)

- **Meat**: Raw Beef, Raw Chicken and Game Meat, and no more; **Egg comes from the Chicken Coop**. Pigs find truffles and give no pork. Polar Bear Fat and Bear Lard archived.
- **Fish to catch**: the twelve in the game plus Herring, Cod and Squid, spread out: **Herring 15, Cod 20, Squid 70**. Each has its plain cooked dish (Herring, Cod, Squid). They have no fishing spot yet (sources pass).
- **Cooked fish**: every food fish cooks into one plain dish with its own name. Tropical Fish, Stingray and Anglerfish stay non-food catches with special uses; Oyster is eaten raw.
- **Sea extras**: Kelp folded into Seaweed (Seaweed Bundle Lure, Seaweed Ash); Golden Carp folded into Golden Koi (the Fish Pond raises Koi from Koi Fry; Golden Roe comes from Golden Koi). Sharkskin and Swordfish Bill removed. Fish Scales stay.

### Food and Drink, part 3: dairy and made ingredients (21 Dec)

- **Dairy**: Milk, Butter and Cheese, the three in the game. Cream folded into Milk; Clarified Butter, Dried Milk and White Sauce archived.
- **Sweeteners**: Honey, Maple Syrup and Sugar. The Molasses, Cane Wash and Cane Spirit chain is archived.
- **Salt is a summoning and enchanting component, not for food** (owner). Seasonings and preserves are cut; in the owner's words, herbs are used if a recipe needs one. Archived: the pepper chain with its vine and seed, Wine Vinegar, Dried Coconut, Coconut Oil, Sauerkraut, Pickled Herring, Redberry Jam.
- **Bases**: Clear Spirit stays as the potion base. Brewer's Yeast, Roasted Coffee and Giant's Bean Flour archived; brews use Wheat and Water, and the draughts and dish use the beans directly.
- **Cheese** is planned in the CMS as Milk and Salt: its card now proposes Milk alone, which needs a change pack. Salt's remaining uses are Cheese and Salt Solution, so it needs summoning and enchanting recipes.

### Food and Drink, part 4: cooked dishes (21 Dec)

- **Feasts are cut** (owner: a guild-wide feast is a hallucinated mechanic). Eight archived. Guildmaster's Feast, already Planned in the CMS as the top Cooking dish, stays as an ordinary dish; cutting it would need a change pack and the owner's word.
- **Summons don't eat** (owner). The six summon treats are archived.
- **Fruit dishes**: a fruit gets a baked dish only if it has no drink. New: Peach Pie. Raspberry and Lime have no drink yet: the drinks section owes them one.
- **Everyday dishes**: the bread twins are archived (Oatcakes, Crumpets, Scones, Milk Loaf, Summer Pudding). Crop dishes stay: Buttered Mash, Cabbage Soup, Corn on the Cob, Cornbread, Maple Candy, Ice Cream, Glowing Honey Cakes, and Mushroom Stew (was Fairy Ring Stew).
- Left without a use: Sugar, Raspberry, Lime; Cloud Giant Beans only summon the giant.

### Food and Drink, part 5: drinks (21 Dec)

- **Fruit drinks**: a fruit gets a dish or a drink. New: Raspberry Juice (17) and Limeade (46). Blueberry Juice archived (Blueberry has its pie).
- **Brews**: Beer, Wine and Mead only. Small Beer, Pale Ale, Herb Ale, Shandy and Grog archived.
- **Teas**: Redberry, Lavender, Chamomile, Mint and Sage, plus Rose Tea (was Rose Petal Tea) and Ginseng Tea. Red Clover Tea and Frostfern Tea archived.
- **Mixed drinks**: only those in the game or planned (Strawberry Milkshake, Banana Smoothie, Piña Colada). Warm Milk and Honey and Strawberry Daiquiri archived.

### Food and Drink, part 6: herbs and flowers (21 Dec)

- The sixteen herbs in the game or planned are untouched (Lavender 5 to Dragon's Tongue 85).
- **New flowers**: Iris, Ginseng Root, Lotus Flower and Clover stay; Four-Leaf Clover and Thousand-Petal Lotus are the rare find from their patch. Water Lily (folded into Seaweed), Jasmine and May Blossom archived. Black Rose stays as a rare drop with no use yet.
- **Extracts removed**: Lotus, Moonpetal and Starflower Extract; recipes take the flower.
- **Farm animals as items are cut** (owner): Piglet, Pair of Doves, Koi Fry, Alpaca, Cloud Lamb, Golden Goose, Ember Beetle, Manure, and Dove Release. The Pig Sty, Dovecote and Fish Pond stay as buildings, built from their other materials, for the buildings review.
- Also archived as growing nothing that is kept: Leek Field and Seed, Vanilla Vine and Seed, Jasmine Trellis and Seed, Bamboo Shoot.

Food and Drink is through its six sections. Still open: uses for Sugar, Cabbage (one dish), Cloud Giant Beans, Black Rose, Salt (summoning and enchanting recipes); fishing spots for Herring, Cod and Squid; bushes and trees for Raspberry and Peach; the Cheese change pack (Milk alone).

## Topic pass 8: Monster parts, Bone and horn (21 Dec)

- **Shared parts**: nine and one Wing: Bones, Feather, Fang, Claw, Horn, Antler, Skull, Stinger, Venom, Wing (was Insect Wing; Bat Wing and Pixie Wing folded in). Talon folded into Claw, Rat Tail into Bones. Beak and Tentacle stay as the sea-monster pair.
- **Signature parts**: one per monster; unused ones wait for a use. The Unicorn drops only its Horn; Demon Blood cut (the Archdemon keeps its Heart); Titan Blood folded into Titan Bone; Scorpion Shell into Stinger. Still without a use: Golden Scarab, Archdemon Heart, Gold Tooth, Golden Antler, Unicorn Horn.
- **Dragon set**: Dragon Bones, Dragon Horn, Dragon Heart, Dragon Egg. Dragon Fang folded into Horn (Dragon Horn Dagger), Fossil Dragon Skull into Bones.
- **Worked parts removed**: Ritual Horn, Royal Hunting Horn, Carved Bone and its blank, Carved Coral Heart, Rose Quartz Heart, Marble Dust, Dragon Tooth Point, and the three boss Essences; recipes take the raw part. Bramble Jelly and Seaweed Jelly archived. The three venom poisons (Sleeping, Fear, Stiffening) wait for the potions and effects review.
- Names left behind by the folds, for a naming look later: Talon Pendant and Talons of the Sky Tyrant (made with Claw), Pixie Wings (made with Wing).

## Topic pass 9: Magic resources (21 Dec)

The owner: a few essential sets, plus a diverse array of unique or interesting items.

- **Set 1, Motes**: six elements (Fire, Water, Wind, Nature, Light, Dark), each Lesser, Greater and Pure.
- **Set 2, Focuses**: six element Focuses, each a cut gem and a Greater Mote (Ruby Fire, Sapphire Water, Topaz Wind, Emerald Nature, Diamond Light, Amethyst Dark). Four special Focuses on top: Moon, Sun and Star (Light Focus and Moon Tear, Sun Shard or Fallen Star Core) and Void (Dark Focus and Voidstone). Earth, Frost, Thunder, Dragon and Abyss Focus archived.
- **Bound Essences removed**; recipes take the Greater Mote.
- **Set 3, Cores**: Fire, Ice, Earth, Storm and Void Core, one per elemental family. Storm Core and Void Core have no use yet.
- **Magic stones** are one plain item each, no cut, polished or charged versions: Glow Crystal, Blood Ruby, Storm Crystal, Shadow Quartz, Voidstone (Void Shard folded in), Moon Tear, Black Star Shard, Sun Shard, Star Glass, Fallen Star Core, Star Titan Moonstone.
- **Curiosities stay unique**: Living Cinders, Never-Melt Ice, Bottled Lightning, Bottled Shadow, Djinn Smoke, First Spark and the like.
- Also removed as in-between parts: Cedar Master Core, Everglow Core, Titan Bone Haft Core, Refined Void Essence.

## Topic pass 10: Enemies (started 21 Dec)

The owner: enemies are the most art-heavy content because they are animated, so the list should be smaller and more refined, built on base bodies that are recoloured into variants.

- **Recolour bases (16)**: Slime, Wolf, Goblin, Dragon, Skeleton, Ghost, Zombie, Rat, Bee, Imp, Knight, Wizard (art exists), Lizardman (the lizard becomes a lizardman, recoloured), and new bodies Bear, Snake and one big body for Giants and Golems.
- **Elementals are unique, distinct sprites**, not recolours.
- **Every boss is unique.**
- Frog as an enemy is undecided. Spider was not picked as a base.
- One-off enemies are all kept for now and reviewed after the variants.

### Variants (owner approved the table, 21 Dec)

Each enemy's card on the board now has a **Body** line naming its base, and recolours of a body that is already drawn are marked as art to adapt, not new art.

| Base | Variants |
|---|---|
| Slime | Small Slime 1, Greater Slime 8, **Blue Slime 20, Purple Slime 35, Red Slime 50, Gold Slime 65, Black Slime 85** |
| Wolf | Wolf 4, Wolf Alpha 10, Frost Wolf 39, Werewolf 66 |
| Goblin | Goblin 5, Goblin Chief 12, **Hobgoblin 30** |
| Dragon | Green, Blue, Red, Black; each Young, Elder and Wyrm |
| Skeleton | Skeleton 14, Crypt Keeper 34, Revenant 57 |
| Ghost | Mist Sprite 17, Will-o'-Wisp 34, Wraith 36, Shade 50, Drowned Sailor 50 |
| Zombie | Ghoul 34, Mummy 42, Plague Zombie 45 |
| Rat | Rat 1, **Giant Rat 12, Plague Rat 45** |
| Bee | Bee 6, **Hornet 30** |
| Imp | Imp 48, Ember Fiend 48, Chain Devil 54, Bone Devil 61 |
| Knight | Bandit 22, Clockwork Knight 52, Pirate Captain 52, Fallen Knight 73, Fallen Paladin 79, Death Knight 84 |
| Wizard | Bog Witch 39, Vampire 62, Tower Wizard 63, Vampire Count 72, Demon Warlock 77 |
| Lizardman | Sulphur Lizardman 16, Lizardman Brute 24, Salamander 54, Great Salamander 57 |
| Bear (new body) | Bear 23, Great Grizzly 28, Polar Bear 58 |
| Snake (new body) | Viper 26, Jungle Python 54, Storm Eel 62 |
| Giant (new body) | Hill Giant 67, Fire Giant 80 |
| Golem (new body) | **Stone Golem 10, Sandstone Golem 18**, Granite Golem 30, Marble Golem 50, Ancient Sentinel 69, Temple Warden 83, **Basalt Golem 86** |

Bold = the nine new recolours. They drop shared parts already in the plan; their camps are left for the sources pass.

**Brought back (owner, 21 Dec: "Bring back the four"):** Sulphur Lizard (proposed name Sulphur Lizardman, 16), Big Lizard (proposed name Lizardman Brute, 24), Bandit 22 (Knight body) and Bog Witch 39 (Wizard body). With the lizards came their camps, their maps and Lizard Scale. The two renames are of live entries, so they go in a change pack. Bandit and Bog Witch have no drops or camp yet (sources pass); Bog Witch was planned as a boss and is now an ordinary Wizard recolour.

**Still cut from the 18 Dec review:** Queen Bee, Basilisk, Naga, Rock Golem, Troll, Lich, Fire Elemental Chief, Minotaur and Minotaur Lord.

### Giants and golems (owner, 21 Dec)

Owner: "Probably will just have one or two giants, and the golems should correspond to the Stone types." Answers: giants Hill and Fire; all five golems; fold Gargoyle and keep Sentinel and Warden as golem recolours; two bodies (a giant body and a golem body).

- **Giants:** Hill Giant and Fire Giant. Frost Ogre, Cloud Giant and Storm Giant are archived with their camps and maps. Cloud Giant's harp moves to the Hill Giant as Giant's Harp (it makes the Giant's Song blessing). Cloud Giant Beans, Summoned Cloud Giant and Storm Giant Glass are archived.
- **Golems:** one per stone, each dropping its stone. Stone Golem, Sandstone Golem and Basalt Golem are new. Granite Golem is the planned Rock Golem (cut on 18 Dec) brought back under a new name at its level 30. Marble Golem is the Gargoyle renamed, keeping its Ruined Chapel and Stone Heart; Summoned Gargoyle becomes Summoned Marble Golem.
- Ancient Sentinel (rune-carved) and Temple Warden (bronze) are golem recolours and keep their items.

### One-off enemies (owner, 21 Dec)

Answers: recolours "Only the close fits"; goats, horses and mimics "Keep as six sprites"; Titans "Three unique sprites"; the plain four "Archive all four".

- **Now recolours:** Fishfolk Raider and Fishfolk Tidecaller (Lizardman body), Sand Djinn (Ghost), Archdemon (Imp), Magma Brute (Golem).
- **Archived with their camps and maps (12 entries):** Firefly Swarm, Giant Dragonfly, Giant Moth, Abyss Watcher. No item lost its only source.
- **Own sprite, kept (31):** Cow, Sheep, Chicken, Pixie, Garden Gnome, Cave Bat, Great Hare, Wild Goat, Spider, Giant Snail, Dryad, Sporeling, Giant Jellyfish, Changeling, Mountain Ram, Desert Scorpion, Mimic, Haunted Book, Haunted Chandelier, Giant Octopus, Unicorn, Golden Mimic, Nightmare, Thunderbird, White Hart, Void Beast, Frost Titan, Magma Titan, Void Horror, Storm Titan, Bone Dragon.

The roster after this pass: 131 enemies; 81 are recolours of 17 bodies, 50 have their own sprite (9 elementals, 10 bosses, 31 one-offs).

Frog and Toxic Frog stay cut for now (owner, 21 Dec: "Keep Frog cut for now"). Enemies pass closed.

## Topic pass 11: Enemy drops (21 Dec)

Owner's answers: ordinary enemies keep "One part, plus one rare find"; bosses and Titans "Two each"; unused parts "Keep only sole signatures"; long names "Shorten them".

- **Rule:** an ordinary enemy has at most one part of its own, plus at most one rare wearable find. A boss or Titan has at most two trophies. An unused part stays only when it is its enemy's sole part. Found jewellery (rings, amulets, medals) sits outside the count; it belongs to the jewellery pass.
- **Folded into the enemy's kept part (20), recipes repointed:** Rotting Flesh and Plague Mask into Plague Vial; Blood Chalice into Blood Ruby; Djinn Smoke into Djinn's Lamp; Burning Mane and Hellfire Horseshoe into Nightmare Hoof; Sentinel Rubble and Sentinel Eye into Rune Plate; Paladin Gilt and Hammer Head into Paladin's Relic; Fire Giant Tongs, Giant's Beard and Hammer of the Mountain Forge into Anvil Chip; Death Knight Soul Jar and Reins of the Ghost Steed into Death Knight Plate; Leviathan Spine into Leviathan Scale; Star Titan Starsteel into Titan Moonstone; Bottled Constellation into First Spark; Last Titan Stone into Titan Bone; Hand of the Last Titan into Heart of the World.
- **Archived, nothing used them (16):** Grave Collar, Golden Scarab, Sunken Compass, Cursed Doubloon, Pirate Tricorn, Living Coral, Mimic Tongue Leather, Hill Giant Belt, Void Horror Brain, Archdemon Heart, Bone Dragon Soul Gem, Magma Titan Fist, Eye of the Storm Titan, Sceptre of Endless Winter, Void King Sigil, Undying Champion Scar.
- **Renamed:** Rune Plate, Paladin's Relic, Anvil Chip, Fire Gland, Titan Moonstone, Frost Queen's Tear, Frost Queen's Mirror.
- **Hand fixes:** Fire Thread is Silk Thread and a Greater Fire Mote; Fireproof Cloth is Fire Thread and a Greater Fire Mote.
- **Sole parts still waiting for a job:** Black Coffin Nails, Elemental Silt, Ghost Wax, Infernal Brand, Fire Gland, Unicorn Horn, Tidecaller Conch, Endless Coin Purse, Black Rose, Golden Antler, Molten Heart of the Titan, Crown of the Four Winds, Crown of Nothing, Star Seed, Heart of the Star Gate.
- Odd names left by the folds, for a later look: Leviathan Spine Harpoon Head, Fire Giant Hammer Head, Titan Stone Block (now made from Titan Bone), Rotten Meat Lure (now made from Plague Vial), Watchtower Lens (now made from Rune Plate).

**Jobless parts become trinkets (owner, 21 Dec):** "If something "needs a job" then it should just be a trinket with a special effect." Sixteen enemy drops that nothing was made from are now trinkets a hero wears, each with one plain effect (the effects are first drafts for the effects review): Black Coffin Nails, Elemental Silt, Ghost Wax, Infernal Brand, Fire Gland, Unicorn Horn, Tidecaller Conch, Endless Coin Purse, Gold Tooth, Black Rose, Golden Antler, Molten Heart of the Titan, Crown of the Four Winds, Crown of Nothing, Star Seed, Heart of the Star Gate. Not converted: Signet Ring and Storm Core (shared drops; Storm Core is one of the five Cores), Lizard Scale (live), and the five herb seeds enemies drop (they are for planting; the sources pass).

## Topic pass 12: Armour, base sets (21 Dec)

- **Metal:** five tiers (Copper, Iron, Mythril, Adamantine, Darkmetal), five pieces each: Helmet, Chestplate, Shield, Plate Gloves, Plate Boots. Unchanged.
- **Leather:** three tiers (Leather, Hard Leather, Studded), five pieces each. Unchanged.
- **Dragonscale:** owner kept "All four colours" (Green, Blue, Red, Black), five pieces each.
- **Cloth:** owner kept five tiers (Fine, Wool, Silk, Moon, Void). The plain **Cape leaves the base set** (owner: "Four, no Cape"); capes are special pieces only. The five base Capes are cut and the Tailor Cape is made from the Void Robe instead.
- **Both cloth sets stay** (owner, asked again because the first question left out the 18 Dec ruling): Magic is Hood and Robe, Stealth is Bandana and Vest, with shared Gloves and Slippers. Six pieces a tier.

Next: the special pieces (about 235): tailor outfits, monster-part sets, helms and headwear, capes, enchanted versions.

### Monster-part armour (owner, 21 Dec)

Owner: "I don't want full sets from monster parts. There should be a few special items that can be crafted, not whole sets. For example, a Wolf's Head Hood that is made from Wolf Fur, not a full Wolf Fur set."

- **Rule:** a monster part makes one special armour piece, never a set.
- **Kept, one each:** Wolf Hood, Frost Wolf Hood, Bear Paw Gloves, Polar Bear Coat, Snakeskin Boots, Salamander Coat, Smith's Gloves (job gear), Ember Fiend Gauntlets, Storm Eel Vest, Skull Mask, Bone Buckler, Dragon Bone Helm, Barrow Helm, Death Knight Helm.
- **Archived (22):** Bone Chest, Bone Gauntlets, Bone Bracers; Snakeskin Vest, Gloves, Hood; Frost Wolf Coat, Mittens, Cloak; Bear Head Hood; Polar Bear Hood; Salamander Hood; Forge Gauntlets; Storm Eel Boots, Hood; Dragon Bone Gauntlets, Chest; Barrow War Crown, Bracers; Death Knight Boots, Chest, Gauntlets.
- Left for their own rounds: the demon pieces (Hoof Boots, Horn Helm, Wing Cape: three different parts, one piece each), the Sky Tyrant's three pieces, the two Death Knight capes, Wolf-Snout Helm.

### Tailor outfits and element robes (owner, 21 Dec)

Answers: special cloths "One piece per cloth"; element robes "One per element, six in all"; job and costume clothes "One per skill or style, cut costumes to a few". 62 pieces archived.

- **One piece per special cloth:** Waxed Rain Hat, Greenwood Hood, Ball Gown (Satin), Velvet Jacket, Quilted Silk Jacket, Brocade Coat, Wizard Hat (Silk and Iris), Cat Burglar Suit (Shadow Silk), Shroud Robe, Fireproof Coat, Cloud Linen Tunic. Singles kept: Royal Slippers, Frost Gloves, Moonlit Veil.
- **Element robes, one each at the top tier:** Inferno (Fire), Ocean (Water), Tempest (Wind), Wildwood (Nature), Radiant (Light), Shroud (Dark).
- **Work pieces kept:** Gardener's Apron and Beekeeper's Veil (Farming), Smith's Apron, Laboratory Coat (Science), Foreman's Coat, Healer's Robe (Faith), Summoner's Robe, Enchanter's Sleeves, Bowyer's Arm Wraps (Fletching), Guard's Disguise (Crime). Style pieces: Marksman's Coat (Ranged), Wizard Hat (Magic), Bandit Mask (Stealth).
- **Costumes kept:** Jester's Motley, Golden Koi Kimono, Jewelled Turban.
- Also kept as monster or rare-drop pieces: Changeling Veil, Plague Doctor Hood, Drowned Captain's Coat, Robe of the Still Mind.
- Archived with their base piece: the enchanted Windborne Archer's Gloves and Windcatcher Feathered Hat. Beast Tamer's Coat went because Taming is cut.
- Every special cloth still has at least one use.

### Helms, crowns and masks (owner, 21 Dec)

Answers: horned helms "One per part"; masks "Three more"; crowns "Four"; odd ones "Drop the two twins". 14 archived.

- **Horned helms, one per part:** Horn Helm, Antler Helm, Dragon Horn Helm, Demon Horn Helm. Archived: Spiral Ram Helm, Stag Crown, Crown Helm of the Forest, Dragon Slayer Hat, Warlock Horn Helm, Wolf-Snout Helm.
- **Masks:** Skull Mask, Bandit Mask, Executioner's Hood, Bone Devil Mask, Death Mask. Archived: Black Leather Mask, Ghoul Mask.
- **Crowns:** Flower Crown, Gilded Laurel Wreath, Forest King's Crown, Crown of the Night Sky. Archived: Copper Headband, Forest Lord Mask, Thorn Crown, Sky Tyrant Circlet (the Sky Tyrant keeps its Winged Helm and Talons, two pieces).
- **Odd ones kept:** Hunter's Goggles, Bell Helm, Leather Eyepatch, Vampire Hunter's Hat, Winged Helm of the Sky Tyrant. Archived: Beekeeper's Helm, Vampire Hunter's Coat.
- Dryad Bark now has one use (Forest King's Crown); every other part keeps several.

### Capes (owner, 21 Dec)

Answers: style capes "One per style"; trophy capes "Yes, apply them". The skill-capes question was skipped, so the 16 level 99 skill capes are untouched and undecided. 15 archived.

- **Style capes, one each:** Traveller's Cloak 13 (any style), Hunter's Cloak 33 (Ranged), Shadow Cloak 53 (Stealth), Mage's Mantle 73 (Magic), Knight's Cape 75 (Melee). Archived: Squire's Cape, Duelist's Cape, Berserker's Cape, Ranger's Cloak, Apprentice's Cape, Battle Mage Cape, Assassin's Shroud, and the enchanted Quickstep Cape and Leafshade Ranger's Cloak that were made from two of them.
- **Material and trophy capes kept:** Pixie Wings, Fur Cloak, Feather Cape, Cloud Cape, Royal Cape, Dragonlord's Cape, Demon Wing Cape. Archived: Velvet Cape, Shroud Cape, Death Rider's Cloak, Death Knight's Cape, Archdemon's Cape, Carnival Cape.
- Banner Cape (enchanted from the Knight's Cape) waits for the enchanted round.

### Enchanted armour (owner, 21 Dec)

Answers: Warded Chestplates "Keep the five"; one-offs "The eight made from base armour".

- **Warded Chestplates:** one per metal stays as Enchanting's armour base set. Their Mote now steps up: Copper and Iron a Lesser Nature Mote, Mythril and Adamantine a Greater, Darkmetal a Pure (the three changed ones are planned entries, so this joins the Enchanting change pack).
- **Kept (8):** Swift Leather Boots, Nimble Leather Gloves, Ember-Warded Hard Chest, Featherstep Silk Slippers, Frostgrip Adamantine Plate Gloves, Lifebound Blue Dragonscale Chest, Burning Darkmetal Plate Gloves, Dread Darkmetal Helmet.
- **Archived (3):** Moonlit Wolf Hood, Steady-Aim Marksman's Coat, Banner Cape: enchanted versions of pieces that are already special.
- **Rule:** enchanting improves base armour, never a special piece.

Armour pass closed, apart from the 16 skill capes, which the owner has not decided.

## Topic pass 13: Weapons, base sets (21 Dec)

- **Metal melee** (Smithing): a Dagger and Sword per metal plus two or three signature weapons, as settled in the metal pass. Unchanged.
- **Bows** one per wood (nine), **Crossbows** one per metal (five), **Wands** in five ranks. Unchanged.
- **Staffs** (owner: "Three ladders, plus two top staffs"): Fire, Ice and Electric keep five ranks each; Grandmaster Dark Staff and Grandmaster Light Staff stay as late specials. Archived: Novice Light, Poison, Water and Dark Staffs. Other damage types come from a Wand and a Tome.
- **Gem bolts** (owner: "only high-value gems, maybe one low value gem - quartz bolt"): Topaz, Ruby, Sapphire, Emerald, Amethyst, Diamond and Quartz Bolts stay. Archived: Rose Quartz, Turquoise, Amber, Jade and Onyx Bolts. **This amends the gem pass:** a low-value gem's set is now a Wand and an Orb, not a Bolt (Quartz excepted).
- **Copper and Iron Bow and Wand** (owner: "Cut them"): already marked to leave the game when the Fletching bows and Enchanting wands arrive (November ruling); nothing else in the plan is made from them. For the director at that time: three test files mention them (CombatGear.test.js, the render golden fixture, one save-bank fixture).

Next: special weapons (arrows; bows and crossbows; thrown; melee; wands; enchanted).

### Special arrows and thrown weapons (owner, 21 Dec)

Answers: element arrows "Six, one per type"; trick arrows "Four"; part arrows "Yes" (one piece per part); thrown "Six, keep the blowpipe as well."

- **Element arrows, one per damage type** (matching the six gem bolts): Fire, Venom (Poison), Lightning (Electric), Ice, Devil Barb (Dark), Holy (Light). Archived: Magma Glass Arrow, Frost Fang Arrow.
- **Trick arrows:** Piercing, Sleep, Explosive, Gold-Fletched. Archived: Broadhead, Flash.
- **Stone and part arrows:** Bone Arrow (now made straight from Bones), Flint Arrow, Nightmare Arrow. Archived: Bone Bolt, Bone Arrowheads, Scorpion Arrow.
- **Thrown:** Leather Sling, Boomerang, Bamboo Blowpipe, Chain Bola, Coral Javelin, Harpoon of the Deep. Archived: Sling Stones, Silk Bola. The blowpipe has no darts in the plan yet.

### Special bows and crossbows (owner, 21 Dec)

- **Blowpipe** (owner: "Blowpipes can fire bolts, essentially just a thematically distinct crossbow. Probably gives some kind of bonus when using poison."): the Bamboo Blowpipe fires bolts like a crossbow, and poison bolts hit harder from it. The poison bonus is a new effect for the effects review.
- **Early special bows** ("Horn Bow and Driftwood Bow"): archived Thorn Bow, Bamboo Bow, Bone-Backed Bow.
- **Later special bows** ("Six: drop the demon twin"): Dragon Horn, Salamander, Flight, Archdemon, Dragon and Starfall Bows stay; Warlock Horn Bow archived.
- **Special crossbows** ("Four: drop the Bamboo Crossbow"): Repeating Crossbow, Crimson Arbalest, Void Crossbow, First Light Arbalest stay.
- Nightmare Glue (an in-between part of the Nightmare Hoof) had only the Warlock Horn Bow left to make, so it is archived too.

### Special melee weapons (owner, 21 Dec)

Answers: odd shapes "Six, by the metal rule"; part weapons "One per part"; gem weapons "Eight". 21 archived.

- **Odd shapes kept:** Flint Knife, Leather Bullwhip, Bamboo Fighting Staff, Copper Spear, Silver Spear, Adamantine War Pick. Archived: Nail Club, Many-Eyed Sabre, Iron Halberd, Bloodwood Reaper.
- **One weapon per monster part:** Raptor Claw Sickle (Claw), Stinger Spear (Stinger), Death Knight Greatsword, Harpoon of the Deep (Leviathan), plus the singles Frost Fang Dagger, Snakeskin Whip, Beak Hook, Wyrm Fang, Petrified Club, Dragon Bone Polearm, Hill Giant Maul, Dragon Horn Dagger. Archived: Claw Dagger, Ember Claw Dagger, Bone Devil Barbed Spear, Death Knight Flail, Leviathan Spine Spear.
- **Gem and material weapons kept:** Bell Mace, Wisp-Light Sword, Rose Quartz Mace, Jade-Hilt Sword, Ember Core Warhammer, Black Glass Sword, Star Core Blade, First Light Sword. Archived: Obsidian Knife, Amber Pommel Sword, Flash Pommel Sword, Ember Sabre.
- **In-between parts removed:** Claw Blade, Barbed Spear Head, Giant Knuckle Maul Head (the Maul is Bones and Adamantine), Dragon Bone Ash, Coral Spear Head (the Javelin is a Broken Blade and Iron), Polished Amber Fossil, Flash Powder, Fire Giant Hammer Head.
- **Amber Fossil** lost its only use, so by the jobless-parts rule it is now a trinket: the old bug in the amber brings a little luck.
- Summoner staffs untouched: Bone Sceptre, Titan Caller's Staff. Beast Heart is down to one use (Frost Fang Dagger).

### Wands, top staffs and enchanted weapons (owner, 21 Dec)

Answers: special wands "Five, one per element"; enchanted weapons "Nine: one fire sword, one shadow bow".

- **Gem wands** stay (Turquoise, Pearl, Amber, Rose Quartz, Jade, Onyx), by the gem rule.
- **Special wands, one per element:** Cedar Master (Nature), Ghostwood (Dark), Moonwood (Light), Emberwood (Fire), Stormwood (Electric). Archived: Heartwood Wand, Wand of Nightfall.
- **Top staffs** stay: Grandmaster Dark, Grandmaster Light, Staff of the Black Wood, Staff of Nothing.
- **Enchanted weapons kept (9):** Flaming Iron Sword, Ember Maple Bow, Shadow Mythril Dagger, Cursed Iron Cleaver, Featherweight Mythril Rapier, Shadowfang Adamantine Claws, Stormcut Darkmetal Chakram, Ashen King's Greatsword Rekindled, Starlit Darkmetal Katana. Archived: Burning Mythril Sword, Hellfire Darkmetal Sword, Shadow Ebony Bow.

Weapons pass closed: 202 weapons at the start, 162 now.

## Topic pass 14: Trinkets and off-hands

Taken in three rounds: off-hands, then crafted rings, amulets and monster-part jewellery, then bags, kits and archer gear. Settled by earlier rules and left alone: the gem Orbs, the Circlets, the found rings and amulets, the jobless-part trinkets.

### Off-hands (owner, 21 Dec)

Answers: instruments "Six"; banners and lanterns "Four"; books "Eight"; the rest "Ten". 59 off-hands down to 35.

- **Horns and instruments kept:** Hunting Horn, Lute, Conch Horn, Shaman's Drum, Harp, Leviathan Horn. Archived: War Horn, Powder Horn, Fiddle, Herd Bell, Hand Bell, Snake Rattle.
- **Banners and lanterns kept:** Wolf Banner, Guild Banner, Skull Lantern, Spirit Lantern. Archived: Bear Banner, Bone Banner, Black Flag, Salamander Lantern.
- **Books kept:** Apprentice's Primer, Restored Spellbook, Star Tome, Sun Tome, Warlock's Black Tome; Hymn Book, Guild Cookbook, Black Book. Archived: Water Tome, Wind Tome, Prospector's Notebook, Bestiary of the Deep, Void Notes, Dragon Treatise.
- **The rest kept:** Copper, Gold and Moonsilver Sceptres, Bone Rod, Crystal Focusing Lens, Mirror of the Frozen Heart, Offering Bowl, Communion Cup, Dragon Horn Relic, Bone Dice Cup. Archived: Warding Rod, Crystal Pendulum, Mote Prism, Moon Tear Lens, Gold Incense Burner, Dark Chalice, Silk Leash, Petrified Wood Shield.
- **In-between parts left with nothing to make, archived:** Silver Braid, Salamander Essence, Void Sample.
- Down to one use: Blood Ruby (Crimson Arbalest), Petrified Wood (Petrified Club), Dragon Sample (Woken Fossil Dragon), Crystal Prism (Sun Shard Prism).

### Crafted rings, amulets and jewellery (owner, 21 Dec)

Answers: part jewellery "One per part"; gem pieces "One per gem"; lucky and plain pieces "Seven"; special pieces "Fifteen". 31 archived.

- **One piece of jewellery per monster part:** Bone Ring (Bones), Claw Necklace (Claw), Fang Amulet (Fang), Dragon Bone Shoulder Guards, Demon Horn Ring. Archived: Carved Bone Hairpin, Bone Lockpicks, Carved Bone Bracelet, Bone Whistle, Bone Amulet, Bone Shoulder Guards, Claw Charm, Ember Claw Charm, Claw Bracers, Talon Pendant, Pack Leader Bracers, Dragon Bone Neck Ring, Fossil Dragon Shoulder Guards, Warlock Horn Ring. The ten single-part pieces stay.
- **One per gem:** Jade Cicada Charm, Rose Quartz Pendant. Archived: Jade Belt Hook, Jade Hairpin, Rose Quartz Bracelet, Rose Quartz Prayer String.
- **Lucky and plain pieces kept:** Lucky Rabbit's Foot, Clover Charm, Pixie Dust Charm, Golden Maple Brooch, Lucky Doubloon, Little Bell Earrings, Giant's Belt. Archived: Lucky Penny Pendant, Lucky Iron Ring, Copper Brooch, Copper Arm Ring, Needle Brooch, Silver Bell Anklet, Moonsilver Bracelet.
- **Near-twins archived:** Champion's Buckle, Paladin Relic Medal, Changeling Mirror Charm, Moonsilver Collar, Prayer Shawl, Silk Cravat.
- **In-between parts:** Rose Quartz Beads archived (nothing left to make); Bone Beads removed, the Bone Prayer Beads are made straight from Bones and String. Paladin Gilt Bar is down to one use (Redeemed Paladin).

### Bags, archer gear and dice (owner, 21 Dec)

Answers: bags "Eleven, one per job"; archer gear "Six"; dice "Weighted Bone Dice only". 15 archived.

- **Bags and kits kept:** Potter's Kit, Harvest Basket, Bait Pouch, Miner's Satchel, Mote Pouch, Map Case, Loot Bag, Alchemist's Satchel, Burglar's Roll, Specimen Kit, Explorer's Pack. Archived: Belt Pouch, Silk Coin Purse, Courier's Satchel, Scroll Case, Specimen Satchel.
- **Archer gear kept:** Leather Quiver, Ranger's Quiver, Moon Cloth Quiver, Leather Bracer, Storm Eel Bracer, Spotter's Monocle. Archived: Python Quiver, Studded Bracer, Bone, Horn and Jade Thumb Rings, Topaz and Ruby Archer's Rings.
- **Dice:** Weighted Bone Dice stays. Archived: Giant's Dice, Bone Dice Cup, Giant Bone Dice Blanks.

Trinkets and off-hands pass closed: 283 at the start, 214 now (145 trinkets, 34 off-hands, 19 rings, 16 amulets).

Next: potions, elixirs and poisons; tools; camps and nodes; "Other material" leftovers.

## Topic pass 15: Potions, elixirs and poisons (owner, 21 Dec)

Left for the effects review: the 39 potions already live or planned, and the six trophy elixirs (Golden Koi, Death Knight's, Ashen Crown, Champion's Laurel, Idol's Gold, Black Ink).

Answers: lures "Six"; new weapon poisons "None"; skill and rest draughts "Four"; combat draughts and flasks "Eight". 21 archived.

- **Camp lures kept** (a new mechanic, for the owner's review): Blood Bait, Honey Trap, Grave Dirt Lure, Ember Lure, Brimstone Incense Burner, and the fishing Rainbow Bait. Archived: Glow Jar Lure, Saucer of Milk, Fly Bait, Rotten Meat Lure, Seaweed Bundle Lure.
- **Weapon poisons:** only the three planned ones (Creeping, Numbing, Corrosive). Archived: Sleeping Venom, Weakening Poison, Fear Venom, Stiffening Venom, Spreading Plague, Forgetting Draught.
- **Skill and rest draughts kept:** Dyer's Eye, Note-Taker's, Silver Tongue Tonic, Night Shift. Archived: Fine Fingers, Heartwood, Gill, Second Wind, Wake.
- **Combat draughts and flasks kept:** Brawler's Tonic, Spellwell, Bubble Shield, Vanishing, Sixth Sense, Piercing Shot, Fire Flask, Cleansing Mist Flask. Archived: Night Eye, Deepwater, Shrinking, Storm Rod.
- Ginseng Draught (an in-between part with no use) archived. Untouched: Rustproof Wax, Mould Wash, Silkening Bath.
- Open: Lost Elixir of Life (an ultra-rare find) has no use. Down to one use: Bottled Shadow (Vanishing Draught), Grave Dust (Grave Dirt Lure). Venom now goes into the Venom Arrow and Stinger Spear only.

## Topic pass 16: Tools (owner, 21 Dec)

Owner: "I want these to be primarily sourced through smithing, we don't really need special themed tools." Then: one-off smithed tools "Archive all five"; enchanted tools "Archive all three". 30 archived; no new tool drafts remain.

- **Tools are the 17 in the game:** Woodaxe and Pickaxe in Copper, Iron, Mythril, Adamantine and Darkmetal; Mythril, Adamantine and Darkmetal Harpoons; Fishing Rod, Fine Fishing Rod, Master Rod; the Trap; Rusty Pickaxe and Rusty Woodaxe.
- **Archived themed tools (22):** Drop Spindle, Hand Net, Weaving Shuttle, Measuring Rod, Darning Mushroom, Crayfish Trap, Crabbing Line, Leather Bellows, Fletching Jig, Bee Smoker, Bamboo Steamer, Driftwood Fishing Rod, Lobster Pot, Glass Cloche, Obsidian Fish Knife, Maple Shuttle, Venom Milking Glass, Marble Mortar, Silk Grapnel, Silk Pavilion, Lava Rod, Leviathan Gaff.
- **Archived one-off smithed tools (5):** Copper Smith's Hammer, Copper Chisel, Copper Felling Wedge, Copper Mortar, Oven Rake.
- **Archived enchanted tools (3):** Glowing Copper Pickaxe, Deep-Calling Master Rod, Shock Mythril Harpoon.
- Leviathan Spine Harpoon Head (in-between) removed; the Harpoon of the Deep is made straight from Leviathan Scale.
- Note: the three fishing rods and the Trap are made in Crafting, not Smithing; left as they are.

## Topic pass 17: Camps, fishing spots and nodes (owner, 21 Dec)

Left alone: the enemy camps (one per kept enemy; missing camps wait for the sources pass), Leylines, Shrines, farm plots.

Answers: hollow nodes "Archive all nine"; doubled treasure sites "Fold the two closest".

- **Archived, nothing of their own left:** Hidden Oasis, Glowing Bay (Fishing); Fish Pond, Mushroom Log (Farming); Fairy Ring (Forestry); Lapis Seam, Crystal Dunes, Deep Amber Seam, Lava Tube (Mining). The last five were kept by hand on 18 Dec, before their special finds were cut.
- **Folded:** Smugglers' Cellar into the Smuggler's Cache (which now also gives the Smugglers' Ledger and Smuggler's Earring); Dwarven Ruin into the Dwarven Hoard (same Lost Dwarven Hammer).
- Kept as pairs: Ancient Barrow and Barrow Cache; Treasure Isle and Pirate Cache.
- Down to one use: Torch (Buried Chest), Mushroom Spores (Mushroom Bed), Torn Map Scrap (Lost Mine).

## Topic pass 18: Leftover materials (owner, 21 Dec)

Answers: crafted things nothing uses "Archive all"; found things nothing uses "Treasures become trinkets, the rest go"; in-between parts feeding one item "Remove them".

- **Crafted dead ends archived (39):** Rune Block, Whalebone Rib Beam, Golden Bait Loaf, Cellar Mould, Parchment Scroll Blank, Black Quill, Sealing Wax, Fine Parchment, Amber Beads, Seaweed Ash, Hourglass Seed, Blasting Charge, Thunderbird Quill, Watchtower Lens, Polished Black Coral, Ebony Veneer, Void Lens, Sun Shard Prism, Crystal Prism, Titan Moonstone Pane, Forbidden Book, Forged Royal Decree, Prepared Parchment, Four Wyrm Seal, Drowned Bell Rite, Star Offering, Thunderbird Fletching, Salt Solution, Grave Sample Box, Fossil Cast, Silver Powder, Thunderbird Hook Blade, Nightmare Iron, Squid Beak Hook Blade, Ashen Cinder Fuel, Beast Bait, Djinn Token, Thunderbird Token, Fairy Invitation.
- **Finds archived (8):** Ash, Cloud Tuft, Bottled Note, Maypole Ribbon, Collection Plate, Merchant's Strongbox, Temple Gold Plate, Royal Sceptre.
- **Treasures now trinkets, effects are drafts for the effects review (11):** Lost Dwarven Hammer, Jewelled Cutlass, Drowned Trident, Thousand-Year Ring, World Tree Leaf, Lost Elixir of Life, Signet Ring, Lost Miner's Diary, Gnome Blueprint, Stolen Jewels, and Djinn's Lamp (the Sand Djinn's one drop, left jobless when the Djinn Token went).
- **In-between parts removed (15):** Clear Spirit (this amends the food pass, where it stayed as the potion base; only the Spellwell Draught still used it), Blight Wash, Golden Roe, Glowing Honey, Maple Syrup, Jade Disc, Fin Webbing, Star Scroll Stock, Barrow Iron, Clockwork Plates, Pirate Gold Bar, Old Knight Steel, Void Steel, Brocade, Fireproof Cloth. New recipes: Spellwell Draught = Water, Wisp Light; Mould Wash = Water, Sulphur; Golden Koi Draught = Golden Koi; Glowing Honey Cakes = Honey, Wisp Light, Flour, Egg; Maple Candy = Maple Sap, Butter; Robe of the Still Mind takes Jade; Tidecaller Fins = Fish Scales; Star Tome = Moon Tear, Star Focus; Barrow Helm = Old Armour Plate, Iron Ingot; Harness of the Temple Warden = Clockwork Heart, Old Armour Plate; Drowned Captain's Coat = Broken Crown, Old Chain; Old Knight Harness = Old Armour Plate; Staff of Nothing takes Darkmetal Ingot; Brocade Coat = Satin, Gold Thread, Pearl Buttons; Fireproof Coat = Fire Thread, Salamander Skin, Fire Core.
- **Left alone:** the 35 or so in-between parts that feed a building, shrine, summon or node; planned seeds; set members (Yew and Willow Planks, Darkmetal Nails, Storm Core, Void Core, the Focuses, Sungold Ingot).
- **Open, newly without a use:** Ship's Bell (Sunken Galleon), Black Coral (Great Reef, Sunken Temple), Chalk (Garden Gnome's drop), Tar (the Tar Pit's main yield), Salt (planned). Still open from before: Sugar, Lizard Scale, Storm Core, Void Core, Ginseng Seed.
