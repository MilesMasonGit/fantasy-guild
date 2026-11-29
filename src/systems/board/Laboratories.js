// a Laboratory: the kind it studies, the Token of that kind it studies now, and the kinds in its reach to pick

import { getTokenType } from '../../config/registries/tokenRegistry.js';
import { getRecipe } from '../../config/registries/recipePoolRegistry.js';
import { getEnemyProfile } from '../../config/registries/enemyProfile.js';
import { LABORATORY_KIND, laboratoryOf } from '../../config/registries/mastery.js';
import { stationKindOf } from '../effects/statements.js';
import * as BoardState from './BoardState.js';
import * as Demolition from './Demolition.js';
import * as Respawn from './Respawn.js';
import * as Fields from './Fields.js';
import * as Hand from './Hand.js';
import * as Mastery from '../progression/Mastery.js';
import { tokensInReach, writePick } from './reachPick.js';

/**
 * Science's one building. A **Laboratory** is a station that works as Science with the station kind
 * `laboratory` (`mastery.LABORATORY_KIND`); it runs no recipe. The player picks, on its card, one
 * **kind** in its reach to study (`instance.studyKind`, the kind's id, saved): a vein's, a tree's, a
 * bush's, a Field's crop, a Fishing Spot's, an enemy's (never its camp), any kind with mastery
 * (`Mastery.isMasteryKind`) at a level the Laboratory reaches (`laboratory.maxLevel`,
 * `mastery.laboratoryOf`; an enemy's level is its own). A kind is offered only while a Token of it
 * stands in reach.
 *
 * Each cycle its hero studies whichever Token of that kind stands in reach, nearest first
 * ({@link targetOf}), and gives mastery XP to the kind, guild-wide (`Studies.js`). A study never
 * wears the Token: no charge, no Stump, no harvest, no spot moving on; an enemy is not fought or
 * harmed, and a hero may fight it as ever. Its hero needs the kind's level in Science
 * (`StationRecipe.workConfigOf` folds it in, as a recipe's level) and learns about what working (or
 * fighting) that kind teaches ({@link studyXpOf}).
 *
 * While no Token of the kind stands in reach to study (the vein resting, the tree a Stump growing
 * back, the Field with nothing ripe, the camp's next enemy not yet out) the Laboratory waits, its hero
 * beside it, and studies on when one is back. A kind at mastery level 99 is studied no more.
 *
 * ⚠️ Read side only: nothing here adds mastery XP, so the recipe resolver and the work check can ask
 * it without an import cycle through the spawners and the charges.
 */

const labMemo = new WeakMap();

/** Whether a Token type is a Laboratory: a station of the Laboratory kind. Kept per definition. */
export function isLaboratory(def) {
    if (!def || typeof def !== 'object') return false;
    let answer = labMemo.get(def);
    if (answer === undefined) {
        answer = stationKindOf(def) === LABORATORY_KIND;
        labMemo.set(def, answer);
    }
    return answer;
}

/** The highest Token level a Laboratory studies, or null for any. */
export function maxLevelOf(lab) {
    return laboratoryOf(getTokenType(lab?.typeId)).maxLevel;
}

/**
 * Why a Laboratory may not study a kind, or null when it may: `'none'` for no kind with mastery,
 * `'level'` for a kind above the Laboratory's reach, `'mastered'` for a kind at mastery level 99.
 */
export function kindRefusalOf(lab, kind) {
    if (!lab || !Mastery.isMasteryKind(kind)) return 'none';
    const cap = maxLevelOf(lab);
    if (cap != null && Mastery.levelOf(kind) > cap) return 'level';
    if (Mastery.isMastered(kind)) return 'mastered';
    return null;
}

/** The kind a Token on the mat lends a Laboratory, or null: never the Laboratory itself, a camp, a Foundation, one marked for demolition. */
function kindLentBy(lab, token) {
    if (!token?.typeId || token.id === lab.id || Demolition.isMarked(token)) return null;
    const def = getTokenType(token.typeId);
    if (!def || def.spawner || def.foundation || isLaboratory(def)) return null;
    const kind = Mastery.kindOf(token);
    return Mastery.isMasteryKind(kind) ? kind : null;
}

/** The art a kind shows: its own Token type's, or for a crop the Token it grows in. */
function artOf(kind, token) {
    return getTokenType(kind) ? kind : token.typeId;
}

/**
 * Every kind with mastery a Token in `lab`'s reach is of, in the order its nearest Token stands
 * (then the earlier placed), as `{ kind, typeId, level, refusal, tokens }`: `typeId` the art,
 * `tokens` the kind's Tokens in reach, nearest first, `refusal` null for a kind it may study, else
 * `'level'` or `'mastered'` (the card shows those, greyed).
 */
export function candidatesOf(lab) {
    if (!lab) return [];
    const byKind = new Map();
    for (const token of tokensInReach(lab)) {
        const kind = kindLentBy(lab, token);
        if (!kind) continue;
        const seen = byKind.get(kind);
        if (seen) seen.tokens.push(token);
        else byKind.set(kind, { kind, typeId: artOf(kind, token), level: Mastery.levelOf(kind), refusal: kindRefusalOf(lab, kind), tokens: [token] });
    }
    return [...byKind.values()];
}

/** The kinds `lab` may pick now, in reach order. */
export function kindsInReach(lab) {
    return candidatesOf(lab).filter(c => c.refusal === null).map(c => c.kind);
}

/**
 * The kind `lab` is set to study, while it is one it may (a kind with mastery, within its level),
 * mastered or not, whether or not a Token of it stands in reach. Null otherwise. ⚠️ The pick is kept
 * when it fails, so it holds again once it may; only the player's next pick replaces it.
 */
export function pickedKindOf(lab) {
    const kind = lab?.studyKind;
    if (typeof kind !== 'string' || !kind) return null;
    const refusal = kindRefusalOf(lab, kind);
    return refusal === null || refusal === 'mastered' ? kind : null;
}

/**
 * Whether a Token cannot be studied now, so a study waits for another: in the player's hand, resting
 * until it comes back, a stage with no work of its own (a Stump growing back), a Field with nothing ripe.
 */
export function isNodeAway(token) {
    if (!token) return true;
    if (Hand.isInHand(token.id)) return true;
    const def = getTokenType(token.typeId);
    if (Fields.isField(def)) return Fields.stageOf(token, def) !== Fields.STAGE.RIPE;
    if (!def?.config) return true;
    return Respawn.isResting(token, def);
}

/** The Token `lab` studies now: the nearest of its picked kind in reach that is not away, or null. */
export function targetOf(lab) {
    const kind = pickedKindOf(lab);
    if (!kind) return null;
    for (const token of tokensInReach(lab)) {
        if (kindLentBy(lab, token) === kind && !isNodeAway(token)) return token;
    }
    return null;
}

/**
 * Set the kind a Laboratory studies: the only writer of `studyKind`. Refused unless `kind` is one of
 * {@link kindsInReach}. A new pick starts the cycle from zero and says so (`TILE_CHANGED`), as a
 * station's new recipe does.
 * @returns {boolean} whether the pick was taken
 */
export function setStudyKind(lab, kind) {
    if (!lab || !isLaboratory(getTokenType(lab.typeId))) return false;
    if (!kindsInReach(lab).includes(kind)) return false;
    return writePick(lab, 'studyKind', kind);
}

/**
 * What a Laboratory is doing now, for the recipe resolver: `{ ok: true, node, kind }` while it can
 * study (`node` the Token it studies), else `{ ok: false, reason, kind? }`: `choose_node` with no
 * (valid) kind chosen, `mastered` for a kind at mastery level 99, `node_away` while no Token of the
 * kind stands in reach to study.
 */
export function studyOf(lab) {
    const kind = pickedKindOf(lab);
    if (!kind) return { ok: false, reason: 'choose_node' };
    if (Mastery.isMastered(kind)) return { ok: false, reason: 'mastered', kind };
    const node = targetOf(lab);
    if (!node) return { ok: false, reason: 'node_away', kind };
    return { ok: true, node, kind };
}

/** Whether a Laboratory waits for a Token of its kind (`WorkCheck.isAway` asks it of every held Token). */
export function isWaiting(lab, def = getTokenType(lab?.typeId)) {
    return isLaboratory(def) && studyOf(lab).reason === 'node_away';
}

/**
 * The level a hero needs in Science to study the Laboratory's kind: the kind's level (a node's
 * gathering level, an enemy's level), 0 with no (valid) kind chosen. `StationRecipe.workConfigOf`
 * folds it into `skillRequired`.
 */
export function studyLevelOf(lab) {
    const kind = pickedKindOf(lab);
    return kind ? Mastery.levelOf(kind) : 0;
}

const xpMemo = new WeakMap();

/**
 * The Science XP one study of `kind` teaches: what one action on it teaches its worker, so a higher
 * Token teaches more. A node's cycle XP (its config's), a crop's recipe XP, an enemy's kill XP (its
 * level's, or its own written number); at least 1. `fallback` (the Laboratory's own) when the kind
 * names none. Kept per definition.
 */
export function studyXpOf(kind, fallback = 0) {
    const def = getTokenType(kind);
    const holder = def || getRecipe(kind);
    if (!holder) return fallback;
    let xp = xpMemo.get(holder);
    if (xp === undefined) {
        const raw = def ? (def.enemy ? getEnemyProfile(kind)?.xpAwarded : def.config?.xp) : holder.xp;
        const n = Number(raw);
        xp = raw != null && raw !== '' && Number.isFinite(n) ? Math.max(1, Math.round(n)) : null;
        xpMemo.set(holder, xp);
    }
    return xp ?? fallback;
}

/** The Laboratories on the mat, remembered while nothing arrives or leaves. */
let labsKept = { tokens: null, version: -1, list: [] };

/** Every Laboratory on the mat. */
export function laboratoriesOnMat() {
    const { tokens, version } = BoardState.membershipVersion();
    if (labsKept.tokens !== tokens || labsKept.version !== version) {
        labsKept = { tokens, version, list: BoardState.tokens().filter(t => isLaboratory(getTokenType(t.typeId))) };
    }
    return labsKept.list;
}

/**
 * Whether a hero is studying `node` from a Laboratory now: one worked, set to its kind, studies it.
 * A Fishing Spot studied so counts as worked: it does not drift off unworked (`TimedChanges`).
 */
export function isStudied(node) {
    if (!node?.id) return false;
    for (const lab of laboratoriesOnMat()) {
        if (typeof lab.studyKind === 'string' && BoardState.workerOf(lab.id) && targetOf(lab)?.id === node.id) return true;
    }
    return false;
}
