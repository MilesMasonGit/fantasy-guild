/**
 * Economic simulator: the dials the passes read. Every pass stays a pure function: dials arrive as a plain argument and the defaults below are the whole list. Nothing here touches a store or a file: `useGlobalStore` holds the developer's turned copy under `simDials` and `recalculateEconomy` hands it in.
 * ⚠️ The one dial no pass reads is `skillMasteryHours`: it is an expectation, not an input, so turning it does not move the curve (see `PaceDials`).
 * ⚠️ `rulebook` switches the earn curves and the purpose factors from the pins below to the balance rules (`../balanceRules.js`, which the ledger reads too): XP an hour and worth an hour doubling every 20 levels, the moderate purpose tilt, XP over the optimized boost factor, the guard over a tier. Off in the simulator's own defaults (its unit tests pin the old curves); on wherever a workspace's stored dials are read (`workspaceDials`). With it on, a stored dial set's pins and factors are dropped.
 */

import { worthAnHourAt, goodsTilt } from '../balanceRules.js';

/** The dials the rulebook owns: with `rulebook` on, `normaliseDials` drops them, so a dial set stored before cannot bring the old curves back. */
export const RULEBOOK_CURVE_DIALS = Object.freeze(['gphPins', 'xphPins', 'purposeGoldFactors', 'purposeXpFactors']);

/** Gold per hour, as pinned points: the developer edits ten pins, not 99 cells. A flat 7.5%/level compounding to level 70, then 2%/level to 99. It is what a worker earns on content at its required level; a skill level adds no work speed. */
export const GPH_PINS = Object.freeze({
    1: 1200,
    10: 2300,
    20: 4750,
    30: 9800,
    40: 20200,
    50: 41600,
    60: 85800,
    70: 177000,
    85: 238000,
    99: 314000,
});

/**
 * Experience per hour, as pinned points: 7.5% compounding per level from about 700 XPH at level 1.
 * ⚠️ The pins are denser than a readable sample, deliberately: the curve is read by straight-line interpolation (`xphAt`), and a chord across twenty levels of a compounding curve sits well above it, so a sparse set overstates mid-segment XPH.
 */
export const XPH_PINS = Object.freeze({
    1: 700,
    10: 1340,
    20: 2750,
    30: 5700,
    40: 11800,
    50: 24200,
    60: 50300,
    70: 103000,
    80: 214000,
    90: 437000,
    99: 837000,
});

/** What the Purpose tag is worth in gold. This factor is the only thing that makes the Purpose tag economically real: under value-absorbs-yield, an IPH firehose and a GPH treasure would earn identically if their targets matched. */
export const PURPOSE_GOLD_FACTORS = Object.freeze({
    gph: 1.0,
    iph: 0.35,
    xph: 0.10,
});

/** Tolerance around the target, bracketed by the anchor's level. Integer gold forces the band wide where values are small. */
export const TOLERANCE_BRACKETS = Object.freeze([
    Object.freeze({ maxLevel: 10, band: 0.25 }),
    Object.freeze({ maxLevel: 30, band: 0.15 }),
    Object.freeze({ maxLevel: Infinity, band: 0.10 }),
]);

/** What the Purpose tag is worth in XP: the mirror of the gold factors, so Purpose is a seesaw rather than a label (GPH pays and teaches little, XPH teaches and pays little, IPH sits between). XP is derived, never targeted independently, so the two cannot conflict. */
export const PURPOSE_XP_FACTORS = Object.freeze({
    xph: 1.0,
    iph: 0.5,
    gph: 0.3,
});

export const DEFAULT_DIALS = Object.freeze({
    /** Read the earn curves, the purpose tilt and the boost factor from the balance rules rather than the pins and factors here. */
    rulebook: false,
    gphPins: GPH_PINS,
    xphPins: XPH_PINS,
    /**
     * Hours to take one skill 1→99.
     * ⚠️ An expectation, not an input: no pass reads it to decide anything. The XP pass integrates `xphPins` against the game's own threshold curve (`src/utils/XPCurve.js`) and reports the hours that actually fall out; the Pace dial shows the two side by side. Turning this alone moves nothing.
     */
    skillMasteryHours: 55,
    /** The player the projections assume, not a property of the game: the Pace dial's curve preview reads it. */
    hoursPerDay: 8,

    purposeGoldFactors: PURPOSE_GOLD_FACTORS,
    purposeXpFactors: PURPOSE_XP_FACTORS,
    /** How expensive training may be, as a fraction of the level's GPH. Read by the TUNE pass: an XP-tagged source that runs gold-negative is fine inside this and refuses beyond it. */
    trainingLossCap: 0.25,

    craftMarginPerStep: 0.15,
    /** Assumed productive lifetime of an unlimited-use Token, in hours: the lifetime `checkPass` reports for one. */
    unlimitedLifetimeHours: 16,

    toleranceBrackets: TOLERANCE_BRACKETS,
    /** Non-anchor sources get a doubled band. Read by the TUNE pass through `toleranceFor`; it is step 0 of the lever policy. */
    nonAnchorBandMultiplier: 2,
    /** Downcycling's one number. Developer-set and strictly under 100%: at or above it, breaking a thing down and rebuilding it would duplicate gold, so `normaliseDials` refuses it. */
    downcycleRecoveryRatio: 0.5,
});

/**
 * The dials a workspace runs with: its stored set, with the rulebook on. Recalculate (and the Sync it runs), the Pace dials panel and the command line all read the stored dials through here.
 * ⚠️ A stored `rulebook: false` is a snapshot of the old default, written out by the globals store, never a choice: no panel ever set it. It must not turn the rule off, so it is overwritten here rather than honoured.
 */
export function workspaceDials(stored) {
    return { ...(stored || {}), rulebook: true };
}

/**
 * Validate and fill in a dial set. Pure; returns a new frozen object.
 *
 * The recovery-ratio guard is the one dial that *refuses* rather than clamps:
 * a ratio at or above 1 is a gold duplicator, and silently clamping it would
 * hide a developer's mistake behind a plausible number.
 */
export function normaliseDials(overrides = {}) {
    // ⚠️ An `undefined` value is "not set", not "set to nothing". A stored dial
    // set written before a dial existed carries the key absent, but a partial
    // object built by hand can carry it explicitly undefined — and spreading
    // that over the defaults would blank a required number and throw below.
    const rulebook = overrides?.rulebook === true;
    const supplied = Object.fromEntries(
        Object.entries(overrides || {}).filter(([key, value]) => value !== undefined && !(rulebook && RULEBOOK_CURVE_DIALS.includes(key)))
    );
    const dials = { ...DEFAULT_DIALS, ...supplied };
    if (rulebook) for (const key of RULEBOOK_CURVE_DIALS) delete dials[key];
    const ratio = dials.downcycleRecoveryRatio;
    if (!Number.isFinite(ratio) || ratio <= 0 || ratio >= 1) {
        throw new Error(
            `downcycleRecoveryRatio must be greater than 0 and strictly under 1 (got ${ratio}). ` +
            'At or above 100% a downcycle loop duplicates gold.'
        );
    }
    if (!Number.isFinite(dials.craftMarginPerStep) || dials.craftMarginPerStep < 0) {
        throw new Error(`craftMarginPerStep must be a number ≥ 0 (got ${dials.craftMarginPerStep}).`);
    }
    return Object.freeze(dials);
}

/** A pin curve's value at `level`: a straight line between neighbouring pins, so moving one pin moves only the two segments touching it; flat below the first pin and above the last. ⚠️ An empty pin set reads `undefined`: a caller that can hold one guards it first. */
export function pinsAt(pins, level) {
    const levels = Object.keys(pins).map(Number).sort((a, b) => a - b);
    const L = Number.isFinite(level) ? level : 1;
    if (L <= levels[0]) return pins[levels[0]];
    if (L >= levels[levels.length - 1]) return pins[levels[levels.length - 1]];
    for (let i = 0; i < levels.length - 1; i++) {
        const lo = levels[i];
        const hi = levels[i + 1];
        if (L >= lo && L <= hi) {
            const t = (L - lo) / (hi - lo);
            return pins[lo] + t * (pins[hi] - pins[lo]);
        }
    }
    return pins[levels[levels.length - 1]];
}

/** Gold per hour at `level`, read off the gold pins ({@link pinsAt}). */
export function gphAt(level, dials = DEFAULT_DIALS) {
    if (dials?.rulebook === true) return worthAnHourAt(level);
    return pinsAt(dials.gphPins || GPH_PINS, level);
}

export function purposeGoldFactor(purpose, dials = DEFAULT_DIALS) {
    if (dials?.rulebook === true) return goodsTilt(purpose);
    const factors = dials.purposeGoldFactors || PURPOSE_GOLD_FACTORS;
    return factors[purpose] ?? 0;
}

export function toleranceFor(level, dials = DEFAULT_DIALS, { isAnchor = true } = {}) {
    const brackets = dials.toleranceBrackets || TOLERANCE_BRACKETS;
    const L = Number.isFinite(level) ? level : 1;
    const bracket = brackets.find(b => L <= b.maxLevel) || brackets[brackets.length - 1];
    const multiplier = isAnchor ? 1 : (dials.nonAnchorBandMultiplier ?? 2);
    return bracket.band * multiplier;
}

