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
import { auditConnectivity } from '../../cms/src/engine/connectivityAuditor.js';
import { chestOf as cmsChestOf } from '../../cms/src/utils/constants';
import { chestOf } from '../config/registries/chestTables.js';
import ItemEditor from '../../cms/src/components/editors/ItemEditor.jsx';

/**
 * ⭐ A Treasure Chest's table in the CMS (brief 1130 S4): the item editor's Treasure Chest block
 * writes `chest: { skill, entries }` only while it has a skill or a find; the chest comes through
 * Restore from Game, Recalculate and Sync to Game as written; every item without one is
 * byte-identical either way; the schema knows the field; a rename follows its finds; the Economy
 * Audit counts a find as produced and names a chest with no table.
 *
 * ⚠️ No real workspace: the store's persistence is a no-op, and the data is a throwaway folder of
 * fixture items, never `data/` (TESTING, "The CMS").
 */

const CHEST = { skill: 'mining', entries: [{ itemId: 'ct_gem', weight: 3, minQty: 1, maxQty: 1 }, { itemId: 'ct_pearl', weight: 1, minQty: 2, maxQty: 3 }] };
const item = (id, name, extra = {}) => ({ id, name, description: '', type: 'material', sprite: '', restoreAmount: 0, equipSlot: '', autoSyncId: false, tags: [], ...extra });
const ITEMS = {
    ct_chest: item('ct_chest', 'CT Mining Chest', { chest: CHEST }),
    ct_gem: item('ct_gem', 'CT Gem'),
    ct_pearl: item('ct_pearl', 'CT Pearl'),
    ct_plain: item('ct_plain', 'CT Plain')
};
const TOKENS = {
    ct_vein: {
        id: 'ct_vein', name: 'CT Vein', tokenType: 'resource', rarity: 'common', tags: [], uses: null, requiresHero: true,
        config: { skill: 'mining', skillRequired: 1, cycleTimeMs: 5000, xp: 1, inputs: [], outputs: [{ itemId: 'ct_plain', chance: 100, minQty: 1, maxQty: 1 }] }
    }
};

const tmpRoots = [];
const dataDir = (items) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cms-chest-'));
    tmpRoots.push(root);
    const data = path.join(root, 'data');
    fs.mkdirSync(data);
    fs.mkdirSync(path.join(root, 'plan'));
    fs.writeFileSync(path.join(data, 'items.json'), JSON.stringify(items, null, 2));
    fs.writeFileSync(path.join(data, 'tokens.json'), JSON.stringify(TOKENS, null, 2));
    fs.writeFileSync(path.join(data, 'tokenRecipes.json'), '[]');
    fs.writeFileSync(path.join(data, 'effects.json'), '{}');
    return { dataRoot: data, planRoot: path.join(root, 'plan') };
};

const store = () => useEntityStore.getState();
const restore = (items) => store().hydrate(loadGameData(dataDir(items)));
const syncedItems = () => JSON.parse(JSON.stringify(syncFiles(store().recalculateEconomy({}))))['items.json'];
const block = (container) => container.querySelector('[data-field="chest"]');
const audit = () => {
    const st = store();
    return auditConnectivity({ items: st.items, tokens: st.tokens, recipes: Object.values(st.recipePools).flat(), effects: st.effects });
};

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

describe('⭐ the chest through Restore, Recalculate and Sync', () => {
    it('the CMS reads a chest with the game\'s own rule', () => {
        expect(cmsChestOf).toBe(chestOf);
    });

    it('comes back from Restore from Game and goes out with Sync exactly as written, twice over', () => {
        expect(store().items.ct_chest.chest).toEqual(CHEST);
        const synced = syncedItems();
        expect(synced.ct_chest.chest).toEqual(CHEST);
        restore(synced);
        expect(syncedItems().ct_chest.chest).toEqual(CHEST);
    });

    it('every item without a chest is byte-identical whether or not another item has one; none gains the key', () => {
        const withChest = syncedItems();
        const without = structuredClone(ITEMS);
        delete without.ct_chest.chest;
        restore(without);
        const plain = syncedItems();
        for (const id of ['ct_gem', 'ct_pearl', 'ct_plain']) {
            expect(JSON.stringify(withChest[id]), id).toBe(JSON.stringify(plain[id]));
            expect('chest' in plain[id], id).toBe(false);
        }
        const { chest, ...rest } = withChest.ct_chest;
        expect(chest).toEqual(CHEST);
        expect(JSON.stringify(rest)).toBe(JSON.stringify(plain.ct_chest));
    });

    it('the schema knows it: no errors and no unknown key; a bad weight is an error', () => {
        expect(validateWorkspace({ items: store().items }).errors).toEqual([]);
        expect(validateWorkspace({ items: store().items }).unknown).toEqual([]);
        const bad = validateWorkspace({ items: { ...store().items, ct_bad: item('ct_bad', 'CT Bad', { chest: { skill: 'mining', entries: [{ itemId: 'ct_gem', weight: 'lots' }] } }) } });
        expect(bad.errors.length).toBeGreaterThan(0);
    });

    it('a rename follows the chest\'s finds', () => {
        expect(store().renameEntityId('ct_pearl', 'ct_black_pearl', 'item')).toBe(true);
        expect(store().items.ct_chest.chest.entries.map((e) => e.itemId)).toEqual(['ct_gem', 'ct_black_pearl']);
    });

    it('the Economy Audit counts a find as produced, and names a chest with no table', () => {
        const unreachable = () => audit().filter((r) => r.entityId === 'ct_pearl' && /Unreachable/.test(r.details));
        expect(unreachable()).toHaveLength(0);
        store().updateItem('ct_chest', { chest: { skill: 'mining', entries: [] } });
        expect(audit().filter((r) => r.entityId === 'ct_chest' && /no table/.test(r.details))).toHaveLength(1);
    });
});

describe('⭐ the item editor\'s Treasure Chest block', () => {
    const edit = (id) => {
        store().setActiveEntity(id, 'item');
        return render(React.createElement(ItemEditor));
    };
    const select = (container, sel) => block(container).querySelector(sel);

    it('a skill and a find make a chest; the share reads back', () => {
        const { container } = edit('ct_plain');
        expect(block(container)).not.toBeNull();
        expect(store().items.ct_plain.chest).toBeUndefined();
        fireEvent.change(select(container, '[data-chest-skill] select'), { target: { value: 'forestry' } });
        expect(store().items.ct_plain.chest).toEqual({ skill: 'forestry', entries: [] });
        fireEvent.click(select(container, '[data-add-chest]'));
        fireEvent.change(select(container, '[data-chest-item]'), { target: { value: 'ct_gem' } });
        fireEvent.change(select(container, '[data-chest-weight] input'), { target: { value: '3' } });
        fireEvent.click(select(container, '[data-add-chest]'));
        fireEvent.change(block(container).querySelectorAll('[data-chest-item]')[1], { target: { value: 'ct_pearl' } });
        fireEvent.change(block(container).querySelectorAll('[data-chest-weight] input')[1], { target: { value: '1' } });
        fireEvent.change(block(container).querySelectorAll('[data-chest-max] input')[1], { target: { value: '2' } });
        expect(store().items.ct_plain.chest).toEqual({
            skill: 'forestry',
            entries: [{ itemId: 'ct_gem', weight: 3, minQty: 1, maxQty: 1 }, { itemId: 'ct_pearl', weight: 1, minQty: 1, maxQty: 2 }]
        });
        expect([...block(container).querySelectorAll('[data-chest-share]')].map((n) => n.textContent)).toEqual(['75%', '25%']);
        // An item never offers itself as its own find.
        expect([...select(container, '[data-chest-item]').querySelectorAll('option')].map((o) => o.value)).not.toContain('ct_plain');
    });

    it('a skill with no find says the chest has no table; clearing both drops the key', () => {
        const before = JSON.stringify(store().items.ct_plain);
        const { container } = edit('ct_plain');
        fireEvent.change(select(container, '[data-chest-skill] select'), { target: { value: 'mining' } });
        expect(block(container).querySelector('[data-chest-problem]').textContent).toMatch(/CT Plain is a Treasure Chest with no table/);
        fireEvent.change(select(container, '[data-chest-skill] select'), { target: { value: '' } });
        expect(store().items.ct_plain.chest).toBeUndefined();
        expect(JSON.stringify(store().items.ct_plain)).toBe(before);
        expect('chest' in syncedItems().ct_plain).toBe(false);
    });

    it('an authored chest shows its rows and no problem', () => {
        const { container } = edit('ct_chest');
        expect(block(container).querySelectorAll('[data-chest-index]')).toHaveLength(2);
        expect(block(container).querySelector('[data-chest-problem]')).toBeNull();
        fireEvent.click(block(container).querySelectorAll('[data-remove-chest]')[0]);
        expect(store().items.ct_chest.chest.entries.map((e) => e.itemId)).toEqual(['ct_pearl']);
    });
});
