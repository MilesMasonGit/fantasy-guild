// Token vocabulary
//
// ⚠️ THE CMS IMPORTS THIS FILE ACROSS THE PROJECT BOUNDARY.
// `cms/src/utils/constants.js` takes `TOKEN_TYPES` and `TOKEN_RARITIES`, and
// `cms/src/components/shared/IOEntryList.jsx` takes `OUTPUT_CURRENCIES`,
// by relative path. The CMS is a separate app: `npm run build` does not
// compile it, it has no test suite of its own, and the reachability tool does
// not know it exists — so an export here can look dead to every tool in the
// project while being the only thing filling a dropdown in the authoring tool.
// `TOKEN_TYPES` and `TOKEN_RARITIES` are in exactly that position today.
//
// `src/tests/CMSBoundary.test.js` is the actual guard: it scans the CMS for
// these imports and fails if a named export goes missing. This comment only
// exists to explain that failure to whoever hits it.

import { isCombatSkill } from './skillRegistry.js';
import { isEnemyDef } from './isEnemyDef.js';

/**
 * The canonical sets a Token's classification fields may draw from.
 *
 * ## Why this exists
 * `tokenType` and `rarity` are closed vocabularies. The CMS must read its vocabulary **from the game**,
 * never keep a second copy: a second copy drifts and offers values the game has never heard of.
 *
 * ## Extending it
 * Adding a value here makes it immediately available in the CMS's Token editor
 * with no CMS-side change — the same game-defines / CMS-provides-content split
 * as trigger events. A Token category the runtime does not support yet is
 * deliberately absent, so the CMS can never offer a category the board cannot run.
 */

/**
 * What a Token *is*, mechanically.
 *
 * ⚠️ **Nothing in the running game imports this constant** — the engine compares bare strings
 * (`def.tokenType === 'enemy'`). Its only readers are the CMS and `ContentRules.test.js`.
 * Treat it as **authoring vocabulary**: the closed list the CMS offers and the test validates
 * `data/tokens.json` against.
 */
export const TOKEN_TYPES = Object.freeze([
    'resource',   // creates from nothing
    'station',    // transforms, so it costs
    'passive',    // Passive Generator — unstaffed, strictly worse
    'context',    // defines what a nearby station makes, or gates it
    'buff',       // modifiers to Tokens in reach, deliberately tiny
    'manager',    // ⚠️ nothing derives it; only older content carries it
    'market',     // output is currency
    'enemy',      // runs the combat engine; still just a Token
    'promotion',  // ⚠️ an older Token with a retired Promotes rule; jobs are gone, no hero works it
    'spawner',    // puts other Tokens on the mat on a clock
    'camp',       // heroes sent to it work the Tokens of its skill in its reach
    'summon',     // a Summoned worker's kind: a Summoning Circle's recipe calls it; never on the mat itself
]);

/**
 * How valuable a Token is meant to feel — **real, but essentially cosmetic**.
 *
 * ⚠️ Rarity is **not** drop frequency: nothing connects rarity to drop chance, and nothing limits how
 * many of one rarity stand on the mat. The engine does not read it.
 *
 * Rarity is not a power tier: a Common producer may well outproduce a
 * Rare one, and charges are an independent axis.
 *
 * ⚠️ **The array order IS the tier order** — common → mythic, cheapest to most valuable.
 */
export const TOKEN_RARITIES = Object.freeze([
    'common',
    'uncommon',
    'rare',
    'epic',
    'mythic',
]);

/**
 * What a production output may pay out **instead of an item**.
 *
 * ⚠️ `BoardRunner` pays nothing for an output carrying `currency`. The list stays because the CMS
 * Outputs column, the content audit and the `market` type derivation read it.
 *
 * Gold is the only entry. Adding a currency later is one row here plus a starting balance in
 * `StateSchema`.
 *
 * @type {ReadonlyArray<{id: string, label: string}>}
 */
export const OUTPUT_CURRENCIES = Object.freeze([
    { id: 'gold', label: 'Gold' },
]);

/** Whether a value is a currency a production output may pay in. */
export function isOutputCurrency(value) {
    return OUTPUT_CURRENCIES.some(c => c.id === value);
}

/**
 * Whether a Token is a node (TERMS.md: a piece heroes gather from) rather than a building: the
 * `resource` type. The mat's Find and the Encyclopedia's filters split Tokens by this one rule.
 */
export function isNodeDef(def) {
    return def?.tokenType === 'resource';
}

export function isTokenType(value) {
    return TOKEN_TYPES.includes(value);
}

/** Whether a value is a known rarity. */
export function isTokenRarity(value) {
    return TOKEN_RARITIES.includes(value);
}

/**
 * The kinds of Foundation a Token can be.
 *
 * A Token with `foundation: { kind, skill }` is bought at the Shop and built on
 * with a recipe whose `foundationKinds` includes its `kind`. This is the one
 * place the list lives: the CMS's Foundation dropdown and its recipe picker
 * import it across the boundary (see the header note), and the engine and the
 * content audit read the same list.
 *
 * The gathering skills have their own kinds for their sources (Excavation, Farmland, which also
 * plants Forests, and the Dock); Wood and Stone build the other buildings. Nothing in the engine reads a kind's name: a recipe is
 * offered on a Foundation whose kind its list names, whatever the kind.
 */
export const FOUNDATION_KINDS = Object.freeze(['wood', 'stone', 'farmland', 'excavation', 'dock', 'battlefield']);

/**
 * The kinds of station, which split one skill's recipes between its stations: a `stationKind` on
 * the Token's `Works as` rule, `stationKinds` on a recipe (one kind: the station that makes it).
 * Smithing splits into a Smelter and a Blacksmith, Cooking into a Kitchen and a Brewery; Farming and
 * Faith split their own (a Field and a Herb Garden each grow their crops, `cropTermsOf`; a Windmill
 * mills grain; the Altar makes offerings and a shrine burns them, `offeringTermsOf`). Every other
 * skill has one station and names no kind.
 *
 * ⚠️ A recipe that names a kind is made only at stations of that kind; a recipe that names none is
 * made at every station of its skill, so a skill with one station needs nothing named
 * (`stationKindOffers`).
 */
export const STATION_KINDS = Object.freeze([
    'field', 'herb_garden', 'windmill', 'altar', 'shrine', 'hideout', 'laboratory',
    'smelter', 'blacksmith', 'kitchen', 'brewery'
]);

/**
 * The skill each kind splits; the CMS offers a kind only on its own skill. A Hideout (Crime) and a
 * Laboratory (Science) are no split: one robs a camp, the other studies a node, and neither runs a
 * recipe (`crime.js`, `systems/board/Hideouts.js`; `mastery.js`, `systems/board/Laboratories.js`).
 */
const STATION_KIND_SKILLS = Object.freeze({
    field: 'farming', herb_garden: 'farming', windmill: 'farming', altar: 'faith', shrine: 'faith', hideout: 'crime',
    laboratory: 'science', smelter: 'smithing', blacksmith: 'smithing', kitchen: 'cooking', brewery: 'cooking'
});

/** The skill a live station kind splits, or null for a retired or unknown kind. */
export function stationKindSkill(kind) {
    return STATION_KIND_SKILLS[kind] || null;
}

/**
 * Kinds that once split a craft skill between stations (a Furnace smelted, a Smithy made tools).
 *
 * ⚠️ They narrow nothing: a recipe still naming one reads as naming none, and a station still naming
 * one reads as a station with no kind (it offers the recipes of its skill that name no station). The
 * audits ask for the leftover to be cleared. Their names still read, so an old rule still says what
 * it named. The Smelter and Blacksmith are new kinds, not these renamed: today's content still names
 * these on stations and recipes that offer, and are offered by, the whole skill.
 */
export const RETIRED_STATION_KINDS = Object.freeze([
    'furnace', 'smithy', 'tannery', 'workbench', 'alchemy_table', 'summoning_circle'
]);

/** Whether a kind is one of the retired ones (which narrow nothing). */
export function isRetiredStationKind(kind) {
    return RETIRED_STATION_KINDS.includes(kind);
}

/** The kinds that split one skill's recipes, in list order; none for a skill with one station. */
export function stationKindsOfSkill(skill) {
    return STATION_KINDS.filter(k => STATION_KIND_SKILLS[k] === skill);
}

const STATION_KIND_LABELS = Object.freeze({
    smelter: 'Smelter',
    blacksmith: 'Blacksmith',
    furnace: 'Furnace',
    smithy: 'Smithy',
    kitchen: 'Kitchen',
    brewery: 'Brewery',
    tannery: 'Tannery',
    workbench: 'Workbench',
    alchemy_table: 'Alchemy Table',
    summoning_circle: 'Summoning Circle',
    field: 'Field',
    herb_garden: 'Herb Garden',
    windmill: 'Windmill',
    altar: 'Altar',
    shrine: 'Shrine',
    hideout: 'Hideout',
    laboratory: 'Laboratory'
});

/** A station kind in words; an unknown kind shows its id rather than vanishing. */
export function stationKindLabel(kind) {
    return STATION_KIND_LABELS[kind] || kind || '';
}

/** Every kind a recipe names, retired ones too; none (or a malformed field) is an empty list. */
function namedStationKinds(recipe) {
    return Array.isArray(recipe?.stationKinds) ? recipe.stationKinds.filter(k => typeof k === 'string' && k) : [];
}

/** The station kinds that narrow a recipe: the ones it names, less the retired. */
export function recipeStationKinds(recipe) {
    return namedStationKinds(recipe).filter(k => !isRetiredStationKind(k));
}

/** The retired kinds a recipe still names: leftovers to clear, which narrow nothing. */
export function retiredStationKindsOf(recipe) {
    return namedStationKinds(recipe).filter(isRetiredStationKind);
}

/**
 * Whether a station of this kind offers this recipe of its own skill: the recipe names the kind, or
 * names no station at all. A station with no kind (null, or a retired kind) offers only the recipes
 * that name none.
 *
 * ⚠️ A kind the game does not know is honoured as named: a recipe naming one is offered by no station
 * until it names a real kind (the content audit reports it as an error).
 */
export function stationKindOffers(kind, recipe) {
    const kinds = recipeStationKinds(recipe);
    return kinds.length === 0 || (!!kind && kinds.includes(kind));
}

/**
 * Foundation tiers: `foundation.tier` on the Token and `foundationMinTier` on a building recipe,
 * both whole numbers from 1. A Foundation builds a recipe when its tier is at least the recipe's
 * minimum, the rule `requiresContext.minTier` applies to tools, so a higher tier builds everything a
 * lower one can.
 *
 * ⚠️ Absent or nonsense reads as 1 on both sides, so content that sets no tier builds what a tier-1
 * Foundation builds. The content audit reports the nonsense.
 */
const tierValue = (value) => (Number.isInteger(value) && value >= 1 ? value : 1);

/** A Foundation Token's tier; 1 when unset. */
export function foundationTierOf(def) {
    return tierValue(def?.foundation?.tier);
}

/** The lowest Foundation tier a building recipe accepts; 1 when unset. */
export function foundationMinTierOf(recipe) {
    return tierValue(recipe?.foundationMinTier);
}

/** Whether a Foundation's tier reaches a building recipe's minimum. Kind and skill are not checked here. */
export function foundationTierMeets(def, recipe) {
    return foundationTierOf(def) >= foundationMinTierOf(recipe);
}

/**
 * ⭐ **A Token that comes back after it runs out.** `respawn: { mode, afterMs?, into? }` on the
 * Token type:
 *
 * * `refill` — at 0 charges it stays where it stands, resting (nobody can work it), and after
 *   `afterMs` refills to its starting charges all at once.
 * * `regrow` — at 0 charges it becomes `into` (a felled Oak Tree becomes an Oak Stump), and
 *   `into`'s own `grows` block brings it back, so the regrow time is set on `into`.
 *
 * A Token type without the block leaves the mat at 0. The engine reads the
 * block only through {@link respawnOf}; the CMS's new-block factory and the content audit read
 * these defaults (the CMS across the boundary, see the header note).
 */
export const RESPAWN_MODES = Object.freeze(['refill', 'regrow']);

/** A refill's rest when the block names none, and what a new block in the CMS starts with. */
export const RESPAWN_DEFAULTS = Object.freeze({ mode: 'refill', afterMs: 12000 });

/** The shortest rest the engine honours. */
export const RESPAWN_MIN_MS = 1000;

const NO_IDS = Object.freeze([]);

/** Token type ids from an authored list, trimmed, blanks and repeats dropped. */
function typeIdList(list) {
    return Array.isArray(list)
        ? [...new Set(list.filter(id => typeof id === 'string' && id.trim()).map(id => id.trim()))]
        : [];
}

/** A refill block's authored `needsNearby` list → the cleaned list, kept so it is the same array each ask. */
const refillNeedsMemo = new WeakMap();

function refillNeedsOf(block) {
    const src = block.needsNearby;
    if (!Array.isArray(src) || !src.length) return NO_IDS;
    const memo = refillNeedsMemo.get(block);
    if (memo && memo.src === src) return memo.list;
    const ids = typeIdList(src);
    const list = ids.length ? Object.freeze(ids) : NO_IDS;
    refillNeedsMemo.set(block, { src, list });
    return list;
}

/**
 * A Token type's respawn as `{ mode, afterMs, into, needsNearby }`, or null when it has none: no
 * block, a mode the game does not know, or a regrow that names nothing to regrow from. `afterMs` is
 * a refill's rest (defaulted, floored at {@link RESPAWN_MIN_MS}) and null on a regrow; `into` is
 * null on a refill. `needsNearby` is a refill's Token type ids its owner must be one of for its
 * rest to run (a Bare apple tree fruits again only while its own Orchard stands,
 * `Groves.ownGateMet`); empty when it needs none, and always on a regrow. The same array each ask.
 *
 * ⚠️ `needsNearby` is a bridge: the Apple Tree's refill gate, read until every fruit tree regrows
 * into a Bare Token its Orchard owns ({@link groveTieOf}). Nothing else names an owner by hand.
 */
export function respawnOf(def) {
    const block = def?.respawn;
    if (!block || typeof block !== 'object') return null;
    if (block.mode === 'regrow') {
        const into = typeof block.into === 'string' ? block.into.trim() : '';
        return into ? { mode: 'regrow', afterMs: null, into, needsNearby: NO_IDS } : null;
    }
    if (block.mode !== 'refill') return null;
    const ms = Number(block.afterMs);
    const afterMs = Number.isFinite(ms) && ms > 0 ? Math.max(RESPAWN_MIN_MS, ms) : RESPAWN_DEFAULTS.afterMs;
    return { mode: 'refill', afterMs, into: null, needsNearby: refillNeedsOf(block) };
}

/**
 * ⭐ **A Token that comes back holds charges**: a vein, a bush, a tree. Each cycle spends one; at 0
 * it rests where it stands or falls to its Stump (`Respawn.js`), and comes back full. `uses` (a
 * whole number, 1 or more) is the count.
 *
 * ⚠️ Bridge until the content is re-authored: a type that authors no `uses` but still carries the
 * retired `endChance` (percent) holds its old average life as a whole count,
 * `max(1, round(100 / endChance))`. A `uses` beside it wins.
 *
 * Null for a type that does not come back (no Respawns block, or one the engine never runs: an
 * enemy, a spawner, a Foundation) and for one with no count (it never runs out). Whether it wears
 * at all (a station never does) is the caller's: the registry's `tokenStartingUses`, `wearRule`.
 */
export function chargesOf(def) {
    if (!def || typeof def !== 'object' || isEnemyDef(def) || def.spawner || def.foundation || !respawnOf(def)) return null;
    const uses = Math.floor(Number(def.uses));
    if (uses >= 1) return uses;
    const chance = Number(def.endChance);
    if (Number.isFinite(chance) && chance > 0) return Math.max(1, Math.round(100 / Math.min(100, chance)));
    return null;
}

const NO_COST = Object.freeze([]);
const NO_TERMS = Object.freeze({ cost: NO_COST });
const growsTermsMemo = new WeakMap();
let lastGrowsBlock = null;
let lastGrowsTerms = NO_TERMS;

/**
 * What a `grows` block authors its Token to pay when it grows, as `{ cost }`: from the Bank and then
 * the loot on the mat, summed by item as `[{ itemId, quantity }]`. A growth a grove owns pays none of
 * it ({@link growthCostOf}).
 *
 * ⚠️ A retired `grows.needsNearby` is not read: who owns a Stump is worked out from the spawners
 * ({@link groveTieOf}).
 *
 * Kept per block object (frozen), so a growing Token asking every tick allocates nothing; a
 * content reload hands out new block objects.
 */
export function growsTermsOf(def) {
    const block = def?.grows;
    if (!block || typeof block !== 'object') return NO_TERMS;
    // The last block asked, first: a tick asks for the same type's block many times running.
    if (block === lastGrowsBlock) return lastGrowsTerms;
    let terms = growsTermsMemo.get(block);
    if (terms) {
        lastGrowsBlock = block;
        lastGrowsTerms = terms;
        return terms;
    }

    const total = new Map();
    for (const line of Array.isArray(block.cost) ? block.cost : []) {
        const q = Math.floor(Number(line?.quantity));
        if (typeof line?.itemId !== 'string' || !line.itemId || !(q > 0)) continue;
        total.set(line.itemId, (total.get(line.itemId) || 0) + q);
    }
    terms = !total.size ? NO_TERMS : Object.freeze({
        cost: Object.freeze([...total].map(([itemId, quantity]) => Object.freeze({ itemId, quantity })))
    });
    growsTermsMemo.set(block, terms);
    lastGrowsBlock = block;
    lastGrowsTerms = terms;
    return terms;
}

/**
 * What a growth pays when it happens: its authored cost ({@link growsTermsOf}), or nothing for what
 * a regrow leaves behind (a Stump, `tie.needsGrove` from {@link groveTieOf}): its Forest regrows it
 * for free.
 */
export function growthCostOf(def, tie, typeId = def?.id) {
    return typeId && tie?.needsGrove(typeId) ? NO_COST : growsTermsOf(def).cost;
}

/**
 * ⭐ **A camp**: `camp: { skill }` on a Token built like a station. A hero sent to it
 * works the Tokens of `skill` within the one standard reach of its centre, centre to centre
 * (`systems/board/Camps.js`, `reachRegistry.STANDARD_REACH_U`).
 *
 * ⚠️ A `reach` key some blocks still carry in `data/` is not read: every camp works the standard
 * reach.
 *
 * A Token type's camp terms, `{ skill }`, or null for a type that is not a camp (no block, or no skill).
 */
export function campOf(def) {
    const block = def?.camp;
    if (!block || typeof block !== 'object' || Array.isArray(block)) return null;
    const skill = typeof block.skill === 'string' ? block.skill.trim() : '';
    if (!skill) return null;
    return { skill };
}

/**
 * ⭐ **A War Camp** is a camp whose skill is one of the combat styles (`camp: { skill: 'melee' }`,
 * any of the four). A hero sent to it fights every enemy in its reach, one at a time, in the style of
 * the weapon in their hands: the style the block names is only the mark, never a limit
 * (`systems/board/Camps.js`).
 */
export function isWarCampBlock(block) {
    return !!block && isCombatSkill(block.skill);
}

/** Whether a Token type is a War Camp ({@link isWarCampBlock}). */
export function isWarCamp(def) {
    return isWarCampBlock(campOf(def));
}

/**
 * ⭐ **A Field grows its own crop**. `field: { emptySprite?, growingSprite?,
 * startsWith? }` on a Token that works as a station (Farming, kind `field` or `herb_garden`): its
 * recipes are the crops it can sow (`cropTermsOf`), the player picks one on the Field, and the Field
 * goes empty → growing → ripe by itself (`Fields.js`).
 *
 * * `emptySprite`, `growingSprite` — the shared pictures of an empty and a growing Field; absent,
 *   the Token's own art. A ripe Field is drawn as its crop's `ripeSprite`.
 * * `startsWith` — a crop recipe id: a new copy starts ripe with that crop, which is also its pick
 *   (a map's wild wheat patch). Absent, a new copy starts empty with nothing picked.
 *
 * Returns the block's terms with the blanks dropped, or null for a Token without the block.
 */
export function fieldOf(def) {
    const block = def?.field;
    if (!block || typeof block !== 'object' || Array.isArray(block)) return null;
    let terms = fieldTermsMemo.get(block);
    if (!terms) {
        const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
        terms = Object.freeze({
            emptySprite: text(block.emptySprite),
            growingSprite: text(block.growingSprite),
            startsWith: text(block.startsWith)
        });
        fieldTermsMemo.set(block, terms);
    }
    return terms;
}
const fieldTermsMemo = new WeakMap();

/** A crop's terms when its recipe names none: about an hour to grow, ten harvests. */
export const CROP_DEFAULTS = Object.freeze({ growMs: 60 * 60 * 1000, harvests: 10 });

/** The shortest growth the engine honours. */
export const CROP_MIN_GROW_MS = 1000;

/**
 * A crop's harvests, a whole number of 1 or more: `crop.harvests`.
 * ⚠️ Bridge until the content is re-authored: a crop that authors none reads its retired
 * `crop.load` (the count it once held), else its retired `crop.endChance` as
 * `max(1, round(100 / endChance))`; none of them, {@link CROP_DEFAULTS}.
 */
function cropHarvestsOf(crop) {
    const harvests = Math.floor(Number(crop.harvests));
    if (harvests >= 1) return harvests;
    const load = Math.floor(Number(crop.load));
    if (load >= 1) return load;
    const chance = Number(crop.endChance);
    if (Number.isFinite(chance) && chance > 0) return Math.max(1, Math.round(100 / Math.min(100, chance)));
    return CROP_DEFAULTS.harvests;
}

/**
 * What a crop recipe asks of the Field that grows it, as `{ growMs, harvests, ripeSprite, seeds }`:
 *
 * * `growMs` — how long it grows before it is ripe (`crop.growMs`, defaulted, floored at
 *   {@link CROP_MIN_GROW_MS}); Grow Time from Tokens in reach (a Well) shortens it.
 * * `harvests` — the harvests a ripe Field gives, its charges ({@link cropHarvestsOf}); a Crop Load
 *   rule in reach (a Composter) adds to them as it ripens.
 * * `ripeSprite` — the picture of a ripe Field of this crop, or null (the Token's own art).
 * * `seeds` — the recipe's `inputs`, summed by item: what one sowing costs, paid from the Bank once
 *   per planting, never per harvest.
 *
 * Kept per recipe object (frozen), so a Field asking every tick allocates nothing.
 */
export function cropTermsOf(recipe) {
    if (!recipe || typeof recipe !== 'object') return DEFAULT_CROP_TERMS;
    let terms = cropTermsMemo.get(recipe);
    if (terms) return terms;
    const crop = recipe.crop && typeof recipe.crop === 'object' ? recipe.crop : {};
    const grow = Number(crop.growMs);
    const sprite = typeof crop.ripeSprite === 'string' && crop.ripeSprite.trim() ? crop.ripeSprite.trim() : null;
    const total = new Map();
    for (const line of Array.isArray(recipe.inputs) ? recipe.inputs : []) {
        const q = Math.floor(Number(line?.quantity ?? 1));
        if (typeof line?.itemId !== 'string' || !line.itemId || !(q > 0)) continue;
        total.set(line.itemId, (total.get(line.itemId) || 0) + q);
    }
    terms = Object.freeze({
        growMs: Number.isFinite(grow) && grow > 0 ? Math.max(CROP_MIN_GROW_MS, grow) : CROP_DEFAULTS.growMs,
        harvests: cropHarvestsOf(crop),
        ripeSprite: sprite,
        seeds: Object.freeze([...total].map(([itemId, quantity]) => Object.freeze({ itemId, quantity })))
    });
    cropTermsMemo.set(recipe, terms);
    return terms;
}
const cropTermsMemo = new WeakMap();
const DEFAULT_CROP_TERMS = Object.freeze({ ...CROP_DEFAULTS, ripeSprite: null, seeds: Object.freeze([]) });

/** The shortest growth on Farmland the engine honours. */
export const PLANT_MIN_GROW_MS = 1000;

/**
 * ⭐ **A planting recipe**: a recipe that names a Foundation kind (`foundationKinds`) and carries
 * `plant: { growMs }`. No hero works it: picked on the Foundation, its `inputs` (the seeds) are taken
 * at once and the Foundation grows for `growMs`, then becomes the recipe's `tokenId` output where it
 * stands (`systems/board/Planting.js`). Any skill; it is offered on every Foundation of a kind it
 * names, whatever the Foundation's own skill (`recipePoolRegistry.recipesForFoundation`).
 *
 * Its terms as `{ growMs, tokenId, seeds }`: `growMs` floored at {@link PLANT_MIN_GROW_MS} (a missing
 * or nonsense one reads as the floor), `tokenId` its first Token output (null when it names none),
 * `seeds` its `inputs` summed by item. Null for a recipe that is not one. Kept per recipe object.
 */
export function plantTermsOf(recipe) {
    if (!recipe || typeof recipe !== 'object') return null;
    const block = recipe.plant;
    if (!block || typeof block !== 'object' || Array.isArray(block)) return null;
    if (!Array.isArray(recipe.foundationKinds) || !recipe.foundationKinds.length) return null;
    let terms = plantTermsMemo.get(recipe);
    if (terms) return terms;
    const grow = Number(block.growMs);
    const total = new Map();
    for (const line of Array.isArray(recipe.inputs) ? recipe.inputs : []) {
        const q = Math.floor(Number(line?.quantity ?? 1));
        if (typeof line?.itemId !== 'string' || !line.itemId || !(q > 0)) continue;
        total.set(line.itemId, (total.get(line.itemId) || 0) + q);
    }
    const tokenId = (Array.isArray(recipe.outputs) ? recipe.outputs : []).find(o => typeof o?.tokenId === 'string' && o.tokenId)?.tokenId || null;
    terms = Object.freeze({
        growMs: Number.isFinite(grow) && grow > PLANT_MIN_GROW_MS ? grow : PLANT_MIN_GROW_MS,
        tokenId,
        seeds: Object.freeze([...total].map(([itemId, quantity]) => Object.freeze({ itemId, quantity })))
    });
    plantTermsMemo.set(recipe, terms);
    return terms;
}
const plantTermsMemo = new WeakMap();

/** Whether a recipe is a planting recipe ({@link plantTermsOf}). */
export function isPlantingRecipe(recipe) {
    return plantTermsOf(recipe) != null;
}

/**
 * ⭐ **A Field ends as its Farmland**: `returnsToFoundation: true` on a Token type. Standing on a
 * Foundation (`instance.builtOn`), the cycle that spends its last charge turns it back into that
 * Foundation, empty, instead of resting or leaving; anywhere else its `respawn` block (or none) rules
 * as for any Token (`systems/board/Planting.js`).
 */
export function returnsToFoundation(def) {
    return def?.returnsToFoundation === true;
}

/**
 * ⭐ **A shrine**: `shrine: { maxLitMs }` on a Token that works as a station (Faith,
 * kind `shrine`). Its rules, its blessing, hold only while it is lit; a hero working it spends an
 * offering each cycle (its recipe's inputs) and each keeps it lit longer (`offeringTermsOf`), up to
 * `maxLitMs`. Lit or out, it burns down on game time (`systems/board/Shrines.js`).
 */
export const SHRINE_DEFAULTS = Object.freeze({ maxLitMs: 10 * 60 * 1000 });

/** How long an offering keeps a shrine lit when its recipe names no time. */
export const OFFERING_DEFAULTS = Object.freeze({ litMs: 60 * 1000 });

/** The shortest lit time the engine honours, for an offering and a shrine's most alike. */
export const SHRINE_MIN_MS = 1000;

const shrineTermsMemo = new WeakMap();
const positiveMs = (value, fallback) => {
    const ms = Number(value);
    return Number.isFinite(ms) && ms > 0 ? Math.max(SHRINE_MIN_MS, ms) : fallback;
};

/** A Token type's shrine terms, `{ maxLitMs }` (defaulted), or null for a Token that is not a shrine. */
export function shrineOf(def) {
    const block = def?.shrine;
    if (!block || typeof block !== 'object' || Array.isArray(block)) return null;
    let terms = shrineTermsMemo.get(block);
    if (!terms || terms.src !== block.maxLitMs) {
        terms = { src: block.maxLitMs, terms: Object.freeze({ maxLitMs: positiveMs(block.maxLitMs, SHRINE_DEFAULTS.maxLitMs) }) };
        shrineTermsMemo.set(block, terms);
    }
    return terms.terms;
}

const DEFAULT_OFFERING_TERMS = Object.freeze({ litMs: OFFERING_DEFAULTS.litMs });

/**
 * What a recipe a shrine burns gives it, `{ litMs }`: how long one cycle's offering keeps it lit
 * (`offering.litMs`, defaulted, floored at {@link SHRINE_MIN_MS}). Its inputs are the offering.
 */
export function offeringTermsOf(recipe) {
    const block = recipe?.offering;
    if (!block || typeof block !== 'object') return DEFAULT_OFFERING_TERMS;
    let terms = offeringTermsMemo.get(block);
    if (!terms || terms.src !== block.litMs) {
        terms = { src: block.litMs, terms: Object.freeze({ litMs: positiveMs(block.litMs, OFFERING_DEFAULTS.litMs) }) };
        offeringTermsMemo.set(block, terms);
    }
    return terms.terms;
}
const offeringTermsMemo = new WeakMap();

/**
 * Passive Production's one timer, before any Guild Hall star shortens it: every line of a Token's
 * `trickle` block (and the Wishing Well's water on the Guild Hall) pays its quantity once per lap.
 * A line's own `everyMs`, from before the shared timer, is ignored. ⚠️ The live lap is
 * `PassiveProduction.lapMs()`; this is only its starting length.
 */
export const PASSIVE_LAP_BASE_MS = 10 * 60 * 1000;

/**
 * An output entry's quantity range, as `{ min, max }`.
 *
 * ## Why a range
 * The CMS authors outputs as
 * `{ itemId, chance, minQty, maxQty }` so a Token can yield "2–4 Oak Wood"
 * rather than always exactly 2 — the variability that makes a completion worth
 * watching.
 *
 * **Backwards compatible on purpose:** an entry with only `quantity` reads as
 * the degenerate range `{ min: q, max: q }`.
 *
 * ⚠️ Per-entry `chance` is a **separate** axis and already independent — each
 * output rolls its own chance, so one cycle can yield several different items.
 */
export function outputRange(output) {
    const fallback = output?.quantity ?? 1;
    const min = output?.minQty ?? fallback;
    const max = output?.maxQty ?? fallback;
    // Tolerate an inverted range rather than silently yielding nothing.
    return min <= max ? { min, max } : { min: max, max: min };
}

/**
 * A uniform roll within an output's range — what the runtime yields before modifiers apply.
 */
export function rollOutputQuantity(output, random = Math.random) {
    const { min, max } = outputRange(output);
    return min + Math.floor(random() * (max - min + 1));
}

/**
 * An output's average quantity per successful roll, ignoring `chance`.
 *
 * Content validation reasons about rates rather than single rolls, so it needs
 * the expected value where the runtime needs a sample.
 */
export function expectedOutputQuantity(output) {
    const { min, max } = outputRange(output);
    return (min + max) / 2;
}

/** Whether a type's way back is a regrow the engine runs: never on an enemy, a spawner or a Foundation (`Respawn.respawnOf`). */
function regrows(def) {
    return !!def && !isEnemyDef(def) && !def.spawner && !def.foundation && respawnOf(def)?.mode === 'regrow';
}

/**
 * ⭐ **The grove tie, worked out from the spawners.** A **grove** (a Forest, an Orchard) is a spawner
 * that is not an enemy, one of whose spawns regrows, or grows into one that does (a Sapling into its
 * Oak). It owns that spawn and every type its life passes through: each `grows.into` and a regrow's
 * `into` (the tree, its Stump, back to the tree).
 *
 * What a regrow leaves behind (`needsGrove`: a Stump, a regrow's `into`) grows only while its own
 * grove stands (`instance.tether`, `Groves.ownGateMet`), for free ({@link growthCostOf}): a Stump
 * whose Forest is gone stays a Stump, and one of a tree no grove plants never grows back. A later
 * step of its way back (a Sapling) grows on by itself. A grove ties each spawn to itself, counts only
 * its own against its allowance and plants for free (`SpawnerSystem`).
 *
 * ⚠️ Bridge: a refill's `respawn.needsNearby` (the Apple Tree's Orchard) still names owners, and a
 * spawner one of whose spawns (or what it grows into) names it there is a grove, until every fruit
 * tree regrows into a Bare Token its Orchard owns like this.
 *
 * Not memoised: a caller that asks often keeps the answer for its content (`Groves.groveTie` for
 * the game's registry).
 *
 * @param {Iterable<string>} ids every Token type id of the content
 * @param {(typeId: string) => object|null} lookup a type id's def
 * @returns {{ ownersOf: (typeId: string) => string[], needsGrove: (typeId: string) => boolean,
 *            isGrove: (typeId: string) => boolean }} `ownersOf` the grove types that own a type, in
 *          spawner order (frozen, the same array each ask, empty when none); `needsGrove` whether a
 *          type is what a regrow leaves behind; `isGrove` whether a spawner type is a grove
 */
export function groveTieOf(ids, lookup) {
    const owners = new Map();
    const groves = new Set();
    const leftBehind = new Set();
    const own = (typeId, groveId) => {
        let set = owners.get(typeId);
        if (!set) owners.set(typeId, (set = new Set()));
        set.add(groveId);
    };
    /** Every type a Token's life passes through from `startId` (its growths and its regrow), `startId` first. */
    const chainFrom = (startId) => {
        const out = [];
        const stack = [startId];
        while (stack.length) {
            const at = stack.pop();
            if (!at || out.includes(at)) continue;
            const step = lookup(at);
            if (!step) continue;
            out.push(at);
            if (regrows(step)) stack.push(respawnOf(step).into);
            if (typeof step.grows?.into === 'string') stack.push(step.grows.into.trim());
        }
        return out;
    };
    const all = [...ids];
    const spawnIdsOf = (def) => (Array.isArray(def?.spawner?.spawns) ? def.spawner.spawns : [])
        .map(s => (typeof s?.typeId === 'string' ? s.typeId.trim() : ''))
        .filter(Boolean);

    // ⚠️ The bridge (see above): the owners a refill names for itself.
    const gateOf = (def) => (respawnOf(def)?.mode === 'refill' ? respawnOf(def).needsNearby : NO_IDS);

    for (const id of all) {
        const def = lookup(id);
        if (regrows(def) && lookup(respawnOf(def).into)) leftBehind.add(respawnOf(def).into);
        for (const owner of gateOf(def)) own(id, owner);
        if (!def?.spawner || isEnemyDef(def)) continue;
        for (const spawnId of spawnIdsOf(def)) {
            const chain = chainFrom(spawnId);
            if (!chain.some(at => regrows(lookup(at)) || gateOf(lookup(at)).includes(id))) continue;
            groves.add(id);
            for (const at of chain) own(at, id);
        }
    }

    const lists = new Map([...owners].map(([typeId, set]) => [typeId, Object.freeze([...set])]));
    return Object.freeze({
        ownersOf: (typeId) => lists.get(typeId) || NO_IDS,
        needsGrove: (typeId) => leftBehind.has(typeId),
        isGrove: (typeId) => groves.has(typeId)
    });
}

/**
 * What a spawner charges for one spawn, as authored (`spawner.upkeep`), or nothing for a grove (a
 * Forest or an Orchard, `tie.isGrove` from {@link groveTieOf}): its seeds were paid once, to build it.
 */
export function spawnerUpkeepOf(def, tie, id = def?.id) {
    if (id && tie?.isGrove(id)) return [];
    return Array.isArray(def?.spawner?.upkeep) ? def.spawner.upkeep : [];
}
