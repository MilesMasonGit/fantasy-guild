import { describe, it, expect, beforeEach } from 'vitest';
import { GameState } from '../state/GameState.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import { ItemRateTracker } from '../systems/inventory/ItemRateTracker.js';
import { addCoins, spendCoins } from '../systems/inventory/Coins.js';
import { COIN_ITEM_ID } from '../config/registries/coinCosts.js';
import './fixtures/fixtureItems.js';

/**
 * The coin stub's rate per hour on hover: every coin the guild earns, a kill's pile when it is
 * collected (not when it drops, or it would count twice), a sale's and a refund's; never coins spent.
 */

beforeEach(() => {
    GameState.initNew();
    SpriteLayer.init();
    ItemRateTracker.clearAll();
});

describe('the coin rate', () => {
    it('counts every coin earned, once, and never coins spent', () => {
        addCoins(40);
        expect(spendCoins(30)).toBe(true);
        expect(ItemRateTracker.getFlow(COIN_ITEM_ID)).toMatchObject({ gained: 40, spent: 0 });
        expect(ItemRateTracker.getFlow(COIN_ITEM_ID).perHour).toBeGreaterThan(0);
    });

    it('a coin pile counts when it is collected, not when it drops', () => {
        const pile = SpriteLayer.addSprite('item', COIN_ITEM_ID, 15, null);
        expect(ItemRateTracker.getFlow(COIN_ITEM_ID).gained).toBe(0);
        expect(SpriteLayer.collectSprite(pile.id)).toBe(true);
        expect(ItemRateTracker.getFlow(COIN_ITEM_ID).gained).toBe(15);
    });

    it('an item pile still counts when it drops', () => {
        SpriteLayer.addSprite('item', 'fixture_oak_wood', 3, null);
        expect(ItemRateTracker.getFlow('fixture_oak_wood').gained).toBe(3);
    });
});
