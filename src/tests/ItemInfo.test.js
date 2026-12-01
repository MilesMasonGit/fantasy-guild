// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { DeckDndProvider } from '../ui/dnd/DndKit.jsx';
import { BankDrawer } from '../ui/components/drawer/BankDrawer.jsx';
import { resetBankInspection } from '../ui/components/drawer/bankInspection.js';
import { ItemInfo, itemInfoFacts, typeWordOf, PLACES_ON_HOVER } from '../ui/components/drawer/ItemInfo.jsx';
import { stackWorth } from '../config/registries/itemCoins.js';
import { setHeroDrawerCover } from '../ui/components/dock/heroDrawerCover.js';
import { DOCK_STRIP_PX } from '../ui/components/dock/dockHeroView.js';

vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ **One item-info layout, tooltip and drawer alike** (brief 1040): the name and count, what it is
 * in a word or two, where it is used, its effect lines, nothing else. No tags line, no effect title,
 * no explanation line, no "Click for details". The drawer leaves the name to its header and adds
 * the details, and its foot rises above an open hero's panel.
 */

const h = React.createElement;

const ITEMS = {
    ii_drink: { id: 'ii_drink', name: 'Test Ale', type: 'drink', equipSlot: 'drink', tags: ['Drink', 'Juice'] },
    ii_sword: { id: 'ii_sword', name: 'Test Sword', type: 'weapon', equipSlot: 'hand', styles: ['melee'], damage: 3, tags: ['Weapon', 'Sword'], description: 'Sharp.', coinWorth: 40 },
    ii_hat: { id: 'ii_hat', name: 'Test Hat', type: 'armor', equipSlot: 'hat' },
    ii_pie: { id: 'ii_pie', name: 'Test Pie', type: 'food', equipSlot: 'food', restoreAmount: 14, tags: ['Food', 'Baked'] },
    ii_stone: { id: 'ii_stone', name: 'Test Stone', type: 'material' }
};
registerItems(ITEMS);

beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    GameState.state.inventory.items = {};
    resetBankInspection();
});
afterEach(async () => {
    setHeroDrawerCover(null);
    await new Promise(r => setTimeout(r, 30));
    cleanup();
});

const usedOf = (container) => [...container.querySelectorAll('[data-item-info-used]')].map(n => [n.getAttribute('data-item-info-used'), n.textContent]);

describe('the parts, in order', () => {
    it('name, count, type word, Used in, effect lines; no tags line, no Click for details', () => {
        const { container } = render(h(ItemInfo, { item: { ...ITEMS.ii_pie, effects: [] }, count: 1234 }));
        const parts = ['[data-item-info-name]', '[data-item-info-count]', '[data-item-info-type]', '[data-item-info-used-in]']
            .map(sel => container.querySelector(sel));
        parts.forEach((el, i) => expect(el, `part ${i}`).not.toBeNull());
        for (let i = 1; i < parts.length; i++) {
            expect(parts[i - 1].compareDocumentPosition(parts[i]) & Node.DOCUMENT_POSITION_FOLLOWING, `part ${i}`).toBeTruthy();
        }
        expect(parts[0].textContent).toBe('Test Pie');
        expect(parts[1].textContent).toBe('×1,234');
        expect(container.textContent).not.toMatch(/Baked|Click for details|Food · Baked/);
    });

    it('the name is left to a header that says it, and the details come only when asked', () => {
        const tip = render(h(ItemInfo, { item: ITEMS.ii_sword }));
        expect(tip.container.textContent).not.toContain('Sharp.');
        expect(tip.container.querySelector('[data-item-info-details]')).toBeNull();
        tip.unmount();
        const page = render(h(ItemInfo, { item: ITEMS.ii_sword, name: false, details: true }));
        expect(page.container.querySelector('[data-item-info-name]')).toBeNull();
        expect(page.container.querySelector('[data-item-info-details]').textContent).toContain('Sharp.');
    });
});

describe('what it is, in a word or two', () => {
    it('its first tag; a weapon its kind; no tags, its type', () => {
        expect(typeWordOf(ITEMS.ii_drink)).toBe('Drink');
        expect(typeWordOf(ITEMS.ii_sword)).toBe('Sword');
        expect(typeWordOf({ id: 'x', tags: ['Ore', 'Metal'] })).toBe('Ore');
        expect(typeWordOf(ITEMS.ii_stone)).toBe('Material');
    });
});

describe('where it is used, by its kind', () => {
    it('a drink: one at a time in the Drink slot', () => {
        expect(itemInfoFacts(ITEMS.ii_drink).used).toEqual([{ kind: 'slot', text: 'Carried one at a time in the Drink slot' }]);
    });

    it('a food: its slot, then what it restores', () => {
        const { container } = render(h(ItemInfo, { item: ITEMS.ii_pie }));
        expect(usedOf(container)).toEqual([['slot', 'Carried in the Food slot, eaten when HP runs low'], ['restores', 'Restores 14 HP']]);
    });

    it('gear: its slot; a weapon also the skill it fights with', () => {
        expect(itemInfoFacts(ITEMS.ii_hat).used[0].text).toBe('Equipped in the Hat slot');
        expect(itemInfoFacts(ITEMS.ii_sword).used[0].text).toBe('Equipped in the Hand slot, for Melee');
    });

    it('a material: the skills of the recipes that consume it, the drawer naming the recipes', () => {
        const short = itemInfoFacts({ id: 'item_copper_ore', name: 'Copper Ore', type: 'material' }).used;
        expect(short).toEqual([{ kind: 'recipes', text: expect.stringMatching(/^Used in .*Smithing.* recipes$/) }]);
        const full = itemInfoFacts({ id: 'item_copper_ore', name: 'Copper Ore', type: 'material' }, { full: true }).used;
        expect(full[0].text).toMatch(/recipes: .*Copper Ingot/);
        expect(itemInfoFacts(ITEMS.ii_stone).used).toEqual([]);
    });
});

describe('a tool reads skill and tier, then its details', () => {
    const ROD = { id: 'ii_rod', name: 'Test Rod', type: 'tool', equipSlot: 'hand', tags: ['Tool', 'Fishing'], tool: { kind: 'fishing_rod', tier: 3, baitSaving: 2 }, breakChance: 2, requirements: [{ skill: 'fishing', level: 5 }] };

    it('Tier 3 Fishing tool / Used in Fishing at: … / Saves Bait / break chance / the level it needs', () => {
        const { container } = render(h(ItemInfo, { item: ROD }));
        expect(container.querySelector('[data-item-info-type]').textContent).toBe('Tier 3 Fishing tool');
        const used = usedOf(container);
        expect(used.map(([kind]) => kind)).toEqual(['used-at', 'bait-saving', 'breaks']);
        expect(used[0][1]).toMatch(/^Used in Fishing at: /);
        expect(used[1][1]).toBe('Saves 2 Bait each catch');
        expect(used[2][1]).toBe('2% chance to break each cycle');
        const needs = container.querySelector('[data-item-info-needs]');
        expect(needs).not.toBeNull();
        expect(container.querySelector('[data-item-info-used="breaks"]').compareDocumentPosition(needs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(container.textContent).not.toMatch(/Fishing Rod, tier|Works /);
    });

    it('the first few places on hover; every one in the drawer', () => {
        const hover = itemInfoFacts(ROD).used[0].text;
        const full = itemInfoFacts(ROD, { full: true }).used[0].text;
        const shown = (text) => text.replace(/^Used in .* at: /, '').replace(/ and \d+ more$/, '').split(/, | and /);
        expect(shown(hover).length).toBeLessThanOrEqual(PLACES_ON_HOVER);
        expect(shown(full).length).toBeGreaterThanOrEqual(shown(hover).length);
        expect(full).not.toMatch(/ more$/);
    });
});

describe('its worth: the coin and the number', () => {
    it('one item\'s worth by the selling rule, in the title row, with no word', () => {
        const { container } = render(h(ItemInfo, { item: { ...ITEMS.ii_pie, coinWorth: 22 }, count: 9 }));
        const worth = container.querySelector('[data-item-info-head] [data-item-info-worth]');
        expect(worth.textContent).toBe('22');
        expect(worth.querySelector('img').getAttribute('src')).toBe('/assets/ui/u_coin_small.png');
        expect(container.textContent).not.toMatch(/Worth|coins?\b/i);
        expect(itemInfoFacts({ ...ITEMS.ii_pie, coinWorth: 22 }).worth).toBe(stackWorth({ ...ITEMS.ii_pie, coinWorth: 22 }, 1));
    });

    it('an item with no worth authored shows no coin, never a 0', () => {
        for (const coinWorth of [undefined, 0]) {
            const { container, unmount } = render(h(ItemInfo, { item: { ...ITEMS.ii_pie, coinWorth } }));
            expect(container.querySelector('[data-item-info-worth]')).toBeNull();
            unmount();
        }
    });

    it('the drawer shows it too', () => {
        InventoryManager.addItem('ii_sword', 2);
        const view = render(h(DeckDndProvider, null, h(BankDrawer, { drawer: { isOpen: true, panes: ['bank'], filters: {}, closePane: () => {} } })));
        fireEvent.click(view.container.querySelector('button[data-bank-item="ii_sword"]'));
        expect(view.container.querySelector('[data-item-drawer] [data-item-info-worth]').textContent).toBe('40');
    });
});

describe('the drawer', () => {
    const OPEN = { isOpen: true, panes: ['bank'], filters: {}, closePane: () => {} };

    it('its foot rises above an open hero panel, and settles when it closes', () => {
        InventoryManager.addItem('ii_pie', 3);
        const view = render(h(DeckDndProvider, null, h(BankDrawer, { drawer: OPEN })));
        fireEvent.click(view.container.querySelector('button[data-bank-item="ii_pie"]'));
        const aside = view.container.querySelector('[data-item-drawer]');
        aside.getBoundingClientRect = () => ({ top: 0, left: 0, right: 300, bottom: 900, width: 300, height: 900, x: 0, y: 0 });
        const foot = () => aside.querySelector('footer');
        expect(foot().style.marginBottom).toBe('');
        act(() => setHeroDrawerCover(500));
        expect(foot().style.marginBottom).toBe(`${900 - DOCK_STRIP_PX - 500}px`);
        act(() => setHeroDrawerCover(null));
        expect(foot().style.marginBottom).toBe('');
    });

    it('a panel that stops short of the foot moves nothing', () => {
        InventoryManager.addItem('ii_pie', 3);
        const view = render(h(DeckDndProvider, null, h(BankDrawer, { drawer: OPEN })));
        const aside = view.container.querySelector('[data-item-drawer]');
        aside.getBoundingClientRect = () => ({ top: 0, left: 0, right: 300, bottom: 900, width: 300, height: 900, x: 0, y: 0 });
        act(() => setHeroDrawerCover(900));
        expect(aside.querySelector('footer').style.marginBottom).toBe('');
    });
});
