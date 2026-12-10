// Formatters

/**
 * Formatting utilities for display values.
 */

/**
 * Parse a shorthand notation string into a number
 * @param {string|number} value - String to parse (e.g., "8k", "1.5m")
 * @returns {number} Parsed number
 */
export function parseNotation(value) {
    if (typeof value === 'number') return value;
    if (!value) return 0;

    const str = value.toString().toLowerCase().trim();
    // Two-letter suffixes must be tried before single letters, or "qa" would
    // match as "q" and fail. Kept in step with formatCompact's ladder so the
    // two round-trip.
    const regex = /^([\d.]+)(qa|qi|sx|sp|oc|no|dc|[kmbt])?$/;
    const match = str.match(regex);

    if (!match) return parseFloat(str) || 0;

    const num = parseFloat(match[1]);
    const suffix = match[2];

    const multipliers = {
        'k': 1e3,
        'm': 1e6,
        'b': 1e9,
        't': 1e12,
        'qa': 1e15,
        'qi': 1e18,
        'sx': 1e21,
        'sp': 1e24,
        'oc': 1e27,
        'no': 1e30,
        'dc': 1e33
    };

    return suffix ? Math.floor(num * (multipliers[suffix] || 1)) : num;
}

/**
 * Where JavaScript stops counting exactly: 2^53 − 1 ≈ 9.007×10^15.
 *
 * Past this, integers lose precision silently — `x + 1 === x` becomes true and
 * totals drift with no error thrown. `isBeyondExactRange` lets display and
 * diagnostics flag it if content ever crosses it.
 */
export const MAX_EXACT_INTEGER = Number.MAX_SAFE_INTEGER;

/** True when a value has left the range JavaScript can represent exactly. */
export function isBeyondExactRange(num) {
    return Number.isFinite(num) && Math.abs(num) > MAX_EXACT_INTEGER;
}

/**
 * Format a large number with suffixes (K, M, B, T)
 * @param {number} num - Number to format
 * @param {number} precision - Decimal precision (default: 1)
 * @returns {string} Formatted number (e.g., "1.5M", "234K")
 */
export function formatCompact(num, precision = 1) {
    if (!isFinite(num)) return '0';
    if (Math.abs(num) < 1000) return num.toString();

    // The ladder runs past 'quadrillion' because idle-economy totals climb fast;
    // anything above the top rung falls through to exponential notation.
    const suffixes = [
        { value: 1e33, suffix: 'dc' },   // decillion
        { value: 1e30, suffix: 'no' },   // nonillion
        { value: 1e27, suffix: 'oc' },   // octillion
        { value: 1e24, suffix: 'sp' },   // septillion
        { value: 1e21, suffix: 'sx' },   // sextillion
        { value: 1e18, suffix: 'qi' },   // quintillion
        { value: 1e15, suffix: 'qa' },   // quadrillion
        { value: 1e12, suffix: 't' },
        { value: 1e9, suffix: 'b' },
        { value: 1e6, suffix: 'm' },
        { value: 1e3, suffix: 'k' }
    ];

    if (Math.abs(num) >= 1e36) return num.toExponential(precision);

    const absNum = Math.abs(num);

    for (const { value, suffix } of suffixes) {
        if (absNum >= value) {
            // Round down to 'precision' decimal places
            const factor = Math.pow(10, precision);
            const truncated = Math.floor((absNum / value) * factor) / factor;

            const formatted = (Math.sign(num) * truncated).toFixed(precision);

            const cleaned = formatted.replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1');
            return cleaned + suffix;
        }
    }

    return num.toString();
}

/**
 * The one rule for counts. A tile, badge or price pill reads {@link countShort} with the full number on
 * hover; anywhere with room reads {@link countFull}; copies are always `×N` ({@link copiesText}); have
 * and need are always `have/need` ({@link haveNeedText}).
 */

/** The short form for a tile, badge or pill: `999`, `1.2k`, `-1.2k`. */
export function countShort(n) {
    return formatCompact(Math.trunc(Number(n) || 0), 1);
}

/** The full number with commas, for anywhere with room: `1,234`. */
export function countFull(n) {
    return Math.trunc(Number(n) || 0).toLocaleString('en-US');
}

/** Copies as `×3`; `short` is the tile form (`×1.2k`), otherwise the full number. */
export function copiesText(n, short = false) {
    return `×${short ? countShort(n) : countFull(n)}`;
}

/** Have and need as `have/need`; `short` is the pill form (`1.2k/5k`), otherwise the full numbers. */
export function haveNeedText(have, need, short = false) {
    const f = short ? countShort : countFull;
    return `${f(have)}/${f(need)}`;
}

/**
 * Format a timestamp as relative time ago
 * @param {number} timestamp - Unix timestamp in milliseconds
 * @returns {string} Relative time (e.g., "5 minutes ago", "2 hours ago")
 */
export function formatTimeAgo(timestamp) {
    if (!timestamp) return 'Unknown';

    const now = Date.now();
    const diffMs = now - timestamp;
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHour = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHour / 24);

    if (diffSec < 60) return 'Just now';
    if (diffMin < 60) return `${diffMin} minute${diffMin !== 1 ? 's' : ''} ago`;
    if (diffHour < 24) return `${diffHour} hour${diffHour !== 1 ? 's' : ''} ago`;
    if (diffDay < 7) return `${diffDay} day${diffDay !== 1 ? 's' : ''} ago`;

    // Format as date for older saves
    const date = new Date(timestamp);
    return date.toLocaleDateString();
}

const MINUTE_S = 60;
const HOUR_S = 3600;
const DAY_S = 86400;

const seconds = (ms) => Math.max(0, Number(ms) || 0) / 1000;

/**
 * A whole-second span in the compact spelling anything ticking or on a bar reads (sentences take
 * {@link countdownWords} and {@link lengthWords}): `34s`, `4m 57s`, `1h 15m`, `1d 4h`.
 * `round` rounds to the smallest unit shown, so a countdown can round up at every size.
 * Zero parts are kept: a ticking time keeps its width (`5m 0s`).
 */
function spanText(totalSeconds, round) {
    const s = round(totalSeconds);
    if (s < MINUTE_S) return `${s}s`;
    if (s < HOUR_S) return `${Math.floor(s / MINUTE_S)}m ${s % MINUTE_S}s`;
    const m = round(totalSeconds / MINUTE_S);
    if (m < DAY_S / MINUTE_S) return `${Math.floor(m / 60)}h ${m % 60}m`;
    const h = round(totalSeconds / HOUR_S);
    return `${Math.floor(h / 24)}d ${h % 24}h`;
}

/**
 * Time left on a running timer: rounded up, so it never reads `0s` while time is left, and zero
 * parts kept while it ticks (`5m 0s`, then `4m 59s`).
 */
export function countdownText(ms) {
    return spanText(seconds(ms), Math.ceil);
}

/**
 * Time gone by, like a stopwatch (a fight's length, playtime): rounded down, zero parts kept so a
 * live one holds its width.
 */
export function elapsedText(ms) {
    return spanText(seconds(ms), Math.floor);
}

/**
 * Time away, rounded down, which never turns into days: hours and minutes from an hour up (`24h`,
 * `3h 12m`, `30h`), minutes and seconds under it (`45m`, `4m 57s`), seconds under a minute;
 * zero parts dropped, so a full day reads `24h`, never `1d 0h`.
 */
export function awayText(ms) {
    const s = Math.floor(seconds(ms));
    if (s < MINUTE_S) return `${s}s`;
    const [big, small, units] = s < HOUR_S
        ? [Math.floor(s / MINUTE_S), s % MINUTE_S, ['m', 's']]
        : [Math.floor(s / HOUR_S), Math.floor((s % HOUR_S) / MINUTE_S), ['h', 'm']];
    return small ? `${big}${units[0]} ${small}${units[1]}` : `${big}${units[0]}`;
}

/** Time away in a sentence: `24 h`, `3 h 12 min`. */
export function awayWords(ms) {
    return inWords(awayText(ms));
}

/**
 * A fixed length (a grow time, a rest, a lap, a cycle, a swing, a speed bonus): one decimal under
 * a minute (`2.5s`, `4s`), whole seconds from a minute up, zero parts dropped (`8m`, `1h`) so it
 * reads like the timer it starts (`8m` then `8m 0s`). Past a day it is days and hours (`1d 0h`).
 */
export function lengthText(ms) {
    const total = seconds(ms);
    const tenths = Math.round(total * 10) / 10;
    if (tenths < MINUTE_S) return `${tenths}s`;
    const s = Math.round(total);
    if (s < HOUR_S) {
        const sec = s % MINUTE_S;
        return sec ? `${Math.floor(s / MINUTE_S)}m ${sec}s` : `${Math.floor(s / MINUTE_S)}m`;
    }
    const m = Math.round(total / MINUTE_S);
    if (m < DAY_S / MINUTE_S) {
        const min = m % 60;
        return min ? `${Math.floor(m / 60)}h ${min}m` : `${Math.floor(m / 60)}h`;
    }
    const h = Math.round(total / HOUR_S);
    return `${Math.floor(h / 24)}d ${h % 24}h`;
}

const SENTENCE_UNIT = Object.freeze({ s: 's', m: 'min', h: 'h', d: 'd' });

/**
 * A compact time as a sentence spells it (the terms guide): units after a space, minutes as
 * `min`, zero parts dropped: `4m 57s` → `4 min 57 s`, `5m 0s` → `5 min`, `2.5s` → `2.5 s`.
 */
function inWords(compact) {
    const parts = compact.split(' ').map(p => /^([\d.]+)([smhd])$/.exec(p)).filter(Boolean);
    const kept = parts.filter(([, n]) => Number(n) !== 0);
    return (kept.length ? kept : parts.slice(-1)).map(([, n, u]) => `${n} ${SENTENCE_UNIT[u]}`).join(' ');
}

/** Time left on a running timer, in a sentence: `34 s`, `4 min 57 s`, `5 min`, `1 h 15 min`. */
export function countdownWords(ms) {
    return inWords(countdownText(ms));
}

/** A fixed length, in a sentence: `2.5 s`, `54 s`, `2 min`, `1 min 30 s`, `1 h`. */
export function lengthWords(ms) {
    return inWords(lengthText(ms));
}

/**
 * A chance's number (in percent) by the game's one rule: one decimal with a trailing `.0`
 * dropped (`40`, `12.5`), and under 1 two significant figures (`0.17`, `0.005`), so a rare find
 * never reads 0. The sign is kept.
 */
export function chanceFigure(percent) {
    const n = Number(percent) || 0;
    const a = Math.abs(n);
    if (a === 0) return 0;
    const f = a < 1 ? Number(a.toPrecision(2)) : Math.round(a * 10) / 10;
    return n < 0 ? -f : f;
}

/** A chance as the player reads it: `40%`, `12.5%`, `0.17%`, no space before the sign. */
export function chanceText(percent) {
    return `${chanceFigure(percent)}%`;
}

/** A factor as a multiplier: `×1.2`, `×1.15`, `×2`; two decimals at most, trailing zeros dropped. */
export function timesText(factor) {
    return `×${Math.round((Number(factor) || 0) * 100) / 100}`;
}

const ROMAN = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];

/** A rank in Roman numerals: 1 → "I", 4 → "IV", 14 → "XIV". */
export function toRoman(n) {
    let left = Math.floor(Number(n) || 0);
    if (left <= 0) return String(n);
    let out = '';
    for (const [value, letters] of ROMAN) {
        while (left >= value) {
            out += letters;
            left -= value;
        }
    }
    return out;
}
