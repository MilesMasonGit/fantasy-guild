// Ground round 3 (brief 980 G3): the game's own ground painters drawing one of round 3's maps. Nothing here changes
// the game: it imports the painters as the playmat does (TerrainCanvas.jsx: the plan, then the screen pass over
// the muted sheets) and hands them a ground built from round3.mjs's cells instead of a stored Region's.
import { sheetFor } from '/src/ui/components/board/terrain/TerrainSurface.js';
import { resolveArtPixels, PLAN_PIXEL_U } from '/src/ui/components/board/terrain/TerrainLattice.js';
import { buildBandMasks } from '/src/ui/components/board/terrain/TerrainBands.js';
import { buildWearMask } from '/src/ui/components/board/terrain/TerrainPatches.js';
import { propsForGround } from '/src/ui/components/board/terrain/TerrainProps.js';
import { buildShadePattern, buildWearEdges, composeShades } from '/src/ui/components/board/terrain/TerrainShade.js';
import { buildGrassPlan, drawsGenerated, shadeRatio } from '/src/ui/components/board/terrain/TerrainGrass.js';
import { blendBorders, groundTone, FADE_TINT } from '/src/ui/components/board/terrain/TerrainBlend.js';
import { getLook, LOOKS, DEFAULT_LOOK } from '/src/config/registries/terrainRegistry.js';
import { hallSpot, HALL_CLEARING } from '/src/systems/atlas/Layout.js';
import { STYLE } from '/src/systems/atlas/WaterShapes.js';
import { buildScreenPass, screenGrid, groundPixel } from '/src/ui/components/board/groundScreen.js';
import { groundSheetsReady, loadGroundSheets, onGroundSheetsReady, mutedSheet, drawnSheet } from '/src/ui/components/board/groundSheets.js';
import { sheetPath, propSheetPath } from '/src/config/registries/terrainRegistry.js';
import { setTuning, resetTuning } from '/src/ui/components/board/terrain/playmatTuning.js';
import { boardScaleAt } from '/src/ui/components/base/TokenSprite.jsx';

const MAT = { w: 1920, h: 1040 };
const WATER_STYLE = { water: STYLE.SEA, 'water:lake': STYLE.LAKE, 'water:sulphur': STYLE.SULPHUR };

/**
 * The game's `buildGroundPlan` (TerrainSurface.js), step for step, with one step added: the water's field and
 * style (`water`: what `resolveArtPixels` reads from stored water shapes) handed in, because the lake and spring
 * looks draw their depth from it and the new water is not stored as the game's shapes.
 */
function buildGroundPlan(ground, water) {
    const pixels = resolveArtPixels(ground, true, blendBorders);
    if (water) {
        const { width, height, palette, at } = pixels;
        const f = new Float64Array(width * height);
        const style = new Uint8Array(width * height);
        const styleOf = palette.map((id) => WATER_STYLE[id] || 0);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const p = y * width + x;
                f[p] = water.at((x + 0.5) * PLAN_PIXEL_U, (y + 0.5) * PLAN_PIXEL_U);
                style[p] = styleOf[at[p]];
            }
        }
        pixels.water = { f, style };
    }
    const { width, height, palette, at } = pixels;
    const looks = palette.map(t => (getLook(ground.looks[t]) ? ground.looks[t] : DEFAULT_LOOK[t] || LOOKS.meadow.id));
    const hall = hallSpot(ground.mat);
    const grass = buildGrassPlan(pixels, ground.seed, looks, {
        clear: { x: hall.x / PLAN_PIXEL_U, y: hall.y / PLAN_PIXEL_U, r: HALL_CLEARING / PLAN_PIXEL_U }
    });
    const { bands } = buildBandMasks(pixels, ground);
    const generated = grass ? Uint8Array.from(grass.slotOf.slice(0, palette.length), s => (s >= 0 ? 1 : 0)) : null;
    const wear = buildWearMask(pixels, ground, generated);
    const sheets = looks.map(id => sheetFor(getLook(id), ground.seed));
    const wearSheet = looks.map(id => {
        const worn = getLook(id).wear?.sheet;
        if (!worn) return -1;
        if (!sheets.includes(worn)) sheets.push(worn);
        return sheets.indexOf(worn);
    });
    const n = width * height;
    const sheetAt = at.slice();
    const tints = [];
    const tintAt = new Int8Array(n).fill(-1);
    for (const band of bands) {
        if (!band.appearance) continue;
        const tint = tints.length;
        tints.push(band.appearance);
        for (const i of band.pixels) tintAt[i] = tint;
    }
    for (const i of wear.worn) {
        sheetAt[i] = wearSheet[at[i]];
        tintAt[i] = -1;
    }
    const pattern = buildShadePattern(width, height, ground.seed);
    const edges = buildWearEdges(pixels, wear, ground);
    const { shades, shadeAt, levels, parts, step, lips } = composeShades(n, pattern, edges);
    const props = propsForGround(ground, pixels).filter(p => !grass?.ring?.[p.footY * width + p.footX]);
    for (const p of props) {
        if (!pattern.levelAt) p.shade = 1;
        else if (drawsGenerated(p.look)) p.shade = 1 + pattern.levelAt[p.footY * width + p.footX] * step * shadeRatio(p.look);
        else p.shade = levels[pattern.levelAt[p.footY * width + p.footX] + 1];
    }
    const blend = pixels.blend?.tint
        ? { tint: pixels.blend.tint, spans: pixels.blend.spans, amount: FADE_TINT, tones: looks.map(groundTone) }
        : null;
    return {
        width, height, unit: PLAN_PIXEL_U, seed: ground.seed,
        palette, looks, terrainAt: at,
        wearAt: wear.mask, wear, bands,
        sheets, sheetAt, tints, tintAt,
        shades, shadeAt, shadeParts: parts, patternStep: step, lips, pattern, edges,
        props, grass, blend, blendPairs: pixels.blend?.pairs || []
    };
}

/** The entry's water field, read between its samples (8 units apart): mat units, above 0 in the water. */
function fieldOf(entry) {
    if (!entry.field) return null;
    const bytes = Uint8Array.from(atob(entry.field), (c) => c.charCodeAt(0));
    const v = new Int16Array(bytes.buffer);
    const nx = entry.fieldCols || entry.cols;
    const ny = entry.fieldRows || entry.rows;
    const step = 8;
    return {
        at(x, y) {
            const tx = Math.min(nx - 1, Math.max(0, (x - step / 2) / step));
            const ty = Math.min(ny - 1, Math.max(0, (y - step / 2) / step));
            const i = Math.min(nx - 2, Math.floor(tx));
            const j = Math.min(ny - 2, Math.floor(ty));
            const fx = tx - i;
            const fy = ty - j;
            const top = v[j * nx + i] + (v[j * nx + i + 1] - v[j * nx + i]) * fx;
            const bottom = v[(j + 1) * nx + i] + (v[(j + 1) * nx + i + 1] - v[(j + 1) * nx + i]) * fx;
            return top + (bottom - top) * fy;
        }
    };
}
const groundSheet = (id) => mutedSheet(sheetPath(id));
const propSheet = (id, asDrawn) => (asDrawn ? drawnSheet(propSheetPath(id)) : mutedSheet(propSheetPath(id)));

/** A stand-in look: the drawn pixel recoloured toward `rgb` by `amount`, keeping its lightness. */
function recolour(data, i, [r, g, b, amount]) {
    const l = 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2];
    const tl = 0.3 * r + 0.59 * g + 0.11 * b || 1;
    const k = l / tl;
    data[i] = data[i] * (1 - amount) + Math.min(255, r * k) * amount;
    data[i + 1] = data[i + 1] * (1 - amount) + Math.min(255, g * k) * amount;
    data[i + 2] = data[i + 2] * (1 - amount) + Math.min(255, b * k) * amount;
}

/**
 * Draws one entry: `{cell, cols, rows, legend, looks, tints, tuning, seed, cells}` (round3.mjs). Returns the
 * picture as a PNG data URL and how long the plan and the screen pass took.
 */
window.drawEntry = (entry) => {
    resetTuning();
    for (const [k, v] of Object.entries(entry.tuning || {})) setTuning(k, v);
    const cells = Uint8Array.from(entry.cells, (c) => c.charCodeAt(0) - 48);
    const ground = {
        seed: entry.seed >>> 0, mat: MAT, cell: entry.cell, cols: entry.cols, rows: entry.rows,
        terrains: entry.legend, cells, looks: entry.looks, meadow: false, water: null
    };
    let t = performance.now();
    const plan = buildGroundPlan(ground, fieldOf(entry));
    const planMs = performance.now() - t;
    const pixel = groundPixel();
    const unit = pixel * boardScaleAt(1);
    const grid = screenGrid(MAT, unit);
    t = performance.now();
    const pass = buildScreenPass(plan, { mat: MAT, unit: grid.unit, pixel, sheet: groundSheet, prop: propSheet });
    const screenMs = performance.now() - t;
    const data = pass.data;
    // Stand-ins: a pixel of a terrain the biome has no look for takes its tint, the plan pixel under the ground
    // pixel's middle saying which terrain it shows (a ground pixel is `unit` mat units, a plan pixel 2).
    const tintOf = plan.palette.map((id) => entry.tints[id] || null);
    if (tintOf.some(Boolean)) {
        const k = grid.unit / PLAN_PIXEL_U;
        for (let y = 0; y < grid.rows; y++) {
            const py = Math.min(plan.height - 1, Math.floor((y + 0.5) * k));
            for (let x = 0; x < grid.cols; x++) {
                const px = Math.min(plan.width - 1, Math.floor((x + 0.5) * k));
                const tint = tintOf[plan.terrainAt[py * plan.width + px]];
                if (tint) recolour(data, (y * grid.cols + x) * 4, tint);
            }
        }
    }
    const canvas = document.getElementById('c');
    canvas.width = grid.cols;
    canvas.height = grid.rows;
    const ctx = canvas.getContext('2d');
    ctx.putImageData(new ImageData(data, grid.cols, grid.rows), 0, 0);
    return { url: canvas.toDataURL('image/png'), planMs, screenMs, cols: grid.cols, rows: grid.rows, unit, planW: plan.width, palette: plan.palette, looks: plan.looks, blendPairs: plan.blendPairs };
};

const ready = () => { document.body.dataset.ready = 'true'; };
onGroundSheetsReady(() => { if (groundSheetsReady()) ready(); });
if (groundSheetsReady()) ready();
else loadGroundSheets();
