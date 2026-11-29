// a Token's rare drop table: one chance a cycle or kill, then one find picked by weight (a leaf module)
//
// ⚠️ THE CMS IMPORTS THIS FILE ACROSS THE PROJECT BOUNDARY (through `cms/src/utils/constants.js` and
// the ledger). Pure: its imports (`catchPools.js`, `mastery.js`) are pure too, so both sides can load it.

import { pickCatchIndex } from './catchPools.js';
import { MAX_MASTERY_LEVEL } from './mastery.js';

/**
 * A Token type's rare drop table: `rareTable: { chance, entries: [{ itemId, weight, minQty, maxQty }] }`.
 *
 * - `chance`: percent a cycle (or a kill) rolls the table, decimals allowed (0.5 is one in two
 *   hundred). Lucky widens it, with this chance as its base.
 * - `entries`: a weighted pick, as a catch pool's: weights are relative (50, 40, 10 reads as 50 %,
 *   40 %, 10 % of the table's hits). One entry drops per hit, its quantity rolled over `minQty` to
 *   `maxQty` (missing: 1), then landed like any output line.
 * - An entry's `masteryLevel` (1 to 99, optional): a **mastery find**, in the table only once the
 *   guild's mastery of the Token's kind has reached that level (Science's 99 find). Below it the
 *   entry is not there at all: its weight counts for nothing, and a table whose every entry is
 *   closed is no table.
 *
 * Any Token kind with drops may carry one: a vein, a tree, a station, water, an enemy. A table with
 * no chance above 0 or no entry with an item and a weight above 0 is no table: nothing rolls, and
 * Lucky does nothing there.
 *
 * Read per Token type and kept (a `WeakMap` on the definition object), as `catchPools.js` does.
 */

const cache = new WeakMap();
const NONE = Symbol('none');

const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const whole = (v, fallback) => {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) && n >= 0 ? n : fallback;
};

/** The level a mastery find opens at, or 0 for an entry always in the table. */
function opensAt(raw) {
    const n = Number(raw?.masteryLevel);
    return Number.isInteger(n) && n > 1 && n <= MAX_MASTERY_LEVEL ? n : 0;
}

function tableFrom(chance, entries) {
    if (!entries.length) return null;
    const total = entries.reduce((sum, e) => sum + e.weight, 0);
    return Object.freeze({ chance, entries: Object.freeze(entries), total });
}

/**
 * The table as authored, every entry kept with the level it opens at (`masteryLevel`, 0 for always),
 * the levels that open something in `gates` (ascending), and the table open at each gate, made on
 * first ask. Null when no chance or no usable entry.
 */
function normalise(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const chance = Number(raw.chance);
    if (!Number.isFinite(chance) || chance <= 0) return null;
    const all = (Array.isArray(raw.entries) ? raw.entries : [])
        .map(e => {
            const min = whole(e?.minQty ?? e?.quantity, 1);
            const max = whole(e?.maxQty ?? e?.quantity, min);
            const gate = opensAt(e);
            return { itemId: text(e?.itemId), weight: Number(e?.weight), minQty: Math.min(min, max), maxQty: Math.max(min, max), ...(gate ? { masteryLevel: gate } : {}) };
        })
        .filter(e => e.itemId && Number.isFinite(e.weight) && e.weight > 0 && e.maxQty > 0)
        .map(e => Object.freeze(e));
    if (!all.length) return null;
    const capped = Math.min(100, chance);
    const gates = [...new Set(all.map(e => e.masteryLevel || 0))].filter(g => g > 0).sort((a, b) => a - b);
    return { chance: capped, all, gates, open: new Map([[0, tableFrom(capped, all.filter(e => !e.masteryLevel))]]) };
}

/** The shape kept per definition: null for no table. */
function shapeOf(def) {
    if (!def || typeof def !== 'object' || !def.rareTable) return null;
    let shape = cache.get(def);
    if (shape === undefined) {
        shape = normalise(def.rareTable) || NONE;
        cache.set(def, shape);
    }
    return shape === NONE ? null : shape;
}

/**
 * A Token type's usable rare table at a kind's mastery `level` (missing: 1, where no mastery find is
 * open), `{ chance, entries, total }` (`total`: the open entries' summed weight), or null for none.
 * Kept per definition and per level that opens something.
 */
export function rareTableOf(def, level = 1) {
    const shape = shapeOf(def);
    if (!shape) return null;
    let gate = 0;
    for (const g of shape.gates) if (g <= level) gate = g;
    let table = shape.open.get(gate);
    if (table === undefined) {
        table = tableFrom(shape.chance, shape.all.filter(e => !e.masteryLevel || e.masteryLevel <= gate));
        shape.open.set(gate, table);
    }
    return table;
}

/** Whether a Token type's rare table has a mastery find, so the level of its kind decides what is open. */
export function hasMasteryFinds(def) {
    return (shapeOf(def)?.gates.length || 0) > 0;
}

/** A Token type's mastery finds as authored (`{ itemId, weight, minQty, maxQty, masteryLevel }`), open or not. */
export function masteryFindsOf(def) {
    return (shapeOf(def)?.all || []).filter(e => e.masteryLevel);
}

/**
 * The chance (percent) a Token type's rare table rolls before Lucky, or null when it has none.
 * Pure: what the effect breakdown takes as Lucky's base.
 */
export function rareTableChance(def, level = 1) {
    return rareTableOf(def, level)?.chance ?? null;
}

/** An entry's share of its table's hits, 0 to 1. */
export function rareEntryShare(table, entry) {
    return table?.total > 0 ? Math.max(0, Number(entry?.weight) || 0) / table.total : 0;
}

/**
 * Each entry with its own chance (percent) a cycle drops it: the table's chance (`chance`, Lucky
 * already counted if the caller has) times the entry's share. In table order.
 */
export function rareEntryChances(table, chance = table?.chance) {
    if (!table) return [];
    const c = Math.max(0, Math.min(100, Number(chance) || 0));
    return table.entries.map(entry => ({ entry, chance: c * rareEntryShare(table, entry) }));
}

/**
 * A table's rarest entry: the one with the lowest chance a cycle, which is the lowest weight, the
 * first in table order among equals. Null for no table. Draws nothing (Fortune's sure find).
 */
export function rarestEntry(table) {
    if (!table) return null;
    let best = null;
    for (const entry of table.entries) if (!best || entry.weight < best.weight) best = entry;
    return best;
}

/**
 * The entry a hit picks, by weight: one draw, none when the table holds one entry
 * (`catchPools.pickCatchIndex`).
 */
export function pickRareEntry(table, random = Math.random) {
    if (!table) return null;
    const index = pickCatchIndex(table.entries.map(e => e.weight), random);
    return index == null ? null : table.entries[index];
}
