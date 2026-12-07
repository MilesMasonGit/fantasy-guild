import { setLookHere, LOOK_SOURCE } from './lookHere.js';

/**
 * The Token Summary's hover: every Token of one type on the mat wears the "look here" outline
 * (`lookHere.js`), and whatever was lit before goes out. Null clears. Set only while a Summary row
 * is hovered, so a closed summary costs nothing per frame.
 * @param {string|null} typeId
 */
export function highlightType(typeId) {
    setLookHere(LOOK_SOURCE.SUMMARY, { tokenTypes: typeId ? [typeId] : [] });
}
