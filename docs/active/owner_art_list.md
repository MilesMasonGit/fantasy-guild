# Owner art list

What the owner draws, in one place, so art is ready before the code that uses
it. Sizes are in art pixels (1 art pixel = 1 pixel in the file). Status:
**ADAPT** = existing art needs edits; **NEW** = to draw. Update this page as
pieces are finished (strike them or delete the row).

Sources: [research/terrain_art_list.md](research/terrain_art_list.md) (owner
answers L-1 to L-10, 2026-10-09) and
[research/animation_menu.md](research/animation_menu.md) (owner picks,
2026-10-09). Pixel frames need no art: the demo's two pictures ship
(UI_STYLE "Pixel frames").

## 1. Terrain

**Decided look**: same pixel size as Tokens (the 16 px set,
`public/assets/playmat/terrain/template/ter_*.png`), **muted and a little
dark**: about 85 % brightness and 70 % colour of today's sheets. One
**seamless** 64 × 64 sheet per ground (four copies in a 2 × 2 square show no
seam), 6–10 colours, quieter than Tokens (lower contrast, no dark outlines).
Edges, beach rims, shallows and blends between biomes are done in code:
nothing to draw for them. Terrain code comes with brief 80, after the Atlas.

| Piece | Size | Status | Notes |
|---|---|---|---|
| Muted grass, earth, rock, sand, water sheets | 64 × 64 each (5) | **ADAPT** | Re-colour today's `ter_grass`, `ter_dirt`, `ter_stone`, `ter_sand`, `ter_water` to the muted palette (or brief 80 tints them in code; draw only if the tint looks wrong) |
| Gravel (scree) ground for Mountain | 64 × 64 | **NEW** (or ADAPT from rock) | Lighter loose stones, showing through rock in clumps |
| Grass and rock alternates (optional) | 64 × 64, 1–2 each | **NEW** | So the repeat hides; consider 128 × 128 |
| Forest scatter: wildflowers ×2–3, mushrooms ×1–2, fallen leaves/twigs ×1–2 | 16 × 16 | **NEW** | Flat; must not look workable |
| Forest scatter: ferns / grass tufts ×2 | 32 × 32 | **NEW** | |
| Mountain scatter: pebbles ×2–3, hardy grass tufts ×1–2 | 16 × 16 | **NEW** | No boulders or crystals (those are Tokens) |
| Mountain scatter: flat cracks ×2 | 32 × 32 | **NEW** | |
| Coast scatter: shells ×2, starfish, seaweed | 16 × 16 | **NEW** | |
| Coast scatter: driftwood, reeds ×1–2 | 32 × 32 | **NEW** | |
| Wet-rock scatter (Mountain + Coast) ×1–2 | 16 × 16 | **NEW**, low priority | |

**Ground looks for the new biomes and terrain shares** (briefs 980 and 990; owner, 2026-11-29: Mountain turf and Coast dune grass first). Each is one seamless 64 × 64 sheet in the decided look above; until drawn, the game uses an existing look recoloured as a stand-in. Pictures of every stand-in: `docs/active/research/ground_gen/round3_*.png`.

| Piece | Size | Status | Notes |
|---|---|---|---|
| **First:** alpine turf (Mountain's grass), dune grass (Coast's grass) | 64 × 64 each | **NEW** | Mountain and Coast show grass for the first time once terrain takes real shares |
| Grass looks: lavender rows (Lavender fields), basin grass (Geyser basin), scorched grass (Volcano), grey-olive grass (Ash waste), tundra (Snowfield) | 64 × 64 each | **NEW** | Lake country and the Desert use meadow grass for now |
| Stone looks: dry rock (Lavender fields), ochre crust (Yellowstone), pale crust (Geyser basin), ash (Ash waste), snow and ice (Snowfield) | 64 × 64 each | **NEW** | Sand (Coast, Desert) and basalt (Volcano) exist |
| Water looks: grey pools (Ash waste), dark lakes (Snowfield) | 64 × 64 each | **NEW** | |
| Transition grounds: mud and reeds (round fresh water), scree (at the foot of rock, one per Stone look or one shared) | 64 × 64 each | **NEW** | The owner picked broken margins (treatment C); the beach uses the Coast's sand, which exists |

⚠️ `prop_tree_oak` and `prop_tree_maple` are also the Oak and Apple Sapling
Tokens' art; don't redraw them as scenery.

## 2. Effect animations

**Owner's format (2026-10-09): 8 fps (125 ms a frame, like the hero
animations), 64 × 64 cells** to match the Tokens they play over, as a
horizontal strip. The cell sizes below were the research's suggestion; the
owner's 64 × 64 replaces them. Progress is slow and nothing is ready yet; the
player for these is T-138 (built when the first strips exist).

| Effect | When it plays | Frames | Research cell size (superseded: 64 × 64) |
|---|---|---|---|
| Falling leaves | Forestry strikes on trees | 6 | 16 × 16 (or 3 leaf variants 8 × 8) |
| Rock chips and sparks | Mining strikes | 4 | 16 × 16 |
| Dust puff | Construction strikes, buildings finished, Tokens landing | 5 | 32 × 16 |
| Water splash or ripple | Fishing | 5 | 32 × 16 |
| Anvil sparks | Smithing strikes | 4 | 16 × 16 |
| Wood chips | Sawing / woodcutting stations | 4 | 16 × 16 |
| Steam or smoke puff | Cooking stations while worked (loops) | 6 | 16 × 24 |
| Hit spark | A landed combat hit | 3 | 16 × 16 |
| Knockout poof | An enemy beaten | 5 | 32 × 32 |
| Grain puff | Farming | 4 | 16 × 16 |
| Rare shine | A rare item on the floor | 4 | 16 × 16 |
| *Later*: loot glint, used-up crumble | — | 3 / 4 | 8 × 8 / 64 × 64 |

## 3. Other art already asked for

- A **quill icon** for the hero panel's Edit button (brief 30 eye-check).
- Hero **recolour presets** need the hero sprites split into recolourable
  parts (clothing, skin): D7, design detail to come.
- **Token card art, 256×256, one scene per activity** (NEW,
  [concept_info_layers.md](concept_info_layers.md)): the full-art backdrop
  behind a Token's card. One per Starting skill and trade (mining, forestry,
  farming, cooking, smithing and the rest); a Token can also name its own
  picture in the CMS (Token editor, **Card art**). Exists today: one fishing scene and four stations in
  `public/assets/backgrounds/`.
  - **In use since brief 120 C3**: fishing (`skills/b_fishing`), mining
    (`cards/b_mine`), smithing (`station/b_smithy`), cooking
    (`station/b_kitchen`). A spawner uses the scene of what it spawns.
  - **Since brief 970 P6 (owner, 2026-11-29: the full scene on every card, behind the top band too), every skill has a scene; most are stand-ins borrowed from other art until drawn.** To replace one, draw a 256 × 256 hard-pixel PNG with the subject in the centre 128 × 128 and save it as `backgrounds/skills/b_<skill>.png` (`b_forestry.png`): the game picks it up after a restart with no code change. Stand-ins in use (paths under `public/assets/backgrounds/`): forestry `area/b_lush_forest`, farming `area/b_farmland`, crafting `station/b_clay_kiln`, alchemy `cards/b_cellar` (the Cellar's own picture), construction `area/b_guild_hall_castle`, fletching `area/b_forest_ruins`, tailor `area/b_fishing_village`, enchanting `area/b_village_occult`, faith `cards/b_wishing_well` (the Wishing Well's own), summoning `area/b_hidden_valley`, crime `cards/b_tavern` (the Tavern's own), science `area/b_library`; enemies and enemy camps by combat style: melee `invasion/b_invasion_battlefield`, ranged `invasion/b_invasion_forest`, magic `area/b_jungle_temple`, stealth `area/b_swamp`. Pictures of every card with its stand-in: `docs/active/research/card_layouts/built_all.png`.
- **Token card Demolish icon** (owner, 2026-11-30: "I'll make a better icon later but for now use a bomb icon"): a bomb, about 11 × 11 art pixels (drawn at 2×), to replace the code-drawn placeholder in `src/ui/components/drawer/bombIcon.js`. The Controls panel's Demolish button still uses the red X. Also code-drawn in the same style (owner, 2026-11-30): **the Encyclopedia's open book**, about 13 × 10 art pixels at 2× (`src/ui/components/base/PixelBook.jsx`), on the Token card, the Item drawer and the hero's skill panel; the nav bubble's Encyclopedia icon is still a stock outline book.
- **Small UI icons** for the card's lines and the mat (NEW; placeholders until
  drawn): clock (cycle time), charges, regrow, spawn, grow, turn, the problem mark
  ("!", recoloured yellow and red in code).
  - **The card's icons are on the card now** (brief 120 C3), 8 × 8 drawn at
    2×, in the text colour. The placeholders are drawn in code
    (`PixelGlyph`; the style sheet page shows them under "Card icons").
    **Turn** (a Token that may turn into another) joins the list.
  - **Encyclopedia** (NEW 2026-10-30, brief 300): a book (the "look it up"
    link on cards and in the Bank's tooltip line), a tick (collected this
    run) and a back arrow, 8 × 8 at 2×, placeholders in `PixelGlyph` until
    drawn. Its menu bubble uses a Lucide book like the other bubbles. Its
    chart (display choices of 1 November) marks a fight's line with the
    Melee skill icon standing in for a **Combat** mark (16 × 16, like the
    skill icons; crossed swords, say), and draws a sapling or stump on a
    line with the grow and regrow marks above. The inspect magnifier is gone.
  - **Bank** (NEW 2026-11-05, brief 400 B2): a **small lock** for a locked Bank tab
    (`u_lock.png` is 64 px and a tab is 40, so it cannot draw there at a whole scale)
    and the **unknown item "?"** (in the Bank, recipe and drop lists), 8 × 8 at 2×,
    placeholders in `PixelGlyph` (`lock`, `unknown`) until drawn.
  - **Away summary** (NEW 2026-11-06, brief 440 A1): a small **on the mat** mark beside an
    item's count in "While you were away" when some of it still lies on the mat, 8 × 8 at
    2×, a placeholder in `PixelGlyph` (`mat`, a little 2 × 2 tile grid) until drawn.
  - **Effect badges** (NEW 2026-11-12, brief 600 B3): one icon per named effect, on the Token
    card's badge chips (8 × 8 at 2× in the row, 1× on an item line's chip). Placeholders in
    `PixelGlyph` until drawn (the effect → icon map is `EFFECT_GLYPH` in
    `src/ui/components/board/effectBadgeText.js`; swapping a picture in is a small code change):
    Speed (`clock`), Yield (`plus`), Growth (`grow`), XP (`star`), Double Loot and Double Item
    (`x2`), Preservation (`jar`), Refresh (`regrow`), Lucky (`sparkle`), Efficiency (`less`, a down
    arrow), Abundance (`charges`). The Hero Effects chip uses the working hero's 16 × 16 face.
  - **The problem mark is on the mat now** (brief 120 C1), 16 × 16, drawn at
    the Token's own pixel size at a Token's centre with a hard black shadow.
    The placeholder is today's `ui/u_alert_yellow.png` and `ui/u_alert_red.png`;
    a new single "!" replaces both.
- **Map mode cursors** (NEW, [concept_map_tools.md](concept_map_tools.md)):
  the cursor over a Token in Disallow mode (muted grey) and in Demolish mode
  (red); about 11 × 11, drawn at 2×. Code-drawn placeholders (a crossed
  circle, an X) stand in until then.
- **The content roadmap** (2026-11-18): everything to draw for the planned content is on the [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za), by rung, with a lock and a drawn mark per entry; it's built from [the catalogue](content_catalogue.json). The pages that hold each skill's rulings: [food and drink](content_food_and_drink.md), [Smithing](content_smithing.md), [Fletching](content_fletching.md), [Enchanting](content_enchanting.md), [Tailor](content_tailor.md), [Crafting](content_crafting.md), [Mining and Forestry](content_mining_forestry.md), [Construction](content_construction.md), [Fishing](content_fishing.md), [Farming](content_farming.md), [Alchemy](content_alchemy.md). The board replaces merging them here.
- **The very early game** (NEW, brief 480): a Scrap Heap Token; Rusty Woodaxe, Rusty Pickaxe and Rusty Sword; a small slime if the slime folder has none that fits; Limes uses `e_slurm` scaled up until a larger one is drawn, if one is wanted. Stand-ins until drawn.
- **Title screen** (NEW, brief 450): a game logo and a title painting. Placeholders until drawn: the name in the display font over a banner picture. **Drop them in as** `public/assets/ui/u_title_logo.png` and `public/assets/backgrounds/title/b_title_painting.png`: the game picks them up with no code change (drawn at whole multiples, pixelated).
- **Top bar icons** (NEW, [concept_map_tools.md](concept_map_tools.md); the owner keeps the gold coin for Upkeep, 2026-11-03, so only the Token icon is wanted): a
  Token icon (Tokens 45/128) and an upkeep icon (Upkeep 2/min), shown at
  32 px in the bar's item bars (the Region name has no icon now: its banner
  lies behind it). Placeholders until drawn: the tree and coins from
  `public/assets/ui/`.
- **Quest board Token** (NEW 2026-10-20, [concept_quests_tutorial.md](concept_quests_tutorial.md)
  "The quest board"): one notice board standing at the bottom-left of every
  mat; placeholder until drawn.
- **Controls strip icons** (NEW 2026-11-23, [brief 830](briefs/830_playmat_declutter.md)): Demolish, Find Heroes, Find Tokens, Find Enemies, Find Items (floor loot), a search icon, and the big banners' show/hide icon. Style-kit placeholders until drawn. The top bar's left end shows the **Tabletop Guild** logo (text until drawn; the same `u_title_logo.png` as the title screen unless you want a different one).
- **Banner ribbon** (NEW 2026-10-19, [concept_notifications.md](concept_notifications.md)
  "Banners"): a wide scroll or ribbon (~480 px) with a gold-edged and a
  red-edged version, room for a big sprite on the left and two lines of text;
  the style kit's studded frame until drawn. (The log button icon is dropped
  with the log, T-193.)
- **Night-sky backdrop for the Hall screen** (**HAVE**, 2026-10-15:
  `playmat/screens/bg_nightsky_1.png` and `bg_nightsky_cloud_layer.png`;
  [concept_guild_hall.md](concept_guild_hall.md) "The look of the sky").
- **Upgrade star sprites** (NEW): one per state (locked, buyable with two
  twinkle frames, bought, maxed gold), drawn to read apart from the
  backdrop's stars; code-drawn stars stand in until then.
- **The Atlas tome** (NEW, [concept_atlas_tome.md](concept_atlas_tome.md)): a giant open book seen from above,
  filling ~90 % of the screen, as the backdrop the Atlas UI sits on; the map
  table's edge with a candle and a compass around it; ribbon bookmarks for
  the two sections. Placeholders until drawn.
- **Area banners**: the 19 in `backgrounds/area/` are in use (Region rows,
  the top bar, travel); a place settled on the world map shows its main
  biome's.
- **Stone terrain pieces** (NEW when ready, brief 330 W3): the ground of a Stone outcrop (bare rock where mines and quarries stand), on any biome's ground and on the mountain's too, so it must read apart from the mountain's own rock. Code draws pale grey slabs and scree from rules until then (the `stone` look in `terrainRegistry.js`).
- **The darkened mat** (NEW when ready, brief 330 W3): how a place held by its arrival looks. Code shades the ground with a dark wash and dims every Token but the enemies and the Hall until then; a mood (dusk, smoke, fog) or a frame would replace it.
- **World map board tiles** (NEW, owner picked C on 2026-11-06, built with code stand-ins in brief 380 M2): a thick tile base per kind of land, its top in that land's ground and a side in its earth colour. Files in `public/assets/ui/world/`, drawn at 2x:
  - `world_tile_highland.png`, `world_tile_woodland.png`, `world_tile_plains.png`, `world_tile_wetland.png`, `world_tile_riverside.png`, `world_tile_hall.png`: 84 x 78 art px each, the top face a flat-topped hex 84 wide and 73 high in the top 73 rows, the side showing in the 5 rows under it; the map stands the place's Token on it and the item plate below its middle.
  - Rope for the ring lines: `world_rope_flat.png` (a horizontal hex edge), `world_rope_rise.png` (/), `world_rope_fall.png` (\), each one hex edge long (42 art px), centred on the edge's middle; `world_rope_knot.png` on each corner.
  - Optional, for the painted world beneath: `world_symbol_highland.png`, `world_symbol_woodland.png`, `world_symbol_plains.png`, `world_symbol_wetland.png`, `world_symbol_riverside.png` (8 x 8: peaks, trees, field rows, reeds, waves).
  - Swapping one in: drop the file in and add its name to the `DRAWN` list in `src/config/worldMapArt.js` (one line).
- **Loadout slot kind marks** (NEW, 8 × 8, drawn at 2× in the bottom-right
  corner of a hero's filled loadout slot; code-drawn placeholders in
  `PixelGlyph` until drawn, shown on the style sheet page under "Loadout slot
  kind marks"). One per equip kind, suggested name `ui/u_slot_<kind>.png`
  (swapping them in for the placeholders is a small code change):
  - Hand (a held tool or weapon)
  - Hat
  - Chest
  - Trinket
  - Food
  - Drink
  - Consumable (potions, scrolls)

**Map items, size undecided (owner, 2026-12-16).** All 32 map items (9 Prospecting Maps, 23 camp maps) show a Token's 64 px picture. Either each gets a 32 x 32 item picture, or the game learns to show "large items" at a bigger size. Hold the drawing until the owner picks.

## 4. Skill loops (brief 230)

From the skill loops interview (owner, 2026-10-22 to 2026-10-24,
[concept_skill_loops.md](concept_skill_loops.md)). Token size, like today's
Tokens. Stand-ins from existing sprites until drawn.

| Piece | Status | Notes |
|---|---|---|
| Stump, one per tree species (Oak first, Fir next) | **IN ASSETS** (redraw if wanted) | A felled tree waiting to regrow. `t_stump_oak`, `_birch`, `_cedar`, `_ebony`, `_fir`, `_mahogany`, `_maple` are already in `public/assets/tokens/forest/` (S2a's QA scene uses the Oak and Birch ones); no Stump Token is authored yet (S8) |
| Forest Token, one per species (Oak first) | **IN ASSETS** (ADAPT if wanted) | Plants and regrows its own species nearby. `t_forest_*` exist for the same seven species |
| Sapling and Tree per species | **IN ASSETS** | `t_sapling_*` and `t_tree_*` for the same seven species |
| A Stump waiting for its Forest or its seedling | — (no new art) | Wears the yellow problem mark (`u_alert_yellow`, the placeholder every waiting Token uses) and, when stopped, the "Needs Oak Seedling" callout in the speech frame (S2a) |
| Fruit tree: Sapling, Fruiting, Bare per fruit (Apple first) | **NEW** / ADAPT | Picked, not felled (brief 230 S2b). Fruiting: `t_tree_apple` exists. Bare: drawn in place of the tree while it rests (the CMS Respawns block's Resting sprite, per fruit); stand-in `t_tree_oak`, a tree with no fruit, so a Bare apple tree looks like an oak until drawn. Sapling: today's Apple Sapling wears `t_sapling_maple` (no apple sapling picture yet). The S2b QA scene uses these stand-ins |
| Apple Orchard | **IN ASSETS** (redraw if wanted) | `t_orchard_red`; plants Apple Saplings in its reach and speeds their fruiting |
| A Bare tree waiting for its Orchard | — (no new art) | Wears the yellow problem mark, "Needs an Apple Orchard nearby to refill" on hover (S2b) |
| Empty vein rock, one shared | **NEW** | Every ore vein while it rests (brief 230 S3: drawn in place of the vein, not greyed; its name says which ore). Stand-in: `t_vein_stone`, which the Stone Outcrop also wears, so a resting vein looks like an outcrop until this is drawn. Name the new file anything; it is picked per vein in the CMS (Respawns, Resting sprite) |
| Mine, Minecart | ADAPT | Today's Copper Mine and Minecart sprites may do (`t_mineshaft_*`, `t_minecart_*` for seven ores; the S3 QA scene uses the copper ones) |
| Field: empty, growing (shared); ripe per crop (Wheat first) | **NEW** / ADAPT | Herb Garden likewise (ripe per herb). Built in S4: the empty and growing pictures are picked on the Field Token (CMS, Field block), the ripe one per crop on its recipe (CMS, Crop row). The S4 QA scene stands in `t_farmland` (empty), `t_garden` (growing), `t_field_wheat` (ripe wheat) and `t_field_lavender` (ripe herb); a wild wheat patch on a map is a Field drawn the same way |
| Herb Garden Token | **NEW** / ADAPT | Its own picture for the Shop and build list; on the mat it is drawn by its state like a Field. Stand-in `t_greenhouse` |
| Excavation Foundation, Battlefield Foundation | **NEW** | Brief 410: mineshafts and quarries; enemy spawners. Stand-ins until drawn: `t_foundation_granite`, `t_foundation_basalt` |
| Well, Composter, Beehive, Windmill, Dock | **NEW** | Support Tokens built on Foundations. S4 QA stand-ins: `t_well_wishing` (Well), `t_lumberpile` (Composter), `t_meadow` (Beehive; greyed while it rests and refills, or a resting picture of its own if drawn: an empty hive), `t_windmill` exists |
| Honey (item) | **NEW** | What a Beehive fills with beside Beeswax Comb (`i_honey`, which the comb wears today). The S4 QA scene registers a QA Honey on `i_honey` |
| Water types: sea, river, lake | ADAPT | One fishing-spot sprite each; the Shrimp Coast goes. The S5 QA scene stands in `t_coast` (sea), `t_fish_spot` (river), `t_lake_small` (lake), and `t_foundation_wood` for the Dock |
| Smithy | **NEW** | Hero-worked; replaces the Copper Anvil |
| Brewery, Kitchen, Alchemy Table | **NEW** / ADAPT | Stations; upgrades only faster |
| Bait, worms, a work potion, two drinks (items) | **NEW** | Item icons. The S6b QA scene stands in `i_potion_donut_green` (Birdwatcher), `i_potion_donut_orange` (Coffee) and `i_nest_bird` (Bird Nest); Beer has `i_beer` |
| Fishing Net and Trap (tool icons) | **NEW** / ADAPT | Held in one hand like the rod (brief 230 S5); a new game starts with a Trap in the Bank. Stand-ins: the Trap uses `i_fish_trap`; no net picture yet |
| Fish for the first catch pools | ADAPT / **NEW** | Trout, Salmon, Shark, Lobster, Tropical Fish icons exist (`items/fish/`); a Dolphin or Crab, if the pools want them, is new |
| Fishing Spot Token (sea; fresh water for rivers and lakes) | **NEW** | Brief 850: spots drift in on water cells and leave again. One 64 px Token sprite per water kind the spot block names; placeholders are whatever sprite the content agent's pack gives each spot kind (today's water Token art, `t_coast`, `t_fish_spot`, `t_lake_small`). Resting on a spot shows its fish's own item sprites in the speech bubble, so nothing new to draw for that |
| Rare spot kinds: Oyster Bed, Coral Reef, Shipwreck, Shark-Infested Waters (and the Fish Shoal as a spot) | **NEW** | One Token sprite each; placeholders from the pack until drawn |
| The inland water's look (rivers and lakes) | **NEW** / ADAPT | River and Lake are one water kept as two looks (content_fishing point 8); today they draw with the terrain's own water ground (the placeholder). Point the fresh-water ground at a new sheet once drawn |


## 5. Combat screen (brief 220 C6)

Small icons for the fight on the mat, the fight panel and its log, 8 × 8 drawn
at 2× (shown on the style sheet page under "Combat screen"). Placeholders are
drawn in code (`src/ui/components/combat/combatGlyphs.js`) until drawn;
swapping a picture in for one is a small code change.

| Piece | Status | Notes |
|---|---|---|
| Fight icon (crossed swords) | **NEW** | On the chip beside each fight's enemy (opens the fight panel), the panel's header and the log's "beats" line. Placeholder: gold crossed lines |
| Hit (a burst) | **NEW** | The versus card's hit row and the log's hits |
| Armour (a shield) | **NEW** | The versus card's resistances row (flat armour is gone) |
| Heart | **NEW** | The versus card's health row; the log's meals and heals |
| Venom drop | **NEW** | A Venom tick's float (red, outlined), a fighter's Venom status, the log's Venom lines (the status once named Poison) |
| Sunder (a cracked shield) | **NEW** | A fighter's Sunder status (each stack lowers their resistances) on the panel, its landing in the log (brief 280 V2) |
| Burn flame | **NEW** | A burn tick's float, a burning fighter's status, the log's burn lines |
| Crit star | **NEW** | The log's crits and boss moves |
| Miss dash | **NEW** | The log's misses |
| Potion | **NEW** | The log's "drinks" line (an elixir) |
| Loot bag | **NEW** | The log's "Drops" line |
| Knocked out (a down arrow) | **NEW** | The log's knockout and the "While you were away" Knocked out line |
| Enemy animation sheets | **NEW** (as wanted) | Only the Cow has one today (`e_cow_sheet`); every other enemy stands still in the fight panel's strip and loops nothing on the mat. A sheet is 4 × 4 frames of 64 px (rows 0–1 idle, 2–3 attack); registering one is a one-line code change |
| Damage type icons (12) | **NEW** | One per type and group: Slash, Crush, Stab, Fire, Ice, Electric, Poison, Light, Dark, Physical, Elemental, Special. Beside every hit's number in the floats (two for a bow's shot), on the versus card's hit and resistances rows, on the enemy card's hit, Resists and Weak to rows. 8 × 8 at 2× like the others; placeholders drawn in code (`combatGlyphs.js`, `dt_<type>`), shown on the style sheet page |

## 6. Hero orders (brief 260 O1)

| Piece | Status | Notes |
|---|---|---|
| "Needs a job" mark | **NEW** | Over the head of a hero whose ordered Token is gone for good, and beside their name on the hero bar. Placeholder: the yellow problem "!" (`u_alert_yellow.png`), 16 × 16 at the hero's art scale |

## 7. Camps (brief 260 O2)

| Piece | Status | Notes |
|---|---|---|
| Logging Camp, Mining Camp, Fishing Hut, Farmstead | **NEW** | One Token sprite each (64 px, a size-1 Token). Placeholders in the camps change pack: the unused Sawmill (`t_sawmill`), the unused iron mineshaft (`t_mineshaft_iron`), the Shrimp Market's fish stall (`t_market_fish`, 128 px) and the Windmill (`t_windmill`) |
| Reach icon | **NEW** | The card's line for a camp ("Forestry · 360 u"), 8 × 8 at 2× like the other card icons; placeholder drawn in code (a ring round a dot, `PixelGlyph` `reach`) |

## 8. Guild Hall stars (brief 320 H1)

| Piece | Status | Notes |
|---|---|---|
| A picture per star kind (XP, yield, work speed, a vein's rest, regrowth, camp reach, a Well line, the Infirmary, a loadout slot) | **NEW** (when ready) | The details panel's 128 px picture of an authored star (32 art px at 4×). Placeholder: the gold star (`ui_star_gold.png`); a star may name its own `sprite` |
| Each constellation's picture | **NEW** (when ready) | Drop it in as `public/assets/playmat/screens/constellation_<id>.png` (ids: hearth, vault, well, forestry, mining, smithing, fishing, farming, cooking, crafting, construction, alchemy); it draws at 2×, centred on the constellation's stars, under the lines, once finished (brief 390 G4). No code change needed |
| Upgrade chimes (sound) | **NEW** (when ready) | `public/assets/audio/sfx/hall_star_chime.ogg` (a star bought) and `hall_constellation_chime.ogg` (a constellation finished); a Kenney pot sound plays until they exist |

## 9. Skill icons (owner, 2026-11-02)

| Piece | Size | Status | Notes |
|---|---|---|---|
| Alchemy skill icon | 16 x 16 | NEW | stand-in until then: `s_flask` if it suits (T-297) |
| Construction skill icon | 16 x 16 | NEW | stand-in until then: `s_industry` if it suits (T-297) |
| Stealth skill icon | 16 x 16 | NEW | a combat skill with no sprite; the shared placeholder until then. On the hero sheet the icon alone identifies a skill (brief 340) |
| Tailor skill icon | 16 x 16 | NEW | a making skill (cloth and leather work) added 2026-11-22; the shared placeholder until then. Drop it in as `assets/skills/s_tailor.png` and the director points the skill at it |
| Specialist skill icons | 16 x 16 | NEW, later | with the specialist skill sessions; a shared plain placeholder until then |
| Faith skill icon | 16 x 16 | NEW (director, 2026-12-10) | Faith has no icon of its own yet; the shared placeholder until then |

## 10. Sounds (brief 380 M5)

| Piece | Status | Notes |
|---|---|---|
| A short fanfare for settling a place | **NEW** (when ready) | About two seconds, under the place's title. Save it as `public/assets/audio/sfx/settle_fanfare.ogg`; one line in `AudioSystem.js` (`settle_fanfare`) then points at it. Stand-in until then: Kenney's `doorOpen_1.ogg` |

## 11. Plain line icons to redraw as pixel art (brief 1180 K1, T-925)

Today these are thin line icons from an icon library (Lucide), not pixel art. Each
keeps working as it is until its picture arrives. Sizes: "on screen" is what the
game shows today; "art" is the file to draw, at the UI's usual 2× (the nav
bubbles follow their orb's 2×, 3× or 4×). Single colour (white or light) on a
transparent ground unless noted, so the game can tint them.

| Icon | Where it is used | On screen | Art | Status |
|---|---|---|---|---|
| Select (dotted box) | Bank toolbar, the Select / Done button | 11 px | 6 × 6 (or 8 × 8, the button grows a little) | **NEW** |
| Sort (two arrows, up and down) | Bank toolbar, the Sort button | 11 px | 6 × 6 (or 8 × 8) | **NEW** |
| Clear search (small x) | The Bank's and the Encyclopedia's search boxes, while something is typed | 12 px | 6 × 6 | **NEW** |
| Tick | A Bank tile picked in Select mode (top-right corner, white on green) | 11 px | 6 × 6 | **NEW** |
| Empty Bank (bank building) | The Bank grid when there is nothing in it or on that tab | 32 px | 16 × 16 | **NEW** |
| Slot mark: hand (tool or weapon) | Hero panel equipment slots, an empty slot's mark | 16 px | 8 × 8 | **NEW** |
| Slot mark: hat | same | 16 px | 8 × 8 | **NEW** |
| Slot mark: chest (shirt) | same | 16 px | 8 × 8 | **NEW** |
| Slot mark: gloves (fist) | same | 16 px | 8 × 8 | **NEW** |
| Slot mark: boots | same | 16 px | 8 × 8 | **NEW** |
| Slot mark: cape (wind) | same | 16 px | 8 × 8 | **NEW** |
| Slot mark: trinket (gem) | same | 16 px | 8 × 8 | **NEW** |
| Slot mark: food (drumstick) | same | 16 px | 8 × 8 | **NEW** |
| Slot mark: drink (cup) | same | 16 px | 8 × 8 | **NEW** |
| Slot mark: potion (flask) | same | 16 px | 8 × 8 | **NEW** |
| Slot mark: scroll | same | 16 px | 8 × 8 | **NEW** |
| Slot mark: unknown ("?") | same, for a slot kind with no mark of its own | 16 px | 8 × 8 | **NEW** |
| Edit (quill) | Hero panel, beside the X (edit name and look); the same quill renames a place in the Atlas drawer | 16 px | 8 × 8 | **NEW** (one drawing, both places) |
| Nav: Guild Hall (castle) | Nav bubble on the purple orb | 24 / 36 / 48 px | 12 × 12 | **NEW** |
| Nav: Item Bank (bank building) | Nav bubble on the gold orb (the Empty Bank icon above can be the same drawing, larger) | 24 / 36 / 48 px | 12 × 12 | **NEW** |
| Nav: Shop (folded map) | Nav bubble on the green orb | 24 / 36 / 48 px | 12 × 12 | **NEW** |
| Nav: Atlas (compass) | Nav bubble on the blue orb | 24 / 36 / 48 px | 12 × 12 | **NEW** |
| Nav: Encyclopedia (open book) | Nav bubble on the lime orb | 24 / 36 / 48 px | 12 × 12 | **NEW** |
| Nav: Settings (cog) | Nav bubble on the red orb | 24 / 36 / 48 px | 12 × 12 | **NEW** |
| Settings tabs: Display (screen), Game (floppy disk), Audio (speaker), Dev tools (wrench) | Settings, beside each tab's word (dark on the gold open tab) | 16 px | 8 × 8 each | **NEW** |
| XP sparkles | A reward row that gives XP, in the Atlas drawer and the Guild Hall's effects list | 20 px | 10 × 10 | **NEW**, low priority (gold) |
| Magnifying glass | The level-up bubble (brief 1210) | 16 px | 8 × 8 | **NEW** (director, 2026-12-10) |

Also line icons, but on the mat rather than the side screens (for when you get to
them): the mat's Find button and its five kinds (magnifier 18 px; heroes, trees,
house, skull, gem), the mat settings button (sliders, 28 px), and the place flag
(drawn from a line flag). The padlock on locked Bank tabs and the scroll arrows are
already pixel art.
