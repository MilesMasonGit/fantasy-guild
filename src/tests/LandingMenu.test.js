// @vitest-environment jsdom
// The title's menu panel over the live mat: Continue (the last played save, hidden with none), Load
// (the three slots with Delete, and Back), New game, Settings and Quit. Every choice that starts a
// slot goes through the one hand-off the game gives it (`onSelect`, ReactRoot's handleSlotSelect).
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { SlotSelectionModal } from '../ui/modals/SlotSelectionModal.jsx';
import { SaveManager } from '../systems/core/SaveManager.js';
import * as NotificationSystem from '../systems/core/NotificationSystem.js';
import { continueSlot, firstEmptySlot } from '../ui/components/title/continueSlot.js';
import { landingPanelTop, LANDING_PANEL } from '../ui/components/title/LandingPanel.jsx';
import { GAME_VERSION } from '../state/StateSchema.js';

const h = React.createElement;
const HOUR = 60 * 60 * 1000;

const slotSave = (name, savedAt, version = GAME_VERSION) => JSON.stringify({
    version, savedAt, state: { heroes: [{ id: 'h0' }], meta: { guildName: name, totalPlaytime: HOUR } }
});
const put = (i, text) => localStorage.setItem(`tabletop_guild_slot_${i}`, text);
const lastPlayed = (i) => localStorage.setItem('tabletop_guild_last_slot', String(i));

const items = () => [...document.querySelectorAll('[data-landing-item]')].map(b => b.getAttribute('data-landing-item'));
const item = (id) => document.querySelector(`[data-landing-item="${id}"] button, button[data-landing-item="${id}"]`);
const press = (id) => act(async () => { fireEvent.click(item(id)); });
const row = (n) => document.querySelector(`[data-save-slot="${n}"]`);

const mount = (props = {}) => render(h(SlotSelectionModal, { isOpen: true, onSelect: () => {}, ...props }));

beforeEach(() => {
    localStorage.clear();
    NotificationSystem.dismissAll();
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('the menu', () => {
    it('with no save: Load, New game, Settings and Quit, in that order, and no Continue', () => {
        mount();
        expect(items()).toEqual(['load', 'new', 'settings', 'quit']);
        expect(document.querySelector('[data-landing-panel]')).not.toBeNull();
        expect(document.querySelector('[data-landing-view="menu"]')).not.toBeNull();
    });

    it('with a save: Continue first, the gold button; the others plain', () => {
        put(0, slotSave('Stonebridge', Date.now() - HOUR));
        lastPlayed(0);
        mount();
        expect(items()).toEqual(['continue', 'load', 'new', 'settings', 'quit']);
        const kit = (id) => document.querySelector(`[data-landing-item="${id}"]`).closest('[data-kit-button]').getAttribute('data-kit-button');
        expect(kit('continue')).toBe('main');
        for (const id of ['load', 'new', 'settings', 'quit']) expect(kit(id), id).toBe('plain');
        expect(item('continue').textContent).toBe('Continue');
    });

    it('the game\'s name heads the panel, in a box a logo picture drops into', () => {
        mount();
        const logo = document.querySelector('[data-landing-panel] [data-title-name]');
        expect(logo.textContent).toBe('Tabletop Guild');
        expect(logo.closest('[data-landing-logo]')).not.toBeNull();
    });
});

describe('the panel\'s place', () => {
    it('centred down the screen on a whole pixel, never nearer the top than its margin', () => {
        expect(landingPanelTop(768, 705)).toBe(31);
        expect(landingPanelTop(1080, 705)).toBe(187);
        expect(landingPanelTop(600, 705)).toBe(LANDING_PANEL.marginPx);
    });
});

describe('Continue', () => {
    it('opens the save marked last played, not merely the newest', async () => {
        put(0, slotSave('Newer', Date.now() - HOUR));
        put(1, slotSave('Played last', Date.now() - 5 * HOUR));
        lastPlayed(1);
        const onSelect = vi.fn(() => Promise.resolve(true));
        mount({ onSelect });
        await press('continue');
        expect(onSelect).toHaveBeenCalledTimes(1);
        expect(onSelect.mock.calls[0][0]).toBe(1);
        expect(onSelect.mock.calls[0][1]?.setup).toBeUndefined();
    });

    it('with no mark (or the marked save gone), opens the newest save that can be opened', () => {
        const info = (slotIndex, ago, more = {}) => ({ slotIndex, lastSavedAt: 1000 - ago, ...more });
        expect(continueSlot([info(0, 50), info(1, 10), null])).toBe(1);
        expect(continueSlot([info(0, 50, { isLastActive: true }), info(1, 10), null])).toBe(0);
        expect(continueSlot([info(0, 5, { outdated: true, isLastActive: true }), info(1, 10), null])).toBe(1);
        expect(continueSlot([{ slotIndex: 0, damaged: true, isLastActive: true }, null, null])).toBeNull();
        expect(continueSlot([null, null, null])).toBeNull();
    });

    it('is hidden when the only save cannot be opened', () => {
        put(0, slotSave('Old', Date.now() - HOUR, '0.0.1'));
        lastPlayed(0);
        mount();
        expect(items()).not.toContain('continue');
    });
});

describe('Load', () => {
    beforeEach(() => {
        put(0, slotSave('Stonebridge', Date.now() - HOUR));
        put(2, '{"version":"0.8.1", "savedAt": 12');
        lastPlayed(0);
    });

    it('opens the three slots in the panel, each save with Delete, and Back', async () => {
        mount();
        expect(row(1)).toBeNull();
        await press('load');
        expect(document.querySelector('[data-landing-view="load"]')).not.toBeNull();
        expect([1, 2, 3].map(n => row(n).getAttribute('data-slot-state'))).toEqual(['filled', 'empty', 'damaged']);
        expect(row(1).querySelector('[data-slot-delete]')).not.toBeNull();
        expect(row(3).querySelector('[data-slot-delete]')).not.toBeNull();
        expect(row(1).textContent).toContain('Last played');
        await press('back');
        expect(document.querySelector('[data-landing-view="menu"]')).not.toBeNull();
        expect(row(1)).toBeNull();
    });

    it('Escape goes Back to the menu, and on the menu closes nothing', async () => {
        mount();
        await press('load');
        act(() => { fireEvent.keyDown(window, { key: 'Escape' }); });
        expect(document.querySelector('[data-landing-view="menu"]')).not.toBeNull();
        act(() => { fireEvent.keyDown(window, { key: 'Escape' }); });
        expect(document.querySelector('[data-landing-view="menu"]')).not.toBeNull();
    });

    it('a slot\'s Load hands that slot over', async () => {
        const onSelect = vi.fn(() => Promise.resolve(true));
        mount({ onSelect });
        await press('load');
        await act(async () => {
            fireEvent.click([...row(1).querySelectorAll('button')].find(b => b.textContent.includes('Load')));
        });
        expect(onSelect.mock.calls.map(c => c[0])).toEqual([0]);
    });

    it('deleting the last played save takes Continue off the menu', async () => {
        mount();
        await press('load');
        fireEvent.click(row(1).querySelector('[data-slot-delete]'));
        fireEvent.click([...row(1).querySelectorAll('button')].find(b => b.textContent.includes('Confirm')));
        await press('back');
        expect(items()).not.toContain('continue');
    });
});

describe('New game', () => {
    it('opens today\'s new-game screen for the first empty slot; its Begin hands that slot over', async () => {
        put(0, slotSave('Stonebridge', Date.now() - HOUR));
        const onSelect = vi.fn(() => Promise.resolve(true));
        mount({ onSelect });
        await press('new');
        expect(document.querySelector('[data-new-game-screen="2"]')).not.toBeNull();
        await act(async () => { fireEvent.click(document.querySelector('button[data-new-game-begin]')); });
        expect(onSelect.mock.calls.map(c => c[0])).toEqual([1]);
        expect(onSelect.mock.calls[0][1].setup).toMatchObject({ guildName: 'The Guild' });
    });

    it('its Back returns to the menu', async () => {
        mount();
        await press('new');
        fireEvent.click(document.querySelector('button[data-new-game-back]'));
        expect(document.querySelector('[data-landing-view="menu"]')).not.toBeNull();
    });

    it('with all three slots full, opens Load and says to delete one', async () => {
        for (const i of [0, 1, 2]) put(i, slotSave(`G${i}`, Date.now() - HOUR));
        const onSelect = vi.fn();
        mount({ onSelect });
        await press('new');
        expect(onSelect).not.toHaveBeenCalled();
        expect(document.querySelector('[data-new-game-screen]')).toBeNull();
        expect(document.querySelector('[data-landing-view="load"]')).not.toBeNull();
        expect(document.querySelector('[data-slots-full]').textContent).toContain('Delete one');
    });

    it('firstEmptySlot finds the first slot holding nothing', () => {
        expect(firstEmptySlot([{}, null, null])).toBe(1);
        expect(firstEmptySlot([{}, { damaged: true }, {}])).toBeNull();
    });
});

describe('Settings and Quit', () => {
    it('Settings opens the game\'s Settings', async () => {
        const onOpenSettings = vi.fn();
        mount({ onOpenSettings });
        await press('settings');
        expect(onOpenSettings).toHaveBeenCalledTimes(1);
    });

    it('Quit quits as Settings\' Quit does once it has saved, with nothing to save', async () => {
        const close = vi.spyOn(SaveManager, 'closeGame').mockResolvedValue(undefined);
        const save = vi.spyOn(SaveManager, 'saveAndConfirm');
        mount();
        await press('quit');
        expect(close).toHaveBeenCalledTimes(1);
        expect(save).not.toHaveBeenCalled();
    });

    it('Settings\' Quit saves, then closes the same way', async () => {
        const order = [];
        vi.spyOn(SaveManager, 'saveAndConfirm').mockImplementation(async () => { order.push('save'); return true; });
        vi.spyOn(SaveManager, 'closeGame').mockImplementation(async () => { order.push('close'); });
        expect(await SaveManager.saveAndQuit()).toBe(true);
        expect(order).toEqual(['save', 'close']);
    });

    it('in a browser, quitting goes back to the title', async () => {
        const reload = vi.spyOn(SaveManager, 'reloadPage').mockImplementation(() => {});
        await SaveManager.closeGame();
        expect(reload).toHaveBeenCalledTimes(1);
    });
});

describe('Main menu', () => {
    it('Settings\' Main menu reloads the page, and the title opens on this menu with a live mat', () => {
        // The page reload starts the game's page afresh: the slot screen is open from the first frame.
        mount();
        expect(document.querySelector('[data-landing-view="menu"]')).not.toBeNull();
        expect(document.querySelectorAll('[data-landing-frame]')).toHaveLength(1);
    });
});
