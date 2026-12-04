import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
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
import * as CoinDrops from '../systems/board/CoinDrops.js';
import * as LiveEffects from '../systems/effects/LiveEffects.js';
import { LootSystem } from '../systems/combat/LootSystem.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { ModifierAggregator } from '../systems/effects/ModifierAggregator.js';
import { getGlobalAggregator } from '../systems/effects/GuildModifiers.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { registerTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { COIN_ITEM_ID } from '../config/registries/coinCosts.js';
import { KEYWORD, makeStatement } from '../systems/effects/statements.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { SCROLL_FIGHTS } from '../config/loopConstants.js';
import * as CF from '../systems/combat/CombatFormulas.js';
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
 * Bounty Hunter (brief 1130 S3.3): whole coins each time the hero defeats an enemy, read off the
 * hero for their style as the kill is won (a combat scroll's effect is still on then), added after
 * Coin Find to the kill's one coin pile, so an enemy that drops no coins lands a pile only for a
 * Bounty Hunter. The fight log's Drops line says how much of the pile is the bounty.
 */

const provides = (type, value, category) => ({
    ...makeStatement(KEYWORD.PROVIDES), to: null,
    payload: { type, bucket: 'flat', value, ...(category ? { category } : {}) }
});
const forTheFight = (effectId) => ({
    ...makeStatement(KEYWORD.APPLIES),
    when: { event: 'COMBAT_ENGAGED', scope: 'self' },
    payload: { effectId, scale: 1, durationMs: 0, forFight: true, chance: 100 }
});

registerEffects({
    bh_bounty: { id: 'bh_bounty', name: 'Bounty', statements: [provides(EFFECT_TYPES.BOUNTY, 5)] },
    bh_fx_scroll: { id: 'bh_fx_scroll', name: 'Scroll of Bounties', statements: [forTheFight('bh_bounty')] }
});
registerItems({
    bh_sword: { id: 'bh_sword', name: 'bh_sword', type: 'weapon', equipSlot: 'hand', stackable: true, styles: ['melee'], damage: 5 },
    bh_bow: { id: 'bh_bow', name: 'bh_bow', type: 'weapon', equipSlot: 'hand', stackable: true, styles: ['ranged'], damage: 5 },
    bh_scroll: { id: 'bh_scroll', name: 'Scroll of Bounties', type: 'scroll', equipSlot: 'scroll', stackable: true, effects: [{ effectId: 'bh_fx_scroll' }] },
    bh_ear: { id: 'bh_ear', name: 'Ear', stackable: true }
});
const enemyType = (id, enemy = {}) => ({
    id, name: id, tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 1, sprite: 's_occult',
    enemy: { level: 1, style: 'magic', hp: 4, hit: 1, accuracy: -50, ...enemy },
    config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [], outputs: [{ itemId: 'bh_ear', chance: 100, minQty: 1, maxQty: 1 }] }
});
registerTokenTypes({
    bh_goblin: enemyType('bh_goblin', { coinDrop: 3 }),
    bh_rat: enemyType('bh_rat'),
    bh_counting_house: {
        id: 'bh_counting_house', name: 'Counting House', tokenType: 'buff', rarity: 'rare', theme: 'fixture', uses: null, sprite: 's_occult',
        statements: [{ id: 'stm_bh_coin_find', keyword: 'provides', to: { mode: 'all' }, payload: { type: EFFECT_TYPES.COIN_FIND, bucket: 'percentage', value: 1 } }]
    }
});

const AT = { x: 400, y: 300 };

function makeHero() {
    const hero = generateHero({ name: 'Brea' });
    hero.id = 'bh_hero';
    hero.status = 'idle';
    for (const s of Object.keys(hero.skills)) hero.skills[s] = { level: 1, xp: 0 };
    hero.hp = { current: 500, max: 500 };
    hero.equipment = Array(9).fill(null);
    hero.equipment[0] = 'bh_sword';
    hero.aggregator = new ModifierAggregator(hero.id);
    GameState.state.heroes.push(hero);
    return hero;
}
const give = (hero, type, value, category = null, source = 'bh_test') =>
    hero.aggregator.addModifier({ type, value, bucket: 'flat', source, ...(category ? { target: { category } } : {}) });

function engage(hero, typeId) {
    const enemy = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
    Placement.placeTokenAt(enemy, AT);
    TileModifiers.rebuildAround([enemy]);
    Orders.orderAt(hero.id, AT);
    return enemy;
}

/** Until the enemy falls: the kill's loot as the event lists it. */
function killLoot(enemy) {
    const loot = [];
    const off = EventBus.subscribe(ENGINE_EVENTS.LOOT_GENERATED, (p) => loot.push(p));
    for (let i = 0; i < 400 && BoardState.getTokenById(enemy.id); i++) {
        LiveEffects.tick(100, TriggerSystem.fireLiveStatement);
        BoardRunner.tick(100);
    }
    off();
    expect(BoardState.getTokenById(enemy.id)).toBeFalsy();
    expect(loot).toHaveLength(1);
    return loot[0].drops;
}
const coinsOf = (drops) => drops.filter(d => d.itemId === COIN_ITEM_ID);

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
    LiveEffects.resetClock();
});
afterEach(() => {
    LoadoutMoments.teardown();
    TriggerSystem.teardown();
    Flags.teardown();
    vi.restoreAllMocks();
});

describe('⭐ Bounty Hunter', () => {
    it('adds its coins to the kill\'s one pile', () => {
        const hero = makeHero();
        give(hero, EFFECT_TYPES.BOUNTY, 5);
        const drops = killLoot(engage(hero, 'bh_goblin'));
        expect(coinsOf(drops)).toEqual([expect.objectContaining({ itemId: COIN_ITEM_ID, quantity: 8, coins: true, bounty: 5 })]);
        const piles = (GameState.state.board.sprites || []).filter(s => s.refId === COIN_ITEM_ID);
        expect(piles.reduce((n, s) => n + s.quantity, 0) + (GameState.state.progress.coins || 0)).toBe(8);
    });

    it('without it the pile is the enemy\'s own and says no bounty', () => {
        const hero = makeHero();
        const drops = killLoot(engage(hero, 'bh_goblin'));
        expect(coinsOf(drops)).toEqual([expect.objectContaining({ itemId: COIN_ITEM_ID, quantity: 3, coins: true })]);
        expect('bounty' in coinsOf(drops)[0]).toBe(false);
    });

    it('an enemy that drops no coins lands a pile only for a Bounty Hunter', () => {
        const plain = makeHero();
        expect(coinsOf(killLoot(engage(plain, 'bh_rat')))).toEqual([]);
        GameState.initNew();
        InventoryManager.init();
        BoardCombat.clearAll();
        TileModifiers.clearAll();
        const hunter = makeHero();
        give(hunter, EFFECT_TYPES.BOUNTY, 5);
        expect(coinsOf(killLoot(engage(hunter, 'bh_rat')))).toEqual([expect.objectContaining({ quantity: 5, bounty: 5 })]);
    });

    it('after Coin Find: Coin Find raises the enemy\'s drop, never the bounty', () => {
        const hero = makeHero();
        give(hero, EFFECT_TYPES.BOUNTY, 5);
        const enemy = engage(hero, 'bh_goblin');
        const house = BoardState.createTokenInstance('bh_counting_house', tokenStartingUses('bh_counting_house'));
        Placement.placeTokenAt(house, { x: AT.x + 70, y: AT.y });
        TileModifiers.rebuildAround([enemy, house]);
        expect(CoinDrops.killCoins(enemy.id, { enemy: { coinDrop: 3 } }, 'melee')).toBe(6);
        // 3 doubled by Coin Find, then the bounty's 5.
        expect(coinsOf(killLoot(enemy))).toEqual([expect.objectContaining({ quantity: 11, bounty: 5 })]);
    });

    it('several sources add, a fraction dropped; narrowed to a style, only its fighters; never from a star', () => {
        const hero = makeHero();
        give(hero, EFFECT_TYPES.BOUNTY, 2.5, null, 'a');
        give(hero, EFFECT_TYPES.BOUNTY, 3, 'melee', 'b');
        expect(CF.heroBounty(hero)).toBe(5);
        hero.equipment[0] = 'bh_bow';
        expect(CF.heroBounty(hero)).toBe(2);
        getGlobalAggregator().addModifier({ type: EFFECT_TYPES.BOUNTY, value: 10, bucket: 'flat', source: 'bh_star' });
        try {
            expect(CF.heroBounty(hero)).toBe(2);
        } finally {
            getGlobalAggregator().removeModifiersBySource('bh_star');
        }
    });

    it('a combat scroll of it pays on the kill it was read for, its effect still on as the kill is won', () => {
        const hero = makeHero();
        hero.equipment[1] = 'bh_scroll';
        InventoryManager.addItem('bh_scroll', 1);
        const drops = killLoot(engage(hero, 'bh_goblin'));
        expect(coinsOf(drops)).toEqual([expect.objectContaining({ quantity: 8, bounty: 5 })]);
        expect(hero.elixirFights).toEqual({ bh_scroll: SCROLL_FIGHTS - 1 });
        // The fight is over: its effect is off the hero.
        expect(CF.heroBounty(hero)).toBe(0);
    });

    it('the Drops line says the bounty', () => {
        const stop = fightWatch.startFightWatch();
        try {
            const hero = makeHero();
            give(hero, EFFECT_TYPES.BOUNTY, 5);
            killLoot(engage(hero, 'bh_goblin'));
            const { last } = fightWatch.fightsOf(hero.id);
            const drops = last.log.filter(l => l.key === 'drops').map(l => t(`fight.log.${l.key}`, l.vars));
            expect(drops).toHaveLength(1);
            expect(drops[0]).toMatch(/^Drops Ear, 8 .+ \(5 bounty\)$/);
        } finally {
            stop();
            fightWatch.resetFightWatch();
        }
    });
});
