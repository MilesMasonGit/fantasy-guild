// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { onFrame, onStep, onDue, onFrameAt, FRAME_AT_LEAD_MS, PRECISE_WAIT_MS, setDrawingPaused, STEP_MS } from '../ui/components/board/frameClock.js';

/**
 * ⭐ **One loop for many subscribers** (R6 rule 2): `onFrame` is one animation-frame loop,
 * `onStep` one stepped clock whose subscribers all run in the same frame, `onDue` one timer and
 * one frame for subscribers due at times of their own. What the cycle rings do with it is pinned
 * in `CycleRingSteps.test.js`, the sprites in `SpriteClock.test.js`.
 */

let queue;      // [{ id, cb }]
let nextId;
let clock;
/** Every subscription a test makes, so a failing test cannot leave the clocks running. */
let subs;
const frameSub = (fn) => { const off = onFrame(fn); subs.push(off); return off; };
const stepSub = (fn) => { const off = onStep(fn); subs.push(off); return off; };
const dueSub = (fn, at) => { const off = onDue(fn, at); subs.push(off); return off; };
const atSub = (fn, at) => { const off = onFrameAt(fn, at); subs.push(off); return off; };
/**
 * One frame: time passes, due timers fire, then the frame's callbacks. `begun` ms ago the frame
 * began: its callbacks get that time, as `requestAnimationFrame` hands a frame's start.
 */
function frame(ms = 6, begun = 0) {
    clock += ms;
    vi.advanceTimersByTime(ms);
    const due = queue;
    queue = [];
    for (const { cb } of due) cb(clock - begun);
}

beforeEach(() => {
    queue = [];
    nextId = 1;
    clock = 1003;
    subs = [];
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    vi.stubGlobal('requestAnimationFrame', (cb) => { const id = nextId++; queue.push({ id, cb }); return id; });
    vi.stubGlobal('cancelAnimationFrame', (id) => { queue = queue.filter(q => q.id !== id); });
});

afterEach(() => {
    subs.forEach(off => off());
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('⭐ onFrame: one animation-frame loop', () => {
    it('three subscribers ask for one frame a frame, not three, and each gets the frame time', () => {
        const calls = [[], [], []];
        const offs = calls.map(log => frameSub((now) => log.push(now)));
        expect(queue.length).toBe(1);
        for (let i = 0; i < 10; i++) {
            frame();
            expect(queue.length).toBe(1);
        }
        for (const log of calls) expect(log).toHaveLength(10);
        expect(calls[0]).toEqual(calls[2]);
        offs.forEach(off => off());
    });

    it('stops asking for frames when the last subscriber leaves', () => {
        const a = frameSub(() => {});
        const b = frameSub(() => {});
        frame();
        a();
        expect(queue.length).toBe(1);
        b();
        expect(queue.length).toBe(0);
        frame(1000);
        expect(queue.length).toBe(0);
    });
});

describe('⭐ onStep: STEP_MS apart, every subscriber in the same frame', () => {
    it('ten steps a second', () => {
        expect(STEP_MS).toBe(100);
    });

    it('three subscribers share one timer and one frame, called together with the same now', () => {
        const calls = [[], [], []];
        const offs = calls.map(log => stepSub((now) => log.push(now)));
        expect(vi.getTimerCount()).toBe(1);
        expect(queue.length).toBe(0);
        let stepFrames = 0;
        for (let i = 0; i < 500; i++) {          // 3 s at 165 Hz
            const before = calls[0].length;
            frame();
            if (calls[0].length > before) stepFrames += 1;
            // Between steps nothing asks for a frame: at most the one the step drew in.
            expect(queue.length).toBe(0);
            expect(vi.getTimerCount()).toBe(1);
        }
        expect(stepFrames).toBe(calls[0].length);
        expect(calls[0].length).toBeGreaterThanOrEqual(29);
        expect(calls[0].length).toBeLessThanOrEqual(30);
        expect(calls[1]).toEqual(calls[0]);
        expect(calls[2]).toEqual(calls[0]);
        offs.forEach(off => off());
    });

    it('steps fall on one grid, so a late frame does not push the next step back', () => {
        const at = [];
        const off = stepSub((now) => at.push(now));
        frame(96);                // 1099: not yet
        frame(31);                // the step's timer fired at 1100; its frame is a slow one, at 1130
        for (let i = 0; i < 20; i++) frame(6);
        expect(at[0]).toBe(1130);
        expect(at[1]).toBeGreaterThanOrEqual(1200);
        expect(at[1]).toBeLessThan(1206);
        off();
    });

    it('stops (timer and frame cancelled) when the last subscriber leaves, and starts again', () => {
        const a = stepSub(() => {});
        const b = stepSub(() => {});
        frame(100);
        a();
        expect(vi.getTimerCount() + queue.length).toBe(1);
        b();
        expect(vi.getTimerCount()).toBe(0);
        expect(queue.length).toBe(0);
        const log = [];
        const c = stepSub((now) => log.push(now));
        for (let i = 0; i < 40; i++) frame();
        expect(log.length).toBeGreaterThanOrEqual(2);
        c();
    });

    it('a subscriber may unsubscribe another mid-step', () => {
        const log = [];
        let offB = null;
        const offA = stepSub(() => { log.push('a'); offB?.(); offB = null; });
        offB = stepSub(() => log.push('b'));
        for (let i = 0; i < 40; i++) frame();
        expect(log.filter(x => x === 'b')).toHaveLength(0);
        expect(log.filter(x => x === 'a').length).toBeGreaterThanOrEqual(2);
        offA();
    });
});

describe('⭐ onDue: each subscriber at its own times, everyone due by a frame in that frame', () => {
    it('one timer for the soonest; everyone due by the frame it wakes is called in it, with the same now', () => {
        const log = [];
        dueSub((now) => { log.push(['a', now]); return now + 50; }, 1047);
        dueSub((now) => { log.push(['b', now]); return now + 50; }, 1050);
        dueSub((now) => { log.push(['c', now]); return now + 50; }, 1080);
        expect(vi.getTimerCount()).toBe(1);
        while (clock < 1045) frame();
        expect(log).toEqual([]);
        frame();                                     // the timer for 1047 fired; its frame is at 1051
        expect(log).toEqual([['a', 1051], ['b', 1051]]);
        expect(vi.getTimerCount() + queue.length).toBe(1);
        while (clock < 1075) frame();
        expect(log).toHaveLength(2);
        frame();
        expect(log.slice(2)).toEqual([['c', 1081]]);
    });

    it('a subscriber due rarely is called only when due, never by the others’ frames', () => {
        const often = [];
        const rare = [];
        dueSub((now) => { often.push(now); return now + 100; }, clock + 100);
        dueSub((now) => { rare.push(now); return now + 1000; }, clock + 1000);
        for (let i = 0; i < 500; i++) {              // 3 s
            frame();
            expect(vi.getTimerCount() + queue.length).toBeLessThanOrEqual(1);
        }
        expect(often.length).toBeGreaterThanOrEqual(28);
        expect(rare).toHaveLength(2);
        expect(rare[0]).toBeGreaterThanOrEqual(2003);
        expect(rare[0]).toBeLessThan(2003 + 6);
        expect(rare[1] - rare[0]).toBeGreaterThanOrEqual(1000);
    });

    it('no frame drawn (a hidden tab): one frame asked for, no more timers; then one call each', () => {
        const calls = [];
        dueSub((now) => { calls.push(now); return now + 125; }, clock + 125);
        dueSub((now) => { calls.push(now); return now + 125; }, clock + 60);
        frame(130);                                  // both due, their frame drawn
        expect(calls).toHaveLength(2);
        calls.length = 0;
        for (let i = 0; i < 100; i++) {
            clock += 100;
            vi.advanceTimersByTime(100);              // time passes, no frame runs
            expect(vi.getTimerCount() + queue.length).toBeLessThanOrEqual(1);
        }
        expect(queue).toHaveLength(1);
        expect(calls).toHaveLength(0);
        frame();
        expect(calls).toEqual([clock, clock]);
        expect(vi.getTimerCount()).toBe(1);
    });

    it('stops (timer and frame cancelled) when the last subscriber leaves, and starts again', () => {
        const a = dueSub((now) => now + 100, clock + 100);
        const b = dueSub((now) => now + 100, clock + 200);
        frame(100);
        a();
        expect(vi.getTimerCount() + queue.length).toBe(1);
        b();
        expect(vi.getTimerCount()).toBe(0);
        expect(queue.length).toBe(0);
        const log = [];
        dueSub((now) => { log.push(now); return now + 100; }, clock + 100);
        for (let i = 0; i < 40; i++) frame();
        expect(log.length).toBeGreaterThanOrEqual(2);
    });

    it('a subscriber that throws waits for nothing; the others carry on', () => {
        const log = [];
        dueSub(() => { throw new Error('bad sprite'); }, clock + 10);
        dueSub((now) => { log.push(now); return now + 100; }, clock + 10);
        expect(() => { for (let i = 0; i < 5; i++) frame(); }).toThrow('bad sprite');
        for (let i = 0; i < 100; i++) frame();
        expect(log.length).toBeGreaterThanOrEqual(5);
    });
});

describe('⭐ the timers: the step clock times a wait under 32 ms, since Windows times a longer one only to its 16 ms tick; never early', () => {
    /** Every `setTimeout` delay asked for, and every frame asked for. */
    function spy({ early = 0 } = {}) {
        const seen = { delays: [], frames: 0 };
        const fakeSetTimeout = globalThis.setTimeout;
        const fakeRaf = globalThis.requestAnimationFrame;
        // `early`: each timer fires that much before its time (at least a millisecond after it was set).
        vi.stubGlobal('setTimeout', (fn, ms) => { seen.delays.push(ms); return fakeSetTimeout(fn, Math.max(1, ms - early)); });
        vi.stubGlobal('requestAnimationFrame', (cb) => { seen.frames += 1; return fakeRaf(cb); });
        return seen;
    }

    it('a step 97 ms away is two timers, the last of PRECISE_WAIT_MS, and one frame, at the step', () => {
        const seen = spy();
        const log = [];
        stepSub((now) => log.push(now));
        for (let i = 0; i < 1000 && !log.length; i++) frame(1);                  // a frame a millisecond: each timer reads its own time
        expect(PRECISE_WAIT_MS).toBeLessThan(32);
        // Then the next step's first timer.
        expect(seen.delays).toEqual([97 - PRECISE_WAIT_MS, PRECISE_WAIT_MS, STEP_MS - PRECISE_WAIT_MS]);
        expect(seen.frames).toBe(1);
        expect(log).toEqual([1100]);
    });

    it('a step PRECISE_WAIT_MS or less away is one timer', () => {
        const seen = spy();
        clock = 1100 - PRECISE_WAIT_MS;
        stepSub(() => {});
        expect(seen.delays).toEqual([PRECISE_WAIT_MS]);
    });

    it('the sprite clock keeps one timer for a long wait: the tick that holds it back gathers sprites into one frame', () => {
        const seen = spy();
        const log = [];
        dueSub((now) => { log.push(now); return Infinity; }, 1003 + 133);
        for (let i = 0; i < 1000 && !log.length; i++) frame(1);
        expect(seen.delays).toEqual([133]);
        expect(seen.frames).toBe(1);
        expect(log).toEqual([1136]);
    });

    it('timers that fire early draw no step early, and ask for no frame before the step', () => {
        const seen = spy({ early: 2 });
        const steps = [];
        stepSub((now) => steps.push(now));
        for (let i = 0; i < 1000; i++) frame(1);     // 1 s
        expect(steps).toHaveLength(10);
        steps.forEach((now, k) => expect(now).toBe(1100 + k * STEP_MS));
        expect(seen.frames).toBe(10);
    });

    it('a timer that fires early calls no sprite before it is due', () => {
        spy({ early: 2 });
        const due = [];
        dueSub((now) => { due.push(now); return now + 125; }, 1003 + 125);
        for (let i = 0; i < 1000; i++) frame(1);
        expect(due).toHaveLength(8);
        due.forEach((now, k) => expect(now).toBe(1003 + (k + 1) * 125));
    });

    it('a first timer that wakes past its step draws that step at once, not the next one', () => {
        const log = [];
        stepSub((now) => log.push(now));
        clock = 1110;                                  // its first timer, for 1070, fires 40 ms late
        vi.advanceTimersByTime(97 - PRECISE_WAIT_MS);
        frame(1);
        expect(log).toEqual([1111]);
    });

    it('paused between the two timers: no timer, no frame; resumed, a step in the first frame, then on the grid', () => {
        const seen = spy();
        const log = [];
        stepSub((now) => log.push(now));
        while (clock < 1080) frame(1);                 // the second timer, for 1100, is set
        setDrawingPaused(true);
        expect(vi.getTimerCount() + queue.length).toBe(0);
        for (let i = 0; i < 300; i++) frame(1);
        expect(log).toEqual([]);
        setDrawingPaused(false);
        frame(1);
        expect(log).toEqual([1381]);
        for (let i = 0; i < 1000 && log.length < 2; i++) frame(1);
        expect(log).toEqual([1381, 1400]);
        expect(seen.frames).toBe(2);
    });
});

describe('⭐ onFrameAt: in the first frame whose own time reaches the due time, to the frame', () => {
    it('a timer for the lead before it is due, then frame by frame: called in the first frame at or after it', () => {
        const log = [];
        expect(FRAME_AT_LEAD_MS).toBe(6);
        atSub((t) => { log.push(t); return Infinity; }, 1100);
        expect(vi.getTimerCount()).toBe(1);
        while (clock < 1093) {                         // the timer is for 1094: no frame asked for yet
            frame();
            expect(queue.length).toBe(0);
        }
        frame();                                       // 1099: asked for by the timer, not yet due
        expect(log).toEqual([]);
        expect(queue.length).toBe(1);
        frame();                                       // 1105
        expect(log).toEqual([1105]);
        expect(queue.length + vi.getTimerCount()).toBe(0);
    });

    it('a long wait is two timers, the last under 32 ms: Windows times a longer one only to its 16 ms tick', () => {
        const delays = [];
        const fakeSetTimeout = globalThis.setTimeout;
        vi.stubGlobal('setTimeout', (fn, ms) => { delays.push(ms); return fakeSetTimeout(fn, ms); });
        const log = [];
        atSub((t) => { log.push(t); return Infinity; }, 1003 + 133);
        for (let i = 0; i < 1000 && !log.length; i++) frame(1);                  // a frame a millisecond: each timer reads its own time
        expect(PRECISE_WAIT_MS).toBeLessThan(32);
        expect(delays).toEqual([133 - FRAME_AT_LEAD_MS - PRECISE_WAIT_MS, PRECISE_WAIT_MS]);
        expect(log).toEqual([1136]);
    });

    it('decides on the frame’s own time, not the clock’s: a frame begun before the due time waits', () => {
        const log = [];
        atSub((t) => { log.push(t); return Infinity; }, 1100);
        while (clock < 1093) frame();
        frame(8, 2.5);                                 // the clock reads 1101, but the frame began at 1098.5
        expect(log).toEqual([]);
        expect(queue.length).toBe(1);
        frame(6);                                      // 1107
        expect(log).toEqual([1107]);
    });

    it('a frame begun exactly at the due time is called', () => {
        const log = [];
        atSub((t) => { log.push(t); return Infinity; }, 1105);
        while (clock < 1093) frame();
        frame();                                       // 1099: the timer for 1099 fired, not yet due
        expect(log).toEqual([]);
        frame();                                       // 1105
        expect(log).toEqual([1105]);
    });

    it('7.5 steps a second cost about one frame a step at 165 Hz, not every frame', () => {
        const step = 5600 / 42;
        let n = 0;
        let asked = 0;
        atSub((t) => { n += 1; return 1003 + Math.floor((t - 1003) / step + 1) * step; }, 1003 + step);
        for (let i = 0; i < 1650; i++) {               // 10 s at 165 Hz
            if (queue.length) asked += 1;
            frame(400 / 66);
        }
        expect(n).toBeGreaterThanOrEqual(74);
        expect(n).toBeLessThanOrEqual(76);
        expect(asked).toBeLessThanOrEqual(n * 3);
    });

    it('due time near the frame in hand: the next frame is asked for at once', () => {
        const log = [];
        atSub((t) => { log.push(t); return t + 3; }, 1000);
        frame();                                       // 1009: called, due again at 1012
        expect(log).toEqual([1009]);
        expect(queue.length).toBe(1);
        frame();
        expect(log).toEqual([1009, 1015]);
    });

    it('paused it asks for nothing; resumed, one call in the first frame', () => {
        const log = [];
        atSub((t) => { log.push(t); return t + 20; }, 1020);
        while (clock < 1040) frame();
        const before = log.length;
        setDrawingPaused(true);
        expect(queue.length + vi.getTimerCount()).toBe(0);
        for (let i = 0; i < 300; i++) frame();
        expect(log.length).toBe(before);
        setDrawingPaused(false);
        expect(queue.length).toBe(1);
        frame();
        expect(log.length).toBe(before + 1);
    });

    it('a subscriber that joins while paused waits for the window to come back', () => {
        setDrawingPaused(true);
        const log = [];
        atSub((t) => { log.push(t); return Infinity; }, clock);
        atSub(() => Infinity, clock + 500);
        expect(queue.length + vi.getTimerCount()).toBe(0);
        for (let i = 0; i < 100; i++) frame();
        expect(log).toEqual([]);
        setDrawingPaused(false);
        frame();
        expect(log).toEqual([clock]);
    });

    it('stops (timer and frame cancelled) when the last subscriber leaves', () => {
        const a = atSub((t) => t + 50, 1050);
        const b = atSub((t) => t + 50, 1020);
        while (clock < 1015) frame();                 // 1015: b's timer fired, its frame asked for
        expect(queue.length).toBe(1);
        b();
        expect(queue.length + vi.getTimerCount()).toBe(1);
        a();
        expect(queue.length + vi.getTimerCount()).toBe(0);
    });

    it('a subscriber that throws waits for nothing; the others carry on', () => {
        const log = [];
        atSub(() => { throw new Error('bad sweep'); }, 1010);
        atSub((t) => { log.push(t); return t + 100; }, 1010);
        expect(() => { for (let i = 0; i < 5; i++) frame(); }).toThrow('bad sweep');
        for (let i = 0; i < 100; i++) frame();
        expect(log.length).toBeGreaterThanOrEqual(5);
    });
});
