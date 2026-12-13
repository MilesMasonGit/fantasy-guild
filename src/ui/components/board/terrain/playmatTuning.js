// the numbers that decide how the playmat's ground and its ambient life look

/**
 * Appearance only, and not in the save: nothing reads these to decide what a Token does or where it
 * may stand. Each is read by name where it is used: `tuning('rimWidth')`.
 *
 * ⚠️ Tests draw with other numbers through {@link setTuning}, so a number is read where it is used,
 * never captured into a module constant. The game never sets one.
 */

/**
 * Each generated look's Clean colours (`docs/active/research/ground_gen/style2.py`, its table `P`):
 * `[strength, hue, brightness]`, colour strength as PIL's `Color` enhance, the hue nudge as a share
 * of the wheel, brightness as its `Brightness` enhance. The waters and the lawn strip were drawn
 * inside a biome's picture there: the sea takes the coast's, the sulphur springs Yellowstone's and
 * the lawn the meadow's; a lake, found in five biomes, their mean, and no water takes a hue nudge.
 */
export const CLEAN_LOOKS = Object.freeze({
    meadow: Object.freeze([0.72, -0.022, 1.04]),
    flower_meadow: Object.freeze([0.70, -0.010, 1.06]),
    forest: Object.freeze([0.80, 0.030, 1.00]),
    cherry_grove: Object.freeze([0.78, 0, 1.04]),
    yellowstone: Object.freeze([0.80, 0.020, 1.00]),
    mountain: Object.freeze([0.75, 0.010, 1.04]),
    coast: Object.freeze([0.85, 0, 1.03]),
    volcano: Object.freeze([0.85, 0, 1.00]),
    bog: Object.freeze([0.80, 0.020, 1.00]),
    sea: Object.freeze([0.85, 0, 1.03]),
    lake: Object.freeze([0.75, 0, 1.04]),
    sulphur: Object.freeze([0.80, 0, 1.00]),
    stone: Object.freeze([0.75, 0, 1.04]),
    lawn: Object.freeze([0.72, -0.022, 1.04]),
    // The transition grounds take the look they are made from.
    mud: Object.freeze([0.80, 0.020, 1.00]),
    scree: Object.freeze([0.75, 0.010, 1.04])
});

/** A look's Clean keys: its colour strength (0 grey), hue nudge and brightness. */
export const cleanKeys = (lookId) => ({
    strength: `cleanStrength_${lookId}`,
    hue: `cleanHue_${lookId}`,
    bright: `cleanBright_${lookId}`
});

/**
 * Every number as it ships. Widths and sizes are in mat units (a Token is 128); a switch is 1 on,
 * 0 off.
 */
const SHIPPED = Object.freeze({
    // The ground as a whole.
    groundPixel: 2,         // Token pixels across one ground pixel; the ground draws its details for the size
    cleanOn: 1,             // each generated look in its Clean colours; off, as its rules make them
    decorQuiet: 0.5,        // how far loud little things (flowers, blade tips, pebbles, props) are pulled toward the ground round them; water left alone
    decorContrast: 90,      // only a decoration this far from the ground round it is quietened: red, green and blue differences summed
    rimOn: 1,               // the mat's own ground two hard steps darker in a ragged band round its edge; off, the soft inset shadow
    rimWidth: 22,           // how far in the rim reaches; its darker outer step a little over a third of it
    rimDark: 0.38,          // how much darker the outer step is; the inner about half as dark
    // The old straight edge strips (TerrainLattice's edgeProfile), as a share of a cell.
    edgeSwing: 0.3125,
    edgeRoughness: 0.070,
    // Biome borders: where two biomes' ground meet.
    blendOn: 1,
    blendWidth: 44,         // the band across a border; islands and fingers reach half as far again
    blendStyle: 0,          // 0 each Region picks by its seed; 1 mixed band, 2 islands, 3 fingers, 4 a lawn between, 5 fade
    // Shorelines.
    beachWidth: 12,         // the sand inland wherever water meets land
    shallowsWidth: 16,      // the pale shallows out from the shore
    wetSandWidth: 8,        // the dark wet sand up the beach
    bandStrength: 1,        // how strongly the shallows and the wet sand are recoloured
    // The transition ground on a place made by the terrain shares: mud and reeds round fresh water,
    // scree at the foot of rock, a wider beach and shallows on the sea. Looks only.
    marginsOn: 1,
    marginWidth: 48,        // how far the mud, reeds and scree reach at most; they thin out toward it
    marginBeach: 24,
    marginShallows: 24,
    // The shade pattern: large areas of each ground a little lighter or darker, with hard edges.
    patternOn: 1,
    patternScale: 384,
    patternStrength: 0.08,  // 8 % each way; each generated look takes its own share of it
    // Wear on the sheet looks: gravel through rock, earth through grass.
    patchCoverage: 1,
    wearClump: 60,          // each worn patch's size: at the same coverage, bigger patches are fewer
    wearEdgeWidth: 2,       // the darker rim inside a worn patch and the lighter fringe round it
    wearRim: 0.3,
    wearFringe: 0.12,
    wearMiddle: 0,          // more wear toward the mat's middle and less at its edges, the total the same
    // The generated ground: clumps, mounds, blades, kinds of ground in zones, earth, the sea's foam and waves.
    grassOn: 1,             // off, the old sheets
    grassStrokes: 1,        // multiplies every kind's blade strokes
    grassPatch: 0.55,       // moves every kind's own patch cut by as much
    grassPatchFloor: 0.6,   // moves every kind's own share of strokes kept outside its patches by as much
    grassZoneScale: 1,      // multiplies how big the zones of each kind of grass are
    grassTall: 0.23,        // the meadow's tall grass, or the forest's ferns, as a share of the grass
    grassDry: 0.27,         // the meadow's dry grass, or the forest's leaf litter
    grassEarth: 1,          // multiplies each look's bare earth
    grassEncroach: 0.85,    // how far grass reaches into the earth from its edge; moves each look's own by as much
    grassBodySoft: 0.55,    // how close the darker clumps are to the lighter ones; moves each look's own by as much
    grassClump: 32,
    grassMounds: 1,         // how often a mound shows its lit top and shadowed bottom edge
    groundLakes: 1,         // multiplies Yellowstone's sulphur lakes
    groundStrength: 1,      // pulls every generated look's colours toward its middle tone
    // Scenery.
    propDensity: 1,         // multiplies every look's own scatter density
    propGroupSize: 6,       // the most props in one group, all of one kind; a group has half that to that many
    propGroupSpread: 16,    // how far apart the props of one group stand
    propScatter: 0.64,      // how far a group strays from the middle of its Token square
    // The sheets and their scatter, baked into their bytes (the generated ground is drawn as it is).
    muteBrightness: 0.85,
    muteSaturation: 0.7,
    // The ambient life (`AmbientLife.jsx`): a switch per effect and how much of each.
    ambientWater: 1,
    ambientSparkles: 40,    // sparkles at once on a mat all water; a pond gets its share
    ambientGust: 1,
    ambientGustGap: 45,     // about how many seconds between gusts
    ambientLava: 1,
    ambientParticles: 1,
    ambientParticleRate: 1,
    ambientBirds: 1,
    ambientBirdGap: 30,     // about how many seconds between birds
    ambientBirdPixel: 2,    // Token pixels across one pixel of a bird
    ambientClouds: 1,
    ambientCloudCount: 3,
    ambientCloudSize: 1,
    ambientCloudShade: 0.15, // what a cloud covers drawn 85 % as bright
    ...Object.fromEntries(Object.entries(CLEAN_LOOKS).flatMap(([id, [strength, hue, bright]]) => {
        const keys = cleanKeys(id);
        return [[keys.strength, strength], [keys.hue, hue], [keys.bright, bright]];
    }))
});

/** Whether a key is one of the ambient life's, which change no picture of the ground. */
export const isAmbientKey = (key) => typeof key === 'string' && key.startsWith('ambient');

let values = SHIPPED;
const listeners = new Set();

/** One of the look's numbers. */
export function tuning(key) {
    return values[key];
}

/**
 * **Test seam.** Draws with `key` at `value` until {@link resetTuning}; the game never calls it.
 * Refuses a key the table does not have, so a test cannot set a number nothing reads.
 */
export function setTuning(key, value) {
    if (!Object.prototype.hasOwnProperty.call(SHIPPED, key)) throw new RangeError(`no look number ${key}`);
    if (values[key] === value) return;
    values = { ...values, [key]: value };
    for (const fn of [...listeners]) fn(key);
}

/** **Test seam.** Every number back to how it ships. */
export function resetTuning() {
    values = SHIPPED;
    for (const fn of [...listeners]) fn(null);
}

/** Called after a test sets a number, so a mounted ground redraws for it. Returns an unsubscribe. */
export function onTuningChanged(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}
