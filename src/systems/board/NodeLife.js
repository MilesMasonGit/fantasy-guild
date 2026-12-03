// what a node holds and how it comes back, read for the card

import { getTokenType } from '../../config/registries/tokenRegistry.js';
import { chargesOf as typeChargesOf } from '../../config/registries/tokenConstants.js';
import { isUnlimited } from './Charges.js';

/**
 * Read-only answers about a node's life, for the card and its status strips. Nothing here changes
 * the game.
 */

/**
 * A node's charges as the card's Charges cell reads them: `{ left, full }`, `left` what it holds
 * now and `full` what it holds when full, never below `left` (an old save may hold more). Null for
 * every Token that is not a node that comes back: one that leaves the mat when spent, one that never
 * runs out, a station.
 */
export function chargesOf(instance) {
    if (!instance || isUnlimited(instance)) return null;
    const full = typeChargesOf(getTokenType(instance.typeId));
    if (full == null) return null;
    const left = Math.max(0, Number(instance.usesRemaining) || 0);
    return { left, full: Math.max(full, left) };
}
