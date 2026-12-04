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
import * as LiveEffects from '../systems/effects/LiveEffects.js';
import { LootSystem } from '../systems/combat/LootSystem.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { ModifierAggregator } from '../systems/effects/ModifierAggregator.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { registerTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { KEYWORD, makeStatement } from '../systems/effects/statements.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { ELIXIR_FIGHTS } from '../config/loopConstants.js';
import * as fightWatch from '../ui/components/combat/fightWatch.js';
import { t } from '../i18n/index.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * Status wards (brief 1130 S3.4): an elixir applying, for the fight, an effect that provides Status
 * Immunity for one status. No new code: the status's landing already asks for immunity and says
 * `STATUS_BLOCKED`. An Antivenom keeps an enemy's Venom off; its Bite still lands.
 */

registerEffects({
    wd_antivenom: {
        id: 'wd_antivenom', name: 'Antivenom',
        statements: [{ ...makeStatement(KEYWORD.PROVIDES), to: null, payload: { type: EFFECT_TYPES.STATUS_IMMUNITY, bucket: 'flat', value: 1, category: VENOM } }]
    },
    wd_fx_antivenom_elixir: {
        id: 'wd_fx_antivenom_elixir', name: 'Antivenom Elixir',
        statements: [{
            ...makeStatement(KEYWORD.APPLIES),
            when: { event: 'COMBAT_ENGAGED', scope: 'self' },
            payload: { effectId: 'wd_antivenom', scale: 1, durationMs: 0, forFight: true, chance: 100 }
        }]
    }
});
registerItems({
    wd_sword: { id: 'wd_sword', name: 'wd_sword', type: 'weapon', equipSlot: 'hand', stackable: true, styles: ['melee'], damage: 1 },
    wd_antivenom: { id: 'wd_antivenom', name: 'Antivenom', equipSlot: 'consumable', stackable: true, effects: [{ effectId: 'wd_fx_antivenom_elixir' }] }
});
registerTokenTypes({
    wd_spider: {
        id: 'wd_spider', name: 'Spider', tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 1, sprite: 's_occult',
        enemy: { level: 1, style: 'magic', hp: 100000, hit: 1, accuracy: 60, moves: [{ name: 'Bite', damageType: 'stab', effectId: VENOM }] },
        config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [], outputs: [] }
    }
});

function fight({ antivenom }) {
    const hero = generateHero({ name: 'Brea' });
    hero.id = 'wd_hero';
    hero.status = 'idle';
    for (const s of Object.keys(hero.skills)) hero.skills[s] = { level: 1, xp: 0 };
    hero.hp = { current: 5000, max: 5000 };
    hero.equipment = Array(9).fill(null);
    hero.equipment[0] = 'wd_sword';
    if (antivenom) {
        hero.equipment[1] = 'wd_antivenom';
        InventoryManager.addItem('wd_antivenom', 1);
    }
    hero.aggregator = new ModifierAggregator(hero.id);
    GameState.state.heroes.push(hero);
    const enemy = BoardState.createTokenInstance('wd_spider', tokenStartingUses('wd_spider'));
    Placement.placeTokenAt(enemy, { x: 400, y: 300 });
    TileModifiers.rebuildAround([enemy]);
    Orders.orderAt(hero.id, { x: 400, y: 300 });

    const seen = { bites: 0, landed: 0, blocked: 0 };
    const onHero = (p) => p?.targetType === 'hero' && p.statusId === VENOM;
    const offs = [
        EventBus.subscribe(ENGINE_EVENTS.COMBAT_ENEMY_ATTACK, (p) => { if (p.hit) seen.bites += 1; }),
        EventBus.subscribe(ENGINE_EVENTS.STATUS_APPLIED, (p) => { if (onHero(p)) seen.landed += 1; }),
        EventBus.subscribe(ENGINE_EVENTS.STATUS_BLOCKED, (p) => { if (onHero(p)) seen.blocked += 1; })
    ];
    for (let ms = 0; ms < 30000; ms += 100) {
        LiveEffects.tick(100, TriggerSystem.fireLiveStatement);
        BoardRunner.tick(100);
    }
    offs.forEach(off => off());
    return { hero, seen };
}

beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    GameState.state.inventory.maxSlots = 64;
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
    fightWatch.resetFightWatch();
});

describe('⭐ an Antivenom blocks Venom', () => {
    it('without it, the Spider\'s Bite lands Venom', () => {
        const { seen } = fight({ antivenom: false });
        expect(seen.bites).toBeGreaterThan(2);
        expect(seen.landed).toBe(seen.bites);
        expect(seen.blocked).toBe(0);
    });

    it('with it, every Bite still lands, and its Venom cannot; the log says so; the dose counts the fight', () => {
        fightWatch.startFightWatch();
        const { hero, seen } = fight({ antivenom: true });
        expect(seen.bites).toBeGreaterThan(2);
        expect(seen.landed).toBe(0);
        expect(seen.blocked).toBe(seen.bites);
        expect(hero.effects.some(e => e.effectId === VENOM)).toBe(false);
        expect(hero.elixirFights).toEqual({ wd_antivenom: ELIXIR_FIGHTS - 1 });
        const { current } = fightWatch.fightsOf(hero.id);
        const lines = current.log.filter(l => l.key === 'statusBlocked').map(l => t(`fight.log.${l.key}`, l.vars));
        expect(lines.length).toBe(seen.bites);
        expect(lines[0]).toBe('Venom can\'t land on Brea');
    });
});
