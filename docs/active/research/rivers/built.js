// The rivers as built: a place made as a world place is (the game's budget and layout, its biome row's shares and a
// seed), its stored map read for drawing (regionGround) and drawn by the game's own plan and screen pass, as the
// ground canvas draws it. Works on any checkout, so the same page times the code before and after a change.
import { budget } from '/src/systems/atlas/Budget.js';
import { layout } from '/src/systems/atlas/Layout.js';
import { regionGround } from '/src/systems/atlas/regionGround.js';
import { BIOME_TERRAIN_DEFAULTS } from '/src/config/biomeTerrain.js';
import { buildGroundPlan } from '/src/ui/components/board/terrain/TerrainSurface.js';
import { buildScreenPass, screenGrid, groundPixel } from '/src/ui/components/board/groundScreen.js';
import { groundSheetsReady, loadGroundSheets, onGroundSheetsReady, mutedSheet, drawnSheet } from '/src/ui/components/board/groundSheets.js';
import { sheetPath, propSheetPath } from '/src/config/registries/terrainRegistry.js';
import { resetTuning } from '/src/ui/components/board/terrain/playmatTuning.js';
import { boardScaleAt } from '/src/ui/components/base/TokenSprite.jsx';

const MAT = { w: 1920, h: 1040 };
const OPTIONS = { mat: MAT, crowding: { hitboxPct: 80, overlapPct: 40 }, artRadius: () => 64 };
const groundSheet = (id) => mutedSheet(sheetPath(id));
const propSheet = (id, asDrawn) => (asDrawn ? drawnSheet(propSheetPath(id)) : mutedSheet(propSheetPath(id)));
const places = new Map();

/** A place of `biome` with ground seed `seed`, made once a page: what a world place's settle stores. */
function placeOf(biome, seed) {
    const key = `${biome}|${seed}`;
    if (!places.has(key)) {
        const recipe = { id: `b_${biome}`, kind: 'base', biome, points: 0, nodes: [], shares: BIOME_TERRAIN_DEFAULTS[biome].shares, groundSeed: seed };
        const summary = budget([recipe], { cap: 128 });
        const t = performance.now();
        const terrain = layout(summary, { ...OPTIONS, seed }).terrain;
        places.set(key, { region: { seed, ground: summary.ground, terrain }, layoutMs: performance.now() - t });
    }
    return places.get(key);
}

/**
 * Draws `{biome, seed, unit?, noPicture?}`: the picture as a PNG data URL, the time each stage took (reading the
 * stored map for drawing, the plan, the screen pass) on a fresh copy of the stored map, and what the place stored.
 */
window.drawPlace = (e) => {
    resetTuning();
    const { region, layoutMs } = placeOf(e.biome, e.seed >>> 0);
    const copy = { ...region, terrain: JSON.parse(JSON.stringify(region.terrain)) };
    let t = performance.now();
    const ground = regionGround(copy, MAT, { biomes: null });
    const prepMs = performance.now() - t;
    t = performance.now();
    const plan = buildGroundPlan(ground);
    const planMs = performance.now() - t;
    const unit = e.unit || groundPixel() * boardScaleAt(1);
    const grid = screenGrid(MAT, unit);
    t = performance.now();
    const pass = buildScreenPass(plan, { mat: MAT, unit: grid.unit, pixel: groundPixel(), sheet: groundSheet, prop: propSheet });
    const screenMs = performance.now() - t;
    let url = null;
    if (!e.noPicture) {
        const canvas = document.getElementById('c');
        canvas.width = grid.cols;
        canvas.height = grid.rows;
        canvas.getContext('2d').putImageData(new ImageData(pass.data, grid.cols, grid.rows), 0, 0);
        url = canvas.toDataURL('image/png');
    }
    const tr = region.terrain;
    return {
        url, cols: grid.cols, rows: grid.rows, unit: grid.unit, layoutMs, prepMs, planMs, screenMs,
        recipe: tr.recipe || null, rivers: tr.rivers ? tr.rivers.shapes.length : 0, bars: tr.bars ? tr.bars.runs.length : 0,
        bytes: JSON.stringify(tr).length
    };
};

const ready = () => { document.body.dataset.ready = 'true'; };
onGroundSheetsReady(() => { if (groundSheetsReady()) ready(); });
if (groundSheetsReady()) ready();
else loadGroundSheets();
