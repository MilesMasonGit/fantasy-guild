// Fantasy Guild — test helpers: the random numbers a test's runs and harvests draw

import { vi } from 'vitest';
import { mulberry32 } from '../../systems/atlas/seededRandom.js';

/**
 * **For tests only.** Points `Math.random` at a fresh stream from `seed`, so runs meant to end alike
 * (small steps, big steps, the catch-up) each draw the same numbers from their start, as the bench
 * reseeds each scenario. Returns the spy; `spy.mockRestore()` gives the test's seeded stream back.
 */
export function sameRolls(seed = 860) {
    const next = mulberry32(seed);
    return vi.spyOn(Math, 'random').mockImplementation(() => next());
}

/**
 * **For tests only.** Every draw reads high, so any chance under 100 (a perk's, a drop's) misses,
 * while a Field is harvested: its harvests are a count and draw nothing. Returns the restore.
 */
export function highRolls() {
    const rolls = vi.spyOn(Math, 'random').mockReturnValue(0.999);
    return () => rolls.mockRestore();
}
