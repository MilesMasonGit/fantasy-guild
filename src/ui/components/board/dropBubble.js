import { getTokenType } from '../../../config/registries/tokenRegistry.js';
import { enemyProfileOf } from '../../../config/registries/enemyProfile.js';
import { campOf } from '../../../config/registries/tokenConstants.js';
import { poolBites } from '../../../config/registries/catchPools.js';
import { EFFECT_TYPES } from '../../../systems/effects/constants.js';
import * as BoardState from '../../../systems/board/BoardState.js';
import * as Fields from '../../../systems/board/Fields.js';
import * as Fishing from '../../../systems/board/Fishing.js';
import { isHideout } from '../../../systems/board/Hideouts.js';
import { isLaboratory } from '../../../systems/board/Laboratories.js';
import { resolveAxis } from '../../../systems/board/TileModifiers.js';

/**
 * The one item a producing Token shows in its hover frame: what the player will mostly get from
 * it (docs/active/concept_polish_pass.md §1). The card's Loot lists the same drops in the same
 * order, most likely first (`tokenCard.js`), so the bubble is always its top row.
 * - "Most likely" is the drop's chance; on a tie the anchored output, then the authored order.
 *   Quantity never counts: a 100 % drop of 1 beats a 20 % drop of 5.
 * - Only the base drops count: never the rare table, never a hero's bonus drops, never a Token
 *   (a building, a Stump).
 * - A water: the most likely catch for the hero on it, as the engine weighs it; with nobody on it
 *   (or a hero whose hands catch nothing here), the most likely catch of the first pool that bites
 *   where it stands, in the order its card lists them.
 * - None on an enemy, a spawner, a camp, a Hideout (a thief's camp: its takings are the robbed
 *   camp's), a Laboratory, a Foundation, or a station or Field with nothing chosen.
 */

const chanceOf = (o) => (o?.chance == null ? 100 : Math.max(0, Number(o.chance) || 0));

/** Item outputs (a currency output pays nothing), most likely first. A stable sort keeps authored order on ties. */
export function byLikelihood(outputs) {
    return (Array.isArray(outputs) ? outputs : [])
        .filter(o => o?.itemId && !o.currency)
        .map((o, i) => ({ o, i }))
        .sort((a, b) => (chanceOf(b.o) - chanceOf(a.o)) || ((b.o.anchor ? 1 : 0) - (a.o.anchor ? 1 : 0)) || (a.i - b.i))
        .map(({ o }) => o);
}

/** The most likely item among `outputs`, or null with none that can drop. */
export function mostLikelyDrop(outputs) {
    const top = byLikelihood(outputs).find(o => chanceOf(o) > 0);
    return top ? top.itemId : null;
}

/** The heaviest catch of a weighted pool (`weightOf` its live weight), or null. */
function heaviestCatch(catches, weightOf = (c) => c.weight) {
    let best = null;
    let most = 0;
    for (const c of Array.isArray(catches) ? catches : []) {
        const w = Math.max(0, Number(weightOf(c)) || 0);
        if (c?.itemId && w > most) { best = c.itemId; most = w; }
    }
    return best;
}

/**
 * The first pool that bites in the order a water's card lists its pools: grouped by tool, the
 * tools in the order they first appear, each tool's pools in their own order.
 */
function firstBitingShown(pools) {
    const list = Array.isArray(pools) ? pools : [];
    const tools = [...new Set(list.map(p => p.tool))];
    for (const tool of tools) {
        const pool = list.find(p => p.tool === tool && poolBites(p));
        if (pool) return pool;
    }
    return null;
}

/** Whether a Token never shows a drop bubble, whatever it is authored to make. */
export function showsNoDrop(def) {
    return !def || !!enemyProfileOf(def) || !!def.spawner || !!campOf(def) || !!def.foundation
        || isHideout(def) || isLaboratory(def);
}

/** The live reads, each swappable in a test. */
export const LIVE_DROP_READERS = Object.freeze({
    instanceOf: BoardState.getTokenById,
    workerOf: BoardState.workerOf,
    fieldCrop: Fields.cropOf,
    isWater: Fishing.isWater,
    fishingOf: Fishing.fishingOf,
    poolsHere: Fishing.poolsHere,
    catchWeight: (instanceId, itemId, weight) => resolveAxis(instanceId, EFFECT_TYPES.CATCH_WEIGHT, weight, itemId)
});

/**
 * The drop bubble's item id for Token `instanceId` of type `typeId`, or null for none. `gear` is
 * the one `MatToken` builds (a station's or Field's chosen recipe rides on it); a Token with no
 * gear is read as a plain node, by its own outputs, as its card reads it.
 */
export function dropBubbleOf(instanceId, typeId, gear = null, readers = LIVE_DROP_READERS) {
    const def = getTokenType(typeId);
    if (showsNoDrop(def) || gear?.isFoundation || gear?.isHideout || gear?.isLaboratory) return null;
    const instance = instanceId ? readers.instanceOf(instanceId) : null;

    if (readers.isWater(def)) {
        const heroId = instance ? readers.workerOf(instanceId) : null;
        const plan = heroId ? readers.fishingOf(def, heroId, instance) : null;
        if (plan) return heaviestCatch(plan.catches, (c) => readers.catchWeight(instanceId, c.itemId, c.weight));
        const pool = firstBitingShown(readers.poolsHere(def, instance));
        return pool ? heaviestCatch(pool.catches) : null;
    }
    if (gear?.show) {
        // A Field shows the crop in the ground, else the one it sows next, as its card does.
        const recipe = gear.isField ? (instance ? readers.fieldCrop(instance, def) : null) : gear.recipe;
        return recipe ? mostLikelyDrop(recipe.outputs) : null;
    }
    return mostLikelyDrop(def.config?.outputs);
}
