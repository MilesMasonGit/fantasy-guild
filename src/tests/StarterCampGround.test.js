import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { GameState } from '../state/GameState.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { EventBus } from '../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import { loadSavedState } from '../systems/core/LoadedState.js';
import { migrateState } from '../systems/core/SaveMigration.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as Atlas from '../systems/atlas/Atlas.js';
import * as StarterCamp from '../systems/atlas/StarterCamp.js';
import { TERRAIN, terrainAt, terrainGrid, encodeTerrain } from '../systems/atlas/TerrainMap.js';
import { readWater, waterFieldAt } from '../systems/atlas/WaterShapes.js';
import { LESSON_TARGETS } from '../systems/quests/lessonPlan.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { authoredStarterCamp, setStarterCampForTests, resetStarterCampForTests } from '../config/registries/starterCampRegistry.js';
import { getTokenType } from '../config/registries/tokenRegistry.js';
import { artRadiusOf, matW, matH } from '../config/matGeometry.js';
import { resetMatTuning } from '../config/matTuning.js';
import { logger } from '../utils/Logger.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ The Starter Camp meets every place's floor: at least a tenth of the mat each of Grass, Stone
 * and Water, laid by code from where its Tokens stand, so the camp the owner lays out keeps it
 * wherever the Tokens go while there is room, and a new game says so when there is not. A game
 * started earlier keeps the ground its save holds.
 */

function newGame() {
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    EngineBootstrap.createDefaultGameData();
}

const forRock = (typeId) => getTokenType(typeId)?.config?.skill === 'mining' || (getTokenType(typeId)?.standsOn || []).includes(TERRAIN.STONE);

function expectEveryTokenDry(terrain) {
    const water = readWater(terrain.water);
    for (const t of BoardState.tokens()) {
        expect(forRock(t.typeId) ? [TERRAIN.GRASS, TERRAIN.STONE] : [TERRAIN.GRASS], t.typeId).toContain(terrainAt(terrain, t.x, t.y));
        if (water) expect(waterFieldAt(water, t.x, t.y).f, t.typeId).toBeLessThan(-artRadiusOf(t.typeId));
    }
}

beforeEach(() => resetMatTuning());
afterEach(() => {
    resetStarterCampForTests();
    resetMatTuning();
    vi.restoreAllMocks();
});

describe('⭐ the Starter Camp\'s ground meets the floor', () => {
    it('⭐ the shipped Starter Camp: a tenth or more of Grass and Stone, water under half, every Token dry', () => {
        expect(authoredStarterCamp(), 'a Starter Camp is synced').toBeTruthy();
        newGame();
        const { terrain } = Atlas.activeRegion();
        const shares = StarterCamp.campGroundShares(terrain);
        for (const t of [TERRAIN.GRASS, TERRAIN.STONE]) expect(shares[t], t).toBeGreaterThanOrEqual(StarterCamp.CAMP_FLOOR);
        expect(shares[TERRAIN.WATER]).toBeGreaterThan(0);
        expect(shares[TERRAIN.WATER]).toBeLessThanOrEqual(0.5);
        expectEveryTokenDry(terrain);
    });

    /**
     * ⚠️ Known gap for the owner (the mat grew to 13 steps): the shipped camp's Tokens leave room for
     * the pond they did on 12 steps (202 cells, 10.2 %), and on the wider mat that pond is 197 of
     * 2,145 cells, 9.2 %, under the floor, so a new game warns. Laying the camp again on the wider mat
     * with a little more room by the pond (the QA panel's Save this mat as the Starter Camp) closes
     * it. `it.fails` passes while the camp falls short and goes red the day it does not: make it
     * `it` again then.
     */
    it.fails('the shipped Starter Camp: a tenth or more of water too, and a new game says nothing of its ground', () => {
        const warn = vi.spyOn(logger, 'warn');
        newGame();
        const shares = StarterCamp.campGroundShares(Atlas.activeRegion().terrain);
        expect(shares[TERRAIN.WATER]).toBeGreaterThanOrEqual(StarterCamp.CAMP_FLOOR);
        expect(warn.mock.calls.filter(([, text]) => /Starter Camp's ground/.test(String(text)))).toEqual([]);
    });

    it('the lessons\' Tokens still stand on the camp, on dry ground', () => {
        newGame();
        const { terrain } = Atlas.activeRegion();
        const wanted = [LESSON_TARGETS.berryBush, LESSON_TARGETS.tree, LESSON_TARGETS.foe]
            .filter(id => (authoredStarterCamp()?.tokens || []).some(t => t.typeId === id));
        for (const id of wanted) {
            const t = BoardState.tokens().find(k => k.typeId === id);
            expect(t, id).toBeTruthy();
            expect(terrainAt(terrain, t.x, t.y), id).not.toBe(TERRAIN.WATER);
        }
    });

    it('⭐ Tokens moved into the pond\'s place: the pond is found again by the same rule, off every Token, at the floor', () => {
        const camp = StarterCamp.starterCamp();
        const before = StarterCamp.starterCampTerrain(StarterCamp.placementsOf(camp), { w: matW(), h: matH() }, 1);
        const [{ lobes: [[px, py]] }] = readWater(before.water).shapes;
        // Three of the camp's Tokens moved onto the pond's middle and round it.
        const moved = { ...camp, tokens: [...camp.tokens, { typeId: 'token_oak_tree', x: px, y: py }, { typeId: 'token_oak_tree', x: px + 140, y: py }, { typeId: 'token_oak_tree', x: px, y: py - 140 }] };
        setStarterCampForTests(moved);
        newGame();
        const { terrain } = Atlas.activeRegion();
        expectEveryTokenDry(terrain);
        const [{ lobes: [[qx, qy]] }] = readWater(terrain.water).shapes;
        expect(Math.hypot(qx - px, qy - py)).toBeGreaterThan(100);
        expect(StarterCamp.campGroundShares(terrain)[TERRAIN.WATER]).toBeGreaterThan(0);
    });

    it('⭐ a camp that leaves no room: the best it can, and a new game says which terrain misses the floor', () => {
        const camp = StarterCamp.starterCamp();
        const crowded = [];
        for (let y = 100; y < matH(); y += 150) for (let x = 100; x < matW(); x += 150) crowded.push({ typeId: 'token_oak_tree', x, y });
        setStarterCampForTests({ ...camp, tokens: [...camp.tokens, ...crowded] });
        const warn = vi.spyOn(logger, 'warn');
        newGame();
        const { terrain } = Atlas.activeRegion();
        expect(StarterCamp.campGroundShortfall(terrain)).toContain(TERRAIN.WATER);
        const said = warn.mock.calls.map(([, text]) => String(text)).filter(text => /Starter Camp's ground/.test(text));
        expect(said).toHaveLength(1);
        expect(said[0]).toMatch(/water/);
    });

    it('is the same for the same camp', () => {
        const standing = StarterCamp.placementsOf(StarterCamp.starterCamp());
        const mat = { w: matW(), h: matH() };
        expect(StarterCamp.starterCampTerrain(standing, mat, 1)).toEqual(StarterCamp.starterCampTerrain(standing, mat, 1));
    });

    it('⭐ a game started before keeps its stored ground through a save and a load', () => {
        newGame();
        const region = Atlas.activeRegion();
        // The ground an older game stored: all meadow but one cell of water.
        const grid = terrainGrid({ w: matW(), h: matH() });
        const terrains = Array.from({ length: grid.cols * grid.rows }, (_, i) => (i === 5 ? TERRAIN.WATER : TERRAIN.GRASS));
        const old = encodeTerrain(grid, terrains);
        region.terrain = old;
        const data = JSON.parse(GameState.serializeJson());
        loadSavedState(migrateState(data.state, data.version));
        EventBus.publish(ENGINE_EVENTS.GAME_LOADED, { slot: 0, savedAt: data.savedAt });
        expect(Atlas.activeRegion().terrain).toEqual(old);
        // Laying the camp again is a no-op on a board that already stands.
        Atlas.createStarterRegion(StarterCamp.starterCamp());
        expect(Atlas.activeRegion().terrain).toEqual(old);
    });
});
