// camps: a Token that hands the heroes sent to it every job of its skill in its reach

import { getTokenType, registryVersion } from '../../config/registries/tokenRegistry.js';
import { fieldOf, campOf, isWarCampBlock } from '../../config/registries/tokenConstants.js';
import { isEnemyDef } from '../../config/registries/enemyProfile.js';
import { stationSkillOf } from '../effects/statements.js';
import * as BoardState from './BoardState.js';
import * as SpawnerSystem from './SpawnerSystem.js';
import * as Demolition from './Demolition.js';
import { isGuildHall } from './MatCap.js';
import { centreOf, distanceSq, reachRadius } from './nearby.js';

/**
 * A **camp** is a Token type with a `camp` block, `{ skill }` (the CMS Token editor's Camp block),
 * built on a Foundation like a station: the Logging Camp, the Mining Camp, the Fishing Hut, the
 * Farmstead. A hero ordered onto one works, one at a time, the Tokens of its skill within the one
 * standard reach of its centre (`nearby.reachRadius`, centre to centre); any number of heroes may
 * work from one camp, one hero per Token. Which one, and when they move on, is `Flags`' business;
 * this file says what a camp hands out.
 *
 * ⚠️ A `reach` left in a camp's block in `data/` is not read: every camp works the standard reach,
 * and nothing in play widens it.
 *
 * A camp's work is a Token whose own work names the camp's skill: a tree, a vein, water, a berry
 * bush. Never a station, which takes a recipe and its inputs (a Windmill, a Furnace), except a
 * **Field**, whose harvest is its crop: a Farmstead harvests the ripe Fields in its reach. Never a
 * Foundation, a spawner, an enemy, the Guild Hall or a Token marked for
 * demolition (that is the demolisher's job).
 *
 * A **War Camp** is a camp whose skill is a combat style (`tokenConstants.isWarCampBlock`): its work
 * is every enemy standing in its reach, whoever spawned it or none, fought one at a time in the style
 * of the weapon in the hero's hands. Enemies stand still, so the hero goes to each. ⚠️ An enemy a
 * War Camp hero has taken stays theirs until it falls, wherever it now stands ({@link keepsWork}): a
 * crowded fight steps its enemy up to a mat step aside (`FightRoom`), which can carry it out of the
 * reach mid-fight, and letting go there would end the fight (the enemy resting back toward whole).
 *
 * An **enemy camp** is any working spawner of enemies (the Goblin Camp, a boss's camp of one): no
 * block needed. A hero ordered onto one hunts what it spawned (the enemies tethered to it,
 * `instance.tether`) and any guard a caught thief set on it (`guardOf`), and waits for the next when
 * it stands empty.
 *
 * A camp marked for demolition is only that job (`Demolition`): it hands out nothing until the mark
 * comes off.
 */

/** A Token type's camp terms, `{ skill }`, or null (`tokenConstants.campOf`). */
export { campOf };

/** The camp a Token on the mat is (`{ skill }`), or null: not a camp, or marked for demolition. */
export function campOfInstance(instance) {
    if (!instance?.typeId || Demolition.isMarked(instance)) return null;
    return campOf(getTokenType(instance.typeId));
}

/** Whether a Token on the mat is a War Camp: a camp of a combat style, not marked for demolition. */
export function isWarCamp(instance) {
    return isWarCampBlock(campOfInstance(instance));
}

/** Each spawner type's enemies, memoised per type id on the registry's version (`SpawnerSystem.familyOf`). */
const enemyFamilies = new Map();
let enemyFamiliesVersion = -1;

/** The enemy types a spawner type puts on the mat (its family's enemies), in its family's order. */
export function enemiesOf(typeId) {
    const version = registryVersion();
    if (version !== enemyFamiliesVersion) {
        enemyFamilies.clear();
        enemyFamiliesVersion = version;
    }
    let list = enemyFamilies.get(typeId);
    if (!list) {
        list = SpawnerSystem.familyOf(typeId).filter(id => isEnemyDef(getTokenType(id)));
        enemyFamilies.set(typeId, list);
    }
    return list;
}

/** Whether a Token on the mat is an enemy camp: a working spawner of enemies, not marked for demolition. */
export function isEnemyCamp(instance) {
    if (!instance?.typeId || Demolition.isMarked(instance)) return false;
    if (!SpawnerSystem.isSpawner(getTokenType(instance.typeId))) return false;
    return enemiesOf(instance.typeId).length > 0;
}

/** Whether a Token on the mat takes a camp order: a camp, or an enemy camp. */
export function isCampLike(instance) {
    return !!campOfInstance(instance) || isEnemyCamp(instance);
}

/**
 * Whether a Token type is the kind of work a camp of `block` hands out, wherever it stands: for a
 * War Camp, an enemy; for any other camp, a Token whose own work names the camp's skill and that is
 * not a station (a Field excepted), a Foundation, a spawner, an enemy, another camp or the Guild
 * Hall.
 */
export function worksType(block, def) {
    if (!block || !def) return false;
    if (isWarCampBlock(block)) return isEnemyDef(def);
    if (def.config?.skill !== block.skill || def.requiresHero === false) return false;
    if (isEnemyDef(def) || def.spawner || def.foundation || def.camp || def.isGuildHall) return false;
    return !stationSkillOf(def) || fieldOf(def) != null;
}

/** Whether a mat point lies within a camp's reach, the standard one (centre to centre, inclusive). */
export function reaches(camp, point) {
    const centre = centreOf(camp);
    const r = reachRadius();
    return !!centre && !!point && distanceSq(centre, point) <= r * r;
}

/**
 * Whether `instance` is work `camp` hands out right now (not yet checked against any hero): for a
 * work camp (a War Camp too), a Token of its kind ({@link worksType}) standing in its reach and not
 * marked for demolition; for an enemy camp, an enemy it spawned.
 */
export function isCampWork(camp, instance) {
    if (!camp || !instance || instance.id === camp.id) return false;
    const block = campOfInstance(camp);
    if (block) return handsOut(block, instance) && reaches(camp, centreOf(instance));
    // A guard a thief's catch set on the camp is its to fight too (`Hideouts.js`).
    return isEnemyCamp(camp) && (instance.tether === camp.id || instance.guardOf === camp.id)
        && isEnemyDef(getTokenType(instance.typeId));
}

/**
 * Whether a work camp of `block` (a War Camp too) hands out `instance` when it stands in its reach:
 * a Token of its kind ({@link worksType}), not marked for demolition, not the Guild Hall.
 */
export function handsOut(block, instance) {
    if (!block || !instance || Demolition.isMarked(instance) || isGuildHall(instance)) return false;
    return worksType(block, getTokenType(instance.typeId));
}

/**
 * Whether `instance`, which a hero has already taken from `camp`, is still theirs to keep: what the
 * camp hands out now ({@link isCampWork}), or, at a War Camp, the enemy they took wherever it now
 * stands, until it falls (the file comment says why).
 */
export function keepsWork(camp, instance) {
    if (isWarCamp(camp) && instance?.id !== camp.id && isEnemyDef(getTokenType(instance?.typeId))) return true;
    return isCampWork(camp, instance);
}

/** Every Token `camp` hands out now, in the mat's order (unsorted). Empty for a Token that is not a camp. */
export function campWork(camp) {
    if (!camp) return [];
    const block = campOfInstance(camp);
    const enemy = !block && isEnemyCamp(camp);
    if (!block && !enemy) return [];
    const out = [];
    for (const instance of BoardState.tokens()) {
        if (isCampWork(camp, instance)) out.push(instance);
    }
    return out;
}

/**
 * The ring a camp shows on hover, `{ x, y, r }` in mat units: a work camp's reach (a War Camp's too),
 * the standard one. Null for any other Token, an enemy camp included: its enemies stand where they spawned, so
 * it has no ground.
 */
export function reachRingOf(instance) {
    const centre = centreOf(instance);
    if (!centre) return null;
    if (campOfInstance(instance)) return { ...centre, r: reachRadius() };
    return null;
}

/** The camp `heroId`'s order names while it stands on the mat, or null (no order, another Token, a spot). */
export function campOfHero(heroId) {
    const id = BoardState.flagOf(heroId)?.pinnedTo;
    const token = typeof id === 'string' ? BoardState.getTokenById(id) : null;
    return token && isCampLike(token) ? token : null;
}
