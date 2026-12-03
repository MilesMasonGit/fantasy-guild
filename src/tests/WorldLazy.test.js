import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { GameState } from '../state/GameState.js';
import { validateSaveData } from '../state/StateSchema.js';
import { migrateState } from '../systems/core/SaveMigration.js';
import { loadSavedState } from '../systems/core/LoadedState.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as Atlas from '../systems/atlas/Atlas.js';
import * as World from '../systems/world/World.js';
import { SETTLE_TEXT } from '../systems/world/Settling.js';
import { generateWorld, generateFarCells, wholeRingsOf } from '../systems/world/generate.js';
import { WORLD_CHECK } from '../systems/world/checks.js';
import { cellId, cellsWithin, neighbours, parseCellId, ringOf } from '../systems/world/hex.js';
import { STRICT_RINGS } from '../config/worldTablesShape.js';
import { worldTables } from '../config/registries/worldTablesRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import { FIXTURE_WORLD_TABLES, FIXTURE_LOOKUPS } from './fixtures/worldTables.js';
import { meetFrontierPrices } from './fixtures/worldQa.js';
import { worldView } from '../ui/components/atlas/worldView.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

// A place written takes a mat; under the whole suite's load a few of them take many seconds.
vi.setConfig({ testTimeout: 180000 });

/**
 * ⭐ The world past ring 3 is made as the guild comes to see it: rings 1 to 3 whole from the start;
 * past them only the settled places and the places beside them in rings the guild may settle, each
 * made exactly as the whole world would hold it (same seed, same place), so a save and the bench
 * read the same world. A save from before, holding every ring, keeps them as they were.
 */

const SEED = 4242;
const json = (x) => JSON.stringify(x);
const isFar = (c) => c.ring > STRICT_RINGS;

function newGame() {
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    EngineBootstrap.createDefaultGameData();
    World.createWorld({ seed: SEED });
}

const world = () => World.currentWorld();
const heldFar = () => world().cells.filter(isFar).map(c => c.id).sort();
const shownFar = () => [...World.shownCellIds()].filter(id => ringOf(parseCellId(id)) > STRICT_RINGS).sort();
/** The whole world this game's seed gives, as the new-game screen rolls it. */
const whole = () => World.previewWorld(world().seed);

/** Light the ring star of every ring from 2 to `last`, as bought. */
function lightRings(last) {
    for (let ring = 2; ring <= last; ring++) {
        const lock = World.ringLockOf({ ring });
        if (lock) GameState.state.progress.guildUpgrades[lock.stars[0].id] = 1;
    }
}

/** Write a place on cell `id` for free, as the QA panel's scenes do; the guild stays where it is. */
function settleFree(id) {
    World.growWorld();
    const cell = world().cells.find(c => c.id === id);
    expect(cell, id).toBeTruthy();
    expect(World.writePlace(cell, { cellId: id, save: false }).success, id).toBe(true);
}

/** The path from the Hall straight out along the first side: `1,0`, `2,0`, … `n,0`. */
const pathTo = (n) => Array.from({ length: n }, (_, i) => `${i + 1},0`);

const besideIds = (id) => neighbours(parseCellId(id)).map(n => cellId(n.q, n.r));

beforeEach(() => newGame());
afterEach(() => {
    resetMatTuning();
    vi.restoreAllMocks();
});

describe('⭐ a place made late is the place the whole world holds (pure)', () => {
    const cases = () => [
        ['the fixture tables', FIXTURE_WORLD_TABLES, FIXTURE_LOOKUPS, 12],
        ['the tables in force', worldTables(), World.lookups(), 6]
    ];

    it('⭐ the strict rings made alone are the whole world\'s, and each far cell made alone from them is the whole world\'s cell', () => {
        for (const [name, tables, lookups, seeds] of cases()) {
            for (let s = 1; s <= seeds; s++) {
                const seed = (s * 2654435761) >>> 0;
                const eager = generateWorld({ seed, tables, ...lookups });
                const core = generateWorld({ seed, tables, ...lookups, wholeRings: STRICT_RINGS });
                const far = eager.cells.filter(isFar);
                expect(far.length, name).toBeGreaterThan(0);
                expect(json(core.cells), `${name} ${seed}`).toBe(json(eager.cells.filter(c => !isFar(c))));
                const farIds = new Set(far.map(c => c.id));
                expect(json(core.problems)).toBe(json(eager.problems.filter(p => !farIds.has(p.cellId))));
                expect(core).toMatchObject({ rings: eager.rings, wedges: eager.wedges, wholeRings: STRICT_RINGS, seed: eager.seed });
                for (const cell of far) {
                    const made = generateFarCells({ world: core, ids: [cell.id], tables, materialsOf: lookups.materialsOf });
                    expect(made.cells.map(json), `${name} ${seed} ${cell.id}`).toEqual([json(cell)]);
                    expect(json(made.problems)).toBe(json(eager.problems.filter(p => p.cellId === cell.id)));
                }
            }
        }
    });

    it('in any order and any company, the ring inside held or not, a far cell is the same', () => {
        const tables = worldTables();
        const { materialsOf, hallOrigins } = World.lookups();
        const eager = generateWorld({ seed: SEED, tables, materialsOf, hallOrigins });
        const core = generateWorld({ seed: SEED, tables, materialsOf, hallOrigins, wholeRings: STRICT_RINGS });
        const byId = new Map(eager.cells.map(c => [c.id, json(c)]));
        const outer = eager.cells.filter(c => c.ring === eager.rings).map(c => c.id);
        // Every outer cell at once, backwards, with nothing of the rings inside it held.
        const all = generateFarCells({ world: core, ids: [...outer].reverse(), tables, materialsOf });
        expect(all.cells.map(c => c.id)).toEqual(outer);
        for (const c of all.cells) expect(json(c)).toBe(byId.get(c.id));
        // With part of the ring inside held (as made earlier), and a cell from each ring asked together.
        const inside = eager.cells.filter(c => c.ring === eager.rings - 1).filter((_, i) => i % 3 === 0);
        const partly = { ...core, cells: [...core.cells, ...inside] };
        const mixed = [outer[5], eager.cells.find(c => c.ring === STRICT_RINGS + 1).id, outer[0]];
        for (const c of generateFarCells({ world: partly, ids: mixed, tables, materialsOf }).cells) expect(json(c)).toBe(byId.get(c.id));
        // What the world holds, or is no far cell of it, is not made.
        expect(generateFarCells({ world: core, ids: ['0,0', '1,0', '9,9', 'qa_highland', '3,0'], tables, materialsOf }).cells).toEqual([]);
        expect(generateFarCells({ world: partly, ids: [inside[0].id], tables, materialsOf }).cells).toEqual([]);
    });
});

describe('⭐ a new game holds the strict rings whole and, past them, only what is in sight', () => {
    it('⭐ rings 0 to 3 whole and nothing past them; the map shows those 37', () => {
        expect(world().cells).toHaveLength(37);
        expect(wholeRingsOf(world())).toBe(STRICT_RINGS);
        expect(world().rings).toBeGreaterThan(STRICT_RINGS);
        expect(World.shownCellIds().size).toBe(37);
        const view = worldView();
        expect(view.cells).toHaveLength(37);
        expect(view.rings).toBe(STRICT_RINGS);
        expect(heldFar()).toEqual([]);
    });

    it('⭐ a ring-3 place settled: the ring-4 places beside it come into sight once ring 4 is open, made then, each the whole world\'s', () => {
        lightRings(STRICT_RINGS);
        for (const id of pathTo(STRICT_RINGS)) settleFree(id);
        // Ring 4 waits for its star: nothing past ring 3 shows or is made.
        expect(World.ringLockOf({ ring: STRICT_RINGS + 1 })).not.toBeNull();
        worldView();
        expect(heldFar()).toEqual([]);
        expect(shownFar()).toEqual([]);

        lightRings(STRICT_RINGS + 1);
        const view = worldView();
        const beside = besideIds(`${STRICT_RINGS},0`).filter(id => ringOf(parseCellId(id)) === STRICT_RINGS + 1).sort();
        expect(beside.length).toBeGreaterThan(0);
        expect(heldFar()).toEqual(beside);
        expect(shownFar()).toEqual(beside);
        expect(view.cells.filter(isFar).map(c => c.id).sort()).toEqual(beside);
        expect(view.rings).toBe(STRICT_RINGS + 1);
        const eager = new Map(whole().cells.map(c => [c.id, json(c)]));
        for (const cell of world().cells) expect(json(cell), cell.id).toBe(eager.get(cell.id));
    });

    it('⭐ settling one place in ring 5 makes its neighbours, never all of ring 6', () => {
        lightRings(world().rings);
        const path = pathTo(STRICT_RINGS + 2);
        for (const id of path) settleFree(id);
        const settled = new Set(['0,0', ...path]);
        // Every far place held is settled or beside a settled one, and every far place beside one is held.
        const expected = new Set();
        for (const id of settled) {
            if (ringOf(parseCellId(id)) > STRICT_RINGS) expected.add(id);
            for (const n of besideIds(id)) {
                const ring = ringOf(parseCellId(n));
                if (ring > STRICT_RINGS && ring <= world().rings) expected.add(n);
            }
        }
        worldView();
        expect(heldFar()).toEqual([...expected].sort());
        expect(shownFar()).toEqual([...expected].sort());
        const ringSix = world().cells.filter(c => c.ring === STRICT_RINGS + 3);
        expect(ringSix.length).toBeGreaterThan(0);
        expect(ringSix.length).toBeLessThan(6 * (STRICT_RINGS + 3));
        for (const c of ringSix) expect(besideIds(path[path.length - 1]), c.id).toContain(c.id);
    });

    it('a place past ring 3 settles from the map like any other, at the whole world\'s price', () => {
        lightRings(STRICT_RINGS + 1);
        for (const id of pathTo(STRICT_RINGS)) settleFree(id);
        const far = `${STRICT_RINGS + 1},0`;
        worldView();
        expect(meetFrontierPrices().success).toBe(true);
        const cell = world().cells.find(c => c.id === far);
        expect(json(cell.requires)).toBe(json(whole().cells.find(c => c.id === far).requires));
        const done = World.settleCell(far);
        expect(done.success).toBe(true);
        expect(Atlas.getRegion(done.region.id).cellId).toBe(far);
        expect(World.activeCellId()).toBe(far);
        // Its own neighbours past it come into sight with it.
        expect(heldFar()).toEqual(expect.arrayContaining(besideIds(far).filter(id => ringOf(parseCellId(id)) === STRICT_RINGS + 1)));
    });

    it('a place behind a ring star is refused with its star named, and nothing is made', () => {
        lightRings(STRICT_RINGS);
        for (const id of pathTo(STRICT_RINGS)) settleFree(id);
        const refused = World.settleCell(`${STRICT_RINGS + 1},0`);
        expect(refused).toMatchObject({ success: false, reason: SETTLE_TEXT.RING_LOCKED, lock: { ring: STRICT_RINGS + 1 } });
        expect(World.settleCell(`${STRICT_RINGS + 2},0`)).toMatchObject({ success: false, reason: SETTLE_TEXT.BEYOND });
        expect(World.settleCell('99,0')).toMatchObject({ success: false, reason: SETTLE_TEXT.NO_CELL });
        expect(heldFar()).toEqual([]);
    });

    it('a save keeps the far places made, to the last field; loading makes nothing new and finds no hole', () => {
        lightRings(STRICT_RINGS + 1);
        for (const id of pathTo(STRICT_RINGS)) settleFree(id);
        worldView();
        const before = json(world());
        const saved = JSON.parse(GameState.serializeJson());
        expect(validateSaveData(saved).valid).toBe(true);
        const loaded = migrateState(saved.state, saved.version);
        expect(json(loaded.world)).toBe(before);
        loadSavedState(loaded);
        worldView();
        expect(json(world())).toBe(before);
        expect(World.findingsOf(world()).filter(f => f.check === WORLD_CHECK.SHAPE)).toEqual([]);
    });

    it('generating draws nothing from Math.random', () => {
        lightRings(world().rings);
        const spy = vi.spyOn(Math, 'random');
        World.ensureCells(cellsWithin(world().rings).map(c => cellId(c.q, c.r)));
        expect(spy).not.toHaveBeenCalled();
        expect(world().cells).toHaveLength(whole().cells.length);
    });
});

describe('⭐ a save from before, holding every ring, loads and plays as it was', () => {
    /** This game's world as a save from before holds it: every ring, made at the new game. */
    function oldSave() {
        GameState.state.world = whole();
        expect(GameState.state.world.wholeRings).toBeUndefined();
        const saved = JSON.parse(GameState.serializeJson());
        expect(validateSaveData(saved).valid).toBe(true);
        loadSavedState(migrateState(saved.state, saved.version));
        return json(world());
    }

    it('⭐ keeps every place it holds; the map shows only the strict rings and what is in sight', () => {
        const before = oldSave();
        expect(world().cells).toHaveLength(whole().cells.length);
        const view = worldView();
        expect(view.cells).toHaveLength(37);
        expect(json(world())).toBe(before);
        expect(World.findingsOf(world()).filter(f => f.check === WORLD_CHECK.SHAPE)).toEqual([]);
    });

    it('⭐ settles out past ring 3 on the places it holds, none made again', () => {
        oldSave();
        const held = new Map(world().cells.map(c => [c.id, c]));
        lightRings(STRICT_RINGS + 1);
        for (const id of pathTo(STRICT_RINGS)) settleFree(id);
        const view = worldView();
        const beside = besideIds(`${STRICT_RINGS},0`).filter(id => ringOf(parseCellId(id)) === STRICT_RINGS + 1).sort();
        expect(view.cells.filter(isFar).map(c => c.id).sort()).toEqual(beside);
        // The very cells it held, not new ones.
        for (const c of world().cells) expect(c, c.id).toBe(held.get(c.id));
        expect(meetFrontierPrices().success).toBe(true);
        expect(World.settleCell(beside[0]).success).toBe(true);
        expect(World.activeCellId()).toBe(beside[0]);
    });
});
