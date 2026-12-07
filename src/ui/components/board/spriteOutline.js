import { OUTLINE_KINDS } from '../../../config/spriteFx.js';

/**
 * Which outline a sprite on the mat wears. Every outline means one thing (`OUTLINE_KINDS`, where
 * colour, thickness and priority are defined): **white** is what the pointer is on and what it
 * points to, **gold** is what is open or picked, the **thicker gold** says "look here". Where
 * several apply, the highest rank wins: look here, then the pointer, then selection.
 * Nothing is outlined by itself: a sprite at rest has none, a stopped Token says why in its reason
 * bubble, a worked Token stands in a job area (`TaskRings`), and a Search match stays bright while
 * the rest dims (`[data-find="dim"]`), with no outline.
 * The picture itself is generated from the art (`scripts/spriteFx.mjs`) and drawn by `PixelArt` /
 * the sheet animators.
 */

/** The strongest of `kinds` by `OUTLINE_KINDS` rank (falsy entries skipped), or null. */
export function strongestOutline(...kinds) {
    let best = null;
    for (const k of kinds) {
        if (!k || !OUTLINE_KINDS[k]) continue;
        if (!best || OUTLINE_KINDS[k].rank > OUTLINE_KINDS[best].rank) best = k;
    }
    return best;
}

/** A map mode's hover outline: red for Demolish. */
export const MODE_OUTLINE = Object.freeze({ demolish: 'danger' });

/**
 * A Token on the mat.
 * - `hovered`: under the pointer: white, or in a map mode the mode's colour ({@link MODE_OUTLINE}),
 *   muted grey on a Token the mode cannot act on (`unavailable`).
 * - `lit`: what the pointer points to: the hovered hero's job, a booster link while a support is
 *   carried (`supportLit.js`): white.
 * - `workable`: a carried hero could be ordered onto it: green.
 * - `selected`: its card is open: gold.
 * - `look`: the tutorial's target, a hovered Token Summary row's type, a hovered banner's subject
 *   (`lookHere.js`): the thicker gold.
 * @returns {string|null} an `OUTLINE_KINDS` kind
 */
export function tokenOutline({ hovered = false, selected = false, lit = false, workable = false, look = false, mode = null, unavailable = false } = {}) {
    const hover = hovered ? (mode ? (unavailable ? 'muted' : (MODE_OUTLINE[mode] ?? 'hover')) : 'hover') : null;
    return strongestOutline(look && 'look', hover, lit && 'hover', workable && 'work', selected && 'select');
}

/** A hero on the mat: look here, white hovered (or their Token hovered), gold while their sheet is open. */
export function heroOutline({ hovered = false, selected = false, look = false } = {}) {
    return strongestOutline(look && 'look', hovered && 'hover', selected && 'select');
}

/** A flag on the mat: white while it or its hero is hovered, gold while its hero's sheet is open. */
export function flagOutline({ hovered = false, selected = false, carried = false } = {}) {
    if (carried) return null;
    return strongestOutline(hovered && 'hover', selected && 'select');
}
