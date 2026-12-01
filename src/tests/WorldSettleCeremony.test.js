import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { GameState } from '../state/GameState.js';
import { loadSavedState } from '../systems/core/LoadedState.js';
import { validateSaveData } from '../state/StateSchema.js';
import { migrateState } from '../systems/core/SaveMigration.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as Flags from '../systems/board/Flags.js';
import * as HeroMotion from '../systems/board/HeroMotion.js';
import * as Placement from '../systems/board/Placement.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as HeroManager from '../systems/hero/HeroManager.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { addXP } from '../systems/hero/SkillSystem.js';
import { xpForLevel } from '../utils/XPCurve.js';
import * as Atlas from '../systems/atlas/Atlas.js';
import * as World from '../systems/world/World.js';
import { stockSettleCoins } from './fixtures/worldQa.js';
import { matH, artRadius } from '../config/matGeometry.js';
import { resetMatTuning, setMatTuning } from '../config/matTuning.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn(), recordKill: vi.fn(), recordEnemyKill: vi.fn() }
}));

/**
 * ⭐ Settling a place (brief 380 M5; owner's order, 2026-11-05): the gold banner, the title, the
 * heroes walk in, and no fight starts by itself. Here the engine's half: no enemies wait on the
 * place, and the heroes walk in from the mat's foot to their places by the Hall, on a settle only.
 */

const HALL = 'token_guild_hall';
const hallOf = () => BoardState.tokens().find(t => t.typeId === HALL);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function newGame(seed = 4242) {
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    BoardCombat.clearAll();
    EngineBootstrap.createDefaultGameData();
    World.createWorld({ seed });
}

/** `n` heroes on the roster, the first with every skill level `cell` asks. */
function heroes(n, cell = null) {
    GameState.state.progress.rosterLimit = Math.max(4, n);
    const out = [];
    for (let i = 0; i < n; i++) out.push(HeroManager.addHero(generateHero()));
    for (const { skill, level } of cell?.requires?.skills || []) addXP(out[0].id, skill, xpForLevel(level) - (out[0].skills[skill]?.xp || 0));
    return out;
}

function settleRingOne(index = 0) {
    const cell = World.currentWorld().cells.filter(c => c.ring === 1)[index];
    heroes(3, cell);
    // A new game starts with its first hero: every hero on the roster walks in.
    const crew = HeroManager.getAllHeroes();
    for (const { itemId, qty } of cell.requires.items) InventoryManager.addItem(itemId, qty);
    stockSettleCoins(cell);
    const result = World.settleCell(cell.id);
    expect(result.success, result.reason).toBe(true);
    return { cell, crew, result };
}

function run(ms) {
    for (let t = 0; t < ms; t += 100) {
        BoardRunner.tick(100);
        SpriteLayer.tick(100);
    }
}

beforeAll(() => {
    Flags.init();
    BoardCombat.init();
});
afterAll(() => {
    Flags.teardown();
    resetMatTuning();
});
beforeEach(() => {
    vi.clearAllMocks();
    resetMatTuning();
    newGame();
});
afterEach(() => {
    BoardState.setInstantArrival(true);
    HeroMotion.setRandomForTests();
    vi.restoreAllMocks();
});

describe('⭐ no fight starts by itself', () => {
    it('⭐ five minutes after settling with no order given: no fight, every hero idle at the Hall', () => {
        BoardState.setInstantArrival(false);
        const { crew } = settleRingOne();
        run(5 * 60_000);
        for (const hero of crew) {
            expect(BoardCombat.fightOfHero(hero.id)).toBeFalsy();
            expect(BoardState.flagOf(hero.id)).toBeNull();
            expect(HeroMotion.isHome(hero.id)).toBe(true);
        }
    }, 60_000);
});

describe('⭐ the heroes walk in', () => {
    it('⭐ off the mat at first, then one after another from its foot below the Hall, each to their place by it', () => {
        BoardState.setInstantArrival(false);
        setMatTuning('potterRadius', 0);
        const { result, crew } = settleRingOne();
        expect(result.walkIn).toEqual(crew.map(h => h.id));
        for (const hero of crew) {
            expect(HeroMotion.bodyView(hero.id)).toBeNull();
            expect(HeroMotion.isWaitingToWalkIn(hero.id)).toBe(true);
        }
        // The foot: straight below the Hall, a hero's whole art on the mat.
        const foot = HeroMotion.walkInPoint();
        expect(foot).toEqual({ x: hallOf().x, y: matH() - artRadius(1) });

        run(HeroMotion.WALK_IN.firstMs - 100);
        expect(HeroMotion.bodyView(crew[0].id)).toBeNull();
        run(100);
        // The first steps on at the foot, heading home; the second is still to come.
        expect(HeroMotion.bodyView(crew[0].id)).toMatchObject({ homeward: true });
        expect(dist(HeroMotion.bodyView(crew[0].id), foot)).toBeLessThanOrEqual(HeroMotion.walkSpeed() * 0.1 + 1e-6);
        expect(HeroMotion.bodyView(crew[1].id)).toBeNull();
        run(HeroMotion.WALK_IN.gapMs);
        expect(HeroMotion.bodyView(crew[1].id)).toMatchObject({ homeward: true });

        run(10_000);
        for (const hero of crew) {
            expect(HeroMotion.isHome(hero.id)).toBe(true);
            expect(HeroMotion.isWaitingToWalkIn(hero.id)).toBe(false);
            // At their place, or pottering a step from it.
            expect(dist(HeroMotion.bodyView(hero.id), HeroMotion.homeSpot(hero.id))).toBeLessThanOrEqual(HeroMotion.HOME_POTTER + 1e-6);
            expect(Flags.statusOf(hero.id).order).toBeNull();
        }
    });

    it('a hero sent at an enemy before their turn sets off from the Hall, and never walks in afterwards', () => {
        BoardState.setInstantArrival(false);
        const { crew } = settleRingOne();
        const last = crew[crew.length - 1];
        const enemy = BoardState.createTokenInstance('token_goblin', 1, null, BoardState.ORIGIN.SPAWNED, 'tok_test_goblin');
        BoardState.setTether(enemy, null);
        const hall = hallOf();
        expect(Placement.placeArrivalNear(enemy, { x: hall.x + 400, y: hall.y - 200 }).success).toBe(true);
        expect(Flags.orderToken(last.id, enemy).success).toBe(true);
        expect(HeroMotion.isWaitingToWalkIn(last.id)).toBe(false);
        expect(HeroMotion.bodyView(last.id)).toMatchObject({ x: hall.x, y: hall.y });
        run(20_000);
        expect(BoardCombat.fightOfHero(last.id)?.instanceId ?? BoardState.flagOf(last.id)?.pinnedTo).toBeTruthy();
        expect(HeroMotion.bodyView(last.id)?.homeward).toBeFalsy();
    });

    it('⭐ travel to a place settled before: no walk in, the heroes stand at home at once', () => {
        BoardState.setInstantArrival(false);
        const { result, crew } = settleRingOne();
        run(10_000);
        const home = Atlas.list().find(r => r.kind === Atlas.REGION_KIND.STARTER).id;
        expect(Atlas.travel(home).success).toBe(true);
        run(100);
        for (const hero of crew) expect(HeroMotion.isHome(hero.id)).toBe(true);
        expect(Atlas.travel(result.region.id).success).toBe(true);
        for (const hero of crew) expect(HeroMotion.isWaitingToWalkIn(hero.id)).toBe(false);
        run(100);
        for (const hero of crew) {
            expect(HeroMotion.isHome(hero.id)).toBe(true);
            const at = HeroMotion.bodyView(hero.id);
            expect({ x: at.x, y: at.y }).toEqual(HeroMotion.homeSpot(hero.id));
        }
    });

    it('a load while they walk in stands them at home', async () => {
        BoardState.setInstantArrival(false);
        const { crew } = settleRingOne();
        run(HeroMotion.WALK_IN.firstMs + 100);
        const data = JSON.parse(GameState.serializeJson());
        const state = migrateState(data.state, data.version);
        expect(validateSaveData({ version: data.version, state }).errors).toEqual([]);
        loadSavedState(state);
        for (const hero of crew) expect(HeroMotion.isWaitingToWalkIn(hero.id)).toBe(false);
        run(100);
        for (const hero of crew) expect(HeroMotion.isHome(hero.id)).toBe(true);
    });

    it('⭐ orders on arriving: the heroes bring none; each order stays in the place it was given, and is there again on going back', () => {
        const cell = World.currentWorld().cells.filter(c => c.ring === 1)[0];
        const crew = heroes(2, cell);
        const spot = { x: 300, y: 300 };
        expect(Flags.orderSpot(crew[1].id, spot).success).toBe(true);
        for (const { itemId, qty } of cell.requires.items) InventoryManager.addItem(itemId, qty);
        stockSettleCoins(cell);
        const result = World.settleCell(cell.id);
        expect(result.success).toBe(true);
        for (const hero of crew) expect(BoardState.flagOf(hero.id)).toBeNull();
        const home = Atlas.list().find(r => r.kind === Atlas.REGION_KIND.STARTER).id;
        expect(Atlas.travel(home).success).toBe(true);
        expect(BoardState.flagOf(crew[1].id)).toMatchObject({ ...spot, spot: true });
        expect(BoardState.flagOf(crew[0].id)).toBeNull();
    });

    it('nothing walks in with instant arrival (the tests\' switch) or with no Hall on the mat', () => {
        const { result } = settleRingOne();
        expect(result.walkIn).toEqual([]);
        BoardState.setInstantArrival(false);
        BoardState.removeToken(hallOf().id);
        expect(HeroMotion.walkIn()).toEqual([]);
        expect(HeroMotion.walkInPoint()).toBeNull();
    });
});
