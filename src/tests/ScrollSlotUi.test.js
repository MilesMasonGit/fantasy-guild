// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { makeStatement, KEYWORD } from '../systems/effects/statements.js';
import { DeckDndProvider } from '../ui/dnd/DndKit.jsx';
import { DockEquipmentGrid } from '../ui/components/dock/DockEquipmentGrid.jsx';
import { SLOT_ICONS } from '../ui/components/base/slotIcons.js';
import { itemInfoFacts } from '../ui/components/drawer/ItemInfo.jsx';
import { itemTypeLabel } from '../ui/components/drawer/ItemTip.jsx';
import { tagExplanation } from '../ui/components/drawer/itemTags.js';
import { slotDoseTip } from '../ui/components/dock/slotDoseTip.js';
import { TipLayer } from '../ui/components/base/Tooltip.jsx';
import { ItemHoverTip } from '../ui/components/drawer/ItemHoverTip.jsx';
import { SCROLL_CYCLES, SCROLL_FIGHTS } from '../config/loopConstants.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));

/**
 * The Scroll slot as the player sees it: the loadout grid in the hero drawer marks a scroll with
 * its own kind mark and the Bank's count, beside the drink; hovering a scroll or drink under way says
 * how many cycles (or fights) it has left; its item lines say where it is carried.
 */

const h = React.createElement;
const onWork = (effectId) => ({
    ...makeStatement(KEYWORD.APPLIES), when: { event: 'WORK_START', scope: 'self' }, target: { role: 'actor' },
    payload: { effectId, scale: 1, durationMs: 0, forCycle: true, chance: 100 }
});
registerEffects({
    ui_sc_wise: { id: 'ui_sc_wise', name: 'Wise', statements: [{ ...makeStatement(KEYWORD.PROVIDES), payload: { type: 'XP_BONUS', bucket: 'percentage', value: 10 }, to: null }] },
    ui_sc_scroll: { id: 'ui_sc_scroll', name: 'Scroll of Forestry', statements: [onWork('ui_sc_wise')] }
});
registerItems({
    ui_sc_scroll: { id: 'ui_sc_scroll', name: 'Scroll of Forestry', type: 'scroll', equipSlot: 'scroll', stackable: true, tags: ['Scroll'], effects: [{ effectId: 'ui_sc_scroll' }] },
    ui_sc_ale: { id: 'ui_sc_ale', name: 'Test Ale', type: 'drink', equipSlot: 'drink', stackable: true, tags: ['Drink'] }
});

let hero;
beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    GameState.state.inventory.maxSlots = 50;
    hero = generateHero({ name: 'Aela' });
    hero.equipment = Array(9).fill(null);
    GameState.state.heroes = [hero];
});
afterEach(() => cleanup());

describe('the loadout grid shows the scroll beside the drink', () => {
    it('with its own kind mark and the Bank\'s count', () => {
        hero.equipment[0] = 'ui_sc_ale';
        hero.equipment[1] = 'ui_sc_scroll';
        InventoryManager.addItem('ui_sc_ale', 4);
        InventoryManager.addItem('ui_sc_scroll', 7);
        const { container } = render(h(DeckDndProvider, null, h(DockEquipmentGrid, { heroId: hero.id })));
        expect(SLOT_ICONS.scroll).toBeTruthy();
        const marks = [...container.querySelectorAll('[data-slot-kind]')].map(n => n.getAttribute('data-slot-kind'));
        expect(marks).toEqual(['drink', 'scroll']);
        const slot = container.querySelector('[data-equip-slot="1"]');
        expect(slot.textContent).toContain('7');
    });

    it('⭐ hovering a scroll under way shows the item\'s full tooltip, with how many cycles it has left under it', () => {
        hero.equipment[1] = 'ui_sc_scroll';
        hero.drinkCycles = { ui_sc_scroll: 18 };
        InventoryManager.addItem('ui_sc_scroll', 2);
        const { container } = render(h(React.Fragment, null, h(TipLayer, { itemTip: ItemHoverTip }),
            h(DeckDndProvider, null, h(DockEquipmentGrid, { heroId: hero.id }))));
        const slot = container.querySelector('[data-equip-slot="1"]');
        expect(slot.getAttribute('data-item-tip')).toBe('ui_sc_scroll');
        expect(slot.getAttribute('data-item-note')).toBe('Scroll of Forestry: 18 cycles left');
        fireEvent.pointerOver(slot.querySelector('img') || slot);
        const tip = document.querySelector('[data-item-tip-layer="ui_sc_scroll"]');
        expect(tip.querySelector('[data-item-info-name]').textContent).toBe('Scroll of Forestry');
        expect(tip.querySelector('[data-item-tip-note]').textContent).toBe('Scroll of Forestry: 18 cycles left');
        // No dose under way: the item's tooltip alone.
        hero.drinkCycles = { ui_sc_scroll: 0 };
        cleanup();
        const again = render(h(DeckDndProvider, null, h(DockEquipmentGrid, { heroId: hero.id }))).container;
        expect(again.querySelector('[data-equip-slot="1"]').getAttribute('data-item-tip')).toBe('ui_sc_scroll');
        expect(again.querySelector('[data-equip-slot="1"]').hasAttribute('data-item-note')).toBe(false);
        expect(again.querySelector('[data-equip-slot="1"]').hasAttribute('data-tip')).toBe(false);
    });
});

describe('the words', () => {
    it('a dose under way: cycles or fights left, one in words; none before the first is read', () => {
        expect(slotDoseTip('Scroll of Forestry', { count: 18, unit: 'cycle' })).toBe('Scroll of Forestry: 18 cycles left');
        expect(slotDoseTip('Scroll of Valor', { count: 1, unit: 'fight' })).toBe('Scroll of Valor: one fight left');
        expect(slotDoseTip('Scroll of Valor', null)).toBe('Scroll of Valor');
    });

    it('the item lines: Scroll, and carried one at a time in the Scroll slot', () => {
        const scroll = { id: 'ui_sc_scroll', name: 'Scroll of Forestry', type: 'scroll', equipSlot: 'scroll', tags: ['Scroll'] };
        expect(itemTypeLabel(scroll)).toBe('Scroll');
        const facts = itemInfoFacts(scroll);
        expect(facts.used.map(l => l.text)).toContain('Carried one at a time in the Scroll slot');
        expect(tagExplanation('Scroll')).toBe(`A hero carries one scroll at a time; read as a task or a fight starts, one lasts ${SCROLL_CYCLES} cycles or ${SCROLL_FIGHTS} fights.`);
    });
});
