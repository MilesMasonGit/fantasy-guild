import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { GameState } from '../state/GameState.js';
import { createRegionRecord, validateSaveData } from '../state/StateSchema.js';
import { loadSavedState } from '../systems/core/LoadedState.js';
import { migrateState } from '../systems/core/SaveMigration.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as GroundRules from '../systems/board/GroundRules.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as Atlas from '../systems/atlas/Atlas.js';
import * as World from '../systems/world/World.js';
import { cellMat } from '../systems/world/cellMat.js';
import { budget } from '../systems/atlas/Budget.js';
import { layout, SHARE_GROUND_VERSION } from '../systems/atlas/Layout.js';
import { shippedMat } from '../systems/atlas/layoutInputs.js';
import { makeGround, rollGround, rangesOf, squaredDistanceOn, CODE } from '../systems/atlas/GroundMaker.js';
import { coursesOf, stretchesOf, layRivers, barsOf } from '../systems/atlas/RiverWater.js';
import { decodeFine, fineWaterField, encodeMask, decodeMask, FINE, JOINED_VERSION } from '../systems/atlas/FineGround.js';
import { decodeTerrain } from '../systems/atlas/TerrainMap.js';
import { regionGround } from '../systems/atlas/regionGround.js';
import { readWater } from '../systems/atlas/WaterShapes.js';
import { mulberry32 } from '../systems/atlas/seededRandom.js';
import { BIOME_RECIPES, recipeOfBiome, RIVER_WATER, WATER_FORM, FEATURE } from '../config/groundRecipe.js';
import { BIOME_TERRAIN_DEFAULTS, normaliseBiomeTable } from '../config/biomeTerrain.js';
import { worldTables } from '../config/registries/worldTablesRegistry.js';
import { getTokenType } from '../config/registries/tokenRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import { buildGroundPlan } from '../ui/components/board/terrain/TerrainSurface.js';
import { resolveArtPixels } from '../ui/components/board/terrain/TerrainLattice.js';
import { setTuning, resetTuning, tuning } from '../ui/components/board/terrain/playmatTuning.js';
import { layMargins } from '../ui/components/board/terrain/TerrainMargins.js';
import {
    LOOKS, MARGIN_LOOKS, MUD_TERRAIN, BAR_SAND_TERRAIN, BAR_GRAVEL_TERRAIN, barOn, getLook
} from '../config/registries/terrainRegistry.js';
import { fineGroundWith } from './fixtures/ground.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

// A mat takes about 100 ms; under the whole suite's load a test making a few dozen takes many seconds.
vi.setConfig({ testTimeout: 240000 });

/**
 * ⭐ Rivers as ordinary water (the owner's pick from the rivers research, option C, 2026-12-01: "just use our
 * coast water mechanics, and just give it a river-like shape"): on a place by the terrain shares a river is water
 * in the place's samples and its fine map, drawn by the lakes' own path, its banks ragged like a lake's at its own
 * width, laid before the water's last fit so the share counts it, stopped where it enters the sea or a lake. A
 * place settled before keeps its rivers' record and is drawn as it was.
 */

const MAT = Object.freeze({ w: 1920, h: 1040 });
const SEED = 4242;
const OPTIONS = { mat: MAT, crowding: { hitboxPct: 80, overlapPct: 40 }, artRadius: () => 64 };
const builtIn = normaliseBiomeTable(undefined).biomes;
const V1 = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'fixtures/groundV1.json'), 'utf8'));
/** The river's dials without its character: the plain river laid as water. */
const PLAIN = Object.freeze({ ...RIVER_WATER, mouth: null });

const rangesFor = (biome) => rangesOf(BIOME_TERRAIN_DEFAULTS[biome]?.shares || BIOME_RECIPES[biome].shares, BIOME_RECIPES[biome].shares);
const groundOf = (biome, seed) => makeGround(BIOME_RECIPES[biome], rangesFor(biome), seed, MAT);
const seedsOf = (n, salt) => {
    const next = mulberry32(salt);
    return Array.from({ length: n }, () => Math.floor(next() * 4294967296) >>> 0);
};
/** The first `n` places of `biome` with a river among `n * 8` seeds, each with its mat, so none is made twice. */
function riverPlaces(biome, n, salt) {
    const out = [];
    for (const seed of seedsOf(n * 8, salt)) {
        if (out.length === n) break;
        const g = groundOf(biome, seed);
        if (g.rivers) out.push({ seed, g });
    }
    return out;
}
/** Seeds whose coast place rolls a river: the feature is rolled from the seed alone, before any mat is made. */
const coastRiverSeeds = (n, salt) => seedsOf(n, salt).filter(s => rollGround(BIOME_RECIPES.coast, rangesFor('coast'), s).feature === FEATURE.RIVER);
const isWet = (code) => code === FINE.SEA || code === FINE.LAKE || code === FINE.SULPHUR;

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

/** The bars and margins laid on a ground's own cells: each cell's word, theirs included. */
function laidWords(ground) {
    const palette = [...ground.terrains];
    const cells = layMargins(ground, ground.cells.slice(), (id) => {
        if (!palette.includes(id)) palette.push(id);
        return palette.indexOf(id);
    });
    return Array.from(cells, (v) => palette[v]);
}

/** A place of `biome` made as a world place is: by its row's shares, through the real budget and layout. */
function sharePlace(biome, seed) {
    const recipe = { id: `rv_${biome}`, kind: 'base', biome, points: 0, nodes: [], shares: BIOME_TERRAIN_DEFAULTS[biome].shares, groundSeed: seed };
    const summary = budget([recipe], { cap: 128 });
    return { seed, ground: summary.ground, terrain: layout(summary, { ...OPTIONS, seed }).terrain };
}

function newGame() {
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    EngineBootstrap.createDefaultGameData();
    World.createWorld({ seed: SEED });
}
const skillOf = (typeId) => getTokenType(typeId)?.config?.skill || null;
const biomeOfCell = (cell) => cellMat(cell, worldTables(), { skillOf }).biome;
/** The world's strict cells whose place always has a river (the Highland, the Plains' river and lake, the Flower meadow). */
const riverCells = () => World.currentWorld().cells.filter(c => c.ring >= 1 && !c.wild && ['mountain', 'meadow', 'flower_meadow'].includes(biomeOfCell(c)));

afterEach(() => resetTuning());

// ---------------------------------------------------------------------------
// The river is water
// ---------------------------------------------------------------------------

describe('⭐ a river is ordinary water in the place\'s samples and its fine map', () => {
    it('the river\'s own samples are water in the made mat, and the stored fine map holds them as water: no record, version 2', () => {
        let checked = 0;
        for (const [biome, seed] of [['mountain', 505], ['meadow', 1571060349], ['flower_meadow', 3576916120], ['mountain', 347044984]]) {
            const g = groundOf(biome, seed);
            expect(g.rivers, `${biome} ${seed}`).toBeTruthy();
            let river = 0;
            let wet = 0;
            for (let p = 0; p < g.riverS.length; p++) {
                if (!g.riverS[p]) continue;
                river++;
                if (g.samples[p] === CODE.WATER) wet++;
            }
            expect(river, `${biome} ${seed}`).toBeGreaterThan(400);
            // Only the cleaning's specks may turn a sliver of it back.
            expect(wet / river, `${biome} ${seed}`).toBeGreaterThan(0.99);
            const { terrain } = sharePlace(biome, seed);
            expect(terrain.recipe.v).toBe(SHARE_GROUND_VERSION);
            expect(SHARE_GROUND_VERSION).toBe(JOINED_VERSION);
            expect(terrain.rivers).toBeUndefined();
            const fine = decodeFine(terrain.fine);
            for (let p = 0; p < g.samples.length; p++) expect(isWet(fine.codes[p]), `${biome} ${seed} sample ${p}`).toBe(g.samples[p] === CODE.WATER);
            checked++;
        }
        expect(checked).toBe(4);
    });

    it('its banks wander like a lake\'s at the river\'s own width, never narrower than the least either side', () => {
        // Across the river at each point of its course well inside the land: the width varies along it, and never
        // drops under twice the least (less a sample either side for the lattice).
        for (const { seed, g } of riverPlaces('mountain', 3, 41)) {
            const read = readWater(g.rivers);
            const widths = [];
            for (const c of coursesOf(read, RIVER_WATER.spacing)) {
                for (let k = 4; k + 4 < c.length; k += 6) {
                    const p = c[k];
                    if (p.x < 64 || p.y < 64 || p.x > MAT.w - 64 || p.y > MAT.h - 64) continue;
                    const a = c[k - 2];
                    const b = c[k + 2];
                    const l = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)) || 1;
                    const nx = -(b.y - a.y) / l;
                    const ny = (b.x - a.x) / l;
                    const wetAt = (x, y) => g.riverS[Math.floor(y / 8) * g.nx + Math.floor(x / 8)] === 1;
                    if (!wetAt(p.x, p.y)) continue;
                    let w = 0;
                    for (const dir of [1, -1]) for (let t = 2; t < 300 && wetAt(p.x + nx * t * dir, p.y + ny * t * dir); t += 2) w += 2;
                    widths.push(w);
                }
            }
            expect(widths.length, `${seed}`).toBeGreaterThan(20);
            const sorted = [...widths].sort((x, y) => x - y);
            expect(sorted[0], `${seed}`).toBeGreaterThanOrEqual(2 * RIVER_WATER.least - 16);
            // Not a tube: the widest tenth is well over the narrowest tenth.
            expect(sorted[Math.floor(sorted.length * 0.9)] / sorted[Math.floor(sorted.length * 0.1)], `${seed}`).toBeGreaterThan(1.3);
        }
    });

    it('drawn by the lakes\' own path: one field, the lake look, no record drawn on top', () => {
        const region = sharePlace('mountain', 505);
        const ground = regionGround(region, MAT, { biomes: builtIn });
        expect(ground.rivers).toBeNull();
        const pixels = resolveArtPixels(ground, false);
        expect(pixels.water.bar).toBeUndefined();
        // Every water pixel over the river's samples is the lakes' own word.
        const made = groundOf('mountain', 505);
        const lake = pixels.palette.indexOf('water:lake');
        let river = 0;
        let asLake = 0;
        for (let y = 0; y < pixels.height; y++) {
            for (let x = 0; x < pixels.width; x++) {
                const s = Math.floor(y * 2 / 8) * made.nx + Math.floor(x * 2 / 8);
                if (!made.riverS[s] || !(pixels.water.f[y * pixels.width + x] > 0)) continue;
                river++;
                if (pixels.at[y * pixels.width + x] === lake) asLake++;
            }
        }
        expect(river).toBeGreaterThan(5000);
        expect(asLake).toBe(river);
    }, 60000);
});

describe('⭐ stopped where it enters the sea or a lake', () => {
    it('a course running on into the sea stops a little way in: its run-in and its banks, no further (neutered: laid whole, it runs on)', () => {
        // A course along y = 200 from x = 0 to 1600 over a lattice whose sea is everything past x = 1000.
        const lattice = { nx: 220, ny: 50, step: 8 };
        const c = Array.from({ length: 201 }, (_, k) => ({ x: k * 8, y: 200, h: 30, s: k * 8 }));
        const sea = (p) => (p.x >= 1000 ? 1 : 0);
        const furthest = (wet) => {
            let most = 0;
            for (let p = 0; p < wet.length; p++) if (wet[p]) most = Math.max(most, (p % lattice.nx) * 8 + 4);
            return most;
        };
        const reachK = 1 + RIVER_WATER.width[1] / 2 + RIVER_WATER.octaves.reduce((n, [, a]) => n + a / 2, 0);
        const stopped = layRivers(lattice, MAT, [c], PLAIN, 7, sea);
        expect(furthest(stopped.wet)).toBeLessThanOrEqual(1000 + RIVER_WATER.into + 30 + 30 * reachK + 8);
        expect(furthest(stopped.wet)).toBeGreaterThan(1000 + RIVER_WATER.into);
        expect(furthest(layRivers(lattice, MAT, [c], PLAIN, 7, null).wet)).toBeGreaterThan(1600);
    });

    it('on a Coast a river is cut only where it lay in the sea: what the whole course would add (outside its own islands and banks) lies under the sea', () => {
        const seeds = coastRiverSeeds(160, 77).slice(0, 4);
        expect(seeds.length).toBe(4);
        expect(BIOME_RECIPES.coast.form).toBe(WATER_FORM.SEA);
        for (const seed of seeds) {
            const g = groundOf('coast', seed);
            const codes = decodeFine(sharePlace('coast', seed).terrain.fine).codes;
            const whole = layRivers({ nx: g.nx, ny: g.ny, step: 8 }, MAT, coursesOf(readWater(g.rivers), RIVER_WATER.spacing), RIVER_WATER, g.rivers.salt >>> 0, null).wet;
            let cut = 0;
            let underSea = 0;
            let kept = 0;
            for (let p = 0; p < whole.length; p++) {
                if (g.riverS[p]) kept++;
                if (!whole[p] || g.riverS[p] || g.isle[p]) continue;
                cut++;
                if (codes[p] === FINE.SEA) underSea++;
            }
            expect(cut, `coast ${seed}`).toBeGreaterThan(0);
            expect(kept, `coast ${seed}`).toBeGreaterThan(300);
            expect(underSea / cut, `coast ${seed}`).toBeGreaterThan(0.9);
        }
    }, 120000);

    it('a stretch over the land runs on into the water it meets; one that leaves a lake and comes back to it (over an island) is dropped', () => {
        // A course along x, 0 to 1000, sampled every 10: lake 1 over 200-300 and 500-600, lake 2 over 800-900.
        const c = Array.from({ length: 101 }, (_, k) => ({ x: k * 10, y: 0, h: 20, s: k * 10 }));
        const bodyAt = (p) => (p.x >= 200 && p.x < 300 ? 1 : p.x >= 500 && p.x < 600 ? 1 : p.x >= 800 && p.x < 900 ? 2 : 0);
        const got = stretchesOf(c, bodyAt, 40);
        // 0-190 (its own end, then lake 1), 300-490 lake 1 to lake 1: dropped, 600-790 lake 1 to lake 2, 900-1000 lake 2 to its end.
        expect(got.map(s => [c[s.k].x, c[s.e].x, s.from, s.to])).toEqual([[0, 190, 0, 1], [600, 790, 1, 2], [900, 1000, 2, 0]]);
        // Each runs on 40 units and its half-width into the water it meets, no further, and not off its own end.
        expect(got.map(s => [c[s.a].x, c[s.b].x])).toEqual([[0, 250], [540, 850], [840, 1000]]);
    });
});

describe('⭐ a river\'s character: mouths, a delta at the sea, pools and narrows, now and then an island', () => {
    // A course along y = 240 from x = 0 to 1600 (half-width 30) over a 1760 x 480 lattice, water past x = 1000.
    const lattice = { nx: 220, ny: 60, step: 8 };
    const course = () => Array.from({ length: 201 }, (_, k) => ({ x: k * 8, y: 240, h: 30, s: k * 8 }));
    const water = (p) => (p.x >= 1000 ? 1 : 0);
    /** The laid river's width (wet samples down a column) at x. */
    const widthAt = (wet, x) => {
        const i = Math.floor(x / 8);
        let n = 0;
        for (let j = 0; j < lattice.ny; j++) n += wet[j * lattice.nx + i];
        return n * 8;
    };
    const laidAt = (laid, x) => laid.courses.flat().find(p => Math.abs(p.x - x) < 4);

    it('where it meets a lake it widens over its last stretch, to about 2.25 times; at the sea further and wider, to about 3.3 times', () => {
        const [Lk, Fk] = RIVER_WATER.mouth.lake;
        const [Ls, Fs] = RIVER_WATER.mouth.sea;
        const lake = layRivers(lattice, MAT, [course()], RIVER_WATER, 7, water, () => false);
        const sea = layRivers(lattice, MAT, [course()], RIVER_WATER, 7, water, () => true);
        // The dry point nearest the shore is the widest: 1 + F times; up its stretch it eases back to its own width.
        expect(laidAt(lake, 992).h / 30).toBeCloseTo(1 + Fk * (1 - 0 / Lk) * (1 - 0 / Lk), 1);
        expect(laidAt(sea, 992).h / 30).toBeCloseTo(1 + Fs, 1);
        expect(laidAt(lake, 816).h).toBe(30);
        expect(992 - 816).toBeGreaterThan(Lk);
        expect(992 - 808).toBeLessThan(Ls);
        expect(laidAt(sea, 808).h).toBeGreaterThan(laidAt(lake, 808).h);
        // Drawn: the mouth is far wider than the river upstream, and wider at the sea than at a lake.
        const plain = layRivers(lattice, MAT, [course()], PLAIN, 7, water);
        expect(widthAt(lake.wet, 980)).toBeGreaterThan(1.6 * widthAt(plain.wet, 980));
        expect(widthAt(sea.wet, 980)).toBeGreaterThan(widthAt(lake.wet, 980));
        // Upstream of the mouth and of any pool (none before a fifth of its length) it is the plain river.
        expect(widthAt(lake.wet, 150)).toBe(widthAt(plain.wet, 150));
    });

    it('a small delta at the sea: one or two sand banks in the mouth, long the way the river runs, kept land; none at a lake', () => {
        let seen = 0;
        for (const salt of [1, 2, 3, 4, 5, 6, 7, 8]) {
            const sea = layRivers(lattice, MAT, [course()], RIVER_WATER, salt, water, () => true);
            const banks = sea.banks.filter(b => b.kind === 2);
            expect(banks.length).toBeGreaterThanOrEqual(RIVER_WATER.delta.banks[0]);
            expect(banks.length).toBeLessThanOrEqual(RIVER_WATER.delta.banks[1]);
            for (const b of banks) {
                // In the mouth's stretch, long the way the river runs (its long axis along x).
                expect(b.x).toBeGreaterThan(1000 - RIVER_WATER.mouth.sea[0]);
                expect(b.x).toBeLessThan(1000);
                expect(Math.abs(b.ux)).toBeCloseTo(1, 6);
                expect(b.a).toBeGreaterThan(b.b);
            }
            const kept = sea.dry.reduce((n, v) => n + (v === 2 ? 1 : 0), 0);
            if (kept) seen++;
            for (let p = 0; p < sea.dry.length; p++) if (sea.dry[p]) expect(sea.wet[p]).toBe(0);
            const lake = layRivers(lattice, MAT, [course()], RIVER_WATER, salt, water, () => false);
            expect(lake.banks.filter(b => b.kind === 2)).toEqual([]);
        }
        expect(seen).toBeGreaterThan(5);
    });

    it('a stream joining another river opens in a small fan', () => {
        // A stream from the top edge down to the river along y = 240, ending on it.
        const stream = Array.from({ length: 26 }, (_, k) => ({ x: 600, y: k * 8, h: 14, s: k * 8 }));
        const out = layRivers(lattice, MAT, [course(), stream], RIVER_WATER, 7, () => 0);
        const end = out.courses[1][out.courses[1].length - 1];
        expect(end.h / 14).toBeCloseTo(1 + RIVER_WATER.mouth.join[1], 1);
        expect(out.courses[1][0].h).toBe(14);
    });

    it('pools and narrows along the places\' rivers: the widest tenth about twice the narrowest; a pool now and then, some with an island the river parts round', () => {
        const spreads = [];
        let pools = 0;
        let islands = 0;
        let parted = 0;
        for (const { g } of [...riverPlaces('mountain', 4, 3), ...riverPlaces('meadow', 4, 5)]) {
            const read = readWater(g.rivers);
            const widths = [];
            for (const c of coursesOf(read, RIVER_WATER.spacing)) {
                for (let k = 4; k + 4 < c.length; k += 4) {
                    const p = c[k];
                    if (p.x < 64 || p.y < 64 || p.x > MAT.w - 64 || p.y > MAT.h - 64) continue;
                    const a = c[k - 2];
                    const b = c[k + 2];
                    const l = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)) || 1;
                    const nx = -(b.y - a.y) / l;
                    const ny = (b.x - a.x) / l;
                    const inRiver = (x, y) => {
                        const s = Math.floor(y / 8) * g.nx + Math.floor(x / 8);
                        return g.riverS[s] === 1 || g.isle[s] > 0;
                    };
                    if (!inRiver(p.x, p.y)) continue;
                    let w = 0;
                    for (const dir of [1, -1]) for (let t = 2; t < 400 && inRiver(p.x + nx * t * dir, p.y + ny * t * dir); t += 2) w += 2;
                    widths.push(w);
                }
            }
            const sorted = [...widths].sort((x, y) => x - y);
            spreads.push(sorted[Math.floor(sorted.length * 0.9)] / sorted[Math.floor(sorted.length * 0.1)]);
            // Islands: land the river keeps in its pools, water round them.
            for (let p = 0; p < g.isle.length; p++) {
                if (g.isle[p] !== 1 || g.samples[p] === CODE.WATER) continue;
                islands++;
                const i = p % g.nx;
                const j = (p - i) / g.nx;
                const wet = (di, dj) => g.samples[(j + dj) * g.nx + i + di] === CODE.WATER;
                if (i > 6 && i < g.nx - 7 && j > 6 && j < g.ny - 7 && [[-6, 0], [6, 0], [0, -6], [0, 6]].filter(([di, dj]) => wet(di, dj)).length >= 2) parted++;
            }
            pools += layRivers({ nx: g.nx, ny: g.ny, step: 8 }, MAT, coursesOf(read, RIVER_WATER.spacing), RIVER_WATER, read.salt >>> 0, () => 0).holes.length;
        }
        const mean = spreads.reduce((a, b) => a + b, 0) / spreads.length;
        expect(mean).toBeGreaterThan(1.7);
        expect(pools).toBeGreaterThan(8);
        expect(islands).toBeGreaterThan(0);
        expect(parted / islands).toBeGreaterThan(0.5);
    }, 120000);

    it('the character is laid before the water\'s last fit: places whose rivers widen into the sea keep their water share', () => {
        const ranges = rangesFor('coast');
        let n = 0;
        for (const seed of coastRiverSeeds(240, 91).slice(0, 10)) {
            const g = groundOf('coast', seed);
            const water = 100 * g.counts.water / (g.cols * g.rows);
            expect(water, `coast ${seed}`).toBeGreaterThanOrEqual(ranges.water[0] - 0.5);
            expect(water, `coast ${seed}`).toBeLessThanOrEqual(ranges.water[1] + 0.5);
            expect(g.ok, `coast ${seed}: ${g.fails.join('; ')}`).toBe(true);
            n++;
        }
        expect(n).toBe(10);
    }, 120000);
});

describe('⭐ the water\'s field is measured to the nearest land: no shore runs across a mouth', () => {
    it('where two kinds of water meet, each is as deep as its distance to land; the land reads the same either way', () => {
        // Grass round a lake (columns 2-9) that runs into the sea (columns 10-17), rows 2-7.
        const cols = 20;
        const rows = 10;
        const codes = new Uint8Array(cols * rows).fill(FINE.GRASS);
        for (let j = 2; j < 8; j++) for (let i = 2; i < 18; i++) codes[j * cols + i] = i < 10 ? FINE.LAKE : FINE.SEA;
        const joined = fineWaterField({ cols, rows, cell: 8, codes }, { joined: true });
        const apart = fineWaterField({ cols, rows, cell: 8, codes });
        const at = (i, j) => j * cols + i;
        // At the mouth, three samples from the land: joined it is that deep; apart it was a shore.
        expect(joined.f[at(9, 4)]).toBeCloseTo(3 * 8 - 4, 6);
        expect(apart.f[at(9, 4)]).toBeCloseTo(8 - 4, 6);
        expect(joined.style[at(9, 4)]).toBe(apart.style[at(9, 4)]);
        for (let p = 0; p < codes.length; p++) {
            if (isWet(codes[p])) expect(joined.f[p]).toBeGreaterThanOrEqual(apart.f[p]);
            else expect(joined.f[p]).toBe(apart.f[p]);
        }
    });

    it('a new place\'s ground is drawn with the joined field', () => {
        const region = sharePlace('coast', coastRiverSeeds(160, 77)[0]);
        const ground = regionGround(region, MAT, { biomes: builtIn });
        const fine = decodeFine(region.terrain.fine);
        expect(Array.from(ground.fine.field.f)).toEqual(Array.from(fineWaterField(fine, { joined: true }).f));
    }, 60000);
});

// ---------------------------------------------------------------------------
// Determinism
// ---------------------------------------------------------------------------

describe('⭐ the same place with its river: live, on load and in catch-up', () => {
    it('made again from nothing, bit for bit; Math.random is never asked', () => {
        const print = (g) => hashOf([g.cells, g.samples, g.riverS, g.middles]);
        const first = ['mountain', 'flower_meadow', 'meadow'].map(b => print(groundOf(b, 9091)));
        for (const s of [1, 2, 3, 4, 5]) groundOf('volcano', s);
        const spy = vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('the ground drew from Math.random'); });
        try {
            expect(['mountain', 'flower_meadow', 'meadow'].map(b => print(groundOf(b, 9091)))).toEqual(first);
        } finally {
            spy.mockRestore();
        }
    });

    it('a place with a river settled live, saved and loaded keeps its stored ground exactly; its record makes the same ground again', () => {
        newGame();
        const written = riverCells().slice(0, 3).map(cell => World.writePlace(cell, { cellId: cell.id, save: false }).region);
        expect(written.length).toBe(3);
        expect(written.every(r => decodeFine(r.terrain.fine).codes.some(v => v === FINE.LAKE))).toBe(true);
        const stored = written.map(r => JSON.stringify(r.terrain));
        const data = JSON.parse(GameState.serializeJson());
        const state = migrateState(data.state, data.version);
        expect(validateSaveData({ version: data.version, state }).errors).toEqual([]);
        loadSavedState(state);
        written.forEach((r, k) => expect(JSON.stringify(Atlas.getRegion(r.id).terrain)).toBe(stored[k]));
        for (const r of written) {
            const rec = r.terrain.recipe;
            // Made again on the mat the game lays places on.
            const again = makeGround(recipeOfBiome(rec.biome), rec.ranges, rec.seed, shippedMat());
            expect(again.rivers, rec.biome).toBeTruthy();
            expect(Array.from(again.cells).map(v => ['grass', 'stone', 'water'][v])).toEqual([...r.terrain.cells].map(ch => r.terrain.legend[parseInt(ch, 36)]));
        }
    }, 120000);

    it('catch-up neither moves a place with a river nor what the next settle writes, at any step size', () => {
        const run = (step, ticks) => {
            newGame();
            const [first, second] = riverCells();
            const region = World.writePlace(first, { cellId: first.id, save: false }).region;
            const before = JSON.stringify(region.terrain);
            for (let i = 0; i < ticks; i++) GameLoop.runHandlers(step);
            expect(JSON.stringify(Atlas.getRegion(region.id).terrain)).toBe(before);
            return [before, JSON.stringify(World.writePlace(second, { cellId: second.id, save: false }).region.terrain)];
        };
        expect(run(100, 300)).toEqual(run(1000, 30));
    }, 120000);
});

// ---------------------------------------------------------------------------
// Places settled before
// ---------------------------------------------------------------------------

describe('⭐ a place settled before (ground version 1) keeps its rivers\' record and is drawn as it was', () => {
    it('it loads unchanged, says it is version 1, and is drawn from its record with its bars, its field kind by kind', () => {
        for (const [key, { region: saved }] of Object.entries(V1)) {
            newGame();
            const region = { ...createRegionRecord(`region_v1_${key}`), ...saved, id: `region_v1_${key}`, kind: 'settled' };
            GameState.state.atlas.regions[region.id] = region;
            GameState.state.atlas.activeRegionId = region.id;
            const kept = JSON.stringify(region.terrain);
            const data = JSON.parse(GameState.serializeJson());
            const state = migrateState(data.state, data.version);
            loadSavedState(state);
            const back = Atlas.getRegion(region.id);
            expect(JSON.stringify(back.terrain), key).toBe(kept);
            // How the game tells: the version its recipe says, below the one whose rivers are water.
            expect(back.terrain.recipe.v).toBeLessThan(JOINED_VERSION);
            expect(readWater(back.terrain.rivers).shapes.some(s => s.k === 'river')).toBe(true);
            const ground = regionGround(back, MAT, { biomes: builtIn });
            expect(ground.rivers.shapes.length).toBeGreaterThan(0);
            expect(Array.from(ground.fine.field.f)).toEqual(Array.from(fineWaterField(decodeFine(back.terrain.fine)).f));
            expect(resolveArtPixels(ground, false).water.bar).toBeInstanceOf(Float32Array);
            // Its rules still read its cells.
            expect(GroundRules.groundHere().hasWater).toBe(true);
        }
    }, 60000);

    it('its ground plan is the one the code before built, bit for bit (the transition ground off)', () => {
        for (const [key, { region, plan }] of Object.entries(V1)) {
            setTuning('marginsOn', 0);
            const got = hashOf(buildGroundPlan(regionGround(JSON.parse(JSON.stringify(region)), MAT, { biomes: builtIn })));
            expect(got, key).toBe(plan.off);
        }
    }, 60000);

    it('with the transition ground on, its margins read only the fine map\'s water: its record\'s rivers get no mud of their own now', () => {
        for (const [key, { region, plan }] of Object.entries(V1)) {
            const ground = regionGround(JSON.parse(JSON.stringify(region)), MAT, { biomes: builtIn });
            expect(hashOf(buildGroundPlan(ground)), key).not.toBe(plan.on);
            const words = laidWords(ground);
            const wet = (w) => w.startsWith('water');
            const toFineWater = squaredDistanceOn(ground.cols, ground.rows, (p) => wet(ground.terrains[ground.cells[p]])).map(Math.sqrt);
            const reach = tuning('marginWidth') / ground.cell;
            let mud = 0;
            for (let p = 0; p < words.length; p++) {
                if (words[p] !== MUD_TERRAIN) continue;
                mud++;
                expect(toFineWater[p], `${key} mud at ${p}`).toBeLessThanOrEqual(reach);
            }
            // The record still draws its river with its stamped bars, and no bars are laid as ground.
            expect(words).not.toContain(BAR_SAND_TERRAIN);
            expect(ground.fine.bars).toBeNull();
            if (key === 'mountain') expect(mud).toBeGreaterThan(0);
        }
    }, 60000);
});

describe('⭐ bars as ground on the inside of bends: sand on grass, gravel on rock', () => {
    // A river bending half round a point: in along y = 300 from the left, round a half circle of radius 220 about
    // (700, 520), out to the left again along y = 740.
    const lattice = { nx: 180, ny: 130, step: 8 };
    function bend() {
        const pts = [];
        for (let x = 0; x < 700; x += 8) pts.push({ x, y: 300 });
        for (let a = 0; a <= 180; a += 2) {
            const t = (a - 90) * Math.PI / 180;
            pts.push({ x: 700 + 220 * Math.cos(t), y: 520 + 220 * Math.sin(t) });
        }
        for (let x = 700; x >= 0; x -= 8) pts.push({ x, y: 740 });
        let s = 0;
        return pts.map((p, k) => {
            if (k) s += Math.sqrt((p.x - pts[k - 1].x) ** 2 + (p.y - pts[k - 1].y) ** 2);
            return { ...p, h: 30, s };
        });
    }

    it('on the inside of a bend, out from the bank, broken; none on its outside or along a straight reach (neutered: no turn, no bar)', () => {
        const laid = layRivers(lattice, MAT, [bend()], PLAIN, 11, () => 0);
        const bars = barsOf(lattice, MAT, laid, (p) => !laid.wet[p], PLAIN);
        let inside = 0;
        let outside = 0;
        let straight = 0;
        for (let p = 0; p < bars.length; p++) {
            if (!bars[p]) continue;
            const x = (p % lattice.nx) * 8 + 4;
            const y = Math.floor(p / lattice.nx) * 8 + 4;
            expect(laid.wet[p]).toBe(0);
            const r = Math.sqrt((x - 700) ** 2 + (y - 520) ** 2);
            if (x < 600) straight++;
            else if (r < 220) inside++;
            else outside++;
        }
        expect(inside).toBeGreaterThan(40);
        expect(outside).toBe(0);
        expect(straight).toBe(0);
        // Out from the bank by at most the widest share of the half-width, the noise's most.
        for (let p = 0; p < bars.length; p++) if (bars[p]) expect(-laid.field.f[p]).toBeLessThan(30 * RIVER_WATER.bars.out[1] * 1.55);
        // The guard, neutered: a straight river leaves none.
        const line = Array.from({ length: 180 }, (_, k) => ({ x: k * 8, y: 500, h: 30, s: k * 8 }));
        const flat = layRivers(lattice, MAT, [line], PLAIN, 11, () => 0);
        expect(barsOf(lattice, MAT, flat, (p) => !flat.wet[p], PLAIN)).toBeNull();
    });

    it('a place stores its bars beside its fine map, only on its land, and reads them back whole', () => {
        let withBars = 0;
        for (const [biome, seed] of [['meadow', 18351916], ['mountain', 347044984], ['flower_meadow', 3576916120]]) {
            const made = groundOf(biome, seed);
            const { terrain } = sharePlace(biome, seed);
            if (!made.bars) continue;
            withBars++;
            const back = decodeMask(terrain.bars);
            expect(back.cols).toBe(made.nx);
            expect(back.rows).toBe(made.ny);
            expect(Array.from(back.mask)).toEqual(Array.from(made.bars));
            for (let p = 0; p < made.bars.length; p++) if (made.bars[p]) expect(made.samples[p], `${biome} ${p}`).not.toBe(CODE.WATER);
            // Small: a few hundred bytes.
            expect(terrain.bars.runs.length).toBeLessThan(2000);
        }
        expect(withBars).toBe(3);
        expect(decodeMask(encodeMask(Uint8Array.of(0, 1, 1, 0, 1), 5, 1, 8)).mask).toEqual(Uint8Array.of(0, 1, 1, 0, 1));
        expect(decodeMask(encodeMask(Uint8Array.of(1, 1), 2, 1, 8)).mask).toEqual(Uint8Array.of(1, 1));
        expect(decodeMask({ cell: 8, cols: 2, rows: 1, runs: '1.9' })).toBeNull();
        expect(decodeMask(null)).toBeNull();
    }, 60000);

    it('drawn: sand on grass and on sand, gravel on rock, laid before the mud and reeds, which never cover a bar', () => {
        expect(barOn('meadow')).toBe(BAR_SAND_TERRAIN);
        expect(barOn('forest')).toBe(BAR_SAND_TERRAIN);
        expect(barOn('coast')).toBe(BAR_SAND_TERRAIN);
        expect(barOn('mountain')).toBe(BAR_GRAVEL_TERRAIN);
        expect(barOn('stone')).toBe(BAR_GRAVEL_TERRAIN);
        expect(barOn('lake')).toBeNull();
        expect(barOn('sea')).toBeNull();
        // Grass, a lake and rock: bars along the lake's right shore in the top rows, on grass and on rock.
        const fill = (i, j) => (i < 20 ? 'water:lake' : i >= 26 && j < 8 ? 'stone' : 'grass');
        const ground = fineGroundWith(16, 9, fill, { seed: 3 });
        ground.fine.bars = new Uint8Array(ground.cols * ground.rows);
        for (let j = 0; j < 5; j++) for (let i = 20; i < 30; i++) ground.fine.bars[j * ground.cols + i] = 1;
        ground.fine.bars[5 * ground.cols + 10] = 1;
        const words = laidWords(ground);
        for (let j = 0; j < 5; j++) {
            for (let i = 20; i < 30; i++) expect(words[j * ground.cols + i], `${i},${j}`).toBe(fill(i, j) === 'stone' ? BAR_GRAVEL_TERRAIN : BAR_SAND_TERRAIN);
        }
        // Never on the water, and no mud where a bar lies.
        expect(words[5 * ground.cols + 10]).toBe('water:lake');
        expect(words).toContain(MUD_TERRAIN);
        const plan = buildGroundPlan(ground);
        const lookOf = (w) => plan.looks[plan.palette.indexOf(w)];
        expect(lookOf(BAR_SAND_TERRAIN)).toBe('bar_sand');
        expect(lookOf(BAR_GRAVEL_TERRAIN)).toBe('gravel');
        // Part of the transition ground: the switch off lays none.
        setTuning('marginsOn', 0);
        expect(resolveArtPixels(ground).palette).not.toContain(BAR_SAND_TERRAIN);
    });

    it('a place by shares draws its bars; the stored map and the rules keep their own words', () => {
        const region = sharePlace('meadow', 18351916);
        const stored = JSON.stringify(region.terrain);
        const ground = regionGround(region, MAT, { biomes: builtIn });
        expect(ground.fine.bars).toBeInstanceOf(Uint8Array);
        const plan = buildGroundPlan(ground);
        expect(plan.palette).toContain(BAR_SAND_TERRAIN);
        expect(JSON.stringify(region.terrain)).toBe(stored);
        expect(decodeTerrain(region.terrain).legend).not.toContain(BAR_SAND_TERRAIN);
        expect(getLook('bar_sand')).toBe(MARGIN_LOOKS.bar_sand);
        expect(Object.keys(LOOKS)).not.toContain('bar_sand');
        expect(Object.keys(LOOKS)).not.toContain('gravel');
    }, 60000);
});
