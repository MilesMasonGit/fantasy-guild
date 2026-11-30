/**
 * Small icons drawn in code as pixel art until the owner draws them (owner_art_list.md): each art
 * pixel is 2 x 2 screen pixels with a 1-art-pixel black edge round the shape, so it reads on any
 * scene behind it, as the map mode's cursor does.
 */

const SCALE = 2;

/** An icon's width and height in screen pixels, its black edge included. */
export function pixelIconSize(rows) {
    return { width: (rows[0].length + 2) * SCALE, height: (rows.length + 2) * SCALE };
}

/** `rows` (one letter a colour from `colours`, `.` clear) as a hard-pixel SVG image URL. */
export function pixelIconSrc(rows, colours) {
    const h = rows.length + 2;
    const w = rows[0].length + 2;
    const at = (x, y) => rows[y - 1]?.[x - 1] || '.';
    const rects = [];
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const c = at(x, y);
            const near = at(x - 1, y) !== '.' || at(x + 1, y) !== '.' || at(x, y - 1) !== '.' || at(x, y + 1) !== '.';
            const fill = c !== '.' ? colours[c] : near ? '#000' : null;
            if (fill) rects.push(`<rect x='${x * SCALE}' y='${y * SCALE}' width='${SCALE}' height='${SCALE}' fill='${fill}'/>`);
        }
    }
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${w * SCALE}' height='${h * SCALE}' shape-rendering='crispEdges'>${rects.join('')}</svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
