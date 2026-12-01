// Every word Limes says, in one place
//
// Limes is cheerful and blobby: short, warm, a little silly, clear words, easy to translate. The
// tips are the owner's approved list (docs/active/limes_help_pages.md, draft 2, 2026-12-01).
//   blurbs     the tip the nav Limes shows on hover, by the screen that is open (`mat`: none is;
//              `shopCarry`: a Foundation carried from the Shop)
//   skillTips  the tip on hover while the card of a node or building of that skill is open,
//              by skill id (`enemy`: any enemy's card); a skill with none falls back to `blurbs.tokenCard`
//   lessons    each lesson step's words, by the screen open (below)
//   moments    what Limes says once at a big moment
//   buttons    the words on the bubble's buttons
//
// A lesson step speaks from the nav Limes in the words for the open screen (`bank`, `shop`,
// `guildHall`, `hallStar`, `worldMap`) when it has some, else its `mat` words. Each entry is one
// bubble per line (Next between them).
// The steps and what counts for each are `lessonPlan.js`. A name in braces is filled in from the
// content as Limes says it, so the words follow the ids in `LESSON_TARGETS`: {foundation} the
// Foundation, {building} Crafting's building, {craft} the craft suggested, {foe} the first foe,
// {defeatLoss} and {defeatGear} the Defeat penalty, worded from `DEFEAT_PENALTY`.

export const LIMES_TEXT = Object.freeze({
    /** Limes's name, as the nav Limes and its bubble are labelled for screen readers. */
    name: 'Limes',

    blurbs: Object.freeze({
        mat: 'Blorp! Drag a hero onto a node or building to give them a task. Right-click one to see its card. Hover loot to collect it.',
        bank: 'The Bank keeps all your heroes\' loot. Drag an item onto a hero in the bar below to equip or carry it. Click an item to see what it does or sell it.',
        shop: 'Drag a Foundation onto the mat to buy it. Then pick what to build on it and send a Construction hero. Changed your mind? Drag it back before it is built for a full refund.',
        shopCarry: 'Each Foundation stands on its own ground: Excavation on stone, Farmland on grass, a Dock on the shore. The ring shows what it will reach.',
        worldMap: 'Your guild started in the middle. Click a place next to one you own to see its price, its loot and its enemies. Pay it all, then press Settle.',
        guildHall: 'Each star is a lasting upgrade for the whole guild. Click a star to see its ranks and price. Stars light up once a star linked to them is bought.',
        hallStar: 'Click a rank to see its price below. Upgrade buys every rank up to the one picked, all at once or not at all.',
        heroDrawer: 'This hero\'s skills, gear and fighting numbers. Drag gear from the Bank onto a slot to equip it. Click a skill to see its perks.',
        tokenCard: 'What this makes, what it consumes, and its loot. Rare Loot is folded shut; open it to see each item and its chance.',
        fight: 'Your hero and the enemy trade hits until one is Defeated. Each style beats one other style. Hover an attack to see its damage type.',
        encyclopedia: 'Search any item, node, building, enemy or recipe. The chart shows where it comes from on the left and what it goes into on the right. Use the filters to narrow the list.',
        settings: 'Text size, menu side, sound and saving. Sound starts at 0, so turn up the master volume if you want it. You can switch my lessons on or off here.'
    }),

    skillTips: Object.freeze({
        mining: 'Veins give ore, stone and gems as loot. Each cycle has a chance to deplete the vein; it recharges where it stands. A better pickaxe reduces Mining cycle time.',
        forestry: 'Trees give logs, sap and bark as loot. Each cycle has a chance to fell the tree into a Stump, which its Forest regrows. No Forest in reach, no regrowth.',
        fishing: 'Fishing spots drift in on the water and leave again. A hero fishes for one kind of fish at a time, and every catch consumes Bait.',
        farming: 'Pick a crop and the Field sows it from a seed in the Bank. A ripe Field can be harvested a few more times, then sows the same crop again.',
        smithing: 'The Smelter makes ingots from ore; the Blacksmith makes tools, weapons and armour from ingots. Pick a recipe, then send a hero.',
        crafting: 'The Workshop makes rope, cloth, glass, leather gear and parts other skills need. Pick a recipe, then send a hero.',
        cooking: 'The Kitchen makes food, which heals hurt heroes. The Brewery makes drinks, which heroes carry for their tasks.',
        alchemy: 'The Apothecary makes potions for tasks, fight elixirs and poisons. A hero carries one drink, potion or elixir at a time.',
        construction: 'A Construction hero builds Foundations into buildings and removes nodes and buildings marked for demolition. Each building task lists what it consumes.',
        faith: 'A shrine blesses the nodes and buildings in its reach while it is lit. A Faith hero keeps it lit with prayers; when its light runs out, the blessing stops.',
        crime: 'The Hideout runs heists on one enemy camp in its reach instead of fighting it. Get caught and a guard appears; no heists until it is defeated.',
        science: 'The Laboratory researches one kind of node or enemy in its reach. Research never harms it, and increases that kind\'s mastery for every node or enemy of the kind.',
        enemy: 'Drag a hero onto it to fight. Melee beats Ranged, Ranged beats Magic, Magic beats Stealth, Stealth beats Melee. Check its weaknesses before you pick a weapon.'
    }),

    lessons: Object.freeze({
        // 1. Drag your hero to a Redberry Bush.
        bush: Object.freeze({
            mat: Object.freeze([
                'Blorp! Hello, guild master! I am Limes. Let me show you around the camp.',
                'See that red bush? Drag your hero onto it. Berries!'
            ])
        }),
        // 2. Collect (hover the loot).
        collect: Object.freeze({
            mat: Object.freeze(['Ooh, loot! What your heroes find drops on the mat. Hover over it to scoop it into the Bank.'])
        }),
        // 3. Search the scrap heap.
        heap: Object.freeze({
            mat: Object.freeze(['See that pile of junk by the Hall? Send a hero to dig through it. Old tools hide in there!'])
        }),
        // 3. Equip the woodaxe.
        axe: Object.freeze({
            mat: Object.freeze(['Trees need a woodaxe! Open the Bank, the yellow bubble, and find one.']),
            bank: Object.freeze(['There it is! Drag the Woodaxe onto your hero on the bar below.'])
        }),
        // 4. Chop wood.
        chop: Object.freeze({
            mat: Object.freeze(['Now drag your hero onto a tree. Chop chop! Wood builds almost everything.'])
        }),
        // 5. Buy Bunk Beds in the Guild Hall: a second hero.
        bunk_beds: Object.freeze({
            mat: Object.freeze(['One hero is lonely. Let us find a friend! Open the Guild Hall, the purple bubble.']),
            guildHall: Object.freeze(['Welcome to your Guild Hall! Click Bunk Beds, the glowing star.']),
            hallStar: Object.freeze(['Bunk Beds bring a new hero. Gather the wood it asks for, then press Upgrade. Blorp!'])
        }),
        // 6. Buy a Foundation...
        foundation: Object.freeze({
            mat: Object.freeze(['Time to build! Open the Shop, the green bubble.']),
            shop: Object.freeze(['Drag the {foundation} onto the mat. It is a floor for a building!'])
        }),
        // 6. ...and build Crafting's building on it.
        build: Object.freeze({
            mat: Object.freeze(['Click your Foundation and pick the {building}. Then drag a hero onto it to build it.'])
        }),
        // 7. Craft something.
        craft: Object.freeze({
            mat: Object.freeze(['A {building}! Click it, pick {craft}, then send a hero to make some. Crafting!'])
        }),
        // 8. A safe first fight: the weapon...
        weapon: Object.freeze({
            mat: Object.freeze(['Fighting time! First, open the Bank and find a sword.']),
            bank: Object.freeze(['Drag the sword onto your hero. Pointy end out!'])
        }),
        // 8. ...food...
        food: Object.freeze({
            mat: Object.freeze(['Fights make heroes hungry. Open the Bank and give your hero some food.']),
            bank: Object.freeze(['Drag some berries onto your hero. They eat when they get hurt. Yum!'])
        }),
        // 8. ...and the fight.
        fight: Object.freeze({
            mat: Object.freeze(['{defeatLoss}', '{defeatGear}', 'Now a little fight! Drag your hero onto a {foe}. You can do it!'])
        }),
        // Then the one big goal: settle a place on the world map.
        settle: Object.freeze({
            mat: Object.freeze([
                'You did it all! Blorp blorp! Now the big one: settle a new place.',
                'Open the world map, the blue bubble, and pick a place next to the camp.'
            ]),
            worldMap: Object.freeze(['This is the world! Click a place next to the camp to see what it asks for. Gather it all, then press Settle!'])
        })
    }),

    moments: Object.freeze({
        // The first place settled.
        first_settle: Object.freeze([
            'Blorp! Your first new place! The guild is growing up so fast.',
            'I will stay at the camp. Come and visit!'
        ])
    }),

    buttons: Object.freeze({
        next: 'Next',
        close: 'Close',
        /** The collapsed bubble: a click opens it again. */
        more: '…'
    })
});

/** The screens the nav Limes has a tip for. */
export const LIMES_SPOTS = Object.freeze(Object.keys(LIMES_TEXT.blurbs));
