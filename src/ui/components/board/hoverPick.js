import { useSyncExternalStore } from 'react';
import { MAT_Z } from './matLayers.js';

/**
 * One thing on the mat is hovered at a time: the one drawn on top under the pointer. Picked by
 * the mat's own draw order (`matLayers.js`): floor loot over every hero, every hero over every
 * Token and flag. A flag and a Token share the stack's range; which of them has the pointer is
 * the mat's to say before it asks here (a flag's cloth in front of a Token keeps the pointer).
 */
export const HOVER_KIND = Object.freeze({ LOOT: 'loot', HERO: 'hero', TOKEN: 'token', FLAG: 'flag' });

const RANKED = [
    [HOVER_KIND.LOOT, MAT_Z.LOOT],
    [HOVER_KIND.HERO, MAT_Z.STANDING_HERO],
    [HOVER_KIND.TOKEN, MAT_Z.TOKEN_BASE + 1],
    [HOVER_KIND.FLAG, MAT_Z.TOKEN_BASE]
].sort((a, b) => b[1] - a[1]).map(([kind]) => kind);

const NOTHING = Object.freeze({ kind: null, id: null });

/**
 * The top one of what lies under the pointer.
 * @param {{loot?: string|null, hero?: string|null, token?: string|null, flag?: string|null}} under
 *   the id of each kind under the pointer (a flag's: its hero's)
 * @returns {{kind: string|null, id: string|null}}
 */
export function topHover(under) {
    for (const kind of RANKED) {
        const id = under?.[kind];
        if (id != null) return { kind, id };
    }
    return NOTHING;
}

/**
 * The floor loot the pointer is on, kept outside the mat's render so a pile's hover redraws that
 * pile alone. Each new hover is a new turn, so a pile's rest is counted for this hover only.
 */
let current = { id: null, turn: 0 };
const listeners = new Set();

/** The pile hovered now, if one is. */
export function hoveredLootId() {
    return current.id;
}

/** Hovers `id` (null: none). @returns {boolean} whether the hover changed */
export function setHoveredLoot(id) {
    const next = id ?? null;
    if (current.id === next) return false;
    current = { id: next, turn: next == null ? current.turn : current.turn + 1 };
    for (const fn of listeners) fn();
    return true;
}

/** A pile gone from the floor takes its hover with it. */
export function dropLootHover(id) {
    if (current.id === id) setHoveredLoot(null);
}

function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

/** This pile's hover turn while it is hovered, 0 while it is not. */
export function useLootHoverTurn(id) {
    return useSyncExternalStore(subscribe, () => (current.id === id ? current.turn : 0));
}
