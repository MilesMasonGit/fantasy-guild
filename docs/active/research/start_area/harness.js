// Start area (brief 1230 A1): a candidate ground drawn by the game's own painters, as the playmat draws a Region
// (TerrainCanvas.jsx): `regionGround` over the stored record, `buildGroundPlan`, then the screen pass over the muted
// sheets at a fit of 1, each ground pixel shown as `unit` mat units square (the canvas's `image-rendering: pixelated`).
import { candidateGround, MAT } from './startGround.mjs';
import { regionGround } from '/src/systems/atlas/regionGround.js';
import { buildGroundPlan } from '/src/ui/components/board/terrain/TerrainSurface.js';
import { buildScreenPass, screenGrid, groundPixel } from '/src/ui/components/board/groundScreen.js';
import { groundSheetsReady, loadGroundSheets, onGroundSheetsReady, mutedSheet, drawnSheet } from '/src/ui/components/board/groundSheets.js';
import { sheetPath, propSheetPath } from '/src/config/registries/terrainRegistry.js';
import { resetTuning } from '/src/ui/components/board/terrain/playmatTuning.js';
import { boardScaleAt } from '/src/ui/components/base/TokenSprite.jsx';

const groundSheet = (id) => mutedSheet(sheetPath(id));
const propSheet = (id, asDrawn) => (asDrawn ? drawnSheet(propSheetPath(id)) : mutedSheet(propSheetPath(id)));

/** The candidate's ground as the painters read it: a Meadow Region over the stored record. */
function groundOf(candidate, made) {
    const region = { seed: candidate.drawSeed >>> 0, ground: { main: 'meadow', terrains: { meadow: 'grass' } }, terrain: made.terrain };
    return regionGround(region, MAT);
}

/** Draws one candidate at the real mat size; returns the picture as a PNG data URL with its shares. */
window.drawCandidate = (candidate) => {
    resetTuning();
    const made = candidateGround(candidate);
    const ground = groundOf(candidate, made);
    const plan = buildGroundPlan(ground);
    const pixel = groundPixel();
    const unit = pixel * boardScaleAt(1, 1);
    const grid = screenGrid(MAT, unit);
    const out = new Uint8ClampedArray(grid.cols * grid.rows * 4);
    buildScreenPass(plan, { mat: MAT, unit: grid.unit, pixel, sheet: groundSheet, prop: propSheet, out });
    const small = document.createElement('canvas');
    small.width = grid.cols;
    small.height = grid.rows;
    small.getContext('2d').putImageData(new ImageData(out, grid.cols, grid.rows), 0, 0);
    const canvas = document.getElementById('c');
    canvas.width = MAT.w;
    canvas.height = MAT.h;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small, 0, 0, grid.cols * grid.unit, grid.rows * grid.unit);
    return {
        url: canvas.toDataURL('image/png'), shares: made.shares, unit: grid.unit, cols: grid.cols, rows: grid.rows,
        palette: plan.palette, looks: plan.looks, blendPairs: plan.blendPairs, recipe: made.terrain.recipe
    };
};

const ready = () => { document.body.dataset.ready = 'true'; };
onGroundSheetsReady(() => { if (groundSheetsReady()) ready(); });
if (groundSheetsReady()) ready();
else loadGroundSheets();
