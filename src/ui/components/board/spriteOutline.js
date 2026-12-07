/**
 * Outlines: **gold = the Token whose card is open, white = hovered**, in that order when both are
 * true. A stopped Token has no outline: it says why in its reason bubble (`TokenSpeech`). The picture itself is generated from the art (`scripts/spriteFx.mjs`)
 * and drawn by `PixelArt` / the sheet animators.
 * - **Working** has no outline: a worked Token and its heroes stand in a job area (`TaskRings`).
 * The green outline (`'work'`) is kept for other uses: a Token a carried hero could be ordered
 * onto (`MatToken`), a drag mark that passes (`DragMarks`).
 * - **A Token** is white too while a support in the hand would help it or be helped by it (`lit`,
 * `SupportLinkLayer`). While a map mode
 * is on (`mode`, `useMapMode.js`) its hover outline takes the mode's colour ({@link MODE_OUTLINE}), or muted grey on a Token the
 * mode cannot act on (`unavailable`).
 * - **A hero** hovered or inspected: white.
 * - **A flag** is white while it or its hero is hovered, or the hero is inspected; it has no
 * working or alert state of its own.
 * @returns {'select'|'hover'|'muted'|'danger'|null}
 */
export function tokenOutline({ hovered = false, selected = false, lit = false, mode = null, unavailable = false } = {}) {
    if (hovered && mode) return unavailable ? 'muted' : (MODE_OUTLINE[mode] ?? 'hover');
    if (selected) return 'select';
    if (hovered || lit) return 'hover';
    return null;
}

/** A map mode's hover outline: red for Demolish (UI_STYLE colours). */
export const MODE_OUTLINE = Object.freeze({ demolish: 'danger' });

/** A hero on the mat: white hovered or inspected. */
export function heroOutline({ hovered = false, selected = false } = {}) {
    if (hovered || selected) return 'hover';
    return null;
}

/** A flag on the mat: white while it or its hero is hovered or inspected. */
export function flagOutline({ hovered = false, selected = false, carried = false } = {}) {
    if (carried) return null;
    return hovered || selected ? 'hover' : null;
}
