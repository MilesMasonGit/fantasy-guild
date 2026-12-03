// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { BubbleMenu, BUBBLE_TUCK_CLS } from '../ui/components/nav/BubbleMenu.jsx';

afterEach(cleanup);

/**
 * ⭐ **The navigation bar tucks in** (brief 1060 N1, T-838): the bubbles rest against the screen's
 * edge and pop out one at a time to their place on hover; a selected one stays out. jsdom draws no
 * hover, so the rule is read from the classes; the slide was looked at in the running game.
 */

const uiWith = (open) => ({ nav: { isActive: (k) => k === open, toggle: () => {} } });
const bubbles = (c) => [...c.querySelectorAll('[data-nav-bubble]')];
const slide = (b) => b.querySelector('[data-bubble-slide]');

describe('⭐ the nav bubbles tuck in against the screen\'s edge', () => {
    for (const side of ['left', 'right']) {
        it(`on the ${side}, every bubble rests tucked toward the ${side} edge and pops out while hovered or focused`, () => {
            const { container } = render(React.createElement(BubbleMenu, { ui: uiWith(null), side }));
            const all = bubbles(container);
            expect(all.length).toBe(7);
            for (const b of all) {
                expect(b.getAttribute('data-nav-bubble')).toBe('tucked');
                const cls = slide(b).className.split(' ');
                expect(cls).toContain(BUBBLE_TUCK_CLS[side]);
                expect(cls).not.toContain(BUBBLE_TUCK_CLS[side === 'left' ? 'right' : 'left']);
                // No mat measured here: it pops out to its box's place. With a mat, it reaches just
                // onto it (`MatEdgesLineUp.test.js`).
                expect(cls).toEqual(expect.arrayContaining(['group-hover:translate-x-0', 'group-focus-within:translate-x-0']));
                // The hover belongs to the bubble's still box, which reaches to the screen's edge.
                expect(b.className.split(' ')).toContain('group');
                expect(b.className).toContain(side === 'left' ? 'before:-left-3' : 'before:-right-3');
                // The orb itself is inside the slide.
                expect(slide(b).querySelector('button[data-alpha-circle]')).not.toBeNull();
            }
        });
    }

    it('the tuck moves the orb back by the column\'s padding and the picture\'s see-through rim', () => {
        expect(BUBBLE_TUCK_CLS.left).toBe('-translate-x-[calc(12px+2*var(--px))]');
        expect(BUBBLE_TUCK_CLS.right).toBe('translate-x-[calc(12px+2*var(--px))]');
        const menu = render(React.createElement(BubbleMenu, { ui: uiWith(null) })).container.querySelector('nav');
        expect(menu.className).toMatch(/(^| )px-3( |$)/);
    });

    it('⭐ the selected bubble stays out; the others stay tucked', () => {
        const { container } = render(React.createElement(BubbleMenu, { ui: uiWith('bank') }));
        const bank = container.querySelector('#bank-bubble-target');
        expect(bank.getAttribute('data-nav-bubble')).toBe('out');
        expect(slide(bank).className).not.toContain('translate-x-[calc');
        const others = bubbles(container).filter(b => b !== bank);
        expect(others.length).toBe(6);
        for (const b of others) expect(b.getAttribute('data-nav-bubble')).toBe('tucked');
    });
});
