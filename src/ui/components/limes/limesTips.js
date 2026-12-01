import { LIMES_TEXT } from '../../../systems/quests/limesText.js';
import { getTokenType } from '../../../config/registries/tokenRegistry.js';
import { skillOfType } from '../../../systems/board/supportLinks.js';
import { tailInset, speechTailDrop } from '../board/SpeechFrame.jsx';

/** Limes's art: `e_slurm.png`, 32 px, its drawn pixels rows 3 to 29. */
export const LIMES_SRC = '/assets/enemies/slime/e_slurm.png';
export const LIMES_ART_PX = 32;
export const LIMES_ART_TOP = 3;
export const LIMES_ART_FOOT = 2;

/**
 * The screens the nav Limes has a tip for, most specific first, and whether each is open.
 * `screens`: `{ settings, fight, tokenType, heroId, guildHall, star, worldMap, encyclopedia, bank,
 * shopCarry, shop }` (`fight` a fight window open, `tokenType` the open card's, `star` the Hall star
 * whose Upgrade drawer is open, `shopCarry` a card carried from the Shop).
 */
const TIP_SCREENS = [
    { spot: 'settings', open: (s) => !!s.settings },
    { spot: 'fight', open: (s) => !!s.fight },
    { spot: 'tokenCard', open: (s) => !!s.tokenType },
    { spot: 'heroDrawer', open: (s) => s.heroId != null },
    { spot: 'hallStar', open: (s) => !!s.guildHall && !!s.star },
    { spot: 'guildHall', open: (s) => !!s.guildHall },
    { spot: 'worldMap', open: (s) => !!s.worldMap },
    { spot: 'encyclopedia', open: (s) => !!s.encyclopedia },
    { spot: 'bank', open: (s) => !!s.bank },
    { spot: 'shopCarry', open: (s) => !!s.shopCarry },
    { spot: 'shop', open: (s) => !!s.shop }
];

/** A card's skill for its tip: its work skill, or `'enemy'` for any enemy (they share one tip). */
function cardSkill(def) {
    if (!def) return null;
    if (def.tokenType === 'enemy') return 'enemy';
    return skillOfType(def) ?? null;
}

/**
 * Which tip the nav Limes gives: the open screen's (`LIMES_TEXT.blurbs` key), or `'mat'` with
 * none open; with a card open, also the skill of its node or building.
 * @returns {{ spot: string, skill: string|null }}
 */
export function limesTipSpot(screens = {}) {
    const open = TIP_SCREENS.find(s => s.open(screens));
    if (!open) return { spot: 'mat', skill: null };
    return { spot: open.spot, skill: open.spot === 'tokenCard' ? cardSkill(getTokenType(screens.tokenType)) : null };
}

/**
 * The tip's words: a card's skill tip (else the card's), the lesson step's line on the mat alone
 * (else the general tip), or the screen's.
 */
export function limesTipWords({ spot, skill }, step = null) {
    if (spot === 'tokenCard') return (skill && LIMES_TEXT.skillTips[skill]) || LIMES_TEXT.blurbs.tokenCard;
    if (spot === 'mat' && step?.lines?.length) return step.lines[step.index] ?? step.lines[0];
    return LIMES_TEXT.blurbs[spot] || LIMES_TEXT.blurbs.mat;
}

/** The Guidebook topic a click on Limes opens on, by the screen open (`limesTipSpot`). */
const TOPIC_BY_SPOT = Object.freeze({
    mat: 'start',
    bank: 'bank',
    shop: 'making',
    shopCarry: 'making',
    worldMap: 'atlas',
    guildHall: 'hall',
    hallStar: 'hall',
    heroDrawer: 'gear',
    tokenCard: 'mat',
    fight: 'combat',
    encyclopedia: 'encyclopedia',
    settings: 'start'
});

/** A card's topic by its skill, where one page is about that skill's work. */
const TOPIC_BY_SKILL = Object.freeze({
    mining: 'gathering',
    forestry: 'gathering',
    fishing: 'fishing',
    farming: 'fields',
    smithing: 'making',
    crafting: 'making',
    cooking: 'making',
    alchemy: 'making',
    construction: 'making',
    science: 'mastery',
    enemy: 'combat'
});

export function guidebookTopicFor({ spot, skill } = {}) {
    if (spot === 'tokenCard' && skill && TOPIC_BY_SKILL[skill]) return TOPIC_BY_SKILL[skill];
    return TOPIC_BY_SPOT[spot] || 'start';
}

/** Clear air between Limes's head and its bubble's tail, and between the bubble and the window's edges. */
const GAP_PX = 4;
const EDGE_PX = 8;
/** How far toward the mat the tail stands from Limes's middle, in halves of his width. */
const TAIL_OUT = 0.75;

/**
 * Where the nav Limes's bubble goes: over its head, reaching out toward the mat (rightward with the
 * nav on the left, leftward with it on the right), its tail on the mat's side of his head so the
 * box stays clear of the round buttons above him; never off the window; under Limes when there is
 * no room above.
 * @param {{ x: number, half: number, top: number, bottom: number }} head Limes's middle across,
 *   half his width, and his drawn top and foot, in screen pixels
 * @returns {{ left: number, top: number, above: boolean, tail: number }} screen pixels; `tail` is
 *   the tail's distance from the box's left edge
 */
export function navTipPlace(head, width, height, viewW, viewH, side = 'left') {
    const inset = tailInset(1);
    const at = side === 'right' ? head.x - TAIL_OUT * (head.half || 0) : head.x + TAIL_OUT * (head.half || 0);
    let left = side === 'right' ? Math.round(at + inset - width) : Math.round(at - inset);
    left = Math.max(EDGE_PX, Math.min(left, viewW - EDGE_PX - width));
    const aboveTop = Math.round(head.top - GAP_PX - speechTailDrop(1) - height);
    const above = aboveTop >= EDGE_PX;
    const top = above ? aboveTop : Math.round(Math.min(head.bottom + GAP_PX, viewH - EDGE_PX - height));
    const tail = Math.max(inset, Math.min(width - inset, at - left));
    return { left, top, above, tail };
}
