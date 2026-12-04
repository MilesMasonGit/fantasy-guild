import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { enemyCampType } from './fixtures/enemyCamp.js';
import { registerStatusFixtures, VENOM } from './fixtures/statusEffects.js';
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
import * as HeroManager from '../systems/hero/HeroManager.js';
import { LootSystem } from '../systems/combat/LootSystem.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { ModifierAggregator } from '../systems/effects/ModifierAggregator.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { registerTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects, EFFECTS } from '../config/registries/effectRegistry.js';
import * as DealDamage from '../systems/board/DealDamage.js';
import { enemyProfileOf } from '../config/registries/enemyProfile.js';
import { ROLE } from '../config/registries/roleRegistry.js';
import { KEYWORD, makeStatement } from '../systems/effects/statements.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { ELIXIR_FIGHTS, SCROLL_FIGHTS } from '../config/loopConstants.js';
import { BERSERK_FACTOR, CRIT_MULTIPLIER } from '../config/FormulaRegistry.js';
import { BERSERK_CHOICE, BERSERK_DOUBLES } from '../config/specialsChoices.js';
import * as CF from '../systems/combat/CombatFormulas.js';
import { heroSide, berserkTakenLines } from '../ui/components/combat/fightView.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * The two specials read in the blow (brief 1130 S3.1): **Berserk** doubles the hero's hits and the
 * hits landing on them, before the crit and the type factor (a crit is four times, a resistance
 * cuts the doubled hit); what else it doubles is the owner's open choice (`BERSERK_CHOICE`, set to
 * hits only). **Elemental Edge** turns every part of the hero's hits into one type, so that type's
 * boosts, resistances and weaknesses apply. A hero without either hits exactly as before.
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
    sb_rage: { id: 'sb_rage', name: 'Rage', statements: [provides(EFFECT_TYPES.BERSERK, 1)] },
    sb_fx_rage_elixir: { id: 'sb_fx_rage_elixir', name: 'Elixir of Rage', statements: [forTheFight('sb_rage')] },
    sb_fx_rage_scroll: { id: 'sb_fx_rage_scroll', name: 'Scroll of Rage', statements: [forTheFight('sb_rage')] },
    sb_flame_edge: { id: 'sb_flame_edge', name: 'Flame Edge', statements: [provides(EFFECT_TYPES.ELEMENTAL_EDGE, 1, 'fire')] },
    sb_fx_edge_elixir: { id: 'sb_fx_edge_elixir', name: 'Elixir of Flame', statements: [forTheFight('sb_flame_edge')] },
    sb_thorns: { id: 'sb_thorns', name: 'Thorns', status: { stacks: 3, ticks: 0 }, statements: [provides(EFFECT_TYPES.THORNS, 1)] },
    // An enemy's own rule: "On Engaged: applies Thorns 2 to itself".
    sb_thorny_hide: {
        id: 'sb_thorny_hide', name: 'Thorny Hide',
        statements: [{
            ...makeStatement(KEYWORD.APPLIES), chargeDelta: 0,
            when: { event: 'SELF_COMBAT_ENGAGED', scope: 'self' },
            target: { role: ROLE.OPPONENT },
            payload: { effectId: 'sb_thorns', scale: 2, chance: 100 }
        }]
    },
    // A rule's damage: "When this hero's fight starts: deals 3 damage to the hero."
    sb_fx_sting: {
        id: 'sb_fx_sting', name: 'Sting',
        statements: [{ ...makeStatement(KEYWORD.DEALS), when: { event: 'COMBAT_ENGAGED', scope: 'self' }, target: { role: ROLE.ACTOR }, payload: { amount: 3 } }]
    }
});

const weapon = (id, extra) => ({ id, name: id, type: 'weapon', equipSlot: 'hand', stackable: true, ...extra });
registerItems({
    sb_sword: weapon('sb_sword', { styles: ['melee'], damage: 3 }),
    sb_bow: weapon('sb_bow', { styles: ['ranged'], damage: 1, damageType: 'stab' }),
    sb_rage_elixir: { id: 'sb_rage_elixir', name: 'Elixir of Rage', equipSlot: 'consumable', stackable: true, effects: [{ effectId: 'sb_fx_rage_elixir' }] },
    sb_rage_scroll: { id: 'sb_rage_scroll', name: 'Scroll of Rage', type: 'scroll', equipSlot: 'scroll', stackable: true, effects: [{ effectId: 'sb_fx_rage_scroll' }] },
    sb_edge_elixir: { id: 'sb_edge_elixir', name: 'Elixir of Flame', equipSlot: 'consumable', stackable: true, effects: [{ effectId: 'sb_fx_edge_elixir' }] }
});

const enemyType = (id, enemy = {}, extra = {}) => ({
    id, name: id, tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 1, sprite: 's_occult',
    // Magic: even against a Melee hero, so the matchup moves nothing.
    enemy: { level: 1, style: 'magic', hp: 100000, hit: 2, accuracy: 60, ...enemy },
    config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [], outputs: [] },
    ...extra
});
registerTokenTypes({
    // A building lending Berserk to the heroes fighting in its reach.
    sb_rage_tower: {
        id: 'sb_rage_tower', name: 'Rage Tower', tokenType: 'buff', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_occult',
        statements: [{ id: 'stm_sb_rage_tower', keyword: 'provides', to: { mode: 'all' }, payload: { type: EFFECT_TYPES.BERSERK, bucket: 'flat', value: 1, side: 'hero' } }]
    },
    sb_post: enemyType('sb_post'),
    // Every hit it lands gives the hero Venom; its Thorns prick a striking hero.
    sb_venomous: enemyType('sb_venomous', { moves: [{ name: 'Bite', damageType: 'crush', effectId: VENOM }] }, { effects: [{ effectId: 'sb_thorny_hide', scale: 1 }] })
});

const AT = { x: 400, y: 300 };

/** A Melee hero at level 1 (no level step): a sword's 3 is the hit, before anything else. */
function makeHero(id = 'sb_hero') {
    const hero = generateHero({ name: 'Brea' });
    hero.id = id;
    hero.status = 'idle';
    for (const s of Object.keys(hero.skills)) hero.skills[s] = { level: 1, xp: 0 };
    hero.hp = { current: 5000, max: 5000 };
    hero.equipment = Array(9).fill(null);
    hero.aggregator = new ModifierAggregator(hero.id);
    GameState.state.heroes.push(hero);
    return hero;
}

/** A modifier straight onto the hero's aggregator, as a worn piece or a dose would register it. */
const give = (hero, type, value, category = null, source = 'sb_test') =>
    hero.aggregator.addModifier({ type, value, bucket: 'flat', source, ...(category ? { target: { category } } : {}) });

const profile = (enemy = {}) => enemyProfileOf({ id: 'sb_e', name: 'E', enemy: { level: 1, style: 'magic', hit: 2, ...enemy } });

function placeEnemy(typeId, at = AT) {
    const enemy = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
    Placement.placeTokenAt(enemy, at);
    TileModifiers.rebuildAround([enemy]);
    return enemy;
}

/** Run the board and the Rules tick together, recording the fight. */
function play(ms, { stopWhen = null } = {}) {
    const seen = { heroHits: [], enemyHits: [], thorns: [], ticks: [], engaged: [] };
    const offs = [
        EventBus.subscribe(ENGINE_EVENTS.COMBAT_HERO_ATTACK, (p) => { if (p.hit) seen.heroHits.push({ ...p, berserk: CF.heroBerserk(HeroManager.getHero(p.heroId)) }); }),
        EventBus.subscribe(ENGINE_EVENTS.COMBAT_ENEMY_ATTACK, (p) => { if (p.hit) seen.enemyHits.push(p); }),
        EventBus.subscribe(ENGINE_EVENTS.COMBAT_THORNS, (p) => seen.thorns.push(p)),
        EventBus.subscribe(ENGINE_EVENTS.STATUS_DOT_TICK, (p) => seen.ticks.push(p)),
        EventBus.subscribe(BOARD_EVENTS.COMBAT_ENGAGED, (p) => seen.engaged.push(p))
    ];
    for (let t = 0; t < ms; t += 100) {
        LiveEffects.tick(100, TriggerSystem.fireLiveStatement);
        BoardRunner.tick(100);
        if (stopWhen?.(seen)) break;
    }
    offs.forEach(off => off());
    return seen;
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
    vi.restoreAllMocks();
});

describe('⭐ Berserk doubles the blow both ways', () => {
    it('the factor is two, and the choice in force is hits only', () => {
        expect(BERSERK_FACTOR).toBe(2);
        expect(BERSERK_CHOICE.doubles).toBe(BERSERK_DOUBLES.HITS);
    });

    it('the hero\'s hit: twice, a crit four times, and a resistance cuts the doubled hit', () => {
        const plain = makeHero('sb_plain');
        plain.equipment[0] = 'sb_sword';
        const raging = makeHero('sb_raging');
        raging.equipment[0] = 'sb_sword';
        give(raging, EFFECT_TYPES.BERSERK, 1);

        expect(CF.heroBlow(plain, profile()).exact).toBe(3);
        expect(CF.heroBlow(raging, profile()).exact).toBe(6);
        expect(CF.heroBlow(raging, profile(), { crit: true }).exact).toBe(3 * BERSERK_FACTOR * CRIT_MULTIPLIER);
        // Slash resisted 50 %: the doubled 6 is cut to 3.
        expect(CF.heroBlow(raging, profile({ resistances: { slash: 50 } })).exact).toBe(3);
        expect(CF.heroBlow(raging, profile({ resistances: { slash: 50 } })).parts[0]).toMatchObject({ pre: 6, amount: 3, resist: 50 });
    });

    it('apart from the Damage % bucket: Well Fed\'s +10 % makes 2.2 times, not 2.1', () => {
        const hero = makeHero();
        hero.equipment[0] = 'sb_sword';
        hero.aggregator.addModifier({ type: EFFECT_TYPES.DAMAGE, value: 0.1, bucket: 'percentage', source: 'well_fed' });
        expect(CF.heroBlow(hero, profile()).exact).toBeCloseTo(3.3, 9);
        give(hero, EFFECT_TYPES.BERSERK, 1);
        expect(CF.heroBlow(hero, profile()).exact).toBeCloseTo(6.6, 9);
    });

    it('an enemy\'s hit on a Berserk hero: twice, a crit four times, the hero\'s resistance cutting the doubled hit', () => {
        const hero = makeHero();
        expect(CF.enemyBlow(profile({ hit: 2 }), hero).exact).toBe(2);
        give(hero, EFFECT_TYPES.BERSERK, 1);
        expect(CF.enemyBlow(profile({ hit: 2 }), hero).exact).toBe(4);
        expect(CF.enemyBlow(profile({ hit: 2 }), hero, { crit: true }).exact).toBe(8);
        give(hero, EFFECT_TYPES.TYPE_RESIST, 25, 'crush', 'sb_plate');
        expect(CF.enemyBlow(profile({ hit: 2 }), hero).exact).toBe(3);
    });

    it('a switch: any value above 0 is on, two sources are still twice; 0 or less is off', () => {
        const hero = makeHero();
        hero.equipment[0] = 'sb_sword';
        give(hero, EFFECT_TYPES.BERSERK, 1, null, 'a');
        give(hero, EFFECT_TYPES.BERSERK, 3, null, 'b');
        expect(CF.heroBlow(hero, profile()).exact).toBe(6);
        const off = makeHero('sb_off');
        off.equipment[0] = 'sb_sword';
        give(off, EFFECT_TYPES.BERSERK, -1);
        expect(CF.heroBerserk(off)).toBe(false);
        expect(CF.heroBlow(off, profile()).exact).toBe(3);
    });

    it('what the choice in force leaves alone: Thorns and a rule\'s damage (a status tick) are no hit', () => {
        const hero = makeHero();
        give(hero, EFFECT_TYPES.BERSERK, 1);
        expect(CF.berserkTakenFactor(hero)).toBe(2);
        expect(CF.berserkTakenFactor(hero, CF.DAMAGE_SOURCE.THORNS)).toBe(1);
        expect(CF.berserkTakenFactor(hero, CF.DAMAGE_SOURCE.RULE)).toBe(1);
        // The other answer, read from the same place: every damage taken doubles.
        const all = { doubles: BERSERK_DOUBLES.ALL_TAKEN };
        expect(CF.berserkTakenFactor(hero, CF.DAMAGE_SOURCE.THORNS, all)).toBe(2);
        expect(CF.berserkTakenFactor(hero, CF.DAMAGE_SOURCE.RULE, all)).toBe(2);
        // Without Berserk nothing doubles under either answer.
        const calm = makeHero('sb_calm');
        expect(CF.berserkTakenFactor(calm, CF.DAMAGE_SOURCE.RULE, all)).toBe(1);
        expect(CF.berserkDealtFactor(calm)).toBe(1);
    });

    it('without Berserk the aggregator is never asked for it', () => {
        const hero = makeHero();
        hero.equipment[0] = 'sb_sword';
        const asked = vi.spyOn(hero.aggregator, 'query');
        CF.heroBlow(hero, profile());
        CF.enemyBlow(profile(), hero);
        expect(asked.mock.calls.filter(([type]) => type === EFFECT_TYPES.BERSERK || type === EFFECT_TYPES.ELEMENTAL_EDGE)).toEqual([]);
    });
});

describe('⭐ Elemental Edge: every part of the hit in one type', () => {
    it('the sword\'s Slash turns Fire: Fire\'s weakness, resistance and boost apply', () => {
        const hero = makeHero();
        hero.equipment[0] = 'sb_sword';
        expect(CF.heroHitParts(hero)).toEqual([{ type: 'slash', base: 3 }]);
        give(hero, EFFECT_TYPES.ELEMENTAL_EDGE, 1, 'fire');
        expect(CF.heroEdgeType(hero)).toBe('fire');
        expect(CF.heroHitParts(hero)).toEqual([{ type: 'fire', base: 3 }]);
        // Weak to Fire 50 %, resistant to Slash: the Edge goes round the resistance.
        const weak = CF.heroBlow(hero, profile({ resistances: { fire: -50, slash: 100 } }));
        expect(weak.exact).toBe(4.5);
        expect(CF.blowVerdict(weak.parts)).toBe('weak');
        const resisted = CF.heroBlow(hero, profile({ resistances: { fire: 100, slash: -50 } }));
        expect(resisted.exact).toBe(0);
        expect(CF.blowVerdict(resisted.parts)).toBe('resisted');
        // Type Damage % for Fire now counts; Slash's does not.
        give(hero, EFFECT_TYPES.TYPE_DAMAGE, 20, 'fire', 'sb_fire_ring');
        give(hero, EFFECT_TYPES.TYPE_DAMAGE, 50, 'slash', 'sb_slash_ring');
        expect(CF.heroBlow(hero, profile()).exact).toBeCloseTo(3.6, 9);
    });

    it('with a crit and with Berserk: the order is unchanged', () => {
        const hero = makeHero();
        hero.equipment[0] = 'sb_sword';
        give(hero, EFFECT_TYPES.ELEMENTAL_EDGE, 1, 'ice');
        give(hero, EFFECT_TYPES.BERSERK, 1);
        const blow = CF.heroBlow(hero, profile({ resistances: { ice: 50 } }), { crit: true });
        expect(blow.parts).toEqual([{ type: 'ice', pre: 12, amount: 6, resist: 50 }]);
    });

    it('an arrow\'s part turns too', () => {
        const hero = makeHero();
        hero.equipment[0] = 'sb_bow';
        const arrow = { damage: 2, damageType: 'stab' };
        expect(CF.heroHitParts(hero, arrow).map(p => p.type)).toEqual(['stab', 'stab']);
        give(hero, EFFECT_TYPES.ELEMENTAL_EDGE, 1, 'electric');
        expect(CF.heroHitParts(hero, arrow)).toEqual([{ type: 'electric', base: 1 }, { type: 'electric', base: 2, arrow: true }]);
    });

    it('two Edges: the highest, then the first in the type list', () => {
        const hero = makeHero();
        give(hero, EFFECT_TYPES.ELEMENTAL_EDGE, 1, 'dark', 'a');
        give(hero, EFFECT_TYPES.ELEMENTAL_EDGE, 2, 'ice', 'b');
        expect(CF.heroEdgeType(hero)).toBe('ice');
        const tie = makeHero('sb_tie');
        give(tie, EFFECT_TYPES.ELEMENTAL_EDGE, 1, 'dark', 'a');
        give(tie, EFFECT_TYPES.ELEMENTAL_EDGE, 1, 'fire', 'b');
        expect(CF.heroEdgeType(tie)).toBe('fire');
    });

    it('an enemy\'s hits are never turned', () => {
        const hero = makeHero();
        give(hero, EFFECT_TYPES.ELEMENTAL_EDGE, 1, 'fire');
        expect(CF.enemyBlow(profile(), hero).parts[0].type).toBe('crush');
    });
});

describe('⭐ in a fight, from an elixir or a combat scroll, counted in fights', () => {
    function engage(hero, typeId = 'sb_post') {
        const enemy = placeEnemy(typeId);
        Orders.orderAt(hero.id, AT);
        return enemy;
    }

    it('an elixir of Berserk: the hero hits for 6 or 12, the enemy for 4 or 8; the dose counts the fight', () => {
        const hero = makeHero();
        hero.equipment[0] = 'sb_sword';
        hero.equipment[1] = 'sb_rage_elixir';
        InventoryManager.addItem('sb_rage_elixir', 1);
        engage(hero);
        const seen = play(30000);
        expect(seen.heroHits.length).toBeGreaterThan(4);
        expect(seen.enemyHits.length).toBeGreaterThan(2);
        expect(new Set(seen.heroHits.map(h => h.damage))).toEqual(new Set(seen.heroHits.some(h => h.crit) ? [6, 12] : [6]));
        expect(seen.heroHits.every(h => h.damage === (h.crit ? 12 : 6))).toBe(true);
        expect(seen.enemyHits.every(h => h.damage === (h.crit ? 8 : 4))).toBe(true);
        expect(hero.elixirFights).toEqual({ sb_rage_elixir: ELIXIR_FIGHTS - 1 });
    });

    it('the same effect on a combat scroll: the same doubled hits, counted in its own fights', () => {
        const hero = makeHero();
        hero.equipment[0] = 'sb_sword';
        hero.equipment[1] = 'sb_rage_scroll';
        InventoryManager.addItem('sb_rage_scroll', 1);
        engage(hero);
        const seen = play(30000);
        expect(seen.heroHits.length).toBeGreaterThan(4);
        expect(seen.heroHits.every(h => h.damage === (h.crit ? 12 : 6))).toBe(true);
        expect(seen.enemyHits.every(h => h.damage === (h.crit ? 8 : 4))).toBe(true);
        expect(hero.elixirFights).toEqual({ sb_rage_scroll: SCROLL_FIGHTS - 1 });
    });

    it('a building lending it to heroes fighting in its reach: doubled while the fight lasts, gone after', () => {
        const hero = makeHero();
        hero.equipment[0] = 'sb_sword';
        const tower = BoardState.createTokenInstance('sb_rage_tower', tokenStartingUses('sb_rage_tower'));
        Placement.placeTokenAt(tower, { x: 880, y: 360 });
        const enemy = BoardState.createTokenInstance('sb_post', tokenStartingUses('sb_post'));
        Placement.placeTokenAt(enemy, { x: 1040, y: 360 });
        TileModifiers.rebuildAround([tower, enemy]);
        Orders.orderAt(hero.id, { x: 1040, y: 360 });
        const seen = play(20000);
        expect(seen.heroHits.length).toBeGreaterThan(2);
        expect(seen.heroHits.every(h => h.damage === (h.crit ? 12 : 6))).toBe(true);
        expect(seen.enemyHits.every(h => h.damage === (h.crit ? 8 : 4))).toBe(true);
        BoardCombat.clearAll();
        expect(CF.heroBerserk(hero)).toBe(false);
    });

    it('without one: 3 or 6, and 2 or 4', () => {
        const hero = makeHero();
        hero.equipment[0] = 'sb_sword';
        engage(hero);
        const seen = play(30000);
        expect(seen.heroHits.length).toBeGreaterThan(4);
        expect(seen.heroHits.every(h => h.damage === (h.crit ? 6 : 3))).toBe(true);
        expect(seen.enemyHits.every(h => h.damage === (h.crit ? 4 : 2))).toBe(true);
    });

    it('a dose lasts ten fights: the eleventh, with the Bank empty, hits plain', () => {
        const hero = makeHero();
        hero.skills.melee = { level: 60, xp: 0 };
        hero.equipment[0] = 'sb_sword';
        hero.equipment[1] = 'sb_rage_elixir';
        InventoryManager.addItem('sb_rage_elixir', 1);
        const camp = enemyCampType('fixture_enemy');
        const instance = BoardState.createTokenInstance(camp, tokenStartingUses(camp));
        Placement.placeTokenAt(instance, AT);
        TileModifiers.rebuildAround([instance]);
        Orders.orderAt(hero.id, AT);
        // By the hero's hits, numbered by the engagement each came in.
        const byFight = [];
        let fights = 0;
        const offs = [
            EventBus.subscribe(BOARD_EVENTS.COMBAT_ENGAGED, () => { fights += 1; }),
            EventBus.subscribe(ENGINE_EVENTS.COMBAT_HERO_ATTACK, (p) => { if (p.hit) (byFight[fights] ||= []).push(CF.heroBerserk(hero)); })
        ];
        for (let i = 0; i < 40000 && fights < 12; i++) BoardRunner.tick(100);
        offs.forEach(off => off());
        expect(fights).toBe(12);
        for (let f = 1; f <= ELIXIR_FIGHTS; f++) expect(byFight[f]?.every(Boolean), `fight ${f}`).toBe(true);
        expect(byFight[ELIXIR_FIGHTS + 1]?.length).toBeGreaterThan(0);
        expect(byFight[ELIXIR_FIGHTS + 1].some(Boolean)).toBe(false);
    }, 30000);

    it('Thorns and a status tick hurt a Berserk hero as before: the choice in force doubles hits only', () => {
        const hero = makeHero();
        hero.equipment[0] = 'sb_sword';
        hero.equipment[1] = 'sb_rage_elixir';
        InventoryManager.addItem('sb_rage_elixir', 1);
        // Its Thorns 2 prick the hero's every landed hit; its every landed Bite gives Venom.
        engage(hero, 'sb_venomous');
        const seen = play(30000);
        expect(seen.enemyHits.length).toBeGreaterThan(2);
        expect(seen.enemyHits.every(h => h.damage === (h.crit ? 8 : 4))).toBe(true);
        const onHero = seen.ticks.filter(tk => tk.targetType === 'hero' && tk.statusId === VENOM && tk.hpChange < 0);
        expect(onHero.length).toBeGreaterThan(0);
        // Venom is 1 a stack a tick, up to 3 stacks: never doubled.
        expect(onHero.every(tk => -tk.hpChange === tk.stacks)).toBe(true);
        const pricks = seen.thorns.filter(p => p.on === 'hero');
        expect(pricks.length).toBeGreaterThan(0);
        expect(pricks.every(p => p.damage === 2)).toBe(true);
    });

    it('a rule\'s damage is no hit: a rule dealing 3 to a Berserk hero deals 3', () => {
        const hero = makeHero();
        give(hero, EFFECT_TYPES.BERSERK, 1, null, 'sb_worn');
        const before = hero.hp.current;
        expect(DealDamage.deal(EFFECTS.sb_fx_sting.statements[0], { actor: hero.id })).toBe(3);
        expect(before - hero.hp.current).toBe(3);
    });

    it('an elixir of Flame Edge: the sword hits Fire', () => {
        const hero = makeHero();
        hero.equipment[0] = 'sb_sword';
        hero.equipment[1] = 'sb_edge_elixir';
        InventoryManager.addItem('sb_edge_elixir', 1);
        engage(hero);
        const seen = play(20000);
        expect(seen.heroHits.length).toBeGreaterThan(2);
        expect(seen.heroHits.every(h => h.types.length === 1 && h.types[0] === 'fire')).toBe(true);
    });
});

describe('the fight window', () => {
    it('shows the doubled hit and says why; the resistances\' tooltip says hits on the hero double', () => {
        const hero = makeHero();
        hero.equipment[0] = 'sb_sword';
        expect(heroSide(hero).hit).toBe(3);
        expect(berserkTakenLines(hero)).toEqual([]);
        give(hero, EFFECT_TYPES.BERSERK, 1);
        const side = heroSide(hero);
        expect(side.hit).toBe(6);
        expect(side.hitParts).toEqual([{ type: 'slash', hit: 6, arrow: false }]);
        expect(side.hitLines).toContain('Berserk: twice the damage');
        expect(side.takenLines).toEqual(['Berserk: hits on Brea deal twice the damage']);
    });

    it('shows an Edge\'s type on the hit, the weapon keeping its own in the tooltip', () => {
        const hero = makeHero();
        hero.equipment[0] = 'sb_sword';
        give(hero, EFFECT_TYPES.ELEMENTAL_EDGE, 1, 'fire');
        const side = heroSide(hero);
        expect(side.hitParts).toEqual([{ type: 'fire', hit: 3, arrow: false }]);
        expect(side.hitLines).toContain('sb_sword: 3 Slash');
        expect(side.hitLines).toContain('Elemental Edge: every hit deals Fire');
    });
});
