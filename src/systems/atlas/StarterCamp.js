// The Starter Camp: the Region a new game opens in

import { matW, matH, artRadiusOf } from '../../config/matGeometry.js';
import { getTokenType, tokenStartingUses } from '../../config/registries/tokenRegistry.js';
import { authoredStarterCamp } from '../../config/registries/starterCampRegistry.js';
import { normaliseStarterCamp } from '../../config/starterCampShape.js';
import * as BoardState from '../board/BoardState.js';
import * as MatPlacement from '../board/MatPlacement.js';
import * as FixedTokens from '../board/FixedTokens.js';
import { isGuildHall } from '../board/MatCap.js';
import { InventoryManager } from '../inventory/InventoryManager.js';
import { warnMissingContent } from '../../utils/missingContent.js';
import { TERRAIN, DEFAULT_TERRAIN, TERRAIN_CELL, terrainGrid, cellCentre, cellIndex, encodeTerrain, decodeTerrain, terrainOfGround } from './TerrainMap.js';
import { emptyWater, readWater, sampleWater, fieldAt, SHAPE } from './WaterShapes.js';
import { OUTCROP, outcropAt, stoneRecordOf, readStone, sampleStone } from './StoneShapes.js';
import { HALL_CLEARING } from './Layout.js';
import { mulberry32 } from './seededRandom.js';
import { START_GROUND_ID, startGroundShift, isStartGround } from './StartGround.js';
import { GameState } from '../../state/GameState.js';

/**
 * The Starter Camp is content: the owner lays it out in the game, saves it with the QA panel's
 * "Save this mat as the Starter Camp", reviews it on the CMS's Starter Camp page and syncs it into
 * `data/starterCamp.json` (`starterCampRegistry.js` loads it; the shape is `starterCampShape.js`).
 * Until there is one, a new game opens on the built-in camp ({@link builtInCamp}).
 *
 * A camp laid out on the start ground (`StartGround.js`, the QA panel's "Open the start ground")
 * says so ({@link isOnStartGround}) and opens on it, every Token on the cell it was placed on. Any
 * other camp opens on a ground grown round its Tokens ({@link starterCampTerrain}).
 *
 * The layout keeps its offset from the middle of the mat it was saved on: on a mat of another size
 * the whole camp moves so the two middles meet, and anything that would then stand off the edge is
 * pulled just inside it. A camp on the start ground moves with the ground instead: across by as
 * much as the ground moved between the two mats, never up or down.
 */

export const GUILD_HALL_TYPE = 'token_guild_hall';

/** How far the built-in camp's Forest and Mine stand from the Hall: one flag between them reaches both. */
const BUILT_IN_OFFSET = 320;

/**
 * The built-in camp's Bank: a few Oak Seeds (its Forest plants for free), a little Oak Wood
 * towards the first Shop purchase, and two Wheat Seeds for the first Farmland.
 */
export const BUILT_IN_BANK = Object.freeze({ item_oak_seedling: 3, item_oak_wood: 10, item_wheat_seed: 2 });

const centreOf = (w, h) => ({ x: Math.round(w / 2), y: Math.round(h / 2) });

/**
 * The camp a new game opens on while no Starter Camp has been synced: the Guild Hall in the middle,
 * an Oak Forest to its left and a Copper Mine to its right.
 *
 * ⚠️ A function, not a constant: the mat's size is live (`matGeometry.js`).
 */
export function builtInCamp() {
    const { x, y } = centreOf(matW(), matH());
    return normaliseStarterCamp({
        mat: { w: matW(), h: matH() },
        hall: { x, y },
        tokens: [
            { typeId: 'token_oak_forest', x: x - BUILT_IN_OFFSET, y },
            { typeId: 'token_copper_mine', x: x + BUILT_IN_OFFSET, y }
        ],
        bank: BUILT_IN_BANK
    });
}

/** The camp a new game opens on: the synced one, else the built-in one. */
export function starterCamp() {
    return authoredStarterCamp() || builtInCamp();
}

/** Whether a new game would open on the built-in camp (no Starter Camp synced yet). */
export function isBuiltIn() {
    return !authoredStarterCamp();
}

/** Whether a camp was laid out on the start ground, so a new game opens on it. */
export function isOnStartGround(camp = starterCamp()) {
    return camp?.ground === START_GROUND_ID;
}

/** How far a camp's points move on the mat as it is now: with the start ground for a camp on it, else middle to middle. */
function offsetOf(camp) {
    if (isOnStartGround(camp)) {
        return { dx: camp.mat ? startGroundShift(matW()) - startGroundShift(camp.mat.w) : 0, dy: 0 };
    }
    const here = centreOf(matW(), matH());
    const saved = camp?.mat ? centreOf(camp.mat.w, camp.mat.h) : here;
    return { dx: here.x - saved.x, dy: here.y - saved.y };
}

/**
 * Where each of a camp's Tokens stands on the mat as it is now: the Guild Hall first, then the
 * Tokens in the camp's order. A Token whose type does not exist is listed all the same (the boot
 * audit names it); {@link layOnLiveBoard} leaves it off.
 *
 * @returns {{typeId: string, x: number, y: number}[]}
 */
export function placementsOf(camp = starterCamp()) {
    const saved = camp?.mat ? centreOf(camp.mat.w, camp.mat.h) : centreOf(matW(), matH());
    const { dx, dy } = offsetOf(camp);
    const at = (typeId, p) => ({ typeId, ...MatPlacement.clampInside(typeId, { x: p.x + dx, y: p.y + dy }) });
    return [
        at(GUILD_HALL_TYPE, camp?.hall || saved),
        ...(camp?.tokens || []).map(t => at(t.typeId, t))
    ];
}

/** Every terrain's least share of the Starter Camp, as of every other place (concept R12). */
export const CAMP_FLOOR = 0.1;

/** The share the pond and the Stone patch grow to: a little over the floor, so a tuned mat still meets it. */
const CAMP_TARGET = 0.11;

/** How far the pond keeps inside the mat's edge, and off each Token's art, in mat units. */
const POND_EDGE = 48;
const POND_CLEAR = 24;

/** The pond's middle lobe at most, and its three side lobes' offset and size against it. */
const POND_MAX_R = 300;
const POND_SIDE = Object.freeze({ offset: 0.8, r: 0.7, min: 40 });

/** The pond's sizes tried, smallest first, as a share of the room each lobe has. */
const POND_SCALES = Object.freeze([0.45, 0.55, 0.65, 0.75, 0.85, 0.95, 1]);

/** How many of the roomiest spots the pond is tried at, best first, and how far apart they lie. */
const POND_SPOTS = 3;
const POND_SPOTS_APART = 320;

/** The grid the pond's spot is searched on, in mat units. */
const POND_SEARCH = 32;

/** Twelve directions a twelfth of a turn apart, from +x: no trigonometry (determinism, as `WaterShapes`). */
const H = Math.sqrt(3) / 2;
const DIRECTIONS_12 = Object.freeze([[1, 0], [H, 0.5], [0.5, H], [0, 1], [-0.5, H], [-H, 0.5], [-1, 0], [-H, -0.5], [-0.5, -H], [0, -1], [0.5, -H], [H, -0.5]]);

/** Where the Stone patch is tried when the camp has nothing for rock: out from the Hall (right first). */
const STONE_DIRECTIONS = Object.freeze([[1, 0], [0.7071, -0.7071], [-0.7071, 0.7071], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [-0.7071, -0.7071]]);
const STONE_REACH = Object.freeze([460, 540, 620]);
const STONE_MARGIN = 140;

/** The Stone patch's shape: an outcrop this much wider than tall, grown from `from` by `step` to `to` (its height). */
export const CAMP_STONE = Object.freeze({ aspect: 1.4, from: 60, step: 8, to: 340 });

/** The patch's own random stream, apart from the pond's. */
const STONE_SALT = 0x53544f4e;

const standsOnStone = (def) => Array.isArray(def?.standsOn) && def.standsOn.includes(TERRAIN.STONE);
const mines = (def) => def?.config?.skill === 'mining';
const countOf = (cells) => cells.reduce((n, v) => n + (v ? 1 : 0), 0);

function centroid(points) {
    const n = points.length;
    return { x: Math.round(points.reduce((a, p) => a + p.x, 0) / n), y: Math.round(points.reduce((a, p) => a + p.y, 0) / n) };
}

/**
 * The Starter Camp's ground: meadow, a pond where nothing stands and a patch of Stone under its
 * mining Tokens, each grown to a little over {@link CAMP_FLOOR} of the mat when there is room, so
 * the first place shows the three terrains as every other place does.
 *
 * - The pond: a lake of a middle lobe and three side lobes, at the roomiest spot of the mat (the
 *   one furthest from every Token's art, the Hall's clearing and the mat's edge), each lobe as big
 *   as its own room lets; grown until it reaches the target or would come near a Token. The next
 *   roomiest spots are tried when the first cannot reach the floor; the one with the most water
 *   wins then.
 * - The Stone: one outcrop under the camp's Tokens that stand on Stone (its mines), else under its
 *   mining nodes, else at the first spot out from the Hall where it keeps off every Token; grown
 *   until it reaches the target. Water wins over it; it never lies in the Hall's clearing or under
 *   a Token that neither mines nor stands on Stone.
 *
 * Laid again by the same rules wherever the owner moves the camp's Tokens; {@link campGroundShares}
 * says whether it still meets the floor (a new game warns when it does not). Null when neither fits.
 *
 * @param {{typeId: string, x: number, y: number}[]} standing  the camp's Tokens as they stand
 * @param {{w: number, h: number}} mat
 * @param {number} seed  the Region's seed, for the shapes
 * @param {{typeOf?: (typeId: string) => object|null}} [lookups]  a Token type by id
 */
export function starterCampTerrain(standing, mat, seed, { typeOf = getTokenType } = {}) {
    const hall = standing.find(t => t.typeId === GUILD_HALL_TYPE) || centreOf(mat.w, mat.h);
    const clear = { x: hall.x, y: hall.y, r: HALL_CLEARING + 2 * TERRAIN_CELL };
    const grid = terrainGrid(mat);
    const inClearing = (i) => {
        const c = cellCentre(grid, i);
        return (c.x - clear.x) * (c.x - clear.x) + (c.y - clear.y) * (c.y - clear.y) < clear.r * clear.r;
    };
    const target = Math.ceil(CAMP_TARGET * grid.cols * grid.rows);
    const pond = pondOf(standing, mat, clear, grid, inClearing, seed, target);
    const stone = stoneOf(standing, mat, hall, grid, inClearing, seed, typeOf, pond?.cells, target);
    if (!pond && !stone) return null;
    const terrains = Array.from({ length: grid.cols * grid.rows }, (_, i) => (
        pond?.cells[i] ? TERRAIN.WATER : stone?.cells[i] ? TERRAIN.STONE : DEFAULT_TERRAIN
    ));
    return encodeTerrain(grid, terrains, pond?.record ?? null, stone?.record ?? null);
}

/** Each terrain's share of a stored camp ground (all meadow when there is none). */
export function campGroundShares(terrain) {
    const map = decodeTerrain(terrain);
    if (!map) return { [TERRAIN.GRASS]: 1, [TERRAIN.STONE]: 0, [TERRAIN.WATER]: 0 };
    const counts = { [TERRAIN.GRASS]: 0, [TERRAIN.STONE]: 0, [TERRAIN.WATER]: 0 };
    for (const k of map.cells) {
        const t = terrainOfGround(map.legend[k]);
        counts[t] = (counts[t] || 0) + 1;
    }
    const n = map.cells.length;
    return Object.fromEntries(Object.entries(counts).map(([t, c]) => [t, c / n]));
}

/** The terrains a camp ground has less of than {@link CAMP_FLOOR}. */
export function campGroundShortfall(terrain) {
    const shares = campGroundShares(terrain);
    return Object.values(TERRAIN).filter(t => shares[t] < CAMP_FLOOR);
}

/**
 * How much room a pond lobe has at a point: its distance to the nearest Token's art (and its
 * margin), the Hall's clearing or the mat's edge margin. Negative inside any of them.
 */
function roomAt(p, standing, clear, mat) {
    let room = Math.min(p.x - POND_EDGE, p.y - POND_EDGE, mat.w - POND_EDGE - p.x, mat.h - POND_EDGE - p.y);
    room = Math.min(room, Math.hypot(p.x - clear.x, p.y - clear.y) - clear.r);
    for (const t of standing) room = Math.min(room, Math.hypot(p.x - t.x, p.y - t.y) - artRadiusOf(t.typeId) - POND_CLEAR);
    return room;
}

/** The roomiest spots of the mat, best first (scan order breaks a tie), at least {@link POND_SPOTS_APART} apart. */
function roomiestSpots(standing, clear, mat) {
    const all = [];
    for (let y = POND_EDGE; y <= mat.h - POND_EDGE; y += POND_SEARCH) {
        for (let x = POND_EDGE; x <= mat.w - POND_EDGE; x += POND_SEARCH) {
            const room = roomAt({ x, y }, standing, clear, mat);
            if (room > POND_SIDE.min) all.push({ x, y, room, order: all.length });
        }
    }
    all.sort((a, b) => b.room - a.room || a.order - b.order);
    const spots = [];
    for (const s of all) {
        if (spots.length >= POND_SPOTS) break;
        if (spots.every(o => Math.hypot(o.x - s.x, o.y - s.y) >= POND_SPOTS_APART)) spots.push(s);
    }
    return spots;
}

/**
 * A lake's lobes at a spot: the middle one as big as its room, then the three roomiest of twelve
 * directions around it (no two side by side), each as big as its own room lets.
 */
function lobesAt(spot, standing, clear, mat) {
    const r = Math.min(spot.room, POND_MAX_R);
    const sides = DIRECTIONS_12.map(([dx, dy], k) => {
        const p = { x: spot.x + dx * r * POND_SIDE.offset, y: spot.y + dy * r * POND_SIDE.offset };
        return { k, p, r: Math.min(roomAt(p, standing, clear, mat), r * POND_SIDE.r) };
    }).filter(s => s.r >= POND_SIDE.min);
    sides.sort((a, b) => b.r - a.r || a.k - b.k);
    const picked = [];
    for (const s of sides) {
        if (picked.length >= 3) break;
        if (picked.every(o => Math.min((s.k - o.k + 12) % 12, (o.k - s.k + 12) % 12) >= 3)) picked.push(s);
    }
    return [{ p: spot, r }, ...picked.map(s => ({ p: s.p, r: s.r }))];
}

/** The pond: its record and the cells it covers, or null when no spot fits. */
function pondOf(standing, mat, clear, grid, inClearing, seed, target) {
    const random = mulberry32((Number(seed) || 0) ^ 0x504f4e44);
    const record = emptyWater(random, mat, clear);
    const tokenCells = new Set(standing.map(t => cellIndex(grid, t.x, t.y)));
    const keepDry = (i) => tokenCells.has(i) || inClearing(i);
    const dry = (sample) => standing.every(t => fieldAt(sample, t.x, t.y) <= -(artRadiusOf(t.typeId) + POND_CLEAR));
    let best = null;
    for (const spot of roomiestSpots(standing, clear, mat)) {
        const lobes = lobesAt(spot, standing, clear, mat);
        let here = null;
        for (const scale of POND_SCALES) {
            const shape = {
                k: SHAPE.LAKE,
                lobes: lobes.map(({ p, r }) => [Math.round(p.x), Math.round(p.y), Math.round(r * scale)]),
                holes: []
            };
            const water = { ...record, shapes: [shape] };
            const { water: cells, sample } = sampleWater(readWater(water), grid, TERRAIN_CELL, keepDry);
            const n = countOf(cells);
            if (!n || !dry(sample)) break;
            here = { record: water, cells, n };
            if (n >= target) break;
        }
        if (here && (!best || here.n > best.n)) best = here;
        if (best && best.n >= target * (CAMP_FLOOR / CAMP_TARGET)) break;
    }
    return best ? { record: best.record, cells: best.cells } : null;
}

/** The Stone patch: its record and the cells it covers, or null when it has nowhere to lie. */
function stoneOf(standing, mat, hall, grid, inClearing, seed, typeOf, wet, target) {
    const onStone = standing.filter(t => standsOnStone(typeOf(t.typeId)));
    const mining = standing.filter(t => mines(typeOf(t.typeId)));
    let centre = onStone.length ? centroid(onStone) : mining.length ? centroid(mining) : null;
    if (!centre) {
        const reachOf = CAMP_STONE.from * CAMP_STONE.aspect * (1 + OUTCROP.noise);
        const clearOfAll = (p) => standing.every(t => Math.hypot(p.x - t.x, p.y - t.y) > reachOf + artRadiusOf(t.typeId));
        search:
        for (const reach of STONE_REACH) {
            for (const [dx, dy] of STONE_DIRECTIONS) {
                const p = { x: Math.round(hall.x + dx * reach), y: Math.round(hall.y + dy * reach) };
                if (p.x < STONE_MARGIN || p.y < STONE_MARGIN || p.x > mat.w - STONE_MARGIN || p.y > mat.h - STONE_MARGIN) continue;
                if (!clearOfAll(p)) continue;
                centre = p;
                break search;
            }
        }
    }
    if (!centre) return null;
    // Off the pond, out of the Hall's clearing, and from under the art of any Token that is not for rock.
    const green = standing.filter(t => t.typeId !== GUILD_HALL_TYPE && !standsOnStone(typeOf(t.typeId)) && !mines(typeOf(t.typeId)));
    const keepOff = (i) => {
        if (wet?.[i] === 1 || inClearing(i)) return true;
        const c = cellCentre(grid, i);
        return green.some(t => Math.hypot(c.x - t.x, c.y - t.y) < artRadiusOf(t.typeId));
    };
    const random = mulberry32((Number(seed) || 0) ^ STONE_SALT);
    const salt = random();
    let best = null;
    for (let ry = CAMP_STONE.from; ry <= CAMP_STONE.to; ry += CAMP_STONE.step) {
        const turn = mulberry32(Math.floor(salt * 0x7fffffff));
        const record = stoneRecordOf(turn, [outcropAt(turn, centre.x, centre.y, { rx: ry * CAMP_STONE.aspect, ry })]);
        const cells = sampleStone(readStone(record), grid, TERRAIN_CELL, keepOff);
        const n = countOf(cells);
        if (n) best = { record, cells };
        if (n >= target) break;
    }
    return best;
}

/** A camp's Bank as `[{ itemId, quantity }]`, in its order. */
export function openingBank(camp = starterCamp()) {
    return Object.entries(camp?.bank || {}).map(([itemId, quantity]) => ({ itemId, quantity }));
}

/**
 * Stand a camp's Tokens on the live board, fresh (starting charges, `placed`), with no rules: the
 * layout was legal on the mat it was saved from. A Token whose type no longer exists is left off.
 *
 * @returns {object[]} the instances now on the mat
 */
export function layOnLiveBoard(camp = starterCamp()) {
    const laid = [];
    for (const { typeId, x, y } of placementsOf(camp)) {
        if (!getTokenType(typeId)) {
            warnMissingContent('StarterCamp', 'Token', typeId, 'the Starter Camp opens without it');
            continue;
        }
        laid.push(BoardState.addToken(BoardState.createTokenInstance(typeId, tokenStartingUses(typeId)), x, y));
    }
    FixedTokens.fixCampTokens(laid);
    return laid;
}

/** Whether the Region the guild is in stands on the start ground, on the mat as it is now. */
export function liveMatOnStartGround() {
    const atlas = GameState.state?.atlas;
    const terrain = atlas?.regions?.[atlas?.activeRegionId]?.terrain;
    return isStartGround(terrain, { w: matW(), h: matH() });
}

/**
 * The live mat as a Starter Camp, for the dev button: the Guild Hall's point, every Token the
 * player placed (in arrival order, at its point) and the Bank; and, when the mat is the start
 * ground, that ground's id, so the ground goes with the Tokens. Spawned Tokens are left out (the
 * camp's own spawners make them again).
 *
 * @param {{savedAt?: string|null}} [options] when it was saved, as the caller reads the clock
 * @returns {{camp: object, skipped: {spawned: number}}}
 */
export function campFromLiveMat({ savedAt = null } = {}) {
    let hall = null;
    const tokens = [];
    const skipped = { spawned: 0 };
    for (const t of BoardState.tokens()) {
        if (isGuildHall(t)) {
            if (!hall) hall = { x: t.x, y: t.y };
        } else if (BoardState.originOf(t) === BoardState.ORIGIN.SPAWNED) {
            skipped.spawned++;
        } else {
            tokens.push({ typeId: t.typeId, x: t.x, y: t.y });
        }
    }
    const bank = {};
    for (const [itemId, entry] of Object.entries(InventoryManager.getAllItems() || {})) {
        bank[itemId] = entry?.quantity;
    }
    const ground = liveMatOnStartGround() ? START_GROUND_ID : null;
    const camp = normaliseStarterCamp({ savedAt, mat: { w: matW(), h: matH() }, hall, tokens, bank, ground });
    return { camp, skipped };
}
