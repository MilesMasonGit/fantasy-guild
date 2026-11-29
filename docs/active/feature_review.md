Status: done 2026-11-28 (every system looked at with the owner; what needs building is briefed, rows 101 to 105, or ticketed)

# Feature review: is every system finished?

*Step 1 of the owner's roadmap (owner, 2026-11-28): make sure every game
feature is fully implemented, before the consistency audit, the UI pass,
supply chains and content, and balancing. One card per system: what the
player can do today, what the design docs promise, and what is missing or
half-built. Cards were read from the code on main (09f3e68d) by read-only
agents; paths are in the agents' notes, not repeated here. Unfinished
content is not a defect: a gap marked **content** goes to the content agent,
**code** to the director. The owner goes through the systems one at a time;
rulings are recorded under each system.*

## Where the review stands

| System | Looked at | Outcome |
|---|---|---|
| Science | 2026-11-28, explored | approved, brief 920 (queue row 101), T-770, T-766 |
| Faith, Crime, Summoning | 2026-11-28, explored | T-767, T-768; moving Tokens T-769 |
| Gathering (Mining, Forests, Fishing, Farming, events) | 2026-11-28, explored | T-771, T-772, T-773 |
| Making (stations, the seven making skills, buildings) | 2026-11-28, explored | approved, brief 930 (queue row 102), T-775, T-776, T-781 |
| The Shop, coins, items and the Bank | 2026-11-28, explored | brief 940 (queue row 103), T-777 to T-780 |
| Combat (styles, perks, the hit, enemies, loot, screen, health) | 2026-11-28, explored | brief 950 (queue row 104), T-314, T-782, T-783 |
| The Guild Hall and stars | 2026-11-28, explored | Giant Harvest Farming only; Wishing Well rank 1 bought at no cost (T-785) |
| Heroes | 2026-11-28, explored | first hero outside Bunk Beds (T-784) |
| The world map, rings and settling | 2026-11-28, explored | T-787 (every biome drawn); arrival enemies with no room stay lost |
| Saves and time away | 2026-11-28, explored | coins in the summary (T-778) |
| Limes, the Encyclopedia, notifications, the opening | 2026-11-28, explored | brief 960 (queue row 105), T-784 to T-786; thefts and coins T-779 |
| Settings and the desktop build | 2026-11-28, no questions | existing tickets (T-157, T-100, T-367); crash reports and Credits wait for the release plan |
| Dormant and endgame | 2026-11-28, explored | endgame parked for its own phase (T-788) |

**The short answer:** the engine is nearly complete. Almost every system's
mechanic is built, wired, saved and shown. What is left is mostly content
never authored (Fletching, Enchanting, Tailor, Summoning, the star plan,
four biomes) and a short list of real code gaps, collected here:

- **Science's loop is thin** (see its card).
- **The opening still gives free tools** and forces Bunk Beds rank 1 (T-743 is filed as content only).
- **New biomes would paint as plains** on the world map.
- **A better rod is not faster**, and a hero uses the first rod, not the best.
- **Shop coin prices are flat**: no rise by distance or copies.
- **Giant Harvest works for Farming only.**
- **The Encyclopedia misses thefts and coins.**
- **Coins earned while away are not in the summary.**
- Small: elixirs escape the defeat loss; a poison's attacks left are not shown; a summon's recolour is not drawn; Abundance's wording.

## Owner rulings

### Science (2026-11-28)
- **After each study a popup over the node: "+1 Oak mastery"**, like a theft over a Hideout.
- **Mastery is listed on an Encyclopedia page** (every node kind, its rank, progress and next buff) **and shown as a dial on the node's Token card.**
- **Science XP by the node's level**, about what gathering that node gives, so harder nodes teach more.
- **Studying never wears the node** (an Oak is never stumped by a study).
- **Lab variants** reach higher Tokens (Science 20/40/60/80), as planned.
- **Mastery becomes levels 1 to 99 per Token kind**, like a skill: Science is a free way to invest in small gains with a hero who might otherwise be idle. Studying a Copper Ore Vein improves Copper Ore Veins only.
- **Every gathering node kind and every enemy kind** has the same track; the scientist studies the enemy, not its camp; the Laboratory picks a kind in reach.
- **The ladder:** small Skill XP and Lucky steps every 5 levels; majors at 25, 50, 75 (Speed: work time, or swing time against that enemy) and 99 (a mastery-only rare find).
- **Only studies give mastery XP.**
- Written up in [concept_science_mastery.md](concept_science_mastery.md) (draft); it replaces content_science.md's five ranks.


### Faith, Crime, Summoning (2026-11-28)
- **Faith**: complete. Whether a built shrine may be moved is asked again (the owner first said shrines are static, then that moving stays free).
- **Crime works at the camp**: the thief walks to the camp and steals there; a catch puts the guard on top of the camp and the thief fights it on the spot (T-767).
- **A summon is drawn as its enemy, tinted with a faint glow**, until the owner draws its own sprite (T-768).

### Moving Tokens (2026-11-28, cross-system)
- **Moving stays free** for everything the player places or builds (fun, though powerful). *Amended the same day (owner, polish pass): **every Token moves**, T-804; only an enemy in a fight can't.*
- **A fixed Token says so**: the drag sprite shows an X and a bubble 'This can't be moved' (T-769).

### Gathering (2026-11-28)
- **Shrines move like every building**; their light stands still while carried (T-772).
- **A better rod fishes faster and the hero uses the best rod** (T-771); a rod's Bait saving and a lure's break chance go on the tooltip.
- **Rare fishing spots stay silent** when they arrive.
- **The Geode, Fossil Bed and Giant Mushroom become rich event nodes**, as ruled 24 Nov (T-773).
- **One Orchard per fruit tree kind** (T-773).
- **Prospecting Maps** may come from enemies, thefts and events, never the Shop; the starting map always has Copper and Oak (T-773).

### Making (2026-11-28)
- **Smithing splits into Smelter and Blacksmith, Cooking into Kitchen and Brewery**; every other making skill keeps one station. Each recipe names its station in the CMS.
- **Building tier is no longer a skill gate**: stations make, and today's variants become boost buildings that make nothing and boost the stations in their reach; a boost building carries its own effect only.
- **Gloves, boots and cape** as new gear kinds; metal is Smithing, cloth and leather are Tailor. Tailor makes protective gear for Magic and Stealth.
- **A fight potion is spent when it fires** (T-407).
- Smithing and Crafting stay makers.
- Written up in [concept_stations_and_boosts.md](concept_stations_and_boosts.md), approved and briefed (930).

### The Shop, coins, items and the Bank (2026-11-28)
- **A Foundation's price rises with its copies in the current place**, by CMS bands: more coins, and higher-tier materials past the first few (Oak, then Fir...). **The building's own cost does not rise**; it asks specialised materials. "The true cost of a building is both together."
- **Coins gained show in the away summary as an item**, always the top line.
- **Thefts and coins in the Encyclopedia.**
- Planning agent's call: a copy is a Foundation of that kind in the place, built on or not.

### Combat (2026-11-28)
- **Bosses stay plain.**
- **Enemy moves keep their weights and are shown as percentages** everywhere ("75% Strike, 25% Fire Blast"); no basic-versus-special split (T-314).
- **Defeat takes 25 % of the Drink slot**, elixirs and potions too (T-782).
- **The fight window shows a poison's attacks left and a trick ready or spent** (T-783).

### The guild, the world and time (2026-11-28)
- **Giant Harvest stays Farming only.**
- **The Wishing Well's first rank must be bought, at no cost.**
- **Arrival enemies with no room are simply lost** (no change).
- **The new opening**: no free tools, a starting collection of basic items and coins, the Scrap Heap and rusty tools cut, copper tools made from the Bank, a Goblin camp on the Starter Camp, the first hero outside Bunk Beds (brief 960).
- **Every biome drawn on the world map**, the new ones' look picked from screenshots (T-787).
- **The endgame is its own phase**, after balancing (T-788).

## What goes to the director, in order

Queue rows 101 to 105 in [briefs/README.md](briefs/README.md): 920 Science
mastery, 930 stations, boost buildings and gear slots, 940 Foundation prices
by copies, 950 combat leftovers, 960 the new opening. Loose tickets for the
director: T-767 (Crime at the camp), T-768 (summon tint), T-769 (the
cannot-move bubble), T-771 (rods), T-772 (a shrine's light when carried),
T-781 (making leftovers), T-787 (every biome drawn). For the content agent:
T-766, T-773, T-776, T-780, T-785. For the planning agent: T-774 (doc drift),
T-786 (Limes's lines).

## The four newer skills (brief 810)

### Faith
**Today:** Construction builds a Nature Shrine (Stone Foundation). A Faith hero tends it with offerings (Oak Wood + Charcoal = 60 s lit, Lavender Incense from Crafting = 180 s; holds at most 10 min). Lit time burns every tick, tended or not; at zero the blessing stops. A full shrine is not worked (no waste). Card and mat show the lit time. The engine also has three higher blessings ready: Fortune (a sure rarest drop every so many cycles), Valiant (a hero who would be Defeated flees instead), Wisdom (heroes share XP).
**Promised:** five shrines at Faith 1/20/40/60/80 with candles, incense, garlands (content_faith.md).
**Missing:** the four higher shrines are not in the data (content, T-663, T-732). Fortune, Valiant and Wisdom have no shipped effect using them. Unconfirmed: a Shrine of Echoes carrying Echo through the lit gate.
**Questions:** should a shrine burn while held in the hand?

### Crime
**Today:** Construction builds a Hideout (Wood Foundation); its card picks one camp in reach. Each cycle rolls that camp's enemy steal table in place of a recipe; boss camps refused. Caught chance compares Crime level with the camp's; Quiet lowers it. A catch: nothing stolen, a guard appears on the camp (past the cap); no theft until the guard is beaten; the thief goes for the guard, then back. Callouts over the Hideout. Reachable: 16 enemies have steal tables.
**Promised:** Hideout levels and variants, camps' Crime levels (concept_skill_identities.md).
**Missing:** one Hideout only, no variants (content, T-663).
**Questions:** must a catch force a fight (as the concept says) or is "goes for the guard" enough?

### Summoning
**Today:** engine complete: a Summoned worker is ordered like a hero, fixed skills, no XP, never fights, spends a charge a cycle and leaves at zero; the Circle charges it; charges grow with Summoning level; the hero bar shows charges for health.
**Not reachable:** no Summoning Circle, no summon Tokens, no Summoning recipes in the data.
**Promised:** five summons, recolours of enemies with a faint glow; the Circle spends the copied enemy's drops plus a Mote (content_summoning.md).
**Missing:** Circle and summons in the data (content, blocked on Motes; T-663, T-732). The recolour-and-glow look: `summon.of` is never used to draw; no tint code (no ticket).
**Questions:** auto-recolour from the copied enemy, or own sprites?

### Science (owner: "has a Laboratory but is not really properly implemented")
**Today:** Construction builds a Laboratory (Wood Foundation), studies nodes up to gathering level 20. Its card picks a node in reach; a study takes 10 s, makes no goods, gives 2 Science XP and wears the node like gathering (an Oak can become a Stump). Each study adds 1 point to that node kind's guild-wide mastery (saved); ranks give a buff to every Token of that kind. Shown on the node's card (pips, next buff), the Lab's card, the Encyclopedia, a gold banner per rank (also in the away summary). A University gives -5% work time to Science nearby.
**Reachable:** only the Oak Tree has a mastery track (ranks at 20/50/100/200/400 points). 52 gathering nodes exist.
**Promised:** every vein, tree, bush, crop and fishing spot kind gets a five-rank track; Lab variants at Science 20/40/60/80 reach higher nodes; mastery takes a share of the boost budget (content_science.md, concept_skill_identities.md).
**Why it feels unfinished:**
1. Beside anything but an Oak, the Lab offers nothing; untracked nodes are hidden from its list without a word.
2. Science XP is flat (2 a study) whatever is studied; points per study fixed at 1 in code, not a CMS field. No level climb tied to harder nodes.
3. No feedback per study: the "studied" event has no listener (thefts get a callout, studies nothing).
4. No screen listing the guild's mastery across all kinds.
5. One Lab, no variants: nodes above level 20 can never be studied (content).
6. Pace: 400 studies (~67 min of one hero) to master Oak, each can stump the tree, for about 5% buffs.

### Other pieces checked
Fortune (Faith blessing) complete, unused. Landmarks (endgame sites, never moved or demolished) complete in code, none authored. Guild Hall trickle (free items on a 10-min lap) complete and live.

## Gathering

### Mining
**Today:** a vein runs out by a chance each swing and rests where it stands, drawn as its own greyed picture, then refills; the card says "Ends 1 in N". Excavation (stone ground) digs a new vein for that ore's Prospecting Map; each vein drops its own map at 1%.
**Missing:** no Prospector's Camp (content, T-742). Maps come only from mining the same ore (and the Goblin for coal), so a guild with no copper vein can never dig one (content, T-691). A duplicate Adamantine vein (T-630).

### Forestry, Forests and Orchards
**Today:** trees fall to Stumps by chance; a Forest plants its own trees in its reach up to its allowance; a Stump regrows only while its Forest stands; every tree on a new map belongs to a wild Forest; Green Thumb shortens regrowth; the Apple Orchard plants Apple Trees.
**Missing:** Grove Feller (Forestry 99) almost never fires now that trees stand 128 u apart (T-727, owner: leave for now). Forests have 4 trees and 60 s regrowth, the plan says 5 and about 5 min (balance). Only Apple has an Orchard; eight other fruit trees refill forever with no owner (content).
**Question:** every fruit its own Orchard, or the others wild only?

### Fishing
**Today:** spots arrive on water on their own clock outside the cap and leave by chance per catch or unworked; the tool kind picks the pool; each catch spends Bait, less with a better tool; the Trap needs none; lures pick the fish and can break ("No Salmon here"); Master Angler; the Fishing Hut moves its heroes between spots; the Chum Station raises arrivals; the Dock builds the Hut, Bait Shed, Chum Station, Pier; a spot's card lists its fish. 850 built.
**Missing:** **a better rod is not faster** (rods carry no speed effect, pickaxes do), and at water the hero uses the first rod in the grid, not the best (code part not ticketed; T-402 covers the rod buff). Shark-Infested Waters land only in an unused biome, so harpoons are never usable (T-615, T-622). Fish Market still a Dock recipe though dropped (T-742). Water kinds sea/fresh do nothing (T-695). GDD §3 Fishing out of date (doc). No word when a rare spot arrives or leaves. A rod's Bait saving and a lure's break chance not on the item tooltip.
**Questions:** should rods get faster by tier? Should a rare spot announce itself?

### Farming
**Today:** Field empty, growing, ripe; the crop is picked and sticks; the seed is owed and paid at the first harvest; "Needs Wheat Seed"; harvested out by chance, the last harvest replants; Composter, Well; Farmland builds Field, Herb Garden, Grapevine, Apple Orchard and the seven Forests.
**Missing:** Flax waits for Tailor (T-625); old Wheat Sprout and Ripe Wheat Tokens orphaned (content leftover).

### Events
**Today:** one event every 45 to 75 min of play, by weight among those that fit the ground; the clock waits while one is out, runs offline, the away summary names them; rich nodes (100 charges) and movable buff Tokens, outside the cap; each leaves after its time; demolishing one takes a hero; a goodbye banner.
**Missing:** the Geode, Fossil Bed and Giant Mushroom exist as ordinary world-map nodes that refill forever, not as events; Fallen Star, Hollow Tree, Driftwood Logjam, Bamboo Grove not authored (content, T-691, T-624). No event has its goodbye line, so every banner says "{name} has gone." (content). The ledger treats events as unreachable (T-408). Event clock numbers are code constants (T-253).
**Question:** Geode, Fossil Bed, Giant Mushroom: permanent map nodes or events (ruled events 24 Nov)?

### Foundations and building places
**Today:** a Foundation builds a Token in place, refused off its ground, refunded in the Shop; Excavation, Farmland, Dock each have their own list.
**Missing:** GDD Foundations table out of date (doc); T-691's "end chances" note stale.

### Dead fields
`acceptedTokens` on all 198 Tokens; `camp.reach` on 17 camps (T-630); spot `water` (T-695); events' `biomes` (events by biome dropped).

## Making and the economy

### Stations and the shared work cycle
**Today:** one building per skill offers every recipe of its skill (630 B1); the player picks one recipe (idle until picked); recipe levels gate who works it; the list sorted by level with locked "???" rows and a search; Many Hands (a second recipe on its own clock) with its picker.
**Missing:** nothing in the mechanic. Dead fields: `stationChargeCost` on 354 recipes (T-635 drops it), retired station kinds on 8 recipes and four `effect_*_station` rules, the station's own cycle time and XP (fallback only).

### Smithing
**Today:** tools, weapons, armour; tools break by chance; Kunai thrown, one a throw. No mechanic of its own beyond making gear. Bows and wands still made at the Smithy (content, T-572, T-577).

### Cooking
**Today:** food is eaten when health runs low, drinks are work buffs. Has its identity.

### Alchemy
**Today:** fully built: work potions for N work cycles, elixirs for 10 fights, poisons only on a Stealth weapon for N attacks; one Drink slot (910 built).
**Missing:** potions used in fights are never spent (T-407, waits on an owner ruling).

### Crafting
**Today:** a station with recipes; its one identity is Many Hands at Crafting 99. Makes Faith's offerings (owner 2026-11-25).

### Fletching
**Today:** arrows built: one per shot, hit or miss; none means no shot and "Needs Copper Arrow". Preservation can save arrows.
**Missing:** no Fletching Tokens, recipes or arrows obtainable (content, T-572, T-574). The skill's in-game description still says "identity not placed yet".

### Enchanting
**Today:** Motes built: a wand spends one a cast, half damage without; "needs a Leyline nearby" rule exists.
**Missing:** no Leyline, Mote, staff, tome or Enchanting building in the data (content, T-577). The skill's description ("binding gems into gear") describes no mechanic.

### Tailor
**Today:** the 21st skill in the list, nothing else.
**Missing:** no Tokens, recipes or cloth (content, T-578); its plan's gloves, boots and cape slots don't exist (gear today: hand, hat, chest, trinkets) (code, medium, T-303 "needs a brief").

### Construction and buildings
**Today:** a base building per making skill with variants; Neighbours variants speed linked skills; the War Camp rule (its hero fights every enemy in reach); demolition by Construction heroes (10 s, no refund except Salvage).
**Missing:** no War Camp or Prospector's Camp to build (content, T-742); no Fletcher's Lodge, Enchanter's Tower, Tailor's Shop (content). Abundance only affects Fields but its wording says "holds more charges before it rests" (small, no ticket). Efficiency lowers every input at once, can't name one item (known limit). Build XP by materials not in the ledger (T-656).
**Question:** five variants carry the base Faster Station rule as well as their own effect; brief 630 says only the variant effect.

### The Shop and Gold Coins
**Today:** 870 fully built: coins in the top bar, Sell (confirms), Sell selected in the Bank, coin costs on Shop Tokens, Hall ranks and settling; enemies drop coins, thieves steal them, the Counting House raises Coin Find; six Foundations in the Shop, refunded in full unbuilt.
**Missing:** Shop coin prices are flat per Token: nothing raises them with Region distance or copies owned (concept_gold_coins §3 promises "a far Region costs more") (medium, no ticket). A Foundation's builds can't ask coins (matches the owner's "no recipe coin costs", contradicts brief 870 C2 wording).

### Items and the Bank
**Today:** tabs of 64 kinds that reflow, search across tabs, Sort, the item drawer with Sell and Use (400 B4 built: 1, half, All -1, All, slider; full Bank drops the rest as loot; the Bird Nest uses it; Search retired).
**Missing:** nothing in the mechanic. Dead fields: `stackable`, `maxStack` (every item stacks without limit), `restoreType`, `regen`. The Shrimp Market Token runs on the retired commerce skill (T-127).

### Item effects: Preservation, Refresh, Lucky, rare tables
**Today:** all wired: Preservation on materials, ammo, food, drink, bait, rule-spent items; Refresh; rare tables with Lucky on work, kills and felling, shown on the card; Echo, Can't Run Out, Fortune, Long-lasting Brews, Strong Drink read.
**Missing (content):** rare tables only on the nine ore veins (enemies, fishing treasure: T-553); Lucky on one Token, Preservation on three buildings and one item, Refresh on four; no Hall star uses them (T-741).

### Doc drift
ARCHITECTURE.md:640 says gold is retired; GDD §5 says items are the only currency and no item has a Use; briefs README rows 590, 870, 910, 400 B4 not marked built.

## Combat

### Combat styles (Melee, Ranged, Magic, Stealth)
**Today:** the weapon sets the style (no weapon = Melee); one ammo rule: no arrows, the hero leaves and says "Needs Copper Arrow"; a wand spends a Mote a cast, half damage without; Kunai one a throw, the last thrown at half; poisons taken as a fight starts by a Stealth hero, last N attacks and carry over; crits double, 5% base, 75% cap; worn metal cuts Magic and Stealth damage. Briefs 740, 750 built.
**Missing:** arrows, Motes, mage clothes, the Wand trait have no source (content: T-572, T-577, T-578, T-565, T-585); no content gives arrow-saving (T-574); Stealth art (T-570).

### Tricks and milestone perks
**Today:** all four tricks built with their own fight-log lines: Second Wind (heal a kill), Unbreakable (hold at 1 HP), Twin Shot / Double Cast, Shadowstep (sure crit after a dodge). Perks count only for the style being fought.
**Missing:** the combat perk tables lack the 10/25/50 majors and the 5-level steps (Shield Wall, Quiver Saver, Piercing Shot, Elementalist, Mote Saver, Keen Edge, Evasion) (content, T-522). Second Wind's effect is named "Bloodrush" in the data (small, no ticket).

### The hit
**Today:** nine damage types; part x (1 + Type Damage) x (1 - resistance after Sunder), fractions rolled; Venom ticks as Poison; Burn 1 a tick for 3 ticks and halves food healing; enemy moves picked by weight, effects land on a hit; passive rules on Health Below and When Struck.
**Missing:** a carried fight rule (a healing potion) fires without spending its item (T-407, owner ruling); no "basic attack plus specials at a % chance" (T-314, owner interview); rule damage (Thorns) doesn't move a health bar until the next hit (T-485).

### Enemies, camps, bosses, the War Camp
**Today:** every enemy one use, back on its camp's clock; keeps damage, heals 5% a second out of a fight; fights one-on-one; kinds are CMS effects; War Camp rule: its hero fights every enemy in reach.
**Missing:** no War Camp Token to build (content, T-742). A boss has no identity beyond being what a boss camp spawns and not robbable: no look, no rule. Guardians and the Summoning Circle in GDD §6 not authored. A crowded fight can step onto a tree or water (T-315).
**Question:** should a boss look or play differently?

### Winning, losing, loot
**Today:** a kill is a combat cycle (Yield, Double Loot, Double Item, rare table, coins); defeat takes 25% of each carried food and drink stack and gives each gear piece a 10% break chance; wounds 5 min, the Infirmary shortens running wounds.
**Missing:** no enemy has a rare table (content, T-553). Elixirs and work potions escape the defeat loss although since 910 they count as the hero's Drink (small, no ticket).
**Question:** should defeat also take 25% of elixirs and potions?

### The combat screen
**Today:** the fight window: versus card, green/amber/red bars, moves, elixirs with fights left; ammo left only in the hit tooltip; "Defeated" both ways; the enemy's card shows everything.
**Missing:** fight windows survive a load or new game (T-363); a stall empties fight logs (T-486). No UI: a poison's attacks left (and poisons missing from the elixir row); trick state ("Unbreakable used", "sure crit waiting") only after the fact (small, no ticket).

### Health, food, regen, drinks
**Today:** max health 10 + best combat skill; regen 1 HP per 10 s out of a fight, as an effect; eats below 25%; only food heals; one Drink slot (910 built), the Loadout Slots star never adds one.
**Missing:** no content carries Regen (owner: no building Regen yet). GDD §4 elixirs paragraph contradicts 910 (doc).

### Dead fields
`ignoresArmor` on 3 effects; enemy `uses` 100 on 3 enemies (engine forces 1); camp `reach` on 17 camps; world `bossChance` and `bosses` on 3 rings (owner CMS to-do from 740 C6).

## The guild, the world and time

### The Guild Hall and its stars
**Today:** a sky of 13 constellations and 40 stars; buy one rank or several at once; Bunk Beds (a hero a rank), Bank Tabs and the Wishing Well are authored stars; the engine supports Giant Harvest, XP for Everyone, Long-lasting Brews, Strong Drink and combat stars; ring stars open rings 2 to 6.
**Missing:** **the star plan** (T-741): today's stars use six effect kinds only; no Melee, Ranged, Magic, Stealth or newer-skill constellations (content, large). **Giant Harvest works for Farming only**, brief 620 says any gathering (small, no ticket). A star can't ask a skill level yet (dormant). GDD says Wishing Well rank 1 is free; the data asks 1,500 coins. Small bugs: stale "have" count (T-331), the sky pans with no button (T-487).
**Questions:** Giant Harvest for all gathering? Wishing Well's first rank free from the start?

### Heroes
**Today:** one hero from the new-game screen, one more per Bunk Beds rank up to 8; 20 skills (Tailor in, Taming out); hero level on the sheet; the level-up float and the unlock list; drag-only orders with reasons for refusals, right-click opens the card; heroes at a settled place's enemies move on by themselves; a 3x3 gear grid; tools break.
**Missing:** the new XP table (T-337, with the number pack; T-699); gloves, boots, cape slots (T-303); hero recolour (T-302, not designed); rule damage doesn't move health bars (T-485). GDD drift (skill count, quests).

### The world map, rings and settling
**Today:** a seeded hex world, the Starter Camp, three strict rings and wild rings; settling asks items, coins and the best hero's levels, refused until the ring's star is bought; each further place in a ring costs x1.25; a settled place arrives held by enemies; travel; places left behind stand still.
**Missing:** **four new biomes** (content, T-615), and **the world map painter knows only five lands, so new kits would draw as plains** (code, small, not ticketed). Ring 1 cap in the ledger (T-761), prices by rung (T-720), ring arrival checks (T-759, T-758), inland water by biome (T-674). Arrival enemies with no room are lost, log only (small, no ticket).

### Saves and time away
**Today:** three slots, one file each with a backup; saves from another version refused; catch-up plays up to 24 h through the real engine; under a minute nothing plays; the summary with items, news, level-ups, Return or "Load as I left it", even after a reload.
**Missing:** time away plays about 10% richer than live (T-325); slow 24 h catch-up at 256 Tokens (T-199); pinned stubs (T-483); load edges (T-364); export deferred (T-087). **Coins earned while away are not in the summary** (small, no ticket).
**Question:** should the away summary say coins gained?

### Limes's lessons
**Today:** twelve steps over 8 lessons, then the goal of settling a place; Limes on the Starter Camp mat and in hover blurbs on 8 screens; Lessons and blurb switches in Settings and on the new-game screen; bounties gone; Limes warns of defeat losses before the first fight.
**Missing:** T-682 may be moot now, but would break once free tools go.

### The Encyclopedia
**Today:** every entry lists sources and uses with chance and amounts: rare tables, catch pools with tool and bait, Hall star lines, events; a count and progress bar per kind.
**Missing:** **thefts are not a source** (medium, no ticket); **coins have no entry or sources** (no ticket); self-arriving fishing spots hidden on purpose; skill pages (T-397); swipe-back (T-329).
**Question:** should thefts and coins be Encyclopedia sources?

### Notifications and the opening
**Today:** 13 banner kinds; problem banners clear when fixed; away news told once; speech bubbles for what needs the player; the Starter Camp with a clump per skill, the Scrap Heap and the small slime.
**Missing:** the Bank still opens with 10 Oak Wood, 5 Oak Seedlings, 5 Wheat Seed, 15 Shrimp (content, T-743). **Free starter tools are still given on every new game and load**, against the concept's "no free tools" (code and content, not in T-743). **Bunk Beds rank 1 buying hero two needs code** (the first hero forces rank 1; T-743 filed as content only). Notification log (T-193); speech-bubble audit (T-010).
**Questions:** do the free tools go, leaving the rusty tools from the heap as the way in? Does the first hero sit outside Bunk Beds?

### Settings, new game, the desktop build
**Today:** Display, Game, Audio (and Dev) tabs; the new-game screen (name, seed, lessons, first hero); one desktop copy, save files, save before close, Open Saves Folder, installers and a ship build.
**Missing:** Quick Settings (T-157); volume defaults to 0 (T-100); no security policy (T-367); crash reports and Credits screen (release plan, no code, no ticket); desktop app version reads 0.8.0.

### Dormant and endgame
Villager branches (T-094), Map Tokens, rule upkeep (T-075) dormant. Endgame planned only: landmarks exist in code with none authored; the ritual, new game plus, Skulls, the 99 capes, each skill's final challenge have no code (concept_progression "Endgame", not ticketed). GDD §13 stale.
