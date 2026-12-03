import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import { EventBus } from '../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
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
import * as EquipmentManager from '../systems/equipment/EquipmentManager.js';
import * as HeroManager from '../systems/hero/HeroManager.js';
import { LootSystem } from '../systems/combat/LootSystem.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { ModifierAggregator } from '../systems/effects/ModifierAggregator.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { registerTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects, EFFECTS } from '../config/registries/effectRegistry.js';
import { getPaletteEntry } from '../config/registries/modifierPalette.js';
import { ROLE } from '../config/registries/roleRegistry.js';
import { KEYWORD, makeStatement, paletteForKeyword } from '../systems/effects/statements.js';
import { EFFECT_TYPES, FIGHT_SIDE } from '../systems/effects/constants.js';
import { statusHasStrength } from '../systems/effects/effectLibrary.js';
import { renderStatement, statusLineOf } from '../systems/effects/statementText.js';
import { lentSide, fightReachFindings } from '../systems/core/fightReachRule.js';
import { thornsFindings } from '../systems/core/thornsRule.js';
import { slotsOf } from '../../cms/src/engine/ledger/statementSlots.js';
import { auditConnectivity } from '../../cms/src/engine/connectivityAuditor.js';
import { registerStatusFixtures, VENOM } from './fixtures/statusEffects.js';

/**
 * Thorns: a fight status with a strength. Every source's strength adds up (armour 2 and an elixir 3
 * make Thorns 5); each hit that lands on its bearer, while both still stand, costs the striker that
 * much health, ignoring resistances, never a crit, and it can defeat. Gear gives it every fight, an
 * elixir its fights, an enemy its own move or On Engaged rule for the fight. Status Immunity and
 * Status Stack Limit reach it as they reach any status.
 */

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

const THORNS = 'ts_thorns';

const providesThorns = (id, value) => ({
    ...makeStatement(KEYWORD.PROVIDES), id, to: null,
    payload: { type: EFFECT_TYPES.THORNS, bucket: 'flat', value }
});

/** "When this hero's fight starts: applies Thorns to the hero", at a tier: gear's and an elixir's rule. */
const fightStart = (id, scale) => ({
    ...makeStatement(KEYWORD.APPLIES), id, chargeDelta: 0,
    when: { event: 'COMBAT_ENGAGED', scope: 'self' },
    target: { role: ROLE.ACTOR },
    payload: { effectId: THORNS, scale, chance: 100 }
});

registerEffects({
    [THORNS]: { id: THORNS, name: 'Thorns', status: { stacks: 3, ticks: 0 }, statements: [providesThorns('stm_ts_thorns', 1)] },
    ts_bramble_mail: { id: 'ts_bramble_mail', name: 'Bramble Mail', statements: [fightStart('stm_ts_mail', 2)] },
    ts_brambles: { id: 'ts_brambles', name: 'Elixir of Brambles', statements: [fightStart('stm_ts_elixir', 3)] },
    // An enemy's own rule: "On Engaged: applies Thorns to the enemy" (itself), tier 3.
    ts_thorny_hide: {
        id: 'ts_thorny_hide', name: 'Thorny Hide',
        statements: [{
            ...makeStatement(KEYWORD.APPLIES), id: 'stm_ts_hide', chargeDelta: 0,
            when: { event: 'SELF_COMBAT_ENGAGED', scope: 'self' },
            target: { role: ROLE.OPPONENT },
            payload: { effectId: THORNS, scale: 3, chance: 100 }
        }]
    },
    // Thorns on an effect that is no status: nobody carries it as Thorns.
    ts_loose_thorns: { id: 'ts_loose_thorns', name: 'Loose Thorns', statements: [providesThorns('stm_ts_loose', 4)] },
    // A Thorns status that does not stack: only its first source counts.
    ts_thorns_once: { id: 'ts_thorns_once', name: 'Thorns', status: { stacks: 1, ticks: 0 }, statements: [providesThorns('stm_ts_once', 1)] }
});

const enemyType = (id, effects, enemy = {}, extra = {}) => ({
    id, name: id, tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 50, sprite: 's_occult',
    enemy: { level: 1, style: 'magic', hp: 500, hit: 2, ...enemy },
    config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [], outputs: [] },
    effects: effects.map(effectId => ({ effectId, scale: 1 })),
    ...extra
});

registerTokenTypes({
    ts_dummy: enemyType('ts_dummy', []),
    ts_thorny: enemyType('ts_thorny', ['ts_thorny_hide']),
    ts_frail: enemyType('ts_frail', [], { hp: 4 }, { uses: 1 }),
    ts_thorny_frail: enemyType('ts_thorny_frail', ['ts_thorny_hide'], { hp: 5 }, { uses: 1 }),
    // One move, so no draw picks it: a hit that gives itself Thorns as it swings.
    ts_bristler: enemyType('ts_bristler', [], { moves: [{ name: 'Thorny Slam', damageType: 'crush', effectId: THORNS, target: 'self' }] })
});

registerItems({
    ts_mail: { id: 'ts_mail', name: 'Bramble Mail', type: 'armor', equipSlot: 'chest', stackable: true, effects: [{ effectId: 'ts_bramble_mail', scale: 1 }] },
    ts_elixir: { id: 'ts_elixir', name: 'Elixir of Brambles', equipSlot: 'consumable', stackable: true, effects: [{ effectId: 'ts_brambles', scale: 1 }] }
});

const AT = { x: 400, y: 300 };

function makeHero() {
    const hero = generateHero({ name: 'Bram' });
    hero.id = 'ts_hero';
    hero.status = 'idle';
    hero.skills.melee = { level: 99, xp: 0 };
    hero.hp = { current: 400, max: 400 };
    hero.aggregator = new ModifierAggregator(hero.id);
    GameState.state.heroes.push(hero);
    return hero;
}

/** Equip `itemId`, with copies in the Bank. */
function wear(hero, itemId, copies = 1) {
    InventoryManager.addItem(itemId, copies);
    expect(EquipmentManager.equipItem(hero.id, itemId).success).toBe(true);
}

function placeEnemy(typeId, at = AT) {
    const enemy = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
    Placement.placeTokenAt(enemy, at);
    TileModifiers.rebuildAround([enemy]);
    return enemy;
}

/** The hero sent at a fresh enemy, ticked until the fight has engaged. */
function engage(hero, typeId) {
    const enemy = placeEnemy(typeId);
    Orders.orderAt(hero.id, AT);
    for (let i = 0; i < 50 && !BoardCombat.getFight(enemy.id)?.combat; i++) BoardRunner.tick(100);
    const fight = BoardCombat.getFight(enemy.id);
    expect(fight?.combat).toBeTruthy();
    expect(fight.status).toBe('active');
    return { enemy, fight };
}

/** Run the board and the Rules tick together, recording the fight; `hold` stops one side swinging. */
function play(ms, { enemy = null, hold = null } = {}) {
    const seen = { heroHits: [], enemyHits: [], heroSwings: 0, enemySwings: 0, thorns: [], blocked: [], defeated: [], resolved: [] };
    const offs = [
        EventBus.subscribe(ENGINE_EVENTS.COMBAT_HERO_ATTACK, (p) => { seen.heroSwings += 1; if (p.hit) seen.heroHits.push(p); }),
        EventBus.subscribe(ENGINE_EVENTS.COMBAT_ENEMY_ATTACK, (p) => { seen.enemySwings += 1; if (p.hit) seen.enemyHits.push(p); }),
        EventBus.subscribe(ENGINE_EVENTS.COMBAT_THORNS, (p) => seen.thorns.push(p)),
        EventBus.subscribe(ENGINE_EVENTS.STATUS_BLOCKED, (p) => seen.blocked.push(p)),
        EventBus.subscribe(BOARD_EVENTS.HERO_DEFEATED, (p) => seen.defeated.push(p)),
        EventBus.subscribe(BOARD_EVENTS.COMBAT_RESOLVED, (p) => seen.resolved.push(p))
    ];
    for (let t = 0; t < ms; t += 100) {
        if (enemy && !BoardState.getTokenById(enemy.id)) break;
        const fight = enemy ? BoardCombat.getFight(enemy.id) : null;
        if (fight?.combat && hold === 'hero') fight.combat.heroTickProcesses[fight.assignedHeroId] = -1e9;
        if (fight?.combat && hold === 'enemy') fight.combat.enemyTickProgress = -1e9;
        LiveEffects.tick(100, TriggerSystem.fireLiveStatement);
        BoardRunner.tick(100);
    }
    offs.forEach(off => off());
    return seen;
}

const sum = (list) => list.reduce((n, p) => n + p.damage, 0);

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
    vi.restoreAllMocks();
});

describe('the Thorns row', () => {
    it('is a flat Combat number only a status carries, offered to Provides, given by no building and no star', () => {
        const entry = getPaletteEntry(EFFECT_TYPES.THORNS);
        expect(entry).toMatchObject({ label: 'Thorns', buckets: ['flat'], scales: 'value', when: 'never', group: 'Combat', statusStrength: true, neverOnGuild: true });
        // Not a fight-reach row: no building lends it, on either side.
        expect(entry.heroOnly).toBeFalsy();
        expect(entry.fightSides).toBeUndefined();
        expect(lentSide({ type: EFFECT_TYPES.THORNS, bucket: 'flat', value: 2, side: FIGHT_SIDE.HERO })).toBeNull();
        expect(lentSide({ type: EFFECT_TYPES.THORNS, bucket: 'flat', value: 2, side: FIGHT_SIDE.ENEMY })).toBeNull();
        expect(paletteForKeyword(KEYWORD.PROVIDES).map(e => e.type)).toContain(EFFECT_TYPES.THORNS);
    });

    it('a status whose rule provides it has a strength; any other status, and an effect that is no status, has none', () => {
        expect(statusHasStrength(EFFECTS[THORNS])).toBe(true);
        expect(statusHasStrength(EFFECTS[VENOM])).toBe(false);
        expect(statusHasStrength(EFFECTS.ts_loose_thorns)).toBe(false);
    });
});

describe('strength: what each landing brings adds up', () => {
    /** A hero the board counts as fighting, for landings by hand. */
    function fighter() {
        const hero = makeHero();
        LiveEffects.setFightCheck(() => true);
        return { hero, bearer: LiveEffects.heroBearer(hero) };
    }

    it('armour 2 and an elixir 3 make Thorns 5', () => {
        const { hero, bearer } = fighter();
        expect(LiveEffects.applyTo(bearer, { effectId: THORNS, scale: 2 })).toBe(true);
        expect(LiveEffects.thornsOf(hero)).toBe(2);
        expect(LiveEffects.applyTo(bearer, { effectId: THORNS, scale: 3 })).toBe(true);
        expect(LiveEffects.thornsOf(hero)).toBe(5);
        expect(LiveEffects.statusesOf(hero)).toEqual([{ effectId: THORNS, stacks: 2, ticksLeft: null, thorns: 5 }]);
    });

    it('stacks still count the landings, and one past the cap adds nothing', () => {
        const { hero, bearer } = fighter();
        for (let i = 0; i < 5; i++) LiveEffects.applyTo(bearer, { effectId: THORNS, scale: 1 });
        expect(LiveEffects.statusesOf(hero)[0]).toMatchObject({ stacks: 3, thorns: 3 });
    });

    it('a status with a strength counts its rules by its strength, at any tier past 5', () => {
        const { hero, bearer } = fighter();
        LiveEffects.applyTo(bearer, { effectId: THORNS, scale: 5 });
        LiveEffects.applyTo(bearer, { effectId: THORNS, scale: 5 });
        LiveEffects.applyTo(bearer, { effectId: THORNS, scale: 2 });
        expect(LiveEffects.thornsOf(hero)).toBe(12);
    });

    it('a stronger dose (Strong Drink) makes it stronger, a fraction dropped', () => {
        const { hero, bearer } = fighter();
        LiveEffects.applyTo(bearer, { effectId: THORNS, scale: 3, boost: 1.5 });
        expect(LiveEffects.thornsOf(hero)).toBe(4);
    });

    it('Thorns on an effect that is no status is carried by nobody as Thorns', () => {
        const { hero, bearer } = fighter();
        LiveEffects.applyTo(bearer, { effectId: 'ts_loose_thorns', forFight: true });
        expect(LiveEffects.carries(hero, 'ts_loose_thorns')).toBe(true);
        expect(LiveEffects.thornsOf(hero)).toBe(0);
    });

    it('⚠️ every other status lands as before: no strength, nothing new on its record', () => {
        const { hero, bearer } = fighter();
        LiveEffects.applyTo(bearer, { effectId: VENOM, scale: 1 });
        LiveEffects.applyTo(bearer, { effectId: VENOM, scale: 2 });
        expect(hero.effects).toHaveLength(1);
        expect(hero.effects[0]).not.toHaveProperty('strength');
        expect(hero.effects[0]).toMatchObject({ stacks: 2, scale: 2 });
        expect(LiveEffects.statusesOf(hero)).toEqual([{ effectId: VENOM, stacks: 2, ticksLeft: null }]);
        expect(LiveEffects.thornsOf(hero)).toBe(0);
    });

    it('nobody out of a fight carries it', () => {
        const hero = makeHero();
        LiveEffects.setFightCheck(() => false);
        expect(LiveEffects.applyTo(LiveEffects.heroBearer(hero), { effectId: THORNS, scale: 2 })).toBe(false);
        expect(LiveEffects.thornsOf(hero)).toBe(0);
    });
});

describe('a hit that lands costs the striker the bearer\'s Thorns', () => {
    beforeEach(() => {
        // Every swing hits and none crits, so the counts below are exact.
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
    });

    it('an enemy with Thorns 3 pricks the hero 3 on every hit of theirs that lands', () => {
        const hero = makeHero();
        const { enemy, fight } = engage(hero, 'ts_thorny');
        expect(LiveEffects.thornsOf(fight)).toBe(3);
        const start = HeroManager.getHero(hero.id).hp.current;
        const seen = play(30000, { enemy });

        expect(seen.heroHits.length).toBeGreaterThan(3);
        expect(seen.thorns.filter(p => p.on === 'hero')).toHaveLength(seen.heroHits.length);
        expect(seen.thorns.every(p => p.damage === 3)).toBe(true);
        expect(start - HeroManager.getHero(hero.id).hp.current).toBe(sum(seen.enemyHits) + 3 * seen.heroHits.length);
    });

    it('a hero with armour 2 and an elixir 3 pricks the enemy 5 on every hit of theirs that lands', () => {
        const hero = makeHero();
        wear(hero, 'ts_mail');
        wear(hero, 'ts_elixir', 2);
        const { enemy, fight } = engage(hero, 'ts_dummy');
        expect(LiveEffects.thornsOf(hero)).toBe(5);
        const seen = play(30000, { enemy });

        expect(seen.enemyHits.length).toBeGreaterThan(3);
        expect(seen.thorns.filter(p => p.on === 'enemy')).toHaveLength(seen.enemyHits.length);
        expect(fight.combat.enemyHp.max - fight.combat.enemyHp.current).toBe(sum(seen.heroHits) + 5 * seen.enemyHits.length);
    });

    it('says who was hurt, by how much, and that it was Thorns', () => {
        const hero = makeHero();
        wear(hero, 'ts_mail');
        const { enemy, fight } = engage(hero, 'ts_thorny');
        const seen = play(10000, { enemy });
        const onHero = seen.thorns.find(p => p.on === 'hero');
        const onEnemy = seen.thorns.find(p => p.on === 'enemy');
        expect(onHero).toEqual({
            cardId: fight.id, instanceId: enemy.id, heroId: hero.id, enemyId: 'ts_thorny',
            on: 'hero', by: 'enemy', damage: 3, heroHpRemaining: expect.any(Number)
        });
        expect(onEnemy).toEqual({
            cardId: fight.id, instanceId: enemy.id, heroId: hero.id, enemyId: 'ts_thorny',
            on: 'enemy', by: 'hero', damage: 2, enemyHpRemaining: expect.any(Number)
        });
    });

    it('ignores resistances: a hero that resists every type still takes it all', () => {
        const hero = makeHero();
        hero.aggregator.addModifier({ type: EFFECT_TYPES.TYPE_RESIST, value: 90, bucket: 'flat', source: 'test' });
        const { enemy } = engage(hero, 'ts_thorny');
        const seen = play(20000, { enemy });
        expect(seen.heroHits.length).toBeGreaterThan(2);
        expect(seen.thorns.map(p => p.damage)).toEqual(seen.heroHits.map(() => 3));
    });

    it('ignores resistances: an enemy that resists every type still takes it all', () => {
        const hero = makeHero();
        wear(hero, 'ts_mail');
        const { enemy, fight } = engage(hero, 'ts_dummy');
        fight.aggregator.addModifier({ type: EFFECT_TYPES.TYPE_RESIST, value: 90, bucket: 'flat', source: 'test' });
        const seen = play(20000, { enemy, hold: 'hero' });
        expect(seen.enemyHits.length).toBeGreaterThan(2);
        expect(fight.combat.enemyHp.max - fight.combat.enemyHp.current).toBe(2 * seen.enemyHits.length);
    });

    it('is never a crit: a hero who crits every hit is pricked the same', () => {
        const hero = makeHero();
        hero.aggregator.addModifier({ type: EFFECT_TYPES.CRIT_CHANCE, value: 70, bucket: 'flat', source: 'test' });
        const { enemy } = engage(hero, 'ts_thorny');
        const seen = play(20000, { enemy });
        expect(seen.heroHits.length).toBeGreaterThan(2);
        expect(seen.heroHits.every(p => p.crit)).toBe(true);
        expect(seen.thorns.map(p => p.damage)).toEqual(seen.heroHits.map(() => 3));
    });
});

describe('a miss deals nothing', () => {
    it('no swing lands, nobody is pricked', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.01);
        const hero = makeHero();
        wear(hero, 'ts_mail');
        const { enemy, fight } = engage(hero, 'ts_thorny');
        const seen = play(20000, { enemy });
        expect(seen.heroSwings).toBeGreaterThan(2);
        expect(seen.enemySwings).toBeGreaterThan(2);
        expect(seen.heroHits).toEqual([]);
        expect(seen.enemyHits).toEqual([]);
        expect(seen.thorns).toEqual([]);
        expect(HeroManager.getHero(hero.id).hp.current).toBe(400);
        expect(fight.combat.enemyHp.current).toBe(fight.combat.enemyHp.max);
    });
});

describe('it can defeat', () => {
    beforeEach(() => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
    });

    it('finishes an enemy that hits a hero with Thorns 5: a kill like any other', () => {
        const hero = makeHero();
        wear(hero, 'ts_mail');
        wear(hero, 'ts_elixir', 2);
        const { enemy } = engage(hero, 'ts_frail');
        const seen = play(20000, { enemy, hold: 'hero' });
        expect(seen.heroHits).toEqual([]);
        expect(seen.enemyHits).toHaveLength(1);
        expect(seen.thorns).toEqual([expect.objectContaining({ on: 'enemy', damage: 5, enemyHpRemaining: 0 })]);
        expect(seen.resolved).toEqual([expect.objectContaining({ instanceId: enemy.id, outcome: 'victory' })]);
        expect(BoardState.getTokenById(enemy.id)).toBeFalsy();
    });

    it('Defeats a hero who hits an enemy with Thorns 3 at 2 health', () => {
        const hero = makeHero();
        const { enemy } = engage(hero, 'ts_thorny');
        HeroManager.getHero(hero.id).hp.current = 2;
        const seen = play(20000, { enemy, hold: 'enemy' });
        expect(seen.heroHits).toHaveLength(1);
        expect(seen.thorns).toEqual([expect.objectContaining({ on: 'hero', damage: 3, heroHpRemaining: 0 })]);
        expect(seen.defeated).toEqual([expect.objectContaining({ heroId: hero.id })]);
        expect(HeroManager.getHero(hero.id).status).toBe('wounded');
        expect(BoardCombat.getFight(enemy.id)).toBeNull();
    });

    it('both at once cannot happen: an enemy\'s blow that Defeats the hero pricks nobody', () => {
        const hero = makeHero();
        // A melee novice: no Last Stand perk to hold the blow.
        hero.skills.melee = { level: 1, xp: 0 };
        wear(hero, 'ts_mail');
        wear(hero, 'ts_elixir', 2);
        const { enemy } = engage(hero, 'ts_frail');
        HeroManager.getHero(hero.id).hp.current = 1;
        const seen = play(20000, { enemy, hold: 'hero' });
        expect(seen.enemyHits).toEqual([expect.objectContaining({ heroHpRemaining: 0 })]);
        expect(seen.thorns).toEqual([]);
        expect(seen.defeated).toHaveLength(1);
        expect(seen.resolved.map(p => p.outcome)).toEqual(['defeat']);
        // The enemy stands, untouched by the Thorns it never met.
        expect(BoardCombat.enemyHealthOf(BoardState.getTokenById(enemy.id))).toEqual({ current: 4, max: 4 });
    });

    it('a blow Last Stand holds at 1 leaves both standing, so it pricks', () => {
        // Melee 99 brings the Last Stand perk: the defeating blow leaves the hero at 1.
        const hero = makeHero();
        wear(hero, 'ts_mail');
        wear(hero, 'ts_elixir', 2);
        const { enemy } = engage(hero, 'ts_frail');
        HeroManager.getHero(hero.id).hp.current = 1;
        const seen = play(20000, { enemy, hold: 'hero' });
        expect(seen.enemyHits).toEqual([expect.objectContaining({ lastStand: true, heroHpRemaining: 1 })]);
        expect(seen.thorns).toEqual([expect.objectContaining({ on: 'enemy', damage: 5, enemyHpRemaining: 0 })]);
        expect(seen.resolved.map(p => p.outcome)).toEqual(['victory']);
    });

    it('both at once cannot happen: the hero\'s blow that defeats an enemy is not pricked', () => {
        const hero = makeHero();
        const { enemy } = engage(hero, 'ts_thorny_frail');
        HeroManager.getHero(hero.id).hp.current = 1;
        const seen = play(20000, { enemy, hold: 'enemy' });
        expect(seen.heroHits).toEqual([expect.objectContaining({ enemyHpRemaining: 0 })]);
        expect(seen.thorns).toEqual([]);
        expect(seen.resolved.map(p => p.outcome)).toEqual(['victory']);
        expect(HeroManager.getHero(hero.id).hp.current).toBe(1);
        expect(HeroManager.getHero(hero.id).status).not.toBe('wounded');
    });
});

describe('each source\'s lifetime', () => {
    beforeEach(() => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
    });

    /** End the fight the hero is in; the order stays, so the next tick starts a fresh one at the same enemy. */
    function nextFight(hero, enemy) {
        BoardCombat.endFightOfHero(hero.id);
        for (let i = 0; i < 50 && !BoardCombat.getFight(enemy.id)?.combat; i++) BoardRunner.tick(100);
        return BoardCombat.getFight(enemy.id);
    }

    it('gear gives it in every fight, and it ends with each', () => {
        const hero = makeHero();
        wear(hero, 'ts_mail');
        const { enemy } = engage(hero, 'ts_dummy');
        expect(LiveEffects.thornsOf(hero)).toBe(2);
        BoardCombat.endFightOfHero(hero.id);
        expect(LiveEffects.thornsOf(hero)).toBe(0);
        expect(nextFight(hero, enemy)?.status).toBe('active');
        expect(LiveEffects.thornsOf(hero)).toBe(2);
    });

    it('an elixir gives it in its fights, and it ends with each', () => {
        const hero = makeHero();
        wear(hero, 'ts_elixir', 2);
        const { enemy } = engage(hero, 'ts_dummy');
        expect(LiveEffects.thornsOf(hero)).toBe(3);
        BoardCombat.endFightOfHero(hero.id);
        expect(LiveEffects.thornsOf(hero)).toBe(0);
        nextFight(hero, enemy);
        expect(LiveEffects.thornsOf(hero)).toBe(3);
        // A dose lasts its fights; none left and none in the Bank, none drunk, no Thorns.
        hero.elixirFights = { ts_elixir: 0 };
        InventoryManager.removeItem('ts_elixir', InventoryManager.getItemCount('ts_elixir'));
        nextFight(hero, enemy);
        expect(LiveEffects.thornsOf(hero)).toBe(0);
    });

    it('an enemy\'s move gives it for the fight: each use adds its 1, up to the cap, and the fight takes it away', () => {
        const hero = makeHero();
        const { enemy, fight } = engage(hero, 'ts_bristler');
        expect(LiveEffects.thornsOf(fight)).toBe(0);
        const seen = play(30000, { enemy, hold: 'hero' });
        expect(seen.enemySwings).toBeGreaterThan(3);
        expect(LiveEffects.thornsOf(fight)).toBe(3);
        const fresh = nextFight(hero, enemy);
        expect(fresh).not.toBe(fight);
        expect(LiveEffects.thornsOf(fresh)).toBe(0);
    });

    it('an enemy\'s own On Engaged rule gives it at its tier for every fight', () => {
        const hero = makeHero();
        const { enemy, fight } = engage(hero, 'ts_thorny');
        expect(LiveEffects.thornsOf(fight)).toBe(3);
        expect(LiveEffects.thornsOf(nextFight(hero, enemy))).toBe(3);
    });
});

describe('Status Immunity and Status Stack Limit reach it as any status', () => {
    it('Status Immunity to Thorns: no source lands, said as blocked', () => {
        const hero = makeHero();
        hero.aggregator.addModifier({ type: EFFECT_TYPES.STATUS_IMMUNITY, value: 1, bucket: 'flat', source: 'test', target: { category: THORNS } });
        const blocked = [];
        const off = EventBus.subscribe(ENGINE_EVENTS.STATUS_BLOCKED, (p) => blocked.push(p));
        wear(hero, 'ts_mail');
        wear(hero, 'ts_elixir', 2);
        engage(hero, 'ts_dummy');
        off();
        expect(LiveEffects.thornsOf(hero)).toBe(0);
        expect(blocked).toEqual([
            { targetType: 'hero', targetId: hero.id, statusId: THORNS },
            { targetType: 'hero', targetId: hero.id, statusId: THORNS }
        ]);
    });

    it('an enemy immune to Thorns gets none', () => {
        const hero = makeHero();
        const { enemy, fight } = engage(hero, 'ts_dummy');
        fight.aggregator.addModifier({ type: EFFECT_TYPES.STATUS_IMMUNITY, value: 1, bucket: 'flat', source: 'test', target: { category: THORNS } });
        const blocked = [];
        const off = EventBus.subscribe(ENGINE_EVENTS.STATUS_BLOCKED, (p) => blocked.push(p));
        expect(LiveEffects.applyTo(BoardCombat.enemyBearerOfToken(enemy.id), { effectId: THORNS, scale: 3 })).toBe(false);
        off();
        expect(LiveEffects.thornsOf(fight)).toBe(0);
        expect(blocked).toEqual([{ targetType: 'enemy', targetId: enemy.id, statusId: THORNS }]);
    });

    it('a Stack Limit of 2 fewer on Thorns (3 to 1): only the first source counts', () => {
        const hero = makeHero();
        hero.aggregator.addModifier({ type: EFFECT_TYPES.STATUS_MAX_STACKS, value: -2, bucket: 'flat', source: 'test', target: { category: THORNS } });
        wear(hero, 'ts_mail');
        wear(hero, 'ts_elixir', 2);
        engage(hero, 'ts_dummy');
        // The armour's rule runs first (worn gear, then the elixir's dose).
        expect(LiveEffects.statusesOf(hero)).toEqual([{ effectId: THORNS, stacks: 1, ticksLeft: null, thorns: 2 }]);
    });

    it('a Stack Limit of 3 fewer: it cannot land', () => {
        const hero = makeHero();
        hero.aggregator.addModifier({ type: EFFECT_TYPES.STATUS_MAX_STACKS, value: -3, bucket: 'flat', source: 'test', target: { category: THORNS } });
        wear(hero, 'ts_mail');
        engage(hero, 'ts_dummy');
        expect(LiveEffects.thornsOf(hero)).toBe(0);
        expect(LiveEffects.statusesOf(hero)).toEqual([]);
    });
});

describe('⚠️ a fight without Thorns is unchanged', () => {
    /** Random draws and landed hits over one fight, every draw 0.5. */
    function drawsIn(typeId) {
        const draws = vi.spyOn(Math, 'random').mockReturnValue(0.5);
        const hero = makeHero();
        const { enemy } = engage(hero, typeId);
        const before = draws.mock.calls.length;
        const seen = play(30000, { enemy });
        const count = draws.mock.calls.length - before;
        draws.mockRestore();
        return { count, hits: seen.heroHits.length + seen.enemyHits.length, thorns: seen.thorns.length };
    }

    it('Thorns draws no random number: the same fight with and without it draws the same', () => {
        const plain = drawsIn('ts_dummy');
        GameState.initNew();
        BoardCombat.clearAll();
        TileModifiers.clearAll();
        const thorny = drawsIn('ts_thorny');
        expect(plain.thorns).toBe(0);
        expect(thorny.thorns).toBeGreaterThan(3);
        expect(thorny.hits).toBe(plain.hits);
        expect(thorny.count).toBe(plain.count);
    });

    it('a fight without it says nothing of Thorns and puts nothing new on anyone', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        const hero = makeHero();
        const { enemy, fight } = engage(hero, 'ts_dummy');
        const seen = play(20000, { enemy });
        expect(seen.heroHits.length).toBeGreaterThan(2);
        expect(seen.thorns).toEqual([]);
        expect(LiveEffects.thornsOf(hero)).toBe(0);
        expect(LiveEffects.thornsOf(fight)).toBe(0);
    });
});

describe('the words', () => {
    it('Provides Thorns reads "Attackers take 2 damage each hit." on a status, an item or an enemy alike', () => {
        const rule = providesThorns('stm_ts_line', 2);
        expect(renderStatement(rule)).toBe('Attackers take 2 damage each hit.');
        expect(renderStatement(rule, { carried: true })).toBe('Attackers take 2 damage each hit.');
        expect(renderStatement(providesThorns('stm_ts_line_1', 1))).toBe('Attackers take 1 damage each hit.');
        expect(renderStatement(providesThorns('stm_ts_line_0', 0))).toBe('No change to Thorns.');
    });

    it('a status with a strength says each landing adds its tier', () => {
        expect(statusLineOf(EFFECTS[THORNS])).toBe('A status: each landing adds its tier, up to 3 landings, and its rules count once per tier; lasts until the fight ends.');
        expect(statusLineOf(EFFECTS.ts_thorns_once)).toBe('A status: only its first landing counts, at its tier; lasts until the fight ends.');
        // Every other status reads as it did.
        expect(statusLineOf(EFFECTS[VENOM])).toBe('A status: stacks up to 3, its rules once per stack; lasts until the fight ends.');
    });

    it('the CMS says it on the rule that applies it', () => {
        const rule = fightStart('stm_ts_cms', 2);
        const effect = slotsOf(rule, { effects: EFFECTS }).find(s => s.id === 'effectId');
        expect(effect.note).toBe('A status with a strength: each landing adds its tier, so sources add up. It lasts its fight (or its ticks), whatever this rule says.');
        const plain = slotsOf({ ...rule, payload: { ...rule.payload, effectId: VENOM } }, { effects: EFFECTS }).find(s => s.id === 'effectId');
        expect(plain.note).toBe('A status: it lasts its fight (or its ticks), whatever this rule says.');
    });
});

describe('the checks', () => {
    const library = () => ({
        [THORNS]: EFFECTS[THORNS], ts_loose_thorns: EFFECTS.ts_loose_thorns, ts_thorns_once: EFFECTS.ts_thorns_once, [VENOM]: EFFECTS[VENOM]
    });

    it('name Thorns on an effect that is no status, and a Thorns status that does not stack', () => {
        const findings = thornsFindings({ effects: library() });
        expect(findings).toEqual([
            expect.objectContaining({ entityType: 'Effect', entityId: 'ts_loose_thorns', message: expect.stringMatching(/is not a status/) }),
            expect.objectContaining({ entityType: 'Effect', entityId: 'ts_thorns_once', severity: 'warning', message: expect.stringMatching(/only its first/) })
        ]);
    });

    it('the CMS\'s Data Integrity tab says the same', () => {
        const issues = auditConnectivity({ effects: library() }).filter(i => i.entityType === 'Effect');
        expect(issues.map(i => [i.entityId, i.severity])).toEqual([['ts_loose_thorns', 'Critical'], ['ts_thorns_once', 'Warning']]);
    });

    it('a building\'s Thorns rule with a side is named by the fight-reach check (its effect, no status, by the Thorns check)', () => {
        const building = { id: 'ts_tower', name: 'Thorn Tower', tokenType: 'building', statements: [{ ...providesThorns('stm_ts_tower', 2), payload: { type: EFFECT_TYPES.THORNS, bucket: 'flat', value: 2, side: FIGHT_SIDE.HERO } }] };
        const found = fightReachFindings({ tokens: { ts_tower: building } });
        expect(found).toHaveLength(1);
        expect(found[0].message).toMatch(/names a side/);
    });
});
