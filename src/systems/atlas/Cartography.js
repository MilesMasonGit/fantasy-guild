// writing a Region from recipes: the preview and a Region's board

import { GameState } from '../../state/GameState.js';
import { tokenStartingUses, getTokenType } from '../../config/registries/tokenRegistry.js';
import { RETIRED_WATER_TOKENS } from '../../config/registries/fishingSpots.js';
import * as BoardState from '../board/BoardState.js';
import { ownersOf } from '../board/Groves.js';
import { matCap } from '../board/MatCap.js';
import { budget } from './Budget.js';
import { layout } from './Layout.js';
import { layoutOptions } from './layoutInputs.js';
import { nextSeed, seedFromText } from './seededRandom.js';

/**
 * Writing a Region from recipes (`Budget.js`'s shape), up to the moment `Atlas.settle` makes it real:
 * - {@link recipeOf}: an ingredient checked to be a recipe;
 * - {@link preview}: the Node Summary and the layout a seed gives, its trees laid as the groves that
 *   plant them ({@link withGroves});
 * - {@link regionBoard}: what a settled Region is made of.
 *
 * The world map's settling writes its Regions through here, and so do the dev tools. Nothing here
 * draws from `Math.random`: the seed comes from the caller or the guild's own ({@link previewSeed}).
 */

const RECIPE_KINDS = Object.freeze(['base']);

const isPlainObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Whether `value` is a recipe in `Budget.js`'s shape: an id and a kind it knows. */
export function isRecipe(value) {
    return isPlainObject(value) && typeof value.id === 'string' && value.id !== ''
        && RECIPE_KINDS.includes(value.kind);
}

function described(item) {
    if (typeof item === 'string') return `"${item}"`;
    if (isPlainObject(item)) return `an object with id ${JSON.stringify(item.id)} and kind ${JSON.stringify(item.kind)}`;
    return String(item);
}

/**
 * The ingredient as a recipe: a recipe comes back as it is, and an item id is refused like
 * anything else.
 *
 * @throws {TypeError} for anything that is not a recipe
 */
export function recipeOf(item) {
    if (isRecipe(item)) return item;
    throw new TypeError(`Atlas.recipeOf: ${described(item)} is not a map recipe `
        + '(a recipe is { id, kind: "base", ... }, see Budget.js)');
}

// ---------------------------------------------------------------------------
// The preview
// ---------------------------------------------------------------------------

/** Where the guild seed starts when the game has no creation stamp (a hand-built state). */
const FIRST_SEED_TEXT = 'guild';

const isSeed = (n) => Number.isInteger(n) && n >= 0 && n <= 0xFFFFFFFF;

/**
 * A fresh preview seed: the guild seed (`state.atlas.seed`) stepped by `nextSeed`, and kept. It
 * starts from the game's creation stamp, so two guilds see different layouts while a run of
 * previews replays exactly.
 */
export function previewSeed() {
    const state = GameState.state;
    const atlas = isPlainObject(state?.atlas) ? state.atlas : null;
    if (!atlas) return nextSeed(seedFromText(FIRST_SEED_TEXT));
    if (!isSeed(atlas.seed)) atlas.seed = seedFromText(String(state.meta?.createdAt ?? FIRST_SEED_TEXT));
    atlas.seed = nextSeed(atlas.seed);
    return atlas.seed;
}

/** The grove a map tree stands as: a Forest or Orchard that owns its type and plants it, or null. */
function groveOfShipped(typeId) {
    return ownersOf(typeId).find(id => getTokenType(id)?.spawner?.spawns?.some(s => s?.typeId === typeId)) || null;
}

function allowanceOfShipped(typeId) {
    const n = Math.floor(Number(getTokenType(typeId)?.spawner?.allowance));
    return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * A budget's trees as the Forests and Orchards they grow from: a map lays no tree a grove plants.
 * Each node entry of a tree a grove plants becomes that grove's: one grove for every grove and the
 * trees it plants (its allowance plus one), rounded up, so a place's one Apple Tree is an Orchard
 * and its ten Oak Trees two Oak Forests. Their trees grow in from them when the place is first
 * opened (`FirstOpening`). A tree no grove plants, and every camp, stays as it was; entries keep
 * their order. Pure and seedless, so the layout lays each grove with the room it plants into.
 *
 * @param {object|object[]} summary  a `Budget.budget()` result, or its entries
 * @param {{groveOf?: (typeId: string) => string|null, allowanceOf?: (groveId: string) => number}} [options]
 *   by default the game's Token types
 * @returns {object|object[]} the summary with those entries (the rest of it as it was), or the entries
 */
export function withGroves(summary, { groveOf = groveOfShipped, allowanceOf = allowanceOfShipped } = {}) {
    const entries = Array.isArray(summary) ? summary : (summary?.entries || []);
    const out = [];
    const groves = new Map();
    for (const entry of entries) {
        const grove = entry?.role === 'node' ? groveOf(entry.typeId) : null;
        if (!grove) {
            out.push(entry);
            continue;
        }
        let row = groves.get(grove);
        if (!row) {
            row = { entry: { ...entry, typeId: grove }, trees: 0 };
            groves.set(grove, row);
            out.push(row.entry);
        }
        row.trees += Math.max(0, Math.floor(entry.count) || 0);
    }
    for (const [grove, row] of groves) row.entry.count = Math.ceil(row.trees / (1 + allowanceOf(grove)));
    return Array.isArray(summary) ? out : { ...summary, entries: out };
}

function planOf(recipes, summary, seed) {
    const laying = withGroves(summary);
    const result = layout(laying, layoutOptions(laying, seed));
    return {
        seed: result.seed,
        recipes,
        ingredients: recipes.map(r => r.id),
        summary,
        layout: result,
        fits: result.unplaced.length === 0
    };
}

/**
 * What these ingredients would write: the Node Summary (`Budget.budget` under today's Token cap,
 * `MatCap.matCap()`) and its layout. Changes nothing but the guild seed, and that only when no
 * `seed` is given.
 *
 * @param {object[]} ingredients  the slots' ingredients, through {@link recipeOf}
 * @param {{seed?: number}} [options]  a seed to lay out with; else a fresh {@link previewSeed}
 * @returns {{seed: number, recipes: object[], ingredients: string[], summary: object,
 *   layout: object, fits: boolean}} `fits` is false when a Token found no legal spot
 *   (`layout.unplaced`): Settle refuses that layout, and a different seed may find room.
 */
export function preview(ingredients, { seed } = {}) {
    const recipes = (Array.isArray(ingredients) ? ingredients : []).map(recipeOf);
    const summary = budget(recipes, { cap: matCap() });
    return planOf(recipes, summary, Number.isFinite(seed) ? seed >>> 0 : previewSeed());
}

// ---------------------------------------------------------------------------
// What a settled Region is made of
// ---------------------------------------------------------------------------

/** A settled node's instance id: named after its Region, so no two Regions share one. */
export function fixtureId(regionId, index) {
    return `tok_${regionId}_${index}`;
}

/**
 * A settled layout as its Region's board, built off the mat: each node a `placed` instance with
 * the map's mark (`fixture`) and its starting charges, in layout order. The Hall is not on it: it
 * travels with the guild and lands where the Region's ground keeps it (`terrain.hall`), else at the
 * mat's centre. A retired fixed water an older world's cell still names
 * (`fishingSpots.RETIRED_WATER_TOKENS`) is left off.
 */
export function regionBoard(result, regionId) {
    const nodes = (result?.nodes || []).map((node, i) => ({ node, i }))
        .filter(({ node }) => !RETIRED_WATER_TOKENS.includes(node?.typeId));
    return BoardState.detachedBoard(nodes.map(({ node, i }) => {
        const instance = BoardState.createTokenInstance(
            node.typeId, tokenStartingUses(node.typeId), null, BoardState.ORIGIN.PLACED, fixtureId(regionId, i)
        );
        instance.fixture = true;
        return { instance, x: node.x, y: node.y };
    }));
}
