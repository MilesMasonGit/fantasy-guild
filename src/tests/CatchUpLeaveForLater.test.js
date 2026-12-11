// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll, vi } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import * as SaveFiles from '../systems/core/SaveFiles.js';
import * as SlotHelper from '../systems/core/SaveSlotHelper.js';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as CatchUp from '../systems/core/CatchUp.js';
import { EventBus } from '../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import * as Banners from '../systems/notifications/banners.js';
import * as ItemStubs from '../systems/notifications/itemStubs.js';
import { resetMatTuning } from '../config/matTuning.js';
import { CatchUpOverlay } from '../ui/components/hud/CatchUpOverlay.jsx';
import { MARK_KEY } from '../systems/core/unansweredSummary.js';
import { fakeSaveDisk } from './fixtures/fakeSaveDisk.js';

/**
 * ⭐ The away page's X (and Escape) goes back to the title's main menu so the player can decide to
 * come back later (owner, 2026-12-10), and leaving that way costs nothing: the catch-up has
 * already played and been saved when the page shows, so the X puts the save from before it back,
 * exactly as it was stored (its date kept), and the page reloads to the title, not into the slot.
 * Loading the slot again plays the time away again, now longer. Both builds.
 */

const NOW = 1_800_000_000_000;
const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const PLAYED_BEFORE = 5000;

class SilentAudio {
    constructor(src = '') { this.src = src; this.paused = true; }
    play() { return Promise.resolve(); }
    pause() {}
    addEventListener() {}
    removeEventListener() {}
}

let disk = null;
/** `SaveFiles.useBackend`, which is no React hook, under a name the hooks rule does not take for one. */
const swapBackend = SaveFiles.useBackend;

const BUILDS = {
    'the browser storage': {
        async open() { swapBackend(null); },
        main: () => localStorage.getItem(SaveManager.getSlotKey(0)),
        backup: () => localStorage.getItem(SlotHelper.getBackupKey(0)),
        plant: (text) => localStorage.setItem(SaveManager.getSlotKey(0), text),
        close: () => window.dispatchEvent(new Event('beforeunload')),
        failWrites: () => {
            const setItem = Storage.prototype.setItem;
            const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (key, value) {
                if (key === SaveManager.getSlotKey(0)) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
                return setItem.call(this, key, value);
            });
            return () => spy.mockRestore();
        }
    },
    'the desktop files': {
        async open() {
            disk = fakeSaveDisk();
            swapBackend(disk);
            await SaveManager.loadSaveFiles();
            SaveManager.installCloseSave();
        },
        main: () => disk.main(0),
        backup: () => disk.backup(0),
        plant: (text) => disk.files.set('slot1.json', text),
        close: () => window.dispatchEvent(new CustomEvent(SaveFiles.CLOSE_REQUESTED_EVENT)),
        failWrites: () => {
            disk.failWrites(new Error('The device is not ready.'));
            return () => disk.failWrites(null);
        }
    }
};

const q = (sel) => document.querySelector(sel);
const played = (text) => JSON.parse(text).state.time.gameTimeMs;

/** Slot 1's save: an empty game with 5 s played, saved `msAgo` before NOW. */
function saveText(msAgo) {
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    GameState.state.time.gameTimeMs = PLAYED_BEFORE;
    const save = JSON.parse(GameState.serializeJson());
    save.savedAt = NOW - msAgo;
    return JSON.stringify(save);
}

/** Open slot 1 as the slot screen's Load does, the clock at `at`; resolves the catch-up's result. */
async function start(at) {
    vi.mocked(Date.now).mockReturnValue(at);
    let finished = null;
    const off = EventBus.subscribe(ENGINE_EVENTS.CATCH_UP_FINISHED, (r) => { finished = r; });
    try {
        await act(async () => { expect(await EngineBootstrap.startSlot(0)).toBe(true); });
    } finally {
        off();
    }
    await SaveFiles.flush();
    GameLoop.stop();
    return finished;
}

/** What the reload leaves: the storage or the files, and nothing in memory. */
async function reload() {
    await SaveFiles.flush();
    cleanup();
    GameLoop.stop();
    if (SaveManager.autoSaveTimer) clearInterval(SaveManager.autoSaveTimer);
    SaveManager.autoSaveTimer = null;
    SaveManager.currentSlot = null;
    SaveManager.resumeSaving();
    CatchUp.forgetUndo();
    Banners.reset();
    ItemStubs.reset();
    if (SaveFiles.isActive()) await SaveFiles.refreshAll();
    render(React.createElement(CatchUpOverlay));
}

const pressX = () => act(async () => { fireEvent.click(q('[data-summary-x]')); });
const pressEscape = () => act(async () => { fireEvent.keyDown(window, { key: 'Escape' }); });

let reloadPage;

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.stubGlobal('Audio', SilentAudio);
    SettingsManager.init();
    EngineBootstrap.init();
    GameLoop.stop();
});

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
    reloadPage = vi.spyOn(SaveManager, 'reloadPage').mockImplementation(() => {});
    CatchUp.forgetUndo();
    Banners.reset();
    ItemStubs.reset();
    render(React.createElement(CatchUpOverlay));
});

afterEach(async () => {
    await SaveFiles.flush();
    cleanup();
    GameLoop.stop();
    vi.mocked(Date.now).mockRestore();
    reloadPage.mockRestore();
    if (SaveManager.autoSaveTimer) clearInterval(SaveManager.autoSaveTimer);
    SaveManager.autoSaveTimer = null;
    SaveManager.currentSlot = null;
    SaveManager.resumeSaving();
    CatchUp.forgetUndo();
    SaveFiles.useBackend(null);
    disk = null;
    Banners.reset();
    ItemStubs.reset();
    localStorage.clear();
    sessionStorage.clear();
});

afterAll(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetMatTuning();
});

describe.each(Object.entries(BUILDS))('with %s', (_name, build) => {
    async function loadWithTimeAway() {
        await build.open();
        const asLeft = saveText(3 * HOUR);
        build.plant(asLeft);
        if (SaveFiles.isActive()) await SaveFiles.refreshAll();
        const first = await start(NOW);
        expect(q('[data-catch-up-summary]')).not.toBeNull();
        // The catch-up has played and been saved before the page shows.
        expect(played(build.main())).toBe(PLAYED_BEFORE + 3 * HOUR);
        return { asLeft, first };
    }

    it.each([['the X', pressX], ['Escape', pressEscape]])('%s puts the save back byte for byte and goes to the title, not into the game', async (_how, press) => {
        const { asLeft } = await loadWithTimeAway();
        await press();
        await SaveFiles.flush();

        expect(build.main()).toBe(asLeft);
        expect(JSON.parse(build.main())[MARK_KEY]).toBeUndefined();
        // The title's main menu: the page reloads with no slot to open by itself.
        expect(reloadPage).toHaveBeenCalledTimes(1);
        expect(SaveManager.takeResumeSlot()).toBeNull();
        // Nothing asked first: leaving loses nothing.
        expect(q('[data-summary-confirm]')).toBeNull();

        // The half-loaded game is never saved over it: not an autosave, not the window closing.
        expect(SaveManager.save(false)).toBe(false);
        build.close();
        await SaveFiles.flush();
        expect(build.main()).toBe(asLeft);
    });

    it('coming back later plays the time away again, now longer', async () => {
        const { asLeft, first } = await loadWithTimeAway();
        await pressX();
        await reload();

        const later = await start(NOW + 2 * HOUR);
        expect(later.show).toBe(true);
        expect(later.awayMs).toBeGreaterThan(first.awayMs);
        expect(later.awayMs).toBe(5 * HOUR);
        expect(q('[data-catch-up-summary]')).not.toBeNull();
        expect(q('[data-summary-again]')).toBeNull();
        expect(played(build.main())).toBe(PLAYED_BEFORE + 5 * HOUR);
        expect(build.backup()).toBe(asLeft);
    });

    it('a write that fails stays on the page, says so, and saves nothing over the slot; the X works again', async () => {
        await loadWithTimeAway();
        const caughtUp = build.main();
        const stop = build.failWrites();
        try {
            await pressX();
            await SaveFiles.flush();
        } finally {
            stop();
        }
        expect(reloadPage).not.toHaveBeenCalled();
        expect(q('[data-catch-up-summary]')).not.toBeNull();
        expect(q('[data-summary-leave-failed]')?.textContent).toBe('Could not go back to the main menu. You can try again.');
        expect(build.main()).toBe(caughtUp);
        expect(CatchUp.canUndo()).toBe(true);

        await pressX();
        await SaveFiles.flush();
        expect(reloadPage).toHaveBeenCalledTimes(1);
        expect(played(build.main())).toBe(PLAYED_BEFORE);
    });

    it('a summary offered again: the X puts back the game as first left, so the whole time away waits', async () => {
        const { asLeft } = await loadWithTimeAway();
        build.close();
        await reload();
        await start(NOW + 30 * SEC);
        expect(q('[data-summary-again]')).not.toBeNull();
        await pressX();
        await SaveFiles.flush();
        expect(build.main()).toBe(asLeft);
        expect(reloadPage).toHaveBeenCalledTimes(1);
    });
});

describe('with nothing to put back', () => {
    it('the X keeps the catch-up, saves, and still goes to the title', async () => {
        const asLeft = saveText(3 * HOUR);
        localStorage.setItem(SaveManager.getSlotKey(0), asLeft);
        await start(NOW);
        CatchUp.forgetUndo();
        await pressX();
        expect(played(localStorage.getItem(SaveManager.getSlotKey(0)))).toBe(PLAYED_BEFORE + 3 * HOUR);
        expect(reloadPage).toHaveBeenCalledTimes(1);
        expect(SaveManager.takeResumeSlot()).toBeNull();
    });
});
