// a Laboratory's card and a kind's mastery: the kind it studies, the kind's level, the kinds in reach to pick

import { getTokenType, tokenName } from '../../../config/registries/tokenRegistry.js';
import { getSkill } from '../../../config/registries/skillRegistry.js';
import * as BoardState from '../../../systems/board/BoardState.js';
import * as Laboratories from '../../../systems/board/Laboratories.js';
import * as Camps from '../../../systems/board/Camps.js';
import * as SpawnerSystem from '../../../systems/board/SpawnerSystem.js';
import * as Mastery from '../../../systems/progression/Mastery.js';
import * as SkillSystem from '../../../systems/hero/SkillSystem.js';
import { GameState } from '../../../state/GameState.js';
import { masteryLadder } from '../../../config/registries/masteryLadderRegistry.js';
import { perkTitle, perkLines } from '../dock/heroPerks.js';

/**
 * What a Laboratory's card says (`tokenCard.js` calls it for the `study` block), and the mastery a
 * node's or enemy's card, a Laboratory's and the Encyclopedia show of a kind, as plain data. Nearly
 * the Hideout's card (`hideoutCard.js`): what it picks, Change, and the list in reach, but a
 * Laboratory picks a kind, not one Token.
 * Every engine read goes through `src`, so a test can pin it without a mat.
 */

/** The live readers. */
export function liveStudySources() {
    return {
        typeOf: getTokenType,
        tokenName,
        workerOf: BoardState.workerOf,
        heroName: (id) => (GameState.state?.heroes || []).find(h => h?.id === id)?.name || null,
        heroLevel: (heroId, skill) => Number(SkillSystem.getSkillLevel(heroId, skill)) || 0,
        targetOf: Laboratories.targetOf,
        pickedKindOf: Laboratories.pickedKindOf,
        candidatesOf: Laboratories.candidatesOf,
        studyOf: Laboratories.studyOf,
        maxLevelOf: Laboratories.maxLevelOf,
        kindOf: Mastery.kindOf,
        standingOf: Mastery.standingOf,
        campEnemiesOf: (typeId) => (SpawnerSystem.isSpawner(getTokenType(typeId)) ? Camps.enemiesOf(typeId) : []),
        ladderHasSteps: () => masteryLadder().length > 0,
        stepTitle: perkTitle,
        stepLines: perkLines
    };
}

/** One step of the ladder, for the card: its mastery level, buff title and what its rules do. */
function stepView(step, src) {
    return { level: step.level, buff: src.stepTitle(step), lines: src.stepLines(step) };
}

/**
 * A kind's mastery as the cards show it: `{ kind, name, level, maxLevel, xp, toNext, levelXp,
 * intoLevel, next, held, mastered }`, `toNext` the XP to the next level, `next` the next step of the
 * ladder (`{ level, buff, lines, toGo }`, `toGo` the XP to it; null at the ladder's top), `held` the
 * steps held. Null for a kind with no mastery.
 */
export function masteryViewOf(kind, src = liveStudySources()) {
    const standing = kind ? src.standingOf(kind) : null;
    if (!standing) return null;
    const next = standing.next ? { ...stepView(standing.next, src), toGo: Math.max(0, standing.nextXp - standing.xp) } : null;
    return {
        kind,
        name: standing.name,
        level: standing.level,
        maxLevel: standing.maxLevel,
        xp: standing.xp,
        toNext: standing.toNext,
        levelXp: standing.levelXp,
        intoLevel: standing.intoLevel,
        next,
        held: standing.held.map(step => stepView(step, src)),
        mastered: standing.mastered
    };
}

/**
 * One kind as the Laboratory names it: its art, its name, its level (a node's gathering level, an
 * enemy's), its mastery level and how many of it stand in reach. `id` is the kind.
 */
function kindRow(candidate, src) {
    const view = masteryViewOf(candidate.kind, src);
    return {
        id: candidate.kind,
        typeId: candidate.typeId,
        kind: candidate.kind,
        name: view?.name || src.tokenName(candidate.typeId),
        level: candidate.level,
        masteryLevel: view?.level ?? 1,
        inReach: candidate.tokens.length,
        refusal: candidate.refusal
    };
}

/**
 * The `study` block for a Laboratory on the mat (`instance`) or in a catalogue (`instance` null: no
 * kind, no hero; its reach alone). `node` is the chosen kind's row (with `inReach` 0 while none of it
 * stands in reach), `away` that the study waits for a Token of it.
 */
export function studyBlockOf(instance, def, src = liveStudySources()) {
    const skill = def?.config?.skill || 'science';
    const skillName = getSkill(skill)?.name || 'Science';
    const maxLevel = instance ? src.maxLevelOf(instance) : (def?.laboratory?.maxLevel ?? null);
    if (!instance) return { node: null, lost: false, away: false, mastery: null, hero: null, skillName, maxLevel, options: [], change: null };

    const kind = src.pickedKindOf(instance);
    const study = kind ? src.studyOf(instance) : null;
    const options = src.candidatesOf(instance).map(c => kindRow(c, src));
    const chosen = kind
        ? options.find(o => o.id === kind) || kindRow({ kind, typeId: kind, level: Mastery.levelOf(kind), refusal: null, tokens: [] }, src)
        : null;
    const heroId = src.workerOf(instance.id) || null;
    return {
        node: chosen,
        // A kind was picked but is not one it may study (above its level, no longer a kind with mastery).
        lost: !kind && typeof instance.studyKind === 'string',
        away: study?.reason === 'node_away',
        mastery: kind ? masteryViewOf(kind, src) : null,
        hero: heroId && chosen
            ? { name: src.heroName(heroId) || 'This hero', level: src.heroLevel(heroId, skill), needs: chosen.level }
            : null,
        skillName,
        maxLevel,
        options,
        change: { label: kind ? 'Change Target' : 'Choose Target', chosen: !!kind }
    };
}

/**
 * The mastery a node's or enemy's card shows of its kind, or null for a Token of no kind with mastery, and for
 * every Token while the ladder has no step: nothing could be gained of it yet.
 */
export function nodeMasteryOf(instance, def, src = liveStudySources()) {
    if (!def || Laboratories.isLaboratory(def)) return null;
    if (src.ladderHasSteps && !src.ladderHasSteps()) return null;
    const kind = instance ? src.kindOf(instance) : Mastery.kindOfTypeId(def.id);
    return masteryViewOf(kind, src);
}

/**
 * The mastery an enemy camp's card shows: its enemies' kinds, one view each, in the camp's order
 * (a camp sends one kind today). Empty for any other Token, and for every camp while the ladder has
 * no step.
 */
export function campMasteryOf(def, src = liveStudySources()) {
    if (!def?.id || !src.campEnemiesOf) return [];
    if (src.ladderHasSteps && !src.ladderHasSteps()) return [];
    const kinds = [...new Set(src.campEnemiesOf(def.id).map(id => Mastery.kindOfTypeId(id)))];
    return kinds.map(kind => masteryViewOf(kind, src)).filter(Boolean);
}
