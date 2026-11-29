import { describe, it, expect, beforeEach, beforeAll, afterAll, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import { loadSavedState } from '../systems/core/LoadedState.js';
import { migrateState } from '../systems/core/SaveMigration.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as FixedTokens from '../systems/board/FixedTokens.js';
import * as Flags from '../systems/board/Flags.js';
import * as Orders from '../systems/board/Orders.js';
import * as Movable from '../systems/board/Movable.js';
import * as Placement from '../systems/board/Placement.js';
import * as MatPlacement from '../systems/board/MatPlacement.js';
import * as SpawnerSystem from '../systems/board/SpawnerSystem.js';
import * as TimedChanges from '../systems/board/TimedChanges.js';
import * as Respawn from '../systems/board/Respawn.js';
import * as Growth from '../systems/board/Growth.js';
import * as Demolition from '../systems/board/Demolition.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import { standingSpot } from '../systems/board/standing.js';
import { reachRadius } from '../systems/board/nearby.js';
import { LootSystem } from '../systems/combat/LootSystem.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import { registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { setMatTuning, resetMatTuning } from '../config/matTuning.js';
import { TERRAIN, terrainGrid, encodeTerrain, needsText } from '../systems/atlas/TerrainMap.js';
import { createRegionRecord } from '../state/StateSchema.js';
import { dropOnMat } from '../ui/components/board/dropOnMat.js';
import { DRAG_KIND } from '../ui/dnd/dragConstants.js';
import { placeAt, clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ **Every Token moves** (owner, polish pass): the player may drag a map's node, a vein, a planted
 * tree, a Token the Starter Camp laid, a landmark or an event to anywhere it may stand, and it is
 * saved there. What it is does not change: it stays its Forest's tree, the camp's fixture, never
 * pushed by the game. A worked Token's hero walks after it, or, sent to a camp, lets it go once it
 * leaves the camp's reach. Only an enemy in a fight refuses, until the fight is over.
 */

const plain = (id, extra) => ({ id, name: id, tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature', ...extra });
const felling = {
    skill: 'forestry', skillRequired: 1, cycleTimeMs: 3000, xp: 1, inputs: [],
    outputs: [{ itemId: 'fixture_oak_wood', quantity: 1, chance: 100 }]
};
registerTokenTypes({
    etm_vein: plain('etm_vein', { uses: 500, staysPut: true, requiresHero: true, config: felling }),
    etm_forest: plain('etm_forest', {
        tokenType: 'spawner',
        spawner: { spawns: [{ typeId: 'etm_tree', weight: 1 }], allowance: 2, intervalMs: 1000, upkeep: [] }
    }),
    etm_tree: plain('etm_tree', { uses: 1, staysPut: true, requiresHero: true, respawn: { mode: 'regrow', into: 'etm_stump' }, config: felling }),
    etm_stump: plain('etm_stump', { staysPut: true, grows: { into: 'etm_tree', afterMs: 5000, needsNearby: ['etm_forest'] } }),
    etm_site: plain('etm_site', { landmark: true }),
    etm_camp: {
        id: 'etm_camp', name: 'ETM Logging Camp', tokenType: 'camp', rarity: 'common', theme: 'fixture',
        uses: null, sprite: 's_nature', requiresHero: false, config: null, camp: { skill: 'forestry' }
    },
    etm_spot: plain('etm_spot', { staysPut: true, standsOn: ['water'], requiresHero: true, config: felling })
});

const pointOf = (t) => ({ x: t.x, y: t.y });
const tokenPayload = (t) => ({ kind: DRAG_KIND.TOKEN, typeId: t.typeId, from: { instanceId: t.id } });
const ofType = (typeId) => BoardState.tokens().filter(t => t.typeId === typeId);

/** A map's node: placed, with the map's mark. */
function fixtureAt(typeId, x, y) {
    const instance = BoardState.createTokenInstance(typeId, 50, null, BoardState.ORIGIN.PLACED);
    instance.fixture = BoardState.FIXTURE.MAP;
    return BoardState.addToken(instance, x, y);
}
/** A Token the Starter Camp laid. */
function campFixtureAt(typeId, x, y) {
    const instance = BoardState.createTokenInstance(typeId, 50, null, BoardState.ORIGIN.PLACED);
    instance.fixture = BoardState.FIXTURE.CAMP;
    return BoardState.addToken(instance, x, y);
}
/** A Token a spawner made: a planted tree, an enemy. */
const spawnedAt = (typeId, x, y) =>
    BoardState.addToken(BoardState.createTokenInstance(typeId, 1, null, BoardState.ORIGIN.SPAWNED), x, y);
/** An event's rich node, as the event clock lands one. */
function eventNodeAt(typeId, x, y) {
    const instance = BoardState.createTokenInstance(typeId, 50, null, BoardState.ORIGIN.PLACED);
    instance.event = { id: 'etm_event', kind: 'node', name: 'ETM Rich Vein' };
    instance.clocks = { eventMs: 120000 };
    return BoardState.addToken(instance, x, y);
}

function makeHero(id) {
    const hero = generateHero({ name: id });
    hero.id = id;
    hero.status = 'idle';
    hero.hp = { current: 100, max: 100 };
    Object.values(hero.skills).forEach(s => { s.level = 50; });
    return hero;
}

const run = (ms, step = 100) => { for (let t = 0; t < ms; t += step) BoardRunner.tick(step); };
const tickClocks = (ms, step = 100) => { for (let t = 0; t < ms; t += step) TimedChanges.tick(step); };
function runUntil(done, ms = 60000) {
    for (let t = 0; t < ms; t += 100) {
        if (done()) return true;
        BoardRunner.tick(100);
    }
    return done();
}

/** Save the game and load it back, as a slot does. */
function saveAndLoad() {
    const data = JSON.parse(GameState.serializeJson());
    loadSavedState(migrateState(data.state, data.version));
    return data;
}

beforeAll(() => Flags.init());
afterAll(() => Flags.teardown());

beforeEach(() => {
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    LootSystem.init();
    BoardCombat.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    TileModifiers.init();
    GameState.state.heroes = [];
    GameState.state.inventory.maxSlots = 50;
    clearMat();
    // A board the old-save pass has already seen, so it does not adopt these tests' trees.
    GameState.state.board.groveTethers = 1;
    SpawnerSystem.resetAlerts();
    Growth.resetGrowthAlerts();
});

afterEach(() => {
    BoardState.setInstantArrival(true);
    TileModifiers.teardown();
    resetMatTuning();
    clearMat();
});

describe('⭐ every Token the player drags moves, and is saved where it lands', () => {
    it.each([
        ['a map\'s node', () => fixtureAt('fixture_producer', 400, 400)],
        ['a Token the Starter Camp laid', () => campFixtureAt('fixture_producer', 400, 400)],
        ['a vein (Stays where it stands)', () => placeAt('etm_vein', 400, 400)],
        ['a planted tree', () => spawnedAt('etm_tree', 400, 400)],
        ['a landmark', () => placeAt('etm_site', 400, 400)],
        ['an event\'s rich node', () => eventNodeAt('etm_vein', 400, 400)]
    ])('%s moves by a drop on the mat, stays what it was, and a save and a load keep it there', (_, make) => {
        const t = make();
        const was = { fixture: t.fixture, origin: BoardState.originOf(t), fixed: FixedTokens.isFixed(t), event: t.event, clocks: { ...t.clocks } };
        expect(Movable.canPlayerMove(t)).toBe(true);

        const dropped = dropOnMat(tokenPayload(t), { x: 1100, y: 700 });
        expect(dropped.success).toBe(true);
        expect(pointOf(t)).toEqual({ x: 1100, y: 700 });
        // Still what it was: the same marks, and no push moves it where it now stands.
        expect(t.fixture).toBe(was.fixture);
        expect(BoardState.originOf(t)).toBe(was.origin);
        expect(FixedTokens.isFixed(t)).toBe(was.fixed);
        expect(t.event).toEqual(was.event);
        expect({ ...t.clocks }).toEqual(was.clocks);
        if (was.fixed) expect(FixedTokens.unpushableIds()).toContain(t.id);

        const data = saveAndLoad();
        expect(data.state.board.tokens[t.id]).toMatchObject({ x: 1100, y: 700 });
        const back = BoardState.getTokenById(t.id);
        expect(pointOf(back)).toEqual({ x: 1100, y: 700 });
        expect(back.fixture).toBe(was.fixture);
        expect(FixedTokens.isFixed(back)).toBe(was.fixed);
    });

    it('a map\'s node and the camp\'s Tokens still refuse demolition where they are put', () => {
        const node = fixtureAt('fixture_producer', 400, 400);
        const camp = campFixtureAt('fixture_producer', 800, 400);
        expect(Placement.moveTokenTo(node.id, { x: 400, y: 800 }).success).toBe(true);
        expect(Placement.moveTokenTo(camp.id, { x: 800, y: 800 }).success).toBe(true);
        expect(Demolition.refusalOf(node)).toBe(Demolition.REFUSAL.MAP_NODE);
        expect(Demolition.refusalOf(camp)).toBe(Demolition.REFUSAL.CAMP);
    });
});

describe('⭐ a tree moved away stays its Forest\'s tree', () => {
    it('the Forest still counts it and plants no other; felled, it grows back where it now stands', () => {
        const forest = placeAt('etm_forest', 800, 500);
        TileModifiers.rebuildAround([forest]);
        run(5000);
        const trees = ofType('etm_tree');
        expect(trees).toHaveLength(2);
        expect(trees.every(t => t.tether === forest.id)).toBe(true);

        const moved = trees[0];
        expect(Placement.moveTokenTo(moved.id, { x: 1600, y: 850 }).success).toBe(true);
        expect(Math.hypot(moved.x - forest.x, moved.y - forest.y)).toBeGreaterThan(reachRadius());
        expect(moved.tether).toBe(forest.id);

        run(10000);
        expect(ofType('etm_tree')).toHaveLength(2);
        expect(SpawnerSystem.spawnerCounts(forest.id)).toEqual({ count: 2, cap: 2 });

        // Felled where it now stands: its Stump is the Forest's, and grows back there.
        const at = pointOf(moved);
        moved.usesRemaining = 0;
        expect(Respawn.restInstead(moved)).toBe(true);
        tickClocks(100);
        const stump = BoardState.tokensAtPoint(at.x, at.y)[0];
        expect(stump.typeId).toBe('etm_stump');
        expect(stump.tether).toBe(forest.id);
        expect(Growth.gateMet(stump)).toBe(true);
        tickClocks(5100);
        const regrown = BoardState.tokensAtPoint(at.x, at.y)[0];
        expect(regrown.typeId).toBe('etm_tree');
        expect(regrown.tether).toBe(forest.id);
        expect(ofType('etm_tree')).toHaveLength(2);
    });
});

describe('⭐ a worked Token moved under its hero', () => {
    it('an ordered hero keeps the job and walks to it; the cycle keeps its progress, and finishes there', () => {
        GameState.state.heroes = [makeHero('hero_1')];
        const vein = placeAt('etm_vein', 400, 400);
        TileModifiers.rebuildAround([vein]);
        Orders.orderAt('hero_1', pointOf(vein));
        expect(runUntil(() => vein.cycleElapsedMs >= 1000)).toBe(true);
        const progress = vein.cycleElapsedMs;
        const finished = [];
        const off = EventBus.subscribe(BOARD_EVENTS.CYCLE_COMPLETE, (p) => { if (p.instanceId === vein.id) finished.push(p.heroId); });
        BoardState.setInstantArrival(false);
        try {
            const body = BoardState.heroBodyOf('hero_1');
            expect(body.atWork).toBe(vein.id);
            const start = { x: body.x, y: body.y };

            expect(Placement.moveTokenTo(vein.id, { x: 1300, y: 700 }).success).toBe(true);
            expect(vein.cycleElapsedMs).toBe(progress);
            expect(BoardState.claimOfHero('hero_1')?.instanceId).toBe(vein.id);
            expect(BoardState.flagOf('hero_1')).toMatchObject({ pinnedTo: vein.id, x: 1300, y: 700 });

            // One tick on they are on their way, not there: they walk.
            BoardRunner.tick(100);
            const walking = BoardState.heroBodyOf('hero_1');
            const target = standingSpot(vein.typeId, vein, walking.side);
            expect(walking.moving).toBe(true);
            expect(Math.hypot(walking.x - start.x, walking.y - start.y)).toBeGreaterThan(0);
            expect(Math.hypot(walking.x - target.x, walking.y - target.y)).toBeGreaterThan(1);

            expect(runUntil(() => !BoardState.heroBodyOf('hero_1').moving, 30000)).toBe(true);
            const there = BoardState.heroBodyOf('hero_1');
            expect(Math.hypot(there.x - target.x, there.y - target.y)).toBeLessThan(1);
            expect(BoardState.workTokenOf('hero_1')).toBe(vein.id);
            expect(runUntil(() => finished.length > 0, 10000)).toBe(true);
            expect(finished[0]).toBe('hero_1');
        } finally {
            off();
        }
    });

    it('a camp\'s hero lets go of a Token moved out of the camp\'s reach, its cycle lost, and takes the next in reach', () => {
        GameState.state.heroes = [makeHero('hero_1')];
        const camp = placeAt('etm_camp', 600, 500);
        const a = placeAt('etm_vein', 720, 500);
        const b = placeAt('etm_vein', 600, 680);
        TileModifiers.rebuildAll();
        Orders.orderAt('hero_1', pointOf(camp));
        expect(runUntil(() => BoardState.workTokenOf('hero_1') != null, 2000)).toBe(true);
        const held = BoardState.getTokenById(BoardState.workTokenOf('hero_1'));
        const other = held.id === a.id ? b : a;
        expect(runUntil(() => held.cycleElapsedMs >= 1000)).toBe(true);

        expect(Placement.moveTokenTo(held.id, { x: 1500, y: 500 }).success).toBe(true);
        run(300);
        expect(BoardState.workTokenOf('hero_1')).toBe(other.id);
        expect(held.cycleElapsedMs).toBe(0);
        expect(BoardState.heroOfInstance(held.id)).toBe(null);
    });

    it('moved within the camp\'s reach, the camp\'s hero keeps it and its progress', () => {
        GameState.state.heroes = [makeHero('hero_1')];
        const camp = placeAt('etm_camp', 600, 500);
        const vein = placeAt('etm_vein', 720, 500);
        TileModifiers.rebuildAll();
        Orders.orderAt('hero_1', pointOf(camp));
        expect(runUntil(() => vein.cycleElapsedMs >= 1000)).toBe(true);
        const progress = vein.cycleElapsedMs;

        expect(Placement.moveTokenTo(vein.id, { x: 600, y: 680 }).success).toBe(true);
        BoardRunner.tick(100);
        expect(BoardState.workTokenOf('hero_1')).toBe(vein.id);
        expect(vein.cycleElapsedMs).toBe(progress + 100);
    });
});

describe('⭐ an enemy in a fight cannot be moved', () => {
    it('refused with the words, it stays where it is and the fight goes on; once the fight is over, it moves', () => {
        GameState.state.heroes = [makeHero('hero_1')];
        const enemy = placeAt('fixture_enemy', 400, 400);
        TileModifiers.rebuildAround([enemy]);
        expect(Movable.canPlayerMove(enemy)).toBe(true);
        Orders.orderAt('hero_1', pointOf(enemy));
        expect(runUntil(() => !!BoardCombat.getFight(enemy.id))).toBe(true);
        const fight = BoardCombat.getFight(enemy.id);

        expect(Movable.IN_A_FIGHT).toBe("This can't be moved");
        expect(Movable.canPlayerMove(enemy)).toBe(false);
        expect(Movable.moveRefusal(enemy)).toBe(Movable.IN_A_FIGHT);
        expect(Placement.moveTokenTo(enemy.id, { x: 1100, y: 700 })).toEqual({ success: false, reason: Movable.IN_A_FIGHT });
        expect(pointOf(enemy)).toEqual({ x: 400, y: 400 });
        const dropped = dropOnMat(tokenPayload(enemy), { x: 1100, y: 700 });
        expect(dropped.success).toBe(false);
        expect(pointOf(enemy)).toEqual({ x: 400, y: 400 });

        BoardRunner.tick(100);
        expect(BoardCombat.getFight(enemy.id)).toBe(fight);

        // Sent home, the hero walks off: the fight is over and the enemy moves.
        Orders.sendHome('hero_1');
        BoardRunner.tick(100);
        expect(BoardCombat.getFight(enemy.id)).toBe(null);
        expect(Movable.canPlayerMove(enemy)).toBe(true);
        expect(Placement.moveTokenTo(enemy.id, { x: 1100, y: 700 }).success).toBe(true);
        expect(pointOf(enemy)).toEqual({ x: 1100, y: 700 });
    });

    it('an enemy no hero is fighting moves, a spawned one too', () => {
        const goblin = spawnedAt('fixture_enemy', 400, 400);
        expect(Placement.moveTokenTo(goblin.id, { x: 900, y: 700 }).success).toBe(true);
        expect(pointOf(goblin)).toEqual({ x: 900, y: 700 });
    });
});

describe('⭐ a drop keeps every Token its spacing', () => {
    it('a vein let go on top of another Token lands beside it, never closer than their spacing', () => {
        const other = placeAt('fixture_producer', 900, 500);
        const vein = placeAt('etm_vein', 300, 300);
        const gap = MatPlacement.minGap('etm_vein', 'fixture_producer');
        expect(gap).toBeGreaterThanOrEqual(128);
        const res = Placement.moveTokenTo(vein.id, { x: 910, y: 500 });
        expect(res).toMatchObject({ success: true, nudged: true });
        expect(Math.hypot(vein.x - other.x, vein.y - other.y)).toBeGreaterThanOrEqual(gap - 1e-6);
    });

    it('a map\'s node let go where nothing fits within reach flies back and stays where it was', () => {
        setMatTuning('nudgeReach', 0);
        const node = fixtureAt('fixture_producer', 300, 300);
        placeAt('fixture_producer', 900, 500);
        const res = dropOnMat(tokenPayload(node), { x: 900, y: 500 });
        expect(res).toMatchObject({ success: false, flyBack: true });
        expect(pointOf(node)).toEqual({ x: 300, y: 300 });
    });
});

describe('⭐ a moved Token lands only on ground it may stand on, as a placed one does', () => {
    /** Water in the first ten columns of cells, grass everywhere else. */
    function waterOnTheLeft() {
        const grid = terrainGrid({ w: 1920, h: 1040 });
        const cells = Array.from({ length: grid.cols * grid.rows }, (_, i) => ((i % grid.cols) <= 9 ? TERRAIN.WATER : TERRAIN.GRASS));
        const region = createRegionRecord('region_7');
        region.kind = 'settled';
        region.terrain = encodeTerrain(grid, cells);
        GameState.state.atlas = { activeRegionId: region.id, nextRegionNumber: 8, regions: { [region.id]: region }, seed: null };
    }

    it('a fishing spot moved onto dry land is refused, and moves on the water', () => {
        waterOnTheLeft();
        const spot = placeAt('etm_spot', 160, 300);
        const res = Placement.moveTokenTo(spot.id, { x: 960, y: 600 });
        expect(res).toMatchObject({ success: false, reason: needsText(['water']) });
        expect(pointOf(spot)).toEqual({ x: 160, y: 300 });
        expect(Placement.moveTokenTo(spot.id, { x: 160, y: 800 }).success).toBe(true);
        expect(pointOf(spot)).toEqual({ x: 160, y: 800 });
    });

    it('a planted tree let go on the water lands on the dry land beside it, or not at all', () => {
        waterOnTheLeft();
        const tree = spawnedAt('etm_tree', 960, 600);
        const res = Placement.moveTokenTo(tree.id, { x: 300, y: 600 });
        expect(res).toMatchObject({ success: true, nudged: true });
        expect(tree.x).toBeGreaterThanOrEqual(10 * 32);

        setMatTuning('nudgeReach', 0);
        const back = Placement.moveTokenTo(tree.id, { x: 100, y: 600 });
        expect(back).toMatchObject({ success: false, reason: needsText([]) });
        expect(tree.x).toBeGreaterThanOrEqual(10 * 32);
    });
});
