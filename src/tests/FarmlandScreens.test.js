// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import './fixtures/testTokens.js';
import {
    FARMLAND, FIELD, BUSH, PATCH, ORCHARD, GROVE, TREE, WHEAT_SEED, BERRY_SEED,
    PLANT_FIELD, PLANT_BUSH, PLANT_PATCH, PLANT_ORCHARD, PLANT_GROVE, GROW_MS
} from './fixtures/farmland.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as Flags from '../systems/board/Flags.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as TimedChanges from '../systems/board/TimedChanges.js';
import * as Demolition from '../systems/board/Demolition.js';
import * as Planting from '../systems/board/Planting.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS, ALERT } from '../systems/board/boardEvents.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { registerRecipePools, getRecipe } from '../config/registries/recipePoolRegistry.js';
import { plantTermsOf } from '../config/registries/tokenConstants.js';
import { TokenCard } from '../ui/components/board/TokenCard.jsx';
import { tokenCardModel, CARD_BLOCK } from '../ui/components/board/tokenCard.js';
import { timerLines, TIMER_KIND } from '../ui/components/board/tokenTimers.js';
import { nodeWaitOf } from '../ui/components/board/nodeCountdown.js';
import { plantingGroupsOf, plantGroupOf, PLANT_GROUP } from '../ui/components/board/plantingList.js';
import { tokenDetailOf, PLANT_GROWING_SPRITE } from '../ui/components/board/useTokenDetail.js';
import { pickWordsOf } from '../ui/components/board/hoverMoment.js';
import { problemText } from '../ui/components/board/problemMark.js';
import { recordGrown, takeGrown, watchGrown, resetGrown } from '../ui/components/board/fx/grownPop.js';
import { requestClearAsk } from '../ui/components/board/clearAsk.js';
import { getTokenType } from '../config/registries/tokenRegistry.js';
import { placeAt, clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => import('./fixtures/mocks/notificationSystem.js'));
vi.mock('../systems/progression/RegistryManager.js', () => import('./fixtures/mocks/registryManager.js'));

/**
 * ⭐ What the player sees of Farmland (brief 1260, F2): the planting list in three groups, each row's
 * seeds, growing time and why it cannot be picked; the growing countdown on the mat and the card;
 * the pop as it grows; empty Farmland waiting for a pick; a Field on Farmland saying it turns back;
 * demolishing growing Farmland asking first and naming its seeds. Fixture content (`fixtures/farmland.js`).
 */

const AT = { x: 800, y: 500 };
const h = React.createElement;

function hero(id, skills) {
    return {
        id, name: id, status: 'idle', level: 10, hp: { current: 100, max: 100 },
        skills: Object.fromEntries(Object.entries(skills).map(([skill, level]) => [skill, { level, xp: 0 }]))
    };
}

function farmland(at = AT, typeId = FARMLAND) {
    const token = placeAt(typeId, at.x, at.y);
    TileModifiers.rebuildAround([at]);
    return token;
}

function seedsFor(recipeId) {
    for (const { itemId, quantity } of plantTermsOf(getRecipe(recipeId)).seeds) InventoryManager.addItem(itemId, quantity);
}

function planted(recipeId, at = AT) {
    const land = farmland(at);
    seedsFor(recipeId);
    expect(Planting.plant(land, recipeId)).toEqual({ success: true });
    return BoardState.getTokenById(land.id);
}

/** The Token standing at a point (a transform keeps its point). */
function tokenAt(at = AT) {
    return BoardState.tokens().find(t => Math.abs(t.x - at.x) < 1 && Math.abs(t.y - at.y) < 1) || null;
}

function grow(ms) {
    for (let t = 0; t < ms; t += 100) TimedChanges.tick(100);
}

const blockOf = (model, id) => model.blocks.find(b => b.id === id) || null;

// Only berries grow on this one: the list leaves out the groups it has nothing for.
registerTokenTypes({
    fl_berry_patch_land: {
        id: 'fl_berry_patch_land', name: 'FL Berry Land', tokenType: 'station', rarity: 'common', theme: 'fixture', tier: 1, size: 1,
        uses: null, sprite: 't_farmland', requiresHero: true, config: null, foundation: { kind: 'fl_berryland', skill: 'construction' }
    }
});
registerRecipePools({
    farming: [{
        id: 'fl_plant_berry_only', name: 'fl_plant_berry_only', skill: 'farming', levelRequirement: 1, foundationKinds: ['fl_berryland'],
        plant: { growMs: 20_000 }, inputs: [{ itemId: BERRY_SEED, quantity: 1 }], outputs: [{ tokenId: BUSH, chance: 100, minQty: 1, maxQty: 1 }],
        durationMs: 0, xp: 0, requiresContext: []
    }]
}, { takeOver: false });

beforeAll(() => { Flags.init(); TimedChanges.init(); });
afterAll(() => Flags.teardown());
afterEach(() => { cleanup(); resetGrown(); EventBus.setQuiet(false); });
beforeEach(() => {
    vi.clearAllMocks();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    clearMat();
    GameState.state.heroes = [hero('h_farm', { farming: 2, forestry: 1, construction: 5 })];
});

describe('the planting list: three groups by what each grows into', () => {
    it('a Field goes back to its Farmland, a spawner is an Orchard or Forest, anything else a Bush', () => {
        expect(plantGroupOf(getTokenType(FIELD))).toBe(PLANT_GROUP.FIELD);
        expect(plantGroupOf(getTokenType(PATCH))).toBe(PLANT_GROUP.FIELD);
        expect(plantGroupOf(getTokenType(BUSH))).toBe(PLANT_GROUP.BUSH);
        expect(plantGroupOf(getTokenType(ORCHARD))).toBe(PLANT_GROUP.ORCHARD);
        expect(plantGroupOf(getTokenType(GROVE))).toBe(PLANT_GROUP.ORCHARD);
    });

    it('Fields, then Bushes, then Orchards and Forests, each by level; Construction builds are not offered', () => {
        const land = farmland();
        const groups = plantingGroupsOf(getTokenType(FARMLAND), land.id);
        expect(groups.map(g => g.label)).toEqual(['Fields', 'Bushes', 'Orchards and Forests']);
        expect(groups.map(g => g.rows.map(r => r.id))).toEqual([
            [PLANT_PATCH, PLANT_FIELD], [PLANT_BUSH], [PLANT_GROVE, PLANT_ORCHARD]
        ]);
    });

    it('a group with nothing in it is not shown', () => {
        const land = farmland(AT, 'fl_berry_patch_land');
        const groups = plantingGroupsOf(getTokenType('fl_berry_patch_land'), land.id);
        expect(groups.map(g => g.group)).toEqual([PLANT_GROUP.BUSH]);
    });

    it('a row shows its seeds and its growing time; short of seeds, it names each and how many', () => {
        const land = farmland();
        InventoryManager.addItem(WHEAT_SEED, 1);
        const field = plantingGroupsOf(getTokenType(FARMLAND), land.id)[0].rows.find(r => r.id === PLANT_FIELD);
        expect(field).toMatchObject({ typeId: FIELD, name: 'FL Wheat Field', level: 2, skill: 'farming', growMs: GROW_MS[PLANT_FIELD] });
        expect(field.seeds).toEqual([{ itemId: WHEAT_SEED, name: 'FL Wheat Seed', need: 2, have: 1, short: true }]);
        expect(field.refusal).toEqual({ code: Planting.REFUSAL.SEEDS, text: 'Short of 1 FL Wheat Seed' });

        InventoryManager.addItem(WHEAT_SEED, 1);
        const ready = plantingGroupsOf(getTokenType(FARMLAND), land.id)[0].rows.find(r => r.id === PLANT_FIELD);
        expect(ready.refusal).toBeNull();
        expect(ready.seeds[0].short).toBe(false);
    });

    it('a row above the guild\'s level names the skill and level it needs', () => {
        const land = farmland();
        InventoryManager.addItem('fixture_fl_apple_seed', 1);
        const orchard = plantingGroupsOf(getTokenType(FARMLAND), land.id)[2].rows.find(r => r.id === PLANT_ORCHARD);
        expect(orchard.refusal.code).toBe(Planting.REFUSAL.LEVEL);
        expect(orchard.refusal.text).toMatch(/Farming 3/);
        expect(orchard.refusal.icons.length).toBe(1);
    });

    it('the growing time is the one on this Farmland, Grow Time in reach counted', () => {
        const land = farmland();
        placeAt('fl_well', AT.x + 60, AT.y);
        TileModifiers.rebuildAround([AT, { x: AT.x + 60, y: AT.y }]);
        const field = plantingGroupsOf(getTokenType(FARMLAND), land.id)[0].rows.find(r => r.id === PLANT_FIELD);
        expect(field.baseGrowMs).toBe(GROW_MS[PLANT_FIELD]);
        expect(field.growMs).toBe(TileModifiers.growTimeOf(land, GROW_MS[PLANT_FIELD], 'farming'));
        expect(field.growMs).toBeLessThan(GROW_MS[PLANT_FIELD]);
    });

    it('a search keeps the rows whose seeds or Token match', () => {
        const land = farmland();
        const groups = plantingGroupsOf(getTokenType(FARMLAND), land.id, { query: 'berry' });
        expect(groups.map(g => g.rows.map(r => r.id))).toEqual([[PLANT_BUSH]]);
    });
});

describe('the card: empty, growing, grown', () => {
    it('empty Farmland: its choice asks what to plant, and nothing asks for a hero or Construction', () => {
        const land = farmland();
        const model = tokenCardModel(FARMLAND, land.id);
        expect(blockOf(model, CARD_BLOCK.WORK)).toBeNull();
        expect(blockOf(model, CARD_BLOCK.CYCLE)).toBeNull();
        const choice = blockOf(model, CARD_BLOCK.RECIPE);
        expect(choice).toMatchObject({ planting: true, heading: 'Planted', recipeName: null, needs: [], tools: [], makes: [] });
        expect(choice.change).toEqual({ label: 'Choose what to plant', chosen: false, empty: 'Nothing planted' });
    });

    it('empty Farmland waits for a pick on the mat as anything with a choice does, in its own words', () => {
        const land = farmland();
        const detail = tokenDetailOf(land.id, getTokenType(FARMLAND));
        expect(detail).toMatchObject({ isFoundation: true, isPlanting: true, recipe: null });
        expect(pickWordsOf({ isFoundation: true, isPlanting: true })).toBe('Pick What to Plant');
        expect(problemText({ kind: ALERT.CHOOSE_BUILD }, land.id)).toBe('Choose what to plant');
    });

    it('growing: the shared Growing picture, the countdown on the mat and on the card, no Change', () => {
        const land = planted(PLANT_FIELD);
        grow(10_000);
        const detail = tokenDetailOf(land.id, getTokenType(FARMLAND));
        expect(detail.stateSprite).toBe(PLANT_GROWING_SPRITE);
        expect(detail.recipe?.id).toBe(PLANT_FIELD);

        const wait = nodeWaitOf(BoardState.getTokenById(land.id));
        expect(wait).toEqual({ kind: TIMER_KIND.PLANT, inMs: GROW_MS[PLANT_FIELD] - 10_000, totalMs: GROW_MS[PLANT_FIELD] });

        const model = tokenCardModel(FARMLAND, land.id);
        const strip = blockOf(model, CARD_BLOCK.STATUS).strips.find(s => s.kind === TIMER_KIND.PLANT);
        expect(strip).toMatchObject({ line: 'Growing into a FL Wheat Field', time: '20s', state: 'running' });
        expect(strip.tip).toMatch(/Planted with 2 FL Wheat Seed/);
        const choice = blockOf(model, CARD_BLOCK.RECIPE);
        expect(choice).toMatchObject({ planting: true, recipeId: PLANT_FIELD, out: { typeId: FIELD }, change: null });
    });

    it('a Field on Farmland says it turns back into it after its last harvest, never that it recharges', () => {
        planted(PLANT_FIELD);
        grow(GROW_MS[PLANT_FIELD] + 200);
        const field = tokenAt();
        expect(field.typeId).toBe(FIELD);
        const lines = blockOf(tokenCardModel(FIELD, field.id), CARD_BLOCK.LIFECYCLE).lines;
        expect(lines).toContainEqual(expect.objectContaining({ label: 'Turns back into', text: 'FL Farmland' }));
        expect(lines.some(l => /echarge/.test(`${l.label} ${l.tip}`))).toBe(false);

        // A wild one, standing on no Farmland, recharges where it stands as before.
        const wild = placeAt(FIELD, AT.x + 300, AT.y);
        const wildLines = blockOf(tokenCardModel(FIELD, wild.id), CARD_BLOCK.LIFECYCLE).lines;
        expect(wildLines.map(l => l.label)).toContain('Recharges after');
        expect(wildLines.map(l => l.label)).not.toContain('Turns back into');
    });

    it('demolishing says what it does: empties growing Farmland, gives back the Farmland, or takes it away', () => {
        const land = planted(PLANT_FIELD);
        Demolition.mark(land.id);
        expect(timerLines(BoardState.getTokenById(land.id))[0].tip).toMatch(/seeds will be lost/);

        planted(PLANT_BUSH, { x: AT.x + 300, y: AT.y });
        grow(GROW_MS[PLANT_BUSH] + 200);
        const bush = tokenAt({ x: AT.x + 300, y: AT.y });
        expect(bush.typeId).toBe(BUSH);
        Demolition.mark(bush.id);
        expect(timerLines(BoardState.getTokenById(bush.id))[0].tip).toMatch(/turns back into FL Farmland/);

        const tree = placeAt(TREE, AT.x, AT.y + 300);
        Demolition.mark(tree.id);
        expect(timerLines(BoardState.getTokenById(tree.id))[0].tip).toBe('Marked for demolition: waiting for a hero with Construction');
    });
});

describe('the card on the mat: picking and demolishing', () => {
    const mount = (el) => render(h(DndContext, null, el));

    it('opens on the planting list; a row short of seeds cannot be planted; Plant takes the seeds and it grows', () => {
        const land = farmland();
        const { container, rerender } = mount(h(TokenCard, { typeId: FARMLAND, instanceId: land.id, onClose: () => {} }));
        expect(container.querySelector('[data-planting-list]')).not.toBeNull();
        expect([...container.querySelectorAll('[data-planting-group]')].map(el => el.getAttribute('data-planting-group')))
            .toEqual(['field', 'bush', 'orchard']);
        // Nothing hires a hero: no level cell, no Construction anywhere on the card.
        expect(container.textContent).not.toMatch(/Construction/);

        fireEvent.click(container.querySelector(`[data-planting-row="${PLANT_FIELD}"]`));
        const plant = container.querySelector(`[data-planting-plant="${PLANT_FIELD}"]`);
        expect(plant.disabled).toBe(true);
        expect(plant.textContent).toBe('Short of 2 FL Wheat Seed');

        InventoryManager.addItem(WHEAT_SEED, 2);
        rerender(h(DndContext, null, h(TokenCard, { typeId: FARMLAND, instanceId: land.id, onClose: () => {} })));
        const ready = container.querySelector(`[data-planting-plant="${PLANT_FIELD}"]`);
        expect(ready.disabled).toBe(false);
        act(() => { fireEvent.click(ready); });
        expect(InventoryManager.getItemCount(WHEAT_SEED)).toBe(0);
        expect(Planting.isGrowing(BoardState.getTokenById(land.id))).toBe(true);
        expect(container.querySelector('[data-planting-list]')).toBeNull();
        expect(container.querySelector('[data-card-strip="plant"]')).not.toBeNull();
        expect(container.querySelector('[data-card-change-recipe]')).toBeNull();
    });

    it('Demolish on growing Farmland asks first, naming its seeds; Keep leaves it, Demolish marks it', () => {
        const land = planted(PLANT_FIELD);
        const { container } = mount(h(TokenCard, { typeId: FARMLAND, instanceId: land.id, onClose: () => {} }));
        const bomb = container.querySelector('[data-demolish="mark"]');
        expect(bomb.getAttribute('aria-label')).toBe('Demolish: empties it, and the seeds planted in it are lost');
        fireEvent.click(bomb);
        expect(Demolition.isMarked(BoardState.getTokenById(land.id))).toBe(false);
        expect(container.querySelector('[data-clear-ask]').textContent).toMatch(/Demolish FL Farmland\? The 2 FL Wheat Seed planted in it will be lost\./);

        fireEvent.click(container.querySelector('[data-clear-keep]'));
        expect(container.querySelector('[data-clear-ask]')).toBeNull();
        expect(Demolition.isMarked(BoardState.getTokenById(land.id))).toBe(false);

        fireEvent.click(container.querySelector('[data-demolish="mark"]'));
        act(() => { fireEvent.click(container.querySelector('[data-clear-confirm]')); });
        expect(Demolition.isMarked(BoardState.getTokenById(land.id))).toBe(true);
    });

    it('Demolish mode\'s ask opens the card on the question', () => {
        const land = planted(PLANT_FIELD);
        requestClearAsk(land.id);
        const { container } = mount(h(TokenCard, { typeId: FARMLAND, instanceId: land.id, onClose: () => {} }));
        expect(container.querySelector('[data-clear-ask]')).not.toBeNull();
    });

    it('empty Farmland is demolished at once, as before: nothing to lose', () => {
        const land = farmland();
        const { container } = mount(h(TokenCard, { typeId: FARMLAND, instanceId: land.id, onClose: () => {} }));
        fireEvent.click(container.querySelector('[data-recipe-back]'));
        act(() => { fireEvent.click(container.querySelector('[data-demolish="mark"]')); });
        expect(container.querySelector('[data-clear-ask]')).toBeNull();
        expect(Demolition.isMarked(BoardState.getTokenById(land.id))).toBe(true);
    });
});

describe('becoming: the pop as it grows', () => {
    it('a Token grown out of Farmland pops once as it mounts; a Sapling growing, or a rule, does not', () => {
        recordGrown({ instanceId: 'a', cause: 'grow', fromTypeId: FARMLAND });
        recordGrown({ instanceId: 'b', cause: 'grow', fromTypeId: TREE });
        recordGrown({ instanceId: 'c', cause: 'rule', fromTypeId: FARMLAND });
        expect(takeGrown('a')).toBe(true);
        expect(takeGrown('a')).toBe(false);
        expect(takeGrown('b')).toBe(false);
        expect(takeGrown('c')).toBe(false);
    });

    it('one nobody drew soon is forgotten', () => {
        recordGrown({ instanceId: 'a', cause: 'grow', fromTypeId: FARMLAND }, 1000);
        expect(takeGrown('a', 1000 + 5000)).toBe(false);
    });

    it('heard live as Farmland grows; nothing for what grew during a catch-up (time away)', () => {
        const off = watchGrown();
        try {
            planted(PLANT_BUSH);
            grow(GROW_MS[PLANT_BUSH] + 200);
            expect(takeGrown(tokenAt().id)).toBe(true);

            const away = { x: AT.x + 300, y: AT.y };
            planted(PLANT_BUSH, away);
            EventBus.setQuiet(true);
            grow(GROW_MS[PLANT_BUSH] + 200);
            EventBus.setQuiet(false);
            expect(tokenAt(away).typeId).toBe(BUSH);
            expect(takeGrown(tokenAt(away).id)).toBe(false);
        } finally {
            off();
        }
    });

    it('the transform says cause grow from the Farmland', () => {
        const seen = [];
        const off = EventBus.subscribe(BOARD_EVENTS.TOKEN_TRANSFORMED, (p) => seen.push(p));
        GameState.state.heroes = [hero('h_farm', { farming: 3 })];
        planted(PLANT_ORCHARD);
        grow(GROW_MS[PLANT_ORCHARD] + 200);
        off();
        expect(seen).toContainEqual(expect.objectContaining({ cause: 'grow', fromTypeId: FARMLAND, typeId: ORCHARD }));
    });
});
