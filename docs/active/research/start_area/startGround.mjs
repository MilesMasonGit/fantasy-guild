// Start area (brief 1230 A1): one candidate's ground, made from its seed and settings alone. Shared by the remake
// check (node) and the picture harness (the browser), so both read exactly the same ground. Nothing here changes the
// game: the water and Stone come from the game's own layout and ground maker as a settled place's do, and the Forest
// edge is a research layer (see `forestEdge`).
import { layout } from '../../../../src/systems/atlas/Layout.js';
import { BIOME_RECIPES } from '../../../../src/config/groundRecipe.js';
import { decodeFine } from '../../../../src/systems/atlas/FineGround.js';
import { decodeTerrain, TERRAIN } from '../../../../src/systems/atlas/TerrainMap.js';
import { noiseLayer } from '../../../../src/systems/atlas/WaterShapes.js';

export const MAT = Object.freeze({ w: 1920, h: 1040 });

/** The ground word the Forest edge is drawn as: a second grass beside the meadow's, drawn in the Forest look. */
export const FOREST_WORD = 'forest_floor';
export const FOREST_LOOK = 'forest';

/**
 * The stored ground of a place made by shares with no Tokens, exactly as `Layout.layout` stores a settled world
 * place's (`terrain`: cells, `fine`, `bars`, `hall`, `recipe`). `recipe` names the biome recipe the shapes are made
 * by; its ranges are that recipe's built-in shares (the world tables author none for the meadow or the forest).
 */
export function storedGround({ recipe, seed }) {
    const shares = BIOME_RECIPES[recipe].shares;
    const summary = { entries: [], ground: { main: 'meadow', terrains: { meadow: TERRAIN.GRASS }, recipe: { biome: recipe, shares, seed } } };
    const laid = layout(summary, { seed, mat: MAT, crowding: { hitboxPct: 100, overlapPct: 0 }, artRadius: () => 64 });
    return laid.terrain;
}

/**
 * The Forest edge over the fine map's samples (1 = Forest), on grass only: a band along one side of the mat,
 * `depth` units deep, its inner edge pushed in and out by up to `wander` units on the game's value noise
 * (`WaterShapes.noiseLayer`: a slow octave of `cells[0]` units read along the side and a finer one of `cells[1]`, salted by `salt`).
 * Water and Stone inside the band stay what they are.
 *
 * ⚠️ Research only: today's ground maker has no second grass, so this is the step phase A2 would add.
 */
export function forestEdge(fine, { side, depth, wander, salt, cells = [320, 110] }) {
    const slow = noiseLayer(salt >>> 0, cells[0]);
    const quick = noiseLayer((salt ^ 0x5a5a5a5a) >>> 0, cells[1]);
    const grass = fine.legend.indexOf(TERRAIN.GRASS);
    const out = new Uint8Array(fine.cols * fine.rows);
    for (let r = 0; r < fine.rows; r++) {
        for (let c = 0; c < fine.cols; c++) {
            const p = r * fine.cols + c;
            if (fine.codes[p] !== grass) continue;
            const x = (c + 0.5) * fine.cell;
            const y = (r + 0.5) * fine.cell;
            const along = side === 'W' || side === 'E' ? y : x;
            const from = side === 'W' ? x : side === 'E' ? MAT.w - x : side === 'N' ? y : MAT.h - y;
            // The slow octave read along the edge only, so the band's depth changes along it and leaves no islands.
            const push = (slow(along, 4096) * 0.72 + quick(x, y) * 0.28) * 2 - 1;
            if (from < depth + wander * push) out[p] = 1;
        }
    }
    return out;
}

/**
 * Each terrain's share of the mat in percent to a tenth, counted on the 32-unit cells every rule reads (as the
 * game counts the 10 % floor): Water and Stone as stored, and the grass split into meadow and Forest by where most
 * of each cell's samples lie.
 */
export function sharesOf(terrain, forest) {
    const map = decodeTerrain(terrain);
    const fine = decodeFine(terrain.fine);
    const per = map.cell / fine.cell;
    const n = map.cells.length;
    const count = { meadow: 0, forest: 0, water: 0, stone: 0 };
    for (let i = 0; i < n; i++) {
        const word = map.legend[map.cells[i]];
        if (word === TERRAIN.WATER) { count.water++; continue; }
        if (word === TERRAIN.STONE) { count.stone++; continue; }
        const c = i % map.cols;
        const r = (i - c) / map.cols;
        let wood = 0;
        let all = 0;
        for (let j = 0; j < per; j++) {
            for (let k = 0; k < per; k++) {
                const fr = r * per + j;
                const fc = c * per + k;
                if (fr >= fine.rows || fc >= fine.cols) continue;
                all++;
                wood += forest[fr * fine.cols + fc];
            }
        }
        if (all && wood * 2 >= all) count.forest++;
        else count.meadow++;
    }
    const pct = (v) => Math.round(1000 * v / n) / 10;
    return { meadow: pct(count.meadow), forest: pct(count.forest), water: pct(count.water), stone: pct(count.stone), grassTotal: pct(count.meadow + count.forest) };
}

/** A candidate's whole ground: the stored record, the Forest mask on its fine samples and its shares. */
export function candidateGround(candidate) {
    const terrain = storedGround(candidate.ground);
    const fine = decodeFine(terrain.fine);
    const forest = candidate.forest ? forestEdge(fine, candidate.forest) : new Uint8Array(fine.cols * fine.rows);
    return { terrain, fine, forest, shares: sharesOf(terrain, forest) };
}
