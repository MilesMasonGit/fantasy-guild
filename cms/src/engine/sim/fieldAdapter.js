/** Economic simulator: the field adapter. Tokens and Recipes describe the same idea (a work cycle that consumes items and produces others) in two vocabularies: skill is `config.skill` / `skill`, required level `config.skillRequired` / `levelRequirement`, cycle length `config.cycleTimeMs` / `durationMs`, and I/O is `config.outputs` + `config.inputs` / `outputs` + `inputs`. Every pass reads adapted entities only; no pass in `sim/` may contain `entity.config?.skillRequired ?? entity.levelRequirement`, because a field name is chosen here, once. Every pass in this directory is a pure function over data a caller hands in. */

import { catchPoolsOf, hasCatchPools, poolBites } from '../../../../src/config/registries/catchPools.js';
import { fishBait } from '../../../../src/config/registries/fishRules.js';
import { RETIRED_WATER_TOKENS } from '../../../../src/config/registries/fishingSpots.js';
import { cropTermsOf, fieldOf, stationKindOffers, chargesOf, isPlantingRecipe, plantTermsOf, returnsToFoundation } from '../../../../src/config/registries/tokenConstants.js';
import { stationSkillOf, stationKindOf } from '../../../../src/systems/effects/statements.js';
import { itemUseDropsOf, itemUseSourceId } from '../../../../src/config/registries/itemUse.js';

/** The Token kinds this simulator does not model, plus passives. Such a Token can never anchor an item, but if it has a work cycle it is still seen, as a deferred-scope Info row, so a passive producer is not silently forgotten. */
const DEFERRED_TOKEN_TYPES = Object.freeze([
    'passive',
    'buff',
    'manager',
    'market',
    'enemy',
    'spawner',
]);

/**
 * A Token's charges over one life: its `uses`, read for one that comes back through `tokenConstants.chargesOf` (which bridges a retired `endChance` to a count).
 * ⚠️ `uses` is the field; `charges` is never read. `tokenStartingUses` in `src/config/registries/tokenRegistry.js` is the game's only reader of the pool; the CMS cannot import it (it reads the game's registry singleton, not the CMS store), so the lifetime is worked out here from the same fields. Reading `charges` would not fail loudly, it would silently multiply some Tokens' lifetimes.
 */
export function liveCharges(def) {
    return chargesOf(def) ?? def?.uses ?? null;
}

/**
 * An output's expected quantity per successful roll.
 * ⚠️ Must agree with the runtime's `expectedOutputQuantity` in `tokenConstants.js`, `(min + max) / 2` over `outputRange`, or every band the simulator computes is quietly wrong; `EconSimTime.test.js` pins the agreement. Authored intent lives in `baseQty {min,max}` while `minQty`/`maxQty` are derived, so intent is preferred when present.
 */
export function expectedQuantity(output) {
    const range = quantityRange(output);
    return (range.min + range.max) / 2;
}

/** `{ min, max }` for an output, intent first, tolerating an inverted range. */
export function quantityRange(output) {
    const base = output?.baseQty;
    const fallback = output?.quantity ?? 1;
    const min = base?.min ?? output?.minQty ?? fallback;
    const max = base?.max ?? output?.maxQty ?? fallback;
    return min <= max ? { min, max } : { min: max, max: min };
}

/**
 * An output's authored drop chance, as a percentage. `chance` is a derived field, so once the tuning pass has turned one it holds the simulator's answer; `baseChance` is the authored intent that keeps a tuned chance re-derivable.
 * ⚠️ `writeBack.js` seeds `baseChance` the first time it tunes an output's chance and never otherwise, so untouched content keeps its original shape.
 */
function authoredChance(output) {
    if (Number.isFinite(output?.baseChance)) return output.baseChance;
    return Number.isFinite(output?.chance) ? output.chance : 100;
}

/**
 * One normalised output entry. `chance` is a fraction; `chancePercent` is authored.
 * ⚠️ On a pinned record (`sim.outputsPinned`) the chance is the one written: the write-back keeps it, so a `baseChance` an earlier tuning left behind would price a chance the game never rolls.
 */
function adaptOutput(output, pinned = false) {
    const { min, max } = quantityRange(output);
    const percent = pinned ? (Number.isFinite(output?.chance) ? output.chance : 100) : authoredChance(output);
    const avgQty = expectedQuantity(output);
    const chance = percent / 100;
    const itemId = output?.itemId ?? null;
    return Object.freeze({
        itemId,
        chancePercent: percent,
        chance,
        minQty: min,
        maxQty: max,
        avgQty,
        // Units produced per cycle, in expectation; this is the pricing pass's abundance.
        abundance: avgQty * chance,
        variable: output?.variable === true,
        anchor: output?.anchor === true,
    });
}

function adaptInput(input) {
    const itemId = input?.itemId ?? null;
    return Object.freeze({
        itemId,
        quantity: Number.isFinite(input?.quantity) ? input.quantity : 1,
    });
}

function adaptCommon({ id, name, kind, skill, level, cycleTimeMs, xp, inputs, outputs, sim, downcycle, rarity, tokenType, charges }) {
    const outputsPinned = sim?.outputsPinned === true;
    const adaptedOutputs = Object.freeze((outputs || []).map((o) => adaptOutput(o, outputsPinned)));
    const adaptedInputs = Object.freeze((inputs || []).map((i) => adaptInput(i)));
    return Object.freeze({
        id,
        name: name ?? id,
        kind,
        skill: skill ?? null,
        // A Token with no `skillRequired` is a level-1 Token (the same reading
        // `tempoBands.levelScale` takes).
        level: Number.isFinite(level) && level >= 1 ? level : 1,
        authoredCycleTimeMs: Number.isFinite(cycleTimeMs) ? cycleTimeMs : null,
        authoredXp: Number.isFinite(xp) ? xp : null,
        inputs: adaptedInputs,
        outputs: adaptedOutputs,
        tempo: sim?.tempo ?? null,
        purpose: sim?.purpose ?? null,
        xpPinned: sim?.xpPinned === true,
        timePinned: sim?.timePinned === true,
        outputsPinned,
        downcycle: downcycle === true,
        rarity: rarity ?? null,
        tokenType: tokenType ?? null,
        charges,
    });
}

/**
 * A retired fixed water (`fishingSpots.RETIRED_WATER_TOKENS`) the data still holds until a pack
 * deletes it: the game never loads it, so it keeps the pricing it had (its no-bait pools, no Bait
 * input) and a Recalculate moves no value for it.
 */
function retiredPricing(def) {
    return RETIRED_WATER_TOKENS.includes(def?.id);
}

/** A water Token's pools that catch anything (`catchPools.poolBites`): a Bait, or a free Trap. */
function bitingPools(def) {
    return catchPoolsOf(def).filter(poolBites);
}

/**
 * A water Token's work as Outputs: one catch a cycle from its pools that bite, each fish at its
 * share. Several pools (a rod's and a Trap's) share the cycles evenly, so a fish in both counts once
 * at its average share. A pool that never bites (a rod's with no Bait) is left out.
 * ⚠️ The catch replaces the Token's Outputs in the game, so its authored `config.outputs` are never
 * read here, and `writeBack.applyTokenResults` never writes them.
 */
function waterOutputs(def) {
    const pools = retiredPricing(def) ? catchPoolsOf(def).filter(p => !p.bait) : bitingPools(def);
    const shares = new Map();
    for (const pool of pools) {
        const total = pool.catches.reduce((s, c) => s + c.weight, 0);
        for (const c of pool.catches) shares.set(c.itemId, (shares.get(c.itemId) || 0) + c.weight * 100 / total);
    }
    return [...shares].map(([itemId, percent]) => ({ itemId, chance: percent / pools.length, minQty: 1, maxQty: 1 }));
}

/**
 * A water Token's Bait as Inputs, so a fish's price includes the Bait it spent: each pool's
 * Bait at the average its fish ask (`fishRules.fishBait`, weighted as they bite), the pools sharing
 * the cycles as in {@link waterOutputs}. A plain tool's: no tool's saving is counted.
 */
function waterInputs(def, items = {}) {
    if (retiredPricing(def)) return [];
    const pools = bitingPools(def);
    const perBait = new Map();
    for (const pool of pools) {
        if (!pool.bait) continue;
        const total = pool.catches.reduce((s, c) => s + c.weight, 0);
        const amount = pool.catches.reduce((s, c) => s + c.weight * fishBait(items?.[c.itemId]), 0) / total;
        perBait.set(pool.bait, (perBait.get(pool.bait) || 0) + amount / pools.length);
    }
    return [...perBait].filter(([, quantity]) => quantity > 0).map(([itemId, quantity]) => ({ itemId, quantity: Math.round(quantity * 1e6) / 1e6 }));
}

/**
 * The seeds one harvest of a Field planted on Farmland pays (`Planting.js`): its planting's seeds over
 * its charges, as one planting gives that many harvests before it is Farmland again. Null for a Token
 * that does not turn back into its Farmland: one that stays once grown is planted once and priced as found.
 * ⚠️ As a crop's: the growing is waiting, which the simulator does not value, and Abundance in reach is not counted.
 */
function plantedInputs(def, seeds) {
    const charges = liveCharges(def);
    if (!seeds || !returnsToFoundation(def) || !(charges > 0)) return null;
    return seeds.map(s => ({ itemId: s.itemId, quantity: s.quantity / charges }));
}

/**
 * `items`: the item catalogue, by id, that a water's fish and Bait are read from. `seeds`: the seeds of
 * the planting that grows this Token on Farmland, if one does (`plantedSeedsOf`).
 */
export function adaptToken(def, id = def?.id, items = {}, seeds = null) {
    const water = hasCatchPools(def);
    const own = water ? [...(def?.config?.inputs || []), ...waterInputs(def, items)] : def?.config?.inputs;
    const planted = plantedInputs(def, seeds);
    return adaptCommon({
        id,
        name: def?.name,
        kind: 'token',
        skill: def?.config?.skill,
        level: def?.config?.skillRequired,
        cycleTimeMs: def?.config?.cycleTimeMs,
        xp: def?.config?.xp,
        inputs: planted ? [...(own || []), ...planted] : own,
        outputs: water ? waterOutputs(def) : def?.config?.outputs,
        sim: def?.sim,
        // Tokens have no downcycle concept today; the field is read anyway so
        // one shape serves both kinds.
        downcycle: def?.downcycle,
        rarity: def?.rarity,
        tokenType: def?.tokenType,
        charges: liveCharges(def),
    });
}

/**
 * A crop's inputs as one harvest cycle pays them: its seed (`cropTermsOf(...).seeds`, what one sowing
 * costs) divided by its harvests, since a ripe Field is harvested that many times per sowing.
 * ⚠️ `crop.growMs` is not read: the harvest cycle is `durationMs`, and growing is waiting, which the
 * simulator does not value (as with any other timed growth). A Crop Load bonus in reach (a Composter)
 * is not counted either: the harvests are the crop's own.
 */
function cropInputs(def) {
    const { seeds, harvests } = cropTermsOf(def);
    return seeds.map(s => ({ itemId: s.itemId, quantity: s.quantity / harvests }));
}

/** `crop`: whether this recipe is grown on a Field (see `cropRecipeIds`). */
export function adaptRecipe(def, id = def?.id, crop = false) {
    return adaptCommon({
        id,
        name: def?.name,
        kind: 'recipe',
        skill: def?.skill,
        level: def?.levelRequirement,
        cycleTimeMs: def?.durationMs,
        xp: def?.xp,
        inputs: crop ? cropInputs(def) : def?.inputs,
        outputs: def?.outputs,
        sim: def?.sim,
        downcycle: def?.downcycle,
        // Recipes carry no rarity. See `rarityRank` in `anchorPass.js` for how
        // the tie-break handles that.
        rarity: null,
        tokenType: null,
        charges: null,
    });
}

/**
 * An item's Use as a source (`kind: 'use'`): one copy of the item in, its drops out, read with the
 * game's own rule (`itemUse.itemUseDropsOf`), so the drops priced are the drops the Bank rolls.
 * ⚠️ It has no skill, level, cycle, Tempo or Purpose: a Use takes no hero and no time, so no pass
 * times, tunes or pays it, and its `level` is null. Where a level is wanted (the anchor election, a
 * band) it is the level its item is first had at (the ANCHOR pass's `useLevels`).
 */
function adaptUse(def, itemId = def?.id) {
    const drops = itemUseDropsOf(def);
    if (!drops.length || !itemId) return null;
    return Object.freeze({
        id: itemUseSourceId(itemId),
        name: `${def?.name ?? itemId} (Use)`,
        kind: 'use',
        usedItemId: itemId,
        skill: null,
        level: null,
        authoredCycleTimeMs: null,
        authoredXp: null,
        inputs: Object.freeze([adaptInput({ itemId, quantity: 1 })]),
        // Pinned: the drops are authored and rolled as written; nothing moves them.
        outputs: Object.freeze(drops.map((d) => adaptOutput(d, true))),
        tempo: null,
        purpose: null,
        xpPinned: false,
        timePinned: false,
        outputsPinned: true,
        downcycle: false,
        rarity: null,
        tokenType: null,
        charges: null,
    });
}

/** Accept either a keyed object or an array of records, and yield `[id, def]`. */
function entries(collection) {
    if (!collection) return [];
    if (Array.isArray(collection)) return collection.map((def, i) => [def?.id ?? String(i), def]);
    return Object.entries(collection);
}

/**
 * The recipes grown on a Field: each one a Field Token in the corpus offers (its `Works as` skill,
 * its station kind, never a building recipe, as the game's `recipesForToken` reads them), and each
 * one with a `crop` block of its own, whose author meant it as a crop.
 * ⚠️ Tokens must be expanded (their rules resolved), as Recalculate hands them in: a Field's station
 * skill is one of its rules.
 */
function cropRecipeIds(tokens, recipes) {
    const fields = entries(tokens).map(([, def]) => def).filter(def => fieldOf(def) && stationSkillOf(def));
    const ids = new Set();
    for (const [key, def] of entries(recipes)) {
        if (!def) continue;
        const id = def.id ?? key;
        if (def.crop && typeof def.crop === 'object' && !Array.isArray(def.crop)) { ids.add(id); continue; }
        if (Array.isArray(def.foundationKinds) && def.foundationKinds.length) continue;
        if (fields.some(f => stationSkillOf(f) === def.skill && stationKindOffers(stationKindOf(f), def))) ids.add(id);
    }
    return ids;
}

/**
 * The seeds each Token a planting grows is planted with, by Token id: the first planting by id that
 * grows it, when several do. A planting itself makes no item, so it is inert to the passes.
 */
function plantedSeedsOf(recipes) {
    const out = new Map();
    const plantings = entries(recipes).map(([key, def]) => [def?.id ?? key, def]).filter(([, def]) => isPlantingRecipe(def))
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    for (const [, def] of plantings) {
        const { tokenId, seeds } = plantTermsOf(def);
        if (tokenId && seeds.length && !out.has(tokenId)) out.set(tokenId, seeds);
    }
    return out;
}

/** Adapt a whole corpus. Returns entities sorted by id: every later pass iterates this array, and a stable order is what makes two runs byte-identical. */
export function adaptCorpus({ tokens, recipes, items = {} } = {}) {
    const crops = cropRecipeIds(tokens, recipes);
    const planted = plantedSeedsOf(recipes);
    const adapted = [
        ...entries(tokens).map(([id, def]) => adaptToken(def, def?.id ?? id, items, planted.get(def?.id ?? id) ?? null)),
        ...entries(recipes).map(([id, def]) => adaptRecipe(def, def?.id ?? id, crops.has(def?.id ?? id))),
        ...entries(items).map(([id, def]) => adaptUse(def, def?.id ?? id)).filter(Boolean),
    ];
    adapted.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return adapted;
}

/**
 * Has this entity a work cycle at all?
 * ⚠️ Inert is not the same as untagged. Inert (`config: null`, or a config that produces nothing) has nothing to tag, so it is skipped silently; filing a row for each would bury every real row under permanent noise. Untagged is a real producer with no `sim.tempo` / `sim.purpose`: you forgot, and it files exactly one Info row (see `tempoPass.js`).
 */
export function isInert(entity) {
    if (!entity) return true;
    if (!entity.outputs || entity.outputs.length === 0) return true;
    return !entity.outputs.some(o => o.itemId);
}

/** Is this a Token kind the simulator does not model? (Never anchors.) */
export function isDeferredKind(entity) {
    return entity?.kind === 'token' && DEFERRED_TOKEN_TYPES.includes(entity.tokenType);
}

/** A producer with no Tempo/Purpose tags — "you forgot", not "nothing to tag". */
export function isUntagged(entity) {
    return !entity?.tempo || !entity?.purpose;
}
