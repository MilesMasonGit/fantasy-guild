
import * as Flags from '../../../systems/board/Flags.js';
import * as BoardState from '../../../systems/board/BoardState.js';
import * as Demolition from '../../../systems/board/Demolition.js';
import * as Growth from '../../../systems/board/Growth.js';
import { tokenName, getTokenType } from '../../../config/registries/tokenRegistry.js';
import { isEnemyDef } from '../../../config/registries/enemyProfile.js';
import { isWarCamp } from '../../../config/registries/tokenConstants.js';
import { getAllItems } from '../../../config/registries/itemRegistry.js';
import { neededToolOf, toolNeedPhrase } from '../../../config/registries/toolKinds.js';
import { withArticle } from '../../../systems/effects/toolNames.js';
import { GameState } from '../../../state/GameState.js';
import { skipHint } from './boardConstants.js';
import { ALERT } from '../../../systems/board/boardEvents.js';
import { workConfigOf } from '../../../systems/board/StationRecipe.js';
import { levelNeed, heroLevel } from '../../../systems/core/levelNeed.js';
import { problemOf, problemText, toneOfSeverity } from './problemMark.js';
import { SPEECH_TONE } from './speechTone.js';
import { bubblesOf } from './speechBubbles.js';
import { t } from '../../../i18n/index.js';
import { countdownText } from '../../../utils/Formatters.js';

/**
 * The words for orders, in one place: the roster's status line and why a hero passed a Token
 * over.
 * ⚠️ Read live, when asked. Skips are runtime records that change without an event (a flag
 * re-checks every second), so callers ask at hover time rather than projecting these into
 * React state.
 */

/** "a Pickaxe", "an Iron Pickaxe or better": the tool a Token's work needs, or null. */
function toolOfType(typeId) {
    const need = neededToolOf(getTokenType(typeId));
    return need ? withArticle(toolNeedPhrase(need, getAllItems())) : null;
}

function heroName(heroId) {
    if (!heroId) return null;
    return (GameState.state?.heroes || []).find(h => h?.id === heroId)?.name || 'A hero';
}

/**
 * The type of what `heroId` is waiting for (`Flags.waitingOf`), or null: a busy enemy (every
 * fight is one-on-one), a resting node in reach that they work the moment it is back, or the next
 * enemy an enemy camp they were sent to spawns.
 */
export function waitingTypeOf(heroId) {
    const waiting = Flags.waitingOf(heroId);
    // At an enemy camp with nothing standing: the next spawn, named by what it spawns.
    if (waiting?.typeId) return waiting.typeId;
    return waiting?.instanceId ? BoardState.getTokenById(waiting.instanceId)?.typeId ?? null : null;
}

/** The skip hint key for a skip: `claimed` reads as a fight when the Token is an enemy. */
function hintKey(reason, typeId) {
    return reason === Flags.SKIP.CLAIMED && isEnemyDef(getTokenType(typeId)) ? 'claimed_fight' : reason;
}

/** A healing hero's time left, or null when they are not healing. */
function healingLeftMs(heroId) {
    const hero = (GameState.state?.heroes || []).find(h => h?.id === heroId);
    return hero?.status === 'wounded' ? (hero.woundedRemainingMs ?? 0) : null;
}

/**
 * What a hero is doing, in a few words: "Working: Oak Tree" · "Walking to: Oak Tree" · "Waiting
 * for Oak Stump" · "Idle" · "Healing 3m 12s". Read live.
 */
export function flagStatusLine(heroId) {
    const healing = healingLeftMs(heroId);
    const s = Flags.statusOf(heroId);
    if (s.state === 'returning') return s.limping ? t('orders.limpingHome') : t('orders.headingHome');
    if (healing != null) return t('orders.healingShort', { time: countdownText(healing) });
    return dockStatusLine({ ...s, waitingFor: s.state === 'idle' ? waitingTypeOf(heroId) : null });
}

/**
 * Why `heroId` skipped a Token, as a line's tail: a level too low in the level writer's words,
 * "Needs Mining 15 (Ana: 12)"; anything else as its short hint, "needs materials".
 */
function skipTail(reason, instanceId, typeId, heroId, extra) {
    if (reason === ALERT.ACCESS) {
        const config = workConfigOf(getTokenType(typeId), BoardState.getTokenById(instanceId));
        if (config?.skill) {
            const hero = (GameState.state?.heroes || []).find(h => h?.id === heroId);
            return levelNeed(config.skill, Math.max(1, Number(config.skillRequired) || 1), heroLevel(hero, config.skill)).text;
        }
    }
    return skipHint(hintKey(reason, typeId), extra);
}

/** One skipped Token as "Iron Forge — needs materials"; `heroId` is the hero who skipped it. */
export function skipLine(skip, heroId = null) {
    const holder = skip.reason === Flags.SKIP.CLAIMED ? heroName(BoardState.heroOfInstance(skip.instanceId)) : null;
    return `${tokenName(skip.typeId) || 'A Token'} — ${skipTail(skip.reason, skip.instanceId, skip.typeId, heroId, { holder, tool: toolOfType(skip.typeId) })}`;
}

/**
 * A status line from `Flags.statusOf` (plus `waitingFor`, the type of what the hero waits for,
 * {@link waitingTypeOf}): Working: X · Fighting: X · Demolishing: X · Walking to: X · Waiting for X · Nothing to work near X (a
 * camp) · Idle. A hero with nothing to do is "Idle" however they got there: no order, a spot, a
 * job gone for good or at the Guild Hall alike.
 */
export function dockStatusLine(status) {
    const token = (typeId) => tokenName(typeId) || 'a Token';
    switch (status?.state) {
        case 'working':
            if (isEnemyDef(getTokenType(status.typeId))) return t('orders.fighting', { token: token(status.typeId) });
            if (Demolition.isMarked(BoardState.getTokenById(status.instanceId))) return t('orders.demolishing', { token: token(status.typeId) });
            return t('orders.working', { token: token(status.typeId) });
        case 'walking': return status.instanceId ? t('orders.walkingTo', { token: token(status.typeId) }) : t('orders.walkingSpot');
        case 'idle':
            if (status.needsJob) return t('orders.idle');
            if (status.waitingFor) return t('orders.waitingFor', { token: token(status.waitingFor) });
            if (status.campId) {
                const campType = BoardState.getTokenById(status.campId)?.typeId;
                return t(isWarCamp(getTokenType(campType)) ? 'orders.warCampIdle' : 'orders.campIdle', { camp: token(campType) });
            }
            return t('orders.idle');
        case 'returning': return status.limping ? t('orders.limpingHome') : t('orders.headingHome');
        default: return t('orders.idle');
    }
}

/** A hero's alert on the roster: a wound, or something only the player can put right. */
export const ROSTER_ALERT = Object.freeze({ WOUNDED: 'wounded', ACT: 'act' });

/**
 * Whether only the player can get this hero going: no order, a spot, a job gone, an order they
 * cannot work (tool, level), or a Token stuck under them (ingredients, no recipe). Waiting by a
 * Token coming back, or for another hero to finish, is their job.
 * ⚠️ The same answer as `BoardRunner.isHeroIdle` (`HeroBarAlerts.test.js` pins it), but that reads
 * the hero through `HeroManager.getHero`, which can rebuild a hero: not from a selector.
 */
function playerMustAct(heroId) {
    const s = Flags.statusOf(heroId);
    if (s.state === 'docked' || s.state === 'returning' || s.needsJob) return true;
    if (s.state === 'working') return !!BoardState.getTokenById(s.instanceId)?.alert;
    if (s.state === 'walking' && s.instanceId) return false;
    return s.order === 'spot' || !Flags.waitingOf(heroId);
}

/** Which alert a hero wears, or null. */
export function rosterAlertOf(heroId) {
    if (healingLeftMs(heroId) != null) return ROSTER_ALERT.WOUNDED;
    return playerMustAct(heroId) ? ROSTER_ALERT.ACT : null;
}

/**
 * "Iron Forge: Needs Coal": a Token and exactly what it lacks, in its tone, or null when it is no
 * such problem.
 */
function stuckLine(typeId, instanceId, stuck) {
    const problem = problemOf({ ...stuck, typeId });
    return problem ? { line: `${tokenName(typeId)}: ${problemText(problem, instanceId)}`, tone: toneOfSeverity(problem.severity) } : null;
}

const plain = (line) => ({ line, tone: SPEECH_TONE.PLAIN });
const gold = (line) => ({ line, tone: SPEECH_TONE.ATTENTION });

/**
 * {@link flagStatusLine} in its tone: gold for a hero with no task, waiting or healing (all clear
 * by themselves, or are "Idle"), plain for one at work, walking or heading home.
 */
function statusBubble(heroId, s) {
    const line = flagStatusLine(heroId);
    if (healingLeftMs(heroId) != null) return gold(line);
    if (s.state === 'working' || s.state === 'walking' || s.state === 'returning') return plain(line);
    return gold(line);
}

/**
 * What the hover bubble says, and its tone: {@link flagStatusLine}, except where that would only
 * say "Idle" or "Working" of a hero who is stuck, where it says what is in the way, gold while it
 * will clear by itself and red while only the player can clear it. Read live.
 * @returns {{line: string, tone: string}}
 */
export function rosterBubbleOf(heroId) {
    const s = Flags.statusOf(heroId);
    if (healingLeftMs(heroId) != null || s.order !== 'token') return statusBubble(heroId, s);
    if (s.instanceId) {
        const instance = BoardState.getTokenById(s.instanceId);
        return (instance && stuckLine(instance.typeId, instance.id, { alert: instance.alert })) || statusBubble(heroId, s);
    }
    if (Flags.waitingOf(heroId)) return statusBubble(heroId, s);
    const skip = Flags.skipsOfHero(heroId).find(sk => sk.reason !== Flags.SKIP.CLAIMED);
    if (skip) {
        const stuck = stuckLine(skip.typeId, skip.instanceId, { alert: skip.reason });
        if (stuck) return stuck;
        // Bait, arrows, a fishing level: the hero's own need says how bad it is.
        const said = bubblesOf(heroId).find(b => b.about === skip.instanceId);
        return { line: skipLine(skip), tone: said?.tone === SPEECH_TONE.ATTENTION ? SPEECH_TONE.ATTENTION : SPEECH_TONE.CANT };
    }
    const pinned = s.campId ? null : Flags.pinnedTokenOf(heroId);
    if (!pinned) return statusBubble(heroId, s);
    return stuckLine(pinned.typeId, pinned.id, { growth: Growth.growthAlertOf(pinned.id) })
        || gold(t('orders.nothingAt', { token: tokenName(pinned.typeId) }));
}

/** The words of {@link rosterBubbleOf}. Read live. */
export function rosterBubbleLine(heroId) {
    return rosterBubbleOf(heroId).line;
}

/**
 * The roster's one-word state for a hero, from `Flags.statusOf` alone: `hurt` (healing from a
 * defeat), `busy` (an order on a Token: working it, walking to it, or waiting by it) or `idle` (no
 * order, a spot order, or a job gone for good).
 */
export function rosterStateOf(heroId) {
    if (healingLeftMs(heroId) != null) return 'hurt';
    const s = Flags.statusOf(heroId);
    if (s.needsJob) return 'idle';
    if (s.state === 'working') return 'busy';
    return s.order === 'token' ? 'busy' : 'idle';
}
