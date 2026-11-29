// Ground round 2 (brief 980 G2): every number the prototype reads, in one place. Mat units throughout.
// Round 1's picks (owner, 2026-11-29): edge style B everywhere; a grass heart where Stone fills the middle; the
// Hall roams up to about 60 % of the half mat from the middle.

/** The mat as the game ships it, and its terrain cells (TerrainMap.js): 60 x 33 cells, the last row half on the mat. */
export const MAT = Object.freeze({ w: 1920, h: 1040 });
export const CELL = 32;
/** Field samples per cell side, as the game samples its water (WaterShapes.SAMPLES): a sample every 8 units. */
export const SAMPLES = 4;

/** Rulings 2 and 6. */
export const FLOOR = 0.10;
export const WATER_CAP = 0.50;
/** One region per terrain big enough for about six Tokens: six 128 x 128 squares = 98,304 units = 96 cells. */
export const TOKEN_GAP = 128;
export const REGION_TOKENS = 6;
export const REGION_CELLS = Math.round(REGION_TOKENS * TOKEN_GAP * TOKEN_GAP / (CELL * CELL));

/**
 * The fifteen biomes of the concept doc's section 4: the ranges (percent of the mat), the order the shares are
 * rolled in (the standing-out terrains first, the last takes what is left), the dry terrain that fills the middle
 * (`ground`, the larger dry range), the water's named form (the table's "Water is") with its dials, the one-feature
 * menu with weights, and what each terrain stands for (the table's "Stone looks like"; `look` says whether the
 * biome has a ground look in the game yet). `group` is the page it is drawn on.
 */
const biome = (row) => Object.freeze(row);
export const BIOMES = Object.freeze({
    meadow: biome({
        label: 'Meadow', kind: 'Plains', group: 'live', grass: [60, 75], stone: [10, 15], water: [12, 25],
        order: ['grass', 'water', 'stone'], ground: 'grass', look: true,
        stands: { grass: 'meadow grass', stone: 'rock', water: 'a lake and a river' },
        water_form: 'river_lake', river: { kinds: ['river', 'river', 'split'], widen: 1.2 },
        features: { none: 3, stone_heart: 3, ridge: 1, free_lake: 2 }
    }),
    forest: biome({
        label: 'Forest', kind: 'Woodland', group: 'live', grass: [65, 80], stone: [10, 18], water: [10, 15],
        order: ['grass', 'stone', 'water'], ground: 'grass', look: true,
        stands: { grass: 'forest grass', stone: 'rock', water: 'ponds' },
        water_form: 'ponds', ponds: { bigShare: [0.62, 0.75], small: [2, 3] }, river: { kind: 'river', widen: 0.85 },
        features: { none: 3, ridge: 3, stone_heart: 3, river: 1 }
    }),
    mountain: biome({
        label: 'Mountain', kind: 'Highland', group: 'live', grass: [12, 20], stone: [55, 70], water: [12, 20],
        order: ['stone', 'water', 'grass'], ground: 'stone', look: true,
        stands: { grass: 'alpine turf', stone: 'rock and scree', water: 'a river and a tarn' },
        water_form: 'river_tarn', river: { kind: 'mountain_river', widen: 1.3 },
        features: { none: 2, free_lake: 3, grass_heart: 3 }
    }),
    bog: biome({
        label: 'Bog', kind: 'Wetland', group: 'live', grass: [40, 50], stone: [10, 12], water: [40, 50],
        order: ['water', 'grass', 'stone'], ground: 'grass', look: true,
        stands: { grass: 'reeds and moss', stone: 'rock', water: 'a mere and pools' },
        water_form: 'mere', river: { kind: 'river', widen: 1.0 },
        features: { none: 3, stone_heart: 3, free_lake: 3, river: 2 }
    }),
    coast: biome({
        label: 'Coast', kind: 'Riverside', group: 'live', grass: [20, 30], stone: [25, 40], water: [35, 45],
        order: ['water', 'stone', 'grass'], ground: 'stone', look: true,
        stands: { grass: 'dune grass', stone: 'sand', water: 'the sea' },
        water_form: 'sea', river: { kind: 'river', widen: 1.0 },
        features: { none: 3, grass_heart: 3, free_lake: 3, river: 3 }
    }),
    flower_meadow: biome({
        label: 'Flower meadow', kind: 'Plains', group: 'wave1', grass: [55, 70], stone: [10, 12], water: [20, 30],
        order: ['grass', 'water', 'stone'], ground: 'grass', look: true,
        stands: { grass: 'flower meadow', stone: 'rock', water: 'streams' },
        water_form: 'streams', river: { kind: 'river', widen: 1.15 }, streams: { tributary: 0.7, most: 3 },
        features: { none: 3, stone_heart: 3, free_lake: 2 }
    }),
    cherry_grove: biome({
        label: 'Cherry grove', kind: 'Woodland', group: 'wave1', grass: [55, 70], stone: [10, 15], water: [18, 28],
        order: ['grass', 'water', 'stone'], ground: 'grass', look: true,
        stands: { grass: 'blossom-pink ground', stone: 'rock', water: 'ponds' },
        water_form: 'ponds', ponds: { bigShare: [0.42, 0.55], small: [3, 5] }, river: { kind: 'river', widen: 0.9 },
        features: { none: 3, stone_heart: 3, ridge: 2, river: 1 }
    }),
    lavender: biome({
        label: 'Lavender fields', kind: 'Plains', group: 'wave1', grass: [50, 65], stone: [25, 35], water: [10, 12],
        order: ['grass', 'stone', 'water'], ground: 'grass', look: false,
        stands: { grass: 'lavender rows', stone: 'dry rock', water: 'a spring' },
        water_form: 'spring', river: { kind: 'spring', widen: 1.0 },
        features: { none: 3, ridge: 3, stone_heart: 3 }
    }),
    yellowstone: biome({
        label: 'Yellowstone', kind: 'Wetland', group: 'wave1', grass: [30, 45], stone: [25, 35], water: [25, 35],
        order: ['stone', 'water', 'grass'], ground: 'grass', look: true,
        stands: { grass: 'rusty grass', stone: 'ochre crust', water: 'hot springs' },
        water_form: 'springs', springs: { bigShare: [0.15, 0.25], count: [8, 14], clusters: [2, 3], reach: 560, gap: 110 },
        features: { none: 3, stone_heart: 3, ridge: 2 }
    }),
    geyser: biome({
        label: 'Geyser basin', kind: 'Highland', group: 'wave1', grass: [10, 15], stone: [55, 70], water: [18, 28],
        order: ['stone', 'water', 'grass'], ground: 'stone', look: false,
        stands: { grass: 'its grass', stone: 'pale crust', water: 'geyser pools' },
        water_form: 'springs', springs: { bigShare: [0.2, 0.3], count: [10, 16], clusters: [2, 3], reach: 440, gap: 100 },
        features: { none: 3, grass_heart: 3 }
    }),
    volcano: biome({
        label: 'Volcano', kind: 'Highland', group: 'wave1', grass: [10, 15], stone: [65, 78], water: [10, 15],
        order: ['stone', 'water', 'grass'], ground: 'stone', look: true,
        stands: { grass: 'its grass', stone: 'basalt and lava', water: 'a crater lake' },
        water_form: 'crater', crater: { share: [0.85, 1], near: 0.3 },
        features: { none: 3, grass_heart: 3 }
    }),
    ash: biome({
        label: 'Ash waste', kind: 'Highland', group: 'wave1', grass: [15, 25], stone: [60, 72], water: [10, 12],
        order: ['stone', 'grass', 'water'], ground: 'stone', look: false,
        stands: { grass: 'its grass', stone: 'ash', water: 'grey pools' },
        water_form: 'pools', pools: { count: [3, 6] },
        features: { none: 3, grass_heart: 3 }
    }),
    lake_country: biome({
        label: 'Lake country', kind: 'Riverside', group: 'wave2', grass: [35, 45], stone: [10, 15], water: [42, 50],
        order: ['water', 'grass', 'stone'], ground: 'grass', look: false,
        stands: { grass: 'its grass', stone: 'rock', water: 'big lakes' },
        water_form: 'big_lakes', lakes: { count: [2, 3], free: 0.5 }, river: { kind: 'river', widen: 1.0 },
        features: { none: 3, stone_heart: 3, river: 3 }
    }),
    snowfield: biome({
        label: 'Snowfield', kind: 'Highland', group: 'wave2', grass: [15, 25], stone: [45, 60], water: [20, 30],
        order: ['stone', 'water', 'grass'], ground: 'stone', look: false,
        stands: { grass: 'its grass', stone: 'snow and ice', water: 'dark lakes' },
        water_form: 'long_lakes', lakes: { count: [2, 3], links: [4, 6] },
        features: { none: 3, grass_heart: 3, free_lake: 2 }
    }),
    desert: biome({
        label: 'Desert', kind: 'Highland', group: 'wave2', grass: [10, 15], stone: [72, 80], water: [10, 12],
        order: ['stone', 'grass', 'water'], ground: 'stone', look: false,
        stands: { grass: 'its grass', stone: 'sand', water: 'an oasis' },
        water_form: 'oasis', oasis: { share: [0.85, 1], near: 0.4 },
        features: { none: 3, grass_heart: 3 }
    })
});

/** The pages, and the biomes on each. */
export const GROUPS = Object.freeze({
    live: 'Today\'s five kinds of place',
    wave1: 'Biomes, wave 1',
    wave2: 'Biomes, wave 2 (no art yet)'
});

/** A ridge band needs this much Stone (share of the mat): a band across the mat 100 units wide is about 9 % alone. */
export const RIDGE_MIN_SHARE = 0.14;

/** How many seeds a biome's page shows, and how far the page looks for a seed of each feature on the menu. */
export const SHOWN = 4;
export const SEED_SEARCH = 400;

/**
 * The shared recipe's dials (one recipe for every biome, R9).
 * - `big`: of a dry terrain's share, the big regions in from the edges take the rest once patches (and a
 *   feature) have theirs; a second big region comes when the share is over `secondAbove`, or `secondOdds` of the
 *   time, the first of two taking `firstOfTwo` of them. The biggest region of a terrain (dry or water) is never
 *   planned under `least` six-Token regions. A big region tries `tries` places for a dry way in from its side; it
 *   carries islands only from `holesFrom` six-Token regions.
 * - `patches`: share of a terrain kept for small outliers, how many, and the least patch (cells).
 * - `spread`: how uneven a set of pools or patches is: each one's size is a draw raised to this power (1 even,
 *   higher a few big and many small), never under the least patch.
 * - `lobe`: an edge region's depth over its half-width, and how far its middle may sit outside the mat's side.
 * - `holes`: islands of the middle ground inside a big region (odds, how many, their radius).
 * - `heart`: a heart's part of its terrain, how near the middle it sits (share of the half mat). A stone heart
 *   where grass fills the middle, a grass heart where Stone does.
 * - `ridge`: the ridge band's share of the Stone, its least half-width, how far off the middle, odds it runs the
 *   long way, and how many lines it tries for the driest.
 * - `lake`: odds a lake or tarn sits on the river (else at an edge), odds a big pond touches an edge.
 * - `mere`: the bog's pools (how many, their share of the water, how far from the mere's shore they may lie).
 * - `sea`: the coast's sea: a depth knot every `step` units, each off the mean by up to `wiggle`, odds of islands.
 * - `thin`: no feature narrower than this many cells survives (outside the game's rivers): thinner ones take the
 *   ground beside them, so the cells hold every shape the drawing shows.
 * - `speck`: specks under this many cells take the ground round them.
 * - `hall`: the Hall leans to the middle, off it by up to `wander` of the half mat each way.
 * - `fixups`: refits of a mat whose cells missed a share; `retries`: new shapes (same shares) after that.
 */
export const RECIPE = Object.freeze({
    big: { secondAbove: 0.30, secondOdds: 0.45, firstOfTwo: [0.55, 0.7], least: 1.3, tries: 6, holesFrom: 2.2 },
    patches: { share: [0.08, 0.14], count: [2, 4], least: 6 },
    spread: 2.2,
    lobe: { aspect: [0.45, 1.0], out: [-0.1, 0.35] },
    holes: { odds: 0.55, count: [1, 2], r: [48, 96] },
    heart: { share: [0.4, 0.55], near: 0.3 },
    ridge: { share: [0.55, 0.75], hwLeast: 48, off: 0.3, longWay: 0.7, tries: 8 },
    lake: { onRiver: 0.55, atEdge: 0.5 },
    mere: { pools: [8, 13], poolShare: [0.16, 0.24], poolReach: 320 },
    sea: { step: 440, wiggle: 0.45, islands: 0.5 },
    thin: 2,
    speck: 4,
    hall: { wander: 0.6 },
    fixups: 3,
    retries: 6
});

/**
 * The edge style the owner picked: B, ragged coves (many small coves, points and islets; crinkled shores and broken
 * Stone edges), one set of noises for water and the dry edges alike, in mat units, added to a region's field
 * (positive inside, about the distance to its outline). A region's noise is scaled to its size (k, its radius over
 * `ref`): its strength by k (between `k`'s two numbers), its cells by k up to `kCell`:
 * - `warp`: the whole outline pushed about by a slow noise (cell, how far);
 * - `octaves`: value noise added on top, each (cell, strength, scaled by k or not).
 * Round 1's B had two finer octaves (25 and 12 units), under a cell; they are gone, and the finest is two cells
 * (64 units), so the crinkle is one the cells can hold (`round1_dials.mjs` keeps round 1's).
 */
const shore = (warp, octaves) => ({ warp, octaves });
export const STYLE = Object.freeze({
    name: 'B, ragged coves', ref: 260, k: [0.45, 1.8], kCell: 1.15,
    water: shore([280, 170], [[200, 100, true], [100, 76, true], [64, 64, false]]),
    land: shore([280, 170], [[200, 100, true], [100, 76, true], [64, 64, false]])
});

/** Round 1's B, for the page that shows what keeping to two cells did to it. */
export const ROUND1_B = Object.freeze({
    name: 'B as in round 1', ref: 260, k: [0.45, 1.8], kCell: 1.15,
    water: shore([280, 170], [[200, 100, true], [100, 72, true], [50, 54, false], [25, 28, false], [12, 12, false]]),
    land: shore([280, 170], [[200, 100, true], [100, 72, true], [50, 54, false], [25, 28, false], [12, 12, false]])
});
