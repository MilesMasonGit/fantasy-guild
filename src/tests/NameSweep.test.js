// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { setDrawingPaused } from '../ui/components/board/frameClock.js';
import { installDrawingPause, WINDOW_MINIMISED_EVENT, PAUSED_ATTRIBUTE } from '../ui/drawingPause.js';
import {
    startNameSweep, webAnimationTwin, NAME_SWEEP_STEPS, NAME_SWEEP_LOOP_MS, NAME_SWEEP_STEP_PX,
    NAME_SWEEP_EDGE_MS, NAME_SWEEP_PROPERTY
} from '../ui/components/board/nameSweep.js';
import { NameTag } from '../ui/components/board/TokenBadges.jsx';

/**
 * ⭐ **The names' rainbow sweep steps in the very frames the CSS animation it replaced did, and
 * draws nothing between steps.** A running CSS animation on a name was a style pass in every frame,
 * 165 a second on the Atlas, where the sweep changes 7.5 times a second. Now the step is written
 * as `--name-sweep` on the frame clock (`onFrameAt`): decided on the frame's own time, from the
 * frame the name is first drawn, held while the desktop app is minimised and going on from there,
 * still under reduced motion. Its twin (a Web Animation with no target) keeps the start the engine
 * would have given the CSS animation, and decides the frames that land on a step's edge. Checked in
 * the browser frame by frame against the CSS animation itself; here, the schedule.
 */

const h = React.createElement;
const STEP = NAME_SWEEP_LOOP_MS / NAME_SWEEP_STEPS;

let queue;
let nextId;
let clock;
let framesRun;
let engines;
let uninstall;
/** Every sweep a test starts, so a failing test cannot leave the clock running for the next. */
let stops;
const sweep = (el, deps) => { const stop = startNameSweep(el, deps); stops.push(stop); return stop; };

/**
 * A twin as the engine keeps it: a play or pause asked for in a task settles at the end of the next
 * frame drawn (its start, or its held time, taken from that frame's time).
 */
function engineTwin() {
    const tw = {
        startTime: null, hold: null, pending: null, reads: [], cancelled: false, answer: null,
        play() { tw.pending = 'play'; },
        pause(start) { if (start != null) tw.startTime = start; tw.pending = 'pause'; },
        start: () => tw.startTime,
        release() {},
        stepAt(start) {
            tw.reads.push(clock);
            return tw.answer ?? Math.floor((clock - start) / STEP);
        },
        cancel() { tw.cancelled = true; },
        settle(T) {
            if (tw.pending === 'play') {
                tw.startTime = tw.hold == null ? T : T - tw.hold;
                tw.hold = null;
            } else if (tw.pending === 'pause') {
                tw.hold = tw.startTime == null ? 0 : T - tw.startTime;
                tw.startTime = null;
            }
            tw.pending = null;
        }
    };
    engines.push(tw);
    return tw;
}

/**
 * One frame `ms` on: due timers fire, the frame's callbacks run with its time, the engine settles.
 * Time passes a millisecond at a time, so a timer reads about the time it fires at.
 */
function frame(ms = 400 / 66) {
    const end = clock + ms;
    while (end - clock > 1) {
        clock += 1;
        vi.advanceTimersByTime(1);
    }
    vi.advanceTimersByTime(end - clock);
    clock = end;
    const due = queue;
    queue = [];
    if (due.length) framesRun += 1;
    for (const { cb } of due) cb(clock);
    for (const tw of engines) tw.settle(clock);
}
const runFor = (ms) => { const end = clock + ms; while (clock < end) frame(); };
const shown = (el) => el.style.getPropertyValue(NAME_SWEEP_PROPERTY);
const px = (k) => (k === 0 ? ['', '0px'] : [`${k * NAME_SWEEP_STEP_PX}px`]);
/** The step the CSS animation showed in a frame at `T`, started at `S`. */
const cssStep = (T, S) => Math.floor((T - S) / STEP) % NAME_SWEEP_STEPS;
const motionQuery = (matches = false) => {
    const fns = new Set();
    return {
        matches,
        addEventListener: (_, fn) => fns.add(fn),
        removeEventListener: (_, fn) => fns.delete(fn),
        set(m) { this.matches = m; fns.forEach(fn => fn()); }
    };
};
const flush = () => Promise.resolve();

beforeEach(() => {
    queue = [];
    nextId = 1;
    clock = 1003;
    framesRun = 0;
    engines = [];
    stops = [];
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    vi.stubGlobal('requestAnimationFrame', (cb) => { const id = nextId++; queue.push({ id, cb }); return id; });
    vi.stubGlobal('cancelAnimationFrame', (id) => { queue = queue.filter(q => q.id !== id); });
    uninstall = installDrawingPause();
});

afterEach(() => {
    stops.forEach(stop => stop());
    cleanup();
    uninstall();
    setDrawingPaused(false);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('⭐ steps in the CSS animation’s frames', () => {
    it('from the frame the name is first drawn: every frame shows the step CSS would, written only when it changes', () => {
        const el = document.createElement('span');
        let writes = 0;
        const set = el.style.setProperty.bind(el.style);
        el.style.setProperty = (...a) => { writes += 1; set(...a); };
        const stop = sweep(el, { twin: engineTwin, motion: motionQuery() });
        frame();                                       // the frame the name is drawn in: its start
        const S = clock;
        let wrong = 0;
        for (let i = 0; i < 1650; i++) {               // 10 s at 165 Hz
            frame();
            if (!px(cssStep(clock, S)).includes(shown(el))) wrong += 1;
        }
        expect(wrong).toBe(0);
        expect(engines[0].startTime).toBe(S);
        // Ten seconds is 75 steps: one write each, nothing between.
        expect(writes).toBe(Math.floor((clock - S) / STEP));
        stop();
    });

    it('asks for about two frames a step, not every frame', () => {
        const el = document.createElement('span');
        const stop = sweep(el, { twin: engineTwin, motion: motionQuery() });
        framesRun = 0;
        runFor(NAME_SWEEP_LOOP_MS);
        expect(framesRun).toBeGreaterThanOrEqual(NAME_SWEEP_STEPS);
        expect(framesRun).toBeLessThanOrEqual(NAME_SWEEP_STEPS * 2 + 6);
        stop();
    });

    it('a frame on a step’s edge is decided by the twin, as the engine decided it for the CSS', () => {
        const el = document.createElement('span');
        const stop = sweep(el, { twin: engineTwin, motion: motionQuery() });
        frame(7);
        const S = clock;
        frame(7);
        const tw = engines[0];
        // Frames 7 ms apart: off the edges the twin is not read at all.
        while (clock + 7 < S + 3 * STEP) {
            frame(7);
            const e = (clock - S) % STEP;
            if (e > NAME_SWEEP_EDGE_MS && STEP - e > NAME_SWEEP_EDGE_MS) expect(tw.reads).toEqual([]);
        }
        expect(shown(el)).toBe('4px');
        // The engine's sums put this frame, on the edge, still in step 2.
        tw.answer = 2;
        frame(S + 3 * STEP - clock);
        expect(tw.reads).toHaveLength(1);
        expect(shown(el)).toBe('4px');
        // So the frame after is asked for at once, past the edge: the step moves, no read.
        expect(queue.length).toBe(1);
        tw.answer = null;
        frame(7);
        expect(tw.reads).toHaveLength(1);
        expect(shown(el)).toBe('6px');
        stop();
    });
});

describe('⭐ minimised: held where it stood, nothing asked for, and on from there', () => {
    it('the step stays, no frame runs, and restored it goes on with the start shifted by the time away', async () => {
        const el = document.createElement('span');
        const stop = sweep(el, { twin: engineTwin, motion: motionQuery() });
        frame();
        const S = clock;
        runFor(1000);
        window.dispatchEvent(new CustomEvent(WINDOW_MINIMISED_EVENT, { detail: true }));
        await flush();
        expect(document.body.hasAttribute(PAUSED_ATTRIBUTE)).toBe(true);
        const held = shown(el);
        expect(queue.length + vi.getTimerCount()).toBe(0);
        frame();                                       // the engine draws once more, and holds there
        const hold = clock - S;
        framesRun = 0;
        runFor(5000);
        expect(framesRun).toBe(0);
        expect(shown(el)).toBe(held);

        window.dispatchEvent(new CustomEvent(WINDOW_MINIMISED_EVENT, { detail: false }));
        await flush();
        frame();
        const restart = clock - hold;                  // the CSS animation's start once restored
        expect(engines[0].startTime).toBe(restart);
        let wrong = 0;
        for (let i = 0; i < 1000; i++) {
            frame();
            if (!px(cssStep(clock, restart)).includes(shown(el))) wrong += 1;
        }
        expect(wrong).toBe(0);
        stop();
    });

    it('a twin whose start does not come back after a restore is let go; the sweep goes on from where it stood', async () => {
        const stuck = () => {
            const tw = engineTwin();
            const pause = tw.pause;
            tw.pause = (s) => { pause(s); tw.play = () => {}; };
            return tw;
        };
        const el = document.createElement('span');
        sweep(el, { twin: stuck, motion: motionQuery() });
        frame();
        const S = clock;
        runFor(1000);
        window.dispatchEvent(new CustomEvent(WINDOW_MINIMISED_EVENT, { detail: true }));
        await flush();
        const away = clock;
        const held = shown(el);
        runFor(3000);
        window.dispatchEvent(new CustomEvent(WINDOW_MINIMISED_EVENT, { detail: false }));
        await flush();
        frame();
        const firstBack = clock;                       // the sweep goes on from this frame
        for (let i = 0; i < 5; i++) frame();
        expect(engines[0].cancelled).toBe(true);
        expect(held).not.toBe('');
        let wrong = 0;
        for (let i = 0; i < 500; i++) {
            frame();
            if (!px(cssStep(clock - firstBack + (away - S), 0)).includes(shown(el))) wrong += 1;
        }
        expect(wrong).toBe(0);
    });

    it('a hidden browser tab pauses the clock only: back, it steps on from the same start, as CSS does', () => {
        const el = document.createElement('span');
        const stop = sweep(el, { twin: engineTwin, motion: motionQuery() });
        frame();
        const S = clock;
        runFor(700);
        setDrawingPaused(true);
        runFor(3000);
        expect(framesRun).toBeGreaterThan(0);
        setDrawingPaused(false);
        frame();
        frame();
        expect(px(cssStep(clock, S))).toContain(shown(el));
        stop();
    });

    it('without Web Animations it starts on its first frame and holds itself while minimised', async () => {
        const el = document.createElement('span');
        const stop = sweep(el, { twin: () => null, motion: motionQuery() });
        frame();
        const S = clock;
        runFor(900);
        expect(px(cssStep(clock, S))).toContain(shown(el));
        window.dispatchEvent(new CustomEvent(WINDOW_MINIMISED_EVENT, { detail: true }));
        await flush();
        const away = clock;
        const held = shown(el);
        runFor(4000);
        window.dispatchEvent(new CustomEvent(WINDOW_MINIMISED_EVENT, { detail: false }));
        await flush();
        const back = clock;
        frame();
        expect(shown(el)).toBe(held);
        runFor(500);
        expect(px(cssStep(clock - (back - away), S))).toContain(shown(el));
        stop();
    });
});

describe('⭐ reduced motion, and taken away', () => {
    it('under reduced motion nothing is written and no frame asked for; turned off it sweeps, on again it stops at the start', () => {
        const el = document.createElement('span');
        const motion = motionQuery(true);
        const stop = sweep(el, { twin: engineTwin, motion });
        expect(queue.length + vi.getTimerCount()).toBe(0);
        runFor(2000);
        expect(shown(el)).toBe('');
        expect(engines).toHaveLength(0);
        motion.set(false);
        runFor(1000);
        expect(shown(el)).not.toBe('');
        motion.set(true);
        expect(shown(el)).toBe('');
        expect(engines[0].cancelled).toBe(true);
        expect(queue.length + vi.getTimerCount()).toBe(0);
        stop();
    });

    it('taken away: the property cleared, the twin cancelled, no frame asked for again', () => {
        const el = document.createElement('span');
        const stop = sweep(el, { twin: engineTwin, motion: motionQuery() });
        runFor(600);
        expect(shown(el)).not.toBe('');
        stop();
        expect(shown(el)).toBe('');
        expect(engines[0].cancelled).toBe(true);
        expect(queue.length + vi.getTimerCount()).toBe(0);
        framesRun = 0;
        runFor(1000);
        expect(framesRun).toBe(0);
    });

    it('the name as the game draws it sweeps from mount and stops when it goes; jsdom has no Web Animations', () => {
        expect(webAnimationTwin()).toBeNull();
        const { container, unmount } = render(h(NameTag, { name: 'Guild Hall' }));
        const span = container.querySelector('.gi-name-shimmer');
        runFor(500);
        expect(shown(span)).not.toBe('');
        unmount();
        expect(queue.length + vi.getTimerCount()).toBe(0);
    });
});
