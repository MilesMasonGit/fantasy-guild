// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import { GameState } from '../state/GameState.js';
import { GAME_VERSION } from '../state/StateSchema.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { RETIRED_SKILL_IDS } from '../config/registries/skillRegistry.js';
import { placeAt } from './fixtures/mat.js';
import { listFiles, readSource, codeOf, rel } from './fixtures/sourceScan.js';

vi.mock('../systems/core/NotificationSystem.js', () => import('./fixtures/mocks/notificationSystemAll.js'));

/**
 * ⭐ The fields earlier builds wrote on a hero (a class, a trait, a recruitment stamp, a wound
 * deadline, energy, a job, a villager mark, a named-slot loadout, levels in a cut skill) are in no
 * save that loads, so loading has none of them to clear (`HeroRehydration`): a save from before the
 * save version is refused at its slot, whole and without a crash; a real save of this version holds
 * none; a new game's save holds none through a load and a save again; and nothing in the game writes
 * one.
 */

const SLOT = 0;
const slotKey = () => SaveManager.getSlotKey(SLOT);
const RETIRED_HERO_FIELDS = ['classId', 'traitId', 'createdAt', 'woundedUntil', 'energy', 'jobId', 'isVillager'];

/** Every retired hero field, cut skill or named-slot loadout in a saved state, as `heroes.<id>.<what>` paths. */
function retiredIn(state) {
    const found = [];
    for (const h of state.heroes || []) {
        for (const f of RETIRED_HERO_FIELDS) if (f in h) found.push(`heroes.${h.id}.${f}`);
        for (const s of RETIRED_SKILL_IDS) if (h.skills && s in h.skills) found.push(`heroes.${h.id}.skills.${s}`);
        if (!Array.isArray(h.equipment)) found.push(`heroes.${h.id}.equipment`);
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

function startGame() {
    SaveManager.newGame(SLOT);
    const hero = generateHero({ name: 'Old Hand' });
    GameState.state.heroes.push(hero);
    const forest = placeAt('token_oak_forest', 700, 400);
    GameState.state.time.gameTimeMs = 4321;
    expect(SaveManager.save(false)).toBe(true);
    return { hero, forest };
}

describe('⭐ the retired hero fields are in no save that loads', () => {
    it('a save from before the save version, its heroes carrying them, is refused at its slot', async () => {
        startGame();
        const data = JSON.parse(localStorage.getItem(slotKey()));
        data.version = '0.8.1';
        for (const hero of data.state.heroes) {
            Object.assign(hero, { classId: 'knight', traitId: null, createdAt: 0, woundedUntil: null, energy: { current: 5 }, jobId: 'knight', isVillager: false });
            hero.skills.leadership = { level: 3, xp: 0 };
            hero.equipment = { hand1: 'item_water' };
        }
        expect(retiredIn(data.state).length).toBeGreaterThan(0);
        localStorage.setItem(slotKey(), JSON.stringify(data));

        GameState.state.time.gameTimeMs = 99;
        expect(await SaveManager.loadSlot(SLOT, { catchUp: false })).toBe(false);
        expect(GameState.state.time.gameTimeMs).toBe(99);
        expect(retiredIn(GameState.state)).toEqual([]);
    });

    it('a real save of this version holds none', () => {
        const save = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/saveOn12Steps.json'), 'utf8'));
        expect(save.version).toBe(GAME_VERSION);
        expect(save.state.heroes.length).toBeGreaterThan(0);
        expect(retiredIn(save.state)).toEqual([]);
    });

    it('a new game\'s save holds none, through a load and a save again', async () => {
        const { hero, forest } = startGame();
        expect(retiredIn(JSON.parse(localStorage.getItem(slotKey())).state)).toEqual([]);

        expect(await SaveManager.loadSlot(SLOT, { catchUp: false })).toBe(true);
        expect(GameState.state.time.gameTimeMs).toBe(4321);
        expect(GameState.state.board.tokens[forest.id].typeId).toBe('token_oak_forest');
        expect(GameState.state.heroes.find(h => h.id === hero.id).name).toBe('Old Hand');
        expect(retiredIn(GameState.state)).toEqual([]);

        GameState.state.time.gameTimeMs += 1000;
        expect(SaveManager.save(false)).toBe(true);
        const resaved = JSON.parse(localStorage.getItem(slotKey()));
        expect(retiredIn(resaved.state)).toEqual([]);
        expect(resaved.state.time.gameTimeMs).toBe(5321);
    });

    it('nothing in the game writes a class, a trait, a wound deadline or a villager mark', () => {
        const WRITES = /\b(isVillager|classId|traitId|woundedUntil)\b\s*(:|=(?!=))/;
        const found = listFiles().flatMap(file => codeOf(readSource(file)).split('\n')
            .filter(line => WRITES.test(line)).map(() => rel(file)));
        expect(found).toEqual([]);
    });
});
