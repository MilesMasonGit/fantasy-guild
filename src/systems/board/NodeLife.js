// what a node holds and how it comes back, read for the card

import { getTokenType } from '../../config/registries/tokenRegistry.js';
import { chargesOf as typeChargesOf } from '../../config/registries/tokenConstants.js';
import { isUnlimited } from './Charges.js';
import { fullChargesOf } from './Respawn.js';
import * as Fields from './Fields.js';
import * as EventTokens from './EventTokens.js';
import { stayMsOf, SPOT_CLOCK } from './FishingSpots.js';

/**
 * Read-only answers about a node's life, for the card and its status strips. Nothing here changes
 * the game.
 */

/**
 * A node's charges as the card's Charges cell reads them: `{ left, full }`, `left` what it holds
 * now and `full` what it holds when it comes back full, the Abundance in reach read live
 * (`Respawn.fullChargesOf`), never below `left` (a brand-new node starts at its plain count; an old
 * save may hold more). A ripe Field's are its harvests, `full` those it ripened with. Null for every
 * other Token: one that leaves the mat when spent, one that never runs out, a station, a Field not
 * ripe.
 */
export function chargesOf(instance) {
    if (!instance) return null;
    const def = getTokenType(instance.typeId);
    if (Fields.isField(def)) {
        const left = Fields.harvestsLeft(instance, def);
        return left == null ? null : { left, full: Fields.harvestsFull(instance, def) };
    }
    if (isUnlimited(instance) || typeChargesOf(def) == null) return null;
    const full = fullChargesOf(instance, def);
    const left = Math.max(0, Number(instance.usesRemaining) || 0);
    return { left, full: Math.max(full, left) };
}

/**
 * When a timed node leaves the mat, worked or not: `{ inMs, totalMs }`, its whole stay and what is
 * left of it. An event Token's is its event's time (`EventTokens.lastsMsOf`), a fishing spot's its
 * kind's stay from landing (`FishingSpots.stayMsOf`). Null for a Token that never leaves by itself.
 */
export function leaveOf(instance) {
    if (!instance) return null;
    const event = EventTokens.isEventToken(instance);
    const totalMs = event ? EventTokens.lastsMsOf(instance) : stayMsOf(getTokenType(instance.typeId));
    if (!(totalMs > 0)) return null;
    const elapsed = Number(instance.clocks?.[event ? EventTokens.EVENT_CLOCK : SPOT_CLOCK]) || 0;
    return { inMs: Math.max(0, totalMs - elapsed), totalMs };
}
