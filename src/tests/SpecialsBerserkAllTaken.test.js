import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { registerStatusFixtures, VENOM } from './fixtures/statusEffects.js';
import { GameState } from '../state/GameState.js';
import { EventBus } from '../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Placement from '../systems/board/Placement.js';
import * as Orders from '../systems/board/Orders.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as LoadoutMoments from '../systems/board/LoadoutMoments.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as TriggerSystem from '../systems/board/TriggerSystem.js';
import * as Flags from '../systems/board/Flags.js';
import * as DealDamage from '../systems/board/DealDamage.js';
import * as LiveEffects from '../systems/effects/LiveEffects.js';
import { LootSystem } from '../systems/combat/LootSystem.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { ModifierAggregator } from '../systems/effects/ModifierAggregator.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { registerTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { ROLE } from '../config/registries/roleRegistry.js';
import { KEYWORD, makeStatement } from '../systems/effects/statements.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { BERSERK_CHOICE, BERSERK_DOUBLES } from '../config/specialsChoices.js';
import * as CF from '../systems/combat/CombatFormulas.js';
import { berserkTakenLines } from '../ui/components/combat/fightView.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));
// The owner's other answer to Berserk's open question: every damage the hero takes doubles.
vi.mock('../config/specialsChoices.js', async (importOriginal) => {
    const real = await importOriginal();
    return { ...real, BERSERK_CHOICE: Object.freeze({ ...real.BERSERK_CHOICE, doubles: real.BERSERK_DOUBLES.ALL_TAKEN }) };
});

/**
 * Berserk under the owner's other answer (B: every damage taken doubles, hits, statuses, Thorns and
 * rules; dealt stays hits only), read from `specialsChoices.js` alone: changing that one constant
 * changes the game, with no reader holding its own copy of the answer.
 */

const provides = (type, value) => ({ ...makeStatement(KEYWORD.PROVIDES), to: null, payload: { type, bucket: 'flat', value } });

registerEffects({
    ba_thorns: { id: 'ba_thorns', name: 'Thorns', status: { stacks: 3, ticks: 0 }, statements: [provides(EFFECT_TYPES.THORNS, 1)] },
    ba_thorny_hide: {
        id: 'ba_thorny_hide', name: 'Thorny Hide',
        statements: [{
            ...makeStatement(KEYWORD.APPLIES), chargeDelta: 0,
            when: { event: 'SELF_COMBAT_ENGAGED', scope: 'self' },
            target: { role: ROLE.OPPONENT },
            payload: { effectId: 'ba_thorns', scale: 2, chance: 100 }
        }]
    }
});
registerItems({ ba_sword: { id: 'ba_sword', name: 'ba_sword', type: 'weapon', equipSlot: 'hand', stackable: true, styles: ['melee'], damage: 3 } });
registerTokenTypes({
    ba_venomous: {
        id: 'ba_venomous', name: 'ba_venomous', tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 1, sprite: 's_occult',
        enemy: { level: 1, style: 'magic', hp: 100000, hit: 2, accuracy: 60, moves: [{ name: 'Bite', damageType: 'crush', effectId: VENOM }] },
        config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [], outputs: [] },
        effects: [{ effectId: 'ba_thorny_hide', scale: 1 }]
    }
});

function makeHero() {
    const hero = generateHero({ name: 'Brea' });
    hero.id = 'ba_hero';
    hero.status = 'idle';
    for (const s of Object.keys(hero.skills)) hero.skills[s] = { level: 1, xp: 0 };
    hero.hp = { current: 5000, max: 5000 };
    hero.equipment = Array(9).fill(null);
    hero.equipment[0] = 'ba_sword';
    hero.aggregator = new ModifierAggregator(hero.id);
    hero.aggregator.addModifier({ type: EFFECT_TYPES.BERSERK, value: 1, bucket: 'flat', source: 'ba_worn' });
    GameState.state.heroes.push(hero);
    return hero;
}

beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    LootSystem.init();
    BoardCombat.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    TriggerSystem.init();
    LoadoutMoments.init();
    Flags.init();
    registerStatusFixtures();
    LiveEffects.resetClock();
});
afterEach(() => {
    LoadoutMoments.teardown();
    TriggerSystem.teardown();
    Flags.teardown();
    LiveEffects.setFightCheck(null);
});

describe('Berserk when every damage taken doubles', () => {
    it('the answer is read from the one place', () => {
        expect(BERSERK_CHOICE.doubles).toBe(BERSERK_DOUBLES.ALL_TAKEN);
    });

    it('a rule\'s damage doubles; the fight window says the hero takes twice the damage', () => {
        const hero = makeHero();
        const sting = { ...makeStatement(KEYWORD.DEALS), target: { role: ROLE.ACTOR }, payload: { amount: 3 } };
        expect(DealDamage.deal(sting, { actor: hero.id })).toBe(6);
        expect(berserkTakenLines(hero)).toEqual(['Berserk: Brea takes twice the damage']);
    });

    it('in a fight: hits, Venom\'s ticks and the enemy\'s Thorns all double; the hero\'s own hits are hits only', () => {
        const hero = makeHero();
        const enemy = BoardState.createTokenInstance('ba_venomous', tokenStartingUses('ba_venomous'));
        Placement.placeTokenAt(enemy, { x: 400, y: 300 });
        TileModifiers.rebuildAround([enemy]);
        Orders.orderAt(hero.id, { x: 400, y: 300 });
        const seen = { heroHits: [], enemyHits: [], thorns: [], ticks: [] };
        const offs = [
            EventBus.subscribe(ENGINE_EVENTS.COMBAT_HERO_ATTACK, (p) => { if (p.hit) seen.heroHits.push(p); }),
            EventBus.subscribe(ENGINE_EVENTS.COMBAT_ENEMY_ATTACK, (p) => { if (p.hit) seen.enemyHits.push(p); }),
            EventBus.subscribe(ENGINE_EVENTS.COMBAT_THORNS, (p) => seen.thorns.push(p)),
            EventBus.subscribe(ENGINE_EVENTS.STATUS_DOT_TICK, (p) => seen.ticks.push(p))
        ];
        for (let t = 0; t < 30000; t += 100) {
            LiveEffects.tick(100, TriggerSystem.fireLiveStatement);
            BoardRunner.tick(100);
        }
        offs.forEach(off => off());
        expect(seen.heroHits.every(h => h.damage === (h.crit ? 12 : 6))).toBe(true);
        expect(seen.enemyHits.length).toBeGreaterThan(2);
        expect(seen.enemyHits.every(h => h.damage === (h.crit ? 8 : 4))).toBe(true);
        const venom = seen.ticks.filter(tk => tk.targetType === 'hero' && tk.statusId === VENOM && tk.hpChange < 0);
        expect(venom.length).toBeGreaterThan(0);
        expect(venom.every(tk => -tk.hpChange === 2 * tk.stacks)).toBe(true);
        const pricks = seen.thorns.filter(p => p.on === 'hero');
        expect(pricks.length).toBeGreaterThan(0);
        expect(pricks.every(p => p.damage === 4)).toBe(true);
        // The hero's own Thorns would prick the enemy unchanged: dealt is hits only.
        expect(CF.berserkDealtFactor(hero)).toBe(2);
    });
});
