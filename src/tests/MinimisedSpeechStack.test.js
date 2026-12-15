// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act } from '@testing-library/react';

const body = { x: 300, y: 500 };
vi.mock('../systems/board/HeroMotion.js', async (importOriginal) => ({
    ...(await importOriginal()),
    bodyView: (heroId) => (heroId === 'h1' ? { x: body.x, y: body.y, moving: true, facing: 1 } : null)
}));

const { HeroBubbleLayer } = await import('../ui/components/board/HeroBubbleLayer.jsx');
const { MatFitProvider } = await import('../ui/components/board/MatFitContext.jsx');
const { addFloats, clearAllFloats } = await import('../ui/components/board/levelUpFloats.js');
const { EventBus } = await import('../systems/core/EventBus.js');
const { BOARD_EVENTS } = await import('../systems/board/boardEvents.js');
const { installDrawingPause, WINDOW_MINIMISED_EVENT } = await import('../ui/drawingPause.js');
const { setDrawingPaused } = await import('../ui/components/board/frameClock.js');
const { setCommitsHeld } = await import('../ui/hooks/commitHold.js');

/**
 * ⭐ **Minimised, the speech over a walking hero draws nothing; restored, it stands over them.** A
 * walking hero's bubbles and level-up float follow them step by step, each step a glide (a CSS
 * transition, drawn every frame). Minimised, the steps went on being glided in a window nobody
 * could see, about three seconds of frames for one walk. Now no step is drawn while minimised,
 * and the restore places the stack over its hero at once, as it does the hero.
 */

const h = React.createElement;
const heroes = [{ heroId: 'h1', state: 'walking', jobId: null, x: null, y: null, moving: true, tokenId: null, alert: null }];
let uninstall;

const setMinimised = (m) => window.dispatchEvent(new CustomEvent(WINDOW_MINIMISED_EVENT, { detail: m }));
const stackOf = (view) => view.container.querySelector('[data-hero-bubble-stack="h1"]');
const xOf = (el) => Number(/translate\((-?[\d.]+)px/.exec(el.style.transform)[1]);
const walk = (dx) => { body.x += dx; EventBus.publish(BOARD_EVENTS.HEROES_WALKED, { heroIds: ['h1'] }); };

beforeEach(() => {
    body.x = 300;
    body.y = 500;
    clearAllFloats();
    addFloats([{ heroId: 'h1', skillId: 'mining', skillName: 'Mining', oldLevel: 1, newLevel: 2 }]);
    uninstall = installDrawingPause();
});

afterEach(() => {
    cleanup();
    setMinimised(false);
    uninstall();
    setDrawingPaused(false);
    setCommitsHeld(false);
    clearAllFloats();
});

function show() {
    const view = render(h(MatFitProvider, { value: 1 }, h(HeroBubbleLayer, { heroes })));
    expect(stackOf(view)).not.toBeNull();
    return view;
}

describe('⭐ the speech over a walking hero', () => {
    it('shown, each step glides', () => {
        const view = show();
        act(() => walk(40));
        act(() => walk(40));
        expect(xOf(stackOf(view))).toBe(380);
        expect(stackOf(view).style.transition).toMatch(/^transform \d+ms steps\(/);
    });

    it('minimised, no step is drawn; restored, it stands over its hero at once, with no glide', () => {
        const view = show();
        act(() => walk(40));
        act(() => setMinimised(true));
        const before = stackOf(view).style.transform;
        act(() => { walk(40); walk(40); walk(40); });
        expect(stackOf(view).style.transform).toBe(before);
        let drawn = null;
        act(() => {
            setMinimised(false);
            drawn = { x: xOf(stackOf(view)), transition: stackOf(view).style.transition };
        });
        expect(drawn).toEqual({ x: 460, transition: 'none' });
        // And on from there, shown, it glides again.
        act(() => walk(40));
        expect(xOf(stackOf(view))).toBe(500);
        expect(stackOf(view).style.transition).toMatch(/^transform \d+ms steps\(/);
    });

    it('minimised, drawn again for something else (a second level-up), it is placed, not glided', () => {
        const view = show();
        act(() => walk(40));
        act(() => setMinimised(true));
        act(() => { walk(40); walk(40); });
        act(() => addFloats([{ heroId: 'h1', skillId: 'forestry', skillName: 'Forestry', oldLevel: 3, newLevel: 4 }]));
        expect(xOf(stackOf(view))).toBe(420);
        expect(stackOf(view).style.transition).toBe('none');
    });
});
