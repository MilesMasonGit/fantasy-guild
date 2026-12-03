import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as MatPlacement from '../systems/board/MatPlacement.js';
import { resetMatTuning } from '../config/matTuning.js';
import { landingFor, dropPointFor, forgetLanding, KEEP_MARGIN } from '../ui/components/board/dragLanding.js';
import { DRAG_KIND } from '../ui/dnd/dragConstants.js';
import { placeAt, clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));

/**
 * The landing holds still beside a crowd: a nudged spot already shown is kept while it is about as
 * near the pointer as the nearest one, so the Token in the hand does not hop between spots on small
 * pointer moves; it moves when a spot is clearly nearer; and a drop still lands where it is drawn.
 */

const TYPE = 'fixture_producer';
const token = () => ({ kind: DRAG_KIND.TOKEN, typeId: TYPE, from: null });

afterEach(() => { vi.restoreAllMocks(); forgetLanding(); });

describe('with the search stubbed', () => {
    it('keeps the spot shown under small pointer moves', () => {
        const p = token();
        vi.spyOn(MatPlacement, 'isLegal').mockReturnValue(true);
        const find = vi.spyOn(MatPlacement, 'findSpot').mockReturnValueOnce({ x: 340, y: 300, nudge: 40 });
        expect(landingFor(p, { x: 300, y: 300 })).toMatchObject({ x: 340, y: 300 });
        // The other side of the neighbour, now a hair nearer: not clearly better.
        find.mockReturnValueOnce({ x: 302, y: 262, nudge: 38 });
        expect(landingFor(p, { x: 302, y: 300 })).toMatchObject({ x: 340, y: 300, free: false });
    });

    it('moves to a spot clearly nearer, and to a free pointer at once', () => {
        const p = token();
        vi.spyOn(MatPlacement, 'isLegal').mockReturnValue(true);
        const find = vi.spyOn(MatPlacement, 'findSpot').mockReturnValueOnce({ x: 340, y: 300, nudge: 40 });
        landingFor(p, { x: 300, y: 300 });
        find.mockReturnValueOnce({ x: 220, y: 300, nudge: 40 });
        expect(landingFor(p, { x: 260, y: 300 })).toMatchObject({ x: 220, y: 300 });
        find.mockReturnValueOnce({ x: 500, y: 500, nudge: 0 });
        expect(landingFor(p, { x: 500, y: 500 })).toMatchObject({ x: 500, y: 500, free: true });
    });

    it('lets go of a kept spot that is no longer legal', () => {
        const p = token();
        const legal = vi.spyOn(MatPlacement, 'isLegal').mockReturnValue(true);
        const find = vi.spyOn(MatPlacement, 'findSpot').mockReturnValueOnce({ x: 340, y: 300, nudge: 40 });
        landingFor(p, { x: 300, y: 300 });
        legal.mockReturnValue(false);
        find.mockReturnValueOnce({ x: 302, y: 262, nudge: 38 });
        expect(landingFor(p, { x: 302, y: 300 })).toMatchObject({ x: 302, y: 262 });
    });

    it('a drop lands on the kept spot, where it is drawn', () => {
        const p = token();
        vi.spyOn(MatPlacement, 'isLegal').mockReturnValue(true);
        const find = vi.spyOn(MatPlacement, 'findSpot').mockReturnValueOnce({ x: 340, y: 300, nudge: 40 });
        landingFor(p, { x: 300, y: 300 });
        find.mockReturnValue({ x: 302, y: 262, nudge: 38 });
        const drawn = landingFor(p, { x: 302, y: 300 });
        expect(dropPointFor(p, { x: 302, y: 300 })).toEqual({ x: drawn.x, y: drawn.y });
        expect(drawn).toMatchObject({ x: 340, y: 300 });
    });
});

describe('on a real mat: a slow pass past a neighbour', () => {
    beforeEach(() => {
        GameState.initNew();
        clearMat();
        resetMatTuning();
    });
    afterEach(() => clearMat());

    /** The landings of a pass, one pointer step at a time, and how often the spot changed. */
    const pass = (from, to, steps) => {
        const p = token();
        const spots = [];
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const at = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
            spots.push({ at, landing: landingFor(p, at) });
        }
        let changes = 0;
        for (let i = 1; i < spots.length; i++) {
            const a = spots[i - 1].landing;
            const b = spots[i].landing;
            if (!a.free && !b.free && Math.hypot(a.x - b.x, a.y - b.y) > 0.5) changes++;
        }
        return { spots, changes, p };
    };

    it('straight across a neighbour, the shown spot moves rarely and never back and forth by more than the margin', () => {
        placeAt(TYPE, 600, 500);
        const { spots, changes, p } = pass({ x: 420, y: 500 }, { x: 700, y: 500 }, 280);
        // Each change must be to a spot clearly nearer the pointer than the one left.
        for (let i = 1; i < spots.length; i++) {
            const a = spots[i - 1].landing;
            const b = spots[i].landing;
            if (a.free || b.free || (a.x === b.x && a.y === b.y)) continue;
            const ptr = spots[i].at;
            expect(Math.hypot(a.x - ptr.x, a.y - ptr.y)).toBeGreaterThan(Math.hypot(b.x - ptr.x, b.y - ptr.y) + KEEP_MARGIN - 1e-6);
        }
        expect(changes).toBeLessThan(40);
        // Every landing shown is legal, and the release lands on the last one drawn.
        for (const { landing } of spots) expect(MatPlacement.isLegal(TYPE, landing)).toBe(true);
        const last = spots[spots.length - 1];
        expect(dropPointFor(p, last.at)).toEqual({ x: last.landing.x, y: last.landing.y });
    });
});
