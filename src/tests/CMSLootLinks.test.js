// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import React from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';

import { useEntityStore } from '../../cms/src/stores/useEntityStore';
import { useSimulationStore } from '../../cms/src/stores/useSimulationStore';
import { syncFiles } from '../../cms/src/engine/recipeSync';
import { loadGameData } from '../../cms/gameData.js';
import { validateWorkspace } from '../../cms/schemaCheck.js';
import { proposeNextTier, proposeRefinedBy, refiningRecipesOf } from '../../cms/src/engine/lootLinkProposals.js';
import ItemEditor from '../../cms/src/components/editors/ItemEditor.jsx';

/**
 * ⭐ The loot links in the CMS (brief 1130 S2): an item's `nextTier` (Transmute) and `refinedBy`
 * (Refine) are set in the item editor, each with the editor's suggestion to take in one click; a
 * cleared link drops its key; a rename of the item a next tier names follows it; both come through
 * Restore from Game, Recalculate and Sync to Game as written; the schema knows them.
 *
 * ⚠️ No real workspace: the store's persistence is a no-op, and the data is a throwaway folder of
 * fixture content, never `data/` (TESTING, "The CMS").
 */

const item = (id, name, extra = {}) => ({ id, name, description: '', type: 'material', sprite: '', restoreAmount: 0, equipSlot: '', autoSyncId: false, tags: [], ...extra });
const ITEMS = {
    ll_copper: item('ll_copper', 'LL Copper Ore', { tags: ['Ore'] }),
    ll_iron: item('ll_iron', 'LL Iron Ore', { tags: ['Ore'] }),
    ll_silver: item('ll_silver', 'LL Silver Ore', { tags: ['Ore'] }),
    ll_tin: item('ll_tin', 'LL Tin Ore', { tags: ['Ore'] }),
    ll_clay: item('ll_clay', 'LL Clay', { tags: ['Material'] }),
    ll_coal: item('ll_coal', 'LL Coal', { tags: ['Material'] }),
    ll_ingot: item('ll_ingot', 'LL Copper Ingot'),
    ll_wire: item('ll_wire', 'LL Copper Wire'),
    ll_trout: item('ll_trout', 'LL Trout', { type: 'food' }),
    ll_cooked: item('ll_cooked', 'LL Cooked Trout', { type: 'food' }),
    ll_bait: item('ll_bait', 'LL Trout Bait', { equipSlot: 'consumable' })
};
const vein = (id, itemId, level, skill = 'mining') => ({
    id, name: id, tokenType: 'resource', rarity: 'common', tags: [], uses: null, requiresHero: true,
    config: { skill, skillRequired: level, cycleTimeMs: 5000, xp: 1, inputs: [], outputs: [{ itemId, chance: 100, minQty: 1, maxQty: 1 }] }
});
const TOKENS = {
    ll_v_copper: vein('ll_v_copper', 'll_copper', 1),
    ll_v_iron: vein('ll_v_iron', 'll_iron', 10),
    ll_v_tin: vein('ll_v_tin', 'll_tin', 20),
    ll_v_silver: vein('ll_v_silver', 'll_silver', 20),
    ll_v_clay: vein('ll_v_clay', 'll_clay', 5),
    ll_v_coal: vein('ll_v_coal', 'll_coal', 15),
    ll_pond: {
        id: 'll_pond', name: 'LL Pond', tokenType: 'resource', rarity: 'common', tags: [], uses: null, requiresHero: true,
        config: { skill: 'fishing', skillRequired: 1, cycleTimeMs: 5000, xp: 1, inputs: [], outputs: [] },
        catchPools: [{ tool: 'fishing_rod', bait: 'll_bait', catches: [{ itemId: 'll_trout', weight: 1 }] }]
    }
};
const recipe = (id, name, skill, level, inputs, outputs) => ({ id, name, skill, levelRequirement: level, cycleTimeMs: 4000, xp: 1, inputs, outputs });
const RECIPES = [
    recipe('r_ll_ingot', 'LL Copper Ingot', 'smithing', 1, [{ itemId: 'll_copper', quantity: 2 }, { itemId: 'll_coal', quantity: 1 }], [{ itemId: 'll_ingot', chance: 100, minQty: 1, maxQty: 1 }]),
    recipe('r_ll_wire', 'LL Copper Wire', 'crafting', 5, [{ itemId: 'll_copper', quantity: 1 }], [{ itemId: 'll_wire', chance: 100, minQty: 1, maxQty: 1 }]),
    recipe('r_ll_bait', 'LL Trout Bait', 'fishing', 1, [{ itemId: 'll_trout', quantity: 1 }], [{ itemId: 'll_bait', chance: 100, minQty: 3, maxQty: 3 }]),
    recipe('r_ll_cook', 'LL Cooked Trout', 'cooking', 3, [{ itemId: 'll_trout', quantity: 1 }], [{ itemId: 'll_cooked', chance: 100, minQty: 1, maxQty: 1 }])
];
const pools = () => {
    const out = {};
    for (const r of RECIPES) (out[r.skill] ||= []).push(structuredClone(r));
    return out;
};

const tmpRoots = [];
const dataDir = (items) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cms-loot-links-'));
    tmpRoots.push(root);
    const data = path.join(root, 'data');
    fs.mkdirSync(data);
    fs.mkdirSync(path.join(root, 'plan'));
    fs.writeFileSync(path.join(data, 'items.json'), JSON.stringify(items, null, 2));
    fs.writeFileSync(path.join(data, 'tokens.json'), JSON.stringify(TOKENS, null, 2));
    fs.writeFileSync(path.join(data, 'tokenRecipes.json'), JSON.stringify(RECIPES, null, 2));
    fs.writeFileSync(path.join(data, 'effects.json'), '{}');
    return { dataRoot: data, planRoot: path.join(root, 'plan') };
};

const store = () => useEntityStore.getState();
const restore = (items) => store().hydrate(loadGameData(dataDir(items)));
const syncedItems = () => JSON.parse(JSON.stringify(syncFiles(store().recalculateEconomy({}))))['items.json'];
const edit = (id) => {
    store().setActiveEntity(id, 'item');
    return render(React.createElement(ItemEditor)).container;
};
const block = (container) => container.querySelector('[data-field="loot-links"]');
const select = (container, label) => block(container).querySelector(`select[aria-label="${label}"]`);

const noStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
let storedBefore;
beforeAll(() => {
    storedBefore = globalThis.localStorage?.getItem('fantasy-guild-cms-v2') ?? null;
    useEntityStore.persist.setOptions({ storage: noStorage });
});
beforeEach(() => restore(structuredClone(ITEMS)));
afterEach(() => {
    cleanup();
    useSimulationStore.getState().clearResults();
    expect(globalThis.localStorage?.getItem('fantasy-guild-cms-v2') ?? null).toBe(storedBefore);
});
afterAll(() => { for (const dir of tmpRoots) fs.rmSync(dir, { recursive: true, force: true }); });

describe('the editor\'s suggestions', () => {
    const content = () => ({ tokens: TOKENS, items: ITEMS, recipePools: pools() });

    it('next tier: the same skill and tags, first gathered at the next level up', () => {
        expect(proposeNextTier('ll_copper', content())).toEqual({ itemId: 'll_iron', skill: 'mining', level: 10 });
        // Clay is tagged Material: Coal, not an ore, is its next.
        expect(proposeNextTier('ll_clay', content())).toMatchObject({ itemId: 'll_coal' });
    });

    it('two at the next level up is the author\'s call; nothing further up, or never gathered, is none', () => {
        expect(proposeNextTier('ll_iron', content())).toEqual({ itemId: null, why: 'several', choices: ['ll_tin', 'll_silver'] });
        expect(proposeNextTier('ll_silver', content())).toEqual({ itemId: null, why: 'top' });
        expect(proposeNextTier('ll_ingot', content())).toEqual({ itemId: null, why: 'not-gathered' });
    });

    it('refined by: the lowest-level recipe taking it first, its other items named; never a Bait recipe', () => {
        expect(proposeRefinedBy('ll_copper', content())).toEqual({ recipeId: 'r_ll_ingot', otherInputs: ['ll_coal'] });
        expect(proposeRefinedBy('ll_trout', content())).toEqual({ recipeId: 'r_ll_cook', otherInputs: [] });
        expect(proposeRefinedBy('ll_silver', content())).toBeNull();
        expect(refiningRecipesOf('ll_copper', pools()).map(r => r.id)).toEqual(['r_ll_ingot', 'r_ll_wire']);
    });
});

describe('⭐ the item editor\'s loot links', () => {
    it('suggests each link; Use it writes it; the rate is shown', () => {
        const container = edit('ll_copper');
        expect(block(container)).not.toBeNull();
        expect(block(container).querySelector('[data-suggest="next-tier"]').textContent).toMatch(/Suggested: LL Iron Ore/);
        fireEvent.click(block(container).querySelector('[data-take="next-tier"]'));
        expect(store().items.ll_copper.nextTier).toBe('ll_iron');
        expect(block(container).querySelector('[data-suggest="refined-by"]').textContent).toMatch(/Suggested: LL Copper Ingot \(it also takes LL Coal, which Refine skips/);
        fireEvent.click(block(container).querySelector('[data-take="refined-by"]'));
        expect(store().items.ll_copper.refinedBy).toBe('r_ll_ingot');
        expect(block(container).querySelector('[data-refine-rate]').textContent).toBe('One LL Copper Ore lands as 0.5 LL Copper Ingot, a part made whole by chance.');
    });

    it('offers only recipes that can refine it, and never the item itself as its next tier', () => {
        const container = edit('ll_copper');
        expect([...select(container, 'Refined by').options].map(o => o.value)).toEqual(['', 'r_ll_ingot', 'r_ll_wire']);
        expect([...select(container, 'Next tier').options].map(o => o.value)).not.toContain('ll_copper');
    });

    it('clearing a link drops its key: the record is as it was', () => {
        const before = JSON.stringify(store().items.ll_iron);
        const container = edit('ll_iron');
        fireEvent.change(select(container, 'Next tier'), { target: { value: 'll_silver' } });
        expect(store().items.ll_iron.nextTier).toBe('ll_silver');
        fireEvent.change(select(container, 'Next tier'), { target: { value: '' } });
        expect(store().items.ll_iron.nextTier).toBeUndefined();
        expect(JSON.stringify(store().items.ll_iron)).toBe(before);
        expect('nextTier' in syncedItems().ll_iron).toBe(false);
    });

    it('says what the check says about a link that cannot work', () => {
        store().updateItem('ll_iron', { refinedBy: 'r_ll_cook' });
        const container = edit('ll_iron');
        expect([...select(container, 'Refined by').options].find(o => o.value === 'r_ll_cook').textContent).toBe('LL Cooked Trout (cannot refine it)');
        expect(block(container).querySelector('[data-link-problem]').textContent).toMatch(/LL Iron Ore is Refined by LL Cooked Trout, which does not consume LL Iron Ore/);
    });
});

describe('⭐ a rename follows a next tier', () => {
    it('renaming the item a next tier names repoints it', () => {
        store().updateItem('ll_copper', { nextTier: 'll_iron' });
        store().renameEntityId('ll_iron', 'll_iron_ore', 'item');
        expect(store().items.ll_copper.nextTier).toBe('ll_iron_ore');
        expect(store().items.ll_iron_ore).toBeTruthy();
    });
});

describe('⭐ the links through Restore, Recalculate and Sync', () => {
    const LINKED = () => {
        const items = structuredClone(ITEMS);
        items.ll_copper.nextTier = 'll_iron';
        items.ll_copper.refinedBy = 'r_ll_ingot';
        return items;
    };

    it('come back from Restore from Game and go out with Sync exactly as written, twice', () => {
        restore(LINKED());
        expect(store().items.ll_copper).toMatchObject({ nextTier: 'll_iron', refinedBy: 'r_ll_ingot' });
        const synced = syncedItems();
        expect(synced.ll_copper).toMatchObject({ nextTier: 'll_iron', refinedBy: 'r_ll_ingot' });
        restore(synced);
        expect(syncedItems().ll_copper).toMatchObject({ nextTier: 'll_iron', refinedBy: 'r_ll_ingot' });
    });

    it('every item without a link is byte-identical either way, and none gains the keys', () => {
        restore(LINKED());
        const linked = syncedItems();
        restore(structuredClone(ITEMS));
        const plain = syncedItems();
        for (const id of Object.keys(ITEMS).filter(id => id !== 'll_copper')) {
            expect(JSON.stringify(linked[id]), id).toBe(JSON.stringify(plain[id]));
            expect('nextTier' in plain[id] || 'refinedBy' in plain[id], id).toBe(false);
        }
        const { nextTier, refinedBy, ...rest } = linked.ll_copper;
        expect([nextTier, refinedBy]).toEqual(['ll_iron', 'r_ll_ingot']);
        expect(JSON.stringify(rest)).toBe(JSON.stringify(plain.ll_copper));
    });

    it('the schema knows them: no error and no unknown key', () => {
        const result = validateWorkspace({ items: LINKED() });
        expect(result.errors).toEqual([]);
        expect(result.unknown).toEqual([]);
        const bad = validateWorkspace({ items: { ...LINKED(), ll_odd: item('ll_odd', 'LL Odd', { nextTier: 5 }) } });
        expect(bad.errors.length).toBeGreaterThan(0);
    });
});
