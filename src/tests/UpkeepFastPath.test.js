import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BlockUpkeep from '../systems/board/BlockUpkeep.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { statementsOf } from '../systems/effects/statements.js';
import { clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ The runner asks every Token's statement upkeep (`BlockUpkeep.tickUpkeep`) every tick, and almost
 * none has any: that answer comes without building a list. Every step is held to the upkeep as it was
 * (a copy of it below) over a matrix of rule lists, Bank stock, saved state and steps.
 */

const item = (id) => ({
    id, name: id, type: 'material', sprite: 'i_wood_oak', description: '', tags: [],
    stackable: true, restoreAmount: 0, restoreType: '', regen: 0, equipSlot: '', value: 1
});
registerItems({ pt_coal: item('pt_coal'), pt_salt: item('pt_salt') });

// --- The upkeep as it was ---------------------------------------------------------------------

function referenceTick(instance, def, delta) {
    const statements = statementsOf(def).filter(s => s?.upkeep?.items?.length && s.upkeep.cadenceMs > 0);
    if (!statements.length) return false;
    if (!instance.blockUpkeep) instance.blockUpkeep = {};
    for (const key of Object.keys(instance.blockUpkeep)) if (/^\d+$/.test(key)) delete instance.blockUpkeep[key];
    const state = instance.blockUpkeep;
    let changed = false;
    for (const statement of statements) {
        const key = statement.id;
        if (!key) continue;
        if (!state[key]) state[key] = { elapsedMs: 0, paid: true };
        const entry = state[key];
        entry.elapsedMs += delta;
        if (entry.elapsedMs < statement.upkeep.cadenceMs) continue;
        entry.elapsedMs -= statement.upkeep.cadenceMs;
        const total = new Map();
        for (const it of statement.upkeep.items) total.set(it?.itemId, (total.get(it?.itemId) || 0) + (it?.quantity || 1));
        const cost = [...total].map(([itemId, quantity]) => ({ itemId, quantity }));
        const affordable = cost.every(it => InventoryManager.getItemCount(it.itemId) >= it.quantity);
        if (affordable) for (const it of cost) InventoryManager.removeItem(it.itemId, it.quantity);
        if (entry.paid !== affordable) {
            entry.paid = affordable;
            changed = true;
        }
    }
    return changed;
}

const upkeep = (id, items, cadenceMs) => ({ id, keyword: 'provides', payload: { type: 'yield', value: 0.1 }, upkeep: { items, cadenceMs } });
const plain = (id) => ({ id, keyword: 'provides', payload: { type: 'yield', value: 0.1 } });
const coal = (quantity) => ({ itemId: 'pt_coal', quantity });

const holes = [];
holes[2] = upkeep('stm_late', [coal(1)], 3000);

const DEFS = {
    'no statements': { id: 'pt_a' },
    'statements not a list': { id: 'pt_b', statements: { 0: upkeep('stm_x', [coal(1)], 1000) } },
    'an empty list': { id: 'pt_c', statements: [] },
    'rules with no upkeep': { id: 'pt_d', statements: [plain('stm_a'), plain('stm_b')] },
    'an upkeep with no items': { id: 'pt_e', statements: [upkeep('stm_a', [], 1000)] },
    'an upkeep with no clock': { id: 'pt_f', statements: [upkeep('stm_a', [coal(1)], 0)] },
    'an upkeep with a bad clock': { id: 'pt_g', statements: [upkeep('stm_a', [coal(1)], 'soon')] },
    'an upkeep of null': { id: 'pt_h', statements: [{ ...plain('stm_a'), upkeep: null }] },
    'one costed rule': { id: 'pt_i', statements: [upkeep('stm_a', [coal(1)], 1000)] },
    'a costed rule among plain ones and nulls': { id: 'pt_j', statements: [null, plain('stm_a'), upkeep('stm_b', [coal(2), { itemId: 'pt_salt' }, coal(1)], 2500), undefined] },
    'two costed rules, one with no id': { id: 'pt_k', statements: [upkeep('stm_a', [coal(1)], 1000), upkeep(undefined, [coal(1)], 1000), upkeep('stm_c', [{ itemId: 'pt_salt', quantity: 1 }], 700)] },
    'a list with holes': { id: 'pt_l', statements: holes }
};
const STOCKS = { 'an empty Bank': {}, 'a little coal': { pt_coal: 3 }, 'plenty of both': { pt_coal: 50, pt_salt: 50 } };
const SAVED = {
    'nothing saved': undefined,
    'an older save\'s numbered keys': { 0: { elapsedMs: 5, paid: true }, 1: { elapsedMs: 9, paid: false } },
    'part-way and unpaid': { stm_a: { elapsedMs: 900, paid: false }, stm_b: { elapsedMs: 2000, paid: true } }
};
const STEPS = [100, 1000, 0, 2500, 100, 7000, 300, 300, 300];

/** The Bank holding exactly `items` of the two upkeep items. */
function stock(items) {
    GameState.state.inventory.maxSlots = 50;
    for (const id of ['pt_coal', 'pt_salt']) {
        const have = InventoryManager.getItemCount(id);
        if (have) InventoryManager.removeItem(id, have);
        if (items[id]) InventoryManager.addItem(id, items[id]);
    }
}
const bank = () => ({ coal: InventoryManager.getItemCount('pt_coal'), salt: InventoryManager.getItemCount('pt_salt') });

beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    clearMat();
});

afterEach(() => clearMat());

let charged = 0;

describe('⭐ statement upkeep charges and keeps its clocks exactly as it did', () => {
    for (const [defName, def] of Object.entries(DEFS)) {
        it(defName, () => {
            for (const [stockName, items] of Object.entries(STOCKS)) {
                for (const [savedName, saved] of Object.entries(SAVED)) {
                    const was = { id: 'was' };
                    const now = { id: 'now' };
                    if (saved) {
                        was.blockUpkeep = structuredClone(saved);
                        now.blockUpkeep = structuredClone(saved);
                    }
                    let wasBank = items;
                    let nowBank = items;
                    for (const delta of STEPS) {
                        const where = `${stockName}, ${savedName}, a step of ${delta}`;
                        stock(wasBank);
                        const changedWas = referenceTick(was, def, delta);
                        const afterWas = bank();
                        stock(nowBank);
                        const changedNow = BlockUpkeep.tickUpkeep(now, def, delta);
                        const afterNow = bank();
                        expect(changedNow, where).toBe(changedWas);
                        if (changedWas || afterWas.coal !== wasBank.pt_coal) charged++;
                        expect(afterNow, where).toEqual(afterWas);
                        expect(now.blockUpkeep, where).toStrictEqual(was.blockUpkeep);
                        wasBank = { pt_coal: afterWas.coal, pt_salt: afterWas.salt };
                        nowBank = { pt_coal: afterNow.coal, pt_salt: afterNow.salt };
                    }
                }
            }
        });
    }
});

it('the matrix charged and flipped rules on and off', () => expect(charged).toBeGreaterThan(20));
