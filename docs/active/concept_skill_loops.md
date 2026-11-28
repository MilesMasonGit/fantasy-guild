Status: briefed 2026-10-24 (brief 230; the first pass was brief 70)

# Skill loops and the board as a puzzle

*D4 of the post-crunch plan ([ideas.md](ideas.md)). Owner interview, started
2026-10-09. **Done** (owner closed it 2026-10-09); specialist skills are
sketches only. Builds on [concept_progression.md](concept_progression.md)
(implicit tiers, chains across skills) and [concept_combat.md](concept_combat.md).*

## Approach

- **One signature mechanic per skill.** Every skill still works Tokens for
  items, but each adds one rule only it has. One twist each keeps the game
  simple and the skills distinct (pillar 3).
- **Layout and adjacency are a main theme across skills.** Many loops reward
  good placement; on the fixed post-Atlas board, arranging the base is the
  main creative act. Players must be able to see it (neighbour effects shown
  while placing, see below).
- **Design the Starter Camp's skills first**: the ones met in the first hour.
  Their loops set the pattern and the Starter Camp and Atlas need them first.
- **Prototype**: sketch every loop's rule here, build the most promising one
  or two quickly in the game (CMS content plus small engine rules), the owner
  plays them, then the rest follow. **Prototyping waits for the Atlas**
  (brief 70), since node behaviour changes there.
- **Seeing adjacency**: **while placing** (holding a Token over the mat lights
  up the Tokens it would help or be helped by, with the effect), **on
  inspect** (a Token lists what boosts it and what it boosts), and **quiet
  pops** when a bonus applies (D1).

- **The rule: gathering skills differ by how their nodes behave** (groves,
  long-burst fields, refilling veins); **station skills differ by what they
  produce** and who needs it (owner, 2026-10-09).
- **Node behaviour is another way skills differ.** Spawners will still be used
  often where they fit (Forests spawn trees); they make less sense for ore
  veins, which refill in place. ⚠️ Amends the Atlas decision "spawners only
  for enemies and lures": player-built growing places spawn too.

- **Gathering tools are hero gear** (owner, 2026-10-09, overturns the GDD's
  "Tools are not hero equipment"): pickaxes, woodaxes, fishing rods, sickles
  are carried **in the hands, alongside weapons** (hands: 2), and set what a
  hero can gather. Tool Tokens on the mat go away. Stations (anvils, furnaces,
  sawmills) stay Tokens on the mat. Tools never wear out (gear never breaks).
- **Tools in detail** (owner interview, 2026-10-20; T-126):
  - **A tool takes one hand**: a tool and a one-handed weapon fit together;
    a two-handed weapon leaves no hand for a tool; two tools (no weapon)
    let a hero do both jobs.
  - **Needed by kind; the tool's tier gates node tiers**: no pickaxe, no
    mining; a Copper Pickaxe mines copper and stone, iron ore needs an Iron
    Pickaxe or better. **Gating only for now** (no speed or yield from the
    tool; numbers later). **Owner 2026-10-20 (supersedes the example): an
    ore needs the pick of the tier below it** — iron is mined with a copper
    pick, mythril with an iron pick, and so on. ⚠️ Owner 2026-11-02: silver and
    mythril take an iron pick, gold and adamantine a mythril pick, darkmetal an
    adamantine pick; silver and gold make no tools (concept_content_roadmap.md).
  - **No tool**: the hero does other allowed work; the Token they'd work
    shows a **"Needs Pickaxe" speech bubble** (the kind of tool it needs).
  - **Swapping is by hand only**, like weapons, from the Bank.
  - **First tools**: a new game starts with a **Copper** pickaxe, woodaxe
    and sickle and a fishing rod **in the Bank** (owner: no Rusty tier); an
    old save from before tools gets them once on load; the tutorial has a hero equip
    one. Better tools are smithed. New heroes arrive empty-handed.
  - **Content**: tools become **items** (a hand slot and a tier); tool
    Tokens on the mat and recipes that need or spend tool charges go. The
    owner has made a Copper Pickaxe item already; the rest come as a CMS
    change pack for review.

## Loops

### Forestry

- **Signature: groves.** Trees of **the same species** standing together
  **grow (and regrow) faster**: a dense Oak grove beats a lone Oak, and mixed
  woods get no bonus. Forestry is about the shape of the forest. Example
  effect: "increase growth speed for Oak Saplings" on each Oak.
- **Planting belongs to Farming** (see Farming): a Forest Foundation, like
  Farmland for food, grows a Forest that spawns trees.
- **Planted trees become fixtures like the map's own**: they regrow in place
  after felling and count toward the Token cap.
- **Seeds travel**: Fir seeds earned in a Fir Region can be planted anywhere.
  The map is how the guild first reaches a new tree; planting spreads it.
- **Neighbours**: groves, plus **a variety of buildings with different
  effects**, e.g. a **Lumber Camp** that speeds up Forestry work nearby, and a
  **Sawmill**, a Construction or Crafting station that makes planks.
- **Feeds**: Construction (wood, planks, Foundation tiers), Smithing and fuel
  (charcoal, handles), Fletching (bows, arrows).
- **Rare finds**: a few per tree type (a bird's nest, amber, a map fragment on
  old trees), as loud pops.

### Farming

- **Signature: choose what grows, and tend it.** Farming owns **all planting**.
  Growing places are the player's to plan: each is sown with a chosen seed,
  and support Tokens around it help it.
- **Growing places**: **fields** (crops for Cooking), **orchards** (fruit),
  **forests** (timber for Forestry), and **herb gardens, beehives and
  pastures** (herbs for Alchemy, honey and wax, animals).
- **Fields grow long, then burst.** A field grows for **an hour or two** (per
  crop, in the CMS), then bursts out a load of crops. The player leaves it
  alone, then moves a hero's flag over when it's ready:
  - ripe crops **wait forever**, no spoiling; a normal pop says it's ready;
  - **a Farming hero harvests** as normal work (the crops drop as loot) and
    **replants** with seeds from the Bank; then the player moves the flag on.
- **Forests and orchards spawn** instead: they keep putting out trees that are
  worked over time. Each growing place has its own rhythm.
- **Seeds come from**: harvest drops, the Hall's passive production, Region
  finds (a new plant's first seeds come from where it grows), and
  **processing** (making Lemonade from Lemons also drops Lemon Seeds).
- **Neighbours**: Windmill, water, beehives pollinating, perhaps a composter
  that consumes weeds to boost yields. Support Tokens stay loose unless one is
  critical to a skill's identity.

### Mining

- **Overall a simpler skill** (owner): it's being close to some nodes and
  having a decent support building, and that's fine.
- **Signature: rich veins that deplete and refill.** A vein holds a stock of
  ore; mining empties it, then it slowly refills in place. Mining is about
  having enough veins and miners to keep ore flowing. A different rhythm from
  trees (groves, spawning) and fields (long burst).
- **Neighbours**: **minecarts** (today's Copper Ore Minecart restocks a vein,
  generalised to other ores) and **a smelter next door**.
- **Pickaxes are hero gear** (see Approach): the pickaxe in a hero's hand sets
  which ores they can mine (an Iron Pickaxe for Gold).
- **No danger in the mines.** ⚠️ The Atlas concept's example of mining waking a
  rock elemental is dropped for Mining; ambushes live elsewhere.
- **Rare finds**: gems (for crafting, enchanting) and occasionally a map
  fragment, as loud pops.

### Smithing

- **Station skills are distinct by what they produce**, not by a special
  mechanic (owner). Smithing makes **ingots** (smelting at the furnace),
  **gathering tools** (woodaxes, pickaxes: hero gear), **melee gear** (weapons
  and metal armour) and **construction materials** (nails, fittings).
- **Neighbours**: a **furnace and anvil together** work better; otherwise
  Smithing's layout stays simple.
- **Better stations are new buildings**: a Copper Anvil, an Iron Anvil… (the
  D2 "better versions worth building", which fits moving day).
- **Specialised stations**: different station types boost different
  production: a **Smelter** is better at ingots, a **Weapon Forge** at weapons.
  A specialised Region builds the stations its purpose needs.

### Fishing

- **Signature: shifting fish spots.** Water Tokens change what's biting over
  time (as Coast ⇄ Shrimp Coast already does): a spot cycles between catches,
  and a rare fish shows up briefly. Fishing is about being there at the right
  time, gently; offline, heroes catch whatever is biting. **No signal** for a
  rare bite: whoever is fishing there catches it.
- **Fishing rods are hero gear** (see Approach).
- **Neighbours**: a **dock or jetty** at the water **adds a fishing spot**.
- **Feeds**: Cooking (fish dishes, the main fight food), Crafting and
  Enchanting (shells, pearls), Farming (fish as fertiliser).

### Cooking

- **Produces**: **fight food** (healing in fights, combat's main supply) and
  **drinks** (heal from their own slot, T-098, or short buffs). Not chosen:
  work-buff meals, ingredients for other skills.
- **Stations**: **Campfire** (cheap, quick, simple; good on moving day),
  **Kitchen / oven** (better meals; Grandma's Kitchen is one), **Brewery**
  (drinks and beer).

### Crafting

- **The hub skill**: Crafting feeds many skills with diverse items used in many
  places. Crafted String goes into Leather Armour, strung Bows and more. It may
  make some Tokens as well.
- **Produces**: **construction materials** (rope, cloth, glass, bricks),
  **light and fuel** (charcoal, torches), **non-metal gear** (leather and cloth
  armour, trinkets, jewellery), **everyday items** (containers, ceramics,
  wooden parts).
- **Stations**: **Workbench** (general), **Kiln** (ceramics, bricks, glass),
  **Tannery / loom** (leather and cloth).

### Construction

- **Builds a lot of the core buildings and stations** (on Foundations, as
  today: buy a Foundation, choose what to build; Foundation tiers gate higher
  buildings), and demolishes (Atlas).
- **Also builds temporary Tokens** meant to be used up: e.g. a **Guard Tower**
  that prevents enemy spawns nearby until it's exhausted. *(Amended 2026-11-28, owner: the Guard Tower becomes a combat buff building, effect open, T-790.)*

### Alchemy

- **Makes magical consumables.** A hero carries them (equipped) and one is
  **used automatically when a work cycle or a fight starts**, applying its
  effect for that cycle. Example: a **Birdwatcher** potion gives a 25 % chance
  of a Bird Nest when a Forestry cycle completes; a player who wants seeds
  during a wood grind brews Birdwatchers and equips them to their woodcutters.
- **Produces**: healing and buff potions for fights (D3), work potions like
  the Birdwatcher, **transmutation** (turning surplus into something useful),
  and **ingredients for magic** (inks, essences for Enchanting).

## Specialist skills — sketches only

The 12 specialist skills (Advanced: Leadership, Fletching, Enchanting, Crime;
Master: Faith, Trapping, Summoning, Taming, Commerce, Science, Armory,
Shadowcraft) are placeholders, and the skill list is open to rework (owner).
Full loops come with the skill list review; sketches are kept here.

- **Enchanting (very loose)**: Tokens need to be **charged with elements**. An
  enchanting table has **three slots** that take context from other placed
  Tokens; charge comes from **leyline map features** or **support Tokens** the
  player builds; **different combinations give different outputs**. Builds on
  the `nearby` reach (164 u, the four side neighbours); leylines would be an
  Atlas map feature or modifier.
- **Fletching**: bows and arrows from Forestry's wood and Crafting's string
  (from the Forestry and Crafting answers).

## The next pass (owner intake 2026-10-22, for the skill loops planning agent)

The owner wants each starting skill to have its own gameplay loop, states and
look, planned over several interview rounds before the Systems director
builds it. Today most skills still play as the same progress timer. The
intake ([the owner's intake](research/backlog_intake_2026-10-22.md), SKILLS-01) sketches a loop per skill: forestry (sapling →
tree → stump → regrowth), mining (vein → exhausted → refill), fishing
(schools that move or go quiet, bait, rare catches), farming (till, sow,
tend, ripen, harvest, fallow), smithing (furnace then anvil), crafting,
cooking, alchemy and construction (foundation → deliveries → building).
⚠️ Those sketches were written by a recording agent: start from this doc's
locked rules above (one signature mechanic per skill; gathering differs by
node behaviour, stations by what they produce) and confirm each loop with the
owner. Deliverable: per skill, its states and their art, tool needs, timings,
and how heroes treat each state (skip a depleted vein, wait for a sapling).

⚠️ The mat is free placement: "nearby" is the 164 u reach, not tile
neighbours (owner, 2026-10-22). Read older wording about "side neighbours"
above in that light.

### Today, as authored (2026-10-22)

An Oak Forest spawns Oak Saplings (allowance 5, every 20 s, one Oak Seedling
each); a Sapling grows into an Oak Tree in 30 s; the Tree has 5 charges and
leaves the mat. A Copper Mine spawns up to 3 Copper Ore Veins, which leave
when spent. A Wheat Field spawns Wheat Sprouts (a seed each) that ripen in
30 s into Ripe Wheat (3 charges). The Coast turns into a Shrimp Coast and
back. The engine already has a **refill** respawn (rest at 0 charges, refill
in place) and a **regrow** respawn (become another Token that grows back);
no content uses either yet.

### Rulings this pass (owner interview, 2026-10-22 to 2026-10-24)

**These rulings win over the 2026-10-09 sections above wherever they
differ.** The owner closed the pass 2026-10-24; built by
[brief 230](briefs/230_skill_loops.md).

**All gathering skills**
- **Nothing ready in reach: the hero waits silently** and works the first
  Token that becomes ready. No countdown bubble. (Revisit per skill if one
  needs otherwise.)

**Forestry**
- **Felled tree → Stump → Sapling → Tree, in place.** The last log turns the
  Tree into a Stump; the Stump grows into a Sapling, the Sapling into a Tree.
- **Logs per tree: several, per species** in the CMS (Oak about 5 as today).
- **Art: Sapling, Tree and Stump per species** (a Stump per species, not
  shared).
- **A full Oak cycle takes about 5 minutes** (felled to harvestable); each
  species has its own times in the CMS.
- **Forests speed up nearby regrowth**: a Forest Token reduces the grow time
  of Stumps and Saplings within reach. The player plants Forests to help the
  trees around them come back faster.
- **Forests replace groves.** ⚠️ Overturns the 2026-10-09 grove rule: trees no
  longer speed each other up; only Forest Tokens do.
- **A Forest helps its own species only** (an Oak Forest, Oaks): one Forest
  Token per species.
- **A Forest both plants and regrows.** It plants new saplings within reach
  (up to its allowance) and makes felled trees within reach regrow. The
  player either plants Forests for lots of trees to work, or demolishes one
  to make room.
- **Felled with no Forest in reach** (never had one, or it was demolished):
  the Tree becomes a **Stump that does not regrow** until a Forest of its
  species is in reach again. Clearing the stump is a demolish.
- **Map trees**: a wooded Region's map places **wild Forests** among its
  trees, which work exactly like planted ones (and can be demolished).
- **Seeds**: **building a Forest costs seeds**. The Forest has **no upkeep**:
  the **tree pays**. **A Stump spends one seedling from the Bank when it
  regrows into a Sapling**; with none in the Bank the Stump is **stopped**
  and waits. (Easier to understand than a Forest upkeep, owner.)
- Still standing from 2026-10-09: the Lumber Camp, rare finds as loud pops,
  the woodaxe tier gating. **Forestry closed** (owner, 2026-10-22).

**Mining**
- **A Mine gives matching veins within reach a chance to double their
  drops** (a Copper Mine, copper veins). It no longer spawns veins.
- **An empty vein rests, then refills all at once** (the engine's refill).
- **One shared empty-rock sprite** for every depleted vein; inspect names
  the ore.
- **Copper feel: about 5 ore, about 1 minute's rest**; each ore its own
  numbers in the CMS.
- **Veins come from the map only** and are **fixed** (the player can't move
  them): Mines, Minecarts and smelters are placed around them, so each
  Region's layout is its own puzzle.
- **Double-drop chance: about 25 % per Mine in reach, stacking** (a sure
  double at four; the number in the CMS).
- **Minecarts shorten the work time of veins within reach** (a new effect;
  no longer a restock). They **stack**, down to the standard floor.
- **No smelter rule in Mining** (the Smelter is Smithing's). Gems and the
  occasional map fragment stay rare finds; the pickaxe of the tier below
  gates each ore.
- **Danger is per map** (owner, 2026-10-24): starter and plane-1 veins are
  safe, but a dangerous Region may put an ambush on its veins (the Volcano's
  Fire Elementals, brief 220 C5). ⚠️ Amends "no danger in the mines".
- **Mining closed** (owner, 2026-10-24).

**Standard floor for speed-ups (all skills)**: stacked support Tokens can
cut **at most 80 %** of a time (a 5 minute regrow never goes below 1
minute). One number for every speed-up, in the CMS tuning. ⚠️ Replaces the
"about a quarter" Forest floor above.

**Fishing**
- **Water never runs out.** ⚠️ Overturns the 2026-10-09 "shifting fish
  spots": spots **don't shift** on their own (the Shrimp Coast goes);
  **standard fishing spots, one sprite per water type** (sea, river, lake).
- **The catch is chosen**: the **water type**, the **bait** the hero carries
  and the **tool kind** in their hand decide what bites. Fishing's twist is
  choosing your catch.
- **No bait: the water's basic fish** (a plain catch with just the tool).
- **Bait is optional and carried like a work potion** (the Alchemy rule):
  **one bait per catch**; when it runs out the hero fishes plain.
- **Tool kinds decide the pool**: a rod for fish, a net for shrimp, a cage
  for crabs, and so on (tiers: see below).
- **A Dock in reach makes fishing faster** (stacks to the standard floor).
  ⚠️ Replaces "a dock adds a fishing spot".
- **Catch pools**: each combination of water, tool kind and bait has its own
  weighted pool, authored in the CMS. Owner's example: Rod and Bait, 50 %
  Trout, 40 % Salmon, 10 % Dolphin. **Rare fish** are either **a small share
  of a pool** or **only in a special bait's pool**; a rare catch pops loudly.
- **Bait is crafted**, mainly from cheap materials: Raw Shrimp, and waste
  drops from other skills (worms from Farming).
- **Tools have tiers but don't gate**: any rod catches any rod fish; **a
  better rod has its own bonuses** and may be needed to catch a rare fish
  reliably (e.g. more weight on the rare share). ⚠️ The one gathering tool
  that does not gate by tier.
- **Fishing closed** (owner, 2026-10-24).

**Farming**
- **A Field is one Token that grows itself**: empty → growing → ripe →
  harvested and replanted (not a home Token planting crops around it). ⚠️
  Today's Wheat Field spawner of sprouts goes.
- **The seed is picked on the field** (a list like the recipe picker) and
  **sticks**: every replant uses it until the player changes it.
- **No seeds in the Bank: the field waits, stopped**, like a Stump.
- **Art: one shared empty field and one shared growing field; a ripe sprite
  per crop.**
- **A ripe field holds a load** (e.g. 10 wheat, per crop in the CMS),
  harvested over **several work cycles**; the last cycle replants.
- **Grow time stays 1–2 hours per crop** (wheat about 1 hour): fields are the
  slow, plan-ahead skill.
- **Field supports, within reach**: **Well or water** grows faster (to the
  floor); **Composter** adds to the load; **Beehive** a chance of bonus crops
  or seeds (like the Mine's double drop); **Windmill** mills grain nearby
  (really a processing station).
- **Fields and Forests are built by Construction on a Foundation**: buy a
  Foundation, choose Field or Forest, a builder builds it (a Forest's seed
  cost is part of the build).
- **Orchards mirror Forests** (plant fruit trees within reach for a seedling
  each, speed up nearby fruiting, trees can't be dragged, no Orchard in reach
  means no refruiting) **except that fruit trees are picked, not felled**:
  picked empty, they rest and fruit again in place. Art: **Sapling,
  Fruiting, Bare** per fruit species.
- **Herb Gardens work like Fields** (pick a herb, a long grow, a load to
  harvest).
- **Beehives** also **fill slowly with honey and wax** (more with fields or
  flowers in reach); a Farming hero collects it.
- **Pastures and animals wait** for the animal skills (Taming, Trapping) in
  the specialist review.
- **Farming closed** (owner, 2026-10-24).

**All station skills**
- **Stations never wear out** (like gear). ⚠️ Today's 20-use Copper Anvil
  changes.
- **No working sprite**: the progress dial is the look while a hero works.

**Smithing**
- **For now, two stations: the Furnace and the Smithy.** The **Furnace**
  smelts ore into ingots; the **Smithy** makes tools (and later the rest of
  Smithing's output) from ingots. Both are worked by a hero. ⚠️ The anvil as
  a context Token goes; the "furnace and anvil together work better" bonus
  and the specialised stations (Smelter, Weapon Forge) are set aside for
  now, not dropped.
- **Fuel: coal (or charcoal) in the recipe**, as today.
- **Better stations are faster, with the same recipes**: an Iron Smithy
  makes what a Copper one makes, quicker; recipes are gated by Smithing
  level. ⚠️ So station tiers don't gate, unlike tool tiers.
- **A missing input stops the station**: the hero waits there and the Token
  says what's missing ("Needs Coal", like "Needs Pickaxe") until it arrives
  or the player moves the hero. Applies to every station skill.
- **Smithing closed** (owner, 2026-10-24).

**Cooking**
- **Plain recipes**, no twist of its own: it feeds the fighters.
- **Food and drinks have different stations** (food: Campfire, upgraded to
  a Kitchen; drinks: Brewery). **Upgraded versions are faster or give other
  bonuses**, like the Smithy, not new recipe lists.
- **No fuel** at the Campfire.
- **Drinks are work buffs** (owner, 2026-10-24): a drink in the drink slot
  gives a bonus while the hero works (e.g. Coffee faster cycles, Beer more
  XP); food is for fights. How long one lasts is a placeholder (10 work
  cycles, like an elixir's 10 fights) until the owner says otherwise.
- What food does in a fight belongs to the combat planning agent.
- **Cooking closed** (owner, 2026-10-24).

**Crafting**
- **Workbench only, for now**; Kiln and Loom later.
- **Plain recipes**: the hub skill stands apart by feeding the others.
- **Crafting makes items, not Tokens**: **Construction builds every support
  Token** (Forest, Field, Mine, Minecart, Dock, Well, Composter, Beehive,
  Windmill) and every station on a Foundation. ⚠️ Overturns "it may make some
  Tokens as well".
- **Crafting closed** (owner, 2026-10-24).

**Alchemy**
- **One Alchemy Table for now**; upgrades are faster or give bonuses.
- **Work potions and bait sit in the loadout grid's consumable category**
  (unlimited, like elixirs): no extra cap; the 3×3 grid's 9 cells make
  carrying more consumables versus more gear the player's choice.
- **A work potion is spent only when a cycle of its own skill starts** (a
  Birdwatcher only on Forestry); the hero keeps it while doing other work.
- **Transmutation later**, once the economy shows what's in surplus.
- Fight potions and elixirs belong to the combat planning agent.
- **Alchemy closed** (owner, 2026-10-24).

**Construction**
- **Materials are paid when the build starts**, as today; short of
  materials, the Foundation says what's missing.
- **A better station is built on a new Foundation** (no upgrade in place):
  the old one stays until the player demolishes it.
- **Build times scale with the building**: small supports about 30 s,
  stations 1–2 minutes, big buildings several minutes (per build, in the
  CMS).
- **Temporary Tokens stay** (the Guard Tower); which ones and what they do
  come from the combat planning agent.
- **Construction closed** (owner, 2026-10-24).

**Forestry, added 2026-10-24**: **trees can't be dragged** (like veins: a
wood is shaped by where Forests stand), and **every new Sapling costs one
seedling**, a Forest's planting as well as a Stump's regrow.
- **Forests stack fully**, down to a **floor**: a tree never regrows faster
  than a set fraction of its normal time (about a quarter; the number in the
  CMS).

### Overlaps with the other planning agents

- **Combat** ([concept_combat.md](concept_combat.md),
  [brief 220](briefs/220_combat.md)): food in fights, elixirs, fight potions
  and the "used" bubble are combat's (220 C3, which also wires
  `consumeLoopConsumables`; this brief's work potions, bait and drinks use
  the same machinery and are built after C3). Node ambushes are 220 C5;
  danger is per map (Mining above). Temporary Tokens such as the Guard Tower
  are designed by combat, built by Construction.
- **Basic content** ([concept_basic_content.md](concept_basic_content.md),
  [brief 240](briefs/240_basic_content.md)): its packs place trees, veins,
  fishing spots and fields on the Starter Camp and maps; under these rulings
  trees need a wild Forest of their species, the Coast stops turning into a
  Shrimp Coast, the Iron Anvil becomes an Iron Smithy (faster, same
  recipes), and fields are self-growing Tokens. Whichever lands first, the
  other follows (240 says so too).
- **Not decided here**: the **XP curve** (how fast skills level) gets its own
  short interview once loops and content are playable (owner, 2026-10-24);
  brief 240 uses today's curve. Pastures and animals wait for the specialist
  skills.
