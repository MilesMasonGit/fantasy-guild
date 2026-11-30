// a river laid into a place's ground as ordinary water: its course, its ragged banks, its mouths, pools and islands

import { noiseLayer, hash32 } from './WaterShapes.js';
import { mulberry32 } from './seededRandom.js';

/**
 * On a ground by the terrain shares (`GroundMaker`) a river is ordinary water in the place's samples, drawn by the
 * lakes' own path, so it meets a lake or the sea with no seam (the owner's pick from the rivers research, option C:
 * `docs/active/research/rivers/notes.md`, ported from `rivers_lab.js`). Its course is the game's own
 * (`WaterShapes.planWater`, winding as brief 370 picked); its banks wander with the lakes' kind of noise (edge
 * style B's finest octaves) scaled to the river's width rather than a lake's, never narrower than `least` either
 * side of its middle. The course is laid only over the land: where it enters a lake or the sea it runs a little
 * way in and stops, so it never cuts across an island or a bay of that water, and it never comes out of the sea.
 * Its character keeps it a river and never a long lake: mouths that widen, a small delta at the sea, pools and
 * narrows, now and then an island.
 *
 * ⚠️ Determinism, as the maker's: only + − × ÷ and sqrt (and min, max, abs, floor), the game's hash noise. No
 * trigonometry, `Math.hypot`, `**`, `Math.pow` or `Math.random`.
 */

const OUT = -1e9;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/**
 * Each river of a read record (`WaterShapes.readWater`) as dense points `{x, y, h, s}` every `spacing` units: `h`
 * its half-width eased between the stored points, `s` its length along the river.
 */
export function coursesOf(read, spacing) {
    const out = [];
    for (const shape of read?.shapes || []) {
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

/**
 * The stretches of a course over the land, as `{a, b, from, to, k, e}`: points `a`..`b` of it, its dry points `k`..`e`
 * and the water each end meets (`from` before `k`, `to` after `e`: a body's id from `bodyAt`, 0 for the course's own
 * end). A stretch running into a body goes on `into` units into it. A stretch that leaves a body and comes back to
 * the same one (across an island or a bay of it) is dropped.
 *
 * @param {{s: number}[]} c a dense course
 * @param {(p: {x: number, y: number}) => number} bodyAt the water body under a point, 0 on land
 */
export function stretchesOf(c, bodyAt, into) {
    const m = c.length;
    const body = c.map(bodyAt);
    const out = [];
    let k = 0;
    while (k < m) {
        if (body[k]) {
            k++;
            continue;
        }
        let e = k;
        while (e + 1 < m && !body[e + 1]) e++;
        const from = k > 0 ? body[k - 1] : 0;
        const to = e + 1 < m ? body[e + 1] : 0;
        if (!(from && from === to)) {
            let a = k;
            let b = e;
            if (from) while (a > 0 && c[k].s - c[a - 1].s <= into + c[k].h) a--;
            if (to) while (b + 1 < m && c[b + 1].s - c[e].s <= into + c[e].h) b++;
            out.push({ a, b, from, to, k, e });
        }
        k = e + 1;
    }
    return out;
}

/**
 * The field of dense courses over a lattice's samples (`step / 2 + i × step`): above 0 in the water, about the
 * distance to its bank. Each sample reads its nearest point of the courses, nearest in units of the river's own
 * width (so a wide stretch wins near a narrow one where a stream joins), and is
 * `h × (1 + width noise) − distance + bank noise`, never narrower than `least` either side.
 *
 * @param {{nx: number, ny: number, step: number}} lattice
 * @param {{w: number, h: number}} mat
 * @param {{x: number, y: number, h: number}[][]} courses
 * @param {{width: number[], octaves: number[][], least: number}} dial
 * @returns {{f: Float32Array, seg: Int32Array, which: Int16Array, hw: Float32Array}} `seg` and `which` the nearest
 *   segment and course of each sample in reach (−1 elsewhere), `hw` its half-width there
 */
export function courseField(lattice, mat, courses, dial, salt) {
    const { nx, ny, step } = lattice;
    const n = nx * ny;
    const f = new Float32Array(n).fill(OUT);
    const near = new Float64Array(n).fill(Infinity);
    const seg = new Int32Array(n).fill(-1);
    const which = new Int16Array(n).fill(-1);
    const hw = new Float32Array(n);
    const box = { x0: -400, y0: -400, x1: mat.w + 400, y1: mat.h + 400 };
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
            const reach2 = reach * reach;
            for (let j = j0; j <= j1; j++) {
                const y = step / 2 + j * step;
                for (let i = i0; i <= i1; i++) {
                    const x = step / 2 + i * step;
                    let t = L2 > 0 ? ((x - a.x) * dx + (y - a.y) * dy) / L2 : 0;
                    t = clamp(t, 0, 1);
                    const ex = x - (a.x + dx * t);
                    const ey = y - (a.y + dy * t);
                    const d2 = ex * ex + ey * ey;
                    if (d2 >= reach2) continue;
                    const h = a.h + (b.h - a.h) * t;
                    const p = j * nx + i;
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

/** The 32-unit cells a dense course's middle runs through, as the cell rule's quarter reads them. */
export function middlesOf(courses, cell, cols, rows) {
    const out = new Uint8Array(cols * rows);
    for (const c of courses) {
        for (const p of c) {
            const ci = Math.floor(p.x / cell);
            const cj = Math.floor(p.y / cell);
            if (ci >= 0 && cj >= 0 && ci < cols && cj < rows) out[cj * cols + ci] = 1;
        }
    }
    return out;
}

/** The unit normal (left of the flow) at each point of a dense course, from its neighbours. */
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

/** Each point's turn: the cross product of the headings `reach` along before and after it; its sign is the bend's inside. */
export function turnsOf(c, reach) {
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

const near2 = (p, q) => (q.x - p.x) * (q.x - p.x) + (q.y - p.y) * (q.y - p.y);

/**
 * A river's character on its stretches (the research's option C): its mouths widen where it meets a lake or the
 * sea (`dial.mouth`), a small fan where a stream joins another river; a pool now and then along its length, away
 * from its mouths and from other rivers, some with an island the river parts round (`dial.pools`); and in a mouth
 * at the sea one or two sand banks, long the way it runs (`dial.delta`). Draws from its own generator, so the land
 * laid after it draws as it would.
 *
 * @returns {{laid: object[][], holes: {x: number, y: number, r: number}[], banks: object[]}} `laid` the stretches,
 *   their half-widths reshaped; `holes` the pools; `banks` the islands (kind 1) and the delta's banks (kind 2)
 */
function characterOf(courses, stretches, isSea, dial, salt) {
    const D = dial;
    const r = mulberry32(hash32(salt, 0xc, 0x68e31da4));
    const holes = [];
    const banks = [];
    const laid = [];
    courses.forEach((c, ci) => {
        const m = c.length;
        const sts = stretches[ci];
        const factor = new Float64Array(m).fill(1);
        // Widen over L units up the dry side (`dir` steps away from the water), and a little on into the water.
        const flare = (at, dir, [L, F]) => {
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
        for (const st of sts) {
            if (st.from) mouths.push({ at: st.k, dir: 1, sea: isSea(st.from) });
            if (st.to) mouths.push({ at: st.e, dir: -1, sea: isSea(st.to) });
        }
        for (const mo of mouths) flare(mo.at, mo.dir, mo.sea ? D.mouth.sea : D.mouth.lake);
        // A stream's end on another river: a small fan where it joins.
        const ends = [];
        if (sts.length && sts[0].a === 0 && !sts[0].from) ends.push([0, 1]);
        if (sts.length && sts[sts.length - 1].b === m - 1 && !sts[sts.length - 1].to) ends.push([m - 1, -1]);
        for (const [end, dir] of ends) {
            const p = c[end];
            if (courses.some((o, oi) => oi !== ci && o.some(q => near2(p, q) < (q.h + p.h) * (q.h + p.h)))) flare(end, dir, D.mouth.join);
        }
        const dryAt = (k) => sts.some(st => k >= st.k && k <= st.e);
        // Pools and narrows: a pool every so far along a long river, away from its mouths, its ends and other rivers.
        const len = c[m - 1].s;
        const pools = Math.floor(len / D.pools.every) + (r() < D.pools.odds ? 1 : 0);
        const nrm = normalsOf(c);
        for (let q = 0; q < pools; q++) {
            const s = len * (0.2 + 0.6 * r());
            const k = c.findIndex(p => p.s >= s);
            if (k < 0 || !dryAt(k) || mouths.some(mo => Math.abs(c[mo.at].s - s) < D.pools.clear)) continue;
            const p = c[k];
            // Not where another river joins or runs near: a pool there swallows the join.
            if (courses.some((o, oi) => oi !== ci && o.some(q2 => near2(p, q2) < D.pools.clear * D.pools.clear))) continue;
            const rp = p.h * (D.pools.r[0] + (D.pools.r[1] - D.pools.r[0]) * r());
            holes.push({ x: p.x, y: p.y, r: rp });
            if (rp >= D.pools.islandFrom && r() < D.pools.islandOdds) {
                // An island long the way the river runs, a little to one side: the river parts round it.
                const [nx0, ny0] = nrm[k];
                const off = (r() - 0.5) * 0.3 * rp;
                banks.push({ x: p.x + nx0 * off, y: p.y + ny0 * off, ux: ny0, uy: -nx0, a: rp * 0.85, b: rp * D.pools.island, kind: 1 });
            }
        }
        // A delta at the sea: one or two banks of sand in the widened mouth, long the way the river runs.
        for (const mo of mouths) {
            if (!mo.sea) continue;
            const L = D.mouth.sea[0];
            const count = D.delta.banks[0] + Math.floor(r() * (D.delta.banks[1] - D.delta.banks[0] + 1));
            for (let b = 0; b < count; b++) {
                const along = L * (D.delta.along[0] + (D.delta.along[1] - D.delta.along[0]) * r());
                let k = mo.at;
                while (k >= 0 && k < m && Math.abs(c[k].s - c[mo.at].s) < along) k += mo.dir;
                k = clamp(k, 0, m - 1);
                const p = c[k];
                const hw = p.h * factor[k];
                const side = count === 1 ? (r() - 0.5) * 0.4 : (b === 0 ? -0.38 : 0.38);
                const [nx0, ny0] = nrm[k];
                banks.push({ x: p.x + nx0 * side * hw, y: p.y + ny0 * side * hw, ux: ny0, uy: -nx0, a: L * D.delta.len, b: hw * D.delta.wide, kind: 2 });
            }
        }
        for (const st of sts) {
            if (st.b > st.a) laid.push(c.slice(st.a, st.b + 1).map((p, i) => ({ ...p, h: p.h * factor[st.a + i] })));
        }
    });
    return { laid, holes, banks };
}

/**
 * Rivers laid into a mat as water: each course's stretches over the land ({@link stretchesOf}, the water bodies
 * as `bodyAt` gives them, `isSea` saying which is the sea), with their character when the dial has one
 * ({@link characterOf}), their field ({@link courseField}), and the samples it makes water. Without `bodyAt` the
 * whole courses, plain: what the rest of the water is first sized round.
 *
 * @returns {{wet: Uint8Array, dry: Uint8Array, courses: object[][], field: object, holes: object[], banks: object[]}}
 *   `dry` the samples an island or a delta's bank keeps land (its kind, 1 or 2) whatever water lies there;
 *   `courses` the laid stretches, dense; `field` the river's (`courseField`, its pools and banks in it); `holes`
 *   its pools and `banks` its islands and the delta's banks ({@link characterOf})
 */
export function layRivers(lattice, mat, courses, dial, salt, bodyAt, isSea = () => false) {
    const n = lattice.nx * lattice.ny;
    const stretches = courses.map(c => (bodyAt ? stretchesOf(c, bodyAt, dial.into) : [{ a: 0, b: c.length - 1, k: 0, e: c.length - 1, from: 0, to: 0 }]));
    const character = bodyAt && dial.mouth ? characterOf(courses, stretches, isSea, dial, salt) : null;
    const laid = character ? character.laid : [];
    if (!character) courses.forEach((c, ci) => { for (const st of stretches[ci]) if (st.b > st.a) laid.push(c.slice(st.a, st.b + 1)); });
    const field = courseField(lattice, mat, laid, dial, salt);
    const wet = new Uint8Array(n);
    const dry = new Uint8Array(n);
    if (character && (character.holes.length || character.banks.length)) {
        const { nx, step } = lattice;
        const holeN = noiseLayer(hash32(salt, 31, 0x2545f491), 48, { x0: -400, y0: -400, x1: mat.w + 400, y1: mat.h + 400 });
        for (let p = 0; p < n; p++) {
            const i = p % nx;
            const j = (p - i) / nx;
            const x = step / 2 + i * step;
            const y = step / 2 + j * step;
            let v = field.f[p];
            let noise = -1;
            for (const h of character.holes) {
                if (noise < 0) noise = holeN(x, y);
                v = Math.max(v, h.r - Math.sqrt((x - h.x) * (x - h.x) + (y - h.y) * (y - h.y)) + (noise - 0.5) * 0.5 * h.r);
            }
            for (const b of character.banks) {
                const dx = x - b.x;
                const dy = y - b.y;
                // Past 1.25 of its longer half-axis no noise brings a point inside it.
                const far = 1.5 * Math.max(b.a, b.b);
                if (dx * dx + dy * dy >= far * far) continue;
                const u = (dx * b.ux + dy * b.uy) / b.a;
                const w = (dx * -b.uy + dy * b.ux) / b.b;
                if (noise < 0) noise = holeN(x, y);
                if (Math.sqrt(u * u + w * w) + (noise - 0.5) * 0.5 < 1) {
                    v = -1;
                    dry[p] = b.kind;
                }
            }
            field.f[p] = v;
        }
    }
    for (let p = 0; p < n; p++) if (field.f[p] > 0 && !dry[p]) wet[p] = 1;
    return { wet, dry, courses: laid, field, salt, holes: character ? character.holes : [], banks: character ? character.banks : [] };
}

/**
 * Where a laid river ({@link layRivers}'s result) leaves bars: land on the inside of a bend, out from its bank by a
 * share of its half-width that grows as the bend tightens, broken by a noise (`dial.bars`), and its delta's banks.
 * Only samples `isLand` says are land. The drawing lays sand or gravel there (`TerrainMargins`); no rule reads it.
 *
 * @returns {Uint8Array|null} 1 where a bar lies; null when there is none
 */
export function barsOf(lattice, mat, laid, isLand, dial) {
    const B = dial.bars;
    const { nx, step } = lattice;
    const { f, seg, which, hw } = laid.field;
    const turns = laid.courses.map(c => turnsOf(c, B.reach));
    const barN = noiseLayer(hash32(laid.salt, 41, 0x2545f491), B.cell, { x0: -400, y0: -400, x1: mat.w + 400, y1: mat.h + 400 });
    const out = new Uint8Array(f.length);
    let any = false;
    for (let p = 0; p < f.length; p++) {
        if (!isLand(p)) continue;
        if (laid.dry[p] === 2) {
            out[p] = 1;
            any = true;
            continue;
        }
        if (seg[p] < 0 || laid.dry[p]) continue;
        const c = laid.courses[which[p]];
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
        const reach = hw[p] * (B.out[0] + (B.out[1] - B.out[0]) * strength) * (0.45 + 1.1 * barN(x, y));
        if (-f[p] < reach) {
            out[p] = 1;
            any = true;
        }
    }
    return any ? out : null;
}
