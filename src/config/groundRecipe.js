// the recipe a settled place's ground is made by: each biome's terrain shares, water form and feature menu, and the shared dials (pure: the CMS reads it too)

/**
 * The owner's settled recipe (three prototype rounds, `docs/active/research/ground_gen/recipe_for_990.md`;
 * the reference implementation is `round2.mjs` with `round2_dials.mjs` there). `GroundMaker.js` makes a mat's
 * Grass, Stone and Water from it. Mat units throughout.
 *
 * A biome's **shares** are the one part authored per biome in the world tables (`biomeTerrain.js`, the row's
 * `shares`, the CMS's Biome ground shares card); the defaults here are the concept doc's section 4 table. The rest
 * of a biome's recipe is code: the order its shares are rolled in (the standing-out terrains first, the last takes
 * what is left), the dry terrain that fills the middle (`ground`), its water's named form with that form's dials,
 * its rivers, and its one-feature menu with weights.
 */

/** Rulings 2 and 6: every terrain at least a tenth of the mat, water at most half. */
export const FLOOR = 0.10;
export const WATER_CAP = 0.50;

/** One region per terrain big enough for about six Tokens: six 128 × 128 squares, 96 cells of 32 units. */
export const TOKEN_GAP = 128;
export const REGION_TOKENS = 6;

/**
 * The terrain each gathering skill's natural nodes stand on (owner): veins and stone nodes on Stone; trees, crops
 * and herbs on Grass; fish in Water. A node of another skill (a Wishing Well) has none. On a ground by shares a
 * node stands on its own terrain while there is room there, else on any dry ground, and the place's shares of
 * the terrains lean how much work each skill gets (`cellMat.js`).
 */
export const WORK_TERRAIN = Object.freeze({ mining: 'stone', forestry: 'grass', farming: 'grass', alchemy: 'grass', fishing: 'water' });

/** A ridge band needs this much Stone: a band across the mat 100 units wide is about 9 % alone. */
export const RIDGE_MIN_SHARE = 0.14;

/**
 * The shared dials (one recipe for every biome):
 * - `big`: of a dry terrain's share, the big regions in from the edges take the rest once patches (and a feature)
 *   have theirs; a second comes when the share is over `secondAbove`, or `secondOdds` of the time, the first of two
 *   taking `firstOfTwo`. The biggest region of a terrain is never planned under `least` six-Token regions. A big
 *   region tries `tries` places for a dry way in from its side, and carries islands only from `holesFrom`.
 * - `patches`: share of a terrain kept for small outliers, how many, the least patch (cells).
 * - `spread`: each pool's or patch's size is a draw raised to this power, so a set has a few big and many small.
 * - `lobe`: an edge region's depth over its half-width, and how far its middle may sit outside the mat's side.
 * - `holes`: islands of the middle ground inside a big region (odds, how many, their radius).
 * - `heart`: a heart's part of its terrain and how near the middle it sits (share of the half mat).
 * - `ridge`: the ridge band's share of the Stone, its least half-width, how far off the middle, odds it runs the
 *   long way, and how many lines it tries for the driest.
 * - `lake`: odds a lake sits on the river (else at an edge), odds a big pond touches an edge.
 * - `mere`: the bog's pools (how many, their share of the water, how far from the mere's shore).
 * - `sea`: the coast's sea, a depth knot every `step` units, each off the mean by up to `wiggle`, odds of islands.
 * - `thin`: nothing narrower than this many cells survives outside the rivers; `speck`: specks under this many
 *   cells take the ground round them.
 * - `fixups`: refits of a mat whose cells missed a share; `retries`: new shapes (same shares) after that.
 * - `hall`: the Guild Hall leans to the middle, off it by up to `wander` of the half mat each way (the mean of two
 *   draws), on dry land whose stretch takes `room` Tokens 128 apart beside it.
 *
 * ⚠️ `spread` is 2.2, as the prototype runs; the recipe's prose says 2.5.
 */
export const RECIPE = Object.freeze({
    big: Object.freeze({ secondAbove: 0.30, secondOdds: 0.45, firstOfTwo: Object.freeze([0.55, 0.7]), least: 1.3, tries: 6, holesFrom: 2.2 }),
    patches: Object.freeze({ share: Object.freeze([0.08, 0.14]), count: Object.freeze([2, 4]), least: 6 }),
    spread: 2.2,
    lobe: Object.freeze({ aspect: Object.freeze([0.45, 1.0]), out: Object.freeze([-0.1, 0.35]) }),
    holes: Object.freeze({ odds: 0.55, count: Object.freeze([1, 2]), r: Object.freeze([48, 96]) }),
    heart: Object.freeze({ share: Object.freeze([0.4, 0.55]), near: 0.3 }),
    ridge: Object.freeze({ share: Object.freeze([0.55, 0.75]), hwLeast: 48, off: 0.3, longWay: 0.7, tries: 8 }),
    lake: Object.freeze({ onRiver: 0.55, atEdge: 0.5 }),
    mere: Object.freeze({ pools: Object.freeze([8, 13]), poolShare: Object.freeze([0.16, 0.24]), poolReach: 320 }),
    sea: Object.freeze({ step: 440, wiggle: 0.45, islands: 0.5 }),
    thin: 2,
    speck: 4,
    fixups: 3,
    retries: 6,
    hall: Object.freeze({ wander: 0.6, room: REGION_TOKENS })
});

/**
 * Edge style B, ragged coves (the owner's pick), held to two cells: one set of noises for water and the dry edges
 * alike, added to a region's field (positive inside, about the distance to its outline). A region's noise is
 * scaled to its size (`k`, its radius over `ref`): its strength by k (between `k`'s two numbers), its cells by k up
 * to `kCell`. `warp` pushes the whole outline about (cell, how far); each octave adds value noise (cell, strength,
 * scaled by k or not). The finest is 64 units, two cells, so the cells can hold the crinkle.
 */
const shore = (warp, octaves) => Object.freeze({ warp: Object.freeze(warp), octaves: Object.freeze(octaves.map(o => Object.freeze(o))) });
export const EDGE_STYLE = Object.freeze({
    ref: 260, k: Object.freeze([0.45, 1.8]), kCell: 1.15,
    water: shore([280, 170], [[200, 100, true], [100, 76, true], [64, 64, false]]),
    land: shore([280, 170], [[200, 100, true], [100, 76, true], [64, 64, false]])
});

/**
 * A river on the new ground is ordinary water (`RiverWater.js`, the owner's pick from the rivers research):
 * - `spacing`: its course as dense points this far apart.
 * - `width`: its width's wander along it, a noise of this cell taking or adding up to half the second number of its
 *   half-width.
 * - `octaves`: each bank's own wander, edge style B's finest octaves (cell, strength as a share of the half-width).
 * - `least`: never narrower than this either side of its middle.
 * - `into`: how far past the shore, beyond its own half-width, a river runs on into a lake or the sea.
 *
 * Its character, laid once the lakes and the sea are placed, before the water's last fit:
 * - `mouth`: where it meets a lake or the sea it widens over its last stretch (units, then how much wider at the
 *   shore: `1 + F`), and a stream where it joins a river; `into` the share of that stretch it widens on into the
 *   water.
 * - `delta`: in a mouth at the sea, between `banks` sand banks, each `along` of the mouth's stretch up it, `len` of
 *   that stretch long and `wide` of the mouth's half-width wide, long the way the river runs.
 * - `pools`: a pool about every `every` units of its length (`odds` of one more), `r` its half-width times
 *   between the two, kept `clear` of its mouths and of other rivers; from `islandFrom` units across, `islandOdds`
 *   of an island in it, `island` of its radius wide, which the river parts round.
 * - `bars`: sand or gravel on the inside of its bends (drawing only, `TerrainMargins`): a bend's turn measured
 *   `reach` either side, a bar from a turn of `from` and whole by `from + span`, out from the bank between the two
 *   `out` shares of the half-width as the bend tightens, broken by a noise of `cell`.
 */
export const RIVER_WATER = Object.freeze({
    spacing: 8,
    width: Object.freeze([150, 0.95]),
    octaves: Object.freeze([Object.freeze([64, 0.55]), Object.freeze([32, 0.22])]),
    least: 14,
    into: 40,
    mouth: Object.freeze({ lake: Object.freeze([170, 1.25]), sea: Object.freeze([260, 2.3]), join: Object.freeze([100, 0.7]), into: 0.35 }),
    delta: Object.freeze({ banks: Object.freeze([1, 2]), along: Object.freeze([0.2, 0.7]), len: 0.24, wide: 0.3 }),
    pools: Object.freeze({ every: 1100, r: Object.freeze([1.7, 2.2]), islandFrom: 70, islandOdds: 0.7, island: 0.42, odds: 0.6, clear: 260 }),
    bars: Object.freeze({ reach: 70, from: 0.07, span: 0.3, out: Object.freeze([0.3, 1.05]), cell: 40 })
});

/** The water forms a biome may name (the concept doc's "Water is"). */
export const WATER_FORM = Object.freeze({
    RIVER_LAKE: 'river_lake', PONDS: 'ponds', RIVER_TARN: 'river_tarn', MERE: 'mere', SEA: 'sea', STREAMS: 'streams',
    SPRING: 'spring', SPRINGS: 'springs', CRATER: 'crater', POOLS: 'pools', BIG_LAKES: 'big_lakes',
    LONG_LAKES: 'long_lakes', OASIS: 'oasis'
});

/** The one feature a mat may add to coming in from the edges. */
export const FEATURE = Object.freeze({
    NONE: 'none', STONE_HEART: 'stone_heart', GRASS_HEART: 'grass_heart', RIDGE: 'ridge', FREE_LAKE: 'free_lake', RIVER: 'river'
});

const shares = (grass, stone, water) => Object.freeze({
    grass: Object.freeze(grass.map(v => v / 100)), stone: Object.freeze(stone.map(v => v / 100)), water: Object.freeze(water.map(v => v / 100))
});
const biome = (row) => Object.freeze({ ...row, order: Object.freeze(row.order), features: Object.freeze(row.features) });

/**
 * Each biome's recipe. The game's nine biomes, and six the biome waves will add (`lavender`, `geyser`, `ash`,
 * `lake_country`, `snowfield`, `desert`), whose rows wait here so a wave only names the biome.
 */
export const BIOME_RECIPES = Object.freeze({
    meadow: biome({
        shares: shares([60, 75], [10, 15], [12, 25]), order: ['grass', 'water', 'stone'], ground: 'grass',
        form: WATER_FORM.RIVER_LAKE, river: Object.freeze({ kinds: Object.freeze(['river', 'river', 'split']), widen: 1.2 }),
        features: { none: 3, stone_heart: 3, ridge: 1, free_lake: 2 }
    }),
    forest: biome({
        shares: shares([65, 80], [10, 18], [10, 15]), order: ['grass', 'stone', 'water'], ground: 'grass',
        form: WATER_FORM.PONDS, ponds: Object.freeze({ bigShare: Object.freeze([0.62, 0.75]), small: Object.freeze([2, 3]) }),
        river: Object.freeze({ kind: 'river', widen: 0.85 }),
        features: { none: 3, ridge: 3, stone_heart: 3, river: 1 }
    }),
    mountain: biome({
        shares: shares([12, 20], [55, 70], [12, 20]), order: ['stone', 'water', 'grass'], ground: 'stone',
        form: WATER_FORM.RIVER_TARN, river: Object.freeze({ kind: 'mountain_river', widen: 1.3 }),
        features: { none: 2, free_lake: 3, grass_heart: 3 }
    }),
    bog: biome({
        shares: shares([40, 50], [10, 12], [40, 50]), order: ['water', 'grass', 'stone'], ground: 'grass',
        form: WATER_FORM.MERE, river: Object.freeze({ kind: 'river', widen: 1.0 }),
        features: { none: 3, stone_heart: 3, free_lake: 3, river: 2 }
    }),
    coast: biome({
        shares: shares([20, 30], [25, 40], [35, 45]), order: ['water', 'stone', 'grass'], ground: 'stone',
        form: WATER_FORM.SEA, river: Object.freeze({ kind: 'river', widen: 1.0 }),
        features: { none: 3, grass_heart: 3, free_lake: 3, river: 3 }
    }),
    flower_meadow: biome({
        shares: shares([55, 70], [10, 12], [20, 30]), order: ['grass', 'water', 'stone'], ground: 'grass',
        form: WATER_FORM.STREAMS, river: Object.freeze({ kind: 'river', widen: 1.15 }), streams: Object.freeze({ tributary: 0.7, most: 3 }),
        features: { none: 3, stone_heart: 3, free_lake: 2 }
    }),
    cherry_grove: biome({
        shares: shares([55, 70], [10, 15], [18, 28]), order: ['grass', 'water', 'stone'], ground: 'grass',
        form: WATER_FORM.PONDS, ponds: Object.freeze({ bigShare: Object.freeze([0.42, 0.55]), small: Object.freeze([3, 5]) }),
        river: Object.freeze({ kind: 'river', widen: 0.9 }),
        features: { none: 3, stone_heart: 3, ridge: 2, river: 1 }
    }),
    lavender: biome({
        shares: shares([50, 65], [25, 35], [10, 12]), order: ['grass', 'stone', 'water'], ground: 'grass',
        form: WATER_FORM.SPRING, river: Object.freeze({ kind: 'spring', widen: 1.0 }),
        features: { none: 3, ridge: 3, stone_heart: 3 }
    }),
    yellowstone: biome({
        shares: shares([30, 45], [25, 35], [25, 35]), order: ['stone', 'water', 'grass'], ground: 'grass',
        form: WATER_FORM.SPRINGS,
        springs: Object.freeze({ bigShare: Object.freeze([0.15, 0.25]), count: Object.freeze([8, 14]), clusters: Object.freeze([2, 3]), reach: 560, gap: 110 }),
        features: { none: 3, stone_heart: 3, ridge: 2 }
    }),
    geyser: biome({
        shares: shares([10, 15], [55, 70], [18, 28]), order: ['stone', 'water', 'grass'], ground: 'stone',
        form: WATER_FORM.SPRINGS,
        springs: Object.freeze({ bigShare: Object.freeze([0.2, 0.3]), count: Object.freeze([10, 16]), clusters: Object.freeze([2, 3]), reach: 440, gap: 100 }),
        features: { none: 3, grass_heart: 3 }
    }),
    volcano: biome({
        shares: shares([10, 15], [65, 78], [10, 15]), order: ['stone', 'water', 'grass'], ground: 'stone',
        form: WATER_FORM.CRATER, crater: Object.freeze({ share: Object.freeze([0.85, 1]), near: 0.3 }),
        features: { none: 3, grass_heart: 3 }
    }),
    ash: biome({
        shares: shares([15, 25], [60, 72], [10, 12]), order: ['stone', 'grass', 'water'], ground: 'stone',
        form: WATER_FORM.POOLS, pools: Object.freeze({ count: Object.freeze([3, 6]) }),
        features: { none: 3, grass_heart: 3 }
    }),
    lake_country: biome({
        shares: shares([35, 45], [10, 15], [42, 50]), order: ['water', 'grass', 'stone'], ground: 'grass',
        form: WATER_FORM.BIG_LAKES, lakes: Object.freeze({ count: Object.freeze([2, 3]), free: 0.5 }), river: Object.freeze({ kind: 'river', widen: 1.0 }),
        features: { none: 3, stone_heart: 3, river: 3 }
    }),
    snowfield: biome({
        shares: shares([15, 25], [45, 60], [20, 30]), order: ['stone', 'water', 'grass'], ground: 'stone',
        form: WATER_FORM.LONG_LAKES, lakes: Object.freeze({ count: Object.freeze([2, 3]), links: Object.freeze([4, 6]) }),
        features: { none: 3, grass_heart: 3, free_lake: 2 }
    }),
    desert: biome({
        shares: shares([10, 15], [72, 80], [10, 12]), order: ['stone', 'grass', 'water'], ground: 'stone',
        form: WATER_FORM.OASIS, oasis: Object.freeze({ share: Object.freeze([0.85, 1]), near: 0.4 }),
        features: { none: 3, grass_heart: 3 }
    })
});

/**
 * The recipe of a biome with no row here (a biome only the world tables name): the meadow's water and features,
 * with the middle ground and roll order its shares give (the larger dry range fills the middle, the larger ranges
 * roll first).
 */
export function recipeOfBiome(id, ranges = null) {
    if (Object.prototype.hasOwnProperty.call(BIOME_RECIPES, id)) return BIOME_RECIPES[id];
    const base = BIOME_RECIPES.meadow;
    const r = ranges || base.shares;
    const mid = (t) => (r[t][0] + r[t][1]) / 2;
    const order = ['grass', 'stone', 'water'].sort((a, b) => mid(b) - mid(a) || (a < b ? -1 : 1));
    const ground = mid('stone') > mid('grass') ? 'stone' : 'grass';
    const features = ground === 'stone' ? { none: 3, grass_heart: 3 } : { none: 3, stone_heart: 3 };
    return biome({ ...base, shares: r, order, ground, features });
}
