// what the item editor suggests for an item's loot links: its next tier (Transmute) and the recipe that refines it (Refine)

import { catchItemIds, baitItemIds } from '../../../src/config/registries/catchPools.js';
import { fishLevel } from '../../../src/config/registries/fishRules.js';
import { refineProblemOf } from '../../../src/config/registries/lootLinks.js';

/**
 * Neither link is derived by the game: the content agent sets each in the CMS (design note §3, measured
 * over the data: no rule gets every item right). The editor offers one suggestion for each, which the
 * author confirms or ignores:
 *
 * - **Next tier**: among the items gathered in the same skill (a node's sure lines, a water's catches,
 *   a Field's crop), with the same tags, the one first gathered at the next level up. Several at that
 *   level, or none, is no suggestion: the author's call.
 * - **Refined by**: the lowest-level recipe whose first input is the item and that can refine it
 *   (`lootLinks.refineProblemOf`: not a build, crop or offering; it consumes the item; its first output
 *   an item made every time), never one making a fishing Bait. Marked when it takes other items too:
 *   Refine skips them (the owner's ruling), so a dish or a potion is rarely meant.
 *
 * Pure: the caller hands in the workspace's collections (recipes as the store's skill-keyed pools).
 */

const asList = (collection) => (Array.isArray(collection) ? collection : Object.values(collection || {}));
const isEnemy = (def) => def?.enemy?.level != null;
const sameTags = (a, b) => {
    const x = new Set(Array.isArray(a) ? a : []);
    const y = new Set(Array.isArray(b) ? b : []);
    return x.size === y.size && [...x].every(t => y.has(t));
};

/** Every recipe in the store's pools, each with its skill. */
export function recipesOfPools(recipePools) {
    const out = [];
    for (const [skill, pool] of Object.entries(recipePools || {})) {
        for (const recipe of pool || []) if (recipe?.id) out.push({ ...recipe, skill: recipe.skill || skill });
    }
    return out;
}

/** Where gathering gives each item for sure, `Map<itemId, Map<skill, lowest level>>`. */
function gatheredLevels(tokens, items, recipes) {
    const levels = new Map();
    const add = (itemId, skill, level) => {
        if (!itemId || !skill) return;
        if (!levels.has(itemId)) levels.set(itemId, new Map());
        const bySkill = levels.get(itemId);
        if (!(bySkill.get(skill) <= level)) bySkill.set(skill, level);
    };
    for (const def of asList(tokens)) {
        if (!def || isEnemy(def)) continue;
        const skill = def.config?.skill;
        const level = Math.max(1, Number(def.config?.skillRequired) || 1);
        for (const line of asList(def.config?.outputs)) if ((line?.chance ?? 100) >= 100) add(line?.itemId, skill, level);
        for (const itemId of catchItemIds(def)) add(itemId, skill, fishLevel(items?.[itemId], level));
    }
    for (const recipe of recipes) {
        if (!recipe?.crop) continue;
        const level = Math.max(1, Number(recipe.levelRequirement) || 1);
        for (const line of asList(recipe.outputs)) if ((line?.chance ?? 100) >= 100) add(line?.itemId, recipe.skill, level);
    }
    return levels;
}

/**
 * The next tier the editor suggests for item `itemId`: `{ itemId, skill, level }`, or
 * `{ itemId: null, why, choices? }` when it has none: `'not-gathered'`, `'top'` (nothing further up),
 * or `'several'` (more than one at the next level up, listed in `choices`).
 */
export function proposeNextTier(itemId, { tokens = {}, items = {}, recipePools = {} } = {}) {
    const levels = gatheredLevels(tokens, items, recipesOfPools(recipePools));
    const own = levels.get(itemId);
    if (!own?.size) return { itemId: null, why: 'not-gathered' };
    const [skill, level] = [...own.entries()].sort((a, b) => a[1] - b[1])[0];
    let best = Infinity;
    let choices = [];
    for (const [otherId, bySkill] of levels) {
        if (otherId === itemId || !bySkill.has(skill) || !items?.[otherId]) continue;
        if (!sameTags(items[otherId]?.tags, items?.[itemId]?.tags)) continue;
        const at = bySkill.get(skill);
        if (!(at > level)) continue;
        if (at < best) { best = at; choices = [otherId]; } else if (at === best) choices.push(otherId);
    }
    if (!choices.length) return { itemId: null, why: 'top' };
    if (choices.length > 1) return { itemId: null, why: 'several', choices };
    return { itemId: choices[0], skill, level: best };
}

/** The recipes that can refine item `itemId`, as the game reads them, in pool order. */
export function refiningRecipesOf(itemId, recipePools = {}) {
    return recipesOfPools(recipePools).filter(recipe => !refineProblemOf(itemId, recipe));
}

/**
 * The recipe the editor suggests to refine item `itemId`: `{ recipeId, otherInputs }` (the other items
 * it takes, which Refine skips), or null when none fits.
 */
export function proposeRefinedBy(itemId, { tokens = {}, recipePools = {} } = {}) {
    const baits = new Set(asList(tokens).flatMap(def => baitItemIds(def)));
    let best = null;
    for (const recipe of refiningRecipesOf(itemId, recipePools)) {
        if (recipe.inputs?.[0]?.itemId !== itemId) continue;
        if (baits.has(recipe.outputs?.[0]?.itemId)) continue;
        const level = Math.max(1, Number(recipe.levelRequirement) || 1);
        if (!best || level < best.level) best = { recipe, level };
    }
    if (!best) return null;
    const otherInputs = (best.recipe.inputs || []).slice(1).map(i => i?.itemId).filter(Boolean);
    return { recipeId: best.recipe.id, otherInputs };
}
