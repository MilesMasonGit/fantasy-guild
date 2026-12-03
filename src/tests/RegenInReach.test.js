import { describe, it, expect, beforeEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Placement from '../systems/board/Placement.js';
import * as Orders from '../systems/board/Orders.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as RegenSystem from '../systems/hero/RegenSystem.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { rehydrateHero } from '../systems/hero/logic/HeroRehydration.js';
import { regenPerInterval, regenContributions, REGEN_FROM } from '../systems/hero/regen.js';
import { registerTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import { healthTipView } from '../ui/components/drawer/healthTip.js';
import { withoutShippedPerks } from './fixtures/noPerks.js';

withoutShippedPerks();

/**
 * Regen in reach: a Healer's Tent's +10 % reaches a hero while they are in its reach, out of a
 * fight: at the Token they work, or the camp they wait by. Read at the hero's place, beside what
 * they carry and the guild's, in one set of buckets.
 */

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

const regen = (id, value) => ({ id, keyword: 'provides', to: { mode: 'all' }, payload: { type: 'HP_REGEN', bucket: 'percentage', value } });

registerTokenTypes({
    ri_healers_tent: {
        id: 'ri_healers_tent', name: 'Healer\'s Tent', tokenType: 'buff', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_occult',
        statements: [regen('stm_ri_tent', 0.1)]
    },
    ri_regen_enemy: {
        id: 'ri_regen_enemy', name: 'Mending Troll', tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 20, sprite: 's_occult',
        enemy: { level: 2, style: 'melee' },
        statements: [regen('stm_ri_troll', 0.5)],
        config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [], outputs: [] }
    },
    ri_war_camp: {
        id: 'ri_war_camp', name: 'War Camp', tokenType: 'camp', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature',
        requiresHero: false, config: null, camp: { skill: 'melee' }
    }
});

/** Spots 160 u apart: within the standard reach (240 u) of each other; FAR is not. */
const NODE = { x: 1040, y: 360 };
const NEAR = [{ x: 880, y: 360 }, { x: 1040, y: 200 }];
const FAR = { x: 400, y: 200 };

function makeHero(id = 'h1') {
    const hero = generateHero({ name: id });
    hero.id = id;
    hero.status = 'idle';
    Object.values(hero.skills).forEach(s => { s.level = 50; s.xp = 0; });
    hero.equipment = Array(9).fill(null);
    GameState.state.heroes.push(hero);
    rehydrateHero(hero);
    hero.hp = { current: 1, max: 100 };
    return hero;
}

function place(point, typeId) {
    const instance = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
    Placement.placeTokenAt(instance, point);
    TileModifiers.rebuildAround([point]);
    return instance;
}

let hero;
beforeEach(() => {
    GameState.initNew();
    GameState.state.heroes = [];
    InventoryManager.init();
    GameState.state.inventory.maxSlots = 50;
    resetMatTuning();
    BoardCombat.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    RegenSystem.reset();
    hero = makeHero();
});

describe('a Healer\'s Tent heals the heroes in its reach faster', () => {
    it('a hero working a node in its reach: +10 %', () => {
        place(NODE, 'fixture_producer');
        place(NEAR[0], 'ri_healers_tent');
        Orders.orderAt(hero.id, NODE);
        expect(BoardState.workTokenOf(hero.id)).not.toBeNull();
        expect(regenPerInterval(hero)).toBeCloseTo(1.1, 10);
    });

    it('two Tents add up: +20 %, in one bucket with what the hero carries', () => {
        place(NODE, 'fixture_producer');
        place(NEAR[0], 'ri_healers_tent');
        place(NEAR[1], 'ri_healers_tent');
        Orders.orderAt(hero.id, NODE);
        expect(regenPerInterval(hero)).toBeCloseTo(1.2, 10);
    });

    it('heals 11 HP in a hundred seconds where it healed 10', () => {
        place(NODE, 'fixture_producer');
        place(NEAR[0], 'ri_healers_tent');
        Orders.orderAt(hero.id, NODE);
        for (let i = 0; i < 100; i++) RegenSystem.tick(1000);
        expect(hero.hp.current).toBe(12);
    });

    it('a hero waiting by an empty War Camp in its reach: +10 %', () => {
        const camp = place(NODE, 'ri_war_camp');
        place(NEAR[0], 'ri_healers_tent');
        Orders.orderAt(hero.id, NODE);
        BoardRunner.tick(100);
        expect(BoardState.workTokenOf(hero.id)).toBeNull();
        expect(BoardState.placeTokenOf(hero.id)).toBe(camp.id);
        expect(regenPerInterval(hero)).toBeCloseTo(1.1, 10);
    });

    it('out of its reach, in the Dock or with no order: nothing', () => {
        place(NODE, 'fixture_producer');
        place(FAR, 'ri_healers_tent');
        expect(regenPerInterval(hero)).toBe(1);
        Orders.orderAt(hero.id, NODE);
        expect(regenPerInterval(hero)).toBe(1);
    });

    it('an enemy\'s Regen reaching the place is not a building\'s: ignored', () => {
        place(NODE, 'fixture_producer');
        place(NEAR[0], 'ri_regen_enemy');
        Orders.orderAt(hero.id, NODE);
        expect(TileModifiers.tokenAggregatorIfAny(BoardState.workTokenOf(hero.id)).hasType('HP_REGEN')).toBe(true);
        expect(regenPerInterval(hero)).toBe(1);
    });

    it('each contribution names its building, for the health hover', () => {
        const node = place(NODE, 'fixture_producer');
        const tent = place(NEAR[0], 'ri_healers_tent');
        Orders.orderAt(hero.id, NODE);
        const reach = regenContributions(hero).filter(c => c.from === REGEN_FROM.REACH);
        expect(reach).toHaveLength(1);
        expect(reach[0]).toMatchObject({ bucket: 'percentage', value: 0.1, fromTokenId: tent.id, typeId: 'ri_healers_tent' });
        expect(node.id).toBe(BoardState.placeTokenOf(hero.id));
        expect(healthTipView(hero).lines).toEqual([
            'Out of a fight: heals 1.1 every 10 s',
            'Regen +10%',
            'Healer\'s Tent: +10%'
        ]);
    });
});
