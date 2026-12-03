// what the world map shows, read from the world, the Atlas, the Bank and the heroes

import * as World from '../../../systems/world/World.js';
import * as Atlas from '../../../systems/atlas/Atlas.js';
import { cellMat } from '../../../systems/world/cellMat.js';
import { HALL_TYPE_ID } from '../../../systems/atlas/Layout.js';
import { worldTables } from '../../../config/registries/worldTablesRegistry.js';
import { getTokenType } from '../../../config/registries/tokenRegistry.js';
import { STRICT_RINGS } from '../../../config/worldTablesShape.js';
import { shownRings, cellLook } from './worldMapLayout.js';

/**
 * The Token that stands on each cell's tile: the one its mat holds most of (`cellMat`), the Guild
 * Hall on the Hall's cell. A cell never changes once made, so each is read once.
 */
const tokenCache = new WeakMap();
export function standingTokens(world, cells = world?.cells || []) {
    if (!world) return new Map();
    const tables = worldTables();
    const hall = world.cells.find(c => c.ring === 0);
    const hallOrigins = (hall?.origins || []).map(o => o.id);
    const skillOf = (typeId) => getTokenType(typeId)?.config?.skill || null;
    const standing = (cell) => {
        if (cell.ring === 0) return HALL_TYPE_ID;
        let best = null;
        try {
            for (const node of cellMat(cell, tables, { skillOf, hallOrigins }).nodes) {
                if (!best || node.count > best.count) best = node;
            }
        } catch {
            best = null;
        }
        return best?.typeId ?? null;
    };
    const out = new Map();
    for (const cell of cells) {
        if (!tokenCache.has(cell)) tokenCache.set(cell, standing(cell));
        out.set(cell.id, tokenCache.get(cell));
    }
    return out;
}

/**
 * What the painted world is drawn for: the world, the rings shown and the places shown past the
 * strict rings. A new place coming into sight paints it again.
 */
export function pictureKeyOf(seed, rings, cells) {
    const far = cells.filter(c => c.shown && c.ring > STRICT_RINGS).map(c => c.id).sort();
    return `${seed}|${rings}|${far.join(';')}`;
}

/**
 * Everything the world map shows about the world, read once per refresh: each cell shown
 * (`World.shownCellIds`: the strict rings whole, past them the settled places and the places beside
 * them in open rings) with its state, its look, its names, outputs and price against the Bank and
 * the heroes now. Null with no world. Reading it makes the places that have just come into sight
 * (`World.growWorld`).
 *
 * A cell's `name` is the place's ("Elderfield": its Region's, which the player may have renamed,
 * or the name it will take); its `terrain` the kind of land and line ("Highland Ores"); its `lock`
 * the Guild Hall stars its ring waits for, or null (`World.ringLockOf`).
 */
export function worldView() {
    const world = World.growWorld();
    if (!world) return null;
    const settled = World.settledCellIds(world);
    const states = World.cellStatesNow(world);
    const shownIds = World.shownCellIds(world);
    const here = World.activeCellId();
    const tables = worldTables();
    const shown = world.cells.filter(c => shownIds.has(c.id));
    const tokens = standingTokens(world, shown);
    const rings = shownRings(world, shown);
    const cells = shown.map(cell => {
        const regionId = settled.has(cell.id) ? World.regionIdOfCell(cell.id) : null;
        const region = regionId ? Atlas.getRegion(regionId) : null;
        const shaped = {
            id: cell.id,
            q: cell.q,
            r: cell.r,
            ring: cell.ring,
            wild: cell.wild,
            kit: cell.kit,
            name: region?.flavourName || World.placeName(cell),
            terrain: World.cellName(cell, tables),
            state: states.get(cell.id),
            here: cell.id === here,
            shown: true,
            outputs: World.outputsOf(cell),
            price: World.priceOf(cell),
            lock: settled.has(cell.id) ? null : World.ringLockOf(cell),
            token: tokens.get(cell.id) ?? null,
            regionId
        };
        shaped.look = cellLook(shaped, { ringOpen: () => !shaped.lock });
        return shaped;
    });
    return { seed: world.seed, world, rings, cells, here, pictureKey: pictureKeyOf(world.seed, rings, cells) };
}
