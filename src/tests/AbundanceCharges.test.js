import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as Charges from '../systems/board/Charges.js';
import * as NodeLife from '../systems/board/NodeLife.js';
import * as Orders from '../systems/board/Orders.js';
import * as Respawn from '../systems/board/Respawn.js';
import * as Flags from '../systems/board/Flags.js';
import * as Growth from '../systems/board/Growth.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as TimedChanges from '../systems/board/TimedChanges.js';
import { LootSystem } from '../systems/combat/LootSystem.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { registerTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { getPaletteEntry } from '../config/registries/modifierPalette.js';
import { effectBreakdown, EFFECT_KEY, UNIT } from '../systems/board/EffectBreakdown.js';
import { renderStatement } from '../systems/effects/statementText.js';
import { effectTagText } from '../ui/components/board/effectBadgeText.js';
import { explainOf } from '../ui/components/base/effectExplain.js';
import { buildRateBook, LIFECYCLE } from '../../cms/src/engine/ledger/rates.js';
import { tokenCardModel, CARD_BLOCK } from '../ui/components/board/tokenCard.js';
import { placeAt, clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ Abundance for every node that comes back (brief 1140 L2.5, owner 2026-12-02: "more charges, for
 * every kind-3 node, not only Fields"): a vein refilled, a tree regrown from its Stump and a Field
 * ripe all come back full with the Abundance that reaches them (`CROP_LOAD`, its id kept), read as
 * they come back (`TileModifiers.withAbundance`). A brand-new node starts at its plain count; the
 * card's "of N" reads the full count live. Nothing is drawn.
 */

const mining = {
    skill: 'mining', skillRequired: 1, cycleTimeMs: 1000, xp: 1,
    inputs: [], outputs: [{ itemId: 'fixture_copper_ore', quantity: 1, chance: 100 }]
};
const logging = {
    skill: 'forestry', skillRequired: 1, cycleTimeMs: 1000, xp: 1,
    inputs: [], outputs: [{ itemId: 'fixture_oak_wood', quantity: 1, chance: 100 }]
};
const resource = (id, extra) => ({
    id, name: id, tokenType: 'resource', rarity: 'common', theme: 'fixture', sprite: 's_industry', tags: ['AbNode'], ...extra
});
const REST_MS = 5000;
let stm = 0;
const abundance = (value, extra = {}) => ({
    id: `stm_ab_${++stm}`, keyword: KEYWORD.PROVIDES, to: { mode: 'tag', value: 'AbNode' }, reach: 'nearby',
    payload: { type: EFFECT_TYPES.CROP_LOAD, bucket: 'flat', value, ...extra }
});
const building = (id, statements) => ({
    id, name: id, tokenType: 'buff', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature', requiresHero: false, statements
});

registerTokenTypes({
    ab_vein: resource('ab_vein', { uses: 5, requiresHero: true, config: mining, respawn: { mode: 'refill', afterMs: REST_MS } }),
    ab_plain_vein: resource('ab_plain_vein', { uses: 3, requiresHero: true, config: mining }),
    ab_tree: resource('ab_tree', { uses: 4, sprite: 's_nature', requiresHero: true, config: logging, respawn: { mode: 'regrow', into: 'ab_stump' } }),
    ab_stump: resource('ab_stump', { uses: null, sprite: 's_nature', config: null, grows: { into: 'ab_tree', afterMs: 10000 } }),
    ab_forest: resource('ab_forest', {
        tokenType: 'spawner', tags: [], uses: null, sprite: 's_nature',
        spawner: { spawns: [{ typeId: 'ab_tree', weight: 1 }], allowance: 1, intervalMs: 1e9 }
    }),
    ab_composter: building('ab_composter', [abundance(2)]),
    ab_composter_pct: building('ab_composter_pct', [abundance(0.4, { bucket: 'percentage' })]),
    ab_composter_forestry: building('ab_composter_forestry', [abundance(2, { category: 'forestry' })]),
    ab_blight: building('ab_blight', [abundance(-10)])
});

function hero(id, skills) {
    const out = {};
    for (const [s, level] of Object.entries(skills)) out[s] = { level, xp: 0 };
    return { id, name: id, status: 'idle', level: 10, skills: out, hp: { current: 100, max: 100 } };
}

const AT = { x: 800, y: 500 };
const BESIDE = { x: 940, y: 500 };
const FAR = { x: AT.x + 1400, y: AT.y };

/** Put a Token down as the game does: on the mat, and the neighbourhood rebuilt around it. */
function arrive(typeId, at) {
    const t = placeAt(typeId, at.x, at.y);
    TileModifiers.rebuildAround([at]);
    return t;
}

/** A vein at the work spot with `beside` next to it (none: alone). */
function vein(beside = null, typeId = 'ab_vein') {
    const v = arrive(typeId, AT);
    if (beside) arrive(beside, BESIDE);
    return v;
}

const tick = (ms, step = 100) => { for (let t = 0; t < ms; t += step) TimedChanges.tick(step); };

/** Spend every charge at once and let the rest run out: the vein refills. */
function depleteAndRefill(v) {
    Charges.applyDelta(v, -v.usesRemaining);
    expect(Respawn.isResting(v)).toBe(true);
    tick(REST_MS + 200);
    expect(Respawn.isResting(v)).toBe(false);
    return v;
}

beforeAll(() => { Flags.init(); TimedChanges.init(); });
afterAll(() => Flags.teardown());
afterEach(() => vi.restoreAllMocks());

beforeEach(() => {
    vi.clearAllMocks();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    LootSystem.init();
    BoardCombat.init();
    BoardCombat.clearAll();
    BoardRunner.init();
    Flags.init();
    TileModifiers.clearAll();
    Growth.resetGrowthAlerts();
    clearMat();
    GameState.state.heroes = [hero('miner', { mining: 10, forestry: 10 })];
    GameState.state.inventory.maxSlots = 50;
});

describe('a vein comes back full with the Abundance in reach', () => {
    it('brand-new beside it, the vein holds its plain count; the card reads 5 of 7', () => {
        const v = vein('ab_composter');
        expect(v.usesRemaining).toBe(tokenStartingUses('ab_vein'));
        expect(v.usesRemaining).toBe(5);
        expect(Respawn.fullChargesOf(v)).toBe(7);
        expect(NodeLife.chargesOf(v)).toEqual({ left: 5, full: 7 });
        expect(tokenCardModel('ab_vein', v.id).blocks.find(b => b.id === CARD_BLOCK.CYCLE)).toMatchObject({ uses: 5, full: 7 });
    });

    it('it refills to its charges and the Abundance: 7, and a hero works all seven before it rests again', () => {
        const v = depleteAndRefill(vein('ab_composter'));
        expect(v.usesRemaining).toBe(7);
        expect(NodeLife.chargesOf(v)).toEqual({ left: 7, full: 7 });
        Orders.orderAt('miner', AT);
        let cycles = 0;
        for (let t = 0; t < 20000 && !Respawn.isResting(v); t += 100) {
            const before = v.usesRemaining;
            BoardRunner.tick(100);
            if (v.usesRemaining < before) cycles += before - v.usesRemaining;
        }
        expect(Respawn.isResting(v)).toBe(true);
        expect(cycles).toBe(7);
    });

    it('a percentage is of its charges, rounded whole: 5 and 40% is 7', () => {
        expect(depleteAndRefill(vein('ab_composter_pct')).usesRemaining).toBe(7);
    });

    it('narrowed to another skill, out of reach, or with no rule, it refills to its plain count', () => {
        expect(depleteAndRefill(vein('ab_composter_forestry')).usesRemaining).toBe(5);
        clearMat();
        TileModifiers.clearAll();
        const far = arrive('ab_vein', AT);
        arrive('ab_composter', FAR);
        expect(depleteAndRefill(far).usesRemaining).toBe(5);
        clearMat();
        TileModifiers.clearAll();
        const alone = vein(null);
        expect(depleteAndRefill(alone).usesRemaining).toBe(5);
        expect(NodeLife.chargesOf(alone)).toEqual({ left: 5, full: 5 });
    });

    it('never fewer than one charge', () => {
        expect(depleteAndRefill(vein('ab_blight')).usesRemaining).toBe(1);
    });

    it('a refill reads it with no draw', () => {
        const v = vein('ab_composter');
        Charges.applyDelta(v, -v.usesRemaining);
        const spy = vi.spyOn(Math, 'random');
        tick(REST_MS + 200);
        expect(v.usesRemaining).toBe(7);
        expect(spy).not.toHaveBeenCalled();
    });

    it('a node that never comes back keeps its own count: no Abundance, no "of N"', () => {
        const v = vein('ab_composter', 'ab_plain_vein');
        expect(Respawn.fullChargesOf(v)).toBe(3);
        expect(NodeLife.chargesOf(v)).toBeNull();
    });

    it('a charge given back fills it up to the full count with the Abundance, never past it', () => {
        const v = depleteAndRefill(vein('ab_composter'));
        Charges.applyDelta(v, -5);
        expect(Charges.applyDelta(v, 10)).toMatchObject({ applied: 5, remaining: 7 });
    });
});

describe('a tree regrows from its Stump with the Abundance in reach', () => {
    it('its Forest regrows the Stump into a tree holding its charges and the Abundance: 6', () => {
        const forest = arrive('ab_forest', { x: AT.x, y: AT.y + 300 });
        const stump = placeAt('ab_stump', AT.x, AT.y);
        BoardState.setTether(stump, forest.id);
        arrive('ab_composter', BESIDE);
        TileModifiers.rebuildAround([AT]);
        tick(10200);
        const tree = BoardState.tokensAtPoint(AT.x, AT.y)[0];
        expect(tree?.typeId).toBe('ab_tree');
        expect(tree.usesRemaining).toBe(6);
        expect(NodeLife.chargesOf(tree)).toEqual({ left: 6, full: 6 });
    });

    it('with none in reach it regrows to its plain count', () => {
        const forest = arrive('ab_forest', { x: AT.x, y: AT.y + 300 });
        const stump = placeAt('ab_stump', AT.x, AT.y);
        BoardState.setTether(stump, forest.id);
        TileModifiers.rebuildAround([AT]);
        tick(10200);
        const tree = BoardState.tokensAtPoint(AT.x, AT.y)[0];
        expect(tree?.typeId).toBe('ab_tree');
        expect(tree.usesRemaining).toBe(4);
    });
});

describe('the card\'s Abundance badge', () => {
    const badge = (instance) => effectBreakdown(instance.id).effects.find(b => b.key === EFFECT_KEY.ABUNDANCE);

    it('on a vein: its plain count and the full count it comes back with, named by its building', () => {
        const b = badge(vein('ab_composter'));
        expect(b).toMatchObject({ name: 'Abundance', unit: UNIT.COUNT, base: 5, final: 7, total: 2 });
        expect(b.sources.map(s => s.name).join(' ')).toMatch(/ab_composter/);
    });

    it('none on a vein with no rule', () => {
        expect(badge(vein(null))).toBeUndefined();
    });
});

describe('Abundance in words', () => {
    it('reaches every node: the line, its definition and its tag', () => {
        const line = (statement, names) => renderStatement(statement, names);
        expect(line(abundance(2))).toBe('AbNode nodes in reach recharge with 2 more charges.');
        expect(line(abundance(1, { category: 'mining' }))).toBe('AbNode nodes in reach recharge with 1 more charge.');
        expect(line({ ...abundance(2, { category: 'farming' }), to: { mode: 'all', value: '' } })).toBe('Farming nodes in reach recharge with 2 more charges.');
        expect(line({ ...abundance(-1), to: { mode: 'all', value: '' } })).toBe('Nodes in reach recharge with 1 fewer charge.');
        expect(line({ ...abundance(0.25, { bucket: 'percentage' }), to: { mode: 'all', value: '' } })).toBe('Nodes in reach recharge with 25% more charges.');
        expect(line({ ...abundance(2), to: { mode: 'id', value: 'ab_vein' } }, { token: () => 'Copper Vein' })).toBe('Any Copper Vein in reach recharges with 2 more charges.');
        expect(getPaletteEntry(EFFECT_TYPES.CROP_LOAD).explains).toBe('Nodes recharge with more charges');
        expect(explainOf(EFFECT_TYPES.CROP_LOAD)).toMatchObject({ name: 'Abundance', text: 'Nodes recharge with more charges' });
        expect(effectTagText({ type: EFFECT_TYPES.CROP_LOAD, bucket: 'flat', value: 2 })).toBe('Abundance +2');
    });
});

describe('the ledger reads it on a node that comes back', () => {
    const tokens = {
        ab_vein: resource('ab_vein', { uses: 5, requiresHero: true, config: { ...mining, cycleTimeMs: 3000 }, respawn: { mode: 'refill', afterMs: 60000 } }),
        ab_plain_vein: resource('ab_plain_vein', { uses: 3, requiresHero: true, config: { ...mining, cycleTimeMs: 3000 } }),
        ab_composter: building('ab_composter', [abundance(2)])
    };
    const items = { fixture_copper_ore: { id: 'fixture_copper_ore', name: 'Ore', type: 'material' } };
    const book = () => buildRateBook({ tokens, items, recipes: [], effects: {}, skillPerks: {} });

    it('a vein of five charges beside a building of +2: seven cycles a life, the building counted as Abundance', () => {
        expect(book().rateOf({ token: 'ab_vein' }).lifecycle).toMatchObject({ kind: LIFECYCLE.REFILL, cycles: 5 });
        const rate = book().rateOf({ token: 'ab_vein' }, { supports: ['ab_composter'] });
        expect(rate.lifecycle).toMatchObject({ kind: LIFECYCLE.REFILL, cycles: 7 });
        expect(rate.factors.find(f => f.id === 'support:ab_composter').axes).toEqual([EFFECT_TYPES.CROP_LOAD]);
    });

    it('a node that never comes back keeps its plain count', () => {
        const rate = book().rateOf({ token: 'ab_plain_vein' }, { supports: ['ab_composter'] });
        expect(rate.lifecycle).toMatchObject({ kind: LIFECYCLE.ONE_OFF, cycles: 3 });
    });
});
