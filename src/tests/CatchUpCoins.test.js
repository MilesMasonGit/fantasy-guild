// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach, afterAll, vi } from 'vitest';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { addCoins, spendCoins, getCoins } from '../systems/inventory/Coins.js';
import { EventBus } from '../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import * as CatchUp from '../systems/core/CatchUp.js';
import { COIN_ITEM_ID } from '../config/registries/coinCosts.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import { itemChanges, summaryView } from '../ui/components/hud/catchUpSummary.js';

/**
 * Coins are a count on the guild, not a Bank stack: the away summary reports their net change as
 * an item line, always its first.
 */

const NOW = 1_800_000_000_000;
const HOUR = 60 * 60_000;

registerItems({
    fixture_cc_ore: {
        id: 'fixture_cc_ore', name: 'Fixture Ore', type: 'material', sprite: 'i_wood_oak', description: '',
        tags: [], stackable: true, restoreAmount: 0, restoreType: '', regen: 0, equipSlot: '', value: 1
    },
    [COIN_ITEM_ID]: {
        id: COIN_ITEM_ID, name: 'Coins', type: 'material', sprite: 'i_wood_oak', description: '',
        tags: [], stackable: true, restoreAmount: 0, restoreType: '', regen: 0, equipSlot: '', value: 1
    }
});

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    SettingsManager.init();
    EngineBootstrap.init();
    GameLoop.stop();
});

afterEach(() => {
    SaveManager.currentSlot = null;
    GameLoop.stop();
});

afterAll(() => {
    vi.restoreAllMocks();
    resetMatTuning();
});

/** An hour away on an empty table; `during` runs once the catch-up has begun (the bus is quiet). */
async function hourAway(during) {
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    const off = EventBus.subscribe(ENGINE_EVENTS.CATCH_UP_STARTED, during);
    try {
        return await CatchUp.run({ savedAt: NOW - HOUR, now: NOW, save: false, yieldFn: () => Promise.resolve() });
    } finally {
        off();
    }
}

describe('coins in the away summary', () => {
    it('counts the guild\'s net coins, and puts them first', async () => {
        const result = await hourAway(() => {
            addCoins(120);
            addCoins(30);
            spendCoins(50);
            InventoryManager.addItem('fixture_cc_ore', 500);
        });
        expect(getCoins()).toBe(100);
        expect(result.summary.items.net[COIN_ITEM_ID]).toBe(100);
        expect(result.summary.items.gained[COIN_ITEM_ID]).toBe(150);
        expect(result.summary.items.spent[COIN_ITEM_ID]).toBe(50);

        const rows = summaryView(result).items;
        expect(rows.map(r => r.itemId)).toEqual([COIN_ITEM_ID, 'fixture_cc_ore']);
        expect(rows[0]).toMatchObject({ net: 100, gained: 150, spent: 50 });
    });

    it('shows no line when the coins ended where they began', async () => {
        const result = await hourAway(() => {
            addCoins(40);
            spendCoins(40);
        });
        expect(result.summary.items.net[COIN_ITEM_ID]).toBeUndefined();
        expect(summaryView(result).items).toEqual([]);
    });

    it('shows a net loss as the list shows any loss, still first', async () => {
        resetMatTuning();
        GameState.initNew();
        InventoryManager.init();
        addCoins(100);
        const off = EventBus.subscribe(ENGINE_EVENTS.CATCH_UP_STARTED, () => {
            spendCoins(70);
            InventoryManager.addItem('fixture_cc_ore', 5);
        });
        const result = await CatchUp.run({ savedAt: NOW - HOUR, now: NOW, save: false, yieldFn: () => Promise.resolve() });
        off();
        const rows = summaryView(result).items;
        expect(rows.map(r => r.itemId)).toEqual([COIN_ITEM_ID, 'fixture_cc_ore']);
        expect(rows[0]).toMatchObject({ net: -70, gained: 0, spent: 70 });
    });
});

describe('where coins sit in the item list', () => {
    it('is above a bigger gain and above losses', () => {
        const rows = itemChanges({
            net: { fixture_cc_ore: 9000, [COIN_ITEM_ID]: -3 },
            gained: { fixture_cc_ore: 9000 }
        });
        expect(rows.map(r => r.itemId)).toEqual([COIN_ITEM_ID, 'fixture_cc_ore']);
    });

    it('keeps the other lines in their order', () => {
        const rows = itemChanges({
            net: { fixture_cc_ore: 5, fixture_cc_log: 50, fixture_cc_seed: -2, [COIN_ITEM_ID]: 1 }
        });
        expect(rows.map(r => r.itemId)).toEqual([COIN_ITEM_ID, 'fixture_cc_log', 'fixture_cc_ore', 'fixture_cc_seed']);
    });

    it('leaves out coins that did not change', () => {
        expect(itemChanges({ gained: { [COIN_ITEM_ID]: 5 }, spent: { [COIN_ITEM_ID]: 5 }, net: {} })).toEqual([]);
    });
});
