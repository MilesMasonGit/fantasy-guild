// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { EncyclopediaScreen } from '../ui/components/encyclopedia/EncyclopediaScreen.jsx';
import { encyclopedia, FILTER, FILTERS, filterKindOf, KIND } from '../ui/components/encyclopedia/encyclopediaModel.js';
import { clearViewed } from '../ui/components/encyclopedia/encyclopediaRecent.js';
import { takeLookUp } from '../ui/components/encyclopedia/encyclopediaLink.js';
import { itemKey, tokenKey, recipeKey } from '../systems/progression/ledger/engine.js';
import { getTokenType } from '../config/registries/tokenRegistry.js';
import { isNodeDef } from '../config/registries/tokenConstants.js';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import shippedRecipes from '../../data/tokenRecipes.json';

/**
 * The Encyclopedia's filters: kind chips (Items, Nodes, Buildings, Enemies, Recipes), one or several,
 * none meaning every kind; a skill picker that narrows whatever the chips show; search works inside
 * them. A Token is a node or a building by the mat's Find's rule (a node is a `resource` Token).
 */

const OAK = tokenKey('token_oak_tree');
const OAK_FOREST = tokenKey('token_oak_forest');
const IRON_VEIN = tokenKey('token_iron_ore_vein');
const HALL = tokenKey('token_guild_hall');
const WOLF = tokenKey('token_wolf');
const IRON_ORE = itemKey('item_iron_ore');
const OAK_WOOD = itemKey('item_oak_wood');
// The shipped recipe that makes an Iron Ingot, and its skill: read from the data, not written here.
const INGOT_RECIPE = shippedRecipes.find(r => (r.outputs || []).some(o => o.itemId === 'item_iron_ingot'));
const WOLF_STYLE = getTokenType('token_wolf').enemy.style;

const book = encyclopedia();
const keysOf = (list) => list.map(e => e.key);

describe('the filters\' model', () => {
    it('a Token is a node or a building as the mat\'s Find tells them; every entry has one chip kind', () => {
        expect(filterKindOf(book.entryOf(OAK))).toBe(FILTER.NODES);
        expect(filterKindOf(book.entryOf(IRON_VEIN))).toBe(FILTER.NODES);
        expect(filterKindOf(book.entryOf(OAK_FOREST))).toBe(FILTER.BUILDINGS);
        expect(filterKindOf(book.entryOf(HALL))).toBe(FILTER.BUILDINGS);
        expect(filterKindOf(book.entryOf(WOLF))).toBe(FILTER.ENEMIES);
        expect(filterKindOf(book.entryOf(IRON_ORE))).toBe(FILTER.ITEMS);
        expect(filterKindOf(book.entryOf(recipeKey(INGOT_RECIPE.id)))).toBe(FILTER.RECIPES);
        for (const entry of book.byKind[KIND.TOKEN]) {
            expect(filterKindOf(entry)).toBe(isNodeDef(getTokenType(entry.id)) ? FILTER.NODES : FILTER.BUILDINGS);
        }
        const total = Object.values(book.byKind).reduce((n, list) => n + list.length, 0);
        expect(FILTERS.reduce((n, f) => n + book.byFilter[f].length, 0)).toBe(total);
    });

    it('each chip alone lists only its kind, all of it', () => {
        for (const f of FILTERS) {
            const found = book.find({ kinds: [f] });
            expect(found.length).toBeGreaterThan(0);
            expect(found.every(e => filterKindOf(e) === f)).toBe(true);
            expect(found.length).toBe(book.byFilter[f].length);
        }
        expect(keysOf(book.find({ kinds: [FILTER.NODES] }))).toContain(OAK);
        expect(keysOf(book.find({ kinds: [FILTER.NODES] }))).not.toContain(OAK_FOREST);
        expect(keysOf(book.find({ kinds: [FILTER.BUILDINGS] }))).toEqual(expect.arrayContaining([OAK_FOREST, HALL]));
    });

    it('several chips list their kinds together, in chip order; none lists every kind', () => {
        const found = book.find({ kinds: [FILTER.ENEMIES, FILTER.NODES] });
        expect(found.length).toBe(book.byFilter[FILTER.NODES].length + book.byFilter[FILTER.ENEMIES].length);
        const kinds = found.map(filterKindOf);
        expect(kinds.lastIndexOf(FILTER.NODES)).toBeLessThan(kinds.indexOf(FILTER.ENEMIES));
        expect(book.find({}).length).toBe(FILTERS.reduce((n, f) => n + book.byFilter[f].length, 0));
    });

    it('the skill picker narrows each kind to what that skill gathers, makes, builds or fights', () => {
        const pick = (kinds, skill) => keysOf(book.find({ kinds, skill }));
        // Items: what the skill's work gives.
        expect(pick([FILTER.ITEMS], 'mining')).toContain(IRON_ORE);
        expect(pick([FILTER.ITEMS], 'mining')).not.toContain(OAK_WOOD);
        expect(pick([FILTER.ITEMS], 'forestry')).toContain(OAK_WOOD);
        // Nodes: the skill that works them.
        expect(pick([FILTER.NODES], 'forestry')).toContain(OAK);
        expect(pick([FILTER.NODES], 'forestry')).not.toContain(IRON_VEIN);
        expect(pick([FILTER.NODES], 'mining')).toContain(IRON_VEIN);
        // Buildings: what they work or spawn (a forest's trees).
        expect(pick([FILTER.BUILDINGS], 'forestry')).toContain(OAK_FOREST);
        expect(pick([FILTER.BUILDINGS], 'mining')).not.toContain(OAK_FOREST);
        // Enemies: their fighting style.
        expect(pick([FILTER.ENEMIES], WOLF_STYLE)).toContain(WOLF);
        for (const other of ['melee', 'ranged', 'magic', 'stealth'].filter(s => s !== WOLF_STYLE)) {
            expect(pick([FILTER.ENEMIES], other)).not.toContain(WOLF);
        }
        // Recipes: the recipe's own skill.
        expect(pick([FILTER.RECIPES], INGOT_RECIPE.skill)).toContain(recipeKey(INGOT_RECIPE.id));
        expect(pick([FILTER.RECIPES], 'cooking')).not.toContain(recipeKey(INGOT_RECIPE.id));
        // With no chip, a skill narrows every kind at once.
        const all = book.find({ skill: 'forestry' });
        expect(keysOf(all)).toEqual(expect.arrayContaining([OAK, OAK_WOOD, OAK_FOREST]));
        expect(all.every(e => book.skillsOf(e.key).has('forestry'))).toBe(true);
    });

    it('a filter that matches nothing lists nothing; search works inside the filter', () => {
        expect(book.find({ kinds: [FILTER.ENEMIES], skill: 'smithing' })).toEqual([]);
        const iron = book.find({ term: 'iron', kinds: [FILTER.ITEMS] });
        expect(keysOf(iron)).toContain(IRON_ORE);
        expect(iron.every(e => e.kind === KIND.ITEM && /\biron/i.test(e.name))).toBe(true);
        const veins = book.find({ term: 'iron', kinds: [FILTER.NODES], skill: 'mining' });
        expect(keysOf(veins)).toContain(IRON_VEIN);
        expect(veins.every(e => filterKindOf(e) === FILTER.NODES && book.skillsOf(e.key).has('mining') && /\biron/i.test(e.name))).toBe(true);
    });

    it('the picker offers only skills some entry has, in the skill list\'s order', () => {
        const skills = book.skills();
        expect(skills).toEqual(expect.arrayContaining(['mining', 'forestry', WOLF_STYLE]));
        for (const s of skills) expect(book.find({ skill: s }).length).toBeGreaterThan(0);
    });
});

describe('⭐ the filters on the opening page', () => {
    beforeEach(() => {
        GameState.initNew();
        InventoryManager.init();
        clearViewed();
    });
    afterEach(() => {
        cleanup();
        takeLookUp();
    });

    const open = () => render(React.createElement(EncyclopediaScreen, { onClose: () => {} }));
    const q = (c, sel) => c.querySelector(sel);
    const qa = (c, sel) => [...c.querySelectorAll(sel)];
    const chip = (c, kind) => q(c, `[data-codex-chip="${kind}"]`);
    const skillButton = (c, id) => q(c, `[data-codex-skill="${id}"]`);
    const rows = (c) => qa(c, '[data-codex-list] [data-codex-row]').map(r => r.getAttribute('data-codex-row'));
    const groups = (c) => qa(c, '[data-codex-list] [data-codex-group]').map(g => g.getAttribute('data-codex-group'));
    const search = (c, term) => fireEvent.change(q(c, '[data-codex-search]'), { target: { value: term } });

    it('five chips and the skill picker sit under the search, nothing listed until one is used', () => {
        const { container } = open();
        expect(qa(container, '[data-codex-opening="search"] [data-codex-chip]').map(b => b.getAttribute('data-codex-chip'))).toEqual(FILTERS);
        expect(qa(container, '[data-codex-chip]').map(b => b.textContent)).toEqual(['Items', 'Nodes', 'Buildings', 'Enemies', 'Recipes']);
        expect(qa(container, '[data-codex-skill]').map(b => b.getAttribute('data-codex-skill'))).toEqual(book.skills());
        expect(q(container, '[data-codex-list]').getAttribute('data-codex-list')).toBe('none');
        expect(rows(container)).toEqual([]);
    });

    it('⭐ a new game lists every entry: all five chips show the whole book, though nothing is collected yet', () => {
        expect(GameState.state.collection.discoveredItems).toEqual({});
        expect(GameState.state.collection.discoveredEnemies).toEqual({});
        const { container } = open();
        for (const f of FILTERS) fireEvent.click(chip(container, f));
        const all = FILTERS.flatMap(f => keysOf(book.byFilter[f]));
        expect(all.length).toBe(Object.values(book.byKind).reduce((n, list) => n + list.length, 0));
        expect(rows(container)).toEqual(all);
        expect(container.textContent).not.toContain('???');
        expect(q(container, '[data-item-unknown]')).toBeNull();
    });

    it('one chip lists its kind under its heading; clicking it again lets it go', () => {
        const { container } = open();
        fireEvent.click(chip(container, FILTER.ENEMIES));
        expect(chip(container, FILTER.ENEMIES).getAttribute('aria-pressed')).toBe('true');
        expect(q(container, '[data-codex-list]').getAttribute('data-codex-list')).toBe('filter');
        expect(groups(container)).toEqual([FILTER.ENEMIES]);
        expect(rows(container)).toEqual(keysOf(book.byFilter[FILTER.ENEMIES]));
        expect(q(container, `[data-codex-group="${FILTER.ENEMIES}"] h3`).textContent).toBe('Enemies');
        fireEvent.click(chip(container, FILTER.ENEMIES));
        expect(chip(container, FILTER.ENEMIES).getAttribute('aria-pressed')).toBe('false');
        expect(rows(container)).toEqual([]);
    });

    it('two chips and a skill: nodes and buildings of Forestry, each under its heading', () => {
        const { container } = open();
        fireEvent.click(chip(container, FILTER.BUILDINGS));
        fireEvent.click(chip(container, FILTER.NODES));
        fireEvent.click(skillButton(container, 'forestry'));
        expect(skillButton(container, 'forestry').getAttribute('aria-pressed')).toBe('true');
        expect(groups(container)).toEqual([FILTER.NODES, FILTER.BUILDINGS]);
        expect(rows(container)).toEqual(expect.arrayContaining([OAK, OAK_FOREST]));
        expect(rows(container)).not.toContain(IRON_VEIN);
        expect(rows(container)).not.toContain(OAK_WOOD);
        // A second click on the skill shows every skill again.
        fireEvent.click(skillButton(container, 'forestry'));
        expect(rows(container)).toContain(IRON_VEIN);
    });

    it('a skill alone narrows every kind; search works inside it; picking a row opens its chart', () => {
        const { container } = open();
        fireEvent.click(skillButton(container, 'mining'));
        expect(rows(container)).toEqual(expect.arrayContaining([IRON_ORE, IRON_VEIN]));
        expect(rows(container)).not.toContain(OAK);
        search(container, 'iron ore');
        expect(q(container, '[data-codex-list]').getAttribute('data-codex-list')).toBe('search');
        expect(rows(container)).toEqual(expect.arrayContaining([IRON_ORE, IRON_VEIN]));
        expect(rows(container).every(k => book.skillsOf(k).has('mining'))).toBe(true);
        fireEvent.click(q(container, `[data-codex-row="${IRON_VEIN}"]`));
        expect(q(container, '[data-encyclopedia]').getAttribute('data-codex-page')).toBe('chart');
        // Back on the opening page the filters stand as they were left.
        fireEvent.click(q(container, '[data-codex-contents] button') || q(container, '[data-codex-contents]'));
        expect(skillButton(container, 'mining').getAttribute('aria-pressed')).toBe('true');
    });

    it('filters that match nothing say so', () => {
        const { container } = open();
        fireEvent.click(chip(container, FILTER.ENEMIES));
        fireEvent.click(skillButton(container, 'smithing'));
        expect(rows(container)).toEqual([]);
        expect(q(container, '[data-codex-list]').textContent).toBe('Nothing matches these filters');
        search(container, 'zzz');
        expect(q(container, '[data-codex-list]').textContent).toBe('Nothing by that name');
    });
});
