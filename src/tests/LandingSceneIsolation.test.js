// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';

/**
 * The live mat behind the title runs in a page of its own (`landing.html`, in a frame), so it has
 * its own copy of every module and shares only the origin's storage with the game. This file
 * stands each page in for a fresh copy of the modules (`vi.resetModules`): stricter than the frame,
 * since here the copies also share one window, one `Math.random` and one clock.
 *
 * The bar: a save loaded after the scene has run and been stopped is the same, to the last field
 * and to the serialised save, as that save loaded without the scene; and the scene leaves the
 * storage as it found it.
 */

const NOW = 1_800_000_000_000;
/** The rules draw `Math.random`; in the frame the scene draws its own page's, so each load here gets the same numbers. */
const LOAD_SEED = 4242;

class SilentAudio {
    constructor(src = '') { this.src = src; this.paused = true; }
    play() { return Promise.resolve(); }
    pause() {}
    addEventListener() {}
    removeEventListener() {}
}

function mulberry32(seed) {
    let a = seed | 0;
    return () => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), a | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const realRandom = Math.random;
const realStorage = ['setItem', 'removeItem', 'clear'].map(m => [m, Storage.prototype[m]]);

/** A fresh copy of the game's modules, booted as a page boots them. */
async function freshPage() {
    vi.resetModules();
    const { SettingsManager } = await import('../systems/core/SettingsManager.js');
    const { EngineBootstrap } = await import('../systems/core/EngineBootstrap.js');
    const { SaveManager } = await import('../systems/core/SaveManager.js');
    const { GameState } = await import('../state/GameState.js');
    const { GameLoop } = await import('../systems/core/GameLoop.js');
    SettingsManager.init();
    EngineBootstrap.init();
    return { EngineBootstrap, SaveManager, GameState, GameLoop };
}

/** The page's loop and autosave stopped, and its slot let go, so nothing of it runs on. */
function quiet(page) {
    page.GameLoop.stop();
    if (page.SaveManager.autoSaveTimer) clearInterval(page.SaveManager.autoSaveTimer);
    page.SaveManager.autoSaveTimer = null;
    page.SaveManager.currentSlot = null;
}

function storageSnapshot() {
    const out = {};
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        out[key] = localStorage.getItem(key);
    }
    return out;
}

function restoreStorage(snapshot) {
    localStorage.clear();
    for (const [k, v] of Object.entries(snapshot)) localStorage.setItem(k, v);
}

/** Slot 1 holds a played game: a new guild on a seeded world, its hero sent to work, saved. */
async function writeFixture() {
    Math.random = mulberry32(7);
    const page = await freshPage();
    await page.EngineBootstrap.startSlot(0, {
        setup: { guildName: 'Fixture Guild', worldSeed: 99, lessons: false, hero: { name: 'Ada', spriteId: 'hn_recruit_por' } }
    });
    page.GameLoop.stop();
    for (let i = 0; i < 300; i++) page.GameLoop.runHandlers(100);
    expect(page.SaveManager.save()).toBeTruthy();
    quiet(page);
    return storageSnapshot();
}

/** Load slot 1 the way Continue does, and read the game back the moment it is open. */
async function loadSlot() {
    Math.random = mulberry32(LOAD_SEED);
    const page = await freshPage();
    const opened = await page.EngineBootstrap.startSlot(0);
    const result = {
        opened,
        save: page.GameState.serializeJson(NOW),
        state: JSON.parse(JSON.stringify(page.GameState.state)),
        tickCount: page.GameLoop.tickCount,
        gameState: page.GameState
    };
    quiet(page);
    return result;
}

/**
 * The scene's page: made, played, started and stopped. `misbehave` stands in for a scene that
 * reached the saves; `guarded` boots the page behind its storage guard, as `landing.jsx` does.
 */
async function runScene({ misbehave = false, guarded = false } = {}) {
    Math.random = mulberry32(99);
    vi.resetModules();
    let refused = null;
    if (guarded) refused = (await import('../landingGuard.js')).refusedWrites;
    const page = await freshPage();
    const Scene = await import('../systems/landing/LandingScene.js');
    const info = Scene.buildScene({ random: mulberry32(5) });
    for (let i = 0; i < 300; i++) Scene.sceneTick(100);
    vi.useFakeTimers();
    try {
        Scene.startScene();
        vi.advanceTimersByTime(2000);
        if (misbehave) {
            page.SaveManager.currentSlot = 0;
            page.SaveManager.save();
            page.SaveManager.currentSlot = null;
        }
        Scene.stopScene();
    } finally {
        vi.useRealTimers();
        // The guard patches only its own page's storage in the frame; here the pages share one.
        for (const [m, fn] of realStorage) Storage.prototype[m] = fn;
    }
    return { info, refused, gameState: page.GameState };
}

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.stubGlobal('Audio', SilentAudio);
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
    localStorage.clear();
});

afterAll(() => {
    Math.random = realRandom;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
});

describe('a load after the live mat matches a load without it', () => {
    let fixture;
    let without;

    beforeAll(async () => {
        fixture = await writeFixture();
        without = await loadSlot();
        restoreStorage(fixture);
    }, 120000);

    it('loads the same game, to the last field, after the scene has run', async () => {
        expect(without.opened).toBe(true);
        expect(Object.keys(without.state.heroes || {}).length).toBeGreaterThan(0);

        // Unguarded: the scene itself writes nothing; the guard is a second wall (the last test).
        const scene = await runScene();
        expect(scene.info.heroes.length).toBeGreaterThan(1);
        // The scene left the storage exactly as it found it.
        expect(storageSnapshot()).toEqual(fixture);

        const after = await loadSlot();
        expect(after.opened).toBe(true);
        // Separate copies of the modules, as separate pages have.
        expect(after.gameState).not.toBe(scene.gameState);
        expect(after.state).toEqual(without.state);
        expect(after.save).toBe(without.save);
        restoreStorage(fixture);
    }, 120000);

    it('would see a scene that reached the saves (the comparison is not blind)', async () => {
        await runScene({ misbehave: true });
        expect(storageSnapshot()).not.toEqual(fixture);
        const after = await loadSlot();
        expect(after.save).not.toBe(without.save);
        restoreStorage(fixture);
    }, 120000);

    it('refuses such a write behind the page guard, and the load still matches', async () => {
        const scene = await runScene({ misbehave: true, guarded: true });
        expect(scene.refused.count).toBeGreaterThan(0);
        expect(storageSnapshot()).toEqual(fixture);
        const after = await loadSlot();
        expect(after.state).toEqual(without.state);
        expect(after.save).toBe(without.save);
        restoreStorage(fixture);
    }, 120000);
});
