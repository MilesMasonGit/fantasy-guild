// writing a Region from recipes: the preview and a Region's board

import { GameState } from '../../state/GameState.js';
import { tokenStartingUses, getTokenType } from '../../config/registries/tokenRegistry.js';
import { RETIRED_WATER_TOKENS } from '../../config/registries/fishingSpots.js';
import * as BoardState from '../board/BoardState.js';
import { ownersOf } from '../board/Groves.js';
import { reachRadius } from '../board/nearby.js';
import { matCap } from '../board/MatCap.js';
import { budget } from './Budget.js';
import { layout } from './Layout.js';
import { layoutOptions } from './layoutInputs.js';
import { nextSeed, seedFromText } from './seededRandom.js';

/**
 * Writing a Region from recipes (`Budget.js`'s shape), up to the moment `Atlas.settle` makes it real:
 * - {@link recipeOf}: an ingredient checked to be a recipe;
 * - {@link preview}: the Node Summary and the layout a seed gives;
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
 * A layout's trees as the Forests and Orchards they grow from: a map lays no tree a grove plants.
 * A pure pass over the layout's nodes. The trees of one species that stand in a clump (each within
 * `reach` of another, chained) stand as that species' grove, on the clump's middle tree; a clump
 * with room for more than one grove and the trees each plants (its allowance plus one) stands as
 * that many, spread over it. A tree standing alone is left to its species' groves, unless its
 * species has no clump, when all its trees are one clump (a place's one Apple Tree is an Orchard).
 * The other trees are not laid: their places are the room the groves plant into once the place is
 * settled. A tree no grove plants is laid as it is. Coordinates and order never move, so the pass
 * keeps the layout's determinism and its ground; a grove takes a tree's spot, the two being the
 * same size.
 *
 * @param {object[]} nodes  the layout's nodes, `{ typeId, x, y, ... }`, in its order
 * @param {{reach: number, groveOf?: (typeId: string) => string|null,
 *   allowanceOf?: (groveId: string) => number}} options  by default the game's Token types
 * @returns {object[]} copies of the nodes kept, a grove's with its type
 */
export function mapForests(nodes, { reach, groveOf = groveOfShipped, allowanceOf = allowanceOfShipped }) {
    const list = Array.isArray(nodes) ? nodes : [];
    const reachSq = reach * reach;
    const dSq = (i, j) => (list[i].x - list[j].x) ** 2 + (list[i].y - list[j].y) ** 2;

    const bySpecies = new Map();
    list.forEach((n, i) => {
        const grove = groveOf(n.typeId);
        if (!grove) return;
        if (!bySpecies.has(n.typeId)) bySpecies.set(n.typeId, { grove, members: [] });
        bySpecies.get(n.typeId).members.push(i);
    });

    const standsAs = new Map();
    for (const { grove, members } of bySpecies.values()) {
        const clumps = clumpsOf(members, (i, j) => dSq(i, j) <= reachSq).filter(c => c.length > 1);
        if (!clumps.length) clumps.push(members);
        const room = 1 + allowanceOf(grove);
        for (const clump of clumps) {
            for (const i of spotsIn(clump, Math.max(1, Math.floor(clump.length / room)), dSq)) standsAs.set(i, grove);
        }
    }
    return list.flatMap((n, i) => (standsAs.has(i) ? [{ ...n, typeId: standsAs.get(i) }]
        : bySpecies.has(n.typeId) ? [] : [{ ...n }]));
}

/** `members` (ascending indices) in clumps chained by `near`, each ascending. */
function clumpsOf(members, near) {
    const clumps = [];
    const left = new Set(members);
    for (const first of members) {
        if (!left.has(first)) continue;
        left.delete(first);
        const clump = [first];
        for (let k = 0; k < clump.length; k++) {
            for (const j of members) {
                if (left.has(j) && near(clump[k], j)) {
                    left.delete(j);
                    clump.push(j);
                }
            }
        }
        clumps.push(clump.sort((a, b) => a - b));
    }
    return clumps;
}

/** The member of `group` nearest all the others (the lowest index on a tie). */
function middleOf(group, dSq) {
    let middle = group[0];
    let best = Infinity;
    for (const i of group) {
        let sum = 0;
        for (const j of group) sum += dSq(i, j);
        if (sum < best) { best = sum; middle = i; }
    }
    return middle;
}

/**
 * `k` spots of a clump spread over it: its middle, then each time the member farthest from those
 * chosen, then each spot moved to the middle of the members nearest it until none moves.
 */
function spotsIn(clump, k, dSq) {
    const spots = [middleOf(clump, dSq)];
    const nearest = (i) => spots.reduce((best, s, n) => (dSq(i, s) < dSq(i, spots[best]) ? n : best), 0);
    while (spots.length < k) {
        let far = clump[0];
        for (const i of clump) if (dSq(i, spots[nearest(i)]) > dSq(far, spots[nearest(far)])) far = i;
        spots.push(far);
    }
    for (let round = 0; round < 8 && k > 1; round++) {
        const groups = spots.map(() => []);
        for (const i of clump) groups[nearest(i)].push(i);
        const moved = groups.map((g, n) => (g.length ? middleOf(g, dSq) : spots[n]));
        if (moved.every((s, n) => s === spots[n])) break;
        spots.splice(0, spots.length, ...moved);
    }
    return spots;
}

function planOf(recipes, summary, seed) {
    const laid = layout(summary, layoutOptions(summary, seed));
    const result = { ...laid, nodes: mapForests(laid.nodes, { reach: reachRadius() }) };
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
