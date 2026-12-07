// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import fs from 'fs';
import path from 'path';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { registerItems, ITEMS, ITEM_TYPES } from '../config/registries/itemRegistry.js';
import { EQUIPMENT_CATEGORIES } from '../config/registries/equipmentConstants.js';
import { DeckDndProvider } from '../ui/dnd/DndKit.jsx';
import { BankTab } from '../ui/components/drawer/BankTab.jsx';
import { DockEquipmentGrid } from '../ui/components/dock/DockEquipmentGrid.jsx';
import { itemTintName, itemTintStyle } from '../ui/components/base/itemTint.js';
import { SLOT_ICONS, SLOT_ICON_UNKNOWN, slotIconOf } from '../ui/components/base/slotIcons.js';
import { EventBus } from '../systems/core/EventBus.js';
import { UI_EVENTS } from '../systems/core/engineEvents.js';

vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ **Item tiles say what they are.** The Bank has no inspect column: a tile's hover tooltip
 * is the item-info layout (`ItemInfo`), its search box sits in the Bank's header, and every tile
 * sits on its type's surface. A hero's filled loadout slot shows a mark of its kind.
 */

const h = React.createElement;
const SRC = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const FIXTURES = {
    fixture_tile_pick: {
        id: 'fixture_tile_pick', name: 'Tile Pickaxe', type: 'tool', equipSlot: 'hand', stackable: true,
        tags: ['metal'], description: 'A sturdy pick.', tool: { kind: 'pickaxe', tier: 2 }
    },
    fixture_tile_bread: {
        id: 'fixture_tile_bread', name: 'Tile Bread', type: 'food', equipSlot: 'food', stackable: true,
        restoreAmount: 7
    },
    fixture_tile_ore: { id: 'fixture_tile_ore', name: 'Tile Ore', type: 'material', equipSlot: '', stackable: true }
};
registerItems(FIXTURES);

beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    GameState.state.inventory.items = {};
});
afterEach(cleanup);

const mountBank = () => render(h(DeckDndProvider, null, h(BankTab)));
const tile = (view, id) => view.container.querySelector(`button[data-bank-item="${id}"]`);
const hover = (el) => act(() => { fireEvent.pointerEnter(el, { clientX: 10, clientY: 10, pointerType: 'mouse', buttons: 0 }); });
const tipText = () => document.querySelector('[data-tooltip]')?.textContent || '';

describe('the Bank tile tooltip is the item-info layout', () => {
    it('a tool: name, count, its tool lines; no Click for details, no description (that is in the drawer)', () => {
        InventoryManager.addItem('fixture_tile_pick', 1234);
        const view = mountBank();
        hover(tile(view, 'fixture_tile_pick'));
        const text = tipText();
        for (const part of ['Tile Pickaxe', '×1,234']) expect(text).toContain(part);
        expect(document.querySelector('[data-tooltip] [data-item-info-name]').textContent).toBe('Tile Pickaxe');
        expect(text).not.toMatch(/Click for details|Equippable/);
        expect(text).not.toContain('A sturdy pick.');
    });

    it('food: its type, its slot and what it restores', () => {
        InventoryManager.addItem('fixture_tile_bread', 3);
        const view = mountBank();
        hover(tile(view, 'fixture_tile_bread'));
        expect(document.querySelector('[data-tooltip] [data-item-info-type]').textContent).toBe('Food');
        expect(tipText()).toContain('Carried in the Food slot, eaten when HP runs low');
        expect(tipText()).toContain('Restores 7 HP');
    });

    it('a material says what it is, and no tile tells the player how to drag', () => {
        InventoryManager.addItem('fixture_tile_ore', 5);
        const view = mountBank();
        hover(tile(view, 'fixture_tile_ore'));
        expect(tipText()).toContain('Tile Ore');
        expect(document.querySelector('[data-tooltip] [data-item-info-type]').textContent).toBe('Material');
        expect(tipText()).not.toMatch(/Drag to sort/);
        expect(read('ui/components/drawer/BankTab.jsx')).not.toMatch(/Drag to sort/);
    });

    it('is drawn only while hovered', () => {
        InventoryManager.addItem('fixture_tile_ore', 5);
        const view = mountBank();
        expect(document.querySelector('[data-item-info]')).toBeNull();
        hover(tile(view, 'fixture_tile_ore'));
        expect(document.querySelector('[data-item-info]')).not.toBeNull();
        act(() => { fireEvent.pointerLeave(tile(view, 'fixture_tile_ore')); });
        expect(document.querySelector('[data-item-info]')).toBeNull();
    });
});

describe('the Bank has no inspect column; its search is in its header', () => {
    it('the drawer no longer mounts the inspection panel', () => {
        expect(read('ui/components/drawer/BankDrawer.jsx')).not.toMatch(/InspectionPanel/);
    });

    it('the search box sits in the title strip, just left of the X, and searches', () => {
        InventoryManager.addItem('fixture_tile_pick', 1);
        InventoryManager.addItem('fixture_tile_ore', 1);
        const view = render(h(DeckDndProvider, null, h(BankTab, { title: 'Bank', onClose: () => {} })));
        const search = view.container.querySelector('input[data-bank-search]');
        expect(search).not.toBeNull();
        const strip = search.closest('[data-panel-header]');
        expect(strip).not.toBeNull();
        expect(strip.lastElementChild.hasAttribute('data-close-x')).toBe(true);
        expect(strip.lastElementChild.previousElementSibling.contains(search)).toBe(true);
        const select = [...view.container.querySelectorAll('button')].find(b => b.textContent.trim() === 'Select');
        expect(strip.contains(select)).toBe(false);

        fireEvent.change(search, { target: { value: 'pick' } });
        expect(tile(view, 'fixture_tile_pick')).not.toBeNull();
        expect(tile(view, 'fixture_tile_ore')).toBeNull();
    });

    it('a plain click on a tile picks it for the Item drawer, not the Encyclopedia (the drawer\'s book opens that)', () => {
        InventoryManager.addItem('fixture_tile_ore', 3);
        InventoryManager.addItem('fixture_tile_pick', 1);
        const view = mountBank();
        const heard = [];
        const off = EventBus.subscribe(UI_EVENTS.OPEN_ENCYCLOPEDIA, (d) => heard.push(d.key));
        fireEvent.click(tile(view, 'fixture_tile_ore'));
        off();
        expect(heard).toEqual([]);
        expect(tile(view, 'fixture_tile_ore').hasAttribute('data-bank-item-inspected')).toBe(true);
        hover(tile(view, 'fixture_tile_ore'));
        expect(tipText()).not.toMatch(/Encyclopedia/i);
    });
});

describe('tiles sit on their type\'s surface', () => {
    it('every type the game knows maps to a surface the theme defines', () => {
        const css = read('tailwind.css');
        for (const type of [...Object.values(ITEM_TYPES), 'something_new']) {
            const name = itemTintName({ type });
            expect(css).toMatch(new RegExp(`--color-item-tint-${name}\\s*:`));
        }
        expect(css).toMatch(/\.ui-item-tile:hover\s*\{[^}]*color-mix\(/);
        // In a plain :root block: Tailwind leaves out @theme variables no class names.
        for (const name of ['default', 'material', 'tool', 'food', 'drink', 'potion']) {
            expect(css).toMatch(new RegExp(`:root\\s*\\{[^}]*--color-item-tint-${name}\\s*:`));
        }
    });

    it('the authored types read apart: food, drink, tool, material', () => {
        const names = ['food', 'drink', 'tool', 'material'].map(type => itemTintName({ type }));
        expect(new Set(names).size).toBe(4);
        expect(itemTintStyle({ type: 'food' })).toEqual({ '--item-tint': 'var(--color-item-tint-food)' });
    });

    it('a Bank tile wears its surface', () => {
        InventoryManager.addItem('fixture_tile_bread', 1);
        const view = mountBank();
        const el = tile(view, 'fixture_tile_bread');
        expect(el.classList.contains('ui-item-tile')).toBe(true);
        expect(el.getAttribute('data-item-tint')).toBe('food');
        expect(el.style.getPropertyValue('--item-tint')).toBe('var(--color-item-tint-food)');
    });

    it('every item type in the content has a surface of its own or the plain one', () => {
        for (const item of Object.values(ITEMS)) expect(typeof itemTintName(item)).toBe('string');
    });
});

describe('a hero\'s loadout slot shows a mark of its kind', () => {
    it('every equip category has its own Lucide mark; an unknown one gets the stand-in', () => {
        for (const category of EQUIPMENT_CATEGORIES) {
            expect(SLOT_ICONS[category], category).toBeTruthy();
            expect(slotIconOf(category)).toBe(SLOT_ICONS[category]);
        }
        expect(new Set(Object.values(SLOT_ICONS)).size).toBe(Object.keys(SLOT_ICONS).length);
        expect(slotIconOf('belt')).toBe(SLOT_ICON_UNKNOWN);
    });

    it('a filled slot shows its kind; an empty one shows none', () => {
        GameState.state.heroes = [{
            id: 'h1', name: 'Aldric', spriteId: 'hn_recruit_por',
            hp: { current: 100, max: 100 }, status: 'idle',
            equipment: ['fixture_tile_pick', null, 'fixture_tile_bread', null, null, null, null, null, null]
        }];
        const view = render(h(DeckDndProvider, null, h(DockEquipmentGrid, { heroId: 'h1' })));
        const marks = [...view.container.querySelectorAll('[data-slot-kind]')].map(el => el.getAttribute('data-slot-kind'));
        expect(marks).toEqual(['hand', 'food']);
        // Lucide draws an svg with its own class; the old pixel glyphs are gone from the slots.
        expect(view.container.querySelector('svg[data-slot-kind="hand"].lucide')).not.toBeNull();
        expect(view.container.querySelector('[data-glyph^="slot_"]')).toBeNull();
    });
});
