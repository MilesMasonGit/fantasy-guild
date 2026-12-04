// @vitest-environment jsdom
import { describe, it, expect, beforeEach, beforeAll, afterAll, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as Flags from '../systems/board/Flags.js';
import * as EnemyMotion from '../systems/board/EnemyMotion.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { setMatTuning, resetMatTuning } from '../config/matTuning.js';
import { TICK_INTERVAL_MS } from '../config/loopConstants.js';
import { MatBoard } from '../ui/components/board/MatBoard.jsx';
import { MatFitProvider } from '../ui/components/board/MatFitContext.jsx';
import { walkerGlide, walkerGlideAxes } from '../ui/components/board/walkerGlide.js';
import { snapToDevice } from '../ui/utils/devicePixel.js';
import { setDrawn } from '../ui/dev/perf/drawSwitches.js';
import { placeAt, clearMat } from './fixtures/mat.js';
import { drawnPoint } from './fixtures/drawnPoint.js';

const renders = { MatBoard: 0 };
vi.mock('../ui/dev/perf/PerfProfiler.jsx', async (orig) => ({
    ...(await orig()),
    usePerfRenderCount: (id) => { renders[id] = (renders[id] || 0) + 1; }
}));
// An enemy walks only to step aside for a crowded fight (`FightRoom`): here one steps back and
// forth across the mat for as long as the test runs, at full Enemy walk speed.
const pacing = vi.hoisted(() => ({ id: null, leg: 0, ends: [], plan: null }));
vi.mock('../systems/board/FightRoom.js', async (orig) => ({
    ...(await orig()),
    pruneSteps: () => {},
    steppingIds: () => (pacing.id ? [pacing.id] : []),
    stepOf: (id) => (id === pacing.id ? pacing.plan : null),
    finishStep: () => {
        pacing.leg = 1 - pacing.leg;
        pacing.plan = { ...pacing.ends[pacing.leg] };
    }
}));
vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ **A walking enemy glides a whole screen pixel at a time.** Its boxes are painted on the main
 * thread (the crisp-pixel rule), so a smooth one-tick glide made Chrome redo its layer and paint
 * work on every frame of every step. Each step now jumps in whole screen pixels, one jump per pixel
 * of its longer axis, so the frames between jumps cost nothing. Pixel art painted there only
 * ever shows whole-pixel moves, so the walk looks the same.
 */

describe('walkerGlide: one jump per screen pixel of the longer axis', () => {
    const glide = (n) => `transform ${TICK_INTERVAL_MS}ms steps(${n}, start)`;

    it('counts screen pixels, not mat units', () => {
        expect(walkerGlide(5, 0, 1)).toBe(glide(5));
        expect(walkerGlide(5, 0, 0.5)).toBe(glide(3));      // 2.5 px: three jumps of under a pixel
        expect(walkerGlide(10, 0, 0.3)).toBe(glide(3));
        expect(walkerGlide(4, 0, 0.5 * 2)).toBe(glide(4));  // a fit of 0.5 at a device pixel ratio of 2
    });

    it('takes the longer axis, either way', () => {
        expect(walkerGlide(-3, 4, 1)).toBe(glide(4));
        expect(walkerGlide(3, -7.2, 1)).toBe(glide(8));
    });

    it('never jumps more than a pixel on either axis', () => {
        for (const [dx, dy, unit] of [[4.5, 0, 0.31], [3.2, 3.2, 0.62], [9, -1, 1.27], [0.4, 7.9, 2]]) {
            const n = Number(/steps\((\d+)/.exec(walkerGlide(dx, dy, unit))[1]);
            expect(Math.abs(dx) * unit / n).toBeLessThanOrEqual(1);
            expect(Math.abs(dy) * unit / n).toBeLessThanOrEqual(1);
        }
    });

    it('a step of a pixel or less, or none, simply lands', () => {
        expect(walkerGlide(0, 0, 1)).toBe('none');
        expect(walkerGlide(1, 1, 1)).toBe('none');
        expect(walkerGlide(4, 2, 0.25)).toBe('none');
        expect(walkerGlide(NaN, 2, 1)).toBe('none');
    });

    it('a whole number of pixels is not counted one over', () => {
        expect(walkerGlide(0.1 + 0.2, 0, 10)).toBe(glide(3));
    });
});

/**
 * ⭐ **A walker's box glides a whole device pixel at a time on each axis** (brief 1080). One glide
 * for both axes jumped whole pixels on the longer one only: the shorter passed through fractions, a
 * half among them, where an animation sheet draws rows of 1 and 3 px. Across rides `transform`,
 * down the `translate` property, each stepped by its own pixels.
 */
describe('walkerGlideAxes: each axis its own whole device pixels', () => {
    const across = (n) => `transform ${TICK_INTERVAL_MS}ms steps(${n}, start)`;
    const down = (n) => `translate ${TICK_INTERVAL_MS}ms steps(${n}, start)`;

    it('counts each axis in device pixels between two drawn places', () => {
        expect(walkerGlideAxes(5, 0, 1)).toBe(across(5));
        expect(walkerGlideAxes(0, -7, 1)).toBe(down(7));
        expect(walkerGlideAxes(9, 4, 1)).toBe(`${across(9)}, ${down(4)}`);
        expect(walkerGlideAxes(10, 20 / 3, 0.3)).toBe(across(3) + ', ' + down(2));
        expect(walkerGlideAxes(4, 3, 0.5 * 2)).toBe(`${across(4)}, ${down(3)}`);  // fit 0.5 at a ratio of 2
    });

    it('every jump on either axis is exactly one device pixel', () => {
        for (const [dx, dy, unit] of [[9, 4, 1], [10 / 0.85, 3 / 0.85, 0.85], [8 / 1.0625, -5 / 1.0625, 0.85 * 1.25]]) {
            const t = walkerGlideAxes(dx, dy, unit);
            const n = (prop) => Number(new RegExp(`${prop} \\d+ms steps\\((\\d+)`).exec(t)?.[1] ?? 1);
            expect(Math.abs(dx) * unit / n('transform')).toBeCloseTo(1, 9);
            expect(Math.abs(dy) * unit / n('translate')).toBeCloseTo(1, 9);
        }
    });

    it('an axis of a pixel or less lands; both, and it is none', () => {
        expect(walkerGlideAxes(1, 6, 1)).toBe(down(6));
        expect(walkerGlideAxes(6, 1, 1)).toBe(across(6));
        expect(walkerGlideAxes(1, -1, 1)).toBe('none');
        expect(walkerGlideAxes(NaN, 0, 1)).toBe('none');
    });
});

registerTokenTypes({
    fixture_wg_camp: {
        id: 'fixture_wg_camp', name: 'Fixture WG Camp', tokenType: 'resource',
        rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature',
        spawner: { spawns: [{ typeId: 'fixture_enemy', weight: 1 }], allowance: 4, intervalMs: 99999999, upkeep: [] }
    }
});

const h = React.createElement;

describe('⭐ on the mat: a walking enemy’s boxes glide in whole device pixels, each axis its own', () => {
    beforeAll(() => Flags.init());
    afterAll(() => { Flags.teardown(); resetMatTuning(); });
    afterEach(() => { cleanup(); pacing.id = null; setDrawn('walkDraw', true); });

    beforeEach(() => {
        vi.clearAllMocks();
        resetMatTuning();
        GameState.initNew();
        InventoryManager.init();
        SpriteLayer.init();
        BoardCombat.clearAll();
        TileModifiers.clearAll();
        clearMat();
        GameState.state.heroes = [];
        setMatTuning('enemyWalkSpeed', 100);
    });

    /** Walks the enemy 300 ticks, calling `check` after each step it takes while still walking. */
    async function walk(fit, check) {
        const camp = placeAt('fixture_wg_camp', 800, 500);
        const enemy = placeAt('fixture_enemy', 920, 500);
        enemy.tether = camp.id;
        pacing.id = enemy.id;
        pacing.leg = 0;
        pacing.ends = [{ x: 1180, y: 640 }, { x: 620, y: 400 }];
        pacing.plan = { ...pacing.ends[0] };
        const { container } = render(h(DndContext, null, h(MatFitProvider, { value: fit }, h(MatBoard))));
        const art = () => container.querySelector(`[data-token-id="${enemy.id}"][data-token-art]`);
        const overlay = () => container.querySelector(`[data-token-overlay="${enemy.id}"]`);
        let steps = 0;
        for (let i = 0; i < 300; i++) {
            const p0 = { x: enemy.x, y: enemy.y };
            const d0 = art() ? drawnPoint(art()) : null;
            const walking0 = EnemyMotion.walkFacingOf(enemy.id) != null;
            const r0 = renders.MatBoard;
            await act(async () => { EnemyMotion.tick(100); });
            const moved = enemy.x !== p0.x || enemy.y !== p0.y;
            if (!moved || EnemyMotion.walkFacingOf(enemy.id) == null) continue;
            steps++;
            const d1 = drawnPoint(art());
            const drawn = d0 ? { dx: d1.x - d0.x, dy: d1.y - d0.y } : { dx: 0, dy: 0 };
            check([art(), overlay()], enemy.x - p0.x, enemy.y - p0.y, enemy, walking0 && renders.MatBoard > r0, drawn);
        }
        return steps;
    }

    it('every step, both boxes: stepped by the device pixels it covers on each axis, never a smooth glide', async () => {
        const seen = new Set();
        const steps = await walk(1, (boxes, dx, dy, enemy, rendered, drawn) => {
            for (const el of boxes) {
                expect(el.style.transition).toBe(walkerGlideAxes(drawn.dx, drawn.dy, 1));
                expect(el.style.transition).not.toMatch(/linear/);
                seen.add(el.style.transition);
            }
        });
        expect(steps).toBeGreaterThan(50);
        // 100 u/s on a slant of 560 by 240: about 9.2 u across and 3.9 down a tick, so nine or ten
        // jumps across and three or four down at a fit of 1, each a whole pixel.
        expect([...seen].some(t => /transform 100ms steps\((9|10), start\)/.test(t))).toBe(true);
        expect([...seen].some(t => /translate 100ms steps\((3|4), start\)/.test(t))).toBe(true);
    });

    it('at the mat’s fit: a smaller mat takes fewer jumps', async () => {
        const fit = 0.3;
        const seen = new Set();
        const steps = await walk(fit, (boxes, dx, dy, enemy, rendered, drawn) => {
            for (const el of boxes) {
                expect(el.style.transition).toBe(walkerGlideAxes(drawn.dx, drawn.dy, fit));
                seen.add(el.style.transition);
            }
        });
        expect(steps).toBeGreaterThan(50);
        // About 2.8 device px across a tick at 0.3: two or three jumps.
        expect([...seen].some(t => /transform 100ms steps\(3, start\)/.test(t))).toBe(true);
    });

    it('the boxes stand where the engine says, on the nearest whole device pixel', async () => {
        for (const fit of [1, 0.85]) {
            await walk(fit, (boxes, dx, dy, enemy) => {
                const half = parseFloat(boxes[0].style.width) / 2;
                for (const el of boxes) {
                    const at = drawnPoint(el);
                    expect(at).toEqual({ x: snapToDevice(enemy.x - half, fit), y: snapToDevice(enemy.y - half, fit) });
                    for (const v of [at.x, at.y]) expect(Math.abs(v * fit - Math.round(v * fit))).toBeLessThan(1e-6);
                    expect(Math.abs(at.x - (enemy.x - half)) * fit).toBeLessThanOrEqual(0.5 + 1e-9);
                    expect(Math.abs(at.y - (enemy.y - half)) * fit).toBeLessThanOrEqual(0.5 + 1e-9);
                }
            });
            cleanup();
        }
    });

    it('with the walk drawing switched off, a step simply lands', async () => {
        setDrawn('walkDraw', false);
        const steps = await walk(1, (boxes) => {
            for (const el of boxes) expect(el.style.transition).toBe('none');
        });
        expect(steps).toBeGreaterThan(50);
    });

    it('a mat re-render mid-walk keeps the step’s glide', async () => {
        // MatBoard re-renders for a walker when it crosses another Token; React must not put
        // back a glide of its own over the one the step set.
        placeAt('fixture_producer', 800, 540);
        let renderedSteps = 0;
        await walk(1, (boxes, dx, dy, enemy, rendered, drawn) => {
            if (!rendered) return;
            renderedSteps++;
            for (const el of boxes) expect(el.style.transition).toBe(walkerGlideAxes(drawn.dx, drawn.dy, 1));
        });
        expect(BoardState.tokens().length).toBe(3);
        expect(renderedSteps).toBeGreaterThan(2);
    });

    it('a step writes only what changed: a steady walk keeps its glide without writing it again', async () => {
        // Each write is a CSS parse and a restyle inside the engine tick (T-200).
        const transitionSet = vi.spyOn(CSSStyleDeclaration.prototype, 'transition', 'set');
        const transformSet = vi.spyOn(CSSStyleDeclaration.prototype, 'transform', 'set');
        let artStyle = null;
        let walkingSteps = 0;
        await walk(1, (boxes, dx, dy, enemy, rendered, drawn) => {
            artStyle = boxes[0].style;
            walkingSteps++;
            // What the boxes carry is unchanged: this step's glide, at the engine's point.
            for (const el of boxes) expect(el.style.transition).toBe(walkerGlideAxes(drawn.dx, drawn.dy, 1));
        });
        const onArt = (spy) => spy.mock.contexts.filter(c => c === artStyle).length;
        expect(walkingSteps).toBeGreaterThan(50);
        expect(onArt(transformSet)).toBeGreaterThanOrEqual(walkingSteps);
        // Every step used to write it; now only a step whose glide differs from the last one does.
        expect(onArt(transitionSet)).toBeLessThan(walkingSteps * 0.75);
        transitionSet.mockRestore();
        transformSet.mockRestore();
    });
});
