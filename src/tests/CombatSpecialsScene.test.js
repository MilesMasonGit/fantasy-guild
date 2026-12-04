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
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as HeroManager from '../systems/hero/HeroManager.js';
import { TRICK } from '../systems/combat/CombatTricks.js';
import * as CF from '../systems/combat/CombatFormulas.js';
import { COIN_ITEM_ID } from '../config/registries/coinCosts.js';
import { resetMatTuning } from '../config/matTuning.js';
import {
    setUpBerserkScene, setUpEdgeScene, setUpVampiricScene, setUpPickpocketScene, setUpBountyScene, setUpAntivenomScene, QA_CS
} from '../ui/dev/combatSpecialsScene.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));

/**
 * The QA panel's combat specials scenes (brief 1130 S3's look), played through the real loop with
 * the shipped content: each shows what the owner is asked to look at. ⚠️ Deleted with the scenes
 * once the look is accepted.
 */

const step = (ms) => { for (let t = 0; t < ms; t += 100) GameLoop.runHandlers(100); };
const heroNamed = (name) => (HeroManager.getAllHeroes() || []).find(h => h.name === name);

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
    offs = [
        EventBus.subscribe(ENGINE_EVENTS.COMBAT_HERO_ATTACK, (p) => seen.push({ kind: 'attack', ...p })),
        EventBus.subscribe(ENGINE_EVENTS.COMBAT_ENEMY_ATTACK, (p) => seen.push({ kind: 'enemy', ...p })),
        EventBus.subscribe(ENGINE_EVENTS.COMBAT_TRICK, (p) => seen.push({ kind: 'trick', ...p })),
        EventBus.subscribe(ENGINE_EVENTS.LOOT_GENERATED, (p) => seen.push({ kind: 'loot', ...p })),
        EventBus.subscribe(ENGINE_EVENTS.STATUS_APPLIED, (p) => seen.push({ kind: 'status', ...p })),
        EventBus.subscribe(ENGINE_EVENTS.STATUS_BLOCKED, (p) => seen.push({ kind: 'blocked', ...p }))
    ];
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

const of = (heroId, kind, extra = () => true) => seen.filter(e => e.heroId === heroId && e.kind === kind && extra(e));
const landed = (heroId) => of(heroId, 'attack', e => e.hit);

describe('the QA combat specials scenes', () => {
    it('Berserk: the berserker\'s hits and the Post\'s hits on them are doubled', () => {
        const r = setUpBerserkScene();
        expect(r.ok, r.error).toBe(true);
        const hero = heroNamed('QA Berserker');
        step(30_000);
        expect(hero.elixirFights?.[QA_CS.RAGE]).toBeDefined();
        expect(CF.heroBerserk(hero)).toBe(true);
        expect(landed(hero.id).length).toBeGreaterThan(3);
        const hits = of(hero.id, 'enemy', e => e.hit);
        expect(hits.length).toBeGreaterThan(1);
        expect(hits.every(h => h.damage === (h.crit ? 8 : 4))).toBe(true);
    });

    it('Elemental Edge: every hit on the Ice Golem is Fire, and weak', () => {
        expect(setUpEdgeScene().ok).toBe(true);
        const hero = heroNamed('QA Flame Blade');
        step(20_000);
        const hits = landed(hero.id);
        expect(hits.length).toBeGreaterThan(3);
        expect(hits.every(h => h.types.join() === 'fire' && h.verdict === 'weak' && h.damage > 0)).toBe(true);
    });

    it('Vampiric: the leech heals from its hits, its health climbing', () => {
        expect(setUpVampiricScene().ok).toBe(true);
        const hero = heroNamed('QA Leech');
        step(30_000);
        const heals = of(hero.id, 'trick', e => e.trick === TRICK.VAMPIRIC);
        expect(heals.length).toBeGreaterThan(3);
        expect(heals.every(h => h.amount > 0)).toBe(true);
        expect(hero.hp.current).toBeGreaterThan(200);
    });

    it('Pickpocket: some hits on the Hoard take Bones or Hide', () => {
        expect(setUpPickpocketScene().ok).toBe(true);
        const hero = heroNamed('QA Pickpocket');
        step(40_000);
        const picks = of(hero.id, 'trick', e => e.trick === TRICK.PICKPOCKET);
        expect(picks.length).toBeGreaterThan(0);
        expect(picks.length).toBeLessThan(landed(hero.id).length);
        expect(picks.every(p => p.itemId === 'item_bones' || p.itemId === 'item_hide')).toBe(true);
    });

    it('Bounty Hunter: each kill at the camp drops one pile of 7 coins, 5 the bounty', () => {
        expect(setUpBountyScene().ok).toBe(true);
        const hero = heroNamed('QA Bounty Hunter');
        step(40_000);
        const kills = of(hero.id, 'loot');
        expect(kills.length).toBeGreaterThan(1);
        for (const kill of kills) {
            expect(kill.drops.filter(d => d.itemId === COIN_ITEM_ID)).toEqual([expect.objectContaining({ quantity: 7, bounty: 5 })]);
        }
        expect(hero.elixirFights?.[QA_CS.BOUNTY]).toBeDefined();
    });

    it('Antivenom: every Bite lands, its Venom never does', () => {
        expect(setUpAntivenomScene().ok).toBe(true);
        const hero = heroNamed('QA Warded');
        step(30_000);
        const bites = of(hero.id, 'enemy', e => e.hit);
        expect(bites.length).toBeGreaterThan(2);
        const onHero = (e) => e.targetType === 'hero' && e.targetId === hero.id && e.statusId === QA_CS.VENOM;
        expect(seen.filter(e => e.kind === 'status' && onHero(e))).toEqual([]);
        expect(seen.filter(e => e.kind === 'blocked' && onHero(e)).length).toBe(bites.length);
    });
});
