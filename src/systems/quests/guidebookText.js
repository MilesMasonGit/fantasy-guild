// Every word of the Guidebook, the help window Limes opens from the navigation bar
//
// The owner's approved pages (docs/active/limes_help_pages.md, draft 2, approved 2026-12-01, by
// docs/reference/TERMS.md). Lines that depend on how nodes run out and come back are marked
// (lifecycle) in that file and are rewritten after the node lifecycle session.
// Topics in the order the list shows them. Each page is a list of blocks:
//   { p: '...' }                  a paragraph
//   { list: ['...', ...] }        a bulleted list; an item may be { text: '...', sub: ['...'] }
//   { steps: ['...', ...] }       a numbered list
// **Words in double stars** are drawn bold. Which topic opens on which screen is `limesTips.js`.

const topic = (id, title, page) => Object.freeze({ id, title, page: Object.freeze(page) });

export const GUIDEBOOK_TEXT = Object.freeze({
    title: 'Guidebook',
    topics: Object.freeze([
        topic('start', 'Getting started', [
            { p: 'You are the guildmaster. Your heroes work the nodes and buildings on the mat, all their loot goes to the Bank, and you pay with it to grow the guild.' },
            { list: [
                '**Give a task**: drag a hero onto a node or building.',
                '**Collect loot**: a hero\'s loot lands beside the node or building. Hover it to send it to the Bank.',
                '**Look closer**: right-click a node or building for its card, or a hero for their drawer. Right-click again, or anywhere else, to close it.',
                '**The buttons on the left**: Guild Hall, Bank, Shop, Atlas, Encyclopedia, Settings, and me.'
            ] },
            { p: 'First goals: make copper tools at the Blacksmith from the Bank\'s starting items, buy Bunk Beds in the Guild Hall for a second hero, build your first station, then settle a new place on the Atlas.' }
        ]),
        topic('heroes', 'Heroes and orders', [
            { p: 'Heroes only work where you send them.' },
            { list: [
                '**Drag a hero** (on the mat or in the hero bar) onto a node or building: they walk there and work only that one.',
                '**Onto a camp** (Logging Camp, Mining Camp, Fishing Hut, Farmstead): they work every node of its skill in its reach, one at a time.',
                '**Onto bare ground**: they wait there. **Onto the Guild Hall**: they go home, Idle.',
                '**One hero per node or building.** A second hero waits beside it.',
                'A hero never stops mid-cycle. A new order loses the cycle in progress on the old task.',
                'If a hero can\'t work there, the drag is refused and the reason shows ("Needs Pickaxe").'
            ] },
            { p: 'Every hero has every skill from level 1 to 99. A level unlocks tasks, but does not reduce cycle time. Each skill gives perks at set levels, shown in the hero\'s skill panel.' }
        ]),
        topic('mat', 'The mat, reach and moving', [
            { p: 'Everything on the mat is a node, building, enemy or event: trees, veins, stations, Fields, camps, enemies.' },
            { list: [
                '**Hover** anything: its name, its skill and level, its reach, and its most likely loot.',
                '**Reach**: a ring round a node or building. Building effects, camps, Forests and shrines work only on what is inside it. Everything inside the ring wears a small dot.',
                '**Move** anything by dragging it. It is drawn where it will land. Only an enemy in a fight can\'t be moved.',
                '**A gold speech bubble with a skill icon** means it is waiting for your choice. Click it to choose.',
                '**Demolish**: mark a node or building on its card, or with Demolish in the top bar. A Construction hero removes it. Nothing is refunded.',
                'A place holds at most **128 nodes, buildings and enemies**. Events and fishing spots don\'t count.'
            ] }
        ]),
        topic('gathering', 'Gathering', [
            { p: 'Veins, trees and bushes give loot each cycle a hero works them.' },
            { list: [
                '**Tools**: each node asks a tool kind and tier (a Copper Pickaxe for a Copper Vein). A better tool also reduces cycle time. The hero works with the best fitting tool they have equipped.',
                { text: '**Running out**: each cycle has a chance to deplete the node. Its card says "Ends 1 in N".', sub: [
                    'A **vein** depletes where it stands, then recharges.',
                    'A **tree** becomes a Stump. Its **Forest** regrows it, but only if the Forest is in reach.',
                    'A **fruit tree** is picked bare, then fruits again with its Orchard in reach.'
                ] },
                'A hero whose node is depleted waits by it and starts again when it recharges.',
                '**New nodes**: a Forest plants its own trees. An **Excavation** Foundation digs a new vein, consuming that ore\'s Prospecting Map.',
                'Buildings in reach help: a Mine has a chance to double ore loot, a Minecart reduces Mining cycle time.'
            ] }
        ]),
        topic('making', 'Making', [
            { p: 'Stations make better items from items.' },
            { steps: [
                '**Buy a Foundation** in the Shop and drag it onto the mat.',
                '**Pick a building** on it, then send a **Construction** hero to build it.',
                '**Pick a recipe**: click the station\'s gold bubble, pick what to make, then Choose.',
                '**Send a hero** with the skill level the recipe asks.'
            ] },
            { p: 'The recipe consumes its items from the Bank, then from loot on the mat. Items are consumed only when a cycle finishes. If an item is missing, the station shows "Needs Coal" and waits.' },
            { list: [
                'The recipe list shows what your best hero can make, plus the next two, greyed until a hero reaches their level.',
                'Smithing has a **Smelter** and a **Blacksmith**; Cooking a **Kitchen** and a **Brewery**. Other skills have one station each.',
                '**Some buildings make nothing**: they reduce cycle time at stations in their reach.',
                '**Many Hands**: a hero with it runs a second recipe on the same station, each with its own cycle.',
                'An unbuilt Foundation goes back to the Shop for its full price.'
            ] }
        ]),
        topic('fields', 'Fields and farming', [
            { p: 'A **Field** is built on **Farmland**, which stands on grass.' },
            { list: [
                '**Pick a crop** on the Field ("Pick Crop"). It sows when a seed is in the Bank. The seed is consumed at the first harvest.',
                '**Growing**: the Field counts down until it is ripe.',
                '**Ripe**: a Farming hero harvests it, cycle after cycle. Each harvest has a chance to be the last; the last harvest sows the same crop again.',
                '**No seed**: the Field stops, and the hero leaves saying "Needs Wheat Seed".',
                'Changing the crop takes effect at the next sowing.'
            ] },
            { p: 'Buildings in reach help: a **Well** reduces growing time, a **Composter** increases how many times a ripe Field can be harvested, a **Beehive** has a chance to double crop loot.' },
            { p: 'Farmland also builds Herb Gardens, Orchards and Forests.' }
        ]),
        topic('fishing', 'Fishing', [
            { p: 'Fish live on the water. **Fishing spots** appear on seas, rivers and lakes, and leave again: each catch has a chance to deplete the spot, and an unworked spot leaves after a while.' },
            { list: [
                '**One fish at a time**: a hero fishes for one kind of fish.',
                '**Tools**: a Rod, Harpoon or Trap. Each fish takes one tool kind. A better tool reduces cycle time and consumes less Bait.',
                '**Bait**: every catch consumes Bait the hero carries. Out of Bait, the hero leaves: "Needs Bait". A Trap catching Raw Shrimp needs none.',
                '**Lures** pick which fish bites. A lure can break on a catch. A lure for a fish the spot doesn\'t hold does nothing ("No Salmon here").',
                '**No lure**: a random fish your tool and level allow, at the longest of their cycle times.',
                'A spot\'s card lists every fish in its loot and the lure for each.',
                'A **Fishing Hut**\'s hero moves to the next spot in reach when one leaves. Build it on a **Dock**, on the shore.'
            ] }
        ]),
        topic('combat', 'Combat', [
            { p: 'Drag a hero onto an enemy (or its camp) to fight.' },
            { list: [
                '**The weapon decides the style**: Melee, Ranged, Magic or Stealth. No weapon is a Melee punch.',
                '**Styles**: Melee beats Ranged, Ranged beats Magic, Magic beats Stealth, Stealth beats Melee. The winning style\'s damage is increased by 25%, the losing style\'s decreased by 25%.',
                '**Damage types**: each hit has a type (Slash, Fire...). Enemies resist some and are weak to others. Armour resists types too.',
                '**Crits** always do double damage.',
                '**Ammo**: a bow consumes an arrow a shot; without arrows the hero leaves. A magic weapon consumes a Mote a cast; without one it hits at half damage.',
                '**Healing**: below 25% health a hero consumes the food they carry. Only food heals.',
                '**Defeated**: the hero limps home, wounded for a while, and loses part of the food and drink they carry and maybe a piece of gear they equip.',
                '**Leave a fight**: drag the hero to another task.',
                'Click the crossed swords between a hero and an enemy for the fight window.'
            ] }
        ]),
        topic('drinks', 'Drinks, potions and effects', [
            { p: 'A hero carries **one drink at a time** in the Drink slot. Drinks, potions for tasks and fight elixirs all share it.' },
            { list: [
                '**Drinks** (Brewery) are consumed as a cycle starts and last a set number of cycles.',
                '**Potions** (Apothecary) act only on tasks of their own skill.',
                '**Fight elixirs** are consumed as a fight starts and last a set number of fights.',
                '**Food** heals; drinks never do.',
                '**Poisons**, Bait, arrows and Motes are not drinks: a hero carries as many as the loadout holds. A poison works only with a Stealth weapon.'
            ] },
            { p: 'A dose is consumed from the Bank and keeps working after the Bank runs out, until its cycles or fights run out. The item\'s info says exactly what it does and for how long.' },
            { p: 'Items in the Bank do nothing by sitting there: only what a hero equips or carries works.' }
        ]),
        topic('gear', 'Gear and tools', [
            { p: 'Each hero has a 3×3 loadout.' },
            { list: [
                '**Slots**: two hands, hat, chest, gloves, boots, cape, two trinkets, one food, one drink, and consumables (Bait, arrows, Motes, poisons).',
                '**Equip or carry**: drag an item from the Bank onto the hero in the hero bar, or onto a slot in their drawer. Gear is one copy per hero.',
                '**Tools** (pickaxe, axe, rod...) go in a hand. They decide which nodes a hero can work, and a better tier reduces cycle time.',
                '**Weapons** set the fighting style and ask a level in it by metal.',
                '**Armour** resists damage types. Metal armour decreases your own Magic and Stealth damage; leather and cloth don\'t decrease Magic.',
                '**Breaking**: some tools and weapons have a chance to break each use. Nothing replaces them by itself: equip a new one.'
            ] },
            { p: 'Hover an item for what it is, where it goes, its exact effects and its worth.' }
        ]),
        topic('coins', 'Coins and selling', [
            { p: 'Coins are the number in the top bar.' },
            { list: [
                '**Earn**: sell items from the Bank, defeat enemies (their loot includes coin piles), run heists on camps with Crime.',
                '**Sell**: click an item in the Bank, then Sell. Choose how many; it starts at half the stack. Every sale asks you to confirm. Use **Select** to sell several kinds at once. Equipped gear can\'t be sold.',
                '**Worth**: each item\'s info shows its coin worth.',
                '**Pay**: Foundations, Guild Hall stars and settling places cost coins beside their items. Recipes never consume coins.',
                '**The coin tab**, with the item tabs on the right, counts every coin you earn. Hover it for your coins per hour.'
            ] },
            { p: 'A Foundation\'s price increases with each copy of it already in the place.' }
        ]),
        topic('bank', 'The Bank', [
            { p: 'All your heroes\' loot lands in the Bank.' },
            { list: [
                '**One slot per kind** of item; a stack has no limit.',
                '**Tabs**: each tab holds 64 kinds. The **Bank Tabs** star increases the number of tabs.',
                '**Bank full**: new kinds stay on the mat as loot until there is room.',
                '**Search** finds an item across every tab. **Sort** orders the tab.',
                '**Click an item** for its full info, with **Sell** and, for some items, **Use** (opens it into other items at once, no hero needed).',
                '**Equip or carry**: drag an item onto a hero in the hero bar.'
            ] },
            { p: 'Recipes and crops consume their items straight from the Bank, then from loot on the mat.' }
        ]),
        topic('hall', 'The Guild Hall and stars', [
            { p: 'The Guild Hall is your heroes\' home and the middle of every place you settle.' },
            { p: 'Open it for the **star sky**. Each star is an upgrade for the whole guild, in every place.' },
            { list: [
                'A star can be bought once a star linked to it is.',
                'Each star has **ranks**. Click a later rank and **Upgrade** buys every rank up to it at once.',
                'Prices are items and coins.'
            ] },
            { p: 'Some stars to know:' },
            { list: [
                '**Bunk Beds**: increases your heroes by one per rank.',
                '**Bank Tabs**: increases your Bank tabs by one per rank.',
                '**Ring stars**: open the next ring of the Atlas for settling.',
                '**Infirmary**: reduces how long wounded heroes take to recover.'
            ] },
            { p: 'Some stars give loot every Guild Hall cycle, with no hero needed. It lands beside the Hall.' }
        ]),
        topic('atlas', 'The Atlas and settling places', [
            { p: 'The Atlas is the world map. Your Starter Camp is in the middle, with rings of places around it.' },
            { list: [
                '**Click a place** to see its land, its loot, its enemies, its ground and its price.',
                '**Settle** a place next to one you own: pay its items and coins, with a hero at the skill levels it asks.',
                '**Rings**: a ring\'s places can be settled once its Guild Hall ring star is bought. Past the third ring, places appear as you reach them.',
                '**Settling** moves the guild and the Guild Hall there. Your heroes walk in Idle. The place\'s camps start spawning enemies on their normal clock.',
                '**Travel** between your places is free. Only the place the guild is in runs; the others wait exactly as you left them.'
            ] },
            { p: 'Each further place in the same ring costs more.' }
        ]),
        topic('events', 'Events', [
            { p: 'About once an hour of play, an event arrives on the mat. Only one event at a time.' },
            { list: [
                '**Rich nodes** (a Copper Ore Comet, a Fish Shoal): worked like any node, with much more loot. They leave when depleted or after a while.',
                '**Helper events** (Rainfall): an effect on the nodes and buildings in their reach for a few minutes. You can drag them where you want the effect.'
            ] },
            { p: 'A banner names each event as it arrives and as it leaves. Click the banner to find it.' },
            { p: 'Events are only good: nothing is lost by missing one. They come while you are away too.' }
        ]),
        topic('mastery', 'Mastery and Science', [
            { p: '**Mastery** belongs to one kind of node or enemy for the whole guild: Copper Ore Vein mastery helps every Copper Ore Vein, and nothing else. Every gathering node kind and every enemy kind has one, from level 1 to 99.' },
            { list: [
                '**Only Science increases it.** Build a **Laboratory**, pick a kind in its reach, and send a Science hero. They research any node or enemy of that kind in reach.',
                'Research never harms what it studies: no node depletes, no Stump, no fight.',
                { text: '**What it gives**, every node or enemy of the kind:', sub: [
                    'every 5 levels, increases skill XP or Rare Loot, in turn;',
                    'at 25, 50 and 75, reduces cycle time (or time between attacks against that enemy);',
                    'at 99, Rare Loot only a mastered kind gives.'
                ] }
            ] },
            { p: 'The dial on a card and its Encyclopedia entry show its mastery.' }
        ]),
        topic('encyclopedia', 'The Encyclopedia', [
            { p: 'The Encyclopedia is the book of everything in this world.' },
            { list: [
                '**Search** for any item, node, building, enemy or recipe.',
                '**Filters**: pick Items, Nodes, Buildings, Enemies or Recipes, and a skill.',
                '**The chart**: where it comes from on the left, what it goes into on the right. Hover a small word on a line to have it explained.',
                '**Ticks** mark what this guild has found.',
                '**Select an entry** to open its item info or card beside the book.',
                'Nodes and enemies show their **mastery**.',
                'The counts at the foot show how much of each kind you have found.'
            ] },
            { p: 'Open it from its button, from the book on a card, or by clicking an ingredient in a recipe list.' }
        ]),
        topic('away', 'Time away', [
            { p: 'The game keeps going when you close it: up to **24 hours** of time away is played out when you come back.' },
            { list: [
                'Under a minute away, nothing is played.',
                '**While you were away** lists every item gained or consumed, and the news: defeats, events, broken tools, level-ups, new recipes and Rare Loot.',
                '**Return to the Guild** keeps it all. **Load as I left it** throws the time away and loads the game as it was saved.'
            ] },
            { p: 'Only the place the guild is in plays; the others wait.' },
            { p: 'The game saves every 10 minutes unless you change it in Settings, and when you close it. Three save slots, each with a backup.' }
        ])
    ])
});

/** The topic ids, in the list's order. */
export const GUIDEBOOK_TOPICS = Object.freeze(GUIDEBOOK_TEXT.topics.map(t => t.id));
