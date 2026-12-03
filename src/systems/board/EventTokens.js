// event Tokens on the mat: what an event Token is, when it leaves, and the leaving

import { EventBus } from '../core/EventBus.js';
import { BOARD_EVENTS } from './boardEvents.js';
import { getTokenType } from '../../config/registries/tokenRegistry.js';
import { EVENT_KIND, DEFAULT_NODE_MINUTES } from '../../config/eventTable.js';
import { t } from '../../i18n/index.js';
import * as BoardState from './BoardState.js';

/**
 * An **event Token** is an ordinary Token that landed as an event (`events/EventClock.js`). It
 * carries one extra field, saved with the board:
 *
 * ```js
 * instance.event = { id, kind: 'node' | 'buff', name, lastsMs }   // lastsMs: its time on the mat
 * ```
 *
 * Everything else about it is its Token type's: a rich node is worked like any node (every boost,
 * Lucky, Giant Harvest and its rare table apply) but lands with no charges, so it never runs out; a
 * buff Token's `Provides` reaches the Tokens around it like any building's, adding to theirs inside
 * the same limits.
 *
 * Its one way out is a clock, `TimedChanges`' `event_time_up` row on `clocks[EVENT_CLOCK]`: it leaves
 * when its time is up ({@link lastsMsOf}), worked or not.
 *
 * Demolishing one takes a Construction hero, like any Token (`Demolition.mark`). It never counts toward the mat's Token
 * cap (`MatCap.countsTowardCap`): an event must not stop the player building.
 *
 * ⚠️ A leaf below `TimedChanges`, `EventClock` and the UI: it imports nothing that imports them.
 */

/** The key in `instance.clocks` an event Token's way out counts on. */
export const EVENT_CLOCK = 'eventMs';

/** A rich node's time when its Token carries none (an older save): its row's bridged hour. */
const NODE_STAY_MS = DEFAULT_NODE_MINUTES * 60 * 1000;

/** Why an event Token left the mat (`BOARD_EVENTS.EVENT_ENDED`'s `reason`). */
export const ENDED = Object.freeze({
    WORKED_OUT: 'worked_out',
    TIME_UP: 'time_up',
    DEMOLISHED: 'demolished'
});

/**
 * The word for how an event left, shared by the goodbye banner and the away summary: Expired for
 * every way it goes by itself, Demolished for the player's act.
 */
export function endedWord(reason) {
    return t(reason === ENDED.DEMOLISHED ? 'events.ended.demolished' : 'events.ended.expired');
}

/** "2 expired", "1 demolished": how many of a kind of event left that way, for the away summary. */
export function endedCountText(reason, n) {
    return t(reason === ENDED.DEMOLISHED ? 'events.ended.demolishedCount' : 'events.ended.expiredCount', { n });
}

/** The event an instance landed as, or null. */
export function eventOf(instance) {
    const event = instance?.event;
    return event && typeof event === 'object' && event.id ? event : null;
}

/** Whether a Token landed as an event. */
export function isEventToken(instance) {
    return eventOf(instance) !== null;
}

/** Whether a Token is an event buff. */
export function isEventBuff(instance) {
    return eventOf(instance)?.kind === EVENT_KIND.BUFF;
}

/** Whether a Token is an event's rich node. */
export function isEventNode(instance) {
    return eventOf(instance)?.kind === EVENT_KIND.NODE;
}

/**
 * An event Token's whole time on the mat, in game ms, worked or not: what it landed with. A rich node
 * an older save landed without one stays its row's bridged hour. 0 for anything else.
 */
export function lastsMsOf(instance) {
    const event = eventOf(instance);
    if (!event) return 0;
    const ms = Number(event.lastsMs);
    if (ms > 0) return ms;
    return event.kind === EVENT_KIND.NODE ? NODE_STAY_MS : 0;
}

/**
 * How long until an event Token leaves by its clock, in game ms, worked or not: for the banner and
 * the away summary. Null for any other Token (`NodeLife.leaveOf` reads every timed node).
 */
export function leavesInMs(instance) {
    if (!isEventToken(instance)) return null;
    const elapsed = Number(instance?.clocks?.[EVENT_CLOCK]) || 0;
    return Math.max(0, lastsMsOf(instance) - elapsed);
}

/** What `BOARD_EVENTS.EVENT_ENDED` says about an event Token that left from `at`. */
export function endedPayload(instance, reason, at = null) {
    const event = eventOf(instance) || {};
    const point = at || (Number.isFinite(instance?.x) && Number.isFinite(instance?.y) ? { x: instance.x, y: instance.y } : {});
    return {
        instanceId: instance?.id ?? null,
        typeId: instance?.typeId ?? null,
        eventId: event.id ?? null,
        kind: event.kind ?? null,
        name: event.name ?? getTokenType(instance?.typeId)?.name ?? instance?.typeId ?? null,
        reason,
        ...point
    };
}

/**
 * Take an event Token off the mat because its clock ran out (`reason`: {@link ENDED}): no loot, no
 * depletion. The heroes working it let go on their next pass, as for any Token that leaves.
 *
 * @returns {boolean} whether it was on the mat and left
 */
export function leave(instance, reason) {
    const token = BoardState.getTokenById(instance?.id);
    if (!token) return false;
    const at = { x: token.x, y: token.y };
    BoardState.removeToken(token.id);
    EventBus.publish(BOARD_EVENTS.EVENT_ENDED, endedPayload(token, reason, at));
    EventBus.publish(BOARD_EVENTS.TILE_CHANGED, { instanceId: token.id, ...at, typeId: null });
    EventBus.publish(BOARD_EVENTS.ADJACENCY_DIRTY, { points: [at] });
    return true;
}
