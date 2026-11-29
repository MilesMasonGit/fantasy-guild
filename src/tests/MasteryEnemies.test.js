import { describe, it, expect, beforeEach, beforeAll, afterAll, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Placement from '../systems/board/Placement.js';
import * as Orders from '../systems/board/Orders.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as Flags from '../systems/board/Flags.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as RareTables from '../systems/board/RareTables.js';
import * as Mastery from '../systems/progression/Mastery.js';
import * as CombatFormulas from '../systems/combat/CombatFormulas.js';
import { LootSystem } from '../systems/combat/LootSystem.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { EventBus } from '../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { registerTokenTypes, tokenStartingUses, getTokenType } from '../config/registries/tokenRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { registerMasteryLadder, resetMasteryLadder, masteryCurve } from '../config/registries/masteryLadderRegistry.js';
import { xpForMasteryLevel } from '../config/registries/mastery.js';
import { fightPanelView } from '../ui/components/combat/fightView.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * Mastery of an enemy kind, through real fights: Speed is the hero's swing time against that kind
 * (never the enemy's own swing, never another kind), Skill XP widens a kill's XP in the hero's
 * combat style, Lucky widens that kind's rare table, and the 99 find opens on it at 99.
 */

const MEAT = 'fixture_me_meat';
const TROPHY = 'fixture_me_trophy';
const item = (id) => ({
    id, name: id, type: 'material', sprite: 'i_wheat', description: '', tags: [],
    stackable: true, restoreAmount: 0, restoreType: '', regen: 0, equipSlot: '', value: 1
});
registerItems({ [MEAT]: item(MEAT), [TROPHY]: item(TROPHY) });

const XP_FX = 'fixture_me_xp';
const LUCKY_FX = 'fixture_me_lucky';
const SPEED_FX = 'fixture_me_speed';
const provides = (id, type, value) => ({
    id, name: id, statements: [{ id: `stm_${id}`, keyword: KEYWORD.PROVIDES, to: null, reach: 'self', payload: { type, bucket: 'percentage', value } }]
});
registerEffects({
    [XP_FX]: provides(XP_FX, EFFECT_TYPES.XP_BONUS, 1),
    [LUCKY_FX]: provides(LUCKY_FX, EFFECT_TYPES.LUCKY, 1),
    [SPEED_FX]: provides(SPEED_FX, EFFECT_TYPES.WORK_TIME, -0.5)
});

const WOLF = 'fixture_me_wolf';
const BEAR = 'fixture_me_bear';
const TOUGH_WOLF = 'fixture_me_tough_wolf';
const TOUGH_BEAR = 'fixture_me_tough_bear';
const enemy = (id, extra = {}) => ({
    id, name: id, tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 1, sprite: 's_occult',
    enemy: { level: 1, style: 'melee', hp: 5, xp: 3, ...extra },
    config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [], outputs: [{ itemId: MEAT, chance: 100, minQty: 1, maxQty: 1 }] },
    rareTable: { chance: 1, entries: [{ itemId: MEAT, weight: 1 }, { itemId: TROPHY, weight: 1, masteryLevel: 99 }] }
});
const PLAIN_WOLF = 'fixture_me_plain_wolf';
const TROPHY_WOLF = 'fixture_me_trophy_wolf';
registerTokenTypes({
    [PLAIN_WOLF]: { ...enemy(PLAIN_WOLF), rareTable: undefined },
    // Its whole table is the trophy, sure at 99 and nothing before.
    [TROPHY_WOLF]: { ...enemy(TROPHY_WOLF), rareTable: { chance: 100, entries: [{ itemId: TROPHY, weight: 1, masteryLevel: 99 }] } },
    [WOLF]: enemy(WOLF),
    [BEAR]: enemy(BEAR),
    // Never killed in the time measured, and never hurting the hero.
    [TOUGH_WOLF]: enemy(TOUGH_WOLF, { hp: 1_000_000, hit: 0 }),
    [TOUGH_BEAR]: enemy(TOUGH_BEAR, { hp: 1_000_000, hit: 0 })
});

/** The ladder on a curve of one XP a level: Skill XP at 5, Lucky at 10, Speed at 25. */
const LADDER = {
    curve: { firstLevelXp: 1, stepPct: 0 },
    ladder: [
        { level: 5, effectId: XP_FX, scale: 1 },
        { level: 10, effectId: LUCKY_FX, scale: 1 },
        { level: 25, effectId: SPEED_FX, scale: 1 }
    ]
};

const FOE_AT = { x: 1040, y: 360 };

function makeHero(id) {
    const hero = generateHero({ name: id });
    hero.id = id;
    hero.status = 'idle';
    hero.hp = { current: 100, max: 100 };
    Object.values(hero.skills).forEach(s => { s.level = 50; s.xp = 0; });
    return hero;
}

function put(typeId, at = FOE_AT) {
    const instance = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
    const res = Placement.placeTokenAt(instance, at);
    expect(res?.success, res?.reason).not.toBe(false);
    TileModifiers.rebuildAround([instance]);
    return instance;
}

const run = (ms) => { for (let t = 0; t < ms; t += 100) BoardRunner.tick(100); };

function setLevel(kind, level) {
    GameState.state.progress.mastery[kind] = xpForMasteryLevel(level, masteryCurve());
    Mastery.apply();
}

function fresh() {
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    GameState.state.heroes = [makeHero('hero_1')];
    GameState.state.inventory.maxSlots = 50;
    Mastery.apply();
}

/** The hero's swings and the enemy's at a tough `typeId` over `ms` of fighting. */
function swingsAt(typeId, ms = 30_000) {
    const foe = put(typeId);
    let hero = 0;
    let foeSwings = 0;
    const offs = [
        EventBus.subscribe(ENGINE_EVENTS.COMBAT_HERO_ATTACK, (p) => { if (p.instanceId === foe.id) hero++; }),
        EventBus.subscribe(ENGINE_EVENTS.COMBAT_ENEMY_ATTACK, (p) => { if (p.instanceId === foe.id) foeSwings++; })
    ];
    expect(Orders.orderAt('hero_1', FOE_AT).success).toBe(true);
    run(ms);
    offs.forEach(off => off());
    return { hero, enemy: foeSwings, foe };
}

const meleeXp = () => GameState.state.heroes[0].skills.melee.xp;

/** The bench's mulberry32, so two runs draw the same stream. */
function seeded(seed) {
    let state = seed | 0;
    return () => {
        state = (state + 0x6D2B79F5) | 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

beforeAll(() => {
    Flags.init();
    LootSystem.init();
    BoardCombat.init();
    registerMasteryLadder(LADDER);
});
afterAll(() => {
    Flags.teardown();
    resetMasteryLadder();
});
beforeEach(() => fresh());
afterEach(() => vi.restoreAllMocks());

describe('Speed against an enemy kind is the hero\'s swing time against that kind', () => {
    it('the hero swings about twice as often at a kind at 25; the enemy\'s own swing does not change', () => {
        const plain = swingsAt(TOUGH_WOLF);
        fresh();
        setLevel(TOUGH_WOLF, 25);
        const mastered = swingsAt(TOUGH_WOLF);
        expect(plain.hero).toBeGreaterThan(5);
        expect(mastered.hero).toBeGreaterThanOrEqual(plain.hero * 2 - 1);
        expect(mastered.enemy).toBe(plain.enemy);
    });

    it('only that kind: another enemy is fought at the plain pace', () => {
        const plain = swingsAt(TOUGH_BEAR);
        fresh();
        setLevel(TOUGH_WOLF, 25);
        expect(swingsAt(TOUGH_BEAR).hero).toBe(plain.hero);
    });

    it('the swing time the fight reads and the fight window shows, against that kind and no other', () => {
        setLevel(TOUGH_WOLF, 25);
        const hero = GameState.state.heroes[0];
        const base = CombatFormulas.heroAttackSpeedMs(hero);
        expect(CombatFormulas.heroAttackSpeedMs(hero, TOUGH_WOLF)).toBe(base / 2);
        expect(CombatFormulas.heroAttackSpeedMs(hero, TOUGH_BEAR)).toBe(base);
        const { foe } = swingsAt(TOUGH_WOLF, 3000);
        expect(BoardCombat.getFight(foe.id)?.enemyId).toBe(TOUGH_WOLF);
        const view = fightPanelView('hero_1', { current: { instanceId: foe.id, typeId: TOUGH_WOLF, heroName: 'hero_1', enemyName: TOUGH_WOLF, hp: { hero: hero.hp, enemy: { current: 1, max: 1 } } } });
        expect(view.hero.attackEveryMs).toBe(base / 2);
    });

    it('Speed never lands on the enemy\'s Token as a rule of its own', () => {
        setLevel(TOUGH_WOLF, 25);
        const foe = put(TOUGH_WOLF);
        expect(TileModifiers.getTokenAggregator(foe.id).hasType(EFFECT_TYPES.WORK_TIME)).toBe(false);
        expect(TileModifiers.getTokenAggregator(foe.id).hasType(EFFECT_TYPES.SWING_TIME)).toBe(false);
    });
});

describe('Skill XP on a kill, in the hero\'s combat style', () => {
    it('a kill of a kind at 5 pays twice the melee XP; another kind pays the plain award', () => {
        put(WOLF);
        expect(Orders.orderAt('hero_1', FOE_AT).success).toBe(true);
        run(60_000);
        const plain = meleeXp();
        expect(plain).toBeGreaterThan(0);

        fresh();
        setLevel(WOLF, 5);
        put(WOLF);
        expect(Orders.orderAt('hero_1', FOE_AT).success).toBe(true);
        run(60_000);
        expect(meleeXp()).toBeCloseTo(plain * 2, 5);

        fresh();
        setLevel(WOLF, 5);
        put(BEAR);
        expect(Orders.orderAt('hero_1', FOE_AT).success).toBe(true);
        run(60_000);
        expect(meleeXp()).toBe(plain);
    });
});

describe('Lucky and the 99 find on an enemy kind\'s rare table', () => {
    it('Lucky at 10 doubles that kind\'s rare chance and no other\'s', () => {
        const wolf = put(WOLF);
        const bear = put(BEAR, { x: 1400, y: 360 });
        setLevel(WOLF, 10);
        expect(RareTables.rareChanceAt(wolf.id, getTokenType(WOLF), 'melee')).toBeCloseTo(2);
        expect(RareTables.rareChanceAt(bear.id, getTokenType(BEAR), 'melee')).toBeCloseTo(1);
    });

    it('the trophy is no find below 99 and one at 99, on that kind only', () => {
        const wolf = put(WOLF);
        const bear = put(BEAR, { x: 1400, y: 360 });
        setLevel(WOLF, 98);
        expect(RareTables.tableAt(wolf.id, getTokenType(WOLF)).entries.map(e => e.itemId)).toEqual([MEAT]);
        setLevel(WOLF, 99);
        expect(RareTables.tableAt(wolf.id, getTokenType(WOLF)).entries.map(e => e.itemId)).toEqual([MEAT, TROPHY]);
        expect(RareTables.tableAt(bear.id, getTokenType(BEAR)).entries.map(e => e.itemId)).toEqual([MEAT]);
    });

    it('a kill of a kind below 99 rolls nothing for it, not one draw; at 99 the kill drops it', () => {
        /** One kill of `typeId` under the bench's seeded stream: its drops and how many draws it made. */
        const kill = (typeId) => {
            put(typeId);
            const loot = [];
            const off = EventBus.subscribe(ENGINE_EVENTS.LOOT_GENERATED, (p) => loot.push(p));
            const spy = vi.spyOn(Math, 'random').mockImplementation(seeded(11));
            expect(Orders.orderAt('hero_1', FOE_AT).success).toBe(true);
            run(60_000);
            const draws = spy.mock.calls.length;
            spy.mockRestore();
            off();
            expect(loot).toHaveLength(1);
            return { drops: loot[0].drops.map(d => d.itemId), draws };
        };
        // Both kinds at 98, so the ladder's other steps quicken both fights alike.
        setLevel(PLAIN_WOLF, 98);
        const none = kill(PLAIN_WOLF);
        fresh();
        setLevel(TROPHY_WOLF, 98);
        const closed = kill(TROPHY_WOLF);
        expect(closed).toEqual(none);
        fresh();
        setLevel(TROPHY_WOLF, 99);
        expect(kill(TROPHY_WOLF).drops).toContain(TROPHY);
    });
});
