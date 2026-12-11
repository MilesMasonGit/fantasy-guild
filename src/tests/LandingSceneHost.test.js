// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { SlotSelectionModal } from '../ui/modals/SlotSelectionModal.jsx';
import {
    startLandingScene, stopLandingScene, landingSceneShowing, LANDING_READY_EVENT, LANDING_PAGE
} from '../ui/components/title/landingSceneHost.js';
import { WINDOW_MINIMISED_EVENT } from '../ui/drawingPause.js';
import { GAME_VERSION } from '../state/StateSchema.js';
import { importClosure, codeOf, readSource, SRC } from './fixtures/sourceScan.js';

/**
 * The title's live mat is shown in a frame of its own (`landing.html`): looked at only, taken away
 * whole before a slot opens, and made again when the title stays up.
 */

const h = React.createElement;
const frames = () => [...document.querySelectorAll('[data-landing-frame]')];

afterEach(() => {
    stopLandingScene();
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
});

describe('the frame', () => {
    let box;
    beforeEach(() => {
        box = document.createElement('div');
        document.body.appendChild(box);
    });
    afterEach(() => box.remove());

    it('shows the live mat page, and takes no pointer, no focus and no reading', () => {
        const frame = startLandingScene(box);
        expect(frame.parentNode).toBe(box);
        expect(frame.getAttribute('src')).toMatch(new RegExp(`${LANDING_PAGE}$`));
        expect(frame.style.pointerEvents).toBe('none');
        expect(frame.tabIndex).toBe(-1);
        expect(frame.inert).toBe(true);
        expect(frame.getAttribute('aria-hidden')).toBe('true');
    });

    it('fades in once its page says the mat is drawn', () => {
        const frame = startLandingScene(box);
        expect(frame.style.opacity).toBe('0');
        frame.dispatchEvent(new Event(LANDING_READY_EVENT));
        expect(frame.style.opacity).toBe('1');
    });

    it('passes the desktop app\'s minimise on to its page', () => {
        const frame = startLandingScene(box);
        const heard = [];
        frame.contentWindow.addEventListener(WINDOW_MINIMISED_EVENT, (e) => heard.push(e.detail));
        window.dispatchEvent(new CustomEvent(WINDOW_MINIMISED_EVENT, { detail: true }));
        window.dispatchEvent(new CustomEvent(WINDOW_MINIMISED_EVENT, { detail: false }));
        expect(heard).toEqual([true, false]);
    });

    it('goes whole: its clock stopped first, the frame removed, its listener here taken back', () => {
        const add = vi.spyOn(window, 'addEventListener');
        const remove = vi.spyOn(window, 'removeEventListener');
        const frame = startLandingScene(box);
        const stop = vi.fn();
        frame.contentWindow.__landingScene = { stop };
        expect(stopLandingScene()).toBe(true);
        expect(stop).toHaveBeenCalledTimes(1);
        expect(frame.isConnected).toBe(false);
        expect(landingSceneShowing()).toBe(false);
        const added = add.mock.calls.filter(c => c[0] === WINDOW_MINIMISED_EVENT).map(c => c[1]);
        const removed = remove.mock.calls.filter(c => c[0] === WINDOW_MINIMISED_EVENT).map(c => c[1]);
        expect(added).toHaveLength(1);
        expect(removed).toEqual(added);
        expect(stopLandingScene()).toBe(false);
    });

    it('leaves nothing behind over many starts and stops', () => {
        const add = vi.spyOn(window, 'addEventListener');
        const remove = vi.spyOn(window, 'removeEventListener');
        for (let i = 0; i < 25; i++) {
            startLandingScene(box);
            if (i % 2) startLandingScene(box);
            stopLandingScene();
        }
        expect(box.children).toHaveLength(0);
        const count = (spy) => spy.mock.calls.filter(c => c[0] === WINDOW_MINIMISED_EVENT).length;
        expect(count(add)).toBe(count(remove));
    });

    it('an old frame\'s own stop leaves a newer one showing', () => {
        const old = startLandingScene(box);
        const shown = startLandingScene(box);
        expect(old.isConnected).toBe(false);
        expect(stopLandingScene(old)).toBe(false);
        expect(shown.isConnected).toBe(true);
    });
});

describe('the title', () => {
    const save = () => JSON.stringify({
        version: GAME_VERSION, savedAt: Date.now() - 60_000,
        state: { heroes: [{ id: 'h0' }], meta: { guildName: 'The Lantern Company', totalPlaytime: 1000, version: GAME_VERSION } }
    });
    const menuButton = (id) => document.querySelector(`button[data-landing-item="${id}"]`);
    const slotLoadButton = () => [...document.querySelector('[data-save-slot="1"]').querySelectorAll('button')]
        .find(b => /load/i.test(b.textContent));
    /** Stands in for ReactRoot's handleSlotSelect: the mat goes first, then the slot opens or is refused. */
    const handOff = (opened) => vi.fn(() => {
        const stoppedFirst = stopLandingScene();
        return Promise.resolve(stoppedFirst && opened);
    });

    /** Each way into a game from the title: Continue, a slot's Load, and New game's Begin. */
    const ways = {
        continue: async () => { await act(async () => { fireEvent.click(menuButton('continue')); }); },
        load: async () => {
            fireEvent.click(menuButton('load'));
            await act(async () => { fireEvent.click(slotLoadButton()); });
        },
        'new game': async () => {
            fireEvent.click(menuButton('new'));
            await act(async () => { fireEvent.click(document.querySelector('button[data-new-game-begin]')); });
        }
    };

    beforeEach(() => {
        localStorage.setItem('tabletop_guild_slot_0', save());
        localStorage.setItem('tabletop_guild_last_slot', '0');
    });

    it('lays the live mat beneath it, with its own dark left out', () => {
        render(h(SlotSelectionModal, { isOpen: true, onSelect: () => {} }));
        expect(frames()).toHaveLength(1);
        expect(document.querySelector('[data-title-screen]').getAttribute('data-title-over-scene')).toBe('true');
    });

    for (const [way, go] of Object.entries(ways)) {
        it(`${way} hands the slot to the one hand-off, which takes the mat away first; none is made when the slot opens`, async () => {
            const onSelect = handOff(true);
            render(h(SlotSelectionModal, { isOpen: true, onSelect }));
            const first = frames()[0];
            await go();
            expect(onSelect).toHaveBeenCalledTimes(1);
            await expect(onSelect.mock.results[0].value).resolves.toBe(true);
            expect(first.isConnected).toBe(false);
            expect(frames()).toHaveLength(0);
        });

        it(`${way} refused leaves the title up over a new mat`, async () => {
            const onSelect = handOff(false);
            render(h(SlotSelectionModal, { isOpen: true, onSelect }));
            const first = frames()[0];
            await go();
            expect(onSelect).toHaveBeenCalledTimes(1);
            expect(first.isConnected).toBe(false);
            expect(frames()).toHaveLength(1);
            expect(frames()[0]).not.toBe(first);
            // The screen it was chosen from stays up: the panel, or the new-game screen with its choices.
            expect(document.querySelector('[data-landing-panel], [data-new-game-screen]')).not.toBeNull();
        });
    }

    it('Settings and Quit leave the mat playing', async () => {
        const onOpenSettings = vi.fn();
        render(h(SlotSelectionModal, { isOpen: true, onSelect: () => {}, onOpenSettings }));
        const first = frames()[0];
        fireEvent.click(menuButton('settings'));
        expect(onOpenSettings).toHaveBeenCalledTimes(1);
        expect(first.isConnected).toBe(true);
    });
});

describe('the game\'s own page', () => {
    it('stops the live mat before it starts a slot, and starts slots nowhere else', () => {
        const root = codeOf(readSource(`${SRC}/ui/ReactRoot.jsx`));
        const handler = root.slice(root.indexOf('const handleSlotSelect'));
        const stop = handler.indexOf('stopLandingScene()');
        const start = handler.indexOf('EngineBootstrap.startSlot(');
        expect(stop).toBeGreaterThan(-1);
        expect(start).toBeGreaterThan(stop);
    });

    it('the title opens no slot itself: every way in goes through its onSelect', () => {
        const modal = codeOf(readSource(`${SRC}/ui/modals/SlotSelectionModal.jsx`));
        for (const call of ['startSlot(', 'loadSlot(', 'newGame(', 'stopLandingScene(']) {
            expect(modal.includes(call), call).toBe(false);
        }
        expect(modal).toMatch(/onSelect\(index, options\)/);
    });

    it('never loads the scene\'s engine: the player\'s game does the same work as before', () => {
        const main = importClosure('main.jsx');
        expect([...main].filter(f => f.startsWith('systems/landing/') || f === 'landing.jsx' || f === 'landingGuard.js')).toEqual([]);
        expect(importClosure('landing.jsx').has('systems/landing/LandingScene.js')).toBe(true);
    });
});
