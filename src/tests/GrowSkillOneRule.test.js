import { describe, it, expect } from 'vitest';
import { growSkillOf } from '../systems/board/growSkill.js';
import { TARGET_CATEGORIES } from '../systems/effects/constants.js';
import { writeBoostPack } from '../../cms/src/engine/boostPack.js';

/**
 * Which Tokens a Grow Time rule narrowed to a skill reaches is one rule, the engine's
 * (`TileModifiers.growTimeOf`): a Token's own work skill, else the first down its `grows` chain, else
 * every skill. The ledger and the CMS's boost pack read the same function, so the pack sizes a rule
 * by the Tokens the game lets it reach: a Sapling counts for a Forestry rule, a rule on every skill
 * reaches every grower, and a Token's camp or what it regrows into adds nothing the game does not.
 */

const live = { status: 'live', tier: 0 };
const growTime = (category) => ({
    keyword: 'provides', to: { mode: 'all', value: '' }, when: null,
    payload: { type: 'GROW_TIME', bucket: 'percentage', value: -0.2, ...(category ? { category } : {}) }
});
const building = (id) => ({ id, name: id, tokenType: 'buff', tags: [], effects: [{ effectId: 'eff_grow', scale: 1 }], plan: live });

/** What the pack makes of one narrowed Grow Time rule on a building, in a world of `tokens`. */
function packOf(category, tokens) {
    const workspace = {
        items: {},
        tokens: { token_yard: building('token_yard'), ...tokens },
        effects: { eff_grow: { id: 'eff_grow', name: 'Grow', statements: [growTime(category)] } }
    };
    const result = writeBoostPack(workspace, { id: 'grow-skill', createdAt: '2026-12-14T00:00:00.000Z' });
    return { filled: result.filled.find(f => f.id === 'eff_grow'), unclear: result.unclear.find(u => u.id === 'eff_grow') };
}

describe('the skill a growing Token\'s Grow Time narrows to', () => {
    const defs = {
        tree: { id: 'tree', config: { skill: 'forestry' } },
        sapling: { id: 'sapling', grows: { into: 'tree', afterMs: 1000 } },
        seed: { id: 'seed', grows: { into: 'sapling', afterMs: 1000 } },
        stone: { id: 'stone' },
        blank: { id: 'blank', config: { skill: '  ' }, grows: { into: 'tree' } },
        loopA: { id: 'loopA', grows: { into: 'loopB' } },
        loopB: { id: 'loopB', grows: { into: 'loopA' } }
    };
    const defOf = (id) => defs[id] || null;

    it('is its own work skill, else the first down its grows chain, else every skill', () => {
        expect(growSkillOf(defs.tree, defOf)).toBe('forestry');
        expect(growSkillOf(defs.sapling, defOf)).toBe('forestry');
        expect(growSkillOf(defs.seed, defOf)).toBe('forestry');
        expect(growSkillOf(defs.blank, defOf)).toBe('forestry');
        expect(growSkillOf(defs.stone, defOf)).toBe(TARGET_CATEGORIES.ALL);
        expect(growSkillOf(null, defOf)).toBe(TARGET_CATEGORIES.ALL);
    });

    it('a chain that loops ends at every skill', () => {
        expect(growSkillOf(defs.loopA, defOf)).toBe(TARGET_CATEGORIES.ALL);
    });
});

describe('the boost pack reaches what the game reaches', () => {
    it('a Forestry rule reaches a Sapling, which grows into a Forestry Tree', () => {
        const { filled, unclear } = packOf('forestry', {
            token_oak: { id: 'token_oak', name: 'Oak', tokenType: 'resource', tags: [], config: { skill: 'forestry' }, plan: live },
            token_sapling: { id: 'token_sapling', name: 'Sapling', tokenType: 'resource', tags: [], grows: { into: 'token_oak', afterMs: 60000 }, plan: live }
        });
        expect(unclear).toBeUndefined();
        expect(filled?.to).toBe(-0.1);
    });

    it('a rule on every skill reaches a Field', () => {
        const { filled, unclear } = packOf(TARGET_CATEGORIES.ALL, {
            token_field: { id: 'token_field', name: 'Field', tokenType: 'station', tags: ['Field'], config: { skill: 'farming' }, field: { crops: [] }, plan: live }
        });
        expect(unclear).toBeUndefined();
        expect(filled?.to).toBe(-0.05);
    });

    it('a Mining rule does not reach a Token with no skill of its own because what it regrows into mines', () => {
        const { filled, unclear } = packOf('mining', {
            token_vein: { id: 'token_vein', name: 'Vein', tokenType: 'resource', tags: [], config: { skill: 'mining' }, plan: live },
            token_rubble: { id: 'token_rubble', name: 'Rubble', tokenType: 'resource', tags: [], respawn: { mode: 'regrow', into: 'token_vein' }, plan: live }
        });
        expect(filled).toBeUndefined();
        expect(unclear?.reason).toMatch(/reaching no Field and no resting Token/);
    });
});
