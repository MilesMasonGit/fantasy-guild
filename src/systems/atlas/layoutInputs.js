// the game's side of a layout: the shipped mat, Token bodies and Cannot rules

import { MAT_STEP_U, MAT_STEPS, MAT_ASPECT, artRadiusOf } from '../../config/matGeometry.js';
import { matTuningDefault } from '../../config/matTuning.js';
import { getTokenType, standsOnOf, campGroundOf } from '../../config/registries/tokenRegistry.js';
import { KEYWORD, statementsWith } from '../effects/statements.js';
import { isWithin, reachRadius } from '../board/nearby.js';
import * as Restrictions from '../board/Restrictions.js';
import { HALL_TYPE_ID, AFFINITY } from './Layout.js';
import { allowsTerrain } from './TerrainMap.js';
import { WORK_TERRAIN } from '../../config/groundRecipe.js';

/**
 * `Layout.js` is pure and takes its geometry as numbers; this is where the game supplies them, so
 * settle and preview hand every layout the same inputs.
 *
 * ⚠️ The mat size and crowding numbers are the **shipped defaults**, never this device's Mat Tuner
 * values: a settled Region's coordinates must mean the same on every machine. On a device whose
 * Mat Tuner shrank the mat, a generated Region's outer Tokens are pulled inside when the guild
 * travels there (`MatResize.fitToMat`).
 */

/** The mat as the game ships it, in mat units (1920 × 1040: 12 steps by 6.5). */
export function shippedMat() {
    const w = MAT_STEPS * MAT_STEP_U;
    return { w, h: Math.round(w * MAT_ASPECT) };
}

/** The hitbox and overlap rules as the game ships them. */
export function shippedCrowding() {
    return { hitboxPct: matTuningDefault('hitboxPct'), overlapPct: matTuningDefault('overlapPct') };
}

const hasCannot = (typeId) => statementsWith(getTokenType(typeId), KEYWORD.CANNOT).length > 0;

/**
 * A layout `allows` hook that refuses any spot breaking a `Cannot` rule, judged by `Restrictions`
 * on the layout so far; null when no Token in `typeIds` (nor the Hall) has a `Cannot` at all, so an
 * ordinary layout never pays for it. Without it a generated board could break a rule, and
 * `Restrictions.reconcile` would move map fixtures on the next load.
 *
 * ⚠️ Near is `nearby.reachRadius()` (`Restrictions` reads no other): the standard reach, which a
 * dev build's Mat Tuner may override, so on a dev device this one input can differ from a player's.
 */
export function cannotCheck(typeIds) {
    if (![...typeIds, HALL_TYPE_ID].some(hasCannot)) return null;
    return (typeId, point, placed) => {
        // A rule is broken by what is Near a Token, and only Tokens Near the newcomer can be
        // newly broken, so nothing further than twice the reach can change the answer.
        const reach = 2 * reachRadius();
        const view = new Map();
        placed.forEach((p, i) => {
            if (isWithin(point, p, reach)) view.set(`n${i}`, { typeId: p.typeId, x: p.x, y: p.y });
        });
        view.set(Restrictions.PLACING_ID, { typeId, x: point.x, y: point.y });
        if (Restrictions.violationAt(view, Restrictions.PLACING_ID)) return false;
        for (const [id, entry] of view) {
            if (id === Restrictions.PLACING_ID || !isWithin(point, entry)) continue;
            if (Restrictions.violationAt(view, id)) return false;
        }
        return true;
    };
}

/**
 * A layout `terrainAllows` seam that asks each Token's "Stands on" (`standsOnOf`), the rule
 * placement asks on the mat (`GroundRules`), so a generated Token stands only where the player
 * could have put it: a Sailboat on the water, a Dock on the shore, anything with no list anywhere
 * dry. Each type's list is read once per layout.
 */
export function terrainRule() {
    const lists = new Map();
    return (typeId, terrain, shore) => {
        let standsOn = lists.get(typeId);
        if (!standsOn) {
            standsOn = standsOnOf(typeId);
            lists.set(typeId, standsOn);
        }
        return allowsTerrain(standsOn, terrain, shore);
    };
}

/**
 * What each kind of Token prefers to stand near when a layout places it (`Layout.AFFINITY`), by a
 * word in its id or its sprite's name: ore and stone by rock, berry bushes by water, trees on grass.
 * A preference, never a rule: "Stands on" is the rule.
 */
export const KIND_WORDS = Object.freeze({
    ore: AFFINITY.ROCK, vein: AFFINITY.ROCK, outcrop: AFFINITY.ROCK, deposit: AFFINITY.ROCK,
    bush: AFFINITY.WATER,
    tree: AFFINITY.GRASS, forest: AFFINITY.GRASS, sapling: AFFINITY.GRASS
});

/** The kind a Token type is by {@link KIND_WORDS}, its id's words first, then its sprite's; null for none. */
export function kindOf(typeId) {
    const words = [...String(typeId).split('_'), ...String(getTokenType(typeId)?.sprite || '').split('_')];
    for (const word of words) if (Object.prototype.hasOwnProperty.call(KIND_WORDS, word)) return KIND_WORDS[word];
    return null;
}

/** A layout `affinity` seam that reads each Token's kind ({@link kindOf}) once per layout. */
export function affinityRule() {
    const kinds = new Map();
    return (typeId) => {
        if (!kinds.has(typeId)) kinds.set(typeId, kindOf(typeId));
        return kinds.get(typeId);
    };
}

/**
 * A layout `nodeTerrain` seam: the terrain a natural node stands on by its work skill
 * (`groundRecipe.WORK_TERRAIN`), null for a skill with none. Read once per type per layout.
 */
export function nodeTerrainRule() {
    const terrains = new Map();
    return (typeId) => {
        if (!terrains.has(typeId)) {
            const skill = getTokenType(typeId)?.config?.skill;
            terrains.set(typeId, (skill && Object.prototype.hasOwnProperty.call(WORK_TERRAIN, skill)) ? WORK_TERRAIN[skill] : null);
        }
        return terrains.get(typeId);
    };
}

/** A layout `campGround` seam: each camp's fitting ground (`campGroundOf`), read once per type per layout. */
export function campGroundRule() {
    const lists = new Map();
    return (typeId) => {
        if (!lists.has(typeId)) lists.set(typeId, campGroundOf(typeId));
        return lists.get(typeId);
    };
}

/** Everything `Layout.layout` needs besides the budget, as the game supplies it. */
export function layoutOptions(summary, seed) {
    const entries = Array.isArray(summary) ? summary : (summary?.entries || []);
    return {
        seed,
        mat: shippedMat(),
        crowding: shippedCrowding(),
        artRadius: artRadiusOf,
        terrainAllows: terrainRule(),
        allows: cannotCheck(entries.map(e => e.typeId)),
        affinity: affinityRule(),
        nodeTerrain: nodeTerrainRule(),
        campGround: campGroundRule()
    };
}
