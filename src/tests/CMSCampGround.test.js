// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { asLoaded } from './fixtures/shippedAsLoaded.js';
import React from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';

import { useEntityStore } from '../../cms/src/stores/useEntityStore';
import { useSimulationStore } from '../../cms/src/stores/useSimulationStore';
import { syncFiles } from '../../cms/src/engine/recipeSync';
import { CAMP_GROUND_CHOICES } from '../../cms/src/utils/constants';
import { CAMP_GROUND_CHOICES as GAME_CHOICES } from '../systems/atlas/TerrainMap.js';
import TokenEditor from '../../cms/src/components/editors/TokenEditor.jsx';

/**
 * ⭐ **An enemy camp's fitting ground in the CMS** (brief 990 T3): the Spawner block of a camp that spawns
 * enemies carries `campGround` (Shore, Grass, Stone) through edit → Recalculate → Sync; none ticked drops the
 * key (any dry ground). A spawner of trees shows no such chips.
 *
 * ⚠️ No real workspace: the store's persistence is a no-op here (TESTING, "The CMS").
 */

const DATA = path.resolve(__dirname, '../../data');
const FILES = ['items.json', 'tokens.json', 'tokenRecipes.json', 'effects.json'];
const read = (file) => fs.readFileSync(path.join(DATA, file), 'utf8').replace(/\r\n/g, '\n');
const raw = Object.fromEntries(FILES.map((f) => [f, asLoaded(f, read(f))]));

function workspaceFromFiles(files) {
    const recipePools = {};
    for (const recipe of files['tokenRecipes.json']) {
        (recipePools[recipe.skill || 'general'] ||= []).push(recipe);
    }
    return { items: files['items.json'], tokens: files['tokens.json'], effects: files['effects.json'], recipePools };
}

const hydrate = (files) => useEntityStore.getState().hydrate(workspaceFromFiles(files));
const loadShipped = () => hydrate(Object.fromEntries(FILES.map((f) => [f, JSON.parse(raw[f])])));
const syncPayload = () => syncFiles(useEntityStore.getState().recalculateEconomy({}));
const asFile = (files) => Object.fromEntries(FILES.map((f) => [f, JSON.parse(JSON.stringify(files[f], null, 2))]));

const noStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
let storedBefore;
beforeAll(() => {
    storedBefore = globalThis.localStorage?.getItem('fantasy-guild-cms-v2') ?? null;
    useEntityStore.persist.setOptions({ storage: noStorage });
});
beforeEach(() => loadShipped());
afterEach(() => {
    cleanup();
    useSimulationStore.getState().clearResults();
    expect(globalThis.localStorage?.getItem('fantasy-guild-cms-v2') ?? null).toBe(storedBefore);
});

const CAMP = 'token_goblin_camp';
const chips = (container) => [...container.querySelectorAll('[data-field="camp-ground"] [data-camp-ground]')];
const chip = (container, id) => container.querySelector(`[data-field="camp-ground"] [data-camp-ground="${id}"]`);
const open = (id) => {
    useEntityStore.getState().setActiveEntity(id, 'token');
    return render(React.createElement(TokenEditor)).container;
};

describe('⭐ a camp\'s fitting ground in its Spawner block', () => {
    it('offers the game\'s dry grounds, Shore, Grass and Stone, on a camp that spawns enemies', () => {
        expect(CAMP_GROUND_CHOICES).toBe(GAME_CHOICES);
        const container = open(CAMP);
        expect(chips(container).map(c => c.getAttribute('data-camp-ground'))).toEqual(['shore', 'grass', 'stone']);
        expect(chips(container).map(c => c.textContent.trim())).toEqual(['Shore', 'Grass', 'Stone']);
        for (const c of chips(container)) expect(c.getAttribute('aria-pressed')).toBe('false');
    });

    it('ticking writes the list in the chips\' order; unticking the last drops the key', () => {
        const container = open(CAMP);
        fireEvent.click(chip(container, 'stone'));
        fireEvent.click(chip(container, 'shore'));
        expect(useEntityStore.getState().tokens[CAMP].campGround).toEqual(['shore', 'stone']);
        expect(chip(container, 'shore').getAttribute('aria-pressed')).toBe('true');
        fireEvent.click(chip(container, 'stone'));
        fireEvent.click(chip(container, 'shore'));
        expect(useEntityStore.getState().tokens[CAMP].campGround).toBeUndefined();
    });

    it('a spawner of trees (a wild Forest) shows no fitting ground', () => {
        const container = open('token_oak_forest');
        expect(container.querySelector('[data-field="camp-ground"]')).toBeNull();
    });
});

describe('⭐ campGround survives Recalculate and Sync; an empty list is dropped', () => {
    it('a list reaches tokens.json as written, and a reload and a second sync keep it', () => {
        useEntityStore.getState().updateToken(CAMP, { campGround: ['stone'] });
        const first = asFile(syncPayload());
        expect(first['tokens.json'][CAMP].campGround).toEqual(['stone']);
        hydrate(first);
        expect(useEntityStore.getState().tokens[CAMP].campGround).toEqual(['stone']);
        const second = asFile(syncPayload());
        for (const f of FILES) expect(JSON.stringify(second[f], null, 2)).toBe(JSON.stringify(first[f], null, 2));
    });

    it('an empty list is dropped on Sync', () => {
        useEntityStore.getState().updateToken(CAMP, { campGround: [] });
        expect(asFile(syncPayload())['tokens.json'][CAMP]).not.toHaveProperty('campGround');
    });
});
