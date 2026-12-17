import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import {
    FARMLAND, FIELD, BUSH, PATCH, ORCHARD, GROVE, TREE, SHED, WHEAT_SEED, BERRY_SEED, APPLE_SEED, ACORN, WHEAT, BERRY, PLANK,
    PLANT_FIELD, PLANT_BUSH, PLANT_PATCH, PLANT_ORCHARD, PLANT_GROVE, BUILD_SHED, GROW_MS
} from './fixtures/farmland.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as Orders from '../systems/board/Orders.js';
import * as Flags from '../systems/board/Flags.js';
import * as Growth from '../systems/board/Growth.js';
import * as Hand from '../systems/board/Hand.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as StationRecipe from '../systems/board/StationRecipe.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as TimedChanges from '../systems/board/TimedChanges.js';
import * as Respawn from '../systems/board/Respawn.js';
import * as WorkCheck from '../systems/board/WorkCheck.js';
import * as Demolition from '../systems/board/Demolition.js';
import * as Shop from '../systems/board/Shop.js';
import * as Planting from '../systems/board/Planting.js';
import * as SiteRules from '../systems/board/SiteRules.js';
import * as PlantingState from '../systems/board/plantingState.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS, ALERT } from '../systems/board/boardEvents.js';
import { LootSystem } from '../systems/combat/LootSystem.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { getTokenType } from '../config/registries/tokenRegistry.js';
import { recipesForFoundation, getRecipe } from '../config/registries/recipePoolRegistry.js';
import { plantTermsOf, isPlantingRecipe, PLANT_MIN_GROW_MS } from '../config/registries/tokenConstants.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { registerSkillPerks } from '../config/registries/perkRegistry.js';
import { auditLifecycleBlocks } from '../systems/core/lifecycleAudit.js';
import { placeAt, clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => import('./fixtures/mocks/notificationSystem.js'));
vi.mock('../systems/progression/RegistryManager.js', () => import('./fixtures/mocks/registryManager.js'));

/**
 * ⭐ Farmland grows what the player picks (brief 1260, F1): the pick takes the seeds, the Farmland
 * grows on its own clock and becomes the Token in place; a Field turns back into Farmland after its
 * last harvest (Evergreen gives its seeds back); clearing leaves the Farmland; a wild Field refills
 * where it stands. Fixture content (`fixtures/farmland.js`), the shape `cms/incoming/README.md` names.
 */

const AT = { x: 800, y: 500 };

function hero(id, skills) {
    return {
        id, name: id, status: 'idle', level: 10, hp: { current: 100, max: 100 },
        skills: Object.fromEntries(Object.entries(skills).map(([skill, level]) => [skill, { level, xp: 0 }]))
    };
}

/** The Token standing at a point (a transform keeps its point). */
function tokenAt(at = AT) {
    return BoardState.tokens().find(t => Math.abs(t.x - at.x) < 1 && Math.abs(t.y - at.y) < 1) || null;
}

function farmland(at = AT) {
    const token = placeAt(FARMLAND, at.x, at.y);
    TileModifiers.rebuildAround([at]);
    return token;
}

/** Farmland planted with `recipeId`, its seeds put in the Bank first. */
function planted(recipeId, at = AT) {
    const land = farmland(at);
    for (const { itemId, quantity } of plantTermsOf(getRecipe(recipeId)).seeds) InventoryManager.addItem(itemId, quantity);
    expect(Planting.plant(land, recipeId)).toEqual({ success: true });
    return land;
}

/** The clocks alone, no heroes, in steps of `step`. */
function clocksFor(ms, step = 100) {
    for (let t = 0; t < ms; t += step) TimedChanges.tick(step);
}

/** The whole board, heroes and all, in steps of `step`. */
function playFor(ms, step = 100) {
    for (let t = 0; t < ms; t += step) BoardRunner.tick(step);
}

function heard(event) {
    const seen = [];
    const off = EventBus.subscribe(event, (p) => seen.push(p));
    return { seen, off };
}

const support = (id, type, value) => ({
    id, name: id,
    statements: [{ id: `stm_${id}`, keyword: KEYWORD.PROVIDES, to: { mode: 'all', value: '' }, reach: 'nearby', payload: { type, bucket: 'flat', value, category: 'farming' } }]
});
registerEffects({ fl_evergreen: support('fl_evergreen', EFFECT_TYPES.FREE_REPLANT, 100), fl_half: support('fl_half', EFFECT_TYPES.FREE_REPLANT, 50) });

beforeAll(() => { Flags.init(); TimedChanges.init(); });
afterAll(() => {
    registerSkillPerks({ farming: { perks: [] } });
    Flags.teardown();
});
afterEach(() => vi.restoreAllMocks());

beforeEach(() => {
    vi.clearAllMocks();
    registerSkillPerks({ farming: { perks: [] } });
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
    GameState.state.heroes = [hero('farmer', { farming: 5 }), hero('builder', { construction: 5 })];
    GameState.state.inventory.maxSlots = 50;
});

describe('the shape: a planting recipe', () => {
    it('reads its growth, its seeds summed and the Token it grows into; a crop or a build is not one', () => {
        expect(plantTermsOf(getRecipe(PLANT_FIELD))).toEqual({ growMs: 30_000, tokenId: FIELD, seeds: [{ itemId: WHEAT_SEED, quantity: 2 }] });
        const odd = { foundationKinds: ['farmland'], plant: { growMs: -5 }, inputs: [{ itemId: 'a', quantity: 1 }, { itemId: 'a' }, { itemId: 'b', quantity: 0 }], outputs: [{ itemId: 'x' }, { tokenId: 't' }] };
        expect(plantTermsOf(odd)).toEqual({ growMs: PLANT_MIN_GROW_MS, tokenId: 't', seeds: [{ itemId: 'a', quantity: 2 }] });
        expect(isPlantingRecipe(getRecipe(BUILD_SHED))).toBe(false);
        expect(isPlantingRecipe({ plant: { growMs: 1000 } })).toBe(false);
        expect(isPlantingRecipe({ crop: { growMs: 1000 }, stationKinds: ['field'] })).toBe(false);
    });

    it('Farmland offers its Construction builds and the plantings of every skill naming its kind', () => {
        const ids = recipesForFoundation(getTokenType(FARMLAND)).map(r => r.id);
        expect(ids).toEqual([BUILD_SHED, PLANT_FIELD, PLANT_BUSH, PLANT_PATCH, PLANT_ORCHARD, PLANT_GROVE]);
        expect([...PlantingState.plantingRecipesOf(getTokenType(FARMLAND)).keys()]).toEqual([PLANT_FIELD, PLANT_BUSH, PLANT_PATCH, PLANT_ORCHARD, PLANT_GROVE]);
    });

    it('a planting recipe is never a build pick: refused, and one set by hand reads as nothing picked', () => {
        const land = farmland();
        expect(StationRecipe.setSelectedRecipe(land, PLANT_FIELD)).toBe(false);
        land.selectedRecipeId = PLANT_FIELD;
        expect(StationRecipe.selectedRecipe(land)).toBeNull();
        expect(StationRecipe.setSelectedRecipe(land, BUILD_SHED)).toBe(true);
        expect(StationRecipe.selectedRecipe(land)?.id).toBe(BUILD_SHED);
    });
});

describe('the content check on planting recipes', () => {
    const findings = (recipe) => auditLifecycleBlocks({
        tokens: { [FARMLAND]: getTokenType(FARMLAND), [FIELD]: getTokenType(FIELD) },
        items: {}, recipes: [recipe], skills: ['farming', 'construction']
    }).filter(f => f.entityType === 'Recipe').map(f => `${f.severity}: ${f.field}`);

    it('a Farming planting on a Construction Foundation is fine; the same as a build is a skill mismatch', () => {
        const planting = getRecipe(PLANT_FIELD);
        expect(findings(planting)).toEqual([]);
        const { plant: _plant, ...build } = planting;
        expect(findings(build)).toEqual(['error: skill']);
    });

    it('a growth of 0 or none is an error', () => {
        expect(findings({ ...getRecipe(PLANT_FIELD), plant: { growMs: 0 } })).toEqual(['error: plant.growMs']);
        expect(findings({ ...getRecipe(PLANT_FIELD), plant: {} })).toEqual(['error: plant.growMs']);
    });
});

describe('1. planting: the pick takes the seeds', () => {
    it('refuses, saying why: not offered, the guild\'s level, the seeds missing (Bank and loot counted)', () => {
        const land = farmland();
        expect(Planting.pickRefusal(land, 'nope')).toEqual({ code: Planting.REFUSAL.NOT_OFFERED });
        expect(Planting.pickRefusal(land, BUILD_SHED)).toEqual({ code: Planting.REFUSAL.NOT_OFFERED });
        GameState.state.heroes = [hero('farmer', { farming: 1 })];
        expect(Planting.pickRefusal(land, PLANT_FIELD)).toEqual({ code: Planting.REFUSAL.LEVEL, skill: 'farming', level: 2, best: 1 });
        GameState.state.heroes = [hero('farmer', { farming: 2 })];
        InventoryManager.addItem(WHEAT_SEED, 1);
        expect(Planting.pickRefusal(land, PLANT_FIELD)).toEqual({
            code: Planting.REFUSAL.SEEDS, missing: [{ itemId: WHEAT_SEED, needed: 2, available: 1 }]
        });
        SpriteLayer.addSprite('item', WHEAT_SEED, 1, { centre: { x: 400, y: 400 } });
        expect(Planting.pickRefusal(land, PLANT_FIELD)).toBeNull();
        // A Forestry planting asks Forestry.
        InventoryManager.addItem(ACORN, 1);
        expect(Planting.pickRefusal(land, PLANT_GROVE)).toEqual({ code: Planting.REFUSAL.LEVEL, skill: 'forestry', level: 1, best: 0 });
    });

    it('a Summoned worker\'s level does not count', () => {
        GameState.state.heroes = [{ ...hero('imp', { farming: 50 }), summon: { typeId: 'x' } }];
        InventoryManager.addItem(BERRY_SEED, 1);
        expect(Planting.pickRefusal(farmland(), PLANT_BUSH)?.code).toBe(Planting.REFUSAL.LEVEL);
    });

    it('takes the seeds from the Bank, then the loot on the mat, at once, and starts growing', () => {
        const land = farmland();
        InventoryManager.addItem(WHEAT_SEED, 1);
        SpriteLayer.addSprite('item', WHEAT_SEED, 3, { centre: { x: 400, y: 400 } });
        const changed = heard(BOARD_EVENTS.TILE_CHANGED);
        expect(Planting.plant(land, PLANT_FIELD)).toEqual({ success: true });
        changed.off();
        expect(InventoryManager.getItemCount(WHEAT_SEED)).toBe(0);
        expect(SpriteLayer.countOnBoard(WHEAT_SEED)).toBe(2);
        expect(land.growing).toEqual({ recipeId: PLANT_FIELD, seeds: [{ itemId: WHEAT_SEED, quantity: 2 }] });
        expect(land.clocks).toEqual({ plantMs: 0 });
        expect(PlantingState.isGrowing(land)).toBe(true);
        expect(changed.seen.some(p => p.instanceId === land.id)).toBe(true);
        // Growing: no second pick, no build pick.
        InventoryManager.addItem(BERRY_SEED, 1);
        expect(Planting.pickRefusal(land, PLANT_BUSH)).toEqual({ code: Planting.REFUSAL.GROWING });
        expect(StationRecipe.setSelectedRecipe(land, BUILD_SHED)).toBe(false);
    });

    it('drops a build the Farmland had picked, and its half-done cycle', () => {
        const land = farmland();
        expect(StationRecipe.setSelectedRecipe(land, BUILD_SHED)).toBe(true);
        land.cycleElapsedMs = 2500;
        InventoryManager.addItem(BERRY_SEED, 1);
        expect(Planting.plant(land, PLANT_BUSH).success).toBe(true);
        expect(land.selectedRecipeId).toBeUndefined();
        expect(land.cycleElapsedMs).toBe(0);
    });

    it('refuses a Farmland marked for clearing, and a refused pick takes nothing', () => {
        const land = farmland();
        InventoryManager.addItem(BERRY_SEED, 1);
        expect(Demolition.mark(land).success).toBe(true);
        expect(Planting.plant(land, PLANT_BUSH)).toEqual({ success: false, refusal: { code: Planting.REFUSAL.MARKED } });
        expect(InventoryManager.getItemCount(BERRY_SEED)).toBe(1);
        expect(land.growing).toBeUndefined();
    });

    it('a Farmland growing nothing has no clocks at all, so it costs the tick nothing', () => {
        const land = farmland();
        clocksFor(5000, 1000);
        expect(land.clocks).toBeUndefined();
    });
});

describe('2. growing', () => {
    it('counts its clock in game time and says how long is left; no hero is needed and none is let near', () => {
        const land = planted(PLANT_FIELD);
        clocksFor(10_000);
        expect(land.clocks.plantMs).toBe(10_000);
        expect(Planting.nextGrowing(land)).toEqual({
            recipeId: PLANT_FIELD, typeId: FIELD, seeds: [{ itemId: WHEAT_SEED, quantity: 2 }], inMs: 20_000, totalMs: 30_000
        });
        expect(WorkCheck.isAway(land)).toBe(true);
        expect(WorkCheck.fixableReason(land.id, land).reason).toBe(ALERT.GROWING);
        expect(WorkCheck.FIXABLE.has(ALERT.GROWING)).toBe(false);
    });

    it('the Grow Time that reaches the Farmland shortens it; one narrowed to a skill only that skill\'s planting', () => {
        GameState.state.heroes = [hero('farmer', { farming: 5, forestry: 1 })];
        const field = planted(PLANT_FIELD);
        const grove = planted(PLANT_GROVE, { x: 1400, y: 500 });
        placeAt('fl_well', AT.x + 150, AT.y);
        placeAt('fl_greenhouse', AT.x, AT.y + 150);
        placeAt('fl_well', 1550, 500);
        placeAt('fl_greenhouse', 1400, 650);
        TileModifiers.rebuildAll();
        // The Well (all) and the Greenhouse (Farming) on the Field's: -50 % and -25 %.
        expect(Planting.nextGrowing(field).totalMs).toBe(30_000 * 0.25);
        // Only the Well on the Grove's: a Forestry planting.
        expect(Planting.nextGrowing(grove).totalMs).toBe(50_000 * 0.5);
    });

    it('moved, it stands under the site rules of what it grows into', () => {
        const land = planted(PLANT_ORCHARD);
        expect(SiteRules.siteTypeOf(land)).toBe(ORCHARD);
        expect(SiteRules.siteTypeOf(farmland({ x: 300, y: 300 }))).toBeNull();
    });

    it('waits while the Farmland is in the player\'s hand, its clock held full', () => {
        const land = planted(PLANT_BUSH);
        Hand.setInHand(land.id, true);
        clocksFor(25_000, 1000);
        expect(tokenAt().typeId).toBe(FARMLAND);
        expect(land.clocks.plantMs).toBe(GROW_MS[PLANT_BUSH]);
        Hand.setInHand(land.id, false);
        TimedChanges.tick(100);
        expect(tokenAt().typeId).toBe(BUSH);
    });
});

describe('3. becoming', () => {
    it('becomes the Token in place, full with the Abundance in reach, on its Farmland, counted as built', () => {
        placeAt('fl_composter', AT.x + 150, AT.y);
        const land = planted(PLANT_FIELD);
        land.paid = { items: [{ itemId: PLANK, quantity: 2 }], coins: 10 };
        TileModifiers.rebuildAll();
        const built = heard(BOARD_EVENTS.TOKEN_BUILT);
        const transformed = heard(BOARD_EVENTS.TOKEN_TRANSFORMED);
        clocksFor(29_900);
        expect(tokenAt().typeId).toBe(FARMLAND);
        TimedChanges.tick(100);
        built.off();
        transformed.off();
        const field = tokenAt();
        expect(field.typeId).toBe(FIELD);
        expect(field.builtOn).toBe(FARMLAND);
        expect(field.planted).toEqual({ recipeId: PLANT_FIELD, foundationPaid: { items: [{ itemId: PLANK, quantity: 2 }], coins: 10 } });
        expect(field.growing).toBeUndefined();
        expect(field.paid).toBeUndefined();
        // 3 harvests and the Composter's 2.
        expect(field.usesRemaining).toBe(5);
        expect(built.seen).toEqual([{ instanceId: field.id, typeId: FIELD, fromTypeId: FARMLAND, heroId: null }]);
        expect(transformed.seen[0]).toMatchObject({ fromId: land.id, instanceId: field.id, cause: 'grow' });
        expect(GameState.state.collection.tokensBuilt[FIELD]).toBe(1);
    });

    it('in one big tick as in many small ones: the time past due goes to the Token it became', () => {
        planted(PLANT_ORCHARD);
        clocksFor(45_000, 100);
        const orchardSmall = { ...tokenAt(), id: null };
        clearMat();
        planted(PLANT_ORCHARD);
        TimedChanges.tick(45_000);
        const orchardBig = { ...tokenAt(), id: null };
        expect(orchardSmall.typeId).toBe(ORCHARD);
        expect(orchardBig.typeId).toBe(ORCHARD);
        // The Orchard's own spawn clock has run the 5 s since it stood there, either way.
        expect(orchardBig.clocks).toEqual(orchardSmall.clocks);
        expect(orchardBig.clocks.spawnMs).toBe(5000);
    });

    it('a recipe no longer offered reads as growing nothing, and does not become anything', () => {
        const land = planted(PLANT_BUSH);
        land.growing.recipeId = 'gone';
        expect(PlantingState.isGrowing(land)).toBe(false);
        clocksFor(30_000, 1000);
        expect(tokenAt().typeId).toBe(FARMLAND);
        expect(Planting.nextGrowing(land)).toBeNull();
    });
});

describe('4. a Field\'s end', () => {
    function grownField() {
        const land = planted(PLANT_FIELD);
        land.paid = { items: [{ itemId: PLANK, quantity: 2 }], coins: 10 };
        clocksFor(30_000, 1000);
        const field = tokenAt();
        expect(field.typeId).toBe(FIELD);
        return field;
    }

    it('harvested its 3 times, it turns back into empty Farmland, keeping what the Farmland cost; never depleted', () => {
        const field = grownField();
        Orders.orderAt('farmer', AT);
        const resting = heard(BOARD_EVENTS.TOKEN_RESTING);
        const depleted = heard(BOARD_EVENTS.TOKEN_DEPLETED);
        const transformed = heard(BOARD_EVENTS.TOKEN_TRANSFORMED);
        playFor(60_000);
        resting.off();
        depleted.off();
        transformed.off();
        expect(InventoryManager.getItemCount(WHEAT) + SpriteLayer.countOnBoard(WHEAT)).toBe(3);
        expect(resting.seen).toHaveLength(1);
        expect(resting.seen[0]).toMatchObject({ instanceId: field.id, mode: Respawn.RETURN });
        expect(depleted.seen).toEqual([]);
        const land = tokenAt();
        expect(land.typeId).toBe(FARMLAND);
        expect(land.paid).toEqual({ items: [{ itemId: PLANK, quantity: 2 }], coins: 10 });
        expect(land.growing).toBeUndefined();
        expect(land.builtOn).toBeUndefined();
        expect(transformed.seen.at(-1)).toMatchObject({ fromId: field.id, instanceId: land.id, typeId: FARMLAND, cause: 'return' });
        // Ready to plant again.
        InventoryManager.addItem(BERRY_SEED, 1);
        expect(Planting.pickRefusal(land, PLANT_BUSH)).toBeNull();
    });

    it('its card is told it goes back to its Farmland, not that it recharges', () => {
        const field = grownField();
        expect(Respawn.respawnState(field)).toMatchObject({ mode: Respawn.RETURN, into: FARMLAND, resting: false });
        field.usesRemaining = 0;
        expect(Respawn.respawnState(field)).toMatchObject({ mode: Respawn.RETURN, into: FARMLAND, resting: true, inMs: 0 });
        // Wild, the same Token recharges where it stands.
        expect(Respawn.respawnState(placeAt(FIELD, 300, 300))).toMatchObject({ mode: 'refill', afterMs: 30_000 });
    });

    it('at 0 it reads as resting, going back on the next tick', () => {
        const field = grownField();
        field.usesRemaining = 0;
        expect(Respawn.restingMode(field)).toBe(Respawn.RETURN);
        expect(Respawn.nextRespawn(field)).toMatchObject({ mode: Respawn.RETURN, inMs: 0, into: FARMLAND });
        expect(WorkCheck.fixableReason(field.id, field).reason).toBe(ALERT.RESTING);
        TimedChanges.tick(100);
        expect(tokenAt().typeId).toBe(FARMLAND);
    });

    it('a wild Field (on no Farmland) rests and refills where it stands, as Wild Lavender does', () => {
        const wild = placeAt(FIELD, AT.x, AT.y);
        Orders.orderAt('farmer', AT);
        playFor(10_000);
        expect(tokenAt().id).toBe(wild.id);
        expect(Respawn.restingMode(wild)).toBe('refill');
        playFor(30_000);
        expect(tokenAt().id).toBe(wild.id);
        expect(InventoryManager.getItemCount(WHEAT) + SpriteLayer.countOnBoard(WHEAT)).toBeGreaterThan(3);
    });

    it('a Field with no refill of its own goes back to its Farmland just the same; wild, it is spent and gone', () => {
        planted(PLANT_PATCH);
        clocksFor(10_000, 1000);
        const patch = tokenAt();
        expect(patch.typeId).toBe(PATCH);
        expect(patch.usesRemaining).toBe(2);
        Orders.orderAt('farmer', AT);
        playFor(15_000);
        expect(tokenAt().typeId).toBe(FARMLAND);

        clearMat();
        const wild = placeAt(PATCH, AT.x, AT.y);
        Orders.orderAt('farmer', AT);
        const depleted = heard(BOARD_EVENTS.TOKEN_DEPLETED);
        playFor(15_000);
        depleted.off();
        expect(tokenAt()).toBeNull();
        expect(depleted.seen.map(p => p.instanceId)).toEqual([wild.id]);
    });

    it('a Bush on Farmland rests and refills, and stays a Bush', () => {
        planted(PLANT_BUSH);
        clocksFor(20_000, 1000);
        const bush = tokenAt();
        expect(bush.typeId).toBe(BUSH);
        Orders.orderAt('farmer', AT);
        playFor(8000);
        expect(Respawn.restingMode(bush)).toBe('refill');
        playFor(25_000);
        expect(tokenAt().id).toBe(bush.id);
        expect(InventoryManager.getItemCount(BERRY) + SpriteLayer.countOnBoard(BERRY)).toBeGreaterThan(2);
    });
});

describe('Evergreen: the harvest that ends a Field gives its seeds back', () => {
    function lastHarvestBy(heroId) {
        planted(PLANT_FIELD);
        clocksFor(30_000, 1000);
        const field = tokenAt();
        field.usesRemaining = 1;
        Orders.orderAt(heroId, AT);
        const before = InventoryManager.getItemCount(WHEAT_SEED) + SpriteLayer.countOnBoard(WHEAT_SEED);
        playFor(15_000);
        expect(tokenAt().typeId).toBe(FARMLAND);
        return InventoryManager.getItemCount(WHEAT_SEED) + SpriteLayer.countOnBoard(WHEAT_SEED) - before;
    }

    it('a hero holding it: the planting\'s 2 seeds dropped where it stood', () => {
        registerSkillPerks({ farming: { perks: [{ level: 5, effectId: 'fl_evergreen' }] } });
        expect(lastHarvestBy('farmer')).toBe(2);
    });

    it('a hero without it: none', () => {
        expect(lastHarvestBy('farmer')).toBe(0);
    });

    it('asked only on the last harvest, so at half it draws once, and nothing at all at 100', () => {
        registerSkillPerks({ farming: { perks: [{ level: 5, effectId: 'fl_half' }] } });
        planted(PLANT_FIELD);
        clocksFor(30_000, 1000);
        const field = tokenAt();
        const def = getTokenType(FIELD);
        const spy = vi.spyOn(Math, 'random').mockReturnValue(0.9);
        Planting.lastHarvest(field, def, 'farmer');
        expect(spy).not.toHaveBeenCalled();
        field.usesRemaining = 0;
        Planting.lastHarvest(field, def, 'farmer');
        expect(spy).toHaveBeenCalledTimes(1);
        expect(SpriteLayer.countOnBoard(WHEAT_SEED)).toBe(0);
        registerSkillPerks({ farming: { perks: [{ level: 5, effectId: 'fl_evergreen' }] } });
        spy.mockClear();
        Planting.lastHarvest(field, def, 'farmer');
        expect(spy.mock.calls.length).toBeGreaterThan(0); // the loot landing draws
        expect(SpriteLayer.countOnBoard(WHEAT_SEED)).toBe(2);
    });
});

describe('5. clearing', () => {
    it('growing Farmland is emptied and its seeds are lost; the card is told first what it loses', () => {
        const land = planted(PLANT_FIELD);
        clocksFor(5000, 1000);
        expect(Planting.clearLoses(land)).toEqual([{ itemId: WHEAT_SEED, quantity: 2 }]);
        expect(Planting.clearingOf(land)).toBe('empty');
        expect(Demolition.mark(land).success).toBe(true);
        Orders.orderAt('builder', AT);
        playFor(20_000);
        const after = tokenAt();
        expect(after.id).toBe(land.id);
        expect(after.typeId).toBe(FARMLAND);
        expect(after.growing).toBeUndefined();
        expect(after.demolish).toBeUndefined();
        expect(after.clocks?.plantMs).toBeUndefined();
        expect(InventoryManager.getItemCount(WHEAT_SEED) + SpriteLayer.countOnBoard(WHEAT_SEED)).toBe(0);
        expect(Planting.clearLoses(after)).toEqual([]);
    });

    it('a Bush grown on Farmland leaves the Farmland, with what it cost', () => {
        const land = planted(PLANT_BUSH);
        land.paid = { items: [{ itemId: PLANK, quantity: 2 }], coins: 10 };
        clocksFor(20_000, 1000);
        const bush = tokenAt();
        expect(Planting.clearingOf(bush)).toBe('foundation');
        expect(Planting.clearLoses(bush)).toEqual([]);
        const demolished = heard(BOARD_EVENTS.TOKEN_DEMOLISHED);
        expect(Demolition.mark(bush).success).toBe(true);
        Orders.orderAt('builder', AT);
        playFor(20_000);
        demolished.off();
        const after = tokenAt();
        expect(after.typeId).toBe(FARMLAND);
        expect(after.paid).toEqual({ items: [{ itemId: PLANK, quantity: 2 }], coins: 10 });
        expect(after.demolish).toBeUndefined();
        expect(demolished.seen).toHaveLength(1);
        expect(demolished.seen[0]).toMatchObject({ instanceId: bush.id, typeId: BUSH, into: after.id });
    });

    it('an Orchard grown on Farmland leaves the Farmland; its trees stay and never come back, as now', () => {
        planted(PLANT_ORCHARD);
        clocksFor(40_000 + 25_000, 1000);
        const orchard = tokenAt();
        expect(orchard.typeId).toBe(ORCHARD);
        const trees = BoardState.tokens().filter(t => t.typeId === TREE);
        expect(trees.length).toBe(2);
        expect(trees.every(t => t.tether === orchard.id)).toBe(true);
        expect(Demolition.mark(orchard).success).toBe(true);
        Orders.orderAt('builder', AT);
        playFor(20_000);
        expect(tokenAt().typeId).toBe(FARMLAND);
        const left = BoardState.tokens().filter(t => t.typeId === TREE);
        expect(left.length).toBe(2);
        // No Orchard of their own: a spent tree would never refill.
        left[0].usesRemaining = 0;
        expect(Respawn.isComingBack(left[0])).toBe(false);
    });

    it('empty Farmland, and a Token on Farmland that plants nothing, clear as before', () => {
        const land = farmland();
        expect(Planting.clearingOf(land)).toBe('remove');
        expect(Demolition.mark(land).success).toBe(true);
        Orders.orderAt('builder', AT);
        playFor(20_000);
        expect(tokenAt()).toBeNull();
        // A Token standing on a Foundation type that plants nothing.
        const shed = placeAt(SHED, AT.x, AT.y);
        shed.builtOn = 'fixture_producer';
        expect(Planting.clearingOf(shed)).toBe('remove');
        expect(Planting.finishClearing(shed, { heroId: 'builder' })).toBe(false);
    });

    it('the Starter Camp\'s Farmland: what grows on it may be cleared, and the Farmland stays the camp\'s', () => {
        const land = farmland();
        land.fixture = BoardState.FIXTURE.CAMP;
        expect(Demolition.refusalOf(land)).toBe(Demolition.REFUSAL.CAMP);
        InventoryManager.addItem(BERRY_SEED, 2);
        expect(Planting.plant(land, PLANT_BUSH).success).toBe(true);
        expect(Demolition.refusalOf(land)).toBeNull();
        clocksFor(20_000, 1000);
        const bush = tokenAt();
        expect(bush.fixture).toBe(BoardState.FIXTURE.CAMP);
        expect(Demolition.mark(bush).success).toBe(true);
        Orders.orderAt('builder', AT);
        playFor(20_000);
        const back = tokenAt();
        expect(back.typeId).toBe(FARMLAND);
        expect(back.fixture).toBe(BoardState.FIXTURE.CAMP);
        expect(Demolition.refusalOf(back)).toBe(Demolition.REFUSAL.CAMP);
        // A camp Token that did not grow on Farmland is still the camp's for good.
        const wild = placeAt(BUSH, 300, 300);
        wild.fixture = BoardState.FIXTURE.CAMP;
        expect(Demolition.refusalOf(wild)).toBe(Demolition.REFUSAL.CAMP);
    });

    it('a Construction build on a Farmland that plants leaves the Farmland too', () => {
        const shed = placeAt(SHED, AT.x, AT.y);
        shed.builtOn = FARMLAND;
        expect(Planting.clearingOf(shed)).toBe('foundation');
        expect(Planting.finishClearing(shed, { heroId: 'builder' })).toBe(true);
        expect(tokenAt().typeId).toBe(FARMLAND);
        expect(tokenAt().paid).toBeUndefined();
    });
});

describe('the Shop', () => {
    it('takes back empty Farmland it sold, but not while something grows in it', () => {
        const land = farmland();
        land.paid = { items: [{ itemId: PLANK, quantity: 2 }], coins: 10 };
        expect(Shop.canRefund(land.id).ok).toBe(true);
        InventoryManager.addItem(BERRY_SEED, 1);
        Planting.plant(land, PLANT_BUSH);
        expect(Shop.canRefund(land.id).ok).toBe(false);
    });

    it('a grown Token still counts as a copy of its Farmland', () => {
        planted(PLANT_BUSH);
        clocksFor(20_000, 1000);
        expect(tokenAt().builtOn).toBe(FARMLAND);
    });
});

describe('6. wild and camp copies are the same Token', () => {
    it('one the world placed has no Farmland under it and is never planted: it clears away as before', () => {
        const wild = placeAt(BUSH, AT.x, AT.y);
        expect(Planting.clearingOf(wild)).toBe('remove');
        expect(Planting.finishClearing(wild, { heroId: 'builder' })).toBe(false);
        expect(PlantingState.returnsHome(placeAt(FIELD, 300, 300))).toBe(false);
    });

    it('nothing planted stands in for the old Field: a crop recipe and its Field are untouched', () => {
        expect(getTokenType(ORCHARD).spawner).toBeTruthy();
        expect(isPlantingRecipe({ id: 'c', crop: { growMs: 1 }, stationKinds: ['field'], foundationKinds: [] })).toBe(false);
        expect(PlantingState.plantsOn(getTokenType(GROVE))).toBe(false);
        expect(APPLE_SEED).toBeTruthy();
    });
});
