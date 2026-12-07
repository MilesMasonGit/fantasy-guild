// Which item the Bank's Item drawer shows. The Bank's list picks it; the drawer, a sibling of the
// Bank's panel on the screen's far side, draws it. A plain module store, so neither component has
// to hold the other.

import { useEffect, useSyncExternalStore } from 'react';

/**
 * The last item the player clicked, kept for the session (the Bank closing keeps it):
 * `{ id, fromHero, heroId, slot }`, `fromHero` when it was clicked in a hero's inventory (then
 * `heroId` and `slot` say where it is worn, for the drawer's Unequip), or null.
 */
let lastPick = null;
/**
 * Whether the Item drawer is open on its own, without the Bank: a right-click on a hero's slot or
 * a card's loot row opens it there (`inspectItem`). The Bank opening takes it over.
 */
let loneOpen = false;
const loneListeners = new Set();
const emitLone = () => { for (const fn of [...loneListeners]) fn(); };
/** What the drawer shows now: `{ id, count, template }`, or null for the calm empty state. */
let shown = null;
/** How many Bank lists are mounted: a hero's item is inspected only while the Bank is open. */
let openLists = 0;
const listeners = new Set();
const pickListeners = new Set();

const emit = () => { for (const fn of [...listeners]) fn(); };
const emitPick = () => { for (const fn of [...pickListeners]) fn(); };

/** Remember a click on an item: the drawer shows it while the Bank holds it (or, from a hero, at all). */
export function pickBankItem(id, { fromHero = false, heroId = null, slot = null } = {}) {
    lastPick = id ? { id, fromHero: !!fromHero, heroId: fromHero ? heroId : null, slot: fromHero ? slot : null } : null;
    emitPick();
}

/** The last item clicked this session, `{ id, fromHero }`, or null. */
export function lastPickedBankItem() {
    return lastPick;
}

/**
 * A click on an item a hero carries: with the Bank (or the drawer on its own) open, the drawer
 * shows it, as a click on a Bank tile does. `where` is the hero and slot it is worn in.
 * @returns {boolean} whether the drawer was open to take it
 */
export function inspectFromHero(id, where = {}) {
    if ((openLists === 0 && !loneOpen) || !id) return false;
    pickBankItem(id, { fromHero: true, heroId: where.heroId ?? null, slot: where.slot ?? null });
    return true;
}

/**
 * A right-click on an item anywhere (a hero's slot, a card's loot row): the Item drawer shows it,
 * in the Bank's drawer while the Bank is open, else in the drawer opened on its own. `where` is
 * the hero and slot it is worn in, for a hero's item.
 */
export function inspectItem(id, where = null) {
    if (!id) return;
    if (where?.heroId != null) pickBankItem(id, { fromHero: true, heroId: where.heroId, slot: where.slot ?? null });
    else pickBankItem(id, { fromHero: true });
    if (openLists === 0 && !loneOpen) {
        loneOpen = true;
        emitLone();
    }
}

/** Close the drawer opened on its own (its X, Escape, a press outside, the Bank taking it over). */
export function closeLoneItem() {
    if (!loneOpen) return;
    loneOpen = false;
    emitLone();
}

/** Whether the Item drawer is open on its own. */
export function isLoneItemOpen() {
    return loneOpen;
}

const subscribeLone = (fn) => {
    loneListeners.add(fn);
    return () => loneListeners.delete(fn);
};
const loneSnapshot = () => loneOpen;

/** Whether the Item drawer is open on its own, kept current. */
export function useLoneItemOpen() {
    return useSyncExternalStore(subscribeLone, loneSnapshot, loneSnapshot);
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

/** The last pick, kept current (without counting the Bank open). */
export function usePickedItem() {
    return useSyncExternalStore(subscribePick, lastPickedBankItem, lastPickedBankItem);
}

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
    loneOpen = false;
    emit();
    emitPick();
    emitLone();
}
