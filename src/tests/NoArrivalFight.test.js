import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { GameState } from '../state/GameState.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { withoutHeldMats } from '../systems/core/SaveMigration.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as Flags from '../systems/board/Flags.js';
import * as Camps from '../systems/board/Camps.js';
import * as SpawnerSystem from '../systems/board/SpawnerSystem.js';
import * as TimedChanges from '../systems/board/TimedChanges.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as HeroManager from '../systems/hero/HeroManager.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { addXP } from '../systems/hero/SkillSystem.js';
import { xpForLevel } from '../utils/XPCurve.js';
import * as World from '../systems/world/World.js';
import { generateWorld } from '../systems/world/generate.js';
import { getTokenType } from '../config/registries/tokenRegistry.js';
import { isEnemyDef } from '../config/registries/enemyProfile.js';
import { normaliseWorldTables } from '../config/worldTablesShape.js';
import { PLACEHOLDER_WORLD_TABLES } from '../config/worldPlaceholder.js';
import { resetMatTuning } from '../config/matTuning.js';
import { workspaceWorldFrom } from '../../cms/src/engine/worldTables.js';
import { stockSettleCoins } from './fixtures/worldQa.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn(), recordKill: vi.fn(), recordEnemyKill: vi.fn() }
}));

/**
 * ⭐ A newly settled place is the guild's to work at once (owner): no arrival enemies are put down,
 * nothing holds the mat, and its camps run on their own clock. A new place opens grown (owner, later):
 * each camp already stands with its own enemies by it, as after waiting, and none comes to fight.
 */

const SEED = 4242;

function newGame() {
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    BoardCombat.clearAll();
    EngineBootstrap.createDefaultGameData();
    World.createWorld({ seed: SEED });
}

function settleFirst() {
    const cell = World.currentWorld().cells.find(c => c.ring === 1);
    GameState.state.progress.rosterLimit = 4;
    const hero = HeroManager.addHero(generateHero());
    for (const { skill, level } of cell.requires.skills) addXP(hero.id, skill, xpForLevel(level) - (hero.skills[skill]?.xp || 0));
    for (const { itemId, qty } of cell.requires.items) InventoryManager.addItem(itemId, qty);
    stockSettleCoins(cell);
    const result = World.settleCell(cell.id);
    expect(result.success, result.reason).toBe(true);
    return { cell, hero, result };
}

const enemies = () => BoardState.tokens().filter(t => isEnemyDef(getTokenType(t.typeId)));
const run = (ms) => { for (let t = 0; t < ms; t += 1000) TimedChanges.tick(1000); };

beforeAll(() => Flags.init());
afterAll(() => {
    Flags.teardown();
    resetMatTuning();
});
beforeEach(() => {
    vi.clearAllMocks();
    resetMatTuning();
    newGame();
});
afterEach(() => vi.restoreAllMocks());

describe('⭐ settling a place brings no arrival enemies', () => {
    // Rewritten when new places began to open grown: a camp's own enemies now stand by it on arrival.
    it('⭐ every enemy on the new mat is one of its camps\' own, the camp full; none is an arrival, and the board keeps no arrival', () => {
        settleFirst();
        const camps = BoardState.tokens().filter(t => Camps.isEnemyCamp(t));
        expect(camps.length, 'every kit writes a camp').toBeGreaterThan(0);
        for (const e of enemies()) {
            expect(camps.map(c => c.id), e.typeId).toContain(e.tether);
            expect(e.arrival).toBeUndefined();
        }
        for (const camp of camps) {
            const { count, cap } = SpawnerSystem.spawnerCounts(camp.id);
            expect(count, camp.typeId).toBe(cap);
        }
        expect(GameState.state.board.arrival).toBeUndefined();
        for (const e of enemies()) expect(BoardCombat.getFight(e.id) ?? null).toBeNull();
    });

    it('⭐ the mat is the guild\'s to work at once: a hero may be sent at a node', () => {
        const { hero } = settleFirst();
        const node = BoardState.tokens().find(t => {
            const def = getTokenType(t.typeId);
            return def && !isEnemyDef(def) && !Camps.isEnemyCamp(t) && !def.isGuildHall && t.typeId !== 'token_guild_hall';
        });
        expect(node, 'every place writes its nodes').toBeTruthy();
        expect(Flags.orderRefusal(hero.id, node)?.reason).not.toBe('occupied');
    });

    // Rewritten with the one above: a full camp waits, and spawns again an interval after one of its own goes.
    it('⭐ its camps are awake on their own clock: one of its enemies gone, the next comes an interval later', () => {
        settleFirst();
        const camp = BoardState.tokens().find(t => Camps.isEnemyCamp(t));
        expect(camp, 'every kit writes a camp').toBeTruthy();
        expect(SpawnerSystem.spawnerStatus(camp.id).state).toBe(SpawnerSystem.SPAWNER_STATE.AT_CAP);
        const own = () => BoardState.tokens().filter(t => t.tether === camp.id).length;
        const full = own();
        BoardState.removeToken(BoardState.tokens().find(t => t.tether === camp.id).id);
        expect(own()).toBe(full - 1);
        expect(SpawnerSystem.spawnerStatus(camp.id).state).toBe(SpawnerSystem.SPAWNER_STATE.SPAWNING);
        run(SpawnerSystem.intervalOf(getTokenType(camp.typeId)) + 1000);
        expect(own()).toBe(full);
    });
});

describe('the retired arrival tables are read and ignored', () => {
    const withArrival = { ...PLACEHOLDER_WORLD_TABLES, arrival: { 1: { count: [3, 4], enemies: [{ id: 'token_goblin', weight: 1 }] } } };

    it('the game\'s tables carry no arrival, and no world cell lists one', () => {
        const tables = normaliseWorldTables(withArrival);
        expect(tables.arrival).toBeUndefined();
        const world = generateWorld({ seed: SEED, tables });
        expect(world.cells.some(c => 'arrival' in c)).toBe(false);
    });

    it('the CMS drops the block as a record comes in, so the next Sync removes it; idempotent', () => {
        const once = workspaceWorldFrom(withArrival);
        expect('arrival' in once).toBe(false);
        expect(workspaceWorldFrom(once)).toBe(once);
    });
});

describe('a saved held mat lets go as it loads', () => {
    it('drops every board\'s arrival record, the enemies\' arrival mark and each cell\'s arrival', () => {
        const enemy = { id: 'tok_r_arrival_0', typeId: 'token_goblin', x: 1, y: 2, tether: null, arrival: true };
        const board = { tokens: { [enemy.id]: enemy }, arrival: { ids: [enemy.id], cleared: false } };
        const state = {
            board,
            atlas: { regions: { r: { id: 'r', board: { tokens: {}, arrival: { ids: [], cleared: true } } } } },
            world: { cells: [{ id: 'c', ring: 1, arrival: [{ typeId: 'token_goblin', count: 3 }] }] }
        };
        const out = withoutHeldMats(state);
        expect(out.board.arrival).toBeUndefined();
        expect(out.board.tokens[enemy.id]).toEqual({ id: enemy.id, typeId: 'token_goblin', x: 1, y: 2, tether: null });
        expect(out.atlas.regions.r.board.arrival).toBeUndefined();
        expect(out.world.cells[0].arrival).toBeUndefined();
        expect(withoutHeldMats(out)).toBe(out);
    });
});
