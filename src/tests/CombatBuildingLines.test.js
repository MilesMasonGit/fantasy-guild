import { describe, it, expect } from 'vitest';
import './fixtures/testTokens.js';
import { renderStatement } from '../systems/effects/statementText.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { getPaletteEntry } from '../config/registries/modifierPalette.js';
import { effectTag } from '../config/registries/effectWords.js';
import { slotsOf } from '../../cms/src/engine/ledger/statementSlots.js';

/**
 * A combat building's effect lines say who they change and that it is in reach (TERMS: buildings
 * say "in reach"), and drop the "(on an item, …)" tail a reachless combat rule keeps. Drafted from
 * the design note for the writer, who owns the final words.
 */

const provides = (payload, extra = {}) => ({ id: 'stm_line', keyword: KEYWORD.PROVIDES, to: { mode: 'all' }, payload, ...extra });
const line = (payload, names, extra) => renderStatement(provides(payload, extra), names);

describe('a building\'s fight rule names its side and its reach', () => {
    it('the hero side', () => {
        expect(line({ type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.05, side: 'hero' }))
            .toBe('Increases damage of heroes fighting in reach by 5%.');
        expect(line({ type: EFFECT_TYPES.CRIT_CHANCE, bucket: 'flat', value: 3, side: 'hero' }))
            .toBe('Increases chance to crit of heroes fighting in reach by 3 points.');
        expect(line({ type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.05, category: 'melee', side: 'hero' }))
            .toBe('Increases damage of heroes fighting in reach by 5% for Melee fighters.');
        expect(line({ type: EFFECT_TYPES.KILL_HEAL, bucket: 'flat', value: 2, side: 'hero' }))
            .toBe('Heroes fighting in reach heal 2 health on each defeat.');
    });

    it('the enemy side', () => {
        expect(line({ type: EFFECT_TYPES.SWING_TIME, bucket: 'percentage', value: 0.1, side: 'enemy' }))
            .toBe('Increases time between attacks of enemies in reach by 10%.');
        expect(line({ type: EFFECT_TYPES.SUNDER, bucket: 'flat', value: 5, side: 'enemy' }))
            .toBe('Decreases each resistance of enemies in reach by 5, never below 0.');
        expect(line({ type: EFFECT_TYPES.TYPE_RESIST, bucket: 'flat', value: -25, category: 'fire', side: 'enemy' }))
            .toBe('Increases Fire damage enemies in reach take by 25%.');
    });

    it('here, and anywhere on the mat, by its reach', () => {
        expect(line({ type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.05, side: 'hero' }, undefined, { reach: 'board' }))
            .toBe('Increases damage of heroes fighting anywhere on the mat by 5%.');
    });

    it('a reachless combat rule keeps its tail; on an item the side is not said', () => {
        expect(line({ type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.05 }))
            .toBe('Increases the hero\'s damage by 5% (on an item, for the hero who has it; on an enemy, for the hero fighting it).');
        expect(line({ type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.05, side: 'hero' }, { carried: true }))
            .toBe('Increases the hero\'s damage by 5%.');
    });
});

describe('Regen and the eat point, from a building', () => {
    it('a Healer\'s Tent', () => {
        expect(line({ type: EFFECT_TYPES.HP_REGEN, bucket: 'percentage', value: 0.1 }))
            .toBe('Increases healing outside fights of heroes in reach by 10%.');
        // Gear's, and a star's (the whole mat), read as before.
        expect(line({ type: EFFECT_TYPES.HP_REGEN, bucket: 'percentage', value: 0.1 }, { carried: true }))
            .toBe('Increases the hero\'s healing outside fights by 10%.');
        expect(line({ type: EFFECT_TYPES.HP_REGEN, bucket: 'percentage', value: 0.1 }, undefined, { reach: 'board' }))
            .toBe('Increases the hero\'s healing outside fights by 10%.');
    });

    it('a Tavern, gear and a star', () => {
        expect(line({ type: EFFECT_TYPES.EAT_THRESHOLD, bucket: 'flat', value: 5 }))
            .toBe('Heroes in reach eat Food 5 points sooner (below 30% HP).');
        expect(line({ type: EFFECT_TYPES.EAT_THRESHOLD, bucket: 'flat', value: -5 }))
            .toBe('Heroes in reach eat Food 5 points later (below 20% HP).');
        expect(line({ type: EFFECT_TYPES.EAT_THRESHOLD, bucket: 'flat', value: 5 }, { carried: true }))
            .toBe('Hero eats Food 5 points sooner.');
        expect(line({ type: EFFECT_TYPES.EAT_THRESHOLD, bucket: 'flat', value: 5 }, undefined, { reach: 'board' }))
            .toBe('Every hero eats Food 5 points sooner (below 30% HP).');
    });

    it('an Archery Range: the style XP line as it was', () => {
        expect(line({ type: EFFECT_TYPES.XP_BONUS, bucket: 'percentage', value: 0.1, category: 'ranged' }))
            .toBe('Increases Ranged XP per defeat by 10% in reach.');
    });
});

describe('badges: what slows an enemy is good for the player', () => {
    const swing = getPaletteEntry(EFFECT_TYPES.SWING_TIME);
    it('a Barricade\'s slower enemy is not drawn against', () => {
        expect(effectTag(swing, { type: EFFECT_TYPES.SWING_TIME, bucket: 'percentage', value: 0.1, side: 'enemy' }).against).toBe(false);
        expect(effectTag(swing, { type: EFFECT_TYPES.SWING_TIME, bucket: 'percentage', value: 0.1 }).against).toBe(true);
    });

    it('a Spike Pit\'s Sunder on enemies is good; a Guard Tower\'s damage on heroes is good', () => {
        const sunder = getPaletteEntry(EFFECT_TYPES.SUNDER);
        expect(effectTag(sunder, { type: EFFECT_TYPES.SUNDER, bucket: 'flat', value: 5, side: 'enemy' }).against).toBe(false);
        const damage = getPaletteEntry(EFFECT_TYPES.DAMAGE);
        expect(effectTag(damage, { type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.05, side: 'hero' }).against).toBe(false);
        expect(effectTag(damage, { type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.05, side: 'enemy' }).against).toBe(true);
    });

    it('a zero is never drawn against', () => {
        expect(effectTag(swing, { type: EFFECT_TYPES.SWING_TIME, bucket: 'percentage', value: 0, side: 'enemy' }).against).toBe(false);
    });
});

describe('the editor\'s "who it changes" slot', () => {
    const sideSlot = (payload, ctx) => slotsOf(provides(payload), ctx).find(s => s.id === 'side');

    it('a building\'s combat rule offers the hero side, and the enemy side where an enemy reads the row', () => {
        const damage = sideSlot({ type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.05 }, { onToken: true });
        expect(damage.options.map(o => o.id)).toEqual(['', 'hero', 'enemy']);
        const heal = sideSlot({ type: EFFECT_TYPES.KILL_HEAL, bucket: 'flat', value: 2 }, { onToken: true });
        expect(heal.options.map(o => o.id)).toEqual(['', 'hero']);
    });

    it('not offered on an item, an enemy, or a row no fight reads; kept where one is set, to clear it', () => {
        expect(sideSlot({ type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.05 }, { carried: true })).toBeUndefined();
        expect(sideSlot({ type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.05 }, { onToken: true, enemyHeld: true })).toBeUndefined();
        expect(sideSlot({ type: EFFECT_TYPES.YIELD, bucket: 'percentage', value: 0.05 }, { onToken: true })).toBeUndefined();
        expect(sideSlot({ type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.05, side: 'hero' }, { carried: true })).toBeDefined();
    });

    it('picking it writes the side; the enemy side clears a style and hides the style picker', () => {
        const slot = sideSlot({ type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.05, category: 'melee' }, { onToken: true });
        expect(slot.patch('hero').payload).toMatchObject({ side: 'hero', category: 'melee' });
        const enemy = slot.patch('enemy').payload;
        expect(enemy.side).toBe('enemy');
        expect(enemy.category).toBeUndefined();
        expect(slot.patch('').payload.side).toBeUndefined();
        const slots = slotsOf(provides({ type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.05, side: 'enemy' }), { onToken: true });
        expect(slots.find(s => s.id === 'category')).toBeUndefined();
    });
});
