// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as Flags from '../systems/board/Flags.js';
import * as Atlas from '../systems/atlas/Atlas.js';
import * as HeroManager from '../systems/hero/HeroManager.js';
import { currentWorld } from '../systems/world/worldState.js';
import { getTokenType } from '../config/registries/tokenRegistry.js';
import * as Camps from '../systems/board/Camps.js';
import { stationSkillOf } from '../systems/effects/statements.js';
import { resolveAnimationPath } from '../utils/AssetManager.js';
import { mulberry32 } from '../systems/atlas/seededRandom.js';
import {
    SCENE, buildScene, sceneTick, earlyBuildings, startScene, stopScene, setScenePaused, isSceneRunning, sceneTicks
} from '../systems/landing/LandingScene.js';

/**
 * The title's live mat: a place made by the normal generator (a world, one of its cells written
 * and travelled to), buildings where a player would set them, and heroes the autopilot moves
 * between work and fights; played at the game's own speed, never saved.
 */

const storageWrites = () => {
    const spies = ['setItem', 'removeItem', 'clear'].map(m => vi.spyOn(Storage.prototype, m));
    return () => spies.reduce((n, s) => n + s.mock.calls.length, 0);
};

beforeAll(() => {
    SettingsManager.init();
    EngineBootstrap.init();
});

afterEach(() => {
    stopScene();
    setScenePaused(false);
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('the scene is made as every place is', () => {
    it('travels to a cell of a new world, written by the generator, with its Tokens', () => {
        const info = buildScene({ random: mulberry32(3), warmUpMs: 0 });
        const cell = currentWorld().cells.find(c => c.id === info.place.cellId);
        expect(cell).toBeTruthy();
        expect(cell.ring).toBeGreaterThanOrEqual(1);
        expect(Atlas.activeRegionId()).toBe(info.place.regionId);
        // The generator's Tokens: nodes of the place's kit, beside the Guild Hall.
        const types = BoardState.tokens().map(t => getTokenType(t.typeId)?.tokenType);
        expect(types.filter(t => t === 'resource').length).toBeGreaterThan(5);
        expect(BoardState.tokens().some(t => t.typeId === 'token_guild_hall')).toBe(true);
    });

    it('makes a different place from a different roll', () => {
        const places = [1, 2, 3, 4].map(seed => buildScene({ random: mulberry32(seed), warmUpMs: 0 }).place);
        expect(new Set(places.map(p => p.cellId)).size).toBeGreaterThan(1);
        expect(new Set(places.map(p => p.kit)).size).toBeGreaterThan(1);
    });

    it('sets down a few early buildings, camps beside their work', () => {
        const early = new Set(earlyBuildings());
        for (const seed of [1, 2, 3]) {
            const info = buildScene({ random: mulberry32(seed), warmUpMs: 0 });
            expect(info.buildings.length).toBeGreaterThan(0);
            expect(info.buildings.length).toBeLessThanOrEqual(SCENE.CAMPS + SCENE.HALL_BUILDINGS);
            for (const id of info.buildings) {
                expect(early.has(id)).toBe(true);
                // Round the Hall only what waits for no choice: no "pick" bubble on the title.
                if (!Camps.campOf(getTokenType(id))) expect(stationSkillOf(getTokenType(id))).toBe(null);
            }
            for (const t of BoardState.tokens().filter(x => info.buildings.includes(x.typeId))) {
                expect(BoardState.originOf(t)).toBe(BoardState.ORIGIN.PLACED);
            }
        }
    });

    it('puts heroes on the mat, each in a different animated look', () => {
        const info = buildScene({ random: mulberry32(5), warmUpMs: 0 });
        expect(info.heroes.length).toBe(SCENE.HEROES);
        const sheets = info.heroes.map(h => resolveAnimationPath(h.spriteId));
        expect(sheets.every(Boolean)).toBe(true);
        expect(new Set(sheets).size).toBe(SCENE.HEROES);
    });
});

describe('the autopilot', () => {
    it('keeps heroes working nodes and fighting, and now and then switches one', () => {
        let fought = 0;
        let worked = 0;
        let switches = 0;
        for (const seed of [3, 4]) {
            buildScene({ random: mulberry32(seed) });
            const last = new Map();
            for (let i = 0; i < 1500; i++) {
                sceneTick(100);
                if (i % 10) continue;
                for (const hero of HeroManager.getAllHeroes()) {
                    if (BoardCombat.fightOfHero(hero.id)) fought++;
                    else if (Flags.statusOf(hero.id).state === 'working') worked++;
                    const pin = BoardState.flagOf(hero.id)?.pinnedTo;
                    if (pin && last.has(hero.id) && last.get(hero.id) !== pin) switches++;
                    if (pin) last.set(hero.id, pin);
                }
            }
        }
        expect(fought).toBeGreaterThan(0);
        expect(worked).toBeGreaterThan(0);
        expect(switches).toBeGreaterThan(4);
    }, 20000);
});

describe('nothing is saved', () => {
    it('writes no storage and asks no save while it is made and played', () => {
        const writes = storageWrites();
        const save = vi.spyOn(SaveManager, 'save');
        const confirm = vi.spyOn(SaveManager, 'saveAndConfirm');
        buildScene({ random: mulberry32(2) });
        for (let i = 0; i < 600; i++) sceneTick(100);
        expect(writes()).toBe(0);
        expect(save).not.toHaveBeenCalled();
        expect(confirm).not.toHaveBeenCalled();
        expect(SaveManager.currentSlot).toBe(null);
    });
});

describe('its clock', () => {
    it('plays one tick a tenth of a second, none while paused, and leaves no timer once stopped', () => {
        vi.useFakeTimers();
        buildScene({ random: mulberry32(2), warmUpMs: 0 });
        const before = GameLoop.tickCount;
        const set = vi.spyOn(globalThis, 'setInterval');
        const clear = vi.spyOn(globalThis, 'clearInterval');
        startScene();
        expect(set).toHaveBeenCalledTimes(1);
        const id = set.mock.results[0].value;
        expect(isSceneRunning()).toBe(true);
        vi.advanceTimersByTime(1000);
        expect(GameLoop.tickCount - before).toBe(10);
        setScenePaused(true);
        vi.advanceTimersByTime(5000);
        expect(GameLoop.tickCount - before).toBe(10);
        setScenePaused(false);
        vi.advanceTimersByTime(500);
        expect(GameLoop.tickCount - before).toBe(15);
        expect(sceneTicks()).toBeGreaterThanOrEqual(15);
        // The game's own loop (with its catch-up of late ticks) never runs.
        expect(GameLoop.intervalId).toBe(null);
        stopScene();
        expect(isSceneRunning()).toBe(false);
        expect(clear).toHaveBeenCalledWith(id);
        vi.advanceTimersByTime(1000);
        expect(GameLoop.tickCount - before).toBe(15);
    });

    it('cannot be started twice over', () => {
        vi.useFakeTimers();
        buildScene({ random: mulberry32(2), warmUpMs: 0 });
        const set = vi.spyOn(globalThis, 'setInterval');
        startScene();
        startScene();
        expect(set).toHaveBeenCalledTimes(1);
    });
});
