// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import { Board } from '../ui/components/board/Board.jsx';
import { boardDeviceSteps, boardArtSteps, boardScaleAt, tokenSizeFor, TOKEN_SURFACE } from '../ui/components/base/TokenSprite.jsx';
import { dockArtPx } from '../ui/components/dock/dockHeroView.js';
import { markArtSteps, markMatPx, MARK_ART_PX } from '../ui/components/board/DragMarks.jsx';
import { plateUnit } from '../ui/components/board/matMarks.js';
import { snapToDevice, devicePixelsBetween, walkerPlace } from '../ui/utils/devicePixel.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));

/**
 * ⭐ **The art on the mat is a whole number of DEVICE pixels a texel** (brief 1080, T-850). Sizes
 * were chosen in CSS pixels, so at Windows' 125 % a texel was 1.25 or 2.5 screen pixels: every
 * picture on every screen drawn uneven (measured: 23 of 25 on the mat). At 100 % nothing changes.
 */

const wholeDevice = (cssPx, ratio) => Math.abs(cssPx * ratio - Math.round(cssPx * ratio)) < 1e-9;

describe('the art step in device pixels', () => {
    const was = globalThis.devicePixelRatio;
    afterEach(() => { globalThis.devicePixelRatio = was; });

    it('at 100 % it is the step it always was', () => {
        for (const fit of [0.3, 0.53, 0.76, 0.85, 0.91, 1, 1.4]) {
            expect(boardArtSteps(fit, 1)).toBe(Math.max(1, Math.round(2 * fit)));
            expect(boardScaleAt(fit, 1)).toBe(Math.max(1, Math.round(2 * fit)) / fit);
        }
    });

    it('at 125 % a texel is a whole number of device pixels: 2 at the 1536 × 864 window (fit 0.70)', () => {
        expect(boardDeviceSteps(0.7, 1.25)).toBe(2);
        expect(boardArtSteps(0.7, 1.25)).toBeCloseTo(1.6, 12);
        for (const fit of [0.44, 0.58, 0.7, 0.85, 1]) {
            const token = tokenSizeFor(TOKEN_SURFACE.BOARD, 1, boardScaleAt(fit, 1.25)) * fit;   // CSS px through the zoom
            expect(wholeDevice(token, 1.25), `fit ${fit}: ${token} CSS px`).toBe(true);
            expect(Math.round(token * 1.25) % 64).toBe(0);
        }
    });

    it('reads the live ratio when none is given', () => {
        globalThis.devicePixelRatio = 1.25;
        expect(boardDeviceSteps(0.7)).toBe(2);
        expect(boardScaleAt(0.7)).toBeCloseTo(1.6 / 0.7, 12);
        globalThis.devicePixelRatio = 1;
        expect(boardScaleAt(0.7)).toBeCloseTo(1 / 0.7, 12);
    });

    it('the hero bar, the marks and the plates follow it: whole device pixels at 125 %', () => {
        expect(dockArtPx(0.85, 1)).toBe(128);
        expect(wholeDevice(dockArtPx(0.7, 1.25), 1.25)).toBe(true);
        expect(dockArtPx(0.7, 1.25) * 1.25).toBe(128);
        expect(markArtSteps(1, 1)).toBe(1);
        expect(wholeDevice(markArtSteps(0.7, 1.25) * MARK_ART_PX, 1.25)).toBe(true);
        globalThis.devicePixelRatio = 1.25;
        expect(wholeDevice(markMatPx(0.7) * 0.7, 1.25)).toBe(true);
        expect(wholeDevice(plateUnit(0.7) * 0.7, 1.25)).toBe(true);
    });
});

describe('placing on whole device pixels', () => {
    it('snaps to the nearest whole device pixel and never further than half of one', () => {
        for (const [u, per] of [[871.1764705882352, 0.85], [100.3, 0.875], [-37.21, 1.0625]]) {
            const s = snapToDevice(u, per);
            expect(Math.abs(s * per - Math.round(s * per))).toBeLessThan(1e-9);
            expect(Math.abs(s - u) * per).toBeLessThanOrEqual(0.5 + 1e-9);
        }
        expect(snapToDevice(NaN, 1)).toBeNaN();
        expect(snapToDevice(5.3, 0)).toBe(5.3);
    });

    it('counts the whole device pixels between two snapped places', () => {
        expect(devicePixelsBetween(snapToDevice(10, 0.85), snapToDevice(30, 0.85), 0.85)).toBe(17);
        expect(devicePixelsBetween(0, -7 / 0.85, 0.85)).toBe(7);
    });

    it('a walker is placed across by transform and down by translate', () => {
        expect(walkerPlace(100, 50, 1)).toEqual({ transform: 'translateX(100px)', translate: '0px 50px' });
        const p = walkerPlace(871.1764705882352, 560.5882352941177, 0.85);
        const x = Number(/translateX\((-?[\d.]+)px\)/.exec(p.transform)[1]);
        const y = Number(/0px (-?[\d.]+)px/.exec(p.translate)[1]);
        expect(Math.abs(x * 0.85 - Math.round(x * 0.85))).toBeLessThan(1e-9);
        expect(Math.abs(y * 0.85 - Math.round(y * 0.85))).toBeLessThan(1e-9);
    });
});

describe('⭐ the mat\'s corner stands on a whole device pixel', () => {
    afterEach(() => { cleanup(); vi.restoreAllMocks(); globalThis.devicePixelRatio = 1; });

    /** The footprint centred by flex at `left`, `top` (CSS px), before any nudge. */
    function drawAt(left, top, ratio) {
        globalThis.devicePixelRatio = ratio;
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
            if (!this.hasAttribute('data-mat-footprint')) return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
            const dx = parseFloat(this.style.left) || 0;
            const dy = parseFloat(this.style.top) || 0;
            return { left: left + dx, top: top + dy, right: left + dx + 1632, bottom: top + dy + 884, width: 1632, height: 884 };
        });
        const { container } = render(React.createElement(DndContext, null, React.createElement(Board)));
        const el = container.querySelector('[data-mat-footprint]');
        const r = el.getBoundingClientRect();
        return { el, left: r.left, top: r.top };
    }

    it.each([[156.5, 66.5, 1], [214, 66.5, 1], [131.2, 40.3, 1.25]])('centred at %s, %s (%s device px a CSS px): moved under half a device pixel onto a whole one', (left, top, ratio) => {
        const at = drawAt(left, top, ratio);
        for (const [v, was] of [[at.left, left], [at.top, top]]) {
            expect(Math.abs(v * ratio - Math.round(v * ratio))).toBeLessThan(1e-6);
            expect(Math.abs(v - was) * ratio).toBeLessThanOrEqual(0.5 + 1e-6);
        }
        expect(at.el.style.transform || '').toBe('');
    });
});
