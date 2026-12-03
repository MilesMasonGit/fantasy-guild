// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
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
import { countsDownType, countsDown, nodeCountdownOf } from '../ui/components/board/nodeCountdown.js';
import { resetDrawSwitches } from '../ui/dev/perf/drawSwitches.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * The mat shows a node's depleted look and its countdown (owner, the node lifecycle): a depleted
 * vein's recharge, a Stump's regrowth, a fishing spot's or an event's time until it leaves, as a
 * bar on the work bar's strip with the card strip's clock. Nothing for a ready node, and no charge
 * count on the mat.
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
    cd_spot: resource('cd_spot', { uses: null, standsOn: ['water'], spot: { everyMinutes: 1, most: 1, stayMinutes: 2 }, config: mining })
});

/** The engine's reads, stubbed: each test says what is running. */
function src(overrides = {}) {
    return {
        typeOf: getTokenType,
        allTypes: () => ({ cd_tree: getTokenType('cd_tree'), cd_stump: getTokenType('cd_stump') }),
        tokenName: (id) => id,
        eventLeave: () => null,
        nextGrowth: () => null,
        respawn: () => null,
        ...overrides
    };
}

describe('which nodes count down, pure', () => {
    it('a node that recharges in place, a Stump and a fishing spot can; a plain node, a Sapling and a tree cannot', () => {
        expect(countsDownType(getTokenType('cd_vein'))).toBe(true);
        expect(countsDownType(getTokenType('cd_stump'))).toBe(true);
        expect(countsDownType(getTokenType('cd_spot'))).toBe(true);
        expect(countsDownType(getTokenType('cd_plain'))).toBe(false);
        expect(countsDownType(getTokenType('cd_sapling'))).toBe(false);
        expect(countsDownType(getTokenType('cd_tree'))).toBe(false);
        expect(countsDownType(null)).toBe(false);
    });

    it('any Token that landed as an event can', () => {
        expect(countsDown({ id: 'e', typeId: 'cd_plain', event: { id: 'ev', kind: 'node' } })).toBe(true);
        expect(countsDown({ id: 'p', typeId: 'cd_plain' })).toBe(false);
    });

    it('a depleted vein: its recharge, filling', () => {
        const at = { id: 'v', typeId: 'cd_vein' };
        const resting = { mode: 'refill', resting: true, paused: false, inMs: 20000, totalMs: 60000, afterMs: 60000, owners: [] };
        expect(nodeCountdownOf(at, src({ respawn: () => resting }))).toEqual({ kind: TIMER_KIND.REFRESH, inMs: 20000, totalMs: 60000 });
        // Ready, or held for want of its own Orchard: nothing on the mat (the '!' says why).
        expect(nodeCountdownOf(at, src({ respawn: () => ({ ...resting, resting: false }) }))).toBeNull();
        expect(nodeCountdownOf(at, src({ respawn: () => ({ ...resting, paused: true, owners: ['cd_orchard'] }) }))).toBeNull();
    });

    it('a Stump regrowing; not one held by no Forest, and not a Sapling growing', () => {
        const stump = { id: 's', typeId: 'cd_stump' };
        const growth = { inMs: 30000, totalMs: 60000, into: 'cd_tree', cost: [], owners: [] };
        expect(nodeCountdownOf(stump, src({ nextGrowth: () => growth }))).toEqual({ kind: TIMER_KIND.REGROW, inMs: 30000, totalMs: 60000 });
        expect(nodeCountdownOf(stump, src({ nextGrowth: () => ({ ...growth, paused: true }) }))).toBeNull();
        expect(nodeCountdownOf({ id: 'p', typeId: 'cd_sapling' }, src({ nextGrowth: () => growth }))).toBeNull();
    });

    it('a timed node until it leaves, worked or not; nothing while marked for demolition', () => {
        const spot = { id: 'f', typeId: 'cd_spot' };
        const leave = { inMs: 90000, totalMs: 120000, buff: false };
        expect(nodeCountdownOf(spot, src({ eventLeave: () => leave }))).toEqual({ kind: TIMER_KIND.LEAVE, inMs: 90000, totalMs: 120000 });
        expect(nodeCountdownOf({ ...spot, demolish: true }, src({ eventLeave: () => leave }))).toBeNull();
        expect(nodeCountdownOf(null, src())).toBeNull();
    });
});

describe('on the mat', () => {
    const mount = () => render(h(DndContext, null, h(MatBoard, {})));
    const put = (typeId, point = AT) => {
        const instance = BoardState.createTokenInstance(typeId, 5);
        expect(Placement.placeTokenAt(instance, point).success).toBe(true);
        return instance;
    };

    beforeAll(() => Flags.init());
    afterAll(() => { Flags.teardown(); resetMatTuning(); });
    beforeEach(() => {
        resetMatTuning();
        GameState.initNew();
        InventoryManager.init();
        SpriteLayer.init();
        BoardCombat.clearAll();
        TileModifiers.clearAll();
        GameState.state.heroes = [];
    });
    afterEach(() => { cleanup(); resetDrawSwitches(); });

    it('a ready vein has no countdown; spent, it shows its recharge as a bar and a clock; recharged, none again', async () => {
        const vein = put('cd_vein');
        const { container } = mount();
        const time = () => container.querySelector(`[data-node-timer-time="${vein.id}"]`);
        expect(time()).toBeNull();
        expect(container.querySelector(`[data-node-timer="${vein.id}"]`)).toBeNull();

        act(() => { Charges.applyDelta(vein, -5); });
        expect(Respawn.isResting(vein)).toBe(true);
        expect(time().textContent).toBe('1:00');
        expect(container.querySelector(`[data-node-timer="${vein.id}"]`).getAttribute('data-work-bar-fill')).toBe('0');
        // No charge count anywhere on the mat.
        expect(container.querySelector(`[data-node-timer-slot="${vein.id}"]`).textContent).toBe('1:00');

        act(() => { for (let t = 0; t < 30000; t += 1000) BoardRunner.tick(1000); });
        await act(async () => { await new Promise(r => setTimeout(r, 1100)); });
        expect(time().textContent).toBe('0:30');
        expect(container.querySelector(`[data-node-timer="${vein.id}"]`).getAttribute('data-work-bar-fill')).toBe(String(BAR.W / 2));

        act(() => { for (let t = 0; t < 31000; t += 1000) BoardRunner.tick(1000); });
        expect(Respawn.isResting(vein)).toBe(false);
        expect(container.querySelector(`[data-node-timer-slot="${vein.id}"]`)).toBeNull();
    });
});
