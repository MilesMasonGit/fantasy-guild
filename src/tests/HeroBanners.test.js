// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createElement } from 'react';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import * as Banners from '../systems/notifications/banners.js';
import { HeroBannerLayer, HERO_COLUMN_SHOWN } from '../ui/components/notifications/HeroBannerLayer.jsx';
import { BannerStack, LEAVE_MS } from '../ui/components/notifications/BannerStack.jsx';
import {
    placeHeroColumns, nudgedLeft, HERO_BANNER_WIDTH_PX as W, HERO_BANNER_EDGE_PX as EDGE, HERO_BANNER_GAP_PX as GAP
} from '../ui/components/notifications/heroBannerPlace.js';

/**
 * A banner about a hero rises from under that hero's figure in the hero bar, stands over the mat
 * above that hero (never cut off at the screen's sides), stays a few seconds and sinks back. It
 * stays that hero's, to be brought back up from the hero's level-up bubble.
 */

const knockout = (id, name = id) => ({ kind: 'knockout', parts: { heroes: [name], lost: [] }, subjects: [{ type: 'hero', id }] });
const joined = (id, name = id) => ({ kind: 'hero', parts: { heroes: [name] }, subjects: [{ type: 'hero', id }] });
const settled = () => ({ kind: 'settled', parts: { places: ['Mossy Hollow'] } });

beforeEach(() => {
    vi.useFakeTimers();
    Banners.reset();
});
afterEach(() => {
    cleanup();
    Banners.reset();
    vi.useRealTimers();
    document.body.innerHTML = '';
});

describe('the store: a hero banner rises, stays, sinks into its hero\'s list', () => {
    it('is up at once, sinks after a few seconds and stays in the list as that hero\'s', () => {
        Banners.push(knockout('h1'));
        expect(Banners.getView().heroes.get('h1')).toHaveLength(1);
        expect(Banners.getView().top).toEqual([]);
        act(() => { vi.advanceTimersByTime(Banners.UP_MS - 1); });
        expect(Banners.getView().heroes.get('h1')).toHaveLength(1);
        act(() => { vi.advanceTimersByTime(1); });
        expect(Banners.getView().heroes.has('h1')).toBe(false);
        expect(Banners.heroBanners('h1').map(b => [b.kind, b.up])).toEqual([['knockout', false]]);
    });

    it('a guild milestone leaves the list altogether: no history', () => {
        Banners.push(settled());
        act(() => { vi.advanceTimersByTime(Banners.UP_MS); });
        expect(Banners.getAll()).toEqual([]);
    });

    it('hover holds one up; a click clears it', () => {
        const id = Banners.push(knockout('h1'));
        Banners.hold(id, true);
        act(() => { vi.advanceTimersByTime(Banners.UP_MS * 5); });
        expect(Banners.getView().heroes.get('h1')).toHaveLength(1);
        Banners.hold(id, false);
        act(() => { vi.advanceTimersByTime(Banners.LINGER_MS); });
        expect(Banners.getView().heroes.has('h1')).toBe(false);
        Banners.dismiss(id);
        expect(Banners.heroBanners('h1')).toEqual([]);
    });

    it('recalled, all of a hero\'s banners stand up until cleared; another hero\'s are untouched', () => {
        Banners.push(knockout('h1'));
        Banners.push(joined('h1'));
        Banners.push(knockout('h2'));
        act(() => { vi.advanceTimersByTime(Banners.UP_MS); });
        expect(Banners.recallHero('h1')).toBe(2);
        act(() => { vi.advanceTimersByTime(Banners.UP_MS * 10); });
        expect(Banners.getView().heroes.get('h1')).toHaveLength(2);
        expect(Banners.getView().heroes.has('h2')).toBe(false);
        Banners.clearHero('h1');
        expect(Banners.heroBanners('h1')).toEqual([]);
        expect(Banners.heroBanners('h2')).toHaveLength(1);
    });

    it('put back silently (a load), a hero banner waits sunk, with no sound', () => {
        const sound = vi.fn();
        Banners.setOnShow(sound);
        try {
            Banners.push(knockout('h1'), { silent: true });
            expect(Banners.heroBanners('h1').map(b => b.up)).toEqual([false]);
            expect(sound).not.toHaveBeenCalled();
        } finally {
            Banners.setOnShow(null);
        }
    });
});

describe('placing a column: above its hero, nudged inside the sides, lifted over a neighbour', () => {
    it('centres on its hero, in whole pixels, standing on the hero\'s things', () => {
        const at = placeHeroColumns([{ heroId: 'a', centreX: 800.5, baseline: 60.4, height: 80 }], { boxWidth: 1600 });
        expect(at.get('a')).toEqual({ left: Math.round(800.5 - W / 2), bottom: 60, height: 80 });
    });

    it('a hero at either end of the bar gets a column nudged inward, never cut off', () => {
        expect(nudgedLeft(20, W, 1600)).toBe(EDGE);
        expect(nudgedLeft(1590, W, 1600)).toBe(1600 - W - EDGE);
        const at = placeHeroColumns([
            { heroId: 'first', centreX: 30, baseline: 50, height: 70 },
            { heroId: 'last', centreX: 1580, baseline: 50, height: 70 }
        ], { boxWidth: 1600 });
        expect(at.get('first').left).toBe(EDGE);
        expect(at.get('last').left + W).toBe(1600 - EDGE);
    });

    it('a box narrower than a banner centres it rather than pushing it off', () => {
        expect(nudgedLeft(100, W, W + 4)).toBe(2);
    });

    it('two neighbours: the second stands above the first instead of covering it', () => {
        const at = placeHeroColumns([
            { heroId: 'b', centreX: 960, baseline: 50, height: 70 },
            { heroId: 'a', centreX: 800, baseline: 50, height: 70 }
        ], { boxWidth: 1920 });
        expect(at.get('a').bottom).toBe(50);
        expect(at.get('b').bottom).toBe(50 + 70 + GAP);
        // Far apart, both stand on their own heroes.
        const apart = placeHeroColumns([
            { heroId: 'a', centreX: 300, baseline: 50, height: 70 },
            { heroId: 'b', centreX: 1500, baseline: 50, height: 70 }
        ], { boxWidth: 1920 });
        expect([apart.get('a').bottom, apart.get('b').bottom]).toEqual([50, 50]);
    });
});

/** A hero bar of `ids` in the document, each slot 160 px wide from `x0`, the strip at 900 px. */
function fakeBar(ids, x0 = 0) {
    const bar = document.createElement('div');
    ids.forEach((id, i) => {
        const fig = document.createElement('div');
        fig.setAttribute('data-dock-hero', id);
        const label = document.createElement('div');
        label.setAttribute('data-dock-label', '');
        fig.appendChild(label);
        bar.appendChild(fig);
        fig.getBoundingClientRect = () => ({ left: x0 + i * 160, width: 160, top: 900, height: 64, right: x0 + i * 160 + 160, bottom: 964 });
        label.getBoundingClientRect = () => ({ left: x0 + i * 160, width: 160, top: 850, height: 40, right: 0, bottom: 890 });
    });
    document.body.appendChild(bar);
}

/** The layer's box: 1000 px wide, its foot at the strip's top (900). */
function layerBox() {
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function () {
        return this.hasAttribute('data-hero-banner-layer') ? 1000 : 0;
    });
    const rect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function () {
        if (this.hasAttribute('data-hero-banner-layer')) return { left: 0, top: 0, width: 1000, height: 900, right: 1000, bottom: 900 };
        return rect.call(this);
    };
    return () => {
        width.mockRestore();
        HTMLElement.prototype.getBoundingClientRect = rect;
    };
}

describe('on screen', () => {
    it('a hero\'s banner mounts in a column above that hero, clear of the name, and rises', () => {
        fakeBar(['h1', 'h2', 'h3']);
        const restore = layerBox();
        try {
            Banners.push(knockout('h2', 'Aela'));
            const view = render(createElement(HeroBannerLayer));
            const col = view.container.querySelector('[data-hero-banners="h2"]');
            expect(col).not.toBeNull();
            // h2's middle is 240; its name's top 50 px above the layer's foot.
            expect(col.style.left).toBe(`${Math.max(EDGE, 240 - W / 2)}px`);
            expect(col.style.bottom).toBe(`${50 + GAP}px`);
            const banner = col.querySelector('[data-banner="knockout"]');
            expect(banner.className).toContain('gi-hero-banner');
            expect(banner.textContent).toContain('Aela');
        } finally {
            restore();
        }
    });

    it('a hero at the bar\'s end gets a column inside the screen', () => {
        fakeBar(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'], 40);
        const restore = layerBox();
        try {
            Banners.push(knockout('h1'));
            Banners.push(knockout('h6'));
            const view = render(createElement(HeroBannerLayer));
            const left = (id) => parseInt(view.container.querySelector(`[data-hero-banners="${id}"]`).style.left, 10);
            expect(left('h1')).toBe(EDGE);
            expect(left('h6') + W).toBe(1000 - EDGE);
        } finally {
            restore();
        }
    });

    it('sinks back after a few seconds (drawn sinking, then gone), and is never in the top stack', () => {
        fakeBar(['h1']);
        const restore = layerBox();
        try {
            Banners.push(knockout('h1'));
            const view = render(createElement('div', null, createElement(HeroBannerLayer), createElement(BannerStack)));
            expect(view.container.querySelector('[data-banners="top"]')).toBeNull();
            act(() => { vi.advanceTimersByTime(Banners.UP_MS); });
            expect(view.container.querySelector('[data-hero-banners="h1"] [data-banner-leaving="true"]')).not.toBeNull();
            act(() => { vi.advanceTimersByTime(LEAVE_MS); });
            expect(view.container.querySelector('[data-banner]')).toBeNull();
            expect(Banners.heroBanners('h1')).toHaveLength(1);
        } finally {
            restore();
        }
    });

    it('a click clears it; hover keeps it up', () => {
        fakeBar(['h1']);
        const restore = layerBox();
        try {
            Banners.push(knockout('h1'));
            Banners.push(joined('h1'));
            const view = render(createElement(HeroBannerLayer));
            const [older, newer] = view.container.querySelectorAll('[data-banner]');
            expect(newer.dataset.banner).toBe('hero');
            fireEvent.mouseEnter(older);
            act(() => { vi.advanceTimersByTime(Banners.UP_MS); });
            expect(Banners.getView().heroes.get('h1').map(b => b.kind)).toEqual(['knockout']);
            fireEvent.click(older);
            expect(Banners.heroBanners('h1').map(b => b.kind)).toEqual(['hero']);
        } finally {
            restore();
        }
    });

    it('only a banner\'s own face takes a press: the layer, the columns, the "+N more" and a sinking banner let it through to the mat', () => {
        fakeBar(['h1', 'h2']);
        const restore = layerBox();
        const takesPress = (el) => /\bpointer-events-auto\b/.test(el.getAttribute('class') || '') || ['auto', 'all'].includes(el.style.pointerEvents);
        try {
            for (let i = 0; i < HERO_COLUMN_SHOWN + 1; i++) Banners.push(knockout('h1', `N${i}`));
            Banners.push(knockout('h2'));
            const view = render(createElement(HeroBannerLayer));
            const layer = view.container.querySelector('[data-hero-banner-layer]');
            expect(layer.className).toMatch(/\bpointer-events-none\b/);
            expect(layer.querySelector('[data-hero-banners-more]')).not.toBeNull();
            const takers = [...layer.querySelectorAll('*')].filter(takesPress);
            expect(takers.length).toBe(HERO_COLUMN_SHOWN + 1);
            for (const el of takers) expect(el.matches('button[data-banner]:not([data-banner-leaving])')).toBe(true);
            act(() => { vi.advanceTimersByTime(Banners.UP_MS); });
            const sinking = [...layer.querySelectorAll('button[data-banner-leaving="true"]')];
            expect(sinking.length).toBeGreaterThanOrEqual(HERO_COLUMN_SHOWN + 1);
            for (const el of sinking) expect(el.className).toMatch(/\bpointer-events-none\b/);
            expect([...layer.querySelectorAll('*')].filter(takesPress)).toEqual([]);
        } finally {
            restore();
        }
    });

    it(`shows at most ${HERO_COLUMN_SHOWN} at once, newest nearest the hero, with a "+N more" over them`, () => {
        fakeBar(['h1']);
        const restore = layerBox();
        try {
            for (let i = 0; i < HERO_COLUMN_SHOWN + 2; i++) Banners.push(knockout('h1', `N${i}`));
            const view = render(createElement(HeroBannerLayer));
            const lines = [...view.container.querySelectorAll('[data-banner]')].map(b => b.querySelector('[data-banner-line]').textContent.slice(0, 2));
            expect(lines).toHaveLength(HERO_COLUMN_SHOWN);
            expect(lines[lines.length - 1]).toBe(`N${HERO_COLUMN_SHOWN + 1}`);
            expect(view.container.querySelector('[data-hero-banners-more]').textContent).toBe('+2 more');
        } finally {
            restore();
        }
    });
});
