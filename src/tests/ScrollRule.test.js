import { describe, it, expect, vi } from 'vitest';
import { makeStatement, KEYWORD } from '../systems/effects/statements.js';
import { drinkScrollFindings, givenKindsOf, SCROLL_RULE } from '../systems/core/scrollRule.js';
import { auditContent } from '../systems/core/ContentAudit.js';
import { validatePack } from '../../cms/src/engine/changePacks.js';
import { gameRuleFindings } from '../../cms/src/engine/ledgerReport.js';
import itemsJson from '../../data/items.json';
import effectsJson from '../../data/effects.json';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));

/**
 * Drinks are for the body, scrolls for the mind (owner 2026-12-02): a drink and a scroll never give
 * the same effect, and XP is a scroll's alone. The boot audit, the pack check and the ledger (the
 * pack gate) say so.
 */

const onWork = (effectId) => ({
    ...makeStatement(KEYWORD.APPLIES),
    when: { event: 'WORK_START', scope: 'self' },
    target: { role: 'actor' },
    payload: { effectId, scale: 1, durationMs: 0, forCycle: true, chance: 100 }
});
const provides = (type, value = 10) => ({ ...makeStatement(KEYWORD.PROVIDES), payload: { type, bucket: 'percentage', value }, to: null });

const effects = {
    fx_quick: { id: 'fx_quick', name: 'Quick', statements: [provides('WORK_TIME', -10)] },
    fx_lucky: { id: 'fx_lucky', name: 'Lucky', statements: [provides('LOOT_MULT')] },
    fx_wise: { id: 'fx_wise', name: 'Wise', statements: [provides('XP_BONUS')] },
    fx_drink_quick: { id: 'fx_drink_quick', name: 'Quick Drink', statements: [onWork('fx_quick')] },
    fx_drink_wise: { id: 'fx_drink_wise', name: 'Wise Drink', statements: [onWork('fx_wise')] },
    fx_scroll_wise: { id: 'fx_scroll_wise', name: 'Wise Scroll', statements: [onWork('fx_wise')] },
    fx_scroll_quick: { id: 'fx_scroll_quick', name: 'Quick Scroll', statements: [onWork('fx_quick')] },
    fx_scroll_lucky: { id: 'fx_scroll_lucky', name: 'Lucky Scroll', statements: [onWork('fx_lucky')] }
};
const item = (id, equipSlot, effectId) => ({ id, name: id, equipSlot, effects: [{ effectId }] });

describe('what an item gives', () => {
    it('reads the modifier kinds of its rules, through the effects they apply', () => {
        const kinds = givenKindsOf(effects.fx_drink_quick.statements, effects);
        expect([...kinds]).toEqual(['WORK_TIME']);
        expect([...givenKindsOf([provides('XP_BONUS')], effects)]).toEqual(['XP_BONUS']);
    });
});

describe('a drink and a scroll never give the same effect', () => {
    it('finds nothing when they give different kinds', () => {
        const items = { tea: item('tea', 'drink', 'fx_drink_quick'), sc: item('sc', 'scroll', 'fx_scroll_wise') };
        expect(drinkScrollFindings({ items, effects })).toEqual([]);
    });

    it('refuses a scroll giving what a drink gives, naming both', () => {
        const items = { tea: item('tea', 'drink', 'fx_drink_quick'), sc: item('sc', 'scroll', 'fx_scroll_quick') };
        const found = drinkScrollFindings({ items, effects });
        expect(found).toEqual([expect.objectContaining({ entityType: 'Item', entityId: 'sc', rule: SCROLL_RULE.SHARED })]);
        expect(found[0].message).toMatch(/Work Time|Speed/);
        expect(found[0].message).toMatch(/tea/);
    });

    it('counts work potions and elixirs as drinks', () => {
        const items = { pot: item('pot', 'consumable', 'fx_drink_quick'), sc: item('sc', 'scroll', 'fx_scroll_quick') };
        expect(drinkScrollFindings({ items, effects }).map(f => f.entityId)).toEqual(['sc']);
    });

    it('a drink giving XP is refused: XP is a scroll\'s alone', () => {
        const items = { ale: item('ale', 'drink', 'fx_drink_wise') };
        const found = drinkScrollFindings({ items, effects });
        expect(found).toEqual([expect.objectContaining({ entityId: 'ale', rule: SCROLL_RULE.XP_DRINK })]);
        expect(found[0].message).toMatch(/XP/);
    });
});

describe('the boot audit', () => {
    it('allows the shipped drinks that still give XP until the content pack lands, and finds no clash', () => {
        const lines = auditContent().filter(f => /XP is a scroll|never give the same effect/.test(f.what));
        expect(lines.length).toBeGreaterThan(0);
        expect(lines.every(f => f.what.startsWith('(allowed until the content pack lands)'))).toBe(true);
        expect(lines.some(f => f.where === 'Item "item_beer"')).toBe(true);
    });

    it('the shipped data has no scroll yet, and its XP drinks are the list the content pack moves', () => {
        const items = Object.fromEntries(Object.entries(itemsJson).map(([id, def]) => [id, { ...def, id: def.id || id }]));
        expect(Object.values(items).filter(i => i.equipSlot === 'scroll')).toEqual([]);
        const found = drinkScrollFindings({ items, effects: effectsJson });
        expect(found.every(f => f.rule === SCROLL_RULE.XP_DRINK)).toBe(true);
        expect(found.length).toBe(25);
    });
});

describe('the pack check refuses them', () => {
    const pack = (entries) => ({
        format: 'fantasy-guild-change-pack', version: 1, id: 'sc-test', createdAt: '2026-12-03T10:00:00Z',
        asked: 'scrolls', entries
    });
    const create = (kind, id, value) => ({ op: 'create', kind, id, value, note: 'test' });

    it('a pack bringing a drink and a scroll that share a kind', () => {
        const check = validatePack(pack([
            create('effect', 'fx_quick', effects.fx_quick),
            create('effect', 'fx_scroll_quick', effects.fx_scroll_quick),
            create('effect', 'fx_drink_quick', effects.fx_drink_quick),
            create('item', 'tea', item('tea', 'drink', 'fx_drink_quick')),
            create('item', 'sc', item('sc', 'scroll', 'fx_scroll_quick'))
        ]));
        expect(check.ok).toBe(false);
        expect(check.errors.join('\n')).toMatch(/Entry 5 \(sc\).*never give the same effect/);
    });

    it('a pack bringing a drink that gives XP', () => {
        const check = validatePack(pack([
            create('effect', 'fx_wise', effects.fx_wise),
            create('effect', 'fx_drink_wise', effects.fx_drink_wise),
            create('item', 'ale', item('ale', 'drink', 'fx_drink_wise'))
        ]));
        expect(check.ok).toBe(false);
        expect(check.errors.join('\n')).toMatch(/Entry 3 \(ale\).*XP/);
    });

    it('passes a scroll giving XP beside a drink giving Speed', () => {
        const check = validatePack(pack([
            create('effect', 'fx_quick', effects.fx_quick),
            create('effect', 'fx_wise', effects.fx_wise),
            create('effect', 'fx_drink_quick', effects.fx_drink_quick),
            create('effect', 'fx_scroll_wise', effects.fx_scroll_wise),
            create('item', 'tea', item('tea', 'drink', 'fx_drink_quick')),
            create('item', 'sc', item('sc', 'scroll', 'fx_scroll_wise'))
        ]));
        expect(check).toEqual({ ok: true });
    });

    it('the ledger blocks both against the whole workspace (the pack gate adds what a pack adds)', () => {
        const state = {
            effects,
            items: {
                tea: item('tea', 'drink', 'fx_drink_quick'),
                sc: item('sc', 'scroll', 'fx_scroll_quick'),
                ale: item('ale', 'drink', 'fx_drink_wise')
            }
        };
        const found = gameRuleFindings(state).filter(f => /never give the same effect|XP is a scroll/.test(f.message));
        expect(found.map(f => [f.key, f.severity]).sort()).toEqual([['item:ale', 'block'], ['item:sc', 'block']]);
    });
});
