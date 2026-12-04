// the chance a finished cycle drops its skill's Treasure Chest: the hero's Treasure Find

import { heldAt } from '../hero/doseSpecials.js';
import { EFFECT_TYPES } from '../effects/constants.js';

/**
 * The chance (percent) hero `heroId` finishing a cycle in `skill` at Token `instanceId` drops that
 * skill's Treasure Chest: their Treasure Find for the skill (a work scroll's, gear, perks, the guild's
 * stars), never below 0. Draws nothing; a cycle with no hero has no chance.
 *
 * ⚠️ The Token is passed because a scroll's effect is bound to the cycle under way there: a null Token
 * reads none. The bench's work check relies on a chance of 0 drawing nothing and adding nothing
 * (`TreasureChests.rollChestDrop`).
 */
export function chestChanceOf(heroId, skill, instanceId) {
    if (!heroId || !skill) return 0;
    return Math.max(0, heldAt(heroId, EFFECT_TYPES.TREASURE_FIND, skill, instanceId));
}
