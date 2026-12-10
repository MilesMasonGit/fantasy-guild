import { useSyncExternalStore } from 'react';
import { GameState } from '../../../state/GameState.js';
import * as WorkCheck from '../../../systems/board/WorkCheck.js';
import * as HeroTools from '../../../systems/equipment/HeroTools.js';
import { isEnemyToken } from '../../../systems/board/BoardCombat.js';
import { workConfigOf } from '../../../systems/board/StationRecipe.js';
import { getTokenType } from '../../../config/registries/tokenRegistry.js';
import { getAllItems } from '../../../config/registries/itemRegistry.js';
import { handEntries } from '../../../config/registries/equipmentConstants.js';
import { toolItemFor, toolNeedPhrase } from '../../../config/registries/toolKinds.js';
import { isWarCamp } from '../../../config/registries/tokenConstants.js';
import { RING_REST_MS } from './hoverRest.js';
import { skillLevel } from '../../../systems/core/levelNeed.js';
import { t } from '../../../i18n/index.js';

/**
 * The drag hints: while a hero is carried over a Token, what it needs and who qualifies, each said
 * in one place.
 *
 * - **On the aimed Token**, a row of what its work asks ({@link requirementOf}): the skill at the
 * level the work asks (the selected recipe's, through `workConfigOf`) and the tool, "Req. Mining
 * 50, Pickaxe". Never a hero's own level.
 * - **On the carried hero**, one bubble of their marks ({@link marksFor}): the tool and the skill,
 * each passing or not. Every other hero shows none.
 * - **On the hero bar**, once the carried hero has rested on the Token {@link BAR_REST_MS}, each
 * hero is marked green when they meet its needs, red with what they miss ({@link barMarkOf}).
 *
 * Pass and fail are `WorkCheck.heroReason`'s own two gates read apart (`skillFailure`,
 * `toolNeedOf` with `HeroTools.fittingToolOf`), never a copy of them. A Token naming no skill
 * gates nobody (`heroReason` answers null), so it shows nothing. An enemy asks nothing: the carried
 * hero's bubble holds the weapons and shields in their hands, and nothing else is said.
 *
 * ⚠️ Worked out once as the carried hero enters a Token (`OrderDragLine` calls
 * {@link setHintTarget} as the Token under the pointer changes), and once more at the rest, never
 * per pointer move; emptied when it leaves or the drag ends.
 */

/** How long the carried hero rests on a Token before the hero bar marks who qualifies: the hover moment's. */
export const BAR_REST_MS = RING_REST_MS;

/**
 * What Token `instance`'s work asks of any hero, or null when it gates nobody (an enemy, a War
 * Camp, a Token naming no skill): `{ skill: { skillId, level }, tool: { itemId, phrase } | null }`.
 * `level` is the work's own requirement (at least 1); `tool` the lowest that will do, named as a
 * Token requirement is ("Pickaxe", "Iron Pickaxe or better").
 */
export function requirementOf(instance) {
    const def = getTokenType(instance?.typeId);
    if (!def || isEnemyToken(instance) || isWarCamp(def)) return null;
    const config = workConfigOf(def, instance);
    if (!config?.skill) return null;
    const need = WorkCheck.toolNeedOf(instance);
    const items = need ? getAllItems() : null;
    return {
        skill: { skillId: config.skill, level: Math.max(1, config.skillRequired || 0) },
        tool: need ? { itemId: toolItemFor(need, items), phrase: toolNeedPhrase(need, items) } : null
    };
}

/** Stands in for the list while the words are filled, so a language can put it where it wants; never shown. */
const LIST = '\u0001';

/**
 * A skill at a level and a tool as words to draw in order, `{ text, parts }`: each part `{ text }`,
 * `{ icon }` (a skill id) or `{ item }` (an item id), joined as a level list is ("Mining 50, Pickaxe").
 */
function needParts(skill, tool) {
    const parts = [];
    const join = t('levelNeed.join');
    if (skill) parts.push(...skillLevel(skill.skillId, skill.level).parts);
    if (tool) {
        if (parts.length) parts.push({ text: join });
        if (tool.itemId) parts.push({ item: tool.itemId });
        parts.push({ text: tool.phrase });
    }
    return parts;
}

/** `parts` set into the words `template` (one with `{list}`), as `{ text, parts }`. */
function wordsAround(template, parts) {
    const [before, after = ''] = template.split(LIST);
    const all = [...(before ? [{ text: before }] : []), ...parts, ...(after ? [{ text: after }] : [])];
    return { text: all.map(p => p.text || '').join(''), parts: all };
}

/** The aimed Token's row from {@link requirementOf}: "Req. [icon]Mining 50, [pick]Pickaxe". Null for none. */
export function requirementWords(req) {
    if (!req) return null;
    return wordsAround(t('orders.req', { list: LIST }), needParts(req.skill, req.tool));
}

/** What a hero bar mark ({@link barMarkOf}) says a hero misses: "[icon]Mining 50". Null when they pass. */
export function missingWords(mark) {
    if (!mark || mark.pass) return null;
    return wordsAround(LIST, needParts(mark.skill, mark.tool));
}

/**
 * One hero's marks for Token `instance`, or null for none:
 * `{ kind: 'work', tool: { itemId, pass } | null, skill: { skillId, level, pass } }` or
 * `{ kind: 'hands', items: [itemId, ...] }`. `level` is what the work asks ({@link requirementOf}),
 * not the hero's own.
 */
export function marksFor(heroId, instance) {
    const def = getTokenType(instance?.typeId);
    if (!def || !heroId) return null;
    // A War Camp hands out only fights: its hint is the same as an enemy's.
    if (isEnemyToken(instance) || isWarCamp(def)) {
        const hero = heroRecord(heroId);
        const items = hero ? handEntries(hero).map(e => e.itemId).filter(id => !HeroTools.isToolItem(id)) : [];
        return items.length ? { kind: 'hands', items } : null;
    }
    const config = workConfigOf(def, instance);
    if (!config?.skill) return null;
    const skill = {
        skillId: config.skill,
        level: Math.max(1, config.skillRequired || 0),
        pass: WorkCheck.skillFailure(heroId, config, instance?.id ?? null) === null
    };
    const need = WorkCheck.toolNeedOf(instance);
    let tool = null;
    if (need) {
        const own = HeroTools.fittingToolOf(heroId, need);
        const itemId = own || toolItemFor(need, getAllItems());
        if (itemId) tool = { itemId, pass: own !== null };
    }
    return { kind: 'work', tool, skill };
}

/**
 * Hero `heroId`'s mark on the hero bar for Token `instance`, or null when it gates nobody:
 * `{ pass, skillId, skill: { skillId, level } | null, tool: { itemId, phrase } | null }`, `skill` and `tool`
 * being what they miss (both null when they pass).
 */
export function barMarkOf(heroId, instance) {
    const marks = marksFor(heroId, instance);
    if (marks?.kind !== 'work') return null;
    const req = requirementOf(instance);
    const skill = marks.skill.pass ? null : { skillId: marks.skill.skillId, level: marks.skill.level };
    const tool = marks.tool && !marks.tool.pass && req?.tool ? req.tool : null;
    return { pass: !skill && !tool, skillId: marks.skill.skillId, skill, tool };
}

function heroRecord(heroId) {
    return (GameState.state?.heroes || []).find(h => h?.id === heroId) || null;
}

let targetId = null;
let carriedId = null;
let carried = null;
let bar = new Map();
let restTimer = null;
const listeners = new Set();

function emit() {
    for (const fn of listeners) fn();
}

function stopRest() {
    if (restTimer !== null) clearTimeout(restTimer);
    restTimer = null;
}

/**
 * Aim the hints at Token `instance`, carried hero `heroId` (their marks worked out now, the bar's
 * after {@link BAR_REST_MS} on it), or put them out with null. The same Token and hero again is a
 * no-op.
 */
export function setHintTarget(instance, heroId = null) {
    const id = instance?.id ?? null;
    const hero = id ? heroId : null;
    if (id === targetId && hero === carriedId) return;
    targetId = id;
    carriedId = hero;
    stopRest();
    const nextCarried = id && hero ? marksFor(hero, instance) : null;
    const changed = nextCarried !== carried || bar.size > 0;
    carried = nextCarried;
    bar = new Map();
    if (id && requirementOf(instance)) {
        restTimer = setTimeout(() => {
            restTimer = null;
            const next = new Map();
            for (const h of GameState.state?.heroes || []) {
                const mark = h?.id ? barMarkOf(h.id, instance) : null;
                if (mark) next.set(h.id, mark);
            }
            if (next.size === 0) return;
            bar = next;
            emit();
        }, BAR_REST_MS);
    }
    if (changed) emit();
}

/** Hero `heroId`'s marks now: the carried hero's only, else null. The same object until the aim changes. */
export function hintsOf(heroId) {
    return heroId && heroId === carriedId ? carried : null;
}

/** Hero `heroId`'s mark on the hero bar now, or null (before the rest, off a Token). */
export function barHintOf(heroId) {
    return bar.get(heroId) || null;
}

/** Whether the carried hero shows marks now. */
export function hintsShowing() {
    return carried !== null;
}

export function subscribeHints(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

/** Hero `heroId`'s marks; redraws its caller only as the aim changes. */
export function useHeroHints(heroId) {
    return useSyncExternalStore(subscribeHints, () => hintsOf(heroId), () => null);
}

/** Hero `heroId`'s mark on the hero bar; redraws its caller only as the aim changes or the rest comes. */
export function useBarHint(heroId) {
    return useSyncExternalStore(subscribeHints, () => barHintOf(heroId), () => null);
}
