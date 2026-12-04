import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Placement from '../systems/board/Placement.js';
import * as Orders from '../systems/board/Orders.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as LoadoutMoments from '../systems/board/LoadoutMoments.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import { chestChanceOf } from '../systems/board/chestChance.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { getGlobalAggregator } from '../systems/effects/GuildModifiers.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { registerTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import { makeStatement, KEYWORD } from '../systems/effects/statements.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { getAllSkillIds } from '../config/registries/skillRegistry.js';
import { ModifierAggregator } from '../systems/effects/ModifierAggregator.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ Treasure Find (brief 1130 S2): the hero's chance a finished cycle also drops their skill's
 * Treasure Chest, read by `chestChanceOf` off the hero at the cycle's Token, where their scroll's
 * effect is on for the cycle. The chest's drop and opening are S4's (`TreasureChest.test.js`).
 */

const onWork = (effectId, skill = 'mining') => ({
    ...makeStatement(KEYWORD.APPLIES),
    when: { event: 'WORK_START', scope: 'self', ...(skill ? { skill } : {}) },
    target: { role: 'actor' },
    payload: { effectId, scale: 1, durationMs: 0, forCycle: true, chance: 100 }
});
const provides = (type, value, category) => ({
    ...makeStatement(KEYWORD.PROVIDES), payload: { type, bucket: 'flat', value, category }, to: null
});

registerEffects({
    wst_fx_find: { id: 'wst_fx_find', name: 'Treasure Sense', statements: [provides(EFFECT_TYPES.TREASURE_FIND, 100, 'mining')] },
    wst_fx_find_wood: { id: 'wst_fx_find_wood', name: 'Wood Sense', statements: [provides(EFFECT_TYPES.TREASURE_FIND, 100, 'forestry')] },
    wst_fx_s_find: { id: 'wst_fx_s_find', name: 'Scroll of Treasure', statements: [onWork('wst_fx_find')] },
    wst_fx_s_find_wood: { id: 'wst_fx_s_find_wood', name: 'Scroll of Wood Treasure', statements: [onWork('wst_fx_find_wood', 'forestry')] }
});
registerItems({
    wst_ore: { id: 'wst_ore', name: 'WST Ore', type: 'material', stackable: true },
    wst_gem: { id: 'wst_gem', name: 'WST Gem', type: 'material', stackable: true },
    wst_chest: { id: 'wst_chest', name: 'WST Mining Chest', type: 'material', stackable: true, chest: { skill: 'mining', entries: [{ itemId: 'wst_gem', weight: 1 }] } },
    wst_s_find: { id: 'wst_s_find', name: 'wst_s_find', type: 'scroll', equipSlot: 'scroll', stackable: true, effects: [{ effectId: 'wst_fx_s_find' }] },
    wst_s_find_wood: { id: 'wst_s_find_wood', name: 'wst_s_find_wood', type: 'scroll', equipSlot: 'scroll', stackable: true, effects: [{ effectId: 'wst_fx_s_find_wood' }] }
});
registerTokenTypes({
    wst_vein: {
        id: 'wst_vein', name: 'wst_vein', tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature', requiresHero: true,
        config: { skill: 'mining', skillRequired: 1, cycleTimeMs: 1000, xp: 10, inputs: [], outputs: [{ itemId: 'wst_ore', chance: 100, minQty: 1, maxQty: 1 }] }
    }
});

const AT = { x: 400, y: 400 };

function makeHero(id) {
    const h = generateHero({ name: id });
    h.id = id;
    h.status = 'idle';
    h.hp = { current: 100, max: 100 };
    for (const s of getAllSkillIds()) h.skills[s] = { level: 60, xp: 0 };
    h.equipment = Array(9).fill(null);
    h.aggregator = new ModifierAggregator(h.id);
    return h;
}

let hero;
let completions;
let offs = [];

function work(n = 3) {
    const instance = BoardState.createTokenInstance('wst_vein', tokenStartingUses('wst_vein'));
    Placement.placeTokenAt(instance, AT);
    TileModifiers.rebuildAround([instance]);
    Orders.orderAt(hero.id, AT);
    for (let i = 0; i < 400 && completions.length < n; i++) BoardRunner.tick(100);
    expect(completions).toHaveLength(n);
    return instance;
}

beforeEach(() => {
    offs.forEach(off => off());
    completions = [];
    offs = [EventBus.subscribe(BOARD_EVENTS.CYCLE_COMPLETE, (p) => completions.push(p))];
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    BoardCombat.init();
    LoadoutMoments.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    getGlobalAggregator().clearAll();
    hero = makeHero('wst_hero');
    GameState.state.heroes = [hero];
    GameState.state.inventory.maxSlots = 50;
    GameState.state.board.sprites = [];
});
afterEach(() => vi.restoreAllMocks());

describe('⭐ Treasure Find drops a chest', () => {
    it('a Treasure Find 100 scroll for Mining drops the Mining chest every cycle', () => {
        hero.equipment[0] = 'wst_s_find';
        InventoryManager.addItem('wst_s_find', 3);
        work();
        expect(SpriteLayer.countOnBoard('wst_chest')).toBe(3);
        expect(completions[0].produced).toEqual(['wst_ore', 'wst_chest']);
    });

    it('narrowed to Forestry, it drops none from Mining', () => {
        hero.equipment[0] = 'wst_s_find_wood';
        InventoryManager.addItem('wst_s_find_wood', 3);
        work();
        expect(SpriteLayer.countOnBoard('wst_chest')).toBe(0);
    });

    it('is read with the Token: the scroll\'s effect bound to that cycle counts there and nowhere else', () => {
        hero.effects = [{ effectId: 'wst_fx_find', scale: 1, sourceId: null, forCycle: 'tok_a' }];
        expect(chestChanceOf(hero.id, 'mining', 'tok_a')).toBe(100);
        expect(chestChanceOf(hero.id, 'mining', 'tok_b')).toBe(0);
        expect(chestChanceOf(hero.id, 'forestry', 'tok_a')).toBe(0);
        expect(chestChanceOf(null, 'mining', 'tok_a')).toBe(0);
    });

    it('a Guild Hall star adds to it', () => {
        getGlobalAggregator().addModifier({ source: 'guild:wst_star', type: EFFECT_TYPES.TREASURE_FIND, bucket: 'flat', value: 2, target: { category: 'mining' } });
        expect(chestChanceOf(hero.id, 'mining', 'tok_a')).toBe(2);
    });
});

describe('⚠️ without it, no chance, no draw and no chest', () => {
    it('reads 0, and no chest lands (the draw it saves is pinned in TreasureChest.test.js)', () => {
        expect(chestChanceOf(hero.id, 'mining', 'tok_a')).toBe(0);
        work();
        expect(SpriteLayer.countOnBoard('wst_chest')).toBe(0);
    });
});
