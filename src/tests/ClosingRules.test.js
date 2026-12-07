// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import fs from 'node:fs';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { equipItem } from '../systems/equipment/EquipmentManager.js';
import * as HeroManager from '../systems/hero/HeroManager.js';
import { rehydrateHero } from '../systems/hero/logic/HeroRehydration.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { SLOT_ORDER } from '../config/registries/equipmentConstants.js';
import { DeckDndProvider } from '../ui/dnd/DndKit.jsx';
import { useUIModals } from '../ui/hooks/useUIModals.js';
import { useViewClosing } from '../ui/hooks/useViewClosing.js';
import { useClosing, CLOSES } from '../ui/utils/closing.js';
import { escapeLayerCount } from '../ui/utils/escapeLayers.js';
import { BankDrawer } from '../ui/components/drawer/BankDrawer.jsx';
import { ItemDrawer } from '../ui/components/drawer/ItemDrawer.jsx';
import {
    resetBankInspection, lastPickedBankItem, isLoneItemOpen, inspectItem
} from '../ui/components/drawer/bankInspection.js';
import { DockEquipmentGrid, slotDragMiss } from '../ui/components/dock/DockEquipmentGrid.jsx';
import { TokenInspectPopup } from '../ui/components/board/TokenInspectPopup.jsx';
import { HallCloseX } from '../ui/components/board/HallCloseX.jsx';
import { Guidebook } from '../ui/components/limes/Guidebook.jsx';
import { openGuidebook, getGuidebook, resetGuidebook } from '../ui/components/limes/guidebookStore.js';
import { GIModal } from '../ui/components/base/GIModal.jsx';
import { BankSortButton } from '../ui/components/drawer/BankTab.jsx';
import { placeAt, clearMat } from './fixtures/mat.js';
import { SRC, codeOf } from './fixtures/sourceScan.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ **How every screen and floating thing closes, and what right-click does** (owner, the side
 * screens):
 * - every screen has its X and closes on Escape, the topmost thing first;
 * - small floating things (a Token card, the hero panel, a menu, the item's drawer on its own)
 *   also close on a press outside; big screens (Bank, Shop, Atlas, Guild Hall, Encyclopedia,
 *   Guidebook) and windows never do;
 * - right-click always opens the info of what is under it: a Bank tile, a hero's slot (the Bank
 *   open or not) and a card's loot row open the item's drawer; a slot's right-click no longer
 *   takes the item off: dragging it off the panel or the drawer's Unequip does.
 */

const h = React.createElement;
const escape = () => act(() => { fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' }); });
const pressOn = (el) => act(() => { fireEvent.pointerDown(el); });
const clickOn = (el) => act(() => { fireEvent.click(el); });

registerItems({
    cr_sword: { id: 'cr_sword', name: 'Closing Sword', type: 'weapon', equipSlot: 'hand', stackable: true, damage: 4 },
    cr_ore: { id: 'cr_ore', name: 'Closing Ore', type: 'material', stackable: true, coinWorth: 2 }
});

let rafSpy;
beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    GameState.state.inventory.items = {};
    GameState.state.heroes = [];
    resetBankInspection();
    resetGuidebook();
    rafSpy = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => { cb(0); return 0; });
});
afterEach(async () => {
    await new Promise(r => setTimeout(r, 30));
    cleanup();
    rafSpy.mockRestore();
    resetGuidebook();
    document.body.classList.remove('gi-dnd-active');
    expect(escapeLayerCount()).toBe(0);
});

describe('the one closing rule', () => {
    function Thing({ kind, onClose, open = true }) {
        const ref = React.useRef(null);
        useClosing(open, onClose, { kind, boxes: [ref] });
        return h('div', null, h('div', { ref, 'data-inside': kind }, 'inside'), h('div', { 'data-outside': kind }, 'outside'));
    }

    it('a small thing closes on a press outside it, never on one inside', () => {
        const onClose = vi.fn();
        const { container } = render(h(Thing, { kind: CLOSES.SMALL, onClose }));
        pressOn(container.querySelector('[data-inside]'));
        expect(onClose).not.toHaveBeenCalled();
        pressOn(container.querySelector('[data-outside]'));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('a big screen never closes on a press outside it; Escape closes it', () => {
        const onClose = vi.fn();
        const { container } = render(h(Thing, { kind: CLOSES.BIG, onClose }));
        pressOn(container.querySelector('[data-outside]'));
        pressOn(document.body);
        expect(onClose).not.toHaveBeenCalled();
        escape();
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('Escape closes the topmost thing first: a menu over a big screen', () => {
        const big = vi.fn();
        const small = vi.fn();
        render(h(React.Fragment, null, h(Thing, { kind: CLOSES.BIG, onClose: big }), h(Thing, { kind: CLOSES.SMALL, onClose: small })));
        escape();
        expect(small).toHaveBeenCalledTimes(1);
        expect(big).not.toHaveBeenCalled();
    });
});

describe('big screens: Escape closes each, a press outside none', () => {
    function Views({ uiOut, closeHall }) {
        const ui = useUIModals();
        uiOut.current = ui;
        useViewClosing({ isNavActive: ui.nav.isActive, navToggle: ui.nav.toggle, closeHall });
        return null;
    }
    for (const view of ['guild', 'bank', 'shop', 'atlas', 'encyclopedia']) {
        it(`the ${view}`, () => {
            const uiOut = { current: null };
            const closeHall = vi.fn(() => uiOut.current.fullscreen.close());
            render(h(Views, { uiOut, closeHall }));
            act(() => { uiOut.current.nav.toggle(view); });
            expect(uiOut.current.nav.isActive(view)).toBe(true);
            pressOn(document.body);
            clickOn(document.body);
            expect(uiOut.current.nav.isActive(view)).toBe(true);
            escape();
            expect(uiOut.current.nav.isActive(view)).toBe(false);
            expect(closeHall).toHaveBeenCalledTimes(view === 'guild' ? 1 : 0);
        });
    }

    it('the Guidebook: its X and Escape, never a press outside', () => {
        act(() => { openGuidebook('hall'); });
        render(h(Guidebook));
        pressOn(document.body);
        pressOn(document.querySelector('[data-guidebook]'));
        expect(getGuidebook().open).toBe(true);
        escape();
        expect(getGuidebook().open).toBe(false);
    });

    it('a window (Settings, Edit Hero): its X and Escape, never a press outside', () => {
        const onClose = vi.fn();
        render(h(GIModal, { isOpen: true, onClose, title: 'Window' }, h('p', null, 'body')));
        pressOn(document.body);
        expect(onClose).not.toHaveBeenCalled();
        escape();
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('the Guild Hall has its X at top right, beside the open star drawer, clear of a nav on the right', () => {
        const onClose = vi.fn();
        const { container, rerender } = render(h(HallCloseX, { onClose }));
        const box = () => container.querySelector('[data-hall-close-box]');
        expect(box().style.right).toBe('12px');
        expect(box().style.top).toBe('12px');
        clickOn(container.querySelector('[data-hall-close]'));
        expect(onClose).toHaveBeenCalledTimes(1);
        rerender(h(HallCloseX, { onClose, drawerOpen: true }));
        expect(box().style.right).toMatch(/clamp/);
        rerender(h(HallCloseX, { onClose, menuRight: true, drawerOpen: true }));
        expect(box().style.right).toMatch(/--nav-inset-r/);
        // ReactRoot mounts it while the Hall is open, closing the Hall as Escape does.
        const root = codeOf(fs.readFileSync(`${SRC}/ui/ReactRoot.jsx`, 'utf8'));
        expect(root).toMatch(/isGuildView && <HallCloseX[^>]*onClose=\{handleCloseGuildHall\}/);
    });

    it('the Encyclopedia no longer closes on its backdrop (its own test presses it)', () => {
        const code = codeOf(fs.readFileSync(`${SRC}/ui/components/encyclopedia/EncyclopediaScreen.jsx`, 'utf8'));
        expect(code).not.toMatch(/data-codex-backdrop[^>]*onPointerDown/);
    });
});

describe('small floating things close on a press outside', () => {
    it('a menu (the Bank\'s Sort): a press outside closes it, inside keeps it, Escape closes it', () => {
        const { container } = render(h('div', null, h(BankSortButton, { onSortTab: () => {}, onSortAll: () => {} }), h('p', { 'data-away': '' })));
        const button = container.querySelector('[data-bank-sort]');
        clickOn(button);
        const menu = () => container.querySelector('[data-bank-sort-tab]');
        expect(menu()).not.toBeNull();
        pressOn(menu());
        expect(menu()).not.toBeNull();
        pressOn(container.querySelector('[data-away]'));
        expect(menu()).toBeNull();
        clickOn(button);
        escape();
        expect(menu()).toBeNull();
    });

    describe('the Token card', () => {
        const RECT = { top: 100, left: 100, right: 132, bottom: 132, width: 32, height: 32 };
        function Harness({ api, tokens }) {
            const ui = useUIModals();
            api.ui = ui;
            const sel = ui.inspect.selection;
            return h(React.Fragment, null,
                ...tokens.map(t => h('div', {
                    key: t.id, 'data-token-id': t.id,
                    onContextMenu: (e) => { e.preventDefault(); ui.inspect.set('token', t.typeId, { rect: RECT, instanceId: t.id }); }
                })),
                h('div', { 'data-test-mat': '' }, 'mat'),
                h(ItemDrawer, { open: false }),
                sel?.type === 'token' ? h(TokenInspectPopup, { typeId: sel.id, instanceId: sel.source.instanceId, anchorRect: sel.source.rect, onClose: () => ui.inspect.clear() }) : null);
        }
        let api;
        let a;
        let b;
        beforeEach(() => {
            clearMat();
            a = placeAt('fixture_producer', 400, 300);
            b = placeAt('fixture_station', 800, 300);
            api = {};
            render(h(DndContext, null, h(Harness, { api, tokens: [a, b] })));
            act(() => { fireEvent.contextMenu(document.querySelector(`[data-token-id="${a.id}"]`)); });
            expect(document.querySelector('[data-token-card-popup]')).not.toBeNull();
        });
        afterEach(() => clearMat());

        it('a click on bare mat closes it; a click on another Token or inside it does not; Escape does', () => {
            clickOn(document.querySelector('[data-token-card-popup]'));
            clickOn(document.querySelector(`[data-token-id="${b.id}"]`));
            expect(document.querySelector('[data-token-card-popup]')).not.toBeNull();
            clickOn(document.querySelector('[data-test-mat]'));
            expect(document.querySelector('[data-token-card-popup]')).toBeNull();
            act(() => { fireEvent.contextMenu(document.querySelector(`[data-token-id="${a.id}"]`)); });
            escape();
            expect(document.querySelector('[data-token-card-popup]')).toBeNull();
        });

        it('a right-click on a loot row opens that item\'s drawer on its own; the card stays; Escape closes the drawer first', () => {
            const row = document.querySelector('[data-card-loot-row="fixture_oak_wood"]');
            expect(row).not.toBeNull();
            act(() => { fireEvent.contextMenu(row); });
            expect(isLoneItemOpen()).toBe(true);
            expect(document.querySelector('[data-item-drawer]').getAttribute('data-item-drawer')).toBe('fixture_oak_wood');
            expect(document.querySelector('[data-token-card-popup]')).not.toBeNull();
            // Working in the drawer keeps the card.
            clickOn(document.querySelector('[data-item-drawer]'));
            expect(document.querySelector('[data-token-card-popup]')).not.toBeNull();
            escape();
            expect(isLoneItemOpen()).toBe(false);
            expect(document.querySelector('[data-token-card-popup]')).not.toBeNull();
            escape();
            expect(document.querySelector('[data-token-card-popup]')).toBeNull();
        });
    });
});

describe('right-click on an item opens its drawer; the slot no longer unequips on right-click', () => {
    const OPEN = { isOpen: true, panes: ['bank'], filters: {}, closePane: () => {} };
    const CLOSED = { isOpen: false, panes: [], filters: {}, closePane: () => {} };
    const dress = () => {
        const hero = generateHero({ name: 'Ana' });
        hero.id = 'cr_hero';
        hero.equipment = Array(9).fill(null);
        GameState.state.heroes.push(hero);
        rehydrateHero(hero);
        InventoryManager.addItem('cr_sword', 1);
        expect(equipItem(hero.id, 'cr_sword').success).toBe(true);
        return hero.id;
    };
    const slotOfSword = () => SLOT_ORDER.find(s => HeroManager.getHero('cr_hero').equipment[s] === 'cr_sword');
    const worn = () => HeroManager.getHero('cr_hero').equipment.includes('cr_sword');
    const mount = (drawer) => render(h(DeckDndProvider, null,
        h(BankDrawer, { drawer }),
        h('div', { 'data-hero-panel': 'true' }, h(DockEquipmentGrid, { heroId: 'cr_hero' })),
        h('div', { 'data-test-mat': '' }, 'mat')));
    const q = (sel) => document.querySelector(sel);

    it('a Bank tile: right-click shows it in the Item drawer', () => {
        InventoryManager.addItem('cr_ore', 3);
        InventoryManager.addItem('cr_sword', 1);
        mount(OPEN);
        act(() => { fireEvent.contextMenu(q('button[data-bank-item="cr_sword"]')); });
        expect(q('[data-item-drawer]').getAttribute('data-item-drawer')).toBe('cr_sword');
        act(() => { fireEvent.contextMenu(q('button[data-bank-item="cr_ore"]')); });
        expect(q('[data-item-drawer]').getAttribute('data-item-drawer')).toBe('cr_ore');
    });

    it('a hero slot with the Bank open: right-click shows it in the Bank\'s drawer, with Unequip; nothing comes off', () => {
        dress();
        mount(OPEN);
        act(() => { fireEvent.contextMenu(q(`[data-equip-slot="${slotOfSword()}"]`)); });
        expect(worn()).toBe(true);
        expect(isLoneItemOpen()).toBe(false);
        expect(lastPickedBankItem()).toMatchObject({ id: 'cr_sword', heroId: 'cr_hero' });
        expect(q('[data-item-drawer]').getAttribute('data-item-drawer')).toBe('cr_sword');
        expect(q('[data-item-drawer-unequip]')).not.toBeNull();
    });

    it('a hero slot, then a Bank tile: each right-click shows its own item', async () => {
        dress();
        InventoryManager.addItem('cr_ore', 3);
        mount(OPEN);
        act(() => { fireEvent.contextMenu(q(`[data-equip-slot="${slotOfSword()}"]`)); });
        expect(q('[data-item-drawer]').getAttribute('data-item-drawer')).toBe('cr_sword');
        act(() => { fireEvent.contextMenu(q('button[data-bank-item="cr_ore"]')); });
        await act(async () => { await new Promise(r => setTimeout(r, 0)); });
        expect(q('[data-item-drawer]').getAttribute('data-item-drawer')).toBe('cr_ore');
        expect(q('[data-item-drawer-unequip]')).toBeNull();
    });

    it('a hero slot with the Bank closed: right-click opens the item\'s drawer on its own with its X and Unequip; Unequip takes it off', async () => {
        dress();
        mount(CLOSED);
        const slot = slotOfSword();
        act(() => { fireEvent.contextMenu(q(`[data-equip-slot="${slot}"]`)); });
        expect(worn()).toBe(true);
        expect(isLoneItemOpen()).toBe(true);
        const drawer = q('[data-item-drawer]');
        expect(drawer.getAttribute('data-item-drawer')).toBe('cr_sword');
        expect(drawer.hasAttribute('data-item-drawer-alone')).toBe(true);
        expect(q('[data-item-drawer-close]')).not.toBeNull();
        const unequip = q(`[data-item-drawer-unequip="${slot}"]`);
        expect(unequip.textContent).toBe('Unequip');
        expect(unequip.getAttribute('data-tip')).toBe('Take Closing Sword off Ana and put it in the Bank');
        clickOn(unequip);
        expect(worn()).toBe(false);
        expect(InventoryManager.getItemCount('cr_sword')).toBe(1);
        await act(async () => { await new Promise(r => setTimeout(r, 0)); });
        expect(q('[data-item-drawer-unequip]')).toBeNull();
    });

    it('the drawer on its own closes on its X, Escape, or a press outside it; the hero panel keeps it', () => {
        dress();
        mount(CLOSED);
        const open = () => act(() => { fireEvent.contextMenu(q(`[data-equip-slot="${slotOfSword()}"]`)); });
        open();
        pressOn(q('[data-hero-panel]'));
        pressOn(q('[data-item-drawer]'));
        expect(isLoneItemOpen()).toBe(true);
        pressOn(q('[data-test-mat]'));
        expect(isLoneItemOpen()).toBe(false);
        open();
        escape();
        expect(isLoneItemOpen()).toBe(false);
        open();
        clickOn(q('[data-item-drawer-close]'));
        expect(isLoneItemOpen()).toBe(false);
    });

    it('the Bank opening takes the drawer over, still showing the item', async () => {
        dress();
        const view = mount(CLOSED);
        act(() => { inspectItem('cr_sword', { heroId: 'cr_hero', slot: slotOfSword() }); });
        expect(isLoneItemOpen()).toBe(true);
        view.rerender(h(DeckDndProvider, null,
            h(BankDrawer, { drawer: OPEN }),
            h('div', { 'data-hero-panel': 'true' }, h(DockEquipmentGrid, { heroId: 'cr_hero' }))));
        expect(isLoneItemOpen()).toBe(false);
        expect(q('[data-item-drawer]').getAttribute('data-item-drawer')).toBe('cr_sword');
        expect(q('[data-item-drawer-close]')).toBeNull();
    });

    it('dragged off the hero panel and let go where nothing takes it, the item comes off; let go over the panel, it stays', () => {
        dress();
        const { container } = mount(CLOSED);
        const slot = slotOfSword();
        const payload = { itemId: 'cr_sword', fromHeroId: 'cr_hero', fromSlot: slot };
        const panel = container.querySelector('[data-hero-panel]');
        const mat = container.querySelector('[data-test-mat]');
        const under = { el: panel };
        const had = document.elementFromPoint;
        document.elementFromPoint = () => under.el;
        try {
            expect(slotDragMiss(payload, { pointer: { x: 10, y: 10 } })).toBeNull();
            expect(worn()).toBe(true);
            under.el = mat;
            expect(slotDragMiss(payload, { pointer: { x: 500, y: 40 } })).toEqual({ x: 500, y: 40 });
            expect(worn()).toBe(false);
            expect(InventoryManager.getItemCount('cr_sword')).toBe(1);
        } finally {
            document.elementFromPoint = had;
        }
    });

    it('the slot\'s drag hands its miss handler to the drag', () => {
        const code = codeOf(fs.readFileSync(`${SRC}/ui/components/dock/DockEquipmentGrid.jsx`, 'utf8'));
        expect(code).toMatch(/payload: \{ itemId, fromHeroId: heroId, fromSlot: slot, onMiss: slotDragMiss \}/);
        const dnd = codeOf(fs.readFileSync(`${SRC}/ui/dnd/DndKit.jsx`, 'utf8'));
        expect(dnd).toMatch(/payload\.onMiss\(payload, \{ pointer: pointerRef\.current \}\)/);
    });
});
