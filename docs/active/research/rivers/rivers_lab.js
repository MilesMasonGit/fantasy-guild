// Rivers research: the options' rivers, made from a place the game has made (GroundMaker.makeGround's result).
// Research only; nothing here is imported by the game. Every map step keeps to the game's determinism rules
// (+ - x / and sqrt, min, max, abs, floor; the game's hash noise and seeded generator), so a pick can be ported.
//
//   A  today: the fine map and the rivers' record exactly as Layout.shareGround stores them.
//   B  the owner's idea: the river laid into the fine map as ordinary water, its banks wandering like the lakes'
//      (the same kind of noise, scaled to the river's width), drawn by the lakes' own path; no record, no bars.
//   C  B with a river's character: mouths that widen where it meets a lake or the sea, a small delta with sand
//      banks at the sea, pools and narrows, now and then an island it parts round, and gravel or sand on the
//      inside of its bends laid as ground in the fine map rather than stamped.
//   D  the record kept, softened: its course re-stored densely with each bank's wander baked in, the river also
//      laid into the fine map as water so the river and the lakes share one field (the join), its bars kept.
import { readWater, noiseLayer, noiseAt, hash32 } from '../../../../src/systems/atlas/WaterShapes.js';
import { fineCodesOf, freshCode, FINE, FINE_LEGEND } from '../../../../src/systems/atlas/FineGround.js';
import { squaredDistanceOn, CODE } from '../../../../src/systems/atlas/GroundMaker.js';
import { mulberry32 } from '../../../../src/systems/atlas/seededRandom.js';
import { WATER_FORM } from '../../../../src/config/groundRecipe.js';

/** Drawing-only land words the options add to the fine map (bars, delta banks), after the game's five. */
export const EXTRA = Object.freeze({ SAND: FINE_LEGEND.length, GRAVEL: FINE_LEGEND.length + 1 });
export const LAB_LEGEND = Object.freeze([...FINE_LEGEND, 'sand', 'gravel']);

const OUT = -1e9;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/**
 * The dials, one place for every option (mat units; amplitudes as shares of the river's local half-width unless
 * said). `bank` is the wander each bank takes: style B's finest octaves, scaled to the river rather than to a lake.
 */
export const DIALS = Object.freeze({
    spacing: 8,
    B: Object.freeze({ width: [150, 0.7], octaves: [[64, 0.55], [32, 0.22]], least: 16 }),
    C: Object.freeze({
        width: [150, 0.95], octaves: [[64, 0.55], [32, 0.22]], least: 14,
        mouth: Object.freeze({ lake: [170, 1.25], sea: [260, 2.3], join: [100, 0.7], into: 0.35 }),
        delta: Object.freeze({ banks: [1, 2], along: [0.2, 0.7], len: 0.24, wide: 0.3 }),
        pools: Object.freeze({ every: 1100, r: [1.7, 2.2], islandFrom: 70, island: 0.42, odds: 0.6, clear: 260 }),
        bars: Object.freeze({ reach: 70, from: 0.07, span: 0.3, out: [0.3, 1.05], cell: 40 })
    }),
    D: Object.freeze({ spacing: 12, width: [150, 0.7], octaves: [[64, 0.5], [28, 0.22]], least: 16 })
});

// ---------------------------------------------------------------------------------------------
// The course: a stored river's points, resampled every few units with the half-width eased between them.

/** Each river of a record as dense points `{x, y, h, s}` (s the length along it), every `spacing` units. */
export function coursesOf(record, spacing = DIALS.spacing) {
    const read = readWater(record);
    if (!read) return [];
    const out = [];
    for (const shape of read.shapes) {
        if (shape.k !== 'river') continue;
        const pts = shape.points;
        const hs = shape.h || pts.map((_, k) => shape.w[0] + (shape.w[1] - shape.w[0]) * k / Math.max(1, pts.length - 1));
        const dense = [];
        let s = 0;
        for (let k = 0; k + 1 < pts.length; k++) {
            const [ax, ay] = pts[k];
            const [bx, by] = pts[k + 1];
            const len = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
            const n = Math.max(1, Math.ceil(len / spacing));
            for (let q = 0; q < n; q++) {
                const t = q / n;
                dense.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t, h: hs[k] + (hs[k + 1] - hs[k]) * t, s: s + len * t });
            }
            s += len;
        }
        const [lx, ly] = pts[pts.length - 1];
        dense.push({ x: lx, y: ly, h: hs[hs.length - 1], s });
        out.push(dense);
    }
    return out;
}

/** The unit normal (left of the flow) at each point, from its neighbours. */
function normalsOf(c) {
    return c.map((p, i) => {
        const a = c[Math.max(0, i - 1)];
        const b = c[Math.min(c.length - 1, i + 1)];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const l = Math.sqrt(dx * dx + dy * dy) || 1;
        return [-dy / l, dx / l];
    });
}

/** Each point's turn (the cross product of the headings `reach` before and after it): its sign is the bend's inside. */
function turnsOf(c, reach) {
    const m = c.length;
    const heading = (k, dir) => {
        let j = k;
        while (j + dir >= 0 && j + dir < m && Math.abs(c[j + dir].s - c[k].s) < reach) j += dir;
        const a = dir < 0 ? c[j] : c[k];
        const b = dir < 0 ? c[k] : c[j];
        const l = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)) || 1;
        return [(b.x - a.x) / l, (b.y - a.y) / l];
    };
    const out = new Float64Array(m);
    for (let k = 0; k < m; k++) {
        const [hx0, hy0] = heading(k, -1);
        const [hx1, hy1] = heading(k, 1);
        out[k] = hx0 * hy1 - hy0 * hx1;
    }
    return out;
}

// ---------------------------------------------------------------------------------------------
// A river's field on the fine lattice (8 units): above 0 in the water, about the distance to its bank.

/**
 * The field of dense courses over the made mat's samples: each sample's nearest point of the course (its
 * half-width `h` there, eased along the segment), then `h × (1 + width noise) - distance + bank noise`, never
 * narrower than `least` either side. `seg`/`which` say which course and segment is nearest, for the bars.
 */
function courseField(made, courses, dial, salt) {
    const { nx, ny, step } = made;
    const n = nx * ny;
    const f = new Float32Array(n).fill(OUT);
    const near = new Float64Array(n).fill(Infinity);
    const seg = new Int32Array(n).fill(-1);
    const which = new Int16Array(n).fill(-1);
    const hw = new Float32Array(n);
    const box = { x0: -400, y0: -400, x1: made.mat.w + 400, y1: made.mat.h + 400 };
    const widthN = noiseLayer(hash32(salt, 1, 0x2545f491), dial.width[0], box);
    const oct = dial.octaves.map(([cell, amp], k) => [noiseLayer(hash32(salt, 10 + k, 0x2545f491), cell, box), amp]);
    let reachK = 1 + dial.width[1] / 2;
    for (const [, a] of oct) reachK += a / 2;
    courses.forEach((c, ci) => {
        for (let k = 0; k + 1 < c.length; k++) {
            const a = c[k];
            const b = c[k + 1];
            const reach = Math.max(a.h, b.h) * reachK + 24;
            const i0 = Math.max(0, Math.ceil((Math.min(a.x, b.x) - reach - step / 2) / step));
            const i1 = Math.min(nx - 1, Math.floor((Math.max(a.x, b.x) + reach - step / 2) / step));
            const j0 = Math.max(0, Math.ceil((Math.min(a.y, b.y) - reach - step / 2) / step));
            const j1 = Math.min(ny - 1, Math.floor((Math.max(a.y, b.y) + reach - step / 2) / step));
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const L2 = dx * dx + dy * dy;
            for (let j = j0; j <= j1; j++) {
                const y = step / 2 + j * step;
                for (let i = i0; i <= i1; i++) {
                    const x = step / 2 + i * step;
                    let t = L2 > 0 ? ((x - a.x) * dx + (y - a.y) * dy) / L2 : 0;
                    t = clamp(t, 0, 1);
                    const ex = x - (a.x + dx * t);
                    const ey = y - (a.y + dy * t);
                    const d2 = ex * ex + ey * ey;
                    const h = a.h + (b.h - a.h) * t;
                    if (d2 >= reach * reach) continue;
                    const p = j * nx + i;
                    // The nearest in units of its own width, so a wide stretch wins near a narrow one (a join).
                    const score = Math.sqrt(d2) - h;
                    if (score < near[p]) {
                        near[p] = score;
                        seg[p] = k;
                        which[p] = ci;
                        hw[p] = h;
                    }
                }
            }
        }
    });
    for (let p = 0; p < n; p++) {
        if (seg[p] < 0) continue;
        const i = p % nx;
        const j = (p - i) / nx;
        const x = step / 2 + i * step;
        const y = step / 2 + j * step;
        const h = hw[p];
        const d = near[p] + h;
        let v = h * (1 + (widthN(x, y) - 0.5) * dial.width[1]) - d;
        for (const [layer, amp] of oct) v += (layer(x, y) - 0.5) * amp * h;
        const least = dial.least - d;
        f[p] = v > least ? v : least;
    }
    return { f, seg, which, hw };
}

// ---------------------------------------------------------------------------------------------
// Laying water into a made mat's samples, and the fine codes from them.

/** The nearest land code (grass or stone) for every sample, the first reached winning (as `fineCodesOf`). */
function nearestLand(made, samples) {
    const { nx, ny } = made;
    const n = nx * ny;
    const out = new Uint8Array(n).fill(255);
    const queue = [];
    for (let p = 0; p < n; p++) if (samples[p] !== CODE.WATER) { out[p] = samples[p]; queue.push(p); }
    for (let head = 0; head < queue.length; head++) {
        const p = queue[head];
        const i = p % nx;
        const j = (p - i) / nx;
        for (let dj = -1; dj <= 1; dj++) {
            for (let di = -1; di <= 1; di++) {
                const ii = i + di;
                const jj = j + dj;
                if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
                const q = jj * nx + ii;
                if (out[q] !== 255) continue;
                out[q] = out[p];
                queue.push(q);
            }
        }
    }
    return out;
}

/** The water that is not only a river's (the made mat's final samples, its rivers' own taken out), once per mat. */
const bodies = new WeakMap();
export function bodyWater(made) {
    if (!bodies.has(made)) bodies.set(made, Uint8Array.from(made.samples, (v, p) => (v === CODE.WATER && !(made.riverS[p] && !made.bodyS[p]) ? 1 : 0)));
    return bodies.get(made);
}

/**
 * The fine codes with `riverWet` laid in as water beside the water bodies (`body`, {@link bodyWater} by default): a
 * river sample the new river leaves dry takes the nearest land. `kind`: 'fresh' keeps every river fresh water (the
 * sea stays as today's fine map has it); 'auto' lets the game's own rule decide (the sea is the largest water
 * touching the mat's edge, so a river running into the sea becomes the sea's water).
 */
function codesWith(made, recipe, riverWet, kind, body = bodyWater(made), keep = null) {
    const n = made.nx * made.ny;
    const withSea = recipe.form === WATER_FORM.SEA;
    const fresh = freshCode(recipe.form === WATER_FORM.SPRINGS);
    const samples = made.samples.slice();
    const land = nearestLand(made, made.samples);
    const wet = new Uint8Array(n);
    for (let p = 0; p < n; p++) {
        wet[p] = body[p] || riverWet[p] ? 1 : 0;
        samples[p] = wet[p] ? CODE.WATER : (samples[p] === CODE.WATER ? land[p] : samples[p]);
    }
    // As the game's own cleaning does after the river is laid (specks under four cells take their rim's terrain):
    // a sliver of land the new river leaves inside the water is water.
    for (const p of landSpecks(made, samples, SPECK, keep)) { samples[p] = CODE.WATER; wet[p] = 1; }
    // And a spit of today's river the new one leaves as land beside the water (laid before the game's two-cell rule,
    // as a port would lay it, nothing that thin would survive): it goes to the water round it.
    for (let pass = 0; pass < 3; pass++) {
        const flip = [];
        for (let p = 0; p < n; p++) {
            if (wet[p] || (keep && keep[p]) || !(made.riverS[p] && !body[p])) continue;
            const i = p % made.nx;
            const j = (p - i) / made.nx;
            let w = 0;
            for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
                const ii = i + di;
                const jj = j + dj;
                if ((di || dj) && ii >= 0 && jj >= 0 && ii < made.nx && jj < made.ny && wet[jj * made.nx + ii]) w++;
            }
            if (w >= 4) flip.push(p);
        }
        for (const p of flip) { samples[p] = CODE.WATER; wet[p] = 1; }
    }
    if (kind === 'auto') return fineCodesOf({ ...made, samples, riverS: new Uint8Array(n), bodyS: wet }, { withSea, fresh });
    // Fresh: today's sea (from the bodies alone), every other water fresh.
    const today = fineCodesOf(made, { withSea, fresh });
    const out = new Uint8Array(n);
    for (let p = 0; p < n; p++) {
        if (!wet[p]) out[p] = samples[p] === CODE.STONE ? FINE.STONE : FINE.GRASS;
        else out[p] = today[p] === FINE.SEA && body[p] ? FINE.SEA : fresh;
    }
    return out;
}

/** The game's speck size: four cells of sixteen samples (`RECIPE.speck`). */
const SPECK = 64;

/** The samples of each piece of land under `least` samples that touches neither the mat's edge nor a `keep` sample. */
function landSpecks(made, samples, least, keep) {
    const { nx, ny } = made;
    const n = nx * ny;
    const seen = new Uint8Array(n);
    const out = [];
    for (let start = 0; start < n; start++) {
        if (seen[start] || samples[start] === CODE.WATER) continue;
        const members = [];
        const stack = [start];
        seen[start] = 1;
        let open = false;
        while (stack.length) {
            const p = stack.pop();
            members.push(p);
            const i = p % nx;
            const j = (p - i) / nx;
            if (i === 0 || j === 0 || i === nx - 1 || j === ny - 1 || (keep && keep[p])) open = true;
            for (const q of [i > 0 ? p - 1 : -1, i < nx - 1 ? p + 1 : -1, j > 0 ? p - nx : -1, j < ny - 1 ? p + nx : -1]) {
                if (q >= 0 && !seen[q] && samples[q] !== CODE.WATER) { seen[q] = 1; stack.push(q); }
            }
        }
        if (!open && members.length < least) out.push(...members);
    }
    return out;
}

/**
 * A course stopped where it runs into the sea (a little way in kept): a stored river on the coast runs on across the
 * sea to the mat's edge, and today its field there draws a streak of lake water in the sea.
 */
export function trimAtSea(c, made, seaCodes, into = 40) {
    // Off the mat a point reads the edge sample nearest it (`sampleAt` clamps).
    const inSea = (p) => seaCodes[sampleAt(made, p.x, p.y)] === FINE.SEA;
    const m = c.length;
    if (!m || inSea(c[0]) === inSea(c[m - 1])) return c;
    const fromEnd = inSea(c[0]);
    const order = fromEnd ? c.slice().reverse() : c;
    const k = order.findIndex(inSea);
    if (k < 0) return c;
    const s0 = order[k].s;
    let last = k;
    while (last + 1 < m && Math.abs(order[last + 1].s - s0) <= into) last++;
    const kept = order.slice(0, last + 1);
    return fromEnd ? kept.reverse() : kept;
}

/** The 32-unit cells' water share from samples (water at half a cell's 16, or a quarter on a river's middle line). */
export function waterShare(made, isWet) {
    const { nx, ny, cols, rows, middles } = made;
    const per = nx / cols;
    const count = new Uint16Array(cols * rows);
    for (let p = 0; p < nx * ny; p++) {
        if (!isWet(p)) continue;
        const i = p % nx;
        const j = (p - i) / nx;
        count[Math.floor(j / per) * cols + Math.floor(i / per)]++;
    }
    let wet = 0;
    for (let c = 0; c < cols * rows; c++) if (count[c] >= per * per / 2 || (middles[c] && count[c] >= per * per / 4)) wet++;
    return wet / (cols * rows);
}

// ---------------------------------------------------------------------------------------------
// The options

/** A: today, as `Layout.shareGround` stores it. */
export function optionA(made, recipe) {
    const codes = fineCodesOf(made, { withSea: recipe.form === WATER_FORM.SEA, fresh: freshCode(recipe.form === WATER_FORM.SPRINGS) });
    return { codes, legend: [...FINE_LEGEND], rivers: made.rivers ? JSON.parse(JSON.stringify(made.rivers)) : null, joined: false };
}

/** B: the river as ordinary water in the fine map. */
export function optionB(made, recipe, { kind = 'auto' } = {}) {
    if (!made.rivers) return { ...optionA(made, recipe), joined: true };
    const sea = optionA(made, recipe).codes;
    const courses = coursesOf(made.rivers).map(c => trimAtSea(c, made, sea));
    const { f } = courseField(made, courses, DIALS.B, made.rivers.salt >>> 0);
    const wet = Uint8Array.from(f, v => (v > 0 ? 1 : 0));
    return { codes: codesWith(made, recipe, wet, kind), legend: [...FINE_LEGEND], rivers: null, joined: true, riverWet: wet };
}

/** The sample under a point. */
function sampleAt(made, x, y) {
    const i = clamp(Math.floor(x / made.step), 0, made.nx - 1);
    const j = clamp(Math.floor(y / made.step), 0, made.ny - 1);
    return j * made.nx + i;
}

/**
 * C: B with a river's character. The course's half-widths are reshaped before the field is laid (mouths, pools),
 * then islands and bars are cut into the codes.
 */
export function optionC(made, recipe, { kind = 'auto' } = {}) {
    if (!made.rivers) return { ...optionA(made, recipe), joined: true };
    const D = DIALS.C;
    const salt = made.rivers.salt >>> 0;
    const r = mulberry32(hash32(salt, 0xc, 0x68e31da4));
    const seaCodes = optionA(made, recipe).codes;
    const body = bodyWater(made);
    const courses = coursesOf(made.rivers).map(c => trimAtSea(c, made, seaCodes));
    const holes = [];
    const deltaBanks = [];
    const allPts = courses.map(c => c.map(p => ({ ...p })));
    courses.forEach((c, ci) => {
        const m = c.length;
        const inBody = c.map(p => (p.x >= 0 && p.y >= 0 && p.x < made.mat.w && p.y < made.mat.h ? body[sampleAt(made, p.x, p.y)] : 0));
        const isSea = c.map(p => (p.x >= 0 && p.y >= 0 && p.x < made.mat.w && p.y < made.mat.h ? seaCodes[sampleAt(made, p.x, p.y)] === FINE.SEA : false));
        const factor = new Float64Array(m).fill(1);
        const flare = (at, dir, [L, F]) => {
            // Widen the dry side (`dir` steps away from the water) over L units, and a little into the water.
            const s0 = c[at].s;
            for (let k = at; k >= 0 && k < m; k += dir) {
                const d = Math.abs(c[k].s - s0);
                if (d > L) break;
                const t = 1 - d / L;
                factor[k] = Math.max(factor[k], 1 + F * t * t);
            }
            for (let k = at - dir; k >= 0 && k < m; k -= dir) {
                const d = Math.abs(c[k].s - s0);
                if (d > L * D.mouth.into) break;
                const t = 1 - d / (L * D.mouth.into);
                factor[k] = Math.max(factor[k], 1 + F * t);
            }
        };
        const mouths = [];
        for (let k = 1; k < m; k++) {
            if (inBody[k] === inBody[k - 1]) continue;
            // k-1 → k crosses a shore: the dry point is the one not in the body.
            const dry = inBody[k] ? k - 1 : k;
            const dir = inBody[k] ? -1 : 1;
            const sea = isSea[inBody[k] ? k : k - 1];
            mouths.push({ at: dry, dir, sea });
            flare(dry, dir, sea ? D.mouth.sea : D.mouth.lake);
        }
        // A stream's end on another river: a small fan where it joins.
        for (const [end, dir] of [[0, 1], [m - 1, -1]]) {
            const p = c[end];
            const onOther = courses.some((o, oi) => oi !== ci && o.some(q => (q.x - p.x) * (q.x - p.x) + (q.y - p.y) * (q.y - p.y) < (q.h + p.h) * (q.h + p.h)));
            if (onOther) flare(end, dir, D.mouth.join);
        }
        // Pools and narrows: a pool every so far along a long river, away from its mouths and ends.
        const len = c[m - 1].s;
        const pools = Math.floor(len / D.pools.every) + (r() < D.pools.odds ? 1 : 0);
        for (let q = 0; q < pools; q++) {
            const s = len * (0.2 + 0.6 * r());
            const k = c.findIndex(p => p.s >= s);
            if (k < 0 || inBody[k] || mouths.some(mo => Math.abs(c[mo.at].s - s) < D.pools.clear)) continue;
            const p = c[k];
            // Not where another river joins or runs near: a pool there swallows the join.
            const nearOther = courses.some((o, oi) => oi !== ci && o.some(q => (q.x - p.x) * (q.x - p.x) + (q.y - p.y) * (q.y - p.y) < D.pools.clear * D.pools.clear));
            if (nearOther) continue;
            const rp = p.h * (D.pools.r[0] + (D.pools.r[1] - D.pools.r[0]) * r());
            holes.push({ pool: true, x: p.x, y: p.y, r: rp });
            if (rp >= D.pools.islandFrom && r() < 0.7) {
                // An island long the way the river runs, a little to one side: the river parts round it.
                const [nx0, ny0] = normalsOf(c)[k];
                const off = (r() - 0.5) * 0.3 * rp;
                deltaBanks.push({ x: p.x + nx0 * off, y: p.y + ny0 * off, ux: ny0, uy: -nx0, a: rp * 0.85, b: rp * D.pools.island, kind: 1 });
            }
        }
        // A delta at the sea: one or two banks of sand in the widened mouth, long the way the river runs.
        const nrms = normalsOf(c);
        for (const mo of mouths) {
            if (!mo.sea) continue;
            const L = D.mouth.sea[0];
            const banks = D.delta.banks[0] + Math.floor(r() * (D.delta.banks[1] - D.delta.banks[0] + 1));
            for (let b = 0; b < banks; b++) {
                const along = L * (D.delta.along[0] + (D.delta.along[1] - D.delta.along[0]) * r());
                let k = mo.at;
                while (k >= 0 && k < m && Math.abs(c[k].s - c[mo.at].s) < along) k += mo.dir;
                k = clamp(k, 0, m - 1);
                const p = c[k];
                const hwHere = p.h * factor[k];
                const side = banks === 1 ? (r() - 0.5) * 0.4 : (b === 0 ? -0.38 : 0.38);
                const [nx0, ny0] = nrms[k];
                deltaBanks.push({ x: p.x + nx0 * side * hwHere, y: p.y + ny0 * side * hwHere, ux: ny0, uy: -nx0, a: L * D.delta.len, b: hwHere * D.delta.wide, kind: 2 });
            }
        }
        allPts[ci] = c.map((p, k) => ({ ...p, h: p.h * factor[k] }));
    });
    const { f, seg, which, hw } = courseField(made, allPts, D, salt);
    const box = { x0: -400, y0: -400, x1: made.mat.w + 400, y1: made.mat.h + 400 };
    const holeN = noiseLayer(hash32(salt, 31, 0x2545f491), 48, box);
    const { nx, ny, step } = made;
    const n = nx * ny;
    const wet = new Uint8Array(n);
    const islandAt = new Uint8Array(n);
    for (let p = 0; p < n; p++) {
        const i = p % nx;
        const j = (p - i) / nx;
        const x = step / 2 + i * step;
        const y = step / 2 + j * step;
        let v = f[p];
        for (const h of holes) {
            const d = Math.sqrt((x - h.x) * (x - h.x) + (y - h.y) * (y - h.y));
            if (h.pool) v = Math.max(v, h.r - d + (holeN(x, y) - 0.5) * 0.5 * h.r);
        }
        for (const bnk of deltaBanks) {
            const u = ((x - bnk.x) * bnk.ux + (y - bnk.y) * bnk.uy) / bnk.a;
            const w = ((x - bnk.x) * -bnk.uy + (y - bnk.y) * bnk.ux) / bnk.b;
            if (Math.sqrt(u * u + w * w) + (holeN(x, y) - 0.5) * 0.5 < 1) { v = -1; islandAt[p] = bnk.kind; }
        }
        wet[p] = v > 0 ? 1 : 0;
        f[p] = v;
    }
    // Islands are land inside the water bodies too.
    const bodyLeft = body.map((v, p) => (islandAt[p] ? 0 : v));
    const codes = codesWith(made, recipe, wet, kind, bodyLeft, islandAt);
    const legend = [...LAB_LEGEND];
    const stoneMiddle = recipe.ground === 'stone';
    const coast = recipe.form === WATER_FORM.SEA;
    for (let p = 0; p < n; p++) {
        if (islandAt[p] === 2) codes[p] = coast ? FINE.STONE : EXTRA.SAND;
    }
    // Bars: land on the inside of a bend, out from the bank by a share of the river's width that grows with the
    // bend, broken by noise. Gravel where Stone fills the middle (a mountain), sand elsewhere; the Coast's own
    // Stone is its sand.
    const B = D.bars;
    const turns = allPts.map(c => turnsOf(c, B.reach));
    const barN = noiseLayer(hash32(salt, 41, 0x2545f491), B.cell, box);
    const barCode = coast ? FINE.STONE : stoneMiddle ? EXTRA.GRAVEL : EXTRA.SAND;
    for (let p = 0; p < n; p++) {
        if (wet[p] || seg[p] < 0 || codes[p] >= FINE.SEA && codes[p] <= FINE.SULPHUR) continue;
        const c = allPts[which[p]];
        const k = seg[p];
        const a = c[k];
        const b = c[Math.min(c.length - 1, k + 1)];
        const i = p % nx;
        const j = (p - i) / nx;
        const x = step / 2 + i * step;
        const y = step / 2 + j * step;
        const side = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
        const tt = turns[which[p]];
        const cv = (tt[k] + tt[Math.min(tt.length - 1, k + 1)]) / 2;
        const ac = cv < 0 ? -cv : cv;
        const strength = ac <= B.from ? 0 : ac >= B.from + B.span ? 1 : (ac - B.from) / B.span;
        if (!(strength > 0) || side * cv <= 0) continue;
        const out = -f[p];
        const reach = hw[p] * (B.out[0] + (B.out[1] - B.out[0]) * strength) * (0.45 + 1.1 * barN(x, y));
        if (out < reach) codes[p] = barCode;
    }
    return { codes, legend, rivers: null, joined: true, riverWet: wet, extras: { holes: holes.length, banks: deltaBanks.length } };
}

/**
 * D: the record kept and softened: its course re-stored every `spacing` units, each point's centre and half-width
 * carrying the two banks' own wander (left `h·W + eL`, right `h·W + eR`: the centre moves by half their difference,
 * the half-width is their mean), and the river laid into the fine map as water so its field is one with the lakes'.
 */
export function optionD(made, recipe) {
    if (!made.rivers) return { ...optionA(made, recipe), joined: true };
    const D = DIALS.D;
    const salt = made.rivers.salt >>> 0;
    const sea = optionA(made, recipe).codes;
    const courses = coursesOf(made.rivers, D.spacing).map(c => trimAtSea(c, made, sea));
    const shapes = [];
    courses.forEach((c, ci) => {
        const nrm = normalsOf(c);
        const sw = hash32(salt, 100 + ci, 0x2545f491);
        const p = [];
        const h = [];
        c.forEach((pt, k) => {
            const W = 1 + (noiseAt(pt.s, 0, D.width[0], sw) - 0.5) * D.width[1];
            let eL = 0;
            let eR = 0;
            D.octaves.forEach(([cell, amp], o) => {
                eL += (noiseAt(pt.s, 0, cell, hash32(sw, 2 * o + 1, 0x51ed270b)) - 0.5) * amp * pt.h;
                eR += (noiseAt(pt.s, 0, cell, hash32(sw, 2 * o + 2, 0x51ed270b)) - 0.5) * amp * pt.h;
            });
            const left = Math.max(D.least, pt.h * W + eL);
            const right = Math.max(D.least, pt.h * W + eR);
            const shift = (left - right) / 2;
            p.push(Math.round(pt.x + nrm[k][0] * shift), Math.round(pt.y + nrm[k][1] * shift));
            h.push(Math.max(D.least, Math.round((left + right) / 2)));
        });
        shapes.push({ k: 'river', p, w: [h[0], h[h.length - 1]], h });
    });
    const rivers = { ...made.rivers, shapes };
    // The river as water on the fine lattice, from the softened record itself (its own field at the samples).
    const own = courseField(made, coursesOf(rivers, D.spacing), { width: [150, 0], octaves: [], least: D.least }, salt).f;
    const wet = Uint8Array.from(own, v => (v > 0 ? 1 : 0));
    const codes = codesWith(made, recipe, wet, 'fresh');
    // The land nearer the river than any other water is handed to the record (its banks and bars), as today: the
    // fine map's share of the field there is dropped (`handOff`), so only the join is the fine map's.
    const { nx, ny } = made;
    const body = bodyWater(made);
    const isWet = (v) => v >= FINE.SEA && v <= FINE.SULPHUR;
    const toRiver = squaredDistanceOn(nx, ny, (p) => isWet(codes[p]) && !body[p]);
    const toBody = squaredDistanceOn(nx, ny, (p) => isWet(codes[p]) && body[p]);
    const handOff = new Uint8Array(nx * ny);
    for (let p = 0; p < nx * ny; p++) if (!isWet(codes[p]) && toRiver[p] < toBody[p] && toRiver[p] <= 36) handOff[p] = 1;
    return { codes, legend: [...FINE_LEGEND], rivers, joined: true, riverWet: wet, handOff };
}

// ---------------------------------------------------------------------------------------------
// The water's field over the fine map, joined: fresh water and the sea measured to the land, not to each other.

const STYLE_OF_CODE = [0, 0, 1, 2, 3, 0, 0];

/**
 * `FineGround.fineWaterField`, with one change for the joined options: a water sample's distance is to the nearest
 * land (any water counting as water), so where a river meets a lake or the sea no shore runs across it. Land samples
 * read as today's: below 0 by the distance to the nearest water, styled by the water nearest.
 */
export function joinedWaterField(cols, rows, cell, codes) {
    const n = cols * rows;
    const f = new Float64Array(n).fill(-1e6);
    const style = new Uint8Array(n);
    const lattice = { x0: cell / 2, y0: cell / 2, step: cell, nx: cols, ny: rows };
    const isWater = (v) => STYLE_OF_CODE[v] > 0;
    const toLand = squaredDistanceOn(cols, rows, (p) => !isWater(codes[p]));
    const present = new Set();
    for (let p = 0; p < n; p++) if (isWater(codes[p])) present.add(codes[p]);
    for (let p = 0; p < n; p++) if (isWater(codes[p])) { f[p] = Math.sqrt(toLand[p]) * cell - cell / 2; style[p] = STYLE_OF_CODE[codes[p]]; }
    for (const code of [...present].sort((a, b) => a - b)) {
        const toWater = squaredDistanceOn(cols, rows, (p) => codes[p] === code);
        for (let p = 0; p < n; p++) {
            if (isWater(codes[p])) continue;
            const v = cell / 2 - Math.sqrt(toWater[p]) * cell;
            if (v > f[p]) { f[p] = v; style[p] = STYLE_OF_CODE[code]; }
        }
    }
    return { f, style, lattice };
}
