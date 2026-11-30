// a Region's ground as the drawing reads it: its cells and the look of each ground word

import { TERRAIN, OLD_GROUND, DEFAULT_TERRAIN, TERRAIN_CELL, decodeTerrain, terrainOfGround } from './TerrainMap.js';
import { STYLE, STYLE_TERRAIN, readWater } from './WaterShapes.js';
import { decodeFine, decodeMask, fineWaterField, JOINED_VERSION } from './FineGround.js';
import {
    DEFAULT_LOOK, LAWN_TERRAIN, MUD_TERRAIN, SCREE_TERRAIN, BAR_SAND_TERRAIN, BAR_GRAVEL_TERRAIN, getLook
} from '../../config/registries/terrainRegistry.js';
import { worldTables } from '../../config/registries/worldTablesRegistry.js';
import { BIOME_GROUND_LOOKS, groundLooksOf } from '../../config/biomeTerrain.js';

/**
 * The ground is the Atlas cell map a Region stored at settle (`region.terrain`): nothing else
 * writes it, and drawing and placement both read this one grid. A Region with no stored map is
 * meadow (the Starter Camp, the dev console's empty Regions, every bench and test board): worked
 * out on read, never written back, so no save changes.
 *
 * Pure: reads the record, never writes it.
 */

/** Decoded maps by the stored object, so travelling back reuses one and a load decodes afresh. */
const decoded = new WeakMap();

/** A stored map decoded, once per map object. Null for a map that is not one. */
export function decodedTerrain(map) {
    if (!map || typeof map !== 'object') return null;
    if (!decoded.has(map)) decoded.set(map, decodeTerrain(map));
    return decoded.get(map);
}

/**
 * How Region `region`'s stored ground divides: how many of its cells are water, Stone, and the dry
 * land left, `{ water, stone, land, cells }`. A Region with no stored map is all meadow: all land.
 *
 * ⚠️ The Stone counted is the `stone` ground: on a mountain or a coast that is its patches, while
 * the biome's own rock or sand counts as land, as the world map's dials have always shown it.
 */
export function regionGroundCounts(region) {
    const map = decodedTerrain(region?.terrain);
    if (!map) return { water: 0, stone: 0, land: 1, cells: 1 };
    const waterAt = map.legend.indexOf(TERRAIN.WATER);
    const stoneAt = map.legend.indexOf(TERRAIN.STONE);
    let water = 0;
    let stone = 0;
    for (let i = 0; i < map.cells.length; i++) {
        if (map.cells[i] === waterAt) water++;
        else if (map.cells[i] === stoneAt) stone++;
    }
    return { water, stone, land: map.cells.length - water - stone, cells: map.cells.length };
}

/** The water drawing id a Water look was made for (`STYLE_TERRAIN`), or null for a look that is not one. */
function waterIdOf(lookId) {
    const look = getLook(lookId);
    return look?.terrain === TERRAIN.WATER && STYLE_TERRAIN[look.style] ? STYLE_TERRAIN[look.style] : null;
}

/**
 * The water a biome brings, as the drawing id its Water look draws: the kind its built-in Water
 * look was made for (the coast's sea, Yellowstone's springs), else lakes and rivers.
 */
function ownWaterOf(biome) {
    return waterIdOf(BIOME_GROUND_LOOKS[biome]?.water) || STYLE_TERRAIN[STYLE.LAKE];
}

/**
 * The look each ground word takes in a Region, from its biomes' looks (`looksOf(biome)`: the look
 * of each of its three terrains, `biomeTerrain.groundLooksOf`):
 *
 * - a word a biome of the Region has for its own ground (`ground.terrains`, biome → word) takes
 *   that biome's look for the word's terrain: the mountain's rock its Stone look, a forest's grass
 *   its Grass look;
 * - `grass` or `stone` no biome has for its own takes the main biome's look for it, unless a biome
 *   of the Region already has its own ground of that terrain: then it is patches on that ground,
 *   drawn in the plain look, as Stone on a mountain's rock is;
 * - the water the main biome brings (its sea, its springs, or its lakes and rivers) takes its
 *   Water look; other water (a wild place's sea) the look of its own kind;
 * - anything else its {@link DEFAULT_LOOK}, and a word with none the meadow.
 *
 * ⚠️ One look per word: two biomes owning one word (a future Plains beside a Forest) would need
 * the biome stored per cell. The first owner whose look fits wins, the main biome first.
 *
 * @param {{main?: string, terrains?: Record<string, string>}|null} ground  `Budget.budget().ground`
 * @param {string[]} words  the ground words to give looks to
 * @param {(biome: string) => {grass: string|null, stone: string|null, water: string|null}|null} [looksOf]
 * @returns {Record<string, string>} ground word → look id
 */
export function looksForGround(ground, words, looksOf = (biome) => groundLooksOf(null, biome)) {
    const owned = ground?.terrains && typeof ground.terrains === 'object' ? Object.entries(ground.terrains) : [];
    owned.sort(([a], [b]) => (b === ground.main) - (a === ground.main));
    const lookFor = (biome, terrain) => {
        const id = biome ? looksOf(biome)?.[terrain] : null;
        return id && getLook(id)?.terrain === terrain ? id : null;
    };
    const ownTerrains = new Set(owned.map(([, word]) => terrainOfGround(word)));
    const main = ground?.main || null;
    const mainWater = lookFor(main, TERRAIN.WATER);
    const ownWater = main ? ownWaterOf(main) : null;
    const out = {};
    for (const word of words) {
        const terrain = terrainOfGround(word);
        const owner = owned.find(([biome, w]) => w === word && lookFor(biome, terrain));
        const fallback = Object.prototype.hasOwnProperty.call(DEFAULT_LOOK, word) ? DEFAULT_LOOK[word] : DEFAULT_LOOK[DEFAULT_TERRAIN];
        let look = null;
        if (owner) look = lookFor(owner[0], terrain);
        else if ((word === TERRAIN.GRASS || word === TERRAIN.STONE) && !ownTerrains.has(terrain)) look = lookFor(main, terrain);
        else if (word === ownWater) look = mainWater;
        out[word] = look || fallback;
    }
    return out;
}

/**
 * A Region's ground over a mat: one ground word per cell and the look of each.
 *
 * The grid covers `mat` in whole cells. A mat bigger or smaller than the one the map was made for
 * (a device's Mat Tuner) reads clamped cells: the edge cells carry on outward.
 *
 * @param {object|null} region  an Atlas Region record (`seed`, `ground`, `terrain`)
 * @param {{w: number, h: number}} mat  the mat in mat units
 * @param {{biomes?: Record<string, object>|null}} [options]  the biome table's rows (`biomes` of
 *   normalised world tables) whose looks it draws in; the game's own by default
 * @returns {{seed: number, mat: {w: number, h: number}, cell: number, cols: number, rows: number,
 *   terrains: string[], cells: Uint8Array, looks: Record<string, string>, meadow: boolean,
 *   water: object|null, fine?: {field: object}, rivers?: object|null, hall: {x: number, y: number}|null}}
 *   `cells[r * cols + c]` indexes `terrains` (the stored ground words); `looks` covers every word
 *   the drawing can meet (the map's, the beach a sea writes, the water's own looks and a blend's
 *   lawn, and on a ground by shares its transition grounds); `meadow` when no map was stored;
 *   `water` the water's shapes (`WaterShapes.readWater`), null when the map stored none: its water
 *   is then drawn from its cells. A ground made by the
 *   terrain shares is drawn from its fine map (8-unit cells, `FineGround.js`) instead of its 32-unit
 *   ones, and carries `fine.field` (its water's field), `fine.bars` (1 on each cell where a bar lies
 *   in a river's bend, null for none) and `rivers` (the shapes of a map made before its rivers were
 *   water, null after). `hall` the spot
 *   the map keeps for the Guild Hall, null for none (the middle).
 */
export function regionGround(region, mat, { biomes = worldTables()?.biomes } = {}) {
    if (!(mat?.w > 0) || !(mat?.h > 0)) throw new TypeError('regionGround(region, mat) needs the mat size');
    const fine = map32(region?.terrain) ? fineOf(region.terrain) : null;
    const map = fine ? fine.map : decodedTerrain(region?.terrain);
    const source = map || { cell: TERRAIN_CELL, cols: 1, rows: 1, legend: [DEFAULT_TERRAIN], cells: Uint8Array.of(0) };
    const { cell } = source;
    const cols = Math.ceil(mat.w / cell);
    const rows = Math.ceil(mat.h / cell);
    const cells = new Uint8Array(cols * rows);
    for (let r = 0; r < rows; r++) {
        const from = Math.min(r, source.rows - 1) * source.cols;
        for (let c = 0; c < cols; c++) cells[r * cols + c] = source.cells[from + Math.min(c, source.cols - 1)];
    }
    // The bars in its rivers' bends, on the same cells (drawing only).
    let bars = null;
    if (fine?.bars) {
        const b = fine.bars;
        bars = new Uint8Array(cols * rows);
        for (let r = 0; r < rows; r++) {
            const from = Math.min(r, b.rows - 1) * b.cols;
            for (let c = 0; c < cols; c++) bars[r * cols + c] = b.mask[from + Math.min(c, b.cols - 1)];
        }
    }
    const terrains = [...source.legend];
    // Only a ground by shares draws the transition ground, so only its looks name it.
    const margins = fine ? [MUD_TERRAIN, SCREE_TERRAIN, BAR_SAND_TERRAIN, BAR_GRAVEL_TERRAIN] : [];
    const named = [...new Set([...terrains, ...Object.values(TERRAIN), ...Object.values(OLD_GROUND), ...STYLE_TERRAIN.filter(Boolean), LAWN_TERRAIN, ...margins])];
    const hall = region?.terrain?.hall;
    return {
        seed: Number.isFinite(region?.seed) ? region.seed : 0,
        mat: { w: mat.w, h: mat.h },
        cell,
        cols,
        rows,
        terrains,
        cells,
        looks: looksForGround(map ? region.ground : null, named, (biome) => groundLooksOf(biomes, biome)),
        meadow: !map,
        water: fine ? null : (map?.water || null),
        ...(fine ? { fine: { field: fine.field, bars }, rivers: fine.rivers } : {}),
        hall: hall && Number.isFinite(hall.x) && Number.isFinite(hall.y) ? { x: hall.x, y: hall.y } : null
    };
}

/** Whether a stored map is a whole one (its cells read back): a fine map beside broken cells is not drawn. */
const map32 = (map) => Boolean(decodedTerrain(map));

/** Fine maps by the stored map, decoded with their water's field once per map object. */
const fines = new WeakMap();

/**
 * A ground by shares' drawing map (`FineGround`): the fine map in {@link regionGround}'s source shape
 * (its words in its own legend), its water's field, and its rivers: the bars in their bends
 * (`FineGround.decodeMask`) or, on a map made before its rivers were water (`FineGround.JOINED_VERSION`),
 * their record, drawn as it was; null for a map without one.
 */
function fineOf(stored) {
    if (!stored?.fine) return null;
    if (fines.has(stored)) return fines.get(stored);
    const fine = decodeFine(stored.fine);
    const joined = (Number(stored.recipe?.v) || 0) >= JOINED_VERSION;
    const bars = joined ? decodeMask(stored.bars) : null;
    const out = fine ? {
        map: { cell: fine.cell, cols: fine.cols, rows: fine.rows, legend: fine.legend, cells: fine.codes },
        field: fineWaterField(fine, { joined }),
        rivers: joined ? null : readWater(stored.rivers),
        bars: bars && bars.cell === fine.cell ? bars : null
    } : null;
    fines.set(stored, out);
    return out;
}
