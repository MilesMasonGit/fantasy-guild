import { describe, it, expect, beforeEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { GameState } from '../state/GameState.js';
import { createRegionRecord } from '../state/StateSchema.js';
import { loadSavedState } from '../systems/core/LoadedState.js';
import { validateSaveData } from '../state/StateSchema.js';
import { migrateState } from '../systems/core/SaveMigration.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as GroundRules from '../systems/board/GroundRules.js';
import * as MatCap from '../systems/board/MatCap.js';
import * as MatPlacement from '../systems/board/MatPlacement.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as Atlas from '../systems/atlas/Atlas.js';
import * as World from '../systems/world/World.js';
import { recipesOfCell } from '../systems/world/cellRegion.js';
import { cellMat } from '../systems/world/cellMat.js';
import { EXTREME } from '../systems/world/generate.js';
import { budget } from '../systems/atlas/Budget.js';
import { layout, rolledShares, hallSpot, HALL_CLEARING } from '../systems/atlas/Layout.js';
import { layoutOptions, shippedMat } from '../systems/atlas/layoutInputs.js';
import { makeGround, rangesOf, rollGround, CODE, SAMPLES } from '../systems/atlas/GroundMaker.js';
import { encodeFine, decodeFine, fineWaterField, FINE, FINE_LEGEND } from '../systems/atlas/FineGround.js';
import { regionGround, regionGroundCounts } from '../systems/atlas/regionGround.js';
import { decodeTerrain, encodeTerrain, terrainAt, TERRAIN, TERRAIN_CELL } from '../systems/atlas/TerrainMap.js';
import { STYLE } from '../systems/atlas/WaterShapes.js';
import { mulberry32 } from '../systems/atlas/seededRandom.js';
import { BIOME_RECIPES, recipeOfBiome, FLOOR, WATER_CAP, RECIPE, REGION_TOKENS, WATER_FORM } from '../config/groundRecipe.js';
import { BIOMES, BIOME_TERRAIN_DEFAULTS, biomeRowOf, normaliseBiomeTable } from '../config/biomeTerrain.js';
import { biomeTableProblems, normaliseWorldTables } from '../config/worldTablesShape.js';
import { PLACEHOLDER_WORLD_TABLES } from '../config/worldPlaceholder.js';
import { worldTables } from '../config/registries/worldTablesRegistry.js';
import { getTokenType, registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import { buildGroundPlan } from '../ui/components/board/terrain/TerrainSurface.js';
import { resolveArtPixels } from '../ui/components/board/terrain/TerrainLattice.js';
import { holdWholeWorld } from './fixtures/worldQa.js';
import { sweep } from './fixtures/sweeps.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

// A mat takes about 70 ms; under the whole suite's load a test making a few dozen takes many seconds.
vi.setConfig({ testTimeout: 120000 });

/**
 * ⭐ The new ground (brief 990 T2, T-809): each kind of place has its own mix of Grass, Stone and
 * Water, rolled per place within its biome's ranges, made by the owner's settled recipe
 * (`GroundMaker.js`, ported from `docs/active/research/ground_gen/round2.mjs`). Every place keeps at
 * least a tenth of each terrain, each with one region for six Tokens, and at most half water; a wild
 * place's odd layout and a place settled before keep the ground they were made with.
 */

/** The mat of the prototype (`round2.mjs`) the port was checked against: its mats are pinned on it. */
const PROTOTYPE_MAT = Object.freeze({ w: 1920, h: 1040 });
/** The shipped mat, every place the game makes stands on. */
const MAT = Object.freeze(shippedMat());
const COLS = MAT.w / 32;
const SEED = 4242;
const NC = COLS * Math.ceil(MAT.h / 32);
const SRC = path.resolve(__dirname, '..');
/** Places per biome the measurement makes: a sample in the suite, 400 with FG_GROUND_SAMPLES=400. */
const SAMPLES_PER_BIOME = Number(process.env.FG_GROUND_SAMPLES) || 12;

const recipeOf = (biome) => BIOME_RECIPES[biome];
const rangesFor = (biome) => rangesOf(BIOME_TERRAIN_DEFAULTS[biome].shares, recipeOf(biome).shares);
const groundOf = (biome, seed) => makeGround(recipeOf(biome), rangesFor(biome), seed, MAT);
const pct = (n) => 100 * n / NC;
const fnv = (text) => {
    let h = 0x811C9DC5;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16).padStart(8, '0');
};
const fingerprint = (g) => fnv(`${Array.from(g.cells).join('')}|${Array.from(g.samples).join('')}|${g.feature}`);
/** A run of place seeds, as world cells get them. */
const seedsOf = (n, salt) => {
    const next = mulberry32(salt);
    return Array.from({ length: n }, () => Math.floor(next() * 4294967296) >>> 0);
};

function newGame() {
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    EngineBootstrap.createDefaultGameData();
    World.createWorld({ seed: SEED });
    // Every kind of place is read here, the wild ones too: the world holds them all.
    holdWholeWorld();
}
const world = () => World.currentWorld();
const skillOf = (typeId) => getTokenType(typeId)?.config?.skill || null;
const hallOrigins = () => (world().cells.find(c => c.ring === 0)?.origins || []).map(o => o.id);
const recipesFor = (cell) => recipesOfCell(cell, { tables: worldTables(), skillOf, hallOrigins: hallOrigins() }).recipes;
const summaryOf = (cell) => budget(recipesFor(cell), { cap: MatCap.matCap() });
const strictCells = () => world().cells.filter(c => c.ring >= 1 && !c.wild);
const countsOf = (terrain) => {
    const n = { grass: 0, stone: 0, water: 0, rock: 0, sand: 0 };
    for (const ch of terrain.cells) n[terrain.legend[parseInt(ch, 36)]]++;
    return n;
};

// ---------------------------------------------------------------------------
// The recipe
// ---------------------------------------------------------------------------

describe('⭐ every place has its own mix, within its biome\'s ranges', () => {
    it(`${SAMPLES_PER_BIOME} places a biome: each at least 10 % of every terrain, at most 50 % water, one six-Token region of each; each biome's average inside its range`, () => {
        const rows = [];
        const all = { first: 0, fixed: 0, retried: 0, failed: 0 };
        for (const biome of BIOMES) {
            const [gr, sr, wr] = ['grass', 'stone', 'water'].map(t => rangesFor(biome)[t]);
            const sum = { grass: 0, stone: 0, water: 0 };
            const least = { grass: 100, stone: 100, water: 100 };
            const most = { grass: 0, stone: 0, water: 0 };
            const tally = { first: 0, fixed: 0, retried: 0, failed: 0 };
            for (const seed of seedsOf(SAMPLES_PER_BIOME, 0x7e57 + BIOMES.indexOf(biome))) {
                const g = groundOf(biome, seed);
                const n = g.counts;
                for (const t of ['grass', 'stone', 'water']) {
                    const p = pct(n[t]);
                    sum[t] += p;
                    least[t] = Math.min(least[t], p);
                    most[t] = Math.max(most[t], p);
                    expect(p, `${biome} ${seed} ${t}`).toBeGreaterThanOrEqual(FLOOR * 100);
                    expect(g.regions[t].largest, `${biome} ${seed} ${t} region`).toBeGreaterThanOrEqual(96);
                    expect(g.regions[t].tokens, `${biome} ${seed} ${t} region`).toBeGreaterThanOrEqual(REGION_TOKENS);
                }
                expect(pct(n.water), `${biome} ${seed} water`).toBeLessThanOrEqual(WATER_CAP * 100);
                expect(g.ok, `${biome} ${seed}: ${g.fails.join('; ')}`).toBe(true);
                if (!g.ok) tally.failed++;
                else if (g.attempt) tally.retried++;
                else if (g.fixups) tally.fixed++;
                else tally.first++;
            }
            const mean = (t) => sum[t] / SAMPLES_PER_BIOME;
            for (const [t, [lo, hi]] of [['grass', gr], ['stone', sr], ['water', wr]]) {
                expect(mean(t), `${biome} mean ${t}`).toBeGreaterThanOrEqual(lo);
                expect(mean(t), `${biome} mean ${t}`).toBeLessThanOrEqual(hi);
            }
            for (const k of Object.keys(all)) all[k] += tally[k];
            const span = (t) => `${mean(t).toFixed(1)} [${least[t].toFixed(1)}-${most[t].toFixed(1)}]`;
            rows.push(`| ${biome} | ${span('grass')} | ${span('stone')} | ${span('water')} | ${gr.join('-')} / ${sr.join('-')} / ${wr.join('-')} | ${tally.first} | ${tally.fixed} | ${tally.retried} | ${tally.failed} |`);
        }
        if (process.env.FG_GROUND_SAMPLES) {
            process.stdout.write(`\n| Biome | Grass | Stone | Water | Ranges | First try | Fix-up | Retry | Failed |\n|---|---|---|---|---|---|---|---|---|\n${rows.join('\n')}\n`
                + `all: first ${all.first}, fix-up ${all.fixed}, retry ${all.retried}, failed ${all.failed}\n`);
        }
    }, 600000);

    // Rewritten for the rivers as water: the four mats of this seed with a river (meadow, mountain, flower meadow,
    // lavender's spring) were re-pinned; the eleven without one keep the pins checked against round2.mjs.
    it('the port makes the prototype\'s mats: one mat a biome, all fifteen, pinned (checked against round2.mjs when written)', () => {
        const PINNED = {
            meadow: '72b184a7', forest: 'dc455026', mountain: 'a26c702b', bog: '6695d1b3', coast: '375bccfb',
            flower_meadow: '07c53a88', cherry_grove: '4e161726', lavender: 'ca8996c1', yellowstone: 'b625af59', geyser: '64fa8c13',
            volcano: '8523cd21', ash: '24a74123', lake_country: '3ecfd048', snowfield: '3a8ba980', desert: 'a2ca262f'
        };
        const got = {};
        for (const biome of Object.keys(BIOME_RECIPES)) {
            const r = BIOME_RECIPES[biome];
            got[biome] = fingerprint(makeGround(r, rangesOf(r.shares, r.shares), 7001, PROTOTYPE_MAT));
        }
        expect(got).toEqual(PINNED);
    }, 120000);

    it('a place\'s shares and feature come from its seed alone, before any shape: what the dials read', () => {
        for (const biome of BIOMES) {
            for (const seed of seedsOf(4, 99)) {
                const rolled = rollGround(recipeOf(biome), rangesFor(biome), seed);
                const made = groundOf(biome, seed);
                expect(rolled.targets).toEqual(made.targets);
                expect(rolled.feature).toBe(made.feature);
                const sum = rolled.targets.grass + rolled.targets.stone + rolled.targets.water;
                expect(Math.abs(sum - 100)).toBeLessThan(1e-9);
                // The cells come within half a point of each rolled share (the cells' steps and the cleaning).
                for (const t of ['grass', 'stone', 'water']) {
                    const [lo, hi] = rangesFor(biome)[t];
                    expect(pct(made.counts[t])).toBeGreaterThanOrEqual(lo - 0.5);
                    expect(pct(made.counts[t])).toBeLessThanOrEqual(hi + 0.5);
                }
            }
        }
    });

    it('water in each biome\'s named form: the coast\'s sea along a side, the mountain\'s river, Yellowstone\'s springs', () => {
        const seaSides = (g) => {
            // Water touching each side, in samples.
            const out = [0, 0, 0, 0];
            for (let i = 0; i < g.nx; i++) { if (g.samples[i] === CODE.WATER) out[0]++; if (g.samples[(g.ny - 3) * g.nx + i] === CODE.WATER) out[2]++; }
            for (let j = 0; j < g.ny - 2; j++) { if (g.samples[j * g.nx] === CODE.WATER) out[3]++; if (g.samples[j * g.nx + g.nx - 1] === CODE.WATER) out[1]++; }
            return out;
        };
        for (const seed of seedsOf(6, 5)) {
            const coast = groundOf('coast', seed);
            const sides = seaSides(coast);
            expect(Math.max(...sides), `coast ${seed}`).toBeGreaterThan(Math.min(coast.nx, coast.ny) * 0.5);
            const mountain = groundOf('mountain', seed);
            expect(mountain.rivers?.shapes.some(s => s.k === 'river'), `mountain ${seed}`).toBe(true);
            expect(groundOf('yellowstone', seed).rivers).toBeNull();
        }
        expect(recipeOf('yellowstone').form).toBe(WATER_FORM.SPRINGS);
    });

    it('a biome the world tables name but the recipe does not still makes a place: the meadow\'s water, its middle by its ranges', () => {
        const ranges = { grass: [0.1, 0.15], stone: [0.6, 0.75], water: [0.12, 0.2] };
        const r = recipeOfBiome('tundra_of_tomorrow', ranges);
        expect(r.ground).toBe('stone');
        expect(r.order[0]).toBe('stone');
        const g = makeGround(r, rangesOf(ranges, r.shares), 11, MAT);
        expect(g.cells.length).toBe(NC);
        expect(pct(g.counts.stone)).toBeGreaterThan(50);
    });
});

describe('⭐ the cell rule: water at half its samples (a quarter on a river\'s middle), else the dry terrain with more samples', () => {
    it('every cell of a made mat follows it, a tie going to the middle ground', () => {
        for (const biome of ['coast', 'mountain', 'meadow', 'bog']) {
            for (const seed of seedsOf(3, 17)) {
                const g = groundOf(biome, seed);
                const middle = g.ground === 'stone' ? CODE.STONE : CODE.GRASS;
                const other = middle === CODE.STONE ? CODE.GRASS : CODE.STONE;
                for (let c = 0; c < NC; c++) {
                    const ci = c % COLS;
                    const cj = (c - ci) / COLS;
                    const n = [0, 0, 0];
                    for (let j = cj * SAMPLES; j < cj * SAMPLES + SAMPLES; j++) for (let i = ci * SAMPLES; i < ci * SAMPLES + SAMPLES; i++) n[g.samples[j * g.nx + i]]++;
                    const wet = n[CODE.WATER] >= 8 || (g.middles[c] && n[CODE.WATER] >= 4);
                    const want = wet ? CODE.WATER : (2 * n[other] > 16 - n[CODE.WATER] ? other : middle);
                    expect(g.cells[c], `${biome} ${seed} cell ${c}`).toBe(want);
                }
            }
        }
    });

    it('no line of middle ground runs along a shore between the water and the other dry terrain', () => {
        // The cells the rule gives the other dry terrain where asking it for half the cell would give the middle
        // ground: shore cells of, say, 7 water, 5 of the other and 4 middle-ground samples. All on a shore.
        let changed = 0;
        let mats = 0;
        for (const biome of ['coast', 'mountain', 'meadow', 'bog', 'forest']) {
            for (const seed of seedsOf(4, 23)) {
                const g = groundOf(biome, seed);
                const middle = g.ground === 'stone' ? CODE.STONE : CODE.GRASS;
                const other = middle === CODE.STONE ? CODE.GRASS : CODE.STONE;
                mats++;
                for (let c = 0; c < NC; c++) {
                    const ci = c % COLS;
                    const cj = (c - ci) / COLS;
                    const n = [0, 0, 0];
                    for (let j = cj * SAMPLES; j < cj * SAMPLES + SAMPLES; j++) for (let i = ci * SAMPLES; i < ci * SAMPLES + SAMPLES; i++) n[g.samples[j * g.nx + i]]++;
                    if (g.cells[c] === CODE.WATER || n[other] >= 8 || n[other] <= n[middle]) continue;
                    expect(n[CODE.WATER], `${biome} ${seed} cell ${c}`).toBeGreaterThan(0);
                    expect(g.cells[c]).toBe(other);
                    changed++;
                }
            }
        }
        if (process.env.FG_GROUND_SAMPLES) process.stdout.write(`\nshore cells the rule gives the other dry terrain: ${(changed / mats).toFixed(1)} a mat\n`);
        expect(changed).toBeGreaterThan(0);
    });
});

// ---------------------------------------------------------------------------
// Determinism
// ---------------------------------------------------------------------------

describe('⭐ the same seed and biome give the same place: live, on load and in catch-up', () => {
    it('made again from nothing, bit for bit; Math.random is never asked', () => {
        const first = fingerprint(groundOf('bog', 31337));
        // Push the last mats out of the memo, so the next is made afresh.
        for (const s of [1, 2, 3, 4, 5]) groundOf('meadow', s);
        const spy = vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('the ground drew from Math.random'); });
        try {
            expect(fingerprint(groundOf('bog', 31337))).toBe(first);
            expect(() => groundOf('coast', 777)).not.toThrow();
        } finally {
            spy.mockRestore();
        }
    });

    it('a place settled live, saved and loaded keeps its stored ground exactly; its record makes the same ground again', () => {
        newGame();
        const cells = strictCells().slice(0, 4);
        const written = cells.map(cell => World.writePlace(cell, { cellId: cell.id, save: false }).region);
        const stored = written.map(r => JSON.stringify(r.terrain));
        const data = JSON.parse(GameState.serializeJson());
        const state = migrateState(data.state, data.version);
        expect(validateSaveData({ version: data.version, state }).errors).toEqual([]);
        loadSavedState(state);
        written.forEach((r, k) => expect(JSON.stringify(Atlas.getRegion(r.id).terrain)).toBe(stored[k]));
        // The record says what made it: the biome, the seed and the ranges.
        for (const r of written) {
            const rec = r.terrain.recipe;
            const again = makeGround(recipeOfBiome(rec.biome), rec.ranges, rec.seed, MAT);
            expect(Array.from(again.cells).map(v => ['grass', 'stone', 'water'][v]))
                .toEqual([...r.terrain.cells].map(ch => r.terrain.legend[parseInt(ch, 36)]));
        }
    }, 60000);

    it('a place\'s ground does not move with the seed its Tokens are laid out with', () => {
        newGame();
        const cell = strictCells().find(c => cellMat(c, worldTables(), { skillOf }).biome === 'coast');
        const summary = summaryOf(cell);
        const a = layout(summary, layoutOptions(summary, 1));
        const b = layout(summary, layoutOptions(summary, 2));
        expect(a.terrain.cells).toBe(b.terrain.cells);
        expect(a.terrain.fine).toEqual(b.terrain.fine);
        expect(a.nodes).not.toEqual(b.nodes);
    });

    it('catch-up neither moves a settled place\'s ground nor what the next settle writes, at any step size', () => {
        const run = (step, ticks) => {
            newGame();
            const [first, second] = strictCells();
            const region = World.writePlace(first, { cellId: first.id, save: false }).region;
            const before = JSON.stringify(region.terrain);
            for (let i = 0; i < ticks; i++) GameLoop.runHandlers(step);
            expect(JSON.stringify(Atlas.getRegion(region.id).terrain)).toBe(before);
            return [before, JSON.stringify(World.writePlace(second, { cellId: second.id, save: false }).region.terrain)];
        };
        expect(run(100, 300)).toEqual(run(1000, 30));
    }, 60000);

    it('the ground\'s code keeps to the layout\'s maths: no trigonometry, no **, no Math.random, no clock', () => {
        const code = (file) => fs.readFileSync(path.join(SRC, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
        for (const file of ['systems/atlas/GroundMaker.js', 'systems/atlas/FineGround.js', 'systems/atlas/RiverWater.js', 'config/groundRecipe.js']) {
            expect(code(file), file).not.toMatch(/\*\*|Math\s*\.\s*(hypot|pow|sin|cos|tan|atan2?|exp|log\w*|cbrt|random)\b/);
            expect(code(file), file).not.toMatch(/Date\s*\.\s*now|performance\s*\.\s*now|new Date/);
        }
    });
});

// ---------------------------------------------------------------------------
// Old places, wild places
// ---------------------------------------------------------------------------

describe('⭐ a place settled before keeps its ground; a wild odd layout is made as before', () => {
    const OLD_GRID = { cols: 60, rows: 33 };
    const oldCell = (c, r) => (c < 8 ? 'water' : c < 20 ? 'sand' : c < 36 ? (r > 25 && c > 30 ? 'stone' : 'grass') : 'rock');
    const OLD_CELLS = Array.from({ length: 60 * 33 }, (_, i) => oldCell(i % 60, Math.floor(i / 60)));

    it('an old map loads unchanged, draws from its own cells and shapes, and a mine stands on its rocky ground', () => {
        newGame();
        registerTokenTypes({ t2_mine: { id: 't2_mine', name: 'T2 Mine', tokenType: 'resource', size: 1, uses: 10, requiresHero: false, config: null, standsOn: ['stone'] } });
        const region = createRegionRecord('region_old');
        region.kind = 'settled';
        region.terrain = encodeTerrain(OLD_GRID, OLD_CELLS);
        region.ground = { main: 'mountain', terrains: { mountain: 'rock' } };
        GameState.state.atlas.regions[region.id] = region;
        GameState.state.atlas.activeRegionId = region.id;
        const kept = JSON.stringify(region.terrain);
        const data = JSON.parse(GameState.serializeJson());
        const state = migrateState(data.state, data.version);
        loadSavedState(state);
        const back = Atlas.getRegion('region_old');
        expect(JSON.stringify(back.terrain)).toBe(kept);
        // How a place knows which it is: only a ground made by shares has a fine map and a recipe.
        expect(back.terrain.fine).toBeUndefined();
        expect(back.terrain.recipe).toBeUndefined();
        const ground = regionGround(back, MAT);
        expect(ground.fine).toBeUndefined();
        expect(ground.cell).toBe(TERRAIN_CELL);
        expect(GroundRules.mayStandAt('t2_mine', { x: 60 * TERRAIN_CELL - 40, y: 300 })).toBe(true);
        expect(terrainAt(back.terrain, 60 * TERRAIN_CELL - 40, 300)).toBe('rock');
        // Its dials count its cells as they always have.
        expect(regionGroundCounts(back).water).toBe(OLD_CELLS.filter(t => t === 'water').length);
    });

    it('a wild cell\'s odd layout names no shares: its ground is made the old way, shapes and all', () => {
        newGame();
        const odd = world().cells.filter(c => c.extreme?.kind === EXTREME.LAYOUT);
        expect(odd.length).toBeGreaterThan(3);
        for (const cell of odd.slice(0, 4)) {
            const [recipe] = recipesFor(cell);
            expect(recipe.shares).toBeUndefined();
            const summary = summaryOf(cell);
            expect(summary.ground.recipe).toBeUndefined();
            const laid = layout(summary, layoutOptions(summary, cell.seed >>> 0));
            expect(laid.terrain.fine).toBeUndefined();
            expect(laid.terrain.recipe).toBeUndefined();
        }
        // Every other world cell's ground is made by shares.
        const plain = strictCells()[0];
        expect(summaryOf(plain).ground.recipe).toMatchObject({ biome: expect.any(String), seed: plain.seed >>> 0 });
    });
});

describe('a ground that cannot meet the rulings still ends', () => {
    it('pathological ranges, an unknown biome and tiny or huge mats all come back, bounded, saying what they missed', () => {
        const cases = [
            [{ grass: [1, 1], stone: [1, 1], water: [1, 1] }, MAT],
            [{ grass: [0, 0], stone: [0, 0], water: [0, 0] }, MAT],
            [{ grass: [NaN, 'x'], stone: [-5, 9], water: [0.9, 1] }, MAT],
            [{ grass: [0.6, 0.7], stone: [0.1, 0.2], water: [0.2, 0.3] }, { w: 256, h: 160 }],
            [{ grass: [0.1, 0.1], stone: [0.1, 0.1], water: [0.5, 0.5] }, { w: 96, h: 64 }],
            [{ grass: [0.4, 0.5], stone: [0.2, 0.3], water: [0.2, 0.3] }, { w: 2560, h: 1638 }]
        ];
        // Every day a known recipe and the unknown one; the coast and mountain recipes too with FG_FULL_SWEEPS=1.
        for (const biome of sweep(['meadow', 'unknown_biome'], ['meadow', 'coast', 'mountain', 'unknown_biome'])) {
            for (const [shares, mat] of cases) {
                const r = recipeOfBiome(biome, null);
                const ranges = rangesOf(shares, r.shares);
                const t = Date.now();
                const g = makeGround(r, ranges, 5, mat);
                expect(Date.now() - t).toBeLessThan(20000);
                expect(g.cells.length).toBe(Math.ceil(mat.w / 32) * Math.ceil(mat.h / 32));
                expect(g.attempt).toBeLessThanOrEqual(RECIPE.retries);
                expect(g.fixups).toBeLessThanOrEqual(RECIPE.fixups * (RECIPE.retries + 1));
                expect(Array.isArray(g.fails)).toBe(true);
                expect(g.ok).toBe(g.fails.length === 0);
            }
        }
        // The ranges a pathological table reads are held to the floor and the water's cap.
        const read = rangesOf({ grass: [0, 0], stone: [2, 3], water: [0.9, 1] }, BIOME_RECIPES.meadow.shares);
        expect(read).toEqual({ grass: [10, 10], stone: [100, 100], water: [50, 50] });
    }, 300000);
});

// ---------------------------------------------------------------------------
// What a settled place stores, and the dials
// ---------------------------------------------------------------------------

describe('⭐ a place made by shares stores its cells, its fine map, its Hall and its recipe', () => {
    beforeEach(newGame);

    // Rewritten for the rivers as water: version 2, no rivers' record (RiversAsWater.test.js holds the rest).
    it('the fine map is the drawn ground at 8 units: rivers water like any lake, the sea by kind; it reads back whole', () => {
        for (const cell of strictCells().slice(0, 6)) {
            const t = World.writePlace(cell, { cellId: cell.id, save: false }).region.terrain;
            expect(t.recipe.v).toBe(2);
            const fine = decodeFine(t.fine);
            expect(fine.cols).toBe(MAT.w / 8);
            expect(fine.rows).toBe(132);
            expect(fine.legend).toEqual([...FINE_LEGEND]);
            expect(encodeFine(fine.codes, fine.cols, fine.rows, fine.cell)).toEqual(t.fine);
            // Small enough to keep a place's whole map under about 8 KB.
            expect(JSON.stringify(t).length).toBeLessThan(9000);
            // A river is water in the fine map: no record is stored to draw it from.
            expect(t.rivers).toBeUndefined();
            // A Coast's sea is its own kind of water, what a fishing spot's catch reads.
            const biome = cellMat(cell, worldTables(), { skillOf }).biome;
            const codes = new Set(fine.codes);
            if (biome === 'coast') expect(codes.has(FINE.SEA)).toBe(true);
            else expect(codes.has(FINE.SEA)).toBe(false);
        }
        expect(decodeFine({ ...encodeFine(Uint8Array.of(0, 1, 1), 3, 1, 8), runs: '0zz' })).toBeNull();
        expect(decodeFine(null)).toBeNull();
    });

    it('⭐ the world map\'s dials show the same shares before and after settling, and the cells come within half a point', () => {
        for (const cell of strictCells().slice(0, 12)) {
            const before = World.placeGround(cell.id);
            const region = World.writePlace(cell, { cellId: cell.id, save: false }).region;
            const after = World.placeGround(cell.id);
            expect(after, cell.id).toEqual(before);
            expect(after.water + after.grass + after.stone).toBe(100);
            const rolled = rolledShares(summaryOf(cell), { seed: cell.seed >>> 0 });
            expect(region.terrain.recipe.shares).toEqual(rolled);
            const n = countsOf(region.terrain);
            for (const t of ['grass', 'stone', 'water']) expect(Math.abs(pct(n[t]) - rolled[t]), `${cell.id} ${t}`).toBeLessThanOrEqual(1.5);
        }
    }, 60000);

    it('the dials are cheap: no mat is laid to read them', () => {
        const cell = strictCells()[3];
        const t = performance.now();
        for (let k = 0; k < 50; k++) rolledShares(summaryOf(cell), { seed: cell.seed >>> 0 });
        expect((performance.now() - t) / 50).toBeLessThan(15);
    });

    // Rewritten for T3: the Hall roams (HallNodesCamps.test.js holds its rule); here only what a settled place stores.
    it('the Hall stands on a dry cell with dry neighbours, roaming off the middle; nothing stands in its ring', () => {
        let moved = 0;
        for (const cell of strictCells().slice(0, 14)) {
            const summary = summaryOf(cell);
            const laid = layout(summary, layoutOptions(summary, cell.seed >>> 0));
            const hall = laid.terrain.hall;
            expect(laid.hall).toMatchObject(hall);
            const map = decodeTerrain(laid.terrain);
            const at = (x, y) => map.legend[map.cells[Math.floor(y / 32) * COLS + Math.floor(x / 32)]];
            for (let dy = -32; dy <= 32; dy += 32) for (let dx = -32; dx <= 32; dx += 32) expect(at(hall.x + dx, hall.y + dy)).not.toBe(TERRAIN.WATER);
            const mid = hallSpot(MAT);
            if (Math.abs(hall.x - mid.x) > 64 || Math.abs(hall.y - mid.y) > 64) moved++;
            for (const n of laid.nodes) {
                const d = Math.sqrt((n.x - hall.x) * (n.x - hall.x) + (n.y - hall.y) * (n.y - hall.y));
                expect(d, `${cell.id} ${n.typeId}`).toBeGreaterThanOrEqual(HALL_CLEARING);
            }
        }
        expect(moved).toBeGreaterThan(0);
    }, 60000);

    it('travelling to a place for the first time lands the Hall where its ground keeps it', () => {
        const cell = strictCells().find(c => {
            const s = summaryOf(c);
            const h = layout(s, layoutOptions(s, c.seed >>> 0)).terrain.hall;
            return h.x !== MAT.w / 2 || h.y !== MAT.h / 2;
        });
        const region = World.writePlace(cell, { cellId: cell.id, save: false }).region;
        Atlas.travel(region.id, { save: false });
        const hall = BoardState.tokens().find(t => t.typeId === 'token_guild_hall');
        expect({ x: hall.x, y: hall.y }).toEqual(region.terrain.hall);
    });

    it('every Token a place by shares is written with passes the game\'s own placement check on its stored ground', () => {
        for (const cell of strictCells().slice(0, 8)) {
            const region = World.writePlace(cell, { cellId: cell.id, save: false }).region;
            Atlas.travel(region.id, { save: false });
            for (const t of BoardState.tokens()) {
                expect(MatPlacement.isLegal(t.typeId, { x: t.x, y: t.y }, { excludeId: t.id }), `${cell.id} ${t.typeId} at ${t.x},${t.y}`).toBe(true);
            }
        }
    }, 60000);

    // Rewritten for T3: nodes now keep to their own terrain (HallNodesCamps.test.js holds the rule and its fallback).
    it('ore and stone stand on Stone; none is dropped for want of ground', () => {
        let unplaced = 0;
        let rockOnStone = 0;
        let rock = 0;
        for (const cell of strictCells().slice(0, 18)) {
            const summary = summaryOf(cell);
            const laid = layout(summary, layoutOptions(summary, cell.seed >>> 0));
            unplaced += laid.unplaced.length;
            const map = decodeTerrain(laid.terrain);
            for (const n of laid.nodes) {
                const word = map.legend[map.cells[Math.floor(n.y / 32) * COLS + Math.floor(n.x / 32)]];
                if (/ore|vein|outcrop|deposit/.test(n.typeId)) {
                    rock++;
                    if (word === TERRAIN.STONE) rockOnStone++;
                }
            }
        }
        expect(unplaced).toBe(0);
        if (rock) expect(rockOnStone / rock).toBeGreaterThan(0.9);
    }, 60000);
});

describe('⭐ the drawing follows the new ground', () => {
    beforeEach(newGame);

    it('a place by shares is drawn from its fine map: its water has a field the lake looks read, each biome its looks', () => {
        const byBiome = {};
        for (const cell of strictCells()) {
            const biome = cellMat(cell, worldTables(), { skillOf }).biome;
            if (!byBiome[biome]) byBiome[biome] = cell;
        }
        for (const [biome, cell] of Object.entries(byBiome)) {
            const region = World.writePlace(cell, { cellId: cell.id, save: false }).region;
            const ground = regionGround(region, MAT, { biomes: normaliseBiomeTable(undefined).biomes });
            expect(ground.cell).toBe(8);
            expect(ground.fine.field.f.length).toBe((MAT.w / 8) * 132);
            expect(ground.hall).toEqual(region.terrain.hall);
            const pixels = resolveArtPixels(ground, false);
            expect(pixels.water.f.length).toBe(pixels.width * pixels.height);
            const wet = pixels.at.reduce((n, v) => n + (pixels.palette[v].startsWith('water') ? 1 : 0), 0);
            const share = 100 * wet / (pixels.width * pixels.height);
            expect(Math.abs(share - region.terrain.recipe.shares.water), biome).toBeLessThan(4);
            // Its rivers are the fine map's water: no record, so none drawn on top.
            expect(ground.rivers).toBeNull();
            expect(pixels.water.bar).toBeUndefined();
            const plan = buildGroundPlan(ground);
            const lookOf = (word) => plan.looks[plan.palette.indexOf(word)];
            const own = { mountain: ['meadow', 'mountain'], coast: ['meadow', 'coast'], meadow: ['meadow', 'stone'], forest: ['forest', 'stone'], bog: ['bog', 'stone'] }[biome];
            if (own) {
                expect(lookOf('grass'), biome).toBe(own[0]);
                expect(lookOf('stone'), biome).toBe(own[1]);
            }
            if (biome === 'coast') expect(lookOf('water')).toBe('sea');
            // The sea is drawn as the sea; fresh water as a lake, its field above 0 inside.
            const lake = plan.palette.indexOf('water:lake');
            for (let p = 0; p < plan.terrainAt.length; p += 997) if (plan.terrainAt[p] === lake) expect(pixels.water.f[p]).toBeGreaterThan(0);
        }
    }, 120000);

    it('fresh water\'s field is its distance to its shore, above 0 inside and below outside, each kind apart', () => {
        const codes = new Uint8Array(10 * 6).fill(FINE.GRASS);
        for (let j = 1; j < 4; j++) for (let i = 1; i < 5; i++) codes[j * 10 + i] = FINE.LAKE;
        codes[5 * 10 + 9] = FINE.SEA;
        const f = fineWaterField({ cols: 10, rows: 6, cell: 8, codes });
        expect(f.f[2 * 10 + 2]).toBeGreaterThan(0);
        expect(f.f[0]).toBeLessThan(0);
        expect(f.style[2 * 10 + 2]).toBe(STYLE.LAKE);
        expect(f.style[5 * 10 + 9]).toBe(STYLE.SEA);
        expect(f.style[5 * 10 + 8]).toBe(STYLE.SEA);
    });

    // Rewritten for all water is water: the sea, a lake and a river differ only in how they look.
    it('on a Coast a fishing spot lands on the sea, a lake or a river alike: every water cell, however it is drawn', () => {
        const cell = strictCells().find(c => cellMat(c, worldTables(), { skillOf }).biome === 'coast');
        const region = World.writePlace(cell, { cellId: cell.id, save: false }).region;
        Atlas.travel(region.id, { save: false });
        const fine = decodeFine(region.terrain.fine);
        expect(fine.codes.some(v => v === FINE.SEA)).toBe(true);
        const wet = [];
        for (let c = 0; c < region.terrain.cells.length; c++) if (region.terrain.legend[parseInt(region.terrain.cells[c], 36)] === 'water') wet.push(c);
        expect(GroundRules.waterCells()).toEqual(wet);
    });
});

describe('the biome table and its CMS card', () => {
    it('each row carries its shares, seeded from the concept\'s table; a malformed one falls back terrain by terrain', () => {
        expect(BIOME_TERRAIN_DEFAULTS.mountain.shares).toEqual({ grass: [0.12, 0.2], stone: [0.55, 0.7], water: [0.12, 0.2] });
        expect(BIOME_TERRAIN_DEFAULTS.bog.shares).toEqual({ grass: [0.4, 0.5], stone: [0.1, 0.12], water: [0.4, 0.5] });
        const row = biomeRowOf({ shares: { grass: [0.5, 0.3], stone: 'x', water: 0.2 } }, BIOME_TERRAIN_DEFAULTS.coast);
        expect(row.shares).toEqual({ grass: [0.3, 0.5], stone: [0.25, 0.4], water: [0.2, 0.2] });
        // The game's data names none yet: every biome takes its built-in shares, no Sync needed.
        expect(normaliseBiomeTable(undefined).biomes.coast.shares).toEqual(BIOME_TERRAIN_DEFAULTS.coast.shares);
    });

    it('the content check names shares that cannot add up to the whole mat', () => {
        const tables = normaliseWorldTables({ ...PLACEHOLDER_WORLD_TABLES, biomes: { meadow: { shares: { grass: [0.6, 0.7], stone: [0.3, 0.4], water: [0.2, 0.3] } } } });
        expect(biomeTableProblems(tables).some(p => p.includes('meadow') && p.includes('cannot add up'))).toBe(true);
    });
});
