// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { render, cleanup, fireEvent } from '@testing-library/react';
import {
    ScrollingName, scrollPlan, SCROLL_PX_PER_S, SCROLL_BACK_PX_PER_S, SCROLL_HOLD_START_MS, SCROLL_HOLD_END_MS
} from '../ui/components/base/ScrollingName.jsx';
import { EntityRibbon } from '../ui/components/base/EntityRibbon.jsx';

/**
 * Cut names scroll on hover instead of a tooltip (owner, 11 Dec): the shared piece slides a cut
 * name to its end only while hovered and only when cut; the converted titles carry no tooltip of
 * their own; the hovers kept after the last pass are gone.
 */
const h = React.createElement;
const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(SRC, rel), 'utf8');

/** jsdom lays nothing out: give the box a room and a text width, and record any animation. */
function sized(box, { room, text }) {
    Object.defineProperty(box, 'clientWidth', { configurable: true, get: () => room });
    Object.defineProperty(box, 'scrollWidth', { configurable: true, get: () => Math.max(room, text) });
    const inner = box.querySelector('[data-scroll-name-text]');
    const anim = { cancel: vi.fn() };
    inner.animate = vi.fn(() => anim);
    return { inner, anim };
}

function lessMotion(on) {
    const prior = window.matchMedia;
    window.matchMedia = (q) => ({ matches: on && q.includes('prefers-reduced-motion'), media: q, addEventListener() {}, removeEventListener() {} });
    return () => { window.matchMedia = prior; };
}

afterEach(() => cleanup());

describe('⭐ the shared scrolling name', () => {
    it('at rest it is cut with an ellipsis on one line', () => {
        const { container } = render(h(ScrollingName, { 'data-x': '' }, 'A Very Long Name'));
        const box = container.querySelector('[data-x]');
        expect(box.className).toMatch(/whitespace-nowrap/);
        expect(box.className).toMatch(/overflow-hidden/);
        expect(box.className).toMatch(/text-ellipsis/);
        expect(box.getAttribute('data-tip')).toBeNull();
        expect(box.querySelector('[data-scroll-name-text]').textContent).toBe('A Very Long Name');
    });

    it('a cut name slides while hovered, and stops and returns when the pointer leaves', () => {
        const restore = lessMotion(false);
        try {
            const { container } = render(h(ScrollingName, { 'data-x': '' }, 'A Very Long Name'));
            const box = container.querySelector('[data-x]');
            const { inner, anim } = sized(box, { room: 100, text: 160 });
            fireEvent.pointerEnter(box);
            expect(inner.animate).toHaveBeenCalledTimes(1);
            const [keyframes, timing] = inner.animate.mock.calls[0];
            expect(timing.iterations).toBe(Infinity);
            expect(keyframes[2].transform).toBe('translateX(-60px)');
            expect(box.getAttribute('data-scroll-name')).toBe('moving');
            expect(box.style.textOverflow).toBe('clip');
            fireEvent.pointerLeave(box);
            expect(anim.cancel).toHaveBeenCalled();
            expect(box.hasAttribute('data-scroll-name')).toBe(false);
            expect(box.style.textOverflow).toBe('');
            expect(inner.style.transform).toBe('');
        } finally {
            restore();
        }
    });

    it('a name that fits never moves', () => {
        const restore = lessMotion(false);
        try {
            const { container } = render(h(ScrollingName, { 'data-x': '' }, 'Short'));
            const box = container.querySelector('[data-x]');
            const { inner } = sized(box, { room: 100, text: 60 });
            fireEvent.pointerEnter(box);
            expect(inner.animate).not.toHaveBeenCalled();
            expect(box.hasAttribute('data-scroll-name')).toBe(false);
            expect(inner.style.transform).toBe('');
        } finally {
            restore();
        }
    });

    it('with less motion asked for, the hover shows the end at once, without sliding', () => {
        const restore = lessMotion(true);
        try {
            const { container } = render(h(ScrollingName, { 'data-x': '' }, 'A Very Long Name'));
            const box = container.querySelector('[data-x]');
            const { inner } = sized(box, { room: 100, text: 160 });
            fireEvent.pointerEnter(box);
            expect(inner.animate).not.toHaveBeenCalled();
            expect(box.getAttribute('data-scroll-name')).toBe('still');
            expect(inner.style.transform).toBe('translateX(-60px)');
            fireEvent.pointerLeave(box);
            expect(inner.style.transform).toBe('');
        } finally {
            restore();
        }
    });

    it('hoverOn: the row it titles starts it, not only the text', () => {
        const restore = lessMotion(false);
        try {
            const { container } = render(h('div', { 'data-row': '' }, h('i', { 'data-other': '' }, 'x'), h(ScrollingName, { hoverOn: '[data-row]', 'data-x': '' }, 'A Very Long Name')));
            const box = container.querySelector('[data-x]');
            const { inner } = sized(box, { room: 100, text: 160 });
            fireEvent.pointerEnter(container.querySelector('[data-row]'));
            expect(inner.animate).toHaveBeenCalledTimes(1);
        } finally {
            restore();
        }
    });

    it('the slide: whole-pixel steps, slow out and quicker back, holding at each end', () => {
        expect(scrollPlan(0)).toBeNull();
        expect(scrollPlan(-3)).toBeNull();
        const plan = scrollPlan(59.2);
        expect(plan.duration).toBeCloseTo(SCROLL_HOLD_START_MS + 2000 + SCROLL_HOLD_END_MS + 500, 6);
        expect(plan.keyframes.map(k => k.transform)).toEqual(['translateX(0px)', 'translateX(0px)', 'translateX(-60px)', 'translateX(-60px)', 'translateX(0px)']);
        expect(plan.keyframes[1].easing).toBe('steps(60, end)');
        expect(plan.keyframes[3].easing).toBe('steps(60, end)');
        expect(SCROLL_PX_PER_S).toBeLessThan(SCROLL_BACK_PX_PER_S);
        expect(SCROLL_PX_PER_S).toBeLessThanOrEqual(40);
    });

    it('an item bar that cuts its name (wrap off) scrolls it on the bar\'s hover; one that wraps does not', () => {
        const restore = lessMotion(false);
        try {
            const { container } = render(h('div', null,
                h(EntityRibbon, { name: 'An Extremely Long Item Name', id: 'x', 'data-cut': '' }),
                h(EntityRibbon, { name: 'An Extremely Long Item Name', id: 'y', wrap: true, 'data-wrap': '' })));
            const cut = container.querySelector('[data-cut] [data-item-bar-name]');
            expect(cut.hasAttribute('data-scroll-name-box')).toBe(true);
            expect(container.querySelector('[data-wrap] [data-scroll-name-box]')).toBeNull();
            const { inner } = sized(cut, { room: 80, text: 200 });
            fireEvent.pointerEnter(container.querySelector('[data-cut]'));
            expect(inner.animate).toHaveBeenCalledTimes(1);
        } finally {
            restore();
        }
    });
});

describe('⭐ the cut titles carry no name tooltip: they scroll', () => {
    it.each([
        ['ui/components/board/TokenCard.jsx'],
        ['ui/components/board/RecipeSelector.jsx'],
        ['ui/components/board/TargetSelector.jsx']
    ])('%s: its card titles are scrolling names, with no data-tip', (file) => {
        const src = read(file);
        expect(src).toMatch(/<ScrollingName[^>]*data-card-title/);
        expect(src).not.toMatch(/data-card-title[^>]*data-tip/);
        expect(src).not.toMatch(/data-tip=\{`\$\{name\}/);
    });

    it('the Load slots\' guild names scroll on the slot\'s hover', () => {
        expect(read('ui/modals/SlotSelectionModal.jsx')).toMatch(/<ScrollingName[^>]*hoverOn="\[data-save-slot\]"/);
    });

    it('the Atlas panel\'s place name is one scrolling line, never broken mid-word', () => {
        const src = read('ui/components/atlas/WorldDrawer.jsx');
        expect(src).toMatch(/<ScrollingName as="h2" data-world-name data-panel-title className=\{cn\('m-0 font-pixel', PANEL_TITLE_CLASS\)\}>/);
        expect(src).not.toMatch(/data-world-name[^>]*break-words/);
        expect(src).not.toMatch(/data-world-name[^>]*data-tip/);
    });
});

describe('⭐ the hovers kept after the last pass are gone', () => {
    it('a needed tool on the Token card has no sentence', () => {
        const src = read('ui/components/board/TokenCard.jsx');
        expect(src).not.toMatch(/toolInHand|toolNearby/);
    });

    it('a fish row has no catch line', () => {
        expect(read('ui/components/board/TokenCard.jsx')).not.toMatch(/fishTip|fishing\.card\.tip/);
    });

    it('the coin count has no sentence', () => {
        expect(read('ui/components/board/MatCoinCount.jsx')).not.toMatch(/coinsTip|title=/);
    });

    it('a recipe ingredient has no Encyclopedia hint on hover; its click still opens the page', () => {
        const src = read('ui/components/board/RecipeList.jsx');
        expect(src).not.toMatch(/note=\{onLookUp/);
        expect(src).not.toMatch(/ingredientBack/);
        expect(src).toMatch(/onClick=\{onLookUp \? \(e\) => \{ e\.stopPropagation\(\); onLookUp\(input\.itemId\); \}/);
    });

    it('their words are gone from the text file', () => {
        const en = JSON.parse(read('i18n/en.json'));
        expect(en.matTopBar.coinsTip).toBeUndefined();
        expect(en.tokenCardView.toolInHand).toBeUndefined();
        expect(en.tokenCardView.toolNearby).toBeUndefined();
        expect(en.fishing.card.tip).toBeUndefined();
        expect(en.fishing.card.tipOut).toBeUndefined();
        expect(en.fishing.card.tipLure).toBeUndefined();
        expect(en.encyclopedia.ingredientBack).toBeUndefined();
    });
});
