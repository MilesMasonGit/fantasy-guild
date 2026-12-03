// an item's loot links: the item Transmute turns it into, and the recipe Refine makes it by

import { expectedOutputQuantity } from './tokenConstants.js';

/**
 * Two item fields the content agent sets in the CMS: `nextTier`, the item a work cycle's line of this
 * item lands as on a Transmute, and `refinedBy`, the recipe whose first output it lands as under
 * Refine. An item with neither is never transmuted or refined, and draws nothing.
 */
export const LOOT_LINK_FIELDS = Object.freeze({ NEXT_TIER: 'nextTier', REFINED_BY: 'refinedBy' });

const idOf = (value) => (typeof value === 'string' && value.trim() ? value : null);

/** The item `def` turns into on a Transmute, or null. */
export function nextTierOf(def) {
    return idOf(def?.[LOOT_LINK_FIELDS.NEXT_TIER]);
}

/** The id of the recipe `def` is refined by, or null. */
export function refinedByOf(def) {
    return idOf(def?.[LOOT_LINK_FIELDS.REFINED_BY]);
}

/** Why `recipe` cannot refine. */
export const REFINE_PROBLEM = Object.freeze({
    BUILD: 'build', CROP: 'crop', OFFERING: 'offering', NOT_CONSUMED: 'not-consumed', NO_SURE_ITEM: 'no-sure-item'
});

const isBuild = (recipe) => (Array.isArray(recipe?.foundationKinds) && recipe.foundationKinds.length > 0)
    || (Array.isArray(recipe?.outputs) && recipe.outputs.some(o => o?.tokenId));

/** How many of `itemId` one run of `recipe` consumes, or 0. */
function consumedPerRun(itemId, recipe) {
    const input = (Array.isArray(recipe?.inputs) ? recipe.inputs : []).find(i => i?.itemId === itemId);
    if (!input) return 0;
    const quantity = Number(input.quantity ?? 1);
    return quantity > 0 ? quantity : 0;
}

/**
 * Why `recipe` cannot refine `itemId` ({@link REFINE_PROBLEM}), or null when it can: a build, a crop
 * or an offering makes no item from it; it must consume the item, and its first output must be an
 * item made every time.
 */
export function refineProblemOf(itemId, recipe) {
    if (isBuild(recipe)) return REFINE_PROBLEM.BUILD;
    if (recipe?.crop) return REFINE_PROBLEM.CROP;
    if (recipe?.offering) return REFINE_PROBLEM.OFFERING;
    if (!consumedPerRun(itemId, recipe)) return REFINE_PROBLEM.NOT_CONSUMED;
    const first = Array.isArray(recipe?.outputs) ? recipe.outputs[0] : null;
    if (!first?.itemId || (first.chance ?? 100) < 100) return REFINE_PROBLEM.NO_SURE_ITEM;
    return null;
}

/**
 * What one `itemId` lands as under Refine by `recipe`: `{ itemId, perUnit }`, its first output on
 * average over how many of the item a run consumes (2 Copper Ore : 1 Copper Ingot is 0.5). Null when
 * the recipe cannot refine it ({@link refineProblemOf}).
 */
export function refineYieldOf(itemId, recipe) {
    if (refineProblemOf(itemId, recipe)) return null;
    const first = recipe.outputs[0];
    return { itemId: first.itemId, perUnit: expectedOutputQuantity(first) / consumedPerRun(itemId, recipe) };
}
