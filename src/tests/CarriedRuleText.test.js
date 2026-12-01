import { describe, it, expect } from 'vitest';
import { renderStatement, rulesLinesOf } from '../systems/effects/statementText.js';
import { slotsOf } from '../../cms/src/engine/ledger/statementSlots.js';
import { KEYWORD, makeStatement } from '../systems/effects/statements.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { perkLines } from '../ui/components/dock/heroPerks.js';

/**
 * A rule a hero carries (an item's, a perk's) reaches its hero and the work or fight they are doing,
 * never the Tokens around them, so its sentence and its moment picker say so. The same statement on
 * a Token keeps the Token's words: a library effect can be on both.
 */

const carried = { carried: true, effect: (id) => ({ fx_valor: 'Valor', fx_poison: 'Poison' })[id] || id, item: (id) => ({ item_nest: 'Bird Nest' })[id] || id };
const S = (keyword, extra = {}) => ({ ...makeStatement(keyword), ...extra });
const provides = (type, bucket, value, category) =>
    S(KEYWORD.PROVIDES, { payload: { type, bucket, value, ...(category ? { category } : {}) } });

describe('a carried rule reads as the hero\'s and names its skill', () => {
    it.each([
        ['LOOT_MULT', 'flat', 5, 'mining', 'A 5% chance a Mining cycle gives all its loot twice.'],
        ['LOOT_MULT', 'flat', 5, undefined, 'A 5% chance a cycle gives all its loot twice.'],
        ['FAIL_CHANCE', 'flat', -10, 'cooking', 'Decreases the chance a Cooking cycle gives nothing by 10 points.'],
        ['XP_BONUS', 'percentage', 0.1, 'smithing', 'Increases XP from Smithing tasks by 10%.'],
        ['XP_BONUS', 'percentage', 0.1, 'melee', 'Increases Melee XP per defeat by 10%.'],
        ['WORK_TIME', 'percentage', -0.05, 'mining', 'Reduces Mining cycle time by 5%.'],
        ['YIELD', 'percentage', 0.25, 'fishing', 'Increases Fishing node loot by 25% per cycle.'],
        ['DODGE', 'flat', 3, undefined, 'Increases the chance attacks on the hero miss by 3 points.']
    ])('%s %s %s at %s', (type, bucket, value, skill, sentence) => {
        expect(renderStatement(provides(type, bucket, value, skill), carried)).toBe(sentence);
    });

    it('a fight-start rule says the hero\'s fight, and lands on the hero', () => {
        const rule = S(KEYWORD.APPLIES, {
            when: { event: 'COMBAT_ENGAGED', scope: 'self' },
            payload: { effectId: 'fx_valor', forFight: true, chance: 100 }
        });
        expect(renderStatement(rule, carried)).toBe('When this hero\'s fight starts: applies Valor to the hero for the fight.');
    });

    it('a work-start rule says the hero\'s work', () => {
        const rule = S(KEYWORD.APPLIES, {
            when: { event: 'CYCLE_START', scope: 'nearby' },
            payload: { effectId: 'fx_valor', forCycle: true, chance: 100 }
        });
        expect(renderStatement(rule, carried)).toBe('When this hero starts work: applies Valor to the hero for the cycle.');
    });

    it('⚠️ a role still names its role, and a fight moment with none still reaches the heroes it does reach', () => {
        const atEnemy = S(KEYWORD.APPLIES, {
            when: { event: 'FIGHT_HIT', scope: 'self' }, target: { role: 'opponent' },
            payload: { effectId: 'fx_poison', chance: 100 }
        });
        expect(renderStatement(atEnemy, carried)).toBe('On Hit: applies Poison to the enemy.');
        const aroundEnemy = S(KEYWORD.APPLIES, {
            when: { event: 'FIGHT_HIT', scope: 'self' },
            payload: { effectId: 'fx_poison', chance: 100 }
        });
        expect(renderStatement(aroundEnemy, carried)).toContain('heroes on');
    });

    it('a grant lands with the hero, at its moment or when they finish work', () => {
        const standing = S(KEYWORD.GRANTS, { payload: { itemId: 'item_nest', quantity: 1, chance: 5 } });
        expect(renderStatement(standing, carried)).toBe('A 5% chance a cycle also gives 1 Bird Nest.');
        const atMoment = { ...standing, when: { event: 'COMBAT_ENGAGED', scope: 'self' } };
        expect(renderStatement(atMoment, carried)).toBe('When this hero\'s fight starts: grants 1 Bird Nest to the hero, 5% of the time.');
    });

    it('⚠️ the same rule on a Token keeps the Token\'s words', () => {
        expect(renderStatement(provides('LOOT_MULT', 'flat', 5, 'mining'))).toBe('A 5% chance a Mining cycle in reach gives all its loot twice.');
        const rule = S(KEYWORD.APPLIES, {
            when: { event: 'COMBAT_ENGAGED', scope: 'nearby' },
            payload: { effectId: 'fx_valor', forFight: true, chance: 100 }
        });
        expect(renderStatement(rule, { effect: carried.effect })).toBe("On Neighbour's Fight: applies Valor to heroes on nearby Tokens for the fight.");
    });

    it('a whole effect reads the same way through rulesLinesOf', () => {
        expect(rulesLinesOf({ statements: [provides('LOOT_MULT', 'flat', 5, 'mining')] }, carried))
            .toEqual(['A 5% chance a Mining cycle gives all its loot twice.']);
    });
});

describe('the moment picker of a carried rule', () => {
    const momentLabel = (ctx, id) => slotsOf(S(KEYWORD.APPLIES), ctx).find(s => s.id === 'moment').options.find(o => o.id === id).label;

    it('words the moment as the hero hears it', () => {
        expect(momentLabel({ carried: true }, 'COMBAT_ENGAGED')).toBe('When this hero\'s fight starts');
        expect(momentLabel({ carried: true }, 'CYCLE_START')).toBe('When this hero starts work');
    });

    it('⚠️ a Token\'s picker keeps its tags', () => {
        expect(momentLabel({}, 'COMBAT_ENGAGED')).toBe("On Neighbour's Fight");
        expect(momentLabel({}, 'CYCLE_START')).toBe("On Neighbour's Start");
    });
});

describe('a perk with a moment on the hero sheet', () => {
    it('reads as the hero\'s', () => {
        registerEffects({
            crt_valor_perk: {
                id: 'crt_valor_perk', name: 'Valor Perk',
                statements: [S(KEYWORD.APPLIES, {
                    id: 'stm_crt_valor', when: { event: 'COMBAT_ENGAGED', scope: 'self' },
                    payload: { effectId: 'crt_valor_perk', forFight: true, chance: 100 }
                })]
            }
        });
        expect(perkLines({ effectId: 'crt_valor_perk', scale: 1 })[0]).toMatch(/^When this hero's fight starts: applies .* to the hero for the fight\.$/);
    });
});

describe('a count reads after its verb', () => {
    it.each([
        ['CROP_LOAD', 1, 'Fields in reach can be harvested 1 more time before depleting.'],
        ['CROP_LOAD', -1, 'Fields in reach can be harvested 1 fewer time before depleting.'],
        ['CROP_LOAD', 2, 'Fields in reach can be harvested 2 more times before depleting.'],
        ['CATCH_WEIGHT', 1, 'Increases how often any fish bites by 1 in reach.'],
        ['CATCH_WEIGHT', -1, 'Decreases how often any fish bites by 1 in reach.']
    ])('%s at %s', (type, value, sentence) => {
        expect(renderStatement(provides(type, 'flat', value))).toBe(sentence);
    });

    it('a percentage reads as one', () => {
        expect(renderStatement(provides('CROP_LOAD', 'percentage', 1))).toBe('Fields in reach can be harvested 100% more times before depleting.');
    });

    it('Sunder says its number', () => {
        expect(renderStatement(provides('SUNDER', 'flat', 1), carried)).toBe('Decreases each of the target\'s resistances by 1, never below 0.');
        expect(renderStatement(provides('SUNDER', 'flat', 2), carried)).toBe('Decreases each of the target\'s resistances by 2, never below 0.');
    });
});
