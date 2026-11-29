// Ground round 3 (brief 980 G3, ticket T-807): round 2's settled maps made ready for the game's own ground painters.
// For each biome, round 2's first two seeds: the map's field samples (8 units each) handed over as the painters'
// cells, each terrain named for the look it draws in (round3_dials.mjs DRAW), the water split into the sea, lakes
// and springs, and for each transition treatment its own ground laid along the edges (round3_dials.mjs
// TREATMENTS). The harness (round3_harness.html) draws them; round3_capture.mjs drives it.
//
//     node docs/active/research/ground_gen/round3.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { noiseAt } from '../../../../src/systems/atlas/WaterShapes.js';
import { makeMat, seedsFor, squaredDistance } from './round2.mjs';
import { BIOMES } from './round2_dials.mjs';
import { DRAW, TREATMENTS, LEGEND, FIXED_LOOKS, TRANSITION_TINTS, ROCK_STONE, SHOWN, COMPARE, CELLS_PAGE } from './round3_dials.mjs';

const ID = Object.fromEntries(LEGEND.map((t, i) => [t, i]));
const STEP = 8;

/** Water samples' ids: the Coast's sea (its biggest water touching the mat's edge) and the rest lakes; springs. */
function waterIds(m, biomeId) {
    const { nx, ny, samples } = m;
    const out = new Uint8Array(nx * ny);
    const kind = DRAW[biomeId].water.look;
    const lakeId = kind === 'sulphur' ? ID['water:sulphur'] : ID['water:lake'];
    for (let p = 0; p < nx * ny; p++) out[p] = samples[p] === '2' ? lakeId : samples[p] === '1' ? ID.stone : ID.grass;
    if (kind !== 'sea') return out;
    const seen = new Uint8Array(nx * ny);
    let best = null;
    for (let s = 0; s < nx * ny; s++) {
        if (seen[s] || samples[s] !== '2') continue;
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
                if (q >= 0 && !seen[q] && samples[q] === '2') {
                    seen[q] = 1;
                    stack.push(q);
                }
            }
        }
        if (edge && (!best || group.length > best.length)) best = group;
    }
    for (const p of best || []) out[p] = ID.water;
    return out;
}

/** A treatment's ground laid on the grass along the edges: mud and reeds by fresh water, scree at the foot of rock. */
function laid(ids, nx, ny, biomeId, t, salt) {
    const out = ids.slice();
    const near = (want) => squaredDistance((p) => ids[p] === want);
    const put = (rule, dist2, to) => {
        if (!rule) return;
        const reach = rule.reach / STEP;
        for (let p = 0; p < nx * ny; p++) {
            if (out[p] !== ID.grass) continue;
            const d = Math.sqrt(dist2[p]);
            if (d > reach) continue;
            if (rule.broken) {
                const i = p % nx;
                const j = (p - i) / nx;
                const n = noiseAt(i * STEP, j * STEP, rule.cell, salt + to);
                if (n < 0.25 + 0.75 * (d / reach) * rule.broken) continue;
            }
            out[p] = to;
        }
    };
    put(t.mud, near(ID['water:lake']), ID.shore_mud);
    if (ROCK_STONE.includes(biomeId)) put(t.scree, near(ID.stone), ID.scree);
    return out;
}

/**
 * The water's field the lake and spring looks read (the game reads it from stored water shapes, none of which the
 * new water is): at each sample its distance in mat units to the shore, above 0 in the water, below 0 on land,
 * as whole units, base64 of little-endian Int16.
 */
function waterField(m, ids) {
    const n = m.nx * m.ny;
    const isWet = (p) => ids[p] >= ID.water && ids[p] <= ID['water:sulphur'];
    const toLand = squaredDistance((p) => !isWet(p));
    const toWater = squaredDistance((p) => isWet(p));
    const out = new Int16Array(n);
    for (let p = 0; p < n; p++) {
        out[p] = isWet(p) ? Math.round(Math.sqrt(toLand[p]) * STEP - STEP / 2) : -Math.round(Math.min(4000, Math.sqrt(toWater[p]) * STEP - STEP / 2));
    }
    return Buffer.from(out.buffer).toString('base64');
}

/** The game's own 32-unit cells of a mat, named as the field's are (for the page that compares the two). */
function cellIds(m, ids) {
    const { cols, rows, nx, cells } = m;
    const out = new Uint8Array(cols * rows);
    for (let c = 0; c < cols * rows; c++) {
        if (cells[c] !== '2') {
            out[c] = cells[c] === '1' ? ID.stone : ID.grass;
            continue;
        }
        // A water cell takes the water of most of its samples.
        const ci = c % cols;
        const cj = (c - ci) / cols;
        const n = {};
        for (let j = cj * 4; j < cj * 4 + 4; j++) for (let i = ci * 4; i < ci * 4 + 4; i++) {
            const v = ids[j * nx + i];
            if (v >= ID.water && v <= ID['water:sulphur']) n[v] = (n[v] || 0) + 1;
        }
        const best = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
        out[c] = best ? Number(best[0]) : ID['water:lake'];
    }
    return out;
}

const out = process.argv[2];
if (!out) throw new Error('usage: node round3.mjs <out.json>');
const entries = [];
const mats = {};
for (const biomeId of Object.keys(BIOMES)) {
    const draw = DRAW[biomeId];
    const looks = { ...FIXED_LOOKS, grass: draw.grass.look, stone: draw.stone.look, water: 'sea', 'water:lake': draw.water.look === 'sea' ? 'lake' : draw.water.look, 'water:sulphur': 'sulphur' };
    const tints = { ...TRANSITION_TINTS };
    for (const t of ['grass', 'stone']) if (draw[t].tint) tints[t] = draw[t].tint;
    if (draw.water.tint) tints['water:lake'] = draw.water.tint;
    for (const seed of seedsFor(biomeId).slice(0, SHOWN)) {
        const m = makeMat(biomeId, seed);
        const ids = waterIds(m, biomeId);
        const field = waterField(m, ids);
        const key = `${biomeId}_${seed}`;
        mats[key] = { biome: biomeId, seed, shares: m.shares, feature: m.feature, notes: m.notes, hall: m.hall, ok: m.ok };
        const first = seed === seedsFor(biomeId)[0];
        for (const [tid, t] of Object.entries(TREATMENTS)) {
            if (tid !== 'A' && !first) continue;
            const t0 = performance.now();
            const cells = tid === 'A' ? ids : laid(ids, m.nx, m.ny, biomeId, t, seed * 7919);
            const prepMs = performance.now() - t0;
            entries.push({ key, treatment: tid, kind: 'field', seed, cell: STEP, cols: m.nx, rows: m.ny, legend: LEGEND, looks, tints, tuning: t.tuning, prepMs,
                cells: Array.from(cells).join(''), field });
        }
        if (first && CELLS_PAGE.includes(biomeId)) {
            entries.push({ key, treatment: 'A', kind: 'cells32', seed, cell: 32, cols: m.cols, rows: m.rows, legend: LEGEND, looks, tints, tuning: {}, prepMs: 0,
                cells: Array.from(cellIds(m, ids)).join(''), field, fieldCols: m.nx, fieldRows: m.ny });
        }
    }
}
writeFileSync(out, JSON.stringify({ draw: DRAW, treatments: TREATMENTS, compare: COMPARE, cellsPage: CELLS_PAGE, mats, entries }));
console.log(`wrote ${entries.length} pictures to draw for ${Object.keys(mats).length} mats`);
