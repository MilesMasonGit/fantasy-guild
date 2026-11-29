import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as FightMoments from '../systems/board/FightMoments.js';
import * as HeroManager from '../systems/hero/HeroManager.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import { GuildUpgradeManager } from '../systems/progression/GuildUpgradeManager.js';
import * as HallRules from '../systems/progression/HallRules.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { SIDE } from '../systems/combat/FightHooks.js';
import { ModifierAggregator } from '../systems/effects/ModifierAggregator.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { registerHallSky } from '../config/registries/hallStarRegistry.js';
import { HALL_NODE } from '../config/guildUpgrades.js';
import { ROLE } from '../config/registries/roleRegistry.js';
import { FIGHT_MOMENT } from '../config/registries/triggerRegistry.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { KEYWORD, makeStatement } from '../systems/effects/statements.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));

/**
 * A carried rule on a fight moment uses its item up when it acts: one from the stack a firing, the
 * last one leaving the rule with nothing to fire, Preservation able to keep it. Worn gear is never
 * used up.
 */

const POTION = 'fis_potion';
const SWORD_RING = 'fis_ring';
const BREAD = 'fis_bread';

const healOnHit = (id, extra = {}) => ({
    ...makeStatement(KEYWORD.HEALS), id, when: { event: FIGHT_MOMENT.HIT, scope: 'self', every: 1 },
    target: { role: ROLE.ACTOR }, payload: { amount: 5 }, ...extra
});

registerEffects({
    fis_mend: { id: 'fis_mend', name: 'Mend', statements: [healOnHit('stm_fis_mend')] },
    fis_mend_worn: { id: 'fis_mend_worn', name: 'Mend Worn', statements: [healOnHit('stm_fis_mend_worn')] }
});
registerItems({
    [POTION]: { id: POTION, name: 'Healing Potion', equipSlot: 'consumable', stackable: true, effects: [{ effectId: 'fis_mend' }] },
    [SWORD_RING]: { id: SWORD_RING, name: 'Mending Ring', equipSlot: 'trinket', stackable: true, effects: [{ effectId: 'fis_mend_worn' }] },
    [BREAD]: { id: BREAD, name: 'Plain Bread', equipSlot: 'food', stackable: true, restoreAmount: 5 }
});

const HERO_ID = 'fis_hero';

function carry(...itemIds) {
    const hero = generateHero({ name: HERO_ID });
    hero.id = HERO_ID;
    hero.status = 'idle';
    hero.hp = { current: 10, max: 400 };
    hero.equipment = Array(9).fill(null);
    itemIds.forEach((id, slot) => { hero.equipment[slot] = id; });
    hero.aggregator = new ModifierAggregator(hero.id);
    GameState.state.heroes = [hero];
    return hero;
}

const fight = () => ({
    combat: { enemyHp: { current: 10, max: 10 } }, enemyId: 'fixture_dummy', instanceId: 'fis_enemy',
    assignedHeroId: HERO_ID, enemy: { kinds: [] }, effects: []
});
const hit = (f = fight()) => FightMoments.run(f, SIDE.HERO, FIGHT_MOMENT.HIT, 1);
const count = (id) => InventoryManager.getItemCount(id);

function holdKeepStar(value) {
    registerHallSky({
        constellations: { pv: { id: 'pv', name: 'Preservation', label: { x: 1, y: 0 } } },
        stars: {
            pv_star: {
                id: 'pv_star', constellation: 'pv', name: 'Thrifty Hands', node: { x: 0.7, y: 0 }, links: [HALL_NODE],
                ranks: [{ tier: 1, price: [], lines: [], rules: [{
                    id: 'stm_pv_star', keyword: KEYWORD.PROVIDES, chargeDelta: 0, reach: 'board', target: null, when: null, upkeep: null,
                    to: { mode: 'all', value: '' },
                    payload: { type: EFFECT_TYPES.PRESERVATION, bucket: 'flat', value }
                }] }]
            }
        }
    });
    GuildUpgradeManager.getRanks().pv_star = 1;
    GuildUpgradeManager.recompute();
}

beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    TileModifiers.clearAll();
    FightMoments.init();
});

afterEach(() => {
    registerHallSky(null);
    HallRules.apply({});
});

describe('a fight rule uses its item up when it acts', () => {
    it('takes one from the stack each time it fires', () => {
        InventoryManager.addItem(POTION, 3);
        carry(POTION);

        expect(hit()).toBe(1);
        expect(count(POTION)).toBe(2);
        expect(hit()).toBe(1);
        expect(count(POTION)).toBe(1);
        expect(HeroManager.getHero(HERO_ID).hp.current).toBe(20);
    });

    it('stops when the last one is gone, the slot staying put', () => {
        InventoryManager.addItem(POTION, 1);
        const hero = carry(POTION);

        expect(hit()).toBe(1);
        expect(count(POTION)).toBe(0);
        expect(hit()).toBe(0);
        expect(HeroManager.getHero(HERO_ID).hp.current).toBe(15);
        expect(hero.equipment[0]).toBe(POTION);
    });

    it('is not used up by a rule that did nothing (a hero at full health)', () => {
        InventoryManager.addItem(POTION, 2);
        carry(POTION).hp.current = 400;

        expect(hit()).toBe(0);
        expect(count(POTION)).toBe(2);
    });

    it('is kept by Preservation at 100 %, and the rule still lands', () => {
        InventoryManager.addItem(POTION, 2);
        carry(POTION);
        holdKeepStar(100);

        expect(hit()).toBe(1);
        expect(count(POTION)).toBe(2);
        expect(HeroManager.getHero(HERO_ID).hp.current).toBe(15);
    });

    it('is used up as usual with Preservation at 0 %', () => {
        InventoryManager.addItem(POTION, 2);
        carry(POTION);
        holdKeepStar(0);

        hit();
        expect(count(POTION)).toBe(1);
    });
});

describe('what a fight rule does not use up', () => {
    it('worn gear, even with a spare copy in the Bank', () => {
        InventoryManager.addItem(SWORD_RING, 3);
        carry(SWORD_RING);

        expect(hit()).toBe(1);
        expect(hit()).toBe(1);
        expect(count(SWORD_RING)).toBe(3);
    });

    it('food with no rule of its own', () => {
        InventoryManager.addItem(BREAD, 3);
        carry(BREAD);

        expect(hit()).toBe(0);
        expect(count(BREAD)).toBe(3);
    });
});
