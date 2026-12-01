Status: draft 2 (T-836; rewritten 2026-12-01 by docs/reference/TERMS.md; owner approval pending)

# Limes's tips and the Guidebook

This is every word Limes says from the navigation bar (brief 1050): the
**screen tips** shown when you hover him, the **skill tips** shown when the
card of a node or building of that skill is open, and the **Guidebook** pages
that open when you click him. They describe the game as it will be once the
queued briefs are built (everything on the mat moves, loot and Rare Loot, no
arrival fight, the coin tab, item info, the new hover, the Atlas and
Encyclopedia changes, Settings on top, Gold Coins, one drink, Science
mastery, fishing spots, gathering by chance, the new opening). Every line
follows `docs/reference/TERMS.md`. **Mark each row or page OK, or write the
change beside it.** Anything marked [check] is a fact I could not confirm;
the builder confirms it in the code before L3. Anything marked (lifecycle)
depends on how nodes run out and come back, and is rewritten after the node
lifecycle session. Numbers appear only where they are fixed rules, never
balance numbers that will move.

---

## Screen tips

Hovering the nav Limes shows the tip for the screen that's open. The last
column is the Guidebook page a click opens on.

| # | Screen | Tip | Opens on |
|---|---|---|---|
| 1 | The mat (no screen open, no lesson running) | Blorp! Drag a hero onto a node or building to give them a task. Right-click one to see its card. Hover loot to collect it. | Getting started |
| 2 | Bank | The Bank keeps all your heroes' loot. Drag an item onto a hero in the bar below to equip or carry it. Click an item to see what it does or sell it. | The Bank |
| 3 | Shop | Drag a Foundation onto the mat to buy it. Then pick what to build on it and send a Construction hero. Changed your mind? Drag it back before it is built for a full refund. | Making |
| 4 | Shop, carrying a Foundation | Each Foundation stands on its own ground: Excavation on stone, Farmland on grass, a Dock on the shore. The ring shows what it will reach. | Making |
| 5 | Atlas | Your guild started in the middle. Click a place next to one you own to see its price, its loot and its enemies. Pay it all, then press Settle. | The Atlas and settling places |
| 6 | Guild Hall | Each star is a lasting upgrade for the whole guild. Click a star to see its ranks and price. Stars light up once a star linked to them is bought. | The Guild Hall and stars |
| 7 | A Hall star (its drawer open) | Click a rank to see its price below. Upgrade buys every rank up to the one picked, all at once or not at all. | The Guild Hall and stars |
| 8 | Hero drawer | This hero's skills, gear and fighting numbers. Drag gear from the Bank onto a slot to equip it. Click a skill to see its perks. | Gear and tools |
| 9 | Node or building card (no skill tip for it) | What this makes, what it consumes, and its loot. Rare Loot is folded shut; open it to see each item and its chance. | The mat, reach and moving |
| 10 | Fight window | Your hero and the enemy trade hits until one is Defeated. Each style beats one other style. Hover an attack to see its damage type. | Combat |
| 11 | Encyclopedia | Search any item, node, building, enemy or recipe. The chart shows where it comes from on the left and what it goes into on the right. Use the filters to narrow the list. | The Encyclopedia |
| 12 | Settings | Text size, menu side, sound and saving. Sound starts at 0, so turn up the master volume if you want it. You can switch my lessons on or off here. | Getting started |

---

## Skill tips

Shown when the card of a node or building of that skill is open (on hover
of Limes). One row per skill that has nodes or buildings in the game today.
Fletching, Enchanting, Tailor and Summoning have none of their own yet: no
tip until they do.

| # | Skill | Tip |
|---|---|---|
| 1 | Mining | Veins give ore, stone and gems as loot. Each cycle has a chance to deplete the vein; it recharges where it stands (lifecycle). A better pickaxe reduces Mining cycle time. |
| 2 | Forestry | Trees give logs, sap and bark as loot. Each cycle has a chance to fell the tree into a Stump, which its Forest regrows (lifecycle). No Forest in reach, no regrowth. |
| 3 | Fishing | Fishing spots drift in on the water and leave again. A hero fishes for one kind of fish at a time, and every catch consumes Bait. [check: how the fish is picked once lures and the one-fish rule meet] |
| 4 | Farming | Pick a crop and the Field sows it from a seed in the Bank. A ripe Field can be harvested a few more times, then sows the same crop again (lifecycle). |
| 5 | Smithing | The Smelter makes ingots from ore; the Blacksmith makes tools, weapons and armour from ingots. Pick a recipe, then send a hero. |
| 6 | Crafting | The Workshop makes rope, cloth, glass, leather gear and parts other skills need. Pick a recipe, then send a hero. |
| 7 | Cooking | The Kitchen makes food, which heals hurt heroes. The Brewery makes drinks, which heroes carry for their tasks. |
| 8 | Alchemy | The Apothecary makes potions for tasks, fight elixirs and poisons. A hero carries one drink, potion or elixir at a time. |
| 9 | Construction | A Construction hero builds Foundations into buildings and removes nodes and buildings marked for demolition. Each building task lists what it consumes. |
| 10 | Faith | A shrine blesses the nodes and buildings in its reach while it is lit. A Faith hero keeps it lit with prayers; when its light runs out, the blessing stops. |
| 11 | Crime | The Hideout runs heists on one enemy camp in its reach instead of fighting it. Get caught and a guard appears; no heists until it is defeated. |
| 12 | Science | The Laboratory researches one kind of node or enemy in its reach. Research never harms it, and increases that kind's mastery for every node or enemy of the kind. |
| 13 | Enemy (any style) | Drag a hero onto it to fight. Melee beats Ranged, Ranged beats Magic, Magic beats Stealth, Stealth beats Melee. Check its weaknesses before you pick a weapon. |

---

## Guidebook pages

Topics down the left, in this order.

### 1. Getting started

You are the guildmaster. Your heroes work the nodes and buildings on the
mat, all their loot goes to the Bank, and you pay with it to grow the guild.

- **Give a task**: drag a hero onto a node or building.
- **Collect loot**: a hero's loot lands beside the node or building. Hover
  it to send it to the Bank.
- **Look closer**: right-click a node or building for its card, or a hero
  for their drawer. Right-click again, or anywhere else, to close it (brief
  1060).
- **The buttons on the left**: Guild Hall, Bank, Shop, Atlas, Encyclopedia,
  Settings, and me.

First goals: make copper tools at the Blacksmith from the Bank's starting
items, buy Bunk Beds in the Guild Hall for a second hero, build your first
station, then settle a new place on the Atlas.

### 2. Heroes and orders

Heroes only work where you send them.

- **Drag a hero** (on the mat or in the hero bar) onto a node or building:
  they walk there and work only that one.
- **Onto a camp** (Logging Camp, Mining Camp, Fishing Hut, Farmstead): they
  work every node of its skill in its reach, one at a time.
- **Onto bare ground**: they wait there. **Onto the Guild Hall**: they go
  home, Idle.
- **One hero per node or building.** A second hero waits beside it.
- A hero never stops mid-cycle. A new order loses the cycle in progress on
  the old task.
- If a hero can't work there, the drag is refused and the reason shows
  ("Needs Pickaxe").

Every hero has every skill from level 1 to 99. A level unlocks tasks, but
does not reduce cycle time. Each skill gives perks at set levels, shown in
the hero's skill panel.

### 3. The mat, reach and moving

Everything on the mat is a node, building, enemy or event: trees, veins,
stations, Fields, camps, enemies.

- **Hover** anything: its name, its skill and level, its reach, and its most
  likely loot.
- **Reach**: a ring round a node or building. Building effects, camps,
  Forests and shrines work only on what is inside it. Everything inside the
  ring wears a small dot.
- **Move** anything by dragging it. It is drawn where it will land. Only an
  enemy in a fight can't be moved.
- **A speech bubble** like "Pick Recipe" means it is waiting for your
  choice. Click it.
- **Demolish**: mark a node or building on its card, or with Demolish in the
  top bar. A Construction hero removes it. Nothing is refunded.
- A place holds at most **128 nodes, buildings and enemies**. Events and
  fishing spots don't count.

### 4. Gathering

Veins, trees and bushes give loot each cycle a hero works them.

- **Tools**: each node asks a tool kind and tier (a Copper Pickaxe for a
  Copper Vein). A better tool also reduces cycle time. The hero works with
  the best fitting tool they have equipped.
- **Running out** (lifecycle): each cycle has a chance to deplete the node.
  Its card says "Ends 1 in N".
  - A **vein** depletes where it stands, then recharges.
  - A **tree** becomes a Stump. Its **Forest** regrows it, but only if the
    Forest is in reach.
  - A **fruit tree** is picked bare, then fruits again with its Orchard in
    reach.
- A hero whose node is depleted waits by it and starts again when it
  recharges (lifecycle).
- **New nodes**: a Forest plants its own trees. An **Excavation** Foundation
  digs a new vein, consuming that ore's Prospecting Map.
- Buildings in reach help: a Mine has a chance to double ore loot, a
  Minecart reduces Mining cycle time. [check: Mine and Minecart effects
  after brief 930's boost buildings]

### 5. Making

Stations make better items from items.

1. **Buy a Foundation** in the Shop and drag it onto the mat.
2. **Pick a building** on it, then send a **Construction** hero to build it.
3. **Pick a recipe** on the station ("Pick Recipe").
4. **Send a hero** with the skill level the recipe asks.

The recipe consumes its items from the Bank, then from loot on the mat.
Items are consumed only when a cycle finishes. If an item is missing, the
station shows "Needs Coal" and waits.

- The recipe list shows what your best hero can make, plus the next two
  as "???".
- Smithing has a **Smelter** and a **Blacksmith**; Cooking a **Kitchen** and
  a **Brewery**. Other skills have one station each.
- **Some buildings make nothing**: they reduce cycle time at stations in
  their reach.
- **Many Hands**: a hero with it runs a second recipe on the same station,
  each with its own cycle. [check: where Many Hands comes from today; the
  code names a Crafting perk]
- An unbuilt Foundation goes back to the Shop for its full price.

### 6. Fields and farming

A **Field** is built on **Farmland**, which stands on grass.

- **Pick a crop** on the Field ("Pick Crop"). It sows when a seed is in the
  Bank. The seed is consumed at the first harvest.
- **Growing**: the Field counts down until it is ripe.
- **Ripe**: a Farming hero harvests it, cycle after cycle. Each harvest has
  a chance to be the last; the last harvest sows the same crop again
  (lifecycle).
- **No seed**: the Field stops, and the hero leaves saying "Needs Wheat
  Seed".
- Changing the crop takes effect at the next sowing.

Buildings in reach help: a **Well** reduces growing time, a **Composter**
increases how many times a ripe Field can be harvested (lifecycle), a
**Beehive** has a chance to double crop loot.

Farmland also builds Herb Gardens, Orchards and Forests.

### 7. Fishing

Fish live on the water. **Fishing spots** appear on seas, rivers and lakes,
and leave again: each catch has a chance to deplete the spot (lifecycle),
and an unworked spot leaves after a while.

- **One fish at a time**: a hero fishes for one kind of fish.
- **Tools**: a Rod, Harpoon or Trap. Each fish takes one tool kind. A
  better tool reduces cycle time and consumes less Bait.
- **Bait**: every catch consumes Bait the hero carries. Out of Bait, the
  hero leaves: "Needs Bait". A Trap catching Raw Shrimp needs none.
- **Lures** pick which fish bites. A lure can break on a catch. A lure for a
  fish the spot doesn't hold does nothing ("No Salmon here"). [check: lures
  after the one-fish rule]
- **No lure**: a random fish your tool and level allow, at the longest of
  their cycle times. [check: after the one-fish rule]
- A spot's card lists every fish in its loot and the lure for each.
- A **Fishing Hut**'s hero moves to the next spot in reach when one leaves.
  Build it on a **Dock**, on the shore.

### 8. Combat

Drag a hero onto an enemy (or its camp) to fight.

- **The weapon decides the style**: Melee, Ranged, Magic or Stealth. No
  weapon is a Melee punch.
- **Styles**: Melee beats Ranged, Ranged beats Magic, Magic beats Stealth,
  Stealth beats Melee. The winning style's damage is increased by 25%, the
  losing style's decreased by 25%.
- **Damage types**: each hit has a type (Slash, Fire...). Enemies resist
  some and are weak to others. Armour resists types too.
- **Crits** always do double damage.
- **Ammo**: a bow consumes an arrow a shot; without arrows the hero leaves.
  A magic weapon consumes a Mote a cast; without one it hits at half damage.
- **Healing**: below 25% health a hero consumes the food they carry. Only
  food heals.
- **Defeated**: the hero limps home, wounded for a while, and loses part of
  the food and drink they carry and maybe a piece of gear they equip.
  [check: wording from DEFEAT_PENALTY, as the lesson does]
- **Leave a fight**: drag the hero to another task.
- Click the crossed swords between a hero and an enemy for the fight window.

### 9. Drinks, potions and effects

A hero carries **one drink at a time** in the Drink slot. Drinks, potions
for tasks and fight elixirs all share it.

- **Drinks** (Brewery) are consumed as a cycle starts and last a set number
  of cycles.
- **Potions** (Apothecary) act only on tasks of their own skill.
- **Fight elixirs** are consumed as a fight starts and last a set number of
  fights.
- **Food** heals; drinks never do.
- **Poisons**, Bait, arrows and Motes are not drinks: a hero carries as
  many as the loadout holds. A poison works only with a Stealth weapon.

A dose is consumed from the Bank and keeps working after the Bank runs out,
until its cycles or fights run out. The item's info says exactly what it
does and for how long.

Items in the Bank do nothing by sitting there: only what a hero equips or
carries works.

### 10. Gear and tools

Each hero has a 3×3 loadout.

- **Slots**: two hands, hat, chest, gloves, boots, cape, two trinkets, one
  food, one drink, and consumables (Bait, arrows, Motes, poisons).
- **Equip or carry**: drag an item from the Bank onto the hero in the hero
  bar, or onto a slot in their drawer. Gear is one copy per hero.
- **Tools** (pickaxe, axe, rod...) go in a hand. They decide which nodes a
  hero can work, and a better tier reduces cycle time.
- **Weapons** set the fighting style and ask a level in it by metal.
- **Armour** resists damage types. Metal armour decreases your own Magic and
  Stealth damage; leather and cloth don't decrease Magic.
- **Breaking**: some tools and weapons have a chance to break each use.
  Nothing replaces them by itself: equip a new one.

Hover an item for what it is, where it goes, its exact effects and its
worth.

### 11. Coins and selling

Coins are the number in the top bar.

- **Earn**: sell items from the Bank, defeat enemies (their loot includes
  coin piles), run heists on camps with Crime.
- **Sell**: click an item in the Bank, then Sell. Choose how many; it starts
  at half the stack. Every sale asks you to confirm. Use **Select** to sell
  several kinds at once. Equipped gear can't be sold.
- **Worth**: each item's info shows its coin worth.
- **Pay**: Foundations, Guild Hall stars and settling places cost coins
  beside their items. Recipes never consume coins.
- **The coin tab**, with the item tabs on the right, counts every coin you
  earn. Hover it for your coins per hour.

A Foundation's price increases with each copy of it already in the place.

### 12. The Bank

All your heroes' loot lands in the Bank.

- **One slot per kind** of item; a stack has no limit.
- **Tabs**: each tab holds 64 kinds. The **Bank Tabs** star increases the
  number of tabs.
- **Bank full**: new kinds stay on the mat as loot until there is room.
- **Search** finds an item across every tab. **Sort** orders the tab.
- **Click an item** for its full info, with **Sell** and, for some items,
  **Use** (opens it into other items at once, no hero needed).
- **Equip or carry**: drag an item onto a hero in the hero bar.

Recipes and crops consume their items straight from the Bank, then from
loot on the mat.

### 13. The Guild Hall and stars

The Guild Hall is your heroes' home and the middle of every place you
settle.

Open it for the **star sky**. Each star is an upgrade for the whole guild,
in every place.

- A star can be bought once a star linked to it is.
- Each star has **ranks**. Click a later rank and **Upgrade** buys every
  rank up to it at once.
- Prices are items and coins.

Some stars to know:
- **Bunk Beds**: increases your heroes by one per rank.
- **Bank Tabs**: increases your Bank tabs by one per rank.
- **Ring stars**: open the next ring of the Atlas for settling.
- **Infirmary**: reduces how long wounded heroes take to recover.

Some stars give loot every Guild Hall cycle, with no hero needed. It lands
beside the Hall.

### 14. The Atlas and settling places

The Atlas is the world map. Your Starter Camp is in the middle, with rings
of places around it.

- **Click a place** to see its land, its loot, its enemies, its ground and
  its price.
- **Settle** a place next to one you own: pay its items and coins, with a
  hero at the skill levels it asks.
- **Rings**: a ring's places can be settled once its Guild Hall ring star is
  bought. Past the third ring, places appear as you reach them.
- **Settling** moves the guild and the Guild Hall there. Your heroes walk in
  Idle. The place's camps start spawning enemies on their normal clock.
- **Travel** between your places is free. Only the place the guild is in
  runs; the others wait exactly as you left them.

Each further place in the same ring costs more.

### 15. Events

About once an hour of play, an event arrives on the mat. Only one event at
a time. [check: 45 to 75 minutes today, a tuning number]

- **Rich nodes** (a Copper Ore Comet, a Fish Shoal): worked like any node,
  with much more loot. They leave when depleted (lifecycle) or after a
  while.
- **Helper events** (Rainfall): an effect on the nodes and buildings in
  their reach for a few minutes. You can drag them where you want the
  effect.

A banner names each event as it arrives and as it leaves. Click the banner
to find it.

Events are only good: nothing is lost by missing one. They come while you
are away too.

### 16. Mastery and Science

**Mastery** belongs to one kind of node or enemy for the whole guild: Copper
Ore Vein mastery helps every Copper Ore Vein, and nothing else. Every
gathering node kind and every enemy kind has one, from level 1 to 99.

- **Only Science increases it.** Build a **Laboratory**, pick a kind in its
  reach, and send a Science hero. They research any node or enemy of that
  kind in reach.
- Research never harms what it studies: no node depletes, no Stump, no
  fight.
- **What it gives**, every node or enemy of the kind:
  - every 5 levels, increases skill XP or Rare Loot, in turn;
  - at 25, 50 and 75, reduces cycle time (or time between attacks against
    that enemy);
  - at 99, Rare Loot only a mastered kind gives.

The dial on a card and its Encyclopedia entry show its mastery.

### 17. The Encyclopedia

The Encyclopedia is the book of everything in this world.

- **Search** for any item, node, building, enemy or recipe.
- **Filters**: pick Items, Nodes, Buildings, Enemies or Recipes, and a skill.
- **The chart**: where it comes from on the left, what it goes into on the
  right. Hover a small word on a line to have it explained.
- **Ticks** mark what this guild has found.
- **Select an entry** to open its item info or card beside the book.
- Nodes and enemies show their **mastery**.
- The counts at the foot show how much of each kind you have found.

Open it from its button, from the book on a card, or by clicking an
ingredient in a recipe list.

### 18. Time away

The game keeps going when you close it: up to **24 hours** of time away is
played out when you come back. [check: the 24-hour cap]

- Under a minute away, nothing is played.
- **While you were away** lists every item gained or consumed, and the news:
  defeats, events, broken tools, level-ups, new recipes and Rare Loot.
- **Return to the Guild** keeps it all. **Load as I left it** throws the
  time away and loads the game as it was saved.

Only the place the guild is in plays; the others wait.

The game saves every 10 minutes unless you change it in Settings, and when
you close it. Three save slots, each with a backup.

---

## Notes for the owner

1. **Opening a card**: today a right-click opens a card and a left-click on
   its bubble opens the recipe list. The tips say right-click; say if
   left-click should also open the card.
2. **Defeat losses** (25% of each carried food and drink stack, 10% chance
   per gear piece, 5 minutes wounded) are placeholder numbers, so the Combat
   page doesn't name them. The first-fight lesson already words them from
   the code; the page could do the same. Your call.
3. **Drink and elixir lengths** (25 cycles, 10 fights today) are balance
   numbers, so they're left out. The item info shows them.
4. **No skill tips** for Fletching, Enchanting, Tailor and Summoning, which
   have no nodes or buildings yet. The four combat styles share one enemy
   tip.
5. **Many Hands**: the code calls it a Crafting perk that can also come from
   gear. Check where it comes from before L3.
6. **Settings' sound**: master volume starts at 0 (a ticket, T-100, may
   change that). If it changes, the Settings tip loses its second sentence.
7. **Mine and Minecart** on the Gathering page assume they still help veins
   after the stations-and-boosts work (brief 930).
8. **Hero count**: after the new opening (brief 960) the first hero is
   separate from Bunk Beds, so the most heroes may be 8 or 9. The pages
   avoid the number.
9. **Crime's catch**: the tip says a guard appears and must be defeated.
   Your ruling has the thief fight it on the spot (T-767); the wording fits
   both.
10. The **Shop's Foundations**: the tip names Excavation, Farmland and the
    Dock (brief 860); the Battlefield is left out of the tip on purpose.
11. **Auto-collecting loot** exists in the code but not in Settings, so the
    pages only say "hover loot".
12. **Terms that didn't fit** (rewrite of 2026-12-01):
    - **Atlas "Yields"**: the place panel's heading is Yields, a word the
      terms rule out. The tip and page say "its loot"; the heading itself
      needs renaming to match.
    - **"Ends 1 in N"** on a node's card is quoted as the game shows it;
      it waits for the node lifecycle session.
    - **Fields**: the terms say a Field "can be harvested N more times", but
      today each harvest is a chance to be the last. The Farming tip says "a
      few more times" and the page keeps the chance; both are marked
      (lifecycle).
    - **Fishing**: heroes now fish for one kind of fish at a time, but the
      lure and no-lure lines (random fish) may no longer hold. Kept and
      marked [check] until the fishing change says how the fish is picked.
    - **Boost buildings and Buff Tokens** had no term. The pages say "some
      buildings make nothing" and "helper events" (Rainfall). Name them if
      you want a fixed word.
    - **Potions**: "work potions" became "potions for tasks"; say if the
      item category needs its own name.
    - **The Bank's Use button** keeps its label; the terms rule out "uses"
      only in the sense of consumes.
    - **"Gathering"** stays as the page title (a kind of skill, not the
      verb); "Time away" now lists "Rare Loot" where it said "finds" [check:
      what the news actually lists].
    - **"Station"** is kept for making buildings (Smelter, Kitchen); the
      terms list it under building.
