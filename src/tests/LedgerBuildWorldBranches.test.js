import { describe, it, expect } from 'vitest';
import { buildWorld, itemKey, tokenKey, recipeKey, HOW } from '../systems/progression/ledger/engine.js';

/**
 * Three ways `buildWorld` reads content that no shipped content and no other suite reaches: a recipe
 * written without an id, a station's rare drop table, and the rare table of a camp's steal table.
 */

const item = (id) => ({ id, name: id, type: 'material', stackable: true, equipSlot: '' });
const ITEMS = Object.fromEntries(['bw_ore', 'bw_bar', 'bw_gem', 'bw_pelt'].map(id => [id, item(id)]));
const RARE = { chance: 10, entries: [{ itemId: 'bw_gem', weight: 1, minQty: 1, maxQty: 1 }] };
const recipe = (id, extra = {}) => ({
    id, name: id, skill: 'smithing', levelRequirement: 1, durationMs: 2000, xp: 1,
    inputs: [{ itemId: 'bw_ore', quantity: 1 }], outputs: [{ itemId: 'bw_bar', chance: 100, minQty: 1, maxQty: 1 }], ...extra
});
const anvil = (extra = {}) => ({
    id: 'bw_anvil', name: 'BW Anvil', tokenType: 'station', rarity: 'common', uses: null, requiresHero: true,
    config: { skill: 'smithing', skillRequired: 1, cycleTimeMs: 3000, xp: 1, inputs: [], outputs: [] },
    statements: [{ keyword: 'station', payload: { skill: 'smithing' } }],
    ...extra
});
const content = (tokens, recipes = []) => ({
    items: ITEMS, tokens, recipes, effects: {},
    starterCamp: { tokens: Object.keys(tokens).map((typeId, i) => ({ typeId, x: 100 * i, y: 0 })) }
});
const round = (n) => Math.round(n * 1e9) / 1e9;

describe('buildWorld: a recipe written without an id', () => {
    it('is skipped whole, and the recipes beside it still make their rules', () => {
        const nameless = recipe(undefined, { name: 'BW Nameless' });
        const world = buildWorld(content({ bw_anvil: anvil() }, [nameless, recipe('bw_bar_recipe')]));
        expect(Object.keys(world.recipes)).toEqual(['bw_bar_recipe']);
        expect([...world.names.values()]).not.toContain('BW Nameless');
        expect(world.rules.filter(r => /undefined/.test(r.id))).toEqual([]);
        expect(world.rules.map(r => r.id)).toEqual(expect.arrayContaining(['station:bw_bar_recipe:bw_anvil', 'craft:bw_bar_recipe']));
    });
});

describe('buildWorld: a station\'s rare drop table', () => {
    it('rolls on each cycle of every recipe the station works, needing the station and the recipe', () => {
        const world = buildWorld(content({ bw_anvil: anvil({ rareTable: RARE }) }, [recipe('bw_bar_recipe')]));
        const rare = world.rules.find(r => r.id === 'rare:bw_bar_recipe:bw_anvil');
        expect(rare).toMatchObject({
            how: HOW.WORK, via: tokenKey('bw_anvil'), needs: [tokenKey('bw_anvil'), recipeKey('bw_bar_recipe')], cycleMs: 2000,
            gates: [{ skill: 'smithing', level: 1 }, { skill: 'smithing', level: 1 }]
        });
        expect(rare.gives).toEqual([{ key: itemKey('bw_gem'), chance: 0.1, perCycle: 0.1, min: 1, max: 1, rare: true }]);
        // The station's own work makes no rule of its own: the table rolls only through its recipes.
        expect(world.rules.some(r => r.id === 'work:bw_anvil')).toBe(false);
    });

    it('makes no rare rule for a station without one', () => {
        const world = buildWorld(content({ bw_anvil: anvil() }, [recipe('bw_bar_recipe')]));
        expect(world.rules.some(r => r.id.startsWith('rare:'))).toBe(false);
    });
});

describe('buildWorld: a theft\'s rare table', () => {
    const rat = (steal) => ({
        id: 'bw_rat', name: 'BW Rat', tokenType: 'enemy', rarity: 'common', uses: 1, requiresHero: true, enemy: { level: 1, style: 'melee' },
        config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [], outputs: [] }, steal
    });
    const tokens = (steal) => ({
        bw_rat: rat(steal),
        bw_nest: { id: 'bw_nest', name: 'BW Nest', spawner: { spawns: [{ typeId: 'bw_rat', weight: 1 }], allowance: 3, intervalMs: 20000, upkeep: [] } },
        bw_hideout: {
            id: 'bw_hideout', name: 'BW Hideout', uses: null,
            config: { skill: 'crime', skillRequired: 1, cycleTimeMs: 6000, xp: 1, inputs: [], outputs: [] },
            statements: [{ keyword: 'station', payload: { skill: 'crime', stationKind: 'hideout' } }]
        }
    });

    it('gives each rare find at the table\'s chance, counted net of the thefts caught as the lines are', () => {
        const steal = { crimeLevel: 1, outputs: [{ itemId: 'bw_pelt', chance: 100, minQty: 1, maxQty: 1 }], rareTable: RARE };
        const theft = buildWorld(content(tokens(steal))).rules.find(r => r.id === 'theft:bw_nest:bw_hideout');
        expect(theft.how).toBe(HOW.THEFT);
        const [pelt, gem, ...rest] = theft.gives;
        expect(rest).toEqual([]);
        // A sure line's count a cycle is what a theft keeps: the share not caught.
        const keep = pelt.perCycle;
        expect(pelt).toMatchObject({ key: itemKey('bw_pelt'), chance: 1 });
        expect(keep).toBeGreaterThan(0);
        expect(keep).toBeLessThan(1);
        expect(gem).toMatchObject({ key: itemKey('bw_gem'), chance: 0.1, min: 1, max: 1, rare: true });
        expect(round(gem.perCycle)).toBe(round(0.1 * keep));
    });

    it('robs a camp whose steal table is a rare table alone', () => {
        const theft = buildWorld(content(tokens({ crimeLevel: 1, rareTable: RARE }))).rules.find(r => r.id === 'theft:bw_nest:bw_hideout');
        expect(theft.gives.map(g => [g.key, g.chance, g.rare])).toEqual([[itemKey('bw_gem'), 0.1, true]]);
    });
});
