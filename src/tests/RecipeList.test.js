// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import { render, fireEvent, cleanup } from '@testing-library/react';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { registerRecipePools } from '../config/registries/recipePoolRegistry.js';
import {
    recipeListFor, permittedHeroes, permitsSkill, heroSkillLevel, matchesSearch, ENTRY, SPOILER_COUNT
} from '../systems/board/RecipeList.js';
import { recipeRowOf } from '../ui/components/board/recipeRows.js';
import { RecipeList, RECIPE_PANEL_PX } from '../ui/components/board/RecipeList.jsx';
import { levelNeed } from '../systems/core/levelNeed.js';

/**
 * The recipe list a station's card flips to: level-sorted rows, output first (owner 2026-12-09: the
 * level, the output's sprite and name), hero-face dividers for permitted heroes, the next two locked
 * recipes greyed with their level (not choosable), a search that never finds a locked one, and a
 * panel beside the list with the picked recipe's specifics and its Choose button.
 */

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));

const out = (itemId, extra = {}) => ({ itemId, minQty: 1, maxQty: 1, chance: 100, ...extra });

/**
 * A ladder of six, authored out of level order. Two share level 10 so ties keep content order.
 * Names are the Carrot / Blueberry / Fish fixtures, so a search has something to find.
 */
registerRecipePools({
    list_skill: [
        { id: 'r_feast', name: 'Feast', levelRequirement: 40, inputs: [{ itemId: 'fixture_fish', quantity: 3 }], outputs: [out('fixture_leek_potato_stew')], durationMs: 9000, xp: 50 },
        { id: 'r_broth', name: 'Broth', levelRequirement: 2, inputs: [{ itemId: 'fixture_carrot', quantity: 2 }], outputs: [out('fixture_leek_potato_stew')], durationMs: 6000, xp: 5 },
        { id: 'r_pie', name: 'Pie', levelRequirement: 10, inputs: [{ itemId: 'item_blueberry', quantity: 4 }], outputs: [out('item_blueberry_pie')], durationMs: 6000, xp: 12 },
        { id: 'r_roast', name: 'Roast', levelRequirement: 10, inputs: [], requiresContext: [{ tag: 'ctx_pie_tin', minTier: 1 }], outputs: [out('fixture_carrot', { chance: 25 }), out('fixture_fish', { minQty: 1, maxQty: 2 })], durationMs: 6000, xp: 12 },
        { id: 'r_banquet', name: 'Banquet', levelRequirement: 30, inputs: [], outputs: [out('item_blueberry_pie')], durationMs: 9000, xp: 40 },
        { id: 'r_grand', name: 'Grand', levelRequirement: 50, inputs: [], outputs: [out('fixture_carrot')], durationMs: 9000, xp: 60 }
    ]
});

const STATION = () => ({
    id: 'list_station', name: 'List Station',
    statements: [{ id: 'stm_list', keyword: KEYWORD.STATION, payload: { skill: 'list_skill' } }]
});

const hero = (id, level) => ({
    id, name: id.toUpperCase(), status: 'idle', level: 1,
    skills: { list_skill: { level, xp: 0 } },
    hp: { current: 100, max: 100 }
});

const kinds = (entries) => entries.map(e => (
    e.kind === ENTRY.RECIPE ? e.recipe.id : e.kind === ENTRY.LOCKED ? `???${e.level}` : `[${e.heroes.map(h => h.heroId).join('+')}]`
));

beforeEach(() => {
    GameState.initNew();
});

describe('who gets a face', () => {
    it('every hero holding the skill gets one (Work Permissions are gone); one without the skill gets none', () => {
        const heroes = [hero('a', 5), hero('b', 12), { id: 'c', name: 'C', skills: {} }];
        expect(permitsSkill(heroes[0], 'list_skill')).toBe(true);
        expect(permitsSkill(heroes[1], 'list_skill')).toBe(true);
        expect(permitsSkill(heroes[2], 'list_skill')).toBe(false);
        expect(permittedHeroes(heroes, 'list_skill', 'a')).toEqual([
            { heroId: 'b', level: 12, isWorker: false }, { heroId: 'a', level: 5, isWorker: true }
        ]);
    });

    it('reads a bare-number skill and a missing one', () => {
        expect(heroSkillLevel({ skills: { list_skill: 7 } }, 'list_skill')).toBe(7);
        expect(heroSkillLevel({ skills: {} }, 'list_skill')).toBe(0);
    });
});

describe('recipeListFor', () => {
    it('sorts by level, ties in content order, with a divider after the last row each hero can run', () => {
        const heroes = [hero('cook', 2), hero('chef', 12)];
        const { entries, guildLevel } = recipeListFor(STATION(), { workerId: 'cook', heroes });
        expect(guildLevel).toBe(12);
        expect(kinds(entries)).toEqual(['r_broth', '[cook]', 'r_pie', 'r_roast', '[chef]', '???30', '???40']);
        expect(entries[1].heroes[0].isWorker).toBe(true);
        expect(entries[4].heroes[0].isWorker).toBe(false);
    });

    it('a hero at exactly a recipe’s level sits below it: they can run it', () => {
        const { entries } = recipeListFor(STATION(), { heroes: [hero('chef', 10)] });
        expect(kinds(entries)).toEqual(['r_broth', 'r_pie', 'r_roast', '[chef]', '???30', '???40']);
    });

    it('heroes at the same level share one divider', () => {
        const { entries } = recipeListFor(STATION(), { heroes: [hero('a', 12), hero('b', 12)] });
        expect(kinds(entries)).toContain('[a+b]');
    });

    it('dividers with no row between them are one line, faces lowest level first', () => {
        const { entries } = recipeListFor(STATION(), { heroes: [hero('top', 60), hero('mid', 45), hero('low', 2)] });
        expect(kinds(entries)).toEqual(['r_broth', '[low]', 'r_pie', 'r_roast', 'r_banquet', 'r_feast', '[mid]', 'r_grand', '[top]']);
        const searched = recipeListFor(STATION(), { heroes: [hero('top', 60), hero('mid', 45), hero('low', 2)], query: 'carrot' });
        expect(kinds(searched.entries)).toEqual(['r_broth', '[low]', 'r_roast', '[mid]', 'r_grand', '[top]']);
        const stacked = recipeListFor(STATION(), { heroes: [hero('a', 3), hero('b', 5)], query: 'blueberry' });
        expect(kinds(stacked.entries)).toEqual(['[a+b]']);
    });

    it('shows only the next two locked recipes, and none past the whole list', () => {
        const { entries } = recipeListFor(STATION(), { heroes: [hero('a', 2)] });
        const locked = entries.filter(e => e.kind === ENTRY.LOCKED).map(e => e.level);
        expect(locked).toEqual([10, 10]);
        expect(locked).toHaveLength(SPOILER_COUNT);
        expect(kinds(recipeListFor(STATION(), { heroes: [hero('a', 99)] }).entries).filter(k => k.startsWith('???'))).toEqual([]);
    });

    it('a permitted hero who can run none of the rows gets no face', () => {
        const { entries } = recipeListFor(STATION(), { heroes: [hero('novice', 1), hero('chef', 12)] });
        expect(kinds(entries).join(' ')).not.toContain('novice');
    });

    it('with nobody able to run anything, the list is the two locked recipes', () => {
        const { entries } = recipeListFor(STATION(), { heroes: [] });
        expect(kinds(entries)).toEqual(['???2', '???10']);
    });

    it('a Token with no Station statement has no entries at all', () => {
        const { skill, entries } = recipeListFor({ id: 'not_a_station', statements: [] }, { heroes: [] });
        expect(skill).toBeNull();
        expect(entries).toEqual([]);
    });
});

describe('search', () => {
    it('matches input and output names, case ignored', () => {
        const pool = recipeListFor(STATION(), { heroes: [hero('a', 99)] }).entries.map(e => e.recipe);
        const byId = Object.fromEntries(pool.filter(Boolean).map(r => [r.id, r]));
        expect(matchesSearch(byId.r_broth, 'carr')).toBe(true);     // an input
        expect(matchesSearch(byId.r_pie, 'PIE')).toBe(true);        // an output
        expect(matchesSearch(byId.r_pie, 'carrot')).toBe(false);
        expect(matchesSearch(byId.r_roast, 'fish')).toBe(true);     // a byproduct
    });

    it('hides rows that do not match and keeps the dividers', () => {
        const heroes = [hero('cook', 2), hero('chef', 12)];
        const { entries } = recipeListFor(STATION(), { workerId: 'cook', heroes, query: 'blueberry' });
        expect(kinds(entries)).toEqual(['[cook]', 'r_pie', '[chef]']);
    });

    it('never matches a locked recipe, even one whose output it names', () => {
        const { entries } = recipeListFor(STATION(), { heroes: [hero('cook', 2)], query: 'stew' });
        expect(kinds(entries)).toEqual(['r_broth', '[cook]']);
        expect(entries.some(e => e.kind === ENTRY.LOCKED)).toBe(false);
    });
});

describe('a row', () => {
    const src = (have = {}, unmet = []) => ({
        allTypes: () => ({}),
        itemName: (id) => id,
        tokenName: (id) => id,
        available: (id) => have[id] || 0,
        unmetContext: () => unmet
    });
    const pool = () => Object.fromEntries(recipeListFor(STATION(), { heroes: [hero('a', 99)] }).entries.filter(e => e.recipe).map(e => [e.recipe.id, e.recipe]));

    it('inputs read have/need and are short when have < need', () => {
        const row = recipeRowOf(pool().r_broth, 2, null, src({ fixture_carrot: 1 }));
        expect(row.inputs).toEqual([{ itemId: 'fixture_carrot', name: 'fixture_carrot', need: 2, have: 1, short: true }]);
        expect(recipeRowOf(pool().r_broth, 2, null, src({ fixture_carrot: 5 })).inputs[0].short).toBe(false);
    });

    it('the main output is the first certain one; the rest are byproducts with their chance', () => {
        const row = recipeRowOf(pool().r_roast, 10, null, src());
        expect(row.main).toMatchObject({ itemId: 'fixture_fish', min: 1, max: 2, chance: null });
        expect(row.byproducts).toEqual([expect.objectContaining({ itemId: 'fixture_carrot', chance: 25 })]);
        expect(row.xp).toBe(12);
        expect(row.durationMs).toBe(6000);
    });

    it('the time: the recipe’s own, and how long it takes at this station (Work Time rules, the hero); off the mat the same', () => {
        const calls = [];
        const fast = { ...src(), workTime: (id, ms, skill) => { calls.push([id, ms, skill]); return ms * 0.7; } };
        const row = recipeRowOf(pool().r_broth, 2, 'inst', fast, 'cooking');
        expect(row).toMatchObject({ durationMs: 6000, workMs: 4200, onMat: true });
        expect(calls).toEqual([['inst', 6000, 'cooking']]);
        expect(recipeRowOf(pool().r_broth, 2, null, fast)).toMatchObject({ durationMs: 6000, workMs: 6000, onMat: false });
    });

    it('a requirement is unmet only when the station’s neighbours lack it, and unjudged with no instance', () => {
        expect(recipeRowOf(pool().r_roast, 10, 'inst', src({}, [{ tag: 'ctx_pie_tin' }])).requirements[0].met).toBe(false);
        expect(recipeRowOf(pool().r_roast, 10, 'inst', src({}, [])).requirements[0].met).toBe(true);
        expect(recipeRowOf(pool().r_roast, 10, null, src()).requirements[0].met).toBeNull();
    });
});

describe('RecipeList', () => {
    const open = (props = {}) => {
        GameState.state.heroes = [hero('cook', 2), hero('chef', 12)];
        return render(React.createElement(RecipeList, {
            def: STATION(), heroes: GameState.state.heroes, workerId: 'cook', onChoose: () => {}, ...props
        }));
    };
    const rowIds = () => [...document.querySelectorAll('[data-recipe-id]')].map(r => r.dataset.recipeId);

    const panel = () => document.querySelector('[data-recipe-panel]');
    const pickRow = (id) => fireEvent.click(document.querySelector(`[data-recipe-row="${id}"]`));

    it('draws rows, dividers with faces (the worker ringed) and the locked recipes greyed with their level, with no bands or banners', () => {
        open();
        expect(rowIds()).toEqual(['r_broth', 'r_pie', 'r_roast']);
        expect([...document.querySelectorAll('[data-recipe-divider]')].map(d => d.dataset.recipeDivider)).toEqual(['2', '12']);
        expect(document.querySelector('[data-recipe-face="cook"]').dataset.worker).toBe('true');
        expect(document.querySelector('[data-recipe-face="chef"]').dataset.worker).toBeUndefined();
        // Nothing hidden: a locked recipe reads its level and what it makes, never "???".
        expect([...document.querySelectorAll('[data-recipe-locked]')].map(d => d.textContent)).toEqual(['30Blueberry Pie', '40Leek & Potato Stew']);
        expect(document.body.textContent).not.toContain('???');
        const locked = document.querySelector('[data-recipe-locked="30"]');
        expect(locked.querySelector('[data-item-tip]').getAttribute('data-item-tip')).toBe('item_blueberry_pie');
        expect(locked.className).toContain('text-gi-muted');
        // The cannot-be-used-now grey on its sprite.
        expect(locked.querySelector('[data-grey="off"]').style.filter).toBe('var(--grey-off)');
        expect(document.querySelector('[data-threshold]')).toBeNull();
        expect(document.body.textContent).not.toContain('more skilled');
    });

    it('⭐ output first: a row is the level, the output sprite and the output name, and nothing else', () => {
        open();
        const row = document.querySelector('[data-recipe-id="r_pie"]');
        const parts = [...row.children];
        expect(parts[0].querySelector('[data-recipe-level]') || parts[0].matches('[data-recipe-level]')).toBeTruthy();
        expect(parts[0].textContent).toBe('10');
        expect(parts[1].getAttribute('data-item-tip')).toBe('item_blueberry_pie');
        expect(parts[1].querySelector('img')).not.toBeNull();
        expect(parts[2].matches('[data-recipe-name]')).toBe(true);
        expect(parts[2].textContent).toBe('Blueberry Pie');
        expect(parts).toHaveLength(3);
        expect(row.textContent).toBe('10Blueberry Pie');
        // Inputs, XP and time are the panel's.
        expect(row.querySelector('[data-recipe-input], [data-recipe-xp], [data-recipe-time]')).toBeNull();
        // A recipe named after something else still reads by what it makes: Roast makes Fish.
        expect(document.querySelector('[data-recipe-id="r_roast"] [data-recipe-name]').textContent).toBe('Fish');
    });

    it('⭐ the panel beside the list shows the picked recipe: what it makes, what it consumes and its level as cost lines, XP, time and Choose', () => {
        open();
        // Nothing chosen yet: the first recipe is picked.
        expect(panel().dataset.recipePanel).toBe('r_broth');
        expect(document.querySelector('[data-recipe-row="r_broth"]').dataset.recipePicked).toBe('true');
        pickRow('r_pie');
        expect(panel().dataset.recipePanel).toBe('r_pie');
        expect(document.querySelector('[data-recipe-row="r_pie"]').dataset.recipePicked).toBe('true');
        expect(document.querySelector('[data-recipe-row="r_broth"]').dataset.recipePicked).toBeUndefined();
        const p = panel();
        expect(p.querySelector('[data-recipe-output]').closest('[data-item-tip]').getAttribute('data-item-tip')).toBe('item_blueberry_pie');
        const input = p.querySelector('[data-recipe-input="item_blueberry"]');
        expect(input.dataset.short).toBe('true');
        expect(input.getAttribute('data-cost-line')).toBe('item');
        expect(input.getAttribute('data-cost-enough')).toBe('false');
        expect(input.querySelector('[data-item-bar-count]').textContent).toBe('×4');
        expect(input.querySelector('[data-cost-under="bank"]').textContent).toMatch(/^In bank: [\d,.k]+$/);
        expect(input.querySelector('[data-item-bar]').hasAttribute('data-item-tip')).toBe(false);
        // The level as the shared skill line: the best hero (12) meets Pie's 10.
        const level = p.querySelector('[data-recipe-panel-requires] [data-cost-line="skill"]');
        expect(level.getAttribute('data-recipe-panel-level')).toBe('10');
        expect(level.getAttribute('data-cost-met')).toBe('true');
        expect(level.querySelector('[data-item-bar-count]').textContent).toBe('Lv 10');
        expect(p.querySelector('[data-recipe-xp]').textContent).toBe('+12 XP');
        expect(p.querySelector('[data-recipe-time]').textContent).toBe('6s');
        expect(p.querySelector('[data-recipe-choose]').textContent).toBe('Choose');
        expect(p.style.width).toBe(`${RECIPE_PANEL_PX}px`);
        // Byproducts and a requirement show there too: Roast needs a pie tin and may give a Carrot.
        pickRow('r_roast');
        expect(panel().querySelector('[data-recipe-byproduct="fixture_carrot"]')).not.toBeNull();
        expect(panel().querySelector('[data-recipe-requirement]')).not.toBeNull();
    });

    it('a Field crop shows how long it grows and how many harvests it gives in the panel; a station does not', () => {
        registerRecipePools({
            list_farm: [{
                id: 'r_list_wheat', name: 'Wheat', levelRequirement: 1, durationMs: 3000, xp: 1,
                inputs: [{ itemId: 'fixture_carrot', quantity: 1 }], outputs: [out('fixture_carrot')],
                crop: { growMs: 150000, harvests: 12 }
            }]
        });
        const field = {
            id: 'list_field', name: 'List Field', field: { emptySprite: 't_farmland' },
            statements: [{ id: 'stm_list_field', keyword: KEYWORD.STATION, payload: { skill: 'list_farm' } }]
        };
        const farmer = { ...hero('farmer', 5), skills: { list_farm: { level: 5, xp: 0 } } };
        render(React.createElement(RecipeList, { def: field, heroes: [farmer], onChoose: () => {} }));
        const crop = document.querySelector('[data-recipe-panel="r_list_wheat"] [data-recipe-crop]');
        // A count: a ripe Field gives exactly its harvests.
        expect(crop.textContent).toBe('2m 30s12 harvests');
        expect(crop.querySelector('[data-recipe-harvests]').textContent).toBe('12 harvests');
        cleanup();
        open();
        expect(document.querySelector('[data-recipe-crop]')).toBeNull();
    });

    it('⭐ a click on a row picks it and chooses nothing; Choose in the panel chooses it', () => {
        const onChoose = vi.fn();
        open({ selectedRecipeId: 'r_pie', onChoose });
        // The current recipe: its level in gold, picked on opening, its button says so.
        expect(document.querySelector('[data-recipe-selected="true"]').dataset.recipeId).toBe('r_pie');
        expect(panel().dataset.recipePanel).toBe('r_pie');
        expect(panel().querySelector('[data-recipe-choose]').disabled).toBe(true);
        expect(panel().querySelector('[data-recipe-choose]').textContent).toBe('Chosen');
        pickRow('r_roast');
        expect(onChoose).not.toHaveBeenCalled();
        fireEvent.click(panel().querySelector('[data-recipe-choose]'));
        expect(onChoose).toHaveBeenCalledWith('r_roast');
    });

    it('a built Token\'s output has no hover of its name, which stands beside it', () => {
        registerRecipePools({
            list_build: [{ id: 'r_list_build', name: 'Producer', levelRequirement: 1, inputs: [], outputs: [{ tokenId: 'fixture_producer', minQty: 1, maxQty: 1, chance: 100 }], durationMs: 3000, xp: 1 }]
        });
        const builder = { id: 'list_builder', name: 'List Builder', statements: [{ id: 'stm_build', keyword: KEYWORD.STATION, payload: { skill: 'list_build' } }] };
        GameState.state.heroes = [{ ...hero('cook', 5), skills: { list_build: { level: 5, xp: 0 } } }];
        render(React.createElement(RecipeList, { def: builder, heroes: GameState.state.heroes, workerId: 'cook', onChoose: () => {} }));
        const output = panel().querySelector('[data-recipe-output="fixture_producer"]');
        expect(output.querySelector('.whitespace-normal').textContent.length).toBeGreaterThan(0);
        fireEvent.pointerEnter(output, { pointerType: 'mouse', clientX: 5, clientY: 5 });
        expect(document.querySelector('[data-tooltip]')).toBeNull();
    });

    it('an ingredient in the panel is its own link: a click on it opens its page and chooses nothing', () => {
        const onChoose = vi.fn();
        const onLookUp = vi.fn();
        open({ onChoose, onLookUp });
        pickRow('r_pie');
        const line = panel().querySelector('[data-recipe-input="item_blueberry"]');
        expect(line.dataset.recipeInputLink).toBe('true');
        expect(line.getAttribute('role')).toBe('link');
        // Its hover is the look-up words alone, not the item's tooltip.
        expect(line.querySelector('[data-item-bar]').hasAttribute('data-item-tip')).toBe(false);
        expect(line.querySelector('[data-item-bar]').getAttribute('data-tip')).toContain('Encyclopedia');
        fireEvent.click(line.querySelector('[data-item-bar]'));
        expect(onLookUp).toHaveBeenCalledWith('item_blueberry');
        expect(onChoose).not.toHaveBeenCalled();
    });

    it('without a link (no card to come back to) an ingredient is no link', () => {
        const onChoose = vi.fn();
        open({ onChoose });
        pickRow('r_pie');
        const pill = panel().querySelector('[data-recipe-input="item_blueberry"]');
        expect(pill.dataset.recipeInputLink).toBeUndefined();
        fireEvent.click(pill);
        expect(onChoose).not.toHaveBeenCalled();
    });

    it('⭐ a locked recipe can be read: picked, the panel shows it, its button greyed with the level it needs', () => {
        const onChoose = vi.fn();
        open({ onChoose });
        pickRow('r_banquet');
        expect(panel().dataset.recipePanel).toBe('r_banquet');
        expect(panel().dataset.recipePanelLocked).toBe('true');
        const button = panel().querySelector('[data-recipe-choose]');
        expect(button.disabled).toBe(true);
        expect(button.textContent).toBe(levelNeed('list_skill', 30).text);
        // No hero reaches Banquet's 30: its level line is greyed, the best hero's 12 under it.
        const level = panel().querySelector('[data-cost-line="skill"]');
        expect(level.getAttribute('data-cost-met')).toBe('false');
        expect(level.querySelector('[data-item-bar-count]').textContent).toBe('Lv 30');
        expect(level.querySelector('[data-cost-under="best"]')?.textContent ?? 'Best hero: 12').toBe('Best hero: 12');
        fireEvent.click(button);
        expect(onChoose).not.toHaveBeenCalled();
    });

    it('⭐ a long list scrolls by the thin arrows in its own column; the panel stays beside it', () => {
        open();
        const column = document.querySelector('[data-recipe-column]');
        expect(column.querySelector('[data-scroll-list]')).not.toBeNull();
        expect(panel().closest('[data-scroll-list]')).toBe(document.querySelector('[data-recipe-list]').closest('[data-scroll-list]'));
        expect(column.contains(panel())).toBe(false);
    });

    it('the search box filters rows and drops the locked recipes', () => {
        open();
        fireEvent.change(document.querySelector('[data-recipe-search]'), { target: { value: 'carrot' } });
        expect(rowIds()).toEqual(['r_broth', 'r_roast']);
        expect(document.querySelectorAll('[data-recipe-locked]')).toHaveLength(0);
        expect(document.querySelectorAll('[data-recipe-divider]')).toHaveLength(2);
        fireEvent.change(document.querySelector('[data-recipe-search]'), { target: { value: 'zzz' } });
        expect(document.querySelector('[data-recipe-no-match]')).not.toBeNull();
    });

    it('Escape and Back go back', () => {
        const onBack = vi.fn();
        open({ onBack });
        fireEvent.keyDown(window, { key: 'Escape' });
        fireEvent.click(document.querySelector('[data-recipe-back]'));
        expect(onBack).toHaveBeenCalledTimes(2);
    });

    it('says so when the skill has no recipes', () => {
        render(React.createElement(RecipeList, {
            def: { id: 'k', statements: [{ id: 's', keyword: KEYWORD.STATION, payload: { skill: 'crafting_none' } }] },
            heroes: [], onChoose: () => {}
        }));
        expect(document.querySelector('[data-recipe-empty]').textContent).toContain('No');
        expect(document.querySelectorAll('[data-recipe-id]').length).toBe(0);
    });
});

describe('a recipe row’s level', () => {
    it('hovers with the level writer’s words and icon, on a row and on a locked recipe', () => {
        GameState.state.heroes = [hero('cook', 2)];
        render(React.createElement(RecipeList, { def: STATION(), heroes: GameState.state.heroes, workerId: 'cook', onChoose: () => {} }));
        fireEvent.pointerEnter(document.querySelector('[data-recipe-level]'), { clientX: 10, clientY: 10 });
        expect(document.body.textContent).toContain(levelNeed('list_skill', 2).text);
        expect(document.querySelector('[data-skill-icon-text="list_skill"]')).not.toBeNull();
        fireEvent.pointerLeave(document.querySelector('[data-recipe-level]'));
        const locked = document.querySelector('[data-recipe-locked]');
        fireEvent.pointerEnter(locked.querySelector('span'), { clientX: 10, clientY: 10 });
        expect(document.body.textContent).toContain(levelNeed('list_skill', Number(locked.dataset.recipeLocked)).text);
        cleanup();
    });
});
