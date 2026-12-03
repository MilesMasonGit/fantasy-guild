import { describe, it, expect } from 'vitest';
import { REST_RULE, restRuleCharges, restRuleBusyShare } from '../../cms/src/engine/balanceRules.js';

/** BALANCE_RULES section 2 (owner, 2026-11-26): a node gives about 15 s of work and is back in about a minute. */
describe('the rest rule', () => {
    it('is 15 s of work and a minute back, held once', () => {
        expect(REST_RULE).toEqual({ workMs: 15000, restMs: 60000 });
        expect(Object.isFrozen(REST_RULE)).toBe(true);
    });

    it('gives a gathering Token the charges that make about 15 s of work at its cycle, a whole number, 1 at least', () => {
        // 15 / 6 = 2.5, which rounds up.
        expect(restRuleCharges(6000)).toBe(3);
        expect(restRuleCharges(6400)).toBe(2);
        expect(restRuleCharges(3000)).toBe(5);
        expect(restRuleCharges(15000)).toBe(1);
        expect(restRuleCharges(20000)).toBe(1);
        expect(restRuleCharges(0)).toBe(1);
    });

    it('keeps a lone hero at one node busy about a fifth of the time, so a camp needs 4 or 5 nodes', () => {
        expect(restRuleBusyShare()).toBeCloseTo(0.2, 9);
        expect(1 / restRuleBusyShare()).toBe(5);
    });
});
