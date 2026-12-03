// The authorable modifier palette
//
// ⚠️ THE CMS IMPORTS THIS FILE ACROSS THE PROJECT BOUNDARY. `cms/src/utils/constants.js`
// re-exports ten names from here by relative path. The CMS is a separate app that `npm run
// build` does not compile, so some exports (`MODIFIER_BUCKETS`, `isAuthorableModifier`) have no
// reader in the running game and must not be deleted as dead code. `src/tests/CMSBoundary.test.js`
// scans the CMS for these imports and fails if a named export goes missing.

import { EFFECT_TYPES, TARGET_CATEGORIES, GIANT_HARVEST_SKILLS, FIGHT_SIDE } from '../../systems/effects/constants.js';
import { COMBAT_SKILL_IDS } from './skillRegistry.js';
import { DOSE_KIND_IDS } from './carriedKinds.js';
import { effectTag } from './effectWords.js';
import { CRIT_CHANCE_CAP } from '../FormulaRegistry.js';
import { MAX_BUILD_DISCOUNT } from '../buildPrices.js';
import { REFINE_CHOICE, GOLDEN_TOUCH_CHOICE, BERSERK_CHOICE } from '../specialsChoices.js';

/** The work Quiet is read for: a Hideout's thefts. */
const CRIME_SKILLS = Object.freeze(['crime']);

/** A combat row's `fightSides`: read off the hero and off the enemy, or off the hero alone. */
const BOTH_SIDES = Object.freeze([FIGHT_SIDE.HERO, FIGHT_SIDE.ENEMY]);
const HERO_SIDE = Object.freeze([FIGHT_SIDE.HERO]);

/** Why a row touching coins is `neverOnGuild`, in the words the refusals use. */
const NO_STAR_COINS = 'no Guild Hall star touches coins';

/**
 * Which effect axes content may be authored against, and in what shape.
 *
 * ## Why this is declared in the game
 * `EFFECT_TYPES` is a bag of every axis the engine has ever had, including
 * several with **no consumer anywhere**. Offering that list in the CMS would
 * let an author build a Token whose effect silently does nothing.
 *
 * An axis appears here only once something reads it. Adding a consumer and
 * adding a row here should be the same commit.
 *
 * ## Two shapes
 * * `deterministic` — `{ type, bucket, value }`, always applies, resolved
 *   through the three-bucket formula.
 * * `proc` — resolved through the same formula to produce a **percentage**,
 *   then rolled once per cycle. `constants.js` always described these as
 *   chances ("chance for double loot", "chance for failure"); giving them their
 *   own shape stops an author building a modifier that is ambiguous about which
 *   maths path resolves it.
 */

/** Modifier shapes. */
export const MODIFIER_SHAPES = {
    DETERMINISTIC: 'deterministic',
    PROC: 'proc',
    /**
     * Carries an **item payload** rather than a number:
     * `{ type, itemId, chance, quantity }`.
     *
     * These cannot go through the three-bucket aggregator — resolving an item
     * id as a scalar is meaningless — so they are collected and rolled by their
     * consumer instead (`TileModifiers.collectItemGrants`). Item-granting goes
     * through Modifiers rather than its own block section, which is why it is a
     * shape here instead of a separate concept.
     */
    ITEM: 'item',
    /**
     * Two item lists rather than one: `{ consumes: [...], produces: [...] }`.
     *
     * Only meaningful inside a triggered block — see `EFFECT_TYPES.CONVERT`.
     * Entries carrying `triggeredOnly` are hidden from the palette until the
     * block has a trigger, so the CMS cannot offer an action the runtime would
     * never fire.
     */
    CONVERT: 'convert'
};

/** The buckets a deterministic modifier may push into. */
export const MODIFIER_BUCKETS = ['flat', 'multiplier', 'percentage'];

/**
 * ## ⚠️ `when` — the legality flag
 *
 * An effect on the wrong side of the line is authored, saved, loaded and read by
 * nobody: **Yield** on a triggered block is skipped by `TileModifiers` (it has a
 * trigger) and ignored by `TriggerSystem` (it is not an item grant). So every
 * entry declares which side of that line it lives on:
 *
 * * `never`    — only meaningful while the effect applies continuously.
 * * `optional` — works ambiently *and* on an event.
 * * `required` — meaningless without a firing moment.
 *
 * The statement grammar reads this (`statements.js`), so an impossible
 * combination is not something the editor can be talked into.
 *
 * ## `scales` — what a reference's scale multiplies
 *
 * A bearer points at a named effect and may carry a **scale**: an integer 1–5
 * that says "the same effect, stronger". What "stronger" means is not the same
 * for every effect, so each row declares the payload field its scale touches
 * rather than the scaling code carrying a switch over effect types:
 *
 * * `'value'`    — the magnitude. Every number and every chance.
 * * `'quantity'` — how many items are granted.
 * * `'amounts'`  — a conversion's two lists, **both sides**. Scaling only the
 *   output would turn a scale into free money; scaling both keeps the exchange
 *   rate the author wrote and simply runs it harder.
 *
 * Omit it and the effect does not scale. That is the right answer more often
 * than it looks — see the note on `Acts as` in `statements.js`.
 *
 * ⚠️ A proc's scaled value is clamped by `clampModifierValue` like any other,
 * so a 40% chance at scale 3 is 100%, not 120%.
 *
 * ## `categories` — what a row's optional narrowing field picks from
 *
 * `ModifierAggregator` has always matched on `mod.target.category`, and two
 * different readers pass two different vocabularies into it:
 *
 * * `'skill'`  — `BoardRunner` passes the Token's `config.skill` on **every**
 *   `resolveAxis` call, so a rule can read *"+10% yield to Mining only"*.
 * * `'status'` — `LiveEffects` passes a status effect's id (a library entry
 *   carrying a `status` block), which is how `STATUS_IMMUNITY` names the one
 *   status it blocks.
 * * `'item'`   — `OutputRules.doubleItemDrop` passes the id of each item a
 *   cycle or kill dropped, which is how `DOUBLE_DROP` names its item.
 * * `'damageType'` — `CombatFormulas` passes a hit's damage type, which is how
 *   Type Damage % and Type Resistance % name a type; a row on a group counts on
 *   nothing.
 *
 * Declaring the vocabulary per row is what lets the CMS show a skill
 * picker on Yield and a status picker on Immunity without knowing either list.
 *
 * * `'combatStyle'` — `CombatFormulas` passes the style the hero fights in (the weapon's; Melee
 *   barehanded) when it reads Damage, Swing Time, Accuracy and the combat tricks (Heal on Defeat,
 *   Last Stand, Twin Strike, Crit After Dodge), which is how a Hall star or a perk names the
 *   fighters it helps.
 *
 * A row without `categories` offers no narrowing at all, which is right for the
 * other combat axes — their readers call `query('DODGE')` with no category, so
 * anything but ALL would be registered and never matched.
 *
 * * `'equipCategory'` — `loadoutCaps.js` passes a loadout category's id
 *   (`equipmentCategories.js`), which is how `LOADOUT_SLOTS` names the kind of
 *   item it makes room for.
 * * `'skillOrCarried'` — `CycleSavings` passes a cycle's skill, or a carried item's id together
 *   with its kind (`carriedKinds.js`: ammo, Food…), which is how `PRESERVATION` names the work whose
 *   materials it keeps, or the things a hero carries it keeps.
 * * `'doseKind'` — `ConsumptionSystem` passes the kind of dose being drunk (`carriedKinds.DOSE_KINDS`:
 *   drink, potion, elixir), which is how Long-lasting Brews and Strong Drink name what they help.
 *
 * A `'skill'` row may add `skillsOnly` (skill ids): its reader rolls it only for those skills' work
 * (Giant Harvest, Farming), so the CMS's picker lists those alone.
 *
 * ## `retired` — still read as a sentence, never offered
 *
 * A row the game no longer reads (Camp Reach) stays here so content carrying one
 * still renders and the audits can name it; `paletteForKeyword` leaves it out of
 * the editor's choices.
 *
 * ## ⚠️ `pending` — a row whose reader is not built yet
 *
 * The row is declared so its line, tag and definition exist, but nothing in the game reads it, so a
 * rule carrying it would be authored, shipped and do nothing. `paletteForKeyword` never offers it, a
 * change pack bringing one is refused and blocks the pack gate, and the boot audit names one in the
 * shipped data as an error (`core/specialsRule.js`). The commit that builds its reader deletes the
 * flag.
 *
 * ## `reads` — what the axis does, in a verb phrase
 *
 * Rule lines lead with the effect's name and number (`effectWords.js`: "Speed +5%"); `reads` says
 * what it does in words ("work 5% faster"), which a Hall star's numberless sentence uses ("Every
 * Forestry Token works faster", `hallStarText.starSentence`).
 *
 * ## `explains` — what the effect means, for a player
 *
 * The one plain description of each effect, shown on hover wherever its name appears: a Token's
 * badge, a building's Boosts list, a rule line, an item's tooltip, the Encyclopedia
 * (`effectExplain.js` reads it for every screen). `hint` is the author's note in the CMS; this is
 * the player's.
 *
 * ## `harmful` — more of it is worse
 *
 * A chance that works against its bearer (Failure): its screens draw it red when it rises.
 *
 * ## `fromGuild` — a hero reads it from the guild too
 *
 * A `heroOnly` axis a hero also reads off the guild-wide aggregator (a Hall star),
 * summed in the same bucket as what they carry (`CombatFormulas`). Enemies never read the guild's.
 * Any other `heroOnly` axis on a star or a guild rule reaches nobody.
 *
 * ## `carriedPercentage` — a hero's gear and perks lend it as a percentage
 *
 * The loadout registers its combat numbers on the hero's aggregator flat (`HeroEffects`), as the
 * combat axes are read. A row marked so is read as a percentage (Attack Speed's
 * `getPercentageBucket`), so the loadout registers its percentage rules too, in the bucket the
 * reader sums them in, beside a lingering effect's and a star's.
 *
 * ## `neverOnGuild` — a star or a guild rule cannot carry it
 *
 * Sunder lands on the fighter struck, and no star touches coins (Coin Find): a star carrying either
 * is refused by the CMS's pack check and named by the boot audit, and the guild never registers it
 * (`hallModifiers.hallRulesOf`). `guildWhy` says why, in the words those refusals use.
 *
 * ## `heroOnly` — the axis reaches a person, never a tile
 *
 * Read off a **hero's** aggregator or a fight's, so an item (to its carrier), an enemy
 * (to its opponent) or a building (to the fights in its reach, through its `side`,
 * `board/FightReach.js`) can write it. A building's rule with no side reaches nobody,
 * and `core/fightReachRule.js` says so. `STATUS_IMMUNITY` has the same property and
 * is not combat, so the property is declared rather than inferred from a label.
 *
 * ## `lentInReach` — a building in reach lends it to the heroes there
 *
 * A `heroOrGuild` row a building may carry too: read at the hero's place (the Token they work, else
 * the one their order is pinned to, `BoardState.placeTokenOf`; for the eat point in a fight, the
 * enemy fought) beside what the hero holds and the guild gives. Regen counts the buildings in reach
 * of the place; Eat Threshold every rule reaching it. The editors offer it on a Token and the boot
 * audit does not name it there.
 *
 * ## `fightSides` — which side of a fight reads it
 *
 * Every `heroOnly` row: the sides whose numbers a fight reads it from, `hero` (the hero's aggregator)
 * and `enemy` (the fight's). A building's fight rule names one in its payload's `side`
 * (`core/fightReachRule.js`), and only a side the row lists is lent: a hero's Food Healing or Heal on
 * Defeat has no enemy reader.
 *
 * ## `statusStrength` — a status carrying it adds its landings up
 *
 * A status whose rules provide such a row (Thorns) has a strength (`effectLibrary.statusHasStrength`):
 * each landing that counts adds its tier, and its rules count once per point of strength instead of
 * once per stack, so Thorns 2 from armour and Thorns 3 from an elixir make Thorns 5. Its stacks still
 * count landings and stop at the status's cap, as any status's (`LiveEffects`).
 *
 * @type {Array<{type: string, label: string, explains: string, shape: string, group: string, hint: string, inverted?: boolean, when: string, scales?: string, fightSides?: string[]}>}
 */
export const MODIFIER_PALETTE = [
    // --- Production ---------------------------------------------------------
    {
        type: EFFECT_TYPES.YIELD,
        label: 'Yield',
        explains: 'More loot from each cycle',
        when: 'never',
        scales: 'value',
        categories: 'skill',
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Production',
        hint: 'Units of output produced per cycle.'
    },
    {
        type: EFFECT_TYPES.WORK_TIME,
        reads: { up: (n) => `work ${n} slower`, down: (n) => `work ${n} faster` },
        label: 'Speed',
        explains: 'Shorter cycle time',
        when: 'never',
        scales: 'value',
        categories: 'skill',
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Production',
        inverted: true,
        hint: 'How long a cycle takes, shown as Speed. A negative value is faster.'
    },
    {
        type: EFFECT_TYPES.INPUT_COST,
        reads: { up: (n) => `use ${n} more of every input`, down: (n) => `use ${n} less of every input` },
        label: 'Efficiency',
        explains: 'Recipes consume fewer items',
        when: 'never',
        scales: 'value',
        categories: 'skill',
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Production',
        inverted: true,
        hint: 'Units of every input consumed. A negative value is cheaper. Applies to all of them — it cannot yet name one item.'
    },
    {
        /**
         * Read by `TileModifiers.growTimeOf` for a depleted node's refresh timer (a vein's rest, a
         * Stump's regrowth, a Field's crop growing) and a growing Token's time (a Sapling becoming a
         * Tree), from its neighbours and the guild-wide rules, never from a hero (nobody works a
         * Token while it grows or rests). The skill it narrows to is the growing Token's own work
         * skill, or else the skill of what it grows into.
         */
        type: EFFECT_TYPES.GROW_TIME,
        reads: { up: (n) => `recharge ${n} later`, down: (n) => `recharge ${n} sooner` },
        label: 'Growth',
        explains: 'Depleted nodes recharge sooner',
        when: 'never',
        scales: 'value',
        buckets: ['percentage'],
        categories: 'skill',
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Production',
        inverted: true,
        hint: 'How long a depleted node takes to come back full: a vein\'s refresh, a Stump\'s regrowth, a Field\'s crop growing (and a Sapling growing into a Tree). A negative value is faster. Speed-ups stack, but together cut at most 80% of the time.'
    },
    {
        /**
         * Read by `TileModifiers.withAbundance` as a node comes back full: a refill
         * (`Respawn.refill`), a regrowth into a node that comes back (`TimedChanges`' growth), a
         * Field's crop ripening (`Fields.harvestsAtRipening`), and the card's "of N". A brand-new
         * node starts at its plain count. From its neighbours and the guild-wide rules (a Composter
         * in reach), narrowed to the node's own work skill. Its type id is kept from when only Fields
         * read it.
         */
        type: EFFECT_TYPES.CROP_LOAD,
        reads: {
            up: (n, size) => `recharge with ${n} more ${size === '1' ? 'charge' : 'charges'}`,
            down: (n, size) => `recharge with ${n} fewer ${size === '1' ? 'charge' : 'charges'}`
        },
        label: 'Abundance',
        explains: 'Nodes recharge with more charges',
        when: 'never',
        scales: 'value',
        buckets: ['flat', 'percentage'],
        categories: 'skill',
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Production',
        hint: 'More charges a node holds each time it comes back full: a vein refilled, a tree regrown from its Stump, a Field ripe with more harvests (a Composter). A whole count, never fewer than one; a percentage is of its charges. A node placed new starts at its plain count.'
    },
    {
        /**
         * Retired: every camp works the one standard reach and nothing widens
         * it, so no code reads this axis. Kept so a Guild Hall star still carrying it reads as a
         * sentence and the audits can name it (`hallStarRule.js`); `hallRulesOf` leaves it out.
         */
        type: EFFECT_TYPES.CAMP_REACH,
        retired: true,
        reads: { up: (n) => `hand out work ${n} further away`, down: (n) => `hand out work ${n} less far away` },
        label: 'Camp Reach',
        explains: 'Does nothing any more',
        when: 'never',
        scales: 'value',
        buckets: ['percentage'],
        categories: 'skill',
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Production',
        hint: 'Retired: every camp works the one standard reach, so this does nothing.'
    },

    // --- The guild (Guild Hall stars) -----------------------------------------
    //
    // ⚠️ `guildOnly`: read off the guild-wide aggregator only, which a Guild Hall star (or a
    // Region's rule) writes. On a Token or an item such a rule reaches nobody: the editors do not
    // offer these rows (`paletteForKeyword`) and the boot audit names one found there.
    {
        /** Read by `WoundedSystem` every tick: the recovery time, floored like any speed-up; a change reaches wounds already running. */
        type: EFFECT_TYPES.WOUND_TIME,
        reads: { up: (n) => `recover from a wound ${n} slower`, down: (n) => `recover from a wound ${n} faster` },
        label: 'Recovery',
        explains: 'Defeated heroes recover sooner (at most 80% sooner in total)',
        when: 'never',
        scales: 'value',
        buckets: ['percentage'],
        guildOnly: true,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Guild',
        inverted: true,
        hint: 'How long a defeated hero takes to recover. A negative value is faster. Speed-ups stack, but together cut at most 80% of the time.'
    },
    {
        /**
         * Read by `loadoutCaps.js`: how many items of one loadout category (the rule's category: a
         * Trinket, Food, Drink…) every hero may carry, on top of the category's own cap.
         */
        type: EFFECT_TYPES.LOADOUT_SLOTS,
        label: 'Loadout Slots',
        explains: 'Heroes carry more of one kind of item',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        categories: 'equipCategory',
        guildOnly: true,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Guild',
        hint: 'How many more items of one kind (a Trinket, a Food) every hero may carry. Pick the kind.'
    },
    {
        /**
         * Read by `PassiveProduction.lapMs` every lap: how long Passive Production's one lap takes,
         * floored like any speed-up (`workTime.passiveLapMs`). One lap for every Token that pays.
         */
        type: EFFECT_TYPES.PASSIVE_LAP,
        reads: { up: (n) => `${n} longer`, down: (n) => `${n} shorter` },
        label: 'Hall Speed',
        explains: 'A shorter Guild Hall cycle, so its loot arrives more often',
        when: 'never',
        scales: 'value',
        buckets: ['percentage'],
        guildOnly: true,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Guild',
        inverted: true,
        hint: 'How long the Guild Hall\'s cycle takes, shown as Hall Speed: its loot (Passive Production) arrives once a cycle. A negative value is faster. Speed-ups stack, but together cut at most 80% of the time.'
    },
    {
        /**
         * Read off the held ranks (`hallModifiers.xpForEveryoneOf`), never an aggregator: a rank bought
         * gives every hero on the roster the difference, once (`GuildUpgradeManager.purchaseRanks`), and
         * a hero who joins later arrives with the whole (`HeroLifecycle`). ⚠️ As every star rank, a
         * rank lists the star's whole gift so far, so a rank listing no more than the one before gives
         * nothing (the boot audit names it).
         */
        type: EFFECT_TYPES.XP_FOR_EVERYONE,
        label: 'XP for Everyone',
        explains: 'XP given once to every hero in every skill',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        guildOnly: true,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Guild',
        hint: 'XP every hero gets in every skill, once, when the rank is bought; a hero who joins later arrives with it. A rank lists the star\'s whole gift so far: rank 3 of 100 a rank lists 300.'
    },
    {
        /**
         * Read by `ConsumptionSystem.rollDoseLength` as a hero starts a fresh dose: how many work
         * cycles a drink or a work potion lasts, how many fights a fight elixir does, resolved from the
         * dose's own length (`consumableRule.DOSE_LENGTH`) and made whole by chance (3.6 is 4 three
         * times in five), never below one. A dose under way keeps the count it started with.
         */
        type: EFFECT_TYPES.LONG_LASTING_BREWS,
        reads: { up: (n) => `last ${n} longer`, down: (n) => `last ${n} shorter` },
        label: 'Long-lasting Brews',
        explains: 'Drinks, potions and elixirs last longer',
        when: 'never',
        scales: 'value',
        buckets: ['percentage', 'flat'],
        categories: 'doseKind',
        guildOnly: true,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Guild',
        hint: 'How long one drink, potion or fight elixir lasts: a percentage on its work cycles or fights (a drink\'s 10 at +10% is 11; halves round up), or a flat number more. Pick a kind to lengthen only drinks, potions or fight elixirs.'
    },
    {
        /**
         * Read by `ConsumptionSystem.doseStrength` each time a dose's rules fire: every number the
         * effects it applies provide (`effectLibrary.strengthenStatement`), as a percentage on each.
         * Its grants, heals and damage are left as they are.
         */
        type: EFFECT_TYPES.STRONG_DRINK,
        reads: { up: (n) => `${n} stronger`, down: (n) => `${n} weaker` },
        label: 'Strong Drink',
        explains: 'Drinks, potions and fight elixirs give more',
        when: 'never',
        scales: 'value',
        buckets: ['percentage'],
        categories: 'doseKind',
        guildOnly: true,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Guild',
        hint: 'How strong the effects of drinks, potions and fight elixirs are: a percentage on every number they give (+10% turns +10% Yield into +11%). Pick a kind to strengthen only drinks, potions or fight elixirs.'
    },

    // --- Support ------------------------------------------------------------
    {
        type: EFFECT_TYPES.XP_BONUS,
        reads: { up: (n) => `award ${n} more XP`, down: (n) => `award ${n} less XP` },
        label: 'XP',
        explains: 'More XP from a skill\'s tasks',
        when: 'never',
        scales: 'value',
        categories: 'skill',
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Support',
        hint: 'XP awarded per cycle to the working hero, or per kill in a combat style.'
    },
    {
        type: EFFECT_TYPES.LOOT_MULT,
        reads: {
            up: (n) => `have a ${n} chance of double loot`,
            down: (n) => `have ${n} less chance of double loot`
        },
        label: 'Double Loot',
        explains: 'A chance a cycle gives all its loot twice',
        when: 'never',
        scales: 'value',
        categories: 'skill',
        shape: MODIFIER_SHAPES.PROC,
        group: 'Support',
        hint: 'Percent chance the whole cycle yields double.'
    },
    {
        /**
         * Read by `CoinDrops.killCoins` as a kill drops its coins: the enemy's Coin drop raised by
         * every rule reaching the enemy's Token, rounded to whole coins. `CoinDrops.stolenCoins` reads
         * it the same way at a Hideout, for the coins a theft takes.
         */
        type: EFFECT_TYPES.COIN_FIND,
        reads: { up: (n) => `drop ${n} more coins`, down: (n) => `drop ${n} fewer coins` },
        label: 'Coin Find',
        explains: 'More coins from defeats and heists in reach',
        when: 'never',
        scales: 'value',
        buckets: ['percentage'],
        neverOnGuild: true,
        guildWhy: NO_STAR_COINS,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Support',
        hint: 'A percentage on the coins an enemy defeated in reach drops, and on the coins a Hideout in reach steals. For a building; a Guild Hall star cannot carry it.'
    },
    {
        type: EFFECT_TYPES.FAIL_CHANCE,
        reads: {
            up: (n) => `have a ${n} chance to fail`,
            down: (n) => `have ${n} less chance to fail`
        },
        label: 'Failure',
        explains: 'A chance a cycle gives nothing',
        // A chance against the bearer: more of it is worse, so the screens draw it red.
        harmful: true,
        when: 'never',
        scales: 'value',
        categories: 'skill',
        shape: MODIFIER_SHAPES.PROC,
        group: 'Support',
        hint: 'Percent chance the cycle produces nothing. Inputs and charges are still spent.'
    },
    {
        /**
         * A family ability such as the Cleaver's: a chance that one named item, when a cycle or a
         * kill drops it, comes out doubled. The item is the narrowing (`categories: 'item'`):
         * `OutputRules.doubleItemDrop` resolves the axis once per item that landed, with the item
         * id as the category, so a rule naming Raw Beef never touches the Bones beside it.
         */
        type: EFFECT_TYPES.DOUBLE_DROP,
        label: 'Double Item',
        explains: 'A chance one named item comes twice',
        when: 'never',
        scales: 'value',
        // A chance is a plain number of percent; resolved from a base of 0, so any other bucket is 0.
        buckets: ['flat'],
        categories: 'item',
        shape: MODIFIER_SHAPES.PROC,
        group: 'Support',
        hint: 'Percent chance that one item, when a cycle or a kill drops it, comes out doubled. Pick the item; "any item" rolls for every item that drops, each on its own.'
    },
    {
        /**
         * Read by `CycleSavings.rollRefresh` once per work cycle that would spend the Token's own
         * charges (a ripe Field, a harvest), failed or not, before it spends: on a hit it spends
         * none. Sure at 100 (no draw), one draw below, none with no rule; sources add up. A kill
         * never reads it, nor a rule's own charge cost. A building's, a shrine's blessing (Nature's
         * Blessing), a Hall star's and a hero's perk (Motherlode): the retired Can't Run Out is read
         * as this (`effectMigration`). Aimed at Tokens by the rule's `to`; the skill narrows further.
         */
        type: EFFECT_TYPES.REFRESH,
        reads: {
            up: (n) => `have a ${n} chance a cycle uses no charge`,
            down: (n) => `have ${n} less chance a cycle uses no charge`
        },
        label: 'Refresh',
        explains: 'A chance a cycle uses no charge; at 100% the node never depletes',
        when: 'never',
        scales: 'value',
        // A chance is a plain number of percent; resolved from a base of 0, so any other bucket is 0.
        buckets: ['flat'],
        categories: 'skill',
        shape: MODIFIER_SHAPES.PROC,
        group: 'Support',
        hint: 'A chance a cycle uses none of the Token\'s charges (a ripe Field, none of its harvests), failed cycles too, so at 100% the Tokens it reaches never run out. In percent; two sources add up. A building, a shrine\'s blessing, a Hall star or a perk (Motherlode: narrow it to Mining). Aim it at Tokens; the skill narrows it further.'
    },
    {
        /**
         * Read by `CycleSavings`: once per completed cycle that would pay inputs, before it pays
         * (`BoardRunner.completeCycle`; a failed cycle pays and never rolls), with the Token's skill;
         * and each time a hero would use up ammo, Food, a drink's or potion's new dose, a fight
         * elixir's or bait, with the item and its kind (`carriedKinds.js`), at the Token they work or
         * the enemy they fight. The sentence is its own (`statementText`), since the narrowing
         * changes what it covers.
         */
        type: EFFECT_TYPES.PRESERVATION,
        reads: {
            up: (n) => `have a ${n} chance nothing is used up: a cycle's materials, ammo, Food, drinks, potions or bait`,
            down: (n) => `have ${n} less chance nothing is used up: a cycle's materials, ammo, Food, drinks, potions or bait`
        },
        label: 'Preservation',
        explains: 'A chance nothing is consumed',
        when: 'never',
        scales: 'value',
        // A chance is a plain number of percent; resolved from a base of 0, so any other bucket is 0.
        buckets: ['flat'],
        categories: 'skillOrCarried',
        shape: MODIFIER_SHAPES.PROC,
        group: 'Support',
        hint: 'A chance a cycle uses none of its materials; it also keeps ammo, Food, drinks, potions and bait from being used up, and an item its own rule spends as it fires. In percent. Pick a skill to keep only that work\'s materials, or a kind of carried thing (Ammo, Food…) or one item to keep only those.'
    },
    {
        /**
         * Read by `RareTables.luckyChance` once per cycle or kill that rolls a rare table, with the
         * table's own chance as the base: a percentage moves it in proportion (+10 % turns 1 % into
         * 1.1 %), a flat adds points (+1 turns 1 % into 2 %). A Token with no table never reads it.
         * Aimed at Tokens by the rule's `to`.
         *
         * ⚠️ Deterministic, not `proc`, though it ends in a roll: a proc is a chance resolved from 0,
         * so the CMS stores its percentage as typed and starts it flat. Lucky's percentage is a share
         * of the table's chance (typed 10, stored 0.1), and the CMS starts it there. Its `n` is a
         * multiplier (`×1.2`), never `+20%`, which reads as points; a flat reads in points, in its
         * own sentence (`statementText`).
         */
        type: EFFECT_TYPES.LUCKY,
        reads: {
            up: (n) => `have rare find chance ${n}`,
            down: (n) => `have rare find chance ${n}`
        },
        label: 'Lucky',
        explains: 'Increases the chance of Rare Loot',
        when: 'never',
        scales: 'value',
        buckets: ['percentage', 'flat'],
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Support',
        hint: 'A higher chance on the Token\'s rare drop table. A percentage raises it in proportion (+10% turns 1% into 1.1%); a flat amount adds points (+1 turns 1% into 2%). Aim it at Tokens; one without a table ignores it.'
    },
    {
        /**
         * Read by `OutputRules.rollGiantHarvest` once per completed work cycle, after Double Loot: on
         * a hit every drop of the cycle (each line and the rare table's find) comes in at ten times,
         * and Double Loot's doubling as well. Only Farming work rolls it (`skillsOnly`), so the CMS's
         * skill picker lists that alone; a failed cycle and a kill never roll.
         */
        type: EFFECT_TYPES.GIANT_HARVEST,
        reads: {
            up: (n) => `have a ${n} chance a Farming cycle's drops come in at ten times`,
            down: (n) => `have ${n} less chance a Farming cycle's drops come in at ten times`
        },
        label: 'Giant Harvest',
        explains: 'A chance a Farming cycle gives ten times its loot',
        when: 'never',
        scales: 'value',
        // A chance is a plain number of percent; resolved from a base of 0, so any other bucket is 0.
        buckets: ['flat'],
        categories: 'skill',
        skillsOnly: GIANT_HARVEST_SKILLS,
        shape: MODIFIER_SHAPES.PROC,
        group: 'Support',
        hint: 'A chance a Farming cycle\'s drops come in at ten times: every drop, the rare table\'s find too, and with Double Loot both apply. In percent. Only Farming work rolls it; no other work, and never a kill.'
    },
    {
        /**
         * Read by `Hideouts.caughtChanceAt` once per theft, before the thief's caught roll: its points
         * come off the chance the Hideout's curve gives (`crime.caughtChance`), which still never goes
         * under the curve's floor. Only Crime work reads it (`skillsOnly`). Usually on a Hideout's
         * Quiet variant (reach Self); a Token in reach or what the thief carries may give it too.
         */
        type: EFFECT_TYPES.QUIET,
        reads: {
            up: (n) => `have ${n} less chance a thief is caught`,
            down: (n) => `have ${n} more chance a thief is caught`
        },
        label: 'Quiet',
        explains: 'Decreases the chance of being caught',
        when: 'never',
        scales: 'value',
        // Points of a chance, resolved from a base of 0, so any other bucket is 0.
        buckets: ['flat'],
        categories: 'skill',
        skillsOnly: CRIME_SKILLS,
        shape: MODIFIER_SHAPES.PROC,
        group: 'Support',
        hint: 'Percentage points off a thief\'s chance of being caught at a Hideout (20 turns 30% into 10%); the Hideout\'s floor still holds. Only Crime work reads it.'
    },
    {
        /**
         * A better rod's bonus: one fish bites more often from a water's catch pool. Its weight in
         * the pool is widened by this percentage before the pick (`Fishing.catchOf` resolves the axis
         * once per catch in the pool, with the item id as the category), so +100 % on a Dolphin
         * weighted 10 beside 50 and 40 makes it 20 of 110. Usually carried on a rod; a Token in reach
         * may give it too.
         */
        type: EFFECT_TYPES.CATCH_WEIGHT,
        label: 'Catch Weight',
        explains: 'Faster fishing for one fish',
        when: 'never',
        scales: 'value',
        buckets: ['percentage'],
        categories: 'item',
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Support',
        hint: 'How often one fish bites from a water\'s catch pool: a percentage on its weight there (+100% doubles it). Pick the fish; "any item" moves every catch alike, which changes nothing.'
    },

    // --- Blessings -------------------------------------------------------
    //
    // Faith's shrines carry these (owner, 2026-11-25: effects no building gives); `blessing` lets
    // the content audit name one on a Token that is not a shrine. A shrine may give Refresh too
    // (Nature's Blessing), which buildings also give, so it is no blessing of its own.
    {
        /**
         * Read by `BoardRunner.completeCycle` once per work cycle that did not fail, after its XP:
         * on a hit the cycle's outputs land again (rolled afresh, a water's catch the same fish, no
         * Bait or lure spent) and its XP is given again, paying no inputs and spending no charges,
         * load or tool, so no chance to end is drawn. The rules hear one cycle. A kill and a build
         * never roll.
         */
        type: EFFECT_TYPES.ECHO,
        reads: {
            up: (n) => `have a ${n} chance a finished cycle repeats at once, for free`,
            down: (n) => `have ${n} less chance a finished cycle repeats at once, for free`
        },
        label: 'Echo',
        explains: 'A chance a cycle repeats for free',
        when: 'never',
        scales: 'value',
        blessing: true,
        // A chance is a plain number of percent; resolved from a base of 0, so any other bucket is 0.
        buckets: ['flat'],
        categories: 'skill',
        shape: MODIFIER_SHAPES.PROC,
        group: 'Blessing',
        hint: 'A shrine\'s blessing: a chance a finished work cycle repeats at once, for free: its outputs again and its XP again, with no inputs, charges, Bait or tool wear, and no chance to end. In percent. Two shrines add their chances. Never a kill or a build.'
    },
    {
        /**
         * Read by `Fortune.countCycle` once per finished work cycle (not failed, no build) of a Token
         * with a rarest drop: its number is added to the Token's saved count, and the cycle that
         * fills it to 100 lands that drop for certain, unrolled (`BoardRunner.landOutputs`). Points
         * a cycle, not a chance, though resolved from 0 like one: 10 is every tenth cycle.
         */
        type: EFFECT_TYPES.FORTUNE,
        reads: {
            up: (n) => `have each finished cycle count ${n} toward a sure rare find`,
            down: (n) => `have each finished cycle count ${n} less toward a sure rare find`
        },
        label: 'Fortune',
        explains: 'The rarest loot comes on a count',
        when: 'never',
        scales: 'value',
        blessing: true,
        buckets: ['flat'],
        categories: 'skill',
        shape: MODIFIER_SHAPES.PROC,
        group: 'Blessing',
        hint: 'A shrine\'s blessing: each finished work cycle of a Token it reaches counts this many percent toward a sure rare find, and the cycle that reaches 100% gives the Token\'s rarest drop for certain (10 is every tenth cycle, 25 every fourth). The rarest drop is the lowest-chance entry of its rare table, or with no table its lowest-chance output line; a Token whose lines all drop for certain has none. Each Token keeps its own count. Two shrines add up. Never a failed cycle, a kill or a build.'
    },
    {
        /**
         * Read by `CycleSavings.fleesDefeat` once, as a hero falls to 0 HP in a fight
         * (`BoardCombat.resolveDefeat`), at the enemy Token they fight with their own scope: on a hit
         * no defeat cost is taken (the food and drink share, the gear roll), and the fight's end
         * says Fled. The hero is wounded and carried home as ever. Sure at 100 (no draw).
         */
        type: EFFECT_TYPES.VALIANT,
        reads: {
            up: (n) => `have a ${n} chance a hero brought down fighting here flees, losing nothing`,
            down: (n) => `have ${n} less chance a hero brought down fighting here flees, losing nothing`
        },
        label: 'Valiant',
        explains: 'A chance to flee instead of being Defeated',
        when: 'never',
        scales: 'value',
        blessing: true,
        // A chance is a plain number of percent; resolved from a base of 0, so any other bucket is 0.
        buckets: ['flat'],
        shape: MODIFIER_SHAPES.PROC,
        group: 'Blessing',
        hint: 'A shrine\'s blessing: a hero brought to 0 HP fighting an enemy it reaches is never Defeated. They flee and keep all their food, drink and gear, though they still go home wounded and heal; the log and banner say Fled. In percent: 100 is always. Aim it at the enemies (or camps\' enemies) in the shrine\'s reach.'
    },
    {
        /**
         * Read by `Wisdom.shareXp` each time a hero earns XP (a work cycle, a kill) at a Token it
         * reaches: every other hero working or fighting a Token the same rule reaches gets this share
         * of it, in the same skill. Off the Tokens' own rules only: on gear or a Hall star it reaches
         * nobody. The skill is the one the XP was earned in (a kill's, its combat style).
         */
        type: EFFECT_TYPES.WISDOM,
        reads: {
            up: (n) => `share ${n} of the XP earned here with every other hero working or fighting in reach`,
            down: (n) => `share ${n} less of the XP earned here with every other hero working or fighting in reach`
        },
        label: 'Wisdom',
        explains: 'Heroes in reach share XP',
        when: 'never',
        scales: 'value',
        blessing: true,
        buckets: ['flat'],
        categories: 'skill',
        shape: MODIFIER_SHAPES.PROC,
        group: 'Blessing',
        hint: 'A shrine\'s blessing: when a hero earns XP at a Token it reaches (a work cycle or a kill), every other hero working or fighting a Token in the same shrine\'s reach gets this many percent of it, in the same skill (a kill\'s, its combat style). A share is never shared again; heroes walking, idle or at home get none. Two shrines add up. In percent. Pick a skill to share only that work\'s XP. Only a Token\'s rule shares: on gear or a Hall star it does nothing.'
    },

    // The gathering signature perks (Motherlode, Evergreen, Grove Feller, Master Angler): each a
    // chance, so the perk is 100 and a star or gear may hold less. Read at the worked Token through
    // every scope, so a Token in reach may carry one too. Motherlode is Refresh, above.
    {
        /**
         * Read by `Fields.harvested` on the harvest that ends a ripe Field, after its end roll: the
         * crop just harvested is sown again with no seed owed or needed, if it is still the pick.
         */
        type: EFFECT_TYPES.FREE_REPLANT,
        reads: {
            up: (n) => `have a ${n} chance to sow their crop again with no seed when harvested out`,
            down: (n) => `have ${n} less chance to sow their crop again with no seed when harvested out`
        },
        label: 'Free Replant',
        explains: 'A chance a Field replants, consuming no seeds',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        categories: 'skill',
        shape: MODIFIER_SHAPES.PROC,
        group: 'Support',
        hint: 'A chance that the harvest which ends a ripe Field sows the same crop again at once, owing no seed and needing none in the Bank: at 100% the Field replants itself every time. In percent. A Field whose pick the player has changed sows the new crop as usual.'
    },
    {
        /**
         * Read by `GroveFelling.afterFall` once per tree that falls to its Stump at the end of a
         * successful cycle: on a hit, the lasting trees of its type whose drawn bodies touch it fall
         * too, each paying one cycle's output and XP to the hero who felled the first.
         */
        type: EFFECT_TYPES.GROVE_FELLING,
        reads: {
            up: (n) => `have a ${n} chance a falling tree fells the touching trees of its kind`,
            down: (n) => `have ${n} less chance a falling tree fells the touching trees of its kind`
        },
        label: 'Grove Felling',
        explains: 'A chance a falling tree fells the touching trees of its kind, each paid',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        categories: 'skill',
        shape: MODIFIER_SHAPES.PROC,
        group: 'Support',
        hint: 'A chance that a tree falling to its Stump (a Token that regrows when it runs out) fells the trees of the same kind touching it, not the whole reach. Each felled tree pays the hero one cycle\'s output and XP and becomes its own Stump; a felled tree fells nothing more. In percent, rolled once a fall.'
    },
    {
        /**
         * Read by `Fishing.catchOf` once per catch, after the pick, only when the pool fished holds a
         * fish above the one that bit that the hero's level allows: on a hit that fish lands instead.
         */
        type: EFFECT_TYPES.BETTER_CATCH,
        reads: {
            up: (n) => `have a ${n} chance a catch is the next fish up`,
            down: (n) => `have ${n} less chance a catch is the next fish up`
        },
        label: 'Better Catch',
        explains: 'A chance a catch is the next fish up that water holds',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        categories: 'skill',
        shape: MODIFIER_SHAPES.PROC,
        group: 'Support',
        hint: 'A chance a catch lands as the next fish up the pool the hero fishes: the lowest Fishing level above the fish that bit, among those the hero\'s level allows. The Bait spent is the fish that bit\'s. In percent, rolled after the pick. A lure still picks the fish that bites; the top fish, and a Trap\'s one catch, stay as they are.'
    },

    // The building perks (Salvage, Master Builder): each a percent read from a hero (what they
    // carry, their perks, what lingers on them) and the guild's stars, never from a Token, so they
    // are `heroOrGuild` and have no skill to narrow to. `BuildPrices.js` reads both.
    {
        /**
         * Read by `BuildPrices.salvageOf` as a demolition finishes, off the hero who did it: their
         * share of what the Token cost (`instance.paid`), each line rounded down, at most 100.
         */
        type: EFFECT_TYPES.SALVAGE,
        reads: {
            up: (n) => `give back ${n}% of what a demolished Token cost`,
            down: (n) => `give back ${n}% less of what a demolished Token cost`
        },
        label: 'Salvage',
        explains: 'Demolishing gives back part of the cost',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        heroOrGuild: true,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Support',
        hint: 'The share of what a Token cost that comes back, as loot where it stood, when a hero holding this demolishes it: its Shop price as bought and, for a building, its Foundation and the build\'s materials as paid, coins too. In percent (50 gives back half), each line rounded down, at most 100. Only Tokens the guild bought or built give anything back. On gear or a perk; a Token\'s reaches nobody.'
    },
    {
        /**
         * Read by `BuildPrices.buildDiscount` for a Foundation's Shop price (`Shop.priceOf`) and a
         * build's materials (`InputCost.exactInputQuantity`): the guild's best hero's, never the sum,
         * at most `MAX_BUILD_DISCOUNT`.
         */
        type: EFFECT_TYPES.BUILD_DISCOUNT,
        reads: {
            up: (n) => `cut ${n}% off Foundations and their builds`,
            down: (n) => `cut ${n}% less off Foundations and their builds`
        },
        label: 'Build Discount',
        explains: 'Foundations and the buildings made on them cost less while this hero is in the guild',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        heroOrGuild: true,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Support',
        hint: `Percent off the Shop price of every Foundation (its items and coins, each rounded up) and off the materials of every build on a Foundation, while a hero holding this is in the guild. Only the guild's best holder counts, never the sum of several, and at most ${MAX_BUILD_DISCOUNT}% comes off. A Foundation goes back to the Shop for what it was bought for. On gear or a perk; a Token's reaches nobody.`
    },
    {
        /**
         * Read by `SecondRecipe.runsSecond` every tick for a station set to a second recipe, off the
         * hero working it (and the guild's stars), narrowed to the station's skill: on, the station
         * runs its second recipe beside the first. `flag`: no number, only on or off.
         */
        type: EFFECT_TYPES.SECOND_RECIPE,
        reads: { up: () => 'run a second recipe at the station they work', down: () => 'run no second recipe' },
        label: 'Second Recipe',
        explains: 'A station runs two recipes at once',
        when: 'never',
        flag: true,
        buckets: ['flat'],
        categories: 'skill',
        heroOrGuild: true,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Support',
        hint: 'While a hero holding this works a making station (one with a recipe list, never a Foundation, Field, water, Hideout, shrine, Laboratory or Summoning Circle), the station runs a second recipe the player picks on its card beside the first: a different recipe, with its own cycle and its own materials, and when one is short the other carries on. No number: it is on or off. On gear or a perk, narrowed to the skill (Many Hands: Crafting); a Token\'s reaches nobody.'
    },

    // The work specials, a work scroll's (Swift Feet a drink's): read off the hero at the cycle's
    // Token, from the dose, their gear and perks and the guild's stars, never from a Token.
    {
        type: EFFECT_TYPES.OVERREACH,
        pending: true,
        label: 'Overreach',
        explains: 'Tasks above the hero\'s level',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        categories: 'skill',
        heroOrGuild: true,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Support',
        hint: 'Levels a hero works above their own: a node, recipe, build or fish asking up to this many levels more than the hero has is open to them (a level 10 hero with 8 works a level 18 node). The tool a task needs still holds. Several add up. Narrow it to a gathering or making skill; a combat style has no level to pass.'
    },
    {
        type: EFFECT_TYPES.TRANSMUTE,
        pending: true,
        label: 'Transmute',
        explains: 'Loot comes one step up (Copper Ore as Iron Ore)',
        when: 'never',
        scales: 'value',
        // A chance is a plain number of percent; resolved from a base of 0, so any other bucket is 0.
        buckets: ['flat'],
        categories: 'skill',
        heroOrGuild: true,
        shape: MODIFIER_SHAPES.PROC,
        group: 'Support',
        hint: 'A chance, rolled once a work cycle, that every line of its loot whose item has a next-tier link lands as that item instead (Copper Ore as Iron Ore), the Rare Loot find too; an item without a link lands as itself. In percent; several add up. Narrow it to a skill.'
    },
    {
        type: EFFECT_TYPES.REFINE,
        pending: true,
        label: 'Refine',
        explains: 'Raw loot arrives one step processed, without the station (Wheat as Flour)',
        when: 'never',
        flag: true,
        buckets: ['flat'],
        categories: 'skill',
        heroOrGuild: true,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Support',
        hint: `On or off. A work cycle's loot whose item has a Refined by link lands as what that recipe makes, at the recipe's own rate: 2 Copper Ore land as 1 Copper Ingot, a part made whole by chance. ${REFINE_CHOICE.says} Refined once, never twice. Narrow it to a skill.`
    },
    {
        type: EFFECT_TYPES.GOLDEN_TOUCH,
        pending: true,
        label: 'Golden Touch',
        explains: 'Loot comes as coins, over its sell price',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        categories: 'skill',
        heroOrGuild: true,
        neverOnGuild: true,
        guildWhy: NO_STAR_COINS,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Support',
        hint: `Points over the sell price: a work cycle's loot lands as one pile of coins, each item at its Coin worth plus this percentage (25 pays 125%), made whole by chance. ${GOLDEN_TOUCH_CHOICE.says} An item with no Coin worth lands as itself. Several add up. On a work scroll, gear or a perk; a Guild Hall star cannot carry it. Narrow it to a skill.`
    },
    {
        type: EFFECT_TYPES.TREASURE_FIND,
        pending: true,
        label: 'Treasure Find',
        explains: 'A chance to find a Treasure Chest, opened from the Bank',
        when: 'never',
        scales: 'value',
        // A chance is a plain number of percent; resolved from a base of 0, so any other bucket is 0.
        buckets: ['flat'],
        categories: 'skill',
        heroOrGuild: true,
        shape: MODIFIER_SHAPES.PROC,
        group: 'Support',
        hint: 'A chance a finished work cycle also drops that skill\'s Treasure Chest, opened from the Bank with Use. In percent; several add up. Narrow it to a skill.'
    },
    {
        type: EFFECT_TYPES.WALK_SPEED,
        pending: true,
        label: 'Swift Feet',
        explains: 'Faster walking',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        heroOrGuild: true,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Support',
        hint: 'Percent on a hero\'s walking speed, to whatever task (200 walks three times as fast); a Defeated hero\'s limp and an Idle stroll keep their own pace. Several add up. On a drink naming no skill, gear, a perk or a Guild Hall star.'
    },

    // --- Combat ---------------------------------------------------------
    //
    // ⚠️ Every row here has a live reader in `CombatFormulas` or
    // `CombatAttackProcessor`, queried off `hero.aggregator` (and, for the rows whose
    // `fightSides` lists `enemy`, off the fight's). A Token reaches the fights in its
    // reach only through a rule's `side` (`board/FightReach.js`).
    //
    // `buckets: ['flat']` on all of them because `ModifierAggregator.query` —
    // which is what combat calls — sums flats and SKIPS percentage and
    // multiplier entries. Offering a percentage would be offering something
    // silently discarded.
    {
        type: EFFECT_TYPES.ACCURACY,
        label: 'Accuracy',
        explains: 'Fewer misses',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        categories: 'combatStyle',
        heroOnly: true,
        fightSides: BOTH_SIDES,
        fromGuild: true,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Combat',
        hint: 'Percentage points taken off the hero\'s miss chance.'
    },
    {
        type: EFFECT_TYPES.DAMAGE,
        label: 'Damage',
        explains: 'More damage per hit',
        when: 'never',
        scales: 'value',
        /**
         * ⚠️ **The one combat axis with a percentage reader.**
         *
         * Every other combat row is `flat` only, because `query` sums flats and
         * silently skips the rest — offering a percentage there would offer
         * something discarded. `heroHitDamage` genuinely multiplies by a
         * percentage bucket, which is what makes a Well Fed style buff
         * (*"+10% damage for a while"*) expressible as an ordinary effect.
         */
        buckets: ['flat', 'percentage'],
        categories: 'combatStyle',
        heroOnly: true,
        fightSides: BOTH_SIDES,
        fromGuild: true,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Combat',
        hint: 'Damage added to every hit the hero lands, flat or as a percentage. An enemy given it by a rule hits harder too (+100% hits double).'
    },
    {
        type: EFFECT_TYPES.DODGE,
        label: 'Dodge',
        explains: 'Attacks on the hero miss more often (between 5% and 40%)',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        heroOnly: true,
        fightSides: BOTH_SIDES,
        fromGuild: true,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Combat',
        hint: 'Percentage points added to the miss chance of whatever attacks the hero (misses stay between 5% and 40%).'
    },
    {
        type: EFFECT_TYPES.CRIT_CHANCE,
        label: 'Crit Chance',
        explains: 'A crit deals double damage (at most a 75% chance)',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        heroOnly: true,
        fightSides: BOTH_SIDES,
        fromGuild: true,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Combat',
        hint: `Percentage points added to the bearer's chance to crit, a hero's or an enemy's: 5% unless an enemy sets its own. Every source adds in full, up to ${CRIT_CHANCE_CAP}% at most. A crit doubles the hit, for everyone.`
    },
    {
        /**
         * Percent points, in the flat bucket like Crit Chance: the loadout registers flats only.
         * The type is the rule's category; a row on a group counts on nothing (the audits name it).
         */
        type: EFFECT_TYPES.TYPE_DAMAGE,
        label: 'Type Damage %',
        explains: 'More damage of one type',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        heroOnly: true,
        fightSides: BOTH_SIDES,
        fromGuild: true,
        categories: 'damageType',
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Combat',
        hint: 'Percent more damage on hits of one damage type: 15 means +15% (a Poisoner\'s Cloak: Poison 15). Pick which type.'
    },
    {
        type: EFFECT_TYPES.TYPE_RESIST,
        label: 'Type Resistance %',
        explains: 'Less damage taken of one type',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        heroOnly: true,
        fightSides: BOTH_SIDES,
        fromGuild: true,
        categories: 'damageType',
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Combat',
        hint: 'Percent off hits of one damage type taken: 20 means 20% less, a negative number a weakness. Pick which type. An enemy\'s plain Strike is Crush.'
    },
    {
        /**
         * Points off every resistance the bearer has, in the flat bucket like Type Resistance %:
         * what the Sunder status provides, once per stack. A resistance is lowered to 0 at most; a
         * weakness is untouched (`CombatFormulas.afterSunder`).
         */
        type: EFFECT_TYPES.SUNDER,
        label: 'Sunder',
        explains: 'Decreases resistances',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        heroOnly: true,
        fightSides: BOTH_SIDES,
        neverOnGuild: true,
        guildWhy: 'it lands only on the fighter struck',
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Combat',
        hint: 'Points off every resistance the bearer has, never below 0 (a weakness stays as it is). Put it on a status: Sunder 10 stacking to 3 takes up to 30 off. Spears and some arrows land it.'
    },
    {
        /**
         * Read as a percentage off whoever carries it (`CombatFormulas` attack speeds): a lingering
         * effect (an elixir's faster attacks, a boss's enrage), a Hall star, and a hero's worn gear
         * and perks (`carriedPercentage`), all in one bucket.
         */
        type: EFFECT_TYPES.SWING_TIME,
        label: 'Attack Speed',
        explains: 'Faster attacks',
        when: 'never',
        scales: 'value',
        buckets: ['percentage'],
        categories: 'combatStyle',
        heroOnly: true,
        fightSides: BOTH_SIDES,
        fromGuild: true,
        carriedPercentage: true,
        inverted: true,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Combat',
        hint: 'How long between attacks, shown as Attack Speed. A negative value is faster: -25% attacks a quarter sooner (attacks every 3s become every 2.25s). On worn gear or the weapon in use (a weapon\'s Attacks every counts its own), a perk, a Guild Hall star, an elixir on a hero, or a rule putting it on an enemy; every source adds in one bucket. Narrow it to a style to help only that style\'s fighters.'
    },
    {
        // Read by `ConsumptionSystem` when a hero eats in a fight: Burn's half heal.
        type: EFFECT_TYPES.FOOD_HEALING,
        label: 'Food Healing',
        explains: 'Changes Food healing in a fight',
        when: 'never',
        scales: 'value',
        buckets: ['percentage'],
        heroOnly: true,
        fightSides: HERO_SIDE,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Combat',
        hint: 'How much a meal heals in a fight. -50% heals half, rounded halves up (Burn). On a lingering effect.'
    },
    {
        /**
         * Read by `hero/regen.js` as a hero heals out of a fight: from what the hero carries (gear,
         * perks, a lingering effect), from the guild (a Guild Hall star), and from the buildings in
         * reach of where the hero is (`lentInReach`: the Token they work or the camp they wait by).
         */
        type: EFFECT_TYPES.HP_REGEN,
        reads: { up: (n) => `heal ${n} faster out of a fight`, down: (n) => `heal ${n} slower out of a fight` },
        label: 'Regen',
        explains: 'Faster healing outside fights (normally 1 health every 10 s)',
        when: 'never',
        scales: 'value',
        buckets: ['percentage'],
        heroOrGuild: true,
        lentInReach: true,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Combat',
        hint: 'How fast a hero heals out of a fight (1 health every 10 s). +50% heals half again as much. On gear, a perk, a Guild Hall star or a building: a building\'s heals the heroes in its reach (at the Token they work or the camp they wait by), never in a fight.'
    },
    {
        /**
         * Read by `ConsumptionSystem.eatPointOf` for a hurt hero holding Food: points added to the
         * 25 % (`CONSUME_THRESHOLD`) below which they eat, from every scope of where they are (the
         * enemy they fight, else the Token they work or wait by: the rules reaching it, the guild's
         * and what the hero carries). No limit of its own: a hero at full HP never eats.
         */
        type: EFFECT_TYPES.EAT_THRESHOLD,
        reads: { up: (n) => `eat Food ${n} sooner`, down: (n) => `eat Food ${n} later` },
        label: 'Eat Threshold',
        explains: 'When a hero eats Food (normally below 25% HP)',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        heroOrGuild: true,
        lentInReach: true,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Combat',
        hint: 'Points added to the share of HP below which a hero eats Food (25% alone): 5 makes them eat below 30%. Read where the hero is, in a fight or out: the enemy they fight, else the Token they work or the camp they wait by, from the buildings in reach there, what the hero carries and the guild. Several add up; a hero at full HP never eats.'
    },
    {
        /**
         * Read by `CombatAttackProcessor` on each hit that lands on its bearer while both still stand:
         * the striker loses it as health. Only a status carries it (`LiveEffects.thornsOf`), so Status
         * Immunity and Status Stack Limit reach every source. Not a fight-reach row (no `heroOnly`, no
         * `fightSides`): no building gives it.
         */
        type: EFFECT_TYPES.THORNS,
        label: 'Thorns',
        explains: 'Attackers take damage each hit',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        statusStrength: true,
        neverOnGuild: true,
        guildWhy: 'it is a status, and lands only on a fighter',
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Combat',
        hint: 'Damage whoever lands a hit on the bearer takes, each hit: no resistance cuts it, it never crits, and it can defeat. Put it on a status (Thorns 1) and give that status with Applies: worn gear "when this hero\'s fight starts" (every fight), an elixir (its fights), an enemy\'s move on itself or its On Engaged rule on the enemy. Each landing adds its tier: tier 2 and tier 3 make Thorns 5. Let the status stack as many times as sources should add (3). On anything but a status it does nothing.'
    },

    // The combat tricks (Second Wind, Unbreakable, Twin Shot and Double Cast, Shadowstep): each read
    // off the hero for the style they fight in, from their gear, perks, a lingering effect and the
    // guild's stars, all added. Three are chances (100 sure, drawing nothing); Heal on Defeat is health.
    {
        /**
         * Read by `CombatTricks.healOnKill` once per kill (`CombatResolutionProcessor.handleVictory`),
         * before the kill's loot: whole health, never past the hero's most. Draws nothing.
         */
        type: EFFECT_TYPES.KILL_HEAL,
        reads: { up: (n) => `heal ${n} health on each defeat`, down: (n) => `heal ${n} less health on each defeat` },
        label: 'Heal on Defeat',
        explains: 'Healing on each enemy defeated',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        categories: 'combatStyle',
        heroOnly: true,
        fightSides: HERO_SIDE,
        fromGuild: true,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Combat',
        hint: 'Health the hero heals on each kill, never past their most; a fraction is dropped (2.5 heals 2). Every source adds. Narrow it to a style to heal only that style\'s fighters (Second Wind: Melee).'
    },
    {
        /**
         * Read by `CombatTricks.holdsOn` when an enemy's landed blow would take the hero to 0 or
         * below, if the hero has not held on yet this fight: on a hit the blow leaves them at 1. The
         * mark is saved on the hero (`fightTricks`) until the fight ends, so a load mid-fight keeps it.
         */
        type: EFFECT_TYPES.LAST_STAND,
        reads: {
            up: (n) => `have a ${n} chance, once a fight, to hold on at 1 health`,
            down: (n) => `have ${n} less chance, once a fight, to hold on at 1 health`
        },
        label: 'Last Stand',
        explains: 'A chance to survive a defeating blow',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        categories: 'combatStyle',
        heroOnly: true,
        fightSides: HERO_SIDE,
        fromGuild: true,
        shape: MODIFIER_SHAPES.PROC,
        group: 'Combat',
        hint: 'A chance that an enemy\'s blow which would defeat the hero leaves them at 1 health instead, once a fight: the next defeating blow defeats them. In percent; at 100% it always holds (Unbreakable). Only an enemy\'s blow, not a status ticking or a rule\'s damage. Narrow it to a style.'
    },
    {
        /**
         * Read by `CombatAttackProcessor.handleHeroAttack` after each attack the hero makes, once its
         * own rules have run and both still stand: on a hit the same attack strikes again at once,
         * with its own miss, crit and On Hit rules, spending no more ammo and no second On Attack.
         */
        type: EFFECT_TYPES.TWIN_STRIKE,
        reads: {
            up: (n) => `have a ${n} chance an attack strikes twice`,
            down: (n) => `have ${n} less chance an attack strikes twice`
        },
        label: 'Twin Strike',
        explains: 'A chance to hit twice',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        categories: 'combatStyle',
        heroOnly: true,
        fightSides: HERO_SIDE,
        fromGuild: true,
        shape: MODIFIER_SHAPES.PROC,
        group: 'Combat',
        hint: 'A chance a hero\'s attack strikes again at once: the second rolls its own miss and crit and lands the same damage, spending no second arrow, Mote or Kunai, and a poison counts the attack once. In percent. Narrow it to a style (Twin Shot: Ranged; Double Cast: Magic).'
    },
    {
        /**
         * Read by `CombatTricks.noteDodge` when an enemy's attack at the hero misses: on a hit the
         * hero's next landed hit in the fight is a sure crit, above the crit cap (one crit doubles,
         * as any crit). Saved on the hero with the fight (`fightTricks`).
         */
        type: EFFECT_TYPES.DODGE_CRIT,
        reads: {
            up: (n) => `have a ${n} chance a dodge makes their next hit a sure crit`,
            down: (n) => `have ${n} less chance a dodge makes their next hit a sure crit`
        },
        label: 'Crit After Dodge',
        explains: 'A dodge sets up a sure crit',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        categories: 'combatStyle',
        heroOnly: true,
        fightSides: HERO_SIDE,
        fromGuild: true,
        shape: MODIFIER_SHAPES.PROC,
        group: 'Combat',
        hint: 'A chance that an enemy\'s attack missing the hero makes the hero\'s next hit that lands a sure crit (double, as every crit), whatever the crit cap. In percent; at 100% every dodge does (Shadowstep). A miss of the hero\'s own keeps it for the next. Narrow it to a style.'
    },

    // The combat specials, an elixir's (Bounty Hunter a combat scroll's): read off the hero's
    // aggregator for the fight, from the dose, gear, perks and a building lending to heroes in reach.
    {
        type: EFFECT_TYPES.BERSERK,
        pending: true,
        label: 'Berserk',
        explains: 'Double damage dealt and taken',
        when: 'never',
        flag: true,
        buckets: ['flat'],
        heroOnly: true,
        fightSides: HERO_SIDE,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Combat',
        hint: `On or off. The hero's hits deal twice the damage, and the hits landing on them deal twice too, before crits and resistances (a crit is four times). ${BERSERK_CHOICE.says}`
    },
    {
        type: EFFECT_TYPES.ELEMENTAL_EDGE,
        pending: true,
        label: 'Elemental Edge',
        explains: 'Hits deal one damage type',
        when: 'never',
        flag: true,
        buckets: ['flat'],
        categories: 'damageType',
        heroOnly: true,
        fightSides: HERO_SIDE,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Combat',
        hint: 'On or off, for one damage type: every part of the hero\'s hits deals that type (an arrow\'s too), so its Type Damage %, the enemy\'s resistance or weakness to it and Sunder apply. With two, the first in the type list. Pick the type.'
    },
    {
        type: EFFECT_TYPES.VAMPIRIC,
        pending: true,
        label: 'Vampiric',
        explains: 'Healing from damage dealt',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        categories: 'combatStyle',
        heroOnly: true,
        fightSides: HERO_SIDE,
        fromGuild: true,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Combat',
        hint: 'Percent of the HP each landed hit takes off the enemy (after crit and resistance, never past what it had) that the hero heals, the defeating hit too. Thorns, statuses and rules heal nothing. Several add up to at most 100. Narrow it to a style.'
    },
    {
        type: EFFECT_TYPES.PICKPOCKET,
        pending: true,
        label: 'Pickpocket',
        explains: 'A chance to take an item from the enemy\'s loot',
        when: 'never',
        scales: 'value',
        // A chance is a plain number of percent; resolved from a base of 0, so any other bucket is 0.
        buckets: ['flat'],
        categories: 'combatStyle',
        heroOnly: true,
        fightSides: HERO_SIDE,
        fromGuild: true,
        shape: MODIFIER_SHAPES.PROC,
        group: 'Combat',
        hint: 'A chance, on each hit that lands with both still standing, that the hero takes one item of the enemy\'s loot (a line picked by its chance), landing beside the enemy; the defeat\'s own loot is untouched. Never Rare Loot or coins. In percent. Narrow it to a style.'
    },
    {
        type: EFFECT_TYPES.BOUNTY,
        pending: true,
        label: 'Bounty Hunter',
        explains: 'Coins on each defeat',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        categories: 'combatStyle',
        heroOnly: true,
        fightSides: HERO_SIDE,
        neverOnGuild: true,
        guildWhy: NO_STAR_COINS,
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Combat',
        hint: 'Whole coins the guild gets each time the hero defeats an enemy, beside the enemy\'s own (Coin Find raises only the enemy\'s). Several add up. On a combat scroll, gear or a perk; a Guild Hall star cannot carry it. Narrow it to a style.'
    },

    // --- Protection ---------------------------------------------------------
    // `query('STATUS_IMMUNITY', statusId)` passes the status id as the aggregator's **category**.
    {
        type: EFFECT_TYPES.STATUS_IMMUNITY,
        label: 'Status Immunity',
        explains: 'Blocks one status',
        when: 'never',
        // ⚠️ No `scales`. Immunity is a switch, not a magnitude: the reader asks
        // `> 0`, so a scale of 3 would read exactly like a scale of 1 while
        // looking to the author as though it did something.
        buckets: ['flat'],
        heroOnly: true,
        fightSides: BOTH_SIDES,
        categories: 'status',
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Protection',
        hint: 'Blocks a status from landing. Pick which one. Any value above 0 blocks it; this never strips stacks already carried.'
    },
    {
        // Read by `LiveEffects` as a status lands, through `CombatFormulas.heroStatusStackCap`.
        type: EFFECT_TYPES.STATUS_MAX_STACKS,
        label: 'Status Stack Limit',
        explains: 'One status stacks fewer times',
        when: 'never',
        scales: 'value',
        buckets: ['flat'],
        heroOnly: true,
        fightSides: BOTH_SIDES,
        categories: 'status',
        shape: MODIFIER_SHAPES.DETERMINISTIC,
        group: 'Protection',
        hint: 'Moves how many stacks of one status can build up on the hero: -1 means at most 1 fewer (against Venom, say). Pick which status. At 0 stacks it cannot land; stacks already carried are never stripped.'
    },

    // --- Grants -------------------------------------------------------------
    {
        type: EFFECT_TYPES.BONUS_DROP,
        label: 'Bonus Drop',
        explains: 'A chance a cycle gives an extra item',
        when: 'optional',
        scales: 'quantity',
        shape: MODIFIER_SHAPES.ITEM,
        group: 'Grants',
        hint: 'Chance to yield an extra, different item when the neighbour completes a cycle. Unlike Double Loot, this adds something the Token does not make itself.'
    },
    {
        type: EFFECT_TYPES.CONVERT,
        label: 'Convert',
        explains: 'Turns items into other items',
        scales: 'amounts',
        shape: MODIFIER_SHAPES.CONVERT,
        group: 'Grants',
        when: 'required',
        hint: 'Consumes items from the Bank and produces others. Only meaningful in a triggered block — without a trigger it is just a production recipe.'
    }
];

/**
 * The numeric range a modifier's value may take, decided by its **shape**.
 *
 * ## Why this is here and not in the editor
 * A blanket 0–100 clamp would make a negative value impossible to type — and
 * negatives are the normal case for half this palette.
 * `WORK_TIME` and `INPUT_COST` carry `inverted: true` precisely because a
 * *reduction* is the buff: "−5% work time" is the effect an author wants most
 * often, and the three-bucket formula handles a negative percentage perfectly
 * well.
 *
 * A `proc` is the genuine exception: it resolves to a **chance**, and a
 * negative or above-100 chance is meaningless. So the clamp survives, but as a
 * property of the shape rather than a special case typed into the form. Adding
 * effect #40 needs no editor change: declare its shape and the right bounds
 * follow.
 *
 * `null` means unbounded on that side.
 *
 * @returns {{min: number|null, max: number|null}}
 */
/**
 * The buckets a row may be authored into.
 *
 * Most effects accept all three. A row that declares `buckets` accepts only
 * those — the combat axes do, because their reader sums flats and silently
 * skips everything else (see the note on that block).
 */
export function bucketsFor(entry) {
    return entry?.buckets || MODIFIER_BUCKETS;
}

export function modifierValueRange(entry) {
    if (entry?.shape === MODIFIER_SHAPES.PROC) return { min: 0, max: 100 };
    return { min: null, max: null };
}

/** A value pulled inside its shape's range. Non-numbers become 0. */
export function clampModifierValue(entry, value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    const { min, max } = modifierValueRange(entry);
    if (min !== null && n < min) return min;
    if (max !== null && n > max) return max;
    return n;
}

/**
 * Whether a signed value on this effect is a buff or a penalty, in words.
 *
 * The sign alone does not say: `+5%` on Yield is a gift and `+5%` on Work Time
 * is a punishment, because Work Time is milliseconds-per-cycle. `inverted` is
 * already in the palette for exactly this.
 *
 * Returns `null` when there is nothing to say (no value yet, or a shape whose
 * value is not a signed magnitude).
 *
 * @returns {{isBuff: boolean, text: string}|null}
 */
export function describeModifierDirection(entry, value, bucket = 'percentage', side = undefined) {
    if (!entry || entry.shape !== MODIFIER_SHAPES.DETERMINISTIC) return null;
    const n = Number(value);
    if (!Number.isFinite(n) || n === 0) return null;

    // As the badge and the rules text write it: good is always plus, so Speed reads "+5%" for -5%.
    // A building's rule on the enemies in reach is a buff when it hurts them.
    const { text, against } = effectTag(entry, { type: entry.type, bucket, value: n, ...(side ? { side } : {}) });
    return { isBuff: !against, text: `${text} — ${against ? 'a penalty' : 'a buff'}.` };
}

/** Palette entry for an effect type, or null if it is not authorable. */
export function getPaletteEntry(type) {
    return MODIFIER_PALETTE.find(e => e.type === type) || null;
}

/** What an effect means in a player's words (its `explains`), or null for a type with no entry. */
export function effectExplains(type) {
    return getPaletteEntry(type)?.explains || null;
}

/** Whether a fight reads this row off `side` (`'hero'` or `'enemy'`): its `fightSides` lists it. */
export function readsOnSide(entry, side) {
    return !!entry?.fightSides?.includes(side);
}

/**
 * Whether a `'combatStyle'` row's narrowing can match a fighter: none, every style (`combat`, `ALL`)
 * or one combat style. Anything else (a work skill) matches nobody.
 */
export function isCombatStyleScope(category) {
    if (!category || category === TARGET_CATEGORIES.ALL) return true;
    const id = String(category).toLowerCase();
    return id === TARGET_CATEGORIES.COMBAT || COMBAT_SKILL_IDS.includes(id);
}

/**
 * Whether a `'doseKind'` row's narrowing can match a dose: none, or a drink, potion or fight elixir.
 * Anything else matches nothing.
 */
export function isDoseKindScope(category) {
    if (!category || category === TARGET_CATEGORIES.ALL) return true;
    return DOSE_KIND_IDS.includes(category);
}

/** Whether an effect type may be authored at all. */
export function isAuthorableModifier(type) {
    return MODIFIER_PALETTE.some(e => e.type === type);
}

/**
 * How a targeted buff may name its target.
 *
 * Chosen per Token rather than fixed once, because different buffs want
 * different precision — see `TileModifiers.matchesTokenTarget`.
 */
export const TARGET_MODES = [
    { mode: 'all', label: 'Every nearby Token', hint: 'No filter at all: every Token within reach of this one.' },
    { mode: 'tag', label: 'Tokens tagged', hint: 'Every Token carrying this tag — "all nearby Coast tokens".' },
    { mode: 'id', label: 'One exact Token', hint: 'One specific Token type — "Shrimp Beds only".' }
];
