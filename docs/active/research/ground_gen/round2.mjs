// Ground round 2 (brief 980 G2, ticket T-807): the recipe the owner picked from round 1, on all fifteen biomes of
// the concept doc's section 4. A mat's three-terrain map (Grass, Stone, Water) from a biome's ranges and a seed:
// shares rolled in the ranges; each terrain in one or two big regions from the mat's sides, a few patches, and on
// most mats one feature (a stone heart or, where Stone fills the middle, a grass heart; a ridge band; a river; a
// free-standing lake); edges in style B, ragged coves; water in each biome's named form (rivers are the game's own,
// brief 370); nothing narrower than two cells outside a river; the Guild Hall on dry ground, roaming about the middle.
//
//     node docs/active/research/ground_gen/round2.mjs <out.json>            the round's mats and the B comparison
//     node docs/active/research/ground_gen/round2.mjs --stats N             N seeds a biome: retries, shares, timing
//     node docs/active/research/ground_gen/round2.mjs --compare-fast N      fast and slow fitting: same mats? how long?
//     node docs/active/research/ground_gen/round2.mjs --crinkle N           round 1's B against round 2's, N seeds a biome
//
// round2_page.py draws what it writes; round2_check.py checks it. Every number it reads is in round2_dials.mjs.
// R2_DEBUG=1 prints each fit.
//
// Determinism, as the game's layout (Layout.js): every random number from the game's seeded generator, noise from
// the game's integer-hash value noise, and only + - x / and sqrt (also min, max, abs, floor). No trigonometry, no
// Math.hypot, no **, no Math.pow, no Math.random. Shares are fitted by bisection, not sorting.
import { writeFileSync } from 'node:fs';
import { noiseLayer, noiseAt, hash32, planWater, readWater, rasterise } from '../../../../src/systems/atlas/WaterShapes.js';
import { mulberry32 } from '../../../../src/systems/atlas/seededRandom.js';
import {
    MAT, CELL, SAMPLES, FLOOR, WATER_CAP, TOKEN_GAP, REGION_TOKENS, REGION_CELLS, BIOMES, RECIPE, STYLE, ROUND1_B,
    RIDGE_MIN_SHARE, SHOWN, SEED_SEARCH
} from './round2_dials.mjs';

const STEP = CELL / SAMPLES;
const COLS = Math.ceil(MAT.w / CELL);
const ROWS = Math.ceil(MAT.h / CELL);
const NX = COLS * SAMPLES;
const NY = ROWS * SAMPLES;
const NS = NX * NY;
const NC = COLS * ROWS;
const HALF = SAMPLES * SAMPLES / 2;
const LATTICE = Object.freeze({ x0: STEP / 2, y0: STEP / 2, step: STEP, nx: NX, ny: NY });
const G = 0;
const S = 1;
const W = 2;
const NAME = ['grass', 'stone', 'water'];
const ID = { grass: G, stone: S, water: W };
/** A region's field where it cannot reach. */
const OUTSIDE = -1e9;
/** The Hall's clearing, gone (R11): the game's water makers are handed one far off the mat, so nothing bends round it. */
const NO_CLEAR = Object.freeze({ x: -100000, y: -100000, r: 0 });
const BOX = Object.freeze({ x0: -900, y0: -900, x1: MAT.w + 900, y1: MAT.h + 900 });
const xAt = (i) => LATTICE.x0 + i * STEP;
const yAt = (j) => LATTICE.y0 + j * STEP;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const dist = (ax, ay, bx, by) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));
const cellArea = CELL * CELL;
const BIG = Math.ceil(RECIPE.big.least * REGION_CELLS);
/** Milliseconds spent fitting (sizing regions, fitting shares, the two-cell rule) and drawing fields, for --compare-fast. */
const clock = { fit: 0, field: 0 };
const timed = (key, fn) => {
    const t = performance.now();
    const out = fn();
    clock[key] += performance.now() - t;
    return out;
};

// ---------------------------------------------------------------------------------------------
// Random draws

function rng(seed) {
    const next = mulberry32(seed >>> 0);
    return {
        next,
        between: (lo, hi) => lo + (hi - lo) * next(),
        int: (lo, hi) => lo + Math.min(hi - lo, Math.floor(next() * (hi - lo + 1))),
        pick: (list) => list[Math.min(list.length - 1, Math.floor(next() * list.length))],
        /** A unit direction by rejection, as WaterShapes.directionSample: no trigonometry. */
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
// Step 1: shares and the feature, from the place's own seed.

/** The standing-out terrains first, each in its range leaving the rest room; the last takes what is left. */
function rollShares(biome, r) {
    const range = (t) => [biome[t][0] + 0.25, biome[t][1] - 0.25];
    const out = {};
    let left = 100;
    biome.order.forEach((t, k) => {
        const rest = biome.order.slice(k + 1);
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

/**
 * The one feature (or none), from the biome's menu, each kept to the mats it can stand on: a stone heart or ridge
 * only where grass fills the middle (and a ridge only with 14 % Stone), a grass heart only where Stone does.
 */
function pickFeature(biome, shares, r) {
    const menu = { ...biome.features };
    const stoneMiddle = biome.ground === 'stone';
    if (stoneMiddle || shares.stone / 100 < RIDGE_MIN_SHARE) delete menu.ridge;
    if (stoneMiddle) delete menu.stone_heart;
    else delete menu.grass_heart;
    return r.weighted(menu);
}

/** A place's shares and feature: what stays the same whatever shapes it draws. */
export function placeOf(biomeId, seed) {
    const biome = BIOMES[biomeId];
    const place = rng(hash32(seed, 0x5eed, 0x68e31da4));
    const targets = rollShares(biome, place);
    return { targets, feature: pickFeature(biome, targets, place) };
}

// ---------------------------------------------------------------------------------------------
// Shapes. Each gives, at a point, about how far inside it the point is (mat units, below 0 outside), and the box
// beyond which it is below `-pad`, so its field need only be worked out inside that box.

/** A region in from the mat's side: half an ellipse, its middle on (or past) the side, `a` along it, `b` in. */
function lobe(cx, cy, a, b, ux, uy, holes = []) {
    const reff = Math.sqrt(a * b);
    return {
        kind: 'lobe', reff,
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
        kind: 'blob', reff: lobes[0][2],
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
const smooth = (t) => t * t * (3 - 2 * t);

/** The coast's sea along a whole side: a depth knot every `step` units eased into the next (the game's sea). */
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
        kind: 'sea', reff: mean,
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
        kind: 'band', reff,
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

/** Chaikin's corner cutting, as WaterShapes.smoothPath. */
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

// ---------------------------------------------------------------------------------------------
// Edges: each region's outline wanders by the style's noise, scaled to the region's size, read at the region's own
// offset so no two regions wander alike.

/**
 * A region's field over the samples: its shape, pushed about and roughened by the style's noise. Fast: only over
 * the region's box, the noise from lattices worked out once a region (the same numbers `noiseAt` gives, read
 * faster); slow: every sample, every noise corner hashed, as round 1. The two give the same field.
 */
function pieceField(piece, style, set, salt, r, slow) {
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
    let i0 = 0; let i1 = NX - 1; let j0 = 0; let j1 = NY - 1;
    let wx; let wy; let layers;
    if (slow) {
        wx = (x, y) => noiseAt(x, y, warpCell, ch(1));
        wy = (x, y) => noiseAt(x, y, warpCell, ch(2));
        layers = oct.map(([c, a, s]) => [(x, y) => noiseAt(x, y, c, s), a]);
    } else {
        // Every sample outside the box is below -far even after the warp moves it (a lobe's field may change up to
        // 1.5 units a unit, the warp moves a point up to warpAmp across): left OUTSIDE without being read.
        const [x0, y0, x1, y1] = piece.box(far + 1.5 * warpAmp + STEP);
        i0 = Math.max(0, Math.ceil((x0 - LATTICE.x0) / STEP));
        i1 = Math.min(NX - 1, Math.floor((x1 - LATTICE.x0) / STEP));
        j0 = Math.max(0, Math.ceil((y0 - LATTICE.y0) / STEP));
        j1 = Math.min(NY - 1, Math.floor((y1 - LATTICE.y0) / STEP));
        const at = { x0: xAt(i0) + ox, y0: yAt(j0) + oy, x1: xAt(i1) + ox, y1: yAt(j1) + oy };
        const moved = { x0: at.x0 - warpAmp, y0: at.y0 - warpAmp, x1: at.x1 + warpAmp, y1: at.y1 + warpAmp };
        wx = noiseLayer(ch(1), warpCell, at);
        wy = noiseLayer(ch(2), warpCell, at);
        layers = oct.map(([c, a, s]) => [noiseLayer(s, c, moved), a]);
    }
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

// ---------------------------------------------------------------------------------------------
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

/** How many of `sorted` (falling) are above `t`: a binary search, the same count as a loop over them. */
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

/**
 * Each region sized on its own to its planned samples (its size dial, in mat units), never on unavailable samples.
 * Fast: the available values sorted once, each step of the bisection a binary search; slow: a loop each step.
 */
function sizePiece(field, targetCells, availS, slow) {
    const want = targetCells * SAMPLES * SAMPLES;
    const { f, i0, i1, j0, j1 } = field;
    if (slow) {
        return bisect((t) => {
            let n = 0;
            for (let p = 0; p < NS; p++) if (f[p] > t && availS[p]) n++;
            return n;
        }, want);
    }
    const vals = [];
    for (let j = j0; j <= j1; j++) for (let i = i0, p = j * NX + i0; i <= i1; i++, p++) if (availS[p] && f[p] > OUTSIDE) vals.push(f[p]);
    const sorted = Float32Array.from(vals).sort().reverse();
    return bisect((t) => countAbove(sorted, t), want);
}

/**
 * The θ at which each cell turns: in `field > θ` it holds at least `need(c)` samples of its own (`own[p]`, the
 * rest not counted) once θ falls below the `need`-th largest. +Infinity for a cell that holds at any θ (need at
 * most 0), -Infinity for one that never can. A cell holds at θ exactly when its value is above θ.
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

const cellOfSample = new Int32Array(NS);
for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) cellOfSample[j * NX + i] = Math.floor(j / SAMPLES) * COLS + Math.floor(i / SAMPLES);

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

/** The cells a river's middle line runs through (WaterShapes.riverCells). */
function riverMiddles(water) {
    const out = new Uint8Array(NC);
    for (const shape of water?.shapes || []) {
        if (shape.k !== 'river') continue;
        const pts = shape.points;
        for (let k = 0; k + 1 < pts.length; k++) {
            const [ax, ay] = pts[k];
            const [bx, by] = pts[k + 1];
            const steps = Math.max(1, Math.ceil(dist(ax, ay, bx, by) / (CELL / 4)));
            for (let q = 0; q <= steps; q++) {
                const c = Math.floor((ax + (bx - ax) * q / steps) / CELL);
                const rr = Math.floor((ay + (by - ay) * q / steps) / CELL);
                if (c >= 0 && rr >= 0 && c < COLS && rr < ROWS) out[rr * COLS + c] = 1;
            }
        }
    }
    return out;
}

// ---------------------------------------------------------------------------------------------
// Placing regions

/** A draw raised to RECIPE.spread (a whole power, and a half by a square root): many small, a few big. */
function uneven(r) {
    const u = r.between(0.3, 1);
    let v = 1;
    for (let k = 1; k <= Math.floor(RECIPE.spread); k++) v *= u;
    if (RECIPE.spread % 1) v *= Math.sqrt(u);
    return v;
}

/**
 * `total` cells split into up to `count` uneven parts, biggest first, none under the least patch, the biggest
 * at least `bigFloor` (taken from the others, the smallest merged in when they cannot give enough).
 */
function splitSizes(r, total, count, bigFloor = 0) {
    const least = RECIPE.patches.least;
    if (total < least) return [];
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
    return Number(r.weighted(weights));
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

/** The game's own water of a kind (brief 370's rivers), its rivers widened by `widen`: the stored record. */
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

// ---------------------------------------------------------------------------------------------
// One attempt's shapes

/**
 * One attempt's shapes and fields: the water fitted to its share (`waterS`, and `wetAt` to refit it), the dry
 * terrain's field (`landF`) for the caller to fit on what the water leaves, the rivers' samples and middle cells,
 * and the layout's generator, which the Hall draws from last.
 */
function layoutOnce(biome, targets, feature, style, layoutSeed, slow) {
    const r = rng(layoutSeed);
    const notes = [];
    const salt = Math.floor(r.next() * 0x7fffffff);
    const target = { grass: Math.round(targets.grass / 100 * NC), stone: Math.round(targets.stone / 100 * NC), water: Math.round(targets.water / 100 * NC) };
    const land = biome.ground === 'stone' ? 'grass' : 'stone';
    const allS = new Uint8Array(NS).fill(1);
    const taken = [];
    const form = biome.water_form;
    const holes = RECIPE.holes;

    // --- Water: the rivers (the game's), then the biome's named form sized to what they leave.
    let seaSide = form === 'sea' ? r.int(0, 3) : null;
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
        const p = river.p;
        const a = inward(seaSide, p[0], p[1]);
        const b = inward(seaSide, p[p.length - 2], p[p.length - 1]);
        return Math.min(a, b) < 10 && Math.max(a, b) > 0.6 * (seaSide % 2 === 0 ? MAT.h : MAT.w);
    };
    let springAt = null;
    if (form === 'river_tarn' || form === 'river_lake' || form === 'streams' || feature === 'river') {
        const kind = biome.river.kinds ? r.pick(biome.river.kinds) : biome.river.kind;
        const rec = addRiver(form === 'streams' ? 'river' : kind, biome.river.widen, seaSide === null ? undefined : towardSea);
        rivers.push(...rec.shapes);
        notes.push(kind === 'split' ? 'split river' : 'river');
    }
    if (form === 'spring') {
        // The game's spring: a pool and a stream from it to the mat's edge; the pool is sized up below.
        const rec = addRiver('spring', biome.river.widen);
        const pool = rec.shapes.find(s => s.k === 'lake');
        springAt = pool ? [pool.lobes[0][0], pool.lobes[0][1]] : null;
        rivers.push(...rec.shapes.filter(s => s.k === 'river'));
    }
    const riverCellsOf = (shapes) => {
        if (!shapes.length) return { cells: 0, s: new Uint8Array(NS), middles: new Uint8Array(NC), read: null };
        const read = readWater({ ...riverRecord, shapes });
        const f = rasterise(read, LATTICE).f;
        const s = new Uint8Array(NS);
        for (let p = 0; p < NS; p++) s[p] = f[p] > 0 ? 1 : 0;
        const middles = riverMiddles(read);
        return { cells: countOf(cellsOf(s, middles, s)), s, middles, read };
    };
    let riv = riverCellsOf(rivers);
    if (form === 'streams') {
        // Streams: tributaries of the game's river joining it, narrower, while they leave room in the share.
        const keep = feature === 'free_lake' ? 0.6 : 0.88;
        let joined = 0;
        for (let k = 0; k < 10 && joined < biome.streams.most; k++) {
            const rec = gameWater('river', biome.river.widen * biome.streams.tributary, r);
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
    const riverS = riv.s;
    const middles = riv.middles;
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
    if (form === 'sea') {
        const lagoon = feature === 'free_lake' ? Math.round(wetLeft * r.between(0.18, 0.28)) : 0;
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
    } else if (form === 'mere' || form === 'big_lakes') {
        // The Bog's mere (one or two big bodies in from the sides, pools about its shore) and Lake country's big
        // lakes (two or three, in from the sides or standing free, islands, a pond or two).
        const mere = form === 'mere';
        const small = Math.round(wetLeft * (mere ? r.between(...RECIPE.mere.poolShare) : r.between(0.04, 0.1)));
        const freeCells = mere && feature === 'free_lake' ? Math.round((wetLeft - small) * r.between(0.3, 0.42)) : 0;
        const big = wetLeft - small - freeCells;
        const n = mere ? (freeCells === 0 && r.next() < 0.55 ? 2 : 1) : r.int(biome.lakes.count[0], biome.lakes.count[1]);
        const parts = n === 1 ? [big] : splitSizes(r, big, n, BIG);
        parts.forEach((c, k) => {
            if (!mere && k > 0 && r.next() < biome.lakes.free) {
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
    } else if (form === 'river_tarn' || form === 'river_lake') {
        const smallCells = Math.round(wetLeft * r.between(0.06, 0.14));
        const lakeCells = wetLeft - smallCells;
        let place = feature === 'free_lake' ? 'free' : r.next() < RECIPE.lake.onRiver ? 'river' : 'edge';
        if (form === 'river_tarn' && place === 'river' && r.next() < 0.4) place = 'edge';
        if (lakeCells >= RECIPE.patches.least) {
            wet.push({ piece: lakePiece(lakeCells, place, form === 'river_tarn' ? 2 : 3, form === 'river_tarn' ? 0.2 : 0.4), cells: lakeCells, role: 'lake' });
            notes.push(`${form === 'river_tarn' ? 'tarn' : 'lake'} ${place === 'river' ? 'on the river' : place === 'edge' ? 'at an edge' : 'standing free'}`);
        }
        pools(splitSizes(r, smallCells, r.int(1, 2)), 'pond');
    } else if (form === 'streams') {
        // What the streams leave: a free lake when that is the feature, else a few small ponds.
        if (feature === 'free_lake' && wetLeft >= BIG) {
            const c = Math.round(wetLeft * r.between(0.75, 0.9));
            wet.push({ piece: lakePiece(c, 'free', 3, 0.3), cells: c, role: 'lake' });
            wetLeft -= c;
        }
        pools(splitSizes(r, wetLeft, r.int(2, 4)), 'pond');
    } else if (form === 'ponds') {
        const bigCells = Math.max(BIG, Math.round(wetLeft * r.between(...biome.ponds.bigShare)));
        const place = feature === 'free_lake' ? 'free' : r.next() < RECIPE.lake.atEdge ? 'edge' : 'any';
        wet.push({ piece: lakePiece(bigCells, place, 3, 0.3), cells: bigCells, role: 'lake' });
        pools(splitSizes(r, wetLeft - bigCells, r.int(biome.ponds.small[0], biome.ponds.small[1])), 'pond');
        notes.push(`big pond ${place === 'edge' ? 'at an edge' : place === 'free' ? 'near the middle' : 'inland'}, ponds`);
    } else if (form === 'spring') {
        // A spring sized up: its pool takes what the stream leaves.
        if (springAt && wetLeft >= RECIPE.patches.least) {
            wet.push({ piece: blobAt(r, wetLeft, springAt[0], springAt[1], 1), cells: wetLeft, role: 'spring' });
        }
        notes.push('a spring and its stream');
    } else if (form === 'springs') {
        // Hot springs and geyser pools: one big spring and many smaller about one to three centres.
        const sp = biome.springs;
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
    } else if (form === 'long_lakes') {
        // Dark lakes between ice sheets: two or three long lakes, one held to the middle when that is the feature.
        const parts = splitSizes(r, Math.round(wetLeft * r.between(0.88, 1)), r.int(biome.lakes.count[0], biome.lakes.count[1]), BIG);
        parts.forEach((c, k) => {
            const rad = radOf(c) * 1.5;
            const at = spotFor(r, rad, (x, y) => clearOfWater(x, y, rad), { inset: 0.6, near: k === 0 && feature === 'free_lake' ? 0.3 : null });
            wet.push({ piece: chainAt(r, c, at[0], at[1], r.int(biome.lakes.links[0], biome.lakes.links[1])), cells: c, role: 'lake' });
        });
        const used = parts.reduce((a, b) => a + b, 0);
        pools(splitSizes(r, wetLeft - used, 2), 'pond');
        notes.push(`${parts.length} long lakes`);
    } else if (form === 'pools') {
        // Grey pools: a few, uneven, the biggest one a six-Token region.
        pools(splitSizes(r, wetLeft, r.int(biome.pools.count[0], biome.pools.count[1]), BIG), 'pool');
        notes.push('grey pools');
    } else if (form === 'crater' || form === 'oasis') {
        // A crater lake near the middle; an oasis, a pool not far from it. Maybe a pool or two beside.
        const dial = biome[form];
        const c = Math.max(Math.min(wetLeft, BIG), Math.round(wetLeft * r.between(...dial.share)));
        const rad = radOf(c);
        const at = spotFor(r, rad, () => true, { near: dial.near, inset: 1 });
        wet.push({ piece: blobAt(r, c, at[0], at[1], form === 'crater' ? 1 : 2), cells: c, role: form });
        pools(splitSizes(r, wetLeft - c, 2), 'pool');
        notes.push(form === 'crater' ? 'a crater lake' : 'an oasis');
    }

    // Fit the water: each shape to its own size, then all together to the share.
    const kitW = hash32(salt, 1, 0x1b873593);
    const kitL = hash32(salt, 2, 0x1b873593);
    const combine = (into, field, theta) => {
        const { f, i0, i1, j0, j1 } = field;
        for (let j = j0; j <= j1; j++) for (let i = i0, p = j * NX + i0; i <= i1; i++, p++) if (f[p] - theta > into[p]) into[p] = f[p] - theta;
    };
    const wetF = new Float32Array(NS).fill(OUTSIDE);
    for (const w of wet) {
        const field = timed('field', () => pieceField(w.piece, style, style.water, kitW, r, slow));
        combine(wetF, field, timed('fit', () => sizePiece(field, w.cells, allS, slow)));
    }
    const wetAt = (th) => {
        const s = new Uint8Array(NS);
        for (let p = 0; p < NS; p++) s[p] = riverS[p] || wetF[p] > th ? 1 : 0;
        return s;
    };
    // The water's cells at θ. Fast: each cell's turning θ worked out once (the quarter rule on a river's middle
    // depends on the river alone), each step a binary search; slow: the samples and the cells each step.
    let wetCount;
    if (slow) wetCount = (th) => countOf(cellsOf(wetAt(th), middles, riverS));
    else {
        const riverIn = new Uint8Array(NC);
        for (let p = 0; p < NS; p++) if (riverS[p]) riverIn[cellOfSample[p]]++;
        const notRiver = Uint8Array.from(riverS, v => (v ? 0 : 1));
        const turns = turnAt(wetF, notRiver, (c) => (middles[c] && riverIn[c] >= SAMPLES * SAMPLES / 4 ? 0 : HALF - riverIn[c]));
        wetCount = (th) => countAbove(turns, th);
    }
    const thW = timed('fit', () => (wet.length ? bisect(wetCount, target.water, -400, 400) : 900));
    const waterS = wetAt(thW);

    // --- Land: the dry terrain that is not the middle ground: a feature, big regions in from the sides, patches.
    const dryS = Uint8Array.from(waterS, v => (v ? 0 : 1));
    const dry = [];
    // The plan in cells first; the biggest region is never planned under `RECIPE.big.least` six-Token regions.
    const total = target[land];
    const heart = feature === 'stone_heart' || feature === 'grass_heart';
    const ridge = feature === 'ridge';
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
        const oasis = form === 'oasis' && land === 'grass' ? wet.find(w => w.role === 'oasis') : null;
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
            let wetCount = 0;
            for (const [along, deep] of [[0, 1.6 * reach], [-reach, reach], [reach, reach]]) {
                for (let inBy = 8; inBy <= deep; inBy += 16) {
                    const a = clamp(t * len + along, 0, len - 1);
                    const [x, y] = side === 0 ? [a, inBy] : side === 1 ? [MAT.w - inBy, a] : side === 2 ? [a, MAT.h - inBy] : [inBy, a];
                    if (!isDry(clamp(x, 0, MAT.w - 1), clamp(y, 0, MAT.h - 1))) wetCount++;
                }
            }
            if (wetCount < bestWet) {
                bestWet = wetCount;
                best = [side, t];
            }
            if (wetCount === 0) break;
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
        const field = timed('field', () => pieceField(d.piece, style, style.land, kitL, r, slow));
        combine(landF, field, timed('fit', () => sizePiece(field, d.cells, dryS, slow)));
    }
    return { r, notes, land, target, waterS, riverS, middles, landF, wetAt, wetCount, plan: [...wet.map(w => [w.role, w.cells]), ...dry.map(d => [d.role, d.cells])] };
}

// ---------------------------------------------------------------------------------------------
// Finishing a mat

/** The sample map from the water and land samples: 0 grass, 1 stone, 2 water. */
function samplesOf(ground, land, waterS, landS) {
    const out = new Uint8Array(NS);
    const g = ID[ground];
    const l = ID[land];
    for (let p = 0; p < NS; p++) out[p] = waterS[p] ? W : landS[p] ? l : g;
    return out;
}

/** The sample offsets within half the thin limit (a disk two cells across). */
const DISK_R = RECIPE.thin * CELL / 2 / STEP;
const DISK = (() => {
    const out = [];
    for (let dj = -DISK_R; dj <= DISK_R; dj++) for (let di = -DISK_R; di <= DISK_R; di++) if (di * di + dj * dj <= DISK_R * DISK_R) out.push([di, dj]);
    return out;
})();

/**
 * Each sample's squared distance (in samples) to the nearest sample `isSource` picks, exactly: Felzenszwalb and
 * Huttenlocher's transform, a column pass then a row pass, + - x / only. Off the lattice is never a source.
 */
const FAR2 = 1e20;
export function squaredDistance(isSource) {
    const d = new Float64Array(NS);
    for (let p = 0; p < NS; p++) d[p] = isSource(p) ? 0 : FAR2;
    const n = Math.max(NX, NY);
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
    for (let i = 0; i < NX; i++) {
        for (let j = 0; j < NY; j++) f[j] = d[j * NX + i];
        pass(NY);
        for (let j = 0; j < NY; j++) d[j * NX + i] = out[j];
    }
    for (let j = 0; j < NY; j++) {
        for (let i = 0; i < NX; i++) f[i] = d[j * NX + i];
        pass(NX);
        for (let i = 0; i < NX; i++) d[j * NX + i] = out[i];
    }
    return d;
}

/**
 * Nothing narrower than `RECIPE.thin` cells, outside the game's rivers: for each terrain, the samples no disk two
 * cells across that lies wholly in that terrain covers (spits, necks, slivers, inlets) take the terrain most common
 * round them, a river's samples not counted (so a river's islands do not flood). Off the mat counts as the same
 * terrain, so a region the mat's edge cuts is not thinned by it.
 */
function keepThick(map, riverS, slow = false) {
    let changed = 0;
    const same = (i, j, t) => i < 0 || j < 0 || i >= NX || j >= NY || map[j * NX + i] === t;
    const R2 = DISK_R * DISK_R;
    for (const t of [W, S, G]) {
        const core = new Uint8Array(NS);
        const thin = [];
        if (slow) {
            for (let j = 0; j < NY; j++) {
                for (let i = 0; i < NX; i++) {
                    if (map[j * NX + i] !== t) continue;
                    let all = true;
                    for (const [di, dj] of DISK) if (!same(i + di, j + dj, t)) { all = false; break; }
                    if (all) core[j * NX + i] = 1;
                }
            }
            for (let j = 0; j < NY; j++) {
                for (let i = 0; i < NX; i++) {
                    const p = j * NX + i;
                    if (map[p] !== t || core[p] || riverS[p]) continue;
                    let held = false;
                    for (const [di, dj] of DISK) {
                        const ii = i + di;
                        const jj = j + dj;
                        if (ii >= 0 && jj >= 0 && ii < NX && jj < NY && core[jj * NX + ii]) { held = true; break; }
                    }
                    if (!held) thin.push(p);
                }
            }
        } else {
            // A sample is core when its nearest sample of another terrain lies further than the disk's radius,
            // and held when a core sample lies within it: two distance transforms, the same as the disk tests.
            const toOther = squaredDistance((p) => map[p] !== t);
            for (let p = 0; p < NS; p++) if (map[p] === t && toOther[p] > R2) core[p] = 1;
            const toCore = squaredDistance((p) => core[p] === 1);
            for (let p = 0; p < NS; p++) if (map[p] === t && !core[p] && !riverS[p] && toCore[p] > R2) thin.push(p);
        }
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

/**
 * A dry cell's terrain: the dry terrain with more of its samples, a tie going to the middle ground. (Round 1 asked
 * the land for half the cell, so a shore cell of 7 water, 5 grass and 4 sand samples became sand: a line of middle
 * ground one cell wide along every shore between water and the other dry terrain.)
 */
const landWins = (landN, wetN) => 2 * landN > SAMPLES * SAMPLES - wetN;

/** Cells from samples: water at half (a quarter on a river's middle line, as the game), else the dry terrain with more. */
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

/**
 * The shapes the drawing shows that its cells lose: each patch of one terrain in the samples (side by side) none of
 * whose samples lies in a cell of that terrain. Returns how many, and how many samples they cover.
 */
function lostShapes(map, cells) {
    const seen = new Uint8Array(NS);
    let count = 0;
    let area = 0;
    for (let start = 0; start < NS; start++) {
        if (seen[start]) continue;
        const t = map[start];
        const stack = [start];
        seen[start] = 1;
        let size = 0;
        let held = false;
        while (stack.length) {
            const p = stack.pop();
            size++;
            if (cells[cellOfSample[p]] === t) held = true;
            const i = p % NX;
            const j = (p - i) / NX;
            for (const q of [i > 0 ? p - 1 : -1, i < NX - 1 ? p + 1 : -1, j > 0 ? p - NX : -1, j < NY - 1 ? p + NX : -1]) {
                if (q >= 0 && !seen[q] && map[q] === t) {
                    seen[q] = 1;
                    stack.push(q);
                }
            }
        }
        if (!held) {
            count++;
            area += size;
        }
    }
    return { count, area };
}

/**
 * Cells one cell wide: a cell whose neighbours on both sides (left and right, or above and below) are another
 * terrain, a spit, neck or sliver the cells keep only as a line of single cells. A river's cells (its middle line)
 * are not counted: a river keeps its own banks.
 */
function narrowCells(cells, middles) {
    let n = 0;
    for (let j = 0; j < ROWS; j++) {
        for (let i = 0; i < COLS; i++) {
            const c = j * COLS + i;
            if (middles[c]) continue;
            const t = cells[c];
            const across = i > 0 && i < COLS - 1 && cells[c - 1] !== t && cells[c + 1] !== t;
            const down = j > 0 && j < ROWS - 1 && cells[c - COLS] !== t && cells[c + COLS] !== t;
            if (across || down) n++;
        }
    }
    return n;
}

/** How much of the drawing its cells disagree with: the share of samples whose terrain is not their cell's. */
function disagreement(map, cells) {
    let n = 0;
    for (let p = 0; p < NS; p++) if (map[p] !== cells[cellOfSample[p]]) n++;
    return n / NS;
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
 * The Hall: on a dry cell whose eight neighbours are dry too (Grass or Stone, any mix; nothing cleared), the one
 * nearest a seeded point that leans to the middle: off it by up to `wander` of the half mat each way, a bell shape
 * (the mean of two draws), so most Halls stand near the middle and a few further out.
 */
function placeHall(cells, r) {
    let best = null;
    let bestScore = Infinity;
    const wander = RECIPE.hall.wander;
    const tx = (r.next() + r.next() - 1) * wander;
    const ty = (r.next() + r.next() - 1) * wander;
    const ok = (i, j) => i >= 0 && j >= 0 && i < COLS && j < ROWS && cells[j * COLS + i] !== W;
    for (let j = 1; j < ROWS - 2; j++) {
        for (let i = 1; i < COLS - 1; i++) {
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

function countCells(cells) {
    const n = [0, 0, 0];
    for (const v of cells) n[v]++;
    return { grass: n[G], stone: n[S], water: n[W] };
}

/** Rulings 2 and 6 on a finished mat. */
function judge(biome, counts, regions, hall) {
    const fails = [];
    const pct = (t) => 100 * counts[t] / NC;
    for (const t of NAME) {
        if (pct(t) < FLOOR * 100 - 1e-9) fails.push(`${t} under 10 %`);
        const [lo, hi] = biome[t];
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
 *
 * @param {{style?: object, thin?: boolean, slow?: boolean}} [options] `style` round 2's B unless given; `thin`
 *   the two-cell rule (on); `slow` round 1's way of fitting, the reference the fast one is checked against
 */
export function makeMat(biomeId, seed, { style = STYLE, thin = true, slow = false } = {}) {
    const biome = BIOMES[biomeId];
    const { targets, feature } = placeOf(biomeId, seed);
    let fixups = 0;
    let last = null;
    let firstFails = null;
    for (let attempt = 0; attempt <= RECIPE.retries; attempt++) {
        const L = layoutOnce(biome, targets, feature, style, hash32(seed, attempt, 0x6a09e667), slow);
        let want = L.target[L.land];
        let wantW = L.target.water;
        let result = null;
        for (let round = 0; round <= RECIPE.fixups; round++) {
            const waterS = round === 0 ? L.waterS : L.wetAt(bisect(L.wetCount, wantW, -400, 400));
            const landS = new Uint8Array(NS);
            let landCount;
            if (slow) {
                // As round 1: the samples, their cells and the water's cells at every step of the bisection.
                landCount = (th) => {
                    for (let p = 0; p < NS; p++) landS[p] = !waterS[p] && L.landF[p] > th ? 1 : 0;
                    const landN = new Uint8Array(NC);
                    const wetN = new Uint8Array(NC);
                    for (let p = 0; p < NS; p++) {
                        if (landS[p]) landN[cellOfSample[p]]++;
                        if (waterS[p]) wetN[cellOfSample[p]]++;
                    }
                    const wc = cellsOf(waterS, L.middles, L.riverS);
                    let n = 0;
                    for (let k = 0; k < NC; k++) if (!wc[k] && landWins(landN[k], wetN[k])) n++;
                    return n;
                };
            } else {
                // A dry cell turns land once more of its samples are land than middle ground: each cell's turning θ once.
                const wc = cellsOf(waterS, L.middles, L.riverS);
                const wetN = new Uint8Array(NC);
                for (let p = 0; p < NS; p++) if (waterS[p]) wetN[cellOfSample[p]]++;
                const dryS = Uint8Array.from(waterS, v => (v ? 0 : 1));
                const turns = turnAt(L.landF, dryS, (c) => (wc[c] ? NS : Math.floor((SAMPLES * SAMPLES - wetN[c]) / 2) + 1));
                landCount = (th) => countAbove(turns, th);
            }
            const thL = timed('fit', () => bisect(landCount, want, -500, 500));
            for (let p = 0; p < NS; p++) landS[p] = !waterS[p] && L.landF[p] > thL ? 1 : 0;
            const map = samplesOf(biome.ground, L.land, waterS, landS);
            // Off, the rule is still measured (on a copy): how many samples it would have moved.
            const thinned = timed('fit', () => (thin ? keepThick(map, L.riverS, slow) : keepThick(Uint8Array.from(map), L.riverS, slow)));
            const cleaned = cleanSpecks(map, RECIPE.speck * SAMPLES * SAMPLES);
            const cells = cellsFromSamples(map, biome.ground, L.land, L.middles);
            const counts = countCells(cells);
            const regions = regionsOf(cells);
            const hall = placeHall(cells, L.r);
            const fails = judge(biome, counts, regions, hall);
            result = { map, cells, counts, regions, hall, fails, cleaned, thinned };
            if (firstFails === null) firstFails = fails;
            if (process.env.R2_DEBUG) console.log(biomeId, seed, attempt, round, JSON.stringify(counts), fails.join('; '), L.notes.join(', '), JSON.stringify(L.plan));
            if (!fails.length) break;
            if (round === RECIPE.fixups) break;
            // Refitting moves only the shares: a region split in two or a Hall with nowhere to stand needs new shapes.
            if (fails.every(f => f.includes('6-Token') || f.includes('Hall'))) break;
            fixups++;
            want += L.target[L.land] - counts[L.land];
            wantW += L.target.water - counts.water;
        }
        last = { ...result, attempt, notes: L.notes, land: L.land, middles: L.middles };
        if (!result.fails.length) break;
    }
    const pct = (t) => Math.round(1000 * last.counts[t] / NC) / 10;
    return {
        biome: biomeId, seed, feature,
        targets: { grass: +targets.grass.toFixed(1), stone: +targets.stone.toFixed(1), water: +targets.water.toFixed(1) },
        shares: { grass: pct('grass'), stone: pct('stone'), water: pct('water') },
        regions: last.regions, hall: last.hall, fails: last.fails, ok: last.fails.length === 0,
        retries: last.attempt, fixups, firstFails, notes: last.notes, cleaned: last.cleaned, thinned: last.thinned,
        disagree: disagreement(last.map, last.cells), lost: lostShapes(last.map, last.cells), narrow: narrowCells(last.cells, last.middles),
        cols: COLS, rows: ROWS, nx: NX, ny: NY, step: STEP,
        cells: Array.from(last.cells).join(''), samples: Array.from(last.map).join('')
    };
}

// ---------------------------------------------------------------------------------------------
// The round's mats: for each biome, a seed for each feature on its menu that a place rolls by itself, then none.

/** The seeds a biome's page shows: the first that rolls each feature on its menu, then no feature, then the next. */
export function seedsFor(biomeId) {
    const biome = BIOMES[biomeId];
    const wanted = [...Object.keys(biome.features).filter(f => f !== 'none'), 'none'];
    const found = new Map();
    for (let seed = 1; seed <= SEED_SEARCH; seed++) {
        const f = placeOf(biomeId, seed).feature;
        if (!found.has(f)) found.set(f, []);
        if (found.get(f).length < SHOWN) found.get(f).push(seed);
    }
    const out = [];
    for (let round = 0; out.length < SHOWN && round < SHOWN; round++) {
        for (const f of wanted) {
            const list = found.get(f) || [];
            if (list[round] !== undefined && out.length < SHOWN) out.push(list[round]);
        }
    }
    return out.sort((a, b) => a - b);
}

/** The page showing what keeping to two cells did to B: two mats, round 1's B unthinned and round 2's B. */
const CRINKLE = Object.freeze([['coast', 0], ['bog', 1], ['mountain', 2]]);

function stats(n) {
    const t0 = Date.now();
    let all = { first: 0, fixed: 0, retried: 0, failed: 0 };
    for (const biomeId of Object.keys(BIOMES)) {
        const tally = { first: 0, fixed: 0, retried: 0, failed: 0 };
        const why = {};
        const sum = { grass: [], stone: [], water: [] };
        const smallest = { grass: Infinity, stone: Infinity, water: Infinity };
        let thinned = 0;
        let disagree = 0;
        let narrow = 0;
        const t1 = Date.now();
        for (let k = 0; k < n; k++) {
            const m = makeMat(biomeId, 1000 + k);
            if (!m.ok) tally.failed++;
            else if (m.retries) tally.retried++;
            else if (m.fixups) tally.fixed++;
            else tally.first++;
            for (const f of m.firstFails) why[f] = (why[f] || 0) + 1;
            for (const t of NAME) {
                sum[t].push(m.shares[t]);
                smallest[t] = Math.min(smallest[t], m.regions[t].largest);
            }
            thinned += m.thinned;
            disagree += m.disagree;
            narrow += m.narrow;
        }
        for (const k of Object.keys(all)) all[k] += tally[k];
        const span = (t) => {
            const v = sum[t];
            const mean = v.reduce((a, b) => a + b, 0) / v.length;
            return `${t} ${mean.toFixed(1)} [${Math.min(...v)}-${Math.max(...v)}] (table ${BIOMES[biomeId][t].join('-')}, least big region ${smallest[t]})`;
        };
        const whyText = Object.entries(why).sort((a, b) => b[1] - a[1]).map(([f, c]) => `${f} x${c}`).join('; ') || 'none';
        console.log(`${biomeId.padEnd(13)} first ${tally.first}, fix-up ${tally.fixed}, retry ${tally.retried}, failed ${tally.failed} of ${n}; `
            + `${((Date.now() - t1) / n).toFixed(0)} ms a mat; thinned ${(thinned / n).toFixed(0)} samples a mat; one-cell-wide cells ${(narrow / n).toFixed(1)} a mat; drawing off its cells ${(100 * disagree / n).toFixed(1)} %`
            + `\n    ${span('grass')}\n    ${span('stone')}\n    ${span('water')}\n    first-try misses: ${whyText}`);
    }
    console.log(`all: first ${all.first}, fix-up ${all.fixed}, retry ${all.retried}, failed ${all.failed}; ${n * 15} mats in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

/** Fast and slow fitting on the same seeds: the same samples and cells? and the time each took. */
function compareFast(n) {
    let same = 0;
    let differ = 0;
    let fast = 0;
    let slowT = 0;
    const part = { slow: { fit: 0, field: 0 }, fast: { fit: 0, field: 0 } };
    const take = (into) => {
        into.fit += clock.fit;
        into.field += clock.field;
        clock.fit = 0;
        clock.field = 0;
    };
    for (const biomeId of Object.keys(BIOMES)) {
        for (let k = 0; k < n; k++) {
            const seed = 2000 + k;
            take({ fit: 0, field: 0 });
            let t = performance.now();
            const a = makeMat(biomeId, seed, { slow: true });
            slowT += performance.now() - t;
            take(part.slow);
            t = performance.now();
            const b = makeMat(biomeId, seed);
            fast += performance.now() - t;
            take(part.fast);
            if (a.samples === b.samples && a.cells === b.cells) same++;
            else {
                differ++;
                console.log('DIFFER', biomeId, seed);
            }
        }
    }
    const m = n * 15;
    const ms = (v) => (v / m).toFixed(0);
    console.log(`${m} mats: ${same} the same, ${differ} different`);
    console.log(`  whole mat: slow ${ms(slowT)} ms, fast ${ms(fast)} ms (${(slowT / fast).toFixed(1)}x)`);
    console.log(`  fitting (sizing, shares, two-cell rule): slow ${ms(part.slow.fit)} ms, fast ${ms(part.fast.fit)} ms (${(part.slow.fit / part.fast.fit).toFixed(1)}x)`);
    console.log(`  drawing the regions' fields: slow ${ms(part.slow.field)} ms, fast ${ms(part.fast.field)} ms (${(part.slow.field / part.fast.field).toFixed(1)}x)`);
}

/** Round 1's B, unthinned, against round 2's: how many samples the two-cell rule moves, how far the drawing is off its cells. */
function crinkle(n) {
    for (const [label, opts] of [['round 1 B, no two-cell rule', { style: ROUND1_B, thin: false }], ['round 1 B, two-cell rule', { style: ROUND1_B, thin: true }],
        ['round 2 B, no two-cell rule', { style: STYLE, thin: false }], ['round 2 B, two-cell rule', { style: STYLE, thin: true }]]) {
        let thinned = 0;
        let off = 0;
        let ok = 0;
        let lost = 0;
        let lostArea = 0;
        let withLost = 0;
        let narrow = 0;
        for (const biomeId of Object.keys(BIOMES)) {
            for (let k = 0; k < n; k++) {
                const m = makeMat(biomeId, 3000 + k, opts);
                thinned += m.thinned;
                off += m.disagree;
                lost += m.lost.count;
                lostArea += m.lost.area;
                narrow += m.narrow;
                if (m.lost.count) withLost++;
                if (m.ok) ok++;
            }
        }
        const total = n * 15;
        console.log(`${label.padEnd(30)} one-cell-wide cells: ${(narrow / total).toFixed(1)} a mat; shapes the cells lose: ${(lost / total).toFixed(1)} a mat (${withLost} of ${total} mats have one; ${(lostArea / total).toFixed(0)} samples a mat); `
            + `under two cells wide: ${(100 * thinned / total / NS).toFixed(2)} % of the mat; drawing off its cells ${(100 * off / total).toFixed(2)} %; rulings held ${ok} of ${total}`);
    }
}

if (process.argv[1] && process.argv[1].endsWith('round2.mjs')) {
    const [mode, arg] = process.argv.slice(2);
    if (mode === '--stats') stats(Number(arg) || 100);
    else if (mode === '--compare-fast') compareFast(Number(arg) || 4);
    else if (mode === '--crinkle') crinkle(Number(arg) || 10);
    else {
        if (!mode) throw new Error('usage: node round2.mjs <out.json> | --stats N | --compare-fast N | --crinkle N');
        const t0 = Date.now();
        const mats = [];
        for (const biomeId of Object.keys(BIOMES)) {
            for (const seed of seedsFor(biomeId)) {
                const m = makeMat(biomeId, seed);
                mats.push(m);
                const s = m.shares;
                console.log(`${biomeId.padEnd(13)} ${String(seed).padStart(3)}  G${s.grass} S${s.stone} W${s.water}  ${m.feature.padEnd(11)} retries ${m.retries} fixups ${m.fixups} thinned ${m.thinned} ${m.ok ? 'ok' : 'FAIL ' + m.fails.join('; ')}  [${m.notes.join(', ')}]`);
            }
        }
        const compare = [];
        for (const [biomeId, k] of CRINKLE) {
            const seed = seedsFor(biomeId)[k];
            compare.push({ before: makeMat(biomeId, seed, { style: ROUND1_B, thin: false }), after: mats.find(m => m.biome === biomeId && m.seed === seed) });
        }
        const biomes = Object.fromEntries(Object.entries(BIOMES).map(([id, b]) => [id, {
            label: b.label, kind: b.kind, group: b.group, grass: b.grass, stone: b.stone, water: b.water, ground: b.ground,
            stands: b.stands, look: b.look, features: b.features
        }]));
        writeFileSync(mode, JSON.stringify({ dials: { REGION_CELLS, NC, wander: RECIPE.hall.wander }, style: STYLE.name, biomes, mats, compare }));
        console.log(`wrote ${mats.length} mats in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    }
}
