import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as Fields from '../systems/board/Fields.js';
import * as Flags from '../systems/board/Flags.js';
import * as Growth from '../systems/board/Growth.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as StationRecipe from '../systems/board/StationRecipe.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as TimedChanges from '../systems/board/TimedChanges.js';
import { LootSystem } from '../systems/combat/LootSystem.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { registerTokenTypes, getTokenType } from '../config/registries/tokenRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerRecipePools, getRecipe } from '../config/registries/recipePoolRegistry.js';
import { cropTermsOf } from '../config/registries/tokenConstants.js';
import { buildRateBook } from '../../cms/src/engine/ledger/rates.js';
import { cardLifecycle, liveCardSources } from '../ui/components/board/tokenCard.js';
import { oneInText } from '../utils/Formatters.js';
import { placeAt, clearMat } from './fixtures/mat.js';
import { migrateState } from '../systems/core/SaveMigration.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * A ripe Field ends by chance: it is harvested out and sows again, each harvest a chance to be its
 * last, one over its crop's `load` (the average harvests) unless `crop.endChance` is authored. A
 * Composter in reach lowers the chance (more harvests on average). A node that comes back holds a
 * count instead (`NodeCharges.test.js`).
 */

const SEED = 'fixture_ce_seed';
const GRAIN = 'fixture_ce_grain';
const item = (id, name) => ({
    id, name, type: 'material', sprite: 'i_wheat', description: '', tags: [],
    stackable: true, restoreAmount: 0, restoreType: '', regen: 0, equipSlot: '', value: 1
});
registerItems({ [SEED]: item(SEED, 'CE Seed'), [GRAIN]: item(GRAIN, 'CE Grain') });

const WHEAT = 'ce_recipe_wheat';
const BARLEY = 'ce_recipe_barley';
const crop = (id, cropBlock) => ({
    id, name: id, levelRequirement: 1, durationMs: 1000, xp: 1, stationKinds: ['field'],
    inputs: [], outputs: [{ itemId: GRAIN, chance: 100, minQty: 1, maxQty: 1 }], crop: cropBlock
});
registerRecipePools({
    farming: [
        // Today's count: ten harvests a crop, so one in ten to finish each harvest.
        crop(WHEAT, { growMs: 10000, load: 10 }),
        // Authored by chance, in place of the count.
        crop(BARLEY, { growMs: 10000, endChance: 25 })
    ]
});

const works = (id) => [{ id: `stm_${id}_works`, keyword: KEYWORD.STATION, payload: { skill: 'farming', stationKind: 'field' } }];
const harvest = { skill: 'farming', skillRequired: 1, cycleTimeMs: 1000, xp: 1, inputs: [], outputs: [] };

registerTokenTypes({
    ce_field: {
        id: 'ce_field', name: 'CE Field', tokenType: 'station', rarity: 'common', theme: 'fixture', uses: null,
        sprite: 't_farmland', requiresHero: true, config: harvest, statements: works('ce_field'), field: {}
    },
    ce_composter: {
        id: 'ce_composter', name: 'CE Composter', tokenType: 'buff', rarity: 'common', theme: 'fixture', uses: null,
        sprite: 's_nature', requiresHero: false,
        statements: [{
            id: 'stm_ce_compost', keyword: 'provides', to: { mode: 'id', value: 'ce_field' }, reach: 'nearby',
            payload: { type: EFFECT_TYPES.CROP_LOAD, bucket: 'flat', value: 1 }
        }]
    }
});

function hero(id, skills) {
    const out = {};
    for (const [s, level] of Object.entries(skills)) out[s] = { level, xp: 0 };
    return { id, name: id, status: 'idle', level: 10, skills: out, hp: { current: 100, max: 100 } };
}

const AT = { x: 800, y: 500 };

/** `Math.random` answering `value` until the test ends (the seeded stream comes back after). */
const rollsAt = (value) => vi.spyOn(Math, 'random').mockReturnValue(value);

beforeAll(() => { Flags.init(); TimedChanges.init(); });
afterAll(() => Flags.teardown());
afterEach(() => vi.restoreAllMocks());

beforeEach(() => {
    vi.clearAllMocks();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    LootSystem.init();
    BoardCombat.init();
    BoardCombat.clearAll();
    BoardRunner.init();
    Flags.init();
    TileModifiers.clearAll();
    Growth.resetGrowthAlerts();
    clearMat();
    GameState.state.heroes = [hero('miner', { farming: 10 })];
    GameState.state.inventory.maxSlots = 50;
});

describe('the crop terms', () => {
    it('a crop: one over its load, or its authored chance; the load is the average harvests', () => {
        const wheat = cropTermsOf(getRecipe(WHEAT));
        expect(wheat).toMatchObject({ endChance: 10, load: 10 });
        const barley = cropTermsOf(getRecipe(BARLEY));
        expect(barley).toMatchObject({ endChance: 25, load: 4 });
        // No crop block: today's default of ten harvests.
        expect(cropTermsOf({ id: 'x' })).toMatchObject({ endChance: 10, load: 10 });
    });
});

describe('the average stays', () => {
    it('a Field of ten harvests gives ten on average, and its sowing comes after the last', () => {
        const field = placeAt('ce_field', AT.x, AT.y);
        const def = getTokenType('ce_field');
        expect(StationRecipe.setSelectedRecipe(field, WHEAT)).toBe(true);
        let harvests = 0;
        const crops = 3000;
        for (let i = 0; i < crops; i++) {
            Fields.clockFired(field, def);
            if (Fields.stageOf(field, def) === Fields.STAGE.GROWING) Fields.clockFired(field, def);
            expect(Fields.stageOf(field, def)).toBe(Fields.STAGE.RIPE);
            do {
                harvests++;
                Fields.harvested(field, def);
            } while (Fields.stageOf(field, def) === Fields.STAGE.RIPE);
            expect(Fields.stageOf(field, def)).toBe(Fields.STAGE.GROWING);
        }
        // One in ten: a crop's spread is about 9.5 harvests, so 3,000 crops land within 0.8 of 10.
        expect(Math.abs(harvests / crops - 10)).toBeLessThan(0.8);
    });
});

describe('a Field ends by chance; a Composter lowers it', () => {
    function ripe(typeId = 'ce_field', recipeId = WHEAT) {
        const field = placeAt(typeId, AT.x, AT.y);
        TileModifiers.rebuildAround([AT]);
        expect(StationRecipe.setSelectedRecipe(field, recipeId)).toBe(true);
        const def = getTokenType(typeId);
        Fields.clockFired(field, def);
        Fields.clockFired(field, def);
        expect(Fields.stageOf(field, def)).toBe(Fields.STAGE.RIPE);
        return field;
    }

    it('ripe, it holds no count: one in ten to finish each harvest', () => {
        const field = ripe();
        expect(field.field).toEqual({ cropId: WHEAT, ripe: true, full: 10 });
        expect(Fields.fieldState(field)).toMatchObject({ stage: 'ripe', endChance: 10, harvests: 10 });
        expect(Fields.harvestEndChance(field)).toBe(10);
    });

    it('a roll under the chance finishes it and sows again; one over keeps it ripe', () => {
        const field = ripe();
        const def = getTokenType('ce_field');
        rollsAt(0.1);
        Fields.harvested(field, def);
        expect(Fields.stageOf(field, def)).toBe(Fields.STAGE.RIPE);
        vi.restoreAllMocks();
        rollsAt(0.0999);
        Fields.harvested(field, def);
        expect(Fields.stageOf(field, def)).toBe(Fields.STAGE.GROWING);
    });

    it('a refreshed harvest draws nothing and keeps it ripe', () => {
        const field = ripe();
        const def = getTokenType('ce_field');
        const spy = rollsAt(0);
        Fields.harvested(field, def, { refreshed: true });
        expect(spy).not.toHaveBeenCalled();
        expect(Fields.stageOf(field, def)).toBe(Fields.STAGE.RIPE);
    });

    it('an authored chance on the crop takes the place of its load', () => {
        const field = ripe('ce_field', BARLEY);
        expect(Fields.harvestEndChance(field)).toBe(25);
        expect(Fields.fieldState(field).harvests).toBe(4);
    });

    it('a Composter in reach (one more harvest) lowers the chance to one in eleven', () => {
        placeAt('ce_composter', AT.x + 120, AT.y);
        TileModifiers.rebuildAround([{ x: AT.x + 120, y: AT.y }]);
        const field = ripe();
        expect(field.field.full).toBe(11);
        expect(Fields.harvestEndChance(field)).toBeCloseTo(100 / 11);
    });
});

describe('an old save with a Field in progress', () => {
    it('a ripe Field saved with harvests left is ripe and ends by chance; a miss drops the count', () => {
        const saved = BoardState.createTokenInstance('ce_field', null);
        saved.selectedRecipeId = WHEAT;
        saved.field = { cropId: WHEAT, load: 4, full: 10, seedOwed: true };
        const field = placeAt(saved, AT.x, AT.y);
        const def = getTokenType('ce_field');
        expect(Fields.stageOf(field, def)).toBe(Fields.STAGE.RIPE);
        expect(Fields.harvestEndChance(field)).toBe(10);
        rollsAt(0.5);
        Fields.harvested(field, def);
        expect(field.field).toEqual({ cropId: WHEAT, ripe: true, full: 10 });
        vi.restoreAllMocks();
        rollsAt(0);
        Fields.harvested(field, def);
        expect(Fields.stageOf(field, def)).toBe(Fields.STAGE.GROWING);
    });

    it('through a save and a load, it keeps what it held until it next works', () => {
        const saved = BoardState.createTokenInstance('ce_field', null);
        saved.selectedRecipeId = WHEAT;
        saved.field = { cropId: WHEAT, load: 4, full: 10 };
        const field = placeAt(saved, AT.x + 400, AT.y);
        const revived = JSON.parse(JSON.stringify(GameState.serialize()));
        GameState.state = migrateState(revived.state, revived.version);
        const loadedField = BoardState.getTokenById(field.id);
        expect(loadedField.field).toEqual({ cropId: WHEAT, load: 4, full: 10 });
        expect(Fields.stageOf(loadedField)).toBe(Fields.STAGE.RIPE);
        expect(Fields.harvestEndChance(loadedField)).toBe(10);
    });

    it('a growing Field saved mid-growth grows on', () => {
        const saved = BoardState.createTokenInstance('ce_field', null);
        saved.selectedRecipeId = WHEAT;
        saved.field = { cropId: WHEAT };
        const field = placeAt(saved, AT.x, AT.y);
        expect(Fields.stageOf(field)).toBe(Fields.STAGE.GROWING);
    });
});

describe('the card says the chance', () => {
    it('a ripe Field says one in ten to finish each harvest', () => {
        const field = placeAt('ce_field', AT.x, AT.y);
        StationRecipe.setSelectedRecipe(field, WHEAT);
        const def = getTokenType('ce_field');
        Fields.clockFired(field, def);
        Fields.clockFired(field, def);
        const line = cardLifecycle(field, def, liveCardSources()).find(l => l.icon === 'grow');
        expect(line.text).toBe('1 in 10');
        expect(line.tip).toMatch(/1 in 10 chance to be the last/);
    });

    it('one in N when the chance is one over a whole number, else the chance', () => {
        expect(oneInText(20)).toBe('1 in 5');
        expect(oneInText(100 / 3)).toBe('1 in 3');
        expect(oneInText(0.1)).toBe('1 in 1,000');
        expect(oneInText(15)).toBe('15%');
        expect(oneInText(100)).toBe('1 in 1');
    });
});

describe('the ledger reads the average harvests', () => {
    const tokens = {
        ce_field: {
            id: 'ce_field', name: 'CE Field', uses: null, field: {},
            config: { skill: 'farming', skillRequired: 1, cycleTimeMs: 3000, xp: 1, inputs: [], outputs: [] },
            statements: [{ keyword: 'station', payload: { skill: 'farming', stationKind: 'field' } }]
        }
    };
    const recipes = [
        { ...crop(WHEAT, { growMs: 600000, load: 5 }), skill: 'farming' },
        { ...crop(BARLEY, { growMs: 600000, endChance: 15 }), skill: 'farming' }
    ];
    const items = { [GRAIN]: { id: GRAIN, name: 'Grain', type: 'material' } };
    const book = () => buildRateBook({ tokens, items, recipes, effects: {}, skillPerks: {} });

    it('a Field: its load, or one over its authored chance', () => {
        expect(book().rateOf({ token: 'ce_field', recipe: WHEAT }).lifecycle.cycles).toBe(5);
        expect(book().rateOf({ token: 'ce_field', recipe: BARLEY }).lifecycle.cycles).toBeCloseTo(100 / 15);
    });
});
