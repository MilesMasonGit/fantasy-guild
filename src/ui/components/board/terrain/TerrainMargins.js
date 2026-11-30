// the transition ground: bars in the rivers' bends, broken margins of mud and reeds round fresh water and of scree at the foot of rock

import { TERRAIN } from '../../../../systems/atlas/TerrainMap.js';
import { noiseAt, hash32 } from '../../../../systems/atlas/WaterShapes.js';
import { squaredDistanceOn } from '../../../../systems/atlas/GroundMaker.js';
import { marginOf, barOn, DEFAULT_LOOK, MUD_TERRAIN, SCREE_TERRAIN } from '../../../../config/registries/terrainRegistry.js';
import { tuning } from './playmatTuning.js';

/**
 * The owner's pick from the ground prototype's third round, treatment C, broken margins
 * (`docs/active/research/ground_gen/round3.mjs` `laid`, `round3_dials.mjs` `TREATMENTS.C`): on a
 * place by the terrain shares (a ground with a fine map), each look with a `margin`
 * (`terrainRegistry`) lays its transition ground on the grass beside it, up to the Margin width from
 * the edge, broken by a noise into patches that thin out away from it; the sea's beach and shallows
 * are wider. A river is the fine map's water like any lake, so it gets them too.
 *
 * First, where the ground stores bars in its rivers' bends (`ground.fine.bars`, the owner's pick
 * from the rivers research), sand on grass and on sand, gravel on rock (`terrainRegistry.barOn`):
 * real ground, so the wet-sand band and the blends shape it like any other, and no mud or reeds on it.
 *
 * Laid on the fine map's 8-unit cells before they are drawn (`resolveArtPixels`), as the prototype
 * laid them, so the ragged borders and the blends shape each patch's edge as they did there.
 *
 * ⚠️ Drawing only. The cells laid here are `resolveArtPixels`' own copy: the Region's stored cells,
 * placement and every rule read the ground as it was made.
 */

/** The prototype's break-up: a cell is kept where the noise is at least `floor + rise × (distance / reach)`. */
export const MARGIN_RULES = Object.freeze({ cell: 24, floor: 0.25, rise: 0.75 });

/** The order margins are laid in, the first claiming the grass: mud by the water before scree by the rock. */
export const MARGIN_ORDER = Object.freeze([MUD_TERRAIN, SCREE_TERRAIN]);

/** Hash channel of the margins' noise. */
const CH_MARGIN = 0x6d6172;

/** Whether a ground draws the transition ground: one by the terrain shares, with the switch on. */
export function drawsMargins(ground) {
    return Boolean(ground?.fine) && tuning('marginsOn') > 0;
}

/**
 * A shoreline width slider's value for a ground: on one that draws the transition ground the
 * beach and the shallows take the new ground's own sliders, wider; every other ground its own.
 */
export function shoreWidth(ground, key) {
    if (drawsMargins(ground)) {
        if (key === 'beachWidth') return tuning('marginBeach');
        if (key === 'shallowsWidth') return tuning('marginShallows');
    }
    return tuning(key);
}

/**
 * The fine map's cells with the rivers' bars laid on its land and the transition ground on its grass.
 *
 * @param {object} ground a ground by the terrain shares (`regionGround`: `fine`, `looks`)
 * @param {Uint8Array} cells the cells about to be drawn (each water cell already given its land),
 *   indexing the palette
 * @param {(terrainId: string) => number} idFor a palette entry for a terrain id, added if new
 * @returns {Uint8Array} `cells` itself when nothing is laid, else a new array
 */
export function layMargins(ground, cells, idFor) {
    const { cols, rows, cell, terrains, seed } = ground;
    const n = cols * rows;
    const lookOf = (word) => ground.looks?.[word] || DEFAULT_LOOK[word];
    let out = cells;

    // The bars, on land the fine map holds (its own words: a water cell's filled-in land is under water).
    const bars = ground.fine?.bars;
    if (bars) {
        const barOf = terrains.map(w => barOn(lookOf(w)));
        const ids = new Map();
        for (let p = 0; p < n; p++) {
            if (!bars[p]) continue;
            const bar = barOf[ground.cells[p]];
            if (!bar) continue;
            if (!ids.has(bar)) ids.set(bar, idFor(bar));
            if (out === cells) out = cells.slice();
            out[p] = ids.get(bar);
        }
    }

    const grass = terrains.indexOf(TERRAIN.GRASS);
    const reach = tuning('marginWidth') / cell;
    if (grass < 0 || !(reach > 0)) return out;
    const word = ground.cells;
    const words = terrains;
    const salt = hash32(seed | 0, 0, CH_MARGIN);
    const { cell: noiseCell, floor, rise } = MARGIN_RULES;
    for (let k = 0; k < MARGIN_ORDER.length; k++) {
        const margin = MARGIN_ORDER[k];
        const from = new Uint8Array(words.length);
        let any = false;
        for (let w = 0; w < words.length; w++) {
            if (w !== grass && marginOf(lookOf(words[w]))?.terrain === margin) { from[w] = 1; any = true; }
        }
        if (!any) continue;
        let sources = 0;
        for (let p = 0; p < n; p++) if (from[word[p]]) sources++;
        if (!sources) continue;
        const d2 = squaredDistanceOn(cols, rows, (p) => from[word[p]] === 1);
        let id = -1;
        for (let p = 0; p < n; p++) {
            // Only grass still grass: what an earlier margin laid it keeps.
            if (word[p] !== grass || out[p] !== grass) continue;
            const d = Math.sqrt(d2[p]);
            if (d > reach) continue;
            const i = p % cols;
            const j = (p - i) / cols;
            if (noiseAt((i + 0.5) * cell, (j + 0.5) * cell, noiseCell, (salt + k) >>> 0) < floor + rise * (d / reach)) continue;
            if (id < 0) {
                id = idFor(margin);
                if (out === cells) out = cells.slice();
            }
            out[p] = id;
        }
    }
    return out;
}
