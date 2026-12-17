// Fixture content for the Farmland tests: a Farmland, its planting recipes, and the three kinds that grow on it

import { registerTokenTypes } from '../../config/registries/tokenRegistry.js';
import { registerItems } from '../../config/registries/itemRegistry.js';
import { registerRecipePools } from '../../config/registries/recipePoolRegistry.js';
import { EFFECT_TYPES } from '../../systems/effects/constants.js';

/**
 * The shape `cms/incoming/README.md` ("Farmland") describes, in fixture ids: a Farmland of kind
 * `farmland` (Construction), a Construction build on it, Farming's Field, Bush and Orchard plantings
 * and a Forestry planting, each grown Token an ordinary one. Takes the farming, forestry and
 * construction pools over for the test file that imports it; {@link farmlandContent} hands the same
 * records to a CMS or ledger test as plain data.
 *
 * ⚠️ The numbers are what the tests mean: a Field of 3 harvests that refills wild after 30 s, a Herb
 * Patch of 2 with no refill, a Bush of 2 that refills after 20 s, an Orchard that spawns an apple tree
 * every 10 s up to 2.
 */

export const FARMLAND = 'fl_farmland';
export const FIELD = 'fl_wheat_field';
export const BUSH = 'fl_berry_bush';
export const PATCH = 'fl_herb_patch';
export const ORCHARD = 'fl_orchard';
export const GROVE = 'fl_grove';
export const TREE = 'fl_apple_tree';
export const SHED = 'fl_shed';
export const CAMP = 'fl_farmstead';

export const WHEAT_SEED = 'fixture_fl_wheat_seed';
export const BERRY_SEED = 'fixture_fl_berry_seed';
export const APPLE_SEED = 'fixture_fl_apple_seed';
export const ACORN = 'fixture_fl_acorn';
export const WHEAT = 'fixture_fl_wheat';
export const BERRY = 'fixture_fl_berry';
export const APPLE = 'fixture_fl_apple';
export const PLANK = 'fixture_fl_plank';

export const PLANT_FIELD = 'fl_plant_wheat_field';
export const PLANT_BUSH = 'fl_plant_berry_bush';
export const PLANT_PATCH = 'fl_plant_herb_patch';
export const PLANT_ORCHARD = 'fl_plant_orchard';
export const PLANT_GROVE = 'fl_plant_grove';
export const BUILD_SHED = 'fl_build_shed';

export const GROW_MS = Object.freeze({ [PLANT_FIELD]: 30_000, [PLANT_BUSH]: 20_000, [PLANT_PATCH]: 10_000, [PLANT_ORCHARD]: 40_000, [PLANT_GROVE]: 50_000 });

const item = (id, name) => ({
    id, name, type: 'material', sprite: 'i_wheat', description: '', tags: [],
    stackable: true, restoreAmount: 0, restoreType: '', regen: 0, equipSlot: '', value: 1
});
const ITEMS = Object.fromEntries([
    [WHEAT_SEED, 'FL Wheat Seed'], [BERRY_SEED, 'FL Berry Seed'], [APPLE_SEED, 'FL Apple Seed'], [ACORN, 'FL Acorn'],
    [WHEAT, 'FL Wheat'], [BERRY, 'FL Berry'], [APPLE, 'FL Apple'], [PLANK, 'FL Plank']
].map(([id, name]) => [id, item(id, name)]));

const plant = (id, skill, level, seeds, tokenId) => ({
    id, name: id, skill, levelRequirement: level, foundationKinds: ['farmland'], plant: { growMs: GROW_MS[id] },
    inputs: seeds, outputs: [{ tokenId, chance: 100, minQty: 1, maxQty: 1 }], durationMs: 0, xp: 0, requiresContext: []
});

const POOLS = {
    farming: [
        plant(PLANT_FIELD, 'farming', 2, [{ itemId: WHEAT_SEED, quantity: 2 }], FIELD),
        plant(PLANT_BUSH, 'farming', 1, [{ itemId: BERRY_SEED, quantity: 1 }], BUSH),
        plant(PLANT_PATCH, 'farming', 1, [{ itemId: WHEAT_SEED, quantity: 1 }], PATCH),
        plant(PLANT_ORCHARD, 'farming', 3, [{ itemId: APPLE_SEED, quantity: 1 }], ORCHARD)
    ],
    forestry: [plant(PLANT_GROVE, 'forestry', 1, [{ itemId: ACORN, quantity: 1 }], GROVE)],
    construction: [{
        id: BUILD_SHED, name: 'FL Shed', skill: 'construction', levelRequirement: 1, foundationKinds: ['farmland'], durationMs: 5000, xp: 1,
        inputs: [{ itemId: PLANK, quantity: 1 }], outputs: [{ tokenId: SHED, chance: 100, minQty: 1, maxQty: 1 }], requiresContext: []
    }]
};

const work = (skill, output) => ({
    skill, skillRequired: 1, cycleTimeMs: 1000, xp: 1, inputs: [],
    outputs: [{ itemId: output, chance: 100, minQty: 1, maxQty: 1 }]
});

const support = (id, type, bucket, value, to, category) => ({
    id, name: id, tokenType: 'buff', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature',
    statements: [{
        id: `stm_${id}`, keyword: 'provides', to: { mode: 'id', value: to }, reach: 'nearby',
        payload: { type, bucket, value, ...(category ? { category } : {}) }
    }]
});

const TOKENS = {
    [FARMLAND]: {
        id: FARMLAND, name: 'FL Farmland', tokenType: 'station', rarity: 'common', theme: 'fixture', tier: 1, size: 1,
        uses: null, sprite: 't_farmland', requiresHero: true, config: null,
        foundation: { kind: 'farmland', skill: 'construction' },
        shop: { price: [{ itemId: PLANK, quantity: 2 }], coins: 10 }
    },
    [FIELD]: {
        id: FIELD, name: 'FL Wheat Field', tokenType: 'resource', rarity: 'common', theme: 'fixture', size: 1,
        tags: ['Field'], uses: 3, sprite: 't_field_wheat', requiresHero: true, staysPut: true,
        config: work('farming', WHEAT),
        respawn: { mode: 'refill', afterMs: 30_000 },
        returnsToFoundation: true
    },
    [BUSH]: {
        id: BUSH, name: 'FL Berry Bush', tokenType: 'resource', rarity: 'common', theme: 'fixture', size: 1,
        uses: 2, sprite: 't_bush_redberry', requiresHero: true, staysPut: true,
        config: work('farming', BERRY),
        respawn: { mode: 'refill', afterMs: 20_000 }
    },
    // A Field with no way back of its own: on Farmland it goes back to it, anywhere else it is spent.
    [PATCH]: {
        id: PATCH, name: 'FL Herb Patch', tokenType: 'resource', rarity: 'common', theme: 'fixture', size: 1,
        uses: 2, sprite: 't_garden', requiresHero: true, staysPut: true,
        config: work('farming', BERRY),
        returnsToFoundation: true
    },
    [ORCHARD]: {
        id: ORCHARD, name: 'FL Orchard', tokenType: 'spawner', rarity: 'common', theme: 'fixture', size: 1,
        uses: null, sprite: 't_orchard_red', requiresHero: false, config: null, clearable: true,
        spawner: { spawns: [{ typeId: TREE, weight: 1 }], allowance: 2, intervalMs: 10_000, withinReach: true }
    },
    [GROVE]: {
        id: GROVE, name: 'FL Grove', tokenType: 'spawner', rarity: 'common', theme: 'fixture', size: 1,
        uses: null, sprite: 't_orchard_red', requiresHero: false, config: null, clearable: true,
        spawner: { spawns: [{ typeId: TREE, weight: 1 }], allowance: 1, intervalMs: 20_000, withinReach: true }
    },
    [TREE]: {
        id: TREE, name: 'FL Apple Tree', tokenType: 'resource', rarity: 'common', theme: 'fixture', size: 1,
        uses: 2, sprite: 't_tree_apple', requiresHero: true, staysPut: true,
        config: work('farming', APPLE),
        respawn: { mode: 'refill', afterMs: 15_000, needsNearby: [ORCHARD] }
    },
    [SHED]: {
        id: SHED, name: 'FL Shed', tokenType: 'buff', rarity: 'common', theme: 'fixture', size: 1,
        uses: null, sprite: 's_nature', statements: []
    },
    [CAMP]: {
        id: CAMP, name: 'FL Farmstead', tokenType: 'camp', rarity: 'common', theme: 'fixture', size: 1,
        uses: null, sprite: 't_windmill', requiresHero: false, config: null, camp: { skill: 'farming', reach: 320 }
    },
    fl_well: support('fl_well', EFFECT_TYPES.GROW_TIME, 'percentage', -0.5, FARMLAND),
    fl_greenhouse: support('fl_greenhouse', EFFECT_TYPES.GROW_TIME, 'percentage', -0.25, FARMLAND, 'farming'),
    fl_composter: support('fl_composter', EFFECT_TYPES.CROP_LOAD, 'flat', 2, FIELD)
};

/** The fixture's records as plain data, a fresh copy each call: `{ items, tokens, recipePools, recipes }`. */
export function farmlandContent() {
    const recipePools = structuredClone(POOLS);
    return {
        items: structuredClone(ITEMS),
        tokens: structuredClone(TOKENS),
        recipePools,
        recipes: Object.values(recipePools).flat()
    };
}

registerItems(structuredClone(ITEMS));
registerRecipePools(Object.fromEntries(Object.entries(structuredClone(POOLS)).map(([skill, pool]) => [
    skill, skill === 'construction' ? pool.map(({ skill: _skill, ...r }) => r) : pool
])));
registerTokenTypes(structuredClone(TOKENS));
