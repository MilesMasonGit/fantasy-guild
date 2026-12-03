import { describe, it, expect } from 'vitest';
import './fixtures/testTokens.js';
import { registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { auditContent } from '../systems/core/ContentAudit.js';
import { gameRuleFindings } from '../../cms/src/engine/ledgerReport.js';
import { auditConnectivity } from '../../cms/src/engine/connectivityAuditor.js';
import { fightReachFindings, lentSide } from '../../cms/src/utils/constants.js';
import { tokenKey, itemKey } from '../systems/progression/ledger/engine.js';

/**
 * The checks on a building's fight rules: the game's boot audit, the CMS's data integrity tab and
 * the ledger's game-rule findings (which the pack check blocks on) read one rule
 * (`core/fightReachRule.js`), so they name the same things in the same words.
 */

const rule = (id, payload) => ({ id, keyword: 'provides', to: { mode: 'all' }, payload });
const building = (id, ...statements) => ({
    id, name: id, tokenType: 'buff', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_occult', statements
});

const UNSIDED = building('frc_unsided_tower', rule('stm_frc_unsided', { type: 'DAMAGE', bucket: 'percentage', value: 0.05 }));
const SIDED = building('frc_guard_tower', rule('stm_frc_sided', { type: 'DAMAGE', bucket: 'percentage', value: 0.05, side: 'hero' }));
const SIDED_EFFECT = { id: 'frc_eff_sided', name: 'Sided Damage', statements: [rule('stm_frc_eff', { type: 'DAMAGE', bucket: 'percentage', value: 0.05, side: 'hero' })] };
const SWORD = { id: 'frc_sword', name: 'Sided Sword', type: 'weapon', equipSlot: 'hand', effects: [{ effectId: 'frc_eff_sided' }] };

registerTokenTypes({ frc_unsided_tower: UNSIDED, frc_guard_tower: SIDED });

describe('the boot audit', () => {
    it('names a building\'s combat rule with no side, and not one with a side', () => {
        const found = auditContent();
        const of = (id) => found.filter(f => f.where === `Token "${id}"`).map(f => f.what).join(' ');
        expect(of('frc_unsided_tower')).toMatch(/Damage rule with no side/);
        expect(of('frc_guard_tower')).not.toMatch(/Damage/);
    });
});

describe('the CMS', () => {
    const workspace = () => ({
        tokens: { frc_unsided_tower: UNSIDED, frc_guard_tower: SIDED },
        items: { frc_sword: SWORD },
        effects: { frc_eff_sided: SIDED_EFFECT },
        recipePools: {}
    });

    it('re-exports the rule', () => {
        expect(typeof fightReachFindings).toBe('function');
        expect(lentSide({ type: 'DAMAGE', side: 'hero' })).toBe('hero');
    });

    it('the ledger blocks a building\'s combat rule with no side and warns of a side on an item', () => {
        const found = gameRuleFindings(workspace());
        const at = (key) => found.filter(f => f.key === key);
        expect(at(tokenKey('frc_unsided_tower')).map(f => f.severity)).toEqual(['block']);
        expect(at(tokenKey('frc_guard_tower'))).toEqual([]);
        expect(at(itemKey('frc_sword')).map(f => f.severity)).toEqual(['warn']);
    });

    it('the data integrity tab names the same, Critical and Warning', () => {
        const issues = auditConnectivity(workspace()).filter(i => /side/.test(i.details));
        const of = (id) => issues.filter(i => i.entityId === id).map(i => i.severity);
        expect(of('frc_unsided_tower')).toEqual(['Critical']);
        expect(of('frc_guard_tower')).toEqual([]);
        expect(of('frc_sword')).toEqual(['Warning']);
    });
});
