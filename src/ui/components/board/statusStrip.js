import { timerLines, liveTimerSources, LINE_STATE } from './tokenTimers.js';
import { countdownText } from '../../../utils/Formatters.js';

/**
 * The Token card's status strips: one per wait a Token has, running or held (regrowing,
 * recharging, the next spawn, leaving the mat, a crop growing or waiting to sow, the next loot, a
 * shrine's lit time, a demolition), each its timer line's words over a draining wait bar with the
 * time left written on it. A held wait's bar holds where it stands and says why in words, in its
 * tone. Nothing for a node that is simply ready.
 *
 * A strip reads a timer line (`timerLines`) as it is: its `state`, its `progress` (`{ inMs, totalMs }
 * | null`, null when nothing counts down) and, held, its `held` words.
 */

/** Where a strip stands: a timer line's own state. */
export const STRIP_STATE = LINE_STATE;

const STATES = new Set(Object.values(STRIP_STATE));

/**
 * One timer line as a strip, or null for a line that is no wait. `fill` is how much of the wait is
 * left, 0 to 1 (the bar drains); `time` the time left, compact, or for a held wait the words for why.
 */
export function stripOf(line) {
    if (!line || !line.kind) return null;
    const state = STATES.has(line.state) ? line.state : STRIP_STATE.RUNNING;
    const progress = line.progress && line.progress.totalMs > 0 ? line.progress : null;
    const running = state === STRIP_STATE.RUNNING && !!progress;
    const inMs = progress ? Math.max(0, Math.min(progress.totalMs, Number(progress.inMs) || 0)) : 0;
    return {
        kind: line.kind,
        icon: line.icon,
        line: line.label || '',
        time: running ? countdownText(inMs) : (line.held || line.text || ''),
        tip: line.tip,
        tone: line.tone,
        state: running ? STRIP_STATE.RUNNING : state === STRIP_STATE.RUNNING ? STRIP_STATE.WAITING : state,
        held: !running,
        progress: progress ? { inMs, totalMs: progress.totalMs } : null,
        fill: progress ? inMs / progress.totalMs : 0
    };
}

/** Every strip a Token's card shows, in the timer lines' order. */
export function statusStrips(instance, src = liveTimerSources()) {
    if (!instance) return [];
    return timerLines(instance, src).map(stripOf).filter(Boolean);
}
