import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import authoredEffects from '../../data/effects.json';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as Orders from '../systems/board/Orders.js';
import * as Flags from '../systems/board/Flags.js';
import * as Respawn from '../systems/board/Respawn.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as TimedChanges from '../systems/board/TimedChanges.js';
import { EFFECT_KEY } from '../systems/board/EffectBreakdown.js';
import { LootSystem } from '../systems/combat/LootSystem.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { KEYWORD, paletteForKeyword, statementsOf } from '../systems/effects/statements.js';
import {
    CUT_EFFECT_TYPES, cutTypesIn, admitStatements, migrateStatements
} from '../systems/effects/effectMigration.js';
import { getPaletteEntry } from '../config/registries/modifierPalette.js';
import { registerTokenTypes, getTokenType } from '../config/registries/tokenRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { EFFECTS, registerEffects, getEffect, cutRulesOf } from '../config/registries/effectRegistry.js';
import { registerSkillPerks } from '../config/registries/perkRegistry.js';
import { auditContent } from '../systems/core/ContentAudit.js';
import { validatePack } from '../../cms/src/engine/changePacks.js';
import { skillPerkTable, skillPerkView, perksReachedBy } from '../ui/components/dock/heroPerks.js';
import { EFFECT_GLYPH } from '../ui/components/board/effectBadgeText.js';
import { t } from '../i18n/index.js';
import { placeAt, clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ Grove Felling is cut from the game: a falling tree never fells its neighbours, whatever a hero,
 * an item, a building or a star carries. Shipped data may still hold the rule until the content
 * pack removes it, so it must load cleanly and give nothing: the game drops it at load, the boot
 * audit names it as allowed until the pack lands, the pack check refuses a pack that writes it, and
 * a perk left with no rule is not shown at all.
 */

const CUT = 'GROVE_FELLING';

/** A rule as the shipped Grove Feller carries it. */
const cutRule = (id) => ({
    id, keyword: KEYWORD.PROVIDES, chargeDelta: 0, to: { mode: 'all', value: '' }, target: null, when: null, upkeep: null,
    payload: { type: CUT, bucket: 'flat', value: 100, category: 'forestry' }
});
const yieldRule = (id) => ({
    id, keyword: KEYWORD.PROVIDES, to: { mode: 'all', value: '' }, reach: 'nearby',
    payload: { type: EFFECT_TYPES.YIELD, bucket: 'percentage', value: 0.1, category: 'forestry' }
});

const CUT_ONLY = { id: 'gc_grove_feller', name: 'GC Grove Feller', statements: [cutRule('stm_gc_grove_feller')], autoSyncId: true };
const MIXED = { id: 'gc_mixed', name: 'GC Mixed', statements: [cutRule('stm_gc_mixed_cut'), yieldRule('stm_gc_mixed_yield')] };
const LIVE = { id: 'gc_live', name: 'GC Live', statements: [yieldRule('stm_gc_live')] };
registerEffects({ gc_grove_feller: CUT_ONLY, gc_mixed: MIXED, gc_live: LIVE });

const NEST = 'fixture_gc_nest';
registerItems({
    [NEST]: {
        id: NEST, name: 'GC Nest', type: 'material', sprite: 'i_wheat', description: '', tags: [],
        stackable: true, restoreAmount: 0, restoreType: '', regen: 0, equipSlot: '', value: 1
    }
});

const logging = {
    skill: 'forestry', skillRequired: 1, cycleTimeMs: 1000, xp: 3,
    inputs: [], outputs: [{ itemId: 'fixture_oak_wood', quantity: 2, chance: 100 }]
};
const resource = (id, extra) => ({ id, name: id, tokenType: 'resource', rarity: 'common', theme: 'fixture', sprite: 's_nature', ...extra });
const post = (id, statements) => ({
    id, name: id, tokenType: 'buff', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature', requiresHero: false, statements
});

registerTokenTypes({
    gc_oak: resource('gc_oak', {
        uses: 5, config: logging, respawn: { mode: 'regrow', into: 'gc_oak_stump' },
        rareTable: { chance: 100, entries: [{ itemId: NEST, weight: 1 }] }
    }),
    gc_oak_stump: resource('gc_oak_stump', { uses: null, config: null, grows: { into: 'gc_oak', afterMs: 600000 } }),
    // A building carrying the cut rule inline, and the same building carrying nothing.
    gc_cut_post: post('gc_cut_post', [{ ...cutRule('stm_gc_cut_post'), reach: 'nearby' }]),
    gc_plain_post: post('gc_plain_post', [])
});

// Standard Tokens touch edge to edge 128 apart: the arrangement the cut perk once felled.
const AT = { x: 800, y: 500 };
const TOUCHING = { x: AT.x + 128, y: AT.y };
const OTHER_SIDE = { x: AT.x - 128, y: AT.y };
const POST = { x: AT.x, y: AT.y + 160 };

const typeAt = (point) => BoardState.tokens().find(tk => tk.x === point.x && tk.y === point.y)?.typeId;
const count = (itemId) => InventoryManager.getItemCount(itemId) + SpriteLayer.countOnBoard(itemId);

beforeAll(() => { Flags.init(); TimedChanges.init(); });
afterAll(() => {
    registerSkillPerks({ forestry: { perks: [] } });
    Flags.teardown();
});
afterEach(() => vi.restoreAllMocks());

function reset() {
    vi.clearAllMocks();
    registerSkillPerks({ forestry: { perks: [] } });
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    LootSystem.init();
    BoardCombat.init();
    BoardCombat.clearAll();
    BoardRunner.init();
    Flags.init();
    TileModifiers.clearAll();
    clearMat();
    GameState.state.heroes = [{ id: 'master', name: 'master', status: 'idle', level: 10, hp: { current: 100, max: 100 }, skills: { forestry: { level: 99, xp: 0 } } }];
    GameState.state.inventory.maxSlots = 50;
}
beforeEach(reset);

describe('the effect type is gone from the game', () => {
    it('no engine type, palette row, badge or badge name', () => {
        expect(EFFECT_TYPES).not.toHaveProperty(CUT);
        expect(getPaletteEntry(CUT)).toBeNull();
        expect(paletteForKeyword(KEYWORD.PROVIDES).map(e => e.type)).not.toContain(CUT);
        expect(Object.values(EFFECT_KEY)).not.toContain('groveFelling');
        expect(EFFECT_GLYPH).not.toHaveProperty('groveFelling');
        expect(t('effectBadges.effect.groveFelling')).not.toBe('Grove Felling');
        expect(CUT_EFFECT_TYPES).toEqual({ [CUT]: 'Grove Felling' });
    });
});

describe('a library effect still carrying it loads cleanly and gives nothing', () => {
    it('the shipped shape loads with its rule dropped, and the library keeps the entry', () => {
        const loaded = getEffect('gc_grove_feller');
        expect(loaded).toMatchObject({ id: 'gc_grove_feller', name: 'GC Grove Feller' });
        expect(statementsOf(loaded)).toEqual([]);
        expect(cutRulesOf('gc_grove_feller')).toEqual([CUT]);
    });

    it('beside a live rule, only the cut rule goes', () => {
        expect(statementsOf(getEffect('gc_mixed')).map(s => s.id)).toEqual(['stm_gc_mixed_yield']);
        expect(cutRulesOf('gc_mixed')).toEqual([CUT]);
        expect(cutRulesOf('gc_live')).toEqual([]);
    });

    it('a Token carrying it inline loads with it dropped too', () => {
        expect(statementsOf(getTokenType('gc_cut_post'))).toEqual([]);
    });

    it('re-registering an entry without it clears the record', () => {
        registerEffects({ gc_cleared: { ...CUT_ONLY, id: 'gc_cleared' } });
        expect(cutRulesOf('gc_cleared')).toEqual([CUT]);
        registerEffects({ gc_cleared: { ...LIVE, id: 'gc_cleared' } });
        expect(cutRulesOf('gc_cleared')).toEqual([]);
    });

    it('the game drops it; the CMS keeps the authored rule for the content pack to delete', () => {
        expect(admitStatements(CUT_ONLY).statements).toEqual([]);
        expect(migrateStatements(CUT_ONLY)).toBe(CUT_ONLY);
        expect(cutTypesIn(CUT_ONLY)).toEqual([CUT]);
        expect(admitStatements(LIVE)).toBe(LIVE);
    });

    it('every shipped effect, as the game loads it, carries none; any shipped still authored with it is named', () => {
        for (const entry of Object.values(EFFECTS)) expect(cutTypesIn(entry)).toEqual([]);
        const findings = auditContent();
        for (const [id, entry] of Object.entries(authoredEffects)) {
            if (!cutTypesIn(entry).length) continue;
            expect(findings.some(f => f.where === `Effect "${entry.name}"` && f.what.startsWith('(allowed until the content pack lands)') && f.what.includes(id))).toBe(true);
        }
    });
});

describe('the boot audit', () => {
    const about = (name) => auditContent().filter(f => f.where === `Effect "${name}"`);

    it('names it as allowed until the content pack lands, with the effect\'s id, and not again as an empty name', () => {
        const lines = about('GC Grove Feller');
        expect(lines).toHaveLength(1);
        expect(lines[0].what).toMatch(/^\(allowed until the content pack lands\) "gc_grove_feller" carries a Grove Felling rule, an effect cut from the game/);
    });

    it('names the cut rule on an effect that keeps a live one', () => {
        expect(about('GC Mixed').some(f => /^\(allowed until the content pack lands\) "gc_mixed" carries a Grove Felling rule/.test(f.what))).toBe(true);
        expect(about('GC Live').some(f => /cut from the game/.test(f.what))).toBe(false);
    });
});

describe('the pack check refuses a pack that writes it', () => {
    const pack = (entries) => validatePack({
        format: 'fantasy-guild-change-pack', version: 1, id: 'gc-pack', createdAt: '2026-12-03T10:00:00Z', asked: 'cut', entries
    });
    const star = (rule) => ({ constellation: 'gc', links: ['hall'], ranks: [{ tier: 0, price: [], rules: [rule], lines: [] }] });

    it('in an effect, a Token\'s own rules or a Hall star\'s rank', () => {
        const check = pack([
            { op: 'create', kind: 'effect', id: 'gc_new_feller', value: { ...CUT_ONLY, id: 'gc_new_feller' }, note: 'test' },
            { op: 'create', kind: 'token', id: 'gc_new_post', value: post('gc_new_post', [cutRule('stm_gc_new_post')]), note: 'test' },
            { op: 'create', kind: 'hallStar', id: 'gc_star', value: star(cutRule('stm_gc_star')), note: 'test' }
        ]);
        expect(check.ok).toBe(false);
        const text = check.errors.join('\n');
        expect(text).toMatch(/Entry 1 \(gc_new_feller\) carries a Grove Felling rule, an effect cut from the game/);
        expect(text).toMatch(/Entry 2 \(gc_new_post\) carries a Grove Felling rule/);
        expect(text).toMatch(/Entry 3 \(gc_star\) carries a Grove Felling rule/);
    });

    it('the same entries with a live rule are not refused for it', () => {
        const check = pack([
            { op: 'create', kind: 'effect', id: 'gc_new_live', value: { ...LIVE, id: 'gc_new_live' }, note: 'test' },
            { op: 'create', kind: 'token', id: 'gc_new_post', value: post('gc_new_post', [yieldRule('stm_gc_new_post')]), note: 'test' },
            { op: 'create', kind: 'hallStar', id: 'gc_star', value: star(yieldRule('stm_gc_star')), note: 'test' }
        ]);
        expect(check.errors || []).not.toContainEqual(expect.stringMatching(/cut from the game/));
    });

    it('a delete of the effect carrying it is never refused', () => {
        const check = pack([{ op: 'delete', kind: 'effect', id: 'gc_grove_feller', fingerprint: 'fp:0123456789abcdef', note: 'test' }]);
        expect(check).toEqual({ ok: true });
    });
});

describe('a perk left with no rule is not shown', () => {
    beforeEach(() => {
        registerSkillPerks({ forestry: { perks: [{ level: 50, effectId: 'gc_live' }, { level: 99, effectId: 'gc_grove_feller' }] } });
    });

    it('the skill panel lists only the live perk, the level-up names none and nothing is next', () => {
        expect(skillPerkTable('forestry', 99).map(p => p.effectId)).toEqual(['gc_live']);
        expect(perksReachedBy('forestry', 98, 99)).toEqual([]);
        expect(skillPerkView('forestry', 60)).toEqual({ earned: [expect.objectContaining({ effectId: 'gc_live' })], next: [] });
    });

    it('a perk naming a missing effect still shows, by its id', () => {
        registerSkillPerks({ forestry: { perks: [{ level: 99, effectId: 'gc_not_there' }] } });
        expect(skillPerkTable('forestry', 99)).toEqual([expect.objectContaining({ effectId: 'gc_not_there', title: 'gc_not_there' })]);
    });
});

describe('a tree\'s cycle with the cut rule in reach equals one without', () => {
    /** A seeded `Math.random` that counts its draws. */
    function seeded() {
        const stream = { state: 7, draws: 0 };
        const next = () => {
            stream.draws++;
            stream.state = (stream.state + 0x6D2B79F5) | 0;
            let x = stream.state;
            x = Math.imul(x ^ (x >>> 15), x | 1);
            x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
            return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
        };
        return { stream, next };
    }

    /** The master works the Oak at `AT` until it falls, beside two touching Oaks; what the mat came to. */
    function felled(withCut) {
        registerSkillPerks({ forestry: { perks: withCut ? [{ level: 99, effectId: 'gc_grove_feller' }] : [] } });
        placeAt('gc_oak', AT.x, AT.y);
        placeAt('gc_oak', TOUCHING.x, TOUCHING.y);
        placeAt('gc_oak', OTHER_SIDE.x, OTHER_SIDE.y);
        placeAt(withCut ? 'gc_cut_post' : 'gc_plain_post', POST.x, POST.y);
        TileModifiers.rebuildAll();
        const { stream, next } = seeded();
        vi.spyOn(Math, 'random').mockImplementation(next);
        Orders.orderAt('master', AT);
        const worked = BoardState.tokens().find(tk => tk.x === AT.x && tk.y === AT.y);
        for (let ms = 0; ms < 20_000 && !Respawn.isResting(worked); ms += 100) BoardRunner.tick(100);
        BoardRunner.tick(100);
        vi.restoreAllMocks();
        return {
            here: typeAt(AT), touching: typeAt(TOUCHING), otherSide: typeAt(OTHER_SIDE),
            touchingCharges: BoardState.tokens().find(tk => tk.x === TOUCHING.x && tk.y === TOUCHING.y)?.usesRemaining,
            wood: count('fixture_oak_wood'), nests: count(NEST),
            xp: GameState.state.heroes[0].skills.forestry.xp, draws: stream.draws
        };
    }

    it('only the worked tree falls, and the drops, XP and draws are the same', () => {
        const withCut = felled(true);
        reset();
        const without = felled(false);
        expect(withCut).toEqual(without);
        expect(withCut).toMatchObject({ here: 'gc_oak_stump', touching: 'gc_oak', otherSide: 'gc_oak', touchingCharges: 5 });
        expect(withCut.wood).toBe(2 * 5);
    });
});
