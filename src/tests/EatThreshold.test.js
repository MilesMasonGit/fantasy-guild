import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Placement from '../systems/board/Placement.js';
import * as Orders from '../systems/board/Orders.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as ConsumptionSystem from '../systems/hero/ConsumptionSystem.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { rehydrateHero } from '../systems/hero/logic/HeroRehydration.js';
import { getGlobalAggregator } from '../systems/effects/GuildModifiers.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { KEYWORD, paletteForKeyword } from '../systems/effects/statements.js';
import { getPaletteEntry, MODIFIER_SHAPES } from '../config/registries/modifierPalette.js';
import { CONSUME_THRESHOLD } from '../config/loopConstants.js';
import { registerTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import { withoutShippedPerks } from './fixtures/noPerks.js';

withoutShippedPerks();

/**
 * Eat Threshold (the Tavern): points added to the 25 % below which a hero eats Food, read where the
 * hero is: the enemy they fight, else the Token they work or the camp they wait by. A Tavern's +5
 * makes heroes in its reach eat below 30 %, two below 35 %; with none it is 25 % exactly.
 */

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

const eatRule = (id, value) => ({ id, keyword: 'provides', to: { mode: 'all' }, payload: { type: 'EAT_THRESHOLD', bucket: 'flat', value } });

registerTokenTypes({
    et_tavern: {
        id: 'et_tavern', name: 'Tavern', tokenType: 'buff', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_social',
        statements: [eatRule('stm_et_tavern', 5)]
    }
});
registerEffects({ et_hungry: { id: 'et_hungry', name: 'Hungry', statements: [eatRule('stm_et_hungry', 5)] } });
registerItems({
    et_bread: { id: 'et_bread', name: 'Bread', type: 'consumable', equipSlot: 'food', restoreAmount: 20 },
    et_belt: { id: 'et_belt', name: 'Hungry Belt', type: 'armor', equipSlot: 'trinket', effects: [{ effectId: 'et_hungry' }] }
});

/** Spots 160 u apart, within the standard reach (240 u) of each other; FAR is not. */
const SPOT = { x: 1040, y: 360 };
const NEAR = [{ x: 880, y: 360 }, { x: 1040, y: 200 }];
const FAR = { x: 400, y: 200 };

function makeHero(equipment = ['et_bread']) {
    const hero = generateHero({ name: 'h1' });
    hero.id = 'h1';
    hero.status = 'idle';
    Object.values(hero.skills).forEach(s => { s.level = 50; s.xp = 0; });
    hero.equipment = [...equipment, ...Array(9 - equipment.length).fill(null)];
    GameState.state.heroes = [hero];
    rehydrateHero(hero);
    for (const itemId of equipment) InventoryManager.addItem(itemId, 5);
    hero.hp = { current: 100, max: 100 };
    return hero;
}

function place(point, typeId) {
    const instance = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
    Placement.placeTokenAt(instance, point);
    TileModifiers.rebuildAround([point]);
    return instance;
}

/** Whether the hero, at `hp` of 100, eats now. */
function eatsAt(hero, hp, options) {
    hero.hp.current = hp;
    return ConsumptionSystem.tryEat(hero.id, options).length > 0;
}

beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    GameState.state.inventory.maxSlots = 50;
    resetMatTuning();
    BoardCombat.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
});

afterEach(() => {
    getGlobalAggregator().removeModifiersBySource('test:eat');
});

describe('the eat point', () => {
    it('with nothing giving points it is 25 % exactly, the constant itself', () => {
        const hero = makeHero();
        expect(ConsumptionSystem.eatPointOf(hero)).toBe(CONSUME_THRESHOLD);
        expect(eatsAt(hero, 26)).toBe(false);
        expect(eatsAt(hero, 24)).toBe(true);
    });

    it('a Tavern in reach of the Token the hero works: below 30 %', () => {
        const hero = makeHero();
        place(SPOT, 'fixture_producer');
        place(NEAR[0], 'et_tavern');
        Orders.orderAt(hero.id, SPOT);
        expect(ConsumptionSystem.eatPointOf(hero)).toBeCloseTo(0.30, 10);
        expect(eatsAt(hero, 30)).toBe(false);
        expect(eatsAt(hero, 29)).toBe(true);
    });

    it('two Taverns add up: below 35 %', () => {
        const hero = makeHero();
        place(SPOT, 'fixture_producer');
        place(NEAR[0], 'et_tavern');
        place(NEAR[1], 'et_tavern');
        Orders.orderAt(hero.id, SPOT);
        expect(ConsumptionSystem.eatPointOf(hero)).toBeCloseTo(0.35, 10);
        expect(eatsAt(hero, 35)).toBe(false);
        expect(eatsAt(hero, 34)).toBe(true);
    });

    it('a Tavern out of reach, or a hero in the Dock: 25 %', () => {
        const hero = makeHero();
        place(FAR, 'et_tavern');
        expect(ConsumptionSystem.eatPointOf(hero)).toBe(CONSUME_THRESHOLD);
        place(SPOT, 'fixture_producer');
        Orders.orderAt(hero.id, SPOT);
        expect(ConsumptionSystem.eatPointOf(hero)).toBe(CONSUME_THRESHOLD);
    });

    it('in a fight, read at the enemy fought: a Tavern beside the enemy', () => {
        const hero = makeHero();
        const enemy = place(SPOT, 'fixture_enemy');
        place(NEAR[0], 'et_tavern');
        Orders.orderAt(hero.id, SPOT);
        BoardRunner.tick(100);
        expect(BoardCombat.getFight(enemy.id)).not.toBeNull();
        expect(ConsumptionSystem.eatPointOf(hero, enemy.id)).toBeCloseTo(0.30, 10);
        expect(eatsAt(hero, 29, { instanceId: enemy.id })).toBe(true);
    });

    it('carried (gear) and the guild\'s (a star) count too, with no place', () => {
        const hero = makeHero(['et_bread', 'et_belt']);
        expect(ConsumptionSystem.eatPointOf(hero)).toBeCloseTo(0.30, 10);
        getGlobalAggregator().addModifier({ source: 'test:eat', type: EFFECT_TYPES.EAT_THRESHOLD, bucket: 'flat', value: 5 });
        expect(ConsumptionSystem.eatPointOf(hero)).toBeCloseTo(0.35, 10);
    });

    it('a hero with no Food is never asked: nothing to eat', () => {
        const hero = makeHero([]);
        place(SPOT, 'fixture_producer');
        place(NEAR[0], 'et_tavern');
        Orders.orderAt(hero.id, SPOT);
        expect(eatsAt(hero, 28)).toBe(false);
        expect(eatsAt(hero, 10)).toBe(false);
    });

    it('a hero at full HP never eats, whatever the points', () => {
        const hero = makeHero();
        getGlobalAggregator().addModifier({ source: 'test:eat', type: EFFECT_TYPES.EAT_THRESHOLD, bucket: 'flat', value: 200 });
        expect(eatsAt(hero, 100)).toBe(false);
        expect(eatsAt(hero, 99)).toBe(true);
    });
});

describe('Eat Threshold as content', () => {
    it('is flat points, always on, scaled by its value, on any bearer', () => {
        const entry = getPaletteEntry(EFFECT_TYPES.EAT_THRESHOLD);
        expect(entry).toMatchObject({ label: 'Eat Threshold', shape: MODIFIER_SHAPES.DETERMINISTIC, buckets: ['flat'], when: 'never', scales: 'value' });
        expect(entry.heroOnly).toBeFalsy();
        expect(entry.categories).toBeUndefined();
        expect(entry.explains).toBe('When a hero eats Food (normally below 25% HP)');
    });

    it('is offered on a Token and on an item', () => {
        const types = (opts) => paletteForKeyword(KEYWORD.PROVIDES, false, opts).map(e => e.type);
        expect(types()).toContain(EFFECT_TYPES.EAT_THRESHOLD);
        expect(types({ onToken: true })).toContain(EFFECT_TYPES.EAT_THRESHOLD);
    });
});
