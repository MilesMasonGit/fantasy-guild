// the goods a world place asks, read from a sweep of world seeds (pure)

import { worldContext } from './world.js';
import { generateWorld } from '../../../../src/systems/world/generate.js';
import { STRICT_RINGS } from '../../../../src/config/worldTablesShape.js';

/**
 * A place's goods are the world seed's: a cell's price asks items from the cell one ring in and the
 * Guild Hall's (`generate.js`, step 7), so no seed-free rule can carry them. The ledger's places are
 * one per wedge and ring (and one per later rung of its origins), not cells: each is read here as the
 * cells of its wedge and ring, whatever their rung, since a cell's price follows its ring's template
 * and its source cell, never its rung. ⚠️ A ring-1 cell holds its wedge's every ring-1 origin, a
 * later rung's too, so the World plan's own reading by rung would give the ring's first place no cell.
 *
 * Pure: reads only the content, the ledger and the seeds it is handed.
 */

/** How many worlds the goods are averaged over: seeds 1 to this, as the World plan's sweep runs them. */
export const GOODS_SEEDS = 100;

/** A place's wedge and ring from its key (`wedge:<line>:<ring>` or `wedge:<line>:<ring>:<rung>`), or null. */
export function wedgeRingOf(key) {
    const m = /^wedge:([^:]+):(\d+)(?::\d+)?$/.exec(String(key));
    return m ? { line: m[1], ring: Number(m[2]) } : null;
}

/**
 * Every strict cell's price items over a sweep of seeds, by wedge and ring: `{ seeds, byPlace:
 * Map<'<line>|<ring>', [{ seed, cells: [{ cellId, items: [{ itemId, qty }] }] }]> }`, each seed's
 * cells in the generator's order, their quantities the first place's (a place settled later in its
 * ring asks them grown, as the game grows them). Null with no world tables to generate from.
 *
 * @param {object} content as the ledger was built from
 * @param {object} ledger  `buildLedger(content)`, its world tables those the world is generated from
 * @param {{ seeds?: number[] }} [options]
 */
export function placeGoodsSweep(content, ledger, { seeds = null } = {}) {
    const tables = ledger?.world?.worldTables;
    if (!tables || !Array.isArray(tables.lines)) return null;
    const ctx = worldContext(content, { baseTables: tables, ledger });
    const list = seeds ?? Array.from({ length: GOODS_SEEDS }, (_, i) => i + 1);
    const byPlace = new Map();
    for (const seed of list) {
        const world = generateWorld({ seed, tables: ctx.tables, materialsOf: ctx.materialsOf, hallOrigins: ctx.hallOrigins });
        const here = new Map();
        for (const cell of world.cells) {
            if (!(cell.ring >= 1 && cell.ring <= STRICT_RINGS) || !cell.wedge) continue;
            const key = `${cell.wedge}|${cell.ring}`;
            if (!here.has(key)) here.set(key, []);
            here.get(key).push({ cellId: cell.id, items: (cell.requires?.items || []).map(i => ({ itemId: i.itemId, qty: i.qty })) });
        }
        for (const [key, cells] of here) {
            if (!byPlace.has(key)) byPlace.set(key, []);
            byPlace.get(key).push({ seed, cells });
        }
    }
    return { seeds: list.length, byPlace };
}
