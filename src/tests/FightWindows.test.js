// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';

// A fight on record for a hero named here, so a minimized pane has something to draw without an engine.
const { fakeFights } = vi.hoisted(() => ({ fakeFights: new Map() }));
vi.mock('../ui/components/combat/fightWatch.js', async (importOriginal) => {
    const real = await importOriginal();
    return { ...real, fightsOf: (heroId) => fakeFights.get(heroId) || real.fightsOf(heroId) };
});
import React from 'react';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import {
    openFightPanel, closeFightPanel, toggleFightPanel, minimizeFightPanel, restoreFightPanel, raiseFightPanel,
    moveFightPanel, fightWindows, openFightWindows, fightTabs, fightPanelState, isFightPanelOpen, resetFightPanels,
    moveFightTab, tabPlaced
} from '../ui/components/combat/fightPanelStore.js';
import { FightPanelPopup, keepOnScreen, panelPlace } from '../ui/components/combat/FightPanelPopup.jsx';
import { FightTabStrip } from '../ui/components/combat/FightTab.jsx';
import { CombatKit } from './fixtures/CombatKit.jsx';
import { pushEscapeLayer, escapeLayerCount } from '../ui/utils/escapeLayers.js';

/**
 * The fight windows (brief 360 C2; owner's picks 2026-11-05): one per hero, several open at once,
 * minimized to a tab (only then a tab), the hero's window kept until closed, Escape closing the
 * top one, one layer at a time.
 */

const ids = (list) => list.map(w => w.heroId);
const escape = () => act(() => { fireEvent.keyDown(window, { key: 'Escape' }); });

afterEach(() => {
    cleanup();
    resetFightPanels();
});

describe('the window store', () => {
    it('⭐ several windows open at once, one per hero; the last opened is on top', () => {
        openFightPanel('kira');
        openFightPanel('aela');
        openFightPanel('bram');
        expect(ids(openFightWindows())).toEqual(['kira', 'aela', 'bram']);
        expect(fightPanelState().heroId).toBe('bram');
        // A hero has one window: opening it again brings it to the top, it does not add one.
        openFightPanel('kira');
        expect(fightWindows()).toHaveLength(3);
        expect(ids(openFightWindows())).toEqual(['aela', 'bram', 'kira']);
    });

    it('⭐ only a minimized window has a tab, in the order they were minimized', () => {
        openFightPanel('kira');
        openFightPanel('aela');
        openFightPanel('bram');
        expect(fightTabs()).toEqual([]);
        minimizeFightPanel('bram');
        minimizeFightPanel('kira');
        expect(ids(fightTabs())).toEqual(['bram', 'kira']);
        expect(ids(openFightWindows())).toEqual(['aela']);
        expect(isFightPanelOpen('kira')).toBe(false);
        // Brought back: its tab goes, it is on top again, where it was.
        moveFightPanel('bram', 300, 120);
        restoreFightPanel('bram');
        expect(ids(fightTabs())).toEqual(['kira']);
        expect(fightPanelState()).toMatchObject({ heroId: 'bram', x: 300, y: 120, minimized: false });
    });

    it('the fight button: opens, closes an open window, and brings back a minimized one', () => {
        toggleFightPanel('kira', { left: 10, top: 10, right: 42, bottom: 42 }, -1);
        expect(fightPanelState()).toMatchObject({ heroId: 'kira', away: -1, anchor: { left: 10, right: 42 } });
        toggleFightPanel('kira');
        expect(fightWindows()).toEqual([]);
        openFightPanel('kira');
        minimizeFightPanel('kira');
        toggleFightPanel('kira');
        expect(isFightPanelOpen('kira')).toBe(true);
        expect(fightTabs()).toEqual([]);
    });

    it('closing one window leaves the others; a minimized one closes too', () => {
        openFightPanel('kira');
        openFightPanel('aela');
        minimizeFightPanel('aela');
        closeFightPanel('kira');
        expect(ids(fightWindows())).toEqual(['aela']);
        closeFightPanel('aela');
        expect(fightWindows()).toEqual([]);
    });

    it('pressing a window brings it to the top; moving it keeps whole pixels', () => {
        openFightPanel('kira');
        openFightPanel('aela');
        raiseFightPanel('kira');
        expect(fightPanelState().heroId).toBe('kira');
        moveFightPanel('kira', 100.4, 50.6);
        expect(fightPanelState()).toMatchObject({ x: 100, y: 51 });
    });
});

describe('Escape with fight windows open', () => {
    it('⭐ closes the top window, one at a time, and leaves the tabs alone', () => {
        render(React.createElement(FightPanelPopup));
        act(() => { openFightPanel('kira'); openFightPanel('aela'); openFightPanel('bram'); });
        act(() => { minimizeFightPanel('aela'); });
        escape();
        expect(ids(fightWindows())).toEqual(['kira', 'aela']);
        escape();
        expect(ids(fightWindows())).toEqual(['aela']);
        // Only a tab is left: no layer, Escape closes nothing here.
        expect(escapeLayerCount()).toBe(0);
        escape();
        expect(ids(fightTabs())).toEqual(['aela']);
    });

    it('a layer opened over the windows closes first; a window pressed to the top is the top layer again', () => {
        render(React.createElement(FightPanelPopup));
        act(() => { openFightPanel('kira'); openFightPanel('aela'); });
        let cardOpen = true;
        let removeCard = null;
        act(() => { removeCard = pushEscapeLayer(() => { cardOpen = false; removeCard(); }); });
        escape();
        expect(cardOpen).toBe(false);
        expect(fightWindows()).toHaveLength(2);
        act(() => { raiseFightPanel('kira'); });
        escape();
        expect(ids(fightWindows())).toEqual(['aela']);
        escape();
        expect(fightWindows()).toEqual([]);
    });
});

describe('where a window stands', () => {
    it('a new window opens beside its button, inside the screen', () => {
        const chip = { left: 500, top: 400, right: 532, bottom: 432 };
        expect(panelPlace(chip, -1, 356, 600, 1920, 1080).left).toBe(500 - 10 - 356);
        expect(panelPlace(chip, 1, 356, 600, 1920, 1080).left).toBe(532 + 10);
        expect(panelPlace({ ...chip, top: 1000, bottom: 1032 }, 1, 356, 600, 1920, 1080).top).toBe(1080 - 12 - 600);
    });

    it('a dragged window stays on the screen', () => {
        expect(keepOnScreen(-50, 20, 356, 600, 1920, 1080)).toEqual({ left: 0, top: 20 });
        expect(keepOnScreen(1800, 900, 356, 600, 1920, 1080)).toEqual({ left: 1920 - 356, top: 1080 - 600 });
        expect(keepOnScreen(10.6, 10.2, 356, 600, 1920, 1080)).toEqual({ left: 11, top: 10 });
    });
});

describe('the tab strip', () => {
    it('⭐ a tab: both faces, both names, both healths with their numbers, maximize and close; Won over the pane after a win', () => {
        const { container } = render(React.createElement(CombatKit));
        const tabs = [...container.querySelectorAll('[data-kit-combat="tabs"] [data-fight-tab]')];
        expect(tabs).toHaveLength(2);
        const hp = (tab, who) => tab.querySelector(`[data-fight-tab-hp="${who}"]`).textContent;
        expect([hp(tabs[0], 'hero'), hp(tabs[0], 'enemy')]).toEqual(['17/30', '24/40']);
        expect(tabs[0].querySelector('[data-fight-tab-enemy]').textContent).toBe('Goblin Warlord');
        expect(tabs[0].querySelector('[data-fight-tab-result]')).toBeNull();
        // The result lies over the pane, the names stay under it.
        expect(tabs[1].querySelector('[data-fight-tab-enemy]').textContent).toBe('Goblin Scout');
        expect(tabs[1].querySelector('[data-fight-tab-result]').getAttribute('data-fight-tab-result')).toBe('won');
        expect(hp(tabs[1], 'enemy')).toBe('0/25');
        for (const tab of tabs) {
            expect(tab.querySelector('[data-fight-tab-maximize]')).not.toBeNull();
            expect(tab.querySelector('[data-fight-tab-close]')).not.toBeNull();
        }
        // Its damage numbers: the hit on the enemy splashed over the enemy's face.
        const splash = tabs[0].querySelector('[data-fight-landed="enemy"]');
        expect(splash.textContent).toBe('4');
        expect(tabs[0].querySelector('[data-fight-landed="hero"]')).toBeNull();
    });

    it('draws nothing until a window is minimized', () => {
        const { container } = render(React.createElement(FightTabStrip));
        act(() => { openFightPanel('kira'); });
        expect(container.querySelector('[data-fight-tabs]')).toBeNull();
        act(() => { minimizeFightPanel('kira'); });
        expect(container.querySelector('[data-fight-tabs]')).not.toBeNull();
    });
});

describe('the minimized pane: moved, maximized, closed, reopened', () => {
    const record = (heroName) => ({
        id: 1, heroName, enemyName: 'Goblin', typeId: null, hp: { hero: { cur: 20, max: 30 }, enemy: { cur: 5, max: 12 } }, log: []
    });
    beforeEach(() => {
        fakeFights.set('kira', { current: record('Kira'), last: null });
        fakeFights.set('aela', { current: record('Aela'), last: null });
    });
    afterEach(() => fakeFights.clear());

    it('⭐ moved, it leaves the strip and stays where it was put, minimized again or reopened after a close', () => {
        openFightPanel('kira');
        minimizeFightPanel('kira');
        expect(tabPlaced(fightWindows()[0])).toBe(false);
        moveFightTab('kira', 300.4, 120.6);
        expect(fightWindows()[0]).toMatchObject({ minimized: true, tabX: 300, tabY: 121 });
        // Maximized and minimized again: the same spot.
        restoreFightPanel('kira');
        expect(isFightPanelOpen('kira')).toBe(true);
        minimizeFightPanel('kira');
        expect(fightWindows()[0]).toMatchObject({ tabX: 300, tabY: 121 });
        // Closed, then opened again by the fight's button and minimized: the same spot still.
        closeFightPanel('kira');
        expect(fightWindows()).toEqual([]);
        toggleFightPanel('kira');
        minimizeFightPanel('kira');
        expect(fightWindows()[0]).toMatchObject({ tabX: 300, tabY: 121 });
        // A hero never dragged goes to the strip.
        openFightPanel('aela');
        minimizeFightPanel('aela');
        expect(tabPlaced(fightWindows().find(w => w.heroId === 'aela'))).toBe(false);
    });

    it('⭐ a moved pane is drawn where it was put, the others stay in the strip', () => {
        const { container } = render(React.createElement(FightTabStrip));
        act(() => { openFightPanel('kira'); openFightPanel('aela'); minimizeFightPanel('kira'); minimizeFightPanel('aela'); });
        act(() => { moveFightTab('kira', 420, 64); });
        const placed = container.querySelector('[data-fight-tab-placed="kira"]');
        expect(placed).not.toBeNull();
        expect([placed.style.left, placed.style.top]).toEqual(['420px', '64px']);
        expect(container.querySelector('[data-fight-tabs] [data-fight-tab-placed]')).toBeNull();
        expect(container.querySelector('[data-fight-tab-placed="aela"]')).toBeNull();
    });

    it('⭐ dragged by the pointer in whole pixels, kept inside the mat; a drag is not a click', () => {
        const { container } = render(React.createElement(FightTabStrip));
        act(() => { openFightPanel('kira'); minimizeFightPanel('kira'); });
        const layer = container.querySelector('[data-fight-tab-layer]');
        const tab = () => container.querySelector('[data-fight-tab]');
        layer.getBoundingClientRect = () => ({ left: 0, top: 0, right: 1000, bottom: 600, width: 1000, height: 600 });
        tab().getBoundingClientRect = () => ({ left: 8, top: 500, right: 258, bottom: 590, width: 250, height: 90 });
        const open = tab().querySelector('[data-fight-tab-open]');
        act(() => {
            fireEvent.pointerDown(open, { button: 0, clientX: 100, clientY: 100 });
            fireEvent.pointerMove(document, { clientX: 400.6, clientY: -900 });
            fireEvent.pointerUp(document);
            fireEvent.click(open);
        });
        expect(fightWindows()[0]).toMatchObject({ minimized: true, tabX: 309, tabY: 0 });
        // A press that never moves is a click: it maximizes.
        const again = tab().querySelector('[data-fight-tab-open]');
        act(() => {
            fireEvent.pointerDown(again, { button: 0, clientX: 10, clientY: 10 });
            fireEvent.pointerUp(document);
            fireEvent.click(again);
        });
        expect(isFightPanelOpen('kira')).toBe(true);
    });

    it('⭐ its maximize button opens the window where it was; its close puts it away and leaves no tab', () => {
        const { container } = render(React.createElement(FightTabStrip));
        act(() => { openFightPanel('kira'); moveFightPanel('kira', 222, 111); minimizeFightPanel('kira'); });
        act(() => { fireEvent.click(container.querySelector('[data-fight-tab-maximize="kira"]')); });
        expect(fightPanelState()).toMatchObject({ heroId: 'kira', minimized: false, x: 222, y: 111 });
        expect(container.querySelector('[data-fight-tab]')).toBeNull();
        act(() => { minimizeFightPanel('kira'); });
        act(() => { fireEvent.click(container.querySelector('[data-fight-tab-close="kira"]')); });
        expect(fightWindows()).toEqual([]);
        expect(container.querySelector('[data-fight-tab]')).toBeNull();
    });
});
