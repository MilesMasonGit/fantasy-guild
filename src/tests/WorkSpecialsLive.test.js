import { describe, it, expect, vi } from 'vitest';
import './fixtures/testTokens.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { getPaletteEntry } from '../config/registries/modifierPalette.js';
import { KEYWORD, makeStatement, paletteForKeyword } from '../systems/effects/statements.js';
import { specialsFindings, SPECIALS_RULE } from '../systems/core/specialsRule.js';
import { validatePack } from '../../cms/src/engine/changePacks.js';
import { buildRateBook } from '../../cms/src/engine/ledger/rates.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));

/**
 * ⭐ The work specials are live (brief 1130 S2): their readers are built, so the six rows lose
 * `pending`. The editor offers them on an item (never on a Token: a hero holds them), content giving
 * one is no longer refused, and the CMS ledger names a setup reaching one of the five it does not
 * rate (Swift Feet is walking, which no rate reads).
 */

const WORK = ['OVERREACH', 'TRANSMUTE', 'REFINE', 'GOLDEN_TOUCH', 'TREASURE_FIND', 'WALK_SPEED'];
const UNRATED = ['OVERREACH', 'TRANSMUTE', 'REFINE', 'GOLDEN_TOUCH', 'TREASURE_FIND'];
const provides = (type, value, extra = {}) => ({ ...makeStatement(KEYWORD.PROVIDES), payload: { type, bucket: 'flat', value, ...extra }, to: null });

describe('⭐ the six work rows are live', () => {
    it('none is pending, and the editor offers each on an item but not on a Token', () => {
        const onItem = paletteForKeyword(KEYWORD.PROVIDES, undefined, { onToken: false }).map(e => e.type);
        const onToken = paletteForKeyword(KEYWORD.PROVIDES, undefined, { onToken: true }).map(e => e.type);
        for (const type of WORK) {
            expect(getPaletteEntry(type).pending, type).toBeUndefined();
            expect(onItem, type).toContain(type);
            expect(onToken, type).not.toContain(type);
        }
    });

    it('content giving one is no longer refused, by the rule or the pack check', () => {
        const effects = Object.fromEntries(WORK.map(type => [`wl_${type}`, { id: `wl_${type}`, name: type, statements: [provides(type, 5, type === 'WALK_SPEED' ? {} : { category: 'mining' })] }]));
        expect(specialsFindings({ effects }).filter(f => f.rule === SPECIALS_RULE.PENDING)).toEqual([]);
        const check = validatePack({
            format: 'fantasy-guild-change-pack', version: 1, id: 'wl-live', createdAt: '2026-12-04T10:00:00Z', asked: 'specials',
            entries: Object.values(effects).map(value => ({ op: 'create', kind: 'effect', id: value.id, value, note: 'test' }))
        });
        expect(check).toEqual({ ok: true });
    });
});

describe('⭐ the CMS ledger names the five it does not rate', () => {
    const work = {
        id: 'wl_work', name: 'wl_work', tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature', requiresHero: true,
        config: { skill: 'mining', skillRequired: 1, cycleTimeMs: 1000, xp: 1, inputs: [], outputs: [{ itemId: 'wl_ore', chance: 100, minQty: 1, maxQty: 1 }] }
    };
    const building = (type) => ({
        id: 'wl_support', name: 'wl_support', tokenType: 'buff', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature', requiresHero: false,
        statements: [{ ...provides(type, 5, { category: 'mining' }), id: `stm_wl_${type}` }]
    });

    it.each(UNRATED)('%s reaching the work is listed as unmodelled, not dropped', (type) => {
        const book = buildRateBook({
            tokens: { wl_work: work, wl_support: building(type) },
            items: { wl_ore: { id: 'wl_ore', name: 'Ore', type: 'material', stackable: true, equipSlot: '' } },
            recipes: [], effects: {}, starterCamp: { tokens: [] }
        });
        const rate = book.rateOf({ token: 'wl_work' }, { supports: ['wl_support'] });
        expect(rate.unmodelled).toContainEqual(expect.objectContaining({ source: 'wl_support', what: EFFECT_TYPES[type] }));
    });
});
