import { useSyncExternalStore } from 'react';

/**
 * What the "look here" outline (`OUTLINE_KINDS.look`) marks on the mat, by who asked:
 * - `summary`: every Token of the hovered Token Summary row's type;
 * - `limes`: a tutorial step's target Token, or every Token of a type;
 * - `banner`: a hovered banner's Tokens and heroes;
 * - `pulse`: a clicked banner's Tokens and heroes, for the pulse's length (`bannerHighlight.js`).
 * Each Token and hero reads only its own answer, so it redraws only as it lights or goes out, and
 * nothing runs while nothing is asked.
 */
export const LOOK_SOURCE = Object.freeze({ SUMMARY: 'summary', LIMES: 'limes', BANNER: 'banner', PULSE: 'pulse' });

const EMPTY = Object.freeze({ tokenIds: new Set(), tokenTypes: new Set(), heroIds: new Set() });
const bySource = new Map();
const listeners = new Set();

function emit() {
    for (const fn of listeners) fn();
}

const asSet = (list) => new Set((list || []).filter(v => v != null).map(String));

/**
 * Mark exactly these for `source` (anything it marked before goes out). Empty clears it.
 * @param {string} source one of `LOOK_SOURCE`
 * @param {{tokenIds?: string[], tokenTypes?: string[], heroIds?: string[]}} [marks]
 */
export function setLookHere(source, { tokenIds, tokenTypes, heroIds } = {}) {
    const next = { tokenIds: asSet(tokenIds), tokenTypes: asSet(tokenTypes), heroIds: asSet(heroIds) };
    const empty = !next.tokenIds.size && !next.tokenTypes.size && !next.heroIds.size;
    if (empty && !bySource.has(source)) return;
    if (empty) bySource.delete(source);
    else bySource.set(source, next);
    emit();
}

/** Every source cleared (tests). */
export function clearLookHere() {
    if (!bySource.size) return;
    bySource.clear();
    emit();
}

const marksOf = (source) => bySource.get(source) || EMPTY;

/**
 * Whether Token `id` (of type `typeId`) is marked: `'pulse'` while a clicked banner's pulse plays
 * on it, `'look'` for any other source, else null.
 */
export function tokenLookOf(id, typeId) {
    if (!bySource.size) return null;
    const hit = (m) => m.tokenIds.has(String(id)) || (typeId != null && m.tokenTypes.has(String(typeId)));
    if (hit(marksOf(LOOK_SOURCE.PULSE))) return 'pulse';
    for (const [source, m] of bySource) if (source !== LOOK_SOURCE.PULSE && hit(m)) return 'look';
    return null;
}

/** Whether hero `id` is marked: `'pulse'`, `'look'` or null, as {@link tokenLookOf}. */
export function heroLookOf(id) {
    if (!bySource.size) return null;
    if (marksOf(LOOK_SOURCE.PULSE).heroIds.has(String(id))) return 'pulse';
    for (const [source, m] of bySource) if (source !== LOOK_SOURCE.PULSE && m.heroIds.has(String(id))) return 'look';
    return null;
}

function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

/** Token `id`'s mark; redraws its caller only when that answer changes. */
export function useTokenLook(id, typeId) {
    return useSyncExternalStore(subscribe, () => tokenLookOf(id, typeId), () => null);
}

/** Hero `id`'s mark; redraws its caller only when that answer changes. */
export function useHeroLook(id) {
    return useSyncExternalStore(subscribe, () => heroLookOf(id), () => null);
}
