// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { HitboxRings, hitboxRingsAt, ringPaths, nearRange, RING_LOOK } from '../ui/components/board/HitboxRings.jsx';
import { forgetLanding } from '../ui/components/board/dragLanding.js';
import { DeckDndContext, DragPointerContext, DragSurfaceContext } from '../ui/dnd/DndKit.jsx';
import { DRAG_KIND, DND_SURFACE } from '../ui/dnd/dragConstants.js';
import * as MatPlacement from '../systems/board/MatPlacement.js';
import * as BoardState from '../systems/board/BoardState.js';
import { matW } from '../config/matGeometry.js';
import { pixelRingCells } from '../ui/components/board/pixelRing.js';

/**
 * Hitbox rings while a Token is dragged (brief 1020 H2, the owner's look C): the carried Token's
 * hitbox and each neighbour's within one Token's width of touching, brightening where they meet.
 */

afterEach(() => { cleanup(); vi.restoreAllMocks(); forgetLanding(); });

const TYPE = 'fixture_producer';
const gapOf = () => MatPlacement.minGap(TYPE, TYPE);

describe('which rings a drag shows', () => {
    it('the carried Token and each neighbour within one Token\'s width of touching, no farther', () => {
        const touching = { id: 'a', typeId: TYPE, x: 100 + gapOf(), y: 100 };
        const close = { id: 'b', typeId: TYPE, x: 100, y: 100 + gapOf() + nearRange(TYPE) / 2 };
        const far = { id: 'c', typeId: TYPE, x: 100 - gapOf() - nearRange(TYPE) - 5, y: 100 };
        const self = { id: 'me', typeId: TYPE, x: 100, y: 100 };
        const rings = hitboxRingsAt(TYPE, { x: 100, y: 100 }, [touching, close, far, self], 'me');
        expect(rings.map(r => r.id)).toEqual(['me', 'a', 'b']);
        expect(rings[0].r).toBe(MatPlacement.hitRadiusOf(TYPE));
        const [, a, b] = rings;
        expect(a.meets[0].k).toBeCloseTo(1, 6);
        expect(b.meets[0].k).toBeCloseTo(0.5, 6);
        // Each pair meets facing each other: the carried ring towards the neighbour, the neighbour back.
        expect(rings[0].meets.map(m => m.angle)).toEqual([0, Math.PI / 2]);
        expect(a.meets[0].angle).toBeCloseTo(Math.PI, 6);
    });

    it('faint away from the meeting, brightest at it, and nowhere brighter than the look allows', () => {
        const paths = ringPaths(30, [{ angle: 0, k: 1 }]);
        const alphas = paths.map(([a]) => a);
        expect(Math.min(...alphas)).toBeCloseTo(Math.round(RING_LOOK.base * 10) / 10, 6);
        expect(Math.max(...alphas)).toBeGreaterThanOrEqual(0.9);
        expect(Math.max(...alphas)).toBeLessThanOrEqual(Math.round(RING_LOOK.peak * 10) / 10);
        const brightest = paths.find(([a]) => a === Math.max(...alphas))[1];
        // The brightest cells face the meeting (to the right of the centre).
        for (const m of brightest.matchAll(/M(-?\d+) (-?\d+)/g)) expect(Number(m[1])).toBeGreaterThan(20);
        // No meeting, no glow.
        expect(ringPaths(30, []).map(([a]) => a)).toEqual([Math.round(RING_LOOK.base * 10) / 10]);
    });

    it('two art pixels wide', () => {
        const cells = (paths) => paths.reduce((n, [, d]) => n + (d.match(/M/g) || []).length, 0);
        expect(cells(ringPaths(30, []))).toBe(pixelRingCells(30).length + pixelRingCells(29).length);
    });
});

function fakeMatEl() {
    const w = matW();
    return { getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: w, right: w, bottom: w, x: 0, y: 0 }) };
}

const drawn = (payload) => {
    const tree = React.createElement(
        DeckDndContext.Provider,
        { value: { activePayload: payload, isDragging: !!payload } },
        React.createElement(DragSurfaceContext.Provider, { value: DND_SURFACE.BOARD },
            React.createElement(DragPointerContext.Provider, { value: { x: 300, y: 300 } },
                React.createElement(HitboxRings, { matRef: { current: fakeMatEl() } })))
    );
    return render(tree).container;
};

describe('on the mat', () => {
    it('during a Token drag: a ring on the landing and on the neighbour beside it', () => {
        vi.spyOn(MatPlacement, 'findSpot').mockReturnValue({ x: 300, y: 300, nudge: 0 });
        vi.spyOn(BoardState, 'tokens').mockReturnValue([
            { id: 'me', typeId: TYPE, x: 900, y: 900 },
            { id: 'n1', typeId: TYPE, x: 300 + gapOf(), y: 300 },
            { id: 'far', typeId: TYPE, x: 1500, y: 300 }
        ]);
        const c = drawn({ kind: DRAG_KIND.TOKEN, typeId: TYPE, from: { instanceId: 'me' } });
        const ids = [...c.querySelectorAll('[data-hitbox-ring]')].map(g => g.getAttribute('data-hitbox-ring'));
        expect(ids).toEqual(['me', 'n1']);
        expect(c.querySelector('path').getAttribute('fill')).toBe(RING_LOOK.colour);
    });

    it('nothing for an enemy in a fight, and nothing at rest', () => {
        vi.spyOn(MatPlacement, 'findSpot').mockReturnValue({ x: 300, y: 300, nudge: 0 });
        expect(drawn({ kind: DRAG_KIND.UNMOVABLE, typeId: TYPE, from: { instanceId: 'e1' } }).querySelector('[data-hitbox-rings]')).toBeNull();
        cleanup();
        expect(drawn(null).querySelector('[data-hitbox-rings]')).toBeNull();
    });
});
