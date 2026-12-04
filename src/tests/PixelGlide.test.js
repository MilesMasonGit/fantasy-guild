// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, act } from '@testing-library/react';
import { cubicBezier, EASE_OUT, pixelGlideKeyframes, GLIDE_POSE_MS } from '../ui/components/board/fx/pixelGlide.js';
import { GuildHallBoard, HALL_GLIDE_MS } from '../ui/components/board/GuildHallBoard.jsx';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { GUILD_UPGRADES } from '../config/guildUpgrades.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn(), notify: vi.fn()
}));

/**
 * ⭐ **A view glides onto a picked star or box in whole device pixels** (brief 1080). The Guild
 * Hall's sky centring on a star and the Encyclopedia's chart sliding to a box glided by a CSS
 * transition, which Chrome ran on the compositor through every fraction of a pixel: every picture
 * in the view was drawn resampled mid-glide (measured: 22 of 346 picture-frames on the star map,
 * 51 of 121 on the chart, at 1920 × 1080). Now each glide is held poses, each on a whole device
 * pixel, on the same eased curve.
 */

const translateOf = (k) => {
    const m = /^translate\((-?[\d.]+)px, (-?[\d.]+)px\)$/.exec(k.transform);
    return { x: Number(m[1]), y: Number(m[2]) };
};
const whole = (v, ratio) => Math.abs(v * ratio - Math.round(v * ratio)) < 1e-6;

describe('cubicBezier: CSS easing curves in script', () => {
    it('starts at 0, ends at 1, and climbs all the way', () => {
        const f = cubicBezier(0.2, 0.8, 0.2, 1);
        expect(f(0)).toBe(0);
        expect(f(1)).toBe(1);
        let last = 0;
        for (let i = 1; i <= 100; i++) {
            const v = f(i / 100);
            expect(v).toBeGreaterThanOrEqual(last - 1e-9);
            last = v;
        }
    });

    it('is the curve CSS draws: a point on the bezier at any time reads back its height', () => {
        // x(s) and y(s) of cubic-bezier(0, 0, 0.58, 1): the solver must find y for x.
        const xAt = (s) => 3 * (1 - s) ** 2 * s * 0 + 3 * (1 - s) * s ** 2 * 0.58 + s ** 3;
        const yAt = (s) => 3 * (1 - s) ** 2 * s * 0 + 3 * (1 - s) * s ** 2 * 1 + s ** 3;
        for (const s of [0.1, 0.25, 0.5, 0.75, 0.9]) expect(EASE_OUT(xAt(s))).toBeCloseTo(yAt(s), 6);
    });
});

describe('pixelGlideKeyframes: held poses on whole device pixels', () => {
    it('every pose on a whole device pixel, held, from the start to the target', () => {
        for (const ratio of [1, 1.25, 1.5]) {
            const from = { x: 0, y: 0 };
            const to = { x: -317.6, y: 141.2 };
            const ks = pixelGlideKeyframes(from, to, { ms: 300, ratio });
            expect(ks.length).toBe(Math.round(300 / GLIDE_POSE_MS) + 1);
            for (const k of ks.slice(0, -1)) {
                const p = translateOf(k);
                expect(whole(p.x, ratio) && whole(p.y, ratio), `${k.transform} at ${ratio}`).toBe(true);
                expect(k.easing).toBe('steps(1, end)');
            }
            expect(translateOf(ks[0])).toEqual({ x: 0, y: 0 });
            expect(ks[ks.length - 1]).toEqual({ offset: 1, transform: 'translate(-317.6px, 141.2px)' });
            for (let i = 1; i < ks.length; i++) expect(ks[i].offset).toBeGreaterThan(ks[i - 1].offset);
        }
    });

    it('follows its curve: fast out, gentle in, as the CSS transition it replaces', () => {
        const ks = pixelGlideKeyframes({ x: 0, y: 0 }, { x: 400, y: 0 }, { ms: 320, ease: cubicBezier(0.2, 0.8, 0.2, 1) });
        const xs = ks.map(k => translateOf(k).x);
        // Half the way within the first fifth of the time.
        expect(xs[Math.round(xs.length / 5)]).toBeGreaterThan(200);
        expect(xs.every((x, i) => i === 0 || x >= xs[i - 1])).toBe(true);
    });
});

describe('the views glide by held poses, never by a transition', () => {
    it('the Encyclopedia chart: no CSS transition left on its canvas, the glide played as poses', () => {
        const code = readFileSync(resolve(__dirname, '../ui/components/encyclopedia/EncyclopediaChartView.jsx'), 'utf8');
        expect(code).not.toMatch(/transition:\s*gliding/);
        expect(code).not.toMatch(/'transform \d+ms/);
        expect(code).toMatch(/playPixelGlide\(el, from, view/);
    });

    describe('the Guild Hall sky centring on a picked star', () => {
        let calls;
        const sizes = { clientWidth: 300, clientHeight: 200 };
        beforeEach(() => {
            GameState.initNew();
            GameState.state.heroes = [];
            GameState.state.progress.guildUpgrades = {};
            InventoryManager.init();
            calls = [];
            // jsdom draws nothing: the sky's view gets a small box, so the sky is bigger and pans.
            for (const [k, v] of Object.entries(sizes)) {
                vi.spyOn(HTMLElement.prototype, k, 'get').mockImplementation(function () {
                    return this.hasAttribute?.('data-hall-sky-view') ? v : 0;
                });
            }
            Element.prototype.animate = vi.fn(function (keyframes, timing) {
                const anim = { keyframes, timing, el: this, playState: 'running', cancel: vi.fn(), onfinish: null };
                calls.push(anim);
                return anim;
            });
        });
        afterEach(() => {
            vi.restoreAllMocks();
            delete Element.prototype.animate;
        });

        it('glides over its time in whole-pixel poses and ends where the board is placed, with no transition', () => {
            const far = GUILD_UPGRADES.find(d => Math.abs(d.node?.x || 0) > 2) || GUILD_UPGRADES[0];
            const view = render(React.createElement(GuildHallBoard, { selectedUpgradeId: null }));
            const board = () => view.container.querySelector('[data-guild-hall-board]');
            act(() => { view.rerender(React.createElement(GuildHallBoard, { selectedUpgradeId: far.id })); });
            const glides = calls.filter(c => c.el === board());
            expect(glides.length).toBe(1);
            const { keyframes, timing } = glides[0];
            expect(timing.duration).toBe(HALL_GLIDE_MS);
            for (const k of keyframes) expect(Number.isInteger(translateOf(k).x) && Number.isInteger(translateOf(k).y), k.transform).toBe(true);
            expect(keyframes[keyframes.length - 1].transform).toBe(board().style.transform);
            expect(board().style.transition).toBe('');
        });
    });
});
