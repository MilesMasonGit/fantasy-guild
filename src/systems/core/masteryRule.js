// the content rules for Science: the shared mastery ladder, mastery finds and Laboratories, shared by the boot audit and the CMS audit

import { laboratoryOf, LABORATORY_KIND, isMasteryLevel, isMasteryKindDef, isMasteryCrop, isXpPerStudy, MAX_MASTERY_LEVEL, MASTERY_XP_PER_STUDY } from '../../config/registries/mastery.js';
import { getPaletteEntry } from '../../config/registries/modifierPalette.js';
import { statementsOf, stationKindOf, stationSkillOf, KEYWORD } from '../effects/statements.js';

/** Where a finding about the ladder is filed. */
export const LADDER_ENTITY = Object.freeze({ type: 'Mastery Ladder', id: 'masteryLadder', name: 'Mastery Ladder' });

/**
 * Where Science content is written in a way that cannot work (`mastery.js`):
 * - a ladder step at no level a kind reaches, naming an effect the library lacks, or with a rule
 *   mastery cannot carry on a Token: another keyword than Provides, a triggered one, a retired axis;
 * - a curve number that cannot be used (the placeholder's is read instead);
 * - a per-Token mastery track, which the game no longer reads (every kind climbs the one ladder);
 * - a mastery find (a rare-table entry with `masteryLevel`) at no level a kind reaches, or on a
 *   Token with no mastery, where it never opens;
 * - a Laboratory block on a Token that is no Laboratory, or a level that is not a whole number.
 *
 * A step with no effect is a blank row, not a finding; no ladder at all is unfinished content, never
 * named. It only reports: the game skips what cannot work (`masteryLadderOf`).
 *
 * Pure: the caller hands in the Tokens, recipes, effects and the ladder file, keyed by id (recipes
 * may be a list), and the event Token types (`eventTypeIds`), which hold no mastery.
 *
 * @param {{ tokens?: Record<string, object>, recipes?: object[]|Record<string, object>, effects?: Record<string, object>, ladder?: object|null, eventTypeIds?: Iterable<string> }} content
 * @returns {{ entityType: 'Token'|'Recipe'|'Mastery Ladder', entityId: string, entityName: string, field: string, message: string }[]}
 */
export function masteryFindings({ tokens = {}, recipes = [], effects = {}, ladder = null, eventTypeIds = [] } = {}) {
    const out = [];
    const lookup = (id) => tokens?.[id] || null;
    const events = new Set(eventTypeIds || []);

    for (const [key, def] of Object.entries(tokens || {})) {
        const id = def?.id || key;
        const say = (field, message) => out.push({ entityType: 'Token', entityId: id, entityName: def?.name || id, field, message });
        const isLab = stationKindOf(def) === LABORATORY_KIND;

        if (def?.laboratory && typeof def.laboratory === 'object') {
            if (!isLab) say('laboratory', 'has a Laboratory block but does not work as a Laboratory (Works as Science, kind Laboratory), so it studies nothing: give it the rule, or remove the block.');
            const raw = def.laboratory.maxLevel;
            if (raw != null && raw !== '' && laboratoryOf(def).maxLevel == null) say('laboratory', `its Laboratory studies nodes up to "${raw}", which is not a whole level from 1: it reads as any level.`);
        }
        if (isLab && stationSkillOf(def) !== 'science') say('laboratory', `is a Laboratory of the skill "${stationSkillOf(def)}": a Laboratory is Science's, so its hero levels the wrong skill.`);

        if (def?.mastery) say('mastery', retiredTrack());
        const finds = Array.isArray(def?.rareTable?.entries) ? def.rareTable.entries.filter(e => e?.masteryLevel != null && e.masteryLevel !== '') : [];
        if (finds.length) {
            const hasMastery = isMasteryKindDef(def, id, lookup) && !events.has(id);
            for (const entry of finds) {
                const what = entry.itemId ? `its mastery find ${entry.itemId}` : 'a mastery find';
                const level = Number(entry.masteryLevel);
                if (!isMasteryLevel(level) || level < 2) {
                    say('rareTable', `${what} opens at mastery level "${entry.masteryLevel}", which is no whole level from 2 to ${MAX_MASTERY_LEVEL}: it is always in the table.`);
                } else if (!hasMastery) {
                    say('rareTable', `${what} opens at mastery level ${level}, but ${def?.name || id} has no mastery (only gathering nodes and enemies do, never an event Token), so it never opens.`);
                }
            }
        }
    }

    for (const recipe of Array.isArray(recipes) ? recipes : Object.values(recipes || {})) {
        if (!recipe?.mastery) continue;
        const id = recipe.id || '';
        out.push({ entityType: 'Recipe', entityId: id, entityName: recipe.name || id, field: 'mastery', message: retiredTrack(isMasteryCrop(recipe)) });
    }

    for (const message of ladderMessages(ladder, effects)) {
        out.push({ entityType: LADDER_ENTITY.type, entityId: LADDER_ENTITY.id, entityName: LADDER_ENTITY.name, field: 'ladder', message });
    }
    return out;
}

function retiredTrack(crop = true) {
    return crop
        ? 'has a mastery track of its own, which the game no longer reads: every kind climbs the one Mastery Ladder (its page in the CMS). Delete the track.'
        : 'has a mastery track, which the game never reads: it is no crop, and every kind now climbs the one Mastery Ladder. Delete the track.';
}

/** The ladder's problems, one sentence each: steps no kind reaches, missing effects, rules mastery cannot carry, a curve it cannot use. */
export function ladderMessages(ladder, effects = {}) {
    if (!ladder || typeof ladder !== 'object') return [];
    const out = [];
    const curve = ladder.curve;
    if (curve && typeof curve === 'object') {
        const first = curve.firstLevelXp;
        const step = curve.stepPct;
        if (first != null && first !== '' && !(Number(first) > 0)) out.push(`its curve starts at "${first}" XP to level 2, which is not a number above 0: the placeholder curve's is read instead.`);
        if (step != null && step !== '' && !(Number(step) >= 0)) out.push(`its curve climbs "${step}" % a level, which is not a number from 0: the placeholder curve's is read instead.`);
        const perStudy = curve.xpPerStudy;
        if (perStudy != null && perStudy !== '' && !isXpPerStudy(perStudy)) out.push(`its mastery XP a study is "${perStudy}", which is not a whole number from 1: ${MASTERY_XP_PER_STUDY} is read instead.`);
    }
    const rows = Array.isArray(ladder.ladder) ? ladder.ladder : [];
    for (const row of rows) {
        const effectId = typeof row?.effectId === 'string' ? row.effectId.trim() : '';
        if (!effectId) continue;
        const effect = effects?.[effectId];
        const name = effect?.name || effectId;
        const level = Number(row.level);
        if (!isMasteryLevel(level)) {
            out.push(`a step (${name}) is at "${row.level ?? ''}", no mastery level a kind reaches: give it a whole level from 1 to ${MAX_MASTERY_LEVEL}.`);
            continue;
        }
        if (!effect) {
            out.push(`its step at level ${level} names the effect "${effectId}", which does not exist (renamed or deleted?): that step gives nothing.`);
            continue;
        }
        for (const statement of statementsOf(effect)) {
            if (statement?.keyword !== KEYWORD.PROVIDES) {
                out.push(`its step at level ${level} (${name}) has a ${statement?.keyword || 'blank'} rule, which mastery cannot carry: only Provides rules reach the kind's Tokens.`);
            } else if (statement.when?.event) {
                out.push(`its step at level ${level} (${name}) has a triggered rule, which mastery cannot carry: only standing Provides rules reach the kind's Tokens.`);
            } else if (getPaletteEntry(statement.payload?.type)?.retired) {
                out.push(`its step at level ${level} (${name}) changes an axis the game no longer reads, so it does nothing.`);
            }
        }
    }
    return out;
}
