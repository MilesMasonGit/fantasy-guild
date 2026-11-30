// map ingredients → how many of each Token a Region gets

import { tokenName } from '../../config/registries/tokenRegistry.js';
import { recipeOfBiome } from '../../config/groundRecipe.js';
import { TERRAIN, OLD_GROUND, DEFAULT_TERRAIN } from './TerrainMap.js';
import { WATER_KIND, SMALL_WATER } from './WaterShapes.js';

/**
 * The node budget: what a Region written from recipes holds, and what a layout then places.
 * A pure function of the ingredients and the Token cap. It takes no seed, so a new seed
 * for `Layout.js`) can never change it, and slot order does not matter.
 *
 * ## The recipe shape (internal)
 *
 * An ingredient is one recipe (a world cell's, or the dev tools'), a Base Map:
 *
 *     { id: 'world_cell_3', kind: 'base', biome: 'forest', points: 40,
 *       nodes:     [{ typeId: 'token_oak_tree', weight: 6 }, { typeId: 'token_redberry_bush', weight: 1 }],
 *       camps:     [{ typeId: 'token_goblin_camp', count: 1 }],   // optional, the map's own
 *       terrain: 'grass', water: 0,                               // optional, see BIOME_GROUND
 *       inland: ['pond'] }                                        // optional, see BIOME_WATER
 *
 * It may also name `stone: { outcrops, ridge }`, the Stone terrain its mat holds (outcrops of rock,
 * and a ridge across the mat): blended like the sea, and written by the layout (`StoneShapes.js`). A
 * budget with none has no `ground.stone`.
 *
 * A world place's recipe names `shares` instead (its biome row's ranges for Grass, Stone and Water)
 * and `groundSeed` (its cell's seed): the budget's `ground.recipe` is then `{ biome, shares, seed }`,
 * and the layout makes the ground by the terrain-share recipe, the same ground whatever seed the
 * Tokens are laid out with; `water`, `inland` and `stone` are not read for it.
 *
 * Ids must be unique per distinct ingredient: two slots holding the same map carry the same id.
 *
 * A recipe may also carry a `name` (what the Region's practical name calls it: "Forest"); it does
 * not change the budget.
 *
 * ## The rules
 * 1. **Base Maps blend.** Each writes `points / (number of Base Maps)` nodes, split by its weights,
 *    so a hybrid keeps the density of one map and two copies of a map write what one does. Their
 *    own camps take the most any one of them has, per Token.
 * 2. **The cap**: the whole budget, camps included, is clamped to
 *    {@link nodeLimit}: the cap less {@link buildReserve}. Camps are kept and nodes
 *    trimmed in proportion; only if camps alone overflow are they trimmed too.
 * 3. Counts are whole numbers by largest remainder ({@link apportion}).
 * 4. **Biomes and ground.** Each node entry carries the biome that writes most of its points. The
 *    summary's `ground` says which terrain each biome's ground is, how much of the mat is sea
 *    (blended like points), which biomes bring the sea, the inland water the main biome brings
 *    (`BIOME_WATER`, one variety picked by the layout's seed) and the small water each other biome
 *    brings (`BIOME_SMALL_WATER`); `Layout.js` builds the terrain grid from it. Camps take the
 *    ground where they land.
 *
 * A recipe of a kind the engine does not know is skipped, never guessed at.
 */

/**
 * The ground each of the first Base Maps writes, unless the map names its own `terrain` and
 * `water` (a world place names its water, rolled from its biome's row in the world tables).
 * `terrain` is the ground word the biome's dry cells store: grass, or the mountain's and the
 * volcano's rock and the coast's sand, both Stone (`TerrainMap.OLD_GROUND`), each drawn in its
 * biome's Stone look.
 * ⚠️ The sea's shares are the built-in biome table's (`config/biomeTerrain.js`; a test keeps the
 * two the same).
 */
export const BIOME_GROUND = Object.freeze({
    meadow: Object.freeze({ terrain: TERRAIN.GRASS, water: 0 }),
    forest: Object.freeze({ terrain: TERRAIN.GRASS, water: 0 }),
    mountain: Object.freeze({ terrain: OLD_GROUND.ROCK, water: 0 }),
    coast: Object.freeze({ terrain: OLD_GROUND.SAND, water: 0.3 }),
    flower_meadow: Object.freeze({ terrain: TERRAIN.GRASS, water: 0 }),
    cherry_grove: Object.freeze({ terrain: TERRAIN.GRASS, water: 0 }),
    yellowstone: Object.freeze({ terrain: TERRAIN.GRASS, water: 0 }),
    volcano: Object.freeze({ terrain: OLD_GROUND.ROCK, water: 0 }),
    bog: Object.freeze({ terrain: TERRAIN.GRASS, water: 0 })
});

/**
 * The inland water each biome brings when a map names none (the dev maps; a world place names its
 * biome row's), by the settled world rounds (`world5.py` to `world7.py` in
 * `docs/active/research/ground_gen/`), beside the sea `BIOME_GROUND` gives the Coast: the layout
 * picks one variety by its seed, a variety listed twice coming twice as often. The meadows a lake,
 * a river, or a lake with its river; the forest and the cherry grove a pond; the mountain a tarn or a river; Yellowstone its sulphur springs; the Bog a marsh of many
 * small ponds; the volcano and the Coast none inland. A biome not listed brings none.
 * ⚠️ The built-in biome table's lists (`config/biomeTerrain.js`; a test keeps the two the same).
 */
export const BIOME_WATER = Object.freeze({
    meadow: Object.freeze([WATER_KIND.LAKE_RIVER, WATER_KIND.LAKE_RIVER, WATER_KIND.LAKE, WATER_KIND.RIVER, WATER_KIND.SPLIT, WATER_KIND.SPRING]),
    flower_meadow: Object.freeze([WATER_KIND.LAKE_RIVER, WATER_KIND.LAKE_RIVER, WATER_KIND.LAKE, WATER_KIND.RIVER, WATER_KIND.SPLIT, WATER_KIND.SPRING]),
    forest: Object.freeze([WATER_KIND.POND]),
    cherry_grove: Object.freeze([WATER_KIND.POND]),
    mountain: Object.freeze([WATER_KIND.TARN, WATER_KIND.MOUNTAIN_RIVER]),
    yellowstone: Object.freeze([WATER_KIND.SULPHUR]),
    volcano: Object.freeze([]),
    coast: Object.freeze([]),
    bog: Object.freeze([WATER_KIND.MARSH])
});

/**
 * The small water a biome brings when it is not the Region's main one, put in a gap of its own
 * ground once the Tokens stand: a pond, a tarn, or one sulphur spring. A biome not listed (the
 * volcano, the Coast, whose sea comes with its share) brings none.
 */
export const BIOME_SMALL_WATER = Object.freeze({
    meadow: SMALL_WATER.POND,
    flower_meadow: SMALL_WATER.POND,
    forest: SMALL_WATER.POND,
    cherry_grove: SMALL_WATER.POND,
    mountain: SMALL_WATER.TARN,
    yellowstone: SMALL_WATER.SPRING,
    bog: SMALL_WATER.POND
});

/**
 * A Base Map recipe's ground, `{ terrain, water, inland }`: its own where it names them, else its
 * biome's. `inland` may name one variety (the dev panel's water views, a wild island place) or a
 * list to pick from (a world place's biome row; repeats kept, order kept). A recipe made by the
 * terrain-share recipe ({@link sharesOf}) names as its ground the terrain that fills its middle,
 * so its biome's look for that terrain draws it.
 */
export function groundOf(map) {
    const known = BIOME_GROUND[map.biome] || {};
    const water = Number.isFinite(map.water) ? map.water : (known.water || 0);
    const kinds = Object.values(WATER_KIND);
    const inland = typeof map.inland === 'string'
        ? (kinds.includes(map.inland) ? [map.inland] : [...(BIOME_WATER[map.biome] || [])])
        : Array.isArray(map.inland) ? map.inland.filter(k => kinds.includes(k)) : [...(BIOME_WATER[map.biome] || [])];
    const middle = sharesOf(map) ? recipeOfBiome(map.biome, sharesOf(map)).ground : null;
    return { terrain: map.terrain || middle || known.terrain || DEFAULT_TERRAIN, water: Math.min(1, Math.max(0, water)), inland };
}

/**
 * A Base Map's terrain shares, `{ grass, stone, water }` each a `[least, most]` share of the mat, or
 * null: a world place names its biome row's (`cellMat.js`), and its ground is then made by the
 * terrain-share recipe (`GroundMaker.js`) rather than from `water`, `inland` and `stone`.
 */
function sharesOf(map) {
    const s = map?.shares;
    const pair = (v) => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite);
    return s && typeof s === 'object' && pair(s.grass) && pair(s.stone) && pair(s.water) ? s : null;
}

/** What a budget entry is for: a node to work, or an enemy camp. */
export const ROLE = Object.freeze({ NODE: 'node', CAMP: 'camp' });

const ROLE_ORDER = [ROLE.NODE, ROLE.CAMP];

/**
 * The share of the Token cap kept back from map nodes, for what the player builds (and the enemies
 * camps spawn). Half: a cap upgrade then gives the map and the base room alike.
 */
export const BUILD_RESERVE_SHARE = 0.5;

/** How many Tokens of the cap a map leaves for building. */
export function buildReserve(cap) {
    return Math.ceil(Math.floor(cap) * BUILD_RESERVE_SHARE);
}

/** The most Tokens a map may write: the cap less the building reserve. */
export function nodeLimit(cap) {
    return Math.max(0, Math.floor(cap) - buildReserve(cap));
}

/**
 * Whole-number shares of `total` in proportion to `weights` (`{ key: weight }`), by largest
 * remainder: everyone gets the whole part of their quota, then the seats left go to the largest
 * fractions. Ties go to the key that sorts first, so the answer never depends on input order.
 */
export function apportion(weights, total) {
    const keys = Object.keys(weights).sort();
    const sum = keys.reduce((n, k) => n + Math.max(0, weights[k]), 0);
    const out = Object.fromEntries(keys.map(k => [k, 0]));
    if (!(sum > 0) || !(total > 0)) return out;

    const rest = [];
    let given = 0;
    for (const k of keys) {
        const quota = total * Math.max(0, weights[k]) / sum;
        const whole = Math.floor(quota);
        out[k] = whole;
        given += whole;
        rest.push({ k, frac: quota - whole });
    }
    rest.sort((a, b) => b.frac - a.frac || byText(a.k, b.k));
    for (let i = 0; i < total - given; i++) out[rest[i % rest.length].k]++;
    return out;
}

const positive = (n, fallback) => (Number.isFinite(n) && n > 0 ? n : fallback);
const add = (map, key, n) => map.set(key, (map.get(key) || 0) + n);

/** The key with the most weight in a Map (ties to the key that sorts first), or `fallback`. */
function heaviest(map, fallback = null) {
    let best = fallback;
    let bestWeight = 0;
    for (const [key, weight] of map) {
        if (weight > bestWeight || (weight === bestWeight && best !== fallback && byText(key, best) < 0)) {
            best = key;
            bestWeight = weight;
        }
    }
    return best;
}

/** Code-unit order: `localeCompare` may sort differently on another machine's locale data. */
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Ingredients in one fixed order, so float sums (and so every count) come out bit-identical. */
function canonical(ingredients) {
    return [...(ingredients || [])]
        .filter(i => i && typeof i === 'object')
        .sort((a, b) => byText(String(a.id), String(b.id)));
}

/**
 * The node budget for these ingredients under a Token cap.
 *
 * @param {object[]} ingredients  in the recipe shape above
 * @param {{cap: number}} options  the Token cap, given explicitly (the caller reads `MatCap`)
 * @returns {{
 *   entries: {typeId: string, role: string, count: number, biome: string|null}[],
 *   total: number, wanted: number, limit: number, clamped: boolean,
 *   biomes: Record<string, number>,
 *   ground: {main: string|null, terrains: Record<string, string>, water: number, shore: string[],
 *     inland: string[], small: Record<string, string>, stone?: {outcrops: number, ridge: boolean}},
 *   ingredients: string[]
 * }}
 */
export function budget(ingredients, { cap } = {}) {
    if (!Number.isFinite(cap) || cap < 0) throw new TypeError('budget() needs the Token cap: { cap }');

    const slots = canonical(ingredients);
    const bases = slots.filter(i => i.kind === 'base');

    // Node points per Token, kept per biome ('' for none) so each node knows whose ground it is.
    const points = new Map();
    const addPoints = (typeId, biome, n) => {
        if (!points.has(typeId)) points.set(typeId, new Map());
        add(points.get(typeId), biome, n);
    };
    const pointsOf = (typeId) => [...(points.get(typeId)?.values() || [])].reduce((a, b) => a + b, 0);
    const camps = new Map();
    const biomes = {};
    const terrains = {};
    const shore = new Set();
    const inlandOf = {};
    let water = 0;
    let stone = null;

    for (const map of bases) {
        if (map.biome) biomes[map.biome] = (biomes[map.biome] || 0) + 1;
        const ground = groundOf(map);
        if (map.biome && !(map.biome in terrains)) terrains[map.biome] = ground.terrain;
        if (map.biome && !(map.biome in inlandOf)) inlandOf[map.biome] = ground.inland;
        if (map.biome && ground.water > 0) shore.add(map.biome);
        water += ground.water / bases.length;
        const rock = stoneOf(map);
        if (rock) {
            stone = stone || { outcrops: 0, ridge: false };
            stone.outcrops += rock.outcrops / bases.length;
            stone.ridge = stone.ridge || rock.ridge;
        }
        const share = positive(map.points, 0) / bases.length;
        const entries = (map.nodes || []).filter(n => n?.typeId && positive(n.weight, 0) > 0);
        const weightSum = entries.reduce((n, e) => n + e.weight, 0);
        for (const e of entries) addPoints(e.typeId, map.biome || '', share * e.weight / weightSum);
        for (const camp of map.camps || []) {
            if (!camp?.typeId) continue;
            camps.set(camp.typeId, Math.max(camps.get(camp.typeId) || 0, Math.floor(positive(camp.count, 1))));
        }
    }
    // The main biome writes the most nodes (the Forest of a Forest and a small Coast), else, with no
    // nodes at all, it is the one slotted most.
    const biomePoints = new Map();
    for (const byBiome of points.values()) {
        for (const [biome, n] of byBiome) if (biome) add(biomePoints, biome, n);
    }
    const mainBiome = heaviest(biomePoints) || heaviest(new Map(Object.entries(biomes)));

    // The main biome's shares, when its map names them: the layout makes the ground by the terrain-share recipe.
    const shareMap = bases.find(map => map.biome === mainBiome && sharesOf(map));
    const recipe = shareMap ? {
        biome: shareMap.biome,
        shares: copyShares(sharesOf(shareMap)),
        ...(Number.isFinite(shareMap.groundSeed) ? { seed: shareMap.groundSeed >>> 0 } : {})
    } : null;

    const limit = nodeLimit(cap);
    const fixedWanted = {};
    for (const [typeId, n] of camps) fixedWanted[`${ROLE.CAMP}|${typeId}`] = n;
    const fixedTotal = Object.values(fixedWanted).reduce((a, b) => a + b, 0);
    const fixed = fixedTotal > limit ? apportion(fixedWanted, limit) : fixedWanted;
    const fixedKept = Object.values(fixed).reduce((a, b) => a + b, 0);

    const nodeWeights = Object.fromEntries([...points.keys()].map(t => [t, pointsOf(t)]).filter(([, p]) => p > 1e-9));
    const nodesWanted = Math.round(Object.values(nodeWeights).reduce((a, b) => a + b, 0));
    const nodes = apportion(nodeWeights, Math.min(nodesWanted, limit - fixedKept));

    const entries = [];
    for (const [typeId, count] of Object.entries(nodes)) {
        entries.push({ typeId, role: ROLE.NODE, count, biome: heaviest(points.get(typeId), '') || null });
    }
    for (const [key, count] of Object.entries(fixed)) {
        const cut = key.indexOf('|');
        entries.push({ typeId: key.slice(cut + 1), role: key.slice(0, cut), count, biome: null });
    }
    const listed = entries
        .filter(e => e.count > 0)
        .sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role)
            || b.count - a.count
            || byText(a.typeId, b.typeId));

    const total = listed.reduce((n, e) => n + e.count, 0);
    const wanted = nodesWanted + fixedTotal;
    return {
        entries: listed,
        total,
        wanted,
        limit,
        clamped: total < wanted,
        biomes,
        ground: {
            main: mainBiome, terrains, water, shore: [...shore].sort(byText), inland: [...(inlandOf[mainBiome] || [])], small: smallWaterOf(terrains, mainBiome),
            ...(stone ? { stone: { outcrops: Math.round(stone.outcrops), ridge: stone.ridge } } : {}),
            ...(recipe ? { recipe } : {})
        },
        ingredients: slots.map(i => i.id)
    };
}

const copyShares = (s) => ({ grass: [...s.grass], stone: [...s.stone], water: [...s.water] });

/** A Base Map's Stone, `{ outcrops, ridge }`, or null for none. */
function stoneOf(map) {
    const s = map?.stone;
    if (!s || typeof s !== 'object') return null;
    const outcrops = Number.isInteger(s.outcrops) && s.outcrops > 0 ? s.outcrops : 0;
    const ridge = s.ridge === true;
    return outcrops || ridge ? { outcrops, ridge } : null;
}

/** Each biome but the main one that brings a small water, and which, in biome order. */
function smallWaterOf(terrains, main) {
    const out = {};
    for (const biome of Object.keys(terrains).sort(byText)) {
        if (biome !== main && BIOME_SMALL_WATER[biome]) out[biome] = BIOME_SMALL_WATER[biome];
    }
    return out;
}

/** Player-facing words of the Node Summary, kept together for translation. */
export const SUMMARY_TEXT = Object.freeze({
    line: (count, name) => `${count} × ${name}`,
    headline: (total) => `${total} Tokens`,
    trimmed: (total, wanted) => `${total} Tokens (trimmed from ${wanted} to fit the Token cap)`
});

/**
 * The Node Summary in words, for the dev console's preview:
 * one line per Token in budget order (nodes, then camps).
 *
 * @param {object|object[]} nodeSummary  a {@link budget} result, or just its `entries`
 * @param {{nameOf?: (typeId: string) => string}} [options]  Token names; the registry's by default
 * @returns {{headline: string, lines: {role: string, typeId: string, count: number, text: string}[], text: string}}
 */
export function describe(nodeSummary, { nameOf = tokenName } = {}) {
    const entries = Array.isArray(nodeSummary) ? nodeSummary : (nodeSummary?.entries || []);
    const total = entries.reduce((n, e) => n + e.count, 0);
    const wanted = Array.isArray(nodeSummary) ? total : (nodeSummary?.wanted ?? total);
    const headline = wanted > total ? SUMMARY_TEXT.trimmed(total, wanted) : SUMMARY_TEXT.headline(total);
    const lines = entries.map(e => ({
        role: e.role, typeId: e.typeId, count: e.count,
        text: SUMMARY_TEXT.line(e.count, nameOf(e.typeId) || e.typeId)
    }));
    return { headline, lines, text: [headline, ...lines.map(l => l.text)].join('\n') };
}
