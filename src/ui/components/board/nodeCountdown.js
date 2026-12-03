import { useEffect, useMemo, useState } from 'react';
import { getTokenType, getAllTokenTypes } from '../../../config/registries/tokenRegistry.js';
import { chargesOf, respawnOf } from '../../../config/registries/tokenConstants.js';
import * as BoardState from '../../../systems/board/BoardState.js';
import * as EventTokens from '../../../systems/board/EventTokens.js';
import { stayMsOf } from '../../../systems/board/FishingSpots.js';
import { BOARD_EVENTS } from '../../../systems/board/boardEvents.js';
import { ENGINE_EVENTS } from '../../../systems/core/engineEvents.js';
import { subscribeEvery } from './tokenEvents.js';
import { onPoll } from './frameClock.js';
import {
    liveTimerSources, leaveLine, growthLine, respawnLine, leftByRegrow, TIMER_KIND, LINE_STATE
} from './tokenTimers.js';

/**
 * The mat's countdown under a node on its way back or on its way out: a depleted vein recharging,
 * a Stump regrowing, a fishing spot or an event until it leaves. The same clock its card's status
 * strip shows (`tokenTimers.js`), drawn on the work bar's strip (`WorkBarLayer`); nothing for a
 * node that is ready, worked, or held (a Stump with no Forest wears its '!' instead).
 */

/** How often a countdown re-reads its node, in ms: the clock shows whole seconds. */
export const COUNTDOWN_POLL_MS = 1000;

const typeMemo = new WeakMap();

/** Whether a Token type can count down on the mat: a node that recharges in place, a Stump, a fishing spot. */
export function countsDownType(def) {
    if (!def || typeof def !== 'object') return false;
    let yes = typeMemo.get(def);
    if (yes === undefined) {
        yes = stayMsOf(def) > 0
            || (chargesOf(def) != null && respawnOf(def)?.mode === 'refill')
            || leftByRegrow(def.id, getAllTokenTypes());
        typeMemo.set(def, yes);
    }
    return yes;
}

/** Whether a Token on the mat can count down: its type can, or it landed as an event. */
export function countsDown(instance) {
    if (!instance) return false;
    return EventTokens.isEventToken(instance) || countsDownType(getTokenType(instance.typeId));
}

/**
 * The countdown a Token shows on the mat now, as `{ kind, inMs, totalMs }` (`kind` a
 * `TIMER_KIND`: LEAVE, REGROW or REFRESH), or null when nothing runs: a ready node, a growth
 * held by its Forest or a missing item, a Token marked for demolition.
 */
export function nodeCountdownOf(instance, src = liveTimerSources()) {
    if (!instance || instance.demolish === true) return null;
    let line = null;
    const leave = src.eventLeave?.(instance);
    if (leave) {
        line = leaveLine(leave);
    } else {
        const growth = src.nextGrowth?.(instance);
        if (growth) {
            line = growthLine(instance, growth, src);
            if (line.kind !== TIMER_KIND.REGROW) line = null;
        } else {
            const r = src.respawn?.(instance);
            if (r?.mode === 'refill' && r.resting) line = respawnLine(instance, r, src);
        }
    }
    if (!line || line.state !== LINE_STATE.RUNNING || !line.progress) return null;
    return { kind: line.kind, inMs: line.progress.inMs, totalMs: line.progress.totalMs };
}

/** What can change whether a Token counts down, named by `instanceId`. */
const WAKE_BY_ID = Object.freeze([
    BOARD_EVENTS.TOKEN_CHARGES_CHANGED,     // depleted, or recharged
    BOARD_EVENTS.TOKEN_TRANSFORMED,         // a tree fell to its Stump, a Stump stood again
    BOARD_EVENTS.GROWTH_ALERT_CHANGED,      // its Forest went, or came back
    BOARD_EVENTS.TILE_CHANGED               // marked for demolition, or unmarked
]);

/**
 * The ids of the Tokens in `tokens` (`{ id, typeId, x }`, the mat's list) that count down now, as a
 * Set kept the same while nothing joins or leaves it. Read when the list changes, on the events
 * about one of them, and once a {@link COUNTDOWN_POLL_MS} for a clock that ran out unannounced.
 */
export function useNodeCountdowns(tokens) {
    const key = useMemo(() => (tokens || [])
        .filter(t => t.x != null && countsDown(BoardState.getTokenById(t.id) || t))
        .map(t => t.id).sort().join('|'), [tokens]);
    const [live, setLive] = useState('');
    useEffect(() => {
        const ids = key ? key.split('|') : [];
        const watched = new Set(ids);
        const on = new Set();
        const publish = () => {
            const next = [...on].sort().join('|');
            setLive(prev => (prev === next ? prev : next));
        };
        const readOne = (id) => {
            if (nodeCountdownOf(BoardState.getTokenById(id))) on.add(id);
            else on.delete(id);
        };
        const readAll = () => {
            for (const id of ids) readOne(id);
            publish();
        };
        readAll();
        const offs = WAKE_BY_ID.map(event => subscribeEvery(event, (payload) => {
            const id = payload?.instanceId;
            if (!watched.has(id)) return;
            readOne(id);
            publish();
        }));
        offs.push(subscribeEvery(ENGINE_EVENTS.GAME_RESET, readAll));
        offs.push(ids.length ? onPoll(readAll, COUNTDOWN_POLL_MS) : () => {});
        return () => offs.forEach(off => off());
    }, [key]);
    return useMemo(() => new Set(live ? live.split('|') : []), [live]);
}
