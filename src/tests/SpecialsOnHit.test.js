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
import * as LiveEffects from '../systems/effects/LiveEffects.js';
import * as HeroManager from '../systems/hero/HeroManager.js';
import * as EquipmentManager from '../systems/equipment/EquipmentManager.js';
import { LootSystem } from '../systems/combat/LootSystem.js';
import { TRICK } from '../systems/combat/CombatTricks.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { ModifierAggregator } from '../systems/effects/ModifierAggregator.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { registerTokenTypes, tokenStartingUses, getTokenType } from '../config/registries/tokenRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { COIN_ITEM_ID } from '../config/registries/coinCosts.js';
import { ROLE } from '../config/registries/roleRegistry.js';
import { FIGHT_MOMENT } from '../config/registries/triggerRegistry.js';
import { KEYWORD, makeStatement } from '../systems/effects/statements.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { ELIXIR_FIGHTS } from '../config/loopConstants.js';
import * as CF from '../systems/combat/CombatFormulas.js';
import * as fightWatch from '../ui/components/combat/fightWatch.js';
import { landedDelayMs } from '../ui/components/combat/hitLook.js';
import { STRIKE_DELAY_MS } from '../ui/components/board/hitAnimations.js';
import { t } from '../i18n/index.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * The two specials read after a landed hit (brief 1130 S3.2). **Vampiric** heals the hero a share
 * of the health each landed hit took off (after crit and resistance, never the overkill), the
 * defeating hit too, before the enemy's Thorns can prick; the fraction is carried over the fight, so
 * it draws nothing. **Pickpocket** is a chance, on a hit both survive, after the hero's On Hit rules
 * and before the enemy's Thorns, that one item of the enemy's loot lines lands beside it; the kill's
 * own loot is untouched.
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
    so_vampiric: { id: 'so_vampiric', name: 'Bloodthirst', statements: [provides(EFFECT_TYPES.VAMPIRIC, 25)] },
    so_fx_vamp_elixir: { id: 'so_fx_vamp_elixir', name: 'Elixir of Blood', statements: [forTheFight('so_vampiric')] },
    so_light_fingers: { id: 'so_light_fingers', name: 'Light Fingers', statements: [provides(EFFECT_TYPES.PICKPOCKET, 100)] },
    so_fx_pick_elixir: { id: 'so_fx_pick_elixir', name: 'Elixir of Fingers', statements: [forTheFight('so_light_fingers')] },
    so_thorns: { id: 'so_thorns', name: 'Thorns', status: { stacks: 3, ticks: 0 }, statements: [provides(EFFECT_TYPES.THORNS, 1)] },
    so_thorny_hide: {
        id: 'so_thorny_hide', name: 'Thorny Hide',
        statements: [{
            ...makeStatement(KEYWORD.APPLIES), chargeDelta: 0,
            when: { event: 'SELF_COMBAT_ENGAGED', scope: 'self' },
            target: { role: ROLE.OPPONENT },
            payload: { effectId: 'so_thorns', scale: 1, chance: 100 }
        }]
    },
    // "On Hit: deals 1 damage to the enemy", the sword's own.
    so_nick: {
        id: 'so_nick', name: 'Nick',
        statements: [{ ...makeStatement(KEYWORD.DEALS), when: { event: FIGHT_MOMENT.HIT, scope: 'self' }, target: { role: ROLE.OPPONENT }, payload: { amount: 1 } }]
    }
});

registerItems({
    so_sword: { id: 'so_sword', name: 'so_sword', type: 'weapon', equipSlot: 'hand', stackable: true, styles: ['melee'], damage: 3 },
    so_nicking_sword: { id: 'so_nicking_sword', name: 'Nicking Sword', type: 'weapon', equipSlot: 'hand', stackable: true, styles: ['melee'], damage: 3, effects: [{ effectId: 'so_nick', scale: 1 }] },
    so_bow: { id: 'so_bow', name: 'so_bow', type: 'weapon', equipSlot: 'hand', stackable: true, styles: ['ranged'], damage: 3 },
    so_vamp_elixir: { id: 'so_vamp_elixir', name: 'Elixir of Blood', equipSlot: 'consumable', stackable: true, effects: [{ effectId: 'so_fx_vamp_elixir' }] },
    so_pick_elixir: { id: 'so_pick_elixir', name: 'Elixir of Fingers', equipSlot: 'consumable', stackable: true, effects: [{ effectId: 'so_fx_pick_elixir' }] },
    so_bone: { id: 'so_bone', name: 'Bone', stackable: true },
    so_fang: { id: 'so_fang', name: 'Fang', stackable: true },
    so_hide: { id: 'so_hide', name: 'Hide', stackable: true }
});

const enemyType = (id, enemy = {}, extra = {}) => ({
    id, name: id, tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 1, sprite: 's_occult',
    enemy: { level: 1, style: 'magic', hp: 100000, hit: 2, accuracy: 60, ...enemy },
    config: {
        skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [],
        outputs: [
            { itemId: 'so_bone', chance: 100, minQty: 2, maxQty: 2 },
            { itemId: 'so_fang', chance: 50, minQty: 1, maxQty: 1 },
            { itemId: COIN_ITEM_ID, chance: 100, minQty: 5, maxQty: 5 }
        ]
    },
    ...extra
});
registerTokenTypes({
    so_post: enemyType('so_post'),
    so_thorny_post: enemyType('so_thorny_post', {}, { effects: [{ effectId: 'so_thorny_hide', scale: 1 }] }),
    // Falls to two hits of 3: the second takes only 1.
    so_frail: enemyType('so_frail', { hp: 4, hit: 1 }, {
        config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [], outputs: [{ itemId: 'so_hide', chance: 100, minQty: 1, maxQty: 1 }] }
    }),
    so_bare: enemyType('so_bare', {}, { config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [], outputs: [] } })
});

const AT = { x: 400, y: 300 };

function makeHero(id = 'so_hero', { hp = 5000, current = hp } = {}) {
    const hero = generateHero({ name: 'Brea' });
    hero.id = id;
    hero.status = 'idle';
    for (const s of Object.keys(hero.skills)) hero.skills[s] = { level: 1, xp: 0 };
    hero.hp = { current, max: hp };
    hero.equipment = Array(9).fill(null);
    hero.equipment[0] = 'so_sword';
    hero.aggregator = new ModifierAggregator(hero.id);
    GameState.state.heroes.push(hero);
    return hero;
}

const give = (hero, type, value, category = null, source = 'so_test') =>
    hero.aggregator.addModifier({ type, value, bucket: 'flat', source, ...(category ? { target: { category } } : {}) });

function engage(hero, typeId = 'so_post') {
    const enemy = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
    Placement.placeTokenAt(enemy, AT);
    TileModifiers.rebuildAround([enemy]);
    Orders.orderAt(hero.id, AT);
    return enemy;
}

/** A seeded `Math.random` (mulberry32) that counts its draws. */
function seededStream(seed) {
    const s = { state: seed, draws: 0 };
    s.random = () => {
        s.draws++;
        s.state = (s.state + 0x6D2B79F5) | 0;
        let x = s.state;
        x = Math.imul(x ^ (x >>> 15), x | 1);
        x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
        return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
    return s;
}

/** Run the board and the Rules tick together, recording the fight in one ordered list. */
function play(ms, { stream = null } = {}) {
    const seen = [];
    const real = Math.random;
    if (stream) Math.random = stream.random;
    const offs = [
        EventBus.subscribe(ENGINE_EVENTS.COMBAT_HERO_ATTACK, (p) => seen.push({ kind: 'attack', ...p })),
        EventBus.subscribe(ENGINE_EVENTS.COMBAT_ENEMY_ATTACK, (p) => seen.push({ kind: 'enemy', ...p })),
        EventBus.subscribe(ENGINE_EVENTS.COMBAT_THORNS, (p) => seen.push({ kind: 'thorns', ...p })),
        EventBus.subscribe(ENGINE_EVENTS.COMBAT_TRICK, (p) => seen.push({
            kind: 'trick', ...p,
            hpAfter: HeroManager.getHero(p.heroId)?.hp?.current,
            enemyHp: BoardCombat.getFight(p.instanceId)?.combat?.enemyHp?.current
        })),
        EventBus.subscribe(ENGINE_EVENTS.LOOT_GENERATED, (p) => seen.push({ kind: 'loot', ...p }))
    ];
    try {
        for (let t = 0; t < ms; t += 100) {
            LiveEffects.tick(100, TriggerSystem.fireLiveStatement);
            BoardRunner.tick(100);
        }
    } finally {
        Math.random = real;
        offs.forEach(off => off());
    }
    const of = (kind, extra = () => true) => seen.filter(e => e.kind === kind && extra(e));
    return { seen, of };
}

const sum = (list, key) => list.reduce((n, e) => n + (Number(e[key]) || 0), 0);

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
    LiveEffects.setFightCheck(null);
    vi.restoreAllMocks();
});

describe('⭐ Vampiric', () => {
    it('heals its share of every hit, the fractions adding up over the fight', () => {
        const hero = makeHero('so_hero', { hp: 5000, current: 100 });
        give(hero, EFFECT_TYPES.VAMPIRIC, 25);
        engage(hero);
        const { of } = play(30000);
        const hits = of('attack', e => e.hit);
        const heals = of('trick', e => e.trick === TRICK.VAMPIRIC);
        expect(hits.length).toBeGreaterThan(6);
        // 3 a hit (6 on a crit) at 25 %: 0.75 a hit, paid as whole health once it adds up.
        expect(heals.length).toBeGreaterThan(0);
        expect(heals.every(e => Number.isInteger(e.amount) && e.amount > 0)).toBe(true);
        expect(sum(heals, 'amount')).toBe(Math.floor(sum(hits, 'damage') * 0.25));
    });

    it('draws nothing: the same fight with and without it makes the same draws and the same hits', () => {
        const run = (vampiric) => {
            GameState.initNew();
            InventoryManager.init();
            BoardCombat.clearAll();
            TileModifiers.clearAll();
            const hero = makeHero('so_hero', { hp: 5000, current: 100 });
            if (vampiric) give(hero, EFFECT_TYPES.VAMPIRIC, 25);
            engage(hero);
            const stream = seededStream(77);
            const { of } = play(20000, { stream });
            return { draws: stream.draws, hits: of('attack').map(e => `${e.hit}|${e.crit}|${e.damage}`), enemy: of('enemy').map(e => `${e.hit}|${e.damage}`) };
        };
        const plain = run(false);
        const vamp = run(true);
        expect(plain.hits.length).toBeGreaterThan(5);
        expect(vamp).toEqual(plain);
    });

    it('a fight without it carries no fraction', () => {
        const hero = makeHero();
        const enemy = engage(hero);
        play(10000);
        const fight = BoardCombat.getFight(enemy.id);
        expect(fight.combat.moments).toBeTruthy();
        expect('vampiric' in fight.combat.moments).toBe(false);
    });

    it('heals before the enemy\'s Thorns prick, and never past full health', () => {
        const hero = makeHero('so_hero', { hp: 5000, current: 4990 });
        give(hero, EFFECT_TYPES.VAMPIRIC, 100);
        engage(hero, 'so_thorny_post');
        const { seen, of } = play(30000);
        const heals = of('trick', e => e.trick === TRICK.VAMPIRIC);
        expect(heals.length).toBeGreaterThan(2);
        for (const heal of heals) {
            const at = seen.indexOf(heal);
            expect(seen[at - 1].kind).toBe('attack');
            expect(seen[at + 1]).toMatchObject({ kind: 'thorns', on: 'hero' });
        }
        expect(heals.every(e => e.hpAfter <= 5000)).toBe(true);
        expect(HeroManager.getHero(hero.id).hp.current).toBeLessThanOrEqual(5000);
    });

    it('a hero at full health heals nothing and says nothing', () => {
        const hero = makeHero();
        give(hero, EFFECT_TYPES.VAMPIRIC, 100);
        engage(hero);
        const seen = play(3000);
        // Hits that land before the enemy's first: nothing to heal.
        const firstEnemyHit = seen.seen.findIndex(e => e.kind === 'enemy' && e.hit);
        const early = seen.seen.slice(0, firstEnemyHit < 0 ? undefined : firstEnemyHit);
        expect(early.some(e => e.kind === 'attack' && e.hit)).toBe(true);
        expect(early.filter(e => e.kind === 'trick')).toEqual([]);
    });

    it('never the overkill: a 4-health enemy heals at most 4 a kill, the defeating hit too', () => {
        const hero = makeHero('so_hero', { hp: 5000, current: 100 });
        give(hero, EFFECT_TYPES.VAMPIRIC, 100);
        const enemy = engage(hero, 'so_frail');
        const { seen, of } = play(20000);
        expect(BoardState.getTokenById(enemy.id)).toBeFalsy();
        const heals = of('trick', e => e.trick === TRICK.VAMPIRIC);
        expect(sum(heals, 'amount')).toBe(4);
        // The last heal follows the defeating hit, before the kill's loot.
        const last = seen.indexOf(heals[heals.length - 1]);
        expect(seen[last - 1]).toMatchObject({ kind: 'attack', hit: true, enemyHpRemaining: 0 });
    });

    it('several sources add up to at most 100; narrowed to a style, only that style\'s fighters', () => {
        const hero = makeHero();
        give(hero, EFFECT_TYPES.VAMPIRIC, 80, null, 'a');
        give(hero, EFFECT_TYPES.VAMPIRIC, 60, null, 'b');
        expect(CF.heroVampiric(hero)).toBe(100);
        const archer = makeHero('so_archer');
        archer.equipment[0] = 'so_bow';
        give(archer, EFFECT_TYPES.VAMPIRIC, 30, 'melee');
        expect(CF.heroVampiric(archer)).toBe(0);
        archer.equipment[0] = 'so_sword';
        expect(CF.heroVampiric(archer)).toBe(30);
    });

    it('an elixir of it heals in the fights it lasts', () => {
        const hero = makeHero('so_hero', { hp: 5000, current: 100 });
        hero.equipment[1] = 'so_vamp_elixir';
        InventoryManager.addItem('so_vamp_elixir', 1);
        engage(hero);
        const { of } = play(30000);
        expect(sum(of('trick', e => e.trick === TRICK.VAMPIRIC), 'amount')).toBe(Math.floor(sum(of('attack', e => e.hit), 'damage') * 0.25));
        expect(hero.elixirFights).toEqual({ so_vamp_elixir: ELIXIR_FIGHTS - 1 });
    });
});

describe('⭐ Pickpocket', () => {
    it('at 100, each hit both survive takes one item of the enemy\'s loot lines, landing beside it', () => {
        const hero = makeHero();
        give(hero, EFFECT_TYPES.PICKPOCKET, 100);
        const enemy = engage(hero);
        const { of } = play(30000);
        const hits = of('attack', e => e.hit);
        const picks = of('trick', e => e.trick === TRICK.PICKPOCKET);
        expect(hits.length).toBeGreaterThan(6);
        expect(picks).toHaveLength(hits.length);
        // Bone and Fang, weighted 100 to 50; never the coins line.
        const items = new Set(picks.map(p => p.itemId));
        expect(items).toEqual(new Set(['so_bone', 'so_fang']));
        // Each landed as a drop: on the mat still, or collected into the Bank. The enemy never fell,
        // so none of it is kill loot.
        expect(BoardState.getTokenById(enemy.id)).toBeTruthy();
        const onMat = (GameState.state.board.sprites || []).filter(s => s.refId === 'so_bone' || s.refId === 'so_fang')
            .reduce((n, s) => n + (Number(s.quantity) || 0), 0);
        const banked = InventoryManager.getItemCount('so_bone') + InventoryManager.getItemCount('so_fang');
        expect(onMat + banked).toBe(picks.length);
    });

    it('rolls after the hero\'s On Hit rules and before the enemy\'s Thorns', () => {
        const hero = makeHero();
        hero.equipment[0] = null;
        InventoryManager.addItem('so_nicking_sword', 1);
        expect(EquipmentManager.equipItem(hero.id, 'so_nicking_sword').success).toBe(true);
        give(hero, EFFECT_TYPES.PICKPOCKET, 100);
        engage(hero, 'so_thorny_post');
        const { seen, of } = play(20000);
        const picks = of('trick', e => e.trick === TRICK.PICKPOCKET);
        expect(picks.length).toBeGreaterThan(2);
        for (const pick of picks) {
            const at = seen.indexOf(pick);
            const hit = seen[at - 1];
            expect(hit).toMatchObject({ kind: 'attack', hit: true });
            // The sword's On Hit took its 1 before the pick.
            expect(pick.enemyHp).toBe(hit.enemyHpRemaining - 1);
            expect(seen[at + 1]).toMatchObject({ kind: 'thorns', on: 'hero' });
        }
    });

    it('a chance below 100 rolls once a hit; at 0, and with no loot to take, it draws nothing', () => {
        const run = (setup, typeId = 'so_post') => {
            GameState.initNew();
            InventoryManager.init();
            BoardCombat.clearAll();
            TileModifiers.clearAll();
            const hero = makeHero();
            setup(hero);
            engage(hero, typeId);
            const stream = seededStream(91);
            const { of } = play(20000, { stream });
            return { draws: stream.draws, hits: of('attack').map(e => `${e.hit}|${e.damage}`), picks: of('trick').length };
        };
        const plain = run(() => {});
        expect(run((h) => give(h, EFFECT_TYPES.PICKPOCKET, 0))).toEqual(plain);
        const bare = run(() => {}, 'so_bare');
        expect(run((h) => give(h, EFFECT_TYPES.PICKPOCKET, 100), 'so_bare')).toEqual(bare);
        expect(run((h) => give(h, EFFECT_TYPES.PICKPOCKET, 50), 'so_bare')).toEqual(bare);
        const half = run((h) => give(h, EFFECT_TYPES.PICKPOCKET, 50));
        expect(half.picks).toBeGreaterThan(0);
        expect(half.picks).toBeLessThan(plain.hits.filter(h => h.startsWith('true')).length);
    });

    it('the defeat\'s own loot is unchanged, and nothing is taken off the enemy\'s table', () => {
        const kill = (fingers) => {
            GameState.initNew();
            InventoryManager.init();
            BoardCombat.clearAll();
            TileModifiers.clearAll();
            const hero = makeHero();
            if (fingers) give(hero, EFFECT_TYPES.PICKPOCKET, 100);
            engage(hero, 'so_frail');
            const { of } = play(20000);
            return { loot: of('loot').map(l => l.drops.map(d => `${d.itemId}:${d.quantity}`)), picks: of('trick').map(p => p.itemId) };
        };
        const plain = kill(false);
        const fingers = kill(true);
        expect(plain.loot).toEqual([['so_hide:1']]);
        expect(fingers.loot).toEqual(plain.loot);
        expect(fingers.picks.every(id => id === 'so_hide')).toBe(true);
        expect(getTokenType('so_frail').config.outputs).toEqual([{ itemId: 'so_hide', chance: 100, minQty: 1, maxQty: 1 }]);
    });

    it('an elixir of it picks in the fights it lasts', () => {
        const hero = makeHero();
        hero.equipment[1] = 'so_pick_elixir';
        InventoryManager.addItem('so_pick_elixir', 1);
        engage(hero);
        const { of } = play(20000);
        expect(of('trick', e => e.trick === TRICK.PICKPOCKET).length).toBe(of('attack', e => e.hit).length);
        expect(hero.elixirFights).toEqual({ so_pick_elixir: ELIXIR_FIGHTS - 1 });
    });
});

describe('the fight log and the splashes', () => {
    let stop = null;
    beforeEach(() => { stop = fightWatch.startFightWatch(); });
    afterEach(() => { stop?.(); fightWatch.resetFightWatch(); });

    const lines = (heroId) => {
        const { current, last } = fightWatch.fightsOf(heroId);
        return [...(last?.log || []), ...(current?.log || [])].map(l => ({ text: t(`fight.log.${l.key}`, l.vars), amount: l.amount ?? null, icon: l.icon }));
    };

    it('a Vampiric heal is a green line and a heal splash on the hero; a pick a line with the bag', () => {
        const hero = makeHero('so_hero', { hp: 5000, current: 100 });
        give(hero, EFFECT_TYPES.VAMPIRIC, 100);
        give(hero, EFFECT_TYPES.PICKPOCKET, 100);
        const moments = [];
        const off = fightWatch.subscribeMoments((m) => moments.push(m));
        engage(hero);
        play(10000);
        off();
        const said = lines(hero.id);
        expect(said).toContainEqual({ text: 'Vampiric: Brea heals from the hit', amount: '+3', icon: 'heart' });
        expect(said.map(l => l.text)).toContain('Pickpocket: Brea takes Bone from so_post');
        expect(said.find(l => l.text.startsWith('Pickpocket'))).toMatchObject({ icon: 'bag', amount: null });
        const heals = moments.filter(m => m.kind === fightWatch.MOMENT.HEAL && m.on === 'hero');
        expect(heals.some(m => m.amount === 3)).toBe(true);
        // From the hero's own blow, it splashes as the blow lands, as Thorns on the hero does, so an
        // enemy's hit in the same step does not replace it unseen.
        expect(heals.every(m => m.fromBlow === true)).toBe(true);
        expect(heals.every(m => landedDelayMs(m) === STRIKE_DELAY_MS)).toBe(true);
        expect(landedDelayMs({ kind: fightWatch.MOMENT.HEAL, by: 'hero', on: 'hero', amount: 3 })).toBe(0);
    });
});
