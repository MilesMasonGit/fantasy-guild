// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createElement } from 'react';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import * as Banners from '../systems/notifications/banners.js';
import { BannerStack, LEAVE_MS, BANNER_WIDTH_PX } from '../ui/components/notifications/BannerStack.jsx';
import { wholeBannersFit } from '../ui/components/notifications/bannerCorner.js';
import { STUB_COLUMN_TOP_PX, BANNER_CORNER_TOP_PX, STUB_PX } from '../ui/components/notifications/stubGeometry.js';

/**
 * The guild's banners at the top centre: a place settled, a Hall star bought, an event arriving or
 * leaving. They pop up, leave by themselves and keep no history; a problem stays until clicked or
 * fixed. Only whole ones show, with a "+N more" for the rest. A banner about a hero is never here.
 */

const upgrade = (name) => ({ kind: 'upgrade', parts: { upgrades: [name], detail: 'more' } });
const settled = (name) => ({ kind: 'settled', parts: { places: [name] } });
const knockout = (name) => ({ kind: 'knockout', parts: { heroes: [name], lost: [] }, subjects: [{ type: 'hero', id: name }] });
const bankFull = () => ({ kind: 'bankFull', parts: { items: ['Oak Log'], itemIds: ['oak_log'] } });

const listed = (c) => [...c.querySelectorAll('[data-banner]')].filter(b => b.dataset.bannerLeaving !== 'true');

beforeEach(() => {
    vi.useFakeTimers();
    Banners.reset();
});
afterEach(() => {
    cleanup();
    Banners.reset();
    vi.useRealTimers();
});

describe('the rules, pure', () => {
    it('shows only whole banners, the "+N more" row taking its room, and always at least one', () => {
        const bottoms = [100, 200, 300, 400];
        expect(wholeBannersFit(bottoms, 400, 24)).toBe(4);
        expect(wholeBannersFit(bottoms, 399, 24)).toBe(3);
        expect(wholeBannersFit(bottoms, 320, 24)).toBe(2);
        expect(wholeBannersFit(bottoms, 50, 24)).toBe(1);
        expect(wholeBannersFit([], 50, 24)).toBe(0);
    });
});

describe('the stack on screen', () => {
    it('stands at the top, centred in whole pixels, above the item stubs, with no show/hide icon', () => {
        expect(STUB_COLUMN_TOP_PX).toBeGreaterThanOrEqual(BANNER_CORNER_TOP_PX + STUB_PX);
        const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1301);
        try {
            Banners.push(settled('Mossy Hollow'));
            const view = render(createElement(BannerStack));
            const stack = view.container.querySelector('[data-banners="top"]');
            expect(stack.style.top).toBe(`${BANNER_CORNER_TOP_PX}px`);
            expect(stack.style.left).toBe(`${Math.floor((1301 - BANNER_WIDTH_PX) / 2)}px`);
            expect(view.container.querySelector('[data-banner-corner]')).toBeNull();
        } finally {
            width.mockRestore();
        }
    });

    it('lists the guild banners up, newest first; never a banner about a hero', () => {
        for (const n of ['A', 'B', 'C']) Banners.push(upgrade(n));
        Banners.push(knockout('Aela'));
        const view = render(createElement(BannerStack));
        expect(listed(view.container).map(b => b.dataset.banner)).toEqual(['upgrade', 'upgrade', 'upgrade']);
        expect(listed(view.container)[0].textContent).toContain('C');
        expect(view.container.querySelector('[data-banner="knockout"]')).toBeNull();
    });

    it('with room for two of five, two show and a "+3 more" row says the rest wait', () => {
        const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(100);
        const top = vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function () {
            const slot = this.closest('[data-banner-slot]');
            return slot ? [...this.parentElement.children].indexOf(slot) * 104 : 0;
        });
        const client = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function () {
            return this.hasAttribute('data-banners-clip') ? 250 + 16 : 0;
        });
        try {
            for (const n of ['A', 'B', 'C', 'D', 'E']) Banners.push(upgrade(n));
            const view = render(createElement(BannerStack));
            const all = [...view.container.querySelectorAll('[data-banner]')];
            expect(all.filter(b => b.dataset.bannerWaiting !== 'true')).toHaveLength(2);
            expect(view.container.querySelector('[data-banners-waiting]').textContent).toBe('+3 more');
        } finally {
            height.mockRestore();
            top.mockRestore();
            client.mockRestore();
        }
    });

    it('a milestone pops up, leaves by itself a few seconds later, lifting away, and keeps no history', () => {
        Banners.push(settled('Mossy Hollow'));
        const view = render(createElement(BannerStack));
        expect(listed(view.container)).toHaveLength(1);
        expect(listed(view.container)[0].className).toContain('gi-banner');
        act(() => { vi.advanceTimersByTime(Banners.UP_MS); });
        expect(Banners.getAll()).toEqual([]);
        const going = view.container.querySelector('[data-banner-leaving="true"]');
        expect(going).not.toBeNull();
        act(() => { vi.advanceTimersByTime(LEAVE_MS); });
        expect(view.container.querySelector('[data-banner]')).toBeNull();
    });

    it('hovering one keeps it up; it leaves a moment after the pointer does', () => {
        Banners.push(settled('Mossy Hollow'));
        const view = render(createElement(BannerStack));
        fireEvent.mouseEnter(listed(view.container)[0]);
        act(() => { vi.advanceTimersByTime(Banners.UP_MS * 3); });
        expect(listed(view.container)).toHaveLength(1);
        fireEvent.mouseLeave(listed(view.container)[0]);
        act(() => { vi.advanceTimersByTime(Banners.LINGER_MS - 1); });
        expect(Banners.getAll()).toHaveLength(1);
        act(() => { vi.advanceTimersByTime(1); });
        expect(Banners.getAll()).toEqual([]);
    });

    it('a problem stays until clicked; a click sends any banner away', () => {
        Banners.push(bankFull());
        Banners.push(upgrade('A'));
        const view = render(createElement(BannerStack));
        act(() => { vi.advanceTimersByTime(Banners.UP_MS * 4); });
        expect(Banners.getAll().map(b => b.kind)).toEqual(['bankFull']);
        fireEvent.click(listed(view.container)[0]);
        expect(Banners.getAll()).toEqual([]);
        act(() => { vi.advanceTimersByTime(LEAVE_MS); });
        expect(view.container.querySelector('[data-banner]')).toBeNull();
    });

    it('wears a gradient face, gold for a milestone and red for a problem', () => {
        Banners.push(bankFull());
        Banners.push(upgrade('A'));
        const view = render(createElement(BannerStack));
        const faces = [...view.container.querySelectorAll('[data-banner-face]')].map(f => [f.dataset.bannerFace, f.className.includes('gi-banner-face')]);
        expect(faces).toEqual([['milestone', true], ['problem', true]]);
    });
});
