// @vitest-environment jsdom
// Settings' Save, Main menu and Quit: each saves first and asks nothing. Save says Saved; Main
// menu goes back to the title; Quit closes the desktop app and, in a browser, goes back to the
// title. A save that fails keeps the player in the game and says so.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { GameState } from '../state/GameState.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import * as SaveFiles from '../systems/core/SaveFiles.js';
import { SettingsModal } from '../ui/modals/SettingsModal.jsx';
import { fakeSaveDisk } from './fixtures/fakeSaveDisk.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(),
    error: vi.fn(), getQueue: vi.fn(() => []), setQuiet: vi.fn()
}));

const h = React.createElement;
const button = (name) => document.querySelector(`[data-settings-${name}]`);
const click = async (name) => {
    await act(async () => { fireEvent.click(button(name)); });
    await act(async () => { await SaveFiles.flush(); });
};
const slotKey = () => SaveManager.getSlotKey(0);

let reload;
beforeEach(() => {
    vi.stubGlobal('__APP_VERSION__', '0.0.0-test');
    localStorage.clear();
    GameState.initNew();
    SaveManager.currentSlot = 0;
    SaveManager.isResetting = false;
    SaveManager.resumeSaving();
    reload = vi.spyOn(SaveManager, 'reloadPage').mockImplementation(() => {});
});

afterEach(async () => {
    cleanup();
    reload.mockRestore();
    await SaveFiles.flush();
    SaveFiles.useBackend(null);
    SaveManager.currentSlot = null;
    vi.unstubAllGlobals();
});

const mount = () => render(h(SettingsModal, { isOpen: true, onClose: () => {} }));

describe('in a browser or a dev build', () => {
    it('shows Save, Main menu and Quit beside the tabs, whatever tab is open', () => {
        mount();
        expect(button('save').textContent).toBe('Save');
        expect(button('main-menu').textContent).toBe('Main menu');
        expect(button('quit').textContent).toBe('Quit');
        fireEvent.click(document.querySelector('[data-settings-tab="audio"]'));
        expect(button('quit')).not.toBeNull();
    });

    it('shows none of them with no game open', () => {
        SaveManager.currentSlot = null;
        mount();
        expect(button('save')).toBeNull();
        expect(button('main-menu')).toBeNull();
        expect(button('quit')).toBeNull();
    });

    it('Save writes the save and says Saved, and stays', async () => {
        mount();
        expect(localStorage.getItem(slotKey())).toBeNull();
        await click('save');
        expect(localStorage.getItem(slotKey())).not.toBeNull();
        expect(button('save').textContent).toBe('Saved');
        expect(reload).not.toHaveBeenCalled();
    });

    it('Main menu saves, then goes back to the title, asking nothing', async () => {
        mount();
        await click('main-menu');
        expect(localStorage.getItem(slotKey())).not.toBeNull();
        expect(reload).toHaveBeenCalledTimes(1);
        expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    });

    it('Quit saves, then goes back to the title (a browser cannot close its tab)', async () => {
        mount();
        await click('quit');
        expect(localStorage.getItem(slotKey())).not.toBeNull();
        expect(reload).toHaveBeenCalledTimes(1);
    });

    it('a save that fails keeps the player in the game and says so', async () => {
        mount();
        const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
        try {
            await click('main-menu');
        } finally {
            spy.mockRestore();
        }
        expect(reload).not.toHaveBeenCalled();
        expect(button('save').textContent).toBe('Could not save');
        expect(button('main-menu').disabled).toBe(false);
    });
});

describe('in the desktop build', () => {
    let disk;
    beforeEach(async () => {
        disk = fakeSaveDisk();
        SaveFiles.useBackend(disk);
        await SaveManager.loadSaveFiles();
    });

    it('Save writes the save file', async () => {
        mount();
        await click('save');
        expect(disk.writes()).toHaveLength(1);
        expect(button('save').textContent).toBe('Saved');
        expect(disk.closed).toBe(0);
    });

    it('Quit writes the save file, then closes the app', async () => {
        mount();
        await click('quit');
        expect(disk.writes()).toHaveLength(1);
        expect(disk.main(0)).not.toBeNull();
        expect(disk.closed).toBe(1);
        expect(reload).not.toHaveBeenCalled();
    });

    it('Quit keeps the app open when the file cannot be written', async () => {
        disk.failWrites();
        mount();
        await click('quit');
        expect(disk.closed).toBe(0);
        expect(button('save').textContent).toBe('Could not save');
    });

    it('Main menu writes the save file, then goes back to the title', async () => {
        mount();
        await click('main-menu');
        expect(disk.writes()).toHaveLength(1);
        expect(reload).toHaveBeenCalledTimes(1);
        expect(disk.closed).toBe(0);
    });
});
