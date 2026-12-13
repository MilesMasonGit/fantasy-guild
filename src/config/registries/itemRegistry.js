// Item Registry

/**
 * Item templates, loaded from `data/items.json`. An item's `type` is one of {@link ITEM_TYPES}.
 * A drink is a work buff from its own slot and never heals (its `restoreAmount` is ignored).
 */

import { DatabaseManager } from '../DatabaseManager.js';

export const DEFAULT_MAX_STACK = 1e12;

export const ITEM_TYPES = {
    MATERIAL: 'material',
    INGREDIENT: 'ingredient',
    TOOL: 'tool',
    WEAPON: 'weapon',
    ARMOR: 'armor',
    FOOD: 'food',
    DRINK: 'drink',
    POTION: 'potion',
    SCROLL: 'scroll',
    CURRENCY: 'currency',
    DROP: 'drop'
};

const jsonItemFilesSingle = DatabaseManager.itemFilesSingle;

function loadJsonItems() {
    const dynamicItems = {};

    for (const [path, module] of Object.entries(jsonItemFilesSingle || {})) {
        try {
            const itemsData = module.default || module;
            for (const [itemId, itemDef] of Object.entries(itemsData)) {
                if (!itemDef.id) itemDef.id = itemId;
                dynamicItems[itemId] = itemDef;
            }
        } catch (error) {
            console.warn(`Error loading item JSON from ${path}:`, error);
        }
    }

    return dynamicItems;
}

// Deliberately NOT frozen — `registerItems` below needs to extend it. Content
// still only ever arrives from data/, so nothing in the shipping build mutates
// this; the seam exists for the test fixtures.
export const ITEMS = loadJsonItems();

/**
 * Register extra item templates at runtime — **the test-fixture seam**.
 *
 * The mirror of `registerTokenTypes` in `tokenRegistry.js`, and it exists for
 * the same reason that one does: engine suites assert on fixed numbers, so they
 * run against `fixture_` content rather than shipped content, and **content
 * must be free to be re-authored without the engine suite noticing**.
 *
 * Vitest isolates module registries per test file, so registering never leaks
 * into the content validation suite (`ContentRules.test.js`, which imports no
 * fixtures and must keep seeing shipped content only).
 *
 * ⚠️ **Nothing in `src/systems` or `src/ui` may call this.** It is a seam for
 * tests, not an extension point — content belongs in data/, where the
 * validation rules can see it.
 */
export function registerItems(definitions) {
    Object.assign(ITEMS, definitions || {});
}

/** An item template by id, or null. */
export function getItem(itemId) {
    return ITEMS[itemId] || null;
}

export function getAllItems() {
    return ITEMS;
}
