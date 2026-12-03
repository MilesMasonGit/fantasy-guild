import { describe, it, expect, beforeEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Placement from '../systems/board/Placement.js';
import * as Orders from '../systems/board/Orders.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import { boostedBy, boosts, placementCandidates, LINK } from '../systems/board/supportLinks.js';
import { handleVictory } from '../systems/combat/CombatResolutionProcessor.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { rehydrateHero } from '../systems/hero/logic/HeroRehydration.js';
import { registerTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import { withoutShippedPerks } from './fixtures/noPerks.js';

withoutShippedPerks();

/**
 * The style XP buildings (Archery Range, Sparring Ring...): a defeat whose enemy stood in reach
 * gets the style's XP boost, read at the enemy's Token, and never a work cycle. And an enemy's card
 * and the drag highlight list a combat building in reach, its fight rules and its style XP alike.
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
    cl_sparring_ring: building('cl_sparring_ring', rule('stm_cl_ring', { type: 'XP_BONUS', bucket: 'percentage', value: 0.1, category: 'melee' })),
    cl_archery_range: building('cl_archery_range', rule('stm_cl_range', { type: 'XP_BONUS', bucket: 'percentage', value: 0.1, category: 'ranged' })),
    cl_guard_tower: building('cl_guard_tower', rule('stm_cl_tower', { type: 'DAMAGE', bucket: 'percentage', value: 0.05, side: 'hero' }))
});

/** Spots 160 u apart: within the standard reach (240 u) of each other; FAR is not. */
const ENEMY = { x: 1040, y: 360 };
const NEAR = { x: 880, y: 360 };
const NODE = { x: 1040, y: 200 };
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

/** The Melee XP one defeat worth `award` gives a barehanded hero, the enemy standing at ENEMY. */
function killXp(hero, award = 10) {
    const enemy = place(ENEMY, 'fixture_enemy');
    Orders.orderAt(hero.id, ENEMY);
    BoardRunner.tick(100);
    const fight = BoardCombat.getFight(enemy.id);
    expect(fight).not.toBeNull();
    const before = hero.skills.melee.xp;
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.99);
    handleVictory({ ...fight, combat: { state: {} }, drops: [] }, hero,
        { id: 'fixture_enemy', name: 'Fixture Enemy', xpAwarded: award }, hero.id, [hero.id]);
    random.mockRestore();
    return hero.skills.melee.xp - before;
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

describe('a style XP building counts a defeat whose enemy stood in its reach', () => {
    it('a Sparring Ring beside the enemy: a Melee defeat worth 10 gives 11', () => {
        place(NEAR, 'cl_sparring_ring');
        expect(killXp(makeHero())).toBe(11);
    });

    it('an Archery Range does not touch a Melee defeat', () => {
        place(NEAR, 'cl_archery_range');
        expect(killXp(makeHero())).toBe(10);
    });

    it('a Sparring Ring out of reach of the enemy does nothing', () => {
        place(FAR, 'cl_sparring_ring');
        expect(killXp(makeHero())).toBe(10);
    });

    it('a work cycle in its reach gets nothing from it', () => {
        const hero = makeHero();
        place(NEAR, 'cl_sparring_ring');
        place(ENEMY, 'fixture_producer');
        Orders.orderAt(hero.id, ENEMY);
        const before = hero.skills.forestry.xp;
        const random = vi.spyOn(Math, 'random').mockReturnValue(0.99);
        for (let t = 0; t < 12000; t += 100) BoardRunner.tick(100);
        random.mockRestore();
        expect(hero.skills.forestry.xp - before).toBe(4);
    });
});

describe('an enemy\'s card and the drag highlight list the combat buildings in reach', () => {
    it('an enemy is boosted by an Archery Range and a Guard Tower; a node beside them by neither', () => {
        const enemy = place(ENEMY, 'fixture_enemy');
        const node = place(NODE, 'fixture_producer');
        const range = place(NEAR, 'cl_archery_range');
        const tower = place({ x: 1200, y: 360 }, 'cl_guard_tower');
        const into = (id) => boostedBy(id).map(row => row.id).sort();
        expect(into(enemy.id)).toEqual([range.id, tower.id].sort());
        expect(into(node.id)).toEqual([]);
        expect(boosts(range.id).map(row => row.id)).toEqual([enemy.id]);
        expect(boosts(tower.id).map(row => row.id)).toEqual([enemy.id]);
    });

    it('carrying an Archery Range or a Guard Tower lights the enemies it would reach, not the nodes', () => {
        const enemy = place(ENEMY, 'fixture_enemy');
        const node = place(NODE, 'fixture_producer');
        for (const typeId of ['cl_archery_range', 'cl_guard_tower']) {
            const helped = placementCandidates(typeId)
                .filter(c => c.links.some(l => l.role === LINK.HELPS)).map(c => c.id);
            expect(helped, typeId).toContain(enemy.id);
            expect(helped, typeId).not.toContain(node.id);
        }
    });
});
