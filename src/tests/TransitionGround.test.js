import { describe, it, expect, afterEach } from 'vitest';
import { budget } from '../systems/atlas/Budget.js';
import { layout } from '../systems/atlas/Layout.js';
import { regionGround } from '../systems/atlas/regionGround.js';
import { decodeTerrain, terrainAt, TERRAIN } from '../systems/atlas/TerrainMap.js';
import { FINE_LEGEND } from '../systems/atlas/FineGround.js';
import { squaredDistanceOn, makeGround, rangesOf, CODE } from '../systems/atlas/GroundMaker.js';
import { BIOME_RECIPES } from '../config/groundRecipe.js';
import { BIOMES, BIOME_TERRAIN_DEFAULTS, normaliseBiomeTable } from '../config/biomeTerrain.js';
import { LOOKS, MARGIN_LOOKS, MUD_TERRAIN, SCREE_TERRAIN, getLook, marginOf } from '../config/registries/terrainRegistry.js';
import { resolveArtPixels } from '../ui/components/board/terrain/TerrainLattice.js';
import { buildGroundPlan } from '../ui/components/board/terrain/TerrainSurface.js';
import { buildBandMasks } from '../ui/components/board/terrain/TerrainBands.js';
import { layMargins, shoreWidth, drawsMargins, MARGIN_RULES } from '../ui/components/board/terrain/TerrainMargins.js';
import { setTuning, resetTuning, tuning } from '../ui/components/board/terrain/playmatTuning.js';
import { fineGroundWith, fineRegionWith, groundWith, flat } from './fixtures/ground.js';

/**
 * ⭐ The transition ground (treatment C, broken margins, the owner's pick from the ground
 * prototype's third round): on a place made by the terrain shares, mud and reeds on the grass round
 * fresh water and scree on the grass at the foot of rock, up to the Margin width from the edge,
 * broken into patches that thin out from it; a wider beach and shallows on the sea. Drawing only:
 * never a stored cell, never a rule's input; every other ground drawn exactly as before.
 */

afterEach(() => resetTuning());

const MAT = Object.freeze({ w: 1920, h: 1040 });
const OPTIONS = { mat: MAT, crowding: { hitboxPct: 80, overlapPct: 40 }, artRadius: () => 64 };

/** A place of `biome` made as a world place is: by its row's shares, through the real budget and layout. */
function sharePlace(biome, seed) {
    const recipe = { id: `t4_${biome}`, kind: 'base', biome, points: 0, nodes: [], shares: BIOME_TERRAIN_DEFAULTS[biome].shares, groundSeed: seed };
    const summary = budget([recipe], { cap: 128 });
    return { seed, ground: summary.ground, terrain: layout(summary, { ...OPTIONS, seed }).terrain };
}
const builtIn = normaliseBiomeTable(undefined).biomes;

/**
 * A 16 × 9 cell mat (64 × 36 samples): grass, a lake at the left, rock at the right, a sulphur
 * spring at the bottom middle, each far from the others.
 */
const LAKE = (i, j) => i >= 4 && i < 14 && j >= 4 && j < 14;
const ROCK = (i, j) => i >= 46 && i < 58 && j >= 4 && j < 20;
const SPRING = (i, j) => i >= 28 && i < 34 && j >= 26 && j < 32;
const testFill = (i, j) => (LAKE(i, j) ? 'water:lake' : ROCK(i, j) ? 'stone' : SPRING(i, j) ? 'water:sulphur' : 'grass');

/** The margins laid on a ground's own cells: each sample's word, margins included. */
function laid(ground) {
    const palette = [...ground.terrains];
    const cells = layMargins(ground, ground.cells.slice(), (id) => {
        if (!palette.includes(id)) palette.push(id);
        return palette.indexOf(id);
    });
    return Array.from(cells, (v) => palette[v]);
}

/** Each sample's distance, in samples, to the nearest sample `pick` names. */
function distances(ground, pick) {
    return squaredDistanceOn(ground.cols, ground.rows, (p) => pick(p % ground.cols, Math.floor(p / ground.cols))).map(Math.sqrt);
}

describe('⭐ margins lie on the right borders and nowhere else', () => {
    const ground = fineGroundWith(16, 9, testFill, { seed: 77 });
    const words = laid(ground);
    const toLake = distances(ground, LAKE);
    const toRock = distances(ground, ROCK);
    const reach = tuning('marginWidth') / ground.cell;

    it('mud and reeds round the lake, scree at the foot of the rock, both on grass only', () => {
        let mud = 0;
        let scree = 0;
        for (let p = 0; p < words.length; p++) {
            if (words[p] === MUD_TERRAIN) {
                mud++;
                expect(toLake[p], `mud at ${p}`).toBeLessThanOrEqual(reach);
                expect(FINE_LEGEND[ground.cells[p]]).toBe(TERRAIN.GRASS);
            }
            if (words[p] === SCREE_TERRAIN) {
                scree++;
                expect(toRock[p], `scree at ${p}`).toBeLessThanOrEqual(reach);
                expect(FINE_LEGEND[ground.cells[p]]).toBe(TERRAIN.GRASS);
            }
        }
        expect(mud).toBeGreaterThan(20);
        expect(scree).toBeGreaterThan(20);
        // The water, the rock and the spring keep their own words.
        for (let p = 0; p < words.length; p++) if (FINE_LEGEND[ground.cells[p]] !== TERRAIN.GRASS) expect(words[p]).toBe(FINE_LEGEND[ground.cells[p]]);
    });

    it('a sulphur spring gets none: its crust is its own look\'s', () => {
        const toSpring = distances(ground, SPRING);
        let near = 0;
        for (let p = 0; p < words.length; p++) {
            if (toSpring[p] > reach || toLake[p] <= reach || toRock[p] <= reach) continue;
            near++;
            expect(words[p]).toBe(FINE_LEGEND[ground.cells[p]]);
        }
        expect(near).toBeGreaterThan(50);
    });

    it('broken into patches that thin out away from the edge', () => {
        const shareAt = (lo, hi) => {
            let all = 0;
            let mud = 0;
            for (let p = 0; p < words.length; p++) {
                if (FINE_LEGEND[ground.cells[p]] !== TERRAIN.GRASS || toLake[p] < lo || toLake[p] >= hi) continue;
                all++;
                if (words[p] === MUD_TERRAIN) mud++;
            }
            return mud / all;
        };
        const close = shareAt(1, 2.5);
        const far = shareAt(4, reach + 0.01);
        expect(close).toBeGreaterThan(0.35);
        expect(close).toBeLessThan(1);
        expect(far).toBeLessThan(close / 2);
    });

    it('the Margin width sets how far they reach', () => {
        setTuning('marginWidth', 16);
        const narrow = laid(ground);
        for (let p = 0; p < narrow.length; p++) if (narrow[p] === MUD_TERRAIN) expect(toLake[p]).toBeLessThanOrEqual(2);
        expect(narrow.filter(w => w === MUD_TERRAIN).length).toBeLessThan(words.filter(w => w === MUD_TERRAIN).length);
    });

    // Rewritten for the rivers as water: a river is the fine map's water, like any lake.
    it('a river gets mud and reeds too: it is water in the fine map like any lake', () => {
        // A meadow's river and lake: mud lies by the river well away from any lake or pond.
        const g = regionGround(sharePlace('meadow', 505), MAT, { biomes: builtIn });
        const made = makeGround(BIOME_RECIPES.meadow, rangesOf(BIOME_TERRAIN_DEFAULTS.meadow.shares, BIOME_RECIPES.meadow.shares), 505, MAT);
        expect(g.rivers).toBeNull();
        const lake = FINE_LEGEND.indexOf('water:lake');
        for (let p = 0; p < made.riverS.length; p++) if (made.riverS[p] && made.samples[p] === CODE.WATER) expect(g.cells[p]).toBe(lake);
        const toBody = squaredDistanceOn(g.cols, g.rows, (p) => g.cells[p] === lake && !made.riverS[p]).map(Math.sqrt);
        const toRiver = squaredDistanceOn(g.cols, g.rows, (p) => made.riverS[p] === 1).map(Math.sqrt);
        const words = laid(g);
        let byRiver = 0;
        for (let p = 0; p < words.length; p++) if (words[p] === MUD_TERRAIN && toBody[p] > 12 && toRiver[p] <= 6) byRiver++;
        expect(byRiver).toBeGreaterThan(10);
    }, 60000);

    it('drawn: the plan shows both, each in its stand-in look', () => {
        const plan = buildGroundPlan(ground);
        const lookOf = (word) => plan.looks[plan.palette.indexOf(word)];
        expect(lookOf(MUD_TERRAIN)).toBe('mud');
        expect(lookOf(SCREE_TERRAIN)).toBe('scree');
        const shown = new Set(plan.terrainAt);
        expect(shown.has(plan.palette.indexOf(MUD_TERRAIN))).toBe(true);
        expect(shown.has(plan.palette.indexOf(SCREE_TERRAIN))).toBe(true);
    });
});

describe('⭐ a place with no fresh water or no rock gets none of that margin', () => {
    it('no fresh water: no mud', () => {
        const g = fineGroundWith(16, 9, (i, j) => (ROCK(i, j) ? 'stone' : 'grass'));
        const words = laid(g);
        expect(words).not.toContain(MUD_TERRAIN);
        expect(words).toContain(SCREE_TERRAIN);
    });

    it('no rock: no scree', () => {
        const g = fineGroundWith(16, 9, (i, j) => (LAKE(i, j) ? 'water:lake' : 'grass'));
        const words = laid(g);
        expect(words).toContain(MUD_TERRAIN);
        expect(words).not.toContain(SCREE_TERRAIN);
    });

    it('the sea gets no mud: a wider beach and shallows instead', () => {
        const sea = (i) => i < 12;
        const g = fineGroundWith(16, 9, (i) => (sea(i) ? 'water' : 'grass'), { biome: 'coast' });
        expect(laid(g)).not.toContain(MUD_TERRAIN);
        const sandOf = () => {
            const { at, palette } = resolveArtPixels(g);
            return at.reduce((n, v) => n + (palette[v] === 'sand' ? 1 : 0), 0);
        };
        const shallowsOf = () => buildBandMasks(resolveArtPixels(g), g).bands.find(b => b.terrainId === 'water').pixels.length;
        const wide = [sandOf(), shallowsOf()];
        setTuning('marginsOn', 0);
        const plain = [sandOf(), shallowsOf()];
        // 24 units against 12 of beach, 24 against 16 of shallows.
        expect(wide[0] / plain[0]).toBeGreaterThan(1.8);
        expect(wide[1] / plain[1]).toBeGreaterThan(1.3);
    });
});

describe('⭐ each biome\'s borders, on places made by its shares', () => {
    /** Which margins each of the nine shipped biomes may lay: mud by lakes, rivers and ponds; scree by rock, never by sand or basalt. */
    const MAY = Object.freeze({
        meadow: [MUD_TERRAIN, SCREE_TERRAIN], flower_meadow: [MUD_TERRAIN, SCREE_TERRAIN], forest: [MUD_TERRAIN, SCREE_TERRAIN],
        cherry_grove: [MUD_TERRAIN, SCREE_TERRAIN], bog: [MUD_TERRAIN, SCREE_TERRAIN], mountain: [MUD_TERRAIN, SCREE_TERRAIN],
        yellowstone: [MUD_TERRAIN, SCREE_TERRAIN], volcano: [MUD_TERRAIN], coast: [MUD_TERRAIN]
    });

    it('every biome lays only its own margins, and the five kinds of today lay what their borders call for', () => {
        expect(Object.keys(MAY).sort()).toEqual([...BIOMES].sort());
        const seen = {};
        for (const biome of BIOMES) {
            seen[biome] = new Set();
            for (const seed of [101, 202]) {
                const ground = regionGround(sharePlace(biome, seed), MAT, { biomes: builtIn });
                expect(ground.fine, biome).toBeTruthy();
                for (const w of laid(ground)) if (w === MUD_TERRAIN || w === SCREE_TERRAIN) seen[biome].add(w);
            }
            for (const w of seen[biome]) expect(MAY[biome], `${biome} laid ${w}`).toContain(w);
        }
        // Lakes and rivers in every one of these; rock beside grass in all but the volcano and the coast.
        for (const biome of ['meadow', 'forest', 'bog', 'mountain']) {
            expect(seen[biome].has(MUD_TERRAIN), biome).toBe(true);
            expect(seen[biome].has(SCREE_TERRAIN), biome).toBe(true);
        }
    }, 120000);

    it('the looks say so: the lakes lay mud, rock lays scree; the sea, a spring, sand and basalt lay none', () => {
        expect(marginOf('lake')).toEqual({ terrain: MUD_TERRAIN });
        expect(marginOf('stone')).toEqual({ terrain: SCREE_TERRAIN });
        expect(marginOf('mountain')).toEqual({ terrain: SCREE_TERRAIN });
        for (const id of ['sea', 'sulphur', 'coast', 'volcano', 'meadow', 'forest', 'bog', 'lawn']) expect(marginOf(id), id).toBeNull();
    });
});

describe('⭐ the same place draws the same margins', () => {
    it('deterministic for a seed; another seed breaks them differently', () => {
        const a = laid(fineGroundWith(16, 9, testFill, { seed: 9 }));
        const b = laid(fineGroundWith(16, 9, testFill, { seed: 9 }));
        const c = laid(fineGroundWith(16, 9, testFill, { seed: 10 }));
        expect(a).toEqual(b);
        expect(a).not.toEqual(c);
        const region = sharePlace('meadow', 303);
        const one = buildGroundPlan(regionGround(region, MAT, { biomes: builtIn })).terrainAt;
        const two = buildGroundPlan(regionGround(sharePlace('meadow', 303), MAT, { biomes: builtIn })).terrainAt;
        expect(Buffer.from(one).equals(Buffer.from(two))).toBe(true);
    }, 60000);
});

describe('⭐ drawing only: never a stored cell, never a rule\'s input', () => {
    it('the stored map, its fine map and the ground the rules read keep their own words', () => {
        const region = sharePlace('meadow', 404);
        const stored = JSON.stringify(region.terrain);
        const ground = regionGround(region, MAT, { biomes: builtIn });
        const cells = ground.cells.slice();
        const plan = buildGroundPlan(ground);
        expect(plan.palette).toContain(MUD_TERRAIN);
        expect(JSON.stringify(region.terrain)).toBe(stored);
        expect(Buffer.from(ground.cells).equals(Buffer.from(cells))).toBe(true);
        expect(ground.terrains).toEqual([...FINE_LEGEND]);
        const map = decodeTerrain(region.terrain);
        expect(map.legend).not.toContain(MUD_TERRAIN);
        expect(map.legend).not.toContain(SCREE_TERRAIN);
        // Where the drawing shows mud, the rules read the ground the place was made with.
        const mud = plan.palette.indexOf(MUD_TERRAIN);
        let checked = 0;
        for (let p = 0; p < plan.terrainAt.length && checked < 50; p += 13) {
            if (plan.terrainAt[p] !== mud) continue;
            const x = (p % plan.width) * plan.unit;
            const y = Math.floor(p / plan.width) * plan.unit;
            expect([TERRAIN.GRASS, TERRAIN.STONE, TERRAIN.WATER]).toContain(terrainAt(map, x, y));
            checked++;
        }
        expect(checked).toBeGreaterThan(0);
    }, 60000);

    it('the transition looks are drawing looks: no biome may name one, and no terrain word maps to them', () => {
        expect(Object.keys(LOOKS)).not.toContain('mud');
        expect(Object.keys(LOOKS)).not.toContain('scree');
        expect(getLook('mud')).toBe(MARGIN_LOOKS.mud);
        expect(getLook('scree')).toBe(MARGIN_LOOKS.scree);
        expect(MARGIN_LOOKS.mud.margin).toBeUndefined();
    });
});

describe('⭐ every other ground draws exactly as before', () => {
    it('a ground without a fine map lays none, and its beach and shallows keep their own sliders', () => {
        const old = groundWith(16, 9, (c) => (c < 4 ? 'water' : c > 12 ? 'stone' : 'grass'));
        expect(old.fine).toBeUndefined();
        expect(drawsMargins(old)).toBe(false);
        expect(resolveArtPixels(old).palette).not.toContain(MUD_TERRAIN);
        expect(resolveArtPixels(old).palette).not.toContain(SCREE_TERRAIN);
        expect(shoreWidth(old, 'beachWidth')).toBe(tuning('beachWidth'));
        expect(shoreWidth(old, 'shallowsWidth')).toBe(tuning('shallowsWidth'));
        expect(Object.keys(old.looks)).not.toContain(MUD_TERRAIN);
    });

    it('the switch off draws a place by shares as it was before the transition ground', () => {
        const g = fineGroundWith(16, 9, testFill, { seed: 77 });
        setTuning('marginsOn', 0);
        const { palette } = resolveArtPixels(g);
        expect(palette).not.toContain(MUD_TERRAIN);
        expect(shoreWidth(g, 'beachWidth')).toBe(tuning('beachWidth'));
    });

    it('the break-up is the prototype\'s', () => {
        expect(MARGIN_RULES).toEqual({ cell: 24, floor: 0.25, rise: 0.75 });
        expect(tuning('marginWidth')).toBe(48);
        expect(tuning('marginBeach')).toBe(24);
        expect(tuning('marginShallows')).toBe(24);
    });

    it('a region record built for the tests is a whole fine map', () => {
        const r = fineRegionWith(4, 3, flat('grass'));
        expect(r.terrain.fine.cols).toBe(16);
        expect(regionGround(r, { w: 128, h: 96 }).cell).toBe(8);
    });
});
