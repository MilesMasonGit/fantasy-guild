// Ground round 1 (brief 980 G1): every number the prototype reads, in one place. Mat units throughout.

/** The mat as the game ships it, and its terrain cells (TerrainMap.js): 60 x 33 cells, the last row half on the mat. */
export const MAT = Object.freeze({ w: 1920, h: 1040 });
export const CELL = 32;
/** Field samples per cell side, as the game samples its water (WaterShapes.SAMPLES): a sample every 8 units. */
export const SAMPLES = 4;

/** The six seeds every biome and every edge style is drawn with (and the "today" row). */
export const SEEDS = Object.freeze([101, 102, 103, 104, 105, 106]);

/** Rulings 2 and 6. */
export const FLOOR = 0.10;
export const WATER_CAP = 0.50;
/** One region per terrain big enough for about six Tokens: six 128 x 128 squares = 98,304 units = 96 cells. */
export const TOKEN_GAP = 128;
export const REGION_TOKENS = 6;
export const REGION_CELLS = Math.round(REGION_TOKENS * TOKEN_GAP * TOKEN_GAP / (CELL * CELL));

/**
 * The five biomes of round 1: the concept doc's section 4 ranges (percent of the mat), the order the shares are
 * rolled in (the standing-out terrains first, the last takes what is left), the dry terrain that fills the middle
 * (`ground`, what is left once the others are laid), its water's named forms, and the one-feature menu with weights.
 */
export const BIOMES = Object.freeze({
    mountain: {
        label: 'Mountain (Highland)', grass: [12, 20], stone: [55, 70], water: [12, 20],
        order: ['stone', 'water', 'grass'], ground: 'stone',
        water_form: 'river_tarn', river: { kind: 'mountain_river', widen: 1.3 },
        features: { none: 2, free_lake: 3 }
    },
    bog: {
        label: 'Bog (Wetland)', grass: [40, 50], stone: [10, 12], water: [40, 50],
        order: ['water', 'grass', 'stone'], ground: 'grass',
        water_form: 'mere', river: { kind: 'river', widen: 1.0 },
        features: { none: 3, stone_heart: 3, free_lake: 3, river: 2 }
    },
    coast: {
        label: 'Coast (Riverside)', grass: [20, 30], stone: [25, 40], water: [35, 45],
        order: ['water', 'stone', 'grass'], ground: 'stone',
        water_form: 'sea', river: { kind: 'river', widen: 1.0 },
        features: { none: 3, free_lake: 3, river: 3 }
    },
    meadow: {
        label: 'Meadow (Plains)', grass: [60, 75], stone: [10, 15], water: [12, 25],
        order: ['grass', 'water', 'stone'], ground: 'grass',
        water_form: 'river_lake', river: { kinds: ['river', 'river', 'split'], widen: 1.2 },
        features: { none: 3, stone_heart: 3, ridge: 1, free_lake: 2 }
    },
    forest: {
        label: 'Forest (Woodland)', grass: [65, 80], stone: [10, 18], water: [10, 15],
        order: ['grass', 'stone', 'water'], ground: 'grass',
        water_form: 'ponds', river: { kind: 'river', widen: 0.85 },
        features: { none: 3, ridge: 3, stone_heart: 3, river: 1 }
    }
});

/** A ridge band needs this much Stone (share of the mat): a band across the mat 100 units wide is about 9 % alone. */
export const RIDGE_MIN_SHARE = 0.14;

/**
 * The shared recipe's dials (one recipe for every biome, R9).
 * - `big`: of a dry terrain's share, the big regions in from the edges take the rest once patches (and a
 *   feature) have theirs; a second big region comes when the share is over `secondAbove`, or `secondOdds` of the
 *   time, the first of two taking `firstOfTwo` of them. The biggest region of the terrain is never planned under
 *   `least` six-Token regions (taken from its patches, its second region, its feature, in that order). A big region
 *   tries `tries` places for a dry way in from its side; it carries islands only from `holesFrom` six-Token regions.
 * - `patches`: share of a terrain kept for small outliers, how many, and the least patch (cells).
 * - `lobe`: an edge region's depth over its half-width, and how far its middle may sit outside the mat's side.
 * - `holes`: islands of the middle ground inside a big region (odds, how many, their radius).
 * - `heart`: the stone heart's share of the Stone, how near the middle it sits (share of the half mat).
 * - `ridge`: the ridge band's share of the Stone, its least half-width, how far off the middle, odds it runs the
 *   long way.
 * - `lake`: odds a lake or tarn sits on the river (else at an edge), odds a forest's big pond touches an edge.
 * - `mere`: the bog's pools (how many, their share of the water, how far from the mere's shore they may lie).
 * - `ponds`: the forest's big pond's share of the water, and how many small ones.
 * - `sea`: the coast's sea: a depth knot every `step` units, each off the mean by up to `wiggle`, odds of islands.
 * - `speck`: specks under this many cells (as field samples) take the ground round them.
 * - `hall`: the Hall leans to the middle, off it by up to `wander` of the half mat each way.
 * - `fixups`: refits of a mat whose cells missed a share; `retries`: new shapes (same shares) after that.
 */
export const RECIPE = Object.freeze({
    big: { secondAbove: 0.30, secondOdds: 0.45, firstOfTwo: [0.55, 0.7], least: 1.3, tries: 6, holesFrom: 2.2 },
    patches: { share: [0.08, 0.14], count: [2, 4], least: 6 },
    lobe: { aspect: [0.45, 1.0], out: [-0.1, 0.35] },
    holes: { odds: 0.55, count: [1, 2], r: [40, 90] },
    heart: { share: [0.4, 0.55], near: 0.3 },
    ridge: { share: [0.55, 0.75], hwLeast: 44, off: 0.22, longWay: 0.7 },
    lake: { onRiver: 0.55, atEdge: 0.5 },
    mere: { pools: [8, 13], poolShare: [0.16, 0.24], poolReach: 320 },
    ponds: { bigShare: [0.62, 0.75], small: [2, 3] },
    sea: { step: 440, wiggle: 0.45, islands: 0.5 },
    speck: 4,
    hall: { wander: 0.35 },
    fixups: 3,
    retries: 6
});

/**
 * The candidate edge styles (how an outline wanders). Each gives a set of noises for water's shores and one for the
 * edges of the dry terrains, in mat units, added to a region's field (positive inside, about the distance to its
 * outline). A region's noise is scaled to its size (k, its radius over `ref`): its strength by k (between `k`'s two
 * numbers), its cells by k up to `kCell`, so a pond gets bays in proportion to a pond, and a sea bays of a readable
 * size rather than one slow wobble:
 * - `warp`: the whole outline pushed about by a slow noise (cell, how far);
 * - `octaves`: noise added on top, each (cell, strength, scaled by k or not, kind): the unscaled ones are the fine
 *   crinkle. Kind 'plain' is value noise; 'ridge' and 'valley' are ridged noise, whose crest lines wander and branch,
 *   so the region reaches out along them in spurs or is cut back along them in gullies. A slow noise (`patchy`: its
 *   cell, and the share of the edge it leaves plain) keeps those to some stretches; small regions take k squared
 *   of them, so a patch does not turn into a star.
 */
const shore = (warp, octaves, patchy = null) => ({ warp, octaves, patchy });
export const STYLES = Object.freeze({
    A: {
        name: 'Soft bays', line: 'big rounded bays and headlands, smooth shores and edges', ref: 260, k: [0.45, 1.8], kCell: 1.15,
        water: shore([300, 210], [[200, 120, true], [100, 64, true]]),
        land: shore([300, 210], [[200, 120, true], [100, 64, true]])
    },
    B: {
        name: 'Ragged coves', line: 'many small coves, points and islets; broken, crinkled edges', ref: 260, k: [0.45, 1.8], kCell: 1.15,
        water: shore([280, 170], [[200, 100, true], [100, 72, true], [50, 54, false], [25, 28, false], [12, 12, false]]),
        land: shore([280, 170], [[200, 100, true], [100, 72, true], [50, 54, false], [25, 28, false], [12, 12, false]])
    },
    C: {
        name: 'Spurs and gullies', line: 'Stone and grass edges: spurs reaching out, gullies cutting in; water: bays and headlands',
        ref: 260, k: [0.45, 1.8], kCell: 1.15,
        water: shore([300, 200], [[200, 110, true], [100, 54, true], [40, 18, false]]),
        land: shore([300, 150], [[200, 60, true], [230, 260, true, 'ridge'], [150, 170, true, 'valley'], [40, 14, false]], [320, 0.25])
    }
});
