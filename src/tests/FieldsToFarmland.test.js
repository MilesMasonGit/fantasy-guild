// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach, afterAll, vi } from 'vitest';
import {
    FARMLAND, FIELD, PATCH, BUSH, CAMP, WHEAT_SEED, WHEAT, PLANK, PLANT_FIELD, PLANT_PATCH, PLANT_BUSH, GROW_MS
} from './fixtures/farmland.js';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import { GameState } from '../state/GameState.js';
import { GAME_VERSION } from '../state/StateSchema.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as HeroMotion from '../systems/board/HeroMotion.js';
import * as Planting from '../systems/board/Planting.js';
import * as Flags from '../systems/board/Flags.js';
import * as StationRecipe from '../systems/board/StationRecipe.js';
import * as Charges from '../systems/board/Charges.js';
import { AudioSystem } from '../systems/core/AudioSystem.js';
import { fieldsToFarmland, tokenCarried } from '../systems/core/fieldsToFarmland.js';
import { migrateState } from '../systems/core/SaveMigration.js';
import { getTokenType } from '../config/registries/tokenRegistry.js';
import { recipesForFoundation } from '../config/registries/recipePoolRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import * as fixtures from '../../bench/fixtures.mjs';
import { countedRandom } from './fixtures/countedRandom.js';
import { stopSaveLoop } from './fixtures/saveLoop.js';

/**
 * ⭐ A save written while a Field grew its own crop, loaded on content where the Field is Farmland's
 * work (`fieldsToFarmland.js`). The fixture is the content after such a change: its Wheat Field
 * (`FIELD`) is an ordinary Token that goes back to its Farmland, the crops it grew are planting
 * recipes with their old ids, and a Herb Garden's type (`GONE`) is no more. Each saved Field is
 * written as the old Field wrote it (`Fields.js`: `field: { cropId, ripe, left, full, seedOwed }`,
 * `clocks.fieldMs`, the crop picked in `selectedRecipeId`, and no charge count: a station never wears).
 */

const GONE = 'fl_herb_garden_gone';
const PAID = Object.freeze({ items: [{ itemId: PLANK, quantity: 5 }], coins: 10 });
const LAND = { x: 700, y: 500 };
const CAMP_AT = { x: 700, y: 650 };

/** An old Field as the save held it, built on Farmland unless told otherwise. */
const oldField = (extra = {}) => ({
    id: 'tok_old', typeId: FIELD, usesRemaining: null, cycleElapsedMs: 0, origin: 'placed', x: 10, y: 20, placedAt: 3,
    builtOn: FARMLAND, paid: structuredClone(PAID), ...extra
});
const carried = (token) => tokenCarried(structuredClone(token));

describe('an old Field, case by case', () => {
    it('growing: its Farmland grows that crop for the time it has left, owing no seed it never took', () => {
        const out = carried(oldField({ selectedRecipeId: PLANT_FIELD, field: { cropId: PLANT_FIELD, seedOwed: true }, clocks: { fieldMs: 12_000, other: 5 } }));
        expect(out).toEqual({
            id: 'tok_old', typeId: FARMLAND, origin: 'placed', x: 10, y: 20, placedAt: 3, paid: PAID,
            growing: { recipeId: PLANT_FIELD, seeds: [] }, clocks: { other: 5, plantMs: 12_000 }
        });
    });

    it('growing with its seed paid (an older save): the planting holds the seeds', () => {
        const out = carried(oldField({ field: { cropId: PLANT_FIELD }, clocks: { fieldMs: 4000 } }));
        expect(out.growing).toEqual({ recipeId: PLANT_FIELD, seeds: [{ itemId: WHEAT_SEED, quantity: 2 }] });
        expect(out.clocks).toEqual({ plantMs: 4000 });
    });

    it('ripe and part harvested: what it grows into, on its Farmland, with the harvests it had left', () => {
        const out = carried(oldField({ selectedRecipeId: PLANT_FIELD, cycleElapsedMs: 700, field: { cropId: PLANT_FIELD, ripe: true, left: 2, full: 3 }, clocks: { fieldMs: 0 } }));
        expect(out).toEqual({
            id: 'tok_old', typeId: FIELD, usesRemaining: 2, cycleElapsedMs: 700, origin: 'placed', x: 10, y: 20, placedAt: 3,
            builtOn: FARMLAND, planted: { recipeId: PLANT_FIELD, foundationPaid: PAID }
        });
    });

    it('ripe in an older shape: its old count, else what it ripened with, else the grown Token\'s own', () => {
        expect(carried(oldField({ field: { cropId: PLANT_FIELD, load: 2.6 } })).usesRemaining).toBe(2);
        expect(carried(oldField({ field: { cropId: PLANT_FIELD, ripe: true, full: 3 } })).usesRemaining).toBe(3);
        expect(carried(oldField({ field: { cropId: PLANT_FIELD, ripe: true } })).usesRemaining).toBe(3);
    });

    it('empty, stopped for a seed, never sown or never touched: its Farmland, empty, keeping what it cost', () => {
        const empty = { id: 'tok_old', typeId: FARMLAND, origin: 'placed', x: 10, y: 20, placedAt: 3, paid: PAID };
        expect(carried(oldField({ selectedRecipeId: PLANT_FIELD, field: {}, clocks: { fieldMs: 0 } }))).toEqual(empty);
        expect(carried(oldField({ selectedRecipeId: PLANT_FIELD }))).toEqual(empty);
        expect(carried(oldField())).toEqual(empty);
    });

    it('a crop the content no longer plants leaves its Farmland empty', () => {
        const out = carried(oldField({ field: { cropId: 'recipe_gone', ripe: true, left: 2 } }));
        expect(out.typeId).toBe(FARMLAND);
        expect(out.growing).toBeUndefined();
    });

    it('a Starter Camp Field (no Farmland under it, laid with the camp) becomes the Farmland that grows it, still the camp\'s', () => {
        const camp = { id: 'tok_camp', typeId: FIELD, usesRemaining: null, origin: 'placed', fixture: 'camp', x: 1, y: 2, placedAt: 0, clocks: { fieldMs: 0 } };
        // Any Farmland that grows a Wheat Field (the fixture's beside the content's own).
        const growsField = (typeId) => recipesForFoundation(getTokenType(typeId)).some(r => r.id === PLANT_FIELD);
        const empty = carried(camp);
        expect(growsField(empty.typeId)).toBe(true);
        expect(empty).toEqual({ id: 'tok_camp', typeId: empty.typeId, origin: 'placed', fixture: 'camp', x: 1, y: 2, placedAt: 0 });
        const ripe = carried({ ...camp, field: { cropId: PLANT_FIELD, ripe: true, left: 1, full: 3 } });
        expect(ripe).toMatchObject({ typeId: FIELD, planted: { recipeId: PLANT_FIELD }, usesRemaining: 1, fixture: 'camp' });
        expect(growsField(ripe.builtOn)).toBe(true);
        expect(ripe.planted.foundationPaid).toBeUndefined();
    });

    it('a Herb Garden whose type is gone: its crop carries over as any Field\'s, and one never sown is its Farmland', () => {
        expect(carried(oldField({ typeId: GONE, field: { cropId: PLANT_PATCH, ripe: true, left: 1, full: 2 } })))
            .toMatchObject({ typeId: PATCH, builtOn: FARMLAND, usesRemaining: 1, planted: { recipeId: PLANT_PATCH, foundationPaid: PAID } });
        expect(carried(oldField({ typeId: GONE, selectedRecipeId: PLANT_PATCH }))).toMatchObject({ typeId: FARMLAND, paid: PAID });
        expect(carried(oldField({ typeId: GONE }))).toMatchObject({ typeId: FARMLAND, paid: PAID });
    });

    it('a hero\'s work, a demolition mark and anything else it holds stay with it', () => {
        const out = carried(oldField({ demolish: true, tether: 'tok_x', field: { cropId: PLANT_FIELD }, clocks: { fieldMs: 1 } }));
        expect(out).toMatchObject({ id: 'tok_old', demolish: true, tether: 'tok_x', typeId: FARMLAND });
    });

    it('leaves alone everything that is no old Field', () => {
        const alone = [
            { id: 'a', typeId: FARMLAND, paid: PAID },
            { id: 'b', typeId: FARMLAND, growing: { recipeId: PLANT_FIELD, seeds: [] }, clocks: { plantMs: 5 } },
            { id: 'c', typeId: FIELD, usesRemaining: 2, builtOn: FARMLAND, planted: { recipeId: PLANT_FIELD } },
            // A wild one a map laid: it holds its charges.
            { id: 'd', typeId: FIELD, usesRemaining: 3 },
            { id: 'e', typeId: FIELD, usesRemaining: 0, clocks: { respawnMs: 9 } },
            { id: 'f', typeId: BUSH, usesRemaining: 1, builtOn: FARMLAND, planted: { recipeId: PLANT_BUSH } },
            // A Token of a deleted type standing on nothing, or on no Farmland: kept as it was, for content that comes back.
            { id: 'g', typeId: GONE },
            { id: 'h', typeId: GONE, builtOn: 'fl_gone_foundation' },
            { id: 'i', typeId: CAMP, usesRemaining: null },
            'not a token', null
        ];
        for (const t of alone) expect(tokenCarried(t)).toBe(t);
    });

    it('every mat of the save, the Regions\' too, and the same state when there is nothing to carry', () => {
        const state = {
            board: { tokens: { tok_old: oldField(), a: { id: 'a', typeId: FARMLAND } } },
            atlas: { regions: { r1: { board: { tokens: { tok_r: { ...oldField(), id: 'tok_r', field: { cropId: PLANT_FIELD }, clocks: { fieldMs: 3 } } } } }, r2: { board: { tokens: {} } } } }
        };
        const out = fieldsToFarmland(state);
        expect(out.board.tokens.tok_old.typeId).toBe(FARMLAND);
        expect(out.board.tokens.a).toBe(state.board.tokens.a);
        expect(out.atlas.regions.r1.board.tokens.tok_r.growing.recipeId).toBe(PLANT_FIELD);
        expect(out.atlas.regions.r2).toBe(state.atlas.regions.r2);
        expect(state.board.tokens.tok_old.typeId).toBe(FIELD);
        const clean = { board: { tokens: { a: { id: 'a', typeId: FARMLAND } } } };
        expect(fieldsToFarmland(clean)).toBe(clean);
    });

    it('runs as a save loads (`migrateState`)', () => {
        const migrated = migrateState({ board: { tokens: { tok_old: oldField({ field: { cropId: PLANT_FIELD, ripe: true, left: 1 } }) } } }, GAME_VERSION);
        expect(migrated.board.tokens.tok_old).toMatchObject({ typeId: FIELD, usesRemaining: 1, builtOn: FARMLAND });
    });
});

class SilentAudio {
    constructor() { this.paused = true; this.currentTime = 0; }
    play() { return Promise.resolve(); }
    pause() {}
    addEventListener() {}
    removeEventListener() {}
}

const { stream, seeded } = countedRandom();
const realRandom = Math.random;

/** Farmland at its point with a farmer ordered onto it, saved; `edit` rewrites the saved Token as an old Field; loaded. */
async function loadOldField(edit) {
    stream.state = 41;
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    const [farmer] = fixtures.makeHeroes(1, { farming: 10, construction: 5 });
    const land = fixtures.placeAt(FARMLAND, LAND.x, LAND.y);
    fixtures.placeAt(CAMP, CAMP_AT.x, CAMP_AT.y);
    TileModifiers.rebuildAll();
    expect(fixtures.orderAt(farmer.id, LAND).success).toBe(true);

    SaveManager.currentSlot = 1;
    expect(SaveManager.save(false)).toBeTruthy();
    const key = SaveManager.getSlotKey(1);
    const data = JSON.parse(localStorage.getItem(key));
    const saved = savedTokens(data).find(t => t.id === land.id);
    edit(saved);
    localStorage.setItem(key, JSON.stringify(data));
    expect(await SaveManager.loadSlot(1, { catchUp: false })).toBe(true);
    return { farmer, token: BoardState.getTokenById(land.id) };
}

function savedTokens(node, out = []) {
    if (!node || typeof node !== 'object') return out;
    if (typeof node.typeId === 'string' && Number.isFinite(node.x)) out.push(node);
    for (const value of Object.values(node)) savedTokens(value, out);
    return out;
}

/** Rewrite a saved Farmland as the Field built on it, holding `field`. */
const asOldField = (field, extra = {}) => (t) => {
    Object.assign(t, { typeId: FIELD, builtOn: FARMLAND, paid: structuredClone(PAID), usesRemaining: null, selectedRecipeId: PLANT_FIELD, ...extra });
    if (field) t.field = field;
};

function playFor(ms, step = 1000) {
    for (let t = 0; t < ms; t += step) GameLoop.runHandlers(step);
}

const goods = (id) => InventoryManager.getItemCount(id) + SpriteLayer.countOnBoard(id);

describe('⭐ an old save in the game: it loads, grows, is harvested and goes back to Farmland', () => {
    beforeAll(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.stubGlobal('Audio', SilentAudio);
        Math.random = seeded;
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

    it('a growing Field loads as its Farmland growing the crop, grows for the time it had left and becomes the Field, its farmer still on it', async () => {
        const { farmer, token } = await loadOldField(asOldField({ cropId: PLANT_FIELD, seedOwed: true }, { clocks: { fieldMs: 12_000 } }));
        expect(token.typeId).toBe(FARMLAND);
        expect(token.growing).toEqual({ recipeId: PLANT_FIELD, seeds: [] });
        expect(Planting.nextGrowing(token).inMs).toBe(GROW_MS[PLANT_FIELD] - 12_000);
        expect(Flags.pinnedIdOf(farmer.id)).toBe(token.id);
        expect(InventoryManager.getItemCount(WHEAT_SEED)).toBe(0);

        playFor(GROW_MS[PLANT_FIELD] - 12_000 + 1000);
        const field = BoardState.tokens().find(t => t.x === LAND.x && t.y === LAND.y);
        expect(field).toMatchObject({ typeId: FIELD, builtOn: FARMLAND, planted: { recipeId: PLANT_FIELD, foundationPaid: PAID } });
        expect(Flags.pinnedIdOf(farmer.id)).toBe(field.id);
    }, 60_000);

    it('a ripe, part-harvested Field loads with its harvests left; its farmer harvests it out and it is Farmland again, with what it cost', async () => {
        const { farmer, token } = await loadOldField(asOldField({ cropId: PLANT_FIELD, ripe: true, left: 2, full: 3 }, { clocks: { fieldMs: 0 } }));
        expect(token).toMatchObject({ typeId: FIELD, usesRemaining: 2, builtOn: FARMLAND, planted: { recipeId: PLANT_FIELD, foundationPaid: PAID } });
        expect(Charges.isUnlimited(token)).toBe(false);
        expect(Flags.pinnedIdOf(farmer.id)).toBe(token.id);

        playFor(20_000);
        const land = BoardState.tokens().find(t => t.x === LAND.x && t.y === LAND.y);
        expect(land.typeId).toBe(FARMLAND);
        expect(land.paid).toEqual(PAID);
        expect(goods(WHEAT)).toBeGreaterThanOrEqual(2);
    }, 60_000);

    it('a Field never touched would be an endless one; it loads as its Farmland, ready to plant', async () => {
        const { token } = await loadOldField(asOldField(null, { selectedRecipeId: undefined }));
        expect(token.typeId).toBe(FARMLAND);
        expect(token.field).toBeUndefined();
        InventoryManager.addItem(WHEAT_SEED, 2);
        expect(Planting.plant(token, PLANT_FIELD)).toEqual({ success: true });
    }, 60_000);

    it('Farmland with a build of a deleted recipe under way: nothing of it was paid, and a planting can be picked', async () => {
        const { token } = await loadOldField((t) => { t.selectedRecipeId = 'recipe_build_gone'; t.cycleElapsedMs = 3000; });
        expect(token.typeId).toBe(FARMLAND);
        expect(StationRecipe.selectedRecipe(token)).toBeNull();
        expect(InventoryManager.getItemCount(PLANK)).toBe(0);
        InventoryManager.addItem(WHEAT_SEED, 2);
        expect(Planting.plant(token, PLANT_FIELD)).toEqual({ success: true });
        expect(token.cycleElapsedMs).toBe(0);
    }, 60_000);

    it('a Field marked for demolition keeps the mark: growing, its clearing empties the Farmland', async () => {
        const { token } = await loadOldField(asOldField({ cropId: PLANT_FIELD, seedOwed: true }, { demolish: true, clocks: { fieldMs: 5000 } }));
        expect(token.demolish).toBe(true);
        expect(Planting.clearingOf(token)).toBe('empty');
        expect(Planting.clearLoses(token)).toEqual([]);
    }, 60_000);
});
