import { describe, it, expect, beforeEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { enemyCampType } from './fixtures/enemyCamp.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Placement from '../systems/board/Placement.js';
import * as Orders from '../systems/board/Orders.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as LoadoutMoments from '../systems/board/LoadoutMoments.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import { LootSystem } from '../systems/combat/LootSystem.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as EquipmentManager from '../systems/equipment/EquipmentManager.js';
import { loadoutCapOf } from '../systems/equipment/loadoutCaps.js';
import { getGlobalAggregator } from '../systems/effects/GuildModifiers.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { registerItems, ITEM_TYPES } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { registerTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { getCategoryDef, isCapFixed, CATEGORY_KINDS } from '../config/registries/equipmentCategories.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import { makeStatement, KEYWORD } from '../systems/effects/statements.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { getAllSkillIds } from '../config/registries/skillRegistry.js';
import { ModifierAggregator } from '../systems/effects/ModifierAggregator.js';
import * as ConsumptionSystem from '../systems/hero/ConsumptionSystem.js';
import { isDrinkLike, isSpentCategory, doseKindsOf, DOSE, DOSE_LENGTH } from '../systems/core/consumableRule.js';
import { DRINK_CYCLES, ELIXIR_FIGHTS, SCROLL_CYCLES, SCROLL_FIGHTS } from '../config/loopConstants.js';
import { hallStarFindings } from '../systems/core/hallStarRule.js';
import { HALL_NODE } from '../config/guildUpgrades.js';
import { validateSaveData } from '../state/StateSchema.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));

/**
 * The Scroll slot (owner 2026-12-02): one slot holding a stack, beside the one drink. A scroll is
 * read one at a time and lasts a number of work cycles, or of fights for a combat scroll, counted as
 * a drink's are; Loadout Slots never adds a second.
 */

const TREE_AT = { x: 400, y: 400 };
const CAMP_AT = { x: 400, y: 400 };

const onWork = (effectId, skill = null) => ({
    ...makeStatement(KEYWORD.APPLIES),
    when: { event: 'WORK_START', scope: 'self', ...(skill ? { skill } : {}) },
    target: { role: 'actor' },
    payload: { effectId, scale: 1, durationMs: 0, forCycle: true, chance: 100 }
});
const onFight = (effectId) => ({
    ...makeStatement(KEYWORD.APPLIES),
    when: { event: 'COMBAT_ENGAGED', scope: 'self' },
    payload: { effectId, scale: 1, durationMs: 0, forFight: true, chance: 100 }
});
const provides = (type, value, bucket = 'percentage') => ({
    ...makeStatement(KEYWORD.PROVIDES), payload: { type, bucket, value }, to: null
});

registerEffects({
    sc_fx_wise: { id: 'sc_fx_wise', name: 'Wise', statements: [provides('XP_BONUS', 1)] },
    sc_fx_scroll_forestry: { id: 'sc_fx_scroll_forestry', name: 'Scroll of Forestry', statements: [onWork('sc_fx_wise', 'forestry')] },
    sc_fx_scroll_any: { id: 'sc_fx_scroll_any', name: 'Scroll of Work', statements: [onWork('sc_fx_wise')] },
    sc_fx_fast: { id: 'sc_fx_fast', name: 'Fast', statements: [provides('WORK_TIME', -0.5)] },
    sc_fx_coffee: { id: 'sc_fx_coffee', name: 'Coffee Drink', statements: [onWork('sc_fx_fast')] },
    sc_fx_valor: { id: 'sc_fx_valor', name: 'Valor', statements: [provides('DAMAGE', 1, 'flat')] },
    sc_fx_scroll_valor: { id: 'sc_fx_scroll_valor', name: 'Scroll of Valor', statements: [onFight('sc_fx_valor')] },
    sc_fx_elixir: { id: 'sc_fx_elixir', name: 'Elixir', statements: [onFight('sc_fx_fast')] }
});

const item = (id, equipSlot, effectId, extra = {}) => ({
    id, name: id, equipSlot, stackable: true, ...(effectId ? { effects: [{ effectId }] } : {}), ...extra
});
registerItems({
    sc_log: { id: 'sc_log', name: 'Log', stackable: true },
    sc_scroll_forestry: item('sc_scroll_forestry', 'scroll', 'sc_fx_scroll_forestry', { type: 'scroll' }),
    sc_scroll_any: item('sc_scroll_any', 'scroll', 'sc_fx_scroll_any', { type: 'scroll' }),
    sc_scroll_valor: item('sc_scroll_valor', 'scroll', 'sc_fx_scroll_valor', { type: 'scroll' }),
    sc_scroll_blank: item('sc_scroll_blank', 'scroll', null, { type: 'scroll' }),
    sc_coffee: item('sc_coffee', 'drink', 'sc_fx_coffee'),
    sc_elixir: item('sc_elixir', 'consumable', 'sc_fx_elixir')
});

registerTokenTypes({
    sc_tree: {
        id: 'sc_tree', name: 'sc_tree', tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature',
        requiresHero: true,
        config: { skill: 'forestry', skillRequired: 1, cycleTimeMs: 4000, xp: 10, inputs: [], outputs: [{ itemId: 'sc_log', quantity: 1, chance: 100 }] }
    }
});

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
let engagements;
let consumed;
let offs = [];

const step = () => BoardRunner.tick(100);
function untilCycles(n) {
    const target = completions.length + n;
    for (let i = 0; i < 20000 && completions.length < target; i++) step();
    expect(completions.length).toBe(target);
}
function untilEngagements(n) {
    const target = engagements.length + n;
    for (let i = 0; i < 20000 && engagements.length < target; i++) step();
    expect(engagements.length).toBe(target);
}
function placeTree() {
    const instance = BoardState.createTokenInstance('sc_tree', tokenStartingUses('sc_tree'));
    Placement.placeTokenAt(instance, TREE_AT);
    TileModifiers.rebuildAround([instance]);
    Orders.orderAt(hero.id, TREE_AT);
    return instance;
}
function placeEnemy() {
    const camp = enemyCampType('fixture_enemy');
    const instance = BoardState.createTokenInstance(camp, tokenStartingUses(camp));
    Placement.placeTokenAt(instance, CAMP_AT);
    TileModifiers.rebuildAround([instance]);
    Orders.orderAt(hero.id, CAMP_AT);
    return instance;
}
const equip = (itemId, slot = null) => EquipmentManager.equipItem(hero.id, itemId, slot);

beforeEach(() => {
    offs.forEach(off => off());
    completions = [];
    engagements = [];
    consumed = [];
    offs = [
        EventBus.subscribe(BOARD_EVENTS.CYCLE_COMPLETE, (p) => completions.push(p)),
        EventBus.subscribe(BOARD_EVENTS.COMBAT_ENGAGED, (p) => engagements.push(p)),
        EventBus.subscribe(ENGINE_EVENTS.HERO_CONSUMED, (p) => consumed.push(p))
    ];
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    LootSystem.init();
    BoardCombat.init();
    LoadoutMoments.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    getGlobalAggregator().clearAll();
    hero = makeHero('hero_1');
    GameState.state.heroes = [hero];
    GameState.state.inventory.maxSlots = 50;
});

describe('the Scroll item kind and its slot', () => {
    it('is an item type and a loadout category of its own: one, fixed, spent from the Bank', () => {
        expect(ITEM_TYPES.SCROLL).toBe('scroll');
        const def = getCategoryDef('scroll');
        expect(def).toMatchObject({ id: 'scroll', label: 'Scroll', cap: 1, kind: CATEGORY_KINDS.SCROLL });
        expect(isCapFixed('scroll')).toBe(true);
        expect(isSpentCategory('scroll')).toBe(true);
    });

    it('a scroll is no drink, and its dose is counted in cycles or in fights', () => {
        expect(isDrinkLike('scroll', [onWork('x')])).toBe(false);
        expect(isDrinkLike('scroll', [onFight('x')])).toBe(false);
        expect(doseKindsOf('scroll', [onWork('x')])).toEqual([DOSE.SCROLL]);
        expect(doseKindsOf('scroll', [onFight('x')])).toEqual([DOSE.FIGHT_SCROLL]);
        expect(doseKindsOf('scroll', [])).toEqual([]);
        expect(DOSE_LENGTH[DOSE.SCROLL]).toBe(SCROLL_CYCLES);
        expect(DOSE_LENGTH[DOSE.FIGHT_SCROLL]).toBe(SCROLL_FIGHTS);
        // Counted like a drink: the same numbers until the balancer sizes them apart.
        expect(SCROLL_CYCLES).toBe(DRINK_CYCLES);
        expect(SCROLL_FIGHTS).toBe(ELIXIR_FIGHTS);
    });
});

describe('a hero carries one scroll, beside their one drink', () => {
    beforeEach(() => {
        for (const id of ['sc_scroll_forestry', 'sc_scroll_any', 'sc_scroll_valor', 'sc_coffee', 'sc_elixir']) InventoryManager.addItem(id, 20);
    });

    it('takes a scroll beside a drink', () => {
        expect(equip('sc_coffee').success).toBe(true);
        expect(equip('sc_scroll_forestry').success).toBe(true);
        expect(hero.equipment.filter(Boolean).sort()).toEqual(['sc_coffee', 'sc_scroll_forestry']);
    });

    it('refuses a second scroll, even on a free slot, and says why', () => {
        expect(equip('sc_scroll_forestry', 0).success).toBe(true);
        const r = equip('sc_scroll_valor', 4);
        expect(r.success).toBe(false);
        expect(r.error).toMatch(/already carries sc_scroll_forestry/);
        expect(r.error).toMatch(/one scroll at a time/i);
        expect(hero.equipment.filter(Boolean)).toEqual(['sc_scroll_forestry']);
    });

    it('swaps when the new one is dropped on the one carried', () => {
        expect(equip('sc_scroll_forestry', 3).success).toBe(true);
        expect(equip('sc_scroll_valor', 3).success).toBe(true);
        expect(hero.equipment.filter(Boolean)).toEqual(['sc_scroll_valor']);
    });

    it('Loadout Slots never adds a second Scroll slot', () => {
        getGlobalAggregator().addModifier({
            source: 'guild:sc_star', type: EFFECT_TYPES.LOADOUT_SLOTS, bucket: 'flat', value: 2, target: { category: 'scroll' }
        });
        expect(loadoutCapOf('scroll')).toBe(1);
        expect(equip('sc_scroll_forestry').success).toBe(true);
        expect(equip('sc_scroll_any').success).toBe(false);
    });

    it('the boot audit says a Loadout Slots star for Scroll does nothing', () => {
        const rule = {
            id: 'stm_sc_star', keyword: KEYWORD.PROVIDES,
            payload: { type: EFFECT_TYPES.LOADOUT_SLOTS, bucket: 'flat', value: 1, category: 'scroll' },
            chargeDelta: 0, to: { mode: 'all', value: '' }, reach: 'board', target: null, when: null, upkeep: null
        };
        const sky = {
            constellations: { hearth: { id: 'hearth', name: 'The Hearth' } },
            stars: {
                sc_star: {
                    id: 'sc_star', constellation: 'hearth', name: 'Library', node: { x: 0, y: -2.6 }, links: [HALL_NODE],
                    ranks: [{ tier: 1, price: [{ itemId: 'item_oak_wood', quantity: 5 }], rules: [rule], lines: [] }]
                }
            }
        };
        const lines = hallStarFindings({ sky, items: { item_oak_wood: {} } }).filter(f => f.entityId === 'sc_star').map(f => f.message);
        expect(lines).toEqual([expect.stringMatching(/Loadout Slots rule for Scroll, which a star never raises/)]);
    });
});

describe('a work scroll is read one at a time and counted in cycles', () => {
    it('is read at the first cycle, and each cycle is counted on the hero', () => {
        hero.equipment[0] = 'sc_scroll_forestry';
        InventoryManager.addItem('sc_scroll_forestry', 3);
        placeTree();
        untilCycles(2);

        expect(InventoryManager.getItemCount('sc_scroll_forestry')).toBe(2);
        expect(hero.drinkCycles).toEqual({ sc_scroll_forestry: SCROLL_CYCLES - 2 });
        expect(consumed).toEqual([expect.objectContaining({ heroId: 'hero_1', itemId: 'sc_scroll_forestry', dose: DOSE.SCROLL, amount: 0 })]);
        expect(ConsumptionSystem.doseLeftOf(hero, 'sc_scroll_forestry')).toEqual({ count: SCROLL_CYCLES - 2, unit: 'cycle' });
    });

    it('gives its XP while it lasts', () => {
        hero.equipment[0] = 'sc_scroll_forestry';
        InventoryManager.addItem('sc_scroll_forestry', 1);
        placeTree();
        untilCycles(2);
        expect(hero.skills.forestry.xp).toBe(40);
    });

    it('reads the next one only when the last has run out, then goes without once the Bank is empty', () => {
        hero.equipment[0] = 'sc_scroll_forestry';
        InventoryManager.addItem('sc_scroll_forestry', 2);
        placeTree();
        untilCycles(SCROLL_CYCLES);
        expect(InventoryManager.getItemCount('sc_scroll_forestry')).toBe(1);
        expect(hero.drinkCycles.sc_scroll_forestry).toBe(0);

        untilCycles(1);
        expect(InventoryManager.getItemCount('sc_scroll_forestry')).toBe(0);
        expect(hero.drinkCycles.sc_scroll_forestry).toBe(SCROLL_CYCLES - 1);

        untilCycles(SCROLL_CYCLES);
        const xp = hero.skills.forestry.xp;
        expect(consumed).toHaveLength(2);
        expect(ConsumptionSystem.doseLeftOf(hero, 'sc_scroll_forestry')).toBeNull();
        // Out: no more XP than the node's own.
        untilCycles(1);
        expect(hero.skills.forestry.xp - xp).toBe(10);
    });

    it('a scroll and a drink count their own doses side by side', () => {
        hero.equipment[0] = 'sc_coffee';
        hero.equipment[1] = 'sc_scroll_any';
        InventoryManager.addItem('sc_coffee', 2);
        InventoryManager.addItem('sc_scroll_any', 2);
        placeTree();
        untilCycles(3);
        expect(hero.drinkCycles).toEqual({ sc_coffee: DRINK_CYCLES - 3, sc_scroll_any: SCROLL_CYCLES - 3 });
        expect(InventoryManager.getItemCount('sc_coffee')).toBe(1);
        expect(InventoryManager.getItemCount('sc_scroll_any')).toBe(1);
        expect(consumed.map(c => [c.itemId, c.dose]).sort()).toEqual([['sc_coffee', DOSE.DRINK], ['sc_scroll_any', DOSE.SCROLL]]);
    });

    it('a scroll is not lengthened or strengthened by the drink stars', () => {
        const star = (type, value) => getGlobalAggregator().addModifier({ source: `guild:sc_${type}`, type, bucket: 'flat', value, target: {} });
        star(EFFECT_TYPES.LONG_LASTING_BREWS, 10);
        getGlobalAggregator().addModifier({ source: 'guild:sc_strong', type: EFFECT_TYPES.STRONG_DRINK, bucket: 'percentage', value: 0.5, target: {} });
        expect(ConsumptionSystem.doseLength(DOSE.DRINK)).toBe(DRINK_CYCLES + 10);
        expect(ConsumptionSystem.doseLength(DOSE.SCROLL)).toBe(SCROLL_CYCLES);
        expect(ConsumptionSystem.doseLength(DOSE.FIGHT_SCROLL)).toBe(SCROLL_FIGHTS);
        expect(ConsumptionSystem.doseStrength(DOSE.SCROLL)).toBe(1);
        expect(ConsumptionSystem.doseStrength(DOSE.FIGHT_SCROLL)).toBe(1);
    });

    it('the count is saved with the hero, and a scroll with no rule is never read', () => {
        hero.equipment[0] = 'sc_scroll_blank';
        InventoryManager.addItem('sc_scroll_blank', 2);
        placeTree();
        untilCycles(2);
        expect(InventoryManager.getItemCount('sc_scroll_blank')).toBe(2);
        expect(hero.drinkCycles).toBeUndefined();

        hero.equipment[0] = 'sc_scroll_forestry';
        InventoryManager.addItem('sc_scroll_forestry', 1);
        untilCycles(1);
        const saved = JSON.parse(JSON.stringify(GameState.serialize()));
        expect(saved.state.heroes[0].drinkCycles).toEqual({ sc_scroll_forestry: SCROLL_CYCLES - 1 });
    });
});

describe('a combat scroll is counted in fights', () => {
    it('is read as the first fight starts, counted each fight, and gives its effect for the fight', () => {
        hero.equipment[0] = 'sc_scroll_valor';
        InventoryManager.addItem('sc_scroll_valor', 2);
        placeEnemy();
        untilEngagements(2);

        expect(InventoryManager.getItemCount('sc_scroll_valor')).toBe(1);
        expect(hero.elixirFights).toEqual({ sc_scroll_valor: SCROLL_FIGHTS - 2 });
        expect(consumed).toEqual([expect.objectContaining({ itemId: 'sc_scroll_valor', dose: DOSE.FIGHT_SCROLL })]);
        // Never said as an elixir (the fight log and the summary away count elixirs).
        expect(consumed[0].elixir).toBeUndefined();
        expect(hero.effects.map(e => e.effectId)).toEqual(['sc_fx_valor']);
        expect(ConsumptionSystem.doseLeftOf(hero, 'sc_scroll_valor')).toEqual({ count: SCROLL_FIGHTS - 2, unit: 'fight' });
    });

    it('beside an elixir, each counts its own fights', () => {
        hero.equipment[0] = 'sc_scroll_valor';
        hero.equipment[1] = 'sc_elixir';
        InventoryManager.addItem('sc_scroll_valor', 2);
        InventoryManager.addItem('sc_elixir', 2);
        placeEnemy();
        untilEngagements(SCROLL_FIGHTS + 1);
        expect(InventoryManager.getItemCount('sc_scroll_valor')).toBe(0);
        expect(InventoryManager.getItemCount('sc_elixir')).toBe(0);
        expect(hero.elixirFights).toEqual({ sc_scroll_valor: SCROLL_FIGHTS - 1, sc_elixir: ELIXIR_FIGHTS - 1 });
    });

    it('a combat scroll is not read by a work cycle', () => {
        hero.equipment[0] = 'sc_scroll_valor';
        InventoryManager.addItem('sc_scroll_valor', 2);
        placeTree();
        untilCycles(2);
        expect(InventoryManager.getItemCount('sc_scroll_valor')).toBe(2);
        expect(hero.elixirFights).toBeUndefined();
    });
});

describe('saves', () => {
    it('a hero with no scroll saves exactly as before: no new field', () => {
        hero.equipment[0] = 'sc_coffee';
        InventoryManager.addItem('sc_coffee', 2);
        placeTree();
        untilCycles(1);
        const saved = JSON.parse(JSON.stringify(GameState.serialize()));
        const keys = Object.keys(saved.state.heroes[0]);
        expect(keys.some(k => /scroll/i.test(k))).toBe(false);
        expect(saved.state.heroes[0].drinkCycles).toEqual({ sc_coffee: DRINK_CYCLES - 1 });
    });

    it('an old save (no scroll anywhere) loads with the Scroll slot empty, and a scroll can then be carried', () => {
        const saved = JSON.parse(JSON.stringify(GameState.serialize()));
        expect(validateSaveData(saved)).toMatchObject({ valid: true });
        GameState.initFromSave(saved.state);
        const loaded = GameState.state.heroes[0];
        expect(loaded.equipment.some(id => id && /scroll/.test(id))).toBe(false);
        hero = loaded;
        if (!hero.aggregator) hero.aggregator = new ModifierAggregator(hero.id);
        InventoryManager.addItem('sc_scroll_forestry', 1);
        expect(equip('sc_scroll_forestry').success).toBe(true);
    });
});
