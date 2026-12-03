// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { useTokenDragLanding } from '../ui/components/board/MatRings.jsx';
import { LandingGhost } from '../ui/components/board/LandingGhost.jsx';
import { landingFor, dropPointFor, forgetLanding } from '../ui/components/board/dragLanding.js';
import { DeckDndContext, DragPointerContext, DragSurfaceContext } from '../ui/dnd/DndKit.jsx';
import { DRAG_KIND, DND_SURFACE } from '../ui/dnd/dragConstants.js';
import * as MatPlacement from '../systems/board/MatPlacement.js';
import { matW } from '../config/matGeometry.js';
import { GLIDE_MS } from '../ui/components/board/ghostSnap.js';

/**
 * The carried Token is drawn where it would really land (brief 1020 H1): the nearest legal spot,
 * the last legal one while none is in reach, the cursor before any was found; a drop lands where
 * the ghost was drawn. An enemy in a fight is never lifted.
 */

afterEach(() => { cleanup(); vi.restoreAllMocks(); forgetLanding(); document.body.innerHTML = ''; });

const token = (id = 'tok-1') => ({ kind: DRAG_KIND.TOKEN, typeId: 'fixture_producer', from: { instanceId: id } });

describe('landingFor: the landing a drag shares', () => {
    it('is the spot findSpot gives, free when it is the pointer itself', () => {
        const spy = vi.spyOn(MatPlacement, 'findSpot');
        // The board filled in under the pointer, so the spot it stood on is gone.
        vi.spyOn(MatPlacement, 'isLegal').mockReturnValue(false);
        const p = token();
        spy.mockReturnValueOnce({ x: 300, y: 300, nudge: 0 });
        expect(landingFor(p, { x: 300, y: 300 })).toMatchObject({ x: 300, y: 300, free: true });
        spy.mockReturnValueOnce({ x: 340, y: 300, nudge: 40 });
        expect(landingFor(p, { x: 300, y: 300 })).toMatchObject({ x: 340, y: 300, free: false });
    });

    it('holds the last legal spot while none is in reach, never as the cursor', () => {
        const spy = vi.spyOn(MatPlacement, 'findSpot');
        const p = token();
        spy.mockReturnValueOnce({ x: 300, y: 300, nudge: 0 });
        landingFor(p, { x: 300, y: 300 });
        spy.mockReturnValue(null);
        expect(landingFor(p, { x: 900, y: 900 })).toMatchObject({ x: 300, y: 300, free: false });
    });

    it('holds nothing for a new drag, and nothing before a legal spot is found', () => {
        const spy = vi.spyOn(MatPlacement, 'findSpot');
        spy.mockReturnValueOnce({ x: 300, y: 300, nudge: 0 });
        landingFor(token(), { x: 300, y: 300 });
        spy.mockReturnValue(null);
        expect(landingFor(token(), { x: 900, y: 900 })).toBeNull();
    });

    it('an enemy in a fight (UNMOVABLE) has no landing', () => {
        const spy = vi.spyOn(MatPlacement, 'findSpot');
        expect(landingFor({ kind: DRAG_KIND.UNMOVABLE, typeId: 'fixture_producer', from: { instanceId: 'e1' } }, { x: 1, y: 1 })).toBeNull();
        expect(spy).not.toHaveBeenCalled();
    });
});

describe('dropPointFor: a drop lands where the ghost is drawn', () => {
    it('a free spot is the pointer itself; a crowded one, the nudged spot', () => {
        const spy = vi.spyOn(MatPlacement, 'findSpot');
        spy.mockReturnValueOnce({ x: 300, y: 300, nudge: 0 });
        expect(dropPointFor(token(), { x: 300, y: 300 })).toEqual({ x: 300, y: 300 });
        spy.mockReturnValueOnce({ x: 320, y: 300, nudge: 20 });
        expect(dropPointFor(token(), { x: 300, y: 300 })).toEqual({ x: 320, y: 300 });
    });

    it('with none in reach, the last legal spot; before any was found, the pointer', () => {
        const spy = vi.spyOn(MatPlacement, 'findSpot');
        const p = token();
        spy.mockReturnValue(null);
        expect(dropPointFor(p, { x: 5, y: 5 })).toEqual({ x: 5, y: 5 });
        spy.mockReturnValueOnce({ x: 340, y: 300, nudge: 40 });
        landingFor(p, { x: 300, y: 300 });
        expect(dropPointFor(p, { x: 900, y: 900 })).toEqual({ x: 340, y: 300 });
    });

    it('leaves a hero drop at the pointer', () => {
        const flag = { kind: DRAG_KIND.FLAG, heroId: 'h1' };
        expect(dropPointFor(flag, { x: 5, y: 5 })).toEqual({ x: 5, y: 5 });
    });
});

function fakeMatEl() {
    const w = matW();
    return { getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: w, right: w, bottom: w, x: 0, y: 0 }) };
}

function withDrag(payload, pointer, surface, child) {
    return React.createElement(
        DeckDndContext.Provider,
        { value: { activePayload: payload, isDragging: !!payload } },
        React.createElement(
            DragSurfaceContext.Provider,
            { value: surface },
            React.createElement(DragPointerContext.Provider, { value: pointer }, child)
        )
    );
}

function Probe({ matRef, out }) {
    out.landing = useTokenDragLanding(matRef);
    return null;
}

describe('useTokenDragLanding', () => {
    it('has no landing over a drawer: the ghost follows the cursor there', () => {
        const spy = vi.spyOn(MatPlacement, 'findSpot').mockReturnValue({ x: 300, y: 300, nudge: 0 });
        const out = {};
        render(withDrag(token(), { x: 300, y: 300 }, DND_SURFACE.DRAWER, React.createElement(Probe, { matRef: { current: fakeMatEl() }, out })));
        expect(out.landing).toBeNull();
        expect(spy).not.toHaveBeenCalled();
    });

    it('has none for an enemy in a fight', () => {
        const out = {};
        render(withDrag({ kind: DRAG_KIND.UNMOVABLE, typeId: 'x', from: { instanceId: 'e1' } }, { x: 300, y: 300 }, DND_SURFACE.BOARD, React.createElement(Probe, { matRef: { current: fakeMatEl() }, out })));
        expect(out.landing).toBeNull();
    });
});

describe('LandingGhost moves the carried ghost onto the landing', () => {
    const ghostBox = () => {
        const el = document.createElement('div');
        el.setAttribute('data-carried-ghost', '');
        // As a browser draws it: the library's place (the corner here) plus the move it wears.
        el.getBoundingClientRect = () => {
            const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(el.style.transform);
            const x = m ? Number(m[1]) : 0;
            const y = m ? Number(m[2]) : 0;
            return { left: x, top: y, width: 0, height: 0, right: x, bottom: y, x, y };
        };
        document.body.appendChild(el);
        return el;
    };

    it('onto a nudged spot, and back onto the cursor when the spot is free', () => {
        const el = ghostBox();
        const matRef = { current: fakeMatEl() };
        const p = token();
        const spy = vi.spyOn(MatPlacement, 'findSpot').mockReturnValue({ x: 340, y: 300, nudge: 40 });
        const { rerender } = render(withDrag(p, { x: 300, y: 300 }, DND_SURFACE.BOARD, React.createElement(LandingGhost, { matRef })));
        expect(el.style.transform).toBe('translate(340px, 300px)');

        spy.mockReturnValue({ x: 500, y: 500, nudge: 0 });
        rerender(withDrag(p, { x: 500, y: 500 }, DND_SURFACE.BOARD, React.createElement(LandingGhost, { matRef })));
        expect(el.style.transform).toBe('');
    });

    it('leaving its snap mid-glide, the ghost is on the cursor at once and stays there', () => {
        const el = ghostBox();
        const matRef = { current: fakeMatEl() };
        const p = token();
        vi.spyOn(MatPlacement, 'isLegal').mockReturnValue(false);
        const spy = vi.spyOn(MatPlacement, 'findSpot').mockReturnValue({ x: 340, y: 300, nudge: 40 });
        vi.useFakeTimers();
        try {
            const { rerender } = render(withDrag(p, { x: 300, y: 300 }, DND_SURFACE.BOARD, React.createElement(LandingGhost, { matRef })));
            spy.mockReturnValue({ x: 440, y: 300, nudge: 40 });
            rerender(withDrag(p, { x: 400, y: 300 }, DND_SURFACE.BOARD, React.createElement(LandingGhost, { matRef })));
            vi.advanceTimersByTime(GLIDE_MS / 3);
            expect(el.style.transform).not.toBe('');
            spy.mockReturnValue({ x: 600, y: 600, nudge: 0 });
            rerender(withDrag(p, { x: 600, y: 600 }, DND_SURFACE.BOARD, React.createElement(LandingGhost, { matRef })));
            expect(el.style.transform).toBe('');
            // The glide that was under way does not come back on a later frame.
            vi.advanceTimersByTime(GLIDE_MS * 2);
            expect(el.style.transform).toBe('');
        } finally {
            vi.useRealTimers();
        }
    });

    it('glides from one nudged spot to the next, and stands on it at the end', () => {
        const el = ghostBox();
        const matRef = { current: fakeMatEl() };
        const p = token();
        vi.spyOn(MatPlacement, 'isLegal').mockReturnValue(false);
        const spy = vi.spyOn(MatPlacement, 'findSpot').mockReturnValue({ x: 340, y: 300, nudge: 40 });
        vi.useFakeTimers();
        try {
            const { rerender } = render(withDrag(p, { x: 300, y: 300 }, DND_SURFACE.BOARD, React.createElement(LandingGhost, { matRef })));
            expect(el.style.transform).toBe('translate(340px, 300px)');
            spy.mockReturnValue({ x: 440, y: 300, nudge: 40 });
            rerender(withDrag(p, { x: 400, y: 300 }, DND_SURFACE.BOARD, React.createElement(LandingGhost, { matRef })));
            expect(el.style.transform).toBe('translate(340px, 300px)');
            vi.advanceTimersByTime(GLIDE_MS / 2);
            const mid = Number(/translate\(([-\d.]+)px/.exec(el.style.transform)[1]);
            expect(mid).toBeGreaterThan(340);
            expect(mid).toBeLessThan(440);
            vi.advanceTimersByTime(GLIDE_MS);
            expect(el.style.transform).toBe('translate(440px, 300px)');
        } finally {
            vi.useRealTimers();
        }
    });

    it('stays on the last legal spot when none is in reach', () => {
        const el = ghostBox();
        const matRef = { current: fakeMatEl() };
        const p = token();
        const spy = vi.spyOn(MatPlacement, 'findSpot').mockReturnValue({ x: 300, y: 300, nudge: 0 });
        vi.useFakeTimers();
        try {
            const { rerender } = render(withDrag(p, { x: 300, y: 300 }, DND_SURFACE.BOARD, React.createElement(LandingGhost, { matRef })));
            expect(el.style.transform).toBe('');

            spy.mockReturnValue(null);
            rerender(withDrag(p, { x: 700, y: 650 }, DND_SURFACE.BOARD, React.createElement(LandingGhost, { matRef })));
            vi.advanceTimersByTime(GLIDE_MS + 50);
            expect(el.style.transform).toBe('translate(300px, 300px)');
            expect(dropPointFor(p, { x: 700, y: 650 })).toEqual({ x: 300, y: 300 });
        } finally {
            vi.useRealTimers();
        }
    });

    it('never moves an enemy in a fight', () => {
        const el = ghostBox();
        const spy = vi.spyOn(MatPlacement, 'findSpot').mockReturnValue({ x: 340, y: 300, nudge: 40 });
        render(withDrag({ kind: DRAG_KIND.UNMOVABLE, typeId: 'x', from: { instanceId: 'e1' } }, { x: 300, y: 300 }, DND_SURFACE.BOARD, React.createElement(LandingGhost, { matRef: { current: fakeMatEl() } })));
        expect(el.style.transform).toBe('');
        expect(spy).not.toHaveBeenCalled();
    });
});
