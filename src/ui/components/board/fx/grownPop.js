import { EventBus, UI_LISTENER } from '../../../../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../../../../systems/board/boardEvents.js';
import { getTokenType } from '../../../../config/registries/tokenRegistry.js';

/**
 * Farmland that has grown into its Token hops as it appears, the landing hop a ripe Field plays
 * (`MatToken`'s `gi-token-land`).
 *
 * The engine makes the new Token before React draws it, so `TOKEN_TRANSFORMED` with cause `grow`
 * from a Foundation is remembered here and the mat's Token asks as it mounts ({@link takeGrown}),
 * as a spawn's pop-out does (`spawnMotion.js`). A catch-up's quiet bus never tells this listener,
 * so nothing plays for what grew while away; one nobody drew soon is forgotten.
 */

/** A growth nobody drew within this long is forgotten. */
const STALE_MS = 2000;

/** instanceId → when it grew (wall clock: presentation only). */
const pending = new Map();

/**
 * Remember a Token that has just grown out of Farmland (the payload of `TOKEN_TRANSFORMED`). A
 * Sapling growing into a tree is not one: only a change from a Foundation counts.
 */
export function recordGrown(payload, now = Date.now()) {
    if (!payload?.instanceId || payload.cause !== 'grow' || !getTokenType(payload.fromTypeId)?.foundation) return;
    for (const [id, at] of pending) if (now - at > STALE_MS) pending.delete(id);
    pending.set(payload.instanceId, now);
}

/** Whether Token `instanceId` has just grown out of Farmland, once; taking it clears it. */
export function takeGrown(instanceId, now = Date.now()) {
    const at = pending.get(instanceId);
    if (at == null) return false;
    pending.delete(instanceId);
    return now - at <= STALE_MS;
}

/** Listen for growths (the mat calls this once). Returns the unsubscribe. */
export function watchGrown() {
    return EventBus.subscribe(BOARD_EVENTS.TOKEN_TRANSFORMED, (p) => recordGrown(p), UI_LISTENER);
}

export function resetGrown() {
    pending.clear();
}
