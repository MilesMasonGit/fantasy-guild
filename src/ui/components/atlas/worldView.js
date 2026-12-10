// what the world map shows, read from the world, the Atlas, the Bank and the heroes

import * as World from '../../../systems/world/World.js';
import * as Atlas from '../../../systems/atlas/Atlas.js';
import { cellMat } from '../../../systems/world/cellMat.js';
import { peekKits } from '../../../systems/world/generate.js';
import { cellId, cellsWithin } from '../../../systems/world/hex.js';
import { HALL_TYPE_ID } from '../../../systems/atlas/Layout.js';
import { worldTables } from '../../../config/registries/worldTablesRegistry.js';
import { getTokenType } from '../../../config/registries/tokenRegistry.js';
import { STRICT_RINGS } from '../../../config/worldTablesShape.js';
import { shownRings, cellLook, ropeRing } from './worldMapLayout.js';

/**
 * What the map reads off each cell's mat (`cellMat`): the Token that stands on its tile, the one
 * its mat holds most of (the Guild Hall on the Hall's cell), and its enemy camps, a boss's among
 * them. A cell never changes once made, so each is read once.
 */
const matCache = new WeakMap();
function matReadings(world, cells) {
    const tables = worldTables();
    const hall = world.cells.find(c => c.ring === 0);
    const hallOrigins = (hall?.origins || []).map(o => o.id);
    const skillOf = (typeId) => getTokenType(typeId)?.config?.skill || null;
    const read = (cell) => {
        if (cell.ring === 0) return { token: HALL_TYPE_ID, camps: [] };
        try {
            const mat = cellMat(cell, tables, { skillOf, hallOrigins });
            let best = null;
            for (const node of mat.nodes) if (!best || node.count > best.count) best = node;
            return { token: best?.typeId ?? null, camps: mat.camps.map(c => c.typeId) };
        } catch {
            return { token: null, camps: [] };
        }
    };
    const out = new Map();
    for (const cell of cells) {
        if (!matCache.has(cell)) matCache.set(cell, read(cell));
        out.set(cell.id, matCache.get(cell));
    }
    return out;
}

/** The Token that stands on each cell's tile, by id. */
export function standingTokens(world, cells = world?.cells || []) {
    if (!world) return new Map();
    const out = new Map();
    for (const [id, { token }] of matReadings(world, cells)) out.set(id, token);
    return out;
}

/** Each cell's enemy camps, by id: the camp Token types its mat stands, a boss's camp among them. */
export function placeCamps(world, cells = world?.cells || []) {
    if (!world) return new Map();
    const out = new Map();
    for (const [id, { camps }] of matReadings(world, cells)) out.set(id, camps);
    return out;
}

/**
 * The ground the map paints out to ring `upTo`: each cell's kit, the world's own where it holds the
 * place, else read ahead from the run seed (`generate.peekKits`), the kit the place will take when
 * it is made; and whether its tile is shown. Reading ahead makes no place and changes nothing.
 *
 * @param {object} world
 * @param {number} upTo
 * @param {Set<string>} shown the ids of the cells shown
 * @returns {Array<{q: number, r: number, ring: number, kit: string|null, shown: boolean}>}
 */
export function groundCells(world, upTo, shown) {
    const held = new Map(world.cells.map(c => [c.id, c]));
    const peeked = peekKits({ world, tables: worldTables(), upTo });
    return cellsWithin(upTo).map(({ q, r, ring }) => {
        const id = cellId(q, r);
        return { q, r, ring, kit: held.has(id) ? held.get(id).kit : (peeked.get(id) ?? null), shown: shown.has(id) };
    });
}

/**
 * What the painted world is drawn for: the world, the rings shown, the ring the rope goes round and
 * the places shown past the strict rings. A new place coming into sight, or a ring opening, paints
 * it again.
 */
export function pictureKeyOf(seed, rings, cells, rope = 1) {
    const far = cells.filter(c => c.shown && c.ring > STRICT_RINGS).map(c => c.id).sort();
    return `${seed}|${rings}|${rope}|${far.join(';')}`;
}

/**
 * Everything the world map shows about the world, read once per refresh: each cell shown
 * (`World.shownCellIds`: the strict rings whole, past them the settled places and the places beside
 * them in open rings) with its state, its look, its names, outputs and price against the Bank and
 * the heroes now, its enemy camps; and the ring the rope goes round (`worldMapLayout.ropeRing`).
 * Null with no world. Reading it makes the places that have just come into sight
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
    const camps = placeCamps(world, shown);
    const rings = shownRings(world, shown);
    const rope = ropeRing(world.rings, (ring) => !World.ringLockOf({ ring }), rings);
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
            camps: camps.get(cell.id) ?? [],
            regionId
        };
        shaped.look = cellLook(shaped, { ringOpen: () => !shaped.lock });
        return shaped;
    });
    return { seed: world.seed, world, rings, ropeRing: rope, cells, here, pictureKey: pictureKeyOf(world.seed, rings, cells, rope) };
}
