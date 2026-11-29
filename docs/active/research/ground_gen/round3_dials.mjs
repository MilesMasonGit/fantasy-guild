// Ground round 3 (brief 980 G3): how the settled maps are handed to the game's own ground painters. The recipe is
// round 2's as it runs (owner, 2026-11-29: every round 2 question answered as recommended).

/**
 * Each biome's look for each terrain: a look the game has (`terrainRegistry.js` LOOKS) where one exists, else a
 * stand-in, an existing look recoloured in the harness (`tint`: the colour, and how much of it). `water` is the
 * look of its water; the Coast's sea is `sea`, its other water `lake`.
 */
const as = (look, tint = null, name = null) => ({ look, tint, name });
export const DRAW = Object.freeze({
    meadow: { grass: as('meadow'), stone: as('stone'), water: as('lake') },
    forest: { grass: as('forest'), stone: as('stone'), water: as('lake') },
    mountain: { grass: as('meadow', [112, 150, 104, 0.35], 'alpine turf'), stone: as('mountain'), water: as('lake') },
    bog: { grass: as('bog'), stone: as('stone'), water: as('lake') },
    coast: { grass: as('meadow', [158, 164, 92, 0.4], 'dune grass'), stone: as('coast'), water: as('sea') },
    flower_meadow: { grass: as('flower_meadow'), stone: as('stone'), water: as('lake') },
    cherry_grove: { grass: as('cherry_grove'), stone: as('stone'), water: as('lake') },
    lavender: { grass: as('flower_meadow', [150, 118, 196, 0.45], 'lavender rows'), stone: as('stone', [206, 178, 140, 0.35], 'dry rock'), water: as('lake') },
    yellowstone: { grass: as('yellowstone'), stone: as('stone', [204, 150, 72, 0.55], 'ochre crust'), water: as('sulphur') },
    geyser: { grass: as('meadow', [146, 144, 92, 0.3], 'basin grass'), stone: as('stone', [228, 216, 188, 0.5], 'pale crust'), water: as('sulphur') },
    volcano: { grass: as('meadow', [92, 112, 72, 0.3], 'scorched grass'), stone: as('volcano'), water: as('lake') },
    ash: { grass: as('meadow', [122, 126, 96, 0.4], 'grey-olive grass'), stone: as('stone', [104, 104, 110, 0.6], 'ash'), water: as('lake', [118, 128, 138, 0.5], 'grey pools') },
    lake_country: { grass: as('meadow'), stone: as('stone'), water: as('lake') },
    snowfield: { grass: as('meadow', [172, 182, 160, 0.4], 'tundra'), stone: as('stone', [236, 241, 250, 0.7], 'snow and ice'), water: as('lake', [40, 60, 92, 0.5], 'dark lakes') },
    desert: { grass: as('meadow'), stone: as('coast'), water: as('lake') }
});

/**
 * The transition ground's candidates, each on the same mats. The painters already draw some edges themselves:
 * the sea cuts a beach into the land beside it (Beach width), pale shallows off every shore, wet sand where sand
 * meets water, and where two land looks meet a blend in one of five styles (Blend). A treatment sets those, and
 * may lay transition ground of its own along the edges between terrains, as cells of a look the game has:
 * - `mud`: mud and reeds (the Bog's look) on the grass beside a lake, pond, river or pool;
 * - `scree`: scree (the Mountain's look) on the grass beside rock (not beside sand, snow, crust, ash or basalt,
 *   whose scree would need a look of their own).
 * `reach` how far (mat units) the ground runs from the edge; `broken` 0 for an even rim, else how much of it a
 * noise of `cell` units breaks into patches, thinning out away from the edge.
 */
export const TREATMENTS = Object.freeze({
    A: {
        name: 'The painters\' own', line: 'no new ground: the sea\'s beach, the shallows, wet sand, and the blend where two land looks meet',
        tuning: {}, mud: null, scree: null
    },
    B: {
        name: 'Even rims', line: 'a narrow even rim of mud and reeds round fresh water and of scree at the foot of rock; plain borders between land looks',
        tuning: { blendOn: 0, beachWidth: 16 }, mud: { reach: 16, broken: 0 }, scree: { reach: 16, broken: 0 }
    },
    C: {
        name: 'Broken margins', line: 'wider margins of mud and reeds and of scree, broken into patches that thin out from the edge; wider beach and shallows',
        tuning: { beachWidth: 24, shallowsWidth: 24 }, mud: { reach: 48, broken: 1, cell: 24 }, scree: { reach: 48, broken: 1, cell: 24 }
    }
});

/** The terrain ids the harness hands the painters, and the look each draws in (beyond the biome's own three). */
export const LEGEND = Object.freeze(['grass', 'stone', 'water', 'water:lake', 'water:sulphur', 'shore_mud', 'scree']);
export const FIXED_LOOKS = Object.freeze({ sand: 'coast', rock: 'mountain', 'grass:lawn': 'lawn', shore_mud: 'bog', scree: 'mountain' });

/** The transition grounds' stand-ins: mud and reeds the Bog's look turned to mud, scree the Mountain's turned pale. */
export const TRANSITION_TINTS = Object.freeze({ shore_mud: [112, 92, 60, 0.5], scree: [176, 170, 154, 0.45] });

/** Which biomes' Stone is rock (scree may lie at its foot). */
export const ROCK_STONE = Object.freeze(['meadow', 'forest', 'mountain', 'bog', 'flower_meadow', 'cherry_grove', 'lavender', 'lake_country']);

/** The mats: round 2's first two seeds for each biome; the treatments compare on the first; the page of cells on three. */
export const SHOWN = 2;
export const COMPARE = Object.freeze(['coast', 'bog', 'mountain', 'meadow', 'lavender', 'desert']);
export const CELLS_PAGE = Object.freeze(['coast', 'meadow', 'mountain']);
