export const EFFECT_TYPES = {
    DAMAGE: 'DAMAGE',         // Melee, Ranged, Magic damage

    // Combat axes read as flat sums by `ModifierAggregator.query` (percentage and
    // multiplier buckets are skipped), so the palette offers only the flat bucket.
    ACCURACY: 'ACCURACY',     // points off the bearer's miss chance — CombatFormulas
    DODGE: 'DODGE',           // points on the miss chance of whoever attacks the bearer
    CRIT_CHANCE: 'CRIT_CHANCE', // points on the bearer's crit chance
    // Percent on the bearer's hits of one damage type (the category) — CombatFormulas.typeDamageBoost.
    TYPE_DAMAGE: 'TYPE_DAMAGE',
    // Percent off hits of one damage type the bearer takes (the category) — CombatFormulas.
    TYPE_RESIST: 'TYPE_RESIST',
    // Points off every resistance the bearer has, never below 0 (the Sunder status) — CombatFormulas.
    SUNDER: 'SUNDER',
    // Percent off the bearer's hits in one combat style (the category); worn gear's `damageCut`
    // registers it, no Rules row offers it — CombatFormulas.styleDamageCut.
    STYLE_DAMAGE_CUT: 'STYLE_DAMAGE_CUT',
    // ⚠️ Gone with damage types: no reader and no Rules row, so the content audits name an effect
    // that still provides one as a number the game does not have. Only tests use these names.
    ARMOR: 'ARMOR',
    RESIST_FLAT: 'RESIST_FLAT',
    PIERCE: 'PIERCE',
    XP_BONUS: 'XP_BONUS',     // Bonus XP gain
    LOOT_MULT: 'LOOT_MULT',   // Chance for double loot
    // A chance to double ONE item a cycle or kill drops; the item is the rule's category (`OutputRules`).
    DOUBLE_DROP: 'DOUBLE_DROP',
    // Refresh: a chance a work cycle that would spend the Token's own charges (a ripe Field: a
    // harvest) uses none, failed cycles too; at 100 it never runs out. From a building, a shrine's
    // blessing, a Hall star or a perk (Motherlode); narrowed to the Token's skill —
    // CycleSavings.rollRefresh. A retired NEVER_RUNS_OUT is read as this (`effectMigration`).
    REFRESH: 'REFRESH',
    // Preservation: a chance a completed cycle uses none of its materials (narrowed to the Token's
    // skill), and a chance a hero's ammo, Food, drink, potion or bait is not used up (narrowed to the
    // item or its kind, `carriedKinds.js`) — CycleSavings.
    PRESERVATION: 'PRESERVATION',
    // Lucky: the chance on a Token's own rare drop table, widened from that chance as its base (a
    // percentage in proportion, a flat in points) — RareTables.
    LUCKY: 'LUCKY',
    // Giant Harvest: a chance a Farming work cycle's drops all come in at ten times, the rare table's
    // too; narrowed to the Token's skill, and no other work rolls it — OutputRules.rollGiantHarvest.
    GIANT_HARVEST: 'GIANT_HARVEST',
    // Quiet: percentage points off a thief's chance of being caught at a Hideout, narrowed to the
    // Hideout's skill (Crime) — Hideouts.caughtChanceAt.
    QUIET: 'QUIET',
    // How often ONE fish bites from a water's catch pool, as a percentage on its weight; the item is
    // the rule's category (`Fishing.catchOf`).
    CATCH_WEIGHT: 'CATCH_WEIGHT',
    // Free Replant: a chance that the harvest which ends a ripe Field sows the same crop again with
    // no seed; narrowed to the Field's skill — Fields.harvested.
    FREE_REPLANT: 'FREE_REPLANT',
    // Grove Felling: a chance that a tree which falls to its Stump fells the touching trees of its
    // kind too, each paying one cycle's output and XP; narrowed to the tree's skill — GroveFelling.js.
    GROVE_FELLING: 'GROVE_FELLING',
    // Better Catch: a chance a catch is the next fish up the pool fished (the lowest Fishing level
    // above the one that bit, within the hero's level), spending the Bait of the one that bit;
    // narrowed to the water's skill — Fishing.catchOf.
    BETTER_CATCH: 'BETTER_CATCH',
    // Moves how many stacks of one status (the category, a status effect's id) can build up on the bearer — LiveEffects.
    STATUS_MAX_STACKS: 'STATUS_MAX_STACKS',
    // Thorns: damage whoever lands a hit on the bearer takes, from the bearer's statuses only, every
    // source added (`LiveEffects.thornsOf`) — CombatAttackProcessor.
    THORNS: 'THORNS',
    // How long the bearer's swing takes, as a percentage: negative is faster — CombatFormulas.
    SWING_TIME: 'SWING_TIME',
    // How much a meal heals the bearer, as a percentage (Burn: -50%); drinks never heal — ConsumptionSystem.
    FOOD_HEALING: 'FOOD_HEALING',
    // The combat tricks, read off a hero for the style they fight in — CombatTricks.js.
    // Heal on Kill: whole health a hero heals on each kill (Second Wind).
    KILL_HEAL: 'KILL_HEAL',
    // Last Stand: a chance, once a fight, that an enemy's blow which would defeat the hero leaves
    // them at 1 health instead (Unbreakable).
    LAST_STAND: 'LAST_STAND',
    // Twin Strike: a chance a hero's attack strikes again at once, its ammo spent once (Twin Shot,
    // Double Cast).
    TWIN_STRIKE: 'TWIN_STRIKE',
    // Crit After Dodge: a chance an enemy's attack missing the hero makes their next landed hit a
    // sure crit (Shadowstep).
    DODGE_CRIT: 'DODGE_CRIT',
    FAIL_CHANCE: 'FAIL_CHANCE', // Chance for failure/debuff
    // Regen: how fast a hero heals out of a fight, as a percentage on 1 HP every 10 s. From what the
    // hero carries, the guild, and the buildings in reach of where the hero is — hero/regen.js.
    HP_REGEN: 'HP_REGEN',
    // Eat Threshold: points added to the share of max HP below which a hero eats Food (25 % alone),
    // read where the hero is: the enemy Token they fight, else the Token they work or wait by —
    // ConsumptionSystem.
    EAT_THRESHOLD: 'EAT_THRESHOLD',

    // Blocks NEW applications of the named status (its id is the aggregator category);
    // never strips stacks already carried.
    STATUS_IMMUNITY: 'STATUS_IMMUNITY',
    STAT_BONUS: 'STAT_BONUS',

    // WORK_TIME is an amount of time, not a rate: more is slower.
    YIELD: 'YIELD',           // units of output a Token produces
    WORK_TIME: 'WORK_TIME',   // milliseconds of Work Time a Token takes
    INPUT_COST: 'INPUT_COST', // units of input a Token consumes
    // Growth: how long a depleted node takes to come back (a vein's refresh, a Stump's regrowth, a
    // Field's crop) or a Token to grow, as a percentage: negative is faster — TileModifiers.growTimeOf.
    GROW_TIME: 'GROW_TIME',
    // Abundance: more charges a node holds when it comes back full (a vein refilled, a tree regrown,
    // a Field ripe with more harvests), a whole count; a brand-new node starts at its plain count —
    // TileModifiers.withAbundance, read by Respawn.fullChargesOf and Fields.harvestsAtRipening.
    CROP_LOAD: 'CROP_LOAD',
    // How far a camp hands out work, as a percentage on its authored reach — Camps.reachOf.
    CAMP_REACH: 'CAMP_REACH',
    // How long a wounded hero takes to recover, as a percentage: negative is faster. Guild-wide
    // only (a Guild Hall star) — WoundedSystem.
    WOUND_TIME: 'WOUND_TIME',
    // More of one loadout category (the category) every hero may carry, as a flat count. Guild-wide
    // only (a Guild Hall star) — loadoutCaps.js.
    LOADOUT_SLOTS: 'LOADOUT_SLOTS',
    // How long Passive Production's one lap takes, as a percentage: negative is shorter. Guild-wide
    // only (a Guild Hall star) — PassiveProduction.lapMs.
    PASSIVE_LAP: 'PASSIVE_LAP',
    // XP for Everyone: XP every hero gets in every skill, once, as a rank is bought; a hero who joins
    // later arrives with the held ranks' whole gift. A Guild Hall star's only, read off its ranks,
    // never an aggregator — hallModifiers.xpForEveryoneOf.
    XP_FOR_EVERYONE: 'XP_FOR_EVERYONE',
    // Long-lasting Brews: how many cycles or fights a fresh dose lasts (a drink's and a work
    // potion's work cycles, a fight elixir's fights), resolved from the dose's own length and
    // narrowed to the kind of dose. Guild-wide only — ConsumptionSystem.doseLength.
    LONG_LASTING_BREWS: 'LONG_LASTING_BREWS',
    // Strong Drink: a percentage on every modifier a dose's effects give, narrowed to the kind of
    // dose. Guild-wide only — ConsumptionSystem.doseStrength, LiveEffects (an instance's `boost`).
    STRONG_DRINK: 'STRONG_DRINK',
    // Coin Find: a percentage on the coins an enemy defeated in reach drops, and on the coins a
    // Hideout in reach steals. A building's only: no Guild Hall star touches coins — CoinDrops.
    COIN_FIND: 'COIN_FIND',
    // Salvage (the Construction 75 perk): the percent of what a Token cost that comes back, as loot
    // where it stood, when a hero holding it demolishes it. Read off the demolisher (their gear,
    // perks and lingering effects) and the guild's stars, never a Token — BuildPrices.salvageOf.
    SALVAGE: 'SALVAGE',
    // Build Discount (the Master Builder perk, Construction 99): percent off a Foundation's Shop price
    // and off the materials of a build on a Foundation, while a hero holding it is in the guild. The
    // guild's best holder counts, never the sum — BuildPrices.buildDiscount.
    BUILD_DISCOUNT: 'BUILD_DISCOUNT',
    // Second Recipe (the Many Hands perk, Crafting 99): on or off. A making station worked by a hero
    // holding it runs a second chosen recipe beside the first, each with its own cycle and
    // materials. Read off the station's worker (their gear, perks, lingering effects, a Summoned
    // worker's trait) and the guild's stars, never a Token; narrowed to the station's skill —
    // SecondRecipe.runsSecond.
    SECOND_RECIPE: 'SECOND_RECIPE',

    // Faith's blessings, the effects no building gives (owner, 2026-11-25), carried by a shrine.
    // Echo: a chance a finished work cycle repeats at once, for free (its outputs and XP again, no
    // inputs, charges, load or tool wear); narrowed to the Token's skill — BoardRunner.completeCycle.
    ECHO: 'ECHO',
    // Fortune: each finished work cycle at a Token it reaches counts this many percent toward a sure
    // rare find; the cycle that fills the count gives the Token's rarest drop for certain (25: every
    // fourth cycle). The count is the Token's own, saved; narrowed to the Token's skill — Fortune.js.
    FORTUNE: 'FORTUNE',
    // Valiant: a chance a hero brought to 0 HP in a fight it reaches flees instead of being Defeated:
    // no defeat costs (their food and drink and their gear are kept), still carried home wounded.
    // Read at the enemy they fight, with the hero's own scope — CycleSavings.fleesDefeat.
    VALIANT: 'VALIANT',
    // Wisdom: when a hero earns XP at a Token it reaches (a work cycle, a kill), every other hero
    // working or fighting a Token the same rule reaches gets this many percent of it, in the same
    // skill; a share is never shared again. Read off the Tokens' own rules (a shrine's reach), not the
    // guild's or a hero's; narrowed to the skill the XP was earned in — Wisdom.js.
    WISDOM: 'WISDOM',

    // The scroll and drink specials, each `pending` in the palette until its reader is built.
    // Overreach: levels a hero works above their own, a flat count narrowed to the work's skill.
    OVERREACH: 'OVERREACH',
    // Transmute: a chance a work cycle's linked loot lands as its next tier (an item's `nextTier`).
    TRANSMUTE: 'TRANSMUTE',
    // Refine: on or off; a work cycle's linked loot lands as what its recipe makes (an item's `refinedBy`).
    REFINE: 'REFINE',
    // Golden Touch: a work cycle's loot lands as coins, these percentage points over its Coin worth.
    GOLDEN_TOUCH: 'GOLDEN_TOUCH',
    // Treasure Find: a chance a finished work cycle also drops its skill's Treasure Chest.
    TREASURE_FIND: 'TREASURE_FIND',
    // Swift Feet: percentage points on a hero's walking speed (200 walks three times as fast).
    WALK_SPEED: 'WALK_SPEED',
    // Berserk: on or off; the hero's hits deal, and the hits on them take, twice the damage.
    BERSERK: 'BERSERK',
    // Elemental Edge: on or off for one damage type (the category); the hero's hits deal that type.
    ELEMENTAL_EDGE: 'ELEMENTAL_EDGE',
    // Vampiric: percent of the HP a landed hit takes off that the hero heals.
    VAMPIRIC: 'VAMPIRIC',
    // Pickpocket: a chance a landed hit takes one item off the enemy's loot lines.
    PICKPOCKET: 'PICKPOCKET',
    // Bounty Hunter: coins the guild gets on each defeat, beside the enemy's own.
    BOUNTY: 'BOUNTY',

    /**
     * A chance to yield an extra, **different** item on top of a Token's normal output.
     *
     * ⚠️ Carries an item payload `{ type, itemId, chance, quantity }`, not a number, so it
     * does NOT go through the three-bucket aggregator; see `TileModifiers.collectItemGrants`.
     */
    BONUS_DROP: 'BONUS_DROP',

    /**
     * Consumes item(s) from the Bank and produces item(s) onto the board.
     *
     * ⚠️ Only meaningful inside a triggered block; without a trigger it is just a recipe.
     * Payload: `{ type, consumes: [{itemId, quantity}], produces: [{itemId, quantity}], chance }`.
     */
    CONVERT: 'CONVERT'
};

/** How many times over a Giant Harvest's drops come in (`OutputRules.rollGiantHarvest`). */
export const GIANT_HARVEST_TIMES = 10;

/** The work whose cycles roll Giant Harvest; any other work, and a kill, never does. */
export const GIANT_HARVEST_SKILLS = Object.freeze(['farming']);

export const TARGET_CATEGORIES = {
    ALL: 'ALL',
    COMBAT: 'combat'
};

/**
 * The side of a fight a building's fight rule changes (its payload's `side`): the heroes fighting an
 * enemy standing in its reach, or the enemies standing there. The same words as the fight moments'
 * sides (`combat/FightHooks.SIDE`).
 */
export const FIGHT_SIDE = Object.freeze({ HERO: 'hero', ENEMY: 'enemy' });
