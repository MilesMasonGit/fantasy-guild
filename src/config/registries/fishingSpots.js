// fishing spot kinds: what a Token type's `spot` block says, the retired fixed waters (a leaf module)
//
// ⚠️ THE CMS IMPORTS THIS FILE ACROSS THE PROJECT BOUNDARY (`cms/src/utils/constants.js`). Pure: no
// imports, so both sides can load it.

/**
 * Water is ground: the mat's water cells are terrain, and fish come from **fishing spots**, Tokens
 * that arrive on water by themselves and leave again (`systems/board/FishingSpots.js`). A **spot
 * kind** is a Token type with a `spot` block:
 *
 * ```js
 * spot: {
 *   biomes: ['coast'],         // the Region biomes it lands in; none: any
 *   everyMinutes: 10,          // about how often one arrives on a mat (each wait is drawn from half to one
 *                              // and a half of it); 0: never by itself (an event or the QA panel only)
 *   most: 3,                   // the most of this kind on one mat at once
 *   stayMinutes: 20            // how long it stays once it lands, worked or not, before it leaves
 * }
 * ```
 *
 * ⚠️ Bridge until the content is re-authored: a spot with no `stayMinutes` stays its retired
 * `unworkedMinutes`. The retired `leaveChance` is not read: nothing moves a spot on after a catch.
 *
 * All water is water: a spot lands on any of the mat's water, the sea, a lake, a river or a spring
 * alike, which differ only in how they look. What changes the fish is the area: a spot kind may keep to some
 * biomes, and its catch pools (`catchPools.js`) may name the biomes each holds for. A spot block or a
 * pool still written with a `water` list (the retired water kinds) is read with the list ignored, and
 * the content check says to remove it (`spotRule.js`). A spot kind stands on water (its "Stands on").
 * Spots never count toward the Token cap.
 */

/**
 * The fixed water Tokens retired by the fishing spots. The Token registry never loads them, and a
 * loaded save drops them from every board (`SaveMigration.withoutRetiredWaters`), whatever `data/`
 * still holds until the content pack deletes them.
 */
export const RETIRED_WATER_TOKENS = Object.freeze(['token_coast', 'token_river', 'token_lake', 'token_bog_pool']);

/** The shortest wait between arrivals the engine honours: a second. */
export const MIN_EVERY_MS = 1000;

const MINUTE_MS = 60000;
const cache = new WeakMap();

const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const nonNegative = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);

/** A list of trimmed words, blanks and repeats dropped. */
function wordList(raw) {
    const out = [];
    for (const v of Array.isArray(raw) ? raw : []) {
        const word = text(v);
        if (word && !out.includes(word)) out.push(word);
    }
    return out;
}

function normalise(raw) {
    const everyMs = Math.round(nonNegative(raw.everyMinutes) * MINUTE_MS);
    const stayMinutes = nonNegative(raw.stayMinutes) || nonNegative(raw.unworkedMinutes);
    return Object.freeze({
        biomes: Object.freeze(wordList(raw.biomes)),
        everyMs: everyMs > 0 ? Math.max(MIN_EVERY_MS, everyMs) : 0,
        most: Math.floor(nonNegative(raw.most)),
        stayMs: Math.round(stayMinutes * MINUTE_MS)
    });
}

/** The retired fields of a spot block: a change pack may not carry them, and the content check names them. */
export const RETIRED_SPOT_FIELDS = Object.freeze(['leaveChance', 'unworkedMinutes']);

/**
 * A Token type's spot block in one shape, or null when it is not a spot kind. Kept per definition
 * (the runner and the cap ask it every tick); a content reload registers new objects. `stayMs`: how
 * long it stays once it lands (0: it never leaves by itself, which the content check names).
 *
 * @returns {{biomes: string[], everyMs: number, most: number, stayMs: number}|null}
 */
export function spotOf(def) {
    const raw = def && typeof def === 'object' ? def.spot : null;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    let spot = cache.get(def);
    if (!spot) {
        spot = normalise(raw);
        cache.set(def, spot);
    }
    return spot;
}

/** Whether a Token type is a spot kind. */
export function isSpotKind(def) {
    return spotOf(def) !== null;
}

/** The most a spot-rate block raises the rate by, in percent. */
export const SPOT_RATE_MAX = 1000;

/**
 * How much a Token type raises the spot rate in its reach, in percent (`spotRate: { percent }`,
 * any Token type may carry it): on the water within the one standard reach of its centre, spots
 * arrive that much more often (100: twice as often there). 0 when it carries none.
 */
export function spotRateOf(def) {
    const raw = def && typeof def === 'object' ? def.spotRate : null;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return 0;
    return Math.min(SPOT_RATE_MAX, nonNegative(raw.percent));
}

/** Whether a spot kind arrives on a mat by itself, on whatever water it has: a rate, and room for at least one. */
export function arrivesByItself(spot) {
    return !!spot && spot.everyMs > 0 && spot.most > 0;
}

/** Whether a place's water, as a biome's terrain row writes it (`sea` share, inland `water` shapes), holds any water. */
export function groundHasWater(sea, inland) {
    const shapes = (Array.isArray(inland) ? inland : [inland]).filter(s => typeof s === 'string' && s);
    return Number(sea) > 0 || shapes.length > 0;
}
