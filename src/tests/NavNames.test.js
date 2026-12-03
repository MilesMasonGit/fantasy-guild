// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, renderHook, cleanup, fireEvent, act } from '@testing-library/react';
import { GameState } from '../state/GameState.js';
import { BubbleMenu } from '../ui/components/nav/BubbleMenu.jsx';
import { useUIModals } from '../ui/hooks/useUIModals.js';
import { SettingsModal } from '../ui/modals/SettingsModal.jsx';
import { resetGuidebook } from '../ui/components/limes/guidebookStore.js';
import { LIMES_TEXT } from '../systems/quests/limesText.js';

/**
 * ⭐ **The nav orbs say their names**: hovering (or focusing) an orb shows its name under it at
 * once, written as the mat writes a Token's name, riding on the orb as it pops out; at rest no name
 * shows, and no browser tooltip either.
 */

const h = React.createElement;
const ORB_NAMES = ['Guild Hall', 'Item Bank', 'Shop', 'Atlas', 'Encyclopedia', LIMES_TEXT.name, 'Settings'];
const uiWith = (open) => ({ nav: { isActive: (k) => k === open, toggle: () => {} } });
const bubbles = (c) => [...c.querySelectorAll('[data-nav-bubble]')];
const nameOf = (b) => b.querySelector('[data-nav-name]');

beforeEach(() => { GameState.initNew(); resetGuidebook(); vi.stubGlobal('__APP_VERSION__', '0.0.0-test'); });
afterEach(() => { cleanup(); resetGuidebook(); vi.unstubAllGlobals(); });

describe('⭐ a nav orb shows its name under it while hovered', () => {
    for (const side of ['left', 'right']) {
        it(`menu on the ${side}: all seven orbs, each named at once on hover and hidden otherwise`, () => {
            const { container } = render(h(BubbleMenu, { ui: uiWith(null), side, limesScreens: {} }));
            const all = bubbles(container);
            expect(all.length).toBe(7);
            expect(container.querySelector('[data-nav-name]')).toBeNull();
            all.forEach((b, i) => {
                fireEvent.pointerEnter(b);
                // At once: in the same render as the hover, with no delay to wait out.
                const name = nameOf(b);
                expect(name).not.toBeNull();
                expect(name.textContent).toBe(ORB_NAMES[i]);
                expect(name.getAttribute('data-nav-name')).toBe(ORB_NAMES[i]);
                // Only the hovered orb is named.
                expect(container.querySelectorAll('[data-nav-name]').length).toBe(1);
                fireEvent.pointerLeave(b);
                expect(nameOf(b)).toBeNull();
            });
        });
    }

    it('the name rides on the sliding orb, out of the column\'s flow, over the orb below it', () => {
        const { container } = render(h(BubbleMenu, { ui: uiWith(null), side: 'left', limesScreens: {} }));
        const b = container.querySelector('#atlas-bubble-target');
        fireEvent.pointerEnter(b);
        const name = nameOf(b);
        expect(name.parentElement.hasAttribute('data-bubble-slide')).toBe(true);
        expect(name.className.split(' ')).toEqual(expect.arrayContaining(['absolute', 'top-full', 'pointer-events-none']));
        expect(b.className.split(' ')).toContain('z-10');
        // Written as a Token's name on the mat.
        const tag = name.firstElementChild;
        expect(tag.className.split(' ')).toEqual(expect.arrayContaining(['ui-text-name', 'gi-name-backing', 'font-bold', 'text-white']));
        fireEvent.pointerLeave(b);
        expect(b.className.split(' ')).not.toContain('z-10');
    });

    it('a keyboard focus names the orb too, and a touch does not', () => {
        const { container } = render(h(BubbleMenu, { ui: uiWith(null), side: 'right', limesScreens: {} }));
        const b = container.querySelector('#shop-bubble-target');
        act(() => { b.querySelector('button').focus(); });
        expect(nameOf(b)?.textContent).toBe('Shop');
        act(() => { b.querySelector('button').blur(); });
        expect(nameOf(b)).toBeNull();
        fireEvent.pointerEnter(b, { pointerType: 'touch' });
        expect(nameOf(b)).toBeNull();
    });

    it('the selected orb is named only while hovered, like the others', () => {
        const { container } = render(h(BubbleMenu, { ui: uiWith('bank'), side: 'left', limesScreens: {} }));
        const bank = container.querySelector('#bank-bubble-target');
        expect(nameOf(bank)).toBeNull();
        fireEvent.pointerEnter(bank);
        expect(nameOf(bank).textContent).toBe('Item Bank');
    });

    it('no orb carries a browser tooltip', () => {
        const { container } = render(h(BubbleMenu, { ui: uiWith(null), side: 'left', limesScreens: {} }));
        expect(container.querySelector('[title]')).toBeNull();
        for (const b of bubbles(container)) expect(b.querySelector('button').getAttribute('aria-label')).toBeTruthy();
    });
});

describe('⭐ the names still show with Settings open beside the nav', () => {
    for (const side of ['left', 'right']) {
        it(`menu on the ${side}`, () => {
            const { result } = renderHook(useUIModals);
            act(() => { result.current.nav.toggle('settings'); });
            const ui = result.current;
            expect(ui.settings.isOpen).toBe(true);
            render(h(React.Fragment, null,
                h(BubbleMenu, { ui, side, limesScreens: {} }),
                h(SettingsModal, { isOpen: true, onClose: () => {} })));
            expect(document.querySelector('[data-settings-tab]')).not.toBeNull();
            const all = bubbles(document);
            expect(all.length).toBe(7);
            all.forEach((b, i) => {
                fireEvent.pointerEnter(b);
                expect(nameOf(b)?.textContent).toBe(ORB_NAMES[i]);
                fireEvent.pointerLeave(b);
            });
        });
    }
});
