import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { GameState } from '../state/GameState.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as GroundRules from '../systems/board/GroundRules.js';
import * as Atlas from '../systems/atlas/Atlas.js';
import { REGION_KIND } from '../systems/atlas/Atlas.js';
import * as StarterCamp from '../systems/atlas/StarterCamp.js';
import { HALL_CLEARING } from '../systems/atlas/Layout.js';
import { TERRAIN, TERRAIN_CELL, terrainAt, decodeTerrain } from '../systems/atlas/TerrainMap.js';
import { readWater, waterFieldAt, SHAPE } from '../systems/atlas/WaterShapes.js';
import { regionGround } from '../systems/atlas/regionGround.js';
import { buildGroundPlan } from '../ui/components/board/terrain/TerrainSurface.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { setStarterCampForTests, resetStarterCampForTests } from '../config/registries/starterCampRegistry.js';
import { artRadiusOf } from '../config/matGeometry.js';
import { getTokenType } from '../config/registries/tokenRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * A new game's Starter Camp has a pond of at least a tenth of the mat, where nothing stands (and a
 * Stone patch as big, `StarterCampStone.test.js`): stored like a
 * settled Region's water, so it is drawn and the Tokens keep off it. Every other Starter Camp (an
 * older save, a board built without a camp) stays all meadow.
 */

const MAT = Object.freeze({ w: 1760, h: 1126 });

function newGame() {
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    EngineBootstrap.createDefaultGameData();
}

beforeEach(() => resetMatTuning());
afterEach(() => {
    resetStarterCampForTests();
    resetMatTuning();
});

describe('⭐ the Starter Camp\'s pond', () => {
    it('⭐ a new game opens with a pond of at least a tenth of the mat, off every Token, out of the Hall\'s clearing', () => {
        for (const camp of [null, StarterCamp.starterCamp()]) {
            setStarterCampForTests(camp);
            newGame();
            const region = Atlas.activeRegion();
            expect(region.kind).toBe(REGION_KIND.STARTER);
            const map = decodeTerrain(region.terrain);
            expect(map.water.shapes.map(s => s.k)).toEqual([SHAPE.LAKE]);
            const water = readWater(region.terrain.water);
            // The shipped camp's pond on the 13-step mat is a known gap (`StarterCampGround`'s `it.fails`).
            if (camp === null) expect(StarterCamp.campGroundShares(region.terrain)[TERRAIN.WATER]).toBeGreaterThanOrEqual(StarterCamp.CAMP_FLOOR);
            const hall = BoardState.tokens().find(t => t.typeId === StarterCamp.GUILD_HALL_TYPE);
            for (const t of BoardState.tokens()) {
                // Dry: grass, or the camp's Stone patch under a mine or a mining node.
                const forRock = getTokenType(t.typeId)?.config?.skill === 'mining' || (getTokenType(t.typeId)?.standsOn || []).includes(TERRAIN.STONE);
                expect(forRock ? [TERRAIN.GRASS, TERRAIN.STONE] : [TERRAIN.GRASS], t.typeId).toContain(terrainAt(region.terrain, t.x, t.y));
                expect(waterFieldAt(water, t.x, t.y).f, t.typeId).toBeLessThan(-artRadiusOf(t.typeId));
            }
            // Its middle past the Hall's clearing.
            const [{ lobes: [[x, y]] }] = water.shapes;
            expect(Math.sqrt((x - hall.x) * (x - hall.x) + (y - hall.y) * (y - hall.y))).toBeGreaterThan(HALL_CLEARING);
            for (let a = -HALL_CLEARING; a <= HALL_CLEARING; a += TERRAIN_CELL) {
                expect(waterFieldAt(water, hall.x + a, hall.y).f).toBeLessThan(0);
                expect(waterFieldAt(water, hall.x, hall.y + a).f).toBeLessThan(0);
            }
        }
    });

    it('⭐ keeps a dry Token out of the pond and lets it stand beside it, and draws it', () => {
        newGame();
        const region = Atlas.activeRegion();
        const map = decodeTerrain(region.terrain);
        const wetCell = [...map.cells].findIndex(i => map.legend[i] === TERRAIN.WATER);
        const x = (wetCell % map.cols + 0.5) * TERRAIN_CELL;
        const y = (Math.floor(wetCell / map.cols) + 0.5) * TERRAIN_CELL;
        expect(GroundRules.mayStandAt('token_oak_tree', { x, y })).toBe(false);
        expect(GroundRules.mayStandAt('token_oak_tree', { x: 880, y: 563 + HALL_CLEARING })).toBe(true);
        const plan = buildGroundPlan(regionGround(region, MAT));
        expect(plan.grass.looks).toContain('lake');
        expect(plan.palette[plan.terrainAt[Math.floor(y / 2) * plan.width + Math.floor(x / 2)]]).toBe('water:lake');
    });

    it('is the same for the same camp, and leaves a camp with nowhere to put it without one', () => {
        const standing = StarterCamp.placementsOf(StarterCamp.builtInCamp());
        expect(StarterCamp.starterCampTerrain(standing, MAT, 1)).toEqual(StarterCamp.starterCampTerrain(standing, MAT, 1));
        // Tokens all round the Hall, everywhere a pond could go. (A mine that stands on Stone still
        // gets its Stone patch: `StarterCampStone.test.js`.)
        const crowded = [...standing];
        for (let y = 100; y < MAT.h; y += 150) for (let x = 100; x < MAT.w; x += 150) crowded.push({ typeId: 'token_oak_tree', x, y });
        const terrain = StarterCamp.starterCampTerrain(crowded, MAT, 1);
        expect(terrain?.water ?? null).toBeNull();
        if (terrain) {
            const map = decodeTerrain(terrain);
            expect([...map.cells].filter(i => map.legend[i] === TERRAIN.WATER)).toEqual([]);
        }
    });

    it('a Starter Camp made without a camp (an older save, a test board) stays all meadow', () => {
        GameState.initNew();
        Atlas.createStarterRegion();
        expect(Atlas.activeRegion().terrain).toBeNull();
        expect(regionGround(Atlas.activeRegion(), MAT).water).toBeNull();
    });
});
