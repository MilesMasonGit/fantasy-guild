// how much of a world place is water, grass and Stone, before and after it is settled, and the plan its ground is drawn from

import { worldTables } from '../../config/registries/worldTablesRegistry.js';
import { getTokenType } from '../../config/registries/tokenRegistry.js';
import * as Atlas from '../atlas/Atlas.js';
import { budget, apportion } from '../atlas/Budget.js';
import { groundCounts, rolledShares } from '../atlas/Layout.js';
import { shippedMat } from '../atlas/layoutInputs.js';
import { regionGroundCounts } from '../atlas/regionGround.js';
import { matCap } from '../board/MatCap.js';
import { recipesOfCell } from './cellRegion.js';
import { regionIdOfCell } from './Settling.js';
import { currentWorld } from './worldState.js';

/**
 * The world map's ground dials: what share of a place's mat is water, Stone, and the dry land left
 * ("grass").
 *
 * - **A place made by the terrain shares** shows the shares its seed rolls, the same before it is
 *   settled (`Layout.rolledShares`, from the cell's mat as its one recipe: no mat is laid) and after
 *   (its stored map's `recipe.shares`): its ground is made from the cell's own seed whatever seed its
 *   Tokens are laid out with, so the dial is the place the player gets. Its cells come within half a
 *   point of each share.
 * - **A wild place's odd layout, and a place settled before the terrain shares**, count cells: once
 *   settled the ones its Region stored (`regionGround`), before that the ground its layout would
 *   start with (`Layout.groundCounts`). The Stone counted there is the `stone` ground: on such a
 *   mountain or coast its patches, the biome's own rock or sand counting as land, as these dials
 *   have always shown it. ⚠️ Settling writes such a place with the first of a few seeds whose layout
 *   fits every Token (`Settling.seedFor`), and this reads the first: a place whose first layout
 *   leaves a Token out settles with somewhat different ground.
 */

const skillOf = (typeId) => getTokenType(typeId)?.config?.skill || null;

/** Dials by world cell; a world never changes. */
const counted = new WeakMap();

/** Rolled shares in percent as whole percentages that add up to 100. */
function sharesOfRolled(rolled) {
    return apportion({ water: rolled.water, grass: rolled.grass, stone: rolled.stone }, 100);
}

/**
 * The ground counts, `{ water, stone, land, cells }`, of a cell not yet settled, by its layout's
 * first ground (a ground by shares made whole: tens of milliseconds).
 */
export function cellGroundCounts(cell) {
    if (!cell) return null;
    const { recipes } = recipesOf(cell);
    return groundCounts(budget(recipes, { cap: matCap() }), { seed: cell.seed >>> 0, mat: shippedMat() });
}

function recipesOf(cell) {
    const tables = worldTables();
    const hall = currentWorld()?.cells.find(c => c.ring === 0);
    return recipesOfCell(cell, { tables, skillOf, hallOrigins: (hall?.origins || []).map(o => o.id) });
}

/** The dials of a cell not yet settled, `{ water, grass, stone }` in whole percent; read once per cell. */
function cellShares(cell) {
    if (counted.has(cell)) return counted.get(cell);
    const { recipes } = recipesOf(cell);
    const summary = budget(recipes, { cap: matCap() });
    const rolled = rolledShares(summary, { seed: cell.seed >>> 0 });
    const shares = rolled ? sharesOfRolled(rolled)
        : groundShares(groundCounts(summary, { seed: cell.seed >>> 0, mat: shippedMat() }));
    counted.set(cell, shares);
    return shares;
}

/**
 * Counts as whole percentages that add up to 100 (largest remainder), `{ water, grass, stone }`. No
 * cells at all reads as all grass.
 */
export function groundShares(counts) {
    if (!(counts?.cells > 0)) return { water: 0, grass: 100, stone: 0 };
    return apportion({ water: counts.water, grass: counts.land, stone: counts.stone }, 100);
}

/** A settled Region's dials: its rolled shares when its ground was made by them, else its cells. */
function regionShares(region) {
    const rolled = region?.terrain?.recipe?.shares;
    const valid = rolled && ['grass', 'stone', 'water'].every(t => Number.isFinite(rolled[t]));
    return valid ? sharesOfRolled(rolled) : groundShares(regionGroundCounts(region));
}

/** Plans by world cell, each with the Token cap it was laid out under. */
const planned = new WeakMap();

/**
 * The plan a place not yet settled would be written from (`Atlas.preview` of its recipes with its
 * own seed), for its map preview to draw its ground: null with no such cell, or once settled (its
 * Region holds its ground). Laid out once per cell and Token cap. ⚠️ Like the dials, it reads the
 * first of `Settling.seedFor`'s seeds: a place by the terrain shares gets this ground whatever seed
 * settles it, an older or odd one may settle with somewhat different ground.
 */
export function placePlan(id, world = currentWorld()) {
    const cell = world?.cells.find(c => c.id === id);
    if (!cell || cell.ring === 0 || regionIdOfCell(id)) return null;
    const cap = matCap();
    const kept = planned.get(cell);
    if (kept?.cap === cap) return kept.plan;
    const plan = Atlas.preview(recipesOf(cell).recipes, { seed: cell.seed >>> 0 });
    planned.set(cell, { cap, plan });
    return plan;
}

/**
 * The ground dials of world cell `id`, `{ water, grass, stone }` in whole percent, or null with no
 * such cell: its Region's stored ground once settled, else what settling it would write.
 */
export function placeGround(id, world = currentWorld()) {
    const cell = world?.cells.find(c => c.id === id);
    if (!cell) return null;
    const regionId = regionIdOfCell(id);
    if (regionId) return regionShares(Atlas.getRegion(regionId));
    // The Hall's cell is always the Starter Camp's; without one it is the meadow it is drawn as.
    if (cell.ring === 0) return groundShares(null);
    return cellShares(cell);
}
