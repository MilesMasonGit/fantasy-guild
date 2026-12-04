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
import * as LootSpecials from '../systems/board/LootSpecials.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { getCoins } from '../systems/inventory/Coins.js';
import { getGlobalAggregator } from '../systems/effects/GuildModifiers.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { registerTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { registerRecipePools } from '../config/registries/recipePoolRegistry.js';
import { COIN_ITEM_ID } from '../config/registries/coinCosts.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import { makeStatement, KEYWORD } from '../systems/effects/statements.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { getAllSkillIds } from '../config/registries/skillRegistry.js';
import { ModifierAggregator } from '../systems/effects/ModifierAggregator.js';
import { coinWorthOf } from '../config/registries/itemCoins.js';
import { getItem } from '../config/registries/itemRegistry.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ The loot specials (brief 1130 S2): Transmute, Refine and Golden Touch act on a work cycle's loot
 * as it lands (`board/LootSpecials.js` through `OutputRules.landItemLine`), read off the hero who
 * worked it, where their scroll's effect is on for the cycle.
 *
 * - Transmute: a chance rolled once a cycle; on a hit every line with a next tier lands as it.
 * - Refine: a line with a Refined by recipe lands as what the recipe makes, at its own rate, its other
 *   items not taken and no XP for its skill.
 * - Golden Touch: every line but Rare Loot sold as it lands, at its Coin worth plus the points, paid as
 *   one pile; an item with no Coin worth lands as itself (owner, 4 Dec).
 *
 * ⚠️ A hero with none of them draws nothing more and lands the same loot.
 */

const onWork = (effectId, skill = 'mining') => ({
    ...makeStatement(KEYWORD.APPLIES),
    when: { event: 'WORK_START', scope: 'self', ...(skill ? { skill } : {}) },
    target: { role: 'actor' },
    payload: { effectId, scale: 1, durationMs: 0, forCycle: true, chance: 100 }
});
const provides = (type, value, category = 'mining') => ({
    ...makeStatement(KEYWORD.PROVIDES), payload: { type, bucket: 'flat', value, category }, to: null
});

registerEffects({
    wsl_fx_transmute: { id: 'wsl_fx_transmute', name: 'Transmuting', statements: [provides(EFFECT_TYPES.TRANSMUTE, 100)] },
    wsl_fx_transmute_30: { id: 'wsl_fx_transmute_30', name: 'Transmuting a little', statements: [provides(EFFECT_TYPES.TRANSMUTE, 30)] },
    wsl_fx_refine: { id: 'wsl_fx_refine', name: 'Refining', statements: [provides(EFFECT_TYPES.REFINE, 1)] },
    wsl_fx_golden: { id: 'wsl_fx_golden', name: 'Golden', statements: [provides(EFFECT_TYPES.GOLDEN_TOUCH, 25)] },
    wsl_fx_s_transmute: { id: 'wsl_fx_s_transmute', name: 'Scroll of Transmute', statements: [onWork('wsl_fx_transmute')] },
    wsl_fx_s_transmute_30: { id: 'wsl_fx_s_transmute_30', name: 'Scroll of Some Transmute', statements: [onWork('wsl_fx_transmute_30')] },
    wsl_fx_s_refine: { id: 'wsl_fx_s_refine', name: 'Scroll of Refine', statements: [onWork('wsl_fx_refine')] },
    wsl_fx_s_golden: { id: 'wsl_fx_s_golden', name: 'Scroll of Gold', statements: [onWork('wsl_fx_golden')] },
    wsl_fx_d_transmute: { id: 'wsl_fx_d_transmute', name: 'Transmute Drink', statements: [onWork('wsl_fx_transmute', null)] }
});

const mat = (id, name, extra = {}) => ({ id, name, type: 'material', stackable: true, ...extra });
const scroll = (id, effectId) => ({ id, name: id, type: 'scroll', equipSlot: 'scroll', stackable: true, effects: [{ effectId }] });
registerItems({
    wsl_ore: mat('wsl_ore', 'WSL Copper Ore', { coinWorth: 2, nextTier: 'wsl_iron', refinedBy: 'r_wsl_ingot' }),
    wsl_iron: mat('wsl_iron', 'WSL Iron Ore', { coinWorth: 5 }),
    wsl_ingot: mat('wsl_ingot', 'WSL Copper Ingot', { coinWorth: 10 }),
    wsl_coal: mat('wsl_coal', 'WSL Coal', { coinWorth: 1 }),
    wsl_seed: mat('wsl_seed', 'WSL Seed', { coinWorth: 1 }),
    wsl_map: mat('wsl_map', 'WSL Map', { coinWorth: 50, nextTier: 'wsl_iron' }),
    wsl_apple: mat('wsl_apple', 'WSL Apple'),
    wsl_s_transmute: scroll('wsl_s_transmute', 'wsl_fx_s_transmute'),
    wsl_s_transmute_30: scroll('wsl_s_transmute_30', 'wsl_fx_s_transmute_30'),
    wsl_s_refine: scroll('wsl_s_refine', 'wsl_fx_s_refine'),
    wsl_s_golden: scroll('wsl_s_golden', 'wsl_fx_s_golden'),
    wsl_d_transmute: { id: 'wsl_d_transmute', name: 'wsl_d_transmute', equipSlot: 'drink', stackable: true, effects: [{ effectId: 'wsl_fx_d_transmute' }] }
});
registerRecipePools({
    smithing: [{
        id: 'r_wsl_ingot', name: 'WSL Copper Ingot', levelRequirement: 1, cycleTimeMs: 4000, xp: 7,
        inputs: [{ itemId: 'wsl_ore', quantity: 2 }, { itemId: 'wsl_coal', quantity: 1 }],
        outputs: [{ itemId: 'wsl_ingot', chance: 100, minQty: 1, maxQty: 1 }]
    }]
}, { takeOver: false });

const line = (itemId, qty = 1, chance = 100) => ({ itemId, chance, minQty: qty, maxQty: qty });
const node = (id, outputs, extra = {}) => ({
    id, name: id, tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature', requiresHero: true,
    config: { skill: 'mining', skillRequired: 1, cycleTimeMs: 1000, xp: 10, inputs: [], outputs }, ...extra
});
registerTokenTypes({
    wsl_vein: node('wsl_vein', [line('wsl_ore', 2)]),
    wsl_vein_one: node('wsl_vein_one', [line('wsl_ore', 1)]),
    wsl_vein_two_lines: node('wsl_vein_two_lines', [line('wsl_ore'), line('wsl_ore')]),
    wsl_vein_rare: node('wsl_vein_rare', [line('wsl_ore', 2)], { rareTable: { chance: 100, entries: [{ itemId: 'wsl_map', weight: 1, minQty: 1, maxQty: 1 }] } }),
    wsl_orchard: node('wsl_orchard', [line('wsl_apple', 2)])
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

function carry(itemId, stock = 5) {
    hero.equipment[0] = itemId;
    InventoryManager.addItem(itemId, stock);
}
let spot = 0;
/**
 * `hero` works a fresh `typeId`, on a bare spot of its own, until `n` cycles finish: the Math.random
 * draws taken over it. `random`: every draw answers it, so two runs can be held to the same luck.
 */
function work(typeId, n = 3, random = null) {
    completions = [];
    GameState.state.board.sprites = [];
    const k = spot++;
    const at = { x: AT.x + 300 * (k % 4), y: AT.y + 300 * (Math.floor(k / 4) % 3) };
    const instance = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
    Placement.placeTokenAt(instance, at);
    TileModifiers.rebuildAround([instance]);
    Orders.orderAt(hero.id, at);
    const spy = vi.spyOn(Math, 'random');
    if (random != null) spy.mockReturnValue(random);
    for (let i = 0; i < 400 && completions.length < n; i++) BoardRunner.tick(100);
    const draws = spy.mock.calls.length;
    spy.mockRestore();
    expect(completions).toHaveLength(n);
    return { instance, draws };
}
const on = (itemId) => SpriteLayer.countOnBoard(itemId);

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
    hero = makeHero('wsl_hero');
    GameState.state.heroes = [hero];
    GameState.state.inventory.maxSlots = 50;
    GameState.state.board.sprites = [];
});
afterEach(() => vi.restoreAllMocks());

describe('⭐ Transmute: a cycle\'s loot one step up', () => {
    it('at 100 every cycle\'s Copper Ore lands as Iron Ore, and the cycle says so', () => {
        carry('wsl_s_transmute');
        work('wsl_vein');
        expect(on('wsl_iron')).toBe(6);
        expect(on('wsl_ore')).toBe(0);
        expect(completions.map(c => c.produced)).toEqual([['wsl_iron'], ['wsl_iron'], ['wsl_iron']]);
    });

    it('a drink gives it the same way', () => {
        carry('wsl_d_transmute');
        work('wsl_vein');
        expect(on('wsl_iron')).toBe(6);
    });

    it('at 100 it draws nothing; an item with no next tier stays itself and draws nothing', () => {
        const plain = work('wsl_vein').draws;
        carry('wsl_s_transmute');
        expect(work('wsl_vein').draws).toBe(plain);
        const apples = work('wsl_orchard');
        expect(on('wsl_apple')).toBe(6);
        expect(apples.draws).toBe(plain);
    });

    it('below 100 it rolls once a cycle, whatever the number of linked lines; a hit turns every one', () => {
        // Every draw misses (0.99), so the same loot lands either way and only the roll differs.
        const without = work('wsl_vein_two_lines', 3, 0.99).draws;
        carry('wsl_s_transmute_30');
        expect(work('wsl_vein_two_lines', 3, 0.99).draws).toBe(without + 3);
        expect(on('wsl_ore')).toBe(6);
        // Every draw hits (0.01): both lines turn, every cycle.
        work('wsl_vein_two_lines', 3, 0.01);
        expect(on('wsl_iron')).toBe(6);
        expect(on('wsl_ore')).toBe(0);
    });

    it('the roll: a hit under the chance turns every linked line, the Rare Loot find too; a miss none', () => {
        getGlobalAggregator().addModifier({ source: 'guild:wsl_star', type: EFFECT_TYPES.TRANSMUTE, bucket: 'flat', value: 30, target: { category: 'mining' } });
        const outputs = [line('wsl_ore'), line('wsl_apple')];
        const hit = LootSpecials.forLanding('t', hero.id, 'mining', outputs, () => 0.2);
        expect(hit.turn(line('wsl_ore')).itemId).toBe('wsl_iron');
        expect(hit.turn(line('wsl_apple')).itemId).toBe('wsl_apple');
        expect(hit.turn({ itemId: 'wsl_map', weight: 1 }).itemId).toBe('wsl_iron');
        const miss = LootSpecials.forLanding('t', hero.id, 'mining', outputs, () => 0.5);
        expect(miss.turn(line('wsl_ore')).itemId).toBe('wsl_ore');
        // No linked line: no draw at all.
        const random = vi.fn(() => 0);
        expect(LootSpecials.forLanding('t', hero.id, 'mining', [line('wsl_apple')], random).transmuted).toBe(false);
        expect(random).not.toHaveBeenCalled();
    });
});

describe('⭐ Refine: Copper Ore arrives as Copper Ingots', () => {
    it('at the recipe\'s rate: 2 ore a cycle land as 1 ingot; the Coal is not taken and Smithing gets no XP', () => {
        carry('wsl_s_refine');
        InventoryManager.addItem('wsl_coal', 4);
        work('wsl_vein');
        expect(on('wsl_ingot')).toBe(3);
        expect(on('wsl_ore')).toBe(0);
        expect(InventoryManager.getItemCount('wsl_coal')).toBe(4);
        expect(hero.skills.smithing.xp).toBe(0);
        expect(hero.skills.mining.xp).toBeGreaterThan(0);
        expect(completions[0].produced).toEqual(['wsl_ingot']);
    });

    it('a part made whole by chance: one ore is an ingot when its draw falls under a half, one draw for it', () => {
        carry('wsl_s_refine');
        work('wsl_vein_one', 4, 0.4);
        expect(on('wsl_ingot')).toBe(4);
        work('wsl_vein_one', 4, 0.6);
        expect(on('wsl_ingot')).toBe(0);
        expect(on('wsl_ore')).toBe(0);
        const landing = (() => {
            getGlobalAggregator().addModifier({ source: 'guild:wsl_refine', type: EFFECT_TYPES.REFINE, bucket: 'flat', value: 1, target: { category: 'mining' } });
            return LootSpecials.forLanding('t', hero.id, 'mining', [line('wsl_ore')]);
        })();
        vi.spyOn(Math, 'random').mockReturnValueOnce(0.4).mockReturnValueOnce(0.6);
        expect(landing.keep(line('wsl_ore'), 'wsl_ore', 1)).toEqual({ itemId: 'wsl_ingot', quantity: 1 });
        expect(landing.keep(line('wsl_ore'), 'wsl_ore', 1)).toEqual({ itemId: 'wsl_ingot', quantity: 0 });
        // An item with no Refined by link lands as itself; a refined item is never refined again.
        expect(landing.keep(line('wsl_apple'), 'wsl_apple', 3)).toEqual({ itemId: 'wsl_apple', quantity: 3 });
        expect(landing.keep(line('wsl_ingot'), 'wsl_ingot', 3)).toEqual({ itemId: 'wsl_ingot', quantity: 3 });
    });
});

describe('⭐ Golden Touch: loot as coins, more than selling', () => {
    it('2 Copper Ore worth 2 each at +25% pay 5 coins a cycle, one pile, where selling them pays 4', () => {
        carry('wsl_s_golden');
        work('wsl_vein');
        expect(on('wsl_ore')).toBe(0);
        expect(on(COIN_ITEM_ID)).toBe(15);
        expect(2 * coinWorthOf(getItem('wsl_ore'))).toBe(4);
        expect(completions.map(c => c.produced)).toEqual([[COIN_ITEM_ID], [COIN_ITEM_ID], [COIN_ITEM_ID]]);
        const before = getCoins();
        SpriteLayer.collectAll();
        expect(getCoins() - before).toBe(15);
    });

    it('Rare Loot stays an item; every other line is sold, a side line too (the owner\'s ruling)', () => {
        carry('wsl_s_golden');
        work('wsl_vein_rare');
        expect(on('wsl_map')).toBe(3);
        expect(on('wsl_ore')).toBe(0);
        expect(on(COIN_ITEM_ID)).toBe(15);
    });

    it('a side line (a seed at 50%) is sold; Rare Loot is not; an item with no Coin worth lands as itself', () => {
        hero.equipment[0] = 'wsl_s_golden';
        // The landing as a cycle under way reads it: the scroll's effect on the hero for that Token's cycle.
        hero.effects = [{ effectId: 'wsl_fx_golden', scale: 1, sourceId: null, forCycle: 't' }];
        const landing = LootSpecials.forLanding('t', hero.id, 'mining', [line('wsl_seed', 1, 50)]);
        expect(landing.keep(line('wsl_seed', 1, 50), 'wsl_seed', 4)).toEqual({ itemId: 'wsl_seed', quantity: 0, sold: true });
        expect(landing.keep({ itemId: 'wsl_map', weight: 1 }, 'wsl_map', 1, { rare: true })).toEqual({ itemId: 'wsl_map', quantity: 1 });
        expect(landing.keep(line('wsl_apple'), 'wsl_apple', 2)).toEqual({ itemId: 'wsl_apple', quantity: 2 });
        // 4 seeds at 1 coin, +25%: 5 coins, one pile.
        expect(landing.landCoins('t')).toBe(5);
        expect(landing.landCoins('t')).toBe(0);
    });

    it('fruit with no Coin worth comes as fruit', () => {
        carry('wsl_s_golden');
        work('wsl_orchard');
        expect(on('wsl_apple')).toBe(6);
        expect(on(COIN_ITEM_ID)).toBe(0);
    });

    it('with Refine too, the ingot is sold at its own worth', () => {
        carry('wsl_s_golden');
        getGlobalAggregator().addModifier({ source: 'guild:wsl_refine', type: EFFECT_TYPES.REFINE, bucket: 'flat', value: 1, target: { category: 'mining' } });
        // 1 ingot worth 10, +25%: 12.5 a cycle, made whole each cycle: 12 under a draw of a half, 13 below.
        work('wsl_vein', 3, 0.6);
        expect(on('wsl_ingot')).toBe(0);
        expect(on(COIN_ITEM_ID)).toBe(36);
        work('wsl_vein', 3, 0.4);
        expect(on(COIN_ITEM_ID)).toBe(39);
    });
});

describe('⚠️ without them, the same loot and the same draws', () => {
    it('a hero with no special gets no landing, and a cycle lands what it always did', () => {
        expect(LootSpecials.forLanding('t', hero.id, 'mining', [line('wsl_ore')])).toBeNull();
        expect(LootSpecials.forLanding('t', null, 'mining', [line('wsl_ore')])).toBeNull();
        work('wsl_vein');
        expect(on('wsl_ore')).toBe(6);
        expect(on(COIN_ITEM_ID)).toBe(0);
    });
});
