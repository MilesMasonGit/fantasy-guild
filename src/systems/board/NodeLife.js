// what a node holds and how it comes back, read for the card

import { getTokenType } from '../../config/registries/tokenRegistry.js';
import { chargesOf as typeChargesOf } from '../../config/registries/tokenConstants.js';
import { isUnlimited } from './Charges.js';
import * as Fields from './Fields.js';

/**
 * Read-only answers about a node's life, for the card and its status strips. Nothing here changes
 * the game.
 */

/**
 * A node's charges as the card's Charges cell reads them: `{ left, full }`, `left` what it holds
 * now and `full` what it holds when full, never below `left` (an old save may hold more). A ripe
 * Field's are its harvests, `full` those it ripened with. Null for every other Token: one that
 * leaves the mat when spent, one that never runs out, a station, a Field not ripe.
 */
export function chargesOf(instance) {
    if (!instance) return null;
    const def = getTokenType(instance.typeId);
    if (Fields.isField(def)) {
        const left = Fields.harvestsLeft(instance, def);
        return left == null ? null : { left, full: Fields.harvestsFull(instance, def) };
    }
    if (isUnlimited(instance)) return null;
    const full = typeChargesOf(def);
    if (full == null) return null;
    const left = Math.max(0, Number(instance.usesRemaining) || 0);
    return { left, full: Math.max(full, left) };
}
