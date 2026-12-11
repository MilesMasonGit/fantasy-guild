// the world map's geometry and what each cell looks like (pure)

import { STRICT_RINGS } from '../../../config/worldTablesShape.js';
import { CELL_STATE } from '../../../systems/world/frontier.js';
import { GREY_OFF } from '../../utils/greys.js';

/**
 * The map draws flat-topped hexes as board tiles over a painted world, on an art grid: one art
 * pixel is {@link ART_SCALE} screen pixels. Cell `(q, r)` stands at `x = 1.5 q R`,
 * `y = √3 (r + q / 2) R` from the Hall's cell, for a cell radius `R` (centre to corner) of
 * {@link HEX_R} art px, rounded to whole art pixels so every tile lands crisp.
 *
 * The three strict rings always show (they hold all of the game's content); past them only the
 * places settled and the places beside them in open rings stand as tiles. The painted ground runs
 * on under everything the window can show ({@link mapReach}).
 */

/** Screen px per art px: the UI's sprites draw at 2x. */
export const ART_SCALE = 2;

/** A cell's radius, centre to corner, in art px: a tile 84 art px across. */
export const HEX_R = 42;

/** A tile's thickness: how far its top stands above the world, in art px. */
export const TILE_LIFT = 5;

/** The tile picture: the top face (a hex 84 x 73) with its side showing under it. */
export const TILE_W = 2 * HEX_R;
export const TILE_TOP_H = 73;
export const TILE_H = TILE_TOP_H + TILE_LIFT;
/** Where the top face's middle lies in the tile picture. */
export const TILE_MID = Object.freeze({ x: HEX_R, y: 36 });

/** A node on a tile: Token art at 1x, 64 screen px (a big Token at its exact half). */
export const NODE_PX = 64;
/** How far apart the nodes' columns and rows stand on a tile, in screen px: less than `NODE_PX`, so four fit in the hex. */
export const NODE_STEP_X = 40;
export const NODE_STEP_Y = 30;

/**
 * Where each node on a tile stands, the most common first: the top-left corner of its `NODE_PX`
 * box, in screen px from the tile's middle. Up to four stand 2 x 2, overlapping a little so the
 * group stays inside the hex: two in a row; three with the most common in front and the next two
 * behind it; four with the two most common in front. A front row stands lower, so a sprite drawn
 * later stands over the one behind. The group is shifted so the middle of what is drawn (each
 * sprite's opaque part, `bounds`) sits on the tile's middle: art is bottom-heavy, so centring the
 * boxes would leave it high. Whole pixels only, so the art stays crisp.
 *
 * @param {number} n how many nodes stand on the tile
 * @param {Array<{left: number, top: number, right: number, bottom: number}|null>} [bounds] each
 *   sprite's opaque part as fractions of its box (`opaqueBoundsOf`); the whole box where unknown
 * @returns {{left: number, top: number}[]}
 */
export function nodeBoxes(n, bounds = []) {
    const X = NODE_STEP_X / 2;
    const Y = NODE_STEP_Y / 2;
    if (!(n > 0)) return [];
    const spots = n === 1 ? [{ dx: 0, dy: 0 }]
        : n === 2 ? [{ dx: -X, dy: 0 }, { dx: X, dy: 0 }]
            : n === 3 ? [{ dx: 0, dy: Y }, { dx: -X, dy: -Y }, { dx: X, dy: -Y }]
                : [{ dx: -X, dy: Y }, { dx: X, dy: Y }, { dx: -X, dy: -Y }, { dx: X, dy: -Y }];
    const boxes = spots.slice(0, n).map(({ dx, dy }) => ({ left: dx - NODE_PX / 2, top: dy - NODE_PX / 2 }));
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    boxes.forEach((box, i) => {
        const f = bounds[i] || { left: 0, top: 0, right: 1, bottom: 1 };
        l = Math.min(l, box.left + f.left * NODE_PX);
        t = Math.min(t, box.top + f.top * NODE_PX);
        r = Math.max(r, box.left + f.right * NODE_PX);
        b = Math.max(b, box.top + f.bottom * NODE_PX);
    });
    const sx = Math.round(-(l + r) / 2);
    const sy = Math.round(-(t + b) / 2);
    return boxes.map(box => ({ left: box.left + sx, top: box.top + sy }));
}

const SQRT3 = Math.sqrt(3);

/** How a cell looks: settled, can be settled now, or not yet. */
export const CELL_LOOK = Object.freeze({ SETTLED: 'settled', READY: 'ready', GREY: 'grey' });

/** A cell the guild can settle now: its colours muted, between settled and the off grey (picked by eye: at 0.5 it read as settled). */
export const HALF_COLOUR = 'saturate(0.4)';

/** The CSS filter of each look; the pointer over a cell shows it in full colour. */
export const LOOK_FILTER = Object.freeze({
    [CELL_LOOK.SETTLED]: 'none',
    [CELL_LOOK.READY]: HALF_COLOUR,
    [CELL_LOOK.GREY]: GREY_OFF
});

/**
 * How a cell looks. Settled: full colour. On the frontier, its ring open and the guild able to pay
 * its whole price (items, coins and skill levels): ready, in half colour. Anything else: the off grey.
 *
 * @param {{ state: string, price?: { met: boolean } }} cell
 * @param {{ ringOpen?: (cell: object) => boolean }} [options] whether the guild may settle the
 *   cell's ring at all: its Guild Hall ring star held (open when left out)
 */
export function cellLook(cell, { ringOpen = () => true } = {}) {
    if (cell.state === CELL_STATE.SETTLED) return CELL_LOOK.SETTLED;
    if (cell.state === CELL_STATE.FRONTIER && cell.price?.met && ringOpen(cell)) return CELL_LOOK.READY;
    return CELL_LOOK.GREY;
}

/**
 * How far out the map reaches, in rings: the strict rings always, and past them the furthest ring
 * holding a cell shown (`World.shownCellIds`).
 *
 * @param {{ rings: number } | null} world
 * @param {Array<{ ring: number }>} shown the cells shown
 */
export function shownRings(world, shown) {
    if (!world) return 0;
    let reach = STRICT_RINGS;
    for (const cell of shown) if (cell.ring > reach) reach = cell.ring;
    return Math.min(world.rings, reach);
}

/**
 * The ring the rope goes round: the furthest open ring, counting out from ring 1 (always open) while
 * each next ring is open, but never past the furthest ring holding a cell shown (`reach`), where
 * there would be nothing to draw it along.
 *
 * @param {number} worldRings the world's rings
 * @param {(ring: number) => boolean} ringOpen whether the guild may settle a ring now
 * @param {number} reach the furthest ring shown ({@link shownRings})
 */
export function ropeRing(worldRings, ringOpen, reach) {
    if (!(worldRings >= 1)) return 0;
    let open = 1;
    while (open < worldRings && ringOpen(open + 1)) open++;
    return Math.max(1, Math.min(open, reach));
}

/** A cell's middle from the Hall's, in whole art px. */
export function cellCentreArt(cell) {
    return { x: Math.round(1.5 * cell.q * HEX_R), y: Math.round(SQRT3 * (cell.r + cell.q / 2) * HEX_R) };
}

/** A cell's middle from the Hall's, in screen px. */
export function cellMiddle(cell) {
    const { x, y } = cellCentreArt(cell);
    return { x: x * ART_SCALE, y: y * ART_SCALE };
}

// ⚠️ The CMS's Ledger draws its own world plan with these three (`LedgerWorld.jsx`): any radius.

/** A cell's centre from the Hall's for a cell of `radius`, in whole px. */
export function cellCentre(cell, radius) {
    return { x: Math.round(1.5 * cell.q * radius), y: Math.round(SQRT3 * (cell.r + cell.q / 2) * radius) };
}

/** The size `rings` rings cover at `radius`. */
export function mapSize(rings, radius) {
    return { width: Math.ceil((3 * rings + 2) * radius), height: Math.ceil(SQRT3 * (2 * rings + 1) * radius) };
}

/** A flat-topped hex of `radius` round `(0, 0)`, as SVG points. */
export function hexPoints(radius) {
    const h = (SQRT3 / 2) * radius;
    return [
        [radius, 0], [radius / 2, h], [-radius / 2, h], [-radius, 0], [-radius / 2, -h], [radius / 2, -h]
    ].map(([x, y]) => `${Math.round(x * 2) / 2},${Math.round(y * 2) / 2}`).join(' ');
}

/**
 * The corners of a cell's top face from its middle, in screen px, as SVG points: the flat-topped
 * hex lifted by the tile's thickness, its foot reaching down over the side.
 */
export function tilePoints({ inset = 0, withSide = false } = {}) {
    const s = ART_SCALE;
    const r = HEX_R * s - inset;
    const h = (SQRT3 / 2) * HEX_R * s - inset;
    const lift = TILE_LIFT * s;
    const foot = withSide ? lift : 0;
    return [
        [r, -lift], [r / 2, h - lift + foot], [-r / 2, h - lift + foot], [-r, -lift], [-r / 2, -h - lift], [r / 2, -h - lift]
    ].map(([x, y]) => `${Math.round(x)},${Math.round(y)}`).join(' ');
}

/** The box the shown cells cover, in screen px from the Hall's middle. */
export function mapBounds(cells) {
    const s = ART_SCALE;
    let minX = 0;
    let maxX = 0;
    let minY = 0;
    let maxY = 0;
    for (const cell of cells) {
        const { x, y } = cellMiddle(cell);
        minX = Math.min(minX, x - HEX_R * s);
        maxX = Math.max(maxX, x + HEX_R * s);
        minY = Math.min(minY, y - TILE_MID.y * s - TILE_LIFT * s);
        maxY = Math.max(maxY, y + (TILE_TOP_H - TILE_MID.y) * s);
    }
    return { minX, maxX, minY, maxY };
}

/** How far past the map's edge the view may be dragged, in screen px: some of it always shows. */
export const PAN_KEEP_PX = 160;

/**
 * Keep the view (where the Hall's middle stands in the window) such that some of the map stays in
 * sight, in whole px.
 *
 * @param {{x: number, y: number}} view
 * @param {{w: number, h: number}} sight the part of the window the map shows in
 * @param {{minX: number, maxX: number, minY: number, maxY: number}} bounds
 */
export function clampView(view, sight, bounds) {
    const keep = Math.min(PAN_KEEP_PX, sight.w / 2, sight.h / 2);
    const x = Math.min(sight.w - keep - bounds.minX, Math.max(keep - bounds.maxX, view.x));
    const y = Math.min(sight.h - keep - bounds.minY, Math.max(keep - bounds.maxY, view.y));
    return { x: Math.round(x), y: Math.round(y) };
}

/**
 * Everything the window can show of the map over every view {@link clampView} allows, in screen px
 * from the Hall's middle: the window is the sight and the strips along its edges.
 *
 * @param {{minX: number, maxX: number, minY: number, maxY: number}} bounds
 * @param {{w: number, h: number}} sight
 * @param {{left: number, top: number, right: number, bottom: number}} edge
 */
export function mapReach(bounds, sight, edge) {
    const furthest = clampView({ x: Infinity, y: Infinity }, sight, bounds);
    const nearest = clampView({ x: -Infinity, y: -Infinity }, sight, bounds);
    return {
        minX: -furthest.x - edge.left,
        minY: -furthest.y - edge.top,
        maxX: sight.w + edge.right - nearest.x,
        maxY: sight.h + edge.bottom - nearest.y
    };
}

/** The view with cell `cell`'s middle in the middle of the sight. */
export function viewOn(cell, sight) {
    const { x, y } = cell ? cellMiddle(cell) : { x: 0, y: 0 };
    return { x: Math.round(sight.w / 2 - x), y: Math.round(sight.h / 2 - y) };
}
