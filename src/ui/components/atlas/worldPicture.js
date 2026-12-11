// the world map's pictures: the painted world beneath the tiles, the rope along the ring lines and the tiles' stand-ins (pure)

import { HEX_R, TILE_LIFT, TILE_W, TILE_H, TILE_TOP_H, TILE_MID } from './worldMapLayout.js';
import { BUILT_IN_LOOKS, resolveLook } from '../../../config/biomeLook.js';

/**
 * Everything here is drawn on the map's art grid (`worldMapLayout.js`), into plain RGBA buffers
 * that the map puts on a canvas once and keeps: nothing here runs per frame.
 *
 * **The painted world** ({@link paintWorld}) is a colour field per kind of land, read from each
 * cell's kit alone: wobbly borders (each art pixel takes the land of a point nudged by smooth
 * noise), a darker ink line where two lands meet, sand on the shores of the Riverside's water,
 * tiny pixel symbols (trees, peaks, field rows, reeds, waves) and the shadows of the tiles shown.
 * It runs on past the tiles to the picture's edge: the map hands it the ground of every cell its
 * window can show (`worldView.groundCells`).
 */

const SQRT3 = Math.sqrt(3);

/** The colour where no ground is given, and the map's backdrop while its picture is painted. */
export const FOG_RGB = Object.freeze([22, 27, 38]);
export const FOG_CSS = `rgb(${FOG_RGB.join(' ')})`;

/** How many rings past the rings shown a picture painted for them alone reaches ({@link pictureFrame}). */
export const PICTURE_RINGS_PAST = 2.4;

/** A picture's edges lie on a grid of this many art px, so a window resized a little keeps its picture. */
const FRAME_STEP = 64;

/** How far the wobbly borders nudge a point, at most, in art px, and how wide their wobble is. */
const WARP = 14;
const WOBBLE = 34;

/** The symbols' jittered grid: a spot every so many art px, nudged up to this far. */
const SYMBOL_GAP = 9;
const SYMBOL_JITTER = 6;

/** The built-in lands' three tones, light to dark, and earth; the Riverside is water. */
export const PAINT = Object.freeze(Object.fromEntries(Object.entries(BUILT_IN_LOOKS).map(([land, l]) => [land, Object.freeze({
    tones: l.tones, side: l.side, ...(l.water ? { water: true } : {})
})])));
/** The built-in looks resolved: what the painter draws when given no looks. */
export const DEFAULT_LOOKS = Object.freeze(Object.fromEntries(Object.entries(BUILT_IN_LOOKS).map(([land, l]) => [land, resolveLook(null, l)])));
/** The built-in lands in their first order: a tile stand-in's noise seed is its place here. */
const BUILT_IN_LANDS = Object.freeze(Object.keys(BUILT_IN_LOOKS));
const SAND = [200, 178, 124];
const SHORE_WATER = [143, 192, 220];
const OUTLINE = [16, 12, 8];
const LIGHT = [255, 240, 200];

const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

/** A look as the painter works with it: tones, side and the symbol's pixels in RGB. */
function prepared(look) {
    const l = { ...DEFAULT_LOOKS.plains, ...(look || {}) };
    return {
        tones: l.tones.map(rgb),
        side: rgb(l.side),
        water: !!l.water,
        symbol: (l.symbol || []).map(([x, y, c]) => [x, y, rgb(c)]),
        odds: l.odds
    };
}

/**
 * The land a cell is painted as: the Hall's cell is `hall`, a kit with a look its own, any other
 * kit plains.
 *
 * @param {{ring: number, kit?: string}} cell
 * @param {Record<string, object>} [looks] the looks by land (`biomeLook.resolveWorldLooks`)
 */
export function landOf(cell, looks = DEFAULT_LOOKS) {
    if (cell.ring === 0) return 'hall';
    return looks[cell.kit] ? cell.kit : 'plains';
}

// ------------------------------------------------------------------ noise

function hash(x, y, s = 0) {
    let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, s) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, s);
    const b = hash(xi + 1, yi, s);
    const c = hash(xi, yi + 1, s);
    const d = hash(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, s) => vnoise(x, y, s) * 0.6 + vnoise(x * 2.1, y * 2.1, s + 7) * 0.3 + vnoise(x * 4.3, y * 4.3, s + 13) * 0.1;

// ------------------------------------------------------------------ hexes

/** The axial cell holding art point `(x, y)` from the Hall's middle, written to {@link HEX}. */
const HEX = { q: 0, r: 0 };
function hexAt(x, y) {
    const qf = (2 / 3) * x / HEX_R;
    const rf = (-x / 3 + (SQRT3 / 3) * y) / HEX_R;
    const sf = -qf - rf;
    let q = Math.round(qf);
    let r = Math.round(rf);
    const s = Math.round(sf);
    const dq = Math.abs(q - qf);
    const dr = Math.abs(r - rf);
    const ds = Math.abs(s - sf);
    if (dq > dr && dq > ds) q = -r - s;
    else if (dr > ds) r = -q - s;
    HEX.q = q;
    HEX.r = r;
    return HEX;
}

/** A point's distance from the Hall in rings, as a smooth number (a cell's middle is its ring). */
function ringsOut(x, y) {
    const qf = (2 / 3) * x / HEX_R;
    const rf = (-x / 3 + (SQRT3 / 3) * y) / HEX_R;
    return Math.max(Math.abs(qf), Math.abs(rf), Math.abs(qf + rf));
}

const ringOf = (q, r) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));

/** A lookup by axial coordinates of a value per cell, `empty` where no cell is given. */
function cellGrid(cells, valueOf, empty) {
    let reach = 1;
    for (const c of cells) reach = Math.max(reach, Math.abs(c.q), Math.abs(c.r));
    const size = 2 * reach + 1;
    const grid = new Int8Array(size * size).fill(empty);
    for (const c of cells) grid[(c.q + reach) * size + (c.r + reach)] = valueOf(c);
    return (q, r) => (Math.abs(q) > reach || Math.abs(r) > reach ? empty : grid[(q + reach) * size + (r + reach)]);
}

/** The picture's size and where the Hall's middle lies in it, for `rings` rings shown. */
export function pictureFrame(rings) {
    const out = rings + PICTURE_RINGS_PAST;
    const halfW = Math.ceil((1.5 * out + 1) * HEX_R);
    const halfH = Math.ceil(SQRT3 * (out + 0.5) * HEX_R);
    return { width: 2 * halfW, height: 2 * halfH, originX: halfW, originY: halfH };
}

/**
 * The frame of a picture covering a box (art px from the Hall's middle, the Hall's middle in it),
 * its edges rounded out onto {@link FRAME_STEP}.
 *
 * @param {{minX: number, maxX: number, minY: number, maxY: number}} box
 */
export function frameOf({ minX, maxX, minY, maxY }) {
    const out = (v) => Math.max(1, Math.ceil(Math.max(0, v) / FRAME_STEP)) * FRAME_STEP;
    const left = out(-minX);
    const top = out(-minY);
    return { width: left + out(maxX), height: top + out(maxY), originX: left, originY: top };
}

/** Whether the frame `outer` holds all of `inner` (both placed by the Hall's middle). */
export function frameCovers(outer, inner) {
    return outer.originX >= inner.originX && outer.originY >= inner.originY
        && outer.width - outer.originX >= inner.width - inner.originX
        && outer.height - outer.originY >= inner.height - inner.originY;
}

/**
 * The furthest ring whose ground can show in a frame: its corners' (the distance in rings is a
 * norm, so a box's furthest point is a corner), a ring more for the cell round a point, and the
 * wobbly borders' nudge.
 */
export function frameRings({ width, height, originX, originY }) {
    let out = 0;
    for (const x of [-originX, width - originX]) for (const y of [-originY, height - originY]) out = Math.max(out, ringsOut(x, y));
    return Math.ceil(out + 1 + 2 * WARP / HEX_R);
}

// ------------------------------------------------------------------ the painted world

/**
 * A slow smooth field sampled every `step` art px (a power of two) and read back between, so the
 * noise is not worked out for every pixel. Read by the picture's pixel; worked out at points of the
 * world (`fn(x, y)` from the Hall's middle) on a grid laid from the Hall's middle, so two frames
 * read the same field.
 */
function coarseField({ width, height, originX, originY }, step, fn) {
    const firstX = Math.floor(-originX / step) * step;
    const firstY = Math.floor(-originY / step) * step;
    // The picture's first pixel lies this far past the first sample.
    const dx = -originX - firstX;
    const dy = -originY - firstY;
    const cols = Math.ceil((width + dx) / step) + 2;
    const rows = Math.ceil((height + dy) / step) + 2;
    const values = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) values[j * cols + i] = fn(firstX + i * step, firstY + j * step);
    const shift = Math.log2(step);
    const mask = step - 1;
    return (px, py) => {
        const x = px + dx;
        const y = py + dy;
        const i = x >> shift;
        const j = y >> shift;
        const tx = (x & mask) / step;
        const ty = (y & mask) / step;
        const k = j * cols + i;
        const a = values[k];
        const b = values[k + 1];
        const top = a + (b - a) * tx;
        const c = values[k + cols];
        const bottom = c + (values[k + cols + 1] - c) * tx;
        return top + (bottom - top) * ty;
    };
}

const put = (data, i, c) => {
    const k = i * 4;
    data[k] = c[0];
    data[k + 1] = c[1];
    data[k + 2] = c[2];
    data[k + 3] = 255;
};

/**
 * Paint the world beneath the tiles.
 *
 * ⚠️ Every noise, dither and symbol spot is read at a point of the world (art px from the Hall's
 * middle), never of the picture: a picture painted again in another frame (a bigger window, a place
 * come into sight) shows the same ground where the two overlap.
 *
 * @param {object} args
 * @param {Array<{q: number, r: number, ring: number, kit?: string, shown?: boolean}>} args.cells the
 *   ground: each cell's land, and whether its tile is shown (its tile casts a shadow, and no symbol
 *   lies under it); a cell that does not say is shown when it lies within `rings`. Land no cell
 *   covers is the backdrop's colour.
 * @param {number} [args.rings] the rings shown, for a cell that does not say and the frame left out
 * @param {{width: number, height: number, originX: number, originY: number}} [args.frame] the picture's
 *   frame ({@link frameOf}); {@link pictureFrame} of `rings` when left out
 * @param {Record<string, {width: number, height: number, data: ArrayLike<number>}>} [args.symbols]
 *   the owner's 8 x 8 symbol per land, drawn in place of the code's
 * @param {Record<string, object>} [args.looks] each land's look (`biomeLook.resolveWorldLooks`); the
 *   built-in six when left out
 * @returns {{width: number, height: number, originX: number, originY: number, data: Uint8ClampedArray}}
 */
export function paintWorld({ cells, rings = 0, frame = pictureFrame(rings), symbols = {}, looks = DEFAULT_LOOKS }) {
    const all = looks.plains && looks.hall ? looks : { ...DEFAULT_LOOKS, ...looks };
    const LANDS = Object.keys(all);
    const LOOK = LANDS.map(l => prepared(all[l]));
    const { width, height, originX, originY } = frame;
    const n = width * height;
    const data = new Uint8ClampedArray(n * 4);
    // ⚠️ One 32-bit store per pixel (little-endian RGBA): several times faster than four bytes.
    const out32 = new Uint32Array(data.buffer);
    const pack = (c, k = 1) => ((255 << 24) | (Math.round(c[2] * k) << 16) | (Math.round(c[1] * k) << 8) | Math.round(c[0] * k)) >>> 0;
    // Each land's tones, sand and shore, at full light, on an ink line, in shadow and both.
    const DIMS = [1, 0.72, 0.45, 0.72 * 0.45];
    const toneOf = LOOK.map(l => l.tones.map(c => DIMS.map(k => pack(c, k))));
    const sandOf = DIMS.map(k => pack(SAND, k));
    const shoreOf = DIMS.map(k => pack(SHORE_WATER, k));

    const landAt = cellGrid(cells, c => LANDS.indexOf(landOf(c, all)), -1);
    const isShown = (c) => (c.shown ?? c.ring <= rings);
    const shownAt = cellGrid(cells, c => (isShown(c) ? 1 : 0), 0);
    let shownOut = -1;
    for (const c of cells) if (isShown(c)) shownOut = Math.max(shownOut, c.ring);
    const warpX = coarseField(frame, 4, (x, y) => (fbm(x / WOBBLE, y / WOBBLE, 1) - 0.5) * 2 * WARP);
    const warpY = coarseField(frame, 4, (x, y) => (fbm(x / WOBBLE, y / WOBBLE, 2) - 0.5) * 2 * WARP);
    const toneNoise = coarseField(frame, 4, (x, y) => fbm(x / 9, y / 9, 5));
    const isWater = Uint8Array.from(LOOK, l => (l.water ? 1 : 0));

    // Each art pixel's land, from a point nudged by the warp: the wobbly borders. Beside it, whether
    // the unnudged point lies under a shown tile, for the shadows.
    const land = new Int8Array(n).fill(-1);
    const under = new Uint8Array(n);
    const wet = new Uint8Array(n);
    for (let y = 0; y < height; y++) {
        const py = y - originY + 0.5;
        for (let x = 0; x < width; x++) {
            const i = y * width + x;
            const px = x - originX + 0.5;
            let at = hexAt(px + warpX(x, y), py + warpY(x, y));
            const k = landAt(at.q, at.r);
            land[i] = k;
            if (k >= 0 && isWater[k]) wet[i] = 1;
            if (shownOut >= 0 && ringsOut(px, py) <= shownOut + 0.7) {
                at = hexAt(px, py);
                if (shownAt(at.q, at.r)) under[i] = 1;
            }
        }
    }
    // Land within 2 px (across or down) of water is sand.
    const nearWet = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
        if (!wet[i]) continue;
        const x = i % width;
        for (let d = -2; d <= 2; d++) {
            if (x + d >= 0 && x + d < width) nearWet[i + d] = 1;
            const j = i + d * width;
            if (j >= 0 && j < n) nearWet[j] = 1;
        }
    }

    const BACKDROP = [0, 1, 2, 3, 4, 5, 6].map(d => pack([FOG_RGB[0] + d, FOG_RGB[1], FOG_RGB[2]]));

    for (let y = 0; y < height; y++) {
        const wy = y - originY;
        for (let x = 0; x < width; x++) {
            const i = y * width + x;
            const wx = x - originX;
            const k = land[i];
            if (k < 0) {
                out32[i] = BACKDROP[Math.floor(hash(wx, wy, 11) * 7)];
                continue;
            }
            const right = x + 1 < width ? land[i + 1] : -1;
            const below = y + 1 < height ? land[i + width] : -1;
            // The tiles' hard shadows: 3 art px right and 1 down of each shown cell's foot.
            const shade = x >= 3 && y >= 1 && under[i - width - 3] ? 2 : 0;
            let c;
            if (isWater[k]) {
                const left = x > 0 ? land[i - 1] : -1;
                const above = y > 0 ? land[i - width] : -1;
                c = ((right >= 0 && !isWater[right]) || (left >= 0 && !isWater[left])
                    || (below >= 0 && !isWater[below]) || (above >= 0 && !isWater[above]))
                    ? shoreOf[shade]
                    : null;
            } else if (nearWet[i]) {
                c = sandOf[shade];
            } else {
                c = null;
            }
            if (c === null) {
                const tone = toneNoise(x, y) + (hash(wx, wy, 9) - 0.5) * 0.18;
                const ink = !isWater[k] && ((right >= 0 && right !== k) || (below >= 0 && below !== k)) ? 1 : 0;
                c = toneOf[k][tone < 0.42 ? 2 : tone < 0.6 ? 1 : 0][ink + shade];
            }
            out32[i] = c;
        }
    }

    // The small symbols, on a jittered grid laid from the Hall's middle, kept off the shores and out
    // from under the tiles.
    const landNear = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? -1 : land[y * width + x]);
    const water = (k) => k >= 0 && isWater[k] === 1;
    const stamp = (x, y, c) => {
        if (x < 0 || y < 0 || x >= width || y >= height) return;
        out32[y * width + x] = pack(c);
    };
    const firstSpot = (origin) => Math.floor((-origin - SYMBOL_JITTER) / SYMBOL_GAP) * SYMBOL_GAP + 4;
    for (let gy = firstSpot(originY); gy < height - originY; gy += SYMBOL_GAP) {
        for (let gx = firstSpot(originX); gx < width - originX; gx += SYMBOL_GAP) {
            const x = Math.round(gx + hash(gx, gy, 3) * SYMBOL_JITTER) + originX;
            const y = Math.round(gy + hash(gx, gy, 4) * SYMBOL_JITTER) + originY;
            const k = landNear(x, y);
            if (k < 0 || under[y * width + x]) continue;
            const name = LANDS[k];
            if (hash(gx, gy, 6) > LOOK[k].odds) continue;
            if (!water(k) && (water(landNear(x + 3, y)) || water(landNear(x - 3, y)) || water(landNear(x, y + 3)) || water(landNear(x, y - 3)))) continue;
            const art = symbols[name];
            if (art) {
                for (let sy = 0; sy < art.height; sy++) {
                    for (let sx = 0; sx < art.width; sx++) {
                        const a = (sy * art.width + sx) * 4;
                        if (art.data[a + 3] < 128) continue;
                        stamp(x - (art.width >> 1) + sx, y - (art.height >> 1) + sy, [art.data[a], art.data[a + 1], art.data[a + 2]]);
                    }
                }
            } else {
                for (const [dx, dy, c] of LOOK[k].symbol) stamp(x + dx, y + dy, c);
            }
        }
    }
    return { ...frame, data };
}

// ------------------------------------------------------------------ the ring lines

const AXIAL = Object.freeze([[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]);

/** An edge's angle as the rope's pieces name it: flat, rising (/) or falling (\). */
function edgeKind(a, b) {
    if (Math.abs(a.y - b.y) < 1) return 'flat';
    return (b.y - a.y) * (b.x - a.x) > 0 ? 'fall' : 'rise';
}

/**
 * The rope's line: the outer edge of one ring (`worldMapLayout.ropeRing`), each edge where a shown
 * cell of that ring meets a cell further out, never round the Hall's cell; and the corners they
 * meet at. In art px from the Hall's middle, on the world (the rope is drawn lifted to the tiles'
 * tops).
 *
 * @param {Array<{q: number, r: number, ring: number}>} cells the cells shown
 * @param {number} ring the ring the rope goes round
 * @param {(cell: object) => {x: number, y: number}} centreOf a cell's middle in art px
 */
export function ringEdges(cells, ring, centreOf) {
    const edges = [];
    const corners = new Map();
    for (const cell of cells) {
        if (cell.ring === 0 || cell.ring !== ring) continue;
        const o = centreOf(cell);
        for (const [dq, dr] of AXIAL) {
            if (ringOf(cell.q + dq, cell.r + dr) <= cell.ring) continue;
            const angle = Math.atan2(SQRT3 * (dr + dq / 2), 1.5 * dq);
            const [a, b] = [angle - Math.PI / 6, angle + Math.PI / 6]
                .map(t => ({ x: Math.round(o.x + HEX_R * Math.cos(t)), y: Math.round(o.y + HEX_R * Math.sin(t)) }));
            edges.push({ a, b, kind: edgeKind(a, b), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } });
            for (const p of [a, b]) corners.set(`${p.x},${p.y}`, p);
        }
    }
    return { edges, corners: [...corners.values()] };
}

const ROPE_LIGHT = rgb('#e2c48a');
const ROPE_DARK = rgb('#8a6431');
const ROPE_EDGE = rgb('#3a2610');
const KNOT = Object.freeze(['.kkk.', 'klllk', 'kldlk', 'klllk', '.kkk.']);
const KNOT_RGB = { k: ROPE_EDGE, l: ROPE_LIGHT, d: ROPE_DARK };

/**
 * The rope along the ring lines, lifted to the tiles' tops, on a clear picture the size of the
 * world's ({@link pictureFrame}). Edges of the kinds in `skip` and, with `skipKnots`, the knots are
 * left out: the owner's pieces are drawn there instead.
 */
export function paintRope({ edges, corners }, frame, { skip = [], skipKnots = false } = {}) {
    const { width, height, originX, originY } = frame;
    const data = new Uint8ClampedArray(width * height * 4);
    const plot = (x, y, c) => {
        if (x < 0 || y < 0 || x >= width || y >= height) return;
        put(data, y * width + x, c);
    };
    const lift = TILE_LIFT;
    for (const e of edges) {
        if (skip.includes(e.kind)) continue;
        const dx = e.b.x - e.a.x;
        const dy = e.b.y - e.a.y;
        const steps = Math.ceil(Math.hypot(dx, dy) * 2);
        for (let s = 0; s <= steps; s++) {
            const x = Math.round(originX + e.a.x + dx * s / steps);
            const y = Math.round(originY + e.a.y + dy * s / steps) - lift;
            const twist = (xx, yy) => (((xx + yy) & 3) < 2 ? ROPE_LIGHT : ROPE_DARK);
            if (e.kind === 'flat') {
                plot(x, y - 1, twist(x, y - 1));
                plot(x, y, twist(x, y));
                plot(x, y + 1, ROPE_EDGE);
            } else {
                plot(x - 1, y, twist(x - 1, y));
                plot(x, y, twist(x, y));
            }
        }
    }
    if (!skipKnots) {
        for (const p of corners) {
            for (let j = 0; j < KNOT.length; j++) {
                for (let i = 0; i < KNOT[j].length; i++) {
                    const ch = KNOT[j][i];
                    if (ch !== '.') plot(originX + p.x - 2 + i, originY + p.y - lift - 2 + j, KNOT_RGB[ch]);
                }
            }
        }
    }
    return { ...frame, data };
}

// ------------------------------------------------------------------ the tile stand-ins

/** A land's tile noise seed: a built-in land's place in the first list, any other land's from its name. */
function landSeed(name) {
    const at = BUILT_IN_LANDS.indexOf(name);
    if (at >= 0) return at * 31 + 7;
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (Math.imul(h, 31) + name.charCodeAt(i)) | 0;
    return (h >>> 0) % 997 + 200;
}

/** Whether art point `(x, y)` of the tile picture lies on the top face. */
function onTop(x, y) {
    const dx = Math.abs(x + 0.5 - TILE_MID.x);
    const dy = Math.abs(y + 0.5 - (TILE_MID.y + 0.5));
    const h = (SQRT3 / 2) * HEX_R;
    return dy <= h && dx <= HEX_R - dy / SQRT3;
}

/**
 * A code-drawn board tile for `land` until the owner's (`worldMapArt.js`): the top face in the
 * land's colours with a few of its symbols, lit along its top-left edge, outlined; the side under
 * it in the land's earth, darker to the right.
 *
 * @param {string} land
 * @param {Record<string, object>} [looks] the looks by land, as {@link paintWorld} takes them
 * @returns {{width: number, height: number, data: Uint8ClampedArray}}
 */
export function tileStandIn(land, looks = DEFAULT_LOOKS) {
    const name = looks[land] ? land : 'plains';
    const look = prepared(looks[name] || DEFAULT_LOOKS[name]);
    const width = TILE_W;
    const height = TILE_H;
    const data = new Uint8ClampedArray(width * height * 4);
    const top = (x, y) => x >= 0 && y >= 0 && x < width && y < TILE_TOP_H && onTop(x, y);
    const foot = (x, y) => top(x, y - TILE_LIFT);
    const side = look.side;
    const seed = landSeed(name);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = y * width + x;
            if (top(x, y)) {
                const edge = !top(x + 1, y) || !top(x - 1, y) || !top(x, y + 1) || !top(x, y - 1);
                if (edge) {
                    put(data, i, OUTLINE);
                    continue;
                }
                const tone = fbm(x / 6, y / 6, seed) + (hash(x, y, seed) - 0.5) * 0.2;
                let colour = look.tones[tone < 0.42 ? 2 : tone < 0.6 ? 1 : 0];
                const nearEdge = !top(x + 2, y) || !top(x - 2, y) || !top(x, y + 2) || !top(x, y - 2);
                const lit = -(x - TILE_MID.x) * 0.6 - (y - TILE_MID.y) > 0;
                if (nearEdge && lit) colour = colour.map((c, j) => c + (LIGHT[j] - c) * 0.4);
                put(data, i, colour);
            } else if (foot(x, y)) {
                const edge = !foot(x, y + 1) || !foot(x + 1, y) || !foot(x - 1, y);
                const shade = 0.75 + 0.35 * (0.5 - (x - TILE_MID.x) / width);
                put(data, i, edge ? OUTLINE : side.map(c => c * shade));
            }
        }
    }
    // A few of the land's symbols, clear of the middle (its Token) and the foot (its plate).
    const spots = [[-28, -14], [24, -18], [-14, -26], [30, 2], [-32, 6]];
    for (const [sx, sy] of spots) {
        for (const [dx, dy, c] of look.symbol) {
            const x = TILE_MID.x + sx + dx;
            const y = TILE_MID.y + sy + dy;
            if (top(x, y) && top(x + 1, y) && top(x - 1, y) && top(x, y + 1) && top(x, y - 1)) put(data, y * width + x, c);
        }
    }
    return { width, height, data };
}
