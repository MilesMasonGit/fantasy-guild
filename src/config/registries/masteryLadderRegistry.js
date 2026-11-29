// The shared mastery ladder and its XP curve (loader)

import { DatabaseManager } from '../DatabaseManager.js';
import { normaliseMasteryLadder } from './mastery.js';

/**
 * The one ladder every kind climbs and the curve its levels sit on, read from
 * `data/masteryLadder.json` (shape: `mastery.js` `normaliseMasteryLadder`). With no file every kind
 * still levels on the placeholder curve, and no step gives anything.
 *
 * ⚠️ **Never hand-edit `data/masteryLadder.json`.** The CMS writes it wholesale on Sync.
 */
function loadAuthored() {
    let authored = null;
    for (const [path, module] of Object.entries(DatabaseManager.masteryLadderFilesSingle || {})) {
        try {
            authored = { ...(authored || {}), ...(module.default || module) };
        } catch (error) {
            console.warn(`[MasteryLadder] Error loading the ladder from ${path}:`, error);
        }
    }
    return authored;
}

/** The file as authored, bad rows included, for the boot audit (null with no file). */
const AUTHORED = loadAuthored();

let current = normaliseMasteryLadder(AUTHORED);
let version = 0;

/** The ladder file as authored, or null when there is none. */
export function authoredMasteryLadder() {
    return AUTHORED;
}

/** The ladder's steps in level order (`mastery.masteryLadderOf`). */
export function masteryLadder() {
    return current.ladder;
}

/** The curve every kind's levels sit on (`mastery.masteryCurveOf`). */
export function masteryCurve() {
    return current.curve;
}

/** The mastery XP one study gives its kind: the curve's `xpPerStudy`. */
export function masteryXpPerStudy() {
    return current.curve.xpPerStudy;
}

/** Moves whenever the ladder is replaced, so a reader may keep what it worked out from it. */
export function masteryLadderVersion() {
    return version;
}

/**
 * Replace the ladder and curve at run time (`{ curve, ladder }`). **For test fixtures and the dev QA
 * scenes only**: nothing in `src/systems` may call it. The caller re-applies mastery
 * (`Mastery.apply`).
 */
export function registerMasteryLadder(raw) {
    current = normaliseMasteryLadder(raw);
    version++;
}

/** Back to the authored ladder, after {@link registerMasteryLadder}. */
export function resetMasteryLadder() {
    current = normaliseMasteryLadder(AUTHORED);
    version++;
}
