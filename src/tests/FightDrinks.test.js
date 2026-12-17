import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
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
import { handleVictory } from '../systems/combat/CombatResolutionProcessor.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as EquipmentManager from '../systems/equipment/EquipmentManager.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import { makeStatement, KEYWORD } from '../systems/effects/statements.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { getGlobalAggregator } from '../systems/effects/GuildModifiers.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { rehydrateHero } from '../systems/hero/logic/HeroRehydration.js';
import { getAllSkillIds } from '../config/registries/skillRegistry.js';
import * as ConsumptionSystem from '../systems/hero/ConsumptionSystem.js';
import { carriedKindOf } from '../systems/hero/carriedKind.js';
import { CARRIED_KIND } from '../config/registries/carriedKinds.js';
import { doseKindsOf, isDrinkLike, DOSE, DOSE_WHY, noDoseWhy } from '../systems/core/consumableRule.js';
import { ELIXIR_FIGHTS, DRINK_CYCLES } from '../config/loopConstants.js';
import { withoutShippedPerks } from './fixtures/noPerks.js';
import { activeElixirsOf } from '../ui/components/combat/fightView.js';

vi.mock('../systems/core/NotificationSystem.js', () => import('./fixtures/mocks/notificationSystem.js'));
vi.mock('../systems/progression/RegistryManager.js', () => import('./fixtures/mocks/registryManager.js'));
// Level 60 heroes would hold the shipped milestone perks; this counts what a drink does.
withoutShippedPerks();

/**
 * A drink for fights: an item of the Drink category with a fight-start rule is drunk as a fight
 * starts and lasts `ELIXIR_FIGHTS` fights, as an elixir is, counted in the same `hero.elixirFights`.
 * It is still the hero's one drink, the drink stars move it as a drink, and it is paid for once a
 * dose: never by work, never twice for one fight. Milk here is a fixture written as the content
 * pack writes the shipped one: "When this hero's fight starts: applies Melee Draught (+5 % Melee XP)
 * to the hero for the fight".
 */

const SPOT = { x: 400, y: 400 };
const TREE = { x: 1400, y: 400 };

const forTheFight = (effectId) => ({
    ...makeStatement(KEYWORD.APPLIES),
    when: { event: 'COMBAT_ENGAGED', scope: 'nearby' },
    target: { role: 'actor' },
    payload: { effectId, scale: 1, durationMs: 0, chance: 100, forFight: true },
    chargeDelta: 0
});
const forTheCycle = (effectId) => ({
    ...makeStatement(KEYWORD.APPLIES),
    when: { event: 'WORK_START', scope: 'self' },
    target: { role: 'actor' },
    payload: { effectId, scale: 1, durationMs: 0, forCycle: true, chance: 100 }
});

registerEffects({
    fd_fx_melee_draught: {
        id: 'fd_fx_melee_draught', name: 'Melee Draught',
        statements: [{ ...makeStatement(KEYWORD.PROVIDES), payload: { type: 'XP_BONUS', bucket: 'percentage', value: 0.05, category: 'melee' }, to: { mode: 'all', value: '' } }]
    },
    fd_fx_milk_drink: { id: 'fd_fx_milk_drink', name: 'Milk', statements: [forTheFight('fd_fx_melee_draught')] },
    fd_fx_haste: {
        id: 'fd_fx_haste', name: 'Haste',
        statements: [{ ...makeStatement(KEYWORD.PROVIDES), payload: { type: 'WORK_TIME', bucket: 'percentage', value: -0.5 }, to: null }]
    },
    fd_fx_coffee_drink: { id: 'fd_fx_coffee_drink', name: 'Coffee', statements: [forTheCycle('fd_fx_haste')] },
    fd_fx_both_drink: { id: 'fd_fx_both_drink', name: 'Both', statements: [forTheCycle('fd_fx_haste'), forTheFight('fd_fx_melee_draught')] },
    fd_fx_elixir: { id: 'fd_fx_elixir', name: 'Elixir', statements: [forTheFight('fd_fx_melee_draught')] }
});

const item = (id, equipSlot, effectId) => ({ id, name: id, equipSlot, stackable: true, effects: [{ effectId }] });
registerItems({
    fd_milk: item('fd_milk', 'drink', 'fd_fx_milk_drink'),
    fd_coffee: item('fd_coffee', 'drink', 'fd_fx_coffee_drink'),
    fd_both: item('fd_both', 'drink', 'fd_fx_both_drink'),
    fd_elixir: item('fd_elixir', 'consumable', 'fd_fx_elixir')
});

/** A barehanded hero, so Melee, level 60 in everything. */
function makeHero(id) {
    const hero = generateHero({ name: id });
    hero.id = id;
    hero.status = 'idle';
    hero.hp = { current: 100, max: 100 };
    for (const s of getAllSkillIds()) hero.skills[s] = { level: 60, xp: 0 };
    hero.equipment = Array(9).fill(null);
    GameState.state.heroes = [hero];
    rehydrateHero(hero);
    // Enough health to win every fight of the longest test without falling.
    hero.hp = { current: 5000, max: 5000 };
    return hero;
}

let hero;
let engagements;
let completions;
let consumed;
let fired;
let offs = [];

const step = () => BoardRunner.tick(100);

function placeAt(typeId, at) {
    const instance = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
    Placement.placeTokenAt(instance, at);
    TileModifiers.rebuildAround([instance]);
    Orders.orderAt(hero.id, at);
    return instance;
}
const fightAtCamp = () => placeAt(enemyCampType('fixture_enemy'), SPOT);

function until(list, n) {
    const target = list.length + n;
    for (let i = 0; i < 4000 * (n + 1) && list.length < target; i++) step();
    expect(list.length).toBe(target);
}
const draughts = () => (hero.effects || []).filter(e => e.effectId === 'fd_fx_melee_draught');

beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    LootSystem.init();
    BoardCombat.init();
    LoadoutMoments.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    GameState.state.inventory.maxSlots = 50;
    hero = makeHero('hero_1');

    offs.forEach(off => off());
    engagements = [];
    completions = [];
    consumed = [];
    fired = [];
    offs = [
        EventBus.subscribe(BOARD_EVENTS.COMBAT_ENGAGED, (p) => engagements.push(p)),
        EventBus.subscribe(BOARD_EVENTS.CYCLE_COMPLETE, (p) => { if (p?.heroId === hero.id) completions.push(p); }),
        EventBus.subscribe(ENGINE_EVENTS.HERO_CONSUMED, (p) => consumed.push(p)),
        EventBus.subscribe(BOARD_EVENTS.EFFECT_FIRED, (p) => fired.push(p))
    ];
});

afterEach(() => {
    getGlobalAggregator().removeModifiersBySource('test:star');
});

describe('which drinks work in a fight', () => {
    it('a Drink with a fight-start rule is a drink for fights; with a work rule a drink; with both, both', () => {
        expect(doseKindsOf('drink', [forTheFight('x')])).toEqual([DOSE.FIGHT_DRINK]);
        expect(doseKindsOf('drink', [forTheCycle('x')])).toEqual([DOSE.DRINK]);
        expect(doseKindsOf('drink', [forTheCycle('x'), forTheFight('x')])).toEqual([DOSE.DRINK, DOSE.FIGHT_DRINK]);
        expect(doseKindsOf('drink', [])).toEqual([]);
        expect(ConsumptionSystem.fightDoseKindOf('fd_milk')).toBe(DOSE.FIGHT_DRINK);
        expect(ConsumptionSystem.fightDoseKindOf('fd_coffee')).toBeNull();
        expect(ConsumptionSystem.workDoseKindOf('fd_milk')).toBeNull();
        expect(ConsumptionSystem.doseLength(DOSE.FIGHT_DRINK)).toBe(ELIXIR_FIGHTS);
    });

    it('is still the hero\'s one drink, refused beside an elixir', () => {
        expect(isDrinkLike('drink', [forTheFight('x')])).toBe(true);
        for (const id of ['fd_milk', 'fd_elixir', 'fd_coffee']) InventoryManager.addItem(id, 2);
        expect(EquipmentManager.equipItem(hero.id, 'fd_milk').success).toBe(true);
        expect(EquipmentManager.equipItem(hero.id, 'fd_elixir').success).toBe(false);
        expect(EquipmentManager.equipItem(hero.id, 'fd_coffee').success).toBe(false);
        expect(hero.equipment.filter(Boolean)).toEqual(['fd_milk']);
    });

    it('a Preservation rule names it as a drink', () => {
        expect(carriedKindOf('fd_milk')).toBe(CARRIED_KIND.DRINK);
    });

    it('the CMS says how it is used', () => {
        expect(DOSE_WHY[DOSE.FIGHT_DRINK]).toContain(`lasts ${ELIXIR_FIGHTS} fights`);
        expect(DOSE_WHY[DOSE.FIGHT_DRINK]).toMatch(/as a drink/);
        expect(noDoseWhy('drink')).toMatch(/fight-start/);
    });
});

describe('⭐ a Melee hero carrying Milk', () => {
    /** The Melee XP one win worth `award` gives the hero, won against a live fight's enemy. */
    function winXp(award) {
        const enemy = placeAt('fixture_enemy', SPOT);
        until(engagements, 1);
        const fight = BoardCombat.getFight(enemy.id);
        expect(fight).not.toBeNull();
        const before = hero.skills.melee.xp;
        const random = vi.spyOn(Math, 'random').mockReturnValue(0.99);
        handleVictory({ ...fight, combat: { state: {} }, drops: [] }, hero,
            { id: 'fixture_enemy', name: 'Fixture Enemy', xpAwarded: award }, hero.id, [hero.id]);
        random.mockRestore();
        return hero.skills.melee.xp - before;
    }

    it('earns 5 % more XP from a win', () => {
        hero.equipment[0] = 'fd_milk';
        InventoryManager.addItem('fd_milk', 2);
        expect(winXp(100)).toBe(105);
        expect(draughts()).toHaveLength(1);
        expect(InventoryManager.getItemCount('fd_milk')).toBe(1);
    });

    it('the fight screen and the loadout show its fights left, as an elixir\'s', () => {
        hero.equipment[0] = 'fd_milk';
        InventoryManager.addItem('fd_milk', 2);
        placeAt('fixture_enemy', SPOT);
        until(engagements, 1);
        expect(activeElixirsOf(hero).map(e => [e.itemId, e.left])).toEqual([['fd_milk', ELIXIR_FIGHTS - 1]]);
        expect(ConsumptionSystem.doseLeftOf(hero, 'fd_milk')).toEqual({ count: ELIXIR_FIGHTS - 1, unit: 'fight' });
    });

    it('...and without Milk earns the award as it is', () => {
        expect(winXp(100)).toBe(100);
    });

    it('the Bank loses exactly one Milk a dose over twenty-five fights, the effect on once each fight', () => {
        hero.equipment[0] = 'fd_milk';
        InventoryManager.addItem('fd_milk', 5);
        fightAtCamp();
        const perFight = [];
        const off = EventBus.subscribe(BOARD_EVENTS.COMBAT_ENGAGED, () => perFight.push(draughts().length));
        until(engagements, 2 * ELIXIR_FIGHTS + 5);
        off();

        // Three doses: fights 1, 11 and 21.
        expect(InventoryManager.getItemCount('fd_milk')).toBe(2);
        expect(hero.elixirFights).toEqual({ fd_milk: ELIXIR_FIGHTS - 5 });
        expect(consumed.map(c => [c.itemId, c.dose, c.elixir])).toEqual(Array(3).fill(['fd_milk', DOSE.FIGHT_DRINK, true]));
        // Every fight had the Draught on once, never twice, and no rule callout said it.
        expect(perFight.every(n => n === 1)).toBe(true);
        expect(fired).toEqual([]);
        expect(hero.drinkCycles).toBeUndefined();
    });

    it('keeps working for the rest of its fights after the Bank runs dry, then stops', () => {
        hero.equipment[0] = 'fd_milk';
        InventoryManager.addItem('fd_milk', 1);
        fightAtCamp();
        until(engagements, ELIXIR_FIGHTS);
        expect(draughts()).toHaveLength(1);
        expect(hero.elixirFights.fd_milk).toBe(0);
        let resolved = false;
        const off = EventBus.subscribe(BOARD_EVENTS.COMBAT_RESOLVED, () => { resolved = true; });
        for (let i = 0; i < 20000 && !resolved; i++) step();
        off();
        until(engagements, 1);
        expect(draughts()).toHaveLength(0);
        expect(consumed).toHaveLength(1);
    });
});

describe('never paid for twice', () => {
    it('a fight going on after a load counts nothing and takes nothing', () => {
        hero.equipment[0] = 'fd_milk';
        InventoryManager.addItem('fd_milk', 3);
        expect(ConsumptionSystem.startFightElixirs(hero.id, 'enemy_a')).toEqual(['fd_milk']);
        expect(ConsumptionSystem.startFightElixirs(hero.id, 'enemy_a', { resumed: true })).toEqual(['fd_milk']);
        expect(ConsumptionSystem.startFightElixirs(hero.id, 'enemy_a', { resumed: true })).toEqual(['fd_milk']);
        expect(InventoryManager.getItemCount('fd_milk')).toBe(2);
        expect(hero.elixirFights.fd_milk).toBe(ELIXIR_FIGHTS - 1);
        const saved = JSON.parse(JSON.stringify(GameState.serialize()));
        expect(saved.state.heroes[0].elixirFights).toEqual({ fd_milk: ELIXIR_FIGHTS - 1 });
        expect(saved.state.heroes[0].fightElixirs).toEqual({ at: 'enemy_a', items: ['fd_milk'] });
    });

    it('a resumed fight puts the Draught back on without a fresh Milk', () => {
        hero.equipment[0] = 'fd_milk';
        InventoryManager.addItem('fd_milk', 3);
        const enemy = placeAt('fixture_enemy', SPOT);
        until(engagements, 1);
        hero.effects = [];
        LoadoutMoments.fire(enemy.id, hero.id, 'COMBAT_ENGAGED', { resumed: true });
        expect(draughts()).toHaveLength(1);
        expect(InventoryManager.getItemCount('fd_milk')).toBe(2);
        expect(hero.elixirFights.fd_milk).toBe(ELIXIR_FIGHTS - 1);
    });

    it('changing target counts a fight, as an elixir does, and drinks only when the dose has run out', () => {
        hero.equipment[0] = 'fd_milk';
        InventoryManager.addItem('fd_milk', 3);
        for (let i = 0; i < ELIXIR_FIGHTS; i++) ConsumptionSystem.startFightElixirs(hero.id, `enemy_${i % 3}`);
        expect(InventoryManager.getItemCount('fd_milk')).toBe(2);
        ConsumptionSystem.startFightElixirs(hero.id, 'enemy_x');
        expect(InventoryManager.getItemCount('fd_milk')).toBe(1);
    });

    it('a hero carrying Milk who only works never drinks it', () => {
        hero.equipment[0] = 'fd_milk';
        InventoryManager.addItem('fd_milk', 3);
        placeAt('fixture_producer', TREE);
        until(completions, 3);
        expect(InventoryManager.getItemCount('fd_milk')).toBe(3);
        expect(consumed).toEqual([]);
        expect(hero.elixirFights).toBeUndefined();
        expect(hero.drinkCycles).toBeUndefined();
        expect(draughts()).toHaveLength(0);
    });

    it('a hero carrying a work drink who only fights never drinks it', () => {
        hero.equipment[0] = 'fd_coffee';
        InventoryManager.addItem('fd_coffee', 3);
        fightAtCamp();
        until(engagements, 3);
        expect(InventoryManager.getItemCount('fd_coffee')).toBe(3);
        expect(consumed).toEqual([]);
        expect(hero.elixirFights).toBeUndefined();
        expect(hero.drinkCycles).toBeUndefined();
    });

    it('a drink with both rules is both, as a Consumable with both is: a dose for work and a dose for fights, each counted on its own moment', () => {
        hero.equipment[0] = 'fd_both';
        InventoryManager.addItem('fd_both', 5);
        for (let i = 0; i < 3; i++) ConsumptionSystem.startFightElixirs(hero.id, `enemy_${i}`);
        expect(InventoryManager.getItemCount('fd_both')).toBe(4);
        for (let i = 0; i < 3; i++) ConsumptionSystem.startWorkDoses(hero.id, 'forestry', 'tree');
        expect(InventoryManager.getItemCount('fd_both')).toBe(3);
        // Neither moment counts or refills the other's dose.
        expect(hero.elixirFights).toEqual({ fd_both: ELIXIR_FIGHTS - 3 });
        expect(hero.drinkCycles).toEqual({ fd_both: DRINK_CYCLES - 3 });
        expect(consumed.map(c => c.dose)).toEqual([DOSE.FIGHT_DRINK, DOSE.DRINK]);
    });
});

describe('the drink stars move it as a drink', () => {
    const star = (type, value, category) => getGlobalAggregator().addModifier({
        source: 'test:star', type, bucket: 'percentage', ...(category ? { target: { category } } : {}), value
    });

    it('Long-lasting Brews on drinks lengthens it; on elixirs it does not', () => {
        star(EFFECT_TYPES.LONG_LASTING_BREWS, 1, CARRIED_KIND.ELIXIR);
        expect(ConsumptionSystem.doseLength(DOSE.FIGHT_DRINK)).toBe(ELIXIR_FIGHTS);
        expect(ConsumptionSystem.doseLength(DOSE.ELIXIR)).toBe(2 * ELIXIR_FIGHTS);
        star(EFFECT_TYPES.LONG_LASTING_BREWS, 0.5, CARRIED_KIND.DRINK);
        expect(ConsumptionSystem.doseLength(DOSE.FIGHT_DRINK)).toBe(1.5 * ELIXIR_FIGHTS);

        hero.equipment[0] = 'fd_milk';
        InventoryManager.addItem('fd_milk', 2);
        ConsumptionSystem.startFightElixirs(hero.id, 'enemy_a');
        expect(hero.elixirFights.fd_milk).toBe(1.5 * ELIXIR_FIGHTS - 1);
    });

    it('a star naming no kind moves it once, not as a drink and an elixir both', () => {
        star(EFFECT_TYPES.LONG_LASTING_BREWS, 1);
        expect(ConsumptionSystem.doseLength(DOSE.FIGHT_DRINK)).toBe(2 * ELIXIR_FIGHTS);
    });

    it('Strong Drink on drinks strengthens its Draught; on elixirs it does not', () => {
        star(EFFECT_TYPES.STRONG_DRINK, 1, CARRIED_KIND.ELIXIR);
        expect(ConsumptionSystem.doseStrength(DOSE.FIGHT_DRINK)).toBe(1);
        star(EFFECT_TYPES.STRONG_DRINK, 1, CARRIED_KIND.DRINK);
        expect(ConsumptionSystem.doseStrength(DOSE.FIGHT_DRINK)).toBe(2);

        hero.equipment[0] = 'fd_milk';
        InventoryManager.addItem('fd_milk', 1);
        const enemy = placeAt('fixture_enemy', SPOT);
        until(engagements, 1);
        expect(draughts()).toHaveLength(1);
        const before = hero.skills.melee.xp;
        const random = vi.spyOn(Math, 'random').mockReturnValue(0.99);
        handleVictory({ ...BoardCombat.getFight(enemy.id), combat: { state: {} }, drops: [] }, hero,
            { id: 'fixture_enemy', name: 'Fixture Enemy', xpAwarded: 100 }, hero.id, [hero.id]);
        random.mockRestore();
        expect(hero.skills.melee.xp - before).toBe(110);
    });
});
