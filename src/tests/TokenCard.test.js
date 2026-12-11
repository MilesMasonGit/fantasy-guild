// @vitest-environment jsdom
import { pushEscapeLayer } from '../ui/utils/escapeLayers.js';
import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import './fixtures/testTokens.js';
import { pickRecipe } from './fixtures/stations.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Placement from '../systems/board/Placement.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as Flags from '../systems/board/Flags.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { registerTokenTypes, tokenStartingUses, getTokenType } from '../config/registries/tokenRegistry.js';
import { registerItems, getAllItems } from '../config/registries/itemRegistry.js';
import { resolveSpritePath } from '../utils/AssetManager.js';
import { TokenCard, coverScale, artPlacement, CARD_WIDTH_PX, CARD_MAX_WIDTH_PX, RECIPE_CARD_MIN_PX } from '../ui/components/board/TokenCard.jsx';
import { requestRecipeList } from '../ui/components/board/recipeFlip.js';
import { TokenInspectPopup } from '../ui/components/board/TokenInspectPopup.jsx';
import { levelNeed } from '../systems/core/levelNeed.js';
import { tokenCardModel, cardArtOf, activityOf, sceneSkillOf, skillScenePath, CARD_SCENES, CARD_BLOCK, cardLifecycle, drivenBy } from '../ui/components/board/tokenCard.js';
import { getAllSkillIds } from '../config/registries/skillRegistry.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/** The Token card: its blocks in order per kind, the enemy card, one card at a time, its art. */

const CARD_TOKENS = {
    card_vein: {
        id: 'card_vein', name: 'Card Vein', tokenType: 'resource', rarity: 'common', uses: 37,
        sprite: 's_nature',
        respawn: { mode: 'refill', afterMs: 12000 },
        config: {
            skill: 'mining', skillRequired: 20, cycleTimeMs: 4000, xp: 35,
            inputs: [{ itemId: 'fixture_oak_wood', quantity: 3 }],
            outputs: [
                { itemId: 'item_copper_ore', chance: 100, minQty: 1, maxQty: 2 },
                { itemId: 'item_coal', chance: 10, minQty: 1, maxQty: 1 }
            ]
        }
    },
    card_tree: {
        id: 'card_tree', name: 'Card Tree', tokenType: 'resource', rarity: 'common', uses: 10,
        sprite: 's_nature',
        config: { skill: 'forestry', skillRequired: 1, cycleTimeMs: 6000, xp: 2, inputs: [], outputs: [{ itemId: 'fixture_oak_wood', chance: 100, minQty: 1, maxQty: 1 }] }
    },
    card_sapling: {
        id: 'card_sapling', name: 'Card Sapling', tokenType: 'resource', rarity: 'common', uses: null,
        sprite: 's_nature', config: null, grows: { into: 'card_vein', afterMs: 125000 }
    },
    card_spawner: {
        id: 'card_spawner', name: 'Card Mine', tokenType: 'spawner', rarity: 'common', uses: null,
        sprite: 's_nature', requiresHero: false, config: null,
        spawner: { spawns: [{ typeId: 'card_sapling', weight: 1 }], allowance: 5, intervalMs: 40000, upkeep: [] }
    },
    card_enemy: {
        id: 'card_enemy', name: 'Card Goblin', tokenType: 'enemy', rarity: 'common', uses: 1,
        sprite: 'e_goblin', requiresHero: true,
        enemy: { level: 3, style: 'melee' },
        config: {
            skill: '', skillRequired: 1, cycleTimeMs: 12000, xp: 0, inputs: [],
            outputs: [
                { itemId: 'item_bones', chance: 100, minQty: 1, maxQty: 1 },
                { itemId: 'item_copper_ore', chance: 30, minQty: 1, maxQty: 1 }
            ]
        }
    },
    card_own_art: {
        id: 'card_own_art', name: 'Card Own Art', tokenType: 'resource', rarity: 'common', uses: 5,
        sprite: 's_nature', cardArt: 'b_forge',
        config: { skill: 'mining', skillRequired: 1, cycleTimeMs: 3000, xp: 1, inputs: [], outputs: [] }
    },
    card_old_anvil: {
        id: 'card_old_anvil', name: 'Card Old Anvil', tokenType: 'context', rarity: 'common', uses: null,
        sprite: 's_industry', provides: [{ tag: 'ctx_card_retired', minTier: 1, chargeCost: 0 }]
    },
    card_bad_art: {
        id: 'card_bad_art', name: 'Card Bad Art', tokenType: 'resource', rarity: 'common', uses: 5,
        sprite: 's_nature', cardArt: 'b_no_such_picture',
        config: { skill: 'mining', skillRequired: 1, cycleTimeMs: 3000, xp: 1, inputs: [], outputs: [] }
    },
    card_water: {
        id: 'card_water', name: 'Card Water', tokenType: 'resource', rarity: 'common', uses: null,
        sprite: 't_lake_small', requiresHero: true,
        config: { skill: 'fishing', skillRequired: 1, cycleTimeMs: 3000, xp: 1, inputs: [], outputs: [] },
        catchPools: [
            // The rod's first pool is the one fished; the second, naming no Bait, only lists.
            { tool: 'fishing_rod', bait: 'card_worm', catches: [{ itemId: 'card_salmon', weight: 1 }] },
            { tool: 'fishing_rod', catches: [{ itemId: 'card_trout', weight: 3 }, { itemId: 'card_salmon', weight: 1 }] },
            { tool: 'fishing_net', catches: [{ itemId: 'card_shrimp', weight: 1 }] }
        ]
    }
};
registerItems({
    card_trout: { id: 'card_trout', name: 'Card Trout', type: 'material', stackable: true, equipSlot: '', sprite: 'i_trout_raw' },
    card_salmon: { id: 'card_salmon', name: 'Card Salmon', type: 'material', stackable: true, equipSlot: '', sprite: 'i_salmon_raw' },
    card_shrimp: { id: 'card_shrimp', name: 'Card Shrimp', type: 'material', stackable: true, equipSlot: '', sprite: 'i_trout_raw' },
    card_worm: { id: 'card_worm', name: 'Card Worm', type: 'material', stackable: true, equipSlot: 'consumable', sprite: 'i_fish_bait' },
    card_rod: { id: 'card_rod', name: 'Card Rod', type: 'tool', equipSlot: 'hand', stackable: true, sprite: 'i_rod_wood', tool: { kind: 'fishing_rod', tier: 1 } }
});
registerTokenTypes(CARD_TOKENS);

const RARE_TABLE = { chance: 2, entries: [{ itemId: 'item_copper_ore', weight: 1, minQty: 1, maxQty: 3 }] };
const SAME_LOOT = [
    { itemId: 'item_bones', chance: 100, minQty: 1, maxQty: 1 },
    { itemId: 'item_copper_ore', chance: 30, minQty: 1, maxQty: 1 }
];
registerTokenTypes({
    card_rare_node: {
        id: 'card_rare_node', name: 'Card Rare Node', tokenType: 'resource', rarity: 'common', uses: 5, sprite: 's_nature',
        config: { skill: 'mining', skillRequired: 1, cycleTimeMs: 3000, xp: 1, inputs: [], outputs: SAME_LOOT },
        rareTable: RARE_TABLE
    },
    card_rare_enemy: {
        id: 'card_rare_enemy', name: 'Card Rare Goblin', tokenType: 'enemy', rarity: 'common', uses: 1, sprite: 'e_goblin',
        requiresHero: true, enemy: { level: 3, style: 'melee' },
        config: { skill: '', skillRequired: 1, cycleTimeMs: 12000, xp: 0, inputs: [], outputs: SAME_LOOT },
        rareTable: RARE_TABLE
    }
});

const h = React.createElement;
const mount = (...els) => render(
    h(DndContext, null, ...els)
);

function put(typeId, x = 400, y = 300) {
    const instance = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
    Placement.placeTokenAt(instance, { x, y });
    return instance;
}

const ids = (model) => model.blocks.map(b => b.id);
const domOrder = (root) => [...root.querySelectorAll('[data-card-block]')].map(el => el.getAttribute('data-card-block'));

beforeAll(() => Flags.init());
afterAll(() => Flags.teardown());
afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => {
    vi.clearAllMocks();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    GameState.state.heroes = [];
});

describe('the blocks, top to bottom, per kind', () => {
    it('a gathering node: name, work, cycle, recipe (needs, tools, makes), lifecycle', () => {
        const vein = put('card_vein');
        const model = tokenCardModel('card_vein', vein.id);
        expect(ids(model)).toEqual([CARD_BLOCK.NAME, CARD_BLOCK.WORK, CARD_BLOCK.CYCLE, CARD_BLOCK.RECIPE, CARD_BLOCK.LIFECYCLE]);

        const work = model.blocks[1];
        expect(work).toMatchObject({ skillId: 'mining', level: 20, xp: 35 });
        // It comes back: its 37 charges, all of them left.
        expect(model.blocks[2]).toMatchObject({ cycleMs: 4000, uses: 37, full: 37 });
        expect(model.blocks[2]).not.toHaveProperty('endChance');
        const recipe = model.blocks[3];
        expect(recipe.needs).toEqual([{ itemId: 'fixture_oak_wood', need: 3, have: 0 }]);
        expect(recipe.tools).toEqual([]);
        expect(recipe.makes).toEqual([
            { itemId: 'item_copper_ore', min: 1, max: 2, chance: null },
            { itemId: 'item_coal', min: 1, max: 1, chance: 10 }
        ]);
        expect(recipe.change).toBeNull();
        expect(model.blocks[4].lines.map(l => l.icon)).toEqual(['regrow']);

        const { container } = mount(h(TokenCard, { typeId: 'card_vein', instanceId: vein.id }));
        expect(domOrder(container)).toEqual(['name', 'stats', 'requires', 'makes', 'lifecycle']);
        expect(container.querySelector('[data-card-cycle]').textContent).toBe('4s');
        expect(container.querySelector('[data-card-charges]').textContent).toBe('37 of 37 left');
        expect(container.querySelector('[data-card-ends]')).toBeNull();
    });

    it('a worked vein counts down out of its full count; a Token with no full count says only what is left', () => {
        const vein = put('card_vein');
        vein.usesRemaining = 8;
        const { container } = mount(h(TokenCard, { typeId: 'card_vein', instanceId: vein.id }));
        expect(container.querySelector('[data-card-charges]').textContent).toBe('8 of 37 left');
        cleanup();
        const tree = put('card_tree', 900, 300);
        const card = mount(h(TokenCard, { typeId: 'card_tree', instanceId: tree.id })).container;
        expect(card.querySelector('[data-card-charges]').textContent).toBe('10 left');
    });

    it('needs read as the item-cost line: the amount on the bar, In bank under it, red when short', () => {
        const vein = put('card_vein');
        InventoryManager.addItem('fixture_oak_wood', 1);
        const { container } = mount(h(TokenCard, { typeId: 'card_vein', instanceId: vein.id }));
        const line = container.querySelector('[data-card-needs] [data-cost-line="item"]');
        const need = line.querySelector('[data-item-bar]');
        expect(need.querySelector('[data-item-bar-count]').textContent).toBe('×3');
        expect(line.querySelector('[data-cost-under="bank"]').textContent).toBe('In bank: 1');
        // A Requires row is an item bar: no tooltip, not even its item's.
        expect(need.hasAttribute('data-item-tip')).toBe(false);
        expect(need.getAttribute('data-tip')).toBe('');
        expect(line.getAttribute('data-cost-enough')).toBe('false');
        expect(need.style.borderColor).toBe('var(--color-ui-red)');
    });

    it('a station: the current recipe only, with Change recipe', () => {
        const station = pickRecipe(put('fixture_station'), 'recipe_a');
        const model = tokenCardModel('fixture_station', station.id);
        expect(ids(model)).toEqual([CARD_BLOCK.NAME, CARD_BLOCK.WORK, CARD_BLOCK.CYCLE, CARD_BLOCK.RECIPE]);
        const recipe = model.blocks[3];
        expect(recipe.needs.map(n => n.itemId)).toEqual(['item_coal']);
        expect(recipe.makes.map(m => m.itemId)).toEqual(['fixture_spider_silk']);
        expect(recipe.tools.map(t => t.typeId)).toEqual(['fixture_context_a']);
        expect(recipe.change).toEqual({ label: 'Change recipe', chosen: true, empty: 'No recipe chosen' });

        const { container } = mount(h(TokenCard, { typeId: 'fixture_station', instanceId: station.id }));
        expect(domOrder(container)).toEqual(['name', 'stats', 'recipe', 'requires', 'makes']);
        // The tool is a hollow bar with no count.
        const tool = container.querySelector('[data-card-tool="fixture_context_a"]');
        expect(tool.className).toContain('bg-transparent');
        expect(tool.querySelector('[data-item-bar-count]').textContent).toBe('');
    });

    it('Change recipe flips the card to its list on the same art; a click on a row picks it, Choose chooses it and flips back', () => {
        GameState.state.heroes = [{ id: 'smith', name: 'Smith', skills: { fixture_station_skill: { level: 10, xp: 0 } } }];
        const station = pickRecipe(put('fixture_station'), 'recipe_a');
        const { container } = mount(h(TokenCard, { typeId: 'fixture_station', instanceId: station.id }));
        const card = () => container.querySelector('[data-token-card]');
        fireEvent.click(container.querySelector('[data-card-change-recipe]'));
        // In place: no window opens over the mat.
        expect(document.querySelector('[role="dialog"]')).toBeNull();
        expect(card().dataset.cardView).toBe('recipes');
        expect(container.querySelector('[data-recipe-selected="true"]').dataset.recipeId).toBe('recipe_a');
        expect(container.querySelector('[data-card-block="name"] h3').textContent).toBe('Fixture Station');

        fireEvent.click(container.querySelector('[data-recipe-id="recipe_b"]'));
        fireEvent.click(container.querySelector('[data-recipe-choose="recipe_b"]'));
        expect(BoardState.getTokenById(station.id).selectedRecipeId).toBe('recipe_b');
        expect(card().dataset.cardView).toBe('card');
    });

    it('⭐ the recipe card is wider than any other card, its panel beside the list', () => {
        GameState.state.heroes = [{ id: 'smith', name: 'Smith', skills: { fixture_station_skill: { level: 10, xp: 0 } } }];
        const station = pickRecipe(put('fixture_station'), 'recipe_a');
        const { container } = mount(h(TokenCard, { typeId: 'fixture_station', instanceId: station.id }));
        const card = () => container.querySelector('[data-token-card]');
        expect(card().style.minWidth).toBe('');
        fireEvent.click(container.querySelector('[data-card-change-recipe]'));
        expect(RECIPE_CARD_MIN_PX).toBeGreaterThan(CARD_MAX_WIDTH_PX);
        expect(card().style.minWidth).toBe(`${RECIPE_CARD_MIN_PX}px`);
        expect(card().querySelector('[data-recipe-panel="recipe_a"]')).not.toBeNull();
    });

    it('⭐ asked for its list (the Pick bubble), the card opens straight onto it, chosen or not', () => {
        GameState.state.heroes = [{ id: 'smith', name: 'Smith', skills: { fixture_station_skill: { level: 10, xp: 0 } } }];
        const station = pickRecipe(put('fixture_station'), 'recipe_a');
        requestRecipeList(station.id);
        const { container } = mount(h(TokenCard, { typeId: 'fixture_station', instanceId: station.id }));
        expect(container.querySelector('[data-token-card]').dataset.cardView).toBe('recipes');
    });

    it('the list covers the card with the art at a whole multiple', () => {
        expect(coverScale(256, 256)).toBe(1);
        expect(coverScale(257, 100)).toBe(2);
        expect(coverScale(300, 600)).toBe(3);
        expect(coverScale(0, 0)).toBe(1);
    });

    it('a station with nothing chosen opens on its recipe list, every time; Back shows its usual face', () => {
        GameState.state.heroes = [{ id: 'smith', name: 'Smith', skills: { fixture_station_skill: { level: 10, xp: 0 } } }];
        const station = put('fixture_station');
        const { container } = mount(h(TokenCard, { typeId: 'fixture_station', instanceId: station.id }));
        const card = () => container.querySelector('[data-token-card]');
        expect(card().dataset.cardView).toBe('recipes');
        fireEvent.click(container.querySelector('[data-recipe-back]'));
        expect(card().dataset.cardView).toBe('card');
        expect(container.querySelector('[data-card-change-recipe]')).not.toBeNull();
        cleanup();
        const again = mount(h(TokenCard, { typeId: 'fixture_station', instanceId: station.id }));
        expect(again.container.querySelector('[data-token-card]').dataset.cardView).toBe('recipes');
        // Choosing one flips it to the card, and the next opening is the card with Change.
        fireEvent.click(again.container.querySelector('[data-recipe-id="recipe_a"]'));
        fireEvent.click(again.container.querySelector('[data-recipe-choose="recipe_a"]'));
        expect(again.container.querySelector('[data-token-card]').dataset.cardView).toBe('card');
        cleanup();
        const chosen = mount(h(TokenCard, { typeId: 'fixture_station', instanceId: station.id }));
        expect(chosen.container.querySelector('[data-token-card]').dataset.cardView).toBe('card');
        expect(chosen.container.querySelector('[data-card-change-recipe]').textContent).toBe('Change recipe');
    });

    it('a list asked for before the card opens (back from looking an item up) opens a chosen station on it, once', () => {
        GameState.state.heroes = [{ id: 'smith', name: 'Smith', skills: { fixture_station_skill: { level: 10, xp: 0 } } }];
        const station = pickRecipe(put('fixture_station'), 'recipe_a');
        requestRecipeList(station.id);
        const { container } = mount(h(TokenCard, { typeId: 'fixture_station', instanceId: station.id }));
        expect(container.querySelector('[data-token-card]').dataset.cardView).toBe('recipes');
        cleanup();
        // Taken once: the next opening is the card.
        const again = mount(h(TokenCard, { typeId: 'fixture_station', instanceId: station.id }));
        expect(again.container.querySelector('[data-token-card]').dataset.cardView).toBe('card');
        act(() => requestRecipeList(station.id));
        expect(again.container.querySelector('[data-token-card]').dataset.cardView).toBe('recipes');
    });

    it('a station with nothing chosen still offers the picker', () => {
        const station = put('fixture_station');
        const recipe = tokenCardModel('fixture_station', station.id).blocks.find(b => b.id === CARD_BLOCK.RECIPE);
        expect(recipe.change).toEqual({ label: 'Change recipe', chosen: false, empty: 'No recipe chosen' });
        expect(recipe.needs).toEqual([]);
    });

    it('a spawner: name, a strip for its next spawn, and what it spawns with its count', () => {
        const spawner = put('card_spawner');
        const model = tokenCardModel('card_spawner', spawner.id);
        expect(ids(model)).toEqual([CARD_BLOCK.NAME, CARD_BLOCK.STATUS, CARD_BLOCK.LIFECYCLE]);
        expect(model.blocks[1].strips).toEqual([expect.objectContaining({ kind: 'spawn', icon: 'spawn', line: 'Spawning a Card Sapling', state: 'running' })]);
        const line = model.blocks[2].lines[0];
        expect(line.icon).toBe('spawn');
        expect(line.label).toBe('Spawns Card Sapling');
        expect(line.text).toMatch(/^\d+\/\d+$/);
        expect(line.tip).toContain('Spawns Card Sapling');
    });

    it('a growing Token: its growth is a strip counting down, and the Events do not repeat it', () => {
        const sapling = put('card_sapling');
        const model = tokenCardModel('card_sapling', sapling.id);
        expect(ids(model)).toEqual([CARD_BLOCK.NAME, CARD_BLOCK.STATUS]);
        expect(model.blocks[1].strips).toEqual([
            expect.objectContaining({ icon: 'grow', line: 'Growing into a Card Vein', time: '2m 5s', fill: 1, tip: expect.stringContaining('Grows into Card Vein') })
        ]);
    });

    it('a Stump respawns: counts down naming its cost; with its Forest gone it waits; short of its seedling it is stopped (brief 230 S2a)', () => {
        const names = { tree: 'Oak Sapling', forest: 'Oak Forest', seed: 'Oak Seedling' };
        // The Stump is what a used-up Oak leaves, so its growth is the Oak coming back.
        const types = { oak: { respawn: { mode: 'regrow', into: 'stump' } }, stump: { grows: { into: 'tree' } } };
        const growth = (extra) => ({
            inMs: 65000, totalMs: 120000, into: 'tree', paused: false, stopped: false,
            owners: ['forest'], cost: [{ itemId: 'seed', quantity: 1 }], short: [], ...extra
        });
        const line = (g, allTypes = () => types) => cardLifecycle({ id: 'st1', typeId: 'stump' }, { grows: { into: 'tree' } }, {
            tokenName: (id) => names[id] || id, itemName: (id) => names[id] || id, nextGrowth: () => g, allTypes
        })[0];
        // Each line carries its state and clock for the status strip; a Stump coming back is a regrow.
        const base = { kind: 'regrow', icon: 'regrow', label: 'Regrowing into an Oak Sapling', progress: { inMs: 65000, totalMs: 120000 } };
        expect(line(growth())).toEqual({ ...base, text: '1m 5s', tip: 'Regrows into Oak Sapling in 1\u00a0min\u00a05\u00a0s, for 1 Oak Seedling from the Bank', state: 'running' });
        // Its own Forest gone, it never comes back, and the line says so.
        expect(line(growth({ paused: true }))).toEqual({ ...base, label: 'Won’t regrow: no Oak Forest', text: '–', tip: 'Regrows into Oak Sapling only while its own Oak Forest stands', held: 'Needs Oak Forest', tone: 'danger', alert: true, state: 'paused' });
        expect(line(growth({ stopped: true, inMs: 0, short: ['seed'] }))).toEqual({ ...base, progress: { inMs: 0, totalMs: 120000 }, text: '–', tip: 'Needs 1 Oak Seedling to regrow into Oak Sapling', held: 'Needs Oak Seedling', tone: 'warning', alert: true, state: 'stopped' });
        // A growth nothing used up left behind (a Sapling a Forest planted) grows.
        expect(line(growth(), () => ({}))).toEqual({
            kind: 'grow', icon: 'grow', label: 'Growing into an Oak Sapling', text: '1m 5s', tip: 'Grows into Oak Sapling in 1\u00a0min\u00a05\u00a0s, for 1 Oak Seedling from the Bank',
            state: 'running', progress: { inMs: 65000, totalMs: 120000 }
        });
    });

    it('a Shop card (no instance) shows the type: its charges, full, no recipe picker', () => {
        const model = tokenCardModel('card_vein');
        expect(ids(model)).toEqual([CARD_BLOCK.NAME, CARD_BLOCK.WORK, CARD_BLOCK.CYCLE, CARD_BLOCK.RECIPE]);
        expect(model.blocks[2]).toMatchObject({ uses: 37, full: 37 });
        // A Token that leaves the mat when spent: its own count, no full count.
        expect(tokenCardModel('card_tree').blocks.find(b => b.id === CARD_BLOCK.CYCLE)).toMatchObject({ uses: 10, full: null });
    });

    it('⭐ unlimited charges say nothing: no Charges cell, no Charges event', () => {
        const station = pickRecipe(put('fixture_kitchen'), 'pooled_stew');
        station.usesRemaining = null;
        const { container } = mount(h(TokenCard, { typeId: 'fixture_kitchen', instanceId: station.id, onClose: () => {} }));
        expect(container.querySelector('[data-card-charges]')).toBeNull();
        expect(container.querySelector('[data-card-life="charges"]')).toBeNull();
        expect(container.querySelector('[data-card-block="name"]').textContent).not.toMatch(/charges|∞/i);
        expect(container.querySelector('[data-card-block="stats"]').textContent).not.toMatch(/charges|∞/i);
    });
});

describe('cells with no work behind them', () => {
    const caption = (container, text) => [...container.querySelectorAll('*')].some(el => el.children.length === 0 && el.textContent === text);

    it('a Token marked for demolition shows no XP: demolishing pays none', () => {
        // A Token whose own work resolves (no tool needed), so its XP comes through `effectiveIO`.
        const tree = put('card_tree');
        expect(tokenCardModel('card_tree', tree.id).blocks.find(b => b.id === CARD_BLOCK.WORK).xp).toBe(2);

        tree.demolish = true;
        const model = tokenCardModel('card_tree', tree.id);
        const work = model.blocks.find(b => b.id === CARD_BLOCK.WORK);
        expect(work).toMatchObject({ level: 1, xp: 0 });
        expect(model.blocks.find(b => b.id === CARD_BLOCK.CYCLE).cycleMs).toBeGreaterThan(0);
        const { container } = mount(h(TokenCard, { typeId: 'card_tree', instanceId: tree.id }));
        expect(container.querySelector('[data-card-skill]')).not.toBeNull();
        expect(caption(container, 'XP')).toBe(false);
    });

    it('a station with nothing chosen shows no time, XP or level; a chosen recipe brings them', () => {
        const kitchen = put('fixture_kitchen');
        const model = tokenCardModel('fixture_kitchen', kitchen.id);
        expect(model.blocks.find(b => b.id === CARD_BLOCK.WORK)).toMatchObject({ skillId: 'cooking', level: null, xp: 0 });
        expect(model.blocks.find(b => b.id === CARD_BLOCK.CYCLE)).toMatchObject({ cycleMs: 0, uses: null });
        const view = mount(h(TokenCard, { typeId: 'fixture_kitchen', instanceId: kitchen.id }));
        // It opens on its recipe list; its usual face is one Back away.
        fireEvent.click(view.container.querySelector('[data-recipe-back]'));
        expect(view.container.querySelector('[data-card-cycle]')).toBeNull();
        expect(view.container.querySelector('[data-card-skill]')).toBeNull();
        expect(caption(view.container, 'XP')).toBe(false);
        expect(view.container.querySelector('[data-card-charges]')).toBeNull();
        view.unmount();

        pickRecipe(kitchen, 'pooled_stew');
        const chosen = tokenCardModel('fixture_kitchen', kitchen.id);
        expect(chosen.blocks.find(b => b.id === CARD_BLOCK.WORK)).toMatchObject({ level: 5, xp: 5 });
        expect(chosen.blocks.find(b => b.id === CARD_BLOCK.CYCLE).cycleMs).toBe(10000);
    });

    it('a gathering Token keeps its own work: its config is the real work', () => {
        const tree = put('card_tree');
        const model = tokenCardModel('card_tree', tree.id);
        expect(model.blocks.find(b => b.id === CARD_BLOCK.WORK)).toMatchObject({ level: 1, xp: 2 });
        expect(model.blocks.find(b => b.id === CARD_BLOCK.CYCLE).cycleMs).toBe(6000);
    });
});

describe('what the card says', () => {
    it('the cycle shows the time the work really takes, sped up by what is in reach', () => {
        const vein = put('card_vein', 400, 300);
        const speed = put('fixture_buff_speed', 450, 300);
        TileModifiers.rebuildAround([vein, speed]);
        const cycle = tokenCardModel('card_vein', vein.id).blocks.find(b => b.id === CARD_BLOCK.CYCLE);
        // The very number the engine runs the cycle at.
        expect(cycle).toMatchObject({ cycleMs: TileModifiers.workTimeOf(vein.id, 4000, 'mining'), baseMs: 4000 });
        expect(cycle.cycleMs).toBeCloseTo(3600);
        const { container } = mount(h(TokenCard, { typeId: 'card_vein', instanceId: vein.id }));
        expect(container.querySelector('[data-card-cycle]').textContent).toBe('3.6s');
    });

    it('a recipe’s panel shows the recipe’s time with the time at this station beside it, the card’s number', () => {
        GameState.state.heroes = [{ id: 'cook', name: 'Cook', skills: { cooking: { level: 30, xp: 0 } } }];
        const kitchen = pickRecipe(put('fixture_kitchen', 400, 300), 'pooled_stew');
        const speed = put('fixture_buff_speed', 450, 300);
        TileModifiers.rebuildAround([kitchen, speed]);
        const { container } = mount(h(TokenCard, { typeId: 'fixture_kitchen', instanceId: kitchen.id }));
        const cardTime = container.querySelector('[data-card-cycle]').textContent;
        expect(cardTime).toBe('9s');

        fireEvent.click(container.querySelector('[data-card-change-recipe]'));
        const time = container.querySelector('[data-recipe-panel="pooled_stew"] [data-recipe-time]');
        expect(time.querySelector('[data-recipe-time-base]').textContent).toBe('10s');
        expect(time.querySelector('[data-recipe-time-here]').textContent).toBe(cardTime);
        expect(time.textContent).toBe('10s→9s');
    });

    it('a recipe’s panel with nothing changing its time still shows both times', () => {
        GameState.state.heroes = [{ id: 'cook', name: 'Cook', skills: { cooking: { level: 30, xp: 0 } } }];
        const kitchen = pickRecipe(put('fixture_kitchen', 400, 300), 'pooled_stew');
        const { container } = mount(h(TokenCard, { typeId: 'fixture_kitchen', instanceId: kitchen.id }));
        fireEvent.click(container.querySelector('[data-card-change-recipe]'));
        const time = container.querySelector('[data-recipe-panel="pooled_stew"] [data-recipe-time]');
        expect(time.textContent).toBe('10s→10s');
        expect(time.querySelector('[data-recipe-time-here]').textContent).toBe('10s');
    });

    it('with nothing in reach, and in the Shop, the cycle is the authored time', () => {
        const vein = put('card_vein', 400, 300);
        expect(tokenCardModel('card_vein', vein.id).blocks.find(b => b.id === CARD_BLOCK.CYCLE).cycleMs).toBe(4000);
        expect(tokenCardModel('card_vein').blocks.find(b => b.id === CARD_BLOCK.CYCLE).cycleMs).toBe(4000);
    });

    it('a Token nothing uses any more says nothing about what it drives', () => {
        expect(drivenBy(getTokenType('card_old_anvil'))).toEqual([]);
        const anvil = put('card_old_anvil');
        expect(ids(tokenCardModel('card_old_anvil', anvil.id))).toEqual([CARD_BLOCK.NAME]);
        const { container } = mount(h(TokenCard, { typeId: 'card_old_anvil', instanceId: anvil.id }));
        expect(container.textContent).not.toMatch(/nothing yet/i);
        expect(container.textContent).not.toMatch(/Drives/);
    });

    it('a context Token names the station whose recipe needs it', () => {
        expect(drivenBy(getTokenType('fixture_context_a'))).toContain('fixture_station');
        const context = put('fixture_context_a');
        const { container } = mount(h(TokenCard, { typeId: 'fixture_context_a', instanceId: context.id }));
        expect(container.textContent).toContain('Fixture Station');
    });

    it('long names in a card ribbon wrap instead of being cut off', () => {
        const vein = put('card_vein');
        const { container } = mount(h(TokenCard, { typeId: 'card_vein', instanceId: vein.id }));
        const names = [...container.querySelectorAll('[data-card-block="makes"] [data-item-bar-name]')];
        expect(names.length).toBeGreaterThan(0);
        for (const el of names) {
            expect(el.className).toContain('break-words');
            expect(el.className).not.toContain('truncate');
        }
    });
});

describe('Loot and Rare Loot', () => {
    const sections = (typeId) => {
        const inst = put(typeId);
        const { container } = mount(h(TokenCard, { typeId, instanceId: inst.id }));
        const loot = container.querySelector('[data-card-block="makes"], [data-card-block="drops"]');
        const rare = container.querySelector('[data-card-block="rare"]');
        return { container, loot, rare };
    };

    it('a node card and an enemy card read Loot and a shut Rare Loot with the same rows and wording', () => {
        const node = sections('card_rare_node');
        const enemy = sections('card_rare_enemy');
        for (const c of [node, enemy]) expect(c.loot.firstElementChild.textContent).toBe('Loot');
        expect(enemy.loot.textContent).toBe(node.loot.textContent);
        expect(node.loot.textContent).not.toContain('100%');
        expect(node.loot.textContent).toContain('30%');
        for (const { rare } of [node, enemy]) {
            expect(rare.textContent).toContain('Rare Loot');
            expect(rare.textContent).not.toContain('Rare finds');
            expect(rare.querySelector('[data-card-rare]').getAttribute('data-card-rare')).toBe('shut');
            expect(rare.querySelector('[data-card-rare-chance]').textContent).toBe('2%');
        }
        expect(node.container.textContent).not.toContain('Drops');
        expect(enemy.container.textContent).not.toContain('Drops');
        for (const c of [node, enemy]) fireEvent.click(c.rare.querySelector('[data-card-rare-toggle]'));
        const rows = (c) => [...c.rare.querySelectorAll('[data-card-rare-list] [data-item-bar]')].map(el => el.textContent);
        expect(rows(node)).toHaveLength(1);
        expect(rows(enemy)).toEqual(rows(node));
        expect(rows(node)[0]).toContain('2%');
    });

    it('a Token with no rare table shows no Rare Loot section, enemy or node', () => {
        expect(sections('card_enemy').rare).toBeNull();
        expect(sections('card_vein').rare).toBeNull();
    });
});

describe('the enemy card', () => {
    it('name, HP with numbers, combat line, drops with chances; no fight rows', () => {
        const goblin = put('card_enemy');
        const model = tokenCardModel('card_enemy', goblin.id);
        expect(model.enemy).toBe(true);
        expect(ids(model)).toEqual([CARD_BLOCK.NAME, CARD_BLOCK.HP, CARD_BLOCK.COMBAT, CARD_BLOCK.DROPS]);
        const hp = model.blocks[1];
        expect(hp.cur).toBe(hp.max);
        expect(hp.max).toBeGreaterThan(0);
        expect(model.blocks[2]).toMatchObject({ skillId: 'melee', level: 3 });
        expect(model.blocks[2].xp).toBeGreaterThan(0);
        expect(model.blocks[3].drops.map(d => [d.itemId, d.chance])).toEqual([['item_bones', 100], ['item_copper_ore', 30]]);

        const { container } = mount(h(TokenCard, { typeId: 'card_enemy', instanceId: goblin.id }));
        expect(container.querySelector('[data-token-card]').getAttribute('data-token-card')).toBe('enemy');
        expect(domOrder(container)).toEqual(['name', 'stats', 'drops']);
        expect(container.querySelector('[data-card-hp] [data-hp-numbers]').textContent).toBe(`${hp.max}/${hp.max}`);
        expect(container.querySelectorAll('[data-card-block="drops"] [data-item-bar]')).toHaveLength(2);
    });

    it('shows the fight’s live HP', () => {
        const goblin = put('card_enemy');
        const spy = vi.spyOn(BoardCombat, 'getFight').mockReturnValue({ combat: { enemyHp: { current: 7, max: 20 } } });
        try {
            const hp = tokenCardModel('card_enemy', goblin.id).blocks.find(b => b.id === CARD_BLOCK.HP);
            expect(hp).toMatchObject({ cur: 7, max: 20 });
        } finally {
            spy.mockRestore();
        }
    });
});

describe('the art', () => {
    it('by activity: a mining Token shows the mine scene; a spawner its spawns’ activity', () => {
        expect(cardArtOf(getTokenType('card_vein'))).toEqual({ path: resolveSpritePath('b_mine'), source: 'activity' });
        expect(activityOf(getTokenType('card_spawner'))).toBe('mining');
        expect(cardArtOf(getTokenType('card_spawner'))?.path).toBe(resolveSpritePath('b_mine'));
        expect(cardArtOf(getTokenType('fixture_kitchen'))?.path).toBe(resolveSpritePath('b_kitchen'));
    });

    it('⭐ every skill has a scene: a stand-in until its own is drawn; an enemy wears its combat style\'s', () => {
        for (const skill of getAllSkillIds()) expect(resolveSpritePath(CARD_SCENES[skill]), skill).toBeTruthy();
        expect(cardArtOf(getTokenType('card_tree'))?.path).toBe(resolveSpritePath('b_lush_forest'));
        expect(cardArtOf(getTokenType('card_enemy'))?.path).toBe(resolveSpritePath('b_invasion_battlefield'));
    });

    it('⭐ a drawing saved as backgrounds/skills/b_<skill>.png replaces the stand-in with no code change', () => {
        const drawn = (path) => path === skillScenePath('forestry');
        expect(cardArtOf(getTokenType('card_tree'), { drawn })).toEqual({ path: 'assets/backgrounds/skills/b_forestry.png', source: 'activity' });
        expect(cardArtOf(getTokenType('card_vein'), { drawn })?.path).toBe(resolveSpritePath('b_mine'));
    });

    it('an enemy camp wears the style of what it sends', () => {
        registerTokenTypes({
            card_enemy_camp: {
                id: 'card_enemy_camp', name: 'Card Goblin Camp', tokenType: 'spawner', rarity: 'common', uses: null, sprite: 's_nature', requiresHero: false,
                config: null, spawner: { spawns: [{ typeId: 'card_enemy', weight: 1 }], allowance: 3, intervalMs: 40000, upkeep: [] }
            }
        });
        expect(sceneSkillOf(getTokenType('card_enemy_camp'))).toBe('melee');
    });

    it('a Token with no skill at all gets a plain card', () => {
        expect(cardArtOf(getTokenType('card_old_anvil'))).toBeNull();
        const { container } = mount(h(TokenCard, { typeId: 'card_old_anvil' }));
        expect(container.querySelector('[data-token-card]').getAttribute('data-card-art')).toBe('none');
        expect(container.querySelector('[data-card-art-img]')).toBeNull();
        expect(container.querySelector('[data-card-block="name"]').getAttribute('data-card-band')).toBe('plain');
    });

    it('the CMS override is read when present, and an unknown picture falls back to the activity', () => {
        expect(cardArtOf(getTokenType('card_own_art'))).toEqual({ path: resolveSpritePath('b_forge'), source: 'override' });
        expect(cardArtOf(getTokenType('card_bad_art'))).toEqual({ path: resolveSpritePath('b_mine'), source: 'activity' });

        const own = put('card_own_art');
        const { container } = mount(h(TokenCard, { typeId: 'card_own_art', instanceId: own.id }));
        expect(container.querySelector('[data-token-card]').getAttribute('data-card-art')).toBe('override');
        const img = container.querySelector('[data-card-art-img]');
        expect(img.getAttribute('src')).toBe(resolveSpritePath('b_forge'));
        expect(img.style.width).toBe('512px');
        expect(img.style.imageRendering).toBe('pixelated');
    });
});

describe('one card at a time', () => {
    const rect = { left: 400, top: 300, right: 464, bottom: 364, width: 64, height: 64, x: 400, y: 300 };
    const popup = (instance, onClose) => h(TokenInspectPopup, {
        typeId: instance.typeId, instanceId: instance.id, anchorRect: rect, onClose
    });

    it('clicking another Token replaces the card: still one, now the other Token’s', () => {
        const vein = put('card_vein');
        const tree = put('card_tree', 700, 300);
        const onClose = vi.fn();
        const view = mount(popup(vein, onClose));
        expect(document.querySelectorAll('[data-token-card]')).toHaveLength(1);
        view.rerender(h(DndContext, null, popup(tree, onClose)));
        const cards = document.querySelectorAll('[data-token-card]');
        expect(cards).toHaveLength(1);
        expect(cards[0].querySelector('h3').textContent).toBe('Card Tree');
        expect(onClose).not.toHaveBeenCalled();
    });

    it('Escape, the X and a click on bare mat close it; a click on a Token does not', async () => {
        vi.useFakeTimers();
        const vein = put('card_vein');
        const onClose = vi.fn();
        mount(popup(vein, onClose));
        await act(async () => { vi.advanceTimersByTime(60); });

        const token = document.createElement('div');
        token.setAttribute('data-token-id', 'someone_else');
        document.body.appendChild(token);
        fireEvent.click(token);
        expect(onClose).not.toHaveBeenCalled();
        token.remove();

        // A window opened over the card is the top layer and takes the Escape instead.
        const windowOver = vi.fn();
        const closeWindow = pushEscapeLayer(windowOver);
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(windowOver).toHaveBeenCalledTimes(1);
        expect(onClose).not.toHaveBeenCalled();
        closeWindow();

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);

        fireEvent.click(document.body);
        expect(onClose).toHaveBeenCalledTimes(2);

        fireEvent.click(document.querySelector('[data-card-close]'));
        expect(onClose).toHaveBeenCalledTimes(3);
    });

    it('wears the chamfer frame, at the card’s width', () => {
        const vein = put('card_vein');
        mount(popup(vein, () => {}));
        const frame = document.querySelector('[data-pixel-frame]');
        expect(frame.getAttribute('data-pixel-frame')).toBe('chamfer');
        expect(document.querySelector('[data-token-card-popup]').style.minWidth).toBe(`${CARD_WIDTH_PX + 12}px`);
    });

    it('flipping to the list and choosing a recipe keep the card open; Escape in the list goes back first', async () => {
        vi.useFakeTimers();
        GameState.state.heroes = [{ id: 'smith', name: 'Smith', skills: { fixture_station_skill: { level: 10, xp: 0 } } }];
        const station = pickRecipe(put('fixture_station'), 'recipe_a');
        const onClose = vi.fn();
        mount(popup(station, onClose));
        await act(async () => { vi.advanceTimersByTime(60); });
        const view = () => document.querySelector('[data-token-card]').dataset.cardView;

        fireEvent.click(document.querySelector('[data-card-change-recipe]'));
        expect(view()).toBe('recipes');
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(view()).toBe('card');
        expect(onClose).not.toHaveBeenCalled();

        fireEvent.click(document.querySelector('[data-card-change-recipe]'));
        fireEvent.click(document.querySelector('[data-recipe-id="recipe_b"]'));
        fireEvent.click(document.querySelector('[data-recipe-choose="recipe_b"]'));
        expect(view()).toBe('card');
        expect(onClose).not.toHaveBeenCalled();
        // In the browser the flip has already removed the clicked element when the click
        // reaches the window: that click is still inside the card.
        const gone = document.createElement('button');
        document.querySelector('[data-token-card]').appendChild(gone);
        gone.addEventListener('click', () => gone.remove());
        fireEvent.click(gone);
        expect(onClose).not.toHaveBeenCalled();
    });
});

describe('the sections', () => {
    it('the stat block holds skill, XP, time and charges; the name is the header', () => {
        const vein = put('card_vein');
        const { container } = mount(h(TokenCard, { typeId: 'card_vein', instanceId: vein.id, onClose: () => {} }));
        const header = container.querySelector('[data-card-block="name"]');
        expect(header.tagName).toBe('HEADER');
        expect(header.querySelector('h3').textContent).toBe('Card Vein');
        expect(header.querySelector('[data-card-close]')).not.toBeNull();
        const stats = container.querySelector('[data-card-block="stats"]');
        expect(stats.querySelector('[data-card-skill="mining"]').textContent).toContain('20');
        expect(stats.textContent).toContain('+35');
        expect(stats.querySelector('[data-card-cycle]')).not.toBeNull();
        // A vein that comes back holds a count like any other.
        expect(stats.querySelector('[data-card-charges]').textContent).toContain('37 left');
        expect(stats.querySelector('[data-card-ends]')).toBeNull();
        cleanup();
        // A count of charges is the fourth cell of the 2x2 stat grid, and no longer an Event.
        const tree = put('card_tree', 900, 300);
        const card = mount(h(TokenCard, { typeId: 'card_tree', instanceId: tree.id, onClose: () => {} })).container;
        expect(card.querySelector('[data-card-block="name"]').textContent).not.toMatch(/charges/i);
        expect(card.querySelector('[data-card-block="stats"] [data-card-charges]').textContent).toContain('10 left');
        expect(card.querySelector('[data-card-life="charges"]')).toBeNull();
        const cell = card.querySelector('[data-card-charges]').closest('div');
        expect(cell.className).toContain('col-start-2');
        expect(cell.className).toContain('row-start-2');
    });

    it('Level, XP, Time and Charges hold fixed places in the 2x2 grid', () => {
        const tree = put('card_tree', 900, 300);
        const { container } = mount(h(TokenCard, { typeId: 'card_tree', instanceId: tree.id, onClose: () => {} }));
        const places = [...container.querySelectorAll('[data-card-block="stats"] > div > div')]
            .map(c => [c.firstChild.textContent, ['col-start-1', 'col-start-2'].find(k => c.className.includes(k)), ['row-start-1', 'row-start-2'].find(k => c.className.includes(k))]);
        expect(places).toEqual([
            ['Level', 'col-start-1', 'row-start-1'],
            ['XP', 'col-start-2', 'row-start-1'],
            ['Time', 'col-start-1', 'row-start-2'],
            ['Charges', 'col-start-2', 'row-start-2']
        ]);
    });

    it('the level cell’s hover is the level writer’s: Needs Mining 20', () => {
        const vein = put('card_vein');
        const { container } = mount(h(TokenCard, { typeId: 'card_vein', instanceId: vein.id, onClose: () => {} }));
        fireEvent.pointerEnter(container.querySelector('[data-card-skill="mining"]'), { clientX: 10, clientY: 10 });
        expect(document.body.textContent).toContain(levelNeed('mining', 20).text);
        expect(levelNeed('mining', 20).text).toBe('Needs Mining 20');
    });

    it('Requires holds what is used up; Makes what comes out; Events how it recharges', () => {
        const vein = put('card_vein');
        const { container } = mount(h(TokenCard, { typeId: 'card_vein', instanceId: vein.id }));
        const requires = container.querySelector('[data-card-block="requires"]');
        expect(requires.querySelector('[data-card-needs] [data-item-bar-count]').textContent).toBe('×3');
        expect(requires.querySelector('[data-card-needs] [data-cost-under="bank"]').textContent).toBe('In bank: 0');
        expect(container.querySelectorAll('[data-card-block="makes"] [data-item-bar]')).toHaveLength(2);
        const events = container.querySelector('[data-card-block="lifecycle"]');
        expect(events.textContent).toContain('Events');
        expect(events.querySelector('[data-card-life="regrow"]').textContent).toBe('Recharges after: 12s');
        // A ready node has nothing under way: no strip.
        expect(container.querySelector('[data-card-block="status"]')).toBeNull();
    });

    it('a growing Token: its strip near the top, the words, and a violet bar draining with the time left on it', () => {
        const sapling = put('card_sapling');
        sapling.clocks = { ...(sapling.clocks || {}), growMs: 25000 };
        const { container } = mount(h(TokenCard, { typeId: 'card_sapling', instanceId: sapling.id }));
        expect(domOrder(container)[0]).toBe('name');
        expect(domOrder(container)[1]).toBe('status');
        const strip = container.querySelector('[data-card-strip="grow"]');
        expect(strip.dataset.cardStripState).toBe('running');
        expect(strip.dataset.cardStripHeld).toBeUndefined();
        expect(strip.querySelector('[data-card-strip-line]').textContent).toBe('Growing into a Card Vein');
        const bar = strip.querySelector('[data-card-strip-bar]');
        expect(bar.className).toContain('gi-bar-wait');
        expect(bar.style.getPropertyValue('--bar-u')).toBe('2px');
        expect(bar.style.height).toBe('20px');
        // The time is on the bar.
        expect(bar.querySelector('[data-card-strip-time]').textContent).toBe('1m 40s');
        expect(strip.textContent).toBe('Growing into a Card Vein1m 40s');
        const fill = strip.querySelector('[data-card-strip-fill]');
        expect(fill.style.getPropertyValue('--work-bar-fill')).toBe('0.8');
        expect(fill.hasAttribute('data-bar-round')).toBe(true);
    });

    it('the bar moves with the card’s once-a-second redraw, in steps, never gliding', () => {
        vi.useFakeTimers();
        const sapling = put('card_sapling');
        const { container } = mount(h(TokenCard, { typeId: 'card_sapling', instanceId: sapling.id }));
        const fill = () => container.querySelector('[data-card-strip-fill]');
        expect(fill().style.getPropertyValue('--work-bar-fill')).toBe('1');
        sapling.clocks = { ...(sapling.clocks || {}), growMs: 62500 };
        act(() => { vi.advanceTimersByTime(1100); });
        expect(fill().style.getPropertyValue('--work-bar-fill')).toBe('0.5');
        expect(fill().style.transition).toBe('');
        expect(container.querySelector('[data-card-strip-time]').textContent).toBe('1m 3s');
    });

    it('a held wait is a bar too: it says why on the bar in its tone, never paused or stopped, and Events keeps no clock', () => {
        const vein = put('card_vein');
        vein.demolish = true;
        const { container } = mount(h(TokenCard, { typeId: 'card_vein', instanceId: vein.id }));
        const strip = container.querySelector('[data-card-strip="demolition"]');
        expect(strip.dataset.cardStripHeld).toBe('true');
        const time = strip.querySelector('[data-card-strip-bar] [data-card-strip-time]');
        expect(time.textContent).toBe('Waiting for a hero');
        expect(time.style.color).toBe('var(--color-ui-gold)');
        expect(container.textContent).not.toMatch(/paused|stopped|\d:\d\d/i);
        expect(container.querySelector('[data-card-block="lifecycle"]')).toBeNull();
    });
    it('a card with nothing for a section leaves it out', () => {
        const tree = put('card_tree');
        const a = mount(h(TokenCard, { typeId: 'card_tree', instanceId: tree.id }));
        expect(domOrder(a.container)).toEqual(['name', 'stats', 'makes']);
        cleanup();
        const b = mount(h(TokenCard, { typeId: 'card_sapling' }));
        expect(domOrder(b.container)).toEqual(['name']);
    });

    it('a demolition or a camp line names itself rather than taking its icon’s word', () => {
        const lines = cardLifecycle({ id: 'x', typeId: 'y', demolish: true }, {}, { workerOf: () => null, demolishMs: 1000 });
        expect(lines[0].label).toBe('Marked for demolition');
    });
});

describe('a water’s catches', () => {
    const fisher = (grid) => ({ id: 'angler', name: 'Angler', status: 'idle', level: 1, skills: { fishing: { level: 5, xp: 0 } },
        hp: { current: 10, max: 10 }, equipment: Array.from({ length: 9 }, (_, i) => grid[i] || null),
        heldCopies: Array.from({ length: 9 }, (_, i) => !!grid[i] && getAllItems()[grid[i]]?.equipSlot === 'hand') });
    const open = (el) => fireEvent.click(el.querySelector('[data-card-collapse]'));

    it('with no hero: everything is in lists by tool, shut until clicked, bait nested inside', () => {
        const water = put('card_water');
        const { container } = mount(h(TokenCard, { typeId: 'card_water', instanceId: water.id }));
        expect(container.querySelector('[data-card-block="makes"]')).toBeNull();
        expect(container.querySelector('[data-card-catch-setup]')).toBeNull();
        const section = container.querySelector('[data-card-block="catch"]');
        const rod = section.querySelector('[data-card-catch-tool="fishing_rod"]');
        expect(section.querySelector('[data-card-catch-tool="fishing_net"]')).not.toBeNull();
        expect(section.querySelectorAll('[data-item-bar]')).toHaveLength(0);
        open(rod);
        expect(rod.querySelector('[data-card-collapse]').dataset.cardCollapse).toBe('open');
        expect(rod.querySelector('[data-card-catch-pool="plain"]').textContent).toContain('No bait');
        expect(rod.querySelector('[data-card-catch-pool="plain"]').textContent).toContain('75%');
        expect(rod.querySelector('[data-card-catch-pool="card_worm"]').textContent).toContain('With Card Worm');
        open(rod);
        expect(rod.querySelector('[data-card-catch-pool="plain"]')).toBeNull();
    });

    it('with a hero: what they land stands open, naming their gear; the rest stay shut', () => {
        const water = put('card_water');
        // A rod fishes only with bait: Card Worm carried and in the Bank.
        GameState.state.heroes = [fisher(['card_rod', 'card_worm'])];
        InventoryManager.addItem('card_worm', 3);
        const spy = vi.spyOn(BoardState, 'workerOf').mockReturnValue('angler');
        try {
            const { container } = mount(h(TokenCard, { typeId: 'card_water', instanceId: water.id }));
            const setup = container.querySelector('[data-card-catch-setup]');
            expect(setup.textContent).toContain('Angler catches');
            expect(container.querySelector('[data-card-catch-gear]').textContent).toBe('Card Rod with Card Worm');
            expect(setup.querySelectorAll('[data-item-bar]')).toHaveLength(1);
            expect(setup.textContent).toContain('100%');
            expect([...container.querySelectorAll('[data-card-catch-tool]')].map(el => el.dataset.cardCatchTool)).toEqual(['fishing_rod', 'fishing_net']);
            expect([...container.querySelectorAll('[data-card-collapse]')].every(el => el.dataset.cardCollapse === 'shut')).toBe(true);
        } finally {
            spy.mockRestore();
        }
    });
});

describe('the art behind the whole card', () => {
    it('the art draws at a whole multiple, at least 2×, at whole-pixel offsets', () => {
        expect(artPlacement(320, 160)).toEqual({ scale: 2, left: -96, top: -176 });
        expect(artPlacement(321, 161)).toEqual({ scale: 2, left: Math.round((321 - 512) / 2), top: Math.round((161 - 512) / 2) });
        expect(artPlacement(600, 100).scale).toBe(3);
        for (const [w, h] of [[320, 160], [333, 777], [1025, 5], [0, 0]]) {
            const { scale, left, top } = artPlacement(w, h);
            expect(Number.isInteger(scale) && Number.isInteger(left) && Number.isInteger(top)).toBe(true);
            expect(left === 0 ? 0 : left).toBeLessThanOrEqual(0);
            expect(scale).toBeGreaterThanOrEqual(2);
        }
    });

    it('lays out the sections over pixelated art that fills the card', () => {
        const vein = put('card_vein');
        const { container } = mount(h(TokenCard, { typeId: 'card_vein', instanceId: vein.id }));
        const card = container.querySelector('[data-token-card]');
        expect(card.style.width).toBe(`${CARD_WIDTH_PX}px`);
        expect(domOrder(container)).toEqual(['name', 'stats', 'requires', 'makes', 'lifecycle']);
        expect(container.querySelector('[data-card-art-window]').className).toContain('inset-0');
        expect(container.querySelector('[data-card-art-gap]')).toBeNull();
        expect(container.querySelector('[data-card-panel]').className).toContain('bg-black/55');
        expect(container.querySelector('[data-card-block="stats"] > div').className).toContain('grid-cols-2');
        const img = container.querySelector('[data-card-art-img]');
        expect(img.style.imageRendering).toBe('pixelated');
        expect(img.style.maxWidth).toBe('none');
        expect(Number(img.dataset.cardArtScale)).toBeGreaterThanOrEqual(2);
    });

    it('a card with no art is the plain panel, at the same width', () => {
        const { container } = mount(h(TokenCard, { typeId: 'card_old_anvil' }));
        expect(container.querySelector('[data-card-art-window]')).toBeNull();
        expect(container.querySelector('[data-token-card]').style.width).toBe(`${CARD_WIDTH_PX}px`);
    });

    it('the recipe list keeps the name header and drops the window of art', () => {
        GameState.state.heroes = [{ id: 'smith', name: 'Smith', skills: { fixture_station_skill: { level: 10, xp: 0 } } }];
        const station = pickRecipe(put('fixture_station'), 'recipe_a');
        requestRecipeList(station.id);
        const { container } = mount(h(TokenCard, { typeId: 'fixture_station', instanceId: station.id }));
        expect(container.querySelector('[data-token-card]').dataset.cardView).toBe('recipes');
        expect(container.querySelector('[data-card-block="name"] h3').textContent).toBe('Fixture Station');
        expect(container.querySelector('[data-card-panel] [data-recipe-list]')).not.toBeNull();
        expect(container.querySelector('[data-card-art-gap]')).toBeNull();
    });

    /**
     * A card taller than the screen's cap scrolls. The art runs behind the arrow bars, and the bars
     * take their room inside the cap: a cap on the list alone put the bars outside it, so a card a
     * few pixels over the cap got bars taller than what they hid. jsdom has no layout, so the list
     * is made to overflow by hand.
     */
    it('the arrow bars sit inside the capped card, over its art', () => {
        const rect = { left: 400, top: 300, right: 464, bottom: 364, width: 64, height: 64, x: 400, y: 300 };
        const vein = put('card_vein');
        mount(h(TokenInspectPopup, { typeId: 'card_vein', instanceId: vein.id, anchorRect: rect, onClose: () => {} }));
        const list = document.querySelector('[data-token-card-popup] [data-scroll-list]');
        Object.defineProperty(list, 'scrollHeight', { value: 900, configurable: true });
        Object.defineProperty(list, 'clientHeight', { value: 400, configurable: true });
        act(() => { list.dispatchEvent(new Event('scroll')); });
        const card = document.querySelector('[data-token-card]');
        const bars = [...document.querySelectorAll('[data-scroll-arrow]')];
        expect(bars).toHaveLength(2);
        for (const bar of bars) expect(bar.parentElement).toBe(card);
        expect(card.querySelector(':scope > [data-card-art-window]')).not.toBeNull();
        expect(card.className).toContain('max-h-[75vh]');
        expect(card.className).toContain('flex-col');
        expect(list.className).not.toContain('max-h-');
        expect(list.className).toContain('min-h-0');
    });
});
