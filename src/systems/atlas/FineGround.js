// a place's ground at 8 units, as it is drawn: stored row by row in runs, and the water's field read from it

import { STYLE, FAR } from './WaterShapes.js';
import { squaredDistanceOn, CODE } from './GroundMaker.js';

/**
 * A place made by the terrain-share recipe (`GroundMaker.js`) keeps two maps: the 32-unit cells every rule reads
 * (`TerrainMap.encodeTerrain`), and this fine map at 8 units, one sample a quarter of a cell, that the ground is
 * drawn from, so style B's coves and points survive the cells. Its rivers are water here like any lake
 * (from {@link JOINED_VERSION}); a place made before that stores its rivers apart, as the game's water shapes drawn
 * from their records with their sand bars, and its samples here hold the land beside them.
 *
 * Each sample holds one word of {@link FINE_LEGEND}: grass or stone, or water by kind (the sea, fresh water, a
 * sulphur spring), the drawing ids the painters already know (`WaterShapes.STYLE_TERRAIN`).
 *
 * Pure. ⚠️ Determinism: the stored map is what the layout made; reading it back only decodes.
 */

/**
 * The version of a ground by shares (`terrain.recipe.v`) from which its rivers are water in the fine map, its
 * water's field is joined ({@link fineWaterField}) and the bars in its rivers' bends are stored beside it
 * ({@link encodeMask}). A map before it keeps its rivers' record and is drawn as it was.
 */
export const JOINED_VERSION = 2;

/** The words a fine map's samples hold, by code. */
export const FINE_LEGEND = Object.freeze(['grass', 'stone', 'water', 'water:lake', 'water:sulphur']);
export const FINE = Object.freeze({ GRASS: 0, STONE: 1, SEA: 2, LAKE: 3, SULPHUR: 4 });

/** The style a water word is drawn in, by fine code (0 for land). */
const STYLE_OF = Object.freeze([STYLE.NONE, STYLE.NONE, STYLE.SEA, STYLE.LAKE, STYLE.SULPHUR]);

/** The fine code of a fresh water a recipe's form brings. */
export function freshCode(sulphur) {
    return sulphur ? FINE.SULPHUR : FINE.LAKE;
}

/**
 * A made mat's samples (`GroundMaker` codes) as the fine map stores them: land as it is, the water by kind, the sea
 * being the largest water touching the mat's edge when `withSea` (a river running into it is the sea's), everything
 * else `fresh`.
 *
 * @param {{nx: number, ny: number, samples: Uint8Array}} made
 * @param {{withSea: boolean, fresh: number}} kinds
 * @returns {Uint8Array}
 */
export function fineCodesOf(made, { withSea, fresh }) {
    const { nx, ny, samples } = made;
    const n = nx * ny;
    const out = new Uint8Array(n);
    const wet = new Uint8Array(n);
    for (let p = 0; p < n; p++) {
        if (samples[p] !== CODE.WATER) {
            out[p] = samples[p] === CODE.STONE ? FINE.STONE : FINE.GRASS;
            continue;
        }
        wet[p] = 1;
        out[p] = fresh;
    }
    if (withSea) {
        // The sea: the largest body of water (side by side) touching the mat's edge.
        const seen = new Uint8Array(n);
        let best = null;
        for (let s = 0; s < n; s++) {
            if (seen[s] || !wet[s]) continue;
            const group = [];
            const stack = [s];
            seen[s] = 1;
            let edge = false;
            while (stack.length) {
                const p = stack.pop();
                group.push(p);
                const i = p % nx;
                const j = (p - i) / nx;
                if (i === 0 || j === 0 || i === nx - 1 || j === ny - 1) edge = true;
                for (const q of [i > 0 ? p - 1 : -1, i < nx - 1 ? p + 1 : -1, j > 0 ? p - nx : -1, j < ny - 1 ? p + nx : -1]) {
                    if (q >= 0 && !seen[q] && wet[q]) {
                        seen[q] = 1;
                        stack.push(q);
                    }
                }
            }
            if (edge && (!best || group.length > best.length)) best = group;
        }
        for (const p of best || []) out[p] = FINE.SEA;
    }
    return out;
}

/** Runs are this many base-36 digits long: a run never passes a row, and a row is under 1,296 samples. */
const RUN_DIGITS = 2;
const RUN_MAX = 36 * 36 - 1;

/**
 * The stored form: each row as runs, a run one base-36 digit for its word and two for its length. About 3 KB for
 * the shipped mat.
 *
 * @returns {{cell: number, cols: number, rows: number, legend: string[], runs: string}}
 */
export function encodeFine(codes, cols, rows, cell) {
    if (cols > RUN_MAX) throw new RangeError(`a fine map ${cols} samples wide cannot be stored`);
    let runs = '';
    for (let j = 0; j < rows; j++) {
        let i = 0;
        while (i < cols) {
            const v = codes[j * cols + i];
            let k = i + 1;
            while (k < cols && codes[j * cols + k] === v) k++;
            runs += v.toString(36) + (k - i).toString(36).padStart(RUN_DIGITS, '0');
            i = k;
        }
    }
    return { cell, cols, rows, legend: [...FINE_LEGEND], runs };
}

/**
 * A mask of the fine map's samples as stored (the bars in a ground's river bends): the lengths of its runs, off and
 * on in turn from an off run, in base 36, joined by dots. A few hundred bytes for a place's bars.
 *
 * @returns {{cell: number, cols: number, rows: number, runs: string}}
 */
export function encodeMask(mask, cols, rows, cell) {
    const runs = [];
    let on = 0;
    let len = 0;
    for (let p = 0; p < cols * rows; p++) {
        const v = mask[p] ? 1 : 0;
        if (v === on) {
            len++;
            continue;
        }
        runs.push(len.toString(36));
        on = v;
        len = 1;
    }
    runs.push(len.toString(36));
    return { cell, cols, rows, runs: runs.join('.') };
}

/** A stored mask read back: `{cell, cols, rows, mask}`, or null for anything that is not one. */
export function decodeMask(stored) {
    if (!stored || typeof stored.runs !== 'string') return null;
    const { cols, rows, cell } = stored;
    if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 1 || rows < 1 || !(cell > 0)) return null;
    const mask = new Uint8Array(cols * rows);
    let p = 0;
    let on = 0;
    for (const word of stored.runs.split('.')) {
        const len = parseInt(word, 36);
        if (!(len >= 0) || p + len > mask.length) return null;
        if (on) mask.fill(1, p, p + len);
        p += len;
        on = 1 - on;
    }
    return p === mask.length ? { cell, cols, rows, mask } : null;
}

/** A stored fine map read back: `{cell, cols, rows, legend, codes}`, or null for anything that is not one. */
export function decodeFine(fine) {
    if (!fine || typeof fine.runs !== 'string' || !Array.isArray(fine.legend)) return null;
    const { cols, rows, cell } = fine;
    if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 1 || rows < 1 || !(cell > 0)) return null;
    const codes = new Uint8Array(cols * rows);
    let p = 0;
    for (let at = 0; at + RUN_DIGITS < fine.runs.length; at += 1 + RUN_DIGITS) {
        const v = parseInt(fine.runs[at], 36);
        const len = parseInt(fine.runs.slice(at + 1, at + 1 + RUN_DIGITS), 36);
        if (!(v >= 0 && v < fine.legend.length) || !(len > 0) || p + len > codes.length) return null;
        codes.fill(v, p, p + len);
        p += len;
    }
    if (p !== codes.length) return null;
    return { cell, cols, rows, legend: [...fine.legend], codes };
}

/**
 * The water's field over a fine map's samples, as the drawing and the layout read it: above 0 in the water and
 * below on land, in mat units, and the style of the water nearest each sample. On land it is the distance to the
 * nearest water. In the water it is the distance to the nearest land, any water counting as water when `joined`
 * (so where a river meets a lake or the sea no shore runs across the mouth), else to the nearest sample of
 * another kind. {@link FAR} everywhere with no water.
 *
 * @param {{cols: number, rows: number, cell: number, codes: Uint8Array}} map
 * @param {{joined?: boolean}} [options]
 * @returns {{f: Float64Array, style: Uint8Array, lattice: {x0: number, y0: number, step: number, nx: number, ny: number}}}
 */
export function fineWaterField(map, { joined = false } = {}) {
    const { cols, rows, cell, codes } = map;
    const n = cols * rows;
    const f = new Float64Array(n).fill(FAR);
    const style = new Uint8Array(n);
    const lattice = { x0: cell / 2, y0: cell / 2, step: cell, nx: cols, ny: rows };
    const present = new Set();
    for (let p = 0; p < n; p++) if (STYLE_OF[codes[p]]) present.add(codes[p]);
    if (joined && present.size) {
        const toLand = squaredDistanceOn(cols, rows, (p) => !STYLE_OF[codes[p]]);
        for (let p = 0; p < n; p++) {
            if (!STYLE_OF[codes[p]]) continue;
            f[p] = Math.sqrt(toLand[p]) * cell - cell / 2;
            style[p] = STYLE_OF[codes[p]];
        }
    }
    for (const code of [...present].sort((a, b) => a - b)) {
        const toLand = joined ? null : squaredDistanceOn(cols, rows, (p) => codes[p] !== code);
        const toWater = squaredDistanceOn(cols, rows, (p) => codes[p] === code);
        for (let p = 0; p < n; p++) {
            if (joined && STYLE_OF[codes[p]]) continue;
            const v = codes[p] === code ? Math.sqrt(toLand[p]) * cell - cell / 2 : cell / 2 - Math.sqrt(toWater[p]) * cell;
            if (v > f[p]) {
                f[p] = v;
                style[p] = STYLE_OF[code];
            }
        }
    }
    return { f, style, lattice };
}
