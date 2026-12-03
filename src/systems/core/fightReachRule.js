// a building's fight rules: which side of a fight in its reach each changes, shared by the game, the boot audit and the CMS checks

import { getPaletteEntry, readsOnSide } from '../../config/registries/modifierPalette.js';
import { isEnemyDef } from '../../config/registries/enemyProfile.js';
import { getSkill } from '../../config/registries/skillRegistry.js';
import { normaliseHallSky } from '../../config/hallStars.js';
import { KEYWORD, statementsOf } from '../effects/statements.js';
import { expandBearer } from '../effects/effectLibrary.js';
import { FIGHT_SIDE, TARGET_CATEGORIES } from '../effects/constants.js';
import { LADDER_ENTITY } from './masteryRule.js';

const SIDES = Object.values(FIGHT_SIDE);

/** Who each side is, in the words the CMS editor offers. */
const SIDE_WORDS = Object.freeze({ [FIGHT_SIDE.HERO]: 'heroes fighting in reach', [FIGHT_SIDE.ENEMY]: 'enemies in reach' });

/** A payload's side as written, or null when it names none. */
function sideWord(payload) {
    const side = payload?.side;
    return side === undefined || side === null || side === '' ? null : side;
}

/**
 * The side of a fight a building's rule changes, when a fight reads its row on that side
 * (`fightSides` in the palette): `'hero'`, the heroes fighting an enemy standing in its reach, or
 * `'enemy'`, the enemies standing there. Null for anything else, which reaches no fight.
 * `board/FightReach.js` lends exactly these; the checks below refuse the rest on a building.
 */
export function lentSide(payload) {
    const side = sideWord(payload);
    if (!SIDES.includes(side)) return null;
    return readsOnSide(getPaletteEntry(payload.type), side) ? side : null;
}

/** A standing Provides rule a fight could read, with its palette row, or null. */
function providesRow(statement) {
    if (statement?.keyword !== KEYWORD.PROVIDES || statement?.when?.event) return null;
    const entry = getPaletteEntry(statement.payload?.type);
    return entry && !entry.retired ? entry : null;
}

/** What is wrong with one rule a Token carries, in a sentence, or null. */
function tokenRuleProblem(statement, def) {
    const entry = providesRow(statement);
    if (!entry) return null;
    const payload = statement.payload || {};
    const side = sideWord(payload);
    const label = entry.label;
    if (isEnemyDef(def)) {
        return side === null ? null
            : `has a ${label} rule that names a side ("${side}"), which means nothing on an enemy: its own rules change the hero fighting it. Clear the side in the CMS.`;
    }
    if (!entry.heroOnly) {
        return side === null ? null
            : `has a ${label} rule that names a side ("${side}"), which only a fight rule reads, so it means nothing here. Clear the side in the CMS.`;
    }
    if (side === null) {
        return `has a ${label} rule with no side, so it reaches no fight. Pick ${SIDE_WORDS.hero} or ${SIDE_WORDS.enemy} in the CMS.`;
    }
    if (!SIDES.includes(side)) {
        return `has a ${label} rule naming the side "${side}", which is not one, so it reaches no fight. Pick ${SIDE_WORDS.hero} or ${SIDE_WORDS.enemy} in the CMS.`;
    }
    if (!readsOnSide(entry, side)) {
        return `has a ${label} rule for ${SIDE_WORDS[side]}, but a fight never reads ${label} off ${side === FIGHT_SIDE.ENEMY ? 'an enemy' : 'a hero'}, so it reaches nobody. Make it for ${SIDE_WORDS[side === FIGHT_SIDE.ENEMY ? FIGHT_SIDE.HERO : FIGHT_SIDE.ENEMY]}.`;
    }
    const category = payload.category;
    if (side === FIGHT_SIDE.ENEMY && entry.categories === 'combatStyle' && category && category !== TARGET_CATEGORIES.ALL) {
        const style = getSkill(String(category).toLowerCase())?.name || category;
        return `has a ${label} rule for ${SIDE_WORDS.enemy} narrowed to ${style}, but an enemy fights in no style, so it counts on nothing. Clear the style in the CMS.`;
    }
    return null;
}

/** The sided rules among `statements`, each with the effect it came from. */
function sidedRules(statements) {
    return statements.filter(s => s?.keyword === KEYWORD.PROVIDES && sideWord(s.payload) !== null);
}

/** "a Damage rule that names a side (in its effect "Guard")": one sided rule, for a warning. */
function sidedPhrase(statement) {
    const label = getPaletteEntry(statement.payload?.type)?.label || statement.payload?.type || 'blank';
    const holder = statement.sourceEffectId ? ` (in its effect "${statement.effectName || statement.sourceEffectId}")` : '';
    return `a ${label} rule${holder} that names a side`;
}

/**
 * Where a building's fight rules (or a side anywhere) are written so that they cannot work.
 *
 * Refused (no `severity`, a Block in the CMS's pack check): on a Token that is no enemy, a combat
 * rule (`heroOnly`) with no side, a word that is no side, a side whose row no fight reads there, or
 * an enemy-side rule narrowed to a style (an enemy's numbers are read with no style); a side on a
 * row no fight reads, or on an enemy's own rule.
 *
 * Warned (`severity: 'warning'`): a side inside an effect an item, a perk, a mastery step or a Guild
 * Hall star carries, where it is ignored.
 *
 * Pure: the caller hands in the catalogues keyed by id and the effect library, which Tokens and
 * items are expanded with; perks (`skillPerks`), the Mastery Ladder (`ladder`) and the Hall's sky
 * (`sky`) are read when given.
 *
 * @returns {{ entityType: string, entityId: string, entityName: string, field: string, message: string, severity?: 'warning' }[]}
 */
export function fightReachFindings({ tokens = {}, items = {}, effects = {}, skillPerks = null, ladder = null, sky = null } = {}) {
    const out = [];
    const library = effects || {};

    for (const [key, raw] of Object.entries(tokens || {})) {
        const def = expandBearer(raw, library);
        const id = def?.id || key;
        for (const statement of statementsOf(def)) {
            const problem = tokenRuleProblem(statement, def);
            if (problem) out.push({ entityType: 'Token', entityId: id, entityName: def?.name || id, field: 'effects', message: problem });
        }
    }

    const ignored = (entityType, entityId, entityName, field, where) => (statement) => out.push({
        entityType, entityId, entityName, field, severity: 'warning',
        message: `${where} ${sidedPhrase(statement)}, which only a building's rule reads: there it is ignored. Clear the side in the CMS.`
    });

    for (const [key, raw] of Object.entries(items || {})) {
        const def = expandBearer(raw, library);
        const id = def?.id || key;
        sidedRules(statementsOf(def)).forEach(ignored('Item', id, def?.name || id, 'effects', 'carries'));
    }

    for (const [skillId, record] of Object.entries(skillPerks || {})) {
        const name = getSkill(skillId)?.name || skillId;
        for (const row of Array.isArray(record?.perks) ? record.perks : []) {
            const effect = library[row?.effectId];
            if (!effect) continue;
            const stamp = (s) => ({ ...s, sourceEffectId: effect.id || row.effectId, effectName: effect.name });
            sidedRules(statementsOf(effect).map(stamp)).forEach(ignored('Skill', skillId, name, 'perks', `has a level ${row.level} perk with`));
        }
    }

    for (const row of Array.isArray(ladder?.ladder) ? ladder.ladder : []) {
        const effect = library[row?.effectId];
        if (!effect) continue;
        const stamp = (s) => ({ ...s, sourceEffectId: effect.id || row.effectId, effectName: effect.name });
        sidedRules(statementsOf(effect).map(stamp)).forEach(ignored(LADDER_ENTITY.type, LADDER_ENTITY.id, LADDER_ENTITY.name, 'ladder', `has a step at level ${row.level} with`));
    }

    if (sky) {
        for (const star of normaliseHallSky(sky).stars) {
            star.ranks.forEach((rank, i) => {
                sidedRules(rank.rules).forEach(ignored('Hall star', star.id, star.name, 'ranks', `has at rank ${i + 1}`));
            });
        }
    }
    return out;
}
