import { describe, it, expect } from 'vitest';
import {
    PLAN_PIXEL_U, CELL_PX, planSize, hash01,
    resolveArtPixels, distanceFromSeeds, distanceFields
} from '../ui/components/board/terrain/TerrainLattice.js';
import { TERRAIN_CELL, terrainGrid } from '../systems/atlas/TerrainMap.js';
import { regionGround } from '../systems/atlas/regionGround.js';
import { groundWith, regionWith, flat } from './fixtures/ground.js';

/**
 * The ground's pixel map over a Region's terrain cells: one pixel per 2 mat units, the cell
 * boundaries wiggled, the beach cut where water meets land (the beach itself is pinned in
 * `TerrainBands.test.js`).
 */

const SHIPPED = Object.freeze({ w: 1760, h: 1126 });
const { cols: COLS, rows: ROWS } = terrainGrid(SHIPPED);

/** Blocks of grass, rock, sand and water, a few cells each, so boundaries of every pair exist. */
const patchwork = (seed) => (c, r) =>
    ['grass', 'rock', 'sand', 'water'][Math.floor(hash01(Math.floor(c / 3), Math.floor(r / 2), seed) * 4)];

describe('The plan is laid over the cell map', () => {
    it('is one pixel per 2 mat units, 16 pixels to a terrain cell', () => {
        expect(PLAN_PIXEL_U).toBe(2);
        expect(CELL_PX).toBe(16);
        expect(CELL_PX * PLAN_PIXEL_U).toBe(TERRAIN_CELL);
    });

    it('covers the shipped mat in 880 × 563 pixels, under its 55 × 36 cells', () => {
        expect(planSize(SHIPPED)).toEqual({ width: 880, height: 563 });
        expect([COLS, ROWS]).toEqual([55, 36]);
        // The last row of cells runs past the mat's edge; the plan stops at the edge.
        expect(COLS * CELL_PX).toBeGreaterThanOrEqual(880);
        expect(ROWS * CELL_PX).toBeGreaterThanOrEqual(563);
    });
});

describe('Stable noise', () => {
    it('is in [0, 1) and the same every time', () => {
        for (let i = 0; i < 300; i++) {
            const v = hash01(i, i * 7, 99);
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThan(1);
            expect(hash01(i, i * 7, 99)).toBe(v);
        }
    });
});

describe('⭐ The pixel map', () => {
    it('covers the plan, with the stored map\'s legend as its palette', () => {
        const ground = groundWith(20, 12, patchwork(3));
        const pixels = resolveArtPixels(ground, false);
        expect([pixels.width, pixels.height]).toEqual([20 * CELL_PX, 12 * CELL_PX]);
        expect(pixels.at.length).toBe(pixels.width * pixels.height);
        expect(pixels.palette.slice(0, 4)).toEqual(['grass', 'rock', 'sand', 'water']);
    });

    it('stops at the mat\'s edge where the last row of cells runs past it', () => {
        const ground = regionGround(regionWith(COLS, ROWS, patchwork(4)), SHIPPED);
        const pixels = resolveArtPixels(ground);
        expect([pixels.width, pixels.height]).toEqual([880, 563]);
    });

    it('⭐ every cell\'s middle is its own terrain: another reaches in only from a neighbouring cell, and only near the side', () => {
        // Without the beach, the only thing that moves ground across a cell line is the ragged
        // border: a pixel that is not its cell's terrain has a neighbouring cell's, within
        // `REACH` pixels of its cell's side, so it never reaches a cell's middle.
        const REACH = 7;
        let deepest = 0;
        for (const seed of [1, 2, 3]) {
            const cols = 20;
            const rows = 12;
            const fill = patchwork(seed);
            const ground = groundWith(cols, rows, fill, { seed });
            const { width, palette, at } = resolveArtPixels(ground, false);
            let moved = 0;
            for (let i = 0; i < at.length; i++) {
                const x = i % width;
                const y = (i - x) / width;
                const cx = Math.floor(x / CELL_PX);
                const cy = Math.floor(y / CELL_PX);
                const got = palette[at[i]];
                if (got === fill(cx, cy)) continue;
                moved++;
                const lx = x - cx * CELL_PX;
                const ly = y - cy * CELL_PX;
                const depth = Math.min(lx, ly, CELL_PX - 1 - lx, CELL_PX - 1 - ly);
                deepest = Math.max(deepest, depth);
                expect(depth, `pixel ${x},${y} is ${got} ${depth} pixels into a ${fill(cx, cy)} cell`).toBeLessThan(REACH);
                expect(cornerTerrains(fill, cx, cy, cols, rows), `pixel ${x},${y}`).toContain(got);
            }
            expect(moved, 'the borders never moved').toBeGreaterThan(100);
        }
        expect(REACH).toBeLessThan(CELL_PX / 2);
        expect(deepest).toBeGreaterThan(2);
    });

    it('⭐ draws a border that wanders off the cell line without a step', () => {
        // Two grounds side by side, the line between them three cells in: each row of pixels
        // changes ground once, a few pixels either side of the line, never jumping from one row
        // to the next.
        const half = (c) => (c < 3 ? 'grass' : 'rock');
        let wandered = 0;
        for (const seed of [9, 10, 11, 12]) {
            const { width, height, palette, at } = resolveArtPixels(groundWith(6, 8, half, { seed }), false);
            const line = 3 * CELL_PX;
            const columns = new Set();
            let last = null;
            for (let y = 0; y < height; y++) {
                const row = Array.from({ length: width }, (_, x) => palette[at[y * width + x]]);
                const at0 = row.indexOf('rock');
                expect(row.slice(at0).every(t => t === 'rock'), `row ${y} changes ground once`).toBe(true);
                expect(row.slice(0, at0).every(t => t === 'grass')).toBe(true);
                expect(Math.abs(at0 - line)).toBeLessThan(7);
                if (last !== null) expect(Math.abs(at0 - last), `seed ${seed} row ${y}`).toBeLessThanOrEqual(2);
                columns.add(at0);
                last = at0;
            }
            if (columns.size >= 3) wandered++;
        }
        expect(wandered).toBeGreaterThanOrEqual(3);
    });

    it('⭐ rounds a lone cell\'s corners: the ground round it takes them, its middle stays', () => {
        // The ragged border eases each cell's share from its middle to its neighbours', so a
        // corner, where the lone cell has the least share, goes to the ground round it.
        const lone = (c, r) => (c % 3 === 1 && r % 3 === 1 ? 'rock' : 'grass');
        let corners = 0;
        let taken = 0;
        for (const seed of [21, 22, 23]) {
            const { width, palette, at } = resolveArtPixels(groundWith(9, 9, lone, { seed }), false);
            const terrain = (x, y) => palette[at[y * width + x]];
            for (const c of [1, 4, 7]) {
                for (const r of [1, 4, 7]) {
                    const x0 = c * CELL_PX;
                    const y0 = r * CELL_PX;
                    expect(terrain(x0 + CELL_PX / 2, y0 + CELL_PX / 2)).toBe('rock');
                    for (const [x, y] of [[x0, y0], [x0 + CELL_PX - 1, y0], [x0, y0 + CELL_PX - 1], [x0 + CELL_PX - 1, y0 + CELL_PX - 1]]) {
                        corners++;
                        if (terrain(x, y) === 'grass') taken++;
                    }
                }
            }
        }
        expect(taken / corners).toBeGreaterThan(0.9);
    });

    it('is one terrain everywhere on a ground of one terrain', () => {
        const { palette, at } = resolveArtPixels(groundWith(10, 6, flat('rock')));
        expect(new Set(Array.from(at, i => palette[i]))).toEqual(new Set(['rock']));
    });
});

/** The terrains of a cell and the eight round it: every ground a ragged border may give its pixels. */
function cornerTerrains(fill, cx, cy, cols, rows) {
    const out = [];
    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            const c = cx + dx;
            const r = cy + dy;
            if (c >= 0 && r >= 0 && c < cols && r < rows) out.push(fill(c, r));
        }
    }
    return out;
}

describe('Distances', () => {
    /** The full two-pass transform, as a reference for the bounded walk. */
    const full = (seeds, w, h) => distanceFromSeeds(seeds, w, h);

    it('⭐ the bounded walk agrees with the full transform inside its bound', () => {
        // The walk starts only from seeds on the edge of their region (an interior seed is never
        // the last seed on a shortest path), which is what keeps it cheap on a mostly-land map.
        // Checked with few seeds and with mostly seeds, the two ways it finds the edge.
        const w = 37;
        const h = 23;
        for (const share of [0.08, 0.5, 0.92]) {
            const seeds = new Uint8Array(w * h);
            for (let i = 0; i < seeds.length; i++) {
                seeds[i] = hash01(Math.floor((i % w) / 4), Math.floor(i / w / 3), 31) < share ? 1 : 0;
            }
            const limit = 18;
            const bounded = distanceFromSeeds(seeds, w, h, limit);
            const reference = full(seeds, w, h);
            for (let i = 0; i < seeds.length; i++) {
                if (reference[i] < limit) expect(bounded[i], `pixel ${i} at share ${share}`).toBe(reference[i]);
                else expect(bounded[i]).toBeGreaterThanOrEqual(limit);
            }
        }
    });

    it('drops a measured field when a rewrite changes its seeds', () => {
        // Two columns of terrain 0 beside two of terrain 1; then one pixel of 0 becomes 1.
        const at = Uint8Array.from([0, 0, 1, 1, 0, 0, 1, 1]);
        const fields = distanceFields(at, 4, 2);
        expect([...fields.from([1], false, 30).pixels].sort()).toEqual([0, 1, 4, 5]);
        const fromZero = fields.from([0], false, 30).pixels;
        at[1] = 1;
        const flags = new Uint8Array(256);
        flags[0] = 1;
        fields.rewrote(flags, 1, [1]);
        expect([...fields.from([1], false, 30).pixels].sort()).toEqual([0, 4, 5]);
        expect([...fields.from([0], false, 30).pixels].sort()).not.toEqual([...fromZero].sort());
    });

    it('measures 3 a side step and 4 a diagonal one', () => {
        const seeds = new Uint8Array(5 * 5);
        seeds[12] = 1;
        const d = distanceFromSeeds(seeds, 5, 5, 30);
        expect([d[12], d[13], d[18], d[14], d[24]]).toEqual([0, 3, 4, 6, 8]);
    });

    it('⭐ measures exactly, finding edges only in the cells beside a different cell', () => {
        // The plan's fields look for edges between terrains only in border cells (a ragged border
        // never leaves the cells beside a different one) and walk out from them. Checked against
        // the full two-pass transform, for every terrain and its complement. The last two grounds
        // have their beach cut, which rewrites the map under the fields.
        const limit = 30;
        const grounds = [1, 2, 3].map(seed => resolveArtPixels(groundWith(20, 12, patchwork(seed), { seed }), false));
        for (const seed of [4, 5]) {
            grounds.push(resolveArtPixels(groundWith(20, 12, (c, r) => (c + (r >> 1) < 9 ? 'water' : c < 14 ? 'grass' : 'rock'), { seed })));
        }
        for (const [k, pixels] of grounds.entries()) {
            const seed = k + 1;
            const { width, height, at, palette } = pixels;
            for (let t = 0; t < palette.length; t++) {
                for (const outside of [false, true]) {
                    const seeds = Uint8Array.from(at, v => ((v === t) !== outside ? 1 : 0));
                    const full = distanceFromSeeds(seeds, width, height);
                    const want = [];
                    for (let i = 0; i < at.length; i++) if (!seeds[i] && full[i] < limit) want.push(i);
                    const got = [...pixels.fields.from([t], outside, limit).pixels].sort((a, b) => a - b);
                    expect(got, `seed ${seed}, ${outside ? 'not ' : ''}${palette[t]}`).toEqual(want);
                }
            }
        }
    });
});
