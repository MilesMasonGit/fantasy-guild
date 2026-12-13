import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as SpawnerSystem from '../systems/board/SpawnerSystem.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { registerTokenTypes, getTokenType } from '../config/registries/tokenRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { setMatTuning, resetMatTuning } from '../config/matTuning.js';
import { matW, matH } from '../config/matGeometry.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS, ALERT } from '../systems/board/boardEvents.js';
import { placeAt, clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ The spawner alerts (`SpawnerSystem.syncAlerts`) are worked out every tick without building each
 * spawner's whole status. Every sync below is held to the alerts the whole status gives
 * (`spawnerStatus`, run through the alert table the way the sync used to), published change by
 * change in the same order with the same payloads, over a sequence of boards that walks every state
 * and every pair of states that can hold at once (the first in the status's order wins).
 */

const item = (id, name) => ({
    id, name, type: 'material', sprite: 'i_wood_oak', description: '', tags: [],
    stackable: true, restoreAmount: 0, restoreType: '', regen: 0, equipSlot: '', value: 1
});
registerItems({ sa_seed: item('sa_seed', 'SA Seed'), sa_twine: item('sa_twine', 'SA Twine') });

const SEED = 'sa_seed';
const TWINE = 'sa_twine';

const spawnerType = (id, spawner, extra = {}) => ({
    id, name: id, tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature', spawner, ...extra
});

const PLANTER = spawnerType('sa_planter', {
    spawns: [{ typeId: 'sa_bit', weight: 1 }], allowance: 3, intervalMs: 5000,
    upkeep: [{ itemId: SEED, quantity: 1 }, { itemId: TWINE, quantity: 2 }]
});

registerTokenTypes({
    sa_bit: { id: 'sa_bit', name: 'SA Bit', tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: 3, sprite: 's_nature' },
    sa_tree: {
        id: 'sa_tree', name: 'SA Tree', tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: 3, sprite: 's_nature',
        respawn: { mode: 'regrow', into: 'sa_stump' }
    },
    sa_stump: { id: 'sa_stump', name: 'SA Stump', tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature' },
    /** Counts what stands in its reach; a seed and two twine a spawn. */
    sa_planter: PLANTER,
    /** One item named twice: three seeds a spawn. */
    sa_twice: spawnerType('sa_twice', {
        spawns: [{ typeId: 'sa_bit', weight: 1 }], allowance: 3, intervalMs: 5000,
        upkeep: [{ itemId: SEED, quantity: 1 }, { itemId: SEED, quantity: 2 }]
    }),
    /** No upkeep. */
    sa_free: spawnerType('sa_free', { spawns: [{ typeId: 'sa_bit', weight: 1 }], allowance: 2, intervalMs: 5000, upkeep: [] }),
    /** A Forest (its tree regrows): pays nothing, whatever is authored. */
    sa_forest: spawnerType('sa_forest', {
        spawns: [{ typeId: 'sa_tree', weight: 1 }], allowance: 2, intervalMs: 5000, upkeep: [{ itemId: SEED, quantity: 5 }]
    }),
    /** An enemy camp: counts what it spawned. */
    sa_camp: spawnerType('sa_camp', { spawns: [{ typeId: 'fixture_enemy', weight: 1 }], allowance: 2, intervalMs: 5000, upkeep: [] })
});

const ALERT_OF_STATE = {
    [SpawnerSystem.SPAWNER_STATE.NEEDS_ITEM]: ALERT.SPAWN_NEEDS_ITEM,
    [SpawnerSystem.SPAWNER_STATE.NO_ROOM]: ALERT.SPAWN_NO_ROOM,
    [SpawnerSystem.SPAWNER_STATE.MAT_FULL]: ALERT.SPAWN_MAT_FULL
};
const sameList = (a = [], b = []) => a.length === b.length && a.every((v, i) => v === b[i]);

/** The alerts a sync should leave, kept here by the rule the sync followed when it built every status. */
let model = new Map();

/** What a sync should publish, from each spawner's whole status, and the alerts it leaves. */
function expectedSync() {
    const events = [];
    const live = new Set();
    for (const s of BoardState.tokens()) {
        if (!SpawnerSystem.isSpawner(getTokenType(s.typeId)) || s.demolish === true) continue;
        live.add(s.id);
        const status = SpawnerSystem.spawnerStatus(s.id);
        const alert = (status && ALERT_OF_STATE[status.state]) || null;
        const needs = alert === ALERT.SPAWN_NEEDS_ITEM ? (status.needs || []) : [];
        const prev = model.get(s.id);
        if ((prev?.alert || null) === alert && sameList(prev?.needs, needs)) continue;
        if (alert) model.set(s.id, { alert, needs });
        else model.delete(s.id);
        events.push({ instanceId: s.id, alert, needs });
    }
    for (const id of [...model.keys()]) {
        if (live.has(id)) continue;
        model.delete(id);
        events.push({ instanceId: id, alert: null, needs: [] });
    }
    return events;
}

const seen = new Set();

/** Sync, and hold what it published and the alerts it left to the whole status's. */
function syncAndCheck() {
    const published = [];
    const off = EventBus.subscribe(BOARD_EVENTS.SPAWNER_ALERT_CHANGED, (p) => published.push(structuredClone(p)));
    try {
        SpawnerSystem.syncAlerts();
    } finally {
        off();
    }
    expect(published).toEqual(expectedSync());
    const ids = new Set([...model.keys(), ...BoardState.tokens().map(t => t.id)]);
    for (const id of ids) expect(SpawnerSystem.spawnerAlertOf(id)).toEqual(model.get(id) || null);
    for (const s of BoardState.tokens()) {
        const status = SpawnerSystem.spawnerStatus(s.id);
        if (status) seen.add(status.state);
    }
    return published;
}

const alertOf = (t) => SpawnerSystem.spawnerAlertOf(t.id)?.alert || null;

/** Lattice points over the whole mat, `step` apart, kept `clear` from every spawner. */
function fillAround(spawners, step, clear) {
    const placed = [];
    for (let y = 60; y < matH() - 40; y += step) {
        for (let x = 60; x < matW() - 40; x += step) {
            if (spawners.some(s => Math.hypot(s.x - x, s.y - y) < clear)) continue;
            placed.push(placeAt('fixture_passive', x, y));
        }
    }
    return placed;
}

let board;

beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    GameState.state.inventory.maxSlots = 50;
    clearMat();
    SpawnerSystem.resetAlerts();
    setMatTuning('matSteps', 12);
    setMatTuning('matAspect', 0.75);
    setMatTuning('tokenCap', 2000);
    model = new Map();
    board = {
        planter: placeAt('sa_planter', 400, 400),
        twice: placeAt('sa_twice', 1100, 400),
        free: placeAt('sa_free', 1800, 400),
        forest: placeAt('sa_forest', 400, 1100),
        camp: placeAt('sa_camp', 1100, 1100)
    };
});

afterEach(() => { clearMat(); resetMatTuning(); registerTokenTypes({ sa_planter: PLANTER }); });

describe('⭐ every sync publishes and leaves what the whole status gives', () => {
    it('upkeep: an empty Bank, part of it, loot on the floor, all of it, one item named twice, a Forest', () => {
        syncAndCheck();
        expect(SpawnerSystem.spawnerAlertOf(board.planter.id)).toEqual({ alert: ALERT.SPAWN_NEEDS_ITEM, needs: [SEED, TWINE] });
        expect(SpawnerSystem.spawnerAlertOf(board.twice.id)).toEqual({ alert: ALERT.SPAWN_NEEDS_ITEM, needs: [SEED] });
        expect(alertOf(board.free)).toBeNull();
        expect(alertOf(board.forest)).toBeNull();
        expect(alertOf(board.camp)).toBeNull();
        expect(syncAndCheck()).toEqual([]);

        InventoryManager.addItem(SEED, 1);
        syncAndCheck();
        expect(SpawnerSystem.spawnerAlertOf(board.planter.id)).toEqual({ alert: ALERT.SPAWN_NEEDS_ITEM, needs: [TWINE] });
        expect(SpawnerSystem.spawnerAlertOf(board.twice.id)?.needs).toEqual([SEED]);

        SpriteLayer.addSprite('item', TWINE, 1, { centre: { x: 1400, y: 800 } });
        syncAndCheck();
        SpriteLayer.addSprite('item', TWINE, 1, { centre: { x: 1500, y: 800 } });
        syncAndCheck();
        expect(alertOf(board.planter)).toBeNull();

        InventoryManager.addItem(SEED, 2);
        syncAndCheck();
        expect(alertOf(board.twice)).toBeNull();

        InventoryManager.removeItem(SEED, 3);
        syncAndCheck();
        expect(SpawnerSystem.spawnerAlertOf(board.planter.id)?.needs).toEqual([SEED]);
        syncAndCheck();
    });

    it('at its cap: a family in its reach, an enemy camp\'s own, over the cap', () => {
        InventoryManager.addItem(SEED, 50);
        InventoryManager.addItem(TWINE, 50);
        syncAndCheck();
        placeAt('sa_bit', 1800, 600);
        syncAndCheck();
        placeAt('sa_bit', 1900, 600);
        syncAndCheck();
        for (let i = 0; i < 2; i++) {
            const enemy = placeAt('fixture_enemy', 1000 + 200 * i, 1300);
            BoardState.setTether(enemy, board.camp.id);
            syncAndCheck();
        }
        const extra = placeAt('fixture_enemy', 1400, 1300);
        BoardState.setTether(extra, board.camp.id);
        syncAndCheck();
        expect(seen.has(SpawnerSystem.SPAWNER_STATE.AT_CAP)).toBe(true);
    });

    it('the mat at its Token cap, alone and with what else holds (the first in the status\'s order wins)', () => {
        syncAndCheck();
        setMatTuning('tokenCap', BoardState.tokens().length);
        syncAndCheck();
        expect(alertOf(board.planter)).toBe(ALERT.SPAWN_MAT_FULL);   // mat full over needs an item
        expect(alertOf(board.free)).toBe(ALERT.SPAWN_MAT_FULL);
        placeAt('sa_bit', 1800, 600);
        placeAt('sa_bit', 1900, 600);
        syncAndCheck();
        expect(alertOf(board.free)).toBeNull();                       // at its cap over mat full
        setMatTuning('tokenCap', 2000);
        syncAndCheck();
        expect(alertOf(board.planter)).toBe(ALERT.SPAWN_NEEDS_ITEM);
    });

    it('no room: a miss, the first sync after a load, and with what else holds', () => {
        fillAround(Object.values(board), 100, 60);
        SpawnerSystem.resetAlerts();
        model = new Map();
        syncAndCheck();                                               // the recheck after a load
        expect(alertOf(board.free)).toBe(ALERT.SPAWN_NO_ROOM);
        expect(alertOf(board.planter)).toBe(ALERT.SPAWN_NEEDS_ITEM);  // needs an item over no room
        InventoryManager.addItem(SEED, 50);
        InventoryManager.addItem(TWINE, 50);
        expect(SpawnerSystem.attemptSpawn(board.planter, getTokenType('sa_planter'), () => 0.5)).toBeNull();
        syncAndCheck();
        expect(alertOf(board.planter)).toBe(ALERT.SPAWN_NO_ROOM);
        setMatTuning('tokenCap', BoardState.tokens().length);
        syncAndCheck();
        expect(alertOf(board.planter)).toBe(ALERT.SPAWN_MAT_FULL);    // mat full over no room
        setMatTuning('tokenCap', 2000);
        syncAndCheck();
        expect(seen.has(SpawnerSystem.SPAWNER_STATE.NO_ROOM)).toBe(true);
    });

    it('a spawner marked for demolition, taken off the mat, or no longer a spawner drops its alert', () => {
        syncAndCheck();
        board.twice.demolish = true;
        syncAndCheck();
        expect(SpawnerSystem.spawnerAlertOf(board.twice.id)).toBeNull();
        board.twice.demolish = false;
        syncAndCheck();
        BoardState.removeToken(board.twice.id);
        syncAndCheck();
        registerTokenTypes({ sa_planter: { ...PLANTER, spawner: { ...PLANTER.spawner, spawns: [{ typeId: 'sa_bit', weight: 0 }] } } });
        syncAndCheck();
        expect(SpawnerSystem.spawnerAlertOf(board.planter.id)).toBeNull();
        registerTokenTypes({ sa_planter: PLANTER });
        syncAndCheck();
        expect(alertOf(board.planter)).toBe(ALERT.SPAWN_NEEDS_ITEM);
    });

    it('every state was met', () => {
        expect([...seen].sort()).toEqual(Object.values(SpawnerSystem.SPAWNER_STATE).sort());
    });
});

describe('the upkeep a status reports', () => {
    it('sums an item named twice, counts the floor, and a Forest needs nothing', () => {
        expect(SpawnerSystem.spawnerStatus(board.planter.id)).toMatchObject({ state: 'needs_item', needs: [SEED, TWINE] });
        expect(SpawnerSystem.spawnerStatus(board.twice.id)).toMatchObject({ state: 'needs_item', needs: [SEED] });
        expect(SpawnerSystem.spawnerStatus(board.forest.id).state).toBe('spawning');
        InventoryManager.addItem(SEED, 2);
        expect(SpawnerSystem.spawnerStatus(board.twice.id)).toMatchObject({ state: 'needs_item', needs: [SEED] });
        SpriteLayer.addSprite('item', SEED, 1, { centre: { x: 1400, y: 800 } });
        expect(SpawnerSystem.spawnerStatus(board.twice.id).state).toBe('spawning');
        expect(SpawnerSystem.spawnerStatus(board.planter.id)).toMatchObject({ state: 'needs_item', needs: [TWINE] });
    });

    it('a status\'s needs is a list of its own: changing it changes no other', () => {
        const a = SpawnerSystem.spawnerStatus(board.planter.id).needs;
        a.push('x');
        expect(SpawnerSystem.spawnerStatus(board.planter.id).needs).toEqual([SEED, TWINE]);
    });
});
