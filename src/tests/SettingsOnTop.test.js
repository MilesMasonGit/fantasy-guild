// @vitest-environment jsdom
// Settings and the Guidebook open over the open screen (the mat, the Guild Hall, the Atlas, the
// Encyclopedia, the Bank) without closing it, one at a time (the newer replaces the older), and
// close when another bubble is chosen. Escape closes the window first and leaves the screen.
import fs from 'node:fs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, renderHook, cleanup, fireEvent, act } from '@testing-library/react';
import { GameState } from '../state/GameState.js';
import { useUIModals } from '../ui/hooks/useUIModals.js';
import { useGuidebookReplacesSettings } from '../ui/hooks/useGuidebookReplacesSettings.js';
import { useEscapeLayer, escapeLayerCount } from '../ui/utils/escapeLayers.js';
import { getGuidebook, openGuidebook, resetGuidebook } from '../ui/components/limes/guidebookStore.js';
import { Guidebook } from '../ui/components/limes/Guidebook.jsx';
import { SettingsModal } from '../ui/modals/SettingsModal.jsx';
import { BubbleMenu } from '../ui/components/nav/BubbleMenu.jsx';
import { besideNavInset } from '../ui/hooks/useBesideNav.js';
import { SRC } from './fixtures/sourceScan.js';

const h = React.createElement;

/** The five screens, each as the bubble that opens it (the mat is none), and what reads it open. */
const SCREENS = {
    mat: { target: null, isOpen: (ui) => ui.fullscreen.view === null && !ui.drawer.panes.length && !ui.shop.isOpen },
    guild: { target: 'guild', isOpen: (ui) => ui.fullscreen.view === 'guild' },
    atlas: { target: 'atlas', isOpen: (ui) => ui.fullscreen.view === 'atlas' },
    encyclopedia: { target: 'encyclopedia', isOpen: (ui) => ui.fullscreen.view === 'encyclopedia' },
    bank: { target: 'bank', isOpen: (ui) => ui.drawer.panes.includes('bank') }
};
/** Another bubble to choose from each screen. */
const OTHER = { mat: 'atlas', guild: 'bank', atlas: 'bank', encyclopedia: 'guild', bank: 'encyclopedia' };

let rafSpy;
beforeEach(() => {
    GameState.initNew();
    resetGuidebook();
    vi.stubGlobal('__APP_VERSION__', '0.0.0-test');
    // A bubble opens its view a frame after closing the others: run that frame at once.
    rafSpy = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => { cb(0); return 0; });
});
afterEach(() => {
    cleanup();
    resetGuidebook();
    rafSpy.mockRestore();
    vi.unstubAllGlobals();
});

const useHarnessUi = () => {
    const ui = useUIModals();
    useGuidebookReplacesSettings(ui.settings);
    return ui;
};

const openScreen = (result, name) => {
    const { target } = SCREENS[name];
    if (target) act(() => { result.current.nav.toggle(target); });
    expect(SCREENS[name].isOpen(result.current)).toBe(true);
};

describe('Settings opens over each screen and closes on another bubble', () => {
    for (const name of Object.keys(SCREENS)) {
        it(`from the ${name}: open, the screen stays, close, the screen stays, another bubble goes there`, () => {
            const { result } = renderHook(useHarnessUi);
            openScreen(result, name);

            act(() => { result.current.nav.toggle('settings'); });
            expect(result.current.settings.isOpen).toBe(true);
            expect(SCREENS[name].isOpen(result.current)).toBe(true);

            act(() => { result.current.settings.close(); });
            expect(result.current.settings.isOpen).toBe(false);
            expect(SCREENS[name].isOpen(result.current)).toBe(true);

            // The Settings bubble again closes it too, the screen staying.
            act(() => { result.current.nav.toggle('settings'); });
            act(() => { result.current.nav.toggle('settings'); });
            expect(result.current.settings.isOpen).toBe(false);
            expect(SCREENS[name].isOpen(result.current)).toBe(true);

            act(() => { result.current.nav.toggle('settings'); });
            const other = OTHER[name];
            act(() => { result.current.nav.toggle(other); });
            expect(result.current.settings.isOpen).toBe(false);
            expect(SCREENS[other].isOpen(result.current)).toBe(true);
            if (name !== 'mat') expect(SCREENS[name].isOpen(result.current)).toBe(false);
        });
    }

    it('the bubble of the screen under Settings closes Settings and leaves that screen open', () => {
        const { result } = renderHook(useHarnessUi);
        openScreen(result, 'atlas');
        act(() => { result.current.nav.toggle('settings'); });
        act(() => { result.current.nav.toggle('atlas'); });
        expect(result.current.settings.isOpen).toBe(false);
        expect(result.current.fullscreen.view).toBe('atlas');
    });

    it('the Shop under Settings stays too', () => {
        const { result } = renderHook(useHarnessUi);
        act(() => { result.current.nav.toggle('shop'); });
        act(() => { result.current.nav.toggle('settings'); });
        expect(result.current.shop.isOpen).toBe(true);
        expect(result.current.settings.isOpen).toBe(true);
    });
});

describe('the Guidebook opens over each screen and closes on another bubble', () => {
    for (const name of Object.keys(SCREENS)) {
        it(`from the ${name}: the screen stays under it, and another bubble closes it and goes there`, () => {
            const { result } = renderHook(useHarnessUi);
            openScreen(result, name);

            act(() => { openGuidebook('start'); });
            expect(getGuidebook().open).toBe(true);
            expect(SCREENS[name].isOpen(result.current)).toBe(true);

            const other = OTHER[name];
            act(() => { result.current.nav.toggle(other); });
            expect(getGuidebook().open).toBe(false);
            expect(SCREENS[other].isOpen(result.current)).toBe(true);
        });
    }
});

describe('one window at a time: the newer replaces the older', () => {
    it('Settings opened over the Guidebook closes the Guidebook; the screen stays', () => {
        const { result } = renderHook(useHarnessUi);
        openScreen(result, 'encyclopedia');
        act(() => { openGuidebook('start'); });
        act(() => { result.current.nav.toggle('settings'); });
        expect(getGuidebook().open).toBe(false);
        expect(result.current.settings.isOpen).toBe(true);
        expect(result.current.fullscreen.view).toBe('encyclopedia');
    });

    it('the Guidebook opened over Settings closes Settings; the screen stays', () => {
        const { result } = renderHook(useHarnessUi);
        openScreen(result, 'guild');
        act(() => { result.current.nav.toggle('settings'); });
        act(() => { openGuidebook('hall'); });
        expect(result.current.settings.isOpen).toBe(false);
        expect(getGuidebook().open).toBe(true);
        expect(result.current.fullscreen.view).toBe('guild');
    });
});

/** ReactRoot's own shape: the open view's Escape layer, then the nav, Settings and the Guidebook. */
const NAV_VIEWS = ['guild', 'bank', 'shop', 'atlas', 'encyclopedia'];
function Harness({ uiOut }) {
    const ui = useHarnessUi();
    uiOut.current = ui;
    const openView = NAV_VIEWS.find(v => ui.nav.isActive(v)) || null;
    useEscapeLayer(!!openView, () => ui.nav.toggle(openView), openView);
    return h(React.Fragment, null,
        h(BubbleMenu, { ui, side: 'left', limesScreens: {} }),
        h(Guidebook),
        h(SettingsModal, { isOpen: ui.settings.isOpen, onClose: ui.settings.close }));
}
const mountHarness = () => {
    const uiOut = { current: null };
    render(h(Harness, { uiOut }));
    return uiOut;
};
const escape = () => act(() => { fireEvent.keyDown(window, { key: 'Escape' }); });
const bubble = (label) => document.querySelector(`nav button[aria-label="${label}"]`);

describe('Escape closes the window on top first and leaves the screen under it', () => {
    for (const name of Object.keys(SCREENS)) {
        it(`Settings over the ${name}`, () => {
            const ui = mountHarness();
            if (SCREENS[name].target) act(() => { ui.current.nav.toggle(SCREENS[name].target); });
            act(() => { ui.current.nav.toggle('settings'); });
            expect(document.querySelector('[data-settings-tab]')).not.toBeNull();
            escape();
            expect(ui.current.settings.isOpen).toBe(false);
            expect(SCREENS[name].isOpen(ui.current)).toBe(true);
            if (name !== 'mat') {
                escape();
                expect(ui.current.fullscreen.view).toBe(null);
                expect(ui.current.drawer.panes).toEqual([]);
            }
            expect(escapeLayerCount()).toBe(0);
        });
    }

    it('the Guidebook over the Atlas', () => {
        const ui = mountHarness();
        act(() => { ui.current.nav.toggle('atlas'); });
        act(() => { openGuidebook('atlas'); });
        expect(document.querySelector('[data-guidebook]')).not.toBeNull();
        escape();
        expect(getGuidebook().open).toBe(false);
        expect(ui.current.fullscreen.view).toBe('atlas');
        escape();
        expect(ui.current.fullscreen.view).toBe(null);
    });
});

describe('the bubbles stay clickable while a window is open', () => {
    it('Settings is no Dialog that makes the page inert, and the Bank bubble closes it and opens the Bank', () => {
        const ui = mountHarness();
        act(() => { ui.current.nav.toggle('atlas'); });
        act(() => { fireEvent.click(bubble('Settings')); });
        expect(ui.current.settings.isOpen).toBe(true);
        expect(ui.current.fullscreen.view).toBe('atlas');
        const nav = document.querySelector('nav');
        expect(nav.closest('[inert]')).toBeNull();
        expect(nav.closest('[aria-hidden="true"]')).toBeNull();
        expect(document.querySelector('[data-gi-modal][data-beside-nav]')).not.toBeNull();

        act(() => { fireEvent.click(bubble('Item Bank')); });
        expect(ui.current.settings.isOpen).toBe(false);
        expect(ui.current.fullscreen.view).toBe(null);
        expect(ui.current.drawer.panes).toEqual(['bank']);
    });

    it('a bubble clicked over the Guidebook closes it and goes there', () => {
        const ui = mountHarness();
        act(() => { openGuidebook('start'); });
        act(() => { fireEvent.click(bubble('Atlas')); });
        expect(getGuidebook().open).toBe(false);
        expect(ui.current.fullscreen.view).toBe('atlas');
    });

    it('the windows stop at the nav\'s edge, on either side', () => {
        const nav = document.createElement('nav');
        document.body.appendChild(nav);
        nav.getBoundingClientRect = () => ({ left: 0, right: 150, top: 0, bottom: 800, width: 150, height: 800 });
        nav.setAttribute('data-bubble-menu-side', 'left');
        expect(besideNavInset()).toEqual({ left: 150 });
        nav.getBoundingClientRect = () => ({ left: window.innerWidth - 150, right: window.innerWidth, top: 0, bottom: 800, width: 150, height: 800 });
        nav.setAttribute('data-bubble-menu-side', 'right');
        expect(besideNavInset()).toEqual({ right: 150 });
        nav.remove();
        expect(besideNavInset()).toEqual({});
    });

    it('Settings and the Guidebook are laid beside the nav', () => {
        const ui = mountHarness();
        const nav = document.querySelector('nav[data-bubble-menu-side]');
        nav.getBoundingClientRect = () => ({ left: 0, right: 150, top: 0, bottom: 800, width: 150, height: 800 });
        act(() => { ui.current.nav.toggle('settings'); });
        expect(document.querySelector('[data-gi-modal][data-beside-nav]').style.left).toBe('150px');
        act(() => { openGuidebook('start'); });
        expect(document.querySelector('[data-guidebook]').style.left).toBe('150px');
    });
});

describe('neither window pauses the game', () => {
    it('nothing that opens or closes them reaches the game loop', () => {
        for (const file of ['ui/hooks/useUIModals.js', 'ui/hooks/useGuidebookReplacesSettings.js', 'ui/hooks/useBesideNav.js',
            'ui/components/base/GIModal.jsx', 'ui/modals/SettingsModal.jsx', 'ui/components/limes/Guidebook.jsx',
            'ui/components/limes/guidebookStore.js']) {
            expect(fs.readFileSync(`${SRC}/${file}`, 'utf8'), file).not.toMatch(/GameLoop|CatchUp/);
        }
    });
});
