// Ground round 1 (brief 980 G1, ticket T-807): a prototype of the new ground recipe, outside the game.
// A mat's three-terrain map (Grass, Stone, Water) from a biome's ranges and a seed, by the brief's rulings 2 to 6:
// shares rolled in the biome's ranges; each terrain in one or two big regions coming in from the mat's sides, a few
// small patches, and on many mats one feature; wandering edges in one of three candidate styles; water in its named
// forms (the rivers are the game's own, brief 370); the Guild Hall on dry ground leaning to the middle, no clearing.
//
//     node docs/active/research/ground_gen/round1.mjs <out.json>
//
// round1_page.py draws what it writes; round1_check.py checks it. Every number it reads is in round1_dials.mjs.
// `node round1.mjs --stats N` measures N seeds a biome and style (retries, fix-ups, shares); R1_DEBUG=1 prints each fit.
//
// Determinism, as the game's layout (Layout.js): every random number from the game's seeded generator, noise from
// the game's integer-hash value noise, and only + - x / and sqrt (also min, max, abs, floor). No trigonometry, no
// Math.hypot, no **, no Math.random. Shares are fitted by bisection, not sorting.
import { writeFileSync } from 'node:fs';
import { noiseLayer, noiseAt, hash32, planWater, readWater, rasterise } from '../../../../src/systems/atlas/WaterShapes.js';
import { mulberry32 } from '../../../../src/systems/atlas/seededRandom.js';
import {
    MAT, CELL, SAMPLES, SEEDS, FLOOR, WATER_CAP, TOKEN_GAP, REGION_TOKENS, REGION_CELLS, BIOMES, RECIPE, STYLES, RIDGE_MIN_SHARE
} from './round1_dials.mjs';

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
/** The Hall's clearing, gone (R11): the game's water makers are handed one far off the mat, so nothing bends round it. */
const NO_CLEAR = Object.freeze({ x: -100000, y: -100000, r: 0 });
const BOX = Object.freeze({ x0: -900, y0: -900, x1: MAT.w + 900, y1: MAT.h + 900 });
const xAt = (i) => LATTICE.x0 + i * STEP;
const yAt = (j) => LATTICE.y0 + j * STEP;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const dist = (ax, ay, bx, by) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));
const cellArea = CELL * CELL;

// ---------------------------------------------------------------------------------------------
// Random draws

function rng(seed) {
    const next = mulberry32(seed >>> 0);
    const r = {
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
    return r;
}

// ---------------------------------------------------------------------------------------------
// Step 1: shares. The standing-out terrains first, each within its range and leaving the rest room for theirs;
// the last takes what is left. Each range is narrowed by a quarter point so a cell either way stays in it.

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

/** The one feature (or none), from the biome's menu, each kept to the mats it can stand on. */
function pickFeature(biome, shares, r) {
    const menu = { ...biome.features };
    const stoneIn = biome.ground !== 'stone';
    if (!stoneIn || shares.stone / 100 < RIDGE_MIN_SHARE) delete menu.ridge;
    if (!stoneIn) delete menu.stone_heart;
    return r.weighted(menu);
}

// ---------------------------------------------------------------------------------------------
// Shapes. Each gives, at a point, about how far inside it the point is (mat units, below 0 outside), and the point
// on its outline that point is nearest (`foot`), which the spurs-and-gullies style reads its noise at.

/** A region in from the mat's side: half an ellipse, its middle on (or past) the side, `a` along it, `b` in. */
function lobe(cx, cy, a, b, ux, uy, holes = []) {
    const reff = Math.sqrt(a * b);
    return {
        kind: 'lobe', cx, cy, a, b, ux, uy, holes, reff,
        base(x, y, foot) {
            const dx = x - cx;
            const dy = y - cy;
            const u = (dx * ux + dy * uy) / a;
            const v = (dy * ux - dx * uy) / b;
            const d = Math.sqrt(u * u + v * v);
            let val = (1 - d) * reff;
            if (d > 1e-9) {
                foot.x = cx + dx / d;
                foot.y = cy + dy / d;
            } else {
                foot.x = x;
                foot.y = y;
            }
            for (const [hx, hy, hr] of holes) {
                const g = dist(x, y, hx, hy) - hr;
                if (g < val) {
                    val = g;
                    const l = dist(x, y, hx, hy) || 1;
                    foot.x = hx + (x - hx) * hr / l;
                    foot.y = hy + (y - hy) * hr / l;
                }
            }
            return val;
        }
    };
}

/** A round water or patch of merged circles (the game's lake: a first lobe and one or two beside it), maybe islands. */
function blob(lobes, holes = []) {
    const r0 = lobes[0][2];
    return {
        kind: 'blob', lobes, holes, reff: r0,
        base(x, y, foot) {
            let val = -1e9;
            for (const [cx, cy, r] of lobes) {
                const l = dist(x, y, cx, cy);
                const g = r - l;
                if (g > val) {
                    val = g;
                    const k = l > 1e-9 ? r / l : 0;
                    foot.x = cx + (x - cx) * k;
                    foot.y = cy + (y - cy) * k;
                }
            }
            for (const [hx, hy, hr] of holes) {
                const l = dist(x, y, hx, hy);
                const g = l - hr;
                if (g < val) {
                    val = g;
                    const k = l > 1e-9 ? hr / l : 0;
                    foot.x = hx + (x - hx) * k;
                    foot.y = hy + (y - hy) * k;
                }
            }
            return val;
        }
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
    return {
        kind: 'sea', side, knots, step, holes, reff: mean,
        base(x, y, foot) {
            const a = alongOf(side, x, y);
            const d = depth(a);
            let val = d - inward(side, x, y);
            if (side === 0) { foot.x = x; foot.y = d; }
            else if (side === 1) { foot.x = MAT.w - d; foot.y = y; }
            else if (side === 2) { foot.x = x; foot.y = MAT.h - d; }
            else { foot.x = d; foot.y = y; }
            for (const [hx, hy, hr] of holes) {
                const l = dist(x, y, hx, hy);
                const g = l - hr;
                if (g < val) {
                    val = g;
                    const k = l > 1e-9 ? hr / l : 0;
                    foot.x = hx + (x - hx) * k;
                    foot.y = hy + (y - hy) * k;
                }
            }
            return val;
        }
    };
}

/** A band across the mat (a ridge): a smoothed line, its half-width wandering along it. */
function band(pts, hws) {
    const reff = hws.reduce((n, v) => n + v, 0) / hws.length;
    return {
        kind: 'band', pts, hws, reff,
        base(x, y, foot) {
            let best = -1e9;
            let fx = x;
            let fy = y;
            for (let k = 0; k + 1 < pts.length; k++) {
                const [ax, ay] = pts[k];
                const [bx, by] = pts[k + 1];
                const dx = bx - ax;
                const dy = by - ay;
                const L2 = dx * dx + dy * dy;
                let t = L2 > 0 ? ((x - ax) * dx + (y - ay) * dy) / L2 : 0;
                t = clamp(t, 0, 1);
                const px = ax + dx * t;
                const py = ay + dy * t;
                const hw = hws[k] + (hws[k + 1] - hws[k]) * t;
                const l = dist(x, y, px, py);
                const v = hw - l;
                if (v > best) {
                    best = v;
                    const s = l > 1e-9 ? hw / l : 0;
                    fx = px + (x - px) * s;
                    fy = py + (y - py) * s;
                }
            }
            foot.x = fx;
            foot.y = fy;
            return best;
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
// The edge styles: each region's outline wanders by noise scaled to its size (the style's water set for water, its
// land set for Stone and grass), read at the region's own offset so no two regions wander alike.

/**
 * How far a ridged octave's noise is stretched about its middle before it is ridged: value noise keeps near its
 * middle, so unstretched its ridges would barely rise.
 */
const RIDGE_STRETCH = 1.8;

/** Over how many of its strengths a spur fades as it reaches out, and a gully as it cuts in. */
const RIDGE_TAPER = 2;
const VALLEY_TAPER = 1.5;

/** A terrain's noise salts and the style's set for it. */
function noiseKit(style, set, salt) {
    return { style, set, salt: salt | 0 };
}

const smoothstep = (lo, hi, v) => {
    const t = clamp((v - lo) / (hi - lo), 0, 1);
    return t * t * (3 - 2 * t);
};

/** A region's field over the samples: its shape, pushed about and roughened by the style's noise. */
function pieceField(piece, kit, r) {
    const out = new Float32Array(NS);
    const { style, set } = kit;
    // Strength grows with the region's size; the noise's cells grow less, so a big region still gets bays of a
    // readable size rather than only one slow wobble.
    const k = clamp(piece.reff / style.ref, style.k[0], style.k[1]);
    const kc = clamp(piece.reff / style.ref, style.k[0], style.kCell);
    // Each region its own stretch of the noise.
    const ox = Math.floor(r.next() * 40000) - 20000;
    const oy = Math.floor(r.next() * 40000) - 20000;
    const ch = (c) => hash32(kit.salt, c, 0x51ed270b);
    const warpCell = set.warp[0] * kc;
    const warpAmp = set.warp[1] * k;
    // A small region takes its ridges at k squared, so a patch does not turn into a star.
    const oct = set.octaves.map(([c, a, scaled, kind = 'plain'], n) => {
        const amp = scaled ? a * k : a * Math.min(1, k);
        return [scaled ? c * kc : c, kind === 'plain' ? amp : amp * Math.min(1, k * k), ch(10 + n), kind];
    });
    const patchy = set.patchy;
    let reach = warpAmp / 2 + 1;
    for (const [, a] of oct) reach += a / 2;
    const far = reach + 450;
    const foot = { x: 0, y: 0 };
    const sx = ch(1);
    const sy = ch(2);
    const sp = ch(50);
    for (let j = 0; j < NY; j++) {
        const y = yAt(j);
        for (let i = 0; i < NX; i++) {
            const x = xAt(i);
            const p = j * NX + i;
            const plain = piece.base(x, y, foot);
            if (plain < -far) {
                out[p] = plain - reach;
                continue;
            }
            const qx = x + (noiseAt(x + ox, y + oy, warpCell, sx) - 0.5) * warpAmp;
            const qy = y + (noiseAt(x + ox, y + oy, warpCell, sy) - 0.5) * warpAmp;
            const v = piece.base(qx, qy, foot);
            const px = qx + ox;
            const py = qy + oy;
            // Where the ridged octaves bite: a slow noise leaves some stretches of edge plain.
            const m = patchy ? smoothstep(patchy[1], patchy[1] + 0.25, noiseAt(px, py, patchy[0], sp)) : 1;
            let w = v;
            for (const [c, a, s, kind] of oct) if (kind === 'plain') w += (noiseAt(px, py, c, s) - 0.5) * a;
            let n = 0;
            for (const [c, a, s, kind] of oct) {
                if (kind === 'plain') continue;
                // A ridged octave: its crest lines wander and branch, so the region reaches out along them in
                // spurs ('ridge') or is cut back along them in gullies ('valley'). Squared, so the crests are
                // narrow and the ground between them stays put. Each fades with distance from the edge (`w`
                // is about that, outside below 0), so a spur tapers as it reaches out and a gully as it cuts in,
                // and neither cracks the middle of a region.
                const u = clamp((noiseAt(px, py, c, s) - 0.5) * RIDGE_STRETCH + 0.5, 0, 1);
                const crest = 1 - Math.abs(2 * u - 1);
                if (kind === 'ridge') n += crest * crest * a * m * clamp(1 + w / (RIDGE_TAPER * a), 0, 1);
                else n -= crest * crest * a * m * clamp(1 - w / (VALLEY_TAPER * a), 0, 1);
            }
            out[p] = w + n;
        }
    }
    return out;
}

// ---------------------------------------------------------------------------------------------
// Fitting the shares

/** The lowest value of `count(θ)` at least `target`, by bisection over θ (count falls as θ rises). */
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

/** Each region sized on its own to its planned samples (its size dial, in mat units), never on unavailable samples. */
function sizePiece(field, targetCells, availS) {
    const want = targetCells * SAMPLES * SAMPLES;
    return bisect((t) => {
        let n = 0;
        for (let p = 0; p < NS; p++) if (field[p] > t && availS[p]) n++;
        return n;
    }, want);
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
                const r = Math.floor((ay + (by - ay) * q / steps) / CELL);
                if (c >= 0 && r >= 0 && c < COLS && r < ROWS) out[r * COLS + c] = 1;
            }
        }
    }
    return out;
}

// ---------------------------------------------------------------------------------------------
// Placing regions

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
    const B = b + o;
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
            // An island inside the lobe, between a third and two thirds of the way out from its middle.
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
    const piece = lobe(cx, cy, a, B, ux, uy, hl);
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
        holes.push([x + dx * reach, y + dy * reach, r0 * r.between(0.12, 0.22)]);
    }
    return blob(lobes, holes);
}

/** A spot for a round thing of radius `rad`: inside the mat by `inset` of it, where `ok` says, else the last tried. */
function spotFor(r, rad, ok, { inset = 1, near = null } = {}) {
    let last = null;
    for (let k = 0; k < 60; k++) {
        let x;
        let y;
        if (near) {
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

/** The game's own river of a kind (brief 370), widened by `widen`: its stored record, read back. */
function gameRiver(kind, widen, r, wantSide = null) {
    const salt = Math.floor(r.next() * 4294967296) >>> 0;
    let record = null;
    for (let k = 0; k < 12; k++) {
        record = planWater({ sea: 0, kinds: [] }, mulberry32((salt + 977 * k) >>> 0), MAT, NO_CLEAR, { kind }).record;
        if (wantSide === null) break;
        // A river on the coast runs out into the sea: one end on the sea's side, the other well inland.
        const river = record.shapes.find(s => s.k === 'river');
        const p = river.p;
        const a = inward(wantSide, p[0], p[1]);
        const b = inward(wantSide, p[p.length - 2], p[p.length - 1]);
        const deep = wantSide % 2 === 0 ? MAT.h : MAT.w;
        if (Math.min(a, b) < 10 && Math.max(a, b) > 0.6 * deep) break;
    }
    for (const s of record.shapes) {
        if (s.k !== 'river') continue;
        s.w = s.w.map(v => Math.round(v * widen));
        if (s.h) s.h = s.h.map(v => Math.max(16, Math.round(v * widen)));
    }
    return readWater(record);
}

// ---------------------------------------------------------------------------------------------
// One mat

/**
 * One attempt's shapes and fields: the water fitted to its share (`waterS`, and `wetAt` to refit it), the dry
 * terrain's field (`landF`) for the caller to fit on what the water leaves, the river's samples and middle cells,
 * and the layout's generator, which the Hall draws from last.
 */
function layoutOnce(biome, targets, feature, style, layoutSeed) {
    const r = rng(layoutSeed);
    const notes = [];
    const salt = Math.floor(r.next() * 0x7fffffff);
    const target = { grass: Math.round(targets.grass / 100 * NC), stone: Math.round(targets.stone / 100 * NC), water: Math.round(targets.water / 100 * NC) };
    const land = biome.ground === 'stone' ? 'grass' : 'stone';
    const allS = new Uint8Array(NS).fill(1);
    const taken = [];

    // --- Water: the river (the game's), then the biome's named forms sized to what is left.
    let riverS = new Uint8Array(NS);
    let middles = new Uint8Array(NC);
    let river = null;
    const wantsRiver = biome.water_form === 'river_tarn' || biome.water_form === 'river_lake' || feature === 'river';
    let seaSide = null;
    if (biome.water_form === 'sea') seaSide = r.int(0, 3);
    if (wantsRiver) {
        const kind = biome.river.kinds ? r.pick(biome.river.kinds) : biome.river.kind;
        river = gameRiver(kind, biome.river.widen, r, seaSide);
        const f = rasterise(river, LATTICE).f;
        for (let p = 0; p < NS; p++) riverS[p] = f[p] > 0 ? 1 : 0;
        middles = riverMiddles(river);
        notes.push(kind === 'split' ? 'split river' : 'river');
    }
    const riverCells = cellsOf(riverS, middles, riverS).reduce((n, v) => n + v, 0);
    let wetLeft = Math.max(0, target.water - riverCells);
    const wet = [];
    const kitW = noiseKit(style, style.water, hash32(salt, 1, 0x1b873593));
    const kitL = noiseKit(style, style.land, hash32(salt, 2, 0x1b873593));
    const holes = RECIPE.holes;
    const riverPts = river ? river.shapes.filter(s => s.k === 'river').flatMap(s => s.points) : [];
    const nearRiver = (x, y, gap) => riverPts.some(([px, py]) => dist(x, y, px, py) < gap);
    const clearOfWater = (x, y, rad) => !wet.some(w => w.piece.base(x, y, { x: 0, y: 0 }) > -rad) && !nearRiver(x, y, rad + 40);
    const lakePiece = (cells, place, extra, holeOdds) => {
        const rad = Math.sqrt(cells * cellArea / Math.PI);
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
    const smallWaters = (cells, count, near = null) => {
        // A few small ponds or pools, each its own size, apart from the rest of the water; with `near`, within
        // that reach of those shapes (a mere's pools about its shore).
        let left = cells;
        for (let k = 0; k < count && left >= RECIPE.patches.least; k++) {
            const c = k === count - 1 ? left : Math.max(RECIPE.patches.least, Math.round(left * r.between(0.5, 1.5) / (count - k)));
            const rad = Math.sqrt(c * cellArea / Math.PI);
            const by = near ? (px, py) => near.some(w => w.base(px, py, { x: 0, y: 0 }) > -(rad + RECIPE.mere.poolReach)) : () => true;
            const at = spotFor(r, rad, (px, py) => clearOfWater(px, py, rad + 50) && by(px, py), { inset: 1.3 });
            wet.push({ piece: blobAt(r, c, at[0], at[1], r.int(0, 2)), cells: c, role: 'small' });
            left -= c;
        }
    };
    const form = biome.water_form;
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
                const hr = r.between(holes.r[0], holes.r[1] * 1.2);
                const [x, y] = seaSide === 0 ? [a, d] : seaSide === 1 ? [MAT.w - d, a] : seaSide === 2 ? [a, MAT.h - d] : [d, a];
                islands.push([x, y, hr]);
            }
        }
        const s = sea(seaSide, knots, RECIPE.sea.step, islands);
        s.side = seaSide;
        s.t = 0.5;
        wet.push({ piece: s, cells: seaCells, role: 'sea' });
        taken.push(seaSide, seaSide);
        notes.push(islands.length ? `sea, ${islands.length} island${islands.length > 1 ? 's' : ''}` : 'sea');
        if (lagoon) wet.push({ piece: lakePiece(lagoon, 'free', 1, 0), cells: lagoon, role: 'lake' });
    } else if (form === 'mere') {
        const pools = Math.round(wetLeft * r.between(...RECIPE.mere.poolShare));
        const freeCells = feature === 'free_lake' ? Math.round((wetLeft - pools) * r.between(0.3, 0.42)) : 0;
        const big = wetLeft - pools - freeCells;
        const two = freeCells === 0 && r.next() < 0.55;
        const first = two ? Math.round(big * r.between(0.55, 0.7)) : big;
        for (const c of two ? [first, big - first] : [first]) {
            const side = pickSide(r, taken);
            const t = pickAlong(r, side, wet.map(w => w.piece));
            wet.push({ piece: edgeLobe(r, c, side, t, { aspect: [0.5, 0.95], holes }), cells: c, role: 'mere' });
            taken.push(side);
        }
        if (freeCells) wet.push({ piece: lakePiece(freeCells, 'free', 3, 0.5), cells: freeCells, role: 'lake' });
        smallWaters(pools, r.int(RECIPE.mere.pools[0], RECIPE.mere.pools[1]), wet.map(w => w.piece));
        notes.push(two ? 'mere in two arms, pools' : 'mere, pools');
    } else if (form === 'river_tarn' || form === 'river_lake') {
        const smallCells = Math.round(wetLeft * r.between(0.06, 0.14));
        const lakeCells = wetLeft - smallCells;
        let place = feature === 'free_lake' ? 'free' : r.next() < RECIPE.lake.onRiver ? 'river' : 'edge';
        if (form === 'river_tarn' && place === 'river' && r.next() < 0.4) place = 'edge';
        if (lakeCells >= RECIPE.patches.least) {
            wet.push({ piece: lakePiece(lakeCells, place, form === 'river_tarn' ? 2 : 3, form === 'river_tarn' ? 0.2 : 0.4), cells: lakeCells, role: 'lake' });
            notes.push(`${form === 'river_tarn' ? 'tarn' : 'lake'} ${place === 'river' ? 'on the river' : place === 'edge' ? 'at an edge' : 'standing free'}`);
        }
        smallWaters(smallCells, r.int(1, 2));
    } else if (form === 'ponds') {
        const bigCells = Math.round(wetLeft * r.between(...RECIPE.ponds.bigShare));
        const place = feature === 'free_lake' ? 'free' : r.next() < RECIPE.lake.atEdge ? 'edge' : 'any';
        wet.push({ piece: lakePiece(bigCells, place, 3, 0.3), cells: bigCells, role: 'lake' });
        smallWaters(wetLeft - bigCells, r.int(RECIPE.ponds.small[0], RECIPE.ponds.small[1]));
        notes.push(`big pond ${place === 'edge' ? 'at an edge' : place === 'free' ? 'near the middle' : 'inland'}, ponds`);
    }

    // Fit the water: each shape to its own size, then all together to the share.
    const wetFields = wet.map(w => {
        const f = pieceField(w.piece, kitW, r);
        return { f, theta: sizePiece(f, w.cells, allS) };
    });
    const wetF = new Float32Array(NS).fill(-1e9);
    for (const { f, theta } of wetFields) for (let p = 0; p < NS; p++) if (f[p] - theta > wetF[p]) wetF[p] = f[p] - theta;
    const wetAt = (th) => {
        const s = new Uint8Array(NS);
        for (let p = 0; p < NS; p++) s[p] = riverS[p] || wetF[p] > th ? 1 : 0;
        return s;
    };
    const thW = wet.length ? bisect((th) => cellsOf(wetAt(th), middles, riverS).reduce((n, v) => n + v, 0), target.water, -400, 400) : 900;
    const waterS = wetAt(thW);

    // --- Land: the dry terrain that is not the middle ground: a feature, big regions in from the sides, patches.
    const dryS = Uint8Array.from(waterS, v => (v ? 0 : 1));
    const dry = [];
    // The plan in cells first: the feature's, the patches', one or two big regions'. Then the biggest of them is
    // made at least `RECIPE.big.least` six-Token regions (ruling 2's region, built in rather than left to a retry),
    // taken from the patches, then the second big region, then the feature.
    const total = target[land];
    const heart = feature === 'stone_heart' && land === 'stone';
    const ridge = feature === 'ridge' && land === 'stone';
    let featureCells = heart ? Math.round(total * r.between(...RECIPE.heart.share))
        : ridge ? Math.round(total * r.between(...RECIPE.ridge.share)) : 0;
    let patchCells = Math.round((total - featureCells) * r.between(...RECIPE.patches.share));
    const two = total / NC > RECIPE.big.secondAbove || r.next() < RECIPE.big.secondOdds;
    const firstShare = r.between(...RECIPE.big.firstOfTwo);
    let bigs = two ? [Math.round((total - featureCells - patchCells) * firstShare)] : [total - featureCells - patchCells];
    if (two) bigs.push(total - featureCells - patchCells - bigs[0]);
    const least = Math.ceil(RECIPE.big.least * REGION_CELLS);
    if (Math.max(featureCells, bigs[0]) < least) {
        let need = least - bigs[0];
        const take = (have) => {
            const t = Math.min(have, need);
            need -= t;
            return have - t;
        };
        patchCells = take(patchCells);
        if (bigs.length > 1) bigs[1] = take(bigs[1]);
        featureCells = take(featureCells);
        bigs[0] = least - need;
        notes.push('biggest region raised');
    }
    bigs = bigs.filter(c => c >= RECIPE.patches.least);
    if (heart) {
        const c = featureCells;
        const rad = Math.sqrt(c * cellArea / (Math.PI * 1.35));
        const at = spotFor(r, rad, (x, y) => waterS[Math.floor(y / STEP) * NX + Math.floor(x / STEP)] === 0, { near: RECIPE.heart.near });
        dry.push({ piece: blobAt(r, c, at[0], at[1], 2, 0.35), cells: c, role: 'heart' });
        notes.push('stone heart');
    } else if (ridge) {
        const c = featureCells;
        // Across the mat the long way or the short, a little off the middle.
        const longWay = r.next() < RECIPE.ridge.longWay;
        const off = r.between(-RECIPE.ridge.off, RECIPE.ridge.off);
        const ctrl = [];
        const n = 6;
        for (let k = 0; k <= n; k++) {
            const t = k / n;
            const wob = r.between(-1, 1) * 90;
            ctrl.push(longWay ? [-60 + t * (MAT.w + 120), MAT.h * (0.5 + off) + wob + (t - 0.5) * r.between(-200, 200)]
                : [MAT.w * (0.5 + off) + wob + (t - 0.5) * r.between(-260, 260), -60 + t * (MAT.h + 120)]);
        }
        const pts = chaikin(ctrl, 4);
        let len = 0;
        for (let k = 1; k < pts.length; k++) len += dist(pts[k][0], pts[k][1], pts[k - 1][0], pts[k - 1][1]);
        const hw = Math.max(RECIPE.ridge.hwLeast, c * cellArea / (2 * len));
        const widthNoise = noiseLayer(hash32(salt, 77, 0x2545f491), 260, BOX);
        const hws = pts.map(([x, y]) => hw * (0.6 + 0.8 * widthNoise(x, y)));
        const piece = band(pts, hws);
        dry.push({ piece, cells: c, role: 'ridge' });
        notes.push('ridge band');
    }
    // A big region comes in where its way in is dry: a few places tried, the first with no water on three probe
    // lines in from the side (its middle and either side, a probe every 16 units), else the driest. Water across its
    // way in (a river most of all) would cut it in two. Islands only in a region big enough to keep a six-Token
    // piece round them.
    const isDry = (x, y) => waterS[clamp(Math.floor(y / STEP), 0, NY - 1) * NX + clamp(Math.floor(x / STEP), 0, NX - 1)] === 0;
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
    {
        let left = patchCells;
        const count = r.int(RECIPE.patches.count[0], RECIPE.patches.count[1]);
        for (let k = 0; k < count && left >= RECIPE.patches.least; k++) {
            const c = k === count - 1 ? left : Math.max(RECIPE.patches.least, Math.round(left * r.between(0.25, 0.55)));
            const rad = Math.sqrt(c * cellArea / Math.PI);
            const at = spotFor(r, rad, (x, y) => {
                const p = clamp(Math.floor(y / STEP), 0, NY - 1) * NX + clamp(Math.floor(x / STEP), 0, NX - 1);
                return waterS[p] === 0 && !dry.some(d => d.piece.base(x, y, { x: 0, y: 0 }) > -(rad + 90));
            }, { inset: 1.2 });
            dry.push({ piece: blobAt(r, c, at[0], at[1], r.next() < 0.5 ? 1 : 0), cells: c, role: 'patch' });
            left -= c;
        }
    }
    const dryFields = dry.map(d => {
        const f = pieceField(d.piece, kitL, r);
        return { f, theta: sizePiece(f, d.cells, dryS) };
    });
    const landF = new Float32Array(NS).fill(-1e9);
    for (const { f, theta } of dryFields) for (let p = 0; p < NS; p++) if (f[p] - theta > landF[p]) landF[p] = f[p] - theta;

    return { r, notes, land, target, waterS, riverS, middles, landF, wetAt, plan: dry.map(d => [d.role, d.cells]) };
}

/** The sample map from the water and land samples: 0 grass, 1 stone, 2 water. */
function samplesOf(ground, land, waterS, landS) {
    const out = new Uint8Array(NS);
    const g = ID[ground];
    const l = ID[land];
    for (let p = 0; p < NS; p++) out[p] = waterS[p] ? W : landS[p] ? l : g;
    return out;
}

/** Specks under `least` cells (as samples) take the terrain most of their rim is. */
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
            const nb = [i > 0 ? p - 1 : -1, i < NX - 1 ? p + 1 : -1, j > 0 ? p - NX : -1, j < NY - 1 ? p + NX : -1];
            for (const q of nb) {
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

/** Cells from samples: water at half (a quarter on a river's middle line), then the land at half, else the ground. */
function cellsFromSamples(map, ground, land, middles) {
    const counts = new Uint8Array(NC * 3);
    for (let p = 0; p < NS; p++) counts[cellOfSample[p] * 3 + map[p]]++;
    const out = new Uint8Array(NC);
    const l = ID[land];
    const g = ID[ground];
    for (let c = 0; c < NC; c++) {
        const w = counts[c * 3 + W];
        if (w >= HALF || (middles[c] && w >= SAMPLES * SAMPLES / 4)) out[c] = W;
        else if (counts[c * 3 + l] >= HALF) out[c] = l;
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
        // Token centres on cell centres, at least 128 apart, greedily in reading order: a floor on what fits.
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
            const x = (i + 0.5) * CELL;
            const y = (j + 0.5) * CELL;
            const ex = (x - MAT.w / 2) / (MAT.w / 2) - tx;
            const ey = (y - MAT.h / 2) / (MAT.h / 2) - ty;
            const score = ex * ex + ey * ey;
            if (dry && score < bestScore) {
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
 * redraws the shapes but keeps the place's shares. Each attempt is fitted, cleaned, then fixed up (refitted to the
 * cells it missed) up to `RECIPE.fixups` times before it is given up for the next.
 */
export function makeMat(biomeId, seed, styleId) {
    const biome = BIOMES[biomeId];
    const style = STYLES[styleId];
    const place = rng(hash32(seed, 0x5eed, 0x68e31da4));
    const targets = rollShares(biome, place);
    const feature = pickFeature(biome, targets, place);
    let fixups = 0;
    let last = null;
    let firstFails = null;
    for (let attempt = 0; attempt <= RECIPE.retries; attempt++) {
        const L = layoutOnce(biome, targets, feature, style, hash32(seed, attempt, 0x6a09e667));
        let want = L.target[L.land];
        let wantW = L.target.water;
        let result = null;
        for (let round = 0; round <= RECIPE.fixups; round++) {
            const waterS = round === 0 ? L.waterS : L.wetAt(bisect((th) => cellsOf(L.wetAt(th), L.middles, L.riverS).reduce((n, v) => n + v, 0), wantW, -400, 400));
            const thL = bisect((th) => {
                const s = new Uint8Array(NS);
                for (let p = 0; p < NS; p++) s[p] = !waterS[p] && L.landF[p] > th ? 1 : 0;
                const c = cellsOf(s);
                const wc = cellsOf(waterS, L.middles, L.riverS);
                let n = 0;
                for (let k = 0; k < NC; k++) if (c[k] && !wc[k]) n++;
                return n;
            }, want, -500, 500);
            const landS = new Uint8Array(NS);
            for (let p = 0; p < NS; p++) landS[p] = !waterS[p] && L.landF[p] > thL ? 1 : 0;
            const map = samplesOf(biome.ground, L.land, waterS, landS);
            const cleaned = cleanSpecks(map, RECIPE.speck * SAMPLES * SAMPLES);
            const cells = cellsFromSamples(map, biome.ground, L.land, L.middles);
            const counts = countCells(cells);
            const regions = regionsOf(cells);
            const hall = placeHall(cells, L.r);
            const fails = judge(biome, counts, regions, hall);
            result = { map, cells, counts, regions, hall, fails, cleaned };
            if (firstFails === null) firstFails = fails;
            if (process.env.R1_DEBUG) console.log(attempt, round, JSON.stringify(counts), JSON.stringify(regions), fails.join('; '), L.notes.join(', '), 'plan', JSON.stringify(L.plan));
            if (!fails.length) break;
            if (round === RECIPE.fixups) break;
            // Refitting moves only the shares: a region split in two or a Hall with nowhere to stand needs new shapes.
            if (fails.every(f => f.includes('6-Token') || f.includes('Hall'))) break;
            // Fix-up: aim off by what the cleaning and the cells took, then fit again.
            fixups++;
            want += L.target[L.land] - counts[L.land];
            wantW += L.target.water - counts.water;
        }
        last = { ...result, attempt, notes: L.notes, land: L.land };
        if (!result.fails.length) break;
    }
    const pct = (t) => Math.round(1000 * last.counts[t] / NC) / 10;
    return {
        biome: biomeId, seed, style: styleId, feature,
        targets: { grass: +targets.grass.toFixed(1), stone: +targets.stone.toFixed(1), water: +targets.water.toFixed(1) },
        shares: { grass: pct('grass'), stone: pct('stone'), water: pct('water') },
        regions: last.regions, hall: last.hall, fails: last.fails, ok: last.fails.length === 0,
        retries: last.attempt, fixups, firstFails, notes: last.notes, cleaned: last.cleaned,
        cols: COLS, rows: ROWS, nx: NX, ny: NY, step: STEP,
        cells: Array.from(last.cells).join(''), samples: Array.from(last.map).join('')
    };
}

// ---------------------------------------------------------------------------------------------

/**
 * `--stats N`: every biome and style over N seeds (1000 on), the samples not kept: how often a mat met the rulings
 * at once, after fix-ups, after retries, or not at all; why the first try missed; the measured shares against the
 * table.
 */
function stats(n) {
    const t0 = Date.now();
    const lines = [];
    for (const styleId of Object.keys(STYLES)) {
        for (const biomeId of Object.keys(BIOMES)) {
            const tally = { first: 0, fixed: 0, retried: 0, failed: 0 };
            const why = {};
            const sum = { grass: [], stone: [], water: [] };
            const smallest = { grass: Infinity, stone: Infinity, water: Infinity };
            for (let k = 0; k < n; k++) {
                const m = makeMat(biomeId, 1000 + k, styleId);
                if (!m.ok) tally.failed++;
                else if (m.retries) tally.retried++;
                else if (m.fixups) tally.fixed++;
                else tally.first++;
                for (const f of m.firstFails) why[f] = (why[f] || 0) + 1;
                for (const t of NAME) {
                    sum[t].push(m.shares[t]);
                    smallest[t] = Math.min(smallest[t], m.regions[t].largest);
                }
            }
            const span = (t) => {
                const v = sum[t];
                const mean = v.reduce((a, b) => a + b, 0) / v.length;
                return `${t} ${mean.toFixed(1)} [${Math.min(...v)}-${Math.max(...v)}] (table ${BIOMES[biomeId][t].join('-')}, least big region ${smallest[t]} cells)`;
            };
            const whyText = Object.entries(why).sort((a, b) => b[1] - a[1]).map(([f, c]) => `${f} x${c}`).join('; ') || 'none';
            lines.push(`${styleId} ${biomeId.padEnd(8)} first ${tally.first}, fix-up ${tally.fixed}, retry ${tally.retried}, failed ${tally.failed} of ${n}`
                + `\n    ${span('grass')}\n    ${span('stone')}\n    ${span('water')}\n    first-try misses: ${whyText}`);
            console.log(lines[lines.length - 1]);
        }
    }
    console.log(`${n * 15} mats in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

if (process.argv[1] && process.argv[1].endsWith('round1.mjs') && process.argv[2] === '--stats') {
    stats(Number(process.argv[3]) || 100);
} else if (process.argv[1] && process.argv[1].endsWith('round1.mjs')) {
    const out = process.argv[2];
    if (!out) throw new Error('usage: node round1.mjs <out.json>  |  node round1.mjs --stats <seeds>');
    const only = process.argv[3] ? process.argv[3].split(',') : null;
    const mats = [];
    const t0 = Date.now();
    for (const styleId of Object.keys(STYLES)) {
        for (const biomeId of Object.keys(BIOMES)) {
            if (only && !only.includes(biomeId)) continue;
            for (const seed of SEEDS) {
                const m = makeMat(biomeId, seed, styleId);
                mats.push(m);
                const s = m.shares;
                console.log(`${styleId} ${biomeId.padEnd(8)} ${seed}  G${s.grass} S${s.stone} W${s.water}  ${m.feature.padEnd(11)} retries ${m.retries} fixups ${m.fixups} ${m.ok ? 'ok' : 'FAIL ' + m.fails.join('; ')}  [${m.notes.join(', ')}]`);
            }
        }
    }
    writeFileSync(out, JSON.stringify({ dials: { REGION_CELLS, NC }, styles: STYLES, mats }));
    console.log(`wrote ${mats.length} mats in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
