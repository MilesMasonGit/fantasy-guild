// @vitest-environment jsdom
import { describe, it, expect, beforeEach, beforeAll, afterAll, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as Flags from '../systems/board/Flags.js';
import * as EnemyMotion from '../systems/board/EnemyMotion.js';
import * as HeroMotion from '../systems/board/HeroMotion.js';
import * as Orders from '../systems/board/Orders.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { setMatTuning, resetMatTuning } from '../config/matTuning.js';
import { MatBoard } from '../ui/components/board/MatBoard.jsx';
import { MatFitProvider } from '../ui/components/board/MatFitContext.jsx';
import { HERO_HIT_PX, HERO_BOX_PX } from '../ui/components/board/boardConstants.js';
import { snapToDevice } from '../ui/utils/devicePixel.js';
import { installDrawingPause, WINDOW_MINIMISED_EVENT } from '../ui/drawingPause.js';
import { placeAt, clearMat } from './fixtures/mat.js';
import { drawnPoint } from './fixtures/drawnPoint.js';

// An enemy walks only to step aside for a crowded fight (`FightRoom`): here one steps back and
// forth across the mat for as long as the test runs.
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
vi.mock('../systems/core/NotificationSystem.js', () => import('./fixtures/mocks/notificationSystem.js'));
vi.mock('../systems/progression/RegistryManager.js', () => import('./fixtures/mocks/registryManager.js'));

/**
 * ⭐ **Minimised, a walker draws nothing; restored, it stands where it is in the first frame.** The
 * desktop app's page stays visible while minimised (WebView2 is not told), so a walker's glide, a
 * CSS transition, made the page draw every frame (165 a second) whenever anyone walked. Minimised,
 * the steps write nothing; the window back, each walker is written once, at the engine's point,
 * without a glide, before anything is drawn.
 */

const h = React.createElement;
const minimise = (on) => window.dispatchEvent(new CustomEvent(WINDOW_MINIMISED_EVENT, { detail: on }));

/** Every write of a walker's place or glide on `els`, from here on. */
function watchWrites(els) {
    const styles = new Set(els.map(el => el.style));
    const spies = ['transform', 'translate', 'transition'].map(p => vi.spyOn(CSSStyleDeclaration.prototype, p, 'set'));
    return {
        count: () => spies.reduce((n, s) => n + s.mock.contexts.filter(c => styles.has(c)).length, 0),
        stop: () => spies.forEach(s => s.mockRestore())
    };
}

let uninstall = null;
beforeAll(() => Flags.init());
afterAll(() => { Flags.teardown(); resetMatTuning(); });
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
    uninstall = installDrawingPause();
});
afterEach(() => {
    cleanup();
    minimise(false);                                   // a failed test must not leave the next one minimised
    uninstall();
    vi.restoreAllMocks();
    pacing.id = null;
    BoardState.setInstantArrival(true);
    clearMat();
});

describe('⭐ a walking enemy, minimised and restored', () => {
    /** An enemy pacing between two points, the mat drawn at a fit of 1, a few steps into its walk. */
    async function pacingEnemy() {
        setMatTuning('enemyWalkSpeed', 100);
        const camp = placeAt('fixture_wg_camp', 800, 500);
        const enemy = placeAt('fixture_enemy', 920, 500);
        enemy.tether = camp.id;
        pacing.id = enemy.id;
        pacing.leg = 0;
        pacing.ends = [{ x: 1180, y: 640 }, { x: 620, y: 400 }];
        pacing.plan = { ...pacing.ends[0] };
        const view = render(h(DndContext, null, h(MatFitProvider, { value: 1 }, h(MatBoard))));
        const boxes = () => [
            view.container.querySelector(`[data-token-id="${enemy.id}"][data-token-art]`),
            view.container.querySelector(`[data-token-overlay="${enemy.id}"]`)
        ];
        for (let i = 0; i < 5; i++) await act(async () => { EnemyMotion.tick(100); });
        expect(boxes()[0].style.transition).toMatch(/steps\(/);
        return { enemy, view, boxes };
    }

    /** Where the engine says the enemy's boxes stand, on whole device pixels at a fit of 1. */
    const placeOf = (enemy, el) => {
        const half = parseFloat(el.style.width) / 2;
        return { x: snapToDevice(enemy.x - half, 1), y: snapToDevice(enemy.y - half, 1) };
    };

    it('minimised, its steps write nothing on its boxes, though it walks on', async () => {
        const { enemy, boxes } = await pacingEnemy();
        minimise(true);
        const was = boxes().map(drawnPoint);
        const at = { x: enemy.x, y: enemy.y };
        const writes = watchWrites(boxes());
        for (let i = 0; i < 10; i++) await act(async () => { EnemyMotion.tick(100); });
        expect(enemy.x !== at.x || enemy.y !== at.y).toBe(true);
        expect(writes.count()).toBe(0);
        expect(boxes().map(drawnPoint)).toEqual(was);
        writes.stop();
    });

    it('restored, its boxes stand where the engine says before anything is drawn, without a glide; then it glides on', async () => {
        const { enemy, boxes } = await pacingEnemy();
        minimise(true);
        for (let i = 0; i < 10; i++) await act(async () => { EnemyMotion.tick(100); });
        minimise(false);                               // no React render between this and the checks
        for (const el of boxes()) {
            expect(drawnPoint(el)).toEqual(placeOf(enemy, el));
            expect(el.style.transition).toBe('none');
        }
        await act(async () => {});                     // the stores read once, and the mat redraws
        for (const el of boxes()) {
            expect(drawnPoint(el)).toEqual(placeOf(enemy, el));
            expect(el.style.transition).toBe('none');
        }
        await act(async () => { EnemyMotion.tick(100); });
        for (const el of boxes()) {
            expect(drawnPoint(el)).toEqual(placeOf(enemy, el));
            expect(el.style.transition).toMatch(/steps\(/);
        }
    });

    it('gone while minimised, nothing is written on its old boxes when the window comes back', async () => {
        const { boxes } = await pacingEnemy();
        minimise(true);
        await act(async () => { EnemyMotion.tick(100); });
        const els = boxes();
        cleanup();
        const writes = watchWrites(els);
        minimise(false);
        expect(writes.count()).toBe(0);
        writes.stop();
    });
});

describe('⭐ a walking hero, minimised and restored', () => {
    /** Hero `h1` sent 300 u across bare ground at 120 u/s, the mat drawn at a fit of 1, a few steps in. */
    async function walkingHero() {
        BoardState.setInstantArrival(false);
        setMatTuning('walkSpeed', 120);
        setMatTuning('potterRadius', 0);
        GameState.state.heroes = [{ id: 'h1', name: 'h1', status: 'idle', level: 50, skills: { forestry: { level: 50, xp: 0 } }, hp: { current: 100, max: 100 } }];
        placeAt('fixture_producer', 1500, 500);
        const view = render(h(DndContext, null, h(MatFitProvider, { value: 1 }, h(MatBoard))));
        await act(async () => { Orders.orderAt('h1', { x: 1200, y: 500 }); });
        await act(async () => { Orders.orderAt('h1', { x: 1500, y: 500 }); });
        const figure = () => view.container.querySelector('[data-board-hero="h1"]');
        for (let i = 0; i < 3; i++) await act(async () => { BoardRunner.tick(100); });
        expect(HeroMotion.isWalking('h1')).toBe(true);
        expect(figure().style.transition).toMatch(/steps\(/);
        return { figure };
    }

    /** Where the engine says the hero's box stands, on whole device pixels at a fit of 1. */
    const placeOfHero = () => {
        const p = HeroMotion.bodyView('h1');
        return { x: snapToDevice(p.x - HERO_HIT_PX / 2, 1), y: snapToDevice(p.y - HERO_BOX_PX / 2, 1) };
    };

    it('minimised, its steps write nothing on its box, though it walks on', async () => {
        const { figure } = await walkingHero();
        minimise(true);
        const was = drawnPoint(figure());
        const at = { ...HeroMotion.bodyView('h1') };
        const writes = watchWrites([figure()]);
        for (let i = 0; i < 5; i++) await act(async () => { BoardRunner.tick(100); });
        expect(HeroMotion.isWalking('h1')).toBe(true);
        expect(HeroMotion.bodyView('h1').x).not.toBe(at.x);
        expect(writes.count()).toBe(0);
        expect(drawnPoint(figure())).toEqual(was);
        writes.stop();
    });

    it('restored, its box stands where the engine says before anything is drawn, without a glide; then it glides on', async () => {
        const { figure } = await walkingHero();
        minimise(true);
        for (let i = 0; i < 5; i++) await act(async () => { BoardRunner.tick(100); });
        minimise(false);
        expect(drawnPoint(figure())).toEqual(placeOfHero());
        expect(figure().style.transition).toBe('none');
        await act(async () => {});
        expect(drawnPoint(figure())).toEqual(placeOfHero());
        expect(figure().style.transition).toBe('none');
        await act(async () => { BoardRunner.tick(100); });
        expect(HeroMotion.isWalking('h1')).toBe(true);
        expect(drawnPoint(figure())).toEqual(placeOfHero());
        expect(figure().style.transition).toMatch(/steps\(/);
    });

    it('gone while minimised, nothing is written on its old box when the window comes back', async () => {
        const { figure } = await walkingHero();
        minimise(true);
        await act(async () => { BoardRunner.tick(100); });
        const el = figure();
        cleanup();
        const writes = watchWrites([el]);
        minimise(false);
        expect(writes.count()).toBe(0);
        writes.stop();
    });
});
