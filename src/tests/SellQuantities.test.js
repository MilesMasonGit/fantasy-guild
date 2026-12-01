// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { GameState } from '../state/GameState.js';
import { equipItem } from '../systems/equipment/EquipmentManager.js';
import * as HeroManager from '../systems/hero/HeroManager.js';
import { rehydrateHero } from '../systems/hero/logic/HeroRehydration.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { EventBus } from '../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import { getCoins, bankSaleWorth, sellFromBank } from '../systems/inventory/Coins.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { DeckDndProvider } from '../ui/dnd/DndKit.jsx';
import { BankDrawer } from '../ui/components/drawer/BankDrawer.jsx';
import { resetBankInspection } from '../ui/components/drawer/bankInspection.js';
import { clampAmount } from '../ui/components/drawer/ItemAmountControl.jsx';

vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ Choosing how many to sell. In the Item drawer, Sell and Use read one amount control (1, 50 %,
 * All -1, All, a slider and a number box), starting on half the stack, and every sale asks first,
 * naming the count, the item and the coins. The Bank's Sell selected opens a window: a bar sets
 * every line at once, each line has the same control and starts on half, and the window is the
 * confirm. Only the Bank's stack sells: a worn copy is out of the Bank and stays worn.
 */

const h = React.createElement;

registerItems({
    sq_ore: { id: 'sq_ore', name: 'Qty Ore', type: 'material', stackable: true, coinWorth: 3 },
    sq_gem: { id: 'sq_gem', name: 'Qty Gem', type: 'material', stackable: true, coinWorth: 40 },
    sq_dust: { id: 'sq_dust', name: 'Qty Dust', type: 'material', stackable: true },
    sq_crate: { id: 'sq_crate', name: 'Qty Crate', type: 'material', stackable: true, coinWorth: 1, use: { drops: [{ itemId: 'sq_dust', minQty: 3, maxQty: 3 }] } },
    sq_sword: { id: 'sq_sword', name: 'Qty Sword', type: 'weapon', equipSlot: 'hand', stackable: true, damage: 4, coinWorth: 5 }
});

beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    GameState.state.inventory.items = {};
    resetBankInspection();
});
afterEach(async () => {
    await new Promise(r => setTimeout(r, 30));
    cleanup();
});

const OPEN = { isOpen: true, panes: ['bank'], filters: {}, closePane: () => {} };
const mountBank = () => render(h(DeckDndProvider, null, h(BankDrawer, { drawer: OPEN, menuRight: false })));
const tile = (view, id) => view.container.querySelector(`button[data-bank-item="${id}"]`);
const drawerOf = (view) => view.container.querySelector('[data-item-drawer]');
const q = (view, sel) => drawerOf(view)?.querySelector(sel) ?? null;
const open = (id) => {
    const view = mountBank();
    fireEvent.click(tile(view, id));
    return view;
};
const preset = (view, name) => q(view, `[data-item-amount-preset="${name}"]`);
const slider = (view) => q(view, '[data-item-amount-slider]');
const numberBox = (view) => q(view, '[data-item-amount-box]');
const sellButton = (view) => q(view, '[data-item-drawer-sell]');
/** What every part of the control says, as one reading. */
const reading = (view) => ({
    picked: [...drawerOf(view).querySelectorAll('[data-item-amount-preset][data-picked="true"]')].map(b => b.getAttribute('data-item-amount-preset')),
    slider: slider(view)?.value ?? null,
    box: numberBox(view)?.value ?? null,
    button: sellButton(view).textContent
});

describe('⭐ the Item drawer: how many to sell', () => {
    it('opens on Half (rounded up), every part saying so', () => {
        InventoryManager.addItem('sq_ore', 10);
        expect(reading(open('sq_ore'))).toEqual({ picked: ['half'], slider: '5', box: '5', button: 'Sell 5' });
        cleanup();
        resetBankInspection();
        InventoryManager.addItem('sq_gem', 7);
        expect(reading(open('sq_gem'))).toEqual({ picked: ['half'], slider: '4', box: '4', button: 'Sell 4' });
    });

    it('each preset, the slider and the number box agree', () => {
        InventoryManager.addItem('sq_ore', 10);
        const view = open('sq_ore');
        const at = (picked, n) => ({ picked, slider: String(n), box: String(n), button: `Sell ${n}` });
        fireEvent.click(preset(view, 'one'));
        expect(reading(view)).toEqual(at(['one'], 1));
        fireEvent.click(preset(view, 'allButOne'));
        expect(reading(view)).toEqual(at(['allButOne'], 9));
        fireEvent.click(preset(view, 'all'));
        expect(reading(view)).toEqual(at(['all'], 10));
        fireEvent.change(slider(view), { target: { value: '7' } });
        expect(reading(view)).toEqual(at([], 7));
        fireEvent.change(numberBox(view), { target: { value: '3' } });
        expect(reading(view)).toEqual(at([], 3));
        fireEvent.change(numberBox(view), { target: { value: '5' } });
        expect(reading(view)).toEqual(at(['half'], 5));
    });

    it('a typed number holds to the stack: over it reads as the stack, 0 or less as 1, a part number as whole', () => {
        InventoryManager.addItem('sq_ore', 10);
        const view = open('sq_ore');
        fireEvent.change(numberBox(view), { target: { value: '999' } });
        expect(reading(view)).toEqual({ picked: ['all'], slider: '10', box: '10', button: 'Sell 10' });
        fireEvent.change(numberBox(view), { target: { value: '0' } });
        expect(reading(view)).toEqual({ picked: ['one'], slider: '1', box: '1', button: 'Sell 1' });
        fireEvent.change(numberBox(view), { target: { value: '-4' } });
        expect(numberBox(view).value).toBe('1');
        fireEvent.change(numberBox(view), { target: { value: '6.8' } });
        expect(reading(view).button).toBe('Sell 6');
        expect(clampAmount('6.8', 10)).toBe(6);
        expect(clampAmount('abc', 10)).toBe(1);
    });

    it('an emptied box keeps the last amount, and shows it again on Enter or leaving', () => {
        InventoryManager.addItem('sq_ore', 10);
        const view = open('sq_ore');
        fireEvent.change(numberBox(view), { target: { value: '' } });
        expect(numberBox(view).value).toBe('');
        expect(sellButton(view).textContent).toBe('Sell 5');
        fireEvent.keyDown(numberBox(view), { key: 'Enter' });
        expect(numberBox(view).value).toBe('5');
        fireEvent.change(numberBox(view), { target: { value: '' } });
        fireEvent.blur(numberBox(view));
        expect(numberBox(view).value).toBe('5');
    });

    it('every sale asks first, naming the count, the item and the coins; Cancel sells nothing', () => {
        InventoryManager.addItem('sq_ore', 10);
        const view = open('sq_ore');
        fireEvent.click(sellButton(view));
        expect(InventoryManager.getItemCount('sq_ore')).toBe(10);
        expect(q(view, '[data-item-drawer-sell-confirm]').textContent).toBe('Sell 5 Qty Ore for 15 coins?');
        // The amount steps aside while it asks, so what is confirmed can't move.
        expect(q(view, '[data-item-amounts]')).toBeNull();
        fireEvent.click(q(view, '[data-item-drawer-sell-no]'));
        expect(q(view, '[data-item-drawer-sell-confirm]')).toBeNull();
        expect(InventoryManager.getItemCount('sq_ore')).toBe(10);
        expect(getCoins()).toBe(0);
    });

    it('Confirm sells that many, the coins rise by their worth, and the rest stays', () => {
        InventoryManager.addItem('sq_ore', 10);
        const view = open('sq_ore');
        fireEvent.change(numberBox(view), { target: { value: '3' } });
        fireEvent.click(sellButton(view));
        expect(q(view, '[data-item-drawer-sell-confirm]').textContent).toBe('Sell 3 Qty Ore for 9 coins?');
        fireEvent.click(q(view, '[data-item-drawer-sell-yes]'));
        expect(InventoryManager.getItemCount('sq_ore')).toBe(7);
        expect(getCoins()).toBe(9);
    });

    it('what was confirmed is what sells, though more arrive while it asks', async () => {
        InventoryManager.addItem('sq_ore', 10);
        const view = open('sq_ore');
        fireEvent.click(sellButton(view));
        await act(async () => { InventoryManager.addItem('sq_ore', 10); });
        expect(q(view, '[data-item-drawer-sell-confirm]').textContent).toBe('Sell 5 Qty Ore for 15 coins?');
        fireEvent.click(q(view, '[data-item-drawer-sell-yes]'));
        expect(InventoryManager.getItemCount('sq_ore')).toBe(15);
        expect(getCoins()).toBe(15);
    });

    it('selling the whole stack says so, with the worn-gear and carried-food note', () => {
        InventoryManager.addItem('sq_ore', 4);
        const view = open('sq_ore');
        fireEvent.click(preset(view, 'all'));
        fireEvent.click(sellButton(view));
        expect(q(view, '[data-item-drawer-sell-confirm]').textContent).toBe(
            'Sell all 4 Qty Ore in the Bank for 12 coins? Worn gear stays worn; a carried food, drink or potion shows empty until the Bank holds more.'
        );
    });

    it('a stack of one: no slider or number box, Half and All -1 greyed, and it sells the one', () => {
        InventoryManager.addItem('sq_ore', 1);
        const view = open('sq_ore');
        expect(slider(view)).toBeNull();
        expect(numberBox(view)).toBeNull();
        expect(preset(view, 'half').disabled).toBe(true);
        expect(preset(view, 'allButOne').disabled).toBe(true);
        expect(sellButton(view).textContent).toBe('Sell 1');
        fireEvent.click(sellButton(view));
        expect(q(view, '[data-item-drawer-sell-confirm]').textContent).toMatch(/^Sell all 1 Qty Ore in the Bank for 3 coins\?/);
        fireEvent.click(q(view, '[data-item-drawer-sell-yes]'));
        expect(InventoryManager.getItemCount('sq_ore')).toBe(0);
        expect(getCoins()).toBe(3);
    });

    it('a worn copy is out of the Bank: the control runs to the Bank count only, and the hero keeps it', () => {
        const hero = generateHero({ name: 'Ana' });
        hero.id = 'sq_hero';
        hero.equipment = Array(9).fill(null);
        GameState.state.heroes.push(hero);
        rehydrateHero(hero);
        InventoryManager.addItem('sq_sword', 3);
        expect(equipItem(hero.id, 'sq_sword').success).toBe(true);
        const inBank = InventoryManager.getItemCount('sq_sword');
        expect(inBank).toBe(2);
        const view = open('sq_sword');
        expect(slider(view).max).toBe(String(inBank));
        fireEvent.change(numberBox(view), { target: { value: '3' } });
        expect(numberBox(view).value).toBe(String(inBank));
        fireEvent.click(sellButton(view));
        fireEvent.click(q(view, '[data-item-drawer-sell-yes]'));
        expect(InventoryManager.getItemCount('sq_sword')).toBe(0);
        expect(HeroManager.getHero(hero.id).equipment).toContain('sq_sword');
        expect(getCoins()).toBe(10);
    });
});

describe('⭐ Use shares the control and still pays out as before', () => {
    it('the same presets, slider and number box, one amount for both buttons', () => {
        InventoryManager.addItem('sq_crate', 10);
        const view = open('sq_crate');
        expect(drawerOf(view).querySelectorAll('[data-item-amounts]')).toHaveLength(1);
        expect(q(view, '[data-item-drawer-use]').textContent).toBe('Use 5');
        fireEvent.change(numberBox(view), { target: { value: '3' } });
        expect(q(view, '[data-item-drawer-use]').textContent).toBe('Use 3');
        expect(sellButton(view).textContent).toBe('Sell 3');
    });

    it('Use takes the amount at once, with no confirm, and pays its drops into the Bank', () => {
        InventoryManager.addItem('sq_crate', 10);
        const view = open('sq_crate');
        fireEvent.change(numberBox(view), { target: { value: '3' } });
        fireEvent.click(q(view, '[data-item-drawer-use]'));
        expect(q(view, '[data-item-drawer-sell-confirm]')).toBeNull();
        expect(InventoryManager.getItemCount('sq_crate')).toBe(7);
        expect(InventoryManager.getItemCount('sq_dust')).toBe(9);
        expect(getCoins()).toBe(0);
    });
});

describe('⭐ Sell selected: the window with a bar over every line', () => {
    const doc = (sel) => document.querySelector(sel);
    const button = (view, text) => [...view.container.querySelectorAll('button')].find(b => b.textContent.trim() === text);
    const stock = () => {
        InventoryManager.addItem('sq_ore', 10);
        InventoryManager.addItem('sq_gem', 3);
        InventoryManager.addItem('sq_dust', 9);
    };
    const openPopup = (ids) => {
        const view = mountBank();
        fireEvent.click(button(view, 'Select'));
        for (const id of ids) fireEvent.click(tile(view, id));
        fireEvent.click(view.container.querySelector('[data-bank-sell-selected]'));
        return view;
    };
    const line = (id) => doc(`[data-bank-sell-line="${id}"]`);
    const lineBox = (id) => line(id).querySelector('[data-item-amount-box]');
    const lineSlider = (id) => line(id).querySelector('[data-item-amount-slider]');
    const lineAmounts = (ids) => ids.map(id => Number(lineBox(id).value));
    const every = (name) => doc(`[data-bank-sell-every-preset="${name}"]`);
    const everyPicked = () => [...document.querySelectorAll('[data-bank-sell-every-preset][data-picked="true"]')].map(b => b.getAttribute('data-bank-sell-every-preset'));
    const IDS = ['sq_ore', 'sq_gem', 'sq_dust'];

    it('lists every selected stack, each on Half, and the bar reads Half; nothing sells yet', () => {
        stock();
        openPopup(IDS);
        expect(doc('[data-bank-sell-popup]')).not.toBeNull();
        expect([...document.querySelectorAll('[data-bank-sell-line]')].map(el => el.getAttribute('data-bank-sell-line')).sort()).toEqual([...IDS].sort());
        expect(lineAmounts(IDS)).toEqual([5, 2, 5]);
        expect(everyPicked()).toEqual(['half']);
        expect(doc('[data-bank-sell-confirm]').textContent).toBe('Sell 3 stacks (12 items) for 95 coins?');
        expect(InventoryManager.getItemCount('sq_ore')).toBe(10);
    });

    it('the bar moves every line, a line changed after it holds, and the bar again moves them all', () => {
        stock();
        openPopup(IDS);
        fireEvent.click(every('all'));
        expect(lineAmounts(IDS)).toEqual([10, 3, 9]);
        expect(everyPicked()).toEqual(['all']);
        fireEvent.change(lineSlider('sq_ore'), { target: { value: '4' } });
        expect(lineAmounts(IDS)).toEqual([4, 3, 9]);
        expect(everyPicked()).toEqual([]);
        // Another line's own preset leaves the changed one where it was.
        fireEvent.click(line('sq_dust').querySelector('[data-item-amount-preset="one"]'));
        expect(lineAmounts(IDS)).toEqual([4, 3, 1]);
        fireEvent.click(every('allButOne'));
        expect(lineAmounts(IDS)).toEqual([9, 2, 8]);
    });

    it('a typed number holds to that line\'s stack', () => {
        stock();
        openPopup(IDS);
        fireEvent.change(lineBox('sq_gem'), { target: { value: '50' } });
        expect(lineBox('sq_gem').value).toBe('3');
        expect(lineAmounts(IDS)).toEqual([5, 3, 5]);
    });

    it('Cancel sells nothing and closes the window', async () => {
        stock();
        const view = openPopup(IDS);
        fireEvent.click(doc('[data-bank-sell-no]'));
        await act(async () => { await new Promise(r => setTimeout(r, 400)); });
        expect(doc('[data-bank-sell-popup]')).toBeNull();
        expect(InventoryManager.getItemCount('sq_ore')).toBe(10);
        expect(InventoryManager.getItemCount('sq_gem')).toBe(3);
        expect(getCoins()).toBe(0);
        expect(view.container.querySelector('[data-bank-sell-selected]').textContent).toBe('Sell Selected (3)');
    });

    it('Confirm sells each line\'s amount; the coins received are the sum of the lines', async () => {
        stock();
        const view = openPopup(IDS);
        fireEvent.change(lineBox('sq_ore'), { target: { value: '7' } });
        fireEvent.click(line('sq_gem').querySelector('[data-item-amount-preset="all"]'));
        const pays = [...document.querySelectorAll('[data-bank-sell-line-pay]')].map(el => el.textContent);
        expect(pays.sort()).toEqual(['0 coins', '120 coins', '21 coins']);
        expect(doc('[data-bank-sell-confirm]').textContent).toMatch(/^Sell 3 stacks \(15 items\) for 141 coins\? Worn gear stays worn/);
        const coins = [];
        const off = EventBus.subscribe(ENGINE_EVENTS.COINS_UPDATED, (p) => coins.push(p));
        fireEvent.click(doc('[data-bank-sell-yes]'));
        off?.();
        expect(InventoryManager.getItemCount('sq_ore')).toBe(3);
        expect(InventoryManager.getItemCount('sq_gem')).toBe(0);
        expect(InventoryManager.getItemCount('sq_dust')).toBe(4);
        expect(getCoins()).toBe(7 * 3 + 3 * 40 + 5 * 0);
        // Paid once, for the whole sale.
        expect(coins).toHaveLength(1);
        await act(async () => { await new Promise(r => setTimeout(r, 400)); });
        expect(doc('[data-bank-sell-popup]')).toBeNull();
        expect(view.container.querySelector('[data-bank-sell-selected]').textContent).toBe('Sell Selected (0)');
    });
});

describe('selling an amount from the Bank', () => {
    it('sells each line up to what the Bank holds, a repeated item as one line, nothing for 0 or less', () => {
        InventoryManager.addItem('sq_ore', 5);
        InventoryManager.addItem('sq_gem', 2);
        const lines = [{ itemId: 'sq_ore', count: 2 }, { itemId: 'sq_ore', count: 1 }, { itemId: 'sq_gem', count: 9 }, { itemId: 'sq_dust', count: 4 }, { itemId: 'sq_ore', count: -3 }];
        expect(bankSaleWorth(lines)).toEqual({ stacks: 2, count: 5, coins: 3 * 3 + 2 * 40 });
        expect(sellFromBank(lines)).toEqual({ sold: [{ itemId: 'sq_ore', count: 3 }, { itemId: 'sq_gem', count: 2 }], coins: 89 });
        expect(InventoryManager.getItemCount('sq_ore')).toBe(2);
        expect(InventoryManager.getItemCount('sq_gem')).toBe(0);
        expect(getCoins()).toBe(89);
        expect(sellFromBank([{ itemId: 'sq_ore', count: 0 }])).toEqual({ sold: [], coins: 0 });
    });
});
