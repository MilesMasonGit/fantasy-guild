import { describe, it, expect, vi } from 'vitest';
import { makeStatement, KEYWORD } from '../systems/effects/statements.js';
import { drinkScrollFindings, givenKindsOf, SCROLL_RULE } from '../systems/core/scrollRule.js';
import { auditContent } from '../systems/core/ContentAudit.js';
import { validatePack } from '../../cms/src/engine/changePacks.js';
import { gameRuleFindings } from '../../cms/src/engine/ledgerReport.js';
import itemsJson from '../../data/items.json';
import effectsJson from '../../data/effects.json';

vi.mock('../systems/core/NotificationSystem.js', () => import('./fixtures/mocks/notificationSystem.js'));

/**
 * A drink and a scroll never give the same effect, and a scroll never gives XP (a drink may). The
 * boot audit, the pack check and the ledger (the pack gate) say so.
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
        const items = { tea: item('tea', 'drink', 'fx_drink_quick'), sc: item('sc', 'scroll', 'fx_scroll_lucky') };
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

    it('a drink giving XP is fine', () => {
        const items = { ale: item('ale', 'drink', 'fx_drink_wise'), sc: item('sc', 'scroll', 'fx_scroll_lucky') };
        expect(drinkScrollFindings({ items, effects })).toEqual([]);
    });

    it('a scroll giving XP is refused, said on the scroll', () => {
        const items = { tea: item('tea', 'drink', 'fx_drink_quick'), sc: item('sc', 'scroll', 'fx_scroll_wise') };
        const found = drinkScrollFindings({ items, effects });
        expect(found).toEqual([expect.objectContaining({ entityType: 'Item', entityId: 'sc', rule: SCROLL_RULE.XP_SCROLL })]);
        expect(found[0].message).toMatch(/scrolls never give XP/);
    });

    it('a scroll giving XP beside a drink giving XP is one finding, on the scroll', () => {
        const items = { ale: item('ale', 'drink', 'fx_drink_wise'), sc: item('sc', 'scroll', 'fx_scroll_wise') };
        const found = drinkScrollFindings({ items, effects });
        expect(found).toEqual([expect.objectContaining({ entityId: 'sc', rule: SCROLL_RULE.XP_SCROLL })]);
    });
});

describe('the boot audit', () => {
    it('finds nothing in the shipped data', () => {
        expect(auditContent().filter(f => /scrolls never give XP|never give the same effect/.test(f.what))).toEqual([]);
    });

    it('the shipped drinks and scrolls break neither rule', () => {
        const items = Object.fromEntries(Object.entries(itemsJson).map(([id, def]) => [id, { ...def, id: def.id || id }]));
        expect(drinkScrollFindings({ items, effects: effectsJson })).toEqual([]);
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

    it('a pack bringing a scroll that gives XP', () => {
        const check = validatePack(pack([
            create('effect', 'fx_wise', effects.fx_wise),
            create('effect', 'fx_scroll_wise', effects.fx_scroll_wise),
            create('item', 'sc', item('sc', 'scroll', 'fx_scroll_wise'))
        ]));
        expect(check.ok).toBe(false);
        expect(check.errors.join('\n')).toMatch(/Entry 3 \(sc\).*scrolls never give XP/);
    });

    it('passes a drink giving XP beside a scroll giving Rare Loot', () => {
        const check = validatePack(pack([
            create('effect', 'fx_lucky', effects.fx_lucky),
            create('effect', 'fx_wise', effects.fx_wise),
            create('effect', 'fx_drink_wise', effects.fx_drink_wise),
            create('effect', 'fx_scroll_lucky', effects.fx_scroll_lucky),
            create('item', 'ale', item('ale', 'drink', 'fx_drink_wise')),
            create('item', 'sc', item('sc', 'scroll', 'fx_scroll_lucky'))
        ]));
        expect(check).toEqual({ ok: true });
    });

    it('the ledger blocks both against the whole workspace (the pack gate adds what a pack adds)', () => {
        const state = {
            effects,
            items: {
                tea: item('tea', 'drink', 'fx_drink_quick'),
                sc: item('sc', 'scroll', 'fx_scroll_quick'),
                ale: item('ale', 'drink', 'fx_drink_wise'),
                wise: item('wise', 'scroll', 'fx_scroll_wise')
            }
        };
        const found = gameRuleFindings(state).filter(f => /never give the same effect|scrolls never give XP/.test(f.message));
        expect(found.map(f => [f.key, f.severity]).sort()).toEqual([['item:sc', 'block'], ['item:wise', 'block']]);
        expect(found.find(f => f.key === 'item:wise').message).toMatch(/scrolls never give XP/);
    });
});
