// Rivers research: the game's own ground maker and painters drawing a place with each option's rivers. Nothing here
// changes the game. The place is made by `GroundMaker.makeGround` as a world place is; option A stores it exactly as
// `Layout.shareGround` does and draws it through the game's `regionGround`, `buildGroundPlan` and screen pass, so A is
// the game's own picture (checked against the running game's canvas). B, C and D change only what is stored (the
// fine map, the rivers' record) and, for the joined options, the water's field (`rivers_lab.joinedWaterField`, a
// change of one rule in `FineGround.fineWaterField`).
import { makeGround, rangesOf, CODE } from '/src/systems/atlas/GroundMaker.js';
import { encodeFine } from '/src/systems/atlas/FineGround.js';
import { encodeTerrain, TERRAIN } from '/src/systems/atlas/TerrainMap.js';
import { regionGround } from '/src/systems/atlas/regionGround.js';
import { recipeOfBiome } from '/src/config/groundRecipe.js';
import { buildGroundPlan } from '/src/ui/components/board/terrain/TerrainSurface.js';
import { PLAN_PIXEL_U } from '/src/ui/components/board/terrain/TerrainLattice.js';
import { buildScreenPass, screenGrid, groundPixel } from '/src/ui/components/board/groundScreen.js';
import { groundSheetsReady, loadGroundSheets, onGroundSheetsReady, mutedSheet, drawnSheet } from '/src/ui/components/board/groundSheets.js';
import { sheetPath, propSheetPath } from '/src/config/registries/terrainRegistry.js';
import { resetTuning } from '/src/ui/components/board/terrain/playmatTuning.js';
import { boardScaleAt } from '/src/ui/components/base/TokenSprite.jsx';
import { optionA, optionB, optionC, optionD, joinedWaterField, coursesOf, waterShare, bodyWater } from './rivers_lab.js';

const MAT = { w: 1920, h: 1040 };
const OPTIONS = { A: optionA, B: optionB, C: optionC, D: optionD };
const WORD = [TERRAIN.GRASS, TERRAIN.STONE, TERRAIN.WATER];
const groundSheet = (id) => mutedSheet(sheetPath(id));
const propSheet = (id, asDrawn) => (asDrawn ? drawnSheet(propSheetPath(id)) : mutedSheet(propSheetPath(id)));

/** The place's stored terrain for an option, in `Layout.shareTerrain`'s shape. */
function storedFor(made, opt) {
    const terrains = Array.from(made.cells, (c) => WORD[c]);
    const map = encodeTerrain({ cols: made.cols, rows: made.rows }, terrains, null, null);
    map.fine = encodeFine(opt.codes, made.nx, made.ny, made.step);
    map.fine.legend = [...opt.legend];
    if (opt.rivers) map.rivers = opt.rivers;
    map.hall = made.hall ? { x: made.hall.x, y: made.hall.y } : { x: MAT.w / 2, y: MAT.h / 2 };
    return map;
}

/**
 * The drawn river's shape, measured the same way for every option on the plan (2-unit pixels):
 * - its width along today's course (outside lakes and the sea), bank to bank across the middle line: the spread
 *   from the narrowest tenth to the widest tenth;
 * - how crinkled its shore is against the lakes' and the sea's: the shore's mean distance from itself smoothed over
 *   a 34-unit box (in mat units), along the river (within its width of today's course) and along the other water.
 */
function measure(plan, made) {
    if (!made.rivers) return null;
    const { width, height, palette, terrainAt } = plan;
    const wetId = new Uint8Array(256);
    palette.forEach((id, k) => { if (id === 'water' || id.startsWith('water:')) wetId[k] = 1; });
    const n = width * height;
    const wet = new Uint8Array(n);
    for (let i = 0; i < n; i++) wet[i] = wetId[terrainAt[i]];
    const wetAt = (x, y) => {
        const px = Math.floor(x / PLAN_PIXEL_U);
        const py = Math.floor(y / PLAN_PIXEL_U);
        if (px < 0 || py < 0 || px >= width || py >= height) return -1;
        return wet[py * width + px];
    };
    const body = bodyWater(made);
    // The river's corridor: today's river samples, three samples wider, outside the other water.
    const corridorS = new Uint8Array(made.nx * made.ny);
    for (let p = 0; p < corridorS.length; p++) {
        if (!(made.riverS[p] && !body[p])) continue;
        const i = p % made.nx;
        const j = (p - i) / made.nx;
        for (let dj = -4; dj <= 4; dj++) for (let di = -4; di <= 4; di++) {
            const ii = i + di;
            const jj = j + dj;
            if (ii >= 0 && jj >= 0 && ii < made.nx && jj < made.ny) corridorS[jj * made.nx + ii] = 1;
        }
    }
    const widths = [];
    for (const c of coursesOf(made.rivers, 8)) {
        for (let k = 1; k + 1 < c.length; k += 2) {
            const p = c[k];
            if (p.x < 24 || p.y < 24 || p.x > MAT.w - 24 || p.y > MAT.h - 24) continue;
            const si = Math.min(made.nx - 1, Math.floor(p.x / made.step)) + Math.min(made.ny - 1, Math.floor(p.y / made.step)) * made.nx;
            if (body[si] || wetAt(p.x, p.y) !== 1) continue;
            const a = c[k - 1];
            const b = c[k + 1];
            const l = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)) || 1;
            const nx = -(b.y - a.y) / l;
            const ny = (b.x - a.x) / l;
            const bank = (dir) => {
                for (let t = 1; t < 400; t += 1) if (wetAt(p.x + nx * t * dir, p.y + ny * t * dir) !== 1) return t;
                return null;
            };
            const L = bank(1);
            const R = bank(-1);
            if (L && R) widths.push(L + R);
        }
    }
    // The shore's crinkle: an integral image of the water, each shore pixel's box mean.
    const R = 8;
    const sum = new Float64Array((width + 1) * (height + 1));
    for (let y = 0; y < height; y++) {
        let row = 0;
        for (let x = 0; x < width; x++) {
            row += wet[y * width + x];
            sum[(y + 1) * (width + 1) + x + 1] = sum[y * (width + 1) + x + 1] + row;
        }
    }
    const boxMean = (x, y) => {
        const x0 = Math.max(0, x - R), x1 = Math.min(width, x + R + 1), y0 = Math.max(0, y - R), y1 = Math.min(height, y + R + 1);
        const s = sum[y1 * (width + 1) + x1] - sum[y0 * (width + 1) + x1] - sum[y1 * (width + 1) + x0] + sum[y0 * (width + 1) + x0];
        return s / ((x1 - x0) * (y1 - y0));
    };
    const tally = { river: [0, 0], other: [0, 0] };
    for (let y = R; y < height - R; y++) {
        for (let x = R; x < width - R; x++) {
            const i = y * width + x;
            const si = Math.min(made.ny - 1, Math.floor(y * PLAN_PIXEL_U / made.step)) * made.nx + Math.min(made.nx - 1, Math.floor(x * PLAN_PIXEL_U / made.step));
            const t = corridorS[si] ? tally.river : tally.other;
            const shore = wet[i] !== wet[i + 1] || wet[i] !== wet[i + width];
            if (shore) t[1]++;
            const smooth = boxMean(x, y) > 0.5 ? 1 : 0;
            if (smooth !== wet[i]) t[0]++;
        }
    }
    if (!widths.length) return null;
    const sorted = [...widths].sort((a, b) => a - b);
    const mean = widths.reduce((a, b) => a + b, 0) / widths.length;
    const sd = Math.sqrt(widths.reduce((a, b) => a + (b - mean) * (b - mean), 0) / widths.length);
    return {
        n: widths.length, mean, cv: sd / mean, p10: sorted[Math.floor(widths.length * 0.1)], p90: sorted[Math.floor(widths.length * 0.9)],
        crinkleRiver: tally.river[1] ? PLAN_PIXEL_U * tally.river[0] / tally.river[1] : null,
        crinkleOther: tally.other[1] ? PLAN_PIXEL_U * tally.other[0] / tally.other[1] : null
    };
}

/**
 * Draws one entry `{biome, seed, ranges (percent), drawSeed, option, kind, unit?}`: the picture as a PNG data URL,
 * the time each stage took (making the place, the option's rivers, the plan, the screen pass), the cells' water
 * share and the drawn river's measures.
 */
window.drawEntry = (e) => {
    resetTuning();
    const recipe = recipeOfBiome(e.biome);
    const frac = { grass: e.ranges.grass.map(v => v / 100), stone: e.ranges.stone.map(v => v / 100), water: e.ranges.water.map(v => v / 100) };
    const ranges = rangesOf(frac, recipe.shares);
    let t = performance.now();
    const made = makeGround(recipe, ranges, e.seed >>> 0, MAT);
    const makeMs = performance.now() - t;
    t = performance.now();
    const opt = OPTIONS[e.option](made, recipe, { kind: e.kind || 'auto' });
    const stored = storedFor(made, opt);
    const region = { seed: e.drawSeed >>> 0, ground: { main: e.biome, terrains: { [e.biome]: recipe.ground } }, terrain: stored };
    const ground = regionGround(region, MAT, { biomes: null });
    if (opt.joined) ground.fine.field = joinedWaterField(made.nx, made.ny, made.step, opt.codes);
    if (opt.handOff) for (let p = 0; p < opt.handOff.length; p++) if (opt.handOff[p]) ground.fine.field.f[p] = -1e6;
    if (opt.legend.includes('gravel')) ground.looks.gravel = 'stone';
    const prepMs = performance.now() - t;
    t = performance.now();
    const plan = buildGroundPlan(ground);
    const planMs = performance.now() - t;
    const unit = e.unit || groundPixel() * boardScaleAt(1);
    const grid = screenGrid(MAT, unit);
    t = performance.now();
    const pass = buildScreenPass(plan, { mat: MAT, unit: grid.unit, pixel: groundPixel(), sheet: groundSheet, prop: propSheet });
    const screenMs = performance.now() - t;
    const canvas = document.getElementById('c');
    canvas.width = grid.cols;
    canvas.height = grid.rows;
    canvas.getContext('2d').putImageData(new ImageData(pass.data, grid.cols, grid.rows), 0, 0);
    const wet = opt.riverWet;
    const share = {
        today: made.counts.water / (made.cols * made.rows),
        option: wet ? waterShare(made, (p) => bodyWater(made)[p] || wet[p]) : made.counts.water / (made.cols * made.rows)
    };
    return {
        url: e.noPicture ? null : canvas.toDataURL('image/png'), cols: grid.cols, rows: grid.rows, unit: grid.unit,
        makeMs, prepMs, planMs, screenMs, share, measure: measure(plan, made), extras: opt.extras || null,
        feature: made.feature, notes: made.notes, storedBytes: JSON.stringify(stored.rivers || null).length + stored.fine.runs.length
    };
};

const ready = () => { document.body.dataset.ready = 'true'; };
onGroundSheetsReady(() => { if (groundSheetsReady()) ready(); });
if (groundSheetsReady()) ready();
else loadGroundSheets();
