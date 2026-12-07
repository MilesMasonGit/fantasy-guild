// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { ALERT } from '../systems/board/boardEvents.js';
import { TokenBubbles } from '../ui/components/board/TokenBubbles.jsx';
import { setDrawingPaused } from '../ui/components/board/frameClock.js';

/**
 * ⭐ **A stopped Token says why in a reason bubble over its art**, at rest, as a "Pick Recipe"
 * bubble does, on a worked Token too, so it is plain which Token it belongs to. No wordless '!' in
 * its centre any more. The bubble stands still: it asks for no frames.
 */

const h = React.createElement;
const BENCH = 'fixture_alert_above_bench';

let queue;
let nextId;
let clock;
let framesAsked;

function frame(ms = 6) {
    act(() => {
        clock += ms;
        vi.advanceTimersByTime(ms);
        const due = queue;
        queue = [];
        for (const { cb } of due) cb(clock);
    });
}

const token = (alert, heroId = null) => ({ typeId: BENCH, instanceId: 'tb1', heroId, alert });

beforeEach(() => {
    queue = [];
    nextId = 1;
    clock = 0;
    framesAsked = 0;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    vi.stubGlobal('requestAnimationFrame', (cb) => { framesAsked++; const id = nextId++; queue.push({ id, cb }); return id; });
    vi.stubGlobal('cancelAnimationFrame', (id) => { queue = queue.filter(q => q.id !== id); });
});

afterEach(() => {
    cleanup();
    setDrawingPaused(false);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('⭐ where a Token’s reason stands', () => {
    it('in the speech over the art, standing on its top edge; nothing in the centre', () => {
        const { container } = render(h(TokenBubbles, { instanceId: 'tb1', token: token(ALERT.NO_ROOM), boxPx: 160, artPx: 128, artUnit: 2 }));
        const speech = container.querySelector('[data-token-speech]');
        expect(speech).not.toBeNull();
        expect(speech.querySelector('[data-problem-mark]').getAttribute('data-problem-mark')).toBe(ALERT.NO_ROOM);
        expect(speech.style.width).toBe('160px');
        expect(container.querySelector('[data-bubble-row="centre"]')).toBeNull();
    });

    it('⭐ a worked Token with a problem says it too', () => {
        const { container } = render(h(TokenBubbles, { instanceId: 'tb1', token: token(ALERT.INPUTS, 'h1'), boxPx: 128, artPx: 128, artUnit: 2 }));
        expect(container.querySelector('[data-token-speech] [data-problem-mark]')).not.toBeNull();
        expect(container.querySelector('[data-bubble-row="centre"]')).toBeNull();
    });
});

describe('⭐ a Token’s bubbles are still', () => {
    it('the reason bubble never moves and asks for no frames', () => {
        const { container } = render(h(TokenBubbles, { instanceId: 'tb1', token: token(ALERT.NO_ROOM) }));
        const el = container.querySelector('[data-problem-mark]');
        framesAsked = 0;
        for (let t = 0; t < 2000; t += 6) frame();
        expect(el.style.transform).toBe('');
        expect(el.parentElement.style.transform).toBe('');
        expect(framesAsked).toBe(0);
    });

    it('nor does the speech bubble that says a choice waits', () => {
        const gear = { show: true, pulsing: true, isFoundation: false, recipe: null, onClick: () => {} };
        const { container } = render(h(TokenBubbles, { instanceId: 'tb1', token: token(null), gear }));
        const pickEl = container.querySelector('[data-token-speech] [data-pick]');
        expect(pickEl).not.toBeNull();
        for (let t = 0; t < 2000; t += 6) frame();
        expect(pickEl.parentElement.style.transform).toBe('');
        expect(pickEl.style.transform).toBe('');
        expect(container.querySelector('[data-problem-mark]')).toBeNull();
    });
});
