import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

import { auditLifecycleBlocks, spawnerFamily } from '../systems/core/lifecycleAudit.js';
import { auditContent } from '../systems/core/ContentAudit.js';
import { auditConnectivity } from '../../cms/src/engine/connectivityAuditor.js';
import { TOKENS, registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { deriveTokenType } from '../config/registries/tokenTypeDerivation.js';
import { ITEMS as ITEMS_LIVE } from '../config/registries/itemRegistry.js';
import { listRecipes } from '../config/registries/recipePoolRegistry.js';
import { SKILLS as GAME_SKILLS } from '../config/registries/skillRegistry.js';
import { expandBearer } from '../systems/effects/effectLibrary.js';
import { stationKindOf } from '../systems/effects/statements.js';
import { isRetiredStationKind, retiredStationKindsOf } from '../config/registries/tokenConstants.js';

/**
 * Token Lifecycle slice 4.2 — the content audit for the new Token blocks.
 */

const clone = (v) => JSON.parse(JSON.stringify(v));

const SKILLS = ['construction', 'farming', 'forestry'];

const ITEMS = {
    item_oak_seed: { id: 'item_oak_seed', name: 'Oak Seed' },
    item_oak_wood: { id: 'item_oak_wood', name: 'Oak Wood' },
    oak_wood: { id: 'oak_wood', name: 'Oak Wood (legacy)' },
};

/** A small, fully valid world using every block. */
function clean() {
    return {
        skills: SKILLS,
        items: clone(ITEMS),
        tokens: {
            token_guild_hall: {
                id: 'token_guild_hall', name: 'Guild Hall',
                trickle: [{ itemId: 'item_oak_seed', quantity: 1 }],
            },
            token_oak_forest: {
                id: 'token_oak_forest', name: 'Oak Forest',
                spawner: {
                    spawns: [{ typeId: 'token_oak_sapling', weight: 1 }],
                    allowance: 5, intervalMs: 20000,
                    upkeep: [{ itemId: 'item_oak_seed', quantity: 1 }],
                },
                shop: { price: [{ itemId: 'item_oak_wood', quantity: 10 }], section: 'forestry' },
            },
            token_oak_sapling: {
                id: 'token_oak_sapling', name: 'Oak Sapling',
                grows: { into: 'token_oak_tree', afterMs: 30000 },
            },
            token_oak_tree: {
                id: 'token_oak_tree', name: 'Oak Tree',
                config: { skill: 'forestry', cycleTimeMs: 12000, inputs: [], outputs: [] },
                shop: { price: [{ itemId: 'item_oak_wood', quantity: 2 }], section: 'forestry' },
            },
            token_birch_sapling: {
                id: 'token_birch_sapling', name: 'Birch Sapling',
                grows: { into: 'token_birch_tree', afterMs: 30000 },
            },
            token_birch_tree: {
                id: 'token_birch_tree', name: 'Birch Tree', uses: 5,
                respawn: { mode: 'regrow', into: 'token_birch_sapling' },
            },
            // It plants the Birch Tree, which regrows: so it owns the tree and what it leaves behind, for free.
            token_birch_forest: {
                id: 'token_birch_forest', name: 'Birch Forest',
                spawner: { spawns: [{ typeId: 'token_birch_tree', weight: 1 }], allowance: 3, intervalMs: 20000, upkeep: [{ itemId: 'item_oak_seed', quantity: 1 }] },
            },
            token_copper_vein: {
                id: 'token_copper_vein', name: 'Copper Ore Vein', uses: 5,
                respawn: { mode: 'refill', afterMs: 12000 },
            },
            token_coast: { id: 'token_coast', name: 'Coast' },
            token_shrimp_coast: { id: 'token_shrimp_coast', name: 'Shrimp Coast' },
            token_stone_foundation: {
                id: 'token_stone_foundation', name: 'Stone Foundation',
                foundation: { kind: 'stone', skill: 'construction' },
                shop: { price: [{ itemId: 'item_oak_wood', quantity: 5 }], section: 'general', skills: ['construction', 'farming'], order: 2 },
            },
            token_furnace: { id: 'token_furnace', name: 'Furnace' },
        },
        recipes: {
            recipe_build_furnace: {
                id: 'recipe_build_furnace', name: 'Build Furnace', skill: 'construction',
                foundationKinds: ['stone'],
                inputs: [], outputs: [{ tokenId: 'token_furnace', chance: 100 }],
            },
            recipe_plain: {
                id: 'recipe_plain', name: 'Plain', skill: 'forestry',
                inputs: [], outputs: [{ itemId: 'item_oak_wood' }],
            },
        },
    };
}

const errors = (world) => auditLifecycleBlocks(world).filter((f) => f.severity === 'error');
const warnings = (world) => auditLifecycleBlocks(world).filter((f) => f.severity === 'warning');

/** Break one thing; expect exactly one finding of that severity, with the given text. */
function expectOne(mutate, { severity = 'error', id, field, includes }) {
    const world = clean();
    mutate(world);
    const found = auditLifecycleBlocks(world);
    expect(found, JSON.stringify(found, null, 2)).toHaveLength(1);
    const [f] = found;
    expect(f.severity).toBe(severity);
    expect(f.entityId).toBe(id);
    if (field) expect(f.field).toBe(field);
    for (const text of [].concat(includes)) expect(f.message).toContain(text);
    return f;
}

describe('Lifecycle audit — a clean world', () => {
    it('produces no findings at all', () => {
        expect(auditLifecycleBlocks(clean())).toEqual([]);
    });

    it('accepts collections as lists as well as maps, and skills as objects', () => {
        const w = clean();
        expect(auditLifecycleBlocks({
            tokens: Object.values(w.tokens),
            items: Object.values(w.items),
            recipes: Object.values(w.recipes),
            skills: SKILLS.map((id) => ({ id, name: id })),
        })).toEqual([]);
    });

    it('computes a family as spawns plus everything they grow into', () => {
        const w = clean();
        expect([...spawnerFamily(w.tokens.token_oak_forest.spawner, w.tokens)])
            .toEqual(['token_oak_sapling', 'token_oak_tree']);
    });
});

describe('Lifecycle audit — errors: references', () => {
    it('a spawner lists a Token that does not exist', () => {
        const f = expectOne((w) => { w.tokens.token_oak_forest.spawner.spawns[0].typeId = 'token_ghost'; },
            { id: 'token_oak_forest', field: 'spawner.spawns[0].typeId', includes: 'token_ghost' });
        expect(f.message).toBe('Oak Forest (token_oak_forest): spawner lists token_ghost, which does not exist.');
    });

    it('grows into a Token that does not exist', () => {
        expectOne((w) => { w.tokens.token_oak_sapling.grows.into = 'token_ghost'; },
            { id: 'token_oak_sapling', field: 'grows.into', includes: ['Oak Sapling (token_oak_sapling)', 'token_ghost', 'does not exist'] });
    });

    it('a building recipe outputs a Token that does not exist', () => {
        expectOne((w) => { w.recipes.recipe_build_furnace.outputs[0].tokenId = 'token_ghost'; },
            { id: 'recipe_build_furnace', field: 'outputs[0].tokenId', includes: ['Build Furnace (recipe_build_furnace)', 'token_ghost'] });
    });

    it('an upkeep item that does not exist', () => {
        expectOne((w) => { w.tokens.token_oak_forest.spawner.upkeep[0].itemId = 'item_ghost'; },
            { id: 'token_oak_forest', field: 'spawner.upkeep[0].itemId', includes: 'item_ghost' });
    });

    it('a shop price item that does not exist', () => {
        expectOne((w) => { w.tokens.token_oak_tree.shop.price[0].itemId = 'item_ghost'; },
            { id: 'token_oak_tree', field: 'shop.price[0].itemId', includes: ['shop price names item_ghost', 'does not exist'] });
    });

    it('a trickle item that does not exist', () => {
        expectOne((w) => { w.tokens.token_guild_hall.trickle[0].itemId = 'item_ghost'; },
            { id: 'token_guild_hall', field: 'trickle[0].itemId', includes: 'item_ghost' });
    });

    it('a legacy item id, even one that exists', () => {
        expectOne((w) => { w.tokens.token_oak_tree.shop.price[0].itemId = 'oak_wood'; },
            { id: 'token_oak_tree', field: 'shop.price[0].itemId', includes: ['oak_wood', 'legacy', 'item_*'] });
    });
});

describe('Lifecycle audit — errors: shape rules', () => {
    it('a spawner whose family contains itself', () => {
        expectOne((w) => { w.tokens.token_oak_sapling.grows.into = 'token_oak_forest'; },
            { id: 'token_oak_forest', field: 'spawner.spawns', includes: 'family contains the spawner itself' });
    });

    it('a grows chain that loops, reported once', () => {
        expectOne((w) => {
            w.tokens.token_oak_tree.grows = { into: 'token_oak_sapling', afterMs: 30000 };
        }, { id: 'token_oak_sapling', field: 'grows.into', includes: 'token_oak_sapling → token_oak_tree → token_oak_sapling' });
    });

    describe('a growth: its Forest worked out, and its seedling', () => {
        it('accepts a cost', () => {
            const w = clean();
            w.tokens.token_oak_sapling.grows.cost = [{ itemId: 'item_oak_seed', quantity: 1 }];
            expect(auditLifecycleBlocks(w)).toEqual([]);
        });

        it('a retired list of the Tokens it needs nearby warns, naming the Forest worked out from what plants its tree', () => {
            expectOne((w) => { w.tokens.token_birch_sapling.grows.needsNearby = ['token_ghost_forest']; },
                { severity: 'warning', id: 'token_birch_sapling', field: 'grows.needsNearby', includes: ['retired', 'Birch Forest (token_birch_forest)', 'Delete the list'] });
            expectOne((w) => { w.tokens.token_oak_sapling.grows.needsNearby = ['token_oak_forest']; },
                { severity: 'warning', id: 'token_oak_sapling', field: 'grows.needsNearby', includes: ['retired', 'worked out from what plants it'] });
        });

        it('a tree no Forest or Orchard plants warns that what it leaves behind never grows back', () => {
            expectOne((w) => { delete w.tokens.token_birch_forest; },
                { severity: 'warning', id: 'token_birch_tree', field: 'respawn', includes: ['no Forest or Orchard plants it', 'Birch Sapling (token_birch_sapling)', 'never grows back'] });
        });

        it('a cost naming no real item, or no quantity', () => {
            expectOne((w) => { w.tokens.token_oak_sapling.grows.cost = [{ itemId: 'item_ghost_seed', quantity: 1 }]; },
                { id: 'token_oak_sapling', field: 'grows.cost[0].itemId', includes: ['grow cost names', 'item_ghost_seed'] });
            expectOne((w) => { w.tokens.token_oak_sapling.grows.cost = [{ itemId: 'item_oak_seed', quantity: 0 }]; },
                { id: 'token_oak_sapling', field: 'grows.cost[0].quantity', includes: 'grow cost quantity' });
        });

        it('retired withinReach and turns fields on old content are ignored, not an error', () => {
            const w = clean();
            w.tokens.token_oak_forest.spawner.withinReach = true;
            w.tokens.token_coast.turns = { into: [{ typeId: 'token_ghost', weight: 1 }], everyMs: 1, chance: 500 };
            expect(auditLifecycleBlocks(w)).toEqual([]);
        });
    });

    it('a Token that grows into itself', () => {
        expectOne((w) => { w.tokens.token_oak_sapling.grows.into = 'token_oak_sapling'; },
            { id: 'token_oak_sapling', field: 'grows.into', includes: 'loops' });
    });

    it.each([
        ['spawner weight', (w) => { w.tokens.token_oak_forest.spawner.spawns[0].weight = 0; }, 'token_oak_forest', 'spawner.spawns[0].weight'],
        ['upkeep quantity', (w) => { w.tokens.token_oak_forest.spawner.upkeep[0].quantity = -1; }, 'token_oak_forest', 'spawner.upkeep[0].quantity'],
        ['shop quantity', (w) => { w.tokens.token_oak_tree.shop.price[0].quantity = '3'; }, 'token_oak_tree', 'shop.price[0].quantity'],
        ['trickle quantity', (w) => { w.tokens.token_guild_hall.trickle[0].quantity = 0; }, 'token_guild_hall', 'trickle[0].quantity'],
        ['allowance', (w) => { w.tokens.token_oak_forest.spawner.allowance = 0; }, 'token_oak_forest', 'spawner.allowance'],
    ])('%s must be a positive integer', (_, mutate, id, field) => {
        expectOne(mutate, { id, field, includes: 'whole number of 1 or more' });
    });

    it.each([
        ['spawner interval', (w) => { w.tokens.token_oak_forest.spawner.intervalMs = 999; }, 'token_oak_forest', 'spawner.intervalMs'],
        ['grow time', (w) => { w.tokens.token_oak_sapling.grows.afterMs = 0; }, 'token_oak_sapling', 'grows.afterMs'],
    ])('%s must be at least 1000 ms', (_, mutate, id, field) => {
        expectOne(mutate, { id, field, includes: 'at least 1000 ms' });
    });

    it('an empty spawn list', () => {
        expectOne((w) => { w.tokens.token_oak_forest.spawner.spawns = []; },
            { id: 'token_oak_forest', field: 'spawner.spawns', includes: 'is empty' });
    });

    it('an empty shop price', () => {
        expectOne((w) => { w.tokens.token_oak_tree.shop.price = []; },
            { id: 'token_oak_tree', field: 'shop.price', includes: 'is empty' });
    });

    it('a foundation kind that is not one of FOUNDATION_KINDS', () => {
        expectOne((w) => { w.tokens.token_stone_foundation.foundation.kind = 'marble'; },
            { id: 'token_stone_foundation', field: 'foundation.kind', includes: ['marble', 'wood, stone, farmland, excavation, dock, battlefield'] });
    });

    it('a Dock is a Foundation kind, on a Token and on a building recipe; a Nursery is not (Farmland plants Forests)', () => {
        const world = clean();
        world.tokens.token_stone_foundation.foundation.kind = 'dock';
        world.recipes.recipe_build_furnace.foundationKinds = ['dock'];
        expect(auditLifecycleBlocks(world)).toEqual([]);
        expectOne((w) => { w.tokens.token_stone_foundation.foundation.kind = 'nursery'; },
            { id: 'token_stone_foundation', field: 'foundation.kind', includes: 'nursery' });
    });

    it('a shop skill icon that is not a real skill', () => {
        expectOne((w) => { w.tokens.token_stone_foundation.shop.skills = ['construction', 'masonry']; },
            { id: 'token_stone_foundation', field: 'shop.skills[1]', includes: ['masonry', 'not a real skill'] });
    });

    it('shop skill icons that are not a list', () => {
        expectOne((w) => { w.tokens.token_stone_foundation.shop.skills = 'construction'; },
            { id: 'token_stone_foundation', field: 'shop.skills', includes: ['must be a list'] });
    });

    it('a shop place in the list that is not a whole number of 1 or more', () => {
        expectOne((w) => { w.tokens.token_stone_foundation.shop.order = 0; },
            { id: 'token_stone_foundation', field: 'shop.order', includes: ['place in the list is 0'] });
    });

    it('a shop block without icons or a place is fine', () => {
        const world = clean();
        delete world.tokens.token_stone_foundation.shop.skills;
        delete world.tokens.token_stone_foundation.shop.order;
        expect(auditLifecycleBlocks(world)).toEqual([]);
    });

    it('a foundation skill that is not a real skill', () => {
        expectOne((w) => { w.tokens.token_stone_foundation.foundation.skill = 'masonry'; },
            { id: 'token_stone_foundation', field: 'foundation.skill', includes: ['masonry', 'not a real skill'] });
    });

    it('a sold Foundation kind with no recipe', () => {
        expectOne((w) => { delete w.recipes.recipe_build_furnace; },
            { id: 'token_stone_foundation', field: 'foundation.kind', includes: ['stone Foundation sold at the Shop', 'nothing is built or planted', 'no construction recipe', 'no planting recipe'] });
    });

    describe('a sold Foundation that only grows things', () => {
        /** The stone Foundation with its build taken out and a Farming planting in its place. */
        const plantedOnly = (w, planting = {}) => {
            delete w.recipes.recipe_build_furnace;
            w.tokens.token_herb_patch = { id: 'token_herb_patch', name: 'Herb Patch' };
            w.recipes.recipe_plant_herbs = {
                id: 'recipe_plant_herbs', name: 'Herb Patch', skill: 'farming', foundationKinds: ['stone'],
                plant: { growMs: 60000 }, inputs: [{ itemId: 'item_oak_seed', quantity: 1 }],
                outputs: [{ tokenId: 'token_herb_patch', chance: 100 }], ...planting
            };
            return w;
        };

        it('counts a planting of any skill as something to do there', () => {
            expect(auditLifecycleBlocks(plantedOnly(clean()))).toEqual([]);
        });

        it('does not count a recipe of another skill that is not a planting', () => {
            const w = plantedOnly(clean());
            delete w.recipes.recipe_plant_herbs.plant;
            const found = auditLifecycleBlocks(w).filter(f => f.entityId === 'token_stone_foundation');
            expect(found).toEqual([expect.objectContaining({
                severity: 'error', field: 'foundation.kind', message: expect.stringContaining('nothing is built or planted on stone Foundations')
            })]);
        });

        it('still asks a planting to name the Foundation kind', () => {
            expectOne((w) => { plantedOnly(w, { foundationKinds: ['wood'] }); },
                { id: 'token_stone_foundation', field: 'foundation.kind', includes: 'nothing is built or planted' });
        });

        it('holds a planting to the Foundation tier, as a build is held', () => {
            const found = auditLifecycleBlocks(plantedOnly(clean(), { foundationMinTier: 2 }));
            expect(found).toEqual(expect.arrayContaining([
                expect.objectContaining({
                    severity: 'error', entityId: 'token_stone_foundation', field: 'foundation.tier',
                    message: expect.stringContaining('every recipe that builds or plants on stone Foundations needs a higher tier')
                })
            ]));
        });

        it('a planting within its tier covers a build above it', () => {
            const w = plantedOnly(clean());
            w.recipes.recipe_build_furnace = { ...clean().recipes.recipe_build_furnace, foundationMinTier: 2 };
            expect(auditLifecycleBlocks(w).filter(f => f.entityId === 'token_stone_foundation')).toEqual([]);
        });
    });

    it('an unsold Foundation kind needs no recipe', () => {
        const w = clean();
        delete w.recipes.recipe_build_furnace;
        delete w.tokens.token_stone_foundation.shop;
        expect(auditLifecycleBlocks(w)).toEqual([]);
    });

    it('a building recipe with more than one output', () => {
        expectOne((w) => { w.recipes.recipe_build_furnace.outputs.push({ itemId: 'item_oak_wood' }); },
            { id: 'recipe_build_furnace', field: 'outputs', includes: 'exactly one Token' });
    });

    it('a building recipe that outputs an item, not a Token', () => {
        expectOne((w) => { w.recipes.recipe_build_furnace.outputs = [{ itemId: 'item_oak_wood' }]; },
            { id: 'recipe_build_furnace', field: 'outputs', includes: 'exactly one Token' });
    });

    it('a building recipe whose skill does not match its Foundations', () => {
        expectOne((w) => {
            // A second, unsold stone Foundation built with farming.
            w.tokens.token_odd_stone = { id: 'token_odd_stone', name: 'Odd Stone', foundation: { kind: 'stone', skill: 'farming' } };
        }, { id: 'recipe_build_furnace', field: 'skill', includes: ['construction recipe', 'stone Foundations are built with farming'] });
    });

    it('a building recipe naming an unknown Foundation kind', () => {
        expectOne((w) => { w.recipes.recipe_build_furnace.foundationKinds.push('marble'); },
            { id: 'recipe_build_furnace', field: 'foundationKinds', includes: 'marble' });
    });

    it.each([0, -1, 1.5, '2'])('a foundation tier of %s is not a whole number of 1 or more', (tier) => {
        expectOne((w) => { w.tokens.token_stone_foundation.foundation.tier = tier; },
            { id: 'token_stone_foundation', field: 'foundation.tier', includes: 'whole number of 1 or more' });
    });

    it.each([0, 2.5, '2'])('a recipe minimum Foundation tier of %s is not a whole number of 1 or more', (tier) => {
        expectOne((w) => { w.recipes.recipe_build_furnace.foundationMinTier = tier; },
            { id: 'recipe_build_furnace', field: 'foundationMinTier', includes: 'whole number of 1 or more' });
    });

    it('a tier that reaches every recipe is fine, and no tier at all is tier 1', () => {
        const w = clean();
        w.tokens.token_stone_foundation.foundation.tier = 3;
        w.recipes.recipe_build_furnace.foundationMinTier = 2;
        expect(auditLifecycleBlocks(w)).toEqual([]);
        w.tokens.token_stone_foundation.foundation.tier = 1;
        w.recipes.recipe_build_furnace.foundationMinTier = 1;
        expect(auditLifecycleBlocks(w)).toEqual([]);
    });

    it('a sold Foundation whose tier is below every recipe of its kind', () => {
        const found = auditLifecycleBlocks((() => {
            const w = clean();
            w.recipes.recipe_build_furnace.foundationMinTier = 2;
            return w;
        })());
        expect(found).toEqual(expect.arrayContaining([
            expect.objectContaining({
                severity: 'error', entityId: 'token_stone_foundation', field: 'foundation.tier',
                message: expect.stringContaining('tier 1 stone Foundation sold at the Shop'),
            }),
            expect.objectContaining({
                severity: 'warning', entityId: 'recipe_build_furnace', field: 'foundationMinTier',
                message: expect.stringContaining('no stone Foundation is tier 2 or higher yet'),
            }),
        ]));
        expect(found).toHaveLength(2);
    });

    it('a Token with more than one of spawner and foundation', () => {
        expectOne((w) => {
            w.tokens.token_shrimp_coast.foundation = { kind: 'wood', skill: 'construction' };
            w.tokens.token_shrimp_coast.spawner = {
                spawns: [{ typeId: 'token_oak_tree', weight: 1 }], allowance: 1, intervalMs: 5000,
                upkeep: [{ itemId: 'item_oak_seed', quantity: 1 }],
            };
        }, { id: 'token_shrimp_coast', field: 'spawner, foundation', includes: 'at most one of spawner and foundation' });
    });
});

describe('Lifecycle audit — a Foundation keeps its own ground while it builds (brief 860 R3)', () => {
    const grounds = (w, foundation, built) => {
        if (foundation) w.tokens.token_stone_foundation.standsOn = foundation;
        if (built) w.tokens.token_furnace.standsOn = built;
    };

    it('a build that may stand on none of its Foundation’s ground can never be built there', () => {
        expectOne((w) => grounds(w, ['stone'], ['grass']), {
            id: 'recipe_build_furnace', field: 'foundationKinds',
            includes: ['Furnace', 'Stone Foundation', 'stands on stone', 'grass', 'can never be built']
        });
    });

    it('the shore is dry land, so a Dock never builds a Token that stands on water', () => {
        expectOne((w) => grounds(w, ['shore'], ['water']), {
            id: 'recipe_build_furnace', field: 'foundationKinds', includes: ['the shore', 'water']
        });
    });

    it('ground the two share is fine: the shore can be grass; a build that names none stands where its Foundation does', () => {
        for (const [foundation, built] of [[['shore'], ['grass']], [['stone'], null], [['grass', 'sand'], ['sand']], [['stone'], ['stone']]]) {
            const world = clean();
            grounds(world, foundation, built);
            expect(auditLifecycleBlocks(world), `${foundation} / ${built}`).toEqual([]);
        }
    });

    it('a Foundation with no ground of its own stands under its build’s, as before, even water', () => {
        const world = clean();
        grounds(world, null, ['water']);
        expect(auditLifecycleBlocks(world)).toEqual([]);
    });
});

describe('Lifecycle audit — respawn', () => {
    it('the clean world carries both kinds and says nothing about them', () => {
        const w = clean();
        expect(w.tokens.token_birch_tree.respawn.mode).toBe('regrow');
        expect(w.tokens.token_copper_vein.respawn.mode).toBe('refill');
        expect(auditLifecycleBlocks(w)).toEqual([]);
    });

    it('a mode the game does not know', () => {
        expectOne((w) => { w.tokens.token_copper_vein.respawn.mode = 'trickle'; },
            { id: 'token_copper_vein', field: 'respawn.mode', includes: ['Copper Ore Vein (token_copper_vein)', 'trickle', 'refill, regrow'] });
    });

    it('a refill shorter than a second, or with no time at all', () => {
        expectOne((w) => { w.tokens.token_copper_vein.respawn.afterMs = 500; },
            { id: 'token_copper_vein', field: 'respawn.afterMs', includes: 'at least 1000 ms' });
        expectOne((w) => { delete w.tokens.token_copper_vein.respawn.afterMs; },
            { id: 'token_copper_vein', field: 'respawn.afterMs', includes: 'at least 1000 ms' });
    });

    it('a regrow from a Token that does not exist, or from nothing', () => {
        expectOne((w) => { w.tokens.token_birch_tree.respawn.into = 'token_ghost'; },
            { id: 'token_birch_tree', field: 'respawn.into', includes: ['token_ghost', 'does not exist'] });
        expectOne((w) => { w.tokens.token_birch_tree.respawn.into = ''; },
            { id: 'token_birch_tree', field: 'respawn.into', includes: 'names no Token' });
    });

    it('a regrow from itself', () => {
        expectOne((w) => { w.tokens.token_birch_tree.respawn.into = 'token_birch_tree'; },
            { id: 'token_birch_tree', field: 'respawn.into', includes: 'regrows from itself' });
    });

    it('a regrow from a Token that never grows back into it', () => {
        expectOne((w) => { w.tokens.token_birch_tree.respawn.into = 'token_furnace'; },
            { id: 'token_birch_tree', field: 'respawn.into', includes: ['Furnace (token_furnace)', 'never grows back'] });
    });

    it('a regrow through a longer chain that does come back is fine', () => {
        const w = clean();
        w.tokens.token_birch_stump = { id: 'token_birch_stump', name: 'Birch Stump', grows: { into: 'token_birch_sapling', afterMs: 10000 } };
        w.tokens.token_birch_tree.respawn.into = 'token_birch_stump';
        expect(auditLifecycleBlocks(w)).toEqual([]);
    });

    it('never on an enemy, a spawner or a Foundation', () => {
        const block = { mode: 'refill', afterMs: 12000 };
        expectOne((w) => { Object.assign(w.tokens.token_shrimp_coast, { uses: 5, enemy: { level: 2 }, respawn: block }); },
            { id: 'token_shrimp_coast', field: 'respawn', includes: 'an enemy never respawns' });
        expectOne((w) => { w.tokens.token_oak_forest.uses = 5; w.tokens.token_oak_forest.respawn = block; },
            { id: 'token_oak_forest', field: 'respawn', includes: 'a spawner never respawns' });
        expectOne((w) => { w.tokens.token_stone_foundation.uses = 5; w.tokens.token_stone_foundation.respawn = block; },
            { id: 'token_stone_foundation', field: 'respawn', includes: 'a Foundation never respawns' });
    });

    it('a node that comes back and is still sold at the Shop is warned, refill or regrow', () => {
        const work = { skill: 'forestry', cycleTimeMs: 12000, inputs: [], outputs: [] };
        const sold = { price: [{ itemId: 'item_oak_wood', quantity: 2 }], section: 'forestry' };
        expectOne((w) => { Object.assign(w.tokens.token_copper_vein, { config: work, shop: sold }); },
            { severity: 'warning', id: 'token_copper_vein', field: 'shop', includes: ['Copper Ore Vein (token_copper_vein)', 'respawns', 'Shop'] });
        expectOne((w) => { Object.assign(w.tokens.token_birch_tree, { config: work, shop: sold }); },
            { severity: 'warning', id: 'token_birch_tree', field: 'shop', includes: ['respawns', 'Shop'] });
    });

    it('a refill with a resting sprite is fine; a resting sprite on a regrow is warned (it does nothing)', () => {
        const w = clean();
        w.tokens.token_copper_vein.respawn.restingSprite = 't_vein_stone';
        expect(auditLifecycleBlocks(w)).toEqual([]);
        expectOne((w2) => { w2.tokens.token_birch_tree.respawn.restingSprite = 't_vein_stone'; },
            { severity: 'warning', id: 'token_birch_tree', field: 'respawn.restingSprite', includes: 'regrows' });
    });

    it('a refill that needs a Token in reach (an apple tree, its Orchard): fine when it exists; a ghost, itself, a non-list, or on a regrow, flagged', () => {
        const w = clean();
        w.tokens.token_copper_vein.respawn.needsNearby = ['token_oak_forest'];
        expect(auditLifecycleBlocks(w)).toEqual([]);
        expectOne((w2) => { w2.tokens.token_copper_vein.respawn.needsNearby = ['token_ghost_orchard']; },
            { id: 'token_copper_vein', field: 'respawn.needsNearby[0]', includes: ['needs nearby', 'token_ghost_orchard', 'does not exist'] });
        expectOne((w2) => { w2.tokens.token_copper_vein.respawn.needsNearby = ['token_copper_vein']; },
            { id: 'token_copper_vein', field: 'respawn.needsNearby[0]', includes: 'needs itself nearby to refill' });
        expectOne((w2) => { w2.tokens.token_copper_vein.respawn.needsNearby = 'token_oak_forest'; },
            { id: 'token_copper_vein', field: 'respawn.needsNearby', includes: 'must be a list' });
        expectOne((w2) => { w2.tokens.token_birch_tree.respawn.needsNearby = ['token_oak_forest']; },
            { severity: 'warning', id: 'token_birch_tree', field: 'respawn.needsNearby', includes: 'only a refill' });
    });

    it('a node that comes back with no Charges is an error: it would never run out', () => {
        expectOne((w) => { delete w.tokens.token_copper_vein.uses; },
            { id: 'token_copper_vein', field: 'uses', includes: ['holds no Charges', 'remove its Respawns block'] });
    });

    it('Charges on a node that comes back are a whole number of 1 or more', () => {
        expectOne((w) => { w.tokens.token_copper_vein.uses = 2.5; },
            { id: 'token_copper_vein', field: 'uses', includes: ['2.5', 'whole number of 1 or more'] });
        expectOne((w) => { w.tokens.token_copper_vein.uses = 0; },
            { id: 'token_copper_vein', field: 'uses', includes: 'whole number of 1 or more' });
    });

    it('a Token that never wears out, with a Respawns block, is warned that the block does nothing (allowed)', () => {
        const w = clean();
        w.tokens.token_copper_vein.uses = null;
        w.tokens.token_copper_vein.statements = [{ id: 'stm_cv_acts', keyword: 'acts_as', payload: { tag: 'Anvil', tier: 1 } }];
        const found = auditLifecycleBlocks(w).filter((f) => f.entityId === 'token_copper_vein');
        expect(found.map((f) => [f.severity, f.field])).toEqual([['warning', 'respawn']]);
        expect(found[0].message).toContain('never wears out');
    });

    it('the bridge: a retired chance in place of Charges is warned with the count it gives; one outside 0 to 100 % is an error', () => {
        const w = clean();
        delete w.tokens.token_copper_vein.uses;
        w.tokens.token_copper_vein.endChance = 20;
        const found = auditLifecycleBlocks(w);
        expect(found).toHaveLength(1);
        expect(found[0]).toMatchObject({ severity: 'warning', entityId: 'token_copper_vein', field: 'endChance' });
        expect(found[0].message).toContain('retired');
        expect(found[0].message).toContain('holds 5, its old average');

        const zero = clean();
        delete zero.tokens.token_copper_vein.uses;
        zero.tokens.token_copper_vein.endChance = 0;
        // A chance of nothing gives no count, so the node has no Charges either.
        expect(errors(zero).map((f) => [f.field, f.message.includes('above 0 %') || f.message.includes('holds no Charges')]))
            .toEqual([['endChance', true], ['uses', true]]);

        const over = clean();
        delete over.tokens.token_copper_vein.uses;
        over.tokens.token_copper_vein.endChance = 150;
        expect(errors(over)).toHaveLength(1);
        expect(errors(over)[0]).toMatchObject({ field: 'endChance' });
        expect(errors(over)[0].message).toContain('at most 100 %');
    });

    it('a retired chance beside Charges is warned: the Charges stand and the chance is ignored', () => {
        expectOne((w) => { w.tokens.token_copper_vein.endChance = 20; },
            { severity: 'warning', id: 'token_copper_vein', field: 'endChance', includes: ['retired', 'holds its 5 Charges'] });
    });

    it('a chance to run out on a Token that does not come back does nothing, and says so', () => {
        expectOne((w) => { w.tokens.token_oak_tree.endChance = 20; },
            { severity: 'warning', id: 'token_oak_tree', field: 'endChance', includes: 'does not come back' });
    });

    it('a family counts the Token a spawned tree regrows from', () => {
        const w = clean();
        w.tokens.token_oak_forest.spawner.spawns = [{ typeId: 'token_birch_tree', weight: 1 }];
        w.tokens.token_birch_stump = { id: 'token_birch_stump', name: 'Birch Stump', grows: { into: 'token_birch_tree', afterMs: 10000 } };
        w.tokens.token_birch_tree.respawn.into = 'token_birch_stump';
        expect([...spawnerFamily(w.tokens.token_oak_forest.spawner, w.tokens)]).toEqual(['token_birch_tree', 'token_birch_stump']);
        expect(auditLifecycleBlocks(w)).toEqual([]);
    });
});

describe('Lifecycle audit — warnings (allowed)', () => {
    it('a spawner with empty upkeep', () => {
        expectOne((w) => { w.tokens.token_oak_forest.spawner.upkeep = []; },
            { severity: 'warning', id: 'token_oak_forest', field: 'spawner.upkeep', includes: 'no upkeep' });
    });

    it('Passive Production lines need no interval: one shared timer pays them', () => {
        const w = clean();
        w.tokens.token_guild_hall.trickle = [{ itemId: 'item_oak_seed', quantity: 1 }, { itemId: 'item_oak_wood', quantity: 2 }];
        expect(auditLifecycleBlocks(w)).toEqual([]);
    });

    it('a Passive Production line that carries a time of its own', () => {
        expectOne((w) => { w.tokens.token_guild_hall.trickle[0].everyMs = 300000; },
            { severity: 'warning', id: 'token_guild_hall', field: 'trickle[0].everyMs', includes: 'once a lap' });
    });

    it('a trickle on a Token other than the Guild Hall', () => {
        expectOne((w) => { w.tokens.token_oak_tree.trickle = [{ itemId: 'item_oak_seed', quantity: 1 }]; },
            { severity: 'warning', id: 'token_oak_tree', field: 'trickle', includes: 'only the Guild Hall' });
    });

    it('a sold Token that can neither be worked nor spawn anything', () => {
        expectOne((w) => { w.tokens.token_furnace.shop = { price: [{ itemId: 'item_oak_wood', quantity: 1 }], section: 'general' }; },
            { severity: 'warning', id: 'token_furnace', field: 'shop', includes: 'no way to be worked or to spawn anything' });
    });

    it('a sold station, recognised by its Station rule, is workable', () => {
        const w = clean();
        w.tokens.token_furnace.shop = { price: [{ itemId: 'item_oak_wood', quantity: 1 }], section: 'general' };
        w.tokens.token_furnace.statements = [{ id: 's', keyword: 'station', payload: { skill: 'smithing' } }];
        expect(warnings(w)).toEqual([]);
        expect(errors(w)).toEqual([]);
    });

    it('a sold context provider (an Acts as rule) is useful (slice 7.5a, the Anvil)', () => {
        const w = clean();
        w.tokens.token_furnace.shop = { price: [{ itemId: 'item_oak_wood', quantity: 1 }], section: 'general' };
        w.tokens.token_furnace.statements = [{ id: 's', keyword: 'acts_as', payload: { tag: 'anvil', tier: 1 } }];
        expect(warnings(w)).toEqual([]);
        expect(errors(w)).toEqual([]);
    });

    it('a sold Token with a legacy provides list is useful too', () => {
        const w = clean();
        w.tokens.token_furnace.shop = { price: [{ itemId: 'item_oak_wood', quantity: 1 }], section: 'general' };
        w.tokens.token_furnace.provides = ['anvil'];
        expect(warnings(w)).toEqual([]);
    });

    it('a sold Token with nothing to work or spawn still warns', () => {
        expectOne((w) => { w.tokens.token_coast.shop = { price: [{ itemId: 'item_oak_wood', quantity: 10 }], section: 'fishing' }; },
            { severity: 'warning', id: 'token_coast', field: 'shop', includes: 'no way to be worked or to spawn anything' });
    });
});

// Shipped data may carry only ALLOWED findings: slice 7.2's three mines spawn
// for free (director's call for the first build is decided per Token). Slice
// The Copper Anvil is a context provider; since slice 7.5a the audit counts that
// as useful, so it is not on this list. Slice 7.7's
// Goblin Camp also spawns for free (director's call: no upkeep for camps in
// this build). Any error, or any other warning, still fails.
const summarise = (findings) => findings.map((f) => [f.severity, f.entityId, f.field]).sort();
// Stations and supports never wear out; the owner has cleared the Charges they once authored, so
// none is flagged any more.
// The free spawners: the Quarry, each map's creature camp and each boss's camp
// of one, and the later planes' lairs. The Copper and Coal Mines no longer spawn.
const SHIPPED_ALLOWED = [
    ...['token_quarry', 'token_goblin_camp', 'token_wolf_den', 'token_wild_hive',
        'token_cow_pasture', 'token_sheep_pasture', 'token_thorn_thicket', 'token_alpha_den', 'token_chief_tent', 'token_tide_pool',
        'token_slime_pit', 'token_slime_puddle', 'token_wind_stones', 'token_queens_hive',
        'token_ember_vents', 'token_sulphur_rocks', 'token_frog_pond', 'token_smoking_crater',
        'token_basking_stone', 'token_toxic_pool',
        'token_drake_roost', 'token_treant_grove', 'token_troll_bridge', 'token_phoenix_nest', 'token_void_rift']
        .map((id) => ['warning', id, 'spawner.upkeep']),
].sort();

/**
 * The Iron Ore Vein's Fire Elemental Ambush: a rule that spawns an enemy, which the game refuses and
 * the audit names until the owner deletes it in the CMS. Allowed only while that one rule is still
 * in the content, so the line goes by itself once the owner's Sync removes it.
 */
const withAmbushLeft = (tokens) => {
    const left = (tokens.token_iron_ore_vein?.statements || [])
        .some((st) => st?.keyword === 'spawns' && st.sourceEffectId === 'effect_fire_elemental_ambush');
    return left ? [...SHIPPED_ALLOWED, ['warning', 'token_iron_ore_vein', 'statements']].sort() : SHIPPED_ALLOWED;
};

/**
 * The craft skills' old station kinds (a Furnace, a Smithy): a station or a recipe still naming one
 * narrows nothing and is a warning until the content pack clears it. Allowed only while the content
 * still carries one.
 */
const retiredKindsLeft = (tokens, recipes) => [
    ...Object.entries(tokens).filter(([, def]) => isRetiredStationKind(stationKindOf(def))).map(([id]) => ['warning', id, 'stationKind']),
    ...recipes.filter((r) => retiredStationKindsOf(r).length).map((r) => ['warning', r.id, 'stationKinds'])
];
// A Passive Production line still carrying a time warns until the change pack strips it.
const lineTimesLeft = (tokens) => Object.values(tokens).flatMap((t) => (Array.isArray(t.trickle) ? t.trickle : [])
    .flatMap((l, i) => (l?.everyMs !== undefined ? [['warning', t.id, `trickle[${i}].everyMs`]] : [])));
/** A camp still carrying the never-read `reach`: a warning until the owner's Sync clears it. */
const campReachLeft = (tokens) => Object.entries(tokens)
    .filter(([, def]) => def?.camp && typeof def.camp === 'object' && 'reach' in def.camp)
    .map(([id]) => ['warning', id, 'camp.reach']);
/** A node still carrying the retired chance to run out: the bridge's warning until the numbers pack writes its Charges. */
const bridgedChancesLeft = (tokens) => Object.entries(tokens)
    .filter(([, def]) => def?.endChance !== undefined && def?.endChance !== null)
    .map(([id]) => ['warning', id, 'endChance']);
/** A crop still carrying the retired load or chance to finish: the bridge's warning until the numbers pack writes its harvests. */
const bridgedCropsLeft = (recipes) => recipes.flatMap((r) => (r?.crop && typeof r.crop === 'object'
    ? ['load', 'endChance'].filter((f) => r.crop[f] !== undefined).map((f) => ['warning', r.id, `crop.${f}`])
    : []));
/** A Stump still naming its Forest by hand: retired (the tie is worked out), a warning until the content pack deletes the list. */
const retiredNeedsLeft = (tokens) => Object.entries(tokens)
    .filter(([, def]) => def?.grows && typeof def.grows === 'object' && def.grows.needsNearby !== undefined)
    .map(([id]) => ['warning', id, 'grows.needsNearby']);
const shippedAllowed = (tokens, recipes) => [
    ...withAmbushLeft(tokens), ...retiredKindsLeft(tokens, recipes), ...lineTimesLeft(tokens), ...campReachLeft(tokens),
    ...bridgedChancesLeft(tokens), ...bridgedCropsLeft(recipes), ...retiredNeedsLeft(tokens)
].sort();

describe('Lifecycle audit — reaches both audits', () => {
    it('the CMS Economy Audit shows each finding as a row, errors Critical and warnings Warning', () => {
        const w = clean();
        w.tokens.token_oak_forest.spawner.spawns[0].typeId = 'token_ghost';
        w.tokens.token_oak_forest.spawner.upkeep = [];
        const rows = auditConnectivity({ items: w.items, tokens: w.tokens, recipes: w.recipes, effects: {} })
            .filter((r) => r.entityId === 'token_oak_forest');
        const crit = rows.find((r) => r.details.includes('spawner lists token_ghost'));
        const warn = rows.find((r) => r.details.includes('no upkeep'));
        expect(crit).toMatchObject({ entityType: 'Token', severity: 'Critical', issueType: 'Data Integrity', entityName: 'Oak Forest' });
        expect(warn).toMatchObject({ severity: 'Warning' });
    });

    it('the game registries (what the boot audit reads) give the checker nothing to report but the free spawners (the Quarry and the camps)', () => {
        expect(summarise(auditLifecycleBlocks({ tokens: TOKENS, items: ITEMS_LIVE, recipes: listRecipes(), skills: GAME_SKILLS })))
            .toEqual(shippedAllowed(TOKENS, listRecipes()));
    });

    it('the game boot audit reports a broken fixture Token, by Token', () => {
        registerTokenTypes({
            fx_la_forest: {
                id: 'fx_la_forest', name: 'Broken Forest',
                spawner: { spawns: [{ typeId: 'token_ghost', weight: 1 }], allowance: 1, intervalMs: 5000, upkeep: [] },
            },
        });
        // Every line about this Token: since slice 4.4 the derived-type check
        // no longer calls a spawner-only Token a buff that does nothing.
        const mine = auditContent().filter((f) => f.where === 'Token "fx_la_forest"');
        expect(mine.map((f) => f.what)).toEqual([
            'Broken Forest (fx_la_forest): spawner lists token_ghost, which does not exist.',
            '(allowed) Broken Forest (fx_la_forest): spawner has no upkeep, so it spawns for free (allowed; SP-70 is decided per Token).',
        ]);
    });

    it('the shared checker finds nothing in the shipped data files', () => {
        const DATA = path.resolve(__dirname, '../../data');
        const read = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
        // Expanded first, exactly as the CMS Economy Audit does: the audit's
        // contract is expanded Tokens (a station's Station rule and a context
        // provider's Acts as rule live in the effect library).
        const effects = read('effects.json');
        const tokens = Object.fromEntries(Object.entries(read('tokens.json')).map(([id, t]) => [id, expandBearer(t, effects)]));
        const items = read('items.json');
        const recipes = read('tokenRecipes.json');
        expect(summarise(auditLifecycleBlocks({ tokens, items, recipes, skills: GAME_SKILLS }))).toEqual(shippedAllowed(tokens, recipes));
    });
});

describe('The derived type knows the lifecycle blocks (slice 4.4)', () => {
    const fixtures = {
        fx_la_only_spawner: {
            id: 'fx_la_only_spawner', name: 'Only Spawner',
            spawner: { spawns: [{ typeId: 'token_guild_hall', weight: 1 }], allowance: 1, intervalMs: 5000, upkeep: [{ itemId: 'item_oak_wood', quantity: 1 }] },
        },
        fx_la_only_foundation: {
            id: 'fx_la_only_foundation', name: 'Only Foundation',
            foundation: { kind: 'stone', skill: 'construction' },
        },
    };

    it('derives spawner and station', () => {
        expect(deriveTokenType(fixtures.fx_la_only_spawner)).toMatchObject({ type: 'spawner' });
        expect(deriveTokenType(fixtures.fx_la_only_foundation)).toMatchObject({ type: 'station' });
        for (const def of Object.values(fixtures)) expect(deriveTokenType(def).warn).toBeFalsy();
        // A sapling: only a grows block, no work cycle of its own.
        const sapling = { id: 'fx_la_only_grows', name: 'Only Grows', grows: { into: 'fx_la_only_foundation', afterMs: 30000 } };
        expect(deriveTokenType(sapling)).toMatchObject({ type: 'resource' });
        expect(deriveTokenType(sapling).warn).toBeFalsy();
    });

    it('a Token that also has a work cycle keeps the spawner type', () => {
        const cycle = { outputs: [{ itemId: 'item_oak_wood', quantity: 1 }] };
        expect(deriveTokenType({ ...fixtures.fx_la_only_spawner, config: cycle }).type).toBe('spawner');
    });

    it('the boot audit has no does nothing finding for any of them', () => {
        registerTokenTypes(fixtures);
        const lines = auditContent().filter((f) => Object.keys(fixtures).some((id) => f.where === `Token "${id}"`));
        expect(lines.filter((f) => f.what.includes('does nothing'))).toEqual([]);
        expect(lines.filter((f) => f.what.includes('reads as'))).toEqual([]);
    });
});

describe('Lifecycle audit — Fields and crops (brief 230 S4)', () => {
    const works = (kind) => [{ id: 'stm_af_works', keyword: 'station', payload: { skill: 'farming', stationKind: kind } }];
    /** The clean world plus a Field, its wheat crop and a seed. */
    function withField(mutate) {
        return (w) => {
            w.items.item_wheat_seed = { id: 'item_wheat_seed', name: 'Wheat Seed' };
            w.tokens.token_field = { id: 'token_field', name: 'Field', statements: works('field'), field: { emptySprite: 't_farmland' } };
            w.recipes.recipe_wheat = {
                id: 'recipe_wheat', name: 'Wheat', skill: 'farming', stationKinds: ['field'],
                inputs: [{ itemId: 'item_wheat_seed', quantity: 1 }], outputs: [{ itemId: 'item_oak_wood' }],
                crop: { growMs: 3600000, harvests: 10 }
            };
            mutate?.(w);
        };
    }
    const audit = (mutate) => { const w = clean(); withField(mutate)(w); return auditLifecycleBlocks(w); };

    it('a Field with its crop is clean, a wild one starting with that crop too', () => {
        expect(audit()).toEqual([]);
        expect(audit((w) => { w.tokens.token_field.field.startsWith = 'recipe_wheat'; })).toEqual([]);
    });

    it('a Field that works as no station', () => {
        expectOne(withField((w) => { delete w.tokens.token_field.statements; }),
            { id: 'token_field', field: 'field', includes: 'works as no station' });
    });

    it('a Field with no crop yet (allowed)', () => {
        expectOne(withField((w) => { w.tokens.token_field.statements = works('herb_garden'); }),
            { severity: 'warning', id: 'token_field', field: 'field', includes: 'no farming recipe made at a herb_garden' });
    });

    it('a wild Field starting with something not among its crops', () => {
        expectOne(withField((w) => { w.tokens.token_field.field.startsWith = 'recipe_plain'; }),
            { id: 'token_field', field: 'field.startsWith', includes: 'not one of its crops' });
    });

    it('a Field still carrying a spawner (allowed)', () => {
        expectOne(withField((w) => {
            w.tokens.token_field.spawner = { spawns: [{ typeId: 'token_shrimp_coast', weight: 1 }], allowance: 1, intervalMs: 20000, upkeep: [{ itemId: 'item_oak_seed', quantity: 1 }] };
        }), { severity: 'warning', id: 'token_field', field: 'field', includes: 'spawner' });
    });

    it('a crop with a nonsense grow time or harvests; one with no seed (allowed)', () => {
        expectOne(withField((w) => { w.recipes.recipe_wheat.crop.growMs = 10; }),
            { id: 'recipe_wheat', field: 'crop.growMs', includes: 'crop grow time' });
        expectOne(withField((w) => { w.recipes.recipe_wheat.crop.harvests = 0; }),
            { id: 'recipe_wheat', field: 'crop.harvests', includes: ['crop harvests', 'whole number of 1 or more'] });
        expectOne(withField((w) => { w.recipes.recipe_wheat.crop.harvests = 2.5; }),
            { id: 'recipe_wheat', field: 'crop.harvests', includes: 'crop harvests' });
        expectOne(withField((w) => { w.recipes.recipe_wheat.inputs = []; }),
            { severity: 'warning', id: 'recipe_wheat', field: 'inputs', includes: 'costs no seed' });
    });

    it('the bridge: a retired load or chance in place of harvests is warned with the count it gives; a nonsense one is an error', () => {
        const only = (mutate) => audit((w) => { delete w.recipes.recipe_wheat.crop.harvests; mutate(w); });
        const load = only((w) => { w.recipes.recipe_wheat.crop.load = 8; });
        expect(load).toEqual([expect.objectContaining({ severity: 'warning', entityId: 'recipe_wheat', field: 'crop.load' })]);
        expect(load[0].message).toContain('retired');
        expect(load[0].message).toContain('it gives 8');
        const chance = only((w) => { w.recipes.recipe_wheat.crop.endChance = 40; });
        expect(chance).toEqual([expect.objectContaining({ severity: 'warning', field: 'crop.endChance' })]);
        expect(chance[0].message).toContain('it gives 3');
        // Bad bridged values stay errors while the bridge stands.
        expect(only((w) => { w.recipes.recipe_wheat.crop.load = 0; }).filter((f) => f.severity === 'error').map((f) => f.field)).toEqual(['crop.load']);
        expect(only((w) => { w.recipes.recipe_wheat.crop.endChance = -5; }).filter((f) => f.severity === 'error').map((f) => f.field)).toEqual(['crop.endChance']);
        // Beside harvests they are ignored, and said so.
        expectOne(withField((w) => { w.recipes.recipe_wheat.crop.load = 8; }),
            { severity: 'warning', id: 'recipe_wheat', field: 'crop.load', includes: ['retired', 'harvests stand'] });
    });
});
