// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { installDrawingPause, WINDOW_MINIMISED_EVENT } from '../ui/drawingPause.js';
import { setDrawingPaused } from '../ui/components/board/frameClock.js';
import { heldSubscribe, isCatchingUp, setCommitsHeld, whenCommitsReleased } from '../ui/hooks/commitHold.js';
import { useGameState } from '../ui/hooks/useGameState.js';
import { useTokenState } from '../ui/components/board/tokenEvents.js';
import { EventBus } from '../systems/core/EventBus.js';
import * as ItemStubs from '../systems/notifications/itemStubs.js';
import * as Banners from '../systems/notifications/banners.js';
import { ItemStubColumn } from '../ui/components/notifications/ItemStubColumn.jsx';
import { BannerStack } from '../ui/components/notifications/BannerStack.jsx';
import { HeroBannerLayer } from '../ui/components/notifications/HeroBannerLayer.jsx';

/**
 * ⭐ **Minimised, the stubs and banners draw nothing; restored, they are simply there.** The item
 * stubs, the top banners and the heroes' banners were drawn from stores of their own that went on
 * committing while the desktop app was minimised, so each arrival slid in, shone and glided for a
 * window nobody saw (about 20 main-thread frames each). Now they are held like the game's stores:
 * nothing is drawn while minimised, and the restore draws everything in one commit before its
 * first frame, settled: no slide-in, no drop, no shine, no glide, no lift for what went meanwhile.
 * Shown, every arrival still slides in and shines as before.
 */

const h = React.createElement;
const ROOT = path.resolve(__dirname, '..');
const TICK_EVENT = 'minimised_notifications_test_tick';

let uninstall;
const store = { n: 0 };

function setMinimised(m) {
    window.dispatchEvent(new CustomEvent(WINDOW_MINIMISED_EVENT, { detail: m }));
}
function flow(itemId, added) {
    ItemStubs.recordFlow(itemId, { added });
    ItemStubs.flush();
}
const stubEl = (view, id) => view.container.querySelector(`[data-item-stub="${id}"]`);
const frameOf = (el) => el.querySelector('.gi-stub-frame');

beforeEach(() => {
    store.n = 0;
    ItemStubs.reset();
    Banners.reset();
    uninstall = installDrawingPause();
});

afterEach(() => {
    cleanup();
    setMinimised(false);
    uninstall();
    setDrawingPaused(false);
    setCommitsHeld(false);
    ItemStubs.setClock(null);
    ItemStubs.reset();
    Banners.reset();
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

describe('⭐ the hold: a store told nothing while minimised, and the restore one commit before its first frame', () => {
    it('heldSubscribe: changes while held are told once on release; unsubscribed meanwhile, not at all', () => {
        const listeners = new Set();
        const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
        const change = () => listeners.forEach(fn => fn());
        const told = vi.fn();
        const gone = vi.fn();
        const stop = heldSubscribe(subscribe)(told);
        const stopGone = heldSubscribe(subscribe)(gone);
        change();
        expect(told).toHaveBeenCalledTimes(1);
        setCommitsHeld(true);
        change();
        change();
        change();
        stopGone();
        expect(told).toHaveBeenCalledTimes(1);
        setCommitsHeld(false);
        expect(told).toHaveBeenCalledTimes(2);
        expect(gone).toHaveBeenCalledTimes(1);
        change();
        expect(told).toHaveBeenCalledTimes(3);
        stop();
    });

    it('the catch-up is the release itself: true for the stores it calls, false before and after', () => {
        const seen = [];
        setCommitsHeld(true);
        expect(isCatchingUp()).toBe(false);
        whenCommitsReleased(() => seen.push(isCatchingUp()));
        setCommitsHeld(false);
        expect(seen).toEqual([true]);
        expect(isCatchingUp()).toBe(false);
    });

    it('useGameState and useTokenState are drawn current inside the restore itself, in one commit', async () => {
        let commits = 0;
        function Game() {
            return h('i', { 'data-game': true }, useGameState(() => store.n, [TICK_EVENT]));
        }
        function Token() {
            return h('b', { 'data-token': true }, useTokenState('tok1', () => ({ n: store.n }), () => ({ byId: [TICK_EVENT] })).n);
        }
        const view = render(h(React.Profiler, { id: 'restore', onRender: () => { commits++; } }, h(Game), h(Token)));
        await act(async () => { await Promise.resolve(); });
        act(() => setMinimised(true));
        store.n = 7;
        EventBus.publish(TICK_EVENT, { instanceId: 'tok1' });
        const before = commits;
        let drawn = null;
        act(() => {
            setMinimised(false);
            // Read inside the restore's own task: nothing waits for a microtask or React's next task.
            drawn = [view.container.querySelector('[data-game]').textContent, view.container.querySelector('[data-token]').textContent];
        });
        expect(drawn).toEqual(['7', '7']);
        expect(commits).toBe(before + 1);
    });
});

describe('⭐ the item stubs', () => {
    it('minimised, a new stub is not drawn; restored, it is there at once, with no slide-in and no shine', () => {
        const view = render(h(ItemStubColumn));
        act(() => setMinimised(true));
        act(() => { flow('oak', 3); ItemStubs.markNew('oak'); flow('oak', 1); });
        expect(stubEl(view, 'oak')).toBeNull();
        expect(ItemStubs.isFresh(ItemStubs.getStub('oak'))).toBe(true);
        let drawn = null;
        act(() => {
            setMinimised(false);
            drawn = stubEl(view, 'oak');
        });
        expect(drawn).not.toBeNull();
        const oak = stubEl(view, 'oak');
        expect(oak.getAttribute('data-stub-new')).toBe('true');
        expect(oak.getAttribute('data-stub-arriving')).toBeNull();
        expect(frameOf(oak).classList.contains('gi-stub-new')).toBe(false);
        // Drawn again while still fresh (its count moves), it does not start them either.
        act(() => flow('oak', 2));
        expect(stubEl(view, 'oak').getAttribute('data-stub-net')).toBe('6');
        expect(stubEl(view, 'oak').getAttribute('data-stub-arriving')).toBeNull();
        expect(frameOf(stubEl(view, 'oak')).classList.contains('gi-stub-new')).toBe(false);
    });

    it('shown, a new stub still slides in, and a first find still shines', () => {
        const view = render(h(ItemStubColumn));
        act(() => { flow('oak', 3); ItemStubs.markNew('oak'); flow('oak', 1); });
        const oak = stubEl(view, 'oak');
        expect(oak.getAttribute('data-stub-arriving')).toBe('true');
        expect(frameOf(oak).classList.contains('gi-stub-new')).toBe(true);
    });

    describe('a stub that moved while minimised', () => {
        const realRect = Element.prototype.getBoundingClientRect;
        let now = 0;
        beforeEach(() => {
            // Stubs made a while ago: past their slide-in, so a move is a glide.
            now = 1_000_000;
            ItemStubs.setClock(() => now);
            // jsdom lays nothing out: a stub's top is its place in the column.
            Element.prototype.getBoundingClientRect = function () {
                const column = this.closest?.('[data-item-stubs]');
                const i = this.hasAttribute?.('data-item-stub') && column ? [...column.querySelectorAll('[data-item-stub]')].indexOf(this) : 0;
                const top = Math.max(0, i) * 48;
                return { top, bottom: top + 44, left: 0, right: 100, width: 100, height: 44, x: 0, y: top };
            };
        });
        afterEach(() => { Element.prototype.getBoundingClientRect = realRect; });

        it('shown, pinning one moves the others, and they glide', () => {
            act(() => { flow('a', 1); flow('b', 1); flow('c', 1); });
            now += 10_000;
            const view = render(h(ItemStubColumn));
            act(() => ItemStubs.pin('c'));
            expect(view.container.querySelectorAll('[data-stub-gliding]').length).toBeGreaterThan(0);
        });

        it('restored, it stands in its new place: nothing glides', () => {
            act(() => { flow('a', 1); flow('b', 1); flow('c', 1); });
            now += 10_000;
            const view = render(h(ItemStubColumn));
            act(() => setMinimised(true));
            act(() => ItemStubs.pin('c'));
            expect([...view.container.querySelectorAll('[data-item-stub]')].map(e => e.dataset.itemStub)).toEqual(['a', 'b', 'c']);
            act(() => setMinimised(false));
            expect([...view.container.querySelectorAll('[data-item-stub]')].map(e => e.dataset.itemStub)).toEqual(['c', 'a', 'b']);
            expect(view.container.querySelectorAll('[data-stub-gliding]').length).toBe(0);
            expect([...view.container.querySelectorAll('[data-item-stub]')].map(e => e.style.translate)).toEqual(['', '', '']);
        });
    });
});

describe('⭐ the banners', () => {
    const upgrade = () => ({ kind: 'upgrade', parts: { upgrades: ['Probe'] } });
    const joined = (id) => ({ kind: 'hero', parts: { heroes: [id] }, subjects: [{ type: 'hero', id }] });
    const top = (view) => [...view.container.querySelectorAll('[data-banners="top"] [data-banner]')];
    const heroes = (view) => [...view.container.querySelectorAll('[data-hero-banners] [data-banner]')];

    it('minimised, a banner is not drawn; restored, it is up at once, settled: no drop and no shine', () => {
        const view = render(h('div', null, h(BannerStack), h(HeroBannerLayer)));
        act(() => setMinimised(true));
        act(() => { Banners.push(upgrade()); Banners.push(joined('h1')); });
        expect(top(view)).toHaveLength(0);
        expect(heroes(view)).toHaveLength(0);
        let drawn = null;
        act(() => {
            setMinimised(false);
            drawn = [top(view).length, heroes(view).length];
        });
        expect(drawn).toEqual([1, 1]);
        expect(top(view)[0].getAttribute('data-banner-settled')).toBe('true');
        expect(heroes(view)[0].getAttribute('data-banner-settled')).toBe('true');
        // Drawn again later (another banner comes), it stays settled.
        act(() => Banners.push({ kind: 'settled', parts: { places: ['Mossy Hollow'] } }));
        const after = top(view);
        expect(after).toHaveLength(2);
        expect(after.filter(b => b.getAttribute('data-banner-settled') === 'true')).toHaveLength(1);
    });

    it('shown, a banner drops in as before: not settled', () => {
        const view = render(h('div', null, h(BannerStack), h(HeroBannerLayer)));
        act(() => { Banners.push(upgrade()); Banners.push(joined('h1')); });
        expect(top(view)[0].getAttribute('data-banner-settled')).toBeNull();
        expect(heroes(view)[0].getAttribute('data-banner-settled')).toBeNull();
    });

    it('one that went while minimised is simply gone on restore; shown, one that goes still lifts away', () => {
        const view = render(h(BannerStack));
        let id = null;
        act(() => { id = Banners.push(upgrade()); });
        act(() => Banners.dismiss(id));
        expect(view.container.querySelectorAll('[data-banner-leaving="true"]')).toHaveLength(1);
        cleanup();

        const again = render(h(BannerStack));
        act(() => { id = Banners.push(upgrade()); });
        act(() => setMinimised(true));
        act(() => Banners.dismiss(id));
        act(() => setMinimised(false));
        expect(again.container.querySelectorAll('[data-banner]')).toHaveLength(0);
    });

    it('the settled rule: no drop, rise or shine; a settled banner that goes still lifts away', () => {
        const css = fs.readFileSync(path.join(ROOT, 'tailwind.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
        // The rules for everyone: not those for reduced motion (or any other media).
        const plain = css.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
        const rules = [...plain.matchAll(/([^{}@]+)\{([^{}]*)\}/g)]
            .filter(([, sel]) => /gi-banner|gi-hero-banner|banner-settled/.test(sel))
            .map(([, sel, body]) => `${sel.trim()} { ${body} }`).join('\n');
        const style = document.createElement('style');
        style.textContent = rules;
        document.head.appendChild(style);
        const make = (cls, attrs = {}) => {
            const el = document.createElement('button');
            el.className = cls;
            for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
            const shine = document.createElement('div');
            shine.className = 'gi-banner-shine';
            el.appendChild(shine);
            document.body.appendChild(el);
            return el;
        };
        try {
            // jsdom computes the shorthand as written: its first word is the animation's name.
            const anim = (el) => getComputedStyle(el).animation.split(' ')[0];
            expect(anim(make('gi-banner'))).toBe('gi-banner-drop');
            expect(anim(make('gi-hero-banner'))).toBe('gi-hero-banner-rise');
            expect(anim(make('gi-banner', { 'data-banner-settled': 'true' }))).toBe('none');
            expect(anim(make('gi-hero-banner', { 'data-banner-settled': 'true' }))).toBe('none');
            expect(anim(make('gi-banner', { 'data-banner-settled': 'true', 'data-banner-leaving': 'true' }))).toBe('gi-banner-lift');
            expect(anim(make('gi-hero-banner', { 'data-banner-settled': 'true', 'data-banner-leaving': 'true' }))).toBe('gi-hero-banner-sink');
            expect(css).toMatch(/\[data-banner-settled\]\s*\.gi-banner-shine::before\s*\{\s*animation:\s*none;/);
        } finally {
            style.remove();
        }
    });
});
