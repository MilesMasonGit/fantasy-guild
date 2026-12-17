// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { GameState } from '../state/GameState.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as GroundRules from '../systems/board/GroundRules.js';
import * as Atlas from '../systems/atlas/Atlas.js';
import * as StarterCamp from '../systems/atlas/StarterCamp.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { START_GROUND } from '../config/startGround.js';
import {
    START_GROUND_ID, START_GROUND_DRAW_SEED, startGroundTerrain, startGroundShift, isStartGround
} from '../systems/atlas/StartGround.js';
import { widenTerrain, widenToShippedMat } from '../systems/atlas/MatWidening.js';
import { decodeTerrain, terrainOfGround, TERRAIN } from '../systems/atlas/TerrainMap.js';
import { decodeFine } from '../systems/atlas/FineGround.js';
import { regionGroundCounts } from '../systems/atlas/regionGround.js';
import { setStarterCampForTests, resetStarterCampForTests, authoredStarterCamp } from '../config/registries/starterCampRegistry.js';
import { normaliseStarterCamp } from '../config/starterCampShape.js';
import { matW, matH } from '../config/matGeometry.js';
import { resetMatTuning, setMatTuning } from '../config/matTuning.js';
import { FLOOR } from '../config/groundRecipe.js';
import { openStartGround } from '../ui/dev/starterCampDev.js';
import { devPlaceToken } from '../ui/dev/qaTools.js';
import { makeGround } from '../systems/atlas/GroundMaker.js';
import { fieldsToFarmland } from '../systems/core/fieldsToFarmland.js';

vi.mock('../systems/core/NotificationSystem.js', () => import('./fixtures/mocks/notificationSystemAll.js'));
vi.mock('../systems/progression/RegistryManager.js', () => import('./fixtures/mocks/registryManager.js'));
// ⚠️ The ground maker never runs for the start ground: were it called by a new game, every test of a
// new game on the start ground here would throw. The rest of the game is untouched.
vi.mock('../systems/atlas/GroundMaker.js', async (load) => ({
    ...(await load()),
    makeGround: () => { throw new Error('the ground maker ran'); }
}));

/**
 * ⭐ The start ground: the Meadow the owner picked (candidate F of the pick page) is stored whole in
 * the game and is the ground of every new game whose Starter Camp was laid out on it, the same in
 * every game whatever the world seed, and never made again. The QA panel opens it empty to lay the
 * camp out on, and saving the mat keeps the ground with the Tokens. A game already started keeps
 * the ground it has.
 */

/** Candidate F's fingerprint on the pick page (`docs/active/research/start_area/candidates.json`). */
const PICKED = 'faab1e383d01ac8ac39657a3f6691c3977b3d885bf3bd5709ea909927fa188e5';
/**
 * ⚠️ The start ground as every new game on the shipped mat stores it. A different value means every
 * new game's start place changed: only ever on purpose.
 */
const SHIPPED = '325465ae78dc3b91043f95f3eb02fcaf28f00e5a18459264dee9d12cd783cf69';

const sha = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const SHIPPED_MAT = { w: 2080, h: 1040 };

/** A camp laid out on the start ground, as the QA panel's save writes it. */
const ON_GROUND = Object.freeze({
    savedAt: '2026-12-10T12:00:00.000Z',
    mat: SHIPPED_MAT,
    hall: { x: 1040, y: 520 },
    tokens: [
        { typeId: 'token_oak_forest', x: 760, y: 420 },
        { typeId: 'token_copper_ore_vein', x: 300, y: 800 }
    ],
    bank: { item_oak_wood: 4 },
    ground: START_GROUND_ID
});

function newGame(worldSeed) {
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    EngineBootstrap.createDefaultGameData({ worldSeed });
}

const shares = (terrain) => {
    const map = decodeTerrain(terrain);
    const n = { [TERRAIN.GRASS]: 0, [TERRAIN.STONE]: 0, [TERRAIN.WATER]: 0 };
    for (const k of map.cells) n[terrainOfGround(map.legend[k])]++;
    return Object.fromEntries(Object.entries(n).map(([t, c]) => [t, c / map.cells.length]));
};

beforeEach(() => resetMatTuning());
afterEach(() => {
    resetStarterCampForTests();
    resetMatTuning();
});

describe('the stored ground is the one the owner picked', () => {
    it('here the ground maker is switched off, so nothing below can have made a ground', () => {
        expect(() => makeGround()).toThrow('the ground maker ran');
    });

    it('byte for byte the ground the pick page showed as candidate F', () => {
        expect(sha(START_GROUND.terrain)).toBe(PICKED);
        expect(START_GROUND.made.fingerprint).toBe(PICKED);
        expect(START_GROUND.made.candidate).toBe('F');
    });

    it('a Meadow made by the share recipe from its own seed, on the mat it was picked at', () => {
        expect(START_GROUND).toMatchObject({ id: 'meadow_265', biome: 'meadow', seed: 265, drawSeed: 265, mat: { w: 1920, h: 1040 } });
        expect(START_GROUND.terrain.recipe).toMatchObject({ v: 2, biome: 'meadow', seed: 265, feature: 'none', ok: true });
        expect(START_GROUND.terrain).toMatchObject({ cell: 32, cols: 60, rows: 33 });
    });

    it('every terrain is at least a tenth of the mat, as made and as played', () => {
        for (const terrain of [START_GROUND.terrain, startGroundTerrain(SHIPPED_MAT)]) {
            for (const [t, share] of Object.entries(shares(terrain))) expect(share, t).toBeGreaterThanOrEqual(FLOOR);
        }
    });
});

describe('fitted to the mat a game is played on', () => {
    it('the shipped mat is 2080 wide: the ground stands 64 u in, carried out to both edges as an older save is', () => {
        expect({ w: matW(), h: matH() }).toEqual(SHIPPED_MAT);
        expect(startGroundShift(2080)).toBe(64);
        const fitted = startGroundTerrain(SHIPPED_MAT);
        expect(fitted).toEqual(widenTerrain(structuredClone(START_GROUND.terrain), 64, SHIPPED_MAT));
        expect(fitted).toMatchObject({ cols: 65, rows: 33, hall: { x: START_GROUND.terrain.hall.x + 64, y: START_GROUND.terrain.hall.y } });
        expect(sha(fitted)).toBe(SHIPPED);
    });

    it('every cell the owner picked is kept exactly, two cells in', () => {
        const made = decodeTerrain(START_GROUND.terrain);
        const fitted = decodeTerrain(startGroundTerrain(SHIPPED_MAT));
        for (let r = 0; r < made.rows; r++) {
            for (let c = 0; c < made.cols; c++) {
                expect(fitted.legend[fitted.cells[r * fitted.cols + c + 2]]).toBe(made.legend[made.cells[r * made.cols + c]]);
            }
        }
        const fine = decodeFine(startGroundTerrain(SHIPPED_MAT).fine);
        expect(fine.cols).toBe(260);
    });

    it('every call hands out new objects: a game may keep and change its copy', () => {
        const a = startGroundTerrain(SHIPPED_MAT);
        a.hall.x = 1;
        expect(startGroundTerrain(SHIPPED_MAT).hall.x).not.toBe(1);
        expect(isStartGround(startGroundTerrain(SHIPPED_MAT), SHIPPED_MAT)).toBe(true);
        expect(isStartGround(a, SHIPPED_MAT)).toBe(false);
    });
});

describe('a new game on a camp laid out on the start ground', () => {
    beforeEach(() => setStarterCampForTests(ON_GROUND));

    it('opens on the stored ground, a Meadow drawn with its own seed, the camp standing where it was laid', () => {
        newGame(11);
        const region = Atlas.activeRegion();
        expect(region.kind).toBe(Atlas.REGION_KIND.STARTER);
        expect(region.terrain).toEqual(startGroundTerrain(SHIPPED_MAT));
        expect(sha(region.terrain)).toBe(SHIPPED);
        expect(region.ground).toEqual({ main: 'meadow', terrains: { meadow: 'grass' }, recipe: { biome: 'meadow', shares: START_GROUND.shares, seed: 265 } });
        expect(region.biome).toEqual({ meadow: 1 });
        expect(region.seed).toBe(START_GROUND_DRAW_SEED);
        expect(BoardState.tokens().map(t => ({ typeId: t.typeId, x: t.x, y: t.y }))).toEqual([
            { typeId: 'token_guild_hall', x: 1040, y: 520 }, ...ON_GROUND.tokens
        ]);
        // Placement reads it: its water is water.
        expect(GroundRules.waterCells().length).toBeGreaterThan(0);
        const counts = regionGroundCounts(region);
        expect(counts.water / counts.cells).toBeCloseTo(shares(region.terrain)[TERRAIN.WATER], 9);
    });

    it('two new games with different world seeds: the same start ground, different worlds round it', () => {
        newGame(11);
        const first = { terrain: JSON.stringify(Atlas.activeRegion().terrain), world: GameState.state.world };
        newGame(90210);
        const second = { terrain: JSON.stringify(Atlas.activeRegion().terrain), world: GameState.state.world };
        expect(second.terrain).toBe(first.terrain);
        expect(sha(JSON.parse(second.terrain))).toBe(SHIPPED);
        expect(second.world.seed).not.toBe(first.world.seed);
        const kits = (w) => w.cells.filter(c => c.ring > 0).map(c => c.kit).join();
        expect(kits(second.world)).not.toBe(kits(first.world));
    });

    it('its name stays the Starter Camp\'s', () => {
        newGame(11);
        const named = Atlas.activeRegion().flavourName;
        setStarterCampForTests({ ...ON_GROUND, ground: undefined });
        newGame(11);
        expect(Atlas.activeRegion().flavourName).toBe(named);
    });

    it('on a narrower mat the camp moves with the ground, so every Token keeps its cell', () => {
        setMatTuning('matSteps', 12);
        newGame(11);
        // The ground stands as made on a 1920 mat; the camp, laid 64 u in on the shipped mat, comes back 64 u.
        expect(Atlas.activeRegion().terrain).toEqual(START_GROUND.terrain);
        const [hall, ...rest] = BoardState.tokens();
        expect({ x: hall.x, y: hall.y }).toEqual({ x: 1040 - 64, y: 520 });
        expect(rest.map(t => ({ x: t.x, y: t.y }))).toEqual(ON_GROUND.tokens.map(t => ({ x: t.x - 64, y: t.y })));
    });
});

describe('a camp not laid out on the start ground', () => {
    it('opens on a ground grown round its Tokens, as before', () => {
        setStarterCampForTests({ ...ON_GROUND, ground: undefined });
        newGame(11);
        const region = Atlas.activeRegion();
        expect(isStartGround(region.terrain, SHIPPED_MAT)).toBe(false);
        expect(region.ground).toBeNull();
        expect(region.terrain).toEqual(StarterCamp.starterCampTerrain(StarterCamp.placementsOf(), SHIPPED_MAT, region.seed));
    });

    it('one naming a ground the game does not have is not laid on the start ground', () => {
        setStarterCampForTests({ ...ON_GROUND, ground: 'meadow_9' });
        expect(StarterCamp.isOnStartGround()).toBe(false);
        newGame(11);
        expect(isStartGround(Atlas.activeRegion().terrain, SHIPPED_MAT)).toBe(false);
    });
});

describe('the QA panel: open the start ground empty, lay the camp out, save it', () => {
    beforeEach(() => {
        localStorage.clear();
        setStarterCampForTests(null);
        newGame(11);
    });
    afterEach(() => {
        if (SaveManager.autoSaveTimer) clearInterval(SaveManager.autoSaveTimer);
        SaveManager.autoSaveTimer = null;
        SaveManager.currentSlot = null;
        localStorage.clear();
    });

    it('Open the start ground takes the guild to a new place on it, nothing there but the Guild Hall', () => {
        const before = Atlas.activeRegionId();
        const opened = openStartGround();
        expect(opened.ok).toBe(true);
        expect(Atlas.activeRegionId()).toBe(opened.regionId);
        expect(Atlas.activeRegionId()).not.toBe(before);
        const region = Atlas.activeRegion();
        expect(region.terrain).toEqual(startGroundTerrain(SHIPPED_MAT));
        expect(region.ground.main).toBe('meadow');
        expect(BoardState.tokens().map(t => t.typeId)).toEqual(['token_guild_hall']);
        // The Hall lands on the dry spot the ground keeps for it.
        const hall = BoardState.tokens()[0];
        expect({ x: hall.x, y: hall.y }).toEqual(region.terrain.hall);
        expect(StarterCamp.liveMatOnStartGround()).toBe(true);
    });

    it('the mat saved there keeps the ground with the Tokens, and a new game from it stands exactly so', () => {
        openStartGround();
        expect(devPlaceToken('token_oak_forest').success).toBe(true);
        expect(devPlaceToken('token_wheat_field').success).toBe(true);
        // The camp file keeps whole mat units.
        const laid = BoardState.tokens().map(t => ({ typeId: t.typeId, x: Math.round(t.x), y: Math.round(t.y) }));
        const { camp } = StarterCamp.campFromLiveMat({ savedAt: 'then' });
        expect(camp.ground).toBe(START_GROUND_ID);
        expect(camp.mat).toEqual(SHIPPED_MAT);

        // Through the file the CMS writes, and back.
        setStarterCampForTests(JSON.parse(JSON.stringify(camp)));
        expect(authoredStarterCamp().ground).toBe(START_GROUND_ID);
        newGame(4242);
        expect(sha(Atlas.activeRegion().terrain)).toBe(SHIPPED);
        expect(BoardState.tokens().map(t => ({ typeId: t.typeId, x: t.x, y: t.y }))).toEqual(laid);
    });

    it('a mat that is not the start ground saves without it', () => {
        expect(StarterCamp.campFromLiveMat().camp.ground).toBeUndefined();
    });
});

describe('the camp file\'s shape carries the ground', () => {
    it('keeps a ground id, trimmed, and drops anything that is not one', () => {
        expect(normaliseStarterCamp({ tokens: [], ground: ' meadow_265 ' }).ground).toBe('meadow_265');
        expect('ground' in normaliseStarterCamp({ tokens: [], ground: '' })).toBe(false);
        expect('ground' in normaliseStarterCamp({ tokens: [], ground: 7 })).toBe(false);
        expect('ground' in normaliseStarterCamp({ tokens: [] })).toBe(false);
    });
});

describe('a game already started keeps the ground it has', () => {
    const SLOT = 0;
    const SAVE = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/saveOn12Steps.json'), 'utf8'));
    const pick = (r) => ({ terrain: r.terrain, seed: r.seed, ground: r.ground, biome: r.biome, flavourName: r.flavourName, board: r.board });

    afterEach(() => {
        if (SaveManager.autoSaveTimer) clearInterval(SaveManager.autoSaveTimer);
        SaveManager.autoSaveTimer = null;
        SaveManager.currentSlot = null;
        localStorage.clear();
    });

    it('a save from before, its Starter Camp on an older grown ground, loads with that ground untouched', async () => {
        setStarterCampForTests(ON_GROUND);
        localStorage.clear();
        localStorage.setItem(SaveManager.getSlotKey(SLOT), JSON.stringify(SAVE));
        expect(await SaveManager.loadSlot(SLOT, { catchUp: false })).toBe(true);
        const loaded = GameState.state.atlas.regions.region_1;
        // Only the one-time widening of a 12-step save touches it, as it did before the start ground
        // (and its Field, once the content plants on Farmland).
        const expected = fieldsToFarmland(widenToShippedMat(structuredClone(SAVE.state))).atlas.regions.region_1;
        expect(loaded.kind).toBe('starter');
        expect(pick(loaded)).toEqual(pick(expected));
        expect(isStartGround(loaded.terrain, SHIPPED_MAT)).toBe(false);
    });
});
