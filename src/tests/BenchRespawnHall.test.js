// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { EventBus } from '../systems/core/EventBus.js';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { AudioSystem } from '../systems/core/AudioSystem.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as PassiveProduction from '../systems/board/PassiveProduction.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import { registerHallSky } from '../config/registries/hallStarRegistry.js';
import { setMatTuning, resetMatTuning } from '../config/matTuning.js';
import * as fixtures from '../../bench/fixtures.mjs';
import RH, { VEIN, OAK, STUMP, LAP_MS } from '../../bench/scenarios/rh-respawn-hall.mjs';

/**
 * RH, the engine bench's respawning Tokens and Guild Hall stars, does what it measures: over its
 * warm-up and measured ticks every vein runs out, rests and refills several times, its rest halved by
 * the Hall's star aimed at it; every Oak falls to its Stump and grows back from its grove; and the
 * Hall pays its held star's lines once a 2-minute lap, three times in the measured window. Heroes
 * walk, as in the bench.
 */

class SilentAudio {
    constructor() { this.paused = true; this.currentTime = 0; }
    play() { return Promise.resolve(); }
    pause() {}
    addEventListener() {}
    removeEventListener() {}
}

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.stubGlobal('Audio', SilentAudio);
    SettingsManager.init();
    EngineBootstrap.init();
    AudioSystem.init();
    GameLoop.stop();
});

afterAll(() => {
    BoardState.setInstantArrival(true);
    registerHallSky(null);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetMatTuning();
});

const TICK_MS = 100;

describe('RH: respawning Tokens and the Guild Hall\'s stars', () => {
    it('veins rest and refill, Oaks fall to Stumps and grow back, and the Hall pays its lines each lap', () => {
        resetMatTuning();
        GameState.initNew();
        InventoryManager.init();
        BoardCombat.clearAll();
        BoardState.setInstantArrival(false);
        RH.build({ fixtures, setMatTuning });

        const hall = BoardState.tokens().find(t => t.typeId === 'bench_hall');
        const veins = BoardState.tokens().filter(t => t.typeId === VEIN).map(t => t.id);
        expect(veins).toHaveLength(4);
        expect(BoardState.tokens().filter(t => t.typeId === OAK)).toHaveLength(3);
        expect(PassiveProduction.lapMs()).toBe(LAP_MS);

        let tick = 0;
        const restedAt = new Map();
        const rests = [];
        const veinRests = new Map(veins.map(id => [id, 0]));
        let oakFalls = 0;
        let grewBack = 0;
        const offs = [
            EventBus.subscribe(BOARD_EVENTS.TOKEN_RESTING, (p) => {
                if (p.typeId === VEIN) { restedAt.set(p.instanceId, tick); veinRests.set(p.instanceId, veinRests.get(p.instanceId) + 1); }
                if (p.typeId === OAK && p.mode === 'regrow') oakFalls++;
            }),
            EventBus.subscribe(BOARD_EVENTS.TOKEN_RESPAWNED, (p) => {
                if (p.typeId === VEIN && restedAt.has(p.instanceId)) rests.push(tick - restedAt.get(p.instanceId));
            }),
            EventBus.subscribe(BOARD_EVENTS.TOKEN_TRANSFORMED, (p) => {
                if (p.fromTypeId === STUMP && p.typeId === OAK && p.cause === 'grow') grewBack++;
            })
        ];
        const pay = vi.spyOn(SpriteLayer, 'addSprite');
        const payouts = new Map();
        let lowestOaks = 3;

        const plan = RH.ticks(false);
        try {
            for (tick = 1; tick <= plan.warmup + plan.measure; tick++) {
                const before = pay.mock.calls.length;
                GameLoop.runHandlers(TICK_MS);
                const lines = pay.mock.calls.slice(before).filter(c => c[3] === hall.id);
                if (lines.length) payouts.set(tick, Object.fromEntries(lines.map(c => [c[1], c[2]])));
                const standing = BoardState.tokens().filter(t => t.typeId === OAK || t.typeId === STUMP);
                // The grove's three never leave the mat: each stands as an Oak or as its Stump.
                expect(standing).toHaveLength(3);
                lowestOaks = Math.min(lowestOaks, standing.filter(t => t.typeId === OAK).length);
            }
        } finally {
            offs.forEach(off => off());
        }

        // Every vein ran out and came back several times, each rest the star's half of 20 s.
        expect([...veinRests.values()].every(n => n >= 5)).toBe(true);
        expect(rests.length).toBeGreaterThanOrEqual(20);
        expect(rests.every(n => n >= 99 && n <= 101)).toBe(true);
        // Oaks fell to their Stumps and grew back from their grove, several times each.
        expect(oakFalls).toBeGreaterThanOrEqual(10);
        expect(grewBack).toBeGreaterThanOrEqual(oakFalls - 3);
        expect(grewBack).toBeLessThanOrEqual(oakFalls);
        expect(lowestOaks).toBeLessThan(3);
        // The Hall paid its rank-2 lines once a 2-minute lap: the warm-up's last tick, then three times measured.
        expect([...payouts.keys()]).toEqual([1200, 2400, 3600, 4800]);
        expect([...payouts.values()].every(p => p.fixture_glowcap === 2 && p.fixture_spider_silk === 1)).toBe(true);
        expect([...payouts.keys()].filter(t => t > plan.warmup)).toHaveLength(3);
    }, 60000);
});
