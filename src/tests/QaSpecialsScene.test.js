import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { EventBus } from '../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as HeroManager from '../systems/hero/HeroManager.js';
import * as EquipmentManager from '../systems/equipment/EquipmentManager.js';
import * as LiveEffects from '../systems/effects/LiveEffects.js';
import { chestOf } from '../config/registries/chestTables.js';
import { getItem } from '../config/registries/itemRegistry.js';
import { GuildUpgradeManager } from '../systems/progression/GuildUpgradeManager.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { resetMatTuning } from '../config/matTuning.js';
import {
    giveWorkScrolls, giveChests, placeHardVein, placeTestVein, setUpHeroThornsScene, setUpEnemyThornsScene, QA_SP, SCROLL_IDS
} from '../ui/dev/qaSpecialsScene.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));

/** The QA panel's scrolls, chest and Thorns buttons. ⚠️ Deleted with the scene once the look is accepted. */

const step = (ms) => { for (let t = 0; t < ms; t += 100) GameLoop.runHandlers(100); };
const heroNamed = (name) => (HeroManager.getAllHeroes() || []).find(h => h.name === name);
const veinsOf = (typeId) => BoardState.tokens().filter(t => t.typeId === typeId);

let seen;
let offs = [];
beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    SettingsManager.init();
    EngineBootstrap.init();
    GameLoop.stop();
});
beforeEach(() => {
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    TileModifiers.clearAll();
    BoardCombat.clearAll();
    seen = [];
    offs = [EventBus.subscribe(ENGINE_EVENTS.COMBAT_HERO_ATTACK, (p) => seen.push({ kind: 'attack', ...p }))];
});
afterEach(() => {
    offs.forEach(off => off());
    SaveManager.currentSlot = null;
    if (SaveManager.autoSaveTimer) clearInterval(SaveManager.autoSaveTimer);
    SaveManager.autoSaveTimer = null;
    GameLoop.stop();
});
afterAll(() => {
    vi.restoreAllMocks();
    resetMatTuning();
});

describe('the QA scrolls, chest and Thorns buttons', () => {
    it('Give work scrolls: five scrolls, chests and a pickaxe in the Bank, and pressing twice adds nothing', () => {
        expect(giveWorkScrolls().ok).toBe(true);
        for (const id of SCROLL_IDS) expect(InventoryManager.getItemCount(id)).toBeGreaterThan(1);
        expect(InventoryManager.getItemCount(QA_SP.CHEST)).toBeGreaterThan(0);
        const counts = [...SCROLL_IDS, QA_SP.CHEST, QA_SP.PICKAXE].map(id => InventoryManager.getItemCount(id));
        expect(counts[counts.length - 1]).toBeGreaterThan(0);
        expect(giveWorkScrolls().ok).toBe(true);
        expect([...SCROLL_IDS, QA_SP.CHEST, QA_SP.PICKAXE].map(id => InventoryManager.getItemCount(id))).toEqual(counts);
    });

    it('a scroll can be equipped on a hero, and the chest is a Mining chest', () => {
        giveWorkScrolls();
        GuildUpgradeManager.getRanks().roster_size = 3;
        GuildUpgradeManager.recompute();
        const hero = generateHero({ name: 'QA Reader' });
        expect(HeroManager.addHero(hero)).toBeTruthy();
        for (const id of SCROLL_IDS) {
            expect(getItem(id).equipSlot).toBe('scroll');
        }
        expect(EquipmentManager.equipItem(hero.id, QA_SP.REACH).success).toBe(true);
        expect(chestOf(getItem(QA_SP.CHEST))).toMatchObject({ skill: 'mining' });
    });

    it('Give a Mining Treasure Chest: three in the Bank, and pressing twice keeps three', () => {
        expect(giveChests().ok).toBe(true);
        expect(InventoryManager.getItemCount(QA_SP.CHEST)).toBe(3);
        expect(giveChests().ok).toBe(true);
        expect(InventoryManager.getItemCount(QA_SP.CHEST)).toBe(3);
    });

    it('Place a hard vein: an Iron Ore Vein needing Mining 20; each press places one more', () => {
        const before = veinsOf(QA_SP.HARD_VEIN).length;
        expect(placeHardVein().ok).toBe(true);
        expect(veinsOf(QA_SP.HARD_VEIN).length).toBe(before + 1);
        expect(placeHardVein().ok).toBe(true);
        expect(veinsOf(QA_SP.HARD_VEIN).length).toBe(before + 2);
    });

    it('Place an easy test vein: a Mining 1 vein', () => {
        expect(placeTestVein().ok).toBe(true);
        expect(veinsOf(QA_SP.VEIN).length).toBe(1);
        expect(placeTestVein().ok).toBe(true);
    });

    it('Thorns on the hero: the Dummy is pricked by the hero\'s Thorns 3', () => {
        const r = setUpHeroThornsScene();
        expect(r.ok, r.error).toBe(true);
        const hero = heroNamed('QA Thorn Hero');
        step(30_000);
        expect(hero.elixirFights?.[QA_SP.THORNS_ELIXIR]).toBeDefined();
        expect(LiveEffects.thornsOf(hero)).toBe(3);
        expect(setUpHeroThornsScene().ok).toBe(true);
    });

    it('Thorns on the enemy: the Dummy carries Thorns 3 once the fight starts, and not before', () => {
        const r = setUpEnemyThornsScene();
        expect(r.ok, r.error).toBe(true);
        const hero = heroNamed('QA Pricked Hero');
        const dummy = veinsOf(QA_SP.DUMMY)[0];
        expect(BoardCombat.enemyBearerOfToken(dummy.id)).toBeNull();
        step(30_000);
        const bearer = BoardCombat.enemyBearerOfToken(dummy.id);
        expect(bearer).not.toBeNull();
        expect(LiveEffects.thornsOf(bearer.target)).toBe(3);
        expect(hero.hp.current).toBeLessThan(4000);
        expect(setUpEnemyThornsScene().ok).toBe(true);
    });
});
