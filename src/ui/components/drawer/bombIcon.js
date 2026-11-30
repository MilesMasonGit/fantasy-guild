import { pixelIconSrc, pixelIconSize } from '../base/pixelIcon.js';

/** The Token card's Demolish icon: a pixel bomb until the owner draws one (owner 2026-11-30). */

/** `s` spark, `f` fuse, `b` body, `h` the body's shine; `.` clear. */
const ROWS = [
    '.......s.s.',
    '........s..',
    '.......f.s.',
    '......f....',
    '...bbbf....',
    '..bbbbbb...',
    '.bhhbbbbb..',
    '.bhbbbbbb..',
    '.bbbbbbbb..',
    '..bbbbbb...',
    '...bbbb....'
];

const COLOURS = Object.freeze({ s: '#ffd23f', f: '#c8823c', b: '#3c3c4a', h: '#9a9aae' });

/** The bomb's size in screen pixels, its black edge included. */
export const BOMB_ICON_PX = pixelIconSize(ROWS).height;

let src = null;

/** The bomb as an image URL, built once. */
export function bombIconSrc() {
    if (!src) src = pixelIconSrc(ROWS, COLOURS);
    return src;
}
