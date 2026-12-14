// Live tuning for the free playmat's rules (developer tool).

import { MAT_STEPS, MAT_ASPECT } from './matSize.js';

/**
 * The numbers that decide how the mat *plays*, adjustable while the game runs in a dev or perf
 * build: the tests, the benches and the stress boards set them through {@link setMatTuning}.
 *
 * ## Not `playmatTuning.js`
 * That one holds the ground's look numbers. This one tunes how the mat *plays*: a value here
 * changes what a Token reaches.
 *
 * ## ⚠️ Persisted per device
 * Values live in `localStorage`, never in the save, and **change gameplay** on this device;
 * {@link resetMatTuning} puts them back to the shipped defaults.
 *
 * ## ⚠️ Dev and perf builds only
 * A test or ship build has no tuning: every number reads its default there, never what a device
 * once stored, and nothing can set one. The mat's size is a game value owned by the game
 * (`MAT_STEPS` and `MAT_ASPECT` in `matSize.js`); its rows here start at those values and are read
 * through {@link tunedOr}.
 *
 * Read with `matTuning('key')` at the point of use, every time — capturing a
 * value into a module constant would freeze it at import.
 */

/** The one standard reach, repeated here so this file imports only the leaf `matSize.js`. Kept in step with `STANDARD_REACH_U` in `reachRegistry.js` (`ShippedBuild.test.js`). */
const REACH = 240;

/** Each row: its key, its range and its shipped default. Distances are in mat units, speeds in units a second. */
export const MAT_TUNABLES = Object.freeze([
    // ⚠️ Not `nearRadius` on purpose: a device may still store that old row's value (164), which
    // must not stand in for the standard reach.
    { key: 'reach', min: 100, max: 600, step: 1, def: REACH },
    { key: 'walkSpeed', min: 20, max: 600, step: 1, def: 120 },
    // How far an idle hero strolls from their spot beside the flag; 0 stands them still.
    { key: 'potterRadius', min: 0, max: 240, step: 1, def: 80 },
    { key: 'enemyWalkSpeed', min: 10, max: 600, step: 1, def: 90 },
    // The share of a Token's art radius that collides, in percent.
    { key: 'hitboxPct', min: 40, max: 100, step: 1, def: 100 },
    // How far two hitboxes may overlap before a drop is refused, in percent. ⚠️ It applies to the
    // next drop or spawn only; a new place is laid out at the shipped default.
    { key: 'overlapPct', min: 0, max: 80, step: 1, def: 0 },
    // How far a drop with no room may be shifted to a legal spot before it flies back.
    { key: 'nudgeReach', min: 0, max: 400, step: 1, def: 160 },
    // The mat's width in 160 u steps, and its height for its width; read through `tunedOr`.
    { key: 'matSteps', min: 6, max: 20, step: 1, def: MAT_STEPS },
    { key: 'matAspect', min: 0.4, max: 0.8, step: 0.001, def: MAT_ASPECT },
    // ⚠️ Not `matCap` on purpose: a device may still store that old row's value (40), which
    // would otherwise outrank the game's cap. 0 uses the game's cap.
    { key: 'tokenCap', min: 0, max: 2000, step: 1, def: 0 }
]);

const DEFAULTS = Object.freeze(
    Object.fromEntries(MAT_TUNABLES.map(t => [t.key, t.def]))
);

const STORAGE_KEY = 'tabletop_guild_mat_tuning';

/**
 * ⚠️ Every value is stored, touched or not (`persist`), so a device that ever set one holds the
 * then default of each other row and would keep it after the default moves. A stored value equal to
 * a default listed here is read as that untouched old default, not a choice, and the new one wins.
 * Add a row's old default here whenever its `def` changes.
 */
const RETIRED_DEFAULTS = Object.freeze({
    hitboxPct: [80, 90],
    overlapPct: [40, 30],
    matSteps: [11, 12],
    matAspect: [13 / 24]
});

/**
 * Whether this build takes tuned numbers: a dev or perf build. A test build (a plain `vite build`)
 * and a ship build always use the game's values.
 * ⚠️ Keep the `?.`: loaded outside Vite, in plain Node, there is no `import.meta.env`.
 */
const TUNABLE = !!(import.meta.env?.DEV || import.meta.env?.MODE === 'perf');

/** @type {Record<string, number>} */
let values = { ...DEFAULTS };

function loadStored() {
    try {
        const stored = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) || 'null');
        if (stored && typeof stored === 'object') {
            for (const t of MAT_TUNABLES) {
                const v = stored[t.key];
                if (RETIRED_DEFAULTS[t.key]?.includes(v)) continue;
                // Clamped rather than trusted.
                if (typeof v === 'number' && Number.isFinite(v)) {
                    values[t.key] = Math.max(t.min, Math.min(t.max, v));
                }
            }
        }
    } catch {
        // No storage, or corrupt. Defaults are correct.
    }
}
if (TUNABLE) loadStored();

const listeners = new Set();

function persist() {
    try {
        globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(values));
    } catch {
        // Not being able to remember a tweak does not stop making it.
    }
}

/** The live value of one tunable. */
export function matTuning(key) {
    return values[key] ?? DEFAULTS[key];
}

/** A game value, or in a tunable build the tuning's row `key` (which starts at it). */
export function tunedOr(key, gameValue) {
    return TUNABLE ? matTuning(key) : gameValue;
}

/** Set one, clamped to its declared range. Returns true if it changed; a shipped build never does. */
export function setMatTuning(key, value) {
    const def = MAT_TUNABLES.find(t => t.key === key);
    if (!TUNABLE || !def || !Number.isFinite(value)) return false;
    const next = Math.max(def.min, Math.min(def.max, value));
    if (next === values[key]) return false;
    values[key] = next;
    persist();
    listeners.forEach(fn => fn(key, next));
    return true;
}

/** Put everything back to how it ships. */
export function resetMatTuning() {
    const changed = isMatTuned();
    values = { ...DEFAULTS };
    persist();
    if (changed) listeners.forEach(fn => fn(null, null));
}

/** Whether anything currently differs from the shipped defaults. */
export function isMatTuned() {
    return MAT_TUNABLES.some(t => values[t.key] !== t.def);
}

/** The shipped default of one tunable. */
export function matTuningDefault(key) {
    return DEFAULTS[key];
}

/** Called whenever any value changes. Returns an unsubscribe. */
export function onMatTuningChanged(fn) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
}
