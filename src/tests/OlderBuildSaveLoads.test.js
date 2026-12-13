// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import { GameState } from '../state/GameState.js';
import { GAME_VERSION } from '../state/StateSchema.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { placeAt } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));

/**
 * ⭐ A save whose heroes carry the fields an earlier build wrote on them (a class, a trait, a
 * recruitment stamp, a wound deadline), end to end through a slot: it loads, plays on, and the next
 * save carries none of them.
 */

const SLOT = 0;
const slotKey = () => SaveManager.getSlotKey(SLOT);
const RETIRED_HERO_FIELDS = ['classId', 'traitId', 'createdAt', 'woundedUntil'];

/** Rewrite the slot's save with the retired hero fields on every hero. */
function writeOlderBuildSave() {
    const data = JSON.parse(localStorage.getItem(slotKey()));
    expect(data.version).toBe(GAME_VERSION);
    for (const hero of data.state.heroes) Object.assign(hero, { classId: null, traitId: null, createdAt: 0, woundedUntil: null, statuses: [] });
    localStorage.setItem(slotKey(), JSON.stringify(data));
    return data;
}

/** Every retired hero field still found in a saved state, as `heroes.<id>.<field>` paths. */
function retiredKeysIn(state) {
    const found = [];
    for (const h of state.heroes || []) {
        for (const f of RETIRED_HERO_FIELDS) if (f in h) found.push(`heroes.${h.id}.${f}`);
    }
    return found;
}

beforeEach(() => {
    localStorage.clear();
});

afterEach(() => {
    if (SaveManager.autoSaveTimer) clearInterval(SaveManager.autoSaveTimer);
    SaveManager.autoSaveTimer = null;
    SaveManager.currentSlot = null;
    localStorage.clear();
});

describe('⭐ a save with the retired hero fields loads end to end', () => {
    it('loads from its slot, plays on, and saves again without them', async () => {
        SaveManager.newGame(SLOT);
        const hero = generateHero({ name: 'Old Hand' });
        GameState.state.heroes.push(hero);
        const forest = placeAt('token_oak_forest', 700, 400);
        GameState.state.time.gameTimeMs = 4321;
        SaveManager.save(false);

        const written = writeOlderBuildSave();
        expect(written.state.heroes.length).toBeGreaterThan(0);
        expect(retiredKeysIn(written.state)).toHaveLength(written.state.heroes.length * RETIRED_HERO_FIELDS.length);

        expect(await SaveManager.loadSlot(SLOT, { catchUp: false })).toBe(true);
        expect(GameState.state.time.gameTimeMs).toBe(4321);
        expect(GameState.state.board.tokens[forest.id].typeId).toBe('token_oak_forest');
        const loaded = GameState.state.heroes.find(h => h.id === hero.id);
        expect(loaded.name).toBe('Old Hand');
        expect('woundedUntil' in loaded).toBe(false);
        expect(loaded.statuses).toEqual([]);
        expect(retiredKeysIn(GameState.state)).toEqual([]);

        GameState.state.time.gameTimeMs += 1000;
        expect(SaveManager.save(false)).toBe(true);
        const resaved = JSON.parse(localStorage.getItem(slotKey()));
        expect(retiredKeysIn(resaved.state)).toEqual([]);
        expect(resaved.state.time.gameTimeMs).toBe(5321);

        expect(await SaveManager.loadSlot(SLOT, { catchUp: false })).toBe(true);
        expect(GameState.state.heroes.find(h => h.id === hero.id).name).toBe('Old Hand');
    });
});
