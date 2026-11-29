import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { budget } from '../systems/atlas/Budget.js';
import { layout } from '../systems/atlas/Layout.js';
import { DEV_MAPS } from '../systems/atlas/devMaps.js';
import { regionGround } from '../systems/atlas/regionGround.js';
import { BIOME_TERRAIN_DEFAULTS, normaliseBiomeTable } from '../config/biomeTerrain.js';
import { LAYOUT_GROUND, WILD_LAYOUT } from '../systems/world/cellMat.js';
import { buildGroundPlan } from '../ui/components/board/terrain/TerrainSurface.js';

/**
 * ⭐ Three terrains, looks per biome: a cell is Grass, Stone or Water for every rule, the stored
 * rock and sand read as Stone, and each biome's row names the look of each terrain, seeded so the
 * five kinds of place today draw exactly as they did.
 */

const MAT = Object.freeze({ w: 1920, h: 1040 });
const OPTIONS = { mat: MAT, crowding: { hitboxPct: 80, overlapPct: 40 }, artRadius: () => 64 };

/** Any value, typed arrays by their bytes, objects by sorted keys. */
function feed(h, v) {
    if (v === null || v === undefined) { h.update('n'); return; }
    if (ArrayBuffer.isView(v)) { h.update(`t${v.constructor.name}${v.length}:`); h.update(Buffer.from(v.buffer, v.byteOffset, v.byteLength)); return; }
    if (Array.isArray(v)) { h.update('['); for (const x of v) feed(h, x); h.update(']'); return; }
    if (v instanceof Map) { h.update('M'); for (const [k, x] of v) { feed(h, k); feed(h, x); } return; }
    if (v instanceof Set) { h.update('S'); for (const x of v) feed(h, x); return; }
    if (typeof v === 'object') { h.update('{'); for (const k of Object.keys(v).sort()) { h.update(`${k}:`); feed(h, v[k]); } h.update('}'); return; }
    if (typeof v === 'function') { h.update('f'); return; }
    h.update(`${typeof v}${String(v)};`);
}
const hashOf = (v) => { const h = createHash('sha256'); feed(h, v); return h.digest('hex').slice(0, 16); };

/** A place of one biome as its kit writes it: the biome's built-in row, no nodes (one biome's cells never follow them). */
function placeOf(biome, seed, wild = null) {
    const row = BIOME_TERRAIN_DEFAULTS[biome];
    const extra = wild ? LAYOUT_GROUND[wild] : {};
    const outcrops = row.stone[0] + (extra.stone || 0);
    const recipe = {
        id: `t1_${biome}`, kind: 'base', biome, points: 0, nodes: [],
        water: Number.isFinite(extra.water) ? extra.water : row.sea[0],
        inland: extra.inland || [...row.water],
        ...(outcrops > 0 || extra.ridge ? { stone: { outcrops, ridge: !!extra.ridge } } : {})
    };
    const summary = budget([recipe], { cap: 128 });
    return { seed, ground: summary.ground, terrain: layout(summary, { ...OPTIONS, seed }).terrain };
}

/** A dev console hybrid, through the real budget and layout. */
function hybridOf(names, seed) {
    const summary = budget(names.map(n => DEV_MAPS[n]), { cap: 128 });
    return { seed, ground: summary.ground, terrain: layout(summary, { ...OPTIONS, seed }).terrain };
}

/** The places the drawing must keep: each of today's five biomes on two seeds, a wild layout on each, two hybrids. */
const PLACES = Object.freeze({
    meadow_a: () => placeOf('meadow', 101), meadow_b: () => placeOf('meadow', 202),
    forest_a: () => placeOf('forest', 303), forest_b: () => placeOf('forest', 404),
    mountain_a: () => placeOf('mountain', 505), mountain_b: () => placeOf('mountain', 606),
    bog_a: () => placeOf('bog', 707), bog_b: () => placeOf('bog', 808),
    coast_a: () => placeOf('coast', 909), coast_b: () => placeOf('coast', 1010),
    mountain_islands: () => placeOf('mountain', 1111, WILD_LAYOUT.ISLANDS),
    coast_chasm: () => placeOf('coast', 1212, WILD_LAYOUT.CHASM),
    meadow_mostly_water: () => placeOf('meadow', 1313, WILD_LAYOUT.MOSTLY_WATER),
    forest_cramped: () => placeOf('forest', 1414, WILD_LAYOUT.CRAMPED),
    bog_islands: () => placeOf('bog', 1515, WILD_LAYOUT.ISLANDS),
    hybrid_forest_mountain: () => hybridOf(['forest', 'mountain'], 1616),
    hybrid_mountain_coast: () => hybridOf(['mountain', 'coast'], 1717)
});

/** Each place's stored map and ground plan before the three terrains (taken from the code as it was). */
const BEFORE = Object.freeze({
    meadow_a: { terrain: '5a8c8d4f3250ed54', plan: '4c105ec30dfdbb2a' },
    meadow_b: { terrain: '4373b8f7315f3d2f', plan: '5659b17dfb5641a6' },
    forest_a: { terrain: '5e40eb518acc4b35', plan: 'c257f846952c7233' },
    forest_b: { terrain: '0fd895008c618009', plan: '4a73b1c454fa1143' },
    mountain_a: { terrain: '1038fc110cf978d3', plan: '05e86b6a7ec6de87' },
    mountain_b: { terrain: '816f1c55bd04807f', plan: 'c969637566fb032e' },
    bog_a: { terrain: '747fc6cca8ec5b61', plan: '62763b9ac047a5dc' },
    bog_b: { terrain: 'c00206c8b1662e4d', plan: '2bfaf7eb6aa5ee2d' },
    coast_a: { terrain: 'b80312954d53ba48', plan: '082e67f20342c7bb' },
    coast_b: { terrain: '02d2bbda46280d1f', plan: '105c94dbce2ea272' },
    mountain_islands: { terrain: '0f5a706314d53f9c', plan: '2a8893aeae51a220' },
    coast_chasm: { terrain: 'e90791ce09ee2221', plan: '5a9be51ca523978a' },
    meadow_mostly_water: { terrain: 'c529294cc55357a2', plan: '0457251e838fb34e' },
    forest_cramped: { terrain: '4036bbf44c3ac62d', plan: '0442eb7f14690424' },
    bog_islands: { terrain: '9a5705d65819ff3c', plan: '2055db3f39d9b886' },
    hybrid_forest_mountain: { terrain: '7d47d77170c47860', plan: 'f3b80639a8dd45bf' },
    hybrid_mountain_coast: { terrain: '833055be9bc1449f', plan: '6ca8bf123171724d' }
});

const builtIn = normaliseBiomeTable(undefined).biomes;

describe('⭐ today\'s places draw exactly as before', () => {
    it('each place stores the same map and builds the same ground plan', () => {
        const got = {};
        for (const [key, make] of Object.entries(PLACES)) {
            const region = make();
            got[key] = { terrain: hashOf(region.terrain), plan: hashOf(buildGroundPlan(regionGround(region, MAT, { biomes: builtIn }))) };
        }
        if (process.env.T1_CAPTURE) fs.writeFileSync(process.env.T1_CAPTURE, JSON.stringify(got, null, 4));
        expect(got).toEqual(BEFORE);
    }, 60000);
});
