import { describe, it, expect, vi } from 'vitest';
import { GameState } from '../state/GameState.js';
import { createRegionRecord, validateSaveData } from '../state/StateSchema.js';
import { loadSavedState } from '../systems/core/LoadedState.js';
import { migrateState } from '../systems/core/SaveMigration.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as MatCap from '../systems/board/MatCap.js';
import * as HeroMotion from '../systems/board/HeroMotion.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as Atlas from '../systems/atlas/Atlas.js';
import * as World from '../systems/world/World.js';
import { recipesOfCell } from '../systems/world/cellRegion.js';
import { cellMat, busyHeroes } from '../systems/world/cellMat.js';
import { EXTREME } from '../systems/world/generate.js';
import { budget } from '../systems/atlas/Budget.js';
import { layout, hallSpot, campBand, HALL_CLEARING, RARE_KEEP, CAMP_BAND } from '../systems/atlas/Layout.js';
import { layoutOptions, shippedMat } from '../systems/atlas/layoutInputs.js';
import { makeGround, rangesOf } from '../systems/atlas/GroundMaker.js';
import { decodeTerrain, TERRAIN } from '../systems/atlas/TerrainMap.js';
import { mulberry32 } from '../systems/atlas/seededRandom.js';
import { BIOME_RECIPES, RECIPE, REGION_TOKENS, TOKEN_GAP, WORK_TERRAIN } from '../config/groundRecipe.js';
import { BIOME_TERRAIN_DEFAULTS } from '../config/biomeTerrain.js';
import { worldTables } from '../config/registries/worldTablesRegistry.js';
import { getTokenType, registerTokenTypes, campGroundOf } from '../config/registries/tokenRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import { hallClearOf } from '../ui/components/board/terrain/TerrainSurface.js';
import { holdWholeWorld } from './fixtures/worldQa.js';
import { deepFreeze } from './fixtures/deepFreeze.js';
import { FULL_SWEEPS } from './fixtures/sweeps.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

// A mat takes about 70 ms; under the whole suite's load a test making a few dozen takes many seconds.
vi.setConfig({ testTimeout: 180000 });

/**
 * ⭐ The Hall, nodes and camps on the new ground (brief 990 T3, T-810). The Guild Hall stands on Grass or
 * Stone leaning to the middle, never on a patch of dry land too small to build round, with nothing cleared; what
 * was measured from the mat's centre is measured from where the Hall stands; a place settled before, and a wild
 * odd layout, keep today's Hall.
 */

/** The shipped mat, the places the game lays stand on: 2080 × 1040, 65 × 33 cells. */
const MAT = Object.freeze(shippedMat());
const COLS = MAT.w / 32;
const ROWS = Math.ceil(MAT.h / 32);
const MID = Object.freeze({ x: MAT.w / 2, y: MAT.h / 2 });
const SEED = 4242;
/** Places per biome the Hall's sample makes: a few in the suite, 200 with FG_HALL_SAMPLES=200. */
const PER_BIOME = Number(process.env.FG_HALL_SAMPLES) || 16;
const LIVE_BIOMES = ['meadow', 'forest', 'mountain', 'bog', 'coast'];
/** The places of the guard's whole sweep where the unguarded rule lands on a small island today. */
const GUARD_TRIPPED = Object.freeze([
    ['meadow', 73103010], ['meadow', 3799295512], ['bog', 20163471], ['bog', 3300223698], ['bog', 930301160]
]);

const rangesFor = (biome) => rangesOf(BIOME_TERRAIN_DEFAULTS[biome]?.shares || BIOME_RECIPES[biome].shares, BIOME_RECIPES[biome].shares);
const groundOf = (biome, seed) => makeGround(BIOME_RECIPES[biome], rangesFor(biome), seed, MAT);
const seedsOf = (n, salt) => {
    const next = mulberry32(salt);
    return Array.from({ length: n }, () => Math.floor(next() * 4294967296) >>> 0);
};

/** Each dry cell's stretch of dry land (side by side, water apart), its cells and the Tokens 128 apart it takes. */
function dryStretches(cells) {
    const label = new Int32Array(cells.length).fill(-1);
    const stretches = [];
    for (let s = 0; s < cells.length; s++) {
        if (label[s] >= 0 || cells[s] === 2) continue;
        const members = [];
        const stack = [s];
        label[s] = stretches.length;
        while (stack.length) {
            const c = stack.pop();
            members.push(c);
            const i = c % COLS;
            const j = (c - i) / COLS;
            for (const q of [i > 0 ? c - 1 : -1, i < COLS - 1 ? c + 1 : -1, j > 0 ? c - COLS : -1, j < ROWS - 1 ? c + COLS : -1]) {
                if (q >= 0 && label[q] < 0 && cells[q] !== 2) { label[q] = stretches.length; stack.push(q); }
            }
        }
        const gap = TOKEN_GAP / 32;
        const spots = [];
        for (const c of members.sort((a, b) => a - b)) {
            const i = c % COLS;
            const j = (c - i) / COLS;
            if (spots.every(([a, b]) => (a - i) * (a - i) + (b - j) * (b - j) >= gap * gap)) spots.push([i, j]);
        }
        stretches.push({ cells: members.length, tokens: spots.length });
    }
    return { label, stretches };
}

const roomyOf = (cells) => {
    const { label, stretches } = dryStretches(cells);
    return (c) => label[c] >= 0 && stretches[label[c]].cells >= 96 && stretches[label[c]].tokens >= REGION_TOKENS + 1;
};

/** The dry cell with dry neighbours nearest `(tx, ty)` (half mats off the middle), among those `ok` keeps. */
function nearestDry(cells, tx, ty, ok = () => true) {
    const dry = (i, j) => i >= 0 && j >= 0 && i < COLS && j < ROWS && cells[j * COLS + i] !== 2;
    let best = null;
    let score = Infinity;
    for (let j = 1; j < ROWS - 2; j++) {
        for (let i = 1; i < COLS - 1; i++) {
            if (!ok(j * COLS + i)) continue;
            let d = true;
            for (let dj = -1; dj <= 1 && d; dj++) for (let di = -1; di <= 1 && d; di++) d = dry(i + di, j + dj);
            if (!d) continue;
            const ex = ((i + 0.5) * 32 - MID.x) / MID.x - tx;
            const ey = ((j + 0.5) * 32 - MID.y) / MID.y - ty;
            if (ex * ex + ey * ey < score) { score = ex * ex + ey * ey; best = j * COLS + i; }
        }
    }
    return best;
}

const cellOfPoint = (p) => Math.floor(p.y / 32) * COLS + Math.floor(p.x / 32);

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
const hallToken = () => BoardState.tokens().find(t => t.typeId === 'token_guild_hall');

/**
 * Each place's layout with the default options, laid once for every test that only reads it.
 * ⚠️ Shared across tests: every `newGame()` makes the same world from `SEED`, so a cell id lays the same
 * place in each; frozen, so a test that wrote to one would throw rather than change what later tests read.
 */
const defaultLaid = new Map();
function defaultLayoutOf(cell) {
    if (!defaultLaid.has(cell.id)) {
        const summary = summaryOf(cell);
        defaultLaid.set(cell.id, deepFreeze(layout(summary, layoutOptions(summary, cell.seed >>> 0))));
    }
    return defaultLaid.get(cell.id);
}

// ---------------------------------------------------------------------------
// The Hall roams
// ---------------------------------------------------------------------------

describe('⭐ the Guild Hall roams: on Grass or Stone, leaning to the middle, never on a patch too small to build round', () => {
    it(`${PER_BIOME} places a biome: dry with dry neighbours, nearest its aim within 60 % of the half mat, its stretch of dry land taking it and six Tokens`, () => {
        const all = [];
        for (const biome of Object.keys(BIOME_RECIPES)) {
            const n = LIVE_BIOMES.includes(biome) ? PER_BIOME : Math.max(4, Math.round(PER_BIOME / 4));
            for (const seed of seedsOf(n, 0x4a11 + biome.length)) {
                const g = groundOf(biome, seed);
                const { hall } = g;
                const roomy = roomyOf(g.cells);
                const c = cellOfPoint(hall);
                expect(['grass', 'stone'], `${biome} ${seed}`).toContain(hall.on);
                for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) expect(g.cells[c + dj * COLS + di], `${biome} ${seed}`).not.toBe(2);
                expect(roomy(c), `${biome} ${seed}: the Hall's dry land is too small to build round`).toBe(true);
                // The aim: the mean of two draws each way, so within the wander.
                const [tx, ty] = hall.aim;
                expect(Math.abs(tx)).toBeLessThanOrEqual(RECIPE.hall.wander);
                expect(Math.abs(ty)).toBeLessThanOrEqual(RECIPE.hall.wander);
                // The Hall is the roomy dry cell nearest its aim, found again from the cells alone.
                expect(nearestDry(g.cells, tx, ty, roomy), `${biome} ${seed}`).toBe(c);
                all.push({ ex: (hall.x - MAT.w / 2) / (MAT.w / 2), ey: (hall.y - MAT.h / 2) / (MAT.h / 2) });
            }
        }
        // Leaning to the middle, not pinned to it: each way a bell's spread (the mean of two draws puts about 56 % of
        // aims within a third of the wander and 11 % in its last third), most near the middle and some well out.
        const each = all.flatMap(p => [Math.abs(p.ex), Math.abs(p.ey)]);
        const near = each.filter(v => v <= RECIPE.hall.wander / 3).length;
        const far = each.filter(v => v > 2 * RECIPE.hall.wander / 3).length;
        expect(near).toBeGreaterThan(3 * far);
        expect(far / each.length).toBeGreaterThan(0.04);
        const d = all.map(p => Math.max(Math.abs(p.ex), Math.abs(p.ey)));
        // Off the middle by more than a Token's width in most places; beyond the wander only where no roomy dry cell lies nearer.
        expect(all.filter(p => Math.abs(p.ex) * MID.x > 64 || Math.abs(p.ey) * MID.y > 64).length / all.length).toBeGreaterThan(0.6);
        expect(d.filter(v => v > RECIPE.hall.wander + 0.07).length / d.length).toBeLessThan(0.03);
    });

    it('⭐ the guard, neutered: the aim\'s nearest dry cell alone would put the Hall on an island too small for six Tokens', () => {
        // Seeds the measurement found (200 places a biome): the unguarded rule lands on a small island there.
        // The everyday run makes only the places of the whole sweep (120 a biome, FG_FULL_SWEEPS=1) where it does today.
        const places = FULL_SWEEPS
            ? ['meadow', 'bog'].flatMap(biome => seedsOf(120, 0xabc + biome.length).map(seed => [biome, seed]))
            : GUARD_TRIPPED;
        let caught = 0;
        for (const [biome, seed] of places) {
            const g = groundOf(biome, seed);
            const roomy = roomyOf(g.cells);
            const unguarded = nearestDry(g.cells, g.hall.aim[0], g.hall.aim[1]);
            if (unguarded !== null && !roomy(unguarded)) {
                caught++;
                expect(roomy(cellOfPoint(g.hall))).toBe(true);
                expect(cellOfPoint(g.hall)).not.toBe(unguarded);
            }
        }
        expect(caught).toBeGreaterThan(0);
    });

    it('nothing is cleared round it: a ground by shares keeps its cells where the Hall stands, and its picture clears no ring', () => {
        newGame();
        for (const cell of strictCells().slice(0, 6)) {
            const summary = summaryOf(cell);
            const laid = defaultLayoutOf(cell);
            const made = makeGround(BIOME_RECIPES[summary.ground.recipe.biome], rangesOf(summary.ground.recipe.shares, BIOME_RECIPES[summary.ground.recipe.biome].shares), summary.ground.recipe.seed, MAT);
            const map = decodeTerrain(laid.terrain);
            const word = ['grass', 'stone', 'water'];
            expect([...map.cells].map(v => map.legend[v])).toEqual(Array.from(made.cells, v => word[v]));
            expect(laid.hall).toMatchObject(laid.terrain.hall);
            expect(hallClearOf({ hall: laid.terrain.hall, mat: MAT })).toBeNull();
        }
        // A ground with no Hall spot of its own (the Starter Camp, a place settled before) keeps the drawn lakes off the middle.
        expect(hallClearOf({ hall: null, mat: MAT })).toEqual({ x: MID.x / 2, y: MID.y / 2, r: HALL_CLEARING / 2 });
    });

    it('a wild odd layout, a dev map and a place settled before keep today\'s Hall at the middle', () => {
        newGame();
        const odd = world().cells.find(c => c.extreme?.kind === EXTREME.LAYOUT);
        const summary = summaryOf(odd);
        const laid = layout(summary, layoutOptions(summary, odd.seed >>> 0));
        expect(laid.hall).toMatchObject(hallSpot(MAT));
        expect(laid.terrain.hall).toBeUndefined();
        const bare = layout([{ typeId: 'token_oak_tree', role: 'node', count: 6 }], layoutOptions([], 9));
        expect(bare.hall).toMatchObject(hallSpot(MAT));
        // A place settled before T3 with its Hall stored at the middle (T2's rule: the middle when it and the cells
        // round it are dry, its Tokens laid round that ring): travel lands it there, the map untouched.
        const dryMiddle = (terrain) => {
            const map = decodeTerrain(terrain);
            const [mc, mr] = [Math.floor(MID.x / 32), Math.floor(MID.y / 32)];
            for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if (map.legend[map.cells[(mr + dj) * COLS + mc + di]] === TERRAIN.WATER) return false;
            return true;
        };
        const cellT2 = strictCells().find(c => { const s = summaryOf(c); return dryMiddle(layout(s, layoutOptions(s, c.seed >>> 0)).terrain); });
        const t2 = World.writePlace(cellT2, { cellId: cellT2.id, save: false }).region;
        t2.terrain.hall = { ...MID };
        for (const [id, t] of Object.entries(t2.board.tokens)) {
            if ((t.x - MID.x) * (t.x - MID.x) + (t.y - MID.y) * (t.y - MID.y) < (HALL_CLEARING + 64) * (HALL_CLEARING + 64)) delete t2.board.tokens[id];
        }
        const kept = JSON.stringify(t2.terrain);
        const data = JSON.parse(GameState.serializeJson());
        const state = migrateState(data.state, data.version);
        expect(validateSaveData({ version: data.version, state }).errors).toEqual([]);
        loadSavedState(state);
        expect(JSON.stringify(Atlas.getRegion(t2.id).terrain)).toBe(kept);
        Atlas.travel(t2.id, { save: false });
        expect({ x: hallToken().x, y: hallToken().y }).toEqual(MID);
        // A place settled before the shares (no Hall spot stored) lands it at the middle.
        const old = createRegionRecord('region_before');
        old.kind = 'settled';
        GameState.state.atlas.regions[old.id] = old;
        Atlas.travel(old.id, { save: false });
        expect({ x: hallToken().x, y: hallToken().y }).toEqual(hallSpot(MAT));
    });
});

// ---------------------------------------------------------------------------
// What was measured from the centre
// ---------------------------------------------------------------------------

describe('⭐ what was measured from the middle is measured from where the Hall stands', () => {
    it('the band "further out" is from the Hall: today\'s numbers with the Hall at the middle', () => {
        const mid = MID;
        for (const p of [{ x: 100, y: 500 }, { x: 1800, y: 80 }, { x: MID.x, y: 1000 }, { x: 700, y: 300 }]) {
            expect(campBand(p, 64, MAT, mid)).toBe(campBand(p, 64, MAT));
        }
        const hall = { x: 400, y: 300 };
        // At the Hall 0, touching the mat's edge 1, on either side of it however near the edge it stands.
        expect(campBand(hall, 64, MAT, hall)).toBe(0);
        expect(campBand({ x: 64, y: 300 }, 64, MAT, hall)).toBeCloseTo(1, 9);
        expect(campBand({ x: MAT.w - 64, y: 300 }, 64, MAT, hall)).toBeCloseTo(1, 9);
        expect(campBand({ x: 400, y: MAT.h - 64 }, 64, MAT, hall)).toBeCloseTo(1, 9);
        expect(campBand({ x: 1100, y: 300 }, 64, MAT, hall)).toBeCloseTo(700 / (MAT.w - 400 - 64), 9);
    });

    it('on places by shares a rare node stands far out from its Hall, and nothing stands in the Hall\'s ring', () => {
        newGame();
        let rare = 0;
        for (const cell of strictCells().slice(0, 16)) {
            const laid = defaultLayoutOf(cell);
            const hall = laid.terrain.hall;
            const counts = new Map();
            for (const n of laid.nodes) counts.set(n.typeId, (counts.get(n.typeId) || 0) + 1);
            const most = Math.max(...[...counts.values()]);
            for (const n of laid.nodes) {
                const d = Math.sqrt((n.x - hall.x) * (n.x - hall.x) + (n.y - hall.y) * (n.y - hall.y));
                expect(d, `${cell.id} ${n.typeId}`).toBeGreaterThanOrEqual(HALL_CLEARING);
                if (n.role === 'node' && counts.get(n.typeId) <= 2 && most > 2) {
                    rare++;
                    // Kept out by the band from the Hall, or given way to its own ground (it stands then where that is).
                    const band = campBand(n, 64, MAT, hall);
                    if (band < RARE_KEEP) expect(skillOf(n.typeId), `${cell.id} ${n.typeId} at ${band}`).toBeTruthy();
                }
            }
        }
        expect(rare).toBeGreaterThan(0);
    });

    it('travel lands the Hall at its stored spot and the heroes walk in below it', () => {
        newGame();
        const cell = strictCells().find(c => {
            const s = summaryOf(c);
            const h = layout(s, layoutOptions(s, c.seed >>> 0)).terrain.hall;
            return Math.abs(h.x - MID.x) > 200;
        });
        const region = World.writePlace(cell, { cellId: cell.id, save: false }).region;
        Atlas.travel(region.id, { save: false });
        const hall = hallToken();
        expect({ x: hall.x, y: hall.y }).toEqual(region.terrain.hall);
        expect(HeroMotion.walkInPoint().x).toBe(hall.x);
    });
});

// ---------------------------------------------------------------------------
// Nodes on their own terrain
// ---------------------------------------------------------------------------

/** The terrain word of the cell under a placed Token. */
const wordUnder = (laid) => {
    const map = decodeTerrain(laid.terrain);
    return (p) => map.legend[map.cells[Math.floor(p.y / 32) * COLS + Math.floor(p.x / 32)]];
};

describe('⭐ each natural node on its own terrain, any dry ground when it is squeezed out, never dropped', () => {
    it('the five kinds of place: veins and stone nodes on Stone; trees, crops and herbs on Grass; none unplaced', () => {
        newGame();
        const tally = {};
        for (const cell of strictCells().slice(0, 30)) {
            const laid = defaultLayoutOf(cell);
            expect(laid.unplaced, cell.id).toEqual([]);
            const under = wordUnder(laid);
            for (const n of laid.nodes) {
                const own = WORK_TERRAIN[skillOf(n.typeId)];
                if (n.role !== 'node' || !own) continue;
                const t = tally[own] || (tally[own] = { n: 0, on: 0 });
                t.n++;
                if (under(n) === own) t.on++;
            }
        }
        expect(tally.stone.n).toBeGreaterThan(40);
        expect(tally.grass.n).toBeGreaterThan(100);
        expect(tally.stone.on / tally.stone.n).toBeGreaterThan(0.93);
        expect(tally.grass.on / tally.grass.n).toBeGreaterThan(0.95);
    });

    // Rewritten for the rivers as water: the layout's own rock lean still pulls veins towards Stone with the rule
    // neutered, so the share measured on these 16 places sat at 0.476 against a bound of 0.480 before the rivers
    // changed and 0.537 after (5 veins of 82). Measured against the rule itself on the same places instead.
    it('the rule, neutered: with no node terrain, veins stand on Stone far less often than with it, near how often the mat is Stone', () => {
        newGame();
        const tally = { rule: { n: 0, on: 0 }, none: { n: 0, on: 0 } };
        let stoneCells = 0;
        let allCells = 0;
        // 40 places: on 16 the rates wander a few points with the sample (veins neutered 0.49 at 12 steps, 0.60 at 13).
        for (const cell of strictCells().slice(0, 40)) {
            const summary = summaryOf(cell);
            for (const [key, extra] of [['rule', {}], ['none', { nodeTerrain: () => null }]]) {
                const laid = key === 'rule' ? defaultLayoutOf(cell) : layout(summary, { ...layoutOptions(summary, cell.seed >>> 0), ...extra });
                const under = wordUnder(laid);
                for (const v of laid.nodes) {
                    if (WORK_TERRAIN[skillOf(v.typeId)] !== TERRAIN.STONE) continue;
                    tally[key].n++;
                    if (under(v) === TERRAIN.STONE) tally[key].on++;
                }
                if (key === 'rule') continue;
                const map = decodeTerrain(laid.terrain);
                for (const c of map.cells) { allCells++; if (map.legend[c] === TERRAIN.STONE) stoneCells++; }
            }
        }
        const share = (t) => t.on / t.n;
        expect(share(tally.rule)).toBeGreaterThan(0.93);
        expect(share(tally.none)).toBeLessThan(share(tally.rule) - 0.3);
        expect(share(tally.none)).toBeLessThan(stoneCells / allCells + 0.3);
    });

    it('squeezed out: more veins than a meadow\'s Stone holds stand on its Grass, none dropped; a node of no skill stands anywhere', () => {
        newGame();
        const cell = strictCells().find(c => summaryOf(c).ground.recipe?.biome === 'meadow');
        const base = summaryOf(cell);
        const veins = 40;
        const summary = { ...base, entries: [{ typeId: 'token_copper_ore_vein', role: 'node', count: veins, biome: 'meadow' }, { typeId: 'token_wishing_well', role: 'node', count: 3, biome: 'meadow' }] };
        const laid = layout(summary, layoutOptions(summary, 11));
        expect(laid.unplaced).toEqual([]);
        const under = wordUnder(laid);
        const placed = laid.nodes.filter(v => v.typeId === 'token_copper_ore_vein');
        expect(placed).toHaveLength(veins);
        const onStone = placed.filter(v => under(v) === TERRAIN.STONE).length;
        expect(onStone).toBeGreaterThan(8);
        expect(onStone).toBeLessThan(veins);
        // The rest on dry ground: the fallback is any dry ground, never the water.
        for (const v of placed) expect(under(v)).not.toBe(TERRAIN.WATER);
        expect(laid.nodes.filter(v => v.typeId === 'token_wishing_well')).toHaveLength(3);
    });

    it('fish in Water: a node that stands on water keeps to it', () => {
        newGame();
        const cell = strictCells().find(c => summaryOf(c).ground.recipe?.biome === 'coast');
        const base = summaryOf(cell);
        const summary = { ...base, entries: [...base.entries, { typeId: 'token_fish_shoal', role: 'node', count: 4, biome: 'coast' }] };
        const laid = layout(summary, layoutOptions(summary, 5));
        const under = wordUnder(laid);
        const fish = laid.nodes.filter(v => v.typeId === 'token_fish_shoal');
        expect(fish).toHaveLength(4);
        for (const f of fish) expect(under(f)).toBe(TERRAIN.WATER);
    });

    it('a wild odd layout and a dev map place their nodes as before: the terrain rule is read on a ground by shares only', () => {
        newGame();
        const odd = world().cells.find(c => c.extreme?.kind === EXTREME.LAYOUT);
        const summary = summaryOf(odd);
        const opts = layoutOptions(summary, odd.seed >>> 0);
        expect(JSON.stringify(layout(summary, opts))).toBe(JSON.stringify(layout(summary, { ...opts, nodeTerrain: null })));
    });
});

// ---------------------------------------------------------------------------
// Camps in their fitting ground
// ---------------------------------------------------------------------------

/** Whether the cell under `p` is dry and touches water, a diagonal counting (the "Shore" a camp may name). */
const shoreAt = (laid) => {
    const map = decodeTerrain(laid.terrain);
    const wet = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS && map.legend[map.cells[r * COLS + c]] === TERRAIN.WATER;
    return (p) => {
        const c = Math.floor(p.x / 32);
        const r = Math.floor(p.y / 32);
        if (wet(c, r)) return false;
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if ((dr || dc) && wet(c + dc, r + dr)) return true;
        return false;
    };
};

describe('⭐ camps stand in their fitting ground, with no outer band; any dry ground when there is no room', () => {
    it('a camp that fits Stone, Grass or the Shore stands there on every place of the sample', () => {
        newGame();
        // 40 places: on 14 one camp more or less off its ground moves the rate past the bar (Stone 0.93 at 12 steps, 0.89 at 13).
        // Each place is laid for every pass in a row, so its mat is made once (the mats' memo keeps only the last few).
        const passes = [TERRAIN.STONE, TERRAIN.GRASS, 'shore'];
        const tally = new Map(passes.map(ground => [ground, { camps: 0, on: 0 }]));
        // Neutered: a camp that names no ground stands on Stone only about as often as the mat is Stone.
        const neutered = { camps: 0, onStone: 0 };
        for (const cell of strictCells().slice(0, 40)) {
            for (const ground of passes) {
                const summary = summaryOf(cell);
                const laid = layout(summary, { ...layoutOptions(summary, cell.seed >>> 0), campGround: () => [ground] });
                expect(laid.unplaced, cell.id).toEqual([]);
                const under = wordUnder(laid);
                const shore = shoreAt(laid);
                const t = tally.get(ground);
                for (const c of laid.nodes.filter(n => n.role === 'camp')) {
                    t.camps++;
                    if (ground === 'shore' ? shore(c) : under(c) === ground) t.on++;
                }
            }
            const summary = summaryOf(cell);
            const laid = layout(summary, { ...layoutOptions(summary, cell.seed >>> 0), campGround: () => [] });
            const under = wordUnder(laid);
            for (const c of laid.nodes.filter(n => n.role === 'camp')) { neutered.camps++; if (under(c) === TERRAIN.STONE) neutered.onStone++; }
        }
        for (const [ground, { camps, on }] of tally) {
            expect(camps, ground).toBeGreaterThan(10);
            expect(on / camps, ground).toBeGreaterThan(0.9);
        }
        expect(neutered.onStone / neutered.camps).toBeLessThan(0.75);
    });

    it('no outer band: with any dry ground, camps stand where the band would have kept them out, but never in the Hall\'s ring', () => {
        newGame();
        let inside = 0;
        let camps = 0;
        for (const cell of strictCells().slice(0, 20)) {
            const laid = defaultLayoutOf(cell);
            const hall = laid.terrain.hall;
            for (const c of laid.nodes.filter(n => n.role === 'camp')) {
                camps++;
                if (campBand(c, 64, MAT, hall) < CAMP_BAND && campBand(c, 64, MAT) < CAMP_BAND) inside++;
                const d = Math.sqrt((c.x - hall.x) * (c.x - hall.x) + (c.y - hall.y) * (c.y - hall.y));
                expect(d).toBeGreaterThanOrEqual(HALL_CLEARING);
            }
        }
        expect(camps).toBeGreaterThan(10);
        expect(inside).toBeGreaterThan(0);
        // A wild odd layout keeps today's band.
        const odd = world().cells.find(c => c.extreme?.kind === EXTREME.LAYOUT);
        const summary = summaryOf(odd);
        const laid = layout(summary, layoutOptions(summary, odd.seed >>> 0));
        for (const c of laid.nodes.filter(n => n.role === 'camp')) expect(campBand(c, 64, MAT)).toBeGreaterThanOrEqual(CAMP_BAND - 0.15);
    });

    it('squeezed out: more Stone camps than a meadow\'s Stone holds stand on its Grass, none dropped', () => {
        newGame();
        const cell = strictCells().find(c => summaryOf(c).ground.recipe?.biome === 'meadow');
        const base = summaryOf(cell);
        const summary = { ...base, entries: [...base.entries.filter(e => e.role === 'node'), { typeId: 'token_goblin_camp', role: 'camp', count: 12, biome: null }] };
        const laid = layout(summary, { ...layoutOptions(summary, 3), campGround: () => [TERRAIN.STONE] });
        expect(laid.unplaced).toEqual([]);
        const under = wordUnder(laid);
        const camps = laid.nodes.filter(n => n.role === 'camp');
        expect(camps).toHaveLength(12);
        const onStone = camps.filter(c => under(c) === TERRAIN.STONE).length;
        expect(onStone).toBeGreaterThan(2);
        for (const c of camps) expect(under(c)).not.toBe(TERRAIN.WATER);
    });

    it('the game reads each camp\'s own fitting ground from its Token: dry words only, in the chips\' order', () => {
        registerTokenTypes({
            t3_camp: { ...getTokenType('token_goblin_camp'), id: 't3_camp', campGround: ['stone', 'water', 'lava', 'shore'] },
            t3_plain: { ...getTokenType('token_goblin_camp'), id: 't3_plain' }
        });
        expect(campGroundOf('t3_camp')).toEqual(['shore', 'stone']);
        expect(campGroundOf('t3_plain')).toEqual([]);
        expect(campGroundOf('token_nothing_here')).toEqual([]);
        expect(layoutOptions([], 1).campGround('t3_camp')).toEqual(['shore', 'stone']);
    });
});

// ---------------------------------------------------------------------------
// Node counts lean with the shares, the heroes kept busy held
// ---------------------------------------------------------------------------

/** Worlds the lean's sample reads: a few in the suite, 20 with FG_LEAN_WORLDS=20. */
const LEAN_WORLDS = Number(process.env.FG_LEAN_WORLDS) || 5;

/** Every place of every world in the sample, its mat leaned and as the kit gives it, with its rolled shares. */
function leanSample() {
    const out = [];
    for (let w = 0; w < LEAN_WORLDS; w++) {
        resetMatTuning();
        GameState.initNew();
        InventoryManager.init();
        SpriteLayer.init();
        EngineBootstrap.createDefaultGameData();
        World.createWorld({ seed: 1000 + 13 * w });
        holdWholeWorld();
        const tables = worldTables();
        const lookups = { skillOf, hallOrigins: hallOrigins() };
        for (const cell of world().cells.filter(c => c.ring >= 1)) {
            const leaned = cellMat(cell, tables, lookups);
            const kit = cellMat(cell, tables, { ...lookups, lean: false });
            const shares = leaned.shares ? World.placeGround(cell.id) : null;
            out.push({ cell, leaned, kit, shares, tables });
        }
    }
    return out;
}

const tokensOf = (mat, skills) => mat.nodes.filter(n => skills.includes(n.skill)).reduce((s, n) => s + n.count, 0);

describe('⭐ node counts lean with the place\'s rolled shares; the heroes kept busy are held', () => {
    let sample = null;
    const places = () => (sample ??= leanSample());

    it('the heroes a place keeps busy stay within a third of a hero of the kit\'s, a strict ring\'s within 0.3, about none on average', () => {
        let strictMax = 0;
        let allMax = 0;
        let sum = 0;
        let n = 0;
        let changed = 0;
        for (const p of places()) {
            if (!p.shares) continue;
            const off = busyHeroes(p.leaned, p.tables) - busyHeroes(p.kit, p.tables);
            allMax = Math.max(allMax, Math.abs(off));
            if (!p.cell.wild) strictMax = Math.max(strictMax, Math.abs(off));
            sum += off;
            n++;
            if (JSON.stringify(p.leaned.nodes) !== JSON.stringify(p.kit.nodes)) changed++;
        }
        expect(n).toBeGreaterThan(200);
        expect(strictMax).toBeLessThanOrEqual(0.3);
        expect(allMax).toBeLessThanOrEqual(1 / 3 + 1e-9);
        expect(Math.abs(sum / n)).toBeLessThan(0.1);
        // And the lean is real: a fair share of places get a different mix of nodes.
        expect(changed / n).toBeGreaterThan(0.2);
    });

    it('⭐ a stonier place has more veins and fewer trees, crops and herbs; the kit\'s own counts do not move with the ground', () => {
        const byKit = {};
        for (const p of places()) {
            if (!p.shares || p.cell.wild) continue;
            (byKit[p.cell.kit] ||= []).push(p);
        }
        const meanOf = (list, f) => list.reduce((s, p) => s + f(p), 0) / list.length;
        let kits = 0;
        for (const [kit, list] of Object.entries(byKit)) {
            // Kits that give mining work beside the growing skills (the Wetland's comes only with a mining specialty).
            if (!(list[0].tables.kits.find(k => k.id === kit)?.work?.mining > 0)) continue;
            const sorted = list.slice().sort((a, b) => a.shares.stone - b.shares.stone);
            const third = Math.floor(sorted.length / 3);
            const low = sorted.slice(0, third);
            const high = sorted.slice(-third);
            // Against the same place's mat as its kit gives it: more veins where it rolled more Stone, fewer where less.
            const veins = (p) => tokensOf(p.leaned, ['mining']) - tokensOf(p.kit, ['mining']);
            const green = (p) => tokensOf(p.leaned, ['forestry', 'farming', 'alchemy']) - tokensOf(p.kit, ['forestry', 'farming', 'alchemy']);
            expect(meanOf(high, veins), kit).toBeGreaterThan(meanOf(low, veins));
            expect(meanOf(high, green), kit).toBeLessThanOrEqual(meanOf(low, green));
            // Neutered: the kit's mats alone show no such lean (stony and green places alike).
            const raw = (key) => (p) => tokensOf(p[key], ['mining']);
            const leanGap = meanOf(high, raw('leaned')) - meanOf(low, raw('leaned'));
            const kitGap = meanOf(high, raw('kit')) - meanOf(low, raw('kit'));
            expect(leanGap, kit).toBeGreaterThan(kitGap);
            kits++;
        }
        expect(kits).toBeGreaterThanOrEqual(3);
    });

    it('the lean reads the shares the world map\'s dials show; a wild odd layout and a place of no shares do not lean', () => {
        for (const p of places()) {
            if (p.shares) {
                expect(p.leaned.shares).not.toBeNull();
                continue;
            }
            expect(p.leaned).toEqual(p.kit);
        }
        expect(places().some(p => !p.shares)).toBe(true);
        // The leaned work adds up to the kit's: only its split moves.
        for (const p of places().slice(0, 60)) {
            const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
            expect(sum(p.leaned.work)).toBeCloseTo(sum(p.kit.heroes), 9);
        }
    });
});

// ---------------------------------------------------------------------------
// Determinism
// ---------------------------------------------------------------------------

describe('⭐ the same place is made live, on load and in catch-up: its Hall, nodes and camps', () => {
    it('made again from nothing, the same Hall and every Token where it was; Math.random is never asked', () => {
        newGame();
        const cells = strictCells().slice(0, 5);
        const first = cells.map(cell => { const s = summaryOf(cell); return JSON.stringify(layout(s, layoutOptions(s, cell.seed >>> 0))); });
        for (const s of [1, 2, 3, 4, 5]) groundOf('meadow', s);
        const spy = vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('the layout drew from Math.random'); });
        try {
            cells.forEach((cell, k) => {
                const s = summaryOf(cell);
                expect(JSON.stringify(layout(s, layoutOptions(s, cell.seed >>> 0)))).toBe(first[k]);
            });
        } finally {
            spy.mockRestore();
        }
    });

    it('a place settled live, saved and loaded keeps its Hall spot, its board and its ground; catch-up moves none of it', () => {
        const run = (step, ticks) => {
            newGame();
            const [a, b] = strictCells();
            const region = World.writePlace(a, { cellId: a.id, save: false }).region;
            const before = JSON.stringify({ terrain: region.terrain, board: region.board });
            for (let i = 0; i < ticks; i++) GameLoop.runHandlers(step);
            expect(JSON.stringify({ terrain: Atlas.getRegion(region.id).terrain, board: Atlas.getRegion(region.id).board })).toBe(before);
            const data = JSON.parse(GameState.serializeJson());
            loadSavedState(migrateState(data.state, data.version));
            expect(JSON.stringify({ terrain: Atlas.getRegion(region.id).terrain, board: Atlas.getRegion(region.id).board })).toBe(before);
            const next = World.writePlace(b, { cellId: b.id, save: false }).region;
            return [before, JSON.stringify({ terrain: next.terrain, board: next.board })];
        };
        expect(run(100, 200)).toEqual(run(1000, 20));
    });
});
