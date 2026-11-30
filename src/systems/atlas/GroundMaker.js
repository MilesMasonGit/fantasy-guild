// a place's Grass, Stone and Water from its biome's shares and a seed: big regions in from the edges, wandering edges, water in its named form

import { noiseLayer, hash32, planWater, readWater } from './WaterShapes.js';
import { mulberry32 } from './seededRandom.js';
import { TERRAIN_CELL } from './TerrainMap.js';
import { coursesOf, layRivers, middlesOf, barsOf } from './RiverWater.js';
import {
    FLOOR, WATER_CAP, TOKEN_GAP, REGION_TOKENS, RIDGE_MIN_SHARE, RECIPE, EDGE_STYLE, WATER_FORM, FEATURE, RIVER_WATER
} from '../../config/groundRecipe.js';

/**
 * The owner's settled recipe for a place's ground (`config/groundRecipe.js`), ported from the prototype that
 * settled it (`docs/active/research/ground_gen/round2.mjs`), which it matches mat for mat:
 *
 * 1. **The shares** roll from the place's own seed within the biome's ranges, and the **feature** with them; a
 *    place's shares and feature never change, a retry redraws only shapes ({@link rollGround}, cheap: the world
 *    map's dials read it).
 * 2. **Water first, in the biome's named form**: rivers are the game's own courses (`WaterShapes.planWater`),
 *    widened, bending round no Hall, laid as ordinary water with ragged banks (`RiverWater.js`); the rest is sized
 *    to what they leave. Once the rest is fitted, each river is laid again over the land only, stopping where it
 *    enters a lake or the sea, and the water is fitted again with it, so the share counts the river as drawn.
 * 3. **The other dry terrain**: the feature's part, a few uneven patches, the rest in one or two big regions in
 *    from the sides where the way in is dry. Whatever is left is the middle ground.
 * 4. Each region's field is about how far inside it a point is plus style B's noise scaled to its size; each is
 *    fitted to its planned area, then each terrain to its share.
 * 5. **Two cells:** a part of a terrain no disk two cells across fits in takes the terrain round it (rivers
 *    exempt); specks under four cells go.
 * 6. **Cells** (32 units): water at half its 16 samples, or a quarter where a river's middle line runs; else the
 *    dry terrain with more samples, a tie going to the middle ground.
 * 7. **The Hall** roams: on dry ground (Grass or Stone) with dry neighbours, nearest a seeded point that leans to the
 *    middle, on a stretch of dry land roomy enough to build round; nothing is cleared.
 * 8. **The check** (rulings 2 and 6): every terrain at least 10 % and within its range (half a point either way),
 *    one region of each taking six Tokens 128 apart, water at most 50 %, a roomy dry spot for the Hall. A missed
 *    share refits (a fix-up, up to {@link RECIPE}'s `fixups`); a terrain with no six-Token region or no Hall spot
 *    redraws the shapes (a retry, up to `retries`). Every loop here is bounded, so a mat always comes back: the last
 *    attempt, with what it missed in `fails`, when none met the rulings (its Hall then the dry spot nearest the
 *    middle).
 *
 * The samples (8 units) are kept as well as the cells: the ground is drawn from them, so style B's coves survive,
 * and a river is drawn from them like any lake.
 *
 * ⚠️ Determinism, as the layout's: every random number from the seeded generator, the noise from the game's
 * integer-hash value noise, only + − × ÷ and sqrt (and min, max, abs, floor). No trigonometry, `Math.hypot`, `**`,
 * `Math.pow` or `Math.random`. Directions come by rejection, fits bisect, and the only sorts compare numbers
 * exactly.
 */

/** Terrain codes in a mat's samples and cells. */
export const CODE = Object.freeze({ GRASS: 0, STONE: 1, WATER: 2 });
const G = CODE.GRASS;
const S = CODE.STONE;
const W = CODE.WATER;
const NAME = ['grass', 'stone', 'water'];
const ID = { grass: G, stone: S, water: W };

/** Samples per cell side: a sample every 8 units, as the water's cells are sampled (`WaterShapes.SAMPLES`). */
export const SAMPLES = 4;
const CELL = TERRAIN_CELL;
const STEP = CELL / SAMPLES;
const HALF = SAMPLES * SAMPLES / 2;
/** A region's field where it cannot reach. */
const OUTSIDE = -1e9;
/** The water makers are handed a Hall far off the mat, so no river bends round a clearing. */
const NO_CLEAR = Object.freeze({ x: -100000, y: -100000, r: 0 });
const REGION_CELLS = Math.round(REGION_TOKENS * TOKEN_GAP * TOKEN_GAP / (CELL * CELL));
const BIG = Math.ceil(RECIPE.big.least * REGION_CELLS);
const cellArea = CELL * CELL;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const dist = (ax, ay, bx, by) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));
const smooth = (t) => t * t * (3 - 2 * t);

// ---------------------------------------------------------------------------------------------
// Random draws

function rng(seed) {
    const next = mulberry32(seed >>> 0);
    return {
        next,
        between: (lo, hi) => lo + (hi - lo) * next(),
        int: (lo, hi) => lo + Math.min(hi - lo, Math.floor(next() * (hi - lo + 1))),
        pick: (list) => list[Math.min(list.length - 1, Math.floor(next() * list.length))],
        /** A unit direction by rejection, as `WaterShapes.directionSample`. */
        dir: () => {
            for (let k = 0; k < 32; k++) {
                const x = next() * 2 - 1;
                const y = next() * 2 - 1;
                const d = x * x + y * y;
                if (d > 0.04 && d <= 1) {
                    const l = Math.sqrt(d);
                    return [x / l, y / l];
                }
            }
            return [1, 0];
        },
        weighted: (table) => {
            const entries = Object.entries(table).filter(([, w]) => w > 0);
            if (!entries.length) {
                next();
                return null;
            }
            const total = entries.reduce((n, [, w]) => n + w, 0);
            let roll = next() * total;
            for (const [k, w] of entries) {
                roll -= w;
                if (roll < 0) return k;
            }
            return entries[entries.length - 1][0];
        }
    };
}

// ---------------------------------------------------------------------------------------------
// Step 1: the shares and the feature, from the place's own seed.

/**
 * A biome's ranges as the recipe reads them, percent of the mat: each within the floor and 100 (water within its
 * cap), its least never above its most. Anything malformed is the recipe's own default.
 */
export function rangesOf(shares, fallback) {
    const out = {};
    for (const t of NAME) {
        const pair = Array.isArray(shares?.[t]) ? shares[t] : fallback[t];
        const top = t === 'water' ? WATER_CAP : 1;
        const read = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(clamp(v, FLOOR, top) * 10000) / 100 : d);
        const fb = fallback[t].map(v => Math.round(v * 10000) / 100);
        const lo = read(pair[0], fb[0]);
        const hi = read(pair.length > 1 ? pair[1] : pair[0], fb[1]);
        out[t] = lo <= hi ? [lo, hi] : [hi, lo];
    }
    return out;
}

/** The standing-out terrains first, each in its range leaving the rest room; the last takes what is left. */
function rollShares(ranges, order, r) {
    const range = (t) => [ranges[t][0] + 0.25, ranges[t][1] - 0.25];
    const out = {};
    let left = 100;
    order.forEach((t, k) => {
        const rest = order.slice(k + 1);
        if (!rest.length) {
            out[t] = left;
            return;
        }
        const [lo, hi] = range(t);
        const a = Math.max(lo, left - rest.reduce((n, u) => n + range(u)[1], 0));
        const b = Math.min(hi, left - rest.reduce((n, u) => n + range(u)[0], 0));
        out[t] = a + (b - a) * r.next();
        left -= out[t];
    });
    return out;
}

/** The feature from the biome's menu, each kept to the mats it can stand on. */
function pickFeature(recipe, shares, r) {
    const menu = { ...recipe.features };
    const stoneMiddle = recipe.ground === 'stone';
    if (stoneMiddle || shares.stone / 100 < RIDGE_MIN_SHARE) delete menu[FEATURE.RIDGE];
    if (stoneMiddle) delete menu[FEATURE.STONE_HEART];
    else delete menu[FEATURE.GRASS_HEART];
    return r.weighted(menu) || FEATURE.NONE;
}

/**
 * A place's shares and feature, from its biome's ranges (percent, {@link rangesOf}) and its seed: what stays the
 * same whatever shapes it draws. No mat is laid; this is what the world map's dials show.
 *
 * @returns {{targets: {grass: number, stone: number, water: number}, feature: string}} targets in percent
 */
export function rollGround(recipe, ranges, seed) {
    const place = rng(hash32(seed >>> 0, 0x5eed, 0x68e31da4));
    const targets = rollShares(ranges, recipe.order, place);
    return { targets, feature: pickFeature(recipe, targets, place) };
}

// ---------------------------------------------------------------------------------------------
// A mat's grid and everything that reads it. Made once per mat size.

const makers = new Map();

function makerFor(mat) {
    const key = `${mat.w}x${mat.h}`;
    if (!makers.has(key)) makers.set(key, buildMaker({ w: mat.w, h: mat.h }));
    return makers.get(key);
}

function buildMaker(MAT) {
    const COLS = Math.ceil(MAT.w / CELL);
    const ROWS = Math.ceil(MAT.h / CELL);
    const NX = COLS * SAMPLES;
    const NY = ROWS * SAMPLES;
    const NS = NX * NY;
    const NC = COLS * ROWS;
    const LATTICE = Object.freeze({ x0: STEP / 2, y0: STEP / 2, step: STEP, nx: NX, ny: NY });
    const BOX = Object.freeze({ x0: -900, y0: -900, x1: MAT.w + 900, y1: MAT.h + 900 });
    const xAt = (i) => LATTICE.x0 + i * STEP;
    const yAt = (j) => LATTICE.y0 + j * STEP;
    const cellOfSample = new Int32Array(NS);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) cellOfSample[j * NX + i] = Math.floor(j / SAMPLES) * COLS + Math.floor(i / SAMPLES);

    // -----------------------------------------------------------------------------------------
    // Shapes: each gives, at a point, about how far inside it the point is (below 0 outside), and the box beyond
    // which it is below `-pad`.

    /** A region in from the mat's side: half an ellipse, its middle on (or past) the side, `a` along, `b` in. */
    function lobe(cx, cy, a, b, ux, uy, holes = []) {
        const reff = Math.sqrt(a * b);
        return {
            reff,
            base(x, y) {
                const dx = x - cx;
                const dy = y - cy;
                const u = (dx * ux + dy * uy) / a;
                const v = (dy * ux - dx * uy) / b;
                let val = (1 - Math.sqrt(u * u + v * v)) * reff;
                for (const [hx, hy, hr] of holes) {
                    const g = dist(x, y, hx, hy) - hr;
                    if (g < val) val = g;
                }
                return val;
            },
            box(pad) {
                const s = 1 + pad / reff;
                const ex = (ux !== 0 ? a : b) * s;
                const ey = (ux !== 0 ? b : a) * s;
                return [cx - ex, cy - ey, cx + ex, cy + ey];
            },
            centre: [cx, cy]
        };
    }

    /** A round water or patch of merged circles (the game's lake: a first lobe and others beside it), maybe islands. */
    function blob(lobes, holes = []) {
        return {
            reff: lobes[0][2],
            base(x, y) {
                let val = -1e9;
                for (const [cx, cy, r] of lobes) {
                    const g = r - dist(x, y, cx, cy);
                    if (g > val) val = g;
                }
                for (const [hx, hy, hr] of holes) {
                    const g = dist(x, y, hx, hy) - hr;
                    if (g < val) val = g;
                }
                return val;
            },
            box(pad) {
                let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
                for (const [cx, cy, r] of lobes) {
                    x0 = Math.min(x0, cx - r - pad); y0 = Math.min(y0, cy - r - pad);
                    x1 = Math.max(x1, cx + r + pad); y1 = Math.max(y1, cy + r + pad);
                }
                return [x0, y0, x1, y1];
            },
            centre: [lobes[0][0], lobes[0][1]]
        };
    }

    /** How far in from side `side` (0 top, 1 right, 2 bottom, 3 left) a point is, and how far along it. */
    const inward = (side, x, y) => (side === 0 ? y : side === 1 ? MAT.w - x : side === 2 ? MAT.h - y : x);
    const alongOf = (side, x, y) => (side % 2 === 0 ? x : y);

    /** The coast's sea along a whole side: a depth knot every `step` units eased into the next. */
    function sea(side, knots, step, holes = []) {
        const depth = (a) => {
            const t = Math.max(0, a) / step;
            const j = Math.min(knots.length - 2, Math.floor(t));
            const k = smooth(Math.min(1, t - j));
            return knots[j] * (1 - k) + knots[j + 1] * k;
        };
        const mean = knots.reduce((n, v) => n + v, 0) / knots.length;
        const deepest = Math.max(...knots);
        return {
            reff: mean,
            base(x, y) {
                let val = depth(alongOf(side, x, y)) - inward(side, x, y);
                for (const [hx, hy, hr] of holes) {
                    const g = dist(x, y, hx, hy) - hr;
                    if (g < val) val = g;
                }
                return val;
            },
            box(pad) {
                const d = deepest + pad;
                return side === 0 ? [-1e9, -1e9, 1e9, d] : side === 1 ? [MAT.w - d, -1e9, 1e9, 1e9]
                    : side === 2 ? [-1e9, MAT.h - d, 1e9, 1e9] : [-1e9, -1e9, d, 1e9];
            }
        };
    }

    /** A band across the mat (a ridge): a smoothed line, its half-width wandering along it. */
    function band(pts, hws) {
        const reff = hws.reduce((n, v) => n + v, 0) / hws.length;
        const wide = Math.max(...hws);
        return {
            reff,
            base(x, y) {
                let best = -1e9;
                for (let k = 0; k + 1 < pts.length; k++) {
                    const [ax, ay] = pts[k];
                    const [bx, by] = pts[k + 1];
                    const dx = bx - ax;
                    const dy = by - ay;
                    const L2 = dx * dx + dy * dy;
                    const t = clamp(L2 > 0 ? ((x - ax) * dx + (y - ay) * dy) / L2 : 0, 0, 1);
                    const v = hws[k] + (hws[k + 1] - hws[k]) * t - dist(x, y, ax + dx * t, ay + dy * t);
                    if (v > best) best = v;
                }
                return best;
            },
            box(pad) {
                let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
                for (const [x, y] of pts) {
                    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
                }
                return [x0 - wide - pad, y0 - wide - pad, x1 + wide + pad, y1 + wide + pad];
            }
        };
    }

    /** Chaikin's corner cutting, as `WaterShapes.smoothPath`. */
    function chaikin(points, k) {
        let pts = points;
        for (let n = 0; n < k; n++) {
            const q = [pts[0]];
            for (let i = 0; i + 1 < pts.length; i++) {
                const [x1, y1] = pts[i];
                const [x2, y2] = pts[i + 1];
                q.push([x1 * 0.75 + x2 * 0.25, y1 * 0.75 + y2 * 0.25], [x1 * 0.25 + x2 * 0.75, y1 * 0.25 + y2 * 0.75]);
            }
            q.push(pts[pts.length - 1]);
            pts = q;
        }
        return pts;
    }

    // -----------------------------------------------------------------------------------------
    // Edges: each region's outline wanders by the style's noise, scaled to the region's size, read at the region's
    // own offset so no two regions wander alike.

    /** A region's field over the samples, only inside its box, the noise from lattices read once a region. */
    function pieceField(piece, set, salt, r) {
        const style = EDGE_STYLE;
        const out = new Float32Array(NS).fill(OUTSIDE);
        const k = clamp(piece.reff / style.ref, style.k[0], style.k[1]);
        const kc = clamp(piece.reff / style.ref, style.k[0], style.kCell);
        const ox = Math.floor(r.next() * 40000) - 20000;
        const oy = Math.floor(r.next() * 40000) - 20000;
        const ch = (c) => hash32(salt | 0, c, 0x51ed270b);
        const warpCell = set.warp[0] * kc;
        const warpAmp = set.warp[1] * k;
        const oct = set.octaves.map(([c, a, scaled], n) => [scaled ? c * kc : c, scaled ? a * k : a * Math.min(1, k), ch(10 + n)]);
        let reach = warpAmp / 2 + 1;
        for (const [, a] of oct) reach += a / 2;
        const far = reach + 450;
        // Every sample outside the box is below -far even after the warp moves it (a lobe's field may change up to
        // 1.5 units a unit, the warp moves a point up to warpAmp across): left OUTSIDE without being read.
        const [x0, y0, x1, y1] = piece.box(far + 1.5 * warpAmp + STEP);
        const i0 = Math.max(0, Math.ceil((x0 - LATTICE.x0) / STEP));
        const i1 = Math.min(NX - 1, Math.floor((x1 - LATTICE.x0) / STEP));
        const j0 = Math.max(0, Math.ceil((y0 - LATTICE.y0) / STEP));
        const j1 = Math.min(NY - 1, Math.floor((y1 - LATTICE.y0) / STEP));
        const at = { x0: xAt(i0) + ox, y0: yAt(j0) + oy, x1: xAt(i1) + ox, y1: yAt(j1) + oy };
        const moved = { x0: at.x0 - warpAmp, y0: at.y0 - warpAmp, x1: at.x1 + warpAmp, y1: at.y1 + warpAmp };
        const wx = noiseLayer(ch(1), warpCell, at);
        const wy = noiseLayer(ch(2), warpCell, at);
        const layers = oct.map(([c, a, s]) => [noiseLayer(s, c, moved), a]);
        for (let j = j0; j <= j1; j++) {
            const y = yAt(j);
            for (let i = i0; i <= i1; i++) {
                const x = xAt(i);
                const qx = x + (wx(x + ox, y + oy) - 0.5) * warpAmp;
                const qy = y + (wy(x + ox, y + oy) - 0.5) * warpAmp;
                let v = piece.base(qx, qy);
                // Deeper outside than any fit reaches (the warp moves a point by at most reach): left OUTSIDE.
                if (v < -far) continue;
                for (const [f, a] of layers) v += (f(qx + ox, qy + oy) - 0.5) * a;
                out[j * NX + i] = v;
            }
        }
        return { f: out, i0, i1, j0, j1 };
    }

    // -----------------------------------------------------------------------------------------
    // Fitting the shares

    /** The θ whose `count(θ)` comes nearest `target`, by bisection over θ (count falls as θ rises). */
    function bisect(count, target, lo = -900, hi = 900, steps = 44) {
        let best = lo;
        let bestGap = Infinity;
        for (let k = 0; k < steps; k++) {
            const mid = (lo + hi) / 2;
            const n = count(mid);
            const gap = Math.abs(n - target);
            if (gap < bestGap) {
                bestGap = gap;
                best = mid;
            }
            if (n > target) lo = mid;
            else hi = mid;
        }
        return best;
    }

    /** How many of `sorted` (falling) are above `t`: a binary search. */
    function countAbove(sorted, t) {
        let lo = 0;
        let hi = sorted.length;
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (sorted[mid] > t) lo = mid + 1;
            else hi = mid;
        }
        return lo;
    }

    /** Each region sized on its own to its planned samples, never on unavailable samples. */
    function sizePiece(field, targetCells, availS) {
        const want = targetCells * SAMPLES * SAMPLES;
        const { f, i0, i1, j0, j1 } = field;
        const vals = [];
        for (let j = j0; j <= j1; j++) for (let i = i0, p = j * NX + i0; i <= i1; i++, p++) if (availS[p] && f[p] > OUTSIDE) vals.push(f[p]);
        const sorted = Float32Array.from(vals).sort().reverse();
        return bisect((t) => countAbove(sorted, t), want);
    }

    /**
     * The θ at which each cell turns: in `field > θ` it holds at least `need(c)` samples of its own (`own[p]`)
     * once θ falls below the `need`-th largest. +Infinity for a cell that holds at any θ, -Infinity for one that
     * never can.
     */
    function turnAt(field, own, need) {
        const per = new Float64Array(NC);
        const buf = [];
        for (let c = 0; c < NC; c++) {
            const k = need(c);
            if (k <= 0) {
                per[c] = Infinity;
                continue;
            }
            buf.length = 0;
            const ci = c % COLS;
            const cj = (c - ci) / COLS;
            for (let j = cj * SAMPLES; j < cj * SAMPLES + SAMPLES; j++) {
                for (let i = ci * SAMPLES; i < ci * SAMPLES + SAMPLES; i++) {
                    const p = j * NX + i;
                    if (own[p]) buf.push(field[p]);
                }
            }
            if (buf.length < k) {
                per[c] = -Infinity;
                continue;
            }
            buf.sort((a, b) => b - a);
            per[c] = buf[k - 1];
        }
        return Float64Array.from(per).sort().reverse();
    }

    /** Cells where at least half the samples are in (`inS`), or a quarter where `quarter` says (a river's middle). */
    function cellsOf(inS, quarter = null, extraS = null) {
        const count = new Uint8Array(NC);
        const extra = extraS ? new Uint8Array(NC) : null;
        for (let p = 0; p < NS; p++) {
            if (inS[p]) count[cellOfSample[p]]++;
            if (extraS && extraS[p]) extra[cellOfSample[p]]++;
        }
        const out = new Uint8Array(NC);
        for (let c = 0; c < NC; c++) {
            if (count[c] >= HALF) out[c] = 1;
            else if (quarter && quarter[c] && extra[c] >= SAMPLES * SAMPLES / 4) out[c] = 1;
        }
        return out;
    }
    const countOf = (cells) => cells.reduce((n, v) => n + v, 0);

    /**
     * The water bodies of a field's samples above `th` (side by side): `at(point)` the body a point lies in, 0 on
     * land, a point off the mat reading the edge sample nearest it; `isSea(body)` whether it holds any of the sea
     * (`seaF` above `th`).
     */
    function bodiesOf(field, th, seaF) {
        const id = new Int32Array(NS);
        const stack = [];
        const seas = new Set();
        let next = 0;
        for (let s = 0; s < NS; s++) {
            if (id[s] || !(field[s] > th)) continue;
            id[s] = ++next;
            stack.push(s);
            while (stack.length) {
                const p = stack.pop();
                if (seaF && seaF[p] > th) seas.add(next);
                const i = p % NX;
                const j = (p - i) / NX;
                for (const q of [i > 0 ? p - 1 : -1, i < NX - 1 ? p + 1 : -1, j > 0 ? p - NX : -1, j < NY - 1 ? p + NX : -1]) {
                    if (q >= 0 && !id[q] && field[q] > th) {
                        id[q] = next;
                        stack.push(q);
                    }
                }
            }
        }
        return {
            at: (pt) => id[clamp(Math.floor(pt.y / STEP), 0, NY - 1) * NX + clamp(Math.floor(pt.x / STEP), 0, NX - 1)],
            isSea: (body) => seas.has(body)
        };
    }

    // -----------------------------------------------------------------------------------------
    // Placing regions

    /** A draw raised to `RECIPE.spread` (a whole power, and a half by a square root): many small, a few big. */
    function uneven(r) {
        const u = r.between(0.3, 1);
        let v = 1;
        for (let k = 1; k <= Math.floor(RECIPE.spread); k++) v *= u;
        if (RECIPE.spread % 1) v *= Math.sqrt(u);
        return v;
    }

    /**
     * `total` cells split into up to `count` uneven parts, biggest first, none under the least patch, the biggest at
     * least `bigFloor` (taken from the others, the smallest merged in when they cannot give enough).
     */
    function splitSizes(r, total, count, bigFloor = 0) {
        const least = RECIPE.patches.least;
        if (!(total >= least)) return [];
        const n = Math.max(1, Math.min(count, Math.floor(total / least)));
        const w = [];
        for (let k = 0; k < n; k++) w.push(uneven(r));
        const sum = w.reduce((a, b) => a + b, 0);
        let sizes = w.map(v => Math.max(least, Math.round(total * v / sum))).sort((a, b) => b - a);
        const fix = () => {
            let over = sizes.reduce((a, b) => a + b, 0) - total;
            for (let k = 0; over !== 0 && k < 4 * sizes.length; k++) {
                const i = k % sizes.length;
                const give = over > 0 ? Math.min(over, sizes[i] - least) : over;
                sizes[i] -= give;
                over -= give;
            }
        };
        fix();
        while (sizes.length > 1 && sizes[0] < Math.min(bigFloor, total)) {
            let need = bigFloor - sizes[0];
            for (let i = sizes.length - 1; i > 0 && need > 0; i--) {
                const give = Math.min(need, sizes[i] - least);
                sizes[i] -= give;
                sizes[0] += give;
                need -= give;
            }
            if (need > 0) sizes[0] += sizes.pop();
        }
        sizes = sizes.filter(v => v > 0);
        fix();
        return sizes;
    }

    /** A lobe of about `cells` in from side `side`, `t` of the way along it. */
    function edgeLobe(r, cells, side, t, { aspect = RECIPE.lobe.aspect, holes = null } = {}) {
        const A = cells * cellArea;
        const k = r.between(aspect[0], aspect[1]);
        const len = side % 2 === 0 ? MAT.w : MAT.h;
        const deep = side % 2 === 0 ? MAT.h : MAT.w;
        let a = Math.sqrt(2 * A / (Math.PI * k));
        let b = k * a;
        if (a > 0.6 * len) {
            a = 0.6 * len;
            b = 2 * A / (Math.PI * a);
        }
        if (b > 0.8 * deep) b = 0.8 * deep;
        const o = r.between(RECIPE.lobe.out[0], RECIPE.lobe.out[1]) * b;
        let cx;
        let cy;
        if (side === 0) { cx = t * MAT.w; cy = -o; }
        else if (side === 1) { cx = MAT.w + o; cy = t * MAT.h; }
        else if (side === 2) { cx = t * MAT.w; cy = MAT.h + o; }
        else { cx = -o; cy = t * MAT.h; }
        const [ux, uy] = side % 2 === 0 ? [1, 0] : [0, 1];
        const hl = [];
        if (holes && r.next() < holes.odds) {
            const n = r.int(holes.count[0], holes.count[1]);
            for (let h = 0; h < n; h++) {
                const along = r.between(-0.6, 0.6) * a;
                const depthIn = r.between(0.25, 0.7) * b;
                const hr = r.between(holes.r[0], holes.r[1]);
                let hx;
                let hy;
                if (side === 0) { hx = cx + along; hy = depthIn; }
                else if (side === 1) { hx = MAT.w - depthIn; hy = cy + along; }
                else if (side === 2) { hx = cx + along; hy = MAT.h - depthIn; }
                else { hx = depthIn; hy = cy + along; }
                if (hx > hr && hy > hr && hx < MAT.w - hr && hy < MAT.h - hr) hl.push([hx, hy, hr]);
            }
        }
        const piece = lobe(cx, cy, a, b + o, ux, uy, hl);
        piece.side = side;
        piece.t = t;
        return piece;
    }

    /** A round region of about `cells` at a point: a first lobe, and up to `extra` beside it (the game's lake). */
    function blobAt(r, cells, x, y, extra, holeOdds = 0) {
        const r0 = Math.sqrt(cells * cellArea / (Math.PI * (extra > 0 ? 1.35 : 1)));
        const lobes = [[x, y, r0]];
        const n = extra > 0 ? r.int(1, extra) : 0;
        for (let k = 0; k < n; k++) {
            const [dx, dy] = r.dir();
            const reach = r0 * r.between(0.6, 1.1);
            lobes.push([x + dx * reach, y + dy * reach, r0 * r.between(0.35, 0.7)]);
        }
        const holes = [];
        if (holeOdds && r.next() < holeOdds) {
            const [dx, dy] = r.dir();
            const reach = r0 * r.between(0.1, 0.45);
            holes.push([x + dx * reach, y + dy * reach, Math.max(RECIPE.holes.r[0], r0 * r.between(0.12, 0.22))]);
        }
        return blob(lobes, holes);
    }

    /** A long lake of about `cells`: `links` lobes in a wandering line (a lake between ice sheets). */
    function chainAt(r, cells, x, y, links) {
        const r0 = Math.sqrt(cells * cellArea / (Math.PI * (1 + 0.55 * (links - 1))));
        let [dx, dy] = r.dir();
        const lobes = [];
        let cx = x - dx * r0 * (links - 1) / 2;
        let cy = y - dy * r0 * (links - 1) / 2;
        for (let k = 0; k < links; k++) {
            lobes.push([cx, cy, r0 * r.between(0.7, 1.05)]);
            // Each link bends a little off the last.
            const [ex, ey] = r.dir();
            const nx = dx + ex * 0.35;
            const ny = dy + ey * 0.35;
            const l = Math.sqrt(nx * nx + ny * ny) || 1;
            dx = nx / l;
            dy = ny / l;
            cx += dx * r0;
            cy += dy * r0;
        }
        return blob(lobes);
    }

    /** A spot for a round thing of radius `rad`: inside the mat by `inset` of it, where `ok` says, else the last tried. */
    function spotFor(r, rad, ok, { inset = 1, near = null, around = null } = {}) {
        let last = null;
        for (let k = 0; k < 60; k++) {
            let x;
            let y;
            if (around) {
                const [dx, dy] = r.dir();
                const d = r.between(0, around[2]);
                x = clamp(around[0] + dx * d, rad * inset, MAT.w - rad * inset);
                y = clamp(around[1] + dy * d, rad * inset, MAT.h - rad * inset);
            } else if (near) {
                x = MAT.w / 2 + r.between(-near, near) * MAT.w / 2;
                y = MAT.h / 2 + r.between(-near, near) * MAT.h / 2;
            } else {
                x = r.between(rad * inset, MAT.w - rad * inset);
                y = r.between(rad * inset, MAT.h - rad * inset);
            }
            last = [x, y];
            if (ok(x, y)) return last;
        }
        return last;
    }

    /** Sides by how welcome a new region is there: never a side `banned`, rarely one already taken. */
    function pickSide(r, taken, banned = []) {
        const weights = {};
        for (let s = 0; s < 4; s++) {
            if (banned.includes(s)) continue;
            const n = taken.filter(v => v === s).length;
            weights[s] = n === 0 ? 4 : n === 1 ? 1 : 0.3;
        }
        const side = r.weighted(weights);
        return side === null ? 0 : Number(side);
    }

    /** Where along a side a region goes: away from regions already on that side. */
    function pickAlong(r, side, pieces) {
        const others = pieces.filter(p => p.side === side).map(p => p.t);
        let best = r.between(0.1, 0.9);
        let bestGap = -1;
        for (let k = 0; k < 8; k++) {
            const t = r.between(0.08, 0.92);
            const gap = others.length ? Math.min(...others.map(o => Math.abs(o - t))) : 1;
            if (gap > 0.4) return t;
            if (gap > bestGap) {
                bestGap = gap;
                best = t;
            }
        }
        return best;
    }

    /** The game's own water of a kind (its rivers), widened by `widen`: the stored record. */
    function gameWater(kind, widen, r, accept = () => true) {
        const salt = Math.floor(r.next() * 4294967296) >>> 0;
        let record = null;
        for (let k = 0; k < 12; k++) {
            record = planWater({ sea: 0, kinds: [] }, mulberry32((salt + 977 * k) >>> 0), MAT, NO_CLEAR, { kind }).record;
            if (accept(record)) break;
        }
        for (const s of record.shapes) {
            if (s.k !== 'river') continue;
            s.w = s.w.map(v => Math.round(v * widen));
            if (s.h) s.h = s.h.map(v => Math.max(16, Math.round(v * widen)));
        }
        return record;
    }

    /** A stored river's points and half-widths. */
    const riverPoints = (s) => {
        const pts = [];
        for (let i = 0; i < s.p.length; i += 2) pts.push([s.p[i], s.p[i + 1], s.h ? s.h[i / 2] : s.w[0]]);
        return pts;
    };

    /** Points every few units along rivers, each with its half-width: what a stream joining them is measured against. */
    function denseRiver(shapes) {
        const out = [];
        for (const s of shapes) {
            if (s.k !== 'river') continue;
            const pts = riverPoints(s);
            for (let k = 0; k + 1 < pts.length; k++) {
                const [ax, ay, ah] = pts[k];
                const [bx, by, bh] = pts[k + 1];
                const n = Math.max(1, Math.ceil(dist(ax, ay, bx, by) / 12));
                for (let q = 0; q < n; q++) out.push([ax + (bx - ax) * q / n, ay + (by - ay) * q / n, ah + (bh - ah) * q / n]);
            }
        }
        return out;
    }

    /**
     * A tributary: the game's river cut where it first meets one already drawn (its banks touching), so it runs from
     * the mat's edge into the other; null when it never meets one, or the part kept is short.
     */
    function joinAt(stream, others) {
        if (!stream) return null;
        const pts = riverPoints(stream);
        for (let k = 0; k + 1 < pts.length; k++) {
            const [ax, ay, ah] = pts[k];
            const [bx, by, bh] = pts[k + 1];
            const n = Math.max(1, Math.ceil(dist(ax, ay, bx, by) / 12));
            for (let q = 0; q <= n; q++) {
                const x = ax + (bx - ax) * q / n;
                const y = ay + (by - ay) * q / n;
                const h = ah + (bh - ah) * q / n;
                if (!others.some(([ox, oy, oh]) => dist(x, y, ox, oy) < oh + h * 0.5)) continue;
                const kept = pts.slice(0, k + 1).concat([[Math.round(x), Math.round(y), Math.round(h)]]);
                let len = 0;
                for (let m = 1; m < kept.length; m++) len += dist(kept[m][0], kept[m][1], kept[m - 1][0], kept[m - 1][1]);
                if (len < 400) return null;
                return { ...stream, p: kept.flatMap(([px, py]) => [px, py]), h: kept.map(v => v[2]), w: [stream.w[0], Math.round(h)] };
            }
        }
        return null;
    }

    // -----------------------------------------------------------------------------------------
    // One attempt's shapes

    /**
     * One attempt's shapes and fields: the water fitted to its share (`waterS`, and `wetAt` to refit it), the dry
     * terrain's field (`landF`) for the caller to fit on what the water leaves, the rivers' samples and middle
     * cells, and which piece is the sea where any is.
     */
    function layoutOnce(recipe, targets, feature, layoutSeed) {
        const r = rng(layoutSeed);
        const notes = [];
        const salt = Math.floor(r.next() * 0x7fffffff);
        const target = { grass: Math.round(targets.grass / 100 * NC), stone: Math.round(targets.stone / 100 * NC), water: Math.round(targets.water / 100 * NC) };
        const land = recipe.ground === 'stone' ? 'grass' : 'stone';
        const allS = new Uint8Array(NS).fill(1);
        const taken = [];
        const form = recipe.form;
        const holes = RECIPE.holes;

        // --- Water: the rivers (the game's), then the biome's named form sized to what they leave.
        const seaSide = form === WATER_FORM.SEA ? r.int(0, 3) : null;
        const rivers = [];
        let riverRecord = null;
        const addRiver = (kind, widen, accept) => {
            const rec = gameWater(kind, widen, r, accept);
            if (!riverRecord) riverRecord = { ...rec, shapes: [] };
            return rec;
        };
        const towardSea = (rec) => {
            // A river on the coast runs out into the sea: one end on the sea's side, the other well inland.
            const river = rec.shapes.find(s => s.k === 'river');
            if (!river) return false;
            const p = river.p;
            const a = inward(seaSide, p[0], p[1]);
            const b = inward(seaSide, p[p.length - 2], p[p.length - 1]);
            return Math.min(a, b) < 10 && Math.max(a, b) > 0.6 * (seaSide % 2 === 0 ? MAT.h : MAT.w);
        };
        let springAt = null;
        const river = recipe.river || { kind: 'river', widen: 1 };
        if (form === WATER_FORM.RIVER_TARN || form === WATER_FORM.RIVER_LAKE || form === WATER_FORM.STREAMS || feature === FEATURE.RIVER) {
            const kind = river.kinds ? r.pick(river.kinds) : river.kind;
            const rec = addRiver(form === WATER_FORM.STREAMS ? 'river' : kind, river.widen, seaSide === null ? undefined : towardSea);
            rivers.push(...rec.shapes);
            notes.push(kind === 'split' ? 'split river' : 'river');
        }
        if (form === WATER_FORM.SPRING) {
            // The game's spring: a pool and a stream from it to the mat's edge; the pool is sized up below.
            const rec = addRiver('spring', river.widen);
            const pool = rec.shapes.find(s => s.k === 'lake');
            springAt = pool ? [pool.lobes[0][0], pool.lobes[0][1]] : null;
            rivers.push(...rec.shapes.filter(s => s.k === 'river'));
        }
        // The rivers' cells as their whole courses lay them: what the rest of the water is sized round.
        const riverCellsOf = (shapes) => {
            if (!shapes.length) return { cells: 0, s: new Uint8Array(NS), middles: new Uint8Array(NC), read: null, courses: [] };
            const read = readWater({ ...riverRecord, shapes });
            const courses = coursesOf(read, RIVER_WATER.spacing);
            const s = layRivers(LATTICE, MAT, courses, RIVER_WATER, read.salt >>> 0, null).wet;
            const middles = middlesOf(courses, CELL, COLS, ROWS);
            return { cells: countOf(cellsOf(s, middles, s)), s, middles, read, courses };
        };
        let riv = riverCellsOf(rivers);
        if (form === WATER_FORM.STREAMS) {
            // Streams: tributaries of the game's river joining it, narrower, while they leave room in the share.
            const keep = feature === FEATURE.FREE_LAKE ? 0.6 : 0.88;
            let joined = 0;
            for (let k = 0; k < 10 && joined < recipe.streams.most; k++) {
                const rec = gameWater('river', river.widen * recipe.streams.tributary, r);
                const stream = joinAt(rec.shapes.find(s => s.k === 'river'), denseRiver(rivers));
                if (!stream) continue;
                const tried = riverCellsOf([...rivers, stream]);
                if (tried.cells > target.water * keep) continue;
                rivers.push(stream);
                riv = tried;
                joined++;
            }
            notes[notes.length - 1] = `river and ${joined} stream${joined === 1 ? '' : 's'} joining it`;
        }
        const riverPts = riv.read ? riv.read.shapes.filter(s => s.k === 'river').flatMap(s => s.points) : [];
        let wetLeft = Math.max(0, target.water - riv.cells);
        const wet = [];
        const nearRiver = (x, y, gap) => riverPts.some(([px, py]) => dist(x, y, px, py) < gap);
        const clearOfWater = (x, y, rad) => !wet.some(w => w.piece.base(x, y) > -rad) && !nearRiver(x, y, rad + 40);
        const radOf = (cells) => Math.sqrt(cells * cellArea / Math.PI);
        const lakePiece = (cells, place, extra, holeOdds) => {
            const rad = radOf(cells);
            let x;
            let y;
            if (place === 'river' && riverPts.length) {
                [x, y] = riverPts[Math.floor(riverPts.length * r.between(0.3, 0.7))];
            } else if (place === 'edge') {
                const side = pickSide(r, taken, seaSide === null ? [] : [seaSide]);
                const t = r.between(0.15, 0.85);
                const inset = rad * r.between(0.1, 0.55);
                [x, y] = side === 0 ? [t * MAT.w, inset] : side === 1 ? [MAT.w - inset, t * MAT.h] : side === 2 ? [t * MAT.w, MAT.h - inset] : [inset, t * MAT.h];
                taken.push(side);
            } else {
                [x, y] = spotFor(r, rad, (px, py) => clearOfWater(px, py, rad + 60), { near: place === 'free' ? 0.45 : null, inset: 1.2 });
            }
            return blobAt(r, cells, x, y, extra, holeOdds);
        };
        /** Pools or ponds of the sizes given, apart from the rest of the water; `near` keeps them about those shapes. */
        const pools = (sizes, role, { near = null, around = null, gap = 50 } = {}) => {
            for (const c of sizes) {
                if (c < RECIPE.patches.least) continue;
                const rad = radOf(c);
                const by = near ? (px, py) => near.some(w => w.base(px, py) > -(rad + RECIPE.mere.poolReach)) : () => true;
                const at = spotFor(r, rad, (px, py) => clearOfWater(px, py, rad + gap) && by(px, py), { inset: 1.3, around });
                wet.push({ piece: blobAt(r, c, at[0], at[1], r.int(0, 2)), cells: c, role });
            }
        };
        if (form === WATER_FORM.SEA) {
            const lagoon = feature === FEATURE.FREE_LAKE ? Math.round(wetLeft * r.between(0.18, 0.28)) : 0;
            const seaCells = wetLeft - lagoon;
            const len = seaSide % 2 === 0 ? MAT.w : MAT.h;
            const mean = seaCells * cellArea / len;
            const knots = [];
            for (let k = 0; k < Math.ceil(len / RECIPE.sea.step) + 2; k++) knots.push(mean * (1 + RECIPE.sea.wiggle * (r.next() * 2 - 1)));
            const islands = [];
            if (r.next() < RECIPE.sea.islands) {
                const n = r.int(1, 2);
                for (let k = 0; k < n; k++) {
                    const a = r.between(0.1, 0.9) * len;
                    const d = mean * r.between(0.35, 0.7);
                    const [x, y] = seaSide === 0 ? [a, d] : seaSide === 1 ? [MAT.w - d, a] : seaSide === 2 ? [a, MAT.h - d] : [d, a];
                    islands.push([x, y, r.between(holes.r[0], holes.r[1] * 1.2)]);
                }
            }
            const s = sea(seaSide, knots, RECIPE.sea.step, islands);
            s.side = seaSide;
            s.t = 0.5;
            wet.push({ piece: s, cells: seaCells, role: 'sea' });
            taken.push(seaSide, seaSide);
            notes.push(islands.length ? `sea, ${islands.length} island${islands.length > 1 ? 's' : ''}` : 'sea');
            if (lagoon) {
                wet.push({ piece: lakePiece(lagoon, 'free', 1, 0), cells: lagoon, role: 'lake' });
                notes.push('a lagoon standing free');
            }
        } else if (form === WATER_FORM.MERE || form === WATER_FORM.BIG_LAKES) {
            // The Bog's mere (one or two big bodies in from the sides, pools about its shore) and Lake country's big
            // lakes (two or three, in from the sides or standing free, islands, a pond or two).
            const mere = form === WATER_FORM.MERE;
            const small = Math.round(wetLeft * (mere ? r.between(...RECIPE.mere.poolShare) : r.between(0.04, 0.1)));
            const freeCells = mere && feature === FEATURE.FREE_LAKE ? Math.round((wetLeft - small) * r.between(0.3, 0.42)) : 0;
            const big = wetLeft - small - freeCells;
            const n = mere ? (freeCells === 0 && r.next() < 0.55 ? 2 : 1) : r.int(recipe.lakes.count[0], recipe.lakes.count[1]);
            const parts = n === 1 ? [big] : splitSizes(r, big, n, BIG);
            parts.forEach((c, k) => {
                if (!mere && k > 0 && r.next() < recipe.lakes.free) {
                    wet.push({ piece: lakePiece(c, 'any', 3, 0.5), cells: c, role: 'lake' });
                    return;
                }
                const side = pickSide(r, taken);
                const t = pickAlong(r, side, wet.map(w => w.piece));
                wet.push({ piece: edgeLobe(r, c, side, t, { aspect: [0.5, 0.95], holes }), cells: c, role: mere ? 'mere' : 'lake' });
                taken.push(side);
            });
            if (freeCells) wet.push({ piece: lakePiece(freeCells, 'free', 3, 0.5), cells: freeCells, role: 'lake' });
            const shores = wet.map(w => w.piece);
            pools(splitSizes(r, small, mere ? r.int(RECIPE.mere.pools[0], RECIPE.mere.pools[1]) : r.int(1, 2)), 'pool', { near: mere ? shores : null });
            notes.push(mere ? (n === 2 ? 'mere in two arms, pools' : 'mere, pools') : `${parts.length} big lakes`);
        } else if (form === WATER_FORM.RIVER_TARN || form === WATER_FORM.RIVER_LAKE) {
            const smallCells = Math.round(wetLeft * r.between(0.06, 0.14));
            const lakeCells = wetLeft - smallCells;
            let place = feature === FEATURE.FREE_LAKE ? 'free' : r.next() < RECIPE.lake.onRiver ? 'river' : 'edge';
            if (form === WATER_FORM.RIVER_TARN && place === 'river' && r.next() < 0.4) place = 'edge';
            if (lakeCells >= RECIPE.patches.least) {
                const tarn = form === WATER_FORM.RIVER_TARN;
                wet.push({ piece: lakePiece(lakeCells, place, tarn ? 2 : 3, tarn ? 0.2 : 0.4), cells: lakeCells, role: 'lake' });
                notes.push(`${tarn ? 'tarn' : 'lake'} ${place === 'river' ? 'on the river' : place === 'edge' ? 'at an edge' : 'standing free'}`);
            }
            pools(splitSizes(r, smallCells, r.int(1, 2)), 'pond');
        } else if (form === WATER_FORM.STREAMS) {
            // What the streams leave: a free lake when that is the feature, else a few small ponds.
            if (feature === FEATURE.FREE_LAKE && wetLeft >= BIG) {
                const c = Math.round(wetLeft * r.between(0.75, 0.9));
                wet.push({ piece: lakePiece(c, 'free', 3, 0.3), cells: c, role: 'lake' });
                wetLeft -= c;
            }
            pools(splitSizes(r, wetLeft, r.int(2, 4)), 'pond');
        } else if (form === WATER_FORM.PONDS) {
            const bigCells = Math.max(BIG, Math.round(wetLeft * r.between(...recipe.ponds.bigShare)));
            const place = feature === FEATURE.FREE_LAKE ? 'free' : r.next() < RECIPE.lake.atEdge ? 'edge' : 'any';
            wet.push({ piece: lakePiece(bigCells, place, 3, 0.3), cells: bigCells, role: 'lake' });
            pools(splitSizes(r, wetLeft - bigCells, r.int(recipe.ponds.small[0], recipe.ponds.small[1])), 'pond');
            notes.push(`big pond ${place === 'edge' ? 'at an edge' : place === 'free' ? 'near the middle' : 'inland'}, ponds`);
        } else if (form === WATER_FORM.SPRING) {
            // A spring sized up: its pool takes what the stream leaves.
            if (springAt && wetLeft >= RECIPE.patches.least) {
                wet.push({ piece: blobAt(r, wetLeft, springAt[0], springAt[1], 1), cells: wetLeft, role: 'spring' });
            }
            notes.push('a spring and its stream');
        } else if (form === WATER_FORM.SPRINGS) {
            // Hot springs and geyser pools: one big spring and many smaller about one to three centres.
            const sp = recipe.springs;
            const bigCells = Math.max(BIG, Math.round(wetLeft * r.between(...sp.bigShare)));
            const rest = splitSizes(r, wetLeft - bigCells, r.int(sp.count[0], sp.count[1]));
            const centres = [];
            for (let k = r.int(sp.clusters[0], sp.clusters[1]); k > 0; k--) {
                centres.push(spotFor(r, sp.reach * 0.5, (x, y) => centres.every(([cx, cy]) => dist(x, y, cx, cy) > sp.reach * 1.4), { inset: 1 }));
            }
            const first = centres[0];
            wet.push({ piece: blobAt(r, bigCells, first[0], first[1], 2), cells: bigCells, role: 'spring' });
            rest.forEach((c, k) => {
                const [cx, cy] = centres[k % centres.length];
                pools([c], 'spring', { around: [cx, cy, sp.reach], gap: sp.gap });
            });
            notes.push(`${rest.length + 1} springs about ${centres.length} centre${centres.length > 1 ? 's' : ''}`);
        } else if (form === WATER_FORM.LONG_LAKES) {
            // Dark lakes between ice sheets: two or three long lakes, one held to the middle when that is the feature.
            const parts = splitSizes(r, Math.round(wetLeft * r.between(0.88, 1)), r.int(recipe.lakes.count[0], recipe.lakes.count[1]), BIG);
            parts.forEach((c, k) => {
                const rad = radOf(c) * 1.5;
                const at = spotFor(r, rad, (x, y) => clearOfWater(x, y, rad), { inset: 0.6, near: k === 0 && feature === FEATURE.FREE_LAKE ? 0.3 : null });
                wet.push({ piece: chainAt(r, c, at[0], at[1], r.int(recipe.lakes.links[0], recipe.lakes.links[1])), cells: c, role: 'lake' });
            });
            const used = parts.reduce((a, b) => a + b, 0);
            pools(splitSizes(r, wetLeft - used, 2), 'pond');
            notes.push(`${parts.length} long lakes`);
        } else if (form === WATER_FORM.POOLS) {
            // Grey pools: a few, uneven, the biggest one a six-Token region.
            pools(splitSizes(r, wetLeft, r.int(recipe.pools.count[0], recipe.pools.count[1]), BIG), 'pool');
            notes.push('grey pools');
        } else if (form === WATER_FORM.CRATER || form === WATER_FORM.OASIS) {
            // A crater lake near the middle; an oasis, a pool not far from it. Maybe a pool or two beside.
            const dial = recipe[form];
            const c = Math.max(Math.min(wetLeft, BIG), Math.round(wetLeft * r.between(...dial.share)));
            const rad = radOf(c);
            const at = spotFor(r, rad, () => true, { near: dial.near, inset: 1 });
            wet.push({ piece: blobAt(r, c, at[0], at[1], form === WATER_FORM.CRATER ? 1 : 2), cells: c, role: form });
            pools(splitSizes(r, wetLeft - c, 2), 'pool');
            notes.push(form === WATER_FORM.CRATER ? 'a crater lake' : 'an oasis');
        }

        // Fit the water: each shape to its own size, then all together to the share.
        const kitW = hash32(salt, 1, 0x1b873593);
        const kitL = hash32(salt, 2, 0x1b873593);
        const combine = (into, field, theta) => {
            const { f, i0, i1, j0, j1 } = field;
            for (let j = j0; j <= j1; j++) for (let i = i0, p = j * NX + i0; i <= i1; i++, p++) if (f[p] - theta > into[p]) into[p] = f[p] - theta;
        };
        const wetF = new Float32Array(NS).fill(OUTSIDE);
        // The sea's own share of the field, so a river's mouth knows the sea from a lake.
        const seaF = seaSide === null ? null : new Float32Array(NS).fill(OUTSIDE);
        for (const w of wet) {
            const field = pieceField(w.piece, EDGE_STYLE.water, kitW, r);
            const theta = sizePiece(field, w.cells, allS);
            combine(wetF, field, theta);
            if (w.role === 'sea') combine(seaF, field, theta);
        }
        const NONE = new Uint8Array(NS);
        /**
         * The water with the rivers' samples `riverS` (their middles' cells `middles`), the samples `isle` an island
         * keeps dry whatever lies there: at θ, and its cells' count.
         */
        const fitWith = (riverS, middles, isle = NONE) => {
            const wetAt = (th) => {
                const s = new Uint8Array(NS);
                for (let p = 0; p < NS; p++) s[p] = (riverS[p] || wetF[p] > th) && !isle[p] ? 1 : 0;
                return s;
            };
            // Each cell's turning θ worked out once (the quarter rule on a river's middle depends on the river
            // alone), each step a binary search.
            const riverIn = new Uint8Array(NC);
            for (let p = 0; p < NS; p++) if (riverS[p]) riverIn[cellOfSample[p]]++;
            const open = new Uint8Array(NS);
            for (let p = 0; p < NS; p++) open[p] = riverS[p] || isle[p] ? 0 : 1;
            const turns = turnAt(wetF, open, (c) => (middles[c] && riverIn[c] >= SAMPLES * SAMPLES / 4 ? 0 : HALF - riverIn[c]));
            const wetCount = (th) => countAbove(turns, th);
            return { riverS, middles, isle, wetAt, wetCount, thW: wet.length ? bisect(wetCount, target.water, -400, 400) : 900 };
        };
        let fit = fitWith(riv.s, riv.middles);
        let laid = null;
        if (riv.read && wet.length) {
            // Each river laid again over the land only, stopping where it enters the water as fitted, with its
            // mouths, pools and islands, and the water fitted again with it: the share counts the river as drawn.
            const bodies = bodiesOf(wetF, fit.thW, seaF);
            laid = layRivers(LATTICE, MAT, riv.courses, RIVER_WATER, riv.read.salt >>> 0, bodies.at, bodies.isSea);
            fit = fitWith(laid.wet, middlesOf(laid.courses, CELL, COLS, ROWS), laid.dry);
        }
        const { riverS, middles, isle, wetAt, wetCount, thW } = fit;
        const waterS = wetAt(thW);

        // --- Land: the dry terrain that is not the middle ground: a feature, big regions in from the sides, patches.
        const dryS = Uint8Array.from(waterS, v => (v ? 0 : 1));
        const dry = [];
        // The plan in cells first; the biggest region is never planned under `RECIPE.big.least` six-Token regions.
        const total = target[land];
        const heart = feature === FEATURE.STONE_HEART || feature === FEATURE.GRASS_HEART;
        const ridge = feature === FEATURE.RIDGE;
        let featureCells = heart ? Math.round(total * r.between(...RECIPE.heart.share))
            : ridge ? Math.round(total * r.between(...RECIPE.ridge.share)) : 0;
        let patchCells = Math.round((total - featureCells) * r.between(...RECIPE.patches.share));
        const two = total / NC > RECIPE.big.secondAbove || r.next() < RECIPE.big.secondOdds;
        const firstShare = r.between(...RECIPE.big.firstOfTwo);
        let bigs = two ? [Math.round((total - featureCells - patchCells) * firstShare)] : [total - featureCells - patchCells];
        if (two) bigs.push(total - featureCells - patchCells - bigs[0]);
        if (Math.max(featureCells, bigs[0]) < BIG) {
            let need = BIG - bigs[0];
            const take = (have) => {
                const t = Math.min(have, need);
                need -= t;
                return have - t;
            };
            patchCells = take(patchCells);
            if (bigs.length > 1) bigs[1] = take(bigs[1]);
            featureCells = take(featureCells);
            bigs[0] = BIG - need;
            notes.push('biggest region raised');
        }
        bigs = bigs.filter(c => c >= RECIPE.patches.least);
        const isDry = (x, y) => waterS[clamp(Math.floor(y / STEP), 0, NY - 1) * NX + clamp(Math.floor(x / STEP), 0, NX - 1)] === 0;
        if (heart && featureCells >= RECIPE.patches.least) {
            // A heart near the middle; the Desert's grass heart is its oasis's, round the pool.
            const oasis = form === WATER_FORM.OASIS && land === 'grass' ? wet.find(w => w.role === WATER_FORM.OASIS) : null;
            const rad = Math.sqrt(featureCells * cellArea / (Math.PI * 1.35));
            const at = oasis ? oasis.piece.centre : spotFor(r, rad, isDry, { near: RECIPE.heart.near });
            dry.push({ piece: blobAt(r, featureCells + (oasis ? oasis.cells : 0), at[0], at[1], 2, oasis ? 0 : 0.35), cells: featureCells, role: 'heart' });
            notes.push(oasis ? 'grass heart round the oasis' : `${land === 'stone' ? 'stone' : 'grass'} heart`);
        } else if (ridge) {
            // Across the mat the long way or the short, a little off the middle: the driest of a few lines, so the band
            // is not lost under a lake.
            const c = featureCells;
            let pts = null;
            let wettest = Infinity;
            for (let tryN = 0; tryN < RECIPE.ridge.tries; tryN++) {
                const longWay = r.next() < RECIPE.ridge.longWay;
                const off = r.between(-RECIPE.ridge.off, RECIPE.ridge.off);
                const ctrl = [];
                for (let k = 0; k <= 6; k++) {
                    const t = k / 6;
                    const wob = r.between(-1, 1) * 90;
                    ctrl.push(longWay ? [-60 + t * (MAT.w + 120), MAT.h * (0.5 + off) + wob + (t - 0.5) * r.between(-200, 200)]
                        : [MAT.w * (0.5 + off) + wob + (t - 0.5) * r.between(-260, 260), -60 + t * (MAT.h + 120)]);
                }
                const line = chaikin(ctrl, 4);
                let wetN = 0;
                for (const [x, y] of line) if (x >= 0 && y >= 0 && x < MAT.w && y < MAT.h && !isDry(x, y)) wetN++;
                if (wetN < wettest) {
                    wettest = wetN;
                    pts = line;
                }
                if (wetN === 0) break;
            }
            let len = 0;
            for (let k = 1; k < pts.length; k++) len += dist(pts[k][0], pts[k][1], pts[k - 1][0], pts[k - 1][1]);
            const hw = Math.max(RECIPE.ridge.hwLeast, c * cellArea / (2 * len));
            const widthNoise = noiseLayer(hash32(salt, 77, 0x2545f491), 260, BOX);
            dry.push({ piece: band(pts, pts.map(([x, y]) => hw * (0.6 + 0.8 * widthNoise(x, y)))), cells: c, role: 'ridge' });
            notes.push('ridge band');
        }
        // A big region comes in where its way in is dry: the first of a few places with no water on three probe lines
        // in from the side, else the driest. Islands only in a region big enough to keep a six-Token piece round them.
        for (const c of bigs) {
            const reach = Math.sqrt(c * cellArea) * 0.5;
            let best = null;
            let bestWet = Infinity;
            for (let k = 0; k < RECIPE.big.tries; k++) {
                const side = pickSide(r, taken, seaSide === null ? [] : [seaSide]);
                const t = pickAlong(r, side, [...wet.map(w => w.piece), ...dry.map(d => d.piece)]);
                const len = side % 2 === 0 ? MAT.w : MAT.h;
                let wetHere = 0;
                for (const [along, deep] of [[0, 1.6 * reach], [-reach, reach], [reach, reach]]) {
                    for (let inBy = 8; inBy <= deep; inBy += 16) {
                        const a = clamp(t * len + along, 0, len - 1);
                        const [x, y] = side === 0 ? [a, inBy] : side === 1 ? [MAT.w - inBy, a] : side === 2 ? [a, MAT.h - inBy] : [inBy, a];
                        if (!isDry(clamp(x, 0, MAT.w - 1), clamp(y, 0, MAT.h - 1))) wetHere++;
                    }
                }
                if (wetHere < bestWet) {
                    bestWet = wetHere;
                    best = [side, t];
                }
                if (wetHere === 0) break;
            }
            const [side, t] = best;
            dry.push({ piece: edgeLobe(r, c, side, t, { holes: c >= RECIPE.big.holesFrom * REGION_CELLS ? holes : null }), cells: c, role: 'big' });
            taken.push(side);
        }
        for (const c of splitSizes(r, patchCells, r.int(RECIPE.patches.count[0], RECIPE.patches.count[1]))) {
            if (c < RECIPE.patches.least) continue;
            const rad = Math.sqrt(c * cellArea / Math.PI);
            const at = spotFor(r, rad, (x, y) => isDry(x, y) && !dry.some(d => d.piece.base(x, y) > -(rad + 90)), { inset: 1.2 });
            dry.push({ piece: blobAt(r, c, at[0], at[1], r.next() < 0.5 ? 1 : 0), cells: c, role: 'patch' });
        }
        const landF = new Float32Array(NS).fill(OUTSIDE);
        for (const d of dry) {
            const field = pieceField(d.piece, EDGE_STYLE.land, kitL, r);
            combine(landF, field, sizePiece(field, d.cells, dryS));
        }
        const planned = rivers.length ? { ...riverRecord, shapes: rivers } : null;
        return { r, notes, land, target, waterS, thW, wetF, riverS, middles, isle, laid, landF, wetAt, wetCount, rivers: planned };
    }

    // -----------------------------------------------------------------------------------------
    // Finishing a mat

    /** The sample map from the water and land samples. */
    function samplesOf(ground, land, waterS, landS) {
        const out = new Uint8Array(NS);
        const g = ID[ground];
        const l = ID[land];
        for (let p = 0; p < NS; p++) out[p] = waterS[p] ? W : landS[p] ? l : g;
        return out;
    }

    const DISK_R = RECIPE.thin * CELL / 2 / STEP;
    const DISK = [];
    for (let dj = -DISK_R; dj <= DISK_R; dj++) for (let di = -DISK_R; di <= DISK_R; di++) if (di * di + dj * dj <= DISK_R * DISK_R) DISK.push([di, dj]);

    /**
     * Each sample's squared distance (in samples) to the nearest sample `isSource` picks, exactly: Felzenszwalb and
     * Huttenlocher's transform, a column pass then a row pass, + − × ÷ only.
     */
    function squaredDistance(isSource) {
        return squaredDistanceOn(NX, NY, isSource);
    }

    /**
     * Nothing narrower than `RECIPE.thin` cells, outside the rivers: for each terrain, the samples no disk two cells
     * across lying wholly in that terrain covers take the terrain most common round them, a river's own samples
     * (`riverS`: its water, its islands and its delta's banks) neither thinned nor counted. Off the mat counts as
     * the same terrain, so a region the mat's edge cuts is not thinned by it.
     */
    function keepThick(map, riverS) {
        let changed = 0;
        const R2 = DISK_R * DISK_R;
        for (const t of [W, S, G]) {
            const core = new Uint8Array(NS);
            const thin = [];
            const toOther = squaredDistance((p) => map[p] !== t);
            for (let p = 0; p < NS; p++) if (map[p] === t && toOther[p] > R2) core[p] = 1;
            const toCore = squaredDistance((p) => core[p] === 1);
            for (let p = 0; p < NS; p++) if (map[p] === t && !core[p] && !riverS[p] && toCore[p] > R2) thin.push(p);
            const to = thin.map((p) => {
                const i = p % NX;
                const j = (p - i) / NX;
                const n = [0, 0, 0];
                for (const [di, dj] of DISK) {
                    const ii = i + di;
                    const jj = j + dj;
                    if (ii < 0 || jj < 0 || ii >= NX || jj >= NY) continue;
                    const q = jj * NX + ii;
                    if (map[q] !== t && !riverS[q]) n[map[q]]++;
                }
                let best = -1;
                for (let k = 0; k < 3; k++) if (k !== t && (best < 0 || n[k] > n[best])) best = k;
                return n[best] > 0 ? best : t;
            });
            thin.forEach((p, k) => {
                if (to[k] !== t) {
                    map[p] = to[k];
                    changed++;
                }
            });
        }
        return changed;
    }

    /** Specks under `least` samples take the terrain most of their rim is. */
    function cleanSpecks(map, least) {
        const seen = new Int32Array(NS).fill(-1);
        const stack = [];
        const members = [];
        let changed = 0;
        for (let start = 0; start < NS; start++) {
            if (seen[start] >= 0) continue;
            const t = map[start];
            members.length = 0;
            stack.push(start);
            seen[start] = start;
            const rim = [0, 0, 0];
            while (stack.length) {
                const p = stack.pop();
                members.push(p);
                const i = p % NX;
                const j = (p - i) / NX;
                for (const q of [i > 0 ? p - 1 : -1, i < NX - 1 ? p + 1 : -1, j > 0 ? p - NX : -1, j < NY - 1 ? p + NX : -1]) {
                    if (q < 0) continue;
                    if (map[q] === t) {
                        if (seen[q] < 0) {
                            seen[q] = start;
                            stack.push(q);
                        }
                    } else rim[map[q]]++;
                }
            }
            if (members.length < least) {
                let best = -1;
                for (let k = 0; k < 3; k++) if (k !== t && (best < 0 || rim[k] > rim[best])) best = k;
                if (rim[best] > 0) {
                    for (const p of members) map[p] = best;
                    changed += members.length;
                }
            }
        }
        return changed;
    }

    /** A dry cell's terrain: the dry terrain with more of its samples, a tie going to the middle ground. */
    const landWins = (landN, wetN) => 2 * landN > SAMPLES * SAMPLES - wetN;

    /** Cells from samples: water at half (a quarter on a river's middle line), else the dry terrain with more. */
    function cellsFromSamples(map, ground, land, middles) {
        const counts = new Uint8Array(NC * 3);
        for (let p = 0; p < NS; p++) counts[cellOfSample[p] * 3 + map[p]]++;
        const out = new Uint8Array(NC);
        const l = ID[land];
        const g = ID[ground];
        for (let c = 0; c < NC; c++) {
            const w = counts[c * 3 + W];
            if (w >= HALF || (middles[c] && w >= SAMPLES * SAMPLES / 4)) out[c] = W;
            else if (landWins(counts[c * 3 + l], w)) out[c] = l;
            else out[c] = g;
        }
        return out;
    }

    /** Each terrain's biggest region (cells side by side) and how many Tokens 128 apart its cells can take. */
    function regionsOf(cells) {
        const out = {};
        const seen = new Uint8Array(NC);
        const best = [[], [], []];
        for (let start = 0; start < NC; start++) {
            if (seen[start]) continue;
            const t = cells[start];
            const members = [];
            const stack = [start];
            seen[start] = 1;
            while (stack.length) {
                const c = stack.pop();
                members.push(c);
                const i = c % COLS;
                const j = (c - i) / COLS;
                for (const q of [i > 0 ? c - 1 : -1, i < COLS - 1 ? c + 1 : -1, j > 0 ? c - COLS : -1, j < ROWS - 1 ? c + COLS : -1]) {
                    if (q >= 0 && !seen[q] && cells[q] === t) {
                        seen[q] = 1;
                        stack.push(q);
                    }
                }
            }
            if (members.length > best[t].length) best[t] = members;
        }
        const gap = TOKEN_GAP / CELL;
        for (let t = 0; t < 3; t++) {
            const spots = [];
            for (const c of [...best[t]].sort((a, b) => a - b)) {
                const i = c % COLS;
                const j = (c - i) / COLS;
                if (spots.every(([si, sj]) => (si - i) * (si - i) + (sj - j) * (sj - j) >= gap * gap)) spots.push([i, j]);
            }
            out[NAME[t]] = { largest: best[t].length, tokens: spots.length };
        }
        return out;
    }

    /**
     * Each cell's stretch of dry land (Grass and Stone side by side, any mix) and whether it is roomy: it takes the
     * Hall and {@link RECIPE}'s `hall.room` Tokens 128 apart, counted as a terrain's region is ({@link regionsOf}).
     * Water cells are never roomy.
     */
    function roomyDry(cells) {
        const roomy = new Uint8Array(NC);
        const seen = new Uint8Array(NC);
        const gap = TOKEN_GAP / CELL;
        const need = RECIPE.hall.room + 1;
        for (let start = 0; start < NC; start++) {
            if (seen[start] || cells[start] === W) continue;
            const members = [];
            const stack = [start];
            seen[start] = 1;
            while (stack.length) {
                const c = stack.pop();
                members.push(c);
                const i = c % COLS;
                const j = (c - i) / COLS;
                for (const q of [i > 0 ? c - 1 : -1, i < COLS - 1 ? c + 1 : -1, j > 0 ? c - COLS : -1, j < ROWS - 1 ? c + COLS : -1]) {
                    if (q >= 0 && !seen[q] && cells[q] !== W) {
                        seen[q] = 1;
                        stack.push(q);
                    }
                }
            }
            if (members.length < REGION_CELLS) continue;
            const spots = [];
            for (const c of members.sort((a, b) => a - b)) {
                const i = c % COLS;
                const j = (c - i) / COLS;
                if (spots.every(([si, sj]) => (si - i) * (si - i) + (sj - j) * (sj - j) >= gap * gap)) spots.push([i, j]);
                if (spots.length >= need) break;
            }
            if (spots.length < need) continue;
            for (const c of members) roomy[c] = 1;
        }
        return roomy;
    }

    /**
     * Where the Guild Hall stands: on a dry cell whose eight neighbours are dry too (Grass or Stone, any mix; nothing
     * is cleared), on a stretch of dry land roomy enough to build round ({@link roomyDry}), the one nearest a seeded
     * point that leans to the middle: off it by up to `hall.wander` of the half mat each way, the mean of two draws,
     * so most Halls stand near the middle and a few further out. Null when no roomy cell has dry neighbours (the mat
     * is then redrawn). `r` is the attempt's own generator, drawn from last.
     */
    function placeHall(cells, r) {
        const wander = RECIPE.hall.wander;
        const tx = (r.next() + r.next() - 1) * wander;
        const ty = (r.next() + r.next() - 1) * wander;
        const spot = nearestDry(cells, tx, ty, roomyDry(cells));
        return spot ? { ...spot, aim: [tx, ty] } : null;
    }

    /** The dry cell with dry neighbours nearest the point `(tx, ty)` (in half mats off the middle), among `allowed`. */
    function nearestDry(cells, tx, ty, allowed) {
        const ok = (i, j) => i >= 0 && j >= 0 && i < COLS && j < ROWS && cells[j * COLS + i] !== W;
        let best = null;
        let bestScore = Infinity;
        for (let j = 1; j < ROWS - 2; j++) {
            for (let i = 1; i < COLS - 1; i++) {
                if (allowed && !allowed[j * COLS + i]) continue;
                let dry = true;
                for (let dj = -1; dj <= 1 && dry; dj++) for (let di = -1; di <= 1 && dry; di++) dry = ok(i + di, j + dj);
                if (!dry) continue;
                const x = (i + 0.5) * CELL;
                const y = (j + 0.5) * CELL;
                const ex = (x - MAT.w / 2) / (MAT.w / 2) - tx;
                const ey = (y - MAT.h / 2) / (MAT.h / 2) - ty;
                const score = ex * ex + ey * ey;
                if (score < bestScore) {
                    bestScore = score;
                    best = { x: Math.round(x), y: Math.round(y), on: NAME[cells[j * COLS + i]] };
                }
            }
        }
        return best;
    }

    /**
     * The Hall on a mat whose every attempt missed a roomy spot: the dry cell with dry neighbours nearest the middle,
     * else the dry cell nearest it, else the middle. Never water while the mat has a dry cell.
     */
    function hallFallback(cells) {
        const near = nearestDry(cells, 0, 0, null);
        if (near) return near;
        let best = null;
        let bestScore = Infinity;
        for (let c = 0; c < NC; c++) {
            if (cells[c] === W) continue;
            const i = c % COLS;
            const j = (c - i) / COLS;
            const ex = ((i + 0.5) * CELL - MAT.w / 2) / (MAT.w / 2);
            const ey = ((j + 0.5) * CELL - MAT.h / 2) / (MAT.h / 2);
            if (ex * ex + ey * ey < bestScore) {
                bestScore = ex * ex + ey * ey;
                best = { x: Math.round((i + 0.5) * CELL), y: Math.round((j + 0.5) * CELL), on: NAME[cells[c]] };
            }
        }
        return best || { x: Math.round(MAT.w / 2), y: Math.round(MAT.h / 2), on: NAME[W] };
    }

    function countCells(cells) {
        const n = [0, 0, 0];
        for (const v of cells) n[v]++;
        return { grass: n[G], stone: n[S], water: n[W] };
    }

    /** Rulings 2 and 6 on a finished mat. */
    function judge(ranges, counts, regions, hall) {
        const fails = [];
        const pct = (t) => 100 * counts[t] / NC;
        for (const t of NAME) {
            if (pct(t) < FLOOR * 100 - 1e-9) fails.push(`${t} under 10 %`);
            const [lo, hi] = ranges[t];
            if (pct(t) < lo - 0.5 || pct(t) > hi + 0.5) fails.push(`${t} outside ${lo}-${hi}`);
            if (regions[t].largest < REGION_CELLS || regions[t].tokens < REGION_TOKENS) fails.push(`${t} has no 6-Token region`);
        }
        if (pct('water') > WATER_CAP * 100 + 1e-9) fails.push('water over 50 %');
        if (!hall) fails.push('no dry spot for the Hall');
        return fails;
    }

    /**
     * A mat: shares and the feature from the place's seed; the layout from the seed and an attempt number, so a retry
     * redraws the shapes but keeps the place's shares. Each attempt is fitted, thinned to two cells, cleaned, then
     * fixed up (refitted to the cells it missed) up to `RECIPE.fixups` times before it is given up for the next.
     */
    function make(recipe, ranges, seed) {
        const { targets, feature } = rollGround(recipe, ranges, seed);
        let fixups = 0;
        let last = null;
        for (let attempt = 0; attempt <= RECIPE.retries; attempt++) {
            const L = layoutOnce(recipe, targets, feature, hash32(seed >>> 0, attempt, 0x6a09e667));
            // A river's islands and its delta's banks are its own, as its water is: never thinned to two cells.
            const own = L.laid ? Uint8Array.from(L.riverS, (v, p) => (v || L.isle[p] ? 1 : 0)) : L.riverS;
            let want = L.target[L.land];
            let wantW = L.target.water;
            let result = null;
            for (let round = 0; round <= RECIPE.fixups; round++) {
                const thW = round === 0 ? L.thW : bisect(L.wetCount, wantW, -400, 400);
                const waterS = round === 0 ? L.waterS : L.wetAt(thW);
                // A dry cell turns land once more of its samples are land than middle ground: each cell's turning θ once.
                const wc = cellsOf(waterS, L.middles, L.riverS);
                const wetN = new Uint8Array(NC);
                for (let p = 0; p < NS; p++) if (waterS[p]) wetN[cellOfSample[p]]++;
                const dryS = Uint8Array.from(waterS, v => (v ? 0 : 1));
                const turns = turnAt(L.landF, dryS, (c) => (wc[c] ? NS : Math.floor((SAMPLES * SAMPLES - wetN[c]) / 2) + 1));
                const thL = bisect((th) => countAbove(turns, th), want, -500, 500);
                const landS = new Uint8Array(NS);
                for (let p = 0; p < NS; p++) landS[p] = !waterS[p] && L.landF[p] > thL ? 1 : 0;
                const map = samplesOf(recipe.ground, L.land, waterS, landS);
                keepThick(map, own);
                cleanSpecks(map, RECIPE.speck * SAMPLES * SAMPLES);
                const cells = cellsFromSamples(map, recipe.ground, L.land, L.middles);
                const counts = countCells(cells);
                const regions = regionsOf(cells);
                const hall = placeHall(cells, L.r);
                const fails = judge(ranges, counts, regions, hall);
                result = { map, cells, counts, regions, hall, fails, thW };
                if (!fails.length) break;
                if (round === RECIPE.fixups) break;
                // Refitting moves only the shares: a region split in two or a Hall with nowhere to stand needs new shapes.
                if (fails.every(f => f.includes('6-Token') || f.includes('Hall'))) break;
                fixups++;
                want += L.target[L.land] - counts[L.land];
                wantW += L.target.water - counts.water;
            }
            last = { ...result, attempt, notes: L.notes, riverS: L.riverS, middles: L.middles, isle: L.isle, laid: L.laid, rivers: L.rivers };
            if (!result.fails.length) break;
        }
        // The bars in the rivers' bends, on the land as it was finished.
        const bars = last.laid ? barsOf(LATTICE, MAT, last.laid, (p) => last.map[p] !== W, RIVER_WATER) : null;
        return {
            mat: { w: MAT.w, h: MAT.h }, cols: COLS, rows: ROWS, nx: NX, ny: NY, step: STEP,
            targets, feature, ground: recipe.ground,
            cells: last.cells, samples: last.map, riverS: last.riverS, middles: last.middles, isle: last.isle, bars, rivers: last.rivers,
            counts: last.counts, regions: last.regions, hall: last.hall || hallFallback(last.cells),
            attempt: last.attempt, fixups, fails: last.fails, ok: last.fails.length === 0, notes: last.notes
        };
    }

    return { make, NX, NY, COLS, ROWS };
}

/**
 * Each sample's squared distance (in samples) to the nearest sample `isSource` picks on an `nx` × `ny` lattice,
 * exactly: Felzenszwalb and Huttenlocher's transform, + − × ÷ only. Off the lattice is never a source.
 */
export function squaredDistanceOn(nx, ny, isSource) {
    const ns = nx * ny;
    const FAR2 = 1e20;
    const d = new Float64Array(ns);
    for (let p = 0; p < ns; p++) d[p] = isSource(p) ? 0 : FAR2;
    const n = Math.max(nx, ny);
    const f = new Float64Array(n);
    const out = new Float64Array(n);
    const v = new Int32Array(n);
    const z = new Float64Array(n + 1);
    const pass = (len) => {
        let k = 0;
        v[0] = 0;
        z[0] = -Infinity;
        z[1] = Infinity;
        for (let q = 1; q < len; q++) {
            let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
            while (s <= z[k]) {
                k--;
                s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
            }
            k++;
            v[k] = q;
            z[k] = s;
            z[k + 1] = Infinity;
        }
        k = 0;
        for (let q = 0; q < len; q++) {
            while (z[k + 1] < q) k++;
            out[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
        }
    };
    for (let i = 0; i < nx; i++) {
        for (let j = 0; j < ny; j++) f[j] = d[j * nx + i];
        pass(ny);
        for (let j = 0; j < ny; j++) d[j * nx + i] = out[j];
    }
    for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) f[i] = d[j * nx + i];
        pass(nx);
        for (let i = 0; i < nx; i++) d[j * nx + i] = out[i];
    }
    return d;
}

/** The last few mats made, so a settle that tries several layouts lays the ground once. */
const MEMO_SIZE = 4;
const memo = [];

/**
 * A place's ground (see the module comment): its cells (32 units), its samples (8 units, a river's water among
 * them), its rivers' own samples and middle cells (`riverS`, `middles`), the samples their islands and banks keep
 * land (`isle`), where bars lie in their bends (`bars`, drawing only, or null), the record their courses were planned
 * from (`rivers`, read by nothing that draws), its rolled targets and feature, where the Hall stands, and how it went (`attempt`, `fixups`,
 * `fails`, `ok`). The same `recipe`, `ranges`, `seed` and `mat` give the same mat, bit for bit. The result is
 * shared with later calls: treat it as read-only.
 *
 * @param {object} recipe  a biome's recipe (`groundRecipe.BIOME_RECIPES`)
 * @param {{grass: number[], stone: number[], water: number[]}} ranges  percent of the mat ({@link rangesOf})
 * @param {number} seed
 * @param {{w: number, h: number}} mat
 */
export function makeGround(recipe, ranges, seed, mat) {
    const key = JSON.stringify([recipe, ranges, seed >>> 0, mat.w, mat.h]);
    const hit = memo.find(m => m.key === key);
    if (hit) return hit.ground;
    const ground = makerFor(mat).make(recipe, ranges, seed >>> 0);
    memo.unshift({ key, ground });
    if (memo.length > MEMO_SIZE) memo.pop();
    return ground;
}
