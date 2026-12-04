import { describe, it, expect, vi, beforeEach } from 'vitest';

// food fires whenever HP is low, in combat or out — but eating DURING a fight
// pauses the attack cycle while the fight carries on, so the enemy gets a
// free swing. That price is the whole reason HP management stays tense.

const { state } = vi.hoisted(() => ({ state: { meal: null, drink: null } }));

vi.mock('../systems/hero/ConsumptionSystem.js', () => ({
    tryEat: vi.fn(() => [state.meal, state.drink].filter(Boolean)),
    // A poison counts each attack (brief 750 S3); none here.
    countPoisonAttack: vi.fn(() => [])
}));

vi.mock('../systems/hero/HeroManager.js', () => ({
    getHero: vi.fn(() => ({ id: 'h1', hp: { current: 10, max: 100 }, statuses: [] })),
    modifyHeroHp: vi.fn(),
    setHeroStatus: vi.fn()
}));

vi.mock('../systems/combat/CombatFormulas.js', () => ({
    rollSwing: vi.fn(() => ({ hit: true, crit: false })),
    heroMissChance: vi.fn(() => 10),
    heroCritChance: vi.fn(() => 5),
    heroHitDamage: vi.fn(() => 25),
    heroBlow: vi.fn(() => ({ exact: 25, parts: [{ type: 'slash', pre: 25, amount: 25, resist: 0 }] })),
    rollFraction: vi.fn((exact) => exact),
    blowVerdict: vi.fn(() => null),
    getHeroWeapon: vi.fn(() => null),
    getHeroCombatStyle: vi.fn(() => 'melee'),
    enemyMissChance: vi.fn(() => 10),
    enemyCritChance: vi.fn(() => 5),
    enemyBlow: vi.fn(() => ({ exact: 5, parts: [{ type: 'physical', pre: 5, amount: 5, resist: 0 }] })),
    enemyAttackSpeedMs: vi.fn(() => 2000),
    // No combat tricks on these heroes.
    heroTwinStrikeChance: vi.fn(() => 0),
    heroLastStandChance: vi.fn(() => 0),
    heroDodgeCritChance: vi.fn(() => 0),
    heroKillHeal: vi.fn(() => 0),
    // ...and no specials.
    heroVampiric: vi.fn(() => 0),
    heroPickpocketChance: vi.fn(() => 0),
    berserkTakenFactor: vi.fn(() => 1),
    DAMAGE_SOURCE: { HIT: 'hit', THORNS: 'thorns', RULE: 'rule' },
    SURE_CRIT_CHANCE: 100
}));

vi.mock('../config/registries/itemRegistry.js', () => ({ getItem: vi.fn(() => null) }));
vi.mock('../config/registries/equipmentConstants.js', () => ({
    getEquippedEntries: vi.fn(() => []),
    isGearCategory: vi.fn(() => false)
}));
vi.mock('../systems/combat/CombatResolutionProcessor.js', () => ({ handleHeroWounded: vi.fn() }));

import { handleHeroAttack } from '../systems/combat/CombatAttackProcessor.js';

const ATTACK_SPEED = 2000;

function makeCard() {
    return {
        id: 'card_fight',
        combat: {
            enemyHp: { current: 100, max: 100 },
            enemyStatuses: [],
            heroTickProcesses: { h1: ATTACK_SPEED }
        }
    };
}

const hero = { id: 'h1', hp: { current: 10, max: 100 }, statuses: [] };
const enemy = { id: 'e1', defenceSkill: 5, combatType: 'melee' };

beforeEach(() => {
    state.meal = null;
    state.drink = null;
    vi.clearAllMocks();
});

describe('eating mid-combat (D-27)', () => {
    it('attacks normally when the hero does not need food', () => {
        const card = makeCard();
        handleHeroAttack(card, hero, enemy, ATTACK_SPEED);
        expect(card.combat.enemyHp.current).toBe(75);      // the blow landed
    });

    it('skips the attack entirely when the hero stops to eat', () => {
        state.meal = { itemId: 'bread', amount: 20 };
        const card = makeCard();
        handleHeroAttack(card, hero, enemy, ATTACK_SPEED);

        // The enemy is untouched — this attack simply never happened, which is
        // what "the enemy gets a free hit" means in practice.
        expect(card.combat.enemyHp.current).toBe(100);
    });

    it('still spends the attack window, so the meal costs real time', () => {
        state.meal = { itemId: 'bread', amount: 20 };
        const card = makeCard();
        handleHeroAttack(card, hero, enemy, ATTACK_SPEED);

        // Progress toward the next swing is consumed exactly as a real attack
        // would consume it — the hero doesn't get the time back.
        expect(card.combat.heroTickProcesses.h1).toBe(0);
    });

    it('costs the same window as an ordinary attack', () => {
        const eating = makeCard();
        state.meal = { itemId: 'bread', amount: 20 };
        handleHeroAttack(eating, hero, enemy, ATTACK_SPEED);

        const fighting = makeCard();
        state.meal = null;
        handleHeroAttack(fighting, hero, enemy, ATTACK_SPEED);

        expect(eating.combat.heroTickProcesses.h1).toBe(fighting.combat.heroTickProcesses.h1);
    });

    // uncapped eating means the spiral — eat, get hit, eat — is reachable.
    // It is working as designed (a hero who can't out-heal the damage
    // should lose), but it must be OBSERVABLE rather than silent.
    it('announces the meal so the spiral is visible rather than mysterious', async () => {
        const { EventBus } = await import('../systems/core/EventBus.js');
        const seen = [];
        const unsub = EventBus.subscribe('combat_hero_ate', e => seen.push(e));

        state.meal = { itemId: 'bread', amount: 20 };
        handleHeroAttack(makeCard(), hero, enemy, ATTACK_SPEED);

        expect(seen).toHaveLength(1);
        expect(seen[0]).toMatchObject({ heroId: 'h1', itemId: 'bread', healed: 20 });
        unsub();
    });

    // Design change (brief 220 C3): drinks no longer heal in a fight, so the attack asks for
    // food only (the old test here ate and drank in one stop).
    it('asks for food only: an equipped drink does not heal in a fight', async () => {
        const { tryEat } = await import('../systems/hero/ConsumptionSystem.js');
        handleHeroAttack(makeCard(), hero, enemy, ATTACK_SPEED);
        // With the fight's enemy Token, where a Preservation rule is read: none on this bare card.
        expect(tryEat).toHaveBeenCalledWith('h1', { instanceId: null });
    });
});
