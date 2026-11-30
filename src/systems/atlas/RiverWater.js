// a river laid into a place's ground as ordinary water: its course, its ragged banks, stopped where it enters other water

import { noiseLayer, hash32 } from './WaterShapes.js';

/**
 * On a ground by the terrain shares (`GroundMaker`) a river is ordinary water in the place's samples, drawn by the
 * lakes' own path, so it meets a lake or the sea with no seam (the owner's pick from the rivers research, option C:
 * `docs/active/research/rivers/notes.md`, ported from `rivers_lab.js`). Its course is the game's own
 * (`WaterShapes.planWater`, winding as brief 370 picked); its banks wander with the lakes' kind of noise (edge
 * style B's finest octaves) scaled to the river's width rather than a lake's, never narrower than `least` either
 * side of its middle. The course is laid only over the land: where it enters a lake or the sea it runs a little
 * way in and stops, so it never cuts across an island or a bay of that water, and it never comes out of the sea.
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

/**
 * Rivers laid into a mat as water: each course's stretches over the land ({@link stretchesOf}, the water bodies
 * as `bodyAt` gives them), their field ({@link courseField}), and the samples it makes water.
 *
 * @returns {{wet: Uint8Array, courses: object[][], field: object}} `courses` the laid stretches, dense
 */
export function layRivers(lattice, mat, courses, dial, salt, bodyAt) {
    const laid = [];
    for (const c of courses) {
        for (const st of bodyAt ? stretchesOf(c, bodyAt, dial.into) : [{ a: 0, b: c.length - 1 }]) {
            if (st.b > st.a) laid.push(c.slice(st.a, st.b + 1));
        }
    }
    const field = courseField(lattice, mat, laid, dial, salt);
    const wet = new Uint8Array(lattice.nx * lattice.ny);
    for (let p = 0; p < wet.length; p++) if (field.f[p] > 0) wet[p] = 1;
    return { wet, courses: laid, field };
}
