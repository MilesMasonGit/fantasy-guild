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
import * as Planting from '../../../systems/board/Planting.js';
import { t } from '../../../i18n/index.js';
import { countdownText, countdownWords, lengthText, lengthWords } from '../../../utils/Formatters.js';
import { withArticle } from '../../../systems/effects/toolNames.js';

/**
 * A Token's timer sentences, written once, for the Token card's status strips and Events lines.
 * Each line is `{ kind, icon, label?, text, tip, tone?, held?, alert?, state, progress }`: `label`
 * names what it is about (`Regrowing into an Oak Tree`), `text` the short figure (`4m 57s`, `3/4`),
 * `tip` the sentence, `held` why a wait that is not running holds, in words (`Needs Oak Seed`), in
 * its `tone` ({@link HELD_TONE}). `alert` marks a stuck reason the Token's problem mark also carries
 * (a spawner short of items or room, a growth or refill waiting).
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
    LIT: 'lit',
    PLANT: 'plant'
});

/** Where a line stands, as the status strip shows it. */
export const LINE_STATE = Object.freeze({ RUNNING: 'running', PAUSED: 'paused', STOPPED: 'stopped', WAITING: 'waiting' });

/** A clock's progress, or null when it has no whole to count down. */
const progressOf = (inMs, totalMs) => (Number(totalMs) > 0 ? { inMs: Math.max(0, Number(inMs) || 0), totalMs: Number(totalMs) } : null);

/**
 * The two tones a held wait says why in: WAITING clears by itself (an item arriving, a hero coming,
 * a spawned Token taken, Tokens leaving a full mat), CANT holds until the player acts. Their colours are the card's warning
 * and danger text (`TokenCard.jsx`'s `TONE_COLOUR`: gold and red).
 */
export const HELD_TONE = Object.freeze({ WAITING: 'warning', CANT: 'danger' });

/** A time inside a sentence, in the sentence spelling: non-breaking, so a tooltip never wraps between its parts. */
const timeIn = (ms) => countdownWords(ms).replace(/ /g, ' ');
const lengthIn = (ms) => lengthWords(ms).replace(/ /g, ' ');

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
        planting: Planting.nextGrowing,
        clearing: (instance) => ({ does: Planting.clearingOf(instance), into: Planting.foundationUnder(instance) }),
        passive: (instance) => ({ lines: PassiveProduction.linesOf(instance), nextInMs: PassiveProduction.nextInMs(instance), lapMs: PassiveProduction.lapMs() }),
        shrine: Shrines.shrineState
    };
}

/** "1 Oak Seedling", "1 Oak Seedling and 2 Resin". */
function itemsSpoken(lines, src) {
    return lines.map(l => `${l.quantity} ${src.itemName(l.itemId)}`).join(t('tokenTimers.and'));
}

/** "an Oak Tree", "an Oak Tree or a Birch Tree". */
function eachWithArticle(names) {
    return names.map(withArticle).join(t('tokenTimers.or'));
}

/** "Oak Forest", "Oak Forest or Wild Oak Forest": any one of them will do, after "its own". */
function anyOf(typeIds, src) {
    const names = (typeIds || []).map(id => src.tokenName(id));
    return names.length < 2 ? names[0] || '' : t('tokenTimers.anyOf', { list: names.slice(0, -1).join(', '), last: names[names.length - 1] });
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

/**
 * A marked Token's line: its countdown once a hero is on it, else what it waits for. Its hover says
 * what the demolition does (`Planting.clearingOf`): growing Farmland is emptied and its seeds lost,
 * a Token grown on Farmland turns back into it, anything else is gone.
 */
export function demolitionLine(instance, src) {
    const worked = !!src.workerOf?.(instance.id);
    const left = (Number(src.demolishMs) || 0) - (Number(instance.cycleElapsedMs) || 0);
    const clearing = src.clearing?.(instance) || null;
    const does = clearing?.does === 'empty' || clearing?.does === 'foundation' ? clearing.does : 'remove';
    const into = clearing?.into ? src.tokenName(clearing.into) : '';
    const workedTip = does === 'empty'
        ? t('planting.clearEmptyIn', { time: timeIn(left) })
        : does === 'foundation' ? t('planting.clearBackIn', { into, time: timeIn(left) }) : t('tokenTimers.demolishingTip', { time: timeIn(left) });
    const waitingTip = does === 'empty'
        ? t('planting.clearEmptyMarked')
        : does === 'foundation' ? t('planting.clearBackMarked', { into }) : t('tokenTimers.markedTip');
    return worked
        ? { kind: TIMER_KIND.DEMOLITION, icon: 'clock', label: t('tokenTimers.demolishing'), text: countdownText(left), tip: workedTip, tone: 'warning', state: LINE_STATE.RUNNING, progress: progressOf(left, src.demolishMs) }
        : { kind: TIMER_KIND.DEMOLITION, icon: 'clock', label: t('tokenTimers.marked'), text: '–', tip: waitingTip, held: t('tokenTimers.heldHero'), tone: HELD_TONE.WAITING, state: LINE_STATE.WAITING, progress: null };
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
    const spawns = names.join(t('tokenTimers.or'));
    const head = t('tokenTimers.spawns', { spawns: spawns || t('tokenTimers.spawnsNodes') });
    const label = names.length ? t('tokenTimers.spawningA', { what: eachWithArticle(names) }) : t('tokenTimers.spawning');
    const line = (text, tip, extra = {}) => ({
        kind: TIMER_KIND.SPAWN, icon: 'spawn', label, spawner: status.state, text, tip: t('tokenTimers.spawnTip', { head, tip }),
        state: LINE_STATE.WAITING, progress: null, ...extra
    });
    switch (status.state) {
        case 'at_cap':
            return line(t('tokenTimers.full'), t('tokenTimers.fullTip'), { tone: HELD_TONE.WAITING, held: t('tokenTimers.heldFull') });
        case 'needs_item': {
            const items = (status.needs || []).map(src.itemName).join(', ');
            return line(t('tokenTimers.needsItems'), t('tokenTimers.waitingFor', { items }), {
                tone: HELD_TONE.WAITING, alert: true, state: LINE_STATE.STOPPED, held: items ? t('tokenTimers.heldNeeds', { what: items }) : t('tokenTimers.heldNeedsItems')
            });
        }
        case 'no_room':
            return line(t('tokenTimers.noRoom'), t('tokenTimers.noRoomTip'), { tone: HELD_TONE.CANT, alert: true, held: t('tokenTimers.heldNoRoom') });
        case 'mat_full':
            return line(t('tokenTimers.matFull'), t('tokenTimers.matFullTip'), { tone: HELD_TONE.WAITING, alert: true, held: t('tokenTimers.heldMatFull') });
        default:
            return line(countdownText(status.nextInMs), t('tokenTimers.nextIn', { time: timeIn(status.nextInMs) }), {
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
    const verb = t(respawns ? 'tokenTimers.regrowsInto' : 'tokenTimers.growsInto', { into });
    const label = t(respawns ? 'tokenTimers.regrowingInto' : 'tokenTimers.growingInto', { into: withArticle(into) });
    const base = {
        kind: respawns ? TIMER_KIND.REGROW : TIMER_KIND.GROW, icon: respawns ? 'regrow' : 'grow', label,
        progress: progressOf(growth.inMs, growth.totalMs)
    };
    if (growth.paused) {
        // Its own Forest or Orchard is gone, and no other one takes it: it never comes back.
        const owner = growth.owners?.length ? anyOf(growth.owners, src) : t('tokenTimers.forestOrOrchard');
        const tip = growth.owners?.length
            ? t('tokenTimers.ownerOnly', { verb, owner })
            : t(respawns ? 'tokenTimers.wontRegrowNoPlants' : 'tokenTimers.wontGrowNoPlants', { into: withArticle(into) });
        return {
            ...base, label: t(respawns ? 'tokenTimers.wontRegrow' : 'tokenTimers.wontGrow', { owner }), text: '–', tip,
            held: t('tokenTimers.heldNeeds', { what: owner }), tone: HELD_TONE.CANT, alert: true, state: LINE_STATE.PAUSED
        };
    }
    if (growth.stopped) {
        const short = (growth.cost || []).filter(c => (growth.short || []).includes(c.itemId));
        const goal = t(respawns ? 'tokenTimers.goalRegrow' : 'tokenTimers.goalGrow', { into });
        return {
            ...base, text: '–', tip: t('tokenTimers.stoppedNeeds', { items: itemsSpoken(short, src), goal }),
            held: t('tokenTimers.heldNeeds', { what: short.map(c => src.itemName(c.itemId)).join(t('tokenTimers.and')) }), tone: HELD_TONE.WAITING, alert: true, state: LINE_STATE.STOPPED
        };
    }
    const cost = growth.cost?.length ? itemsSpoken(growth.cost, src) : null;
    return { ...base, text: countdownText(growth.inMs), tip: t(cost ? 'tokenTimers.growsInCost' : 'tokenTimers.growsIn', { verb, time: timeIn(growth.inMs), cost }), state: LINE_STATE.RUNNING };
}

/** A Field's crop on its way (ripening), or the Field stopped for want of a seed; else null. */
export function fieldTimerLine(field, src) {
    const name = (id) => (id ? src.recipeName(id) : t('tokenTimers.itsCrop'));
    if (field.stage === 'growing') {
        return {
            kind: TIMER_KIND.RIPEN, icon: 'grow', label: t('tokenTimers.fieldGrowing', { crop: name(field.cropId) }), text: countdownText(field.inMs), tip: t('tokenTimers.fieldGrowingTip', { crop: name(field.cropId), time: timeIn(field.inMs) }),
            state: LINE_STATE.RUNNING, progress: progressOf(field.inMs, field.totalMs)
        };
    }
    if (field.stage !== 'ripe' && field.stopped) {
        const seeds = (field.short || []).map(id => src.itemName(id)).join(t('tokenTimers.and'));
        return {
            kind: TIMER_KIND.FIELD, icon: 'grow', label: t('tokenTimers.waitingToSow', { crop: name(field.pickId) }), text: '–', tip: t('tokenTimers.sowStopped', { seeds, crop: name(field.pickId) }),
            held: seeds ? t('tokenTimers.heldNeeds', { what: seeds }) : t('tokenTimers.heldNeedsItems'), tone: HELD_TONE.WAITING, alert: true,
            state: LINE_STATE.STOPPED, progress: null
        };
    }
    return null;
}

/**
 * Farmland growing what was planted in it (`Planting.nextGrowing`): what it grows into and when,
 * and the seeds clearing it would lose.
 */
export function plantLine(growing, src) {
    const into = src.tokenName(growing.typeId);
    const seeds = itemsSpoken(growing.seeds || [], src);
    return {
        kind: TIMER_KIND.PLANT, icon: 'grow', label: t('tokenTimers.growingInto', { into: withArticle(into) }), text: countdownText(growing.inMs),
        tip: seeds ? t('planting.growingTipSeeds', { into: withArticle(into), time: timeIn(growing.inMs), seeds }) : t('planting.growingTip', { into: withArticle(into), time: timeIn(growing.inMs) }),
        state: LINE_STATE.RUNNING, progress: progressOf(growing.inMs, growing.totalMs)
    };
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
            const owner = anyOf(r.owners, src);
            return {
                ...base, label: t('tokenTimers.wontRecharge', { owner }), text: '–', tip: t('tokenTimers.rechargeOwnerOnly', { owner }),
                held: t('tokenTimers.heldNeeds', { what: owner }), tone: HELD_TONE.CANT, alert: true, state: LINE_STATE.PAUSED, progress: rest
            };
        }
        if (r.resting) return { ...base, label: t('tokenTimers.recharging'), text: countdownText(r.inMs), tip: t('tokenTimers.rechargesIn', { time: timeIn(r.inMs) }), state: LINE_STATE.RUNNING, progress: rest };
        return { ...base, label: t('tokenTimers.rechargesAfter'), text: lengthText(r.afterMs), tip: t('tokenTimers.rechargesAfterTip', { time: lengthIn(r.afterMs) }), live: false };
    }
    const into = src.tokenName(r.into);
    // A Field standing on its Farmland: its last harvest turns it back into that Farmland, empty.
    if (r.mode === Respawn.RETURN) {
        return { ...base, label: t('planting.turnsBackInto'), text: into, tip: t('planting.turnsBackTip', { into }), live: false };
    }
    return r.resting
        ? { ...base, label: t('tokenTimers.leavesBehind'), text: into, tip: t('tokenTimers.leavesRestingTip', { into: withArticle(into) }), live: false }
        : { ...base, label: t('tokenTimers.leavesBehind'), text: into, tip: t('tokenTimers.leavesTip', { into: withArticle(into) }), live: false };
}

/** Passive Production's next payout (the Guild Hall's, a Token's own), or null when it pays nothing. */
export function produceLine(passive, src) {
    const pays = (passive?.lines || []).filter(l => l?.itemId && Number(l.quantity) > 0);
    if (!pays.length) return null;
    return {
        kind: TIMER_KIND.PRODUCE, icon: 'clock', label: t('tokenTimers.nextLoot'), text: countdownText(passive.nextInMs),
        tip: t('tokenTimers.passiveTip', { loot: pays.map(l => `${Math.floor(Number(l.quantity))} ${src.itemName(l.itemId)}`).join(', '), time: timeIn(passive.nextInMs) }),
        state: LINE_STATE.RUNNING, progress: progressOf(passive.nextInMs, passive.lapMs)
    };
}

/**
 * A shrine's lit time: how long its blessing holds, or that it is out. `full`: lit too full for
 * another offering, so its hero waits.
 */
export function litLine(state) {
    // Its progress is the lit time left of its most: every wait bar drains, so a shrine's reads as any other.
    const base = { kind: TIMER_KIND.LIT, icon: 'clock', progress: progressOf(state.litMs, state.maxLitMs) };
    if (!state.lit) {
        return { ...base, label: t('tokenTimers.out'), text: '–', tip: t('tokenTimers.outTip'), held: t('tokenTimers.heldOffering'), tone: HELD_TONE.WAITING, state: LINE_STATE.WAITING, progress: null };
    }
    const tail = state.full
        ? t('tokenTimers.litFull', { max: lengthIn(state.maxLitMs) })
        : t('tokenTimers.litMore', { max: lengthIn(state.maxLitMs) });
    return { ...base, label: t('tokenTimers.lit'), text: countdownText(state.litMs), tip: t('tokenTimers.litTip', { time: timeIn(state.litMs), tail }), state: LINE_STATE.RUNNING };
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
    const growing = src.planting?.(instance);
    if (growing) out.push(plantLine(growing, src));
    const r = src.respawn?.(instance);
    const rest = r ? respawnLine(instance, r, src) : null;
    if (rest && rest.live !== false) out.push(rest);
    const produce = produceLine(src.passive?.(instance), src);
    if (produce) out.push(produce);
    const shrine = src.shrine?.(instance);
    if (shrine) out.push(litLine(shrine));
    return out;
}
