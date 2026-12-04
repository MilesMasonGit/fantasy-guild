// a new place's first opening: the time it is given on its own clocks before the guild first sees it

import { EventBus } from '../core/EventBus.js';
import { CATCH_UP } from '../../config/loopConstants.js';
import { mulberry32, seedFromText } from '../atlas/seededRandom.js';
import { logger } from '../../utils/Logger.js';
import * as BoardState from './BoardState.js';
import * as TimedChanges from './TimedChanges.js';
import * as FishingSpots from './FishingSpots.js';

/**
 * ⭐ A place the map makes opens already grown (owner): the first time the guild arrives, before
 * anyone sees it, the place is given {@link OPENING_MS} on its own clocks, so whatever it spawns is
 * there as it would be had the guild waited that long: each Forest's and Orchard's trees, each enemy
 * camp's enemies, the fishing spots on its water, anything that grows. `Atlas.travel` calls it once,
 * on the live board with the Hall already down, for a Region its writing marked (`unopened`).
 *
 * Only the place's own clocks run, in the catch-up's steps: the timed changes and the fishing spots'
 * arrivals, in the order the board tick runs them. No hero works, walks or fights, no enemy moves,
 * no event lands, no loot falls, no game time or playtime passes, and nothing is paid or given
 * (`TimedChanges.tick`'s `opening`: no Passive Production, no spawner upkeep, no growth cost). The bus
 * is quiet, so no banner, callout or sound tells of each arrival.
 *
 * ⚠️ It draws from its own generator only, seeded from the Region's seed, and names what it makes
 * after the Region (`BoardState.namingTokens`), never from `Math.random` or the clock: the same place
 * opens the same whenever it is settled and whatever stands on other mats.
 */

/**
 * How long a new place has run when the guild first sees it: long enough for the slowest spawner the
 * content holds to fill (an Ebony Forest's four trees, 80 s apart; a boss's camp, 300 s) and for the
 * common Fishing Spot (a wait of 1.5 to 4.5 minutes, at most three on a mat) to stand at its most.
 */
export const OPENING_MS = 15 * 60 * 1000;

/** The prefix of the ids a Region's opening gives what it makes: after the Region, never a map fixture's. */
export function openingIdPrefix(regionId) {
    return `tok_${regionId}_o`;
}

/**
 * Run a new place's first opening on the live board (see the module header).
 *
 * @param {{id: string, seed: number}} region  the Region the live board is
 * @param {{ms?: number, stepMs?: number}} [options]
 * @returns {number} how many Tokens stand on the mat now that did not before
 */
export function openPlace(region, { ms = OPENING_MS, stepMs = CATCH_UP.STEP_MS } = {}) {
    if (!region?.id || !(ms > 0)) return 0;
    const before = BoardState.tokens().length;
    const random = mulberry32(seedFromText(`opening:${Number(region.seed) >>> 0}`));
    const wasQuiet = EventBus.isQuiet();
    if (!wasQuiet) EventBus.setQuiet(true);
    try {
        BoardState.namingTokens(openingIdPrefix(region.id), () => {
            for (let t = 0; t < ms; t += stepMs) {
                const delta = Math.min(stepMs, ms - t);
                TimedChanges.tick(delta, random, { opening: true });
                FishingSpots.tick(delta, random);
            }
        });
    } finally {
        if (!wasQuiet) EventBus.setQuiet(false);
    }
    const came = BoardState.tokens().length - before;
    logger.info('FirstOpening', `${region.id} opened grown: ${came} Tokens came in its first ${Math.round(ms / 60000)} minutes`);
    return came;
}
