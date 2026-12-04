// an older save on the wider mat: every point moved over once, each Region's ground carried out to the new edges

import { MAT_STEP_U, MAT_STEPS, MAT_ASPECT } from '../../config/matSize.js';
import { TERRAIN, TERRAIN_CELL, decodeTerrain, encodeTerrain } from './TerrainMap.js';
import { decodeFine, encodeFine, decodeMask, encodeMask, FINE } from './FineGround.js';
import { readWater, sampleWater } from './WaterShapes.js';

/**
 * A save says the mat width its points stand on (`meta.matSteps`); one that says none was made on
 * the {@link OLD_MAT_STEPS}-step mat. Loaded into a game whose mat is wider, it is widened once
 * (`SaveMigration.migrateState`, before anything reads it), so its old layout stands in the middle
 * of the new mat with new room on both sides:
 *
 * - every point moves right by {@link widenShift}: each Token, each hero's order (flag), the loot
 *   on the floor (where it lies and where it flew from), the Hall's spot each Region keeps
 *   (`travellers`, `terrain.hall`), and Limes's spot on the Starter Camp; on the live board and on
 *   every Region's frozen one, settled, unopened or visited;
 * - each Region's stored ground (`region.terrain`) grows by whole cells on both sides, its old
 *   cells kept exactly, so every Token stands on the very cell it stood on. Its water and Stone
 *   records keep their shapes and say how far they moved (`dx`, read by `WaterShapes` and
 *   `StoneShapes`), so the drawn water and its noise move with the cells, exactly.
 *
 * ⚠️ Half the growth is not always a whole number of ground cells (12 to 13 steps grows 160 u:
 * 80 u is two and a half 32 u cells). The shift is rounded DOWN to whole cells (64 u), never to
 * the exact half: moving the Tokens 80 u over ground moved 64 u would put a Token near a shore or a
 * Stone edge on other ground than it stood on. The old layout then stands 16 u left of the middle.
 *
 * What the new strips show, side by side with the ground they continue:
 * - a ground by shares (its 8-unit `fine` map): each row's edge sample carried straight out, so a
 *   sea or a river that ran off the old edge runs on to the new one, and a strip's cells made from
 *   its samples by the rule the ground maker uses (water from half of a cell's samples, else the
 *   drier terrain with more), so the rules and the drawing agree there too;
 * - an older ground (cells with water shapes): the water where its shapes' field says, sampled as
 *   the layout samples it (the drawing reads the same field), and elsewhere the nearest dry ground
 *   of the row carried out;
 * - a ground whose water is drawn from its cells alone: each row's edge cell carried out.
 *
 * A place not yet settled is laid out afresh on the wider mat when it is (nothing of it is stored).
 *
 * Pure: returns new objects, sharing what it leaves alone; never reads the Mat Tuner (a save's
 * points mean the same on every machine).
 */

/** The width a save stands on when it says none: the mat before 13 steps. */
export const OLD_MAT_STEPS = 12;

const isPlainObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const finite = (v) => typeof v === 'number' && Number.isFinite(v);

/**
 * How far right, in mat units, a save made on a `fromSteps`-step mat moves on a `toSteps`-step one:
 * half the growth, rounded down to whole ground cells. 0 when the mat did not grow.
 */
export function widenShift(fromSteps, toSteps = MAT_STEPS) {
    const grow = (toSteps - fromSteps) * MAT_STEP_U;
    return grow > 0 ? Math.floor(grow / 2 / TERRAIN_CELL) * TERRAIN_CELL : 0;
}

/** The shipped mat, in mat units. */
function shippedSize(steps = MAT_STEPS) {
    const w = steps * MAT_STEP_U;
    return { w, h: Math.round(w * MAT_ASPECT) };
}

/** The width a saved state stands on, in steps. */
export function savedMatSteps(state) {
    const steps = state?.meta?.matSteps;
    return Number.isInteger(steps) && steps > 0 ? steps : OLD_MAT_STEPS;
}

/**
 * A saved state on the shipped mat: widened once if it was made on a narrower one, and stamped
 * with the shipped width. The same object when it already says the shipped width, or has no
 * `meta` at all (no save the game writes; the backfill gives it the current one).
 */
export function widenToShippedMat(state) {
    if (!isPlainObject(state) || !isPlainObject(state.meta)) return state;
    const from = savedMatSteps(state);
    if (state.meta.matSteps === MAT_STEPS) return state;
    const out = { ...state, meta: { ...state.meta, matSteps: MAT_STEPS } };
    const dx = widenShift(from);
    if (!dx) return out;
    const mat = shippedSize();
    if (isPlainObject(state.board)) out.board = shiftBoard(state.board, dx);
    const regions = state.atlas?.regions;
    if (isPlainObject(regions)) {
        const next = {};
        for (const [id, r] of Object.entries(regions)) next[id] = isPlainObject(r) ? widenRegion(r, dx, mat) : r;
        out.atlas = { ...state.atlas, regions: next };
    }
    const spot = state.guide?.limesSpot;
    if (isPlainObject(spot) && finite(spot.x)) out.guide = { ...state.guide, limesSpot: { ...spot, x: spot.x + dx } };
    return out;
}

/** One Region widened: its frozen board, its Hall's spot and its ground. */
function widenRegion(region, dx, mat) {
    const out = { ...region };
    if (isPlainObject(region.board)) out.board = shiftBoard(region.board, dx);
    if (isPlainObject(region.travellers)) out.travellers = shiftEach(region.travellers, dx);
    if (isPlainObject(region.terrain)) out.terrain = widenTerrain(region.terrain, dx, mat);
    return out;
}

/** A point record moved right, or the same value when it has no `x`. */
function shiftPoint(p, dx) {
    return isPlainObject(p) && finite(p.x) ? { ...p, x: p.x + dx } : p;
}

/** Every point of a record keyed by id moved right. */
function shiftEach(byId, dx) {
    const out = {};
    for (const [id, p] of Object.entries(byId)) out[id] = shiftPoint(p, dx);
    return out;
}

/** A board's points moved right: its Tokens, its heroes' orders and the loot on its floor. */
export function shiftBoard(board, dx) {
    const out = { ...board };
    if (isPlainObject(board.tokens)) out.tokens = shiftEach(board.tokens, dx);
    if (isPlainObject(board.flags)) out.flags = shiftEach(board.flags, dx);
    if (Array.isArray(board.sprites)) {
        out.sprites = board.sprites.map((s) => {
            const moved = shiftPoint(s, dx);
            return moved !== s && finite(s.fromX) ? { ...moved, fromX: s.fromX + dx } : moved;
        });
    }
    return out;
}

/** A shapes record (water, rivers, Stone) that says it moved `dx` further. */
function movedRecord(record, dx) {
    return isPlainObject(record) ? { ...record, dx: (finite(record.dx) ? record.dx : 0) + dx } : record;
}

/**
 * A Region's stored ground on the wider mat: `dx` more on the left (whole cells), the rest to the
 * mat's right edge, the old cells kept. A map that does not read back whole is left as it is (its
 * readers clamp to its edges, as for any map of another size).
 */
export function widenTerrain(map, dx, mat) {
    const cells = decodeTerrain(map);
    if (!cells || dx % cells.cell !== 0) return map;
    const cell = cells.cell;
    const left = dx / cell;
    const cols = Math.max(cells.cols + left, Math.ceil(mat.w / cell));
    const rows = cells.rows;
    const oldWord = (c, r) => cells.legend[cells.cells[r * cells.cols + c]];
    const words = new Array(cols * rows);
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cells.cols; c++) words[r * cols + c + left] = oldWord(c, r);
    }
    const isStrip = (c) => c < left || c >= left + cells.cols;

    const out = { ...map };
    const fine = decodeFine(map.fine);
    const per = fine ? cell / fine.cell : 0;
    if (fine && Number.isInteger(per) && fine.cols === cells.cols * per && fine.rows === rows * per && dx % fine.cell === 0) {
        const fineLeft = dx / fine.cell;
        const fineCols = cols * per;
        const codes = carryOut(fine.codes, fine.cols, fine.rows, fineLeft, fineCols);
        out.fine = encodeFine(codes, fineCols, fine.rows, fine.cell);
        const bars = decodeMask(map.bars);
        if (bars && bars.cell === fine.cell && bars.cols === fine.cols && bars.rows === fine.rows) {
            out.bars = encodeMask(carryOut(bars.mask, bars.cols, bars.rows, fineLeft, fineCols), fineCols, bars.rows, bars.cell);
        }
        const rivers = isPlainObject(map.rivers) ? movedRecord(map.rivers, dx) : null;
        const riverWater = rivers ? sampledWater(rivers, cols, rows, cell) : null;
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                if (!isStrip(c)) continue;
                const i = r * cols + c;
                words[i] = riverWater?.[i] ? TERRAIN.WATER : wordFromSamples(codes, fineCols, per, c, r, edgeWord(words, cols, left, cells.cols, c, r));
            }
        }
        if (rivers) out.rivers = rivers;
    } else {
        // A fine map that does not lie on the cells cannot be moved with them: drawn from the cells instead.
        if (fine) {
            delete out.fine;
            delete out.bars;
        }
        const water = isPlainObject(map.water) ? movedRecord(map.water, dx) : null;
        const sampled = water ? sampledWater(water, cols, rows, cell) : null;
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                if (!isStrip(c)) continue;
                const i = r * cols + c;
                if (!sampled) words[i] = edgeWord(words, cols, left, cells.cols, c, r);
                else words[i] = sampled[i] ? TERRAIN.WATER : nearestDryWord(words, cols, left, cells.cols, c, r);
            }
        }
        if (water) out.water = water;
    }
    if (isPlainObject(map.stone)) out.stone = movedRecord(map.stone, dx);
    if (isPlainObject(map.hall)) out.hall = shiftPoint(map.hall, dx);
    const encoded = encodeTerrain({ cols, rows }, words, null, null);
    out.cell = encoded.cell;
    out.cols = encoded.cols;
    out.rows = encoded.rows;
    out.legend = encoded.legend;
    out.cells = encoded.cells;
    return out;
}

/** A row-by-row grid `cols` wide carried out to `toCols`, `left` columns more on the left: each row's edge value repeated. */
function carryOut(values, cols, rows, left, toCols) {
    const out = new Uint8Array(toCols * rows);
    for (let j = 0; j < rows; j++) {
        for (let i = 0; i < toCols; i++) {
            const from = Math.min(cols - 1, Math.max(0, i - left));
            out[j * toCols + i] = values[j * cols + from];
        }
    }
    return out;
}

/** The old edge cell a strip cell carries on from: the row's first for the left strip, its last for the right. */
function edgeWord(words, cols, left, oldCols, c, r) {
    return words[r * cols + (c < left ? left : left + oldCols - 1)];
}

/** The nearest dry word of the row, from the old edge inward; grass for a row of water. */
function nearestDryWord(words, cols, left, oldCols, c, r) {
    const fromLeft = c < left;
    for (let k = 0; k < oldCols; k++) {
        const word = words[r * cols + (fromLeft ? left + k : left + oldCols - 1 - k)];
        if (word !== TERRAIN.WATER) return word;
    }
    return TERRAIN.GRASS;
}

/**
 * A cell's ground from its fine samples, as `GroundMaker` makes the cells: water from half of them,
 * else the dry terrain with more of them (a tie keeps `fallback` when it is dry, else grass).
 */
function wordFromSamples(codes, fineCols, per, c, r, fallback) {
    let wet = 0;
    let stone = 0;
    let grass = 0;
    for (let j = 0; j < per; j++) {
        for (let i = 0; i < per; i++) {
            const code = codes[(r * per + j) * fineCols + c * per + i];
            if (code >= FINE.SEA) wet++;
            else if (code === FINE.STONE) stone++;
            else grass++;
        }
    }
    if (2 * wet >= per * per) return TERRAIN.WATER;
    if (stone > grass) return TERRAIN.STONE;
    if (grass > stone) return TERRAIN.GRASS;
    return fallback && fallback !== TERRAIN.WATER ? fallback : TERRAIN.GRASS;
}

/** The water cells of a moved water record over the wider grid, sampled as the layout samples them. */
function sampledWater(record, cols, rows, cell) {
    const read = readWater(record);
    if (!read) return null;
    return sampleWater(read, { cols, rows }, cell).water;
}
