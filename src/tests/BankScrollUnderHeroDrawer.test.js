// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { DeckDndProvider } from '../ui/dnd/DndKit.jsx';
import { BankDrawer } from '../ui/components/drawer/BankDrawer.jsx';
import { resetBankInspection } from '../ui/components/drawer/bankInspection.js';
import { setHeroDrawerCover, restingTopOf } from '../ui/components/dock/heroDrawerCover.js';

vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

// ⭐ A full Bank scrolls to its last item with the Hero drawer open over its foot: the list pads
// its foot by what the drawer covers, and by nothing once the drawer closes.

const h = React.createElement;
const OPEN = { isOpen: true, panes: ['bank'], filters: {}, closePane: () => {} };
registerItems({ sc_ore: { id: 'sc_ore', name: 'Scroll Ore', type: 'material', stackable: true } });

beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    GameState.state.inventory.items = {};
    resetBankInspection();
    InventoryManager.addItem('sc_ore', 1);
});
afterEach(() => {
    act(() => setHeroDrawerCover(null));
    cleanup();
    vi.restoreAllMocks();
});

const list = (view) => view.container.querySelector('[data-bank-list]');

describe('the Bank under the Hero drawer', () => {
    it('pads its list\'s foot by what the open drawer covers, plus its own padding', () => {
        const proto = window.HTMLElement.prototype;
        const real = proto.getBoundingClientRect;
        vi.spyOn(proto, 'getBoundingClientRect').mockImplementation(function rect() {
            if (this.hasAttribute?.('data-bank-list')) return { top: 140, bottom: 830, left: 0, right: 1000, width: 1000, height: 690 };
            return real.call(this);
        });
        const view = render(h(DeckDndProvider, null, h(BankDrawer, { drawer: OPEN })));
        expect(list(view).style.paddingBottom).toBe('');
        act(() => setHeroDrawerCover(442));
        expect(list(view).style.paddingBottom).toBe(`${830 - 442 + 12}px`);
        act(() => setHeroDrawerCover(900));
        expect(list(view).style.paddingBottom).toBe('');
        act(() => setHeroDrawerCover(500));
        act(() => setHeroDrawerCover(null));
        expect(list(view).style.paddingBottom).toBe('');
    });

    it('reads the drawer\'s top at rest, whatever its slide', () => {
        const parent = { getBoundingClientRect: () => ({ bottom: 900 }) };
        expect(restingTopOf({ offsetParent: parent, offsetHeight: 458 })).toBe(442);
        expect(restingTopOf({ offsetParent: null, offsetHeight: 458 })).toBeNull();
        expect(restingTopOf(null)).toBeNull();
    });
});
