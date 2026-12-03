import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Orders from '../systems/board/Orders.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as Charges from '../systems/board/Charges.js';
import * as NodeLife from '../systems/board/NodeLife.js';
import * as Respawn from '../systems/board/Respawn.js';
import * as Flags from '../systems/board/Flags.js';
import * as Growth from '../systems/board/Growth.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as TimedChanges from '../systems/board/TimedChanges.js';
import { LootSystem } from '../systems/combat/LootSystem.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { registerTokenTypes, tokenStartingUses, getTokenType } from '../config/registries/tokenRegistry.js';
import { chargesOf } from '../config/registries/tokenConstants.js';
import { buildRateBook, LIFECYCLE } from '../../cms/src/engine/ledger/rates.js';
import { tokenCardModel, CARD_BLOCK } from '../ui/components/board/tokenCard.js';
import { placeAt, clearMat } from './fixtures/mat.js';
import { migrateState } from '../systems/core/SaveMigration.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * A node that comes back (a vein rests and refills, a tree falls to its Stump) holds charges: each
 * cycle spends one, and at 0 it rests, then comes back full. There is no chance to end anywhere and
 * no draw. Until the content is re-authored, a type that still authors only the retired `endChance`
 * holds its old average life as a whole count, `max(1, round(100 / endChance))`.
 */

const mining = {
    skill: 'mining', skillRequired: 1, cycleTimeMs: 1000, xp: 1,
    inputs: [], outputs: [{ itemId: 'fixture_copper_ore', quantity: 1, chance: 100 }]
};
const logging = {
    skill: 'forestry', skillRequired: 1, cycleTimeMs: 1000, xp: 1,
    inputs: [], outputs: [{ itemId: 'fixture_oak_wood', quantity: 1, chance: 100 }]
};
const resource = (id, extra) => ({
    id, name: id, tokenType: 'resource', rarity: 'common', theme: 'fixture', sprite: 's_industry', ...extra
});
const refill = { mode: 'refill', afterMs: 5000 };

registerTokenTypes({
    nc_vein: resource('nc_vein', { uses: 5, config: mining, respawn: refill }),
    // Bridged: only the retired chance is authored.
    nc_old_vein: resource('nc_old_vein', { endChance: 40, config: mining, respawn: refill }),
    nc_old_rare: resource('nc_old_rare', { endChance: 15, config: mining, respawn: refill }),
    nc_old_sure: resource('nc_old_sure', { endChance: 100, config: mining, respawn: refill }),
    nc_old_long: resource('nc_old_long', { endChance: 75.3, config: mining, respawn: refill }),
    // Both: the count wins.
    nc_both: resource('nc_both', { uses: 5, endChance: 50, config: mining, respawn: refill }),
    nc_endless_vein: resource('nc_endless_vein', { uses: null, config: mining, respawn: refill }),
    nc_plain_vein: resource('nc_plain_vein', { uses: 3, config: mining }),
    nc_tree: resource('nc_tree', { uses: 4, sprite: 's_nature', config: logging, respawn: { mode: 'regrow', into: 'nc_stump' } }),
    nc_stump: resource('nc_stump', { uses: null, sprite: 's_nature', config: null, grows: { into: 'nc_tree', afterMs: 60000 } }),
    nc_spawner: resource('nc_spawner', {
        tokenType: 'spawner', uses: 4, respawn: refill,
        spawner: { spawns: [{ typeId: 'nc_vein', weight: 1 }], allowance: 1, intervalMs: 5000, upkeep: [] }
    }),
    nc_station: {
        id: 'nc_station', name: 'NC Station', tokenType: 'station', rarity: 'common', theme: 'fixture', uses: 7,
        sprite: 's_industry', requiresHero: true, respawn: refill,
        config: { skill: 'smithing', skillRequired: 1, cycleTimeMs: 1000, xp: 1, inputs: [], outputs: [] },
        statements: [{ id: 'stm_nc_station_works', keyword: KEYWORD.STATION, payload: { skill: 'smithing' } }]
    }
});

function hero(id, skills) {
    const out = {};
    for (const [s, level] of Object.entries(skills)) out[s] = { level, xp: 0 };
    return { id, name: id, status: 'idle', level: 10, skills: out, hp: { current: 100, max: 100 } };
}

const AT = { x: 800, y: 500 };

beforeAll(() => { Flags.init(); TimedChanges.init(); });
afterAll(() => Flags.teardown());
afterEach(() => vi.restoreAllMocks());

beforeEach(() => {
    vi.clearAllMocks();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    LootSystem.init();
    BoardCombat.init();
    BoardCombat.clearAll();
    BoardRunner.init();
    Flags.init();
    TileModifiers.clearAll();
    Growth.resetGrowthAlerts();
    clearMat();
    GameState.state.heroes = [hero('miner', { mining: 10, forestry: 10 })];
    GameState.state.inventory.maxSlots = 50;
});

describe('the terms: a count of charges, read from uses', () => {
    it('a vein of five charges holds five', () => {
        expect(chargesOf(getTokenType('nc_vein'))).toBe(5);
        expect(tokenStartingUses('nc_vein')).toBe(5);
    });

    it('the bridge: a type with only the retired chance holds its old average life as a whole count', () => {
        // 100 / 40 = 2.5, which rounds up; 100 / 15 = 6.7; a sure end is one; 100 / 75.3 is 1.3.
        expect(chargesOf(getTokenType('nc_old_vein'))).toBe(3);
        expect(chargesOf(getTokenType('nc_old_rare'))).toBe(7);
        expect(chargesOf(getTokenType('nc_old_sure'))).toBe(1);
        expect(chargesOf(getTokenType('nc_old_long'))).toBe(1);
        expect(tokenStartingUses('nc_old_vein')).toBe(3);
    });

    it('a count authored beside the chance wins', () => {
        expect(chargesOf(getTokenType('nc_both'))).toBe(5);
        expect(tokenStartingUses('nc_both')).toBe(5);
    });

    it('a Token that leaves the mat, one that never runs out and a spawner hold no renewing charges', () => {
        expect(chargesOf(getTokenType('nc_plain_vein'))).toBeNull();
        expect(chargesOf(getTokenType('nc_endless_vein'))).toBeNull();
        expect(chargesOf(getTokenType('nc_spawner'))).toBeNull();
        // Their starting charges are as before.
        expect(tokenStartingUses('nc_plain_vein')).toBe(3);
        expect(tokenStartingUses('nc_endless_vein')).toBeNull();
        expect(tokenStartingUses('nc_spawner')).toBe(4);
    });

    it('a station never wears out, whatever it authors', () => {
        expect(tokenStartingUses('nc_station')).toBeNull();
    });
});

describe('each cycle spends one charge, and nothing is drawn', () => {
    it('five spends rest a vein of five: four keep it working, the fifth rests it', () => {
        const vein = placeAt('nc_vein', AT.x, AT.y);
        const resting = vi.fn();
        const depleted = vi.fn();
        const offRest = EventBus.subscribe(BOARD_EVENTS.TOKEN_RESTING, resting);
        const offDepleted = EventBus.subscribe(BOARD_EVENTS.TOKEN_DEPLETED, depleted);
        const draws = vi.spyOn(Math, 'random');

        for (let left = 4; left >= 1; left--) {
            expect(Charges.applyDelta(vein, -1)).toMatchObject({ applied: -1, remaining: left, depleted: false });
            expect(Respawn.isResting(vein)).toBe(false);
        }
        expect(Charges.applyDelta(vein, -1)).toMatchObject({ applied: -1, remaining: 0, depleted: true });
        expect(Respawn.isResting(vein)).toBe(true);
        expect(resting).toHaveBeenCalledTimes(1);
        expect(depleted).not.toHaveBeenCalled();
        expect(draws).not.toHaveBeenCalled();
        offRest(); offDepleted();
    });

    it('a resting Token spends nothing', () => {
        const vein = placeAt(BoardState.createTokenInstance('nc_vein', 0), AT.x, AT.y);
        expect(Charges.applyDelta(vein, -1)).toMatchObject({ applied: 0, remaining: 0, depleted: false });
    });

    it('it affords what it holds, and no more', () => {
        const vein = placeAt(BoardState.createTokenInstance('nc_vein', 2), AT.x, AT.y);
        expect(Charges.canAfford(vein, 2)).toBe(true);
        expect(Charges.canAfford(vein, 3)).toBe(false);
        vein.usesRemaining = 0;
        expect(Charges.canAfford(vein, 1)).toBe(false);
    });

    it('a refill gives back every charge', () => {
        const vein = placeAt('nc_vein', AT.x, AT.y);
        for (let i = 0; i < 5; i++) Charges.applyDelta(vein, -1);
        expect(vein.usesRemaining).toBe(0);
        Respawn.refill(vein);
        expect(vein.usesRemaining).toBe(5);
    });

    it('a bridged vein refills to its bridged count', () => {
        const vein = placeAt('nc_old_vein', AT.x, AT.y);
        expect(vein.usesRemaining).toBe(3);
        for (let i = 0; i < 3; i++) Charges.applyDelta(vein, -1);
        expect(Respawn.isResting(vein)).toBe(true);
        Respawn.refill(vein);
        expect(vein.usesRemaining).toBe(3);
    });
});

describe('spendAll: every charge left, at once', () => {
    it('spends what it holds and rests it, answering how many', () => {
        const vein = placeAt(BoardState.createTokenInstance('nc_vein', 3), AT.x, AT.y);
        const changed = vi.fn();
        const off = EventBus.subscribe(BOARD_EVENTS.TOKEN_CHARGES_CHANGED, changed);
        expect(Charges.spendAll(vein)).toBe(3);
        expect(vein.usesRemaining).toBe(0);
        expect(Respawn.isResting(vein)).toBe(true);
        expect(changed).toHaveBeenCalledWith(expect.objectContaining({ instanceId: vein.id, delta: -3, remaining: 0 }));
        off();
    });

    it('a resting Token, an unlimited one and a station spend nothing', () => {
        const resting = placeAt(BoardState.createTokenInstance('nc_vein', 0), AT.x, AT.y);
        const endless = placeAt('nc_endless_vein', AT.x + 400, AT.y);
        const station = placeAt(BoardState.createTokenInstance('nc_station', 7), AT.x, AT.y + 400);
        expect(Charges.spendAll(resting)).toBe(0);
        expect(Charges.spendAll(endless)).toBe(0);
        expect(Charges.spendAll(station)).toBe(0);
        expect(station.usesRemaining).toBe(7);
    });
});

describe('on the mat', () => {
    /** Tick until `done()` holds, at most `ms`; whether it did. */
    function runUntil(done, ms) {
        for (let t = 0; t < ms; t += 100) {
            if (done()) return true;
            BoardRunner.tick(100);
        }
        return done();
    }
    const ore = () => InventoryManager.getItemCount('fixture_copper_ore') + SpriteLayer.countOnBoard('fixture_copper_ore');
    const wood = () => InventoryManager.getItemCount('fixture_oak_wood') + SpriteLayer.countOnBoard('fixture_oak_wood');

    it('a vein of five gives five cycles, rests, and comes back full', () => {
        const vein = placeAt('nc_vein', AT.x, AT.y);
        TileModifiers.rebuildAround([AT]);
        Orders.orderAt('miner', AT);
        expect(runUntil(() => Respawn.isResting(vein), 60000)).toBe(true);
        expect(ore()).toBe(5);
        expect(runUntil(() => !Respawn.isResting(vein), 10000)).toBe(true);
        expect(vein.usesRemaining).toBe(5);
    });

    it('a tree of four falls to its Stump after its fourth cycle', () => {
        const tree = placeAt('nc_tree', AT.x, AT.y);
        TileModifiers.rebuildAround([AT]);
        Orders.orderAt('miner', AT);
        let cycles = 0;
        const off = EventBus.subscribe(BOARD_EVENTS.CYCLE_COMPLETE, (p) => { if (p.instanceId === tree.id) cycles++; });
        expect(runUntil(() => BoardState.tokens().some(t => t.typeId === 'nc_stump'), 60000)).toBe(true);
        off();
        expect(cycles).toBe(4);
        expect(wood()).toBeGreaterThanOrEqual(4);
        expect(BoardState.tokens().some(t => t.typeId === 'nc_tree')).toBe(false);
    });
});

describe('an old save', () => {
    it('a node saved holding its one chance life has one charge left, then refills full', () => {
        const vein = placeAt(BoardState.createTokenInstance('nc_vein', 1), AT.x, AT.y);
        expect(Charges.applyDelta(vein, -1)).toMatchObject({ remaining: 0, depleted: true });
        expect(Respawn.isResting(vein)).toBe(true);
        Respawn.refill(vein);
        expect(vein.usesRemaining).toBe(5);
    });

    it('through a save and a load, a vein keeps its count', () => {
        const vein = placeAt(BoardState.createTokenInstance('nc_vein', 3), AT.x, AT.y);
        const revived = JSON.parse(JSON.stringify(GameState.serialize()));
        GameState.state = migrateState(revived.state, revived.version);
        const loaded = BoardState.getTokenById(vein.id);
        expect(loaded.usesRemaining).toBe(3);
        expect(Charges.applyDelta(loaded, -1)).toMatchObject({ applied: -1, remaining: 2 });
    });
});

describe('NodeLife.chargesOf: what the card reads', () => {
    it('a renewing node: what it holds and its full count', () => {
        const vein = placeAt(BoardState.createTokenInstance('nc_vein', 2), AT.x, AT.y);
        expect(NodeLife.chargesOf(vein)).toEqual({ left: 2, full: 5 });
        const resting = placeAt(BoardState.createTokenInstance('nc_old_vein', 0), AT.x + 400, AT.y);
        expect(NodeLife.chargesOf(resting)).toEqual({ left: 0, full: 3 });
    });

    it('the full count is never below what it holds', () => {
        const vein = placeAt(BoardState.createTokenInstance('nc_vein', 9), AT.x, AT.y);
        expect(NodeLife.chargesOf(vein)).toEqual({ left: 9, full: 9 });
    });

    it('null for a Token that leaves the mat, one that never runs out, and a station', () => {
        expect(NodeLife.chargesOf(placeAt('nc_plain_vein', AT.x, AT.y))).toBeNull();
        expect(NodeLife.chargesOf(placeAt('nc_endless_vein', AT.x + 400, AT.y))).toBeNull();
        expect(NodeLife.chargesOf(placeAt(BoardState.createTokenInstance('nc_station', 7), AT.x, AT.y + 400))).toBeNull();
        expect(NodeLife.chargesOf(null)).toBeNull();
    });
});

describe('the card: the Charges cell, never a chance', () => {
    const cycleOf = (typeId, instanceId) => tokenCardModel(typeId, instanceId).blocks.find(b => b.id === CARD_BLOCK.CYCLE);

    it('a vein on the mat shows what it holds and its full count, and no chance', () => {
        const vein = placeAt(BoardState.createTokenInstance('nc_old_vein', 2), AT.x, AT.y);
        const cycle = cycleOf('nc_old_vein', vein.id);
        expect(cycle).toMatchObject({ uses: 2, full: 3 });
        expect(cycle).not.toHaveProperty('endChance');
    });

    it('off the mat (a shop, the Encyclopedia) a bridged type shows its count', () => {
        expect(cycleOf('nc_old_vein')).toMatchObject({ uses: 3, full: 3 });
    });

    it('a Token that leaves the mat still shows its charges, with no full count', () => {
        const plain = placeAt('nc_plain_vein', AT.x, AT.y);
        expect(cycleOf('nc_plain_vein', plain.id)).toMatchObject({ uses: 3, full: null });
    });

    it('a depleted vein has no count: its refresh strip says when it comes back', () => {
        const vein = placeAt('nc_vein', AT.x, AT.y);
        expect(Charges.applyDelta(vein, -5)).toMatchObject({ remaining: 0, depleted: true });
        expect(Respawn.isResting(vein)).toBe(true);
        const model = tokenCardModel('nc_vein', vein.id);
        expect(model.blocks.find(b => b.id === CARD_BLOCK.CYCLE)).toMatchObject({ uses: null, full: null });
        const strips = model.blocks.find(b => b.id === CARD_BLOCK.STATUS).strips;
        expect(strips).toEqual([expect.objectContaining({ kind: 'refresh', line: 'Recharging', time: '0:05', state: 'running' })]);
    });
});

describe('the ledger reads a whole count', () => {
    const tokens = {
        nc_vein: resource('nc_vein', { uses: 5, requiresHero: true, config: { ...mining, cycleTimeMs: 3000 }, respawn: { mode: 'refill', afterMs: 60000 } }),
        nc_old_vein: resource('nc_old_vein', { endChance: 15, requiresHero: true, config: { ...mining, cycleTimeMs: 3000 }, respawn: { mode: 'refill', afterMs: 60000 } })
    };
    const items = { fixture_copper_ore: { id: 'fixture_copper_ore', name: 'Ore', type: 'material' } };
    const book = () => buildRateBook({ tokens, items, recipes: [], effects: {}, skillPerks: {} });

    it('a vein of five charges: five cycles a life', () => {
        expect(book().rateOf({ token: 'nc_vein' }).lifecycle).toMatchObject({ kind: LIFECYCLE.REFILL, cycles: 5 });
    });

    it('a bridged chance of 15 %: its count, seven cycles a life', () => {
        expect(book().rateOf({ token: 'nc_old_vein' }).lifecycle).toMatchObject({ kind: LIFECYCLE.REFILL, cycles: 7 });
    });
});
