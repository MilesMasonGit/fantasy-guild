// what Farmland holds: the crop growing in it, and the Field that goes back to it

import { getTokenType, registryVersion } from '../../config/registries/tokenRegistry.js';
import { recipesForToken, recipePoolsVersion } from '../../config/registries/recipePoolRegistry.js';
import { plantTermsOf, returnsToFoundation } from '../../config/registries/tokenConstants.js';
import { growTimeOf } from './TileModifiers.js';

/**
 * The reads of planting (`Planting.js` holds the actions), kept apart so the work checks, the
 * respawn rules and the recipe picks can ask them without importing what a planting does.
 *
 * A Foundation is **growing** while it holds `instance.growing = { recipeId, seeds }`: a planting
 * recipe of its own pool (`tokenConstants.plantTermsOf`) whose Token still exists, and the seeds the
 * pick took. Its clock is `clocks.plantMs` (`TimedChanges`' `planting` row). A recipe gone from its
 * pool, or a Token gone from the content, reads as not growing (empty Farmland, its seeds lost) but
 * stays in the save, so content that comes back with its id finds it growing again.
 */

/** The clock a growing Foundation counts on, in `instance.clocks`. */
export const CLOCK = 'plantMs';

/**
 * Each Foundation type's planting recipes by id, kept for the Token registry's version and the
 * recipe pools'. ⚠️ Asked by the work checks of every Token on every tick: a filter over every recipe
 * each time would cost more than the answer.
 */
let plantings = { version: -1, pools: -1, byDef: new WeakMap() };

const NO_PLANTINGS = new Map();

/** A Foundation type's planting recipes, by recipe id (empty for any other Token). */
export function plantingRecipesOf(def) {
    if (!def?.foundation) return NO_PLANTINGS;
    const version = registryVersion();
    const pools = recipePoolsVersion();
    if (plantings.version !== version || plantings.pools !== pools) plantings = { version, pools, byDef: new WeakMap() };
    let byId = plantings.byDef.get(def);
    if (!byId) {
        byId = new Map(recipesForToken(def).filter(r => plantTermsOf(r)).map(r => [r.id, r]));
        plantings.byDef.set(def, byId);
    }
    return byId;
}

/** Whether a Foundation type offers anything to plant. */
export function plantsOn(def) {
    return plantingRecipesOf(def).size > 0;
}

/** A planting recipe this Foundation type offers, by id, or null. */
export function plantingRecipe(def, recipeId) {
    return recipeId ? plantingRecipesOf(def).get(recipeId) || null : null;
}

/** The recipe a Foundation is growing, or null when it grows nothing that can still become a Token. */
export function growingRecipe(instance, def = getTokenType(instance?.typeId)) {
    const growing = instance?.growing;
    if (!growing || typeof growing !== 'object') return null;
    const recipe = plantingRecipe(def, growing.recipeId);
    const typeId = plantTermsOf(recipe)?.tokenId;
    return typeId && getTokenType(typeId) ? recipe : null;
}

/** Whether a Foundation is growing a planting recipe ({@link growingRecipe}). */
export function isGrowing(instance, def) {
    return instance?.growing != null && growingRecipe(instance, def ?? getTokenType(instance.typeId)) != null;
}

/**
 * How long the crop in a growing Foundation takes: its recipe's `plant.growMs` with the Grow Time that
 * reaches the Foundation, narrowed to the recipe's skill, floored (`TileModifiers.growTimeOf`). 0 when
 * it grows nothing.
 */
export function growMsOf(instance, def = getTokenType(instance?.typeId)) {
    const recipe = growingRecipe(instance, def);
    if (!recipe) return 0;
    return growTimeOf(instance, plantTermsOf(recipe).growMs, typeof recipe.skill === 'string' && recipe.skill ? recipe.skill : null);
}

const NO_SEEDS = Object.freeze([]);

/** The seeds a growing Foundation took when it was picked (`[{ itemId, quantity }]`): what clearing it loses. */
export function seedsIn(instance) {
    const seeds = instance?.growing?.seeds;
    return Array.isArray(seeds) ? seeds : NO_SEEDS;
}

/**
 * A growing Foundation's way to its Token, for the countdown and the card: `{ recipeId, typeId,
 * seeds, inMs, totalMs }`, `totalMs` the whole growth as sped up. Null unless it is growing.
 */
export function nextGrowing(instance) {
    const def = getTokenType(instance?.typeId);
    const recipe = growingRecipe(instance, def);
    if (!recipe) return null;
    const totalMs = growMsOf(instance, def);
    const clockMs = Number(instance.clocks?.[CLOCK]) || 0;
    return {
        recipeId: recipe.id, typeId: plantTermsOf(recipe).tokenId, seeds: seedsIn(instance),
        inMs: Math.max(0, totalMs - clockMs), totalMs
    };
}

/**
 * The Foundation type a Token stands on (`instance.builtOn`), or null when it stands on none that
 * the content still has as a Foundation.
 */
export function foundationUnder(instance) {
    const typeId = instance?.builtOn;
    if (typeof typeId !== 'string' || !typeId) return null;
    return getTokenType(typeId)?.foundation ? typeId : null;
}

/**
 * Whether this Token goes back to its Foundation when its charges run out: its type says so
 * (`returnsToFoundation`) and it stands on one ({@link foundationUnder}). A wild one does not.
 */
export function returnsHome(instance, def = getTokenType(instance?.typeId)) {
    return returnsToFoundation(def) && foundationUnder(instance) != null;
}

/**
 * Whether clearing this Token gives back the Foundation it stands on: it was grown there
 * (`instance.planted`), or that Foundation offers planting. A building on a Wood Foundation, and
 * one raised by Construction on a Foundation that plants nothing, leaves nothing behind, as before.
 */
export function clearsToFoundation(instance) {
    const typeId = foundationUnder(instance);
    if (!typeId) return false;
    return instance.planted != null || plantsOn(getTokenType(typeId));
}
