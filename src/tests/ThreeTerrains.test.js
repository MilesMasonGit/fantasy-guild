import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { budget, BIOME_GROUND } from '../systems/atlas/Budget.js';
import { layout } from '../systems/atlas/Layout.js';
import { DEV_MAPS } from '../systems/atlas/devMaps.js';
import { regionGround, looksForGround } from '../systems/atlas/regionGround.js';
import {
    TERRAIN, OLD_GROUND, OLD_STANDS_ON, STANDS_ON_CHOICES, terrainOfGround, encodeTerrain, decodeTerrain, terrainAt,
    allowsTerrain, groundsMeet, needsText, isStandsOnWord, standsOnWord, standsOnWords
} from '../systems/atlas/TerrainMap.js';
import { STYLE_TERRAIN } from '../systems/atlas/WaterShapes.js';
import * as GroundRules from '../systems/board/GroundRules.js';
import { GameState } from '../state/GameState.js';
import { createRegionRecord } from '../state/StateSchema.js';
import { registerTokenTypes, standsOnOf } from '../config/registries/tokenRegistry.js';
import { LOOKS } from '../config/registries/terrainRegistry.js';
import { eventProblems } from '../config/eventTable.js';
import {
    BIOMES, BIOME_TERRAIN_DEFAULTS, GROUND_LOOKS, GROUND_LOOK_TERRAINS, BIOME_GROUND_LOOKS, biomeRowOf, groundLooksOf, normaliseBiomeTable
} from '../config/biomeTerrain.js';
import { LAYOUT_GROUND, WILD_LAYOUT } from '../systems/world/cellMat.js';
import { buildGroundPlan } from '../ui/components/board/terrain/TerrainSurface.js';
import worldSchema from '../../cms/schemas/world.schema.json';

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

// ---------------------------------------------------------------------------
// The rules read three terrains
// ---------------------------------------------------------------------------

/** A stored map as a save made before the three terrains holds it: water, sand, grass, rock and Stone patches. */
const OLD_GRID = Object.freeze({ cols: 60, rows: 33 });
const oldCell = (c, r) => (c < 8 ? 'water' : c < 20 ? 'sand' : c < 36 ? (r > 25 && c > 30 ? 'stone' : 'grass') : (r < 6 ? 'stone' : 'rock'));
const OLD_CELLS = Array.from({ length: OLD_GRID.cols * OLD_GRID.rows }, (_, i) => oldCell(i % OLD_GRID.cols, Math.floor(i / OLD_GRID.cols)));
const OLD_MAP = encodeTerrain(OLD_GRID, OLD_CELLS);

function standOn(map) {
    const region = createRegionRecord('region_t1');
    region.kind = 'settled';
    region.terrain = map;
    GameState.state.atlas = { activeRegionId: region.id, nextRegionNumber: 2, regions: { [region.id]: region }, seed: null };
    return region;
}

describe('⭐ a cell is Grass, Stone or Water', () => {
    it('the rules know three terrains; rock and sand are grounds of Stone', () => {
        expect(Object.values(TERRAIN).sort()).toEqual(['grass', 'stone', 'water']);
        expect(Object.values(OLD_GROUND).sort()).toEqual(['rock', 'sand']);
        for (const word of ['rock', 'sand', 'stone']) expect(terrainOfGround(word), word).toBe(TERRAIN.STONE);
        expect(terrainOfGround('grass')).toBe(TERRAIN.GRASS);
        expect(terrainOfGround('water')).toBe(TERRAIN.WATER);
        // A word content names that the game never writes stays itself: dry, and no list names it.
        expect(terrainOfGround('snow')).toBe('snow');
    });

    it('a map is stored exactly as before: its words, its legend', () => {
        expect(OLD_MAP.legend).toEqual(['grass', 'rock', 'sand', 'water', 'stone']);
        expect(decodeTerrain(OLD_MAP).legend).toEqual(['grass', 'rock', 'sand', 'water', 'stone']);
        expect(terrainAt(OLD_MAP, 30 * 32, 32)).toBe('grass');
        expect(terrainAt(OLD_MAP, 50 * 32, 20 * 32)).toBe('rock');
    });

    it('⭐ a save made before loads: its rock and sand are Stone to placement, the rest as it was', () => {
        GameState.initNew();
        standOn(JSON.parse(JSON.stringify(OLD_MAP)));
        const cellsWhere = (pred) => OLD_CELLS.reduce((n, t, i) => n + (pred(t, i) ? 1 : 0), 0);
        const stone = GroundRules.rulesForWords(['stone']);
        expect(stone.allowed).toBe(cellsWhere(t => t === 'rock' || t === 'sand' || t === 'stone'));
        for (let i = 0; i < OLD_CELLS.length; i++) expect(stone.mask[i], `cell ${i}`).toBe(['rock', 'sand', 'stone'].includes(OLD_CELLS[i]) ? 1 : 0);
        expect(GroundRules.rulesForWords(['grass']).allowed).toBe(cellsWhere(t => t === 'grass'));
        expect(GroundRules.rulesForWords(['water']).allowed).toBe(cellsWhere(t => t === 'water'));
        expect(GroundRules.rulesForWords([]).allowed).toBe(cellsWhere(t => t !== 'water'));
        expect(GroundRules.rulesForWords(['stone']).reason).toBe('Needs stone.');
        // A Farmland still needs grass: the sand and the rock are not grass.
        expect(allowsTerrain(['grass'], 'sand')).toBe(false);
        expect(allowsTerrain(['grass'], 'rock')).toBe(false);
    });

    it('an old Rock or Sand in a list is read as Stone, for a Token and for an event alike', () => {
        for (const word of ['rock', 'sand']) {
            expect(standsOnWord(word)).toBe('stone');
            for (const cell of ['rock', 'sand', 'stone']) expect(allowsTerrain([word], cell), `${word} on ${cell}`).toBe(true);
            expect(allowsTerrain([word], 'grass')).toBe(false);
            expect(allowsTerrain([word], 'water')).toBe(false);
        }
        expect(standsOnWords(['sand', 'shore', 'rock', 'lava'])).toEqual(['shore', 'stone']);
        expect(needsText(['grass', 'rock', 'sand'])).toBe('Needs grass or stone.');
        expect(groundsMeet(['rock'], ['sand'])).toBe(true);
        expect(groundsMeet(['rock'], ['stone'])).toBe(true);
        expect(groundsMeet(['grass'], ['stone'])).toBe(false);
        registerTokenTypes({ t1_old_mine: { id: 't1_old_mine', name: 'T1 Old Mine', tokenType: 'resource', size: 1, uses: 10, requiresHero: false, config: null, standsOn: ['rock', 'shore'] } });
        expect(standsOnOf('t1_old_mine')).toEqual(['shore', 'stone']);
    });

    it('"Stands on" offers Water, Shore, Grass and Stone; Rock and Sand leave the chips', () => {
        expect(STANDS_ON_CHOICES.map(c => [c.id, c.label])).toEqual([['water', 'Water'], ['shore', 'Shore'], ['grass', 'Grass'], ['stone', 'Stone']]);
        expect(isStandsOnWord('rock')).toBe(false);
        expect(isStandsOnWord('sand')).toBe(false);
        expect(OLD_STANDS_ON).toEqual({ rock: 'stone', sand: 'stone' });
    });

    it('a layout asks its seam with a terrain: the mountain\'s rock is asked as Stone', () => {
        const seen = new Set();
        const terrainAllows = (typeId, terrain) => { seen.add(terrain); return terrain !== TERRAIN.WATER; };
        const summary = budget([DEV_MAPS.mountain, DEV_MAPS.coast, DEV_MAPS.forest], { cap: 128 });
        layout(summary, { ...OPTIONS, seed: 77, terrainAllows });
        expect([...seen].sort()).toEqual(['grass', 'stone', 'water']);
    });

    it('the content checks name an old Rock or Sand, saying the game reads it as Stone', () => {
        const problems = eventProblems({ e1: { id: 'e1', kind: 'node', typeId: 'x', weight: 1, ground: ['rock', 'lava'] } }, {
            groundWords: STANDS_ON_CHOICES.map(c => c.id), oldGround: OLD_STANDS_ON
        }).map(p => p.message);
        expect(problems).toContain('Event "e1" lands on "rock", which the game now reads as "stone": tick that instead.');
        expect(problems).toContain('Event "e1" lands on "lava", which is not ground the game knows.');
    });
});

// ---------------------------------------------------------------------------
// Each biome names its looks
// ---------------------------------------------------------------------------

describe('⭐ each biome names the look of its Grass, its Stone and its Water', () => {
    it('the looks a biome may name are the game\'s own, each in its terrain\'s list', () => {
        const listed = new Set();
        for (const terrain of GROUND_LOOK_TERRAINS) {
            for (const [id, name] of Object.entries(GROUND_LOOKS[terrain])) {
                expect(LOOKS[id], id).toBeDefined();
                expect(LOOKS[id].terrain, id).toBe(terrain);
                expect(LOOKS[id].name, id).toBe(name);
                listed.add(id);
            }
        }
        // Every look but the blends' lawn strip.
        expect(Object.keys(LOOKS).filter(id => !listed.has(id))).toEqual(['lawn']);
        for (const id of Object.keys(GROUND_LOOKS.water)) expect(STYLE_TERRAIN[LOOKS[id].style], id).toBeTruthy();
    });

    it('⭐ the built-in looks are today\'s: each biome\'s own look on its own ground, the mountain\'s rock and the coast\'s sand its Stone', () => {
        expect(BIOME_GROUND_LOOKS.meadow).toEqual({ grass: 'meadow', stone: 'stone', water: 'lake' });
        expect(BIOME_GROUND_LOOKS.forest).toEqual({ grass: 'forest', stone: 'stone', water: 'lake' });
        expect(BIOME_GROUND_LOOKS.bog).toEqual({ grass: 'bog', stone: 'stone', water: 'lake' });
        expect(BIOME_GROUND_LOOKS.mountain).toEqual({ grass: 'meadow', stone: 'mountain', water: 'lake' });
        expect(BIOME_GROUND_LOOKS.coast).toEqual({ grass: 'meadow', stone: 'coast', water: 'sea' });
        expect(Object.keys(BIOME_GROUND_LOOKS).sort()).toEqual([...BIOMES].sort());
        for (const [biome, looks] of Object.entries(BIOME_GROUND_LOOKS)) {
            for (const terrain of GROUND_LOOK_TERRAINS) expect(LOOKS[looks[terrain]].terrain, `${biome} ${terrain}`).toBe(terrain);
            // A biome's own ground (Budget) is drawn in its own look, as it always was.
            const own = BIOME_GROUND[biome].terrain;
            expect(looks[terrainOfGround(own)], biome).toBe(biome);
        }
    });

    it('a row keeps only well-formed looks of their own terrain; the rest is built in', () => {
        const row = biomeRowOf({ water: [], sea: [0, 0], stone: [1, 1], looks: { grass: 'forest', stone: 'meadow', water: 'nope' } });
        expect(row.looks).toEqual({ grass: 'forest' });
        expect(biomeRowOf({ water: [], sea: [0, 0], stone: [1, 1] })).not.toHaveProperty('looks');
        expect(groundLooksOf({ meadow: row }, 'meadow')).toEqual({ grass: 'forest', stone: 'stone', water: 'lake' });
        expect(groundLooksOf({}, 'mountain')).toEqual(BIOME_GROUND_LOOKS.mountain);
        expect(groundLooksOf(null, 'no_such_biome')).toEqual({ grass: null, stone: null, water: null });
        // The tables normalise a row's looks the same way.
        expect(normaliseBiomeTable({ coast: { looks: { stone: 'volcano' } } }).biomes.coast.looks).toEqual({ stone: 'volcano' });
    });

    it('the CMS schema offers exactly the looks a biome may name', () => {
        const props = worldSchema.properties.biomes.additionalProperties.properties.looks.properties;
        for (const terrain of GROUND_LOOK_TERRAINS) expect(props[terrain].enum, terrain).toEqual(Object.keys(GROUND_LOOKS[terrain]));
    });

    it('a Region draws each ground word in its biome\'s look', () => {
        const mountain = { main: 'mountain', terrains: { mountain: 'rock' } };
        const words = ['grass', 'rock', 'sand', 'stone', 'water', 'water:lake', 'water:sulphur', 'grass:lawn'];
        // Today's: the rock the mountain's Stone, the patches on it the plain Stone, the beach the coast's sand.
        expect(looksForGround(mountain, words)).toEqual({
            grass: 'meadow', rock: 'mountain', sand: 'coast', stone: 'stone', water: 'sea', 'water:lake': 'lake', 'water:sulphur': 'sulphur', 'grass:lawn': 'lawn'
        });
        expect(looksForGround({ main: 'coast', terrains: { coast: 'sand' } }, words)).toMatchObject({ sand: 'coast', stone: 'stone', water: 'sea', 'water:lake': 'lake' });
        expect(looksForGround({ main: 'yellowstone', terrains: { yellowstone: 'grass' } }, words)).toMatchObject({ grass: 'yellowstone', 'water:sulphur': 'sulphur', 'water:lake': 'lake' });
        // A biome whose own ground is Stone draws it in its Stone look, and its grass in its Grass look.
        expect(looksForGround({ main: 'mountain', terrains: { mountain: 'stone' } }, words)).toMatchObject({ stone: 'mountain', grass: 'meadow' });
        // An authored look is drawn: the meadow's Stone as basalt, the mountain's rock as pale stone, and
        // a Water look draws the water the biome brings (the coast's sea, the bog's pools), not a wild place's.
        const authored = (biome, looks) => (b) => groundLooksOf({ [biome]: { looks } }, b);
        expect(looksForGround({ main: 'meadow', terrains: { meadow: 'grass' } }, words, authored('meadow', { stone: 'volcano' })).stone).toBe('volcano');
        expect(looksForGround(mountain, words, authored('mountain', { stone: 'stone', grass: 'forest' }))).toMatchObject({ rock: 'stone', grass: 'forest' });
        expect(looksForGround({ main: 'coast', terrains: { coast: 'sand' } }, words, authored('coast', { water: 'lake' }))).toMatchObject({ water: 'lake', 'water:lake': 'lake' });
        expect(looksForGround({ main: 'bog', terrains: { bog: 'grass' } }, words, authored('bog', { water: 'sulphur' }))).toMatchObject({ 'water:lake': 'sulphur', 'water:sulphur': 'sulphur', water: 'sea' });
    });

    it('a look the owner sets is drawn: the plan of a mountain place changes, and only where its rock is', () => {
        const region = PLACES.mountain_a();
        const table = normaliseBiomeTable({ mountain: { looks: { stone: 'volcano' } } }).biomes;
        const before = regionGround(region, MAT, { biomes: builtIn });
        const after = regionGround(region, MAT, { biomes: table });
        expect(before.looks.rock).toBe('mountain');
        expect(after.looks.rock).toBe('volcano');
        expect(after.looks.stone).toBe('stone');
        expect(hashOf(buildGroundPlan(after))).not.toBe(BEFORE.mountain_a.plan);
    });
});
