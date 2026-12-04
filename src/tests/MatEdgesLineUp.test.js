// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act } from '@testing-library/react';

vi.mock('../ui/components/board/MatBoard.jsx', () => ({ MatBoard: () => null }));

import { DeckDndProvider } from '../ui/dnd/DndKit.jsx';
import { Board, MAT_FIT_BOX_STYLE } from '../ui/components/board/Board.jsx';
import {
    setLiveMatEdges, getLiveMatEdges, resetLiveMatEdgesForTests
} from '../ui/components/board/MatFitContext.jsx';
import { MatControls, controlsShiftPx } from '../ui/components/board/MatControls.jsx';
import { BubbleMenu } from '../ui/components/nav/BubbleMenu.jsx';
import { ORB_MAT_OVERLAP_PX, ORB_POP_CLS, orbReachPx, BUBBLE_TUCK_CLS, MAT_COLUMN_REACH_CLS } from '../ui/components/nav/Bubble.jsx';

/**
 * ⭐ **What lines up with the mat's edges** (brief 1150 F5): the Controls start under the mat's
 * drawn left edge wherever the mat is centred, and a hovered nav orb reaches just onto that edge.
 * A mat narrower than its column (a window wider than the mat's shape, as the maximised window at
 * 125 % is) is centred in it, so its left edge is not the column's: the gap is measured, never a
 * constant. Measured in the running game at 1280x720, 1536x824 (1920x1080 at 125 %), 1600x1000,
 * 1920x1080 and 2560x1440.
 */

const h = React.createElement;
const realOffsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');

/** Every element's box, by a test's rule (jsdom lays nothing out). */
function boxes(rule) {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
        const r = rule(this) || { left: 0, width: 0 };
        return { left: r.left, right: r.left + r.width, width: r.width, top: 0, bottom: 0, height: 0, x: r.left, y: 0 };
    });
}

beforeEach(() => resetLiveMatEdgesForTests());
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    if (realOffsetWidth) Object.defineProperty(HTMLElement.prototype, 'offsetWidth', realOffsetWidth);
    resetLiveMatEdgesForTests();
});

describe('the mat reports its drawn edges', () => {
    it('Board reports where its footprint is drawn on screen', () => {
        boxes(el => (el.hasAttribute('data-mat-footprint') ? { left: 188.5, width: 1267.2 } : null));
        render(h(DeckDndProvider, null, h(Board)));
        expect(getLiveMatEdges()).toEqual({ left: 188.5, right: 188.5 + 1267.2 });
    });

    it('takes only real edges, and a repeat changes nothing', () => {
        setLiveMatEdges(100, 900);
        const first = getLiveMatEdges();
        setLiveMatEdges(100, 900);
        expect(getLiveMatEdges()).toBe(first);
        setLiveMatEdges(NaN, 900);
        setLiveMatEdges(500, 400);
        expect(getLiveMatEdges()).toBe(first);
    });
});

describe('⭐ the Controls start under the mat\'s left edge', () => {
    it('step in by the gap between the screen\'s foot and the mat, never back past the foot\'s start', () => {
        // The maximised window at 125 %: the mat centred, 68.5 px right of the foot's start.
        expect(controlsShiftPx(188.5, 120)).toBe(69);
        expect(controlsShiftPx(156.5, 152)).toBe(5);
        // The mat reaching under the bubbles' column (1600 x 1000): the button stays at the foot's start.
        expect(controlsShiftPx(140.5, 152)).toBe(0);
        expect(controlsShiftPx(undefined, 152)).toBe(0);
    });

    it('⭐ rendered, the button moves with the mat\'s reported edge', () => {
        boxes(el => (el.hasAttribute('data-test-foot') ? { left: 120, width: 1416 } : null));
        const { container } = render(h('div', { 'data-test-foot': '' }, h(MatControls)));
        const controls = container.querySelector('[data-mat-controls]');
        // Until the mat is measured, at the foot's start.
        expect(controls.style.marginLeft).toBe('');
        act(() => setLiveMatEdges(188.5, 1455.7));
        expect(controls.getAttribute('data-shift')).toBe('69');
        expect(controls.style.marginLeft).toBe('69px');
        act(() => setLiveMatEdges(100, 1500));
        expect(controls.style.marginLeft).toBe('');
    });
});

describe('⭐ a hovered nav orb reaches just onto the mat', () => {
    it(`its edge lands ${ORB_MAT_OVERLAP_PX} px onto the mat on either side`, () => {
        expect(ORB_MAT_OVERLAP_PX).toBe(8);
        // A 96 px orb in a box at 12..108; the mat from 188.5.
        expect(orbReachPx({ side: 'left', boxLeft: 12, boxWidth: 96, orbWidth: 96, matLeft: 188.5, matRight: 1455.7 })).toBe(89);
        expect(12 + 96 + 89).toBe(Math.round(188.5 + ORB_MAT_OVERLAP_PX));
        // On the right, toward the mat's right edge: a slide to the left.
        expect(orbReachPx({ side: 'right', boxLeft: 1500, boxWidth: 96, orbWidth: 96, matLeft: 80, matRight: 1400 })).toBe(-108);
        // A mat already under the orb's place: it slides back, not on.
        expect(orbReachPx({ side: 'left', boxLeft: 12, boxWidth: 128, orbWidth: 128, matLeft: 100, matRight: 900 })).toBe(-32);
    });

    for (const side of ['left', 'right']) {
        it(`⭐ on the ${side}, all seven orbs, Limes's included, pop out to the measured reach; the selected one stays there`, () => {
            boxes(el => (el.hasAttribute('data-nav-bubble') ? { left: side === 'left' ? 12 : 1424, width: 128 } : null));
            Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
                configurable: true,
                get() { return this.hasAttribute('data-alpha-circle') ? 128 : 0; }
            });
            setLiveMatEdges(156.5, 1403.7);
            const ui = { nav: { isActive: (k) => k === 'bank', toggle: () => {} } };
            const { container } = render(h(BubbleMenu, { ui, side }));
            const all = [...container.querySelectorAll('[data-nav-bubble]')];
            expect(all).toHaveLength(7);
            const reach = side === 'left' ? Math.round(156.5 + 8 - 140) : Math.round(1403.7 - 8 - 1424);
            for (const b of all) {
                const slide = b.querySelector('[data-bubble-slide]');
                expect(b.getAttribute('data-orb-reach')).toBe(String(reach));
                expect(slide.style.getPropertyValue('--orb-reach')).toBe(`${reach}px`);
                expect(slide.style.getPropertyValue('--orb-bridge')).toBe(`${Math.abs(reach)}px`);
                const cls = slide.className.split(' ');
                expect(cls).toEqual(expect.arrayContaining(ORB_POP_CLS[side].hover.split(' ')));
                expect(cls).not.toContain('group-hover:translate-x-0');
                // The strip behind the slid orb keeps the hover while the pointer follows it.
                expect(cls).toContain(side === 'left' ? 'after:right-full' : 'after:left-full');
                if (b.id === 'bank-bubble-target') expect(cls).toContain(ORB_POP_CLS[side].out);
                else expect(cls).not.toContain(ORB_POP_CLS[side].out);
            }
            expect(container.querySelector('[data-nav-limes] [data-bubble-slide]')).not.toBeNull();
        });
    }

    it('⭐ the mat\'s column reaches under a left menu to the resting orbs\' drawn edge, so the wood beside them matches the screen\'s other edge', () => {
        // The tuck slides a resting orb back by the menu's padding and 2 art pixels, and its picture has a
        // 2-art-pixel see-through rim: its drawn edge is the menu's padding twice and 4 art pixels in from
        // the menu's own edge, at each of the three art pixel sizes (`--px` 2, 4 and 3 px).
        expect(BUBBLE_TUCK_CLS.left).toBe('-translate-x-[calc(12px+2*var(--px))]');
        // Past the padding: the tuck's 12 px and 2 art pixels, and the rim's 2 art pixels.
        const reach = { base: 12 + 4 * 2, md: 12 + 4 * 4, short: 12 + 4 * 3 };
        expect(MAT_COLUMN_REACH_CLS.left.split(' ')).toEqual([
            `[--mat-reach:${reach.base}px]`, `md:[--mat-reach:${reach.md}px]`, `md:[@media(max-height:900px)]:[--mat-reach:${reach.short}px]`,
            'ml-[calc(-12px-var(--mat-reach))]'
        ]);
        // On the right the banner corner and the stubs share the menu's edge: only its padding.
        expect(MAT_COLUMN_REACH_CLS.right).toBe('-mr-3');
        // At the owner's window (1920 x 1017, 128 px orbs): the menu 152 px wide, the orbs drawn to 112,
        // the column from there, a 1768 px mat centred in its 1808: 20 px of wood each side, and a hovered
        // orb slides 28 px to land 8 px on the mat.
        const matLeft = 112 + (1808 - 1768) / 2;
        expect([matLeft - 112, 1920 - (matLeft + 1768)]).toEqual([20, 20]);
        expect(orbReachPx({ side: 'left', boxLeft: 12, boxWidth: 128, orbWidth: 128, matLeft, matRight: matLeft + 1768 })).toBe(0);
    });

    it('⭐ the mat is fitted to its column less the reach, centred: the reach moves it over, never grows it', () => {
        expect(MAT_FIT_BOX_STYLE).toEqual({ width: 'calc(100% - var(--mat-reach, 0px))', marginLeft: 'calc(var(--mat-reach, 0px) / 2)' });
        const { container } = render(h(DeckDndProvider, null, h(Board)));
        const box = container.querySelector('[data-mat-footprint]').parentElement;
        expect(box.style.width).toBe('calc(100% - var(--mat-reach, 0px))');
        expect(box.style.marginLeft).toBe('calc(var(--mat-reach, 0px) / 2)');
    });

    it('⭐ the menu\'s own box lets the pointer through to the mat under it; only the bubbles take it', () => {
        Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get() { return 0; } });
        const ui = { nav: { isActive: () => false, toggle: () => {} } };
        const { container } = render(h(BubbleMenu, { ui, side: 'left' }));
        const nav = container.querySelector('nav[data-bubble-menu-side]');
        expect(nav.className.split(' ')).toContain('pointer-events-none');
        expect(nav.className.split(' ')).not.toContain('pointer-events-auto');
        const bubbles = [...container.querySelectorAll('[data-nav-bubble]')];
        expect(bubbles).toHaveLength(7);
        for (const b of bubbles) expect(b.className.split(' ')).toContain('pointer-events-auto');
    });

    it('the pop-out adds the picture\'s see-through rim, toward the mat', () => {
        expect(ORB_POP_CLS.left.out).toBe('translate-x-[calc(var(--orb-reach)+2*var(--px))]');
        expect(ORB_POP_CLS.right.out).toBe('translate-x-[calc(var(--orb-reach)-2*var(--px))]');
    });
});
