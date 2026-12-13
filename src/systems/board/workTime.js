// how long work and growth take once rules have moved them: the floors every reader shares

import { MAX_SPEED_UP_CUT } from '../../config/loopConstants.js';
import { PASSIVE_LAP_BASE_MS } from '../../config/registries/tokenConstants.js';

/**
 * Pure: no board, no registry. The board's readers (`TileModifiers.workTimeOf`, `growTimeOf`) and
 * the progression ledger's rate calculator both floor through these, so a rate worked out away from
 * the board is the rate the board runs at.
 */

/**
 * The standard floor for speed-ups: a time sped up by any stack of rules never falls below
 * `1 - MAX_SPEED_UP_CUT` of its authored length. A slow-down passes untouched. Every speed-up
 * reader floors through this one function (work time in `TileModifiers.workTimeOf`, grow time in
 * `TileModifiers.growTimeOf`), so the number is one number.
 *
 * Written `base - base × cut` rather than `base × (1 - cut)`: `1 - 0.8` is 0.19999999999999996 in
 * floating point, which would floor a 10 s vein at 1999.9999999999995 ms.
 *
 * @param {number} baseMs the authored time
 * @param {number} resolvedMs the time after every rule
 */
export function floorSpeedUp(baseMs, resolvedMs) {
    if (!Number.isFinite(baseMs)) return resolvedMs;
    const floor = baseMs - baseMs * MAX_SPEED_UP_CUT;
    return resolvedMs < floor ? floor : resolvedMs;
}

/** No work cycle is shorter than this, which the catch-up's 1 s steps rely on (`loopConstants.MAX_TICK_DELTA_MS`). */
export const MIN_WORK_CYCLE_MS = 1000;

/** A work cycle's authored length when neither its recipe nor its Token gives one. */
const DEFAULT_WORK_MS = 10000;

/**
 * One round of work's authored length, before any rule: the active recipe's own time (`io`, from
 * `RecipeResolver.effectiveIO`), else the work config's, else 10 s. ⚠️ `BoardRunner.tick` writes the
 * same rule inline; keep the two the same.
 */
export function authoredWorkMs(io, config) {
    return io?.cycleTimeMs || config?.cycleTimeMs || DEFAULT_WORK_MS;
}

/**
 * One round of work's length from its authored time and the time every rule resolved it to: floored
 * by {@link floorSpeedUp}, never under {@link MIN_WORK_CYCLE_MS}.
 */
export function flooredWorkTime(baseMs, resolvedMs) {
    return Math.max(MIN_WORK_CYCLE_MS, floorSpeedUp(baseMs, resolvedMs));
}

/**
 * Passive Production's lap from the length every Lap Time rule resolved it to: floored like any
 * speed-up, then held to the whole second, so the catch-up's 1 s steps land on a payout exactly as
 * live ticks do and the lap reads "8m", never "7m 59s". The game (`PassiveProduction.lapMs`) and the
 * ledger's rate calculator both take the lap from here.
 */
export function passiveLapMs(resolvedMs) {
    const ms = floorSpeedUp(PASSIVE_LAP_BASE_MS, Number.isFinite(resolvedMs) ? resolvedMs : PASSIVE_LAP_BASE_MS);
    return Math.max(1000, Math.round(ms / 1000) * 1000);
}
