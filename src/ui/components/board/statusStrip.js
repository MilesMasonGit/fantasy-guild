import { timerLines, liveTimerSources, TIMER_KIND, LINE_STATE } from './tokenTimers.js';

/**
 * The Token card's status strips: one per thing under way over time (regrowing, recharging, the
 * next spawn, leaving the mat, a crop growing), each its timer line's words, the time left as a
 * clock and how far along it is. Nothing for a node that is simply ready.
 *
 * A strip reads a timer line (`timerLines`) as it is: its `state` and its `progress`
 * (`{ inMs, totalMs } | null`, null when nothing counts down).
 */

/** Where a strip stands: a timer line's own state. */
export const STRIP_STATE = LINE_STATE;

const STATES = new Set(Object.values(STRIP_STATE));

/** The kinds a strip can carry. A shrine's lit time is not one: it burns down rather than heads somewhere. */
const STRIP_KINDS = new Set([
    TIMER_KIND.DEMOLITION, TIMER_KIND.LEAVE, TIMER_KIND.SPAWN, TIMER_KIND.GROW, TIMER_KIND.REGROW, TIMER_KIND.RIPEN,
    TIMER_KIND.REFRESH, TIMER_KIND.PRODUCE
]);

/** Time left as a clock: `0:40`, `12:05`, `1:02:30`. */
export function clockText(ms) {
    const total = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = String(total % 60).padStart(2, '0');
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/**
 * One timer line as a strip, or null when nothing counts down. `fill` is how far along it is, 0
 * to 1; `time` the clock, or the word for a clock that stands still.
 */
export function stripOf(line) {
    if (!line || !STRIP_KINDS.has(line.kind)) return null;
    const progress = line.progress;
    if (!progress || !(progress.totalMs > 0)) return null;
    const state = STATES.has(line.state) ? line.state : STRIP_STATE.RUNNING;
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
    return timerLines(instance, src).map(stripOf).filter(Boolean);
}
