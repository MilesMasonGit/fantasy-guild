import { timerLines, liveTimerSources, TIMER_KIND, LINE_STATE } from './tokenTimers.js';

/**
 * The wait a Token shows on the mat, on its hover moment only: a draining wait bar with the time
 * left on it, the same wait its card shows as a bar (`tokenTimers.js`). Nothing at rest.
 */

/** How often a hovered Token's wait bar re-reads its wait, in ms: the time shows whole seconds. */
export const COUNTDOWN_POLL_MS = 1000;

/**
 * The waits a hovered Token shows on the mat, first found first: leaving the mat, recharging,
 * regrowing, a shrine's lit time, a Field's crop, Farmland's planting, a spawner's next spawn, the next loot. A growing
 * Sapling and a demolition are the card's alone.
 */
export const MAT_WAIT_KINDS = Object.freeze([
    TIMER_KIND.LEAVE, TIMER_KIND.REFRESH, TIMER_KIND.REGROW, TIMER_KIND.LIT, TIMER_KIND.RIPEN, TIMER_KIND.PLANT, TIMER_KIND.SPAWN, TIMER_KIND.PRODUCE
]);

/**
 * The wait Token `instance` shows on the mat now, as `{ kind, inMs, totalMs }` (`kind` a
 * `TIMER_KIND`), or null when none runs: a ready node, a held wait (its words are on its card), a
 * Token marked for demolition.
 */
export function nodeWaitOf(instance, src = liveTimerSources()) {
    if (!instance || instance.demolish === true) return null;
    const lines = timerLines(instance, src);
    for (const kind of MAT_WAIT_KINDS) {
        const line = lines.find(l => l.kind === kind && l.state === LINE_STATE.RUNNING && l.progress?.totalMs > 0);
        if (line) return { kind, inMs: Math.max(0, Math.min(line.progress.totalMs, line.progress.inMs)), totalMs: line.progress.totalMs };
    }
    return null;
}
