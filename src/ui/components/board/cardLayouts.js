import { enemyProfileOf } from '../../../config/registries/enemyProfile.js';
import { isHideout } from '../../../systems/board/Hideouts.js';
import { isLaboratory } from '../../../systems/board/Laboratories.js';

/**
 * The middle of a Token card per skill or kind, inside the one frame: the status strips first,
 * then the stat line, then the choice (recipe, crop, build, call, camp, kind), then the rest in the card's
 * usual order, the mastery dial last. Each layout names the order of its sections by key; a key
 * a card has no section for is skipped, and a section no layout names keeps its place after them.
 */

/** The sections a card can show, by key. */
export const CARD_SECTION = Object.freeze({
    STATUS: 'status',
    STATS: 'stats',
    CHOICE: 'choice',
    PROBLEM: 'problem',
    REQUIRES: 'requires',
    LOOT: 'loot',
    RARE: 'rare',
    BONUS: 'bonus',
    FISH: 'fish',
    CATCH: 'catch',
    SECOND: 'second',
    LIFECYCLE: 'lifecycle',
    SUPPORT: 'support',
    MORE: 'more',
    MASTERY: 'mastery'
});

const S = CARD_SECTION;

const STANDARD = Object.freeze([
    S.STATUS, S.STATS, S.CHOICE, S.PROBLEM, S.REQUIRES, S.LOOT, S.RARE, S.BONUS, S.FISH, S.CATCH, S.SECOND,
    S.LIFECYCLE, S.SUPPORT, S.MORE, S.MASTERY
]);

/**
 * Each layout's order. Crime, Summoning, Science and Enchanting have their own entry so their
 * middles can part from the standard one; today they keep it (Enchanting until its content exists).
 */
export const CARD_LAYOUTS = Object.freeze({
    standard: STANDARD,
    enemy: STANDARD,
    crime: STANDARD,
    summoning: STANDARD,
    science: STANDARD,
    enchanting: STANDARD
});

/** Which layout a Token's card takes. */
export function layoutOf(def, activity = null) {
    if (!def) return 'standard';
    if (enemyProfileOf(def)) return 'enemy';
    if (isHideout(def)) return 'crime';
    if (isLaboratory(def)) return 'science';
    if (def.summonCircle) return 'summoning';
    if (activity && CARD_LAYOUTS[activity]) return activity;
    return 'standard';
}

/** `sections` (`{ key, node }`) in the layout's order; the sort is stable, so a key's own sections keep theirs. */
export function inLayoutOrder(sections, layout = 'standard') {
    const order = CARD_LAYOUTS[layout] || STANDARD;
    const rank = (key) => {
        const i = order.indexOf(key);
        return i < 0 ? order.length : i;
    };
    return sections
        .map((s, i) => ({ s, i }))
        .sort((a, b) => (rank(a.s.key) - rank(b.s.key)) || (a.i - b.i))
        .map(({ s }) => s);
}
