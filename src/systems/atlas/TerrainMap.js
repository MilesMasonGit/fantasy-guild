// the ground of a generated Region: a grid of terrain cells

import { readWater } from './WaterShapes.js';

/**
 * The ground is a grid of square cells, each one ground word, each word one of three terrains;
 * Tokens stand freely on top, and the cell under a Token's centre is its terrain. Generation
 * (`Layout.js`) makes the grid together with the layout so the nodes and the ground agree; the
 * terrain painters draw each word in its biome's look (`regionGround`), and placement checks a
 * Token's terrain needs against the terrain.
 *
 * Pure and seeded like the layout: arithmetic IEEE fixes exactly, no trigonometry, no `**`.
 */

/**
 * The three terrains every rule reads: where a Token may stand, where an event lands, what a
 * Foundation accepts. A cell's stored word is its *ground*, what is drawn there; its terrain is
 * {@link terrainOfGround}. `stone` is also a feature on another biome's ground, as water is
 * (`StoneShapes.js`): patches of bare rock where mines and quarries stand.
 */
export const TERRAIN = Object.freeze({ GRASS: 'grass', STONE: 'stone', WATER: 'water' });

/**
 * Grounds of Stone a stored map may hold besides `stone`: the rocky ground of the mountain and the
 * volcano and the coast's sand, each biome's own ground (`Budget.BIOME_GROUND`), and the beach the
 * sea draws. Kept as words so each draws in its own biome's Stone look, apart from the Stone
 * patches on it.
 */
export const OLD_GROUND = Object.freeze({ ROCK: 'rock', SAND: 'sand' });

/** The terrain a stored ground word stands for: rock and sand are Stone; any other word is itself. */
export function terrainOfGround(word) {
    return word === OLD_GROUND.ROCK || word === OLD_GROUND.SAND ? TERRAIN.STONE : word;
}

/**
 * The legend every stored map starts with. ⚠️ Stone is not in it: it joins a map's legend only
 * when the map has some, so a map without Stone keeps the legend maps from before Stone hold.
 */
const BASE_LEGEND = Object.freeze([TERRAIN.GRASS, OLD_GROUND.ROCK, OLD_GROUND.SAND, TERRAIN.WATER]);

/** The ground where nothing says otherwise. */
export const DEFAULT_TERRAIN = TERRAIN.GRASS;

/**
 * The grounds a Token type's "Stands on" (`standsOn`) may name. A Token passes if the cell under
 * its centre is any one its list names; `shore` is a dry cell touching water, a diagonal counting,
 * so a Dock stands at the water's edge. A Token whose list names nothing may stand anywhere dry.
 */
export const STANDS_ON = Object.freeze({ WATER: 'water', SHORE: 'shore', GRASS: 'grass', STONE: 'stone' });

/** The words as the CMS's "Stands on" chips show them, in their order. */
export const STANDS_ON_CHOICES = Object.freeze([
    Object.freeze({ id: STANDS_ON.WATER, label: 'Water' }),
    Object.freeze({ id: STANDS_ON.SHORE, label: 'Shore' }),
    Object.freeze({ id: STANDS_ON.GRASS, label: 'Grass' }),
    Object.freeze({ id: STANDS_ON.STONE, label: 'Stone' })
]);

/**
 * Words a "Stands on" or an event's ground may still name from before the three terrains, and the
 * word each is read as. No chip offers them.
 */
export const OLD_STANDS_ON = Object.freeze({ [OLD_GROUND.ROCK]: STANDS_ON.STONE, [OLD_GROUND.SAND]: STANDS_ON.STONE });

const STANDS_ON_ORDER = STANDS_ON_CHOICES.map(choice => choice.id);

/**
 * The grounds an enemy camp's fitting ground (`campGround`) may name, as its CMS chips show them: the
 * dry ones. Where a new place lays the camp: on one of them while there is room, else on any dry
 * ground. Not a rule of where it may stand ("Stands on" is that).
 */
export const CAMP_GROUND_CHOICES = Object.freeze(STANDS_ON_CHOICES.filter(choice => choice.id !== STANDS_ON.WATER));

/** A fitting ground as the layout reads it: {@link standsOnWords}'s, water dropped. Empty: any dry ground. */
export function campGroundWords(list) {
    return standsOnWords(list).filter(word => word !== STANDS_ON.WATER);
}

/** How each word reads in a refusal: "Needs the shore." */
const NEEDS_WORD = Object.freeze({ water: 'water', shore: 'the shore', grass: 'grass', stone: 'stone' });

/** Whether `word` is one of the {@link STANDS_ON} words. */
export function isStandsOnWord(word) {
    return STANDS_ON_ORDER.includes(word);
}

/** A "Stands on" word as the rules read it: itself, Stone for an {@link OLD_STANDS_ON} word, else null. */
export function standsOnWord(word) {
    if (Object.prototype.hasOwnProperty.call(OLD_STANDS_ON, word)) return OLD_STANDS_ON[word];
    return isStandsOnWord(word) ? word : null;
}

/** A "Stands on" list as the rules read it: each word by {@link standsOnWord}, unknown ones dropped, each once, in the chips' order. */
export function standsOnWords(list) {
    if (!Array.isArray(list) || list.length === 0) return [];
    const read = list.map(standsOnWord);
    return STANDS_ON_ORDER.filter(word => read.includes(word));
}

/**
 * Whether a Token whose "Stands on" is `standsOn` may stand on a cell of `terrain` (a terrain or a
 * stored ground word: rock and sand are Stone), `shore` saying whether that cell is dry land
 * touching water. An empty list: anywhere dry.
 */
export function allowsTerrain(standsOn, terrain, shore = false) {
    const here = terrainOfGround(terrain);
    const wet = here === TERRAIN.WATER;
    if (!standsOn || standsOn.length === 0) return !wet;
    for (let i = 0; i < standsOn.length; i++) {
        const word = standsOn[i];
        if (word === here || (word === STANDS_ON.SHORE && shore && !wet)
            || (OLD_STANDS_ON[word] !== undefined && OLD_STANDS_ON[word] === here)) return true;
    }
    return false;
}

/**
 * Whether two "Stands on" lists share any ground: a cell of some terrain, on the shore or not, that
 * both allow. An empty list is anywhere dry, so it meets every dry list.
 */
export function groundsMeet(a, b) {
    for (const terrain of Object.values(TERRAIN)) {
        for (const shore of [false, true]) {
            if (shore && terrain === TERRAIN.WATER) continue;
            if (allowsTerrain(a, terrain, shore) && allowsTerrain(b, terrain, shore)) return true;
        }
    }
    return false;
}

/** What a Token the ground refused needs, in one sentence: "Needs water.", "Needs grass or stone." */
export function needsText(standsOn) {
    const words = standsOnWords(standsOn).map(word => NEEDS_WORD[word]);
    if (!words.length) return 'Needs dry land.';
    const list = words.length === 1 ? words[0] : `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}`;
    return `Needs ${list}.`;
}

/** A cell's side in mat units: one ground art piece (8 chunky or 16 fine pixels). */
export const TERRAIN_CELL = 32;

/** The most of a mat water may cover, so a Coast always leaves land to build on. */
export const MAX_WATER_SHARE = 0.45;

/** How far a node's ground reaches into cells around it, in mat units; beyond, the Region's main ground. */
export const FOLLOW_REACH = 256;

/** The grid over a mat: whole cells, the last row and column running past the edge. */
export function terrainGrid(mat) {
    return { cols: Math.ceil(mat.w / TERRAIN_CELL), rows: Math.ceil(mat.h / TERRAIN_CELL) };
}

/** The cell holding a mat point, clamped onto the grid. */
export function cellIndex(grid, x, y, cell = TERRAIN_CELL) {
    const c = Math.min(grid.cols - 1, Math.max(0, Math.floor(x / cell)));
    const r = Math.min(grid.rows - 1, Math.max(0, Math.floor(y / cell)));
    return r * grid.cols + c;
}

/** A cell's centre in mat units. */
export function cellCentre(grid, index) {
    const c = index % grid.cols;
    const r = (index - c) / grid.cols;
    return { x: (c + 0.5) * TERRAIN_CELL, y: (r + 0.5) * TERRAIN_CELL };
}

/**
 * Each cell's distance to the nearest water cell in cells, a diagonal step counting as one, or -1
 * everywhere when there is no water.
 */
export function shoreDistance(grid, water) {
    const { cols, rows } = grid;
    const dist = new Int32Array(cols * rows).fill(-1);
    const queue = [];
    for (let i = 0; i < water.length; i++) {
        if (water[i]) {
            dist[i] = 0;
            queue.push(i);
        }
    }
    for (let head = 0; head < queue.length; head++) {
        const i = queue[head];
        const c = i % cols;
        const r = (i - c) / cols;
        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                const nc = c + dc;
                const nr = r + dr;
                if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
                const n = nr * cols + nc;
                if (dist[n] === -1) {
                    dist[n] = dist[i] + 1;
                    queue.push(n);
                }
            }
        }
    }
    return dist;
}

/**
 * The ground a cell gets from the nodes round it: the nearest node within {@link FOLLOW_REACH} of
 * the cell's centre gives its terrain (the first listed wins a tie), else `fallback`.
 *
 * @param {{x: number, y: number, terrain: string, biome: string|null}[]} nodes  in the layout's
 *   order (`Layout.js` keeps them in budget order)
 * @returns {{terrain: string, biome: string|null}}
 */
export function followNodes(centre, nodes, fallback) {
    let best = null;
    let bestD = FOLLOW_REACH * FOLLOW_REACH;
    for (const n of nodes) {
        const dx = centre.x - n.x;
        const dy = centre.y - n.y;
        const d = dx * dx + dy * dy;
        if (d < bestD || (d === bestD && !best)) {
            best = n;
            bestD = d;
        }
    }
    return best ? { terrain: best.terrain, biome: best.biome } : fallback;
}

/**
 * The stored form: one character per cell, row by row, each a base-36 index into `legend`. About
 * 2 KB for the shipped mat; a Region with water adds its shapes (`WaterShapes.planWater`), one
 * with Stone its outcrops (`StoneShapes.planStone`).
 *
 * @param {string[]} terrains  one terrain id per cell
 * @param {object|null} [water]  the water's stored shapes
 * @param {object|null} [stone]  the Stone's stored shapes
 * @returns {{cell: number, cols: number, rows: number, legend: string[], cells: string, water?: object, stone?: object}}
 */
export function encodeTerrain(grid, terrains, water = null, stone = null) {
    const known = BASE_LEGEND;
    const extra = [...new Set(terrains)].filter(t => !known.includes(t)).sort();
    const legend = [...known, ...extra];
    const index = new Map(legend.map((t, i) => [t, i.toString(36)]));
    const map = { cell: TERRAIN_CELL, cols: grid.cols, rows: grid.rows, legend, cells: terrains.map(t => index.get(t)).join('') };
    // The water's shapes (`WaterShapes`), so the drawing follows them rather than the cells.
    if (water) map.water = water;
    // The Stone's shapes, kept with the map though nothing draws from them yet; the cells say where it is.
    if (stone) map.stone = stone;
    return map;
}

/** The ground word stored under a mat point (its terrain is {@link terrainOfGround}'s). */
export function terrainAt(map, x, y) {
    const i = cellIndex({ cols: map.cols, rows: map.rows }, x, y, map.cell);
    return map.legend[parseInt(map.cells[i], 36)];
}

/**
 * A stored map read back into numbers: each cell's index into `legend`, row by row (the inverse
 * of {@link encodeTerrain}). Null for anything that is not a whole stored map, so a reader falls
 * back to the default ground rather than drawing garbage.
 *
 * @returns {{cell: number, cols: number, rows: number, legend: string[], cells: Uint8Array,
 *   water: object|null}|null} `water` the shapes read back (`WaterShapes.readWater`), null for a map
 *   with none or of another version: its water is then drawn from its cells
 */
export function decodeTerrain(map) {
    if (!map || typeof map.cells !== 'string' || !Array.isArray(map.legend)) return null;
    const { cols, rows, legend } = map;
    if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 1 || rows < 1) return null;
    if (map.cells.length !== cols * rows) return null;
    const cells = new Uint8Array(cols * rows);
    for (let i = 0; i < cells.length; i++) {
        const k = parseInt(map.cells[i], 36);
        if (!(k >= 0 && k < legend.length)) return null;
        cells[i] = k;
    }
    const cell = Number.isFinite(map.cell) && map.cell > 0 ? map.cell : TERRAIN_CELL;
    return { cell, cols, rows, legend: [...legend], cells, water: readWater(map.water) };
}
