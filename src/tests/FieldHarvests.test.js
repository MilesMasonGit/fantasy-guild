import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as Orders from '../systems/board/Orders.js';
import * as Fields from '../systems/board/Fields.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import * as NodeLife from '../systems/board/NodeLife.js';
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
import { tokenCardModel, CARD_BLOCK, cardLifecycle, liveCardSources } from '../ui/components/board/tokenCard.js';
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
 * A ripe Field's harvests are its charges: it ripens holding its crop's `harvests` (a Composter in
 * reach adds to them as it ripens), each harvest spends one, and the last sows it again. Nothing is
 * rolled. Until the content is re-authored, a crop with no `harvests` reads its retired `load`, or
 * its retired `endChance` as max(1, round(100 / endChance)).
 */

const SEED = 'fixture_fhv_seed';
const GRAIN = 'fixture_fhv_grain';
const item = (id, name) => ({
    id, name, type: 'material', sprite: 'i_wheat', description: '', tags: [],
    stackable: true, restoreAmount: 0, restoreType: '', regen: 0, equipSlot: '', value: 1
});
registerItems({ [SEED]: item(SEED, 'FH Seed'), [GRAIN]: item(GRAIN, 'FH Grain') });

const WHEAT = 'fhv_recipe_wheat';
const BARLEY = 'fhv_recipe_barley';
const RYE = 'fhv_recipe_rye';
const OATS = 'fhv_recipe_oats';
const crop = (id, cropBlock) => ({
    id, name: id, levelRequirement: 1, durationMs: 1000, xp: 1, stationKinds: ['field'],
    inputs: [], outputs: [{ itemId: GRAIN, chance: 100, minQty: 1, maxQty: 1 }], crop: cropBlock
});
registerRecipePools({
    farming: [
        crop(WHEAT, { growMs: 10000, harvests: 4 }),
        // Bridged: the retired load, and the retired chance.
        crop(BARLEY, { growMs: 10000, load: 6 }),
        crop(RYE, { growMs: 10000, endChance: 40 }),
        // Both: the count wins.
        crop(OATS, { growMs: 10000, harvests: 2, load: 9, endChance: 50 })
    ]
});

const works = (id) => [{ id: `stm_${id}_works`, keyword: KEYWORD.STATION, payload: { skill: 'farming', stationKind: 'field' } }];
const harvest = { skill: 'farming', skillRequired: 1, cycleTimeMs: 1000, xp: 1, inputs: [], outputs: [] };

registerTokenTypes({
    fhv_field: {
        id: 'fhv_field', name: 'FH Field', tokenType: 'station', rarity: 'common', theme: 'fixture', uses: null,
        sprite: 't_farmland', requiresHero: true, config: harvest, statements: works('fhv_field'), field: {}
    },
    fhv_composter: {
        id: 'fhv_composter', name: 'FH Composter', tokenType: 'buff', rarity: 'common', theme: 'fixture', uses: null,
        sprite: 's_nature', requiresHero: false,
        statements: [{
            id: 'stm_fhv_compost', keyword: 'provides', to: { mode: 'id', value: 'fhv_field' }, reach: 'nearby',
            payload: { type: EFFECT_TYPES.CROP_LOAD, bucket: 'flat', value: 2 }
        }]
    }
});

function hero(id, skills) {
    const out = {};
    for (const [s, level] of Object.entries(skills)) out[s] = { level, xp: 0 };
    return { id, name: id, status: 'idle', level: 10, skills: out, hp: { current: 100, max: 100 } };
}

const AT = { x: 800, y: 500 };
const def = () => getTokenType('fhv_field');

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
    GameState.state.heroes = [hero('farmer', { farming: 10 })];
    GameState.state.inventory.maxSlots = 50;
});

/** A Field of `recipeId` grown ripe. */
function ripe(recipeId = WHEAT) {
    const field = placeAt('fhv_field', AT.x, AT.y);
    TileModifiers.rebuildAround([AT]);
    expect(StationRecipe.setSelectedRecipe(field, recipeId)).toBe(true);
    Fields.clockFired(field, def());
    Fields.clockFired(field, def());
    expect(Fields.stageOf(field, def())).toBe(Fields.STAGE.RIPE);
    return field;
}

describe('the crop terms: a whole count of harvests', () => {
    it('a crop reads its harvests', () => {
        expect(cropTermsOf(getRecipe(WHEAT))).toMatchObject({ harvests: 4 });
    });

    it('the bridge: a retired load is the count; a retired chance its old average, rounded', () => {
        expect(cropTermsOf(getRecipe(BARLEY)).harvests).toBe(6);
        // 100 / 40 = 2.5, which rounds up.
        expect(cropTermsOf(getRecipe(RYE)).harvests).toBe(3);
        expect(cropTermsOf(getRecipe(OATS)).harvests).toBe(2);
        // No crop block: ten.
        expect(cropTermsOf({ id: 'x' }).harvests).toBe(10);
    });

    it('no chance is left in the terms', () => {
        expect(cropTermsOf(getRecipe(WHEAT))).not.toHaveProperty('endChance');
        expect(cropTermsOf(getRecipe(WHEAT))).not.toHaveProperty('load');
    });
});

describe('each harvest spends one; the last sows again; nothing is drawn', () => {
    it('ripe, it holds its harvests', () => {
        const field = ripe();
        expect(field.field).toEqual({ cropId: WHEAT, ripe: true, left: 4, full: 4 });
        expect(Fields.fieldState(field)).toMatchObject({ stage: 'ripe', left: 4, harvests: 4 });
        expect(Fields.fieldState(field)).not.toHaveProperty('endChance');
    });

    it('four harvests: three leave it ripe, the fourth sows it again; no draw', () => {
        const field = ripe();
        const draws = vi.spyOn(Math, 'random');
        for (let left = 3; left >= 1; left--) {
            Fields.harvested(field, def());
            expect(Fields.stageOf(field, def())).toBe(Fields.STAGE.RIPE);
            expect(field.field.left).toBe(left);
        }
        Fields.harvested(field, def());
        expect(Fields.stageOf(field, def())).toBe(Fields.STAGE.GROWING);
        expect(draws).not.toHaveBeenCalled();
    });

    it('a refreshed harvest spends nothing and keeps it ripe', () => {
        const field = ripe();
        Fields.harvested(field, def(), { refreshed: true });
        expect(field.field.left).toBe(4);
        expect(Fields.stageOf(field, def())).toBe(Fields.STAGE.RIPE);
    });

    it('a Composter in reach adds two harvests as it ripens, read once', () => {
        placeAt('fhv_composter', AT.x + 120, AT.y);
        TileModifiers.rebuildAround([{ x: AT.x + 120, y: AT.y }]);
        const field = ripe();
        expect(field.field).toMatchObject({ left: 6, full: 6 });
        Fields.harvested(field, def());
        expect(Fields.fieldState(field)).toMatchObject({ left: 5, harvests: 6 });
    });

    it('on the mat a farmer gives exactly its harvests, then it grows again', () => {
        const field = ripe(BARLEY);
        Orders.orderAt('farmer', AT);
        let cycles = 0;
        const off = EventBus.subscribe(BOARD_EVENTS.CYCLE_COMPLETE, (p) => { if (p.instanceId === field.id) cycles++; });
        for (let t = 0; t < 20000 && Fields.stageOf(field, def()) === Fields.STAGE.RIPE; t += 100) BoardRunner.tick(100);
        off();
        expect(cycles).toBe(6);
        expect(Fields.stageOf(field, def())).toBe(Fields.STAGE.GROWING);
    });
});

describe('an old save', () => {
    it('a ripe Field saved with an average and no count has its full harvests', () => {
        const saved = BoardState.createTokenInstance('fhv_field', null);
        saved.selectedRecipeId = WHEAT;
        saved.field = { cropId: WHEAT, ripe: true, full: 4.6 };
        const field = placeAt(saved, AT.x, AT.y);
        expect(Fields.fieldState(field)).toMatchObject({ stage: 'ripe', left: 5, harvests: 5 });
        Fields.harvested(field, def());
        expect(field.field).toMatchObject({ left: 4, ripe: true });
    });

    it('an older save counting its harvests left in load keeps that count', () => {
        const saved = BoardState.createTokenInstance('fhv_field', null);
        saved.selectedRecipeId = WHEAT;
        saved.field = { cropId: WHEAT, load: 2, seedOwed: true };
        const field = placeAt(saved, AT.x, AT.y);
        expect(Fields.stageOf(field, def())).toBe(Fields.STAGE.RIPE);
        expect(Fields.fieldState(field)).toMatchObject({ left: 2 });
        Fields.harvested(field, def());
        expect(field.field).toMatchObject({ cropId: WHEAT, ripe: true, left: 1 });
        expect(field.field).not.toHaveProperty('load');
        Fields.harvested(field, def());
        expect(Fields.stageOf(field, def())).toBe(Fields.STAGE.GROWING);
    });

    it('through a save and a load, it keeps what it holds', () => {
        const field = ripe();
        Fields.harvested(field, def());
        const revived = JSON.parse(JSON.stringify(GameState.serialize()));
        GameState.state = migrateState(revived.state, revived.version);
        const loaded = BoardState.getTokenById(field.id);
        expect(loaded.field).toEqual({ cropId: WHEAT, ripe: true, left: 3, full: 4 });
    });
});

describe('the card: a ripe Field\'s harvests in its Charges cell', () => {
    it('NodeLife reads what it holds and what it ripened with', () => {
        const field = ripe();
        Fields.harvested(field, def());
        expect(NodeLife.chargesOf(field)).toEqual({ left: 3, full: 4 });
    });

    it('a growing or empty Field holds none', () => {
        const field = placeAt('fhv_field', AT.x, AT.y);
        expect(NodeLife.chargesOf(field)).toBeNull();
        StationRecipe.setSelectedRecipe(field, WHEAT);
        Fields.clockFired(field, def());
        expect(Fields.stageOf(field, def())).toBe(Fields.STAGE.GROWING);
        expect(NodeLife.chargesOf(field)).toBeNull();
    });

    it('the Charges cell shows them, and no last-harvest chance is said', () => {
        const field = ripe();
        const cycle = tokenCardModel('fhv_field', field.id).blocks.find(b => b.id === CARD_BLOCK.CYCLE);
        expect(cycle).toMatchObject({ uses: 4, full: 4 });
        const lines = cardLifecycle(field, def(), liveCardSources());
        expect(lines.some(l => /chance/i.test(`${l.label} ${l.tip}`))).toBe(false);
    });
});

describe('the ledger reads the harvests', () => {
    const tokens = {
        fhv_field: {
            id: 'fhv_field', name: 'FH Field', uses: null, field: {},
            config: { skill: 'farming', skillRequired: 1, cycleTimeMs: 3000, xp: 1, inputs: [], outputs: [] },
            statements: [{ keyword: 'station', payload: { skill: 'farming', stationKind: 'field' } }]
        }
    };
    const recipes = [
        { ...crop(WHEAT, { growMs: 600000, harvests: 5 }), skill: 'farming' },
        { ...crop(RYE, { growMs: 600000, endChance: 15 }), skill: 'farming' }
    ];
    const items = { [GRAIN]: { id: GRAIN, name: 'Grain', type: 'material' } };
    const book = () => buildRateBook({ tokens, items, recipes, effects: {}, skillPerks: {} });

    it('a Field: its harvests a sowing, a whole count', () => {
        expect(book().rateOf({ token: 'fhv_field', recipe: WHEAT }).lifecycle.cycles).toBe(5);
        expect(book().rateOf({ token: 'fhv_field', recipe: RYE }).lifecycle.cycles).toBe(7);
    });
});
