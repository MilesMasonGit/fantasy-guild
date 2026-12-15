// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { installDrawingPause, WINDOW_MINIMISED_EVENT } from '../ui/drawingPause.js';
import { setDrawingPaused } from '../ui/components/board/frameClock.js';
import { setCommitsHeld } from '../ui/hooks/commitHold.js';
import { useGameState } from '../ui/hooks/useGameState.js';
import { EventBus } from '../systems/core/EventBus.js';
import { VitalBar } from '../ui/components/base/VitalBar.jsx';
import { createWorkBar, filledSteps, WORK_BAR_ART_W } from '../ui/components/board/workBar.js';

/**
 * ⭐ **The restored window's first frame shows the bars where they are.** Minimised, nothing is
 * drawn; restored, a hero's health bar used to be drawn as it was at the minimise for a frame (its
 * store read after the first frame) and then ease to its value over 300 ms, and a work bar stayed
 * as it was until the next step of its clock, up to 100 ms later. Now the health bar is drawn at
 * its value in the restore's own commit, with no easing, and the work bars are drawn in the first
 * frame. Shown, the health bar still eases and the work bars still step on their grid.
 */

const h = React.createElement;
const HP_EVENT = 'restored_bars_test_hp';

let queue;      // [{ id, cb }]
let nextId;
let clock;
let uninstall;
/** Every work bar a test makes, so a failing test cannot leave one on the step clock. */
let bars = [];
const hero = { hp: 10, max: 40 };

/** One frame: time passes, due timers fire, then the frame's callbacks. */
function frame(ms = 6) {
    clock += ms;
    vi.advanceTimersByTime(ms);
    const due = queue;
    queue = [];
    for (const { cb } of due) cb(clock);
}
function setMinimised(m) {
    window.dispatchEvent(new CustomEvent(WINDOW_MINIMISED_EVENT, { detail: m }));
}

beforeEach(() => {
    queue = [];
    nextId = 1;
    clock = 1003;
    hero.hp = 10;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    vi.stubGlobal('requestAnimationFrame', (cb) => { const id = nextId++; queue.push({ id, cb }); return id; });
    vi.stubGlobal('cancelAnimationFrame', (id) => { queue = queue.filter(q => q.id !== id); });
    uninstall = installDrawingPause();
});

afterEach(() => {
    bars.forEach(bar => bar.dispose());
    bars = [];
    cleanup();
    uninstall();
    setDrawingPaused(false);
    setCommitsHeld(false);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('⭐ a hero\'s health bar', () => {
    function Hp() {
        const hp = useGameState(() => hero.hp, [HP_EVENT]);
        return h(VitalBar, { value: hp, max: hero.max });
    }
    const fill = (view) => view.container.querySelector('[data-hp-fill]');

    it('restored, it is drawn at its value inside the restore, not eased there', async () => {
        const view = render(h(Hp));
        await act(async () => { await Promise.resolve(); });
        expect(fill(view).style.width).toBe('25%');
        act(() => setMinimised(true));
        hero.hp = 30;
        EventBus.publish(HP_EVENT, {});
        expect(fill(view).style.width).toBe('25%');
        let drawn = null;
        act(() => {
            setMinimised(false);
            drawn = { width: fill(view).style.width, transition: fill(view).style.transition };
        });
        expect(drawn).toEqual({ width: '75%', transition: 'none' });
        // Its easing is back once the browser has drawn the new width: two frames.
        frame();
        expect(fill(view).style.transition).toBe('none');
        frame();
        expect(fill(view).style.transition).toBe('');
        expect(fill(view).style.width).toBe('75%');
    });

    it('shown, it still eases to a new value (its class\'s transition, untouched)', async () => {
        const view = render(h(Hp));
        await act(async () => { await Promise.resolve(); });
        hero.hp = 30;
        await act(async () => { EventBus.publish(HP_EVENT, {}); await Promise.resolve(); });
        expect(fill(view).style.width).toBe('75%');
        expect(fill(view).style.transition).toBe('');
        expect(fill(view).className).toMatch(/transition-\[width\] duration-300/);
    });
});

describe('⭐ a work bar', () => {
    const CYCLE = 4000;
    function running() {
        const el = document.createElement('div');
        const bar = createWorkBar(() => clock);
        bars.push(bar);
        bar.attach(el, WORK_BAR_ART_W);
        bar.progress({ elapsedMs: 0, cycleTimeMs: CYCLE }, true);
        const fillNow = () => Number(el.getAttribute('data-work-bar-fill'));
        return { el, bar, fillNow, started: clock };
    }

    it('restored, the first frame draws it where its cycle stands, not where it stood at the minimise', () => {
        const { bar, fillNow, started } = running();
        for (let i = 0; i < 100; i++) frame(5);                        // half a second shown
        const atMinimise = fillNow();
        expect(atMinimise).toBeGreaterThan(0);
        setMinimised(true);
        for (let i = 0; i < 300; i++) frame(5);                        // 1.5 s minimised: nothing drawn
        expect(fillNow()).toBe(atMinimise);
        setMinimised(false);
        frame(1);                                                      // the restored window's first frame
        expect(fillNow()).toBe(filledSteps((clock - started) / CYCLE, WORK_BAR_ART_W));
        expect(fillNow()).toBeGreaterThan(atMinimise + 10);
        bar.dispose();
    });

    it('shown, it steps on the grid: ten steps a second, each in a frame on a step', () => {
        const { bar, el } = running();
        const writes = [];
        const mo = { last: el.getAttribute('data-work-bar-fill') };
        for (let i = 0; i < 200; i++) {
            frame(5);
            const now = el.getAttribute('data-work-bar-fill');
            if (now !== mo.last) { writes.push(clock); mo.last = now; }
        }
        // 1 s at 4 s a cycle, 40 art pixels: one pixel a step, each written in the frame of a step.
        expect(writes.length).toBeGreaterThanOrEqual(9);
        expect(writes.length).toBeLessThanOrEqual(11);
        for (const t of writes) expect(t % 100).toBeLessThan(10);
        bar.dispose();
    });
});
