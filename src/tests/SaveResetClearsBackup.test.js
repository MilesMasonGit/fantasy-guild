// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { GameState } from '../state/GameState.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import * as SlotHelper from '../systems/core/SaveSlotHelper.js';

vi.mock('../systems/core/NotificationSystem.js', () => import('./fixtures/mocks/notificationSystem.js'));

vi.mock('../systems/core/SettingsManager.js', () => ({
    SettingsManager: { get: vi.fn(() => 10) }
}));

/**
 * `SaveManager.reset` clears the slot being played, its backup with it, as the desktop build's
 * delete does (`saves.rs` `delete_slot`): a later damaged save there can no longer bring back the
 * reset game from its backup. Nothing else is touched: no other slot, no other key.
 */

const OTHER_KEYS = { tabletop_guild_settings: '{"ui":{}}', unrelated_key: 'kept' };

function plant() {
    for (const slot of [0, 1]) {
        localStorage.setItem(SlotHelper.getSlotKey(slot), `save ${slot}`);
        localStorage.setItem(SlotHelper.getBackupKey(slot), `backup ${slot}`);
    }
    for (const [key, value] of Object.entries(OTHER_KEYS)) localStorage.setItem(key, value);
}

function stored() {
    const out = {};
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        out[key] = localStorage.getItem(key);
    }
    return out;
}

describe('SaveManager.reset in the browser', () => {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        GameState.initNew();
        SaveManager.isResetting = false;
        plant();
    });

    afterEach(() => {
        SaveManager.isResetting = false;
        SaveManager.currentSlot = null;
        sessionStorage.clear();
    });

    it('removes the slot being played and its backup, and nothing else', () => {
        SaveManager.currentSlot = 1;
        SaveManager.reset();
        expect(stored()).toEqual({
            [SlotHelper.getSlotKey(0)]: 'save 0',
            [SlotHelper.getBackupKey(0)]: 'backup 0',
            ...OTHER_KEYS
        });
    });

    it('with no slot being played, removes nothing', () => {
        SaveManager.currentSlot = null;
        const before = stored();
        SaveManager.reset();
        expect(stored()).toEqual(before);
    });

    it('a save after the reset is refused until the page reloads', () => {
        SaveManager.currentSlot = 1;
        SaveManager.reset();
        expect(SaveManager.save(false)).toBe(false);
        expect(localStorage.getItem(SlotHelper.getSlotKey(1))).toBeNull();
        expect(localStorage.getItem(SlotHelper.getBackupKey(1))).toBeNull();
    });
});
