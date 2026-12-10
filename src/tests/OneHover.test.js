// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Flags from '../systems/board/Flags.js';
import * as Orders from '../systems/board/Orders.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import { resetMatTuning } from '../config/matTuning.js';
import { matW, matH } from '../config/matGeometry.js';
import { MatBoard } from '../ui/components/board/MatBoard.jsx';
import { MAT_Z } from '../ui/components/board/matLayers.js';
import { RING_REST_MS } from '../ui/components/board/hoverRest.js';
import { topHover, HOVER_KIND } from '../ui/components/board/hoverPick.js';
import { placeAt, clearMat } from './fixtures/mat.js';
import { pointerOn, matOf } from './fixtures/matHover.js';
import { setAlphaMaskForTests } from '../ui/utils/alphaHitTest.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ **One hover at a time** (owner 2026-12-10): where hoverable things overlap (loot lying on a
 * Token, a hero standing on one), only the top one shows its hover, by the mat's draw order; and
 * the hover target changes only when the pointer moves, so a hero idling across a hovered Token
 * does not take the hover from it.
 */

const h = React.createElement;
const ORE = 'fixture_copper_ore';
const later = (ms) => act(() => { vi.advanceTimersByTime(ms); });
/** The mat reads the engine in a microtask after its news. */
const engine = (fn) => act(async () => { fn(); });
const art = (c, id) => c.querySelector(`[data-token-art][data-token-id="${id}"]`);
const overlay = (c, id) => c.querySelector(`[data-token-overlay="${id}"]`);
const tokenName = (c, id) => overlay(c, id)?.querySelector('[data-token-name]') ?? null;
/** A hovered Token's badges come up over the heroes: the mat's own mark of the Token it hovers. */
const raised = (c, id) => overlay(c, id)?.style.zIndex === String(MAT_Z.HOVERED_BADGES);
const heroEl = (c, id = 'h1') => c.querySelector(`[data-board-hero="${id}"]`);
const heroName = (c, id = 'h1') => heroEl(c, id).querySelector('[data-token-name]');
const pileEl = (c) => c.querySelector('[data-item-sprite]');
const piles = () => SpriteLayer.getSprites().filter(s => s.kind !== 'token');
const hero = (id, name) => ({
    id, name, spriteId: 'recruit', status: 'idle', level: 5,
    skills: { forestry: { level: 10, xp: 0 } }, hp: { current: 100, max: 100 }
});

function mount() {
    const view = render(h(DndContext, null, h(MatBoard)));
    const root = matOf(view.container);
    root.getBoundingClientRect = () => ({ left: 0, top: 0, width: matW(), height: matH(), right: matW(), bottom: matH(), x: 0, y: 0 });
    return { ...view, root };
}

beforeAll(() => Flags.init());
afterAll(() => { Flags.teardown(); resetMatTuning(); });
beforeEach(() => {
    vi.useFakeTimers();
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    clearMat();
    GameState.state.board.sprites = [];
    GameState.state.heroes = [];
    HTMLElement.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    delete HTMLElement.prototype.animate;
});

describe('the top one wins, by the mat\'s draw order', () => {
    it('loot over every hero, every hero over every Token and flag', () => {
        expect(topHover({ loot: 'p', hero: 'h', token: 't', flag: 'f' })).toEqual({ kind: HOVER_KIND.LOOT, id: 'p' });
        expect(topHover({ hero: 'h', token: 't', flag: 'f' })).toEqual({ kind: HOVER_KIND.HERO, id: 'h' });
        expect(topHover({ token: 't', flag: 'f' })).toEqual({ kind: HOVER_KIND.TOKEN, id: 't' });
        expect(topHover({ flag: 'f' })).toEqual({ kind: HOVER_KIND.FLAG, id: 'f' });
        expect(topHover({})).toEqual({ kind: null, id: null });
        expect(MAT_Z.LOOT).toBeGreaterThan(MAT_Z.WALKING_HERO);
        expect(MAT_Z.STANDING_HERO).toBeGreaterThan(MAT_Z.TOKEN_BASE);
    });

    it('⭐ loot lying on a Token: only the loot shows its hover', () => {
        const t = placeAt('fixture_producer', 600, 500);
        act(() => { SpriteLayer.addSprite('item', ORE, 1, { centre: { x: 600, y: 500 } }); });
        const { container } = mount();
        act(() => { pointerOn(pileEl(container), { x: 600, y: 500 }); });
        expect(pileEl(container).getAttribute('data-loot-hovered')).toBe('true');
        expect(art(container, t.id).getAttribute('data-outline')).toBeNull();
        expect(raised(container, t.id)).toBe(false);
        later(RING_REST_MS);
        expect(container.querySelector('[data-loot-name]')).not.toBeNull();
        expect(tokenName(container, t.id)).toBeNull();
        expect(container.querySelector(`[data-token-speech="${t.id}"]`)).toBeNull();
    });

    it('moving off the loot onto its Token collects the pile and hovers the Token', () => {
        const t = placeAt('fixture_producer', 600, 500);
        act(() => { SpriteLayer.addSprite('item', ORE, 2, { centre: { x: 600, y: 500 } }); });
        const { container, root } = mount();
        act(() => { pointerOn(pileEl(container), { x: 600, y: 500 }); });
        act(() => { pointerOn(root, { x: 610, y: 500 }); });
        expect(piles()).toHaveLength(0);
        expect(InventoryManager.getItemCount(ORE)).toBe(2);
        expect(art(container, t.id).getAttribute('data-outline')).toBe('hover');
        expect(raised(container, t.id)).toBe(true);
    });

    it('⭐ a hero standing on a Token: only the hero shows their hover', () => {
        const job = placeAt('fixture_producer', 900, 500);
        GameState.state.heroes = [hero('h1', 'Aela')];
        Orders.orderAt('h1', { x: job.x, y: job.y });
        expect(Flags.statusOf('h1')).toMatchObject({ state: 'working', instanceId: job.id });
        const { container } = mount();
        act(() => { pointerOn(heroEl(container), { x: job.x, y: job.y }); });
        expect(heroEl(container).getAttribute('data-outline')).toBe('hover');
        expect(raised(container, job.id)).toBe(false);
        later(RING_REST_MS);
        expect(heroName(container).firstElementChild.textContent).toBe('Aela');
        expect(tokenName(container, job.id)).toBeNull();
    });
});

describe('the hover is picked again only when the pointer moves', () => {
    it('⭐ a hero walking under a still pointer leaves the hover on the Token; the next move gives it to the hero', () => {
        const t = placeAt('fixture_producer', 600, 500);
        GameState.state.heroes = [hero('h1', 'Aela')];
        Orders.orderAt('h1', { x: 250, y: 200 });
        const { container, root } = mount();
        act(() => { pointerOn(root, { x: t.x, y: t.y }); });
        expect(raised(container, t.id)).toBe(true);

        // The hero arrives under the still pointer: the page says so as the browser would, with
        // boundary events and the same point again.
        act(() => {
            fireEvent.mouseOver(heroEl(container));
            fireEvent.mouseEnter(heroEl(container));
            fireEvent.pointerOver(heroEl(container));
            fireEvent.pointerMove(heroEl(container), { clientX: t.x, clientY: t.y });
        });
        expect(raised(container, t.id)).toBe(true);
        expect(heroEl(container).getAttribute('data-outline')).toBeNull();
        later(RING_REST_MS);
        expect(tokenName(container, t.id)).not.toBeNull();
        expect(heroName(container)).toBeNull();

        act(() => { pointerOn(heroEl(container), { x: t.x + 2, y: t.y }); });
        expect(heroEl(container).getAttribute('data-outline')).toBe('hover');
        expect(raised(container, t.id)).toBe(false);
        expect(tokenName(container, t.id)).toBeNull();
    });

    it('loot landing under a still pointer takes no hover and is not collected', async () => {
        const t = placeAt('fixture_producer', 600, 500);
        const { container, root } = mount();
        act(() => { pointerOn(root, { x: t.x, y: t.y }); });
        await engine(() => SpriteLayer.addSprite('item', ORE, 1, { centre: { x: t.x, y: t.y } }));
        act(() => {
            fireEvent.mouseEnter(pileEl(container));
            fireEvent.pointerMove(pileEl(container), { clientX: t.x, clientY: t.y });
        });
        expect(pileEl(container).getAttribute('data-loot-hovered')).toBeNull();
        expect(raised(container, t.id)).toBe(true);
        later(RING_REST_MS);
        expect(container.querySelector('[data-loot-name]')).toBeNull();
        expect(piles()).toHaveLength(1);
    });

    it('⭐ a Token removed under a still pointer drops its hover cleanly; nothing takes it before a move', async () => {
        const t = placeAt('fixture_producer', 600, 500);
        const { container, root } = mount();
        act(() => { pointerOn(root, { x: t.x, y: t.y }); });
        later(RING_REST_MS);
        expect(tokenName(container, t.id)).not.toBeNull();

        await engine(() => {
            BoardState.removeToken(t.id);
            EventBus.publish(BOARD_EVENTS.TILE_CHANGED, { instanceId: t.id, typeId: null });
        });
        expect(overlay(container, t.id)).toBeNull();
        expect(container.querySelector('[data-outline="hover"]')).toBeNull();

        // Another Token arrives on the same spot: not hovered until the pointer moves.
        const next = placeAt('fixture_producer', 600, 500);
        await engine(() => EventBus.publish(BOARD_EVENTS.TILE_CHANGED, { instanceId: next.id, typeId: next.typeId }));
        later(RING_REST_MS);
        expect(overlay(container, next.id)).not.toBeNull();
        expect(raised(container, next.id)).toBe(false);
        expect(tokenName(container, next.id)).toBeNull();
        act(() => { pointerOn(root, { x: next.x + 1, y: next.y }); });
        expect(raised(container, next.id)).toBe(true);
    });

    describe('⭐ where a hero is drawn see-through, the hover is what is drawn beneath', () => {
        let realElementFromPoint;
        beforeEach(() => { realElementFromPoint = document.elementFromPoint; });
        afterEach(() => {
            if (realElementFromPoint) document.elementFromPoint = realElementFromPoint; else delete document.elementFromPoint;
        });

        /**
         * A hero whose box stands over Token `t`, its art solid or see-through everywhere, and the
         * browser's own hit test there: the hero's box while it takes the pointer, else the Token's circle.
         */
        function heroOverToken(container, t, solid) {
            const fig = heroEl(container);
            const img = fig.querySelector('img');
            setAlphaMaskForTests(img.getAttribute('src'), { width: 8, height: 3, data: new Uint8Array(24).fill(solid ? 255 : 0) });
            const box = { left: t.x - 30, top: t.y - 60, right: t.x + 30, bottom: t.y + 60, width: 60, height: 120, x: t.x - 30, y: t.y - 60 };
            fig.getBoundingClientRect = () => box;
            img.getBoundingClientRect = () => box;
            const hit = container.querySelector(`[data-token-hit="${t.id}"]`);
            document.elementFromPoint = () => (fig.style.pointerEvents !== 'none' ? fig : hit);
            return fig;
        }

        it('the pointer arriving from afar on a see-through pixel hovers the Token beneath, not the hero', () => {
            const t = placeAt('fixture_producer', 600, 500);
            GameState.state.heroes = [hero('h1', 'Aela')];
            Orders.orderAt('h1', { x: 250, y: 200 });
            const { container } = mount();
            const fig = heroOverToken(container, t, false);
            // The last move was elsewhere, so the browser hands this one to the hero's box.
            act(() => { fireEvent.pointerMove(fig, { clientX: t.x, clientY: t.y }); });
            expect(fig.getAttribute('data-outline')).toBeNull();
            expect(raised(container, t.id)).toBe(true);
            later(RING_REST_MS);
            expect(heroName(container)).toBeNull();
            expect(tokenName(container, t.id)).not.toBeNull();
        });

        it('a box the last move saw through, drawn solid at the next one, gives the hero the hover', () => {
            const t = placeAt('fixture_producer', 600, 500);
            GameState.state.heroes = [hero('h1', 'Aela')];
            Orders.orderAt('h1', { x: 250, y: 200 });
            const { container } = mount();
            const fig = heroOverToken(container, t, false);
            const hit = container.querySelector(`[data-token-hit="${t.id}"]`);
            act(() => { fireEvent.pointerMove(fig, { clientX: t.x, clientY: t.y }); });
            expect(fig.style.pointerEvents).toBe('none');
            heroOverToken(container, t, true);
            // The browser still lets this move through the box, as the last one left it.
            act(() => { fireEvent.pointerMove(hit, { clientX: t.x + 1, clientY: t.y }); });
            expect(fig.getAttribute('data-outline')).toBe('hover');
            expect(raised(container, t.id)).toBe(false);
        });

        it('where the hero is drawn solid, the hero has it', () => {
            const t = placeAt('fixture_producer', 600, 500);
            GameState.state.heroes = [hero('h1', 'Aela')];
            Orders.orderAt('h1', { x: 250, y: 200 });
            const { container } = mount();
            const fig = heroOverToken(container, t, true);
            act(() => { fireEvent.pointerMove(fig, { clientX: t.x, clientY: t.y }); });
            expect(fig.getAttribute('data-outline')).toBe('hover');
            expect(raised(container, t.id)).toBe(false);
        });
    });

    it('a pile collected or gone takes its hover with it', async () => {
        act(() => { SpriteLayer.addSprite('item', ORE, 1, { centre: { x: 400, y: 400 } }); });
        const { container } = mount();
        act(() => { pointerOn(pileEl(container)); });
        await engine(() => fireEvent.click(pileEl(container)));
        expect(piles()).toHaveLength(0);
        expect(pileEl(container)).toBeNull();
        await engine(() => SpriteLayer.addSprite('item', ORE, 1, { centre: { x: 400, y: 400 } }));
        expect(pileEl(container).getAttribute('data-loot-hovered')).toBeNull();
    });
});
