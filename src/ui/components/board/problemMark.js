import { ALERT } from '../../../systems/board/boardEvents.js';
import * as BoardState from '../../../systems/board/BoardState.js';
import * as MatCap from '../../../systems/board/MatCap.js';
import * as Respawn from '../../../systems/board/Respawn.js';
import { getMissingRequirements } from '../../../systems/board/RecipeResolver.js';
import { siteTypeOf, buildRefusal } from '../../../systems/board/SiteRules.js';
import { workConfigOf } from '../../../systems/board/StationRecipe.js';
import { plantsOn } from '../../../systems/board/plantingState.js';
import * as Hideouts from '../../../systems/board/Hideouts.js';
import * as Laboratories from '../../../systems/board/Laboratories.js';
import * as Mastery from '../../../systems/progression/Mastery.js';
import { levelNeed, heroLevel } from '../../../systems/core/levelNeed.js';
import { GameState } from '../../../state/GameState.js';
import { getTokenType } from '../../../config/registries/tokenRegistry.js';
import { fieldOf } from '../../../config/registries/tokenConstants.js';
import { getSkill } from '../../../config/registries/skillRegistry.js';
import { getItem, getAllItems } from '../../../config/registries/itemRegistry.js';
import { withArticle } from '../../../systems/effects/toolNames.js';
import { neededToolOf, toolNeedPhrase } from '../../../config/registries/toolKinds.js';
import { joinNames } from './heroBubbles.js';
import { t } from '../../../i18n/index.js';
import { SPEECH_TONE } from './speechTone.js';

/**
 * A Token's one problem: which it shows, how bad it is, and what it says of it. It is said in a
 * reason bubble over the Token at rest (`TokenSpeech`), in the same tone on the hero's bubble, the
 * hero bar's hover line and the card's line.
 * **Waiting** (gold) clears by itself, with no player action: an input the guild still makes, a
 * spawner's upkeep, a seed, a guard the thief fights, a Token cap that frees as Tokens leave.
 * **Can't** (red) stays until the player acts: no room, no tool, a level or skill too low, a Token
 * that must be moved, charges that never come back.
 */

export const SEVERITY = Object.freeze({ WAITING: 'waiting', CANT: 'cant' });

/** Each problem's severity. A problem missing here is not said. */
export const PROBLEM_SEVERITY = Object.freeze({
    [ALERT.INPUTS]: SEVERITY.WAITING,
    [ALERT.NO_RECIPE]: SEVERITY.CANT,
    [ALERT.CHARGES]: SEVERITY.CANT,
    // A choice waiting is said by the Token's "Pick ..." bubble, gold, not as a reason.
    [ALERT.CHOOSE_RECIPE]: SEVERITY.WAITING,
    [ALERT.CHOOSE_BUILD]: SEVERITY.WAITING,
    [ALERT.CHOOSE_CAMP]: SEVERITY.WAITING,
    [ALERT.CHOOSE_NODE]: SEVERITY.WAITING,
    [ALERT.GUARDED]: SEVERITY.WAITING,
    [ALERT.NODE_MASTERED]: SEVERITY.CANT,
    [ALERT.SPAWN_NEEDS_ITEM]: SEVERITY.WAITING,
    [ALERT.GROW_NEEDS_NEARBY]: SEVERITY.CANT,
    [ALERT.GROW_NEEDS_ITEM]: SEVERITY.WAITING,
    // A cramped spot; with the mat's Token cap full it waits instead ({@link severityOf}).
    [ALERT.NO_ROOM]: SEVERITY.CANT,
    [ALERT.BUILD_SITE]: SEVERITY.CANT,
    [ALERT.ACCESS]: SEVERITY.CANT,
    [ALERT.UNSKILLED]: SEVERITY.CANT,
    [ALERT.NO_TOOL]: SEVERITY.CANT,
    [ALERT.FISH_LEVEL]: SEVERITY.CANT,
    [ALERT.SPAWN_NO_ROOM]: SEVERITY.CANT,
    [ALERT.SPAWN_MAT_FULL]: SEVERITY.WAITING
});

/** The card line's small picture for each severity. */
export const PROBLEM_SPRITE = Object.freeze({
    [SEVERITY.WAITING]: '/assets/ui/u_alert_yellow.png',
    [SEVERITY.CANT]: '/assets/ui/u_alert_red.png'
});

/** The art size of a mark in a Token's centre, in art pixels. */
export const PROBLEM_MARK_ART_PX = 16;

/** Anything in a Token's centre (a waiting Token's skill icon), in mat units. */
export const centreMarkPx = (artUnit = 2) => PROBLEM_MARK_ART_PX * artUnit;

/** The reason's colour on the Token card for each severity (UI_STYLE colours). */
export const PROBLEM_COLOUR = Object.freeze({
    [SEVERITY.WAITING]: 'var(--color-ui-gold)',
    [SEVERITY.CANT]: 'var(--color-ui-red)'
});

/** A severity's speech tone: gold for waiting, red for can't. */
export const toneOfSeverity = (severity) => (severity === SEVERITY.CANT ? SPEECH_TONE.CANT : SPEECH_TONE.ATTENTION);

/** A speech tone's severity: red is a can't, anything else a wait. */
export const severityOfTone = (tone) => (tone === SPEECH_TONE.CANT ? SEVERITY.CANT : SEVERITY.WAITING);

/**
 * A problem's severity on Token type `typeId`. A station's "no room" while the mat's Token cap is
 * full waits, as a spawner's does: it clears as Tokens leave. A Foundation's is its own spot.
 */
export function severityOf(kind, typeId = null) {
    if (kind === ALERT.NO_ROOM && !MatCap.canPlaceMore(1) && !getTokenType(typeId)?.foundation) return SEVERITY.WAITING;
    return PROBLEM_SEVERITY[kind];
}

/** The mark of each `choose` but a recipe's (`problemOf`). */
const CHOOSE_ALERT = Object.freeze({ build: ALERT.CHOOSE_BUILD, camp: ALERT.CHOOSE_CAMP, node: ALERT.CHOOSE_NODE });

/**
 * The one problem a Token shows, or null: the worst of what stops it.
 * - `alert`: the engine's `instance.alert` (a worked Token's block, or a fixable reason a flag
 * passed it over for);
 * - `spawner`: a spawner's `{ alert, needs }` (`SpawnerSystem.spawnerAlertOf`);
 * - `growth`: a growing Token's `{ alert, needs }` (`Growth.growthAlertOf`: a Stump with no Forest
 * in reach, or stopped for want of a seedling);
 * - `heroNeeds`: what heroes stopped at it say they need and the engine keeps on no Token (bait,
 * arrows, a fishing level: `speechBubbles.needsAbout`), as `[{ kind, severity, text }]`;
 * - `choose`: `'recipe'`, `'build'`, `'camp'` or `'node'` while a station, a Foundation, a Hideout
 * or a Laboratory has nothing chosen;
 * - `typeId`: the Token's type, for a severity that hangs on it ({@link severityOf}).
 * A can't beats a waiting; otherwise the work alert first, then the spawner's, the growth's, the
 * heroes', then the choice.
 * @returns {{kind: string, severity: string, needs?: string[], text?: string}|null}
 */
export function problemOf({ alert = null, spawner = null, growth = null, heroNeeds = null, choose = null, typeId = null } = {}) {
    const found = [];
    if (alert && PROBLEM_SEVERITY[alert]) found.push({ kind: alert, severity: severityOf(alert, typeId) });
    for (const stuck of [spawner, growth]) {
        if (stuck?.alert && PROBLEM_SEVERITY[stuck.alert]) {
            found.push({ kind: stuck.alert, severity: PROBLEM_SEVERITY[stuck.alert], needs: stuck.needs || [] });
        }
    }
    for (const need of heroNeeds || []) {
        if (need?.kind && need.text) found.push({ kind: need.kind, severity: need.severity === SEVERITY.CANT ? SEVERITY.CANT : SEVERITY.WAITING, text: need.text });
    }
    if (choose) {
        const kind = CHOOSE_ALERT[choose] || ALERT.CHOOSE_RECIPE;
        found.push({ kind, severity: PROBLEM_SEVERITY[kind] });
    }
    return found.find(p => p.severity === SEVERITY.CANT) || found[0] || null;
}

/**
 * The reason bubble's words: short, the reason alone ("Needs Copper Ore", "No room"). The card's
 * line says more ({@link problemText}).
 */
export function problemShort(problem, instanceId, lane = undefined) {
    if (!problem) return '';
    if (problem.text) return problem.text;
    const instance = BoardState.getTokenById(instanceId);
    switch (problem.kind) {
        case ALERT.GUARDED:
            return t('problemMark.short.guarded');
        case ALERT.NODE_MASTERED:
            return t('problemMark.short.mastered');
        case ALERT.BUILD_SITE:
            return t('problemMark.cantBuildHere');
        case ALERT.NO_ROOM:
            return MatCap.canPlaceMore(1) || getTokenType(instance?.typeId)?.foundation ? t('problemMark.short.noRoom') : t('problemMark.capFull');
        case ALERT.SPAWN_NO_ROOM:
            return t('problemMark.short.noRoom');
        case ALERT.ACCESS: {
            const skill = instance ? skillNeeded(instance, lane) : { id: null };
            return skill.id ? levelNeed(skill.id, skill.level).text.replace(/\s+/g, ' ').trim() : t('problemMark.levelTooLow');
        }
        case ALERT.SPAWN_NEEDS_ITEM: {
            const names = (problem.needs || []).map(id => getItem(id)?.name || id);
            return names.length ? t('problemMark.needs', { items: joinNames(names) }) : t('problemMark.needsItems');
        }
        case ALERT.GROW_NEEDS_ITEM: {
            const names = (problem.needs || []).map(id => getItem(id)?.name || id);
            return names.length ? t('problemMark.needs', { items: joinNames(names) }) : t('problemMark.needsItems');
        }
        default:
            return problemText(problem, instanceId, lane);
    }
}

/** "an Oak Forest", "an Oak Forest or a Wild Oak Forest": any one of them will do. */
const joinOr = (names) => (names.length < 2 ? names[0] || '' : t('problemMark.joinOr', { list: names.slice(0, -1).join(', '), last: names[names.length - 1] }));

/** The skill the Token's work needs, by id and name, and the level it asks for. */
function skillNeeded(instance, lane) {
    const config = workConfigOf(getTokenType(instance.typeId), instance, lane);
    const skillId = config?.skill || null;
    return {
        id: skillId,
        name: skillId ? (getSkill(skillId)?.name || skillId) : null,
        level: Math.max(1, Number(config?.skillRequired) || 1)
    };
}

/** The record of the hero working `instance`, or null. */
function workerHero(instance) {
    const heroId = BoardState.workerOf(instance.id);
    return heroId ? (GameState.state?.heroes || []).find(h => h?.id === heroId) || null : null;
}

/**
 * What the Token card says of the problem, read from the engine NOW: exactly what is missing or
 * in the way.
 * @param {{kind: string, needs?: string[]}} problem from {@link problemOf}
 * @param {string} instanceId
 * @param {number} [lane] which of a station's recipes the problem is (`StationRecipe.LANE`): a Many
 * Hands station's second recipe names its own wants
 */
export function problemText(problem, instanceId, lane = undefined) {
    if (!problem) return '';
    if (problem.text) return problem.text;
    const instance = BoardState.getTokenById(instanceId);
    switch (problem.kind) {
        case ALERT.INPUTS: {
            const missing = instance ? getMissingRequirements(instanceId, instance, lane) : null;
            const items = missing?.type === 'items' ? missing.items : [];
            return items.length ? t('problemMark.needs', { items: joinNames(items) }) : t('problemMark.needsItems');
        }
        case ALERT.NO_RECIPE: {
            const missing = instance ? getMissingRequirements(instanceId, instance, lane) : null;
            const tokens = missing?.type === 'tokens' ? missing.items : [];
            return tokens.length ? t('problemMark.needsNearby', { tokens: joinNames(tokens.map(withArticle)) }) : t('problemMark.nothingToMake');
        }
        case ALERT.CHARGES:
            return t('problemMark.tooFewCharges');
        case ALERT.CHOOSE_RECIPE:
            return t('problemMark.chooseRecipe');
        case ALERT.CHOOSE_BUILD:
            // Farmland waits for something to plant, not to build.
            return plantsOn(getTokenType(instance?.typeId)) ? t('planting.choose') : t('problemMark.chooseBuild');
        case ALERT.CHOOSE_CAMP:
            return t('problemMark.chooseCamp');
        case ALERT.GUARDED: {
            const camp = instance ? Hideouts.targetOf(instance) : null;
            const guard = camp ? Hideouts.guardOf(camp) : null;
            return camp && guard
                ? t('problemMark.guarded', { guard: getTokenType(guard.typeId)?.name || t('problemMark.guardFallback'), camp: getTokenType(camp.typeId)?.name || t('problemMark.campFallback') })
                : t('problemMark.guardedPlain');
        }
        case ALERT.CHOOSE_NODE:
            return t('problemMark.chooseKind');
        case ALERT.NODE_MASTERED: {
            const kind = instance ? Laboratories.pickedKindOf(instance) : null;
            const name = kind ? Mastery.kindName(kind) : null;
            return name ? t('problemMark.masteredNamed', { name }) : t('problemMark.mastered');
        }
        case ALERT.BUILD_SITE: {
            // The build's own sentence: Needs stone., Needs a Leyline nearby.
            const built = instance ? siteTypeOf(instance) : null;
            return (built && buildRefusal(instance, built)) || t('problemMark.cantBuildHere');
        }
        case ALERT.NO_ROOM: {
            if (getTokenType(instance?.typeId)?.foundation) return t('problemMark.noRoomBuild');
            return MatCap.canPlaceMore(1) ? t('problemMark.noRoomMakes') : t('problemMark.capFull');
        }
        case ALERT.ACCESS: {
            const skill = instance ? skillNeeded(instance, lane) : { name: null };
            return skill.id ? levelNeed(skill.id, skill.level, heroLevel(workerHero(instance), skill.id)).text : t('problemMark.levelTooLow');
        }
        case ALERT.UNSKILLED: {
            const skill = instance ? skillNeeded(instance, lane) : { name: null };
            return skill.name ? t('problemMark.needsSkill', { skill: skill.name }) : t('problemMark.lacksSkill');
        }
        case ALERT.NO_TOOL: {
            const need = neededToolOf(getTokenType(instance?.typeId));
            return need ? t('problemMark.needsTool', { tool: toolNeedPhrase(need, getAllItems()) }) : t('problemMark.needsToolInHand');
        }
        case ALERT.SPAWN_NEEDS_ITEM: {
            const names = (problem.needs || []).map(id => getItem(id)?.name || id);
            return names.length ? t('problemMark.needsToSpawn', { items: joinNames(names) }) : t('problemMark.needsItemsToSpawn');
        }
        case ALERT.GROW_NEEDS_NEARBY: {
            const names = (problem.needs || []).map(id => getTokenType(id)?.name || id);
            // The same wait on an exhausted Token (a Bare apple tree whose Orchard is gone) is for its respawn.
            const what = t(Respawn.isResting(instance) ? 'problemMark.verbRespawn' : 'problemMark.verbGrow');
            return names.length ? t('problemMark.needsOwn', { names: joinOr(names), what }) : t('problemMark.needsOwner', { what });
        }
        case ALERT.GROW_NEEDS_ITEM: {
            const names = (problem.needs || []).map(id => getItem(id)?.name || id);
            // The same stop on a Field is for want of its seed: it waits to sow.
            const what = t(fieldOf(getTokenType(instance?.typeId)) ? 'problemMark.verbSow' : 'problemMark.verbGrow');
            return names.length ? t('problemMark.needsToDo', { items: joinNames(names), what }) : t('problemMark.needsItemsToDo', { what });
        }
        case ALERT.SPAWN_NO_ROOM:
            return t('problemMark.noRoomSpawn');
        case ALERT.SPAWN_MAT_FULL:
            return t('problemMark.capFull');
        default:
            return '';
    }
}
