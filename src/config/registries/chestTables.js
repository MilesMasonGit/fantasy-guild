// a Treasure Chest: the item a skill's cycles may drop, and the table opening one rolls (a leaf module)
//
// ⚠️ THE CMS IMPORTS THIS FILE ACROSS THE PROJECT BOUNDARY (the item editor, the ledger, the audits,
// the pack check). Pure: its one import (`rareTables.js`) is pure too.

import { rareEntryShare } from './rareTables.js';

/**
 * `chest: { skill, entries: [{ itemId, weight, minQty, maxQty }] }` on an item makes it its skill's
 * Treasure Chest. A finished cycle in that skill may drop one (at the hero's chest chance,
 * `systems/board/TreasureChests.js`); using one from the Bank rolls its table once a copy
 * (`systems/inventory/ItemUse.js`): one entry picked by weight, as a Rare Loot table picks its find
 * (`rareTables.pickRareEntry`), its amount rolled over `minQty` to `maxQty` (missing: 1). The table
 * has no chance of its own: opening a chest always gives.
 *
 * An entry naming no item, with no weight above 0 or nothing in its range is no entry; a chest whose
 * every entry is gone, or with no skill, is no chest: it never drops and the Bank offers no Use.
 *
 * Read per item and kept (a `WeakMap` on the definition object), as `rareTables.js` does.
 */

const cache = new WeakMap();
const NONE = Symbol('none');

const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const whole = (v, fallback) => {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) && n >= 0 ? n : fallback;
};

function normalise(raw) {
    const skill = text(raw?.skill);
    if (!skill) return null;
    const entries = (Array.isArray(raw.entries) ? raw.entries : [])
        .map((e) => {
            const min = whole(e?.minQty ?? e?.quantity, 1);
            const max = whole(e?.maxQty ?? e?.quantity, min);
            return { itemId: text(e?.itemId), weight: Number(e?.weight), minQty: Math.min(min, max), maxQty: Math.max(min, max) };
        })
        .filter((e) => e.itemId && Number.isFinite(e.weight) && e.weight > 0 && e.maxQty > 0)
        .map((e) => Object.freeze(e));
    if (!entries.length) return null;
    const total = entries.reduce((sum, e) => sum + e.weight, 0);
    return Object.freeze({ skill, entries: Object.freeze(entries), total });
}

/**
 * An item's chest, `{ skill, entries, total }` (`total`: the entries' summed weight, so the table
 * reads as a Rare Loot table does), or null when it is no chest.
 */
export function chestOf(item) {
    if (!item || typeof item !== 'object' || !item.chest || typeof item.chest !== 'object') return null;
    let chest = cache.get(item);
    if (chest === undefined) {
        chest = normalise(item.chest) || NONE;
        cache.set(item, chest);
    }
    return chest === NONE ? null : chest;
}

/** The skill an item's chest names, as authored, usable table or not; null for an item with no `chest`. */
function chestSkillOf(item) {
    return item && typeof item === 'object' && item.chest && typeof item.chest === 'object' ? text(item.chest.skill) : null;
}

/**
 * The id of `skill`'s Treasure Chest among `items` (keyed by id): the first, in the items' order,
 * whose chest is usable and names that skill. Null when the skill has none yet. Draws nothing.
 */
export function chestItemFor(items, skill) {
    if (!skill) return null;
    for (const [key, def] of Object.entries(items || {})) {
        if (chestOf(def)?.skill === skill) return def.id || key;
    }
    return null;
}

/** Each entry of a chest with its share of the openings, 0 to 1, in table order. */
export function chestEntryShares(chest) {
    return chest ? chest.entries.map((entry) => ({ entry, share: rareEntryShare(chest, entry) })) : [];
}

const nameOf = (def, id) => def?.name || id;

/**
 * What is wrong with the chests among `items`, as the rule modules say it:
 * `[{ entityType, entityId, entityName, field, message }]`. A chest with no table, one naming no
 * skill (`isSkill`, when given, says which ids are skills), an entry naming an item not in `items`
 * (skipped when `checkItems` is false: a pack check sees only the pack), a second chest for one
 * skill, and an item with both a Use and a chest.
 */
export function chestFindings({ items = {}, isSkill = null, checkItems = true } = {}) {
    const out = [];
    const first = new Map();
    for (const [key, def] of Object.entries(items || {})) {
        if (!def || typeof def !== 'object' || def.chest == null) continue;
        const id = def.id || key;
        const push = (message) => out.push({ entityType: 'Item', entityId: id, entityName: nameOf(def, id), field: 'chest', message });
        const skill = chestSkillOf(def);
        if (!skill) {
            push('is a Treasure Chest naming no skill: choose the skill whose cycles drop it');
            continue;
        }
        if (isSkill && !isSkill(skill)) push(`is a Treasure Chest for "${skill}", which is not a skill`);
        const chest = chestOf(def);
        if (!chest) {
            push(`is a Treasure Chest with no table: no entry names an item with a weight and an amount above 0, so it never drops and the Bank offers no Use`);
            continue;
        }
        if (checkItems) {
            for (const entry of chest.entries) {
                if (!items[entry.itemId]) push(`has a chest table naming "${entry.itemId}", which is not an item: opening a chest that rolls it gives nothing`);
            }
        }
        if (def.use != null) push('has both a Use and a chest table: using it opens the chest, and the Use\'s drops never pay');
        if (first.has(skill)) push(`is a second Treasure Chest for ${skill} (after "${first.get(skill)}"): a cycle drops only the first`);
        else first.set(skill, id);
    }
    return out;
}
