import { getTokenType, getAllTokenTypes, tokenName } from '../../../config/registries/tokenRegistry.js';
import { getRecipe } from '../../../config/registries/recipePoolRegistry.js';
import { getItem } from '../../../config/registries/itemRegistry.js';
import { respawnOf } from '../../../config/registries/tokenConstants.js';
import * as BoardState from '../../../systems/board/BoardState.js';
import * as SpawnerSystem from '../../../systems/board/SpawnerSystem.js';
import * as PassiveProduction from '../../../systems/board/PassiveProduction.js';
import * as Respawn from '../../../systems/board/Respawn.js';
import * as TimedChanges from '../../../systems/board/TimedChanges.js';
import * as Fields from '../../../systems/board/Fields.js';
import * as Demolition from '../../../systems/board/Demolition.js';
import * as EventTokens from '../../../systems/board/EventTokens.js';
import * as NodeLife from '../../../systems/board/NodeLife.js';
import * as Shrines from '../../../systems/board/Shrines.js';
import { t } from '../../../i18n/index.js';
import { countdownText, lengthText } from '../../../utils/Formatters.js';
import { withArticle } from '../../../systems/effects/toolNames.js';

/**
 * A Token's timer sentences, written once, for the Token card's status strips and Events lines.
 * Each line is `{ kind, icon, label?, text, tip, tone?, alert?, state, progress }`: `label` names
 * what it is about (`Regrowing into an Oak Tree`), `text` the short figure (`4m 57s`, `3/4`), `tip`
 * the sentence. `alert` marks a stuck reason the Token's problem mark also carries (a spawner short
 * of items or room, a growth or refill waiting).
 *
 * The status strip reads `state` and `progress` as they are (`statusStrip.js`):
 * - `state`: {@link LINE_STATE}: running; paused (its Forest or Orchard is gone, never back);
 *   stopped (short of an item); waiting (nothing counts down: a full spawner, a demolition with no
 *   hero yet).
 * - `progress`: `{ inMs, totalMs }`, what is left of the whole, or null when nothing counts down.
 *
 * Every engine read comes in through `src`, so tests need no mat.
 */

/**
 * What each line is about. REGROW: what a used-up Token left behind (a Stump) coming back; REFRESH:
 * a depleted node resting before its charges come back.
 */
export const TIMER_KIND = Object.freeze({
    DEMOLITION: 'demolition',
    LEAVE: 'leave',
    SPAWN: 'spawn',
    GROW: 'grow',
    REGROW: 'regrow',
    RIPEN: 'ripen',
    FIELD: 'field',
    REFRESH: 'refresh',
    PRODUCE: 'produce',
    LIT: 'lit'
});

/** Where a line stands, as the status strip shows it. */
export const LINE_STATE = Object.freeze({ RUNNING: 'running', PAUSED: 'paused', STOPPED: 'stopped', WAITING: 'waiting' });

/** A clock's progress, or null when it has no whole to count down. */
const progressOf = (inMs, totalMs) => (Number(totalMs) > 0 ? { inMs: Math.max(0, Number(inMs) || 0), totalMs: Number(totalMs) } : null);

/** A time inside a sentence: non-breaking, so a tooltip never wraps between its parts. */
const timeIn = (ms) => countdownText(ms).replace(/ /g, ' ');
const lengthIn = (ms) => lengthText(ms).replace(/ /g, ' ');

/** The live readers the timer lines take. */
export function liveTimerSources() {
    return {
        typeOf: getTokenType,
        allTypes: getAllTokenTypes,
        tokenName,
        itemName: (id) => getItem(id)?.name || id,
        recipeName: (id) => getRecipe(id)?.name || id,
        workerOf: BoardState.workerOf,
        demolishMs: Demolition.DEMOLISH_MS,
        eventLeave: (instance) => {
            const leave = NodeLife.leaveOf(instance);
            return leave ? { ...leave, buff: EventTokens.isEventBuff(instance) } : null;
        },
        spawnerStatus: SpawnerSystem.spawnerStatus,
        nextGrowth: TimedChanges.nextGrowth,
        field: Fields.fieldState,
        respawn: Respawn.respawnState,
        passive: (instance) => ({ lines: PassiveProduction.linesOf(instance), nextInMs: PassiveProduction.nextInMs(instance), lapMs: PassiveProduction.lapMs() }),
        shrine: Shrines.shrineState
    };
}

/** "1 Oak Seedling", "1 Oak Seedling and 2 Resin". */
function itemsSpoken(lines, src) {
    return lines.map(l => `${l.quantity} ${src.itemName(l.itemId)}`).join(' and ');
}

/** "an Oak Tree", "an Oak Tree or a Birch Tree". */
function eachWithArticle(names) {
    return names.map(withArticle).join(' or ');
}

/** "Oak Forest", "Oak Forest or Wild Oak Forest": any one of them will do, after "its own". */
function anyOf(typeIds, src) {
    const names = (typeIds || []).map(id => src.tokenName(id));
    return names.length < 2 ? names[0] || '' : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
}

const regrowCache = new WeakMap();

/**
 * Whether a Token type is what a used-up Token leaves behind (a felled Oak Tree's Stump): its
 * growth is then that Token coming back, a respawn, not a new growth.
 */
export function leftByRegrow(typeId, allTypes) {
    if (!typeId || !allTypes || typeof allTypes !== 'object') return false;
    let left = regrowCache.get(allTypes);
    if (!left) {
        left = new Set();
        for (const def of Object.values(allTypes)) {
            const respawn = respawnOf(def);
            if (respawn?.mode === 'regrow' && respawn.into) left.add(respawn.into);
        }
        regrowCache.set(allTypes, left);
    }
    return left.has(typeId);
}

/** A marked Token's line: its countdown once a hero is on it, else what it waits for. */
export function demolitionLine(instance, src) {
    const worked = !!src.workerOf?.(instance.id);
    const left = (Number(src.demolishMs) || 0) - (Number(instance.cycleElapsedMs) || 0);
    return worked
        ? { kind: TIMER_KIND.DEMOLITION, icon: 'clock', label: 'Demolishing', text: countdownText(left), tip: `Marked for demolition: gone in ${timeIn(left)}`, tone: 'warning', state: LINE_STATE.RUNNING, progress: progressOf(left, src.demolishMs) }
        : { kind: TIMER_KIND.DEMOLITION, icon: 'clock', label: 'Marked for demolition', text: '–', tip: 'Marked for demolition: waiting for a hero with Construction', tone: 'warning', state: LINE_STATE.WAITING, progress: null };
}

/** A timed node's time until it leaves the mat, worked or not: an event's time, a fishing spot's stay. */
export function leaveLine(leave) {
    return {
        kind: TIMER_KIND.LEAVE, icon: 'clock', label: t('events.card.leaving'), text: countdownText(leave.inMs),
        tip: t(leave.buff ? 'events.card.buffTip' : 'events.card.nodeTip', { time: timeIn(leave.inMs) }),
        state: LINE_STATE.RUNNING, progress: progressOf(leave.inMs, leave.totalMs)
    };
}

/**
 * A spawner's state: its next spawn, or why it waits. `spawner` is `SpawnerSystem`'s own state; the
 * family's count is the card's own business. Only a spawner counting to its next spawn has a clock.
 */
export function spawnLine(def, status, src) {
    const names = (def.spawner?.spawns || []).filter(e => e?.typeId).map(e => src.tokenName(e.typeId));
    const spawns = names.join(' or ');
    const head = `Spawns ${spawns || 'nodes'}.`;
    const label = names.length ? `Spawning ${eachWithArticle(names)}` : 'Spawning';
    const line = (text, tip, extra = {}) => ({
        kind: TIMER_KIND.SPAWN, icon: 'spawn', label, spawner: status.state, text, tip: `${head} ${tip}`,
        state: LINE_STATE.WAITING, progress: null, ...extra
    });
    switch (status.state) {
        case 'at_cap':
            return line('full', 'Its family is full: it waits for room.', { tone: 'warning' });
        case 'needs_item':
            return line('needs items', `Waiting for ${(status.needs || []).map(src.itemName).join(', ')}.`, { tone: 'danger', alert: true, state: LINE_STATE.STOPPED });
        case 'no_room':
            return line('no room', 'No room to spawn nearby.', { tone: 'warning', alert: true });
        case 'mat_full':
            return line('mat full', 'The mat is full.', { tone: 'warning', alert: true });
        default:
            return line(countdownText(status.nextInMs), `Next in ${timeIn(status.nextInMs)}.`, {
                state: LINE_STATE.RUNNING, progress: progressOf(status.nextInMs, status.intervalMs)
            });
    }
}

/**
 * A growing Token's line: its countdown, or why it waits (its owner gone, or short of
 * its cost; either way no time). What a used-up Token left behind respawns rather than grows.
 */
export function growthLine(instance, growth, src) {
    const into = src.tokenName(growth.into);
    const respawns = leftByRegrow(instance?.typeId, src.allTypes?.());
    const verb = respawns ? `Regrows into ${into}` : `Grows into ${into}`;
    const label = `${respawns ? 'Regrowing' : 'Growing'} into ${withArticle(into)}`;
    const base = {
        kind: respawns ? TIMER_KIND.REGROW : TIMER_KIND.GROW, icon: respawns ? 'regrow' : 'grow', label,
        progress: progressOf(growth.inMs, growth.totalMs)
    };
    if (growth.paused) {
        // Its own Forest or Orchard is gone, and no other one takes it: it never comes back.
        const owner = growth.owners?.length ? anyOf(growth.owners, src) : 'Forest or Orchard';
        const tip = growth.owners?.length
            ? `${verb} only while its own ${owner} stands`
            : `Won’t ${respawns ? 'regrow' : 'grow'}: no Forest or Orchard plants ${withArticle(into)}`;
        return { ...base, label: `Won’t ${respawns ? 'regrow' : 'grow'}: no ${owner}`, text: '–', tip, tone: 'warning', alert: true, state: LINE_STATE.PAUSED };
    }
    if (growth.stopped) {
        const short = (growth.cost || []).filter(c => (growth.short || []).includes(c.itemId));
        const goal = respawns ? `regrow into ${into}` : `grow into ${into}`;
        return { ...base, text: '–', tip: `Stopped: needs ${itemsSpoken(short, src)} to ${goal}`, tone: 'warning', alert: true, state: LINE_STATE.STOPPED };
    }
    const cost = growth.cost?.length ? itemsSpoken(growth.cost, src) : null;
    return { ...base, text: countdownText(growth.inMs), tip: `${verb} in ${timeIn(growth.inMs)}${cost ? `, for ${cost} from the Bank` : ''}`, state: LINE_STATE.RUNNING };
}

/** A Field's crop on its way (ripening), or the Field stopped for want of a seed; else null. */
export function fieldTimerLine(field, src) {
    const name = (id) => (id ? src.recipeName(id) : 'its crop');
    if (field.stage === 'growing') {
        return {
            kind: TIMER_KIND.RIPEN, icon: 'grow', label: `Growing ${name(field.cropId)}`, text: countdownText(field.inMs), tip: `${name(field.cropId)} growing: ripe in ${timeIn(field.inMs)}`,
            state: LINE_STATE.RUNNING, progress: progressOf(field.inMs, field.totalMs)
        };
    }
    if (field.stage !== 'ripe' && field.stopped) {
        const seeds = (field.short || []).map(id => src.itemName(id)).join(' and ');
        return {
            kind: TIMER_KIND.FIELD, icon: 'grow', label: `Waiting to sow ${name(field.pickId)}`, text: '–', tip: `Stopped: needs ${seeds} to sow ${name(field.pickId)}`, tone: 'warning', alert: true,
            state: LINE_STATE.STOPPED, progress: null
        };
    }
    return null;
}

/**
 * A Token that respawns: while it is exhausted, when it comes back (or what it waits for); before
 * that, how it will. `live` is false for the lines that only describe it (no clock is running).
 */
export function respawnLine(instance, r, src) {
    const base = { kind: TIMER_KIND.REFRESH, icon: 'regrow', state: LINE_STATE.WAITING, progress: null };
    if (r.mode === 'refill') {
        const rest = progressOf(r.inMs, r.totalMs ?? r.afterMs);
        if (r.resting && r.paused) {
            return { ...base, label: `Won’t recharge: no ${anyOf(r.owners, src)}`, text: '–', tip: `Depleted · recharges only while its own ${anyOf(r.owners, src)} stands`, tone: 'warning', alert: true, state: LINE_STATE.PAUSED, progress: rest };
        }
        if (r.resting) return { ...base, label: 'Recharging', text: countdownText(r.inMs), tip: `Depleted · recharges in ${timeIn(r.inMs)}`, state: LINE_STATE.RUNNING, progress: rest };
        return { ...base, label: 'Recharges after', text: lengthText(r.afterMs), tip: `Recharges ${lengthIn(r.afterMs)} after it depletes`, live: false };
    }
    const into = src.tokenName(r.into);
    return r.resting
        ? { ...base, label: 'Leaves behind', text: into, tip: `Depleted · leaves ${withArticle(into)}, which regrows`, live: false }
        : { ...base, label: 'Leaves behind', text: into, tip: `Leaves ${withArticle(into)} when it depletes, which regrows`, live: false };
}

/** Passive Production's next payout (the Guild Hall's, a Token's own), or null when it pays nothing. */
export function produceLine(passive, src) {
    const pays = (passive?.lines || []).filter(l => l?.itemId && Number(l.quantity) > 0);
    if (!pays.length) return null;
    return {
        kind: TIMER_KIND.PRODUCE, icon: 'clock', label: 'Next loot', text: countdownText(passive.nextInMs),
        tip: `Passive loot, once a cycle: ${pays.map(l => `${Math.floor(Number(l.quantity))} ${src.itemName(l.itemId)}`).join(', ')}, next in ${timeIn(passive.nextInMs)}`,
        state: LINE_STATE.RUNNING, progress: progressOf(passive.nextInMs, passive.lapMs)
    };
}

/**
 * A shrine's lit time: how long its blessing holds, or that it is out. `full`: lit too full for
 * another offering, so its hero waits.
 */
export function litLine(state) {
    // A shrine's lit time burns down rather than heads somewhere: no progress, so no strip.
    const base = { kind: TIMER_KIND.LIT, icon: 'clock', progress: null };
    if (!state.lit) {
        return { ...base, label: 'Out', text: '–', tip: 'Out: its blessing holds only while it is lit. A Faith hero working it lights it with an offering', tone: 'warning', state: LINE_STATE.WAITING };
    }
    const tail = state.full
        ? `full: its hero offers again once it has burned down (lit at most ${lengthIn(state.maxLitMs)})`
        : `each offering a Faith hero makes keeps it lit longer, at most ${lengthIn(state.maxLitMs)}`;
    return { ...base, label: 'Lit', text: countdownText(state.litMs), tip: `Lit: its blessing holds ${timeIn(state.litMs)} more; ${tail}`, state: LINE_STATE.RUNNING };
}

/**
 * Every running timer and stuck reason a Token has, in the card's order. A marked Token is demolition and nothing else (its own clocks stand still).
 * @returns {object[]} lines as above; descriptive ones (`live: false`) are left out
 */
export function timerLines(instance, src = liveTimerSources()) {
    const def = instance ? src.typeOf(instance.typeId) : null;
    if (!instance || !def) return [];
    if (instance.demolish === true) return [demolitionLine(instance, src)];
    const out = [];
    const leave = src.eventLeave?.(instance);
    if (leave) out.push(leaveLine(leave));
    const status = def.spawner ? src.spawnerStatus?.(instance.id) : null;
    if (status) out.push(spawnLine(def, status, src));
    const growth = src.nextGrowth?.(instance);
    if (growth) out.push(growthLine(instance, growth, src));
    const field = src.field?.(instance);
    const fieldLine = field ? fieldTimerLine(field, src) : null;
    if (fieldLine) out.push(fieldLine);
    const r = src.respawn?.(instance);
    const rest = r ? respawnLine(instance, r, src) : null;
    if (rest && rest.live !== false) out.push(rest);
    const produce = produceLine(src.passive?.(instance), src);
    if (produce) out.push(produce);
    const shrine = src.shrine?.(instance);
    if (shrine) out.push(litLine(shrine));
    return out;
}
