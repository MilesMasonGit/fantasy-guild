import { useSyncExternalStore } from 'react';

/**
 * The fight windows (owner, 2026-11-05): one window per hero, several open at once. A window
 * belongs to its hero, not to one fight: it shows whatever they fight next, and the last result
 * between fights, until it is closed. A window is open (drawn over the mat, where it was put or
 * dragged) or minimized (only then a tab in the strip above the hero bar). UI state only.
 *
 * An enemy's card opens one more kind: the window on that enemy at rest (`openEnemyInspect`),
 * keyed `enemy:<typeId>` in place of a hero and carrying `enemyTypeId`; it is never minimized.
 *
 * Each window: `{ heroId, minimized, x, y, anchor, away, z, tabAt, tabX, tabY }`. `x`/`y` stay null
 * until the window has been placed beside the button that opened it (`anchor`, on its `away` side);
 * `z` orders the open windows (the highest on top); `tabAt` orders the tabs (the latest at the
 * end). `tabX`/`tabY` are where its minimized pane was dragged, over the mat's room; null keeps it
 * in the strip.
 */

let windows = [];
let seq = 0;
const listeners = new Set();
/** `heroId` → `{ x, y }`: where that hero's minimized pane was last dragged, kept when it is closed. */
const tabSpots = new Map();

function set(next) {
    windows = next;
    for (const fn of [...listeners]) fn();
}

const find = (heroId) => windows.find(w => w.heroId === heroId) || null;
const replace = (heroId, patch) => set(windows.map(w => (w.heroId === heroId ? { ...w, ...patch } : w)));
const boxOf = (anchor) => (anchor ? { left: anchor.left, top: anchor.top, right: anchor.right, bottom: anchor.bottom } : null);

/**
 * Open `heroId`'s window, or bring it back and to the top when it is minimized or under another.
 * A new one is placed beside `anchor` (a DOMRect-like `{left, top, right, bottom}`) on its `away`
 * side (-1 left, 1 right): away from the fight, so the fighters stay in view.
 */
export function openFightPanel(heroId, anchor = null, away = 1) {
    if (!heroId) return;
    const had = find(heroId);
    if (had) {
        replace(heroId, { minimized: false, z: ++seq, tabAt: null });
        return;
    }
    const spot = tabSpots.get(heroId) || null;
    set([...windows, {
        heroId, minimized: false, x: null, y: null, anchor: boxOf(anchor), away: away === -1 ? -1 : 1, z: ++seq, tabAt: null,
        tabX: spot ? spot.x : null, tabY: spot ? spot.y : null
    }]);
}

/** The key an enemy's window at rest goes by, where a fight's window has its hero's id. */
export const enemyInspectKey = (typeId) => `enemy:${typeId}`;

/**
 * Open the fight window on enemy type `typeId` at rest (from its card), or bring it to the top;
 * placed as a fight's window is, beside `anchor` on its `away` side.
 */
export function openEnemyInspect(typeId, anchor = null, away = 1) {
    if (!typeId) return;
    const key = enemyInspectKey(typeId);
    if (find(key)) {
        replace(key, { minimized: false, z: ++seq, tabAt: null });
        return;
    }
    set([...windows, {
        heroId: key, enemyTypeId: typeId, minimized: false, x: null, y: null, anchor: boxOf(anchor),
        away: away === -1 ? -1 : 1, z: ++seq, tabAt: null, tabX: null, tabY: null
    }]);
}

/** Close `heroId`'s window; with no hero, the top open one. */
export function closeFightPanel(heroId = null) {
    const id = heroId ?? topOpen()?.heroId;
    if (!id || !find(id)) return;
    set(windows.filter(w => w.heroId !== id));
}

/** The fight's button: closes the hero's window when it is open, else opens or brings it back. */
export function toggleFightPanel(heroId, anchor = null, away = 1) {
    const w = find(heroId);
    if (w && !w.minimized) closeFightPanel(heroId);
    else openFightPanel(heroId, anchor, away);
}

/** Put `heroId`'s window away as a tab at the end of the strip. */
export function minimizeFightPanel(heroId) {
    const w = find(heroId);
    if (!w || w.minimized) return;
    replace(heroId, { minimized: true, tabAt: ++seq });
}

/** Bring a minimized window back where it was, on top. */
export function restoreFightPanel(heroId) {
    const w = find(heroId);
    if (w) replace(heroId, { minimized: false, z: ++seq, tabAt: null });
}

/** Put `heroId`'s open window on top of the others. */
export function raiseFightPanel(heroId) {
    const w = find(heroId);
    if (!w || w.minimized) return;
    if (w.z === seq) return;
    replace(heroId, { z: ++seq });
}

/** Move `heroId`'s window to `x`, `y` (its top-left on screen, whole pixels). */
export function moveFightPanel(heroId, x, y) {
    const w = find(heroId);
    if (!w) return;
    const nx = Math.round(x);
    const ny = Math.round(y);
    if (w.x === nx && w.y === ny) return;
    replace(heroId, { x: nx, y: ny });
}

/**
 * Move `heroId`'s minimized pane to `x`, `y` (its top-left in the mat's room, whole pixels). It
 * stays there, minimized again later or opened again after a close, until dragged elsewhere.
 */
export function moveFightTab(heroId, x, y) {
    const w = find(heroId);
    if (!w) return;
    const nx = Math.round(x);
    const ny = Math.round(y);
    tabSpots.set(heroId, { x: nx, y: ny });
    if (w.tabX === nx && w.tabY === ny) return;
    replace(heroId, { tabX: nx, tabY: ny });
}

/** Every window, in the order opened. The same array until something changes. */
export function fightWindows() {
    return windows;
}

/** The open windows, bottom to top. */
export function openFightWindows(list = windows) {
    return list.filter(w => !w.minimized).sort((a, b) => a.z - b.z);
}

/** The minimized windows, as their tabs stand from the left. */
export function fightTabs(list = windows) {
    return list.filter(w => w.minimized).sort((a, b) => a.tabAt - b.tabAt);
}

/** Whether a minimized pane was dragged out of the strip. */
export const tabPlaced = (w) => w?.tabX != null && w?.tabY != null;

function topOpen(list = windows) {
    return openFightWindows(list).at(-1) || null;
}

/** The top open window, or null: the one Escape closes. */
export function fightPanelState() {
    return topOpen();
}

/** Whether `heroId` has a window open (not minimized). */
export function isFightPanelOpen(heroId) {
    const w = find(heroId);
    return !!w && !w.minimized;
}

let openHeroesFor = null;
let openHeroesSet = new Set();

/** The heroes whose window is open, top or not (a minimized one is not). The same Set until that changes. */
export function openFightHeroes() {
    if (openHeroesFor !== windows) {
        openHeroesFor = windows;
        const next = new Set(openFightWindows(windows).map(w => w.heroId));
        const same = next.size === openHeroesSet.size && [...next].every(id => openHeroesSet.has(id));
        if (!same) openHeroesSet = next;
    }
    return openHeroesSet;
}

/** Close every window (tests only). */
export function resetFightPanels() {
    seq = 0;
    tabSpots.clear();
    if (windows.length) set([]);
}

function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

/** Every window (`fightWindows`). */
export function useFightWindows() {
    return useSyncExternalStore(subscribe, fightWindows, fightWindows);
}

/** The heroes whose window is open (`openFightHeroes`). */
export function useOpenFightHeroes() {
    return useSyncExternalStore(subscribe, openFightHeroes, openFightHeroes);
}
