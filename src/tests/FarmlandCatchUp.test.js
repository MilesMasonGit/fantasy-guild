// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach, afterAll, vi } from 'vitest';
import {
    FARMLAND, FIELD, BUSH, ORCHARD, TREE, CAMP, WHEAT_SEED, BERRY_SEED, APPLE_SEED, WHEAT, BERRY, APPLE, PLANK,
    PLANT_FIELD, PLANT_BUSH, PLANT_ORCHARD
} from './fixtures/farmland.js';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as HeroMotion from '../systems/board/HeroMotion.js';
import * as Planting from '../systems/board/Planting.js';
import * as Respawn from '../systems/board/Respawn.js';
import { AudioSystem } from '../systems/core/AudioSystem.js';
import * as CatchUp from '../systems/core/CatchUp.js';
import { auditSaveContent } from '../systems/core/ContentAudit.js';
import { followRenames } from '../systems/core/followRenames.js';
import { getRecipe } from '../config/registries/recipePoolRegistry.js';
import { plantTermsOf } from '../config/registries/tokenConstants.js';
import { resetMatTuning } from '../config/matTuning.js';
import * as fixtures from '../../bench/fixtures.mjs';
import { countedRandom } from './fixtures/countedRandom.js';
import { stopSaveLoop } from './fixtures/saveLoop.js';

/**
 * ⭐ Time away beside Farmland (brief 1260, F1), one board per kind that grows there: a Wheat Field
 * (grows, is harvested its harvests, turns back into Farmland), a Berry Bush (grows, is harvested,
 * rests, refills, is harvested again) and an Orchard (grows, spawns its trees, which are harvested
 * and refill). A Farmstead's farmer works what grows in its reach; the planting is picked before the
 * time away. Each is played in 100 ms steps, in 1000 ms steps and through the game's own catch-up,
 * and stands in the same place at a look part-way and at the end: the same Tokens where they were,
 * the same charges, clocks and records, the same goods and seeds, the same random draws.
 *
 * Then saves: one taken at each stage loads to the same stage and goes on as if never saved.
 */

const NOW = 1_800_000_000_000;
const LAND = { x: 700, y: 500 };
const CAMP_AT = { x: 700, y: 650 };

class SilentAudio {
    constructor() { this.paused = true; this.currentTime = 0; }
    play() { return Promise.resolve(); }
    pause() {}
    addEventListener() {}
    removeEventListener() {}
}

const { stream, seeded } = countedRandom();
const realRandom = Math.random;
const motion = { state: 7 };
function motionRandom() {
    motion.state = (motion.state + 0x6D2B79F5) | 0;
    let t = motion.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const KINDS = {
    field: { recipeId: PLANT_FIELD, firstMs: 33_000, awayMs: 180_000, supports: ['fl_composter'] },
    bush: { recipeId: PLANT_BUSH, firstMs: 45_000, awayMs: 180_000, supports: [] },
    orchard: { recipeId: PLANT_ORCHARD, firstMs: 75_000, awayMs: 240_000, supports: [] }
};

/** A board with Farmland planted with `kind`'s recipe and a farmer at a Farmstead beside it. */
function buildBoard(kind) {
    stream.state = 41;
    stream.draws = 0;
    motion.state = 7;
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    const [farmer] = fixtures.makeHeroes(1, { farming: 10, forestry: 5, construction: 5 });
    const land = fixtures.placeAt(FARMLAND, LAND.x, LAND.y);
    land.paid = { items: [{ itemId: PLANK, quantity: 2 }], coins: 10 };
    fixtures.placeAt(CAMP, CAMP_AT.x, CAMP_AT.y);
    for (const [i, id] of KINDS[kind].supports.entries()) fixtures.placeAt(id, LAND.x + 150, LAND.y - 100 * i);
    for (const { itemId, quantity } of plantTermsOf(getRecipe(KINDS[kind].recipeId)).seeds) InventoryManager.addItem(itemId, quantity);
    TileModifiers.rebuildAll();
    expect(Planting.plant(land, KINDS[kind].recipeId)).toEqual({ success: true });
    expect(fixtures.orderAt(farmer.id, CAMP_AT).success).toBe(true);
}

const GOODS = [WHEAT, BERRY, APPLE, WHEAT_SEED, BERRY_SEED, APPLE_SEED];

/** The board as it stands, without the instance ids a transform draws afresh: a tether names its owner's arrival order. */
function snapshot() {
    const byId = new Map(BoardState.tokens().map(t => [t.id, t]));
    const tokens = BoardState.tokens()
        .filter(t => t.typeId !== CAMP && !t.typeId.startsWith('fl_composter'))
        .sort((a, b) => a.placedAt - b.placedAt)
        .map(t => ({
            typeId: t.typeId, x: t.x, y: t.y, placedAt: t.placedAt, uses: t.usesRemaining ?? null,
            cycle: t.cycleElapsedMs ?? 0, clocks: t.clocks ? { ...t.clocks } : null,
            builtOn: t.builtOn ?? null, planted: t.planted ?? null, growing: t.growing ?? null, paid: t.paid ?? null,
            tether: t.tether ? (byId.get(t.tether)?.placedAt ?? 'gone') : null
        }));
    const goods = Object.fromEntries(GOODS.map(id => [id, InventoryManager.getItemCount(id) + SpriteLayer.countOnBoard(id)]));
    return { tokens, goods, draws: stream.draws };
}

function plainLoop(kind, step) {
    buildBoard(kind);
    const { firstMs, awayMs } = KINDS[kind];
    let t = 0;
    for (; t < firstMs; t += step) GameLoop.runHandlers(step);
    const first = snapshot();
    for (; t < awayMs; t += step) GameLoop.runHandlers(step);
    return { first, last: snapshot() };
}

async function caughtUp(kind) {
    buildBoard(kind);
    const { firstMs, awayMs } = KINDS[kind];
    const away = { save: false, yieldFn: () => Promise.resolve() };
    await CatchUp.run({ ...away, savedAt: NOW - firstMs, now: NOW });
    const first = snapshot();
    await CatchUp.run({ ...away, savedAt: NOW, now: NOW + awayMs - firstMs });
    return { first, last: snapshot() };
}

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.stubGlobal('Audio', SilentAudio);
    Math.random = seeded;
    HeroMotion.setRandomForTests(motionRandom);
    SettingsManager.init();
    EngineBootstrap.init();
    AudioSystem.init();
    GameLoop.stop();
});

afterEach(stopSaveLoop);

afterAll(() => {
    Math.random = realRandom;
    HeroMotion.setRandomForTests();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetMatTuning();
});

const typesOf = (snap) => snap.tokens.map(t => t.typeId);

describe('⭐ time away beside Farmland: the same in 100 ms and 1000 ms steps and through the catch-up', () => {
    it('a Wheat Field grows, is harvested its harvests (the Composter\'s too) and turns back into Farmland', async () => {
        const small = plainLoop('field', 100);
        const big = plainLoop('field', 1000);
        expect(big.first).toEqual(small.first);
        expect(big.last).toEqual(small.last);
        expect(await caughtUp('field')).toEqual(small);

        // 33 s in: the Field stands, being harvested, of 5 harvests.
        expect(typesOf(small.first)).toEqual([FIELD]);
        expect(small.first.tokens[0].uses).toBeGreaterThan(0);
        expect(small.first.tokens[0].uses).toBeLessThan(5);
        expect(small.first.tokens[0].builtOn).toBe(FARMLAND);
        // At the end: Farmland again, with what it cost, waiting for a pick; five harvests of wheat.
        expect(typesOf(small.last)).toEqual([FARMLAND]);
        expect(small.last.tokens[0]).toMatchObject({ growing: null, builtOn: null, paid: { items: [{ itemId: PLANK, quantity: 2 }], coins: 10 } });
        // One a harvest at least (the hero's own Farming perks may add to it).
        expect(small.last.goods[WHEAT]).toBeGreaterThanOrEqual(5);
        expect(small.last.goods[WHEAT_SEED]).toBe(0);
    }, 120_000);

    it('a Berry Bush grows, is harvested, rests, refills and is harvested again, and stays', async () => {
        const small = plainLoop('bush', 100);
        const big = plainLoop('bush', 1000);
        expect(big.first).toEqual(small.first);
        expect(big.last).toEqual(small.last);
        expect(await caughtUp('bush')).toEqual(small);

        expect(typesOf(small.first)).toEqual([BUSH]);
        expect(typesOf(small.last)).toEqual([BUSH]);
        expect(small.last.tokens[0].builtOn).toBe(FARMLAND);
        // Two a fill, several fills in the time away.
        expect(small.last.goods[BERRY]).toBeGreaterThanOrEqual(6);
    }, 120_000);

    it('an Orchard grows and spawns its trees, which are harvested and refill', async () => {
        const small = plainLoop('orchard', 100);
        const big = plainLoop('orchard', 1000);
        expect(big.first).toEqual(small.first);
        expect(big.last).toEqual(small.last);
        expect(await caughtUp('orchard')).toEqual(small);

        expect(typesOf(small.first)[0]).toBe(ORCHARD);
        const trees = small.last.tokens.filter(t => t.typeId === TREE);
        expect(trees.length).toBe(2);
        expect(trees.every(t => t.tether === small.last.tokens[0].placedAt)).toBe(true);
        expect(small.last.goods[APPLE]).toBeGreaterThanOrEqual(4);
        expect(small.last.draws).toBeGreaterThan(0);
    }, 120_000);
});

/** The saved Token at a point, wherever the save keeps it. */
function savedTokens(node, out = []) {
    if (!node || typeof node !== 'object') return out;
    if (typeof node.typeId === 'string' && Number.isFinite(node.x)) out.push(node);
    for (const value of Object.values(node)) savedTokens(value, out);
    return out;
}

/** Save to slot 1, let `edit` change the saved Token on the Farmland's point, load without a catch-up. */
async function saveAndLoad(edit = null) {
    SaveManager.currentSlot = 1;
    expect(SaveManager.save(false)).toBeTruthy();
    const key = SaveManager.getSlotKey(1);
    const data = JSON.parse(localStorage.getItem(key));
    const token = savedTokens(data).find(t => t.x === LAND.x && t.y === LAND.y);
    expect(token).toBeTruthy();
    if (edit) {
        edit(token, data);
        localStorage.setItem(key, JSON.stringify(data));
    }
    expect(await SaveManager.loadSlot(1, { catchUp: false })).toBe(true);
    return BoardState.tokens().find(t => t.x === LAND.x && t.y === LAND.y);
}

function playFor(ms, step = 1000) {
    for (let t = 0; t < ms; t += step) GameLoop.runHandlers(step);
}

describe('⭐ a save taken at each stage loads to it and goes on', () => {
    it('growing: the planting and its clock load as saved, and it becomes the Field when it would have', async () => {
        const plain = plainLoop('field', 1000);
        buildBoard('field');
        playFor(12_000);
        const land = await saveAndLoad();
        expect(land.typeId).toBe(FARMLAND);
        expect(land.growing).toEqual({ recipeId: PLANT_FIELD, seeds: [{ itemId: WHEAT_SEED, quantity: 2 }] });
        expect(land.clocks.plantMs).toBe(12_000);
        expect(Planting.nextGrowing(land).inMs).toBe(18_000);
        playFor(KINDS.field.firstMs - 12_000);
        expect(snapshot().tokens.map(t => ({ ...t, placedAt: 0 }))).toEqual(plain.first.tokens.map(t => ({ ...t, placedAt: 0 })));
    }, 60_000);

    it('grown: the Field keeps its Farmland, what was planted and its harvests left', async () => {
        buildBoard('field');
        playFor(31_000);
        const before = BoardState.tokens().find(t => t.typeId === FIELD);
        const field = await saveAndLoad();
        expect(field.typeId).toBe(FIELD);
        expect(field.builtOn).toBe(FARMLAND);
        expect(field.planted).toEqual(before.planted);
        expect(field.usesRemaining).toBe(before.usesRemaining);
    }, 60_000);

    it('spent: saved at its last harvest, it loads resting and turns back into Farmland on the next tick', async () => {
        buildBoard('field');
        playFor(31_000);
        const field = await saveAndLoad((token) => { token.usesRemaining = 0; });
        expect(Respawn.restingMode(field)).toBe(Respawn.RETURN);
        playFor(1000);
        const land = BoardState.tokens().find(t => t.x === LAND.x && t.y === LAND.y);
        expect(land.typeId).toBe(FARMLAND);
        expect(land.paid).toEqual({ items: [{ itemId: PLANK, quantity: 2 }], coins: 10 });
    }, 60_000);

    it('back to Farmland: it loads empty, with its price, ready to plant', async () => {
        buildBoard('field');
        playFor(KINDS.field.awayMs);
        const land = await saveAndLoad();
        expect(land.typeId).toBe(FARMLAND);
        expect(land.growing).toBeUndefined();
        expect(land.paid).toEqual({ items: [{ itemId: PLANK, quantity: 2 }], coins: 10 });
        InventoryManager.addItem(BERRY_SEED, 1);
        expect(Planting.pickRefusal(land, PLANT_BUSH)).toBeNull();
    }, 60_000);

    it('an older save with none of it loads as before, and a deleted planting is named, not dropped', async () => {
        buildBoard('field');
        const land = await saveAndLoad((token) => { delete token.growing; delete token.clocks; });
        expect(land.typeId).toBe(FARMLAND);
        expect(Planting.isGrowing(land)).toBe(false);

        const state = { board: { tokens: {
            a: { id: 'a', typeId: FARMLAND, x: 1, y: 1, growing: { recipeId: 'recipe_gone', seeds: [] } },
            b: { id: 'b', typeId: BUSH, x: 2, y: 2, builtOn: 'token_gone' }
        } } };
        const ghosts = auditSaveContent(state);
        expect(ghosts).toEqual(expect.arrayContaining([
            expect.objectContaining({ kind: 'recipe', id: 'recipe_gone' }),
            expect.objectContaining({ kind: 'Token', id: 'token_gone' })
        ]));
        // A rename the CMS recorded is followed in the Farmland a Token stands on and the seeds it holds.
        const followed = followRenames(state, {
            table: { tokens: { token_gone: FARMLAND }, items: { item_old_seed: WHEAT_SEED } },
            defined: { tokens: (id) => id !== 'token_gone', items: (id) => id !== 'item_old_seed', effects: () => true }
        });
        expect(followed.board.tokens.b.builtOn).toBe(FARMLAND);
        const seeded = followRenames({ board: { tokens: { a: { id: 'a', typeId: FARMLAND, growing: { recipeId: PLANT_FIELD, seeds: [{ itemId: 'item_old_seed', quantity: 2 }] } } } } }, {
            table: { items: { item_old_seed: WHEAT_SEED } },
            defined: { tokens: () => true, items: (id) => id !== 'item_old_seed', effects: () => true }
        });
        expect(seeded.board.tokens.a.growing.seeds).toEqual([{ itemId: WHEAT_SEED, quantity: 2 }]);
    }, 60_000);
});
