import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as Orders from '../systems/board/Orders.js';
import * as Fishing from '../systems/board/Fishing.js';
import * as HeroTools from '../systems/equipment/HeroTools.js';
import * as HeroEffects from '../systems/hero/HeroEffects.js';
import { effectBreakdown, EFFECT_KEY, SOURCE_KIND } from '../systems/board/EffectBreakdown.js';
import { getGlobalAggregator } from '../systems/effects/GuildModifiers.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { KEYWORD, makeStatement } from '../systems/effects/statements.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { registerTokenTypes, getTokenType } from '../config/registries/tokenRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { neededToolOf, toolOf, isCatchKind } from '../config/registries/toolKinds.js';
import { effectRefsOf } from '../systems/effects/effectLibrary.js';
import shippedItems from '../../data/items.json';
import shippedEffects from '../../data/effects.json';
import { toolFindings } from '../systems/core/toolRule.js';
import { clearMat, placeAt } from './fixtures/mat.js';

/**
 * ⭐ A better rod fishes faster, and the hero uses the best one: at water a hero fishes with the
 * best tool they hold of the kind in their first fitting hand (highest tier, ties by grid order),
 * as a pickaxe is picked at a vein. A rod's Speed shortens the catch, and only the rod fished
 * with lends, and only at the water. Its Bait saving is that rod's.
 */

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), setQuiet: vi.fn()
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

const provides = (payload) => [{ ...makeStatement(KEYWORD.PROVIDES), payload }];
registerEffects({
    // As the content pack writes a rod's Speed: Work Time, narrowed to Fishing like a pickaxe's to Mining.
    rs_rod_speed: { id: 'rs_rod_speed', name: 'Rod Speed', statements: provides({ type: EFFECT_TYPES.WORK_TIME, bucket: 'percentage', value: -0.05, category: 'fishing' }) },
    // Unnarrowed, so only the lending rule can keep it from the vein.
    rs_wide_speed: { id: 'rs_wide_speed', name: 'Wide Speed', statements: provides({ type: EFFECT_TYPES.WORK_TIME, bucket: 'percentage', value: -0.05 }) },
    rs_pick_speed: { id: 'rs_pick_speed', name: 'Pickaxe Speed', statements: provides({ type: EFFECT_TYPES.WORK_TIME, bucket: 'percentage', value: -0.05, category: 'mining' }) },
    rs_keen: { id: 'rs_keen', name: 'Keen', statements: provides({ type: EFFECT_TYPES.CATCH_WEIGHT, bucket: 'percentage', value: 1 }) }
});

const hand = (id, name, tool, effects = []) => ({
    id, name, type: 'tool', equipSlot: 'hand', stackable: true, sprite: 'i_rod_wood', tool, effects
});
const fx = (effectId, scale) => [{ effectId, scale }];
registerItems({
    rs_rod: hand('rs_rod', 'Plain Rod', { kind: 'fishing_rod', tier: 1 }, fx('rs_rod_speed', 1)),
    rs_rod_b: hand('rs_rod_b', 'Other Rod', { kind: 'fishing_rod', tier: 1 }, fx('rs_rod_speed', 1)),
    rs_fine_rod: hand('rs_fine_rod', 'Fine Rod', { kind: 'fishing_rod', tier: 2, baitSaving: 1 }, fx('rs_rod_speed', 2)),
    rs_bare_rod: hand('rs_bare_rod', 'Bare Rod', { kind: 'fishing_rod', tier: 1 }),
    rs_wide_rod: hand('rs_wide_rod', 'Wide Rod', { kind: 'fishing_rod', tier: 1 }, fx('rs_wide_speed', 1)),
    rs_keen_rod: hand('rs_keen_rod', 'Keen Rod', { kind: 'fishing_rod', tier: 1 }, fx('rs_keen', 1)),
    rs_trap: hand('rs_trap', 'Trap', { kind: 'fishing_trap', tier: 1 }),
    rs_big_trap: hand('rs_big_trap', 'Big Trap', { kind: 'fishing_trap', tier: 3 }),
    rs_pick: hand('rs_pick', 'Copper Pick', { kind: 'pickaxe', tier: 1 }, fx('rs_pick_speed', 1)),
    rs_bait: { id: 'rs_bait', name: 'Bait', type: 'material', stackable: true, equipSlot: 'consumable', sprite: 'i_fish_bait' },
    rs_fish: { id: 'rs_fish', name: 'Fixture Fish', type: 'material', stackable: true, equipSlot: '', sprite: 'i_trout_raw', fish: { level: 1, cycleMs: 10000, bait: 3 } },
    rs_crab: { id: 'rs_crab', name: 'Fixture Crab', type: 'material', stackable: true, equipSlot: '', sprite: 'i_trout_raw', fish: { level: 1, cycleMs: 10000, bait: 1 } }
});

const WORK = { skillRequired: 1, cycleTimeMs: 10000, xp: 1, inputs: [] };
const base = (id, name) => ({ id, name, tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: 500, size: 1, sprite: 's_nature', requiresHero: true });
registerTokenTypes({
    rs_vein: { ...base('rs_vein', 'Fixture Vein'), needsTool: { kind: 'pickaxe', minTier: 1 }, config: { ...WORK, skill: 'mining', outputs: [{ itemId: 'rs_fish', quantity: 1, chance: 100 }] } },
    rs_pond: {
        ...base('rs_pond', 'Fixture Pond'), config: { ...WORK, skill: 'fishing', outputs: [] },
        catchPools: [
            { tool: 'fishing_rod', bait: 'rs_bait', catches: [{ itemId: 'rs_fish', weight: 1 }, { itemId: 'rs_crab', weight: 1 }] },
            { tool: 'fishing_trap', catches: [{ itemId: 'rs_crab', weight: 1 }] }
        ]
    }
});

const AT = { x: 800, y: 500 };
const HERO = 'hero_rs';
const POND_NEED = () => neededToolOf(getTokenType('rs_pond'));

/** A hero holding `hands` (their own copies), in grid order, with the Bait in a consumable cell. */
function hire(hands) {
    const slots = [...hands, 'rs_bait'];
    while (slots.length < 9) slots.push(null);
    GameState.state.heroes = [{
        id: HERO, name: 'Mira', status: 'idle', equipment: slots, heldCopies: slots.map(Boolean),
        hp: { current: 100, max: 100 },
        skills: { mining: { level: 5, xp: 0 }, fishing: { level: 5, xp: 0 } }
    }];
}

function workAt(typeId) {
    const token = placeAt(typeId, AT.x, AT.y);
    TileModifiers.rebuildAround([AT]);
    expect(Orders.orderAt(HERO, AT).success).toBe(true);
    return token;
}

/** The catch time as the board runs it: the catch's own time, then Work Time (`BoardRunner`). */
function catchMs(token) {
    const def = getTokenType(token.typeId);
    return TileModifiers.workTimeOf(token.id, Fishing.cycleMsOf(def, HERO, token, 10000), 'fishing');
}

beforeEach(() => {
    GameState.initNew();
    GameState.state.heroes = [];
    InventoryManager.init();
    InventoryManager.addItem('rs_bait', 100);
    SpriteLayer.init();
    TileModifiers.clearAll();
    getGlobalAggregator().clearAll();
    clearMat();
});

afterEach(() => {
    clearMat();
    vi.restoreAllMocks();
});

describe('at water the hero fishes with the best tool of the kind in hand', () => {
    it('a plain and a fine rod: the fine one, whichever hand it is in', () => {
        hire(['rs_rod', 'rs_fine_rod']);
        expect(HeroTools.catchToolOf(HERO, ['fishing_rod'])).toEqual({ itemId: 'rs_fine_rod', kind: 'fishing_rod', tier: 2 });
        expect(HeroTools.fittingToolOf(HERO, POND_NEED())).toBe('rs_fine_rod');
        expect(HeroTools.fittingToolSlotOf(HERO, POND_NEED())).toBe(1);
        hire(['rs_fine_rod', 'rs_rod']);
        expect(HeroTools.catchToolOf(HERO, ['fishing_rod']).itemId).toBe('rs_fine_rod');
    });

    it('two rods of one tier keep grid order', () => {
        hire(['rs_rod_b', 'rs_rod']);
        expect(HeroTools.catchToolOf(HERO, ['fishing_rod']).itemId).toBe('rs_rod_b');
        hire(['rs_rod', 'rs_rod_b']);
        expect(HeroTools.catchToolOf(HERO, ['fishing_rod']).itemId).toBe('rs_rod');
    });

    it('the first fitting hand still picks the kind: a better Trap does not take over from a rod', () => {
        hire(['rs_rod', 'rs_big_trap']);
        expect(HeroTools.catchToolOf(HERO, POND_NEED().kinds).itemId).toBe('rs_rod');
        hire(['rs_trap', 'rs_rod', 'rs_big_trap']);
        expect(HeroTools.catchToolOf(HERO, POND_NEED().kinds)).toEqual({ itemId: 'rs_big_trap', kind: 'fishing_trap', tier: 3 });
    });

    it('the fine rod\'s Bait saving is the one spent', () => {
        hire(['rs_rod', 'rs_fine_rod']);
        const pond = workAt('rs_pond');
        const def = getTokenType('rs_pond');
        expect(Fishing.fishingOf(def, HERO, pond).tool.itemId).toBe('rs_fine_rod');
        InventoryManager.removeItem('rs_bait', 99);
        // 3 Bait for the dearer fish, less the fine rod's 1: two are needed, one held.
        expect(Fishing.baitNeedOf(def, HERO, pond)).toEqual({ itemId: 'rs_bait', needed: 2 });
    });
});

describe('a rod lends its Speed at the water it fishes, and only there', () => {
    it('a rod\'s Speed shortens the catch by its scale', () => {
        hire(['rs_bare_rod']);
        expect(catchMs(workAt('rs_pond'))).toBeCloseTo(10000);
        Orders.sendHome(HERO);
        clearMat();
        hire(['rs_fine_rod']);
        expect(catchMs(workAt('rs_pond'))).toBeCloseTo(9000);
    });

    it('carrying two rods adds one Speed, the best one\'s', () => {
        hire(['rs_rod', 'rs_fine_rod']);
        expect(catchMs(workAt('rs_pond'))).toBeCloseTo(9000);
    });

    it('a rod lends nothing at a vein, even a Speed no skill narrows', () => {
        hire(['rs_pick', 'rs_wide_rod']);
        const vein = workAt('rs_vein');
        expect(TileModifiers.workTimeOf(vein.id, 10000, 'mining')).toBeCloseTo(9500);
    });

    it('a rod lends nothing while a Trap fishes', () => {
        hire(['rs_trap', 'rs_wide_rod']);
        expect(catchMs(workAt('rs_pond'))).toBeCloseTo(10000);
    });

    it('the Speed hover names the rod fished with', () => {
        hire(['rs_rod', 'rs_fine_rod']);
        const pond = workAt('rs_pond');
        const badge = effectBreakdown(pond.id).effects.find(e => e.key === EFFECT_KEY.SPEED);
        expect(badge.sources).toHaveLength(1);
        expect(badge.sources[0]).toMatchObject({ kind: SOURCE_KIND.GEAR, name: 'Mira\'s Fine Rod', itemIds: ['rs_fine_rod'] });
        expect(badge.sources[0].amount).toBeCloseTo(10);
    });

    it('a rod\'s other rules still reach the water it fishes (a catch weight), as when it lent from the loadout', () => {
        hire(['rs_keen_rod']);
        const pond = workAt('rs_pond');
        expect(TileModifiers.resolveAxis(pond.id, EFFECT_TYPES.CATCH_WEIGHT, 1, 'rs_fish')).toBeCloseTo(2);
        // It no longer lends from the loadout, so it is not counted twice.
        expect([...HeroEffects.loadoutRefs(GameState.state.heroes[0]).keys()]).not.toContain('rs_keen');
    });
});

describe('the audit: one rod family, one tier, one scale', () => {
    const tool = (id, tier, effects) => ({ id, name: id, equipSlot: 'hand', tool: { kind: 'fishing_rod', tier }, effects });

    it('names two rods of one tier whose Speed differs', () => {
        const items = {
            a: tool('a', 1, fx('rs_rod_speed', 1)),
            b: tool('b', 1, fx('rs_rod_speed', 2)),
            c: tool('c', 2, fx('rs_rod_speed', 2))
        };
        const found = toolFindings({ items });
        expect(found.map(f => f.entityId)).toEqual(['b']);
        expect(found[0].message).toMatch(/Fishing Rod of tier 1 like a.*rs_rod_speed at scale 2.*a has 1/);
    });
});

describe('today\'s shipped fishing tools', () => {
    const shipped = Object.entries(shippedItems)
        .map(([id, def]) => ({ ...def, id: def.id || id }))
        .filter(def => def.equipSlot === 'hand' && isCatchKind(toolOf(def)?.kind));

    it('each lends at a water of its kind every rule it lent from the loadout before, and nothing at a vein', () => {
        registerEffects(shippedEffects);
        registerItems(Object.fromEntries(shipped.map(def => [def.id, def])));
        expect(shipped.length).toBeGreaterThan(0);
        for (const def of shipped) {
            hire([def.id]);
            const hero = GameState.state.heroes[0];
            const kind = toolOf(def).kind;
            const lent = HeroEffects.workToolStatements(hero, { kind, kinds: [kind], minTier: 1 });
            const authored = effectRefsOf(def).flatMap(r => shippedEffects[r.effectId]?.statements || []);
            expect(lent.map(s => s.payload?.type).sort(), def.id).toEqual(authored.map(s => s.payload?.type).sort());
            expect(lent.every(s => s.sourceItemIds[0] === def.id), def.id).toBe(true);
            expect(HeroEffects.workToolStatements(hero, { kind: 'pickaxe', minTier: 1 }), def.id).toHaveLength(0);
        }
    });
});
