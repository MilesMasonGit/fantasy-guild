import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { familyOf } from '../systems/board/SpawnerSystem.js';
import { auditLifecycleBlocks } from '../systems/core/lifecycleAudit.js';
import { SKILLS } from '../config/registries/skillRegistry.js';
import { getTokenType } from '../config/registries/tokenRegistry.js';
import { recipesForToken } from '../config/registries/recipePoolRegistry.js';
import { expandBearer } from '../systems/effects/effectLibrary.js';
import { stationSkillOf } from '../systems/effects/statements.js';
import { restRuleCharges } from '../../cms/src/engine/balanceRules.js';
import { chargesOf, cropTermsOf, isPlantingRecipe, plantTermsOf, returnsToFoundation } from '../config/registries/tokenConstants.js';

/**
 * Token Lifecycle slice 7.4 — the Farming chain, pinned from the SHIPPED data
 * (authored through the CMS, never by hand).
 *
 * ⚠️ Two chains, by what the content holds: while a Field grows its own crop, Farmland builds the
 * Field and its neighbours; once Farmland plants (the Farmland pack), it grows each of them from
 * its seed. Each half runs only on its own content: after that pack's Sync, delete the Field's.
 */

const DATA = path.resolve(__dirname, '../../data');
const read = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
const tokens = read('tokens.json');
const items = read('items.json');
// Expanded, as the game and the CMS Economy Audit read them: a Field's Station rule lives in the
// effect library.
const effects = read('effects.json');
const expanded = Object.fromEntries(Object.entries(tokens).map(([id, t]) => [id, expandBearer(t, effects)]));
const recipes = read('tokenRecipes.json');

const farmland = tokens.token_farmland;
const field = tokens.token_wheat_field;
const herbGarden = tokens.token_herb_garden;
const orchard = tokens.token_apple_orchard;
const appleTree = tokens.token_apple_tree;
const hall = tokens.token_guild_hall;

const byItem = (def) => Object.fromEntries(def.config.outputs.map((o) => [o.itemId, o]));
const building = (name) => recipes.find((r) => r.name === name);
const recipe = (id) => recipes.find((r) => r.id === id);
/** Whether Farmland plants, as the Farmland pack makes it. */
const plants = recipesForToken(getTokenType('token_farmland')).some(isPlantingRecipe);

describe('The Farming chain in shipped data (7.4)', () => {
    it('Wheat Seed and Apple Seed are live items', () => {
        expect(items.item_wheat_seed).toMatchObject({ id: 'item_wheat_seed', name: 'Wheat Seed' });
        expect(items.item_apple_seed).toMatchObject({ id: 'item_apple_seed', name: 'Apple Seed' });
    });

    describe('Farmland', () => {
        it('is a Foundation of kind farmland, built on with Construction', () => {
            expect(farmland.name).toBe('Farmland');
            expect(farmland.foundation).toEqual({ kind: 'farmland', skill: 'construction' });
        });

        it('has no work config of its own (6.1: it comes from the picked recipe)', () => {
            expect(farmland.config).toBeNull();
        });

        it('is sold at the Shop for 10 Oak Wood and coins, third in the list, in the Farming section with the Farming and Forestry icons', () => {
            expect(farmland.shop).toEqual({
                price: [{ itemId: 'item_oak_wood', quantity: 10 }],
                section: 'farming',
                skills: ['farming', 'forestry'],
                order: 3,
                coins: 250,
            });
        });

        it.skipIf(plants)('offers exactly the eleven building recipes', () => {
            const pool = recipesForToken(getTokenType('token_farmland'));
            expect(pool.map((r) => r.name).sort()).toEqual([
                'Build Apple Orchard', 'Build Birch Forest', 'Build Cedar Forest', 'Build Ebony Forest', 'Build Field', 'Build Fir Forest',
                'Build Grapevine', 'Build Herb Garden', 'Build Mahogany Forest', 'Build Maple Forest', 'Build Oak Forest',
            ]);
        });
    });

    for (const [name, level, inputs, builds] of [
        ['Build Field', 1, [{ itemId: 'item_oak_wood', quantity: 3 }], 'token_wheat_field'],
        ['Build Apple Orchard', 1, [{ itemId: 'item_apple_seed', quantity: 3 }], 'token_apple_orchard'],
        ['Build Herb Garden', 5, [{ itemId: 'item_oak_wood', quantity: 5 }, { itemId: 'item_stone', quantity: 2 }], 'token_herb_garden'],
        ['Build Oak Forest', 1, [{ itemId: 'item_oak_seedling', quantity: 3 }], 'token_oak_forest'],
    ]) {
        it.skipIf(plants)(`${name} is a level-${level} Construction recipe on Farmland: 30 s, builds one Token`, () => {
            const r = building(name);
            expect(r).toBeTruthy();
            expect(r.skill).toBe('construction');
            expect(r.foundationKinds).toEqual(['farmland']);
            expect(r.levelRequirement).toBe(level);
            expect(r.durationMs).toBe(30000);
            expect(r.inputs).toEqual(inputs);
            expect(r.outputs.map((o) => o.tokenId)).toEqual([builds]);
        });

        it(`${name} never reaches an ordinary station's pool`, () => {
            for (const def of Object.values(tokens)) {
                if (def.foundation) continue;
                const pool = recipesForToken(getTokenType(def.id)) || [];
                expect(pool.map((r) => r.name)).not.toContain(name);
            }
        });
    }

    describe('Wheat', () => {
        it.skipIf(plants)('the Field is a Farming station of kind field, worked with no tool in hand, and is not sold (it is built)', () => {
            expect(field.name).toBe('Field');
            expect(stationSkillOf(expanded.token_wheat_field)).toBe('farming');
            expect(field.needsTool).toBeUndefined();
            expect(field.requiresHero).toBe(true);
            expect(field.spawner).toBeUndefined();
            expect(field.shop).toBeUndefined();
        });

        it.skipIf(plants)('the Herb Garden is a Farming station too, worked with no tool in hand', () => {
            expect(stationSkillOf(expanded.token_herb_garden)).toBe('farming');
            expect(herbGarden.needsTool).toBeUndefined();
        });

        it.skipIf(plants)('the Field offers the Wheat crop at Farming 4: 1 Wheat Seed, grows 48 minutes, harvested eight times for Wheat and a 43% Wheat Seed', () => {
            const pool = recipesForToken(getTokenType('token_wheat_field'));
            expect(pool.map((r) => r.id)).toContain('recipe_wheat');
            const wheat = recipes.find((r) => r.id === 'recipe_wheat');
            expect(wheat.skill).toBe('farming');
            expect(wheat.levelRequirement).toBe(4);
            // It names no station kind: every Farming station offers it.
            expect(wheat.stationKinds ?? []).toEqual([]);
            expect(wheat.inputs).toEqual([{ itemId: 'item_wheat_seed', quantity: 1 }]);
            // Eight harvests (a retired load read as the count until the numbers pack writes harvests).
            expect(wheat.crop).toMatchObject({ growMs: 2880000 });
            expect(cropTermsOf(wheat).harvests).toBe(8);
            const out = Object.fromEntries(wheat.outputs.map((o) => [o.itemId, o]));
            expect(out.item_wheat).toMatchObject({ chance: 100, minQty: 1, maxQty: 2 });
            expect(out.item_wheat_seed).toMatchObject({ chance: 43, minQty: 1, maxQty: 1 });
        });
    });

    describe.runIf(plants)('once Farmland plants', () => {
        it('Farmland offers plantings only: Wheat, Lavender, an Apple Orchard and an Oak Forest among them, nothing to build', () => {
            const pool = recipesForToken(getTokenType('token_farmland'));
            expect(pool.filter((r) => !isPlantingRecipe(r)).map((r) => r.id)).toEqual([]);
            expect(pool.map((r) => r.id)).toEqual(expect.arrayContaining(['recipe_wheat', 'recipe_lavender', 'recipe_plant_apple_orchard', 'recipe_plant_oak_forest']));
            expect(herbGarden).toBeUndefined();
        });

        it('Wheat is planted on Farmland at Farming 4: 1 Wheat Seed, grows 48 minutes into the Wheat Field', () => {
            const wheat = recipe('recipe_wheat');
            expect(wheat).toMatchObject({ skill: 'farming', levelRequirement: 4, foundationKinds: ['farmland'] });
            expect(wheat.inputs).toEqual([{ itemId: 'item_wheat_seed', quantity: 1 }]);
            expect(plantTermsOf(wheat)).toMatchObject({ growMs: 2880000, tokenId: 'token_wheat_field' });
        });

        it('the Wheat Field is Farming work with no tool in hand, harvested eight times for Wheat and a 43% Wheat Seed, then Farmland again; never sold', () => {
            expect(field.config.skill).toBe('farming');
            expect(field.requiresHero).toBe(true);
            expect(field.needsTool).toBeUndefined();
            expect(field.shop).toBeUndefined();
            expect(chargesOf(field)).toBe(8);
            expect(returnsToFoundation(field)).toBe(true);
            const out = byItem(field);
            expect(out.item_wheat).toMatchObject({ chance: 100, minQty: 1, maxQty: 2 });
            expect(out.item_wheat_seed).toMatchObject({ chance: 43, minQty: 1, maxQty: 1 });
        });

        it('an Apple Orchard is planted from 3 Apple Seeds, an Oak Forest from 3 Oak Seedlings by Forestry', () => {
            expect(recipe('recipe_plant_apple_orchard')).toMatchObject({ skill: 'farming', inputs: [{ itemId: 'item_apple_seed', quantity: 3 }] });
            expect(plantTermsOf(recipe('recipe_plant_apple_orchard')).tokenId).toBe('token_apple_orchard');
            expect(recipe('recipe_plant_oak_forest')).toMatchObject({ skill: 'forestry', inputs: [{ itemId: 'item_oak_seedling', quantity: 3 }] });
            expect(plantTermsOf(recipe('recipe_plant_oak_forest')).tokenId).toBe('token_oak_forest');
        });
    });

    describe('Apples (SP-73)', () => {
        it('the Apple Orchard is a spawner of Apple Trees within its reach, allowance 2, every 45 s, for free', () => {
            expect(orchard.spawner).toEqual({
                spawns: [{ typeId: 'token_apple_tree', weight: 1 }],
                allowance: 2,
                intervalMs: 45000,
                withinReach: true,
            });
            expect(orchard.config).toBeNull();
            expect(orchard.shop).toBeUndefined();
            expect(orchard.effects ?? []).toEqual([]);
        });

        it('the Orchard plants whole Apple Trees: its family is the Tree alone', () => {
            expect(familyOf('token_apple_orchard')).toEqual(['token_apple_tree']);
        });

        it('an Apple Tree is Farming, runs out by the rest rule and drops Apples and a 30% Apple Seed', () => {
            expect(appleTree.config.skill).toBe('farming');
            // About 15 s of work a fruiting (BALANCE_RULES section 2): its charges, its retired chance
            // bridged to a count until the numbers pack writes them.
            expect(chargesOf(appleTree)).toBe(restRuleCharges(appleTree.config.cycleTimeMs));
            const out = byItem(appleTree);
            expect(out.item_apple.chance).toBe(100);
            expect(out.item_apple_seed).toMatchObject({ chance: 30, minQty: 1, maxQty: 1 });
        });

        it('an Apple Tree stays put and refills after 3 minutes with an Orchard in reach', () => {
            expect(appleTree.staysPut).toBe(true);
            expect(appleTree.respawn).toMatchObject({ mode: 'refill', afterMs: 180000, needsNearby: ['token_apple_orchard'] });
        });
    });

    it('no Token in the chain needs a tool nearby (TL-2)', () => {
        // The Herb Garden only while the content still has one.
        for (const def of [farmland, field, herbGarden, orchard, appleTree].filter(Boolean)) {
            expect(def.acceptedTokens || []).toEqual([]);
        }
    });

    it('the Guild Hall trickles Oak Seedling, Wheat and Apple Seeds (SP-66 placeholder)', () => {
        expect(hall.trickle).toEqual([
            { itemId: 'item_oak_seedling', quantity: 1 },
            { itemId: 'item_wheat_seed', quantity: 1 },
            { itemId: 'item_apple_seed', quantity: 1 },
        ]);
    });

    it('the lifecycle audit has nothing to say about the chain', () => {
        const ids = new Set([
            'token_farmland', 'token_wheat_field', 'token_herb_garden',
            'token_apple_orchard', 'token_apple_tree', 'token_guild_hall',
            ...recipes.filter((r) => r.skill === 'farming').map((r) => r.id),
        ]);
        // A retired chance or crop load still authored is the bridge's warning, gone once the numbers pack writes charges and harvests.
        const bridged = (f) => f.severity === 'warning' && ['endChance', 'crop.load', 'crop.endChance'].includes(f.field);
        const findings = auditLifecycleBlocks({ tokens: expanded, items, recipes, skills: SKILLS })
            .filter((f) => (f.severity === 'error' || ids.has(f.entityId)) && !bridged(f));
        expect(findings).toEqual([]);
    });
});
