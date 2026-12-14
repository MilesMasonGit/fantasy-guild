// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent, act } from '@testing-library/react';

vi.mock('../systems/core/NotificationSystem.js', () => import('./fixtures/mocks/notificationSystem.js'));

import { CrashNotice } from '../ui/components/CrashNotice.jsx';
import { ErrorBoundary } from '../ui/components/base/ErrorBoundary.jsx';
import * as CrashLog from '../systems/core/CrashLog.js';
import { saveAfterCrash, CRASH_SAVE } from '../systems/core/crashSave.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import { GameState } from '../state/GameState.js';
import { t } from '../i18n/index.js';
import mainSrc from '../main.jsx?raw';

/**
 * After a crash the game says a crash report was written and offers to save, never a game that
 * fails the save check; the next launch says once that a crash was recorded, and where.
 */

const h = React.createElement;
const slotKey = () => SaveManager.getSlotKey(0);

beforeEach(() => {
    localStorage.clear();
    CrashLog.useBackend({ invoke: null, storage: localStorage });
    GameState.initNew();
    SaveManager.currentSlot = 0;
});

afterEach(() => {
    cleanup();
    SaveManager.currentSlot = null;
    vi.restoreAllMocks();
});

describe('the save offered after a crash', () => {
    it('saves a game that passes the save check, through the usual save', async () => {
        expect(await saveAfterCrash()).toBe(CRASH_SAVE.SAVED);
        expect(JSON.parse(localStorage.getItem(slotKey())).state.heroes).toEqual(GameState.state.heroes);
    });

    it('refuses a game that fails the save check and leaves the last save as it was', async () => {
        localStorage.setItem(slotKey(), '{"the":"last good save"}');
        vi.spyOn(console, 'error').mockImplementation(() => {});
        GameState.state.heroes = 'not a list';
        expect(await saveAfterCrash()).toBe(CRASH_SAVE.REFUSED);
        expect(localStorage.getItem(slotKey())).toBe('{"the":"last good save"}');
    });

    it('offers nothing when no game is open', async () => {
        SaveManager.currentSlot = null;
        expect(await saveAfterCrash()).toBe(CRASH_SAVE.NO_GAME);
    });
});

describe('the crash notice', () => {
    it('shows after a crash in this launch, and its Save saves', async () => {
        const view = render(h(CrashNotice));
        expect(view.queryByTestId('crash-notice-now')).toBeNull();
        await act(async () => { await CrashLog.recordCrash('page-error', new Error('boom')); });
        const note = view.getByTestId('crash-notice-now');
        expect(note.textContent).toContain(t('crashLog.crashed'));
        await act(async () => { fireEvent.click(note.querySelector('[data-crash-save]')); });
        await vi.waitFor(() => expect(note.querySelector('[data-crash-save-result="saved"]')).not.toBeNull());
        expect(note.querySelector('[data-crash-save]')).toBeNull();
        expect(localStorage.getItem(slotKey())).not.toBeNull();
        fireEvent.click(note.querySelector('[data-crash-dismiss]'));
        expect(view.queryByTestId('crash-notice-now')).toBeNull();
    });

    it('has no Save on the slot screen, where no game is open', async () => {
        SaveManager.currentSlot = null;
        const view = render(h(CrashNotice));
        await act(async () => { await CrashLog.recordCrash('page-error', new Error('boom')); });
        expect(view.getByTestId('crash-notice-now').querySelector('[data-crash-save]')).toBeNull();
    });

    it('at the next launch says once that a crash was recorded, and where', async () => {
        await CrashLog.recordCrash('page-error', new Error('last time'));
        CrashLog.useBackend({});
        const view = render(h(CrashNotice));
        const note = await view.findByTestId('crash-notice-last-launch');
        expect(note.textContent).toContain(t('crashLog.lastLaunchBrowser'));
        cleanup();
        const again = render(h(CrashNotice));
        await act(async () => { await CrashLog.unseenCrashes(); });
        expect(again.queryByTestId('crash-notice-last-launch')).toBeNull();
    });

    it('sits beside the app\'s root boundary, so it shows when the whole UI crashed', () => {
        expect(mainSrc).toMatch(/<\/ErrorBoundary>\s*<CrashNotice \/>/);
    });
});

describe('a surface that crashes while drawing', () => {
    it('is recorded as a crash, named by its surface', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const told = [];
        const off = CrashLog.onCrash(e => told.push(e));
        function Boom() {
            throw new Error('render kaboom');
        }
        render(h(ErrorBoundary, { label: 'Crashy' }, h(Boom)));
        await vi.waitFor(() => expect(told).toHaveLength(1));
        off();
        expect(told[0].record).toMatchObject({ kind: 'render-error', message: 'render kaboom', where: 'Crashy' });
    });
});
