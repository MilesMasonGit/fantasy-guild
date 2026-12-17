// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as Flags from '../systems/board/Flags.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as Demolition from '../systems/board/Demolition.js';
import * as StationRecipe from '../systems/board/StationRecipe.js';
import * as Planting from '../systems/board/Planting.js';
import { ALERT } from '../systems/board/boardEvents.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { getTokenType } from '../config/registries/tokenRegistry.js';
import { recipesForToken } from '../config/registries/recipePoolRegistry.js';
import { isPlantingRecipe } from '../config/registries/tokenConstants.js';
import { TokenCard } from '../ui/components/board/TokenCard.jsx';
import { tokenCardModel, liveCardSources, CARD_BLOCK } from '../ui/components/board/tokenCard.js';
import { timerLines, liveTimerSources } from '../ui/components/board/tokenTimers.js';
import { tokenDetailOf } from '../ui/components/board/useTokenDetail.js';
import { problemText } from '../ui/components/board/problemMark.js';
import { placeAt, clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => import('./fixtures/mocks/notificationSystem.js'));
vi.mock('../systems/progression/RegistryManager.js', () => import('./fixtures/mocks/registryManager.js'));

/**
 * ⭐ Today's game, with the shipped content and no planting recipe in it, draws Farmland and the old
 * Field exactly as before Farmland's planting screens: a Foundation's card asks what to build, the
 * Field keeps its crop and its recharge, and every card is what the card reads without the planting
 * readers at all.
 *
 * ⚠️ Only while the content plants nothing: once a Sync makes Farmland plant, this has nothing left to
 * hold and is skipped (delete it then); `FarmlandScreens.test.js` holds the planting screens.
 */

const FARMLAND = 'token_farmland';
const OLD_FIELD = 'token_wheat_field';
const h = React.createElement;

/** The card's readers as they were: none of the planting ones. */
function withoutPlanting() {
    const src = { ...liveCardSources() };
    delete src.plantsOn;
    delete src.growingRecipe;
    delete src.planting;
    delete src.clearing;
    return src;
}

function withoutPlantingTimers() {
    const src = { ...liveTimerSources() };
    delete src.planting;
    delete src.clearing;
    return src;
}

beforeAll(() => Flags.init());
afterAll(() => Flags.teardown());
afterEach(() => cleanup());
beforeEach(() => {
    vi.clearAllMocks();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    clearMat();
    GameState.state.heroes = [{
        id: 'h', name: 'h', status: 'idle', level: 10, hp: { current: 100, max: 100 },
        skills: { construction: { level: 50, xp: 0 }, farming: { level: 50, xp: 0 } }
    }];
});

const plantsNothing = !recipesForToken(getTokenType(FARMLAND)).some(isPlantingRecipe);

describe.runIf(plantsNothing)('shipped content plants nothing yet', () => {
    it('Farmland offers no planting recipe, so it is no planting Foundation', () => {
        const def = getTokenType(FARMLAND);
        expect(def?.foundation).toBeTruthy();
        expect(recipesForToken(def).some(isPlantingRecipe)).toBe(false);
        expect(Planting.plantsOn(def)).toBe(false);
    });

    it('a Foundation\'s card asks what to build, and is the card the planting readers never touch', () => {
        const land = placeAt(FARMLAND, 800, 500);
        const model = tokenCardModel(FARMLAND, land.id);
        expect(model).toEqual(tokenCardModel(FARMLAND, land.id, withoutPlanting()));
        const choice = model.blocks.find(b => b.id === CARD_BLOCK.RECIPE);
        expect(choice.planting).toBeUndefined();
        expect(choice).toMatchObject({ heading: 'Builds', change: { label: 'Choose what to build', chosen: false, empty: 'Nothing chosen to build' } });
        expect(model.blocks.find(b => b.id === CARD_BLOCK.CYCLE)).toBeTruthy();

        const detail = tokenDetailOf(land.id, getTokenType(FARMLAND));
        expect(detail).toMatchObject({ isPlanting: false, stationSkill: 'construction', recipe: null });
        expect(problemText({ kind: ALERT.CHOOSE_BUILD }, land.id)).toBe('Choose what to build');

        // A build picked: the card shows Construction's level and time, as before.
        const build = recipesForToken(getTokenType(FARMLAND))[0];
        expect(StationRecipe.setSelectedRecipe(BoardState.getTokenById(land.id), build.id)).toBe(true);
        const picked = tokenCardModel(FARMLAND, land.id);
        expect(picked).toEqual(tokenCardModel(FARMLAND, land.id, withoutPlanting()));
        expect(picked.blocks.find(b => b.id === CARD_BLOCK.WORK)).toMatchObject({ skillId: 'construction' });
    });

    it('the Foundation\'s card on the mat opens on the recipe list, not the planting list', () => {
        const land = placeAt(FARMLAND, 800, 500);
        const { container } = render(h(DndContext, null, h(TokenCard, { typeId: FARMLAND, instanceId: land.id, onClose: () => {} })));
        expect(container.querySelector('[data-recipe-list]')).not.toBeNull();
        expect(container.querySelector('[data-planting-list]')).toBeNull();
    });

    it('the old Field\'s card is the same card, and demolishing anything says what it always said', () => {
        const field = placeAt(OLD_FIELD, 800, 500);
        expect(tokenCardModel(OLD_FIELD, field.id)).toEqual(tokenCardModel(OLD_FIELD, field.id, withoutPlanting()));
        expect(tokenDetailOf(field.id, getTokenType(OLD_FIELD)).isPlanting).toBe(false);

        Demolition.mark(field.id);
        const marked = BoardState.getTokenById(field.id);
        expect(timerLines(marked)).toEqual(timerLines(marked, withoutPlantingTimers()));
        expect(tokenCardModel(OLD_FIELD, field.id)).toEqual(tokenCardModel(OLD_FIELD, field.id, withoutPlanting()));
    });
});
