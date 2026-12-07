import { useClosing, CLOSES } from '../utils/closing.js';

/** The nav's views that Escape closes; Settings is a window and closes itself. */
export const NAV_VIEWS = Object.freeze(['guild', 'bank', 'shop', 'atlas', 'encyclopedia']);

/**
 * The open nav view (the Guild Hall, the Bank, the Shop, the Atlas, the Encyclopedia) is a big
 * screen: Escape closes it as one layer; a stray click never does. The Guild Hall closes through
 * `closeHall` (it also drops the star its drawer shows), the rest through the nav's toggle.
 * @param {{ isNavActive: (view: string) => boolean, navToggle: (view: string) => void, closeHall: () => void }} nav
 * @returns {string|null} the open view
 */
export function useViewClosing({ isNavActive, navToggle, closeHall }) {
    const openView = NAV_VIEWS.find(view => isNavActive(view)) || null;
    useClosing(!!openView, () => {
        if (openView === 'guild') closeHall();
        else if (openView) navToggle(openView);
    }, { kind: CLOSES.BIG, layerKey: openView });
    return openView;
}
