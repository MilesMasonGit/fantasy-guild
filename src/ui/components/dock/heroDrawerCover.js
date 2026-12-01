// Where the open Hero drawer's top edge stands on the screen, for the panels it is drawn over (the
// Bank's list pads its foot by what the drawer covers, so its last items can still be scrolled to).

import { useSyncExternalStore } from 'react';

/** The open drawer's top edge at rest, in screen px, or null while it is closed. */
let coverTop = null;
const listeners = new Set();

/** Set by the Hero drawer as it opens, changes size or closes. */
export function setHeroDrawerCover(top) {
    const next = Number.isFinite(top) ? Math.round(top) : null;
    if (next === coverTop) return;
    coverTop = next;
    for (const fn of [...listeners]) fn();
}

const subscribe = (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
};
const snapshot = () => coverTop;

/** The open Hero drawer's top edge in screen px, or null; kept current. */
export function useHeroDrawerCover() {
    return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/**
 * The drawer's top edge at rest, whatever its slide: it stands on its containing block's bottom
 * edge, so the slide's transform is left out.
 */
export function restingTopOf(el) {
    const parent = el?.offsetParent;
    if (!parent) return null;
    return parent.getBoundingClientRect().bottom - el.offsetHeight;
}
