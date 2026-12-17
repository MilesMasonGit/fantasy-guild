// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { GameState } from '../state/GameState.js';
import * as Flags from '../systems/board/Flags.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as SpawnerSystem from '../systems/board/SpawnerSystem.js';
import * as StationRecipe from '../systems/board/StationRecipe.js';
import * as Fields from '../systems/board/Fields.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { getTokenType, getAllTokenTypes, registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { registerRecipePools } from '../config/registries/recipePoolRegistry.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { enemyProfileOf } from '../config/registries/enemyProfile.js';
import { campOf } from '../config/registries/tokenConstants.js';
import { resetMatTuning } from '../config/matTuning.js';
import { matW, matH } from '../config/matGeometry.js';
import { DeckDndProvider } from '../ui/dnd/DndKit.jsx';
import { MatFitProvider } from '../ui/components/board/MatFitContext.jsx';
import { MatBoard } from '../ui/components/board/MatBoard.jsx';
import { HOVER_REST_MS, RING_REST_MS } from '../ui/components/board/hoverRest.js';
import { tokenCardModel, CARD_BLOCK } from '../ui/components/board/tokenCard.js';
import { tokenDetailOf } from '../ui/components/board/useTokenDetail.js';
import { gearStateOf } from '../ui/components/board/centreAlert.js';
import {
    byLikelihood, mostLikelyDrop, showsNoDrop, dropBubbleOf, LIVE_DROP_READERS
} from '../ui/components/board/dropBubble.js';
import { placeAt, clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => import('./fixtures/mocks/notificationSystem.js'));
vi.mock('../systems/progression/RegistryManager.js', () => import('./fixtures/mocks/registryManager.js'));

/**
 * ⭐ **The drop bubble** (brief 970 P3, concept_polish_pass §1): every Token that drops items
 * shows the one item it most likely drops in its hover frame, under its badges; none at rest or on
 * a sweep, none on a camp, a spawner or an enemy. The bubble is always the top Loot row of the
 * Token's card: both read the drops most likely first.
 */

const out = (itemId, chance, extra = {}) => ({ itemId, chance, minQty: 1, maxQty: 1, ...extra });

// A Field that grows its own crop: the content's while it has one, else this fixture beside the
// shipped Farming recipes (once Farmland plants, the content has no Field).
if (!Object.values(getAllTokenTypes()).some(d => Fields.isField(d))) {
    registerTokenTypes({
        fixture_db_field: {
            id: 'fixture_db_field', name: 'Fixture Field', tokenType: 'station', rarity: 'common', theme: 'fixture',
            uses: null, size: 1, sprite: 't_farmland', requiresHero: true, field: { emptySprite: 't_farmland' },
            config: { skill: 'farming', skillRequired: 1, cycleTimeMs: 3000, xp: 1, inputs: [], outputs: [] },
            statements: [{ id: 'stm_fixture_db_field_works', keyword: KEYWORD.STATION, payload: { skill: 'farming', stationKind: 'field' } }]
        }
    });
    registerRecipePools({
        farming: [{
            id: 'fixture_db_recipe_crop', name: 'Fixture Crop', levelRequirement: 1, durationMs: 3000, xp: 1, stationKinds: ['field'],
            inputs: [{ itemId: 'item_wheat_seed', quantity: 1 }], outputs: [out('item_wheat', 100, { maxQty: 2 }), out('item_wheat_seed', 40)],
            crop: { growMs: 60000, harvests: 3 }
        }]
    }, { takeOver: false });
}

describe('the rule, pure', () => {
    it('⭐ most likely is the chance; a tie goes to the anchored output, then the authored order', () => {
        expect(mostLikelyDrop([out('seed', 20), out('log', 100), out('nest', 3)])).toBe('log');
        expect(mostLikelyDrop([out('a', 50), out('b', 50, { anchor: true })])).toBe('b');
        expect(mostLikelyDrop([out('a', 10), out('b', 10), out('c', 10)])).toBe('a');
        expect(byLikelihood([out('a', 10), out('b', 60), out('c', 60, { anchor: true })]).map(o => o.itemId)).toEqual(['c', 'b', 'a']);
    });

    it('quantity never counts: a sure drop of 1 beats a 20 % drop of 5', () => {
        expect(mostLikelyDrop([out('seed', 20, { minQty: 5, maxQty: 5 }), out('log', 100)])).toBe('log');
    });

    it('items only: a Token output (a building) and a currency never show; nothing that cannot drop', () => {
        expect(mostLikelyDrop([{ tokenId: 'token_x', chance: 100 }])).toBeNull();
        expect(mostLikelyDrop([{ itemId: 'coins', currency: true, chance: 100 }, out('ore', 40)])).toBe('ore');
        expect(mostLikelyDrop([out('ore', 0)])).toBeNull();
        expect(mostLikelyDrop(null)).toBeNull();
    });

    it('a water: the heaviest catch for the hero on it, as the engine weighs it; nobody on it, the first pool that bites in card order', () => {
        const def = Object.values(getAllTokenTypes()).find(d => Fishing(d));
        expect(def).toBeTruthy();
        const pools = [
            { tool: 'fishing_rod', bait: null, catches: [{ itemId: 'never', weight: 9 }] },
            { tool: 'fishing_trap', bait: null, catches: [{ itemId: 'shrimp', weight: 1 }] },
            { tool: 'fishing_rod', bait: 'bait', catches: [{ itemId: 'salmon', weight: 40 }, { itemId: 'anchovy', weight: 50 }] }
        ];
        const readers = {
            ...LIVE_DROP_READERS,
            instanceOf: () => ({ id: 'w', typeId: def.id }),
            workerOf: () => null,
            poolsHere: () => pools
        };
        // The rod's group comes first on the card: its baited pool bites, the plain one never does.
        expect(dropBubbleOf('w', def.id, null, readers)).toBe('anchovy');
        const plan = { catches: [{ itemId: 'trout', weight: 60 }, { itemId: 'tuna', weight: 35 }] };
        const worked = { ...readers, workerOf: () => 'hero', fishingOf: () => plan, catchWeight: (_, id, w) => (id === 'tuna' ? w * 3 : w) };
        expect(dropBubbleOf('w', def.id, null, worked)).toBe('tuna');
        // A hero whose hands catch nothing here: as if nobody were on it.
        expect(dropBubbleOf('w', def.id, null, { ...worked, fishingOf: () => null })).toBe('anchovy');
    });

    it('⭐ never on an enemy, a spawner, a camp, a Foundation, a Hideout or a Laboratory', () => {
        const all = Object.values(getAllTokenTypes());
        const kinds = [
            all.find(d => enemyProfileOf(d)), all.find(d => d.spawner), all.find(d => campOf(d)), all.find(d => d.foundation)
        ];
        for (const def of kinds) {
            expect(def).toBeTruthy();
            expect(showsNoDrop(def)).toBe(true);
        }
        // Even one authored with drops.
        expect(showsNoDrop({ id: 'x', spawner: { spawns: [] }, config: { outputs: [out('a', 100)] } })).toBe(true);
    });
});

/** A water: the card's catch block exists only for one. */
function Fishing(def) {
    return Array.isArray(def?.catchPools) && def.catchPools.length > 0;
}

/** The gear as `MatToken` builds it from the Token's details. */
function gearOf(instance) {
    const detail = tokenDetailOf(instance.id, getTokenType(instance.typeId)) || {};
    const state = gearStateOf(detail);
    return state.show ? {
        show: true, pulsing: state.pulsing, recipe: detail.recipe, isFoundation: !!detail.isFoundation,
        isField: !!detail.isField, isHideout: !!detail.isHideout, isLaboratory: !!detail.isLaboratory
    } : null;
}

/** The card's top row of what the Token drops: its Loot's first row, or a water's first catch as it lists them. */
function cardTopOf(instance) {
    const model = tokenCardModel(instance.typeId, instance.id);
    const recipe = model?.blocks.find(b => b.id === CARD_BLOCK.RECIPE);
    if (!recipe) return null;
    if (recipe.catches) {
        const { setup, groups } = recipe.catches;
        if (setup) return setup.catches[0]?.itemId ?? null;
        for (const group of groups) {
            for (const pool of group.pools) {
                if (pool.bait || group.tool === 'fishing_trap') return pool.catches[0]?.itemId ?? null;
            }
        }
        return null;
    }
    return recipe.makes[0]?.itemId ?? null;
}

/** A station with its first recipe chosen; a Field with its first crop, if it has no pick yet. */
function chooseFirst(instance) {
    const def = getTokenType(instance.typeId);
    if (def?.foundation) return;
    const pool = StationRecipe.poolFor(def);
    if (!pool.length) return;
    if (Fields.isField(def)) {
        if (!Fields.pickOf(instance, def)) instance.selectedRecipeId = pool[0].id;
        return;
    }
    if (!StationRecipe.selectedRecipe(instance, def)) StationRecipe.setSelectedRecipe(instance, pool[0].id, def);
}

beforeAll(() => Flags.init());
afterAll(() => { Flags.teardown(); resetMatTuning(); });
beforeEach(() => {
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    SpawnerSystem.resetAlerts();
    GameState.state.heroes = [];
    clearMat();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('⭐ the bubble is the card’s top Loot row, for every Token in the game', () => {
    it('⭐ each content Token: the bubble equals its card’s first Loot row (or first catch); none on camps, spawners, enemies', () => {
        let producers = 0;
        for (const def of Object.values(getAllTokenTypes())) {
            clearMat();
            const instance = placeAt(def.id, 600, 500);
            chooseFirst(instance);
            const bubble = dropBubbleOf(instance.id, def.id, gearOf(instance));
            if (enemyProfileOf(def) || def.spawner || campOf(def)) {
                expect(bubble, def.id).toBeNull();
                continue;
            }
            // A Foundation's build and a Hideout's takings are not drops; their cards say what they do.
            const top = showsNoDrop(def) ? null : cardTopOf(instance);
            expect(bubble, def.id).toBe(top);
            if (bubble) producers++;
        }
        // The rule ran over real producers, not an empty catalogue.
        expect(producers).toBeGreaterThan(20);
    });
});

describe('⭐ on the mat: in a bubble on hover, nothing on a sweep', () => {
    const h = React.createElement;
    const overlay = (c, id) => c.querySelector(`[data-token-overlay="${id}"]`);
    const dropIn = (c, id) => overlay(c, id).querySelector(`[data-token-speech="${id}"] [data-drop-bubble]`);
    const later = (ms) => act(() => { vi.advanceTimersByTime(ms); });

    function mount() {
        const view = render(h(DeckDndProvider, null, h(MatFitProvider, { value: 1 }, h(MatBoard))));
        const root = view.container.querySelector('[data-mat-board]');
        root.getBoundingClientRect = () => ({ left: 0, top: 0, width: matW(), height: matH(), right: matW(), bottom: matH(), x: 0, y: 0 });
        return { ...view, root };
    }
    const pointAt = (root, t) => fireEvent.pointerMove(root, { clientX: t.x, clientY: t.y });
    const away = (root) => fireEvent.pointerMove(root, { clientX: 5, clientY: 5 });

    /** A real Token of each producing kind, found by what it is rather than by name. */
    function producersOnMat() {
        const all = Object.values(getAllTokenTypes());
        const node = (re) => all.find(d => re.test(d.id) && mostLikelyDrop(d.config?.outputs) && !showsNoDrop(d));
        const picks = {
            vein: node(/_vein$/),
            tree: node(/_tree$/),
            bush: node(/_bush$/),
            field: all.find(d => Fields.isField(d) && StationRecipe.poolFor(d).length),
            spot: all.find(d => Fishing(d) && !showsNoDrop(d)),
            station: all.find(d => !d.foundation && !Fields.isField(d) && !showsNoDrop(d) && !Fishing(d)
                && StationRecipe.poolFor(d).some(r => mostLikelyDrop(r.outputs)))
        };
        let x = 300;
        const placed = {};
        for (const [kind, def] of Object.entries(picks)) {
            expect(def, kind).toBeTruthy();
            const t = placeAt(def.id, x, 500);
            if (kind === 'station') StationRecipe.setSelectedRecipe(t, StationRecipe.poolFor(def).find(r => mostLikelyDrop(r.outputs)).id, def);
            else chooseFirst(t);
            placed[kind] = t;
            x += 220;
        }
        return placed;
    }

    it('⭐ a vein, a tree, a bush, a Field with a crop, a fishing spot and a station with a recipe: their most likely drop, the card’s top row', () => {
        vi.useFakeTimers();
        const placed = producersOnMat();
        const { container, root } = mount();
        for (const [kind, t] of Object.entries(placed)) {
            expect(dropIn(container, t.id), `${kind} at rest`).toBeNull();
            pointAt(root, t);
            later(HOVER_REST_MS + RING_REST_MS);
            const drop = dropIn(container, t.id);
            expect(drop, kind).not.toBeNull();
            const id = drop.getAttribute('data-drop-bubble');
            expect(id, kind).toBe(cardTopOf(t));
            // One sprite.
            expect(drop.querySelectorAll('[data-bubble-sprite]'), kind).toHaveLength(1);
            expect(drop.querySelector(`[data-bubble-sprite="${id}"]`), kind).not.toBeNull();
            away(root);
            later(HOVER_REST_MS + RING_REST_MS);
            expect(dropIn(container, t.id), `${kind} after`).toBeNull();
        }
    });

    it('⭐ a quick sweep across a producer shows no bubble', () => {
        vi.useFakeTimers();
        const placed = producersOnMat();
        const { container, root } = mount();
        for (const t of Object.values(placed)) {
            pointAt(root, t);
            later(HOVER_REST_MS / 4);
            away(root);
            later(HOVER_REST_MS * 2);
            expect(container.querySelector('[data-drop-bubble]')).toBeNull();
        }
    });

    it('⭐ a camp, a spawner and an enemy: rested on, no bubble', () => {
        vi.useFakeTimers();
        const all = Object.values(getAllTokenTypes());
        const picks = [all.find(d => campOf(d)), all.find(d => d.spawner), all.find(d => enemyProfileOf(d))];
        const placed = picks.map((def, i) => placeAt(def.id, 400 + i * 300, 500));
        const { container, root } = mount();
        for (const t of placed) {
            pointAt(root, t);
            later(HOVER_REST_MS + RING_REST_MS);
            expect(overlay(container, t.id).querySelector('[data-token-name]'), t.typeId).not.toBeNull();
            expect(container.querySelector('[data-drop-bubble]'), t.typeId).toBeNull();
            away(root);
            later(HOVER_REST_MS);
        }
    });
});
