// The Atlas: the guild's Regions, and travel between them

import { GameState } from '../../state/GameState.js';
import { createEmptyBoard, createRegionRecord } from '../../state/StateSchema.js';
import { EventBus } from '../core/EventBus.js';
import { ENGINE_EVENTS } from '../core/engineEvents.js';
import { SaveManager } from '../core/SaveManager.js';
import * as CatchUp from '../core/CatchUp.js';
import * as BoardState from '../board/BoardState.js';
import * as SpriteLayer from '../board/SpriteLayer.js';
import * as MatPlacement from '../board/MatPlacement.js';
import * as MatResize from '../board/MatResize.js';
import { openPlace } from '../board/FirstOpening.js';
import { isGuildHall, countsTowardCap, tokenCount, matCap } from '../board/MatCap.js';
import { noteTokenHad } from '../progression/collectionLog.js';
import { getItem } from '../../config/registries/itemRegistry.js';
import { matW, matH, artRadiusOf } from '../../config/matGeometry.js';
import { logger } from '../../utils/Logger.js';
import { TEXT, FLAVOUR_NAME_MAX, practicalName, flavourName } from './regionNames.js';
import { describe as describeSummary } from './Budget.js';
import { recipeOf, preview, regionBoard } from './Cartography.js';
import { DEV_MAPS, asciiLayout } from './devMaps.js';
import { layOnLiveBoard, starterCampTerrain, campGroundShortfall, CAMP_FLOOR, isOnStartGround } from './StarterCamp.js';
import { startGroundTerrain, startRegionGround, START_GROUND_DRAW_SEED } from './StartGround.js';

export { recipeOf, preview } from './Cartography.js';

/**
 * The Atlas: every Region the guild has settled, and moving the guild between them.
 *
 * `state.board` is always the board of the Region the guild is in, so nothing that reads the board
 * knows Regions exist. Every other Region is a record in `state.atlas.regions` keeping its board
 * frozen: nothing ticks it (offline catch-up included), and every Token clock advances only by a
 * tick's delta, so a Region resumes exactly where it stopped.
 *
 * Travel ({@link travel}) banks the floor loot (what the Bank cannot hold stays on that Region's
 * floor), lifts the Guild Hall off the mat (it belongs to the guild), freezes
 * the board, installs the other one, puts the Hall down, then announces
 * `BOARD_SWAPPED`, which every system that rebuilds runtime state on a load hears as well. Flags
 * stay with their Region: going back, each hero starts at the flag they left there, with no claim
 * and no fight; a Region the guild has never been to starts with every hero in the Dock.
 *
 * Settling ({@link settle}) writes a Region from recipes: the Node Summary and layout a preview gave
 * (`Cartography.js`) become its board, each node a fixture standing where the layout put it, around
 * a clearing at the centre where the Hall lands on arrival. The world map settles its places
 * through it (`world/Settling.js`), and a Region written for a world cell carries the cell's id.
 * Such a Region is `unopened` until the guild first travels there: its own time then runs once
 * (`FirstOpening`), after the Hall is down, so it opens with all it spawns already there.
 *
 * Nothing here draws from `Math.random`: settling, travelling or naming a Region never changes what
 * the game rolls next.
 */

export const REGION_KIND = Object.freeze({ STARTER: 'starter', SETTLED: 'settled' });

const refuse = (reason) => ({ success: false, reason });
const isPlainObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The `<n>` of `region_<n>`, or 0. */
function regionNumber(id) {
    const m = /^region_(\d+)$/.exec(String(id));
    return m ? Number(m[1]) : 0;
}

/** `state.atlas` as it stands, or null. Reads never repair; commands go through {@link ensureState}. */
function atlasOf() {
    const atlas = GameState.state?.atlas;
    return isPlainObject(atlas) && isPlainObject(atlas.regions) ? atlas : null;
}

/**
 * The Atlas section, repaired. The live board always belongs to a Region: a board with none (one
 * built before the Atlas was first used, as the bench and many tests build theirs) becomes the
 * Starter Camp here.
 *
 * @returns {object|null} `state.atlas`, or null with no game
 */
export function ensureState() {
    const state = GameState.state;
    if (!state) return null;
    if (!isPlainObject(state.atlas)) state.atlas = { activeRegionId: null, nextRegionNumber: 1, regions: {}, seed: null };
    const atlas = state.atlas;
    if (!isPlainObject(atlas.regions)) atlas.regions = {};
    const highest = Math.max(0, ...Object.keys(atlas.regions).map(regionNumber));
    if (!Number.isInteger(atlas.nextRegionNumber) || atlas.nextRegionNumber <= highest) {
        atlas.nextRegionNumber = highest + 1;
    }
    if (!atlas.regions[atlas.activeRegionId]) {
        const first = Object.keys(atlas.regions).length === 0;
        const region = addRecord(atlas, {
            kind: first ? REGION_KIND.STARTER : REGION_KIND.SETTLED,
            practical: first ? TEXT.STARTER_CAMP : TEXT.BLANK_REGION
        });
        atlas.activeRegionId = region.id;
    }
    return atlas;
}

/** The id the next Region written will get. */
function nextRegionId(atlas) {
    return `region_${atlas.nextRegionNumber}`;
}

/** A new record in `atlas.regions`, with the next id. */
function addRecord(atlas, {
    kind, practical, ingredients = [], seed, biome = null, ground = null, terrain = null, board = null,
    cellId = null
}) {
    const id = nextRegionId(atlas);
    const number = atlas.nextRegionNumber++;
    const region = createRegionRecord(id);
    region.kind = kind;
    region.practicalName = practical;
    region.ingredients = [...ingredients];
    region.seed = Number.isFinite(seed) ? seed : number;
    region.flavourName = flavourName(region.seed);
    region.biome = biome;
    region.ground = ground;
    region.terrain = terrain;
    region.cellId = typeof cellId === 'string' && cellId ? cellId : null;
    region.board = board;
    atlas.regions[region.id] = region;
    return region;
}

function announce(reason, regionId, extra = {}) {
    EventBus.publish(ENGINE_EVENTS.ATLAS_CHANGED, { reason, regionId, ...extra });
}

/** Save now, when a slot is being played. */
function saveNow() {
    if (SaveManager.getCurrentSlot() !== null) SaveManager.save(false);
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

/** The Region record `id` (the live one: do not hand it to the screen), or null. */
export function getRegion(id) {
    return atlasOf()?.regions[id] || null;
}

/** The id of the Region the guild is in, or null. */
export function activeRegionId() {
    const atlas = atlasOf();
    return atlas?.regions[atlas.activeRegionId] ? atlas.activeRegionId : null;
}

/** The record of the Region the guild is in, or null. */
export function activeRegion() {
    return getRegion(activeRegionId());
}

/** Tokens that belong to the Region: everything on its board but the Hall. */
function regionTokenCount(board) {
    return Object.values(board?.tokens || {}).filter(t => t?.typeId && !isGuildHall(t)).length;
}

/**
 * Region `id`'s Tokens against the cap, `{ count, cap }`, or null for no such Region. The cap is the
 * guild's, the same in every Region (`MatCap.matCap`). The Region the guild is in counts as the cap
 * itself does (`MatCap.tokenCount`, what the Shop shows); any other counts the Tokens on its frozen
 * board that would count toward the cap there.
 */
export function capStatusOf(id) {
    const region = getRegion(id);
    if (!region) return null;
    let count = 0;
    if (id === activeRegionId()) {
        count = tokenCount();
    } else {
        for (const t of Object.values(region.board?.tokens || {})) if (countsTowardCap(t)) count++;
    }
    return { count, cap: matCap() };
}

/** How long the guild has spent in Region `id`, in milliseconds, time away included; 0 for none. */
export function playtimeOf(id) {
    return Number(getRegion(id)?.playtimeMs) || 0;
}

/**
 * Count `delta` ms of play to the Region the guild is in: called by the tick (`time_tracking`), which
 * the catch-up also plays, so time away counts to the place the guild was on. A Region from an older
 * save starts its count here.
 */
export function addPlaytime(delta) {
    const atlas = atlasOf();
    const region = atlas?.regions[atlas.activeRegionId];
    if (!region || !(delta > 0)) return;
    region.playtimeMs = (Number(region.playtimeMs) || 0) + delta;
}

/**
 * The Regions, oldest first, as plain summaries: `{ id, kind, practicalName, flavourName, active,
 * tokens }`.
 */
export function list() {
    const atlas = atlasOf();
    if (!atlas) return [];
    return Object.values(atlas.regions)
        .filter(Boolean)
        .sort((x, y) => regionNumber(x.id) - regionNumber(y.id))
        .map(r => {
            const active = r.id === atlas.activeRegionId;
            return {
                id: r.id,
                kind: r.kind,
                practicalName: r.practicalName,
                flavourName: r.flavourName,
                active,
                tokens: regionTokenCount(active ? GameState.state.board : r.board)
            };
        });
}

// ---------------------------------------------------------------------------
// Making Regions
// ---------------------------------------------------------------------------

/**
 * The Region a new game opens in: the live board, the Starter Camp. Given a camp
 * (`StarterCamp.starterCamp()`) and an empty mat, its Tokens are stood on the mat first. A camp laid
 * out on the start ground opens on it (`StartGround.js`): the same stored ground in every game,
 * drawn with its own seed, a Meadow as a world place of that biome is. Any other camp gets a pond
 * and a Stone patch grown round its Tokens (`StarterCamp.starterCampTerrain`). Idempotent. A
 * Starter Camp made any other way (an older save, a board built without a camp) keeps no stored
 * ground: all meadow.
 */
export function createStarterRegion(camp = null) {
    const laid = Boolean(camp && GameState.state?.board && BoardState.tokens().length === 0);
    if (laid) layOnLiveBoard(camp);
    ensureState();
    const region = activeRegion();
    if (laid && region?.kind === REGION_KIND.STARTER && !region.terrain) {
        const mat = { w: matW(), h: matH() };
        if (isOnStartGround(camp)) {
            region.terrain = startGroundTerrain(mat);
            Object.assign(region, startRegionGround());
            // Drawn as the pick page showed it; the name stays the one the Region was given.
            region.seed = START_GROUND_DRAW_SEED;
            return region;
        }
        const standing = BoardState.tokens().map(t => ({ typeId: t.typeId, x: t.x, y: t.y }));
        region.terrain = starterCampTerrain(standing, mat, region.seed);
        const short = campGroundShortfall(region.terrain);
        if (short.length) {
            logger.warn('Atlas', `The Starter Camp's ground has under ${CAMP_FLOOR * 100} % ${short.join(' and ')}: its Tokens leave no room for it (spread them on the CMS's Starter Camp page).`);
        }
    }
    return region;
}

/**
 * QA: a Region on the start ground with nothing on it, to lay a Starter Camp out on
 * (`ui/dev/starterCampDev.js`). The guild stays where it is; travelling there is the caller's step.
 */
export function createStartGroundRegion() {
    const { region } = createRegion({
        seed: START_GROUND_DRAW_SEED,
        terrain: startGroundTerrain({ w: matW(), h: matH() }),
        ...startRegionGround()
    });
    return region || null;
}

/** How an ingredient reads in a practical name: the item's name without a trailing "Map". */
export function describeIngredient(itemId) {
    const item = getItem(itemId);
    return { word: String(item?.name || itemId).replace(/\s+map$/i, '').trim() };
}

/**
 * Add a Region to the Atlas. The guild stays where it is.
 *
 * @param {object} [options]
 * @param {string[]} [options.ingredients] the item ids it is written from, in slot order
 * @param {(itemId: string) => {word: string}} [options.describe] how each
 *        ingredient reads in the practical name
 * @param {number} [options.seed] the layout's seed; the flavour name is generated from it
 * @param {object|null} [options.biome] biome weights
 * @param {object|null} [options.ground] the maps' ground (`Budget.budget().ground`)
 * @param {object|null} [options.terrain] the terrain grid, as `TerrainMap.encodeTerrain` stores it
 * @param {object} [options.board] its board, built off the mat; empty by default
 * @param {string|null} [options.cellId] the world cell it is settled on
 * @returns {{success: boolean, reason?: string, region?: object}}
 */
export function createRegion({
    ingredients = [], describe = describeIngredient, seed, biome = null, ground = null, terrain = null,
    board = null, cellId = null
} = {}) {
    const atlas = ensureState();
    if (!atlas) return refuse(TEXT.REFUSE_NO_GAME);
    const items = Array.isArray(ingredients) ? ingredients.filter(id => typeof id === 'string' && id) : [];
    const region = addRecord(atlas, {
        kind: REGION_KIND.SETTLED,
        practical: practicalName(items.map(describe)),
        ingredients: items,
        seed, biome, ground, terrain, cellId,
        board: isPlainObject(board) ? board : createEmptyBoard()
    });
    // The board is built off the mat, never through `addToken`: a one-use Token it came with (a
    // chest) would lose its Encyclopedia tick once used up.
    for (const instance of Object.values(region.board.tokens || {})) noteTokenHad(instance?.typeId);
    announce('created', region.id, { cellId: region.cellId });
    return { success: true, region };
}

/** Dev console: a Region with an empty mat to travel to (`Game.Atlas.devCreateEmptyRegion()`). */
export function devCreateEmptyRegion() {
    const { region } = createRegion();
    if (region) logger.info('Atlas', `${region.id} (${region.flavourName}) is ready: Game.Atlas.travel('${region.id}')`);
    return region || null;
}

/** How each recipe reads in the practical name: its own `name`, else its item's. */
function describeRecipes(recipes) {
    const byId = new Map(recipes.map(r => [r.id, r]));
    return (id) => {
        const recipe = byId.get(id);
        if (!recipe?.name) return describeIngredient(id);
        return { word: String(recipe.name).replace(/\s+map$/i, '').trim() };
    };
}

const copy = (v) => JSON.parse(JSON.stringify(v));

/**
 * Settle a Region: the layout these recipes give with this seed becomes a Region in the Atlas. The
 * guild stays where it is; travelling there is the caller's next step. Nothing is taken: what a
 * place costs is the world map's to ask (`world/Settling.js`).
 *
 * Refuses with no game, no recipes, or a layout in which some Token found no legal spot (unless
 * `allowUnplaced`: the Region is then written without them). An ingredient that is not a recipe
 * throws (`recipeOf`).
 *
 * @param {object} options
 * @param {object[]} options.ingredients the recipes, in slot order
 * @param {number} [options.seed] the seed of the preview to write; else a fresh preview seed
 * @param {(id: string) => {word: string}} [options.describe] how each recipe
 *        reads in the practical name; by default its own `name`, else its item's
 * @param {string|null} [options.cellId] the world cell the Region is settled on
 * @param {boolean} [options.allowUnplaced] write a layout even when some Token found no room
 * @param {boolean} [options.save] save the game once written; false when the caller saves at its end
 * @returns {{success: boolean, reason?: string, unplaced?: object[], region?: object, preview?: object}}
 *          `preview` is the plan the Region was written from
 */
export function settle({ ingredients = [], seed, describe = null, cellId = null, allowUnplaced = false, save = true } = {}) {
    const atlas = ensureState();
    if (!atlas) return refuse(TEXT.REFUSE_NO_GAME);
    const slots = Array.isArray(ingredients) ? ingredients : [];
    if (!slots.length) return refuse(TEXT.REFUSE_NO_MAPS);
    const recipes = slots.map(recipeOf);
    const plan = preview(recipes, { seed });
    if (!plan.fits && !allowUnplaced) return { ...refuse(TEXT.REFUSE_NO_ROOM), unplaced: plan.layout.unplaced };

    // Its Tokens are named after the Region they are written into, the id `createRegion` gives next.
    const board = regionBoard(plan.layout, nextRegionId(atlas));
    const { region } = createRegion({
        ingredients: plan.ingredients,
        describe: describe || describeRecipes(recipes),
        seed: plan.seed,
        biome: { ...plan.summary.biomes },
        ground: copy(plan.summary.ground),
        terrain: copy(plan.layout.terrain),
        board,
        cellId
    });
    // Its own time runs the first time the guild arrives (`travel`), so it opens grown.
    region.unopened = true;
    if (save) saveNow();
    return { success: true, region, preview: plan };
}

// ---------------------------------------------------------------------------
// Dev console: placeholder map recipes, written for free
// ---------------------------------------------------------------------------

/** The dev recipes `names` pick out ('forest', 'mountain_camp', ...). */
function devRecipes(names) {
    return (Array.isArray(names) ? names : [names]).map(name => {
        const recipe = DEV_MAPS[name];
        if (!recipe) throw new TypeError(`No dev map "${name}"; there are ${Object.keys(DEV_MAPS).join(', ')}`);
        return recipe;
    });
}

/**
 * Dev console: what `names` would write
 * (`Game.Atlas.devPreview(['mountain_camp'])`): the Node Summary in words and the layout
 * drawn in text. `devSettle(names, seed)` settles exactly this layout.
 */
export function devPreview(names = ['forest'], seed) {
    const plan = preview(devRecipes(names), { seed });
    const summary = describeSummary(plan.summary).text;
    const picture = asciiLayout(plan.layout, { artRadius: artRadiusOf });
    logger.info('Atlas', `Seed ${plan.seed}${plan.fits ? '' : ' (some Tokens found no room: try another seed)'}\n${summary}\n${picture}`);
    return { seed: plan.seed, fits: plan.fits, summary, picture, preview: plan };
}

/** Dev console: settle `names` for free (`Game.Atlas.devSettle(['forest', 'mountain'], seed)`). */
export function devSettle(names = ['forest'], seed) {
    const result = settle({ ingredients: devRecipes(names), seed });
    if (result.success) {
        const { id, practicalName: practical, flavourName: flavour } = result.region;
        logger.info('Atlas', `${id}, ${practical} (${flavour}), is settled: Game.Atlas.travel('${id}')`);
    } else {
        logger.warn('Atlas', `Not settled: ${result.reason}`);
    }
    return result;
}

// ---------------------------------------------------------------------------
// The Region list
// ---------------------------------------------------------------------------

/** Give Region `id` a new flavour name (trimmed, at most `FLAVOUR_NAME_MAX` characters). */
export function rename(id, name) {
    const region = getRegion(id);
    if (!region) return refuse(TEXT.REFUSE_NO_REGION);
    const clean = String(name ?? '').trim().slice(0, FLAVOUR_NAME_MAX).trim();
    if (!clean) return refuse(TEXT.REFUSE_EMPTY_NAME);
    region.flavourName = clean;
    announce('renamed', id);
    return { success: true, name: clean };
}

// ---------------------------------------------------------------------------
// Travel
// ---------------------------------------------------------------------------

/** The middle of the mat, where the Hall stands in a Region it has never been to, unless its ground says. */
function matCentre() {
    return { x: Math.round(matW() / 2), y: Math.round(matH() / 2) };
}

/** What a save would write: a board kept this way comes back exactly as a load would bring it. */
function frozenCopy(board) {
    return JSON.parse(JSON.stringify(board));
}

/**
 * Every half-done work cycle on the board the guild arrives at starts again from zero: heroes
 * arrive with no claim, so the cycle a hero takes up is a new one and fires its start (a drink's
 * dose, On Work Start). Growth, ripening, refill and spawn run on their own clocks and keep them.
 * ⚠️ Travel only: a reload keeps a cycle's progress.
 */
function startWorkCyclesFresh(board) {
    for (const token of Object.values(board?.tokens || {})) {
        if (token && token.cycleElapsedMs > 0) token.cycleElapsedMs = 0;
        if (token && token.secondElapsedMs > 0) token.secondElapsedMs = 0;
    }
}

/** Bank the loot on the floor; what the Bank cannot take stays where it lies. */
function bankFloorLoot() {
    const banked = SpriteLayer.getSprites().length ? SpriteLayer.collectAll() : 0;
    return { banked, leftOnFloor: SpriteLayer.getSprites().length };
}

/** Take the Hall off the mat, noting where it stood. */
function liftTravellers() {
    const travellers = BoardState.tokens().filter(t => isGuildHall(t));
    const spots = {};
    for (const t of travellers) {
        spots[t.id] = { x: t.x, y: t.y, placedAt: t.placedAt };
        BoardState.removeToken(t.id);
    }
    return { travellers, spots };
}

/**
 * Put the travelling Hall down. Back in a Region it stood in, exactly where it stood and in the same
 * place in the arrival order; anywhere else, at the nearest clear spot to `aim`, arriving last.
 */
function putDown(instance, remembered, aim) {
    if (remembered && Number.isFinite(remembered.x) && Number.isFinite(remembered.y)) {
        if (Number.isInteger(remembered.placedAt)) instance.placedAt = remembered.placedAt;
        BoardState.addToken(instance, remembered.x, remembered.y);
        return;
    }
    const spot = MatPlacement.findSpotAnywhere(instance.typeId, aim, { excludeId: instance.id }) || aim;
    delete instance.placedAt;
    BoardState.addToken(instance, spot.x, spot.y);
}

/**
 * Where the Hall lands in a Region it has never stood in: where its ground says (a ground made by the
 * terrain shares stores the dry spot its layout kept round), else the middle.
 */
function hallAim(region) {
    const spot = region?.terrain?.hall;
    return spot && Number.isFinite(spot.x) && Number.isFinite(spot.y) ? { x: spot.x, y: spot.y } : matCentre();
}

/** The Hall at its old spot here, else where its ground says. */
function landTravellers(travellers, remembered, region) {
    for (const t of travellers) putDown(t, remembered[t.id], hallAim(region));
}

/**
 * Move the whole guild to Region `id`, and save (unless `save` is false: the caller saves at its end).
 *
 * @returns {{success: boolean, reason?: string, fromRegionId?: string, toRegionId?: string,
 *          banked?: number, leftOnFloor?: number}} `banked`: loot piles taken into the Bank on
 *          leaving; `leftOnFloor`: piles the Bank could not take, left on the old Region's floor
 */
export function travel(id, { save = true } = {}) {
    const atlas = ensureState();
    if (!atlas) return refuse(TEXT.REFUSE_NO_GAME);
    const to = atlas.regions[id];
    if (!to) return refuse(TEXT.REFUSE_NO_REGION);
    if (id === atlas.activeRegionId) return refuse(TEXT.REFUSE_ALREADY_HERE);
    if (CatchUp.isRunning()) return refuse(TEXT.REFUSE_CATCHING_UP);
    const from = atlas.regions[atlas.activeRegionId];

    const floor = bankFloorLoot();
    const { travellers, spots } = liftTravellers();
    from.travellers = spots;
    from.board = frozenCopy(GameState.state.board);

    GameState.state.board = isPlainObject(to.board) ? to.board : createEmptyBoard();
    to.board = null;
    atlas.activeRegionId = to.id;
    landTravellers(travellers, isPlainObject(to.travellers) ? to.travellers : {}, to);
    to.travellers = {};
    startWorkCyclesFresh(GameState.state.board);
    // A Region left on a bigger mat than this game's: what stands past the edge comes back inside.
    MatResize.fitToMat();

    EventBus.publish(ENGINE_EVENTS.BOARD_SWAPPED, { fromRegionId: from.id, toRegionId: to.id });
    // A place the map wrote is opened grown, once, on the board every system has just taken up.
    if (to.unopened === true) {
        to.unopened = false;
        openPlace(to);
    }
    announce('travelled', to.id);
    EventBus.publish(ENGINE_EVENTS.GAME_RESET, { reason: 'travel' });
    EventBus.publish(ENGINE_EVENTS.STATE_CHANGED);
    EventBus.publish(ENGINE_EVENTS.HEROES_UPDATED);
    if (save) saveNow();
    logger.info('Atlas', `The guild travelled from ${from.id} to ${to.id}`);
    return { success: true, fromRegionId: from.id, toRegionId: to.id, ...floor };
}
