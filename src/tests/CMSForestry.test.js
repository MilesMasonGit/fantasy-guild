// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import React from 'react';
import { render, cleanup, fireEvent, within } from '@testing-library/react';
import { asLoaded } from './fixtures/shippedAsLoaded.js';

import { useEntityStore } from '../../cms/src/stores/useEntityStore';
import { useSimulationStore } from '../../cms/src/stores/useSimulationStore';
import { syncFiles } from '../../cms/src/engine/recipeSync';
import TokenEditor from '../../cms/src/components/editors/TokenEditor.jsx';
import { workspaceFromFiles } from './fixtures/cmsWorkspace.js';

/**
 * Brief 230 S2a in the CMS: the Grows block's "Needs one of these in reach" list and its cost (a
 * Stump that needs its Forest and pays a seedling), the Spawner block's "Plants within its reach"
 * box, and the Token editor's "Can be cleared where a map placed it" box. Each is written only when
 * set, so today's files round-trip byte for byte, and each survives Recalculate, Sync and a reload.
 *
 * ⚠️ No real workspace: the store's persistence is a no-op here (TESTING, "The CMS").
 */

const DATA = path.resolve(__dirname, '../../data');
const FILES = ['items.json', 'tokens.json', 'tokenRecipes.json', 'effects.json'];
const read = (file) => fs.readFileSync(path.join(DATA, file), 'utf8').replace(/\r\n/g, '\n');
const raw = Object.fromEntries(FILES.map((f) => [f, asLoaded(f, read(f))]));

const NOOP = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const WORKSPACE_KEY = 'fantasy-guild-cms-v2';

const loadShipped = () => useEntityStore.getState().hydrate(workspaceFromFiles(
    Object.fromEntries(FILES.map((f) => [f, JSON.parse(raw[f])]))
));
const syncPayload = () => syncFiles(useEntityStore.getState().recalculateEconomy({}));
const asFile = (files) => Object.fromEntries(FILES.map((f) => [f, JSON.parse(JSON.stringify(files[f], null, 2))]));
const token = (id) => useEntityStore.getState().tokens[id];
/** Fixture: the shipped Token as it was before it used a field, so the editor can add it. */
function withoutKey(id, key) {
    useEntityStore.setState((s) => {
        const next = { ...s.tokens[id] };
        delete next[key];
        return { tokens: { ...s.tokens, [id]: next } };
    });
}

/** Fixture: a growth no tree leaves behind; the shipped content has none of its own. */
const SPROUT = 'token_fixture_sprout';
function addSprout() {
    useEntityStore.setState((s) => ({
        tokens: {
            ...s.tokens,
            [SPROUT]: {
                id: SPROUT, name: 'Fixture Sprout', description: '', sprite: 't_garden', tokenType: 'resource',
                rarity: 'common', tier: 1, tags: [], size: 1, uses: null, requiresHero: false, config: null,
                grows: { into: 'token_redberry_bush', afterMs: 30000 }
            }
        }
    }));
}

function openEditor(id) {
    useEntityStore.getState().setActiveEntity(id, 'token');
    const { container } = render(React.createElement(TokenEditor));
    return { container, block: (key) => container.querySelector(`[data-block="${key}"]`) };
}

let storageBefore;
beforeAll(() => {
    storageBefore = localStorage.getItem(WORKSPACE_KEY);
    useEntityStore.persist.setOptions({ storage: NOOP });
});
afterAll(() => {
    expect(localStorage.getItem(WORKSPACE_KEY)).toBe(storageBefore);
});
beforeEach(() => loadShipped());
afterEach(() => {
    cleanup();
    useSimulationStore.getState().clearResults();
});

describe('⭐ the Grows block: the Forest worked out from what plants the tree, and its seedling', () => {
    // The Oak Stump, the one growing Token of the Forestry chain, taken without its retired list to start from.
    const bareStump = () => useEntityStore.getState().updateToken('token_oak_stump', { grows: { into: 'token_oak_tree', afterMs: 300000 } });

    it('a Stump names no Forest by hand: it says the Forest that plants its tree, which is the only one it grows beside', () => {
        bareStump();
        const { block } = openEditor('token_oak_stump');
        const grows = block('grows');
        expect(within(grows).queryByLabelText('Needs in reach')).toBeNull();
        expect(grows.querySelector('[data-field="needs-nearby"]')).toBeNull();
        expect(grows.querySelector('[data-field="retired-needs-nearby"]')).toBeNull();
        expect(grows.querySelector('[data-field="grove-tie"]').textContent)
            .toContain('Regrows only while the Oak Forest that planted it stands (worked out from its Spawns), for free: a cost is ignored.');
    });

    it('a retired list still saved is shown only to be dropped; dropping it keeps the rest of the growth', () => {
        useEntityStore.getState().updateToken('token_oak_stump', { grows: { into: 'token_oak_tree', afterMs: 300000, needsNearby: ['token_oak_forest'] } });
        const { block } = openEditor('token_oak_stump');
        const retired = block('grows').querySelector('[data-field="retired-needs-nearby"]');
        expect(retired.textContent).toContain('the game no longer reads it');
        fireEvent.click(within(retired).getByText('Drop it'));
        expect(token('token_oak_stump').grows).toEqual({ into: 'token_oak_tree', afterMs: 300000 });
    });

    it('a growth no tree leaves behind grows wherever it stands; a Stump whose tree no Forest plants never grows back', () => {
        addSprout();
        const { block, container } = openEditor(SPROUT);
        expect(block('grows').querySelector('[data-field="grove-tie"]').textContent).toContain('Grows wherever it stands.');
        cleanup();
        // No Forest plants the Oak any more: what it leaves behind has no owner.
        useEntityStore.getState().updateToken('token_oak_forest', { spawner: { ...token('token_oak_forest').spawner, spawns: [] } });
        const again = openEditor('token_oak_stump');
        expect(again.block('grows').querySelector('[data-field="grove-tie"]').textContent).toContain('so it never grows back');
        expect(container).toBeTruthy();
    });

    it('a cost is listed by name; removing its last line drops the key; on a growth that pays it, says so', () => {
        addSprout();
        useEntityStore.getState().updateToken(SPROUT, {
            grows: { into: 'token_redberry_bush', afterMs: 30000, cost: [{ itemId: 'item_oak_seedling', quantity: 1 }] }
        });
        const { block } = openEditor(SPROUT);
        const cost = () => block('grows').querySelector('[data-field="grow-cost"]');
        expect(cost().textContent).toContain('Oak Seedling');
        expect(block('grows').textContent).toContain('with none in the Bank it stops and says what it needs');
        fireEvent.change(cost().querySelector('input[type="number"]'), { target: { value: '2' } });
        expect(token(SPROUT).grows.cost).toEqual([{ itemId: 'item_oak_seedling', quantity: 2 }]);
        fireEvent.click(cost().querySelector('button.text-gray-600'));
        expect(token(SPROUT).grows).toEqual({ into: 'token_redberry_bush', afterMs: 30000 });
    });

    it('on a Stump its Forest regrows, a cost is ignored and says so', () => {
        useEntityStore.getState().updateToken('token_oak_stump', {
            grows: { into: 'token_oak_tree', afterMs: 30000, cost: [{ itemId: 'item_oak_seedling', quantity: 1 }] }
        });
        const { block } = openEditor('token_oak_stump');
        expect(block('grows').textContent).toContain('a cost is ignored');
        expect(block('grows').textContent).not.toContain('with none in the Bank it stops');
    });
});

describe('⭐ the Spawner block: a Forest says it owns what it plants', () => {
    it('the Oak Forest plants for free and owns its trees; a Quarry and an enemy camp do not', () => {
        const forest = openEditor('token_oak_forest');
        expect(forest.block('spawner').textContent).toContain('A Forest or Orchard: one of its Spawns regrows, so it owns what it plants.');
        cleanup();
        for (const id of ['token_quarry', 'token_goblin_camp']) {
            const other = openEditor(id);
            expect(other.block('spawner').textContent).toContain('Lands its Tokens within its reach');
            cleanup();
        }
    });
});

describe('⭐ the Spawner block: no tick for reach', () => {
    it('offers no plants-within-reach box: every spawner but an enemy camp lands in its reach', () => {
        const { container } = openEditor('token_oak_forest');
        expect(container.querySelector('[data-field="within-reach"]')).toBeNull();
    });
});

describe('⭐ the Token editor: can be cleared where a map placed it', () => {
    it('ticking writes clearable: true; unticking drops the key', () => {
        withoutKey('token_oak_forest', 'clearable');
        const { container } = openEditor('token_oak_forest');
        const box = () => container.querySelector('[data-field="clearable"]');
        expect(box().checked).toBe(false);
        fireEvent.click(box());
        expect(token('token_oak_forest').clearable).toBe(true);
        fireEvent.click(box());
        expect(token('token_oak_forest').clearable).toBeUndefined();
        expect(JSON.parse(JSON.stringify(syncPayload()['tokens.json'].token_oak_forest))).not.toHaveProperty('clearable');
    });
});

describe('⭐ through Recalculate and Sync', () => {
    it('every new field survives, and a reload and a second Sync keep the same bytes', () => {
        const store = useEntityStore.getState();
        const stump = store.addToken({ name: 'Stump Fixture' });
        store.updateToken(stump, {
            clearable: true,
            grows: {
                into: 'token_oak_tree', afterMs: 120000,
                needsNearby: ['token_oak_forest'], cost: [{ itemId: 'item_oak_seedling', quantity: 1 }]
            }
        });

        const first = asFile(syncPayload());
        expect(first['tokens.json'][stump]).toMatchObject({
            clearable: true,
            grows: { into: 'token_oak_tree', afterMs: 120000, needsNearby: ['token_oak_forest'], cost: [{ itemId: 'item_oak_seedling', quantity: 1 }] }
        });

        useEntityStore.getState().hydrate(workspaceFromFiles(first));
        const second = asFile(syncPayload());
        for (const f of FILES) expect(JSON.stringify(second[f], null, 2)).toBe(JSON.stringify(first[f], null, 2));
    });

    it('today\'s data, which uses all of them, still round-trips byte-identical', () => {
        const files = syncPayload();
        for (const f of FILES) expect(JSON.stringify(files[f], null, 2)).toBe(raw[f].trimEnd());
    });
});
