// Start area (brief 1230 A1): one candidate's ground, made from its seed and settings alone. Shared by the remake
// check (node) and the picture harness (the browser), so both read exactly the same ground. Nothing here changes the
// game: the ground is what the game's own layout and ground maker make for a Meadow place.
import { layout } from '../../../../src/systems/atlas/Layout.js';
import { BIOME_RECIPES } from '../../../../src/config/groundRecipe.js';
import { decodeTerrain, TERRAIN } from '../../../../src/systems/atlas/TerrainMap.js';

export const MAT = Object.freeze({ w: 1920, h: 1040 });

/** The biome every candidate is: the start place is a Meadow (owner, 2026-12-10). */
export const BIOME = 'meadow';

/**
 * The stored ground of a Meadow place with no Tokens, as `Layout.layout` stores a settled world place's (`terrain`:
 * cells, `fine`, `bars`, `hall`, `recipe`). A world cell's budget hands the layout `{ biome, shares, seed }`
 * (`Budget.js`, from `cellMat.js`): the Meadow's row's shares, which the world tables leave to the built-in
 * `groundRecipe.BIOME_RECIPES.meadow`, and the cell's seed as `seed`.
 */
export function storedGround({ seed }) {
    const shares = BIOME_RECIPES[BIOME].shares;
    const summary = { entries: [], ground: { main: BIOME, terrains: { [BIOME]: TERRAIN.GRASS }, recipe: { biome: BIOME, shares, seed } } };
    const laid = layout(summary, { seed, mat: MAT, crowding: { hitboxPct: 100, overlapPct: 0 }, artRadius: () => 64 });
    return laid.terrain;
}

/** Each terrain's share of the mat in percent to a tenth, counted on the 32-unit cells every rule reads (as the game counts the 10 % floor). */
export function sharesOf(terrain) {
    const map = decodeTerrain(terrain);
    const count = { meadow: 0, water: 0, stone: 0 };
    for (const k of map.cells) {
        const word = map.legend[k];
        if (word === TERRAIN.WATER) count.water++;
        else if (word === TERRAIN.STONE) count.stone++;
        else count.meadow++;
    }
    const n = map.cells.length;
    const pct = (v) => Math.round(1000 * v / n) / 10;
    return { meadow: pct(count.meadow), water: pct(count.water), stone: pct(count.stone) };
}

/** A candidate's whole ground: the stored record and its shares. */
export function candidateGround(candidate) {
    const terrain = storedGround(candidate.ground);
    return { terrain, shares: sharesOf(terrain) };
}
