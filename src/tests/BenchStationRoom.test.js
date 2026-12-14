// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { AudioSystem } from '../systems/core/AudioSystem.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as MatCap from '../systems/board/MatCap.js';
import * as MatPlacement from '../systems/board/MatPlacement.js';
import * as Placement from '../systems/board/Placement.js';
import { ALERT } from '../systems/board/boardEvents.js';
import { setMatTuning, resetMatTuning } from '../config/matTuning.js';
import * as fixtures from '../../bench/fixtures.mjs';
import SR, { CRATE, STATION } from '../../bench/scenarios/sr-station-room.mjs';

/**
 * SR, the engine bench's station waiting for room, reaches the state it measures: after its first
 * cycle the station holds the "no room" mark and asks `Placement.hasRoomForProduct` once a tick,
 * each ask reaching the whole-mat search, while the mat itself changes now and then (a goblin
 * killed, another spawned). Heroes walk, as in the bench.
 *
 * ⚠️ Each ask searches the whole mat (some 13 ms here), so the run takes a few seconds: its time
 * limit is raised so a busy machine does not fail it.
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
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetMatTuning();
});

const TICK_MS = 100;
const membership = () => BoardState.tokens().map(t => t.id).join('|');

describe('SR: a station waiting for room', () => {
    it('holds no room after its first cycle and asks for room once every tick', () => {
        resetMatTuning();
        GameState.initNew();
        InventoryManager.init();
        BoardCombat.clearAll();
        BoardState.setInstantArrival(false);
        SR.build({ fixtures, setMatTuning });

        const tokens = BoardState.tokens();
        const station = tokens.find(t => t.typeId === STATION);
        expect(station).toBeTruthy();
        expect(tokens.length).toBeGreaterThan(128);
        expect(MatCap.canPlaceMore(1)).toBe(true);
        expect(MatPlacement.findSpotAnywhere(CRATE, station)).toBeNull();
        expect(tokens.filter(t => t.typeId === 'bench_goblin')).toHaveLength(3);

        const ask = vi.spyOn(Placement, 'hasRoomForProduct');
        const search = vi.spyOn(MatPlacement, 'findSpotAnywhere');
        let changes = 0;
        let before = membership();
        let firstHold = null;
        const perTick = [];
        for (let tick = 1; tick <= 400; tick++) {
            const asked = ask.mock.calls.length;
            const searched = search.mock.calls.length;
            GameLoop.runHandlers(TICK_MS);
            const now = membership();
            if (now !== before) changes++;
            before = now;
            const held = BoardState.getTokenById(station.id)?.alert === ALERT.NO_ROOM;
            if (held && firstHold === null) firstHold = tick;
            if (firstHold !== null && tick > firstHold) {
                perTick.push({
                    held,
                    asks: ask.mock.calls.slice(asked).filter(([id, typeId]) => id === station.id && typeId === CRATE).length,
                    searches: search.mock.calls.length - searched
                });
            }
        }

        // The first cycle ends inside the bench's 300-tick warm-up.
        expect(firstHold).not.toBeNull();
        expect(firstHold).toBeLessThan(300);
        // From then on: held every tick, asked once a tick, and every ask reaches the search.
        expect(perTick.length).toBeGreaterThan(100);
        expect(perTick.every(t => t.held)).toBe(true);
        expect(perTick.every(t => t.asks === 1)).toBe(true);
        expect(perTick.every(t => t.searches >= 1)).toBe(true);
        expect(BoardState.claimOfHero('hero_bench_0')?.instanceId).toBe(station.id);
        // The mat changes under the search now and then.
        expect(changes).toBeGreaterThanOrEqual(2);
        // Nothing was made: the crate never found room.
        expect(BoardState.tokens().some(t => t.typeId === CRATE)).toBe(false);
    }, 60000);
});
