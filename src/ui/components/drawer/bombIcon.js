/**
 * The Token card's Demolish icon: a pixel bomb drawn in code until the owner draws one
 * (owner 2026-11-30, owner_art_list.md). Each art pixel is 2 x 2 screen pixels with a 1-art-pixel
 * black edge, so it reads on any scene behind the card's name band, as the map mode's cursor does.
 */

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

const SCALE = 2;

/** The bomb's size in screen pixels, its black edge included. */
export const BOMB_ICON_PX = (ROWS.length + 2) * SCALE;

function svgOf() {
    const h = ROWS.length + 2;
    const w = ROWS[0].length + 2;
    const at = (x, y) => ROWS[y - 1]?.[x - 1] || '.';
    const rects = [];
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const c = at(x, y);
            const near = at(x - 1, y) !== '.' || at(x + 1, y) !== '.' || at(x, y - 1) !== '.' || at(x, y + 1) !== '.';
            const fill = c !== '.' ? COLOURS[c] : near ? '#000' : null;
            if (fill) rects.push(`<rect x='${x * SCALE}' y='${y * SCALE}' width='${SCALE}' height='${SCALE}' fill='${fill}'/>`);
        }
    }
    return `<svg xmlns='http://www.w3.org/2000/svg' width='${w * SCALE}' height='${h * SCALE}' shape-rendering='crispEdges'>${rects.join('')}</svg>`;
}

let src = null;

/** The bomb as an image URL, built once. */
export function bombIconSrc() {
    if (!src) src = `data:image/svg+xml,${encodeURIComponent(svgOf())}`;
    return src;
}
