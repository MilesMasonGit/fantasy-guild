import { timerLines, liveTimerSources, TIMER_KIND } from './tokenTimers.js';

/**
 * The Token card's status strips: one per thing under way over time (regrowing, recharging, the
 * next spawn, leaving the mat, a crop growing), each its timer line's words, the time left as a
 * clock and how far along it is. Nothing for a node that is simply ready.
 *
 * A strip reads a timer line (`timerLines`). Where the line carries `state` and `progress`
 * (`{ inMs, totalMs } | null`) those are used as they are; where it does not, both are read from
 * the same engine source the line was written from.
 */

/** Where a strip stands. */
export const STRIP_STATE = Object.freeze({
    RUNNING: 'running',
    PAUSED: 'paused',
    STOPPED: 'stopped',
    WAITING: 'waiting'
});

const STATES = new Set(Object.values(STRIP_STATE));

/**
 * The kinds a strip can carry. A shrine's lit time is not one: it burns down rather than heads
 * somewhere. `regrow` and `refresh` are the kinds the node lifecycle adds.
 */
const STRIP_KINDS = new Set([
    TIMER_KIND.DEMOLITION, TIMER_KIND.LEAVE, TIMER_KIND.SPAWN, TIMER_KIND.GROW, TIMER_KIND.RIPEN,
    TIMER_KIND.RESPAWN, TIMER_KIND.PRODUCE, 'regrow', 'refresh'
]);

/** Time left as a clock: `0:40`, `12:05`, `1:02:30`. */
export function clockText(ms) {
    const total = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = String(total % 60).padStart(2, '0');
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

const running = (inMs, totalMs, state = STRIP_STATE.RUNNING) => ({ state, progress: { inMs: Number(inMs) || 0, totalMs: Number(totalMs) || 0 } });

/** A line's state and progress from today's sources, for a line that carries neither. */
function derive(line, instance, src) {
    switch (line.kind) {
        case TIMER_KIND.DEMOLITION: {
            if (!src.workerOf?.(instance.id)) return null;
            const total = Number(src.demolishMs) || 0;
            return running(total - (Number(instance.cycleElapsedMs) || 0), total);
        }
        case TIMER_KIND.LEAVE: {
            const leave = src.eventLeave?.(instance);
            return leave ? running(leave.inMs, leave.totalMs) : null;
        }
        case TIMER_KIND.SPAWN: {
            const status = src.spawnerStatus?.(instance.id);
            if (status?.state !== 'spawning') return null;
            const total = status.intervalMs ?? src.spawnInterval?.(src.typeOf(instance.typeId));
            return running(status.nextInMs, total);
        }
        case TIMER_KIND.GROW:
        case 'regrow': {
            const g = src.nextGrowth?.(instance);
            if (!g) return null;
            return running(g.inMs, g.totalMs, g.paused ? STRIP_STATE.PAUSED : g.stopped ? STRIP_STATE.STOPPED : STRIP_STATE.RUNNING);
        }
        case TIMER_KIND.RIPEN: {
            const field = src.field?.(instance);
            return field?.stage === 'growing' ? running(field.inMs, field.totalMs) : null;
        }
        case TIMER_KIND.RESPAWN:
        case 'refresh': {
            const r = src.respawn?.(instance);
            if (!r?.resting || r.mode !== 'refill') return null;
            return running(r.inMs, r.totalMs ?? r.afterMs, r.paused ? STRIP_STATE.PAUSED : STRIP_STATE.RUNNING);
        }
        case TIMER_KIND.PRODUCE: {
            const passive = src.passive?.(instance);
            return passive ? running(passive.nextInMs, passive.lapMs) : null;
        }
        default:
            return null;
    }
}

/**
 * One timer line as a strip, or null when nothing counts down. `fill` is how far along it is, 0
 * to 1; `time` the clock, or the word for a clock that stands still.
 */
export function stripOf(line, instance, src) {
    if (!line || !STRIP_KINDS.has(line.kind)) return null;
    const own = line.progress !== undefined;
    const read = own ? { state: line.state, progress: line.progress } : derive(line, instance, src);
    const progress = read?.progress;
    if (!progress || !(progress.totalMs > 0)) return null;
    const state = STATES.has(read.state) ? read.state : STRIP_STATE.RUNNING;
    const inMs = Math.max(0, Math.min(progress.totalMs, Number(progress.inMs) || 0));
    const held = state === STRIP_STATE.PAUSED || state === STRIP_STATE.STOPPED;
    return {
        kind: line.kind,
        icon: line.icon,
        line: line.label || '',
        time: state === STRIP_STATE.RUNNING ? clockText(inMs) : state,
        tip: line.tip,
        tone: line.tone || (held ? 'warning' : undefined),
        state,
        progress: { inMs, totalMs: progress.totalMs },
        fill: 1 - inMs / progress.totalMs
    };
}

/** Every strip a Token's card shows, in the timer lines' order. */
export function statusStrips(instance, src = liveTimerSources()) {
    if (!instance) return [];
    return timerLines(instance, src).map(line => stripOf(line, instance, src)).filter(Boolean);
}
