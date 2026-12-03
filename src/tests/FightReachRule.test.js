import { describe, it, expect } from 'vitest';
import { EFFECT_TYPES, FIGHT_SIDE } from '../systems/effects/constants.js';
import { SIDE } from '../systems/combat/FightHooks.js';
import { MODIFIER_PALETTE, getPaletteEntry, readsOnSide } from '../config/registries/modifierPalette.js';
import { lentSide, fightReachFindings } from '../systems/core/fightReachRule.js';

/**
 * A building's fight rule says which side of a fight in its reach it changes (`side` in its
 * payload): heroes fighting an enemy standing there, or the enemies standing there. The palette
 * says which sides read each combat row, and one rule decides what the game copies and what the
 * checks refuse.
 */

const provides = (payload, extra = {}) => ({ id: `stm_${payload.type}_${payload.side || 'none'}`, keyword: 'provides', payload, to: { mode: 'all' }, ...extra });
const building = (id, ...statements) => ({ id, name: id, tokenType: 'building', statements });
const enemy = (id, ...statements) => ({ id, name: id, tokenType: 'enemy', enemy: { level: 2, style: 'melee' }, statements });

const ENEMY_READ = [
    EFFECT_TYPES.ACCURACY, EFFECT_TYPES.DAMAGE, EFFECT_TYPES.DODGE, EFFECT_TYPES.CRIT_CHANCE,
    EFFECT_TYPES.TYPE_DAMAGE, EFFECT_TYPES.TYPE_RESIST, EFFECT_TYPES.SUNDER, EFFECT_TYPES.SWING_TIME,
    EFFECT_TYPES.STATUS_IMMUNITY, EFFECT_TYPES.STATUS_MAX_STACKS
];

describe('the side words', () => {
    it('are the fight moments\' own words', () => {
        expect(FIGHT_SIDE).toEqual(SIDE);
    });

    it('Eat Threshold is an effect type', () => {
        expect(EFFECT_TYPES.EAT_THRESHOLD).toBe('EAT_THRESHOLD');
    });
});

describe('the palette says which sides read each combat row', () => {
    it('every combat row (heroOnly) is read on the hero side, and only those declare sides', () => {
        for (const entry of MODIFIER_PALETTE) {
            if (entry.heroOnly) expect(readsOnSide(entry, FIGHT_SIDE.HERO), entry.type).toBe(true);
            else expect(entry.fightSides, entry.type).toBeUndefined();
        }
    });

    it('the enemy side is read by the ten rows a fight reads off the enemy', () => {
        const enemySide = MODIFIER_PALETTE.filter(e => readsOnSide(e, FIGHT_SIDE.ENEMY)).map(e => e.type).sort();
        expect(enemySide).toEqual([...ENEMY_READ].sort());
    });

    it('Food Healing and the hero tricks have no enemy reader', () => {
        for (const type of [EFFECT_TYPES.FOOD_HEALING, EFFECT_TYPES.KILL_HEAL, EFFECT_TYPES.LAST_STAND, EFFECT_TYPES.TWIN_STRIKE, EFFECT_TYPES.DODGE_CRIT]) {
            expect(readsOnSide(getPaletteEntry(type), FIGHT_SIDE.ENEMY), type).toBe(false);
        }
    });
});

describe('lentSide: what a building\'s rule changes in a fight', () => {
    it('a hero-side Damage rule changes the hero', () => {
        expect(lentSide({ type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.05, side: 'hero' })).toBe('hero');
    });

    it('an enemy-side Attack Speed rule changes the enemy', () => {
        expect(lentSide({ type: EFFECT_TYPES.SWING_TIME, bucket: 'percentage', value: 0.1, side: 'enemy' })).toBe('enemy');
    });

    it('nothing without a side, on a side no enemy reads, on a row no fight reads, or a word that is no side', () => {
        expect(lentSide({ type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.05 })).toBeNull();
        expect(lentSide({ type: EFFECT_TYPES.FOOD_HEALING, bucket: 'percentage', value: 0.1, side: 'enemy' })).toBeNull();
        expect(lentSide({ type: EFFECT_TYPES.XP_BONUS, bucket: 'percentage', value: 0.1, side: 'hero' })).toBeNull();
        expect(lentSide({ type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.1, side: 'both' })).toBeNull();
        expect(lentSide(null)).toBeNull();
    });
});

describe('fightReachFindings: what the checks refuse and warn', () => {
    const blocks = (findings) => findings.filter(f => f.severity !== 'warning');
    const warnings = (findings) => findings.filter(f => f.severity === 'warning');

    it('a building\'s combat rule with no side reaches nobody: refused', () => {
        const found = fightReachFindings({ tokens: { tower: building('tower', provides({ type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.05 })) } });
        expect(blocks(found)).toHaveLength(1);
        expect(found[0]).toMatchObject({ entityType: 'Token', entityId: 'tower' });
        expect(found[0].message).toMatch(/Damage/);
        expect(found[0].message).toMatch(/side/);
    });

    it('a building\'s sided rules pass: Guard Tower, Barricade, Spike Pit, a type resistance and a Melee-only boost', () => {
        const found = fightReachFindings({ tokens: {
            tower: building('tower', provides({ type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.05, side: 'hero' })),
            barricade: building('barricade', provides({ type: EFFECT_TYPES.SWING_TIME, bucket: 'percentage', value: 0.1, side: 'enemy' })),
            pit: building('pit', provides({ type: EFFECT_TYPES.SUNDER, bucket: 'flat', value: 5, side: 'enemy' })),
            ward: building('ward', provides({ type: EFFECT_TYPES.TYPE_RESIST, bucket: 'flat', value: -10, category: 'fire', side: 'enemy' })),
            drill: building('drill', provides({ type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.05, category: 'melee', side: 'hero' }))
        } });
        expect(found).toEqual([]);
    });

    it('an enemy-side rule on a row no enemy reads is refused', () => {
        const found = fightReachFindings({ tokens: { tent: building('tent', provides({ type: EFFECT_TYPES.KILL_HEAL, bucket: 'flat', value: 2, side: 'enemy' })) } });
        expect(blocks(found)).toHaveLength(1);
        expect(found[0].message).toMatch(/Heal on Defeat/);
    });

    it('an enemy-side rule narrowed to a style is refused: an enemy fights in no style', () => {
        const found = fightReachFindings({ tokens: { pit: building('pit', provides({ type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: -0.1, category: 'melee', side: 'enemy' })) } });
        expect(blocks(found)).toHaveLength(1);
        expect(found[0].message).toMatch(/style/);
    });

    it('a side on a row no fight reads (XP, Regen) is refused', () => {
        const found = fightReachFindings({ tokens: { range: building('range', provides({ type: EFFECT_TYPES.XP_BONUS, bucket: 'percentage', value: 0.1, category: 'ranged', side: 'hero' })) } });
        expect(blocks(found)).toHaveLength(1);
        expect(found[0].message).toMatch(/XP/);
    });

    it('a side on an enemy\'s own rule means nothing there: refused; an enemy\'s plain combat rule is fine', () => {
        const sided = fightReachFindings({ tokens: { goblin: enemy('goblin', provides({ type: EFFECT_TYPES.TYPE_RESIST, bucket: 'flat', value: -25, category: 'crush', side: 'hero' })) } });
        expect(blocks(sided)).toHaveLength(1);
        expect(sided[0].message).toMatch(/enemy/);
        const plain = fightReachFindings({ tokens: { goblin: enemy('goblin', provides({ type: EFFECT_TYPES.TYPE_RESIST, bucket: 'flat', value: -25, category: 'crush' })) } });
        expect(plain).toEqual([]);
    });

    it('a word that is no side is refused', () => {
        const found = fightReachFindings({ tokens: { tower: building('tower', provides({ type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.05, side: 'everyone' })) } });
        expect(blocks(found)).toHaveLength(1);
        expect(found[0].message).toMatch(/everyone/);
    });

    it('reads a Token\'s rules from the effect library it names', () => {
        const effects = { eff_tower: { id: 'eff_tower', name: 'Guard', statements: [provides({ type: EFFECT_TYPES.CRIT_CHANCE, bucket: 'flat', value: 3 })] } };
        const tokens = { tower: { id: 'tower', name: 'Tower', tokenType: 'building', effects: [{ effectId: 'eff_tower' }] } };
        expect(blocks(fightReachFindings({ tokens, effects }))).toHaveLength(1);
    });

    it('a side inside an effect an item, a perk, a mastery step or a star carries is ignored there: warned', () => {
        const sided = { id: 'eff_sided', name: 'Sided', statements: [provides({ type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.05, side: 'hero' })] };
        const found = fightReachFindings({
            items: { sword: { id: 'sword', name: 'Sword', effects: [{ effectId: 'eff_sided' }] } },
            effects: { eff_sided: sided },
            skillPerks: { melee: { perks: [{ level: 10, effectId: 'eff_sided' }] } },
            ladder: { ladder: [{ level: 5, effectId: 'eff_sided' }] },
            sky: { stars: { s1: { id: 's1', name: 'Star', ranks: [{ rules: [provides({ type: EFFECT_TYPES.DAMAGE, bucket: 'percentage', value: 0.05, side: 'hero' })] }] } } }
        });
        expect(blocks(found)).toEqual([]);
        expect(warnings(found).map(f => f.entityType).sort()).toEqual(['Hall star', 'Item', 'Mastery Ladder', 'Skill']);
    });

    it('content with no sides and no building combat rules says nothing', () => {
        const found = fightReachFindings({
            tokens: { mill: building('mill', provides({ type: EFFECT_TYPES.YIELD, bucket: 'percentage', value: 0.05 })) },
            items: { sword: { id: 'sword', name: 'Sword', statements: [provides({ type: EFFECT_TYPES.DAMAGE, bucket: 'flat', value: 2 })] } }
        });
        expect(found).toEqual([]);
    });
});
