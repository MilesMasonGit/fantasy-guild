import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { widenToShippedMat, widenShift, widenTerrain, savedMatSteps, OLD_MAT_STEPS } from '../systems/atlas/MatWidening.js';
import { migrateState } from '../systems/core/SaveMigration.js';
import { MAT_STEPS } from '../config/matSize.js';
import { decodeTerrain, encodeTerrain, terrainAt, TERRAIN, TERRAIN_CELL } from '../systems/atlas/TerrainMap.js';
import { decodeFine, decodeMask, FINE } from '../systems/atlas/FineGround.js';
import { readWater, sampleWater, waterFieldAt, rasterise } from '../systems/atlas/WaterShapes.js';
import { readStone, stoneFieldAt, sampleStone } from '../systems/atlas/StoneShapes.js';
import { createInitialState } from '../state/StateSchema.js';

/**
 * A save made on the 12-step mat, loaded into the 13-step game, is widened once as it loads: every
 * point moves right by half the growth in whole ground cells (64 u), each Region's ground grows two
 * cells on the left and three on the right with its old cells kept, so every Token stands on the
 * ground it stood on; the drawn water and Stone move exactly with it.
 *
 * The save is a real one (`fixtures/saveOn12Steps.json`): made in the running game on the 12-step
 * mat by `docs/active/research/mat_width/w13_oldsave.mjs`: the Starter Camp (an older ground with a
 * lake and a Stone outcrop, a hero's order, Limes moved, the Hall's spot), five places of each kind
 * written by the map (grounds by shares with their fine maps and bars), four unopened, the guild at
 * a coast it travelled to: its spawns grown, fishing spots on the sea, heroes ordered onto Tokens and
 * a spot, a fight on, a work claim, loot on the floor and an event landed.
 */

const SAVE = JSON.parse(fs.readFileSync(new URL('./fixtures/saveOn12Steps.json', import.meta.url), 'utf8'));
const OLD = SAVE.state;
const WIDE = widenToShippedMat(structuredClone(OLD));
const DX = 64;

/** Every board of a state, by Region id: the live one under the active Region's id. */
function boardsOf(state) {
    const out = {};
    for (const [id, r] of Object.entries(state.atlas.regions)) out[id] = r.board || (id === state.atlas.activeRegionId ? state.board : null);
    return out;
}

describe('how far an older save moves', () => {
    it('half the growth, rounded down to whole ground cells: 80 u is two and a half, so 64 u', () => {
        expect(OLD_MAT_STEPS).toBe(12);
        expect(MAT_STEPS).toBe(13);
        expect(widenShift(12, 13)).toBe(64);
        expect(widenShift(12, 13) % TERRAIN_CELL).toBe(0);
        expect(widenShift(12, 14)).toBe(160);
        expect(widenShift(13, 13)).toBe(0);
        expect(widenShift(14, 13)).toBe(0);
    });

    it('a save that says no width was made on 12 steps; the fixture says none', () => {
        expect(OLD.meta.matSteps).toBeUndefined();
        expect(savedMatSteps(OLD)).toBe(12);
        expect(savedMatSteps(createInitialState())).toBe(13);
    });
});

describe('a real save made on the 12-step mat, widened', () => {
    it('is stamped with the shipped width, so it is widened only once', () => {
        expect(WIDE.meta.matSteps).toBe(13);
        const again = widenToShippedMat(WIDE);
        expect(again).toBe(WIDE);
    });

    it('every Token, order and loot pile moves 64 u right, on the live board and every frozen one', () => {
        const before = boardsOf(OLD);
        const after = boardsOf(WIDE);
        let tokens = 0;
        let flags = 0;
        let sprites = 0;
        for (const [id, board] of Object.entries(before)) {
            if (!board) continue;
            for (const [tid, t] of Object.entries(board.tokens)) {
                expect(after[id].tokens[tid]).toEqual({ ...t, x: t.x + DX });
                tokens++;
            }
            for (const [hid, f] of Object.entries(board.flags)) {
                expect(after[id].flags[hid]).toEqual({ ...f, x: f.x + DX });
                flags++;
            }
            board.sprites.forEach((s, i) => {
                expect(after[id].sprites[i]).toEqual({ ...s, x: s.x + DX, fromX: s.fromX + DX });
                sprites++;
            });
            expect(after[id].workClaims).toEqual(board.workClaims);
        }
        // What the fixture holds, so the test cannot pass on an empty save.
        expect(tokens).toBeGreaterThan(90);
        expect(flags).toBe(5);
        expect(sprites).toBeGreaterThan(2);
        expect(Object.values(WIDE.board.tokens).some(t => t.event)).toBe(true);
        expect(Object.values(WIDE.board.tokens).some(t => t.fightHp?.heroId)).toBe(true);
        expect(Object.keys(WIDE.board.workClaims).length).toBe(1);
    });

    it('the Hall’s spots and Limes’s spot move with them', () => {
        for (const [id, r] of Object.entries(OLD.atlas.regions)) {
            const wide = WIDE.atlas.regions[id];
            for (const [tid, p] of Object.entries(r.travellers)) expect(wide.travellers[tid]).toEqual({ ...p, x: p.x + DX });
            if (r.terrain?.hall) expect(wide.terrain.hall).toEqual({ x: r.terrain.hall.x + DX, y: r.terrain.hall.y });
        }
        expect(Object.keys(WIDE.atlas.regions.region_1.travellers)).toHaveLength(1);
        expect(WIDE.guide.limesSpot).toEqual({ x: OLD.guide.limesSpot.x + DX, y: OLD.guide.limesSpot.y });
    });

    it('nothing stands past the new mat’s edges', () => {
        for (const board of Object.values(boardsOf(WIDE))) {
            for (const t of Object.values(board.tokens)) {
                expect(t.x).toBeGreaterThanOrEqual(DX);
                expect(t.x).toBeLessThanOrEqual(2080 - 96);
            }
        }
    });

    it('every Region’s ground is 65 × 33 cells, its old cells kept two cells in', () => {
        for (const [id, r] of Object.entries(OLD.atlas.regions)) {
            const before = decodeTerrain(r.terrain);
            const after = decodeTerrain(WIDE.atlas.regions[id].terrain);
            expect([before.cols, before.rows]).toEqual([60, 33]);
            expect([after.cols, after.rows]).toEqual([65, 33]);
            for (let row = 0; row < 33; row++) {
                for (let c = 0; c < 60; c++) {
                    const was = before.legend[before.cells[row * 60 + c]];
                    const now = after.legend[after.cells[row * 65 + c + 2]];
                    if (now !== was) throw new Error(`${id} cell ${c},${row}: ${was} became ${now}`);
                }
            }
        }
    });

    it('every Token stands on the ground it stood on', () => {
        const before = boardsOf(OLD);
        const after = boardsOf(WIDE);
        let checked = 0;
        for (const [id, board] of Object.entries(before)) {
            if (!board) continue;
            const was = OLD.atlas.regions[id].terrain;
            const now = WIDE.atlas.regions[id].terrain;
            for (const [tid, t] of Object.entries(board.tokens)) {
                const moved = after[id].tokens[tid];
                expect(terrainAt(now, moved.x, moved.y), `${id} ${t.typeId}`).toBe(terrainAt(was, t.x, t.y));
                checked++;
            }
        }
        expect(checked).toBeGreaterThan(90);
        // Fishing spots and crabs on the coast's water among them.
        const coast = OLD.atlas.regions.region_6.terrain;
        expect(Object.values(OLD.board.tokens).filter(t => terrainAt(coast, t.x, t.y) === TERRAIN.WATER).length).toBeGreaterThan(2);
    });

    it('a ground by shares: its fine map and bars carried out, eight samples more on the left', () => {
        for (const [id, r] of Object.entries(OLD.atlas.regions)) {
            if (!r.terrain.fine) continue;
            const before = decodeFine(r.terrain.fine);
            const after = decodeFine(WIDE.atlas.regions[id].terrain.fine);
            expect([after.cols, after.rows, after.cell]).toEqual([260, 132, 8]);
            for (let j = 0; j < before.rows; j++) {
                for (let i = 0; i < 260; i++) {
                    const from = Math.min(before.cols - 1, Math.max(0, i - 8));
                    if (after.codes[j * 260 + i] !== before.codes[j * before.cols + from]) throw new Error(`${id} sample ${i},${j}`);
                }
            }
            if (r.terrain.bars) {
                const bars = decodeMask(WIDE.atlas.regions[id].terrain.bars);
                const old = decodeMask(r.terrain.bars);
                expect([bars.cols, bars.rows]).toEqual([260, 132]);
                for (let j = 0; j < old.rows; j++) expect(bars.mask[j * 260 + 100]).toBe(old.mask[j * 240 + 92]);
            }
        }
    });

    it('a ground by shares: each new cell is what its samples make it, so the drawing and the rules agree', () => {
        for (const [id, r] of Object.entries(WIDE.atlas.regions)) {
            if (!r.terrain.fine) continue;
            const cells = decodeTerrain(r.terrain);
            const fine = decodeFine(r.terrain.fine);
            for (const c of [0, 1, 62, 63, 64]) {
                for (let row = 0; row < 33; row++) {
                    let wet = 0;
                    let stone = 0;
                    let grass = 0;
                    for (let j = 0; j < 4; j++) {
                        for (let i = 0; i < 4; i++) {
                            const code = fine.codes[(row * 4 + j) * 260 + c * 4 + i];
                            if (code >= FINE.SEA) wet++;
                            else if (code === FINE.STONE) stone++;
                            else grass++;
                        }
                    }
                    const word = cells.legend[cells.cells[row * 65 + c]];
                    if (wet >= 8) expect(word, `${id} ${c},${row}`).toBe(TERRAIN.WATER);
                    else if (stone > grass) expect(word, `${id} ${c},${row}`).toBe(TERRAIN.STONE);
                    else if (grass > stone) expect(word, `${id} ${c},${row}`).toBe(TERRAIN.GRASS);
                    else expect(word).not.toBe(TERRAIN.WATER);
                }
            }
        }
    });

    it('the coast’s sea runs on to the new edge', () => {
        const before = decodeFine(OLD.atlas.regions.region_6.terrain.fine);
        const after = decodeFine(WIDE.atlas.regions.region_6.terrain.fine);
        const seaRows = (fine, i) => {
            let n = 0;
            for (let j = 0; j < fine.rows; j++) if (fine.codes[j * fine.cols + i] === FINE.SEA) n++;
            return n;
        };
        const edges = [[0, 0], [before.cols - 1, 259]];
        expect(edges.some(([old]) => seaRows(before, old) > 0)).toBe(true);
        for (const [old, now] of edges) expect(seaRows(after, now)).toBe(seaRows(before, old));
    });

    it('the Starter Camp’s older ground: its lake and Stone read at their old points, exactly', () => {
        const was = OLD.atlas.regions.region_1.terrain;
        const now = WIDE.atlas.regions.region_1.terrain;
        expect(now.water.dx).toBe(DX);
        expect(now.stone.dx).toBe(DX);
        expect(now.water.mat).toEqual(was.water.mat);
        const oldWater = readWater(was.water);
        const newWater = readWater(now.water);
        const oldStone = readStone(was.stone);
        const newStone = readStone(now.stone);
        for (let y = 4; y < 1040; y += 37) {
            for (let x = -60; x < 1990; x += 41) {
                expect(waterFieldAt(newWater, x + DX, y)).toEqual(waterFieldAt(oldWater, x, y));
                expect(stoneFieldAt(newStone, x + DX, y)).toBe(stoneFieldAt(oldStone, x, y));
            }
        }
        // The drawing's lattice: the same field, moved.
        const lattice = { x0: 1, y0: 1, step: 2, nx: 1040, ny: 520 };
        const a = rasterise(oldWater, lattice);
        const b = rasterise(newWater, { ...lattice, x0: lattice.x0 + DX });
        expect(b.lattice.x0).toBe(lattice.x0 + DX);
        expect(Buffer.from(b.f.buffer).equals(Buffer.from(a.f.buffer))).toBe(true);
        expect(Buffer.from(b.style.buffer).equals(Buffer.from(a.style.buffer))).toBe(true);
        // Sampled on the wider grid, the water and Stone fall on the same cells, two along.
        const oldW = sampleWater(oldWater, { cols: 60, rows: 33 }, 32).water;
        const newW = sampleWater(newWater, { cols: 65, rows: 33 }, 32).water;
        const oldS = sampleStone(oldStone, { cols: 60, rows: 33 }, 32);
        const newS = sampleStone(newStone, { cols: 65, rows: 33 }, 32);
        for (let row = 0; row < 33; row++) {
            for (let c = 0; c < 60; c++) {
                expect(newW[row * 65 + c + 2]).toBe(oldW[row * 60 + c]);
                expect(newS[row * 65 + c + 2]).toBe(oldS[row * 60 + c]);
            }
        }
    });

    it('the Starter Camp’s new strips: water where the lake’s field says, else the row’s dry ground carried out', () => {
        const now = WIDE.atlas.regions.region_1.terrain;
        const cells = decodeTerrain(now);
        const water = sampleWater(readWater(now.water), { cols: 65, rows: 33 }, 32).water;
        for (const c of [0, 1, 62, 63, 64]) {
            for (let row = 0; row < 33; row++) {
                const word = cells.legend[cells.cells[row * 65 + c]];
                expect(word === TERRAIN.WATER, `${c},${row}`).toBe(water[row * 65 + c] === 1);
            }
        }
    });
});

describe('the load path', () => {
    it('migrateState widens an older save before the backfill, so the stamp is not taken for granted', () => {
        const state = migrateState(structuredClone(OLD), SAVE.version);
        expect(state.meta.matSteps).toBe(13);
        const id = Object.keys(OLD.board.tokens)[0];
        expect(state.board.tokens[id].x).toBe(OLD.board.tokens[id].x + DX);
    });

    it('a save made on this mat comes through untouched', () => {
        const state = migrateState(structuredClone(WIDE), SAVE.version);
        const id = Object.keys(WIDE.board.tokens)[0];
        expect(state.board.tokens[id].x).toBe(WIDE.board.tokens[id].x);
        expect(state.atlas.regions.region_1.terrain).toEqual(WIDE.atlas.regions.region_1.terrain);
    });

    it('a state with no meta at all (no save the game writes) is left for the backfill', () => {
        const bare = { board: { tokens: { a: { id: 'a', x: 100, y: 100 } } } };
        expect(widenToShippedMat(bare)).toBe(bare);
    });
});

describe('a ground that does not read back whole', () => {
    it('is left as it is', () => {
        const broken = { cell: 32, cols: 60, rows: 33, legend: ['grass'], cells: 'xyz' };
        expect(widenTerrain(broken, DX, { w: 2080, h: 1040 })).toBe(broken);
    });
});

describe('older grounds, as earlier versions stored them', () => {
    const GROUND_V1 = JSON.parse(fs.readFileSync(new URL('./fixtures/groundV1.json', import.meta.url), 'utf8'));
    const RIVERS = JSON.parse(fs.readFileSync(new URL('./fixtures/riversBefore370.json', import.meta.url), 'utf8'));

    it('a ground by shares that stores its rivers apart (version 1): the rivers move with it and run on into the strips', () => {
        for (const [kind, { region }] of Object.entries(GROUND_V1)) {
            const was = region.terrain;
            const now = widenTerrain(structuredClone(was), DX, { w: 2080, h: 1040 });
            expect(now.rivers.dx, kind).toBe(DX);
            const before = decodeTerrain(was);
            const after = decodeTerrain(now);
            for (let row = 0; row < 33; row++) {
                for (let c = 0; c < 60; c++) expect(after.legend[after.cells[row * 65 + c + 2]]).toBe(before.legend[before.cells[row * 60 + c]]);
            }
            // The rivers' field read at the old points, exactly.
            const oldRivers = readWater(was.rivers);
            const newRivers = readWater(now.rivers);
            for (let y = 8; y < 1040; y += 53) for (let x = -60; x < 1990; x += 47) expect(waterFieldAt(newRivers, x + DX, y)).toEqual(waterFieldAt(oldRivers, x, y));
            // A strip cell is water wherever the moved rivers' cells are.
            const river = sampleWater(newRivers, { cols: 65, rows: 33 }, 32).water;
            let wet = 0;
            for (const c of [0, 1, 62, 63, 64]) {
                for (let row = 0; row < 33; row++) {
                    if (!river[row * 65 + c]) continue;
                    expect(after.legend[after.cells[row * 65 + c]], `${kind} ${c},${row}`).toBe(TERRAIN.WATER);
                    wet++;
                }
            }
            // Both of these rivers leave by a side edge, so the strips hold some of their water.
            expect(wet, kind).toBeGreaterThan(0);
        }
    });

    it('an older ground of cells and water shapes: rivers off both side edges carry into the strips where their field says', () => {
        for (const { kind, record } of RIVERS.rivers) {
            const read = readWater(record);
            const sampled = sampleWater(read, { cols: 60, rows: 33 }, 32).water;
            const words = [...sampled].map(w => (w ? TERRAIN.WATER : TERRAIN.GRASS));
            const map = encodeTerrain({ cols: 60, rows: 33 }, words, record, null);
            const now = widenTerrain(map, DX, { w: 2080, h: 1040 });
            const after = decodeTerrain(now);
            const field = sampleWater(readWater(now.water), { cols: 65, rows: 33 }, 32).water;
            for (let row = 0; row < 33; row++) {
                for (let c = 0; c < 65; c++) {
                    const word = after.legend[after.cells[row * 65 + c]];
                    if (c >= 2 && c < 62) expect(word).toBe(words[row * 60 + c - 2]);
                    else expect(word === TERRAIN.WATER, `${kind} ${c},${row}`).toBe(field[row * 65 + c] === 1);
                }
            }
        }
    });
});
