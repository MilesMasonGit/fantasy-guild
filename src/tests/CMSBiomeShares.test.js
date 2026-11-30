// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, fireEvent, cleanup } from '@testing-library/react';

import { useEntityStore } from '../../cms/src/stores/useEntityStore.js';
import BiomeShareTable from '../../cms/src/components/ledger/BiomeShareTable.jsx';
import BiomeTable from '../../cms/src/components/ledger/BiomeTable.jsx';
import { BIOMES, seedBiomeTable, BIOME_TERRAIN_DEFAULTS } from '../config/biomeTerrain.js';

/**
 * The CMS's Biome ground shares card (World page): the range of the mat each biome's Grass, Stone and
 * Water take on a new place, kept as its biome row's `shares` (shares of the mat, shown in percent).
 * An edit writes the row whole; the odd-layout card's edits keep it.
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
const commit = (box, value) => {
    fireEvent.change(box, { target: { value: String(value) } });
    fireEvent.blur(box);
};

describe('the CMS Biome ground shares card', () => {
    it('lists the nine biomes with their built-in ranges in percent', () => {
        const { container } = render(React.createElement(BiomeShareTable));
        expect([...container.querySelectorAll('[data-share-row]')].map(r => r.dataset.shareRow)).toEqual([...BIOMES]);
        expect(label(container, 'Mountain Stone, least').value).toBe('55');
        expect(label(container, 'Mountain Stone, most').value).toBe('70');
        expect(label(container, 'Bog Water, most').value).toBe('50');
        expect(container.querySelector('[data-share-warning]')).toBeNull();
    });

    it('an edit writes the shares on the row, held to the floor and the water\'s cap; the odd-layout card keeps them', () => {
        const { container } = render(React.createElement(React.Fragment, null,
            React.createElement(BiomeShareTable), React.createElement(BiomeTable)));
        commit(label(container, 'Coast Water, most'), 70);
        expect(row('coast').shares.water).toEqual([0.35, 0.5]);
        commit(label(container, 'Coast Grass, least'), 5);
        expect(row('coast').shares.grass).toEqual([0.1, 0.3]);
        expect(row('coast').shares.stone).toEqual([...BIOME_TERRAIN_DEFAULTS.coast.shares.stone]);
        commit(label(container, 'Coast Stone, least'), 0);
        const shares = row('coast').shares;
        fireEvent.change(label(container, 'Add a water shape to Coast'), { target: { value: 'pond' } });
        expect(row('coast').shares).toEqual(shares);
        expect(row('coast').water).toContain('pond');
    });

    it('shares that cannot add up to the whole mat are named on their row', () => {
        const { container } = render(React.createElement(BiomeShareTable));
        commit(label(container, 'Meadow Stone, least'), 40);
        expect(container.querySelector('[data-share-warning="meadow"]')).not.toBeNull();
    });
});
