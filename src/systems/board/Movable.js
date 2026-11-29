// whether the player may pick a Token up and put it somewhere else

import * as BoardCombat from './BoardCombat.js';

/**
 * Every Token on the mat moves when the player drags it: a map's node, a vein, a planted tree, a
 * Token the Starter Camp laid, a landmark, an event, an enemy. The one exception is an enemy in a
 * fight: it cannot be picked up until the fight ends. The drag shows so, and puts nothing down.
 *
 * ⚠️ Not `FixedTokens.isFixed`: that is the game's own rule for what its pushes (a spawn, a growth,
 * a build, a transform) never move, and it still holds for every Token the player may move.
 */

/** What the player is told when they try to move an enemy in a fight. */
export const IN_A_FIGHT = "This can't be moved";

/** Why the player may not move `instance` now, or null when they may. */
export function moveRefusal(instance) {
    if (!instance?.id) return null;
    return BoardCombat.getFight(instance.id) ? IN_A_FIGHT : null;
}

/** Whether the player may pick `instance` up now. */
export function canPlayerMove(instance) {
    return !!instance?.id && moveRefusal(instance) === null;
}
