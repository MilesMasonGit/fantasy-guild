// @vitest-environment jsdom
import { describe, it, expect, beforeEach, beforeAll, afterAll, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { useDndMonitor } from '@dnd-kit/core';
import { DeckDndProvider } from '../ui/dnd/DndKit.jsx';
import './fixtures/testTokens.js';
import { registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as Flags from '../systems/board/Flags.js';
import * as Hand from '../systems/board/Hand.js';
import * as Movable from '../systems/board/Movable.js';
import * as Orders from '../systems/board/Orders.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import { LootSystem } from '../systems/combat/LootSystem.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { EventBus } from '../systems/core/EventBus.js';
import { UI_EVENTS } from '../systems/core/engineEvents.js';
import { matW, matH } from '../config/matGeometry.js';
import { MatBoard } from '../ui/components/board/MatBoard.jsx';
import { MAT_TOKEN_DRAG_ID } from '../ui/components/board/MatToken.jsx';
import { MatFitProvider } from '../ui/components/board/MatFitContext.jsx';
import { DRAG_KIND } from '../ui/dnd/dragConstants.js';
import { placeAt, clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ **Every Token is picked up** (owner, polish pass): a map's node, a planted Sapling, a Token the
 * Starter Camp laid and a landmark take a press as a bought Token does, with the grab cursor. The
 * one Token that refuses is an enemy in a fight: pressed and pulled, its ghost carries the refusal
 * mark, "This can't be moved" is said over it, it stays drawn where it is and keeps its fight, and
 * let go it springs back. A right-click still inspects; hovering shows the white outline and moves
 * nothing (T-147).
 */

registerTokenTypes({
    fxp_sapling: {
        id: 'fxp_sapling', name: 'Fxp Sapling', tokenType: 'resource', rarity: 'common',
        theme: 'fixture', sprite: 's_nature', uses: null, grows: { into: 'fixture_producer', afterMs: 30000 }
    },
    fxp_enemy: {
        id: 'fxp_enemy', name: 'Fxp Goblin', tokenType: 'enemy', rarity: 'common', theme: 'fixture',
        sprite: 's_nature', uses: 1, enemy: { level: 1, style: 'melee' }
    },
    fxp_site: {
        id: 'fxp_site', name: 'Fxp Site', tokenType: 'resource', rarity: 'common', theme: 'fixture',
        sprite: 's_nature', uses: null, landmark: true
    }
});

const h = React.createElement;
const FIT = 0.87;

function fixtureAt(x, y) {
    const instance = BoardState.createTokenInstance('fixture_producer', 100, null, BoardState.ORIGIN.PLACED);
    instance.fixture = true;
    return BoardState.addToken(instance, x, y);
}
/** A Token the Starter Camp laid: placed, with the camp's fixture mark. */
function campFixtureAt(x, y) {
    const instance = BoardState.createTokenInstance('fixture_producer', 100, null, BoardState.ORIGIN.PLACED);
    instance.fixture = BoardState.FIXTURE.CAMP;
    return BoardState.addToken(instance, x, y);
}
const spawnedAt = (typeId, x, y) =>
    BoardState.addToken(BoardState.createTokenInstance(typeId, null, null, BoardState.ORIGIN.SPAWNED), x, y);

function makeHero(id) {
    const hero = generateHero({ name: id });
    hero.id = id;
    hero.status = 'idle';
    hero.hp = { current: 100, max: 100 };
    Object.values(hero.skills).forEach(s => { s.level = 50; });
    return hero;
}

function mount(props = {}) {
    const started = [];
    const kinds = [];
    const flyBack = [];
    const Spy = () => {
        useDndMonitor({
            onDragStart: (e) => {
                started.push(e.active.id === MAT_TOKEN_DRAG_ID ? e.active.data.current.from.instanceId : e.active.id);
                kinds.push(e.active.data.current?.kind);
                flyBack.push(typeof e.active.data.current?.onMiss === 'function');
            }
        });
        return null;
    };
    const view = render(
        h(DeckDndProvider, null,
                h(MatFitProvider, { value: FIT }, h(MatBoard, props), h(Spy)))
    );
    const mat = view.container.querySelector('[data-mat-board]');
    mat.getBoundingClientRect = () => ({ left: 0, top: 0, x: 0, y: 0, width: matW(), height: matH(), right: matW(), bottom: matH() });
    return { ...view, started, kinds, flyBack };
}

const hitOf = (container, id) => container.querySelector(`[data-token-hit="${id}"]`);
const artOf = (container, id) => container.querySelector(`[data-token-art][data-token-id="${id}"]`);

function pressAndPull(el, x, y) {
    act(() => {
        fireEvent.pointerDown(el, { pointerId: 1, clientX: x, clientY: y, isPrimary: true, button: 0 });
        fireEvent.pointerMove(document, { pointerId: 1, clientX: x + 30, clientY: y, isPrimary: true });
    });
}

function letGo(x, y) {
    act(() => {
        fireEvent.pointerMove(document, { pointerId: 1, clientX: x, clientY: y, isPrimary: true });
        fireEvent.pointerUp(document, { pointerId: 1, clientX: x, clientY: y, isPrimary: true });
    });
}

beforeAll(() => Flags.init());
afterAll(() => Flags.teardown());
beforeEach(() => {
    vi.clearAllMocks();
    GameState.initNew();
    GameState.state.heroes = [];
    InventoryManager.init();
    SpriteLayer.init();
    LootSystem.init();
    BoardCombat.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    clearMat();
});
afterEach(async () => {
    fireEvent.pointerUp(document, { pointerId: 1, clientX: 0, clientY: 0 });
    await new Promise(r => setTimeout(r, 80));
    document.body.classList.remove('gi-dnd-active');
    cleanup();
});

describe('⭐ every Token is picked up; the press still inspects', () => {
    it.each([
        ['a map\'s node', () => fixtureAt(600, 500)],
        ['a planted Sapling', () => spawnedAt('fxp_sapling', 600, 500)],
        ['a Token the Starter Camp laid', () => campFixtureAt(600, 500)],
        ['a landmark', () => placeAt('fxp_site', 600, 500)],
        ['a bought Token', () => placeAt('fixture_producer', 600, 500)]
    ])('%s is picked up as a Token, with the grab cursor', (_, make) => {
        const t = make();
        const { container, started, kinds } = mount();
        expect(artOf(container, t.id).className).toContain('cursor-grab');
        pressAndPull(hitOf(container, t.id), 600, 500);
        expect(started).toEqual([t.id]);
        expect(kinds).toEqual([DRAG_KIND.TOKEN]);
        // In the hand: hidden on the mat and paused.
        expect(artOf(container, t.id).style.visibility).toBe('hidden');
        expect(Hand.isInHand(t.id)).toBe(true);
    });

    it('the Guild Hall is picked up like a bought Token, and flies back if let go off the mat', () => {
        const hall = placeAt('token_guild_hall', 900, 600);
        const { container, started, flyBack } = mount();
        pressAndPull(hitOf(container, hall.id), 900, 600);
        expect(started).toEqual([hall.id]);
        expect(flyBack).toEqual([true]);
        expect(artOf(container, hall.id).className).toContain('cursor-grab');
    });

    it('a right-click on a map node still inspects it', () => {
        const node = fixtureAt(600, 500);
        const onInspectToken = vi.fn();
        const { container } = mount({ onInspectToken });
        fireEvent.contextMenu(hitOf(container, node.id), { clientX: 600, clientY: 500 });
        expect(onInspectToken).toHaveBeenCalledWith('fixture_producer', expect.anything(), node.id);
    });

    it('no Token carries a fixed mark or a marker under it', () => {
        const bought = placeAt('fixture_producer', 300, 300);
        const node = fixtureAt(600, 300);
        const hall = placeAt('token_guild_hall', 900, 600);
        const sapling = spawnedAt('fxp_sapling', 1200, 300);
        const enemy = spawnedAt('fxp_enemy', 300, 800);
        const { container } = mount();
        for (const t of [bought, node, hall, sapling, enemy]) {
            expect(hitOf(container, t.id)).toBeTruthy();
            expect(artOf(container, t.id).className).toContain('cursor-grab');
        }
        expect(container.querySelectorAll('[data-token-movable]')).toHaveLength(0);
        expect(container.querySelectorAll('[data-token-fixed]')).toHaveLength(0);
    });

    it('hovered, any Token shows the white outline and nothing moves; at rest it has none', () => {
        const bought = placeAt('fixture_producer', 300, 300);
        const node = fixtureAt(900, 300);
        const { container } = mount();
        const moved = (id) => [artOf(container, id), ...artOf(container, id).querySelectorAll('*')]
            .filter(el => /hop|bob|lift/.test(el.getAttribute('class') || '')
                || (el.style.transform && el.style.transform !== 'none')
                || el.style.translate || el.style.animation);

        expect(artOf(container, bought.id).getAttribute('data-outline')).toBeNull();
        const resting = moved(bought.id);

        fireEvent.pointerMove(hitOf(container, bought.id), { clientX: 300, clientY: 300 });
        expect(artOf(container, bought.id).getAttribute('data-outline')).toBe('hover');
        expect(moved(bought.id)).toEqual(resting);

        fireEvent.pointerMove(hitOf(container, node.id), { clientX: 900, clientY: 300 });
        expect(artOf(container, node.id).getAttribute('data-outline')).toBe('hover');
        expect(artOf(container, bought.id).getAttribute('data-outline')).toBeNull();
        expect(moved(node.id)).toEqual([]);
    });
});

describe('⭐ an enemy in a fight is not moved: the drag says so and springs back', () => {
    function fightingEnemy() {
        GameState.state.heroes = [makeHero('hero_1')];
        const enemy = placeAt('fixture_enemy', 600, 500);
        TileModifiers.rebuildAround([enemy]);
        Orders.orderAt('hero_1', { x: enemy.x, y: enemy.y });
        for (let i = 0; i < 100 && !BoardCombat.getFight(enemy.id); i++) BoardRunner.tick(100);
        expect(BoardCombat.getFight(enemy.id)).toBeTruthy();
        return enemy;
    }

    it('its ghost carries the refusal mark, the words are said over it, and it stays drawn, out of the hand', () => {
        const enemy = fightingEnemy();
        const fight = BoardCombat.getFight(enemy.id);
        const said = [];
        const off = EventBus.subscribe(UI_EVENTS.UI_TOKEN_ALERT, (p) => said.push(p));
        try {
            const { container, started, kinds } = mount();
            pressAndPull(hitOf(container, enemy.id), 600, 500);
            expect(started).toEqual([enemy.id]);
            expect(kinds).toEqual([DRAG_KIND.UNMOVABLE]);
            expect(said).toEqual([expect.objectContaining({ instanceId: enemy.id, title: Movable.IN_A_FIGHT })]);
            expect(document.querySelector('[data-ghost-refused] img[alt="Disallow"]')).toBeTruthy();
            expect(artOf(container, enemy.id).style.visibility).toBe('visible');
            expect(Hand.isInHand(enemy.id)).toBe(false);

            // Let go on bare ground across the mat: nothing lands, and the fight goes on.
            letGo(1300, 800);
            expect(BoardState.getTokenById(enemy.id)).toMatchObject({ x: 600, y: 500 });
            BoardRunner.tick(100);
            expect(BoardCombat.getFight(enemy.id)).toBe(fight);
            expect(said).toHaveLength(1);
        } finally {
            off();
        }
    });

    it('once its fight is over, the same enemy is picked up as a Token', () => {
        const enemy = fightingEnemy();
        Orders.sendHome('hero_1');
        BoardRunner.tick(100);
        expect(BoardCombat.getFight(enemy.id)).toBe(null);
        const { container, kinds } = mount();
        pressAndPull(hitOf(container, enemy.id), 600, 500);
        expect(kinds).toEqual([DRAG_KIND.TOKEN]);
        expect(Hand.isInHand(enemy.id)).toBe(true);
    });
});
