// Ground round 1, the "today" row: the game's own ground step (Layout.js, main) on the same biomes and seeds as the
// prototype, each biome's row read from data/world.json and rolled as a world place rolls it (cellMat.js).
// Writes JSON (one cell string per mat) to the path given; round1_page.py draws it.
//
//     node docs/active/research/ground_gen/round1_today.mjs <out.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { layout } from '../../../../src/systems/atlas/Layout.js';
import { mulberry32 } from '../../../../src/systems/atlas/seededRandom.js';
import { biomeRowOf, rollBiomeTerrain } from '../../../../src/config/biomeTerrain.js';
// Budget.BIOME_GROUND's base grounds (Budget.js itself loads the Token registry, which needs Vite).
const BIOME_GROUND = { mountain: { terrain: 'rock' }, coast: { terrain: 'sand' }, bog: { terrain: 'grass' }, meadow: { terrain: 'grass' }, forest: { terrain: 'grass' } };
import { matTuningDefault } from '../../../../src/config/matTuning.js';
import { BIOMES, SEEDS, MAT } from './round1_dials.mjs';

const out = process.argv[2];
if (!out) throw new Error('usage: node round1_today.mjs <out.json>');
const world = JSON.parse(readFileSync(new URL('../../../../data/world.json', import.meta.url), 'utf8'));
const crowding = { hitboxPct: matTuningDefault('hitboxPct'), overlapPct: matTuningDefault('overlapPct') };
const result = {};
for (const biome of Object.keys(BIOMES)) {
    const row = biomeRowOf(world.biomes[biome]);
    result[biome] = SEEDS.map((seed) => {
        // A world place rolls its row from its own generator; the prototype's seed stands in for the place's.
        const roll = rollBiomeTerrain(row, mulberry32(seed));
        const base = BIOME_GROUND[biome].terrain;
        const summary = {
            entries: [],
            ground: { main: biome, terrains: { [biome]: base }, water: roll.sea, shore: [], inland: [...row.water], small: {},
                stone: { outcrops: roll.stone, ridge: false } }
        };
        const r = layout(summary, { seed, mat: MAT, crowding, artRadius: () => 64 });
        const t = r.terrain;
        return { seed, cols: t.cols, rows: t.rows, legend: t.legend, cells: t.cells, hall: r.hall, base };
    });
}
writeFileSync(out, JSON.stringify(result));
console.log('today: wrote', out);
