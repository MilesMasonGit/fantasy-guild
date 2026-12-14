/**
 * The waiting speech bubbles a hero raises (`speechBubbles.js`), each with the condition that
 * clears it: running out of what the work needs, and fish above the hero's level.
 * A need names the Token it is about (`about`): that Token says it too, in its reason bubble, and
 * while the hero stands at it the Token speaks for both (`HeroBubbleLayer`). Its tone is the
 * problem's: gold while it will clear by itself, red while only the player can clear it.
 */

import { GameState } from '../../../state/GameState.js';
import { BOARD_EVENTS, ALERT } from '../../../systems/board/boardEvents.js';
import { ENGINE_EVENTS } from '../../../systems/core/engineEvents.js';
import * as BoardState from '../../../systems/board/BoardState.js';
import * as Flags from '../../../systems/board/Flags.js';
import { getItem } from '../../../config/registries/itemRegistry.js';
import { getGrid, categoryOfItem, isConsumableCategory } from '../../../config/registries/equipmentConstants.js';
import { getTokenType } from '../../../config/registries/tokenRegistry.js';
import { getSkill } from '../../../config/registries/skillRegistry.js';
import * as WorkCheck from '../../../systems/board/WorkCheck.js';
import { availableOf } from '../../../systems/board/InputAllocator.js';
import { raiseBubble } from './speechBubbles.js';
import { t } from '../../../i18n/index.js';
import { SPEECH_TONE } from './speechTone.js';
import { isEnemyDef } from '../../../config/registries/isEnemyDef.js';

function heroRecord(heroId) {
    return (GameState.state?.heroes || []).find(h => h?.id === heroId) || null;
}

/** The order a hero has now, as a number to compare: another order is another job. Null for none. */
function jobOf(heroId) {
    const flag = BoardState.flagOf(heroId);
    if (!flag) return null;
    return flag.plantedAt ?? flag.pinnedTo ?? 0;
}

/** The key a hero's "Needs {item}" is raised under: one per item. */
export const needsItemKey = (itemId) => `needs:${itemId}`;

/**
 * What may put the item back within reach (the Bank, or loot on the floor the work also draws on),
 * or take the work away (another order, sent home, knocked out).
 */
const NEEDS_CHECK_ON = Object.freeze([
    ENGINE_EVENTS.INVENTORY_UPDATED,
    ENGINE_EVENTS.HERO_EQUIPMENT_CHANGED,
    BOARD_EVENTS.SPRITES_CHANGED,
    ENGINE_EVENTS.HEROES_UPDATED,
    ENGINE_EVENTS.HERO_DEPLOYED,
    BOARD_EVENTS.HERO_MOVED
]);

/** Whether the hero carries `itemId` in a consumable cell, as bait is carried. */
function carries(hero, itemId) {
    if (!hero) return false;
    return getGrid(hero).some(id => id === itemId && isConsumableCategory(categoryOfItem(id)));
}

/**
 * Which problem a need for an item is, by the Token it is about: arrows at an enemy, bait carried
 * to a water, a seed a Field let go for, else an input.
 */
function itemReasonOf(about, { carried, leftFrom }) {
    if (isEnemyDef(getTokenType(BoardState.getTokenById(about)?.typeId))) return ALERT.NO_AMMO;
    if (carried) return ALERT.NO_BAIT;
    if (leftFrom) return ALERT.GROW_NEEDS_ITEM;
    return ALERT.INPUTS;
}

/**
 * The bubble for a hero whose work stops for want of `itemId`: "Needs Coal", the same words
 * whether they ran dry or never had any. It stands until `quantity` of it is within reach again
 * (and, when it must be `carried`, as bait is, until the hero carries it too), or the hero is given
 * another job (or none), as broken gear's does. A hero who let go of Token `leftFrom` for it is past
 * the need once they work that Token again (a Trap taken up in place of a rod needs no bait).
 * Gold while the guild only has to make more of it; red while the hero must be given it to carry.
 * `about` is the Token the need is for.
 */
export function needsItemSpec(heroId, itemId, { quantity = 1, carried = false, leftFrom = null, about = leftFrom } = {}) {
    const needed = Math.max(1, Number(quantity) || 1);
    const job = jobOf(heroId);
    return {
        key: needsItemKey(itemId),
        text: t('messages.needs', { item: getItem(itemId)?.name || itemId }),
        tone: carried
            ? () => (carries(heroRecord(heroId), itemId) ? SPEECH_TONE.ATTENTION : SPEECH_TONE.CANT)
            : SPEECH_TONE.ATTENTION,
        about,
        reason: about ? itemReasonOf(about, { carried, leftFrom }) : null,
        holds: () => {
            const hero = heroRecord(heroId);
            if (!hero || jobOf(heroId) !== job) return false;
            if (leftFrom && BoardState.workTokenOf(heroId) === leftFrom) return false;
            return availableOf(itemId) < needed || (carried && !carries(hero, itemId));
        },
        checkOn: NEEDS_CHECK_ON
    };
}

/** The key a hero's "Needs Fishing 40" is raised under: one per skill and level. */
export const needsLevelKey = (skill, level) => `needs:level:${skill}:${level}`;

/** A skill's name for the player ("Fishing"), else the id. */
function skillName(skill) {
    return getSkill(skill)?.name || String(skill || '');
}

/**
 * The bubble for a hero stopped at water `instanceId` because its fish are above them: "Needs
 * Fishing 40". It stands while they keep the job and have not gone back to work on it.
 */
export function needsLevelSpec(heroId, { instanceId, skill, level }) {
    const job = jobOf(heroId);
    return {
        key: needsLevelKey(skill, level),
        text: t('messages.needsLevel', { skill: skillName(skill), level }),
        tone: SPEECH_TONE.CANT,
        about: instanceId,
        reason: ALERT.FISH_LEVEL,
        holds: () => {
            if (!heroRecord(heroId) || jobOf(heroId) !== job) return false;
            if (BoardState.workTokenOf(heroId) === instanceId) return false;
            const at = BoardState.getTokenById(instanceId);
            return !!at && WorkCheck.baitReason(heroId, at) === ALERT.FISH_LEVEL;
        },
        checkOn: NEEDS_CHECK_ON
    };
}

/** Raise {@link needsLevelSpec} for a `CATCH_NEEDS_LEVEL` payload, once: a bubble already up is kept. */
export function raiseNeedsLevel({ heroId, instanceId, skill, level } = {}) {
    if (!heroId || !instanceId || !(level > 0)) return false;
    return raiseBubble(heroId, needsLevelSpec(heroId, { instanceId, skill, level }), { keepExisting: true });
}

/**
 * A hero's work stops for want of an item (a station's Coal or Food, a fight's arrows, a catch's
 * bait, a field's seed): the hero says "Needs {item}" until it is within reach again or the player
 * hovers or clicks it. Safe to call each time the engine says it again: a bubble already up for
 * that item, drawn or dismissed, is left as it is.
 *
 * @param {string} heroId
 * @param {string} itemId
 * @param {{quantity?: number, carried?: boolean, leftFrom?: string|null, about?: string|null}} [options]
 *   how many the work takes at once (default 1); `carried` when the hero must carry it in a
 *   consumable cell as well (bait); `leftFrom`, the Token the hero let go of for it; `about`, the
 *   Token the need is for (default `leftFrom`)
 * @returns {boolean} whether a bubble was raised
 */
export function raiseNeedsItem(heroId, itemId, { quantity = 1, carried = false, leftFrom = null, about = leftFrom } = {}) {
    if (!heroId || !itemId) return false;
    return raiseBubble(heroId, needsItemSpec(heroId, itemId, { quantity, carried, leftFrom, about }), { keepExisting: true });
}

/**
 * After a load, a hero ordered onto a station still short of an input says so again. Read from the
 * order, which is saved, when the hero's claim on the station is not back yet.
 */
export function rebuildNeedsItem(raise) {
    for (const hero of GameState.state?.heroes || []) {
        if (!hero?.id) continue;
        const flag = BoardState.flagOf(hero.id);
        const at = BoardState.getTokenById(BoardState.workTokenOf(hero.id))
            || (flag && !Flags.isSpot(flag) ? BoardState.getTokenById(flag.pinnedTo) : null);
        if (!at) continue;
        // Asked of the rules, not read off the Token's alert, which the first tick after a load raises.
        const found = WorkCheck.fixableReason(at.id, at, hero.id);
        if (found.reason !== ALERT.INPUTS) continue;
        const missing = found.inputCheck?.missing?.[0];
        if (!missing?.itemId) continue;
        raise(hero.id, needsItemSpec(hero.id, missing.itemId, { quantity: missing.needed, about: at.id }));
    }
}
