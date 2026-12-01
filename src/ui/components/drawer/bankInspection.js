// Which item the Bank's Item drawer shows. The Bank's list picks it; the drawer, a sibling of the
// Bank's panel on the screen's far side, draws it. A plain module store, so neither component has
// to hold the other.

import { useEffect, useSyncExternalStore } from 'react';

/**
 * The last item the player clicked, kept for the session (the Bank closing keeps it):
 * `{ id, fromHero }`, `fromHero` when it was clicked in a hero's inventory, or null.
 */
let lastPick = null;
/** What the drawer shows now: `{ id, count, template }`, or null for the calm empty state. */
let shown = null;
/** How many Bank lists are mounted: a hero's item is inspected only while the Bank is open. */
let openLists = 0;
const listeners = new Set();
const pickListeners = new Set();

const emit = () => { for (const fn of [...listeners]) fn(); };
const emitPick = () => { for (const fn of [...pickListeners]) fn(); };

/** Remember a click on an item: the drawer shows it while the Bank holds it (or, from a hero, at all). */
export function pickBankItem(id, { fromHero = false } = {}) {
    lastPick = id ? { id, fromHero: !!fromHero } : null;
    emitPick();
}

/** The last item clicked this session, `{ id, fromHero }`, or null. */
export function lastPickedBankItem() {
    return lastPick;
}

/**
 * A click on an item a hero carries: with the Bank open, the drawer shows it, as a click on a Bank
 * tile does. @returns {boolean} whether the Bank was open to take it
 */
export function inspectFromHero(id) {
    if (openLists === 0 || !id) return false;
    pickBankItem(id, { fromHero: true });
    return true;
}

/**
 * The entry the drawer should show, from the Bank's stocked entries: the item picked while the
 * Bank still holds it; else an item picked from a hero, with the Bank's none (a worn copy is not
 * the Bank's); else the first item of the open tab, else null.
 */
export function chooseShownEntry(stocked, pick, firstOfTab, templateOf = () => null) {
    const picked = pick ? stocked.find(e => e.id === pick.id) : null;
    if (picked) return picked;
    const template = pick?.fromHero ? templateOf(pick.id) : null;
    if (template) return { id: pick.id, count: 0, template };
    return firstOfTab || null;
}

/** Set by the Bank's list whenever what it would show changes. */
export function setShownBankEntry(entry) {
    const next = entry || null;
    if (next === shown) return;
    if (next && shown && next.id === shown.id && next.count === shown.count && next.template === shown.template) return;
    shown = next;
    emit();
}

const subscribe = (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
};
const snapshot = () => shown;

/** The entry the Item drawer shows, kept current. */
export function useShownBankEntry() {
    return useSyncExternalStore(subscribe, snapshot, snapshot);
}

const subscribePick = (fn) => {
    pickListeners.add(fn);
    return () => pickListeners.delete(fn);
};

/** The Bank's list: the last pick, kept current, and the Bank counted open while it is mounted. */
export function useBankPick() {
    useEffect(() => {
        openLists += 1;
        return () => { openLists -= 1; };
    }, []);
    return useSyncExternalStore(subscribePick, lastPickedBankItem, lastPickedBankItem);
}

/** Tests only: forget the session's pick and what is shown. */
export function resetBankInspection() {
    lastPick = null;
    shown = null;
    emit();
    emitPick();
}
