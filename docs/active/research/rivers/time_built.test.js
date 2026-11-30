// Rivers as built: the cost of a place's ground in Node, through the game's own path, before and after the build.
// On the six places of the research (mats.json): making the place (GroundMaker, cold), the layout's stored map read
// for drawing (regionGround: decode and the water's field), the plan (buildGroundPlan) and the screen pass over flat
// stand-in sheets (as bench/micro's ground bench does). Medians of five rounds, mats interleaved. Also each biome's
// making cost over 30 places (cold).
//     RIVERS_BUILT_OUT=<file.json> npx vitest run --config docs/active/research/rivers/vitest.built.config.mjs
import { test } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { makeGround, rangesOf } from '../../../../src/systems/atlas/GroundMaker.js';
import { budget } from '../../../../src/systems/atlas/Budget.js';
import { layout } from '../../../../src/systems/atlas/Layout.js';
import { regionGround } from '../../../../src/systems/atlas/regionGround.js';
import { mulberry32 } from '../../../../src/systems/atlas/seededRandom.js';
import { BIOME_RECIPES } from '../../../../src/config/groundRecipe.js';
import { BIOME_TERRAIN_DEFAULTS, normaliseBiomeTable } from '../../../../src/config/biomeTerrain.js';
import { buildGroundPlan } from '../../../../src/ui/components/board/terrain/TerrainSurface.js';
import { buildScreenPass, screenGrid } from '../../../../src/ui/components/board/groundScreen.js';

const MAT = { w: 1920, h: 1040 };
const OPTIONS = { mat: MAT, crowding: { hitboxPct: 80, overlapPct: 40 }, artRadius: () => 64 };
const here = (f) => fileURLToPath(new URL(f, import.meta.url));
const median = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
const builtIn = normaliseBiomeTable(undefined).biomes;

const sheet = new Uint8ClampedArray(64 * 64 * 4);
for (let i = 0; i < sheet.length; i += 4) { sheet[i] = (i * 7) & 255; sheet[i + 1] = (i * 3) & 255; sheet[i + 2] = 90; sheet[i + 3] = 255; }
const prop = new Uint8ClampedArray(64 * 64 * 4);
for (let i = 0; i < prop.length; i += 4) { prop[i] = 200; prop[i + 3] = (i / 4) % 3 ? 255 : 0; }

/** A place of `biome` made as a world place is: its row's shares, the real budget and layout. */
function sharePlace(biome, seed) {
    const recipe = { id: `t_${biome}`, kind: 'base', biome, points: 0, nodes: [], shares: BIOME_TERRAIN_DEFAULTS[biome].shares, groundSeed: seed };
    const summary = budget([recipe], { cap: 128 });
    return { seed, ground: summary.ground, terrain: layout(summary, { ...OPTIONS, seed }).terrain };
}

test('the ground of a place, in Node', () => {
    const mats = JSON.parse(readFileSync(here('./mats.json'), 'utf8'));
    const rangesFor = (biome) => rangesOf(BIOME_TERRAIN_DEFAULTS[biome]?.shares || BIOME_RECIPES[biome].shares, BIOME_RECIPES[biome].shares);
    const makeMs = {};
    for (let round = 0; round < 5; round++) {
        for (const m of mats) {
            const t = performance.now();
            makeGround(BIOME_RECIPES[m.biome], rangesFor(m.biome), m.seed >>> 0, MAT);
            (makeMs[m.key] ||= []).push(performance.now() - t);
        }
    }
    const places = Object.fromEntries(mats.map(m => [m.key, sharePlace(m.biome, m.seed >>> 0)]));
    const rows = {};
    for (let round = 0; round < 6; round++) {
        for (const m of mats) {
            // A fresh copy of the stored map each round, so nothing decoded is reused.
            const region = { ...places[m.key], terrain: JSON.parse(JSON.stringify(places[m.key].terrain)) };
            let t = performance.now();
            const ground = regionGround(region, MAT, { biomes: builtIn });
            const prepMs = performance.now() - t;
            t = performance.now();
            const plan = buildGroundPlan(ground);
            const planMs = performance.now() - t;
            t = performance.now();
            buildScreenPass(plan, { mat: MAT, unit: screenGrid(MAT, 4).unit, sheet: () => sheet, prop: () => prop });
            const screenMs = performance.now() - t;
            if (round === 0) continue;
            const row = (rows[m.key] ||= { key: m.key, prepMs: [], planMs: [], screenMs: [], bytes: JSON.stringify(region.terrain).length });
            row.prepMs.push(prepMs);
            row.planMs.push(planMs);
            row.screenMs.push(screenMs);
        }
    }
    const out = { mats: [], biomes: {} };
    for (const m of mats) {
        const r = rows[m.key];
        out.mats.push({ key: m.key, makeMs: median(makeMs[m.key]), prepMs: median(r.prepMs), planMs: median(r.planMs), screenMs: median(r.screenMs), bytes: r.bytes });
    }
    // Each biome's making over 30 places, cold (the memo holds four).
    for (const biome of Object.keys(BIOME_RECIPES)) {
        const next = mulberry32(0x7135 + biome.length);
        const times = [];
        for (let k = 0; k < 30; k++) {
            const seed = Math.floor(next() * 4294967296) >>> 0;
            const t = performance.now();
            makeGround(BIOME_RECIPES[biome], rangesFor(biome), seed, MAT);
            times.push(performance.now() - t);
        }
        out.biomes[biome] = { median: median(times), mean: times.reduce((a, b) => a + b, 0) / times.length };
    }
    for (const r of out.mats) console.log(r.key, `make ${r.makeMs.toFixed(0)} prep ${r.prepMs.toFixed(1)} plan ${r.planMs.toFixed(0)} screen ${r.screenMs.toFixed(0)} ms, ${r.bytes} bytes`);
    for (const [b, v] of Object.entries(out.biomes)) console.log(b, `make median ${v.median.toFixed(0)} mean ${v.mean.toFixed(0)} ms`);
    if (process.env.RIVERS_BUILT_OUT) writeFileSync(process.env.RIVERS_BUILT_OUT, JSON.stringify(out, null, 1));
});
