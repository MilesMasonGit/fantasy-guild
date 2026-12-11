// the start ground: the stored Meadow the Starter Camp stands on, fitted to the mat a game is played on

import { START_GROUND } from '../../config/startGround.js';
import { widenTerrain } from './MatWidening.js';
import { TERRAIN } from './TerrainMap.js';

/**
 * Every new game whose Starter Camp was laid out on the start ground opens on it: the same ground in
 * every game, whatever the world seed. It is a Meadow made once by the ground maker, as every world
 * place's ground is made, and stored whole (`config/startGround.js`) with the seed and settings it
 * came from; nothing here makes ground. A camp says it was laid out on it by the ground's id
 * (`camp.ground`, written by the QA panel's Starter Camp save).
 *
 * The record is kept on the mat it was made for. On a wider mat it is carried out to both edges the
 * way an older save's ground is (`MatWidening.widenTerrain`): its own cells kept exactly, whole cells
 * on the left, each row's edge carried on. On a narrower mat (a dev build's Mat Tuner) it is handed
 * over as made and read clamped, as any map of another size.
 */

export const START_GROUND_ID = START_GROUND.id;

/** The seed a Region on the start ground is drawn with: its grass, shade and scatter, as the pick page showed it. */
export const START_GROUND_DRAW_SEED = START_GROUND.drawSeed;

const copy = (v) => JSON.parse(JSON.stringify(v));

/** How far right the start ground stands on a mat `w` wide: half the growth, rounded down to whole cells. */
export function startGroundShift(w) {
    const cell = START_GROUND.terrain.cell;
    const grow = w - START_GROUND.mat.w;
    return grow > 0 ? Math.floor(grow / 2 / cell) * cell : 0;
}

/**
 * The start ground on `mat`, as a Region stores its ground (`region.terrain`): new objects every
 * call, so a game may keep it.
 *
 * @param {{w: number, h: number}} mat
 */
export function startGroundTerrain(mat) {
    const made = copy(START_GROUND.terrain);
    const dx = startGroundShift(mat.w);
    return dx ? widenTerrain(made, dx, mat) : made;
}

/** Whether a Region's stored ground is the start ground on `mat`. */
export function isStartGround(terrain, mat) {
    return Boolean(terrain) && JSON.stringify(terrain) === JSON.stringify(startGroundTerrain(mat));
}

/**
 * What a Region on the start ground keeps beside its cells, as a world place of its biome does
 * (`Budget.budget`): `ground` (its main biome, that biome's ground word, the recipe it was made by)
 * and `biome` (its weights).
 */
export function startRegionGround() {
    const { biome, shares, seed } = START_GROUND;
    return {
        ground: { main: biome, terrains: { [biome]: TERRAIN.GRASS }, recipe: { biome, shares: copy(shares), seed } },
        biome: { [biome]: 1 }
    };
}
