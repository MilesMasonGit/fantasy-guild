// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { GameState } from '../state/GameState.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as Flags from '../systems/board/Flags.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as HeroManager from '../systems/hero/HeroManager.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { addXP } from '../systems/hero/SkillSystem.js';
import { xpForLevel } from '../utils/XPCurve.js';
import * as World from '../systems/world/World.js';
import { resetMatTuning } from '../config/matTuning.js';
import { getItem } from '../config/registries/itemRegistry.js';
import { PriceRows } from '../ui/components/atlas/WorldPrice.jsx';
import { stockSettleCoins } from './fixtures/worldQa.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn(), recordKill: vi.fn(), recordEnemyKill: vi.fn() }
}));

/**
 * ⭐ A save meets content deleted (or renamed) in the CMS since it was made: the world's cells were
 * written at the new game, so they can name an item the data no longer has. It may not strand
 * the save, and nothing is taken out of it: restoring the id restores the thing.
 */

const GONE_ITEM = 'item_fixture_deleted_ore';

function newGame() {
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    BoardCombat.clearAll();
    EngineBootstrap.createDefaultGameData();
    World.createWorld({ seed: 4242 });
}

function ringOneCell() {
    return World.currentWorld().cells.find(c => c.ring === 1);
}

/** Every hero level and Bank item the cell asks for. */
function meet(cell) {
    GameState.state.progress.rosterLimit = 4;
    const hero = HeroManager.addHero(generateHero());
    for (const { skill, level } of cell.requires.skills) addXP(hero.id, skill, xpForLevel(level) - (hero.skills[skill]?.xp || 0));
    for (const { itemId, qty } of cell.requires.items) if (getItem(itemId)) InventoryManager.addItem(itemId, qty);
    stockSettleCoins(cell);
    return hero;
}

/** A Bank stack of an item the data has no definition for, as a save made before the delete holds. */
function holdGhost(itemId, quantity) {
    GameState.inventory.items[itemId] = { itemId, quantity, dur: null };
}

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
afterEach(() => cleanup());

describe('⭐ a place priced in a deleted item: the fixture', () => {
    it('the fixture id is missing from the data', () => {
        expect(getItem(GONE_ITEM)).toBeFalsy();
    });
});

describe('⭐ a place priced in a deleted item', () => {
    it('⭐ the row is not asked, the map says so, and settling takes nothing of the hidden stack', () => {
        const cell = ringOneCell();
        meet(cell);
        cell.requires.items.push({ itemId: GONE_ITEM, qty: 50 });
        holdGhost(GONE_ITEM, 7);

        const price = World.priceOf(cell);
        expect(price.items.map(r => r.itemId)).not.toContain(GONE_ITEM);
        expect(price.dropped).toEqual([GONE_ITEM]);
        expect(price.met).toBe(true);

        const { container } = render(React.createElement(PriceRows, { price }));
        const note = container.querySelector('[data-world-price-dropped]');
        expect(note?.textContent).toContain(GONE_ITEM);
        expect(container.querySelector(`[data-world-price-item="${GONE_ITEM}"]`)).toBeNull();

        const settled = World.settleCell(cell.id);
        expect(settled.success, settled.reason).toBe(true);
        expect(GameState.inventory.items[GONE_ITEM]?.quantity).toBe(7);
        expect(cell.requires.items.at(-1)).toEqual({ itemId: GONE_ITEM, qty: 50 });
    });

    it('a price with no gone item says nothing more', () => {
        const price = World.priceOf(ringOneCell());
        expect(price.dropped).toEqual([]);
        const { container } = render(React.createElement(PriceRows, { price }));
        expect(container.querySelector('[data-world-price-dropped]')).toBeNull();
    });
});
