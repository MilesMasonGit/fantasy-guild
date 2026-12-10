// Start area (brief 1230 A1): a candidate ground drawn by the game's own painters, as the playmat draws a Region
// (TerrainCanvas.jsx): `regionGround` over the stored record, `buildGroundPlan`, then the screen pass over the muted
// sheets at a fit of 1, each ground pixel shown as `unit` mat units square (the canvas's `image-rendering: pixelated`).
// The one step the game does not have: the Forest edge's cells handed to the painters as a second grass word.
import { candidateGround, FOREST_WORD, FOREST_LOOK, MAT } from './startGround.mjs';
import { regionGround } from '/src/systems/atlas/regionGround.js';
import { buildGroundPlan } from '/src/ui/components/board/terrain/TerrainSurface.js';
import { buildScreenPass, screenGrid, groundPixel } from '/src/ui/components/board/groundScreen.js';
import { groundSheetsReady, loadGroundSheets, onGroundSheetsReady, mutedSheet, drawnSheet } from '/src/ui/components/board/groundSheets.js';
import { sheetPath, propSheetPath } from '/src/config/registries/terrainRegistry.js';
import { resetTuning } from '/src/ui/components/board/terrain/playmatTuning.js';
import { boardScaleAt } from '/src/ui/components/base/TokenSprite.jsx';

const groundSheet = (id) => mutedSheet(sheetPath(id));
const propSheet = (id, asDrawn) => (asDrawn ? drawnSheet(propSheetPath(id)) : mutedSheet(propSheetPath(id)));

/** The candidate's ground as the painters read it, the Forest edge laid in when it has one. */
function groundOf(candidate, made) {
    const region = { seed: candidate.drawSeed >>> 0, ground: { main: 'meadow', terrains: { meadow: 'grass' } }, terrain: made.terrain };
    const ground = regionGround(region, MAT);
    if (!candidate.forest) return ground;
    // The drawn cells cover the mat in whole cells; the fine map runs on to whole 32-unit cells (a row or two more).
    const id = ground.terrains.length;
    const cells = ground.cells.slice();
    for (let r = 0; r < ground.rows; r++) {
        for (let c = 0; c < ground.cols; c++) {
            const f = Math.min(r, made.fine.rows - 1) * made.fine.cols + Math.min(c, made.fine.cols - 1);
            if (made.forest[f]) cells[r * ground.cols + c] = id;
        }
    }
    return { ...ground, terrains: [...ground.terrains, FOREST_WORD], cells, looks: { ...ground.looks, [FOREST_WORD]: FOREST_LOOK } };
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
