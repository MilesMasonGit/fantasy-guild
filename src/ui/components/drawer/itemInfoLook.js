// ⚠️ Prototype switch for the item-info screenshot page: null keeps today's tooltip and drawer;
// 'A', 'B' or 'C' draws the new layout in that look. Set only by the capture script; it goes once
// the owner has picked a look.

import { useSyncExternalStore } from 'react';

export const ITEM_INFO_LOOKS = Object.freeze(['A', 'B', 'C']);

let look = null;
const listeners = new Set();

export function setItemInfoLook(next) {
    const value = ITEM_INFO_LOOKS.includes(next) ? next : null;
    if (value === look) return;
    look = value;
    for (const fn of [...listeners]) fn();
}

const subscribe = (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
};
const snapshot = () => look;

export function useItemInfoLook() {
    return useSyncExternalStore(subscribe, snapshot, snapshot);
}
