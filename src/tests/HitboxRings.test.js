// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { HitboxRings, hitboxRingsAt, ringPaths, RING_LOOK } from '../ui/components/board/HitboxRings.jsx';
import { forgetLanding } from '../ui/components/board/dragLanding.js';
import { DeckDndContext, DragPointerContext, DragSurfaceContext } from '../ui/dnd/DndKit.jsx';
import { DRAG_KIND, DND_SURFACE, DRAG_OVERLAY_Z } from '../ui/dnd/dragConstants.js';
import * as MatPlacement from '../systems/board/MatPlacement.js';
import * as BoardState from '../systems/board/BoardState.js';
import { matW } from '../config/matGeometry.js';
import { pixelRingCells } from '../ui/components/board/pixelRing.js';

/**
 * Hitbox arcs while a Token is dragged (the owner's look C, as arcs): only where two hitboxes nearly
 * touch, a short arc on each circle, fading along it; never a full circle; over the carried sprite.
 */

afterEach(() => { cleanup(); vi.restoreAllMocks(); forgetLanding(); document.body.innerHTML = ''; });

const TYPE = 'fixture_producer';
const gapOf = () => MatPlacement.minGap(TYPE, TYPE);
const rOf = () => MatPlacement.hitRadiusOf(TYPE);

/** Every cell of a ring's paths, as [x, y, opacity]. */
const cellsOf = (paths) => paths.flatMap(([a, d]) => [...d.matchAll(/M(-?\d+) (-?\d+)/g)].map(m => [Number(m[1]), Number(m[2]), a]));

describe('which rings a drag shows', () => {
    it('only neighbours whose hitbox is within reach of touching the carried one', () => {
        const touching = { id: 'a', typeId: TYPE, x: 100 + gapOf(), y: 100 };
        const close = { id: 'b', typeId: TYPE, x: 100, y: 100 + gapOf() + RING_LOOK.reach / 2 };
        const far = { id: 'c', typeId: TYPE, x: 100 - gapOf() - RING_LOOK.reach - 1, y: 100 };
        const self = { id: 'me', typeId: TYPE, x: 100, y: 100 };
        const rings = hitboxRingsAt(TYPE, { x: 100, y: 100 }, [touching, close, far, self], 'me');
        expect(rings.map(r => r.id)).toEqual(['me', 'a', 'b']);
        expect(rings[0].r).toBe(rOf());
        // Each pair meets facing each other: the carried ring towards the neighbour, the neighbour back.
        expect(rings[0].meets.map(m => [m.dx, m.dy])).toEqual([[gapOf(), 0], [0, gapOf() + RING_LOOK.reach / 2]]);
        expect(rings[1].meets[0]).toMatchObject({ dx: -gapOf(), dy: -0, touch: gapOf() - rOf() });
    });

    it('nothing is drawn with nobody near: no full circle, not even faint', () => {
        const far = { id: 'c', typeId: TYPE, x: 100 + gapOf() + RING_LOOK.reach + 1, y: 100 };
        const [mine] = hitboxRingsAt(TYPE, { x: 100, y: 100 }, [far], 'me');
        expect(mine.meets).toEqual([]);
        expect(ringPaths(30, mine.meets, 2)).toEqual([]);
    });
});

describe('the arc', () => {
    // 1×1 Tokens drawn at two mat units an art pixel: a radius of 32 art pixels for a 64 u hitbox.
    const S = 2;
    const R = 32;
    const meetRight = (edge) => [{ dx: 2 * R * S + edge, dy: 0, touch: R * S }];

    it('only on the near side, brightest at the touching point, never more than the look allows', () => {
        const cells = cellsOf(ringPaths(R, meetRight(0), S));
        expect(cells.length).toBeGreaterThan(0);
        for (const [x] of cells) expect(x).toBeGreaterThan(0);
        const top = Math.max(...cells.map(c => c[2]));
        expect(top).toBeCloseTo(Math.round(RING_LOOK.peak * 10) / 10, 6);
        // The brightest cells sit on the line between the two centres.
        for (const [x, y] of cells.filter(c => c[2] === top)) {
            expect(Math.abs(y)).toBeLessThanOrEqual(8);
            expect(x).toBeGreaterThan(R - 4);
        }
    });

    it('a short arc, fading along the circle: under a third of the ring, dimmer away from the touch', () => {
        const ringCells = pixelRingCells(R).length + pixelRingCells(R - 1).length;
        const cells = cellsOf(ringPaths(R, meetRight(0), S));
        expect(cells.length).toBeLessThan(ringCells / 3);
        const angleOf = ([x, y]) => Math.abs(Math.atan2(y, x));
        const inner = cells.filter(c => angleOf(c) < 0.2).map(c => c[2]);
        const outer = cells.filter(c => angleOf(c) > 0.5).map(c => c[2]);
        expect(outer.length).toBeGreaterThan(0);
        expect(Math.max(...outer)).toBeLessThan(Math.min(...inner));
    });

    it('shrinks and dims as the two draw apart, and is gone past the reach', () => {
        const at = (edge) => cellsOf(ringPaths(R, meetRight(edge), S));
        const touching = at(0);
        const apart = at(RING_LOOK.reach / 2);
        expect(apart.length).toBeLessThan(touching.length);
        expect(Math.max(...apart.map(c => c[2]))).toBeLessThan(Math.max(...touching.map(c => c[2])));
        expect(at(RING_LOOK.reach + 1)).toEqual([]);
    });

    it('two art pixels wide where it is drawn', () => {
        const cells = cellsOf(ringPaths(R, meetRight(0), S));
        const outerRing = new Set(pixelRingCells(R).map(([x, y]) => `${x},${y}`));
        const innerRing = new Set(pixelRingCells(R - 1).map(([x, y]) => `${x},${y}`));
        expect(cells.some(([x, y]) => outerRing.has(`${x},${y}`))).toBe(true);
        expect(cells.some(([x, y]) => innerRing.has(`${x},${y}`))).toBe(true);
        for (const [x, y] of cells) expect(outerRing.has(`${x},${y}`) || innerRing.has(`${x},${y}`)).toBe(true);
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
    render(tree);
    return document.body;
};

describe('on the mat', () => {
    it('during a Token drag: arcs on the landing and the neighbour touching it, none on a far one', () => {
        vi.spyOn(MatPlacement, 'findSpot').mockReturnValue({ x: 300, y: 300, nudge: 0 });
        vi.spyOn(BoardState, 'tokens').mockReturnValue([
            { id: 'me', typeId: TYPE, x: 900, y: 900 },
            { id: 'n1', typeId: TYPE, x: 300 + gapOf(), y: 300 },
            { id: 'far', typeId: TYPE, x: 1500, y: 300 }
        ]);
        const c = drawn({ kind: DRAG_KIND.TOKEN, typeId: TYPE, from: { instanceId: 'me' } });
        const ids = [...c.querySelectorAll('[data-hitbox-ring]')].map(g => g.getAttribute('data-hitbox-ring'));
        expect(ids).toEqual(['me', 'n1']);
        expect(c.querySelector('[data-hitbox-rings] path').getAttribute('fill')).toBe(RING_LOOK.colour);
    });

    it('drawn over the Token in the hand: above the drag overlay, outside the mat', () => {
        vi.spyOn(MatPlacement, 'findSpot').mockReturnValue({ x: 300, y: 300, nudge: 0 });
        vi.spyOn(BoardState, 'tokens').mockReturnValue([{ id: 'n1', typeId: TYPE, x: 300 + gapOf(), y: 300 }]);
        const layer = drawn({ kind: DRAG_KIND.TOKEN, typeId: TYPE, from: { instanceId: 'me' } }).querySelector('[data-hitbox-rings]');
        expect(layer.parentElement).toBe(document.body);
        expect(Number(layer.style.zIndex)).toBeGreaterThan(DRAG_OVERLAY_Z);
        expect(layer.style.position || layer.className).toMatch(/fixed/);
    });

    it('nothing with nobody near', () => {
        vi.spyOn(MatPlacement, 'findSpot').mockReturnValue({ x: 300, y: 300, nudge: 0 });
        vi.spyOn(BoardState, 'tokens').mockReturnValue([{ id: 'far', typeId: TYPE, x: 1500, y: 300 }]);
        expect(drawn({ kind: DRAG_KIND.TOKEN, typeId: TYPE, from: { instanceId: 'me' } }).querySelector('[data-hitbox-rings]')).toBeNull();
    });

    it('nothing for an enemy in a fight, and nothing at rest', () => {
        vi.spyOn(MatPlacement, 'findSpot').mockReturnValue({ x: 300, y: 300, nudge: 0 });
        expect(drawn({ kind: DRAG_KIND.UNMOVABLE, typeId: TYPE, from: { instanceId: 'e1' } }).querySelector('[data-hitbox-rings]')).toBeNull();
        cleanup();
        expect(drawn(null).querySelector('[data-hitbox-rings]')).toBeNull();
    });
});
