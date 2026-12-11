import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { GameState } from '../state/GameState.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as Atlas from '../systems/atlas/Atlas.js';
import * as World from '../systems/world/World.js';
import { generateWorld, generateFarCells, peekKits } from '../systems/world/generate.js';
import { cellId, cellsWithin, ringOf, parseCellId } from '../systems/world/hex.js';
import { STRICT_RINGS } from '../config/worldTablesShape.js';
import { worldTables } from '../config/registries/worldTablesRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import { worldView, groundCells } from '../ui/components/atlas/worldView.js';
import {
    paintWorld, pictureFrame, frameOf, frameCovers, frameRings, landOf, FOG_RGB
} from '../ui/components/atlas/worldPicture.js';
import { mapBounds, mapReach, clampView, ART_SCALE } from '../ui/components/atlas/worldMapLayout.js';
import { mulberry32 } from '../systems/atlas/seededRandom.js';
import { holdWholeWorld } from './fixtures/worldQa.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ The Atlas paints ground and water across everything the window can scroll to. Past the places
 * shown no tile stands, but the ground is there: each cell's kind of land read ahead from the run
 * seed, the same the place takes when it is made later, without making it.
 */

function newGame(seed = 77) {
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    EngineBootstrap.createDefaultGameData();
    World.createWorld({ seed });
}

/** Light the Guild Hall ring stars out to `ring`. */
function lightRingsTo(ring) {
    for (let n = 2; n <= ring; n++) {
        const lock = World.ringLockOf({ ring: n });
        if (lock) GameState.state.progress.guildUpgrades[lock.stars[0].id] = 1;
    }
}

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    SettingsManager.init();
    EngineBootstrap.init();
    GameLoop.stop();
});
beforeEach(() => newGame());
afterAll(() => {
    vi.restoreAllMocks();
    resetMatTuning();
});

describe('the ground read ahead (pure)', () => {
    it('reads every cell\'s kit as the whole world deals it, for any seed', () => {
        const tables = worldTables();
        for (const seed of [1, 77, 4242, 99991, 0xdeadbeef]) {
            const whole = generateWorld({ seed, tables, ...World.lookups() });
            const lazy = generateWorld({ seed, tables, ...World.lookups(), wholeRings: STRICT_RINGS });
            const peeked = peekKits({ world: lazy, tables, upTo: whole.rings });
            for (const cell of whole.cells) {
                if (cell.ring === 0) continue;
                expect(peeked.get(cell.id), `${seed} ${cell.id}`).toBe(cell.kit);
            }
            // Read on past the world's last ring: ground no place stands on, a kit for every cell.
            const further = peekKits({ world: lazy, tables, upTo: whole.rings + 4 });
            for (const c of cellsWithin(whole.rings + 4)) if (c.ring > 0) expect(further.get(cellId(c.q, c.r))).toBeTruthy();
        }
    });

    it('a cell made alone later takes the kit its peek read', () => {
        const tables = worldTables();
        const world = World.currentWorld();
        const peeked = peekKits({ world, tables, upTo: world.rings });
        const far = cellsWithin(world.rings).filter(c => c.ring > STRICT_RINGS).map(c => cellId(c.q, c.r));
        // One at a time, out of order, as the guild might come upon them.
        for (const id of [far[far.length - 1], far[0], far[17]]) {
            const { cells } = generateFarCells({ world, ids: [id], tables, materialsOf: World.lookups().materialsOf });
            expect(cells.map(c => c.id)).toEqual([id]);
            expect(cells[0].kit, id).toBe(peeked.get(id));
        }
    });

    it('makes nothing and changes nothing it is handed', () => {
        const world = World.currentWorld();
        const before = JSON.stringify(world);
        peekKits({ world, tables: worldTables(), upTo: 30 });
        expect(JSON.stringify(world)).toBe(before);
    });
});

describe('⭐ the ground the map paints', () => {
    it('is the world\'s own kit where it holds the place, the peek elsewhere, out to any ring', () => {
        const world = World.currentWorld();
        const shown = World.shownCellIds(world);
        const held = world.cells.find(c => c.ring === 2);
        held.kit = 'some_kit_the_tables_would_not_deal';
        const ground = groundCells(world, world.rings + 6, shown);
        expect(ground).toHaveLength(cellsWithin(world.rings + 6).length);
        const byId = new Map(ground.map(g => [cellId(g.q, g.r), g]));
        expect(byId.get(held.id).kit).toBe(held.kit);
        const peeked = peekKits({ world, tables: worldTables(), upTo: world.rings + 6 });
        for (const g of ground) {
            const id = cellId(g.q, g.r);
            if (g.ring > STRICT_RINGS) expect(g.kit, id).toBe(peeked.get(id));
            expect(g.shown, id).toBe(shown.has(id));
        }
    });

    it('⭐ a place settled later stands on the ground its peek showed', () => {
        const world = World.currentWorld();
        const peekedLand = new Map(groundCells(world, world.rings, World.shownCellIds(world)).map(g => [cellId(g.q, g.r), landOf(g)]));
        expect(world.cells.some(c => c.ring > STRICT_RINGS)).toBe(false);
        // Settle a path out to ring 4 with rings 2 to 6 open: the places beside it are made.
        lightRingsTo(world.rings);
        for (const id of ['1,0', '2,0', '3,0', '4,0']) Atlas.createRegion({ ingredients: [`world_cell_${id}`], cellId: id });
        worldView();
        const made = world.cells.filter(c => c.ring > STRICT_RINGS);
        expect(made.length).toBeGreaterThan(1);
        for (const cell of made) expect(landOf(cell), cell.id).toBe(peekedLand.get(cell.id));
        // And every place of the world, made at last, matches too.
        holdWholeWorld();
        for (const cell of world.cells) expect(landOf(cell), cell.id).toBe(peekedLand.get(cell.id));
    });

    it('⭐ painting the whole view makes no place and changes neither the game nor its save', () => {
        lightRingsTo(STRICT_RINGS + 1);
        Atlas.createRegion({ ingredients: ['world_cell_3,0'], cellId: '3,0' });
        // The map's own reading makes the places that came into sight (the lazy world, as before).
        const view = worldView();
        const world = World.currentWorld();
        const heldIds = world.cells.map(c => c.id);
        const state = JSON.stringify(GameState.state);
        const save = GameState.serializeJson(1);
        const shown = new Set(view.cells.map(c => c.id));
        const frame = frameOf({ minX: -900, maxX: 900, minY: -700, maxY: 700 });
        const ground = groundCells(world, frameRings(frame), shown);
        paintWorld({ cells: ground, rings: view.rings, frame });
        worldView();
        expect(JSON.stringify(GameState.state)).toBe(state);
        expect(GameState.serializeJson(1)).toBe(save);
        expect(world.cells.map(c => c.id)).toEqual(heldIds);
        // Past ring 3 the world still holds only the places in sight: settled, and beside a settled one.
        const far = world.cells.filter(c => c.ring > STRICT_RINGS).map(c => c.id).sort();
        expect(far).toEqual([...World.shownCellIds(world)].filter(id => ringOf(parseCellId(id)) > STRICT_RINGS).sort());
        expect(far.length).toBeGreaterThan(0);
        expect(far.length).toBeLessThan(6 * (STRICT_RINGS + 1));
    });
});

describe('⭐ the picture: ground and water to every edge', () => {
    const fogs = new Set([0, 1, 2, 3, 4, 5, 6].map(d => `${FOG_RGB[0] + d},${FOG_RGB[1]},${FOG_RGB[2]}`));
    const rgbAt = (pic, x, y) => {
        const i = (y * pic.width + x) * 4;
        return `${pic.data[i]},${pic.data[i + 1]},${pic.data[i + 2]}`;
    };

    it('paints every pixel of a frame far past the places shown as ground or water, no fog', () => {
        const world = World.currentWorld();
        const shown = World.shownCellIds(world);
        const frame = frameOf({ minX: -1000, maxX: 1100, minY: -700, maxY: 760 });
        const pic = paintWorld({ cells: groundCells(world, frameRings(frame), shown), rings: STRICT_RINGS, frame });
        expect([pic.width, pic.height]).toEqual([frame.width, frame.height]);
        let fog = 0;
        for (let y = 0; y < pic.height; y++) for (let x = 0; x < pic.width; x++) if (fogs.has(rgbAt(pic, x, y))) fog++;
        expect(fog).toBe(0);
        // Water among the ground: the Riverside's tones somewhere past the places shown.
        const water = new Set(['#4a83b0', '#3f76a2', '#356993'].map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(',')));
        let wet = 0;
        for (let y = 0; y < pic.height; y += 2) for (let x = 0; x < pic.width; x += 2) if (water.has(rgbAt(pic, x, y))) wet++;
        expect(wet).toBeGreaterThan(100);
    });

    it('the ground lies still on the world: two frames paint the same pixels where they overlap', () => {
        const world = World.currentWorld();
        const shown = World.shownCellIds(world);
        const big = frameOf({ minX: -700, maxX: 650, minY: -500, maxY: 520 });
        const ground = groundCells(world, frameRings(big), shown);
        const b = paintWorld({ cells: ground, rings: STRICT_RINGS, frame: big });
        // One frame on the grid, one off it (its middle on no multiple of four).
        const odd = pictureFrame(STRICT_RINGS);
        expect(odd.originX % 4).not.toBe(0);
        for (const small of [frameOf({ minX: -300, maxX: 420, minY: -260, maxY: 300 }), odd]) {
            expect(frameCovers(big, small)).toBe(true);
            expect(frameCovers(small, big)).toBe(false);
            const a = paintWorld({ cells: ground, rings: STRICT_RINGS, frame: small });
            const EDGE = 12;
            let diff = 0;
            for (let y = EDGE; y < small.height - EDGE; y++) {
                for (let x = EDGE; x < small.width - EDGE; x++) {
                    const bx = x - small.originX + big.originX;
                    const by = y - small.originY + big.originY;
                    if (rgbAt(a, x, y) !== rgbAt(b, bx, by)) diff++;
                }
            }
            expect(diff).toBe(0);
        }
    });

    it('only a place shown casts a tile\'s shadow: past them the ground carries no mark of a tile', () => {
        const world = World.currentWorld();
        const frame = pictureFrame(STRICT_RINGS);
        const ground = groundCells(world, frameRings(frame), new Set());
        const bare = paintWorld({ cells: ground, rings: STRICT_RINGS, frame });
        const shown = new Set(['0,0', '1,0']);
        const tiled = paintWorld({ cells: ground.map(g => ({ ...g, shown: shown.has(cellId(g.q, g.r)) })), rings: STRICT_RINGS, frame });
        // Every pixel that differs lies by one of the two tiles shown.
        let diff = 0;
        for (let y = 0; y < frame.height; y++) {
            for (let x = 0; x < frame.width; x++) {
                if (rgbAt(bare, x, y) === rgbAt(tiled, x, y)) continue;
                diff++;
                const px = x - frame.originX;
                const py = y - frame.originY;
                const nearTile = [[0, 0], [63, 36]].some(([cx, cy]) => Math.hypot(px - cx, py - cy) < 52);
                expect(nearTile, `${px},${py}`).toBe(true);
            }
        }
        expect(diff).toBeGreaterThan(0);
    });

    it('a frame is rounded out on a grid, and knows how far out in rings it reaches', () => {
        const f = frameOf({ minX: -10, maxX: 10, minY: -5, maxY: 70 });
        expect(f.originX % 64).toBe(0);
        expect(f.originX).toBeGreaterThanOrEqual(10);
        expect(f.width - f.originX).toBeGreaterThanOrEqual(10);
        expect(f.height - f.originY).toBeGreaterThanOrEqual(70);
        expect(frameCovers(f, f)).toBe(true);
        expect(frameRings(pictureFrame(3))).toBeGreaterThanOrEqual(6);
        expect(frameRings(frameOf({ minX: -2000, maxX: 2000, minY: -1000, maxY: 1000 }))).toBeGreaterThan(frameRings(pictureFrame(6)));
    });
});

describe('everything the window can show', () => {
    it('covers every view a drag or the wheel can reach, whatever the window and the strips along its edges', () => {
        const random = mulberry32(5);
        for (let t = 0; t < 200; t++) {
            const rings = 1 + Math.floor(random() * 6);
            const cells = cellsWithin(rings).filter(() => random() < 0.7);
            const bounds = mapBounds([{ q: 0, r: 0 }, ...cells]);
            const edge = { left: Math.floor(random() * 300), top: Math.floor(random() * 60), right: Math.floor(random() * 400), bottom: Math.floor(random() * 120) };
            const room = { w: 300 + Math.floor(random() * 3500), h: 200 + Math.floor(random() * 2000) };
            const sight = { w: Math.max(0, room.w - edge.left - edge.right), h: Math.max(0, room.h - edge.top - edge.bottom) };
            const reach = mapReach(bounds, sight, edge);
            const frame = frameOf({ minX: reach.minX / ART_SCALE, maxX: reach.maxX / ART_SCALE, minY: reach.minY / ART_SCALE, maxY: reach.maxY / ART_SCALE });
            for (let k = 0; k < 20; k++) {
                const at = clampView({ x: (random() - 0.5) * 20000, y: (random() - 0.5) * 20000 }, sight, bounds);
                // What the window shows, in art px from the Hall's middle.
                const left = (-at.x - edge.left) / ART_SCALE;
                const top = (-at.y - edge.top) / ART_SCALE;
                const right = left + room.w / ART_SCALE;
                const bottom = top + room.h / ART_SCALE;
                expect(left).toBeGreaterThanOrEqual(-frame.originX);
                expect(top).toBeGreaterThanOrEqual(-frame.originY);
                expect(right).toBeLessThanOrEqual(frame.width - frame.originX);
                expect(bottom).toBeLessThanOrEqual(frame.height - frame.originY);
            }
        }
    });
});
