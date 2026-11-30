// each biome's terrain ranges: its shares of Grass, Stone and Water, the water shapes, sea and Stone patches of a wild place's odd layout, and the look of each terrain (pure, importing only pure config: the CMS reads it too)

import { mapLookOf } from './biomeLook.js';
import { BIOME_RECIPES } from './groundRecipe.js';

/**
 * The biome table (`data/world.json` `biomes`, authored on the CMS's World page): per biome,
 *
 *     { shares: { grass: [0.6, 0.75],                 // [least, most] share of the mat each terrain takes on a
 *                 stone: [0.1, 0.15],                 // new place, rolled once per place (`GroundMaker`); every
 *                 water: [0.12, 0.25] },              // place keeps at least a tenth of each, water at most half
 *       water: ['lake_river', 'lake_river', 'lake'],  // a wild place's odd layout: the inland water shapes it may
 *                                                     // roll, one picked by the layout's seed (a shape listed
 *                                                     // twice comes twice as often),
 *       sea: [0.3, 0.3],                              // [least, most] share of the mat its edge sea takes,
 *       stone: [1, 3] }                               // and [least, most] Stone patches (outcrops) on its mat
 *
 * A place made by the terrain-share recipe reads only `shares`; a wild place with an odd layout (islands, a chasm,
 * mostly water, cramped) is made as places were before it, from `water`, `sea` and `stone`, rolled once from its
 * own seed (`rollBiomeTerrain`). A row without `shares` takes its biome's in {@link BIOME_TERRAIN_DEFAULTS}.
 * A row may also hold `map`, the biome's look on the world map (`biomeLook.js`), and `looks`, the
 * look each of its three terrains is drawn in on a playmat (`{ grass, stone, water }`, ids of
 * {@link GROUND_LOOKS}; any left out is the built-in one, {@link BIOME_GROUND_LOOKS}): drawing only.
 *
 * ⚠️ Without a `biomes` key (tables written before the table existed) the built-in rows below apply,
 * each biome's Stone taken from a kit of that biome's old `stone` count: so a game on such tables
 * makes exactly the places it always made. With the key, a biome without a row also takes its
 * built-in row, and the content check names it.
 */

/** The nine biomes, in the order the CMS lists them. */
export const BIOMES = Object.freeze(['meadow', 'flower_meadow', 'forest', 'cherry_grove', 'mountain', 'yellowstone', 'volcano', 'coast', 'bog']);

/** The inland water shapes a row may name (`WaterShapes.WATER_KIND`'s values; a test keeps the two the same). */
export const WATER_SHAPES = Object.freeze(['lake', 'lake_river', 'river', 'split', 'spring', 'mountain_river', 'pond', 'tarn', 'sulphur', 'marsh']);

/** The terrains a row's `shares` names, in the CMS's order. */
export const SHARE_TERRAINS = Object.freeze(['grass', 'stone', 'water']);

const sharesRow = (shares) => Object.freeze(Object.fromEntries(SHARE_TERRAINS.map(t => [t, Object.freeze([...shares[t]])])));
const row = (water, sea, stone, shares = BIOME_RECIPES.meadow.shares) => Object.freeze({
    shares: sharesRow(shares), water: Object.freeze(water), sea: Object.freeze([sea, sea]), stone: Object.freeze([stone, stone])
});

/**
 * The built-in rows: each biome's shares (the concept doc's section 4 table, `groundRecipe.BIOME_RECIPES`), and for
 * a wild place's odd layout the water the settled world rounds gave each biome (`world5.py` to `world7.py` in
 * `docs/active/research/ground_gen/`), the Coast's sea, and each kit's Stone as its biome's.
 * ⚠️ The order of each water list is part of the roll: reordering it changes which shape a seed picks.
 */
export const BIOME_TERRAIN_DEFAULTS = Object.freeze({
    meadow: row(['lake_river', 'lake_river', 'lake', 'river', 'split', 'spring'], 0, 1, BIOME_RECIPES.meadow.shares),
    flower_meadow: row(['lake_river', 'lake_river', 'lake', 'river', 'split', 'spring'], 0, 0, BIOME_RECIPES.flower_meadow.shares),
    forest: row(['pond'], 0, 2, BIOME_RECIPES.forest.shares),
    cherry_grove: row(['pond'], 0, 0, BIOME_RECIPES.cherry_grove.shares),
    mountain: row(['tarn', 'mountain_river'], 0, 5, BIOME_RECIPES.mountain.shares),
    yellowstone: row(['sulphur'], 0, 0, BIOME_RECIPES.yellowstone.shares),
    volcano: row([], 0, 0, BIOME_RECIPES.volcano.shares),
    coast: row([], 0.3, 2, BIOME_RECIPES.coast.shares),
    bog: row(['marsh'], 0, 1, BIOME_RECIPES.bog.shares)
});

/** A biome nothing is known about: the meadow's shares; for an odd layout no inland water, no sea, no Stone. */
export const EMPTY_BIOME_ROW = row([], 0, 0);

/** The three terrains a biome names a look for, in the CMS's order. */
export const GROUND_LOOK_TERRAINS = Object.freeze(['grass', 'stone', 'water']);

/**
 * The playmat looks a biome may name for each terrain, by id, with their names (`terrainRegistry.js`
 * `LOOKS`, whose `terrain` says which list each is in; a test keeps the two the same). A biome's Water
 * look draws the water it brings: the kind its built-in look was made for (the coast's sea,
 * Yellowstone's springs, every other biome's lakes and rivers), never a wild place's extra sea.
 */
export const GROUND_LOOKS = Object.freeze({
    grass: Object.freeze({ meadow: 'Meadow', forest: 'Forest', flower_meadow: 'Flower meadow', cherry_grove: 'Cherry grove', yellowstone: 'Yellowstone', bog: 'Bog' }),
    stone: Object.freeze({ stone: 'Stone', mountain: 'Mountain', coast: 'Coast', volcano: 'Volcano' }),
    water: Object.freeze({ lake: 'Lake', sea: 'Sea', sulphur: 'Sulphur spring' })
});

const looks = (grass, stone, water) => Object.freeze({ grass, stone, water });

/**
 * Each biome's built-in looks: what the playmat has always drawn. The mountain's and the volcano's
 * rocky ground and the coast's sand are their Stone; their Grass is the meadow's, where none has
 * grown before.
 */
export const BIOME_GROUND_LOOKS = Object.freeze({
    meadow: looks('meadow', 'stone', 'lake'),
    flower_meadow: looks('flower_meadow', 'stone', 'lake'),
    forest: looks('forest', 'stone', 'lake'),
    cherry_grove: looks('cherry_grove', 'stone', 'lake'),
    mountain: looks('meadow', 'mountain', 'lake'),
    yellowstone: looks('yellowstone', 'stone', 'sulphur'),
    volcano: looks('meadow', 'volcano', 'lake'),
    coast: looks('meadow', 'coast', 'sea'),
    bog: looks('bog', 'stone', 'lake')
});

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * An authored `looks` with only its well-formed fields (each a look of its own terrain), or null
 * when it has none: the rest is the biome's built-in look ({@link groundLooksOf}).
 */
export function authoredGroundLooks(raw) {
    if (!isObject(raw)) return null;
    const out = {};
    for (const terrain of GROUND_LOOK_TERRAINS) {
        const id = typeof raw[terrain] === 'string' ? raw[terrain].trim() : '';
        if (id && Object.prototype.hasOwnProperty.call(GROUND_LOOKS[terrain], id)) out[terrain] = id;
    }
    return Object.keys(out).length ? out : null;
}

/**
 * The look each terrain of `biome` is drawn in, `{ grass, stone, water }`: its row's own over its
 * built-in ones. A biome with neither has none (null for that terrain): its ground is drawn in the
 * looks that never depended on a biome.
 *
 * @param {Record<string, object>|null|undefined} biomes normalised rows by biome (`normaliseBiomeTable`)
 */
export function groundLooksOf(biomes, biome) {
    const own = authoredGroundLooks(biomes?.[biome]?.looks) || {};
    const built = BIOME_GROUND_LOOKS[biome] || {};
    return {
        grass: own.grass || built.grass || null,
        stone: own.stone || built.stone || null,
        water: own.water || built.water || null
    };
}
const finite = (v) => typeof v === 'number' && Number.isFinite(v);

/** `[least, most]` from a pair or one number, each read by `read`; `most` never below `least`. */
function rangeOf(raw, read, fallback) {
    const pair = Array.isArray(raw) ? raw : [raw, raw];
    const lo = read(pair[0]);
    const hi = read(pair.length > 1 ? pair[1] : pair[0]);
    if (lo === null && hi === null) return [...fallback];
    const a = lo ?? hi;
    const b = hi ?? lo;
    return a <= b ? [a, b] : [b, a];
}

const share = (v) => (finite(v) ? Math.min(1, Math.max(0, v)) : null);
const patches = (v) => (Number.isInteger(v) && v >= 0 ? v : null);

/** A row's `shares`, each terrain's `[least, most]` share of the mat, anything malformed taken from `fallback`. */
function sharesOf(raw, fallback) {
    const src = isObject(raw) ? raw : {};
    const base = fallback || EMPTY_BIOME_ROW.shares;
    return Object.fromEntries(SHARE_TERRAINS.map(t => [t, rangeOf(src[t], share, base[t])]));
}

/** One row in its one shape, anything malformed taken from `fallback`. */
export function biomeRowOf(raw, fallback = EMPTY_BIOME_ROW) {
    const src = isObject(raw) ? raw : {};
    const out = {
        shares: sharesOf(src.shares, fallback.shares),
        water: Array.isArray(src.water) ? src.water.filter(k => WATER_SHAPES.includes(k)) : [...fallback.water],
        sea: rangeOf(src.sea, share, fallback.sea),
        stone: rangeOf(src.stone, patches, fallback.stone)
    };
    // The world map's look and the playmat's ride along on the row; nothing that makes a place reads them.
    const map = mapLookOf(src.map);
    if (map) out.map = map;
    const ground = authoredGroundLooks(src.looks);
    if (ground) out.looks = ground;
    return out;
}

/**
 * The rows a record without a `biomes` key stands for: the built-in rows, each biome's Stone from
 * the first kit of that biome that still names a `stone` count. What the CMS seeds its table with.
 *
 * @param {object[]} [kits] the record's kits, as authored
 * @returns {Record<string, {water: string[], sea: number[], stone: number[]}>}
 */
export function seedBiomeTable(kits = []) {
    const out = {};
    for (const biome of BIOMES) out[biome] = biomeRowOf(BIOME_TERRAIN_DEFAULTS[biome]);
    const taken = new Set();
    for (const kit of Array.isArray(kits) ? kits : []) {
        const biome = isObject(kit) && typeof kit.biome === 'string' ? kit.biome.trim() : '';
        if (!out[biome] || taken.has(biome) || patches(kit.stone) === null) continue;
        taken.add(biome);
        out[biome].stone = [kit.stone, kit.stone];
    }
    return out;
}

/**
 * The biome table in force for a record: `{ biomes, missing }`, `biomes` holding a row for each of
 * the nine and any other row the record names, `missing` the biomes of the nine the record's table
 * leaves out (empty when it has no table at all: then every row is the seeded one).
 */
export function normaliseBiomeTable(rawBiomes, kits = []) {
    const seeded = seedBiomeTable(kits);
    if (!isObject(rawBiomes)) return { biomes: seeded, missing: [] };
    const biomes = {};
    const missing = [];
    for (const biome of BIOMES) {
        if (isObject(rawBiomes[biome])) biomes[biome] = biomeRowOf(rawBiomes[biome], BIOME_TERRAIN_DEFAULTS[biome]);
        else {
            biomes[biome] = seeded[biome];
            missing.push(biome);
        }
    }
    for (const [biome, raw] of Object.entries(rawBiomes)) {
        if (!(biome in biomes) && isObject(raw)) biomes[biome] = biomeRowOf(raw);
    }
    return { biomes, missing };
}

/** A biome's row in normalised tables: its own, else its built-in one, else none. */
export function biomeRow(tables, biome) {
    return tables?.biomes?.[biome] || BIOME_TERRAIN_DEFAULTS[biome] || EMPTY_BIOME_ROW;
}

/**
 * A place's draw from its biome's row: Stone patches, then the sea's share, one draw each from
 * `random` whether or not the range is wider than one value, so widening one range never moves the
 * other's roll. A range of one value gives exactly that value.
 *
 * @param {{sea: number[], stone: number[]}} row
 * @param {() => number} random the place's own generator
 * @returns {{stone: number, sea: number}}
 */
export function rollBiomeTerrain(row, random) {
    const [sLo, sHi] = row.stone;
    const [wLo, wHi] = row.sea;
    const s = random();
    const w = random();
    return {
        stone: sHi > sLo ? sLo + Math.min(sHi - sLo, Math.floor(s * (sHi - sLo + 1))) : sLo,
        sea: wHi > wLo ? wLo + (wHi - wLo) * w : wLo
    };
}
