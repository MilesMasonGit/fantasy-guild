Status: draft 2 (T-849; rewritten 2026-12-01 by docs/reference/TERMS.md; owner approval pending)

# Banner and Guild Hall star wording

The plain, exact rewrite of the banners (the major notifications in the corner) and the Guild Hall
stars' text that brief 1070 ruling 8 (T-849) asks for. Every row shows the text the game shows today,
read from the code and from `data/hallStars.json` on 2026-11-30, then a proposal. **Mark each row
OK or write the change you want.** Once you approve, a builder puts the banner wording and the
generated star text into the code, and the content agent stages a CMS change pack for the star
descriptions that live in `data/hallStars.json` (never edited by hand). Names stay flavourful; the
line under a name says exactly what happens, with its number. `{…}` marks a part the game fills in
(a hero's name, an item, a time).

## Banners

Titles today sit in `src/i18n/en.json` (`bannerTitle`, `noRoom.banner`, `events.banner`,
`events.gone`); most body lines are written in `src/systems/notifications/bannerKinds.js`; the save
banners' lines are in `src/systems/core/SaveManager.js`. "Code" in the last column means a builder
changes it.

| Kind | When it shows | Today (title / body) | Proposed (title / body) | Lives in |
|---|---|---|---|---|
| `recipe` (one) | A hero's level-up unlocks a recipe | **New recipe!** / Aela unlocked Cider | **New recipe** / Aela can now make Cider. | title `en.json` `bannerTitle.recipe`; body `bannerKinds.js` |
| `recipe` (several) | One level-up, or one time away, unlocks more than one | **New recipes!** / Aela unlocked 3 recipes: Cider, Apple Pie, ... | **New recipes** / Aela can now make 3 recipes: Cider, Apple Pie and 1 more. | as above (`bannerTitle.recipes`) |
| `hero` | A hero joins (a Bunk Beds rank recruits one) | **New hero!** / Aela joined the guild | **New hero** / Aela joined the guild. | title `en.json` `bannerTitle.hero(es)`; body `bannerKinds.js` |
| `upgrade` | A Guild Hall star rank is bought (not Bunk Beds: its new hero's banner says it) | **Guild upgrade!** / {star}: {every rule of the rank as a sentence}, e.g. *Keen Axes: Speed +5% on every Forestry Token on the board.*; *Far Horizons: Lands past the next border*; Orchard Care today writes nine sentences | **Guild Hall star** / {star} rank {n}: {the rank's line from the star table below}, e.g. *Keen Axes rank 2: Reduces Forestry cycle time by 10%.*, *Far Horizons: Lets the guild settle ring 3 of the World Map.* (a one-rank star leaves out "rank 1") | title `en.json` `bannerTitle.upgrade`; body `bannerKinds.js` + `routing.js` (must carry the rank) + `hallStarText.js` `describeStarRank` |
| `mastery` | A Science mastery step is reached for a kind of Token | **Mastery!** / Oak Tree mastery 3: Swift II on every Oak Tree (the buff by its effect's name only) | **Mastery** / Oak Tree mastery 3: Reduces Oak Tree cycle time by 5%. (the buff's one generated effect line, by what it does and its number; with no buff: *Oak Tree mastery 3 reached.*) | title `en.json` `bannerTitle.mastery`; body `en.json` `science.stepReached(Plain)` + `routing.js` `pushMastery` |
| `settled` | The guild settles a new place on the World Map | **New place settled!** / The guild settled Mossy Hollow | **Place settled** / The guild settled Mossy Hollow. | title `en.json` `bannerTitle.settled`; body `bannerKinds.js` |
| `knockout` (one hero) | A hero is defeated in a fight | **Defeated!** / Aela was carried home, injured. Lost: Oak Wood, Copper Axe. *(or)* Nothing was lost. | **Defeated** / Aela was defeated and is healing at the Guild Hall. Lost: Oak Wood, Copper Axe. *(or)* Nothing lost. | title `en.json` `bannerTitle.knockout`; body `bannerKinds.js` |
| `knockout` (several) | Several defeats folded into one banner | **Defeated!** / Aela and Bram were defeated and carried home. Aela lost: Oak Wood. | **Defeated** / Aela and Bram were defeated and are healing at the Guild Hall. Aela lost: Oak Wood. | as above |
| `fled` | A hero brought down where a shrine's Valiant reached flees instead | **Fled!** / Aela fled the fight and went home to heal. Nothing was lost. | **Fled** / Aela fled the fight and is healing at the Guild Hall. Valiant: nothing lost, from the gear Aela equips to the consumables Aela carries. | title `en.json` `bannerTitle.fled`; body `bannerKinds.js` |
| `bankFull` | The Bank has no free slot for an item, so it stays on the mat | **Bank full!** / Oak Wood waits on the mat until the Bank has room | **Bank full** / Oak Wood is waiting on the mat: no free Bank slot. It goes in by itself once a slot frees. | title `en.json` `bannerTitle.bankFull`; body `bannerKinds.js` |
| `stackFull` | An item's stack is at the most one stack holds | **Stack full!** / Oak Wood waits on the mat: the Bank holds no more of it | **Stack full** / Oak Wood is waiting on the mat: the Bank holds at most 1 trillion of one item. | title `en.json` `bannerTitle.stackFull`; body `bannerKinds.js` |
| `event` (buff) | A buff event lands on the mat | **Special event! Rainfall!** / for 30 min | **Event: Rainfall** / Lasts 30 min. *(note 2: naming what it does)* | `en.json` `events.banner.title`, `.buffLine` |
| `event` (node) | A node event lands on the mat | **Special event! Copper Comet!** / leaves in 1 h if unworked *(wrong: the code gives it the hour worked or not)* | **Event: Copper Comet** / Leaves in 1 h, worked or not; sooner if it depletes. *(lifecycle)* | `en.json` `events.banner.title`, `.nodeLine` |
| `eventGone` | An event leaves the mat | **Expired: Copper Comet** / Copper Comet has gone. (no event has its own goodbye line) | **goes (brief 1070, ruling 6)**: no banner when an event leaves | `bannerKinds.js`, `en.json` `events.gone` |
| `event`, updated as it leaves | The event leaves while its arrival banner is still up (new with 1070 ruling 6) | (none today) | **Event: Copper Comet** / Gone: its time ran out. *(or)* Gone: depleted. *(lifecycle)* *(or)* Gone: you demolished it. | new keys in `en.json` `events.banner`; `routing.js` |
| `noRoom` (beside a Token) | A station or a spawner has no free space beside it for the Token it places | **No Room!** / No room beside the Logging Camp. | **No room** / The Logging Camp needs a free space beside it for its next {Oak Tree} (the node, building or enemy it places, by name). Nothing is lost while it waits. | `en.json` `noRoom.banner.title`, `.beside`, `.token` |
| `noRoom` (arrival) | The arrival's enemies cannot land | **No Room!** / No room for the enemies arriving here: they wait to land. | **goes (brief 1010)**: no arrival enemies | `en.json` `noRoom.banner.arrival` |
| `noRoom` (event) | An event cannot land for lack of space | **No Room!** / No room for an event to land: it tries again later. | **No room** / An event needs a free space on the mat to land. It tries again later. | `en.json` `noRoom.banner.event` |
| `save` (failed) | An autosave or save cannot be written | **Save failed!** / The game could not be saved. | **Save failed** / The game could not be saved. | title `en.json` `bannerTitle.saveFailed`; body `SaveManager.js` |
| `save` (failed, storage full) | As above, because browser storage is full | **Save failed!** / Browser storage is full. Delete a save slot to make room. | OK as is (drop the "!") | `en.json` `settings.storageFull` |
| `save` (restored) | The latest save was damaged; the backup loaded | **Save restored** / Your latest save was damaged, so the one before it was loaded. | OK as is | `en.json` `bannerTitle.saveRestored`; body `SaveManager.js` |
| `save` (load failed) | "Load as I left it" could not write the save back | **Load failed** / Could not load the game as you left it. | **Load failed** / Could not load the game as you left it. The game goes on from now. | `en.json` `bannerTitle.loadFailed`; body `SaveManager.js` |
| `save` (gear lost) | An older save loaded where several heroes shared one copy of gear | **One copy per hero** / Each hero now needs their own copy of gear, weapons and tools, and the Bank was short: Aela lost Copper Axe | **One copy per hero** / Each hero now needs their own copy of gear. The Bank was short, so these were unequipped: Aela's Copper Axe. | `en.json` `equipment.sharedGear*` |

## Guild Hall stars

**What a star shows today, and where each part lives:**

- **Name**: authored, `data/hallStars.json` → CMS. Unchanged below (flavour allowed).
- **Description**: authored, `data/hallStars.json` → CMS. Today the player sees it **only** as a
  browser hover tooltip on the line under the name (a `title`, which batch 6 ruled out), and several
  have drifted from the numbers (they say −6 % / +7 %; the ranks give 5 % and 10 %).
- **Line under the name**: generated in code (`hallStarText.js` `starSentence`), no numbers,
  e.g. *Every Forestry Token works faster.*
- **Rank rows**: generated (`starAmount`), e.g. *Speed +5%*, *2 Oak Wood*, *Lands past the next border*.
- **Upgrade banner**: generated (`describeStarRank`), see the Banners table.

**Proposed patterns, used for every star below:**

- **Line under the name** = the "Proposed" column: **one specific line generated from the star's
  numbers** (owner ruling 2026-12-01: generated, not shown from the CMS description), in the words
  of `docs/reference/TERMS.md`, with every rank's number. The CMS descriptions get the same words in
  a change pack, so the CMS shows the truth too.
- **Rank row** = that rank's line only, the same words: *Reduces Forestry cycle time by 5%*,
  *Increases Guild Hall loot by 2 Oak Wood a cycle*.
- **Banner** = *{name} rank {n}: {rank row}.*
- **Speed stars** say *Reduces {skill} cycle time by 5%* (owner ruling 2026-12-01), not "work time
  −5%" or "Speed +5%".
- **Per-skill pattern** (for any star split per skill, T-872): *Reduces {skill} cycle time by N%* and
  *Increases {skill} node loot by N%* (gathering skills) or *Increases items made by {skill} recipes by N%*
  (making skills). No star in today's table boosts every skill at once (checked against
  `data/hallStars.json`: each speed and loot star names one skill), so none is marked *split per
  skill (T-872)*.
- **Removed effects** (T-870: Camp Reach, Strong Drink, Grove Felling, Better Catch, Build
  Discount): no star or banner below uses one, so none is marked *effect removed, T-870*.

| Star (id) | Today (name / description / line under the name) | Proposed line under the name | Lives in |
|---|---|---|---|
| `star_forestry_speed` | **Keen Axes** / Forestry work goes faster: −6 % Forestry work time at the first rank, a little more each rank after. / Every Forestry Token works faster. | Reduces Forestry cycle time by 5% at rank 1, 10% at rank 2. | description `data/hallStars.json` → CMS pack; line and rows code (`hallStarText.js`) |
| `star_forestry_yield` | **Heartwood** / Forestry work brings in more: +7 % Forestry yield at the first rank, a little more each rank after. / Every Forestry Token gives more yield. | Increases Forestry node loot by 5% at rank 1, 10% at rank 2. | as above |
| `star_forestry_regrowth` | **Green Thumb** / Felled Oak and Fir grow back sooner. −10 % a rank. / Every Oak and Fir Token grows and refills faster. | Reduces Oak Tree and Fir Tree recharge time by 10%. *(lifecycle)* | as above |
| `star_mining_speed` | **Quick Picks** / Mining work goes faster: −6 % … a little more each rank after. / Every Mining Token works faster. | Reduces Mining cycle time by 5% at rank 1, 10% at rank 2. | as above |
| `star_mining_yield` | **Rich Seams** / Mining work brings in more: +7 % … / Every Mining Token gives more yield. | Increases Mining node loot by 5% at rank 1, 10% at rank 2. | as above |
| `star_mining_vein_rest` | **Deep Veins** / An ore vein or outcrop rests for less time before it refills. −10 % a rank. / Every Ore Token grows and refills faster. | Reduces Ore node recharge time by 5% at rank 1, 10% at rank 2. *(lifecycle)* | as above |
| `star_smithing_speed` | **Hot Forges** / Smithing work goes faster: −6 % … / Every Smithing Token works faster. | Reduces Smithing cycle time by 5% at rank 1, 10% at rank 2. | as above |
| `star_smithing_yield` | **Fine Castings** / Smithing work brings in more: +7 % … / Every Smithing Token gives more yield. | Increases items made by Smithing recipes by 5% at rank 1, 10% at rank 2. | as above |
| `star_fishing_speed` | **Quick Casts** / Fishing work goes faster: −6 % … / Every Fishing Token works faster. | Reduces Fishing cycle time by 5% at rank 1, 10% at rank 2. | as above |
| `star_fishing_yield` | **Full Nets** / Fishing work brings in more: +7 % … / Every Fishing Token gives more yield. | Increases Fishing node loot by 5% at rank 1, 10% at rank 2. | as above |
| `star_farming_speed` | **Busy Hands** / Farming work goes faster: −6 % … / Every Farming Token works faster. | Reduces Farming cycle time by 3.3% at rank 1, 6.7% at rank 2, 10% at rank 3. | as above |
| `star_farming_yield` | **Bumper Crops** / Farming work brings in more: +7 % … / Every Farming Token gives more yield. | Increases Farming node loot by 3.3% at rank 1, 6.7% at rank 2, 10% at rank 3. | as above |
| `star_farming_refill` | **Orchard Care** / Bushes, fruit trees, the grapevine and the beehive refill sooner. −10 % a rank. / Every Redberry Bush, Blackberry Bush, Blueberry Bush, Strawberry Bush, Apple Tree, Cherry Tree, Peach Tree, Grapevine and Beehive grows and refills faster. | Reduces recharge time of the berry bushes (Redberry, Blackberry, Blueberry, Strawberry), the fruit trees (Apple, Cherry, Peach), the Grapevine and the Beehive by 3.3% at rank 1, 6.7% at rank 2, 10% at rank 3. *(lifecycle)* | as above |
| `star_cooking_speed` | **Hot Stoves** / Cooking work goes faster: −6 % … / Every Cooking Token works faster. | Reduces Cooking cycle time by 3.3% at rank 1, 6.7% at rank 2, 10% at rank 3. | as above |
| `star_cooking_yield` | **Generous Portions** / Cooking work brings in more: +7 % … / Every Cooking Token gives more yield. | Increases items made by Cooking recipes by 3.3% at rank 1, 6.7% at rank 2, 10% at rank 3. | as above |
| `star_crafting_speed` | **Nimble Fingers** / Crafting work goes faster: −6 % … / Every Crafting Token works faster. | Reduces Crafting cycle time by 3.3% at rank 1, 6.7% at rank 2, 10% at rank 3. | as above |
| `star_crafting_yield` | **Thrifty Cuts** / Crafting work brings in more: +7 % … / Every Crafting Token gives more yield. | Increases items made by Crafting recipes by 3.3% at rank 1, 6.7% at rank 2, 10% at rank 3. | as above |
| `star_construction_speed` | **Swift Builders** / Construction work goes faster: −6 % … / Every Construction Token works faster. | Reduces Construction cycle time by 5% at rank 1, 10% at rank 2. | as above |
| `star_alchemy_speed` | **Steady Stills** / Alchemy work goes faster: −6 % … a little more each rank after. (one rank only) / Every Alchemy Token works faster. | Reduces Alchemy cycle time by 10%. | as above |
| `star_alchemy_yield` | **Strong Brews** / Alchemy work brings in more: +7 % … (one rank only) / Every Alchemy Token gives more yield. | Increases items made by Alchemy recipes by 10%. *(name: note 3)* | as above |
| `star_alchemy_herb_refill` | **Wild Herbs** / Wild Lavender refills sooner. −10 % a rank. / Every Wild Lavender grows and refills faster. | Reduces Wild Lavender recharge time by 10%. *(lifecycle)* | as above |
| `star_infirmary` | **Infirmary** / A wounded hero recovers sooner. −10 % wound time a rank. / Every hero recovers from a wound faster. | Reduces the time a Defeated hero spends healing by 10% at rank 1, 20% at rank 2, 30% at rank 3. | as above |
| `star_larder` | **Larder** / Every hero may carry a second Food. / Every hero gets more Food slots. | Increases each hero's Food slots by 1: every hero carries a second Food. | as above |
| `star_trinket_case` | **Trinket Case** / Every hero may wear one more Trinket. / Every hero gets more Trinket slots. | Increases each hero's Trinket slots by 1: every hero equips one more Trinket. | as above |
| `star_well_oak_wood` | **Woodpile** / The Guild Hall draws Oak Wood every lap, from 2 at the first rank. No hero needed. / The Guild Hall draws Oak Wood every lap, no hero needed. | Increases Guild Hall loot by Oak Wood every cycle, no hero needed: 2 at rank 1, 5 at rank 2, 8 at rank 3. | as above |
| `star_well_copper_ore` | **Copper Spring** / … draws Copper Ore every lap, from 8 at the first rank … / The Guild Hall draws Copper Ore every lap, no hero needed. | Increases Guild Hall loot by Copper Ore every cycle, no hero needed: 8 at rank 1, 17 at rank 2, 27 at rank 3. | as above |
| `star_well_stone` | **Rubble Heap** / … draws Stone every lap, from 9 … / The Guild Hall draws Stone every lap, no hero needed. | Increases Guild Hall loot by Stone every cycle, no hero needed: 9 at rank 1, 19 at rank 2, 30 at rank 3. | as above |
| `star_well_coal` | **Coal Seam** / … draws Coal every lap, from 7 … / The Guild Hall draws Coal every lap, no hero needed. | Increases Guild Hall loot by Coal every cycle, no hero needed: 7 at rank 1, 15 at rank 2, 24 at rank 3. | as above |
| `star_well_raw_shrimp` | **Shrimp Pool** / … draws Raw Shrimp every lap, from 9 … / The Guild Hall draws Raw Shrimp every lap, no hero needed. | Increases Guild Hall loot by Raw Shrimp every cycle, no hero needed: 9 at rank 1, 19 at rank 2, 30 at rank 3. | as above |
| `star_well_iron_ore` | **Iron Spring** / … draws Iron Ore every lap, from 3 at the first rank … (one rank only) / The Guild Hall draws Iron Ore every lap, no hero needed. | Increases Guild Hall loot by 3 Iron Ore every cycle, no hero needed. | as above |
| `star_well_fir_wood` | **Fir Woodpile** / … draws Fir Wood every lap, from 5 at the first rank … (one rank only) / The Guild Hall draws Fir Wood every lap, no hero needed. | Increases Guild Hall loot by 5 Fir Wood every cycle, no hero needed. | as above |
| `wishing_well` | **Wishing Well** / The Guild Hall draws fresh Water as Passive Production every lap. No hero needed. / The Guild Hall draws Water every lap, no hero needed. | Increases Guild Hall loot by Water every cycle, no hero needed: 10 at rank 1, 10 more each rank, 100 at rank 10. | as above |
| `star_well_lap` | **Swift Laps** / The Guild Hall's outputs come round sooner: its lap runs 8 minutes, then 6, then 5, from 10. / The Guild Hall's outputs arrive more often: its lap is shorter. *(banner today: Lap Speed +20% for the Guild Hall; rows: outputs every 8m)* | Reduces Guild Hall cycle time to 8 min at rank 1, 6 min at rank 2, 5 min at rank 3 (10 min without it). *(the effect today's banner calls Lap Speed is renamed Hall Speed; name: note 4)* | as above |
| `roster_size` | **Bunk Beds** / Expand guild sleeping quarters to recruit new heroes and increase roster capacity. / Every rank makes room for one more hero. *(rows: 1 hero, 2 heroes, …)* | Increases the guild's room for heroes by 1 each rank, to 8 heroes at rank 8. *(rows: Room for 3 heroes)* | description `data/hallStars.json` → CMS pack; line `hallStarText.js` (`BY_ID_SENTENCE`); rows `guildUpgrades.js` `rankEffectLabel` |
| `bank_tabs` | **Bank Tabs** / Unlock another Bank tab: more kinds of items in storage. / Every rank opens another Bank tab, room for 64 more kinds of items. *(rows: 2 tabs, 3 tabs, …)* | Increases the Bank by 1 tab of 64 item kinds each rank, to 16 tabs at rank 15. | as for Bunk Beds |
| `star_ring_2` (ring star) | **Charted Roads** / The guild charts the roads past its first borders: the next lands of the world map can be settled. / The guild may settle the lands past the next border of the world map. *(row and banner: Lands past the next border)* | Lets the guild settle ring 2 of the World Map. *(row: Opens ring 2)* | description `data/hallStars.json` → CMS pack; line, row and banner `hallStarText.js` `RING_STAR_TEXT` (code, must read the star's `opensRing`) |
| `star_ring_3` (ring star) | **Far Horizons** / The guild looks further out: the next lands of the world map can be settled. / *(same generated line, row and banner as above)* | Lets the guild settle ring 3 of the World Map. | as above |
| `star_ring_4` (ring star) | **Wild Lands** / Past the charted lands lie the wilds: the next lands of the world map can be settled. / *(same)* | Lets the guild settle ring 4 of the World Map. | as above |
| `star_ring_5` (ring star) | **Untamed Reaches** / Deeper into the wilds: the next lands of the world map can be settled. / *(same)* | Lets the guild settle ring 5 of the World Map. | as above |
| `star_ring_6` (ring star) | **Edge of the World** / To the edge of the world: the last lands of the world map can be settled. / *(same)* | Lets the guild settle ring 6, the last ring of the World Map. | as above |

The constellation names (Forestry … Alchemy, The Compass, The Hearth, The Vault, The Well) are
names only and stay as they are.

## Notes for the owner

Settled 2026-12-01 and dropped from these notes: the line under a star's name is one line generated
from its numbers; speed stars say "Reduces {skill} cycle time by 5%".

1. **Exclamation marks.** The proposal drops them from every banner title (plain UI voice). If you
   like them on the gold milestone banners, they stay there and go only from the red problem banners.
2. **Event banners could say what the event does** (e.g. *Rainfall: Increases Farming node loot by
   10% for 30 min*). That needs the builder to read the event's effect; the proposal says only the
   time. Say if you want the effect too.
3. **Strong Brews** gives Alchemy **loot**, but its name reads like stronger potions. Names may
   stay flavourful; flagging it in case you want a name that doesn't mislead (e.g. *Full Flasks*).
4. **Swift Laps** keeps "lap" in its name, and TERMS says the Guild Hall has a cycle, never a lap.
   Names may stay flavourful; if you want it gone, e.g. *Swift Hall* or *Quick Rounds*.
5. **Ring numbers.** Kept as drafted ("ring 3 of the World Map"); TERMS doesn't conflict. The
   alternative is naming the lands (*Lets the guild settle the third ring of lands around the
   Starter Camp*).
6. **Event node line was wrong.** Today's banner says a node event "leaves in 1 h if unworked"; the code
   and the event card agree it leaves after the hour **worked or not** (or sooner once it depletes).
   The proposal fixes the words to the code.
7. **The arrival goes entirely (brief 1010)**: its No Room line above, and the green toast "The enemies
   are beaten: {place} is the guild's to work" (`world/Arrival.js`, a toast, not a banner).
8. **Recipe banners** could also say the level that unlocked them (*Aela reached Cooking 12 and can now
   make Cider*); that needs a small code change to carry the skill and level. Not in the proposal unless
   you want it.
9. **Where a term didn't quite fit:**
   - **Loot for making stations.** TERMS says a recipe *makes* its item, but a loot star changes a
     number, so the line reads *Increases items made by Smithing recipes by 5%* (loot = everything a cycle
     gives). The other way: *Increases what Smithing recipes make by 5%*.
   - **The Guild Hall stars that add items** read *Increases Guild Hall loot by Oak Wood every
     cycle: 2 at rank 1 ...*, keeping the verb-first rule. The plainer *Adds 2 Oak Wood to the Guild
     Hall's loot every cycle* uses a verb TERMS doesn't list.
   - **Refill stars** (Green Thumb, Deep Veins, Orchard Care, Wild Herbs) say *recharge time* and
     are marked *(lifecycle)*: they are rewritten after the node lifecycle session, with the event
     lines that say *depletes*.
   - **Infirmary**: TERMS has no word for a Defeated hero's recovery; the proposal says *the time a
     Defeated hero spends healing*.
   - **Bunk Beds**: TERMS has no word for the guild's hero limit; the proposal says *room for heroes*
     instead of "roster".
   - **Deep Veins** targets every node tagged Ore; the line says *Ore node* rather than naming each
     vein and outcrop.
