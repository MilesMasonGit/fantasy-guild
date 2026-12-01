Status: draft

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
| `upgrade` | A Guild Hall star rank is bought (not Bunk Beds: its new hero's banner says it) | **Guild upgrade!** / {star}: {every rule of the rank as a sentence}, e.g. *Keen Axes: Speed +5% on every Forestry Token on the board.*; *Far Horizons: Lands past the next border*; Orchard Care today writes nine sentences | **Guild Hall star** / {star} rank {n}: {the rank's line from the star table below}, e.g. *Keen Axes rank 2: Forestry work time −10%.*, *Far Horizons: you can now settle ring 3 of the World Map.* (a one-rank star leaves out "rank 1") | title `en.json` `bannerTitle.upgrade`; body `bannerKinds.js` + `routing.js` (must carry the rank) + `hallStarText.js` `describeStarRank` |
| `mastery` | A Science mastery step is reached for a kind of Token | **Mastery!** / Oak Tree mastery 3: Swift II on every Oak Tree (the buff by its effect's name only) | **Mastery** / Oak Tree mastery 3: every Oak Tree gets Speed +5%. (the buff by what it does and its number; with no buff: *Oak Tree mastery 3 reached.*) | title `en.json` `bannerTitle.mastery`; body `en.json` `science.stepReached(Plain)` + `routing.js` `pushMastery` |
| `settled` | The guild settles a new place on the World Map | **New place settled!** / The guild settled Mossy Hollow | **Place settled** / The guild settled Mossy Hollow. | title `en.json` `bannerTitle.settled`; body `bannerKinds.js` |
| `knockout` (one hero) | A hero is defeated in a fight | **Defeated!** / Aela was carried home, injured. Lost: Oak Wood, Copper Axe. *(or)* Nothing was lost. | **Defeated** / Aela was defeated and is healing at the Guild Hall. Lost: Oak Wood, Copper Axe. *(or)* Nothing lost. | title `en.json` `bannerTitle.knockout`; body `bannerKinds.js` |
| `knockout` (several) | Several defeats folded into one banner | **Defeated!** / Aela and Bram were defeated and carried home. Aela lost: Oak Wood. | **Defeated** / Aela and Bram were defeated and are healing at the Guild Hall. Aela lost: Oak Wood. | as above |
| `fled` | A hero brought down where a shrine's Valiant reached flees instead | **Fled!** / Aela fled the fight and went home to heal. Nothing was lost. | **Fled** / Aela fled the fight and is healing at the Guild Hall. Valiant kept everything they carried. | title `en.json` `bannerTitle.fled`; body `bannerKinds.js` |
| `bankFull` | The Bank has no free slot for an item, so it stays on the mat | **Bank full!** / Oak Wood waits on the mat until the Bank has room | **Bank full** / Oak Wood is waiting on the mat: no free Bank slot. It goes in by itself once a slot frees. | title `en.json` `bannerTitle.bankFull`; body `bannerKinds.js` |
| `stackFull` | An item's stack is at the most one stack holds | **Stack full!** / Oak Wood waits on the mat: the Bank holds no more of it | **Stack full** / Oak Wood is waiting on the mat: the Bank holds at most 1 trillion of one item. | title `en.json` `bannerTitle.stackFull`; body `bannerKinds.js` |
| `event` (buff) | A buff event lands on the mat | **Special event! Rainfall!** / for 30 min | **Event: Rainfall** / Lasts 30 min. *(see note 4: naming what it does)* | `en.json` `events.banner.title`, `.buffLine` |
| `event` (node) | A node event lands on the mat | **Special event! Copper Comet!** / leaves in 1 h if unworked *(wrong: the code gives it the hour worked or not)* | **Event: Copper Comet** / Leaves in 1 h, worked or not; sooner if it is worked out. | `en.json` `events.banner.title`, `.nodeLine` |
| `eventGone` | An event leaves the mat | **Expired: Copper Comet** / Copper Comet has gone. (no event has its own goodbye line) | **goes (brief 1070, ruling 6)**: no banner when an event leaves | `bannerKinds.js`, `en.json` `events.gone` |
| `event`, updated as it leaves | The event leaves while its arrival banner is still up (new with 1070 ruling 6) | (none today) | **Event: Copper Comet** / Gone: its time ran out. *(or)* Gone: worked out. *(or)* Gone: you demolished it. | new keys in `en.json` `events.banner`; `routing.js` |
| `noRoom` (beside a Token) | A station or a spawner has no free space beside it for the Token it places | **No Room!** / No room beside the Logging Camp. | **No room** / The Logging Camp needs a free space beside it for its next Token. Nothing is lost while it waits. | `en.json` `noRoom.banner.title`, `.beside`, `.token` |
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

- **Line under the name** = the "Proposed" column: what the star does, with every rank's number.
- **Rank row** = that rank's number only, the same words: *Forestry work time −5%*, *2 Oak Wood a lap*.
- **Banner** = *{name} rank {n}: {rank row}.*
- "Work time −5%" means a Token takes 5 % less time per cycle, exactly what the rule does; today's
  "Speed +5%" says the same rule less exactly (note 2).

| Star (id) | Today (name / description / line under the name) | Proposed line under the name | Lives in |
|---|---|---|---|
| `star_forestry_speed` | **Keen Axes** / Forestry work goes faster: −6 % Forestry work time at the first rank, a little more each rank after. / Every Forestry Token works faster. | Forestry work takes less time: −5% at rank 1, −10% at rank 2. | description `data/hallStars.json` → CMS pack; line and rows code (`hallStarText.js`) |
| `star_forestry_yield` | **Heartwood** / Forestry work brings in more: +7 % Forestry yield at the first rank, a little more each rank after. / Every Forestry Token gives more yield. | Forestry Tokens yield more: +5% at rank 1, +10% at rank 2. | as above |
| `star_forestry_regrowth` | **Green Thumb** / Felled Oak and Fir grow back sooner. −10 % a rank. / Every Oak and Fir Token grows and refills faster. | Oak and Fir Tokens regrow in 10% less time. | as above |
| `star_mining_speed` | **Quick Picks** / Mining work goes faster: −6 % … a little more each rank after. / Every Mining Token works faster. | Mining work takes less time: −5% at rank 1, −10% at rank 2. | as above |
| `star_mining_yield` | **Rich Seams** / Mining work brings in more: +7 % … / Every Mining Token gives more yield. | Mining Tokens yield more: +5% at rank 1, +10% at rank 2. | as above |
| `star_mining_vein_rest` | **Deep Veins** / An ore vein or outcrop rests for less time before it refills. −10 % a rank. / Every Ore Token grows and refills faster. | Ore Tokens refill in less time: −5% at rank 1, −10% at rank 2. | as above |
| `star_smithing_speed` | **Hot Forges** / Smithing work goes faster: −6 % … / Every Smithing Token works faster. | Smithing work takes less time: −5% at rank 1, −10% at rank 2. | as above |
| `star_smithing_yield` | **Fine Castings** / Smithing work brings in more: +7 % … / Every Smithing Token gives more yield. | Smithing Tokens yield more: +5% at rank 1, +10% at rank 2. | as above |
| `star_fishing_speed` | **Quick Casts** / Fishing work goes faster: −6 % … / Every Fishing Token works faster. | Fishing work takes less time: −5% at rank 1, −10% at rank 2. | as above |
| `star_fishing_yield` | **Full Nets** / Fishing work brings in more: +7 % … / Every Fishing Token gives more yield. | Fishing Tokens yield more: +5% at rank 1, +10% at rank 2. | as above |
| `star_farming_speed` | **Busy Hands** / Farming work goes faster: −6 % … / Every Farming Token works faster. | Farming work takes less time: −3.3% at rank 1, −6.7% at rank 2, −10% at rank 3. | as above |
| `star_farming_yield` | **Bumper Crops** / Farming work brings in more: +7 % … / Every Farming Token gives more yield. | Farming Tokens yield more: +3.3% at rank 1, +6.7% at rank 2, +10% at rank 3. | as above |
| `star_farming_refill` | **Orchard Care** / Bushes, fruit trees, the grapevine and the beehive refill sooner. −10 % a rank. / Every Redberry Bush, Blackberry Bush, Blueberry Bush, Strawberry Bush, Apple Tree, Cherry Tree, Peach Tree, Grapevine and Beehive grows and refills faster. | Berry bushes (Redberry, Blackberry, Blueberry, Strawberry), fruit trees (Apple, Cherry, Peach), the Grapevine and the Beehive refill in less time: −3.3% at rank 1, −6.7% at rank 2, −10% at rank 3. | as above |
| `star_cooking_speed` | **Hot Stoves** / Cooking work goes faster: −6 % … / Every Cooking Token works faster. | Cooking work takes less time: −3.3% at rank 1, −6.7% at rank 2, −10% at rank 3. | as above |
| `star_cooking_yield` | **Generous Portions** / Cooking work brings in more: +7 % … / Every Cooking Token gives more yield. | Cooking Tokens yield more: +3.3% at rank 1, +6.7% at rank 2, +10% at rank 3. | as above |
| `star_crafting_speed` | **Nimble Fingers** / Crafting work goes faster: −6 % … / Every Crafting Token works faster. | Crafting work takes less time: −3.3% at rank 1, −6.7% at rank 2, −10% at rank 3. | as above |
| `star_crafting_yield` | **Thrifty Cuts** / Crafting work brings in more: +7 % … / Every Crafting Token gives more yield. | Crafting Tokens yield more: +3.3% at rank 1, +6.7% at rank 2, +10% at rank 3. | as above |
| `star_construction_speed` | **Swift Builders** / Construction work goes faster: −6 % … / Every Construction Token works faster. | Construction work takes less time: −5% at rank 1, −10% at rank 2. | as above |
| `star_alchemy_speed` | **Steady Stills** / Alchemy work goes faster: −6 % … a little more each rank after. (one rank only) / Every Alchemy Token works faster. | Alchemy work takes 10% less time. | as above |
| `star_alchemy_yield` | **Strong Brews** / Alchemy work brings in more: +7 % … (one rank only) / Every Alchemy Token gives more yield. | Alchemy Tokens yield 10% more. *(name: note 5)* | as above |
| `star_alchemy_herb_refill` | **Wild Herbs** / Wild Lavender refills sooner. −10 % a rank. / Every Wild Lavender grows and refills faster. | Wild Lavender refills in 10% less time. | as above |
| `star_infirmary` | **Infirmary** / A wounded hero recovers sooner. −10 % wound time a rank. / Every hero recovers from a wound faster. | Wounded heroes heal in less time: −10% at rank 1, −20% at rank 2, −30% at rank 3. | as above |
| `star_larder` | **Larder** / Every hero may carry a second Food. / Every hero gets more Food slots. | Every hero gets 1 more Food slot. | as above |
| `star_trinket_case` | **Trinket Case** / Every hero may wear one more Trinket. / Every hero gets more Trinket slots. | Every hero gets 1 more Trinket slot. | as above |
| `star_well_oak_wood` | **Woodpile** / The Guild Hall draws Oak Wood every lap, from 2 at the first rank. No hero needed. / The Guild Hall draws Oak Wood every lap, no hero needed. | The Guild Hall makes Oak Wood every lap, no hero needed: 2 at rank 1, 5 at rank 2, 8 at rank 3. | as above |
| `star_well_copper_ore` | **Copper Spring** / … draws Copper Ore every lap, from 8 at the first rank … / The Guild Hall draws Copper Ore every lap, no hero needed. | The Guild Hall makes Copper Ore every lap, no hero needed: 8 at rank 1, 17 at rank 2, 27 at rank 3. | as above |
| `star_well_stone` | **Rubble Heap** / … draws Stone every lap, from 9 … / The Guild Hall draws Stone every lap, no hero needed. | The Guild Hall makes Stone every lap, no hero needed: 9 at rank 1, 19 at rank 2, 30 at rank 3. | as above |
| `star_well_coal` | **Coal Seam** / … draws Coal every lap, from 7 … / The Guild Hall draws Coal every lap, no hero needed. | The Guild Hall makes Coal every lap, no hero needed: 7 at rank 1, 15 at rank 2, 24 at rank 3. | as above |
| `star_well_raw_shrimp` | **Shrimp Pool** / … draws Raw Shrimp every lap, from 9 … / The Guild Hall draws Raw Shrimp every lap, no hero needed. | The Guild Hall makes Raw Shrimp every lap, no hero needed: 9 at rank 1, 19 at rank 2, 30 at rank 3. | as above |
| `star_well_iron_ore` | **Iron Spring** / … draws Iron Ore every lap, from 3 at the first rank … (one rank only) / The Guild Hall draws Iron Ore every lap, no hero needed. | The Guild Hall makes 3 Iron Ore every lap, no hero needed. | as above |
| `star_well_fir_wood` | **Fir Woodpile** / … draws Fir Wood every lap, from 5 at the first rank … (one rank only) / The Guild Hall draws Fir Wood every lap, no hero needed. | The Guild Hall makes 5 Fir Wood every lap, no hero needed. | as above |
| `wishing_well` | **Wishing Well** / The Guild Hall draws fresh Water as Passive Production every lap. No hero needed. / The Guild Hall draws Water every lap, no hero needed. | The Guild Hall makes Water every lap, no hero needed: 10 at rank 1, 10 more each rank, 100 at rank 10. | as above |
| `star_well_lap` | **Swift Laps** / The Guild Hall's outputs come round sooner: its lap runs 8 minutes, then 6, then 5, from 10. / The Guild Hall's outputs arrive more often: its lap is shorter. *(banner today: Lap Speed +20% for the Guild Hall; rows: outputs every 8m)* | The Guild Hall's lap is shorter: 8 min at rank 1, 6 min at rank 2, 5 min at rank 3 (10 min without it). | as above |
| `roster_size` | **Bunk Beds** / Expand guild sleeping quarters to recruit new heroes and increase roster capacity. / Every rank makes room for one more hero. *(rows: 1 hero, 2 heroes, …)* | Room for 1 more hero each rank, 8 heroes at rank 8. *(rows: Roster: 3 heroes)* | description `data/hallStars.json` → CMS pack; line `hallStarText.js` (`BY_ID_SENTENCE`); rows `guildUpgrades.js` `rankEffectLabel` |
| `bank_tabs` | **Bank Tabs** / Unlock another Bank tab: more kinds of items in storage. / Every rank opens another Bank tab, room for 64 more kinds of items. *(rows: 2 tabs, 3 tabs, …)* | Each rank opens 1 more Bank tab of 64 item kinds, 16 tabs at rank 15. | as for Bunk Beds |
| `star_ring_2` (ring star) | **Charted Roads** / The guild charts the roads past its first borders: the next lands of the world map can be settled. / The guild may settle the lands past the next border of the world map. *(row and banner: Lands past the next border)* | Lets the guild settle ring 2 of the World Map. *(row: Opens ring 2)* | description `data/hallStars.json` → CMS pack; line, row and banner `hallStarText.js` `RING_STAR_TEXT` (code, must read the star's `opensRing`) |
| `star_ring_3` (ring star) | **Far Horizons** / The guild looks further out: the next lands of the world map can be settled. / *(same generated line, row and banner as above)* | Lets the guild settle ring 3 of the World Map. | as above |
| `star_ring_4` (ring star) | **Wild Lands** / Past the charted lands lie the wilds: the next lands of the world map can be settled. / *(same)* | Lets the guild settle ring 4 of the World Map. | as above |
| `star_ring_5` (ring star) | **Untamed Reaches** / Deeper into the wilds: the next lands of the world map can be settled. / *(same)* | Lets the guild settle ring 5 of the World Map. | as above |
| `star_ring_6` (ring star) | **Edge of the World** / To the edge of the world: the last lands of the world map can be settled. / *(same)* | Lets the guild settle ring 6, the last ring of the World Map. | as above |

The constellation names (Forestry … Alchemy, The Compass, The Hearth, The Vault, The Well) are
names only and stay as they are.

## Notes for the owner

1. **Where the line under a star's name should come from** (the one real choice here):
   - **A. Generated from the star's numbers (recommended).** The builder rewrites
     `starSentence` to the patterns above, so the line can never drift from the numbers again (today's
     descriptions already did). The descriptions in the CMS get the same words in a change pack, so the
     CMS shows the truth too.
   - **B. Shown from the CMS description.** Any wording per star, but every number change in the CMS
     needs the description changed by hand as well.
2. **"Work time −5%" or "Speed +5%"?** The rule cuts a Token's work time by 5 %. Elsewhere (rule
   badges, buffs) the game says "Speed +5%" for the same rule. The proposal uses the exact form for
   stars only; if you prefer, the stars keep "Speed +5%" to match the rest of the game.
3. **Exclamation marks.** The proposal drops them from every banner title (plain UI voice). If you
   like them on the gold milestone banners, they stay there and go only from the red problem banners.
4. **Event banners could say what the event does** (e.g. *Rainfall: Farming yield +10% for 30 min*).
   That needs the builder to read the event's effect; the proposal says only the time. Say if you
   want the effect too.
5. **Strong Brews** gives Alchemy **yield**, but its name reads like stronger potions. Names may
   stay flavourful; flagging it in case you want a name that doesn't mislead (e.g. *Full Flasks*).
6. **Ring numbers.** The code today avoids ring numbers on the stars ("the next border"), but the
   Encyclopedia already shows "Ring 3, settled on the world map". The proposal uses the number. If you
   would rather not, the alternative is naming the lands (*Lets the guild settle the third ring of lands
   around the Starter Camp*).
7. **Event node line was wrong.** Today's banner says a node event "leaves in 1 h if unworked"; the code
   and the event card agree it leaves after the hour **worked or not** (or sooner once worked out). The
   proposal fixes the words to the code.
8. **The arrival goes entirely (brief 1010)**: its No Room line above, and the green toast "The enemies
   are beaten: {place} is the guild's to work" (`world/Arrival.js`, a toast, not a banner).
9. **Recipe banners** could also say the level that unlocked them (*Aela reached Cooking 12 and can now
   make Cider*); that needs a small code change to carry the skill and level. Not in the proposal unless
   you want it.
