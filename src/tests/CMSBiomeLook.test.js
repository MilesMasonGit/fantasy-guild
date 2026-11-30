// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, fireEvent, cleanup } from '@testing-library/react';

import { useEntityStore } from '../../cms/src/stores/useEntityStore.js';
import BiomeLookTable, { BiomeGroundLooks } from '../../cms/src/components/ledger/BiomeLookTable.jsx';
import BiomeTable from '../../cms/src/components/ledger/BiomeTable.jsx';
import { BIOMES, seedBiomeTable, GROUND_LOOKS, BIOME_GROUND_LOOKS } from '../config/biomeTerrain.js';
import { BUILT_IN_LOOKS } from '../config/biomeLook.js';

/**
 * The CMS's Biome map look card (World page): each biome's look on the game's world map, kept as
 * its biome row's `map`. A biome not set shows its built-in look; an edit writes the whole look; the
 * terrain card's edits keep it; Built-in takes it away again.
 *
 * ⚠️ No real workspace: the store's persistence is a no-op here (TESTING, "The CMS").
 */

const noStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const KITS = [{ id: 'plains', name: 'Plains', biome: 'meadow' }];
const reset = (world = { kits: KITS, biomes: seedBiomeTable(KITS) }) => useEntityStore.setState({ world });
const originalFetch = globalThis.fetch;
let storedBefore;
beforeAll(() => {
    storedBefore = globalThis.localStorage?.getItem('fantasy-guild-cms-v2') ?? null;
    useEntityStore.persist.setOptions({ storage: noStorage });
});
beforeEach(() => {
    globalThis.fetch = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({}), text: () => Promise.resolve('') }));
    reset();
});
afterEach(() => {
    cleanup();
    globalThis.fetch = originalFetch;
    reset(null);
    expect(globalThis.localStorage?.getItem('fantasy-guild-cms-v2') ?? null).toBe(storedBefore);
});

const row = (biome) => useEntityStore.getState().world.biomes[biome];
const label = (container, text) => container.querySelector(`[aria-label="${text}"]`);

describe('the CMS Biome map look card', () => {
    it('lists the nine biomes, each unset one showing its built-in look', () => {
        const { container } = render(React.createElement(BiomeLookTable));
        expect([...container.querySelectorAll('[data-biome-look]')].map(r => r.dataset.biomeLook)).toEqual([...BIOMES]);
        expect(label(container, 'Mountain ground tone 1').value).toBe(BUILT_IN_LOOKS.highland.tones[0]);
        expect(label(container, 'Coast paints as water').checked).toBe(true);
        expect(label(container, 'Volcano symbol').value).toBe('rows');
        expect([...label(container, 'Volcano symbol').options].map(o => [o.value, o.textContent])).toEqual([
            ['tree', 'Trees'], ['peak', 'Peaks'], ['rows', 'Field rows'], ['reeds', 'Reeds'], ['ripple', 'Ripples'],
            ['flowers', 'Flowers'], ['blossom', 'Blossom trees'], ['pool', 'Hot pools'], ['lava', 'Lava cracks'], ['none', 'None']
        ]);
        expect(row('volcano').map).toBeUndefined();
    });

    it('an edit writes the whole look on the row; a terrain edit keeps it; Built-in takes it away', () => {
        const { container, getAllByText } = render(React.createElement(React.Fragment, null,
            React.createElement(BiomeLookTable), React.createElement(BiomeTable)));
        fireEvent.change(label(container, 'Volcano symbol'), { target: { value: 'peak' } });
        fireEvent.change(label(container, 'Volcano ground tone 1'), { target: { value: '#5a4a46' } });
        expect(row('volcano').map).toEqual({
            tones: ['#5a4a46', ...BUILT_IN_LOOKS.plains.tones.slice(1)], side: BUILT_IN_LOOKS.plains.side, water: false, symbol: 'peak', odds: 0.35
        });
        const water = row('volcano').water;
        fireEvent.change(label(container, 'Add a water shape to Volcano'), { target: { value: 'pond' } });
        expect(row('volcano').water).toEqual([...water, 'pond']);
        expect(row('volcano').map.symbol).toBe('peak');
        const builtIn = getAllByText('Built-in').find(b => b.tagName === 'BUTTON');
        fireEvent.click(builtIn);
        expect(row('volcano')).not.toHaveProperty('map');
        expect(row('volcano').water).toEqual([...water, 'pond']);
    });
});

describe('the CMS Biome playmat look card', () => {
    it('lists the nine biomes, each showing its built-in Grass, Stone and Water look', () => {
        const { container } = render(React.createElement(BiomeGroundLooks));
        expect([...container.querySelectorAll('[data-biome-ground]')].map(r => r.dataset.biomeGround)).toEqual([...BIOMES]);
        expect(label(container, 'Mountain Stone look').value).toBe('mountain');
        expect(label(container, 'Coast Stone look').value).toBe('coast');
        expect(label(container, 'Coast Water look').value).toBe('sea');
        expect(label(container, 'Forest Grass look').value).toBe(BIOME_GROUND_LOOKS.forest.grass);
        expect([...label(container, 'Meadow Stone look').options].map(o => [o.value, o.textContent])).toEqual(Object.entries(GROUND_LOOKS.stone));
        expect(row('meadow')).not.toHaveProperty('looks');
    });

    it('a pick is stored on the row; picking the built-in one again, or Built-in, takes it away; other cards keep it', () => {
        const { container, getAllByText } = render(React.createElement(React.Fragment, null,
            React.createElement(BiomeGroundLooks), React.createElement(BiomeTable), React.createElement(BiomeLookTable)));
        fireEvent.change(label(container, 'Meadow Stone look'), { target: { value: 'volcano' } });
        fireEvent.change(label(container, 'Meadow Water look'), { target: { value: 'sea' } });
        expect(row('meadow').looks).toEqual({ stone: 'volcano', water: 'sea' });
        expect(label(container, 'Meadow Stone look').value).toBe('volcano');
        // The terrain card's and the map card's edits keep it.
        const water = row('meadow').water;
        fireEvent.change(label(container, 'Add a water shape to Meadow'), { target: { value: 'pond' } });
        fireEvent.change(label(container, 'Meadow symbol'), { target: { value: 'peak' } });
        expect(row('meadow').water).toEqual([...water, 'pond']);
        expect(row('meadow').looks).toEqual({ stone: 'volcano', water: 'sea' });
        fireEvent.change(label(container, 'Meadow Water look'), { target: { value: 'lake' } });
        expect(row('meadow').looks).toEqual({ stone: 'volcano' });
        const builtIn = getAllByText('Built-in').filter(b => b.tagName === 'BUTTON' && /playmat/.test(b.title));
        expect(builtIn).toHaveLength(1);
        fireEvent.click(builtIn[0]);
        expect(row('meadow')).not.toHaveProperty('looks');
        expect(row('meadow').map.symbol).toBe('peak');
        expect(row('meadow').water).toEqual([...water, 'pond']);
    });
});
