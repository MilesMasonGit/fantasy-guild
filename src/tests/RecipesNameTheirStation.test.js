import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Placement from '../systems/board/Placement.js';
import * as Orders from '../systems/board/Orders.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as Flags from '../systems/board/Flags.js';
import * as StationRecipe from '../systems/board/StationRecipe.js';
import * as RecipeResolver from '../systems/board/RecipeResolver.js';
import { RECIPE } from '../systems/board/RecipeResolver.js';
import * as RecipeList from '../systems/board/RecipeList.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { registerTokenTypes, getTokenType, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { registerRecipePools, recipesForToken } from '../config/registries/recipePoolRegistry.js';
import {
    STATION_KINDS, RETIRED_STATION_KINDS, stationKindsOfSkill, stationKindLabel, stationKindOffers, recipeStationKinds
} from '../config/registries/tokenConstants.js';
import { resetMatTuning } from '../config/matTuning.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { auditLifecycleBlocks } from '../systems/core/lifecycleAudit.js';
import { buildWorld, buildLedger, HOW, tokenKey, recipeKey } from '../systems/progression/ledger/engine.js';
import { runChecks } from '../../cms/src/engine/ledger/checks.js';
import { ledgerContent } from './fixtures/ledgerWorld.js';

/**
 * Recipes name their station: Smithing splits into a Smelter and a Blacksmith, Cooking into a
 * Kitchen and a Brewery. A recipe naming a station kind of its skill is made only at stations of that
 * kind; a recipe naming none is made at every station of its skill, so a skill with one station
 * (Tailor) needs nothing named.
 */

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

const out = (itemId) => [{ itemId, chance: 100, minQty: 1, maxQty: 1 }];
const recipe = (id, level, kinds, extra = {}) => ({
    id, name: id, levelRequirement: level, durationMs: 2000, xp: 1, inputs: [], outputs: out('item_copper_ingot'),
    ...(kinds ? { stationKinds: kinds } : {}), ...extra
});

// ⚠️ A fixture registration takes over its skill: shipped Smithing, Cooking and Tailor are hidden here.
registerRecipePools({
    smithing: [
        recipe('nm_copper_ingot', 1, ['smelter'], { inputs: [{ itemId: 'item_copper_ore', quantity: 2 }] }),
        recipe('nm_iron_ingot', 15, ['smelter'], { outputs: out('item_iron_ingot') }),
        recipe('nm_copper_pickaxe', 2, ['blacksmith'], { inputs: [{ itemId: 'item_copper_ingot', quantity: 1 }], outputs: out('item_copper_pickaxe') }),
        recipe('nm_copper_sword', 3, ['blacksmith'], { inputs: [{ itemId: 'item_copper_ingot', quantity: 2 }], outputs: out('item_copper_sword') }),
        // A building recipe of the skill: built on a Foundation, never offered at a station.
        recipe('nm_build_smelter', 1, null, { foundationKinds: ['stone'], outputs: [{ tokenId: 'nm_smelter', chance: 100, minQty: 1, maxQty: 1 }] })
    ],
    cooking: [
        recipe('nm_stew', 1, ['kitchen'], { outputs: out('item_shrimp') }),
        recipe('nm_ale', 1, ['brewery'], { outputs: out('item_redberry') }),
        // Not yet named: until it is, both of Cooking's stations offer it.
        recipe('nm_bread', 2, null, { outputs: out('item_redberry') }),
        // Still marked for a retired kind of another craft: that narrows nothing.
        recipe('nm_old_pie', 3, ['tannery'], { outputs: out('item_redberry') })
    ],
    tailor: [
        recipe('nm_cloth_cap', 1, null, { outputs: out('item_oak_wood') }),
        recipe('nm_cloth_boots', 5, null, { outputs: out('item_oak_wood') }),
        recipe('nm_cloth_cape', 9, null, { outputs: out('item_oak_wood') })
    ]
});

const station = (id, skill, stationKind) => ({
    id, name: id, tokenType: 'station', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_flask',
    config: { skill, skillRequired: 1, cycleTimeMs: 2000, xp: 1, inputs: [], outputs: [] },
    statements: [{ id: `stm_${id}`, keyword: KEYWORD.STATION, payload: stationKind ? { skill, stationKind } : { skill } }]
});

registerTokenTypes({
    nm_smelter: station('nm_smelter', 'smithing', 'smelter'),
    nm_blacksmith: station('nm_blacksmith', 'smithing', 'blacksmith'),
    // Today's shipped Smithing stations still carry a retired kind; one with no kind reads the same.
    nm_old_furnace: station('nm_old_furnace', 'smithing', 'furnace'),
    nm_plain_forge: station('nm_plain_forge', 'smithing'),
    nm_kitchen: station('nm_kitchen', 'cooking', 'kitchen'),
    nm_brewery: station('nm_brewery', 'cooking', 'brewery'),
    nm_plain_cookhouse: station('nm_plain_cookhouse', 'cooking'),
    nm_tailor: station('nm_tailor', 'tailor'),
    nm_tailor_hall: station('nm_tailor_hall', 'tailor')
});

const ids = (recipes) => recipes.map(r => r.id).sort();
const def = (typeId) => getTokenType(typeId);
const pool = (typeId) => ids(recipesForToken(def(typeId)));

function place(typeId, point) {
    const instance = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
    expect(Placement.placeTokenAt(instance, point).success).toBe(true);
    return instance;
}

describe('the station kinds', () => {
    it('Smithing splits into Smelter and Blacksmith, Cooking into Kitchen and Brewery; Tailor has one station', () => {
        expect(stationKindsOfSkill('smithing')).toEqual(['smelter', 'blacksmith']);
        expect(stationKindsOfSkill('cooking')).toEqual(['kitchen', 'brewery']);
        expect(stationKindsOfSkill('tailor')).toEqual([]);
        expect(stationKindsOfSkill('crafting')).toEqual([]);
        for (const kind of ['smelter', 'blacksmith', 'kitchen', 'brewery']) {
            expect(STATION_KINDS).toContain(kind);
            expect(RETIRED_STATION_KINDS).not.toContain(kind);
        }
        expect(['smelter', 'blacksmith', 'kitchen', 'brewery'].map(stationKindLabel)).toEqual(['Smelter', 'Blacksmith', 'Kitchen', 'Brewery']);
    });

    it('the furnace and smithy kinds stay retired: they narrow nothing, on a recipe or a station', () => {
        expect(RETIRED_STATION_KINDS).toEqual(expect.arrayContaining(['furnace', 'smithy']));
        expect(recipeStationKinds({ skill: 'smithing', stationKinds: ['furnace'] })).toEqual([]);
        expect(stationKindOffers('furnace', { skill: 'smithing', stationKinds: ['smelter'] })).toBe(false);
        expect(stationKindOffers('furnace', { skill: 'smithing' })).toBe(true);
    });
});

describe('a station offers only the recipes that name it', () => {
    it('a Smelter offers only the Smelter\'s recipes, a Blacksmith only its own', () => {
        expect(pool('nm_smelter')).toEqual(['nm_copper_ingot', 'nm_iron_ingot']);
        expect(pool('nm_blacksmith')).toEqual(['nm_copper_pickaxe', 'nm_copper_sword']);
    });

    it('a Kitchen and a Brewery each offer their own, and both the recipe that names no station yet', () => {
        expect(pool('nm_kitchen')).toEqual(['nm_bread', 'nm_old_pie', 'nm_stew']);
        expect(pool('nm_brewery')).toEqual(['nm_ale', 'nm_bread', 'nm_old_pie']);
    });

    it('a station with no kind, or only a retired one, offers only the recipes that name no station', () => {
        expect(pool('nm_plain_forge')).toEqual([]);
        expect(pool('nm_old_furnace')).toEqual([]);
        expect(pool('nm_plain_cookhouse')).toEqual(['nm_bread', 'nm_old_pie']);
    });

    it('a Tailor station offers every Tailor recipe, and a second Tailor station the same list', () => {
        expect(pool('nm_tailor')).toEqual(['nm_cloth_boots', 'nm_cloth_cap', 'nm_cloth_cape']);
        expect(pool('nm_tailor_hall')).toEqual(pool('nm_tailor'));
    });

    it('the recipe picker lists the station\'s own recipes, gated by level', () => {
        const hero = { id: 'h1', skills: { smithing: { level: 2, xp: 0 } } };
        const list = (typeId) => {
            const { entries } = RecipeList.recipeListFor(def(typeId), { heroes: [hero] });
            return {
                runs: entries.filter(e => e.kind === RecipeList.ENTRY.RECIPE).map(e => e.recipe.id),
                locked: entries.filter(e => e.kind === RecipeList.ENTRY.LOCKED).map(e => e.recipe.id)
            };
        };
        expect(list('nm_smelter')).toEqual({ runs: ['nm_copper_ingot'], locked: ['nm_iron_ingot'] });
        expect(list('nm_blacksmith')).toEqual({ runs: ['nm_copper_pickaxe'], locked: ['nm_copper_sword'] });
    });
});

describe('choosing a recipe', () => {
    beforeEach(() => GameState.initNew());

    it('a Smelter refuses a Blacksmith recipe and a building recipe, and takes its own', () => {
        const smelter = place('nm_smelter', { x: 400, y: 300 });
        expect(StationRecipe.setSelectedRecipe(smelter, 'nm_copper_sword')).toBe(false);
        expect(StationRecipe.setSelectedRecipe(smelter, 'nm_build_smelter')).toBe(false);
        expect(smelter.selectedRecipeId).toBeUndefined();
        expect(StationRecipe.setSelectedRecipe(smelter, 'nm_copper_ingot')).toBe(true);
        const smith = place('nm_blacksmith', { x: 700, y: 300 });
        expect(StationRecipe.setSelectedRecipe(smith, 'nm_copper_ingot')).toBe(false);
        expect(StationRecipe.setSelectedRecipe(smith, 'nm_copper_sword')).toBe(true);
    });

    it('an old save: a station set to a recipe now made elsewhere waits on Choose a recipe, keeping the pick', () => {
        // Saved while every Smithing station offered every Smithing recipe.
        const smith = place('nm_blacksmith', { x: 700, y: 300 });
        smith.selectedRecipeId = 'nm_copper_ingot';
        const saved = JSON.parse(JSON.stringify(GameState.state));
        GameState.initNew();
        GameState.state.board = saved.board;

        const loaded = BoardState.getTokenById(smith.id);
        const res = RecipeResolver.resolveRecipe(loaded.id, loaded);
        expect(res.status).toBe(RECIPE.NONE);
        expect(res.reason).toBe('choose_recipe');
        expect(StationRecipe.selectedRecipe(loaded)).toBeNull();
        expect(loaded.selectedRecipeId).toBe('nm_copper_ingot');
        // No level gate from a recipe it cannot run.
        expect(StationRecipe.workConfigOf(def(loaded.typeId), loaded).skillRequired).toBe(1);

        // It can be set to its own again; a Smelter runs the old pick.
        expect(StationRecipe.setSelectedRecipe(loaded, 'nm_copper_pickaxe')).toBe(true);
        expect(RecipeResolver.resolveRecipe(loaded.id, loaded).status).toBe(RECIPE.OK);
        const smelter = place('nm_smelter', { x: 1000, y: 300 });
        smelter.selectedRecipeId = 'nm_copper_ingot';
        expect(RecipeResolver.resolveRecipe(smelter.id, smelter).status).toBe(RECIPE.OK);
    });

    it('an old save: a station left with no kind once every recipe of its skill names one keeps its pick and offers nothing', () => {
        const old = place('nm_old_furnace', { x: 400, y: 300 });
        old.selectedRecipeId = 'nm_copper_ingot';
        expect(StationRecipe.poolFor(def('nm_old_furnace'))).toEqual([]);
        expect(StationRecipe.selectedRecipe(old)).toBeNull();
        expect(old.selectedRecipeId).toBe('nm_copper_ingot');
        expect(StationRecipe.setSelectedRecipe(old, 'nm_copper_ingot')).toBe(false);
    });
});

describe('a hero smelts at the Smelter, then smiths at the Blacksmith', () => {
    const SMELTER_AT = { x: 560, y: 520 };
    const SMITH_AT = { x: 1200, y: 520 };
    const run = (ms) => { for (let t = 0; t < ms; t += 100) BoardRunner.tick(100); };
    const made = (itemId) => InventoryManager.getItemCount(itemId) + SpriteLayer.countOnBoard(itemId);

    beforeAll(() => Flags.init());
    afterAll(() => { Flags.teardown(); resetMatTuning(); });
    beforeEach(() => {
        resetMatTuning();
        GameState.initNew();
        InventoryManager.init();
        SpriteLayer.init();
        BoardCombat.clearAll();
        TileModifiers.clearAll();
        GameState.state.inventory.maxSlots = 50;
        GameState.state.heroes = [{ id: 'h1', name: 'h1', status: 'idle', level: 5, skills: { smithing: { level: 5, xp: 0 } }, hp: { current: 100, max: 100 } }];
    });

    it('Copper Ingots at the Smelter, a Copper Pickaxe from them at the Blacksmith', () => {
        const smelter = place('nm_smelter', SMELTER_AT);
        const smith = place('nm_blacksmith', SMITH_AT);
        InventoryManager.addItem('item_copper_ore', 4, 'test');

        expect(StationRecipe.setSelectedRecipe(smelter, 'nm_copper_ingot')).toBe(true);
        expect(Orders.orderAt('h1', SMELTER_AT).success).toBe(true);
        run(8000);
        expect(made('item_copper_ingot')).toBeGreaterThan(0);
        SpriteLayer.collectAll();

        expect(StationRecipe.setSelectedRecipe(smith, 'nm_copper_pickaxe')).toBe(true);
        expect(Orders.orderAt('h1', SMITH_AT).success).toBe(true);
        run(12000);
        expect(made('item_copper_pickaxe')).toBeGreaterThan(0);
        expect(BoardState.workTokenOf('h1')).toBe(smith.id);
    });

    it('a hero sent to a station whose saved pick is made elsewhere makes nothing and spends nothing', () => {
        const smith = place('nm_blacksmith', SMITH_AT);
        smith.selectedRecipeId = 'nm_copper_ingot';
        InventoryManager.addItem('item_copper_ore', 4, 'test');
        Orders.orderAt('h1', SMITH_AT);
        run(8000);
        expect(made('item_copper_ingot')).toBe(0);
        expect(InventoryManager.getItemCount('item_copper_ore')).toBe(4);
    });
});

describe('the ledger reads the split', () => {
    it('a recipe naming its station runs only at that station; a station with no kind runs none of them', () => {
        const ws = ledgerContent();
        const works = (stationKind) => [{ keyword: 'station', payload: stationKind ? { skill: 'smithing', stationKind } : { skill: 'smithing' } }];
        ws.tokens.token_furnace.statements = works('smelter');
        ws.tokens.token_smithy.statements = works('blacksmith');
        ws.tokens.token_plain_forge = {
            id: 'token_plain_forge', name: 'Plain Forge', statements: works(null),
            config: { skill: 'smithing', skillRequired: 1, cycleTimeMs: 9000, xp: 1, inputs: [], outputs: [] }
        };
        for (const r of ws.recipePools.smithing) {
            if (r.id === 'recipe_copper_ingot' || r.id === 'recipe_iron_ingot') r.stationKinds = ['smelter'];
            if (r.id === 'recipe_iron_pickaxe') r.stationKinds = ['blacksmith'];
        }
        const world = buildWorld(ws);
        const runsAt = (tokenId) => [...new Set(world.rules
            .filter(r => r.how === HOW.STATION && r.via === tokenKey(tokenId))
            .map(r => r.gives[0]?.key).filter(Boolean))].sort();
        expect(runsAt('token_furnace')).toEqual(['recipe:recipe_copper_ingot', 'recipe:recipe_iron_ingot']);
        expect(runsAt('token_smithy')).toEqual(['recipe:recipe_iron_pickaxe']);
        expect(runsAt('token_plain_forge')).toEqual([]);
    });
});

describe('the audit', () => {
    const works = (skill, stationKind) => [{ id: 'stm_works', keyword: 'station', payload: stationKind ? { skill, stationKind } : { skill } }];
    const world = (mutate) => {
        const w = {
            skills: [{ id: 'smithing', name: 'Smithing' }, { id: 'cooking', name: 'Cooking' }, { id: 'tailor', name: 'Tailor' }],
            items: { item_copper_ingot: { id: 'item_copper_ingot', name: 'Copper Ingot' } },
            tokens: {
                token_smelter: { id: 'token_smelter', name: 'Smelter', statements: works('smithing', 'smelter') },
                token_blacksmith: { id: 'token_blacksmith', name: 'Blacksmith', statements: works('smithing', 'blacksmith') }
            },
            recipes: {
                recipe_bar: { id: 'recipe_bar', name: 'Bar', skill: 'smithing', stationKinds: ['smelter'], inputs: [], outputs: [{ itemId: 'item_copper_ingot' }] },
                recipe_nail: { id: 'recipe_nail', name: 'Nail', skill: 'smithing', stationKinds: ['blacksmith'], inputs: [], outputs: [{ itemId: 'item_copper_ingot' }] }
            }
        };
        mutate(w);
        return auditLifecycleBlocks(w).filter(f => f.field === 'stationKind' || f.field === 'stationKinds');
    };

    it('has nothing to say about a split whose every recipe names a station that exists', () => {
        expect(world(() => {})).toEqual([]);
    });

    it('a recipe made at a station no Token is: the ledger says nothing can run it, naming the station', () => {
        const ws = ledgerContent();
        ws.recipePools.smithing.find(r => r.id === 'recipe_iron_pickaxe').stationKinds = ['blacksmith'];
        const findings = runChecks(buildLedger(ws), ws).filter(f => f.key === recipeKey('recipe_iron_pickaxe') && f.check === 'no-host');
        expect(findings).toHaveLength(1);
        expect(findings[0].message).toMatch(/smithing station of kind Blacksmith/);
    });

    it('a kind of another skill, on a recipe or on a station: an error', () => {
        const onRecipe = world((w) => { w.recipes.recipe_bar.stationKinds = ['kitchen']; });
        expect(onRecipe.map(f => [f.severity, f.entityId])).toContainEqual(['error', 'recipe_bar']);
        expect(onRecipe.find(f => f.severity === 'error').message).toContain('Cooking');
        const onStation = world((w) => { w.tokens.token_smelter.statements = works('smithing', 'brewery'); });
        expect(onStation.map(f => [f.severity, f.entityId])).toContainEqual(['error', 'token_smelter']);
    });

    it('a recipe made at two stations: a warning, a recipe is made at one', () => {
        const found = world((w) => { w.recipes.recipe_bar.stationKinds = ['smelter', 'blacksmith']; });
        expect(found).toHaveLength(1);
        expect(found[0]).toMatchObject({ severity: 'warning', entityId: 'recipe_bar' });
        expect(found[0].message).toContain('Smelter, Blacksmith');
    });

    it('a station with no kind in a skill whose every recipe names one offers nothing: a warning', () => {
        const found = world((w) => {
            w.tokens.token_forge = { id: 'token_forge', name: 'Forge', statements: works('smithing', null) };
        });
        expect(found).toHaveLength(1);
        expect(found[0]).toMatchObject({ severity: 'warning', entityId: 'token_forge' });
        expect(found[0].message).toContain('offers nothing');
        // With a Smithing recipe that names no station, it offers that one: nothing to say.
        expect(world((w) => {
            w.tokens.token_forge = { id: 'token_forge', name: 'Forge', statements: works('smithing', null) };
            w.recipes.recipe_rivet = { id: 'recipe_rivet', name: 'Rivet', skill: 'smithing', inputs: [], outputs: [{ itemId: 'item_copper_ingot' }] };
        })).toEqual([]);
    });

    it('a kind that never existed is still an error, and the recipe is offered nowhere', () => {
        const found = world((w) => { w.recipes.recipe_bar.stationKinds = ['smeltr']; });
        const onRecipe = found.filter(f => f.entityId === 'recipe_bar');
        expect(onRecipe).toHaveLength(1);
        expect(onRecipe[0]).toMatchObject({ severity: 'error' });
        expect(onRecipe[0].message).toContain('no station offers it');
        // And the Smelter it was meant for is left offering nothing.
        expect(found.filter(f => f.entityId === 'token_smelter').map(f => f.severity)).toEqual(['warning']);
        expect(stationKindOffers('smelter', { skill: 'smithing', stationKinds: ['smeltr'] })).toBe(false);
        expect(stationKindOffers(null, { skill: 'smithing', stationKinds: ['smeltr'] })).toBe(false);
    });
});
