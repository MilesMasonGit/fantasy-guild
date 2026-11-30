// Rivers research: each option's cost in Node on the same six mats as the pictures (mats.json beside this file):
// making the place (GroundMaker, the same for every option), the option's own river step with its fine map and
// field, the plan (buildGroundPlan) and the screen pass over flat stand-in sheets (as bench/micro's ground bench
// does). Medians of five rounds, the options interleaved mat by mat so they share the machine's state.
//     npx vitest run --config docs/active/research/rivers/vitest.config.mjs
import { test } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { makeGround, rangesOf, CODE } from '../../../../src/systems/atlas/GroundMaker.js';
import { encodeFine } from '../../../../src/systems/atlas/FineGround.js';
import { encodeTerrain, TERRAIN } from '../../../../src/systems/atlas/TerrainMap.js';
import { regionGround } from '../../../../src/systems/atlas/regionGround.js';
import { recipeOfBiome } from '../../../../src/config/groundRecipe.js';
import { buildGroundPlan } from '../../../../src/ui/components/board/terrain/TerrainSurface.js';
import { buildScreenPass, screenGrid } from '../../../../src/ui/components/board/groundScreen.js';
import { optionA, optionB, optionC, optionD, joinedWaterField } from './rivers_lab.js';

const MAT = { w: 1920, h: 1040 };
const OPTIONS = { A: optionA, B: optionB, C: optionC, D: optionD };
const WORD = [TERRAIN.GRASS, TERRAIN.STONE, TERRAIN.WATER];
const here = (f) => fileURLToPath(new URL(f, import.meta.url));
const median = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

const sheet = new Uint8ClampedArray(64 * 64 * 4);
for (let i = 0; i < sheet.length; i += 4) { sheet[i] = (i * 7) & 255; sheet[i + 1] = (i * 3) & 255; sheet[i + 2] = 90; sheet[i + 3] = 255; }
const prop = new Uint8ClampedArray(64 * 64 * 4);
for (let i = 0; i < prop.length; i += 4) { prop[i] = 200; prop[i + 3] = (i / 4) % 3 ? 255 : 0; }

function draw(m, option) {
    const recipe = recipeOfBiome(m.biome);
    const frac = { grass: m.ranges.grass.map(v => v / 100), stone: m.ranges.stone.map(v => v / 100), water: m.ranges.water.map(v => v / 100) };
    const made = makeGround(recipe, rangesOf(frac, recipe.shares), m.seed >>> 0, MAT);
    let t = performance.now();
    const opt = OPTIONS[option](made, recipe, {});
    const terrains = Array.from(made.cells, (c) => WORD[c]);
    const map = encodeTerrain({ cols: made.cols, rows: made.rows }, terrains, null, null);
    map.fine = encodeFine(opt.codes, made.nx, made.ny, made.step);
    map.fine.legend = [...opt.legend];
    if (opt.rivers) map.rivers = opt.rivers;
    map.hall = made.hall ? { x: made.hall.x, y: made.hall.y } : { x: 960, y: 520 };
    const ground = regionGround({ seed: m.seed >>> 0, ground: { main: m.biome, terrains: { [m.biome]: recipe.ground } }, terrain: map }, MAT, { biomes: null });
    if (opt.joined) ground.fine.field = joinedWaterField(made.nx, made.ny, made.step, opt.codes);
    if (opt.handOff) for (let p = 0; p < opt.handOff.length; p++) if (opt.handOff[p]) ground.fine.field.f[p] = -1e6;
    if (opt.legend.includes('gravel')) ground.looks.gravel = 'stone';
    const prepMs = performance.now() - t;
    t = performance.now();
    const plan = buildGroundPlan(ground);
    const planMs = performance.now() - t;
    t = performance.now();
    buildScreenPass(plan, { mat: MAT, unit: screenGrid(MAT, 4).unit, sheet: () => sheet, prop: () => prop });
    const screenMs = performance.now() - t;
    return { prepMs, planMs, screenMs };
}

test('each option on the six mats, in Node', () => {
    const mats = JSON.parse(readFileSync(here('./mats.json'), 'utf8'));
    // Making a place, cold (six mats round a memo of four: every call makes its mat afresh).
    const makeMs = {};
    for (let round = 0; round < 3; round++) {
        for (const m of mats) {
            const recipe = recipeOfBiome(m.biome);
            const frac = { grass: m.ranges.grass.map(v => v / 100), stone: m.ranges.stone.map(v => v / 100), water: m.ranges.water.map(v => v / 100) };
            const t = performance.now();
            makeGround(recipe, rangesOf(frac, recipe.shares), m.seed >>> 0, MAT);
            (makeMs[m.key] ||= []).push(performance.now() - t);
        }
    }
    for (const m of mats) draw(m, 'A');
    const rows = {};
    for (let round = 0; round < 5; round++) {
        for (const m of mats) {
            for (const o of Object.keys(OPTIONS)) {
                const r = draw(m, o);
                const row = (rows[`${m.key}|${o}`] ||= { key: m.key, option: o, prepMs: [], planMs: [], screenMs: [] });
                for (const k of ['prepMs', 'planMs', 'screenMs']) row[k].push(r[k]);
            }
        }
    }
    const out = Object.values(rows).map(r => ({ key: r.key, option: r.option, makeMs: median(makeMs[r.key]), prepMs: median(r.prepMs), planMs: median(r.planMs), screenMs: median(r.screenMs) }));
    for (const r of out) console.log(r.key, r.option, `make ${r.makeMs.toFixed(0)} prep ${r.prepMs.toFixed(1)} plan ${r.planMs.toFixed(0)} screen ${r.screenMs.toFixed(0)} ms`);
    writeFileSync(process.env.RIVERS_NODE_OUT || here('./node_times.json'), JSON.stringify(out, null, 1));
});
