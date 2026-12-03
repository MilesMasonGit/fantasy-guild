import { describe, it, expect, beforeEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Placement from '../systems/board/Placement.js';
import * as Orders from '../systems/board/Orders.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as FightReach from '../systems/board/FightReach.js';
import * as CombatFormulas from '../systems/combat/CombatFormulas.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { rehydrateHero } from '../systems/hero/logic/HeroRehydration.js';
import { registerTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';

/**
 * Combat buildings: a building's fight rule reaches the fights whose enemy stands in its reach, on
 * the side it names. A Guard Tower's +5 % damage goes to the hero fighting there, a Barricade's
 * +10 % time between attacks and a Spike Pit's Sunder 5 to the enemy, from the fight's first tick
 * until it ends, and two of one building add up.
 */

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

const rule = (id, payload) => ({ id, keyword: 'provides', to: { mode: 'all' }, payload });
const building = (id, ...statements) => ({
    id, name: id, tokenType: 'buff', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_occult', statements
});

registerTokenTypes({
    cb_guard_tower: building('cb_guard_tower', rule('stm_cb_tower', { type: 'DAMAGE', bucket: 'percentage', value: 0.05, side: 'hero' })),
    cb_war_banner: building('cb_war_banner', rule('stm_cb_banner', { type: 'CRIT_CHANCE', bucket: 'flat', value: 3, side: 'hero' })),
    cb_barricade: building('cb_barricade', rule('stm_cb_barricade', { type: 'SWING_TIME', bucket: 'percentage', value: 0.1, side: 'enemy' })),
    cb_spike_pit: building('cb_spike_pit', rule('stm_cb_pit', { type: 'SUNDER', bucket: 'flat', value: 5, side: 'enemy' })),
    cb_unsided_tower: building('cb_unsided_tower', rule('stm_cb_unsided', { type: 'DAMAGE', bucket: 'percentage', value: 0.05 })),
    cb_sided_enemy: {
        id: 'cb_sided_enemy', name: 'Sided Enemy', tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 20, sprite: 's_occult',
        enemy: { level: 2, style: 'melee' },
        statements: [rule('stm_cb_sided_enemy', { type: 'DAMAGE', bucket: 'percentage', value: 0.5, side: 'hero' })],
        config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [], outputs: [] }
    },
    cb_warded_enemy: {
        id: 'cb_warded_enemy', name: 'Warded Enemy', tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 20, sprite: 's_occult',
        enemy: { level: 2, style: 'melee', resistances: { crush: 25, fire: -25 } },
        config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [], outputs: [] }
    }
});

/** Spots 160 u apart: the enemy at ENEMY, three spots within the standard reach (240 u), one far. */
const ENEMY = { x: 1040, y: 360 };
const NEAR = [{ x: 880, y: 360 }, { x: 1040, y: 200 }, { x: 1200, y: 360 }, { x: 1040, y: 520 }];
const FAR = { x: 400, y: 200 };

function makeHero() {
    const hero = generateHero({ name: 'h1' });
    hero.id = 'h1';
    hero.status = 'idle';
    hero.hp = { current: 100, max: 100 };
    Object.values(hero.skills).forEach(s => { s.level = 50; s.xp = 0; });
    hero.equipment = Array(9).fill(null);
    GameState.state.heroes = [hero];
    rehydrateHero(hero);
    return hero;
}

function place(point, typeId) {
    const instance = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
    Placement.placeTokenAt(instance, point);
    TileModifiers.rebuildAround([point]);
    return instance;
}

function remove(instance) {
    const point = { x: instance.x, y: instance.y };
    Placement.removePlacedToken(instance.id);
    TileModifiers.rebuildAround([point]);
}

/** The hero sent at an enemy of `typeId`, one tick in: the live fight. */
function fightAt(hero, typeId = 'fixture_enemy') {
    const enemy = place(ENEMY, typeId);
    Orders.orderAt(hero.id, ENEMY);
    BoardRunner.tick(100);
    const fight = BoardCombat.getFight(enemy.id);
    expect(fight).not.toBeNull();
    return { enemy, fight };
}

const sources = (agg) => [...agg.modifiers.keys()];
const hasReach = (agg) => sources(agg).some(s => s.startsWith('reach:'));

let hero;
beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    GameState.state.inventory.maxSlots = 50;
    resetMatTuning();
    BoardCombat.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    hero = makeHero();
});

describe('a building\'s hero-side rule reaches the hero fighting an enemy in its reach', () => {
    it('no building: the hero hits as hard as ever', () => {
        fightAt(hero);
        expect(CombatFormulas.heroDamageMultiplier(hero)).toBe(1);
    });

    it('a Guard Tower in reach: +5 % damage', () => {
        place(NEAR[0], 'cb_guard_tower');
        fightAt(hero);
        expect(CombatFormulas.heroDamageMultiplier(hero)).toBeCloseTo(1.05, 10);
    });

    it('two Guard Towers add up: +10 %', () => {
        place(NEAR[0], 'cb_guard_tower');
        place(NEAR[1], 'cb_guard_tower');
        fightAt(hero);
        expect(CombatFormulas.heroDamageMultiplier(hero)).toBeCloseTo(1.10, 10);
    });

    it('a War Banner: 3 points of crit on the base 5', () => {
        place(NEAR[0], 'cb_war_banner');
        fightAt(hero);
        expect(CombatFormulas.heroCritChance(hero)).toBe(8);
    });

    it('a Guard Tower out of reach does nothing', () => {
        place(FAR, 'cb_guard_tower');
        fightAt(hero);
        expect(CombatFormulas.heroDamageMultiplier(hero)).toBe(1);
    });

    it('a building\'s combat rule with no side reaches no fight', () => {
        place(NEAR[0], 'cb_unsided_tower');
        const { fight } = fightAt(hero);
        expect(CombatFormulas.heroDamageMultiplier(hero)).toBe(1);
        expect(hasReach(hero.aggregator)).toBe(false);
        expect(hasReach(fight.aggregator)).toBe(false);
    });

    it('a neighbouring enemy\'s sided rule is ignored: only buildings lend to a fight', () => {
        place(NEAR[0], 'cb_sided_enemy');
        fightAt(hero);
        expect(TileModifiers.tokenAggregatorIfAny(BoardState.tokensAtPoint(ENEMY.x, ENEMY.y)[0].id).hasType('DAMAGE')).toBe(true);
        expect(CombatFormulas.heroDamageMultiplier(hero)).toBe(1);
        expect(hasReach(hero.aggregator)).toBe(false);
    });

    it('the enemy\'s own sided rule is not lent through reach either', () => {
        fightAt(hero, 'cb_sided_enemy');
        expect(CombatFormulas.heroDamageMultiplier(hero)).toBe(1);
        expect(hasReach(hero.aggregator)).toBe(false);
    });
});

describe('a building\'s enemy-side rule reaches the enemy standing in its reach', () => {
    it('a Barricade: 10 % more time between the enemy\'s attacks', () => {
        place(NEAR[0], 'cb_barricade');
        const { fight } = fightAt(hero);
        // The fixture enemy has no kinds, so its own time is its stat block's.
        expect(fight.enemy.attackSpeed).toBeGreaterThan(0);
        expect(CombatFormulas.enemyAttackSpeedMs(fight.enemy)).toBe(Math.round(fight.enemy.attackSpeed * 1.1));
        // The hero's own swing is untouched.
        expect(hasReach(hero.aggregator)).toBe(false);
    });

    it('a Spike Pit: 5 off a resistance, never below 0, a weakness untouched', () => {
        place(NEAR[0], 'cb_spike_pit');
        const { fight } = fightAt(hero, 'cb_warded_enemy');
        expect(CombatFormulas.enemyTypeResistance(fight.enemy, 'crush')).toBe(20);
        expect(CombatFormulas.enemyTypeResistance(fight.enemy, 'fire')).toBe(-25);
        expect(CombatFormulas.enemyTypeResistance(fight.enemy, 'slash')).toBe(0);
    });
});

describe('what a fight borrows follows the board, and goes with the fight', () => {
    it('a Guard Tower placed mid-fight counts from the next tick, and stops when it is gone', () => {
        const { fight } = fightAt(hero);
        expect(CombatFormulas.heroDamageMultiplier(hero)).toBe(1);

        const tower = place(NEAR[0], 'cb_guard_tower');
        BoardRunner.tick(100);
        expect(BoardCombat.getFight(fight.instanceId)).toBe(fight);
        expect(CombatFormulas.heroDamageMultiplier(hero)).toBeCloseTo(1.05, 10);

        remove(tower);
        BoardRunner.tick(100);
        expect(CombatFormulas.heroDamageMultiplier(hero)).toBe(1);
        expect(hasReach(hero.aggregator)).toBe(false);
    });

    it('the fight ending takes it back from the hero', () => {
        place(NEAR[0], 'cb_guard_tower');
        const { enemy } = fightAt(hero);
        expect(hasReach(hero.aggregator)).toBe(true);
        BoardCombat.endFight(enemy.id);
        expect(hasReach(hero.aggregator)).toBe(false);
        expect(CombatFormulas.heroDamageMultiplier(hero)).toBe(1);
    });

    it('clearing every fight takes it back too', () => {
        place(NEAR[0], 'cb_guard_tower');
        fightAt(hero);
        BoardCombat.clearAll();
        expect(hasReach(hero.aggregator)).toBe(false);
    });

    it('a tick with nothing changed copies nothing again', () => {
        place(NEAR[0], 'cb_guard_tower');
        const { fight } = fightAt(hero);
        const version = hero.aggregator.version;
        FightReach.refresh(fight);
        FightReach.refresh(fight);
        expect(hero.aggregator.version).toBe(version);
    });
});

describe('⚠️ nothing in reach, nothing done', () => {
    it('a fight with no building in reach adds no source to either aggregator', () => {
        place(FAR, 'cb_guard_tower');
        place(NEAR[0], 'cb_unsided_tower');
        const { fight } = fightAt(hero);
        for (let i = 0; i < 20; i++) BoardRunner.tick(100);
        expect(hasReach(hero.aggregator)).toBe(false);
        expect(hasReach(fight.aggregator)).toBe(false);
    });
});
