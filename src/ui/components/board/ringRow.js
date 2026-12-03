/**
 * Rings: a number inside a ring that fills or empties, for a cycle and XP. The mat's
 * Tokens no longer draw them: a worked Token shows its work bar (`WorkBarLayer`).
 */
import { countdownText } from '../../../utils/Formatters.js';

/**
 * A ring's diameter in mat units: a little under a third of a 1×1 Token's 128 u art, so three fit side by side along its bottom. Fixed in mat units
 * like the other badges, so it scales with the mat, not with the art's pixel steps.
 */
export const RING_D_U = 40;

export const RING_STROKE_U = RING_D_U * 3 / 28;

/**
 * The cycle ring's number: the time left (`countdownText`), never below 1s while the cycle is
 * still running (it reads `3s`, `2s`, `1s`).
 */
export function cycleSecondsText(elapsedMs, cycleTimeMs) {
    if (!(cycleTimeMs > 0)) return '';
    return countdownText(Math.max(1000, cycleTimeMs - (elapsedMs || 0)));
}

/**
 * A count short enough to sit inside a ring: `7`, `250`, `1.2k`, `12k`, `3M`.
 */
export function ringCount(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return '';
    const a = Math.abs(v);
    if (a < 1000) return String(Math.round(v));
    if (a < 10000) return `${(v / 1000).toFixed(1).replace(/\.0$/, '')}k`;
    if (a < 1e6) return `${Math.round(v / 1000)}k`;
    return `${(v / 1e6).toFixed(a < 1e7 ? 1 : 0).replace(/\.0$/, '')}M`;
}

/** How often a turn countdown re-reads its game-time clock (ms). */
export const TURN_COUNTDOWN_REFRESH_MS = 250;
