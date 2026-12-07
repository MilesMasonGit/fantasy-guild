// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Placement from '../systems/board/Placement.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as Charges from '../systems/board/Charges.js';
import * as Respawn from '../systems/board/Respawn.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as Flags from '../systems/board/Flags.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { registerTokenTypes, getTokenType } from '../config/registries/tokenRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import { MatBoard } from '../ui/components/board/MatBoard.jsx';
import { BAR } from '../ui/components/board/matMarks.js';

import { TIMER_KIND } from '../ui/components/board/tokenTimers.js';
import { nodeWaitOf, MAT_WAIT_KINDS } from '../ui/components/board/nodeCountdown.js';
import { RING_REST_MS } from '../ui/components/board/hoverRest.js';
import { matW, matH } from '../config/matGeometry.js';
import { resetDrawSwitches } from '../ui/dev/perf/drawSwitches.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * A wait on the mat shows only with the hover moment: a violet bar draining as the time runs out,
 * the time left on it, compact. At rest a waiting node shows nothing; a worked one keeps its work
 * bar. Which waits: leaving, recharging, regrowing, a shrine's lit time, a Field's crop, a
 * spawner's next spawn, the next loot; never a growing Sapling or a held wait.
 */

const h = React.createElement;
const AT = { x: 600, y: 500 };
const mining = {
    skill: 'mining', skillRequired: 1, cycleTimeMs: 1000, xp: 1,
    inputs: [], outputs: [{ itemId: 'fixture_copper_ore', quantity: 1, chance: 100 }]
};
const resource = (id, extra) => ({ id, name: id, tokenType: 'resource', rarity: 'common', theme: 'fixture', sprite: 's_industry', ...extra });

registerTokenTypes({
    cd_vein: resource('cd_vein', { uses: 5, requiresHero: true, config: mining, respawn: { mode: 'refill', afterMs: 60000 } }),
    cd_plain: resource('cd_plain', { uses: 5, requiresHero: true, config: mining }),
    cd_tree: resource('cd_tree', { uses: 4, config: mining, respawn: { mode: 'regrow', into: 'cd_stump' } }),
    cd_stump: resource('cd_stump', { uses: null, config: null, grows: { into: 'cd_tree', afterMs: 60000 } }),
    cd_sapling: resource('cd_sapling', { uses: null, config: null, grows: { into: 'cd_tree', afterMs: 60000 } }),
    cd_spot: resource('cd_spot', { uses: null, standsOn: ['water'], spot: { everyMinutes: 1, most: 1, stayMinutes: 2 }, config: mining }),
    cd_forest: resource('cd_forest', { uses: null, config: null, spawner: { spawns: [{ typeId: 'cd_sapling', weight: 1 }], allowance: 3, intervalMs: 20000 } })
});

/** The engine's reads, stubbed: each test says what is running. */
function src(overrides = {}) {
    return {
        typeOf: getTokenType,
        allTypes: () => ({ cd_tree: getTokenType('cd_tree'), cd_stump: getTokenType('cd_stump') }),
        tokenName: (id) => id,
        itemName: (id) => id,
        recipeName: (id) => id,
        workerOf: () => null,
        eventLeave: () => null,
        spawnerStatus: () => null,
        nextGrowth: () => null,
        field: () => null,
        respawn: () => null,
        passive: () => null,
        shrine: () => null,
        ...overrides
    };
}

describe('which waits show on the mat, pure', () => {
    it('the seven: leaving, recharging, regrowing, lit, a crop, the next spawn, the next loot', () => {
        expect([...MAT_WAIT_KINDS].sort()).toEqual([
            TIMER_KIND.LEAVE, TIMER_KIND.REFRESH, TIMER_KIND.REGROW, TIMER_KIND.LIT, TIMER_KIND.RIPEN, TIMER_KIND.SPAWN, TIMER_KIND.PRODUCE
        ].sort());
        expect(MAT_WAIT_KINDS).not.toContain(TIMER_KIND.GROW);
        expect(MAT_WAIT_KINDS).not.toContain(TIMER_KIND.DEMOLITION);
    });

    it('a depleted vein: its recharge; ready or held, nothing', () => {
        const at = { id: 'v', typeId: 'cd_vein' };
        const resting = { mode: 'refill', resting: true, paused: false, inMs: 20000, totalMs: 60000, afterMs: 60000, owners: [] };
        expect(nodeWaitOf(at, src({ respawn: () => resting }))).toEqual({ kind: TIMER_KIND.REFRESH, inMs: 20000, totalMs: 60000 });
        expect(nodeWaitOf(at, src({ respawn: () => ({ ...resting, resting: false }) }))).toBeNull();
        expect(nodeWaitOf(at, src({ respawn: () => ({ ...resting, paused: true, owners: ['cd_orchard'] }) }))).toBeNull();
    });

    it('a Stump regrowing; not one held by no Forest, and not a Sapling growing', () => {
        const stump = { id: 's', typeId: 'cd_stump' };
        const growth = { inMs: 30000, totalMs: 60000, into: 'cd_tree', cost: [], owners: [] };
        expect(nodeWaitOf(stump, src({ nextGrowth: () => growth }))).toEqual({ kind: TIMER_KIND.REGROW, inMs: 30000, totalMs: 60000 });
        expect(nodeWaitOf(stump, src({ nextGrowth: () => ({ ...growth, paused: true }) }))).toBeNull();
        expect(nodeWaitOf({ id: 'p', typeId: 'cd_sapling' }, src({ nextGrowth: () => growth }))).toBeNull();
    });

    it('a timed node until it leaves, worked or not; nothing while marked for demolition', () => {
        const spot = { id: 'f', typeId: 'cd_spot' };
        const leave = { inMs: 90000, totalMs: 120000, buff: false };
        expect(nodeWaitOf(spot, src({ eventLeave: () => leave }))).toEqual({ kind: TIMER_KIND.LEAVE, inMs: 90000, totalMs: 120000 });
        expect(nodeWaitOf({ ...spot, demolish: true }, src({ eventLeave: () => leave }))).toBeNull();
        expect(nodeWaitOf(null, src())).toBeNull();
    });

    it('new: a Field\'s crop, a spawner\'s next spawn, the Guild Hall\'s next loot, a shrine\'s lit time', () => {
        const at = { id: 'x', typeId: 'cd_forest' };
        expect(nodeWaitOf(at, src({ spawnerStatus: () => ({ state: 'spawning', count: 1, cap: 3, nextInMs: 5000, intervalMs: 20000 }) })))
            .toEqual({ kind: TIMER_KIND.SPAWN, inMs: 5000, totalMs: 20000 });
        expect(nodeWaitOf(at, src({ spawnerStatus: () => ({ state: 'at_cap', count: 3, cap: 3 }) }))).toBeNull();
        expect(nodeWaitOf({ id: 'w', typeId: 'cd_plain' }, src({ field: () => ({ stage: 'growing', cropId: 'c', pickId: 'c', inMs: 20000, totalMs: 80000 }) })))
            .toEqual({ kind: TIMER_KIND.RIPEN, inMs: 20000, totalMs: 80000 });
        expect(nodeWaitOf({ id: 'h', typeId: 'cd_plain' }, src({ passive: () => ({ lines: [{ itemId: 'i', quantity: 1 }], nextInMs: 300000, lapMs: 600000 }) })))
            .toEqual({ kind: TIMER_KIND.PRODUCE, inMs: 300000, totalMs: 600000 });
        expect(nodeWaitOf({ id: 's', typeId: 'cd_plain' }, src({ shrine: () => ({ lit: true, litMs: 30000, maxLitMs: 60000 }) })))
            .toEqual({ kind: TIMER_KIND.LIT, inMs: 30000, totalMs: 60000 });
        expect(nodeWaitOf({ id: 's', typeId: 'cd_plain' }, src({ shrine: () => ({ lit: false, litMs: 0, maxLitMs: 60000 }) }))).toBeNull();
    });
});

describe('on the mat: only with the hover moment', () => {
    const later = (ms) => act(() => { vi.advanceTimersByTime(ms); });
    const mount = () => {
        const view = render(h(DndContext, null, h(MatBoard, {})));
        const root = view.container.querySelector('[data-mat-board]');
        root.getBoundingClientRect = () => ({ left: 0, top: 0, width: matW(), height: matH(), right: matW(), bottom: matH(), x: 0, y: 0 });
        return { ...view, root };
    };
    const put = (typeId, point = AT) => {
        const instance = BoardState.createTokenInstance(typeId, 5);
        expect(Placement.placeTokenAt(instance, point).success).toBe(true);
        return instance;
    };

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
        GameState.state.heroes = [];
    });
    afterEach(() => { cleanup(); resetDrawSwitches(); vi.useRealTimers(); });

    it('a resting vein shows nothing at rest; hovered for the moment, a violet bar draining with its time on it; away, gone', () => {
        const vein = put('cd_vein');
        const { container, root } = mount();
        const bar = () => container.querySelector(`[data-wait-bar="${vein.id}"]`);
        const time = () => container.querySelector(`[data-wait-time="${vein.id}"]`);

        act(() => { Charges.applyDelta(vein, -5); });
        expect(Respawn.isResting(vein)).toBe(true);
        later(2000);
        // At rest: no bar, no time, nothing counting down anywhere on the mat.
        expect(bar()).toBeNull();
        expect(container.querySelector('[data-wait-bar-slot]')).toBeNull();

        act(() => { fireEvent.pointerMove(root, { clientX: AT.x, clientY: AT.y }); });
        later(RING_REST_MS - 50);
        expect(bar()).toBeNull();
        later(100);
        expect(bar()).not.toBeNull();
        expect(bar().closest('.gi-bar').className).toContain('gi-bar-wait');
        expect(time().textContent).toBe('1m 0s');
        // Draining: full as the wait starts.
        expect(Number(bar().getAttribute('data-wait-bar-fill'))).toBe(BAR.W);

        act(() => { for (let t = 0; t < 30000; t += 1000) BoardRunner.tick(1000); });
        later(1000);
        expect(time().textContent).toBe('30s');
        expect(Number(bar().getAttribute('data-wait-bar-fill'))).toBe(BAR.W / 2);
        expect(time().textContent).not.toMatch(/\d:\d/);

        act(() => { fireEvent.pointerMove(root, { clientX: 5, clientY: 5 }); });
        later(RING_REST_MS);
        expect(bar()).toBeNull();
    });

    it('a ready vein hovered has no wait bar', () => {
        const vein = put('cd_vein');
        const { container, root } = mount();
        act(() => { fireEvent.pointerMove(root, { clientX: AT.x, clientY: AT.y }); });
        later(RING_REST_MS + 50);
        expect(container.querySelector(`[data-wait-bar="${vein.id}"]`)).toBeNull();
    });
});