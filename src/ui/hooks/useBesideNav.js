import { useLayoutEffect, useState } from 'react';
import { EventBus, UI_LISTENER } from '../../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../../systems/core/engineEvents.js';
import { measureNavPoppedReach } from '../components/nav/Bubble.jsx';

/**
 * Where a window over the open screen (Settings, the Guidebook) stops short of the bubble menu, as
 * a `left` or `right` inset in px: the bubbles stay uncovered and clickable, and choosing one
 * closes the window. Measured from the nav itself, so it follows the nav's side and size, and past
 * the furthest a hovered orb pops out with its name (`measureNavPoppedReach`).
 * ⚠️ The nav lives in the overlay's layer, under the window's: anything of it the window covers
 * is dimmed and cannot be pointed at.
 */
export function besideNavInset() {
    const nav = typeof document === 'undefined' ? null : document.querySelector('nav[data-bubble-menu-side]');
    if (!nav) return {};
    const rect = nav.getBoundingClientRect();
    const side = nav.getAttribute('data-bubble-menu-side') === 'right' ? 'right' : 'left';
    const popped = measureNavPoppedReach(nav, side, window.innerWidth);
    return side === 'right'
        ? { right: Math.max(0, Math.round(window.innerWidth - rect.left), popped) }
        : { left: Math.max(0, Math.round(rect.right), popped) };
}

const sameInset = (a, b) => a.left === b.left && a.right === b.right;

/** `besideNavInset`, kept current while `active` (a resize, the menu swapping sides). */
export function useBesideNav(active) {
    const [inset, setInset] = useState(() => (active ? besideNavInset() : {}));
    useLayoutEffect(() => {
        if (!active) return undefined;
        let observed = null;
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => measure());
        // An orb's reach is measured by the orb itself after the mat moves or the window resizes.
        const reaches = typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => measure());
        function measure() {
            const next = besideNavInset();
            setInset(prev => (sameInset(prev, next) ? prev : next));
            const nav = document.querySelector('nav[data-bubble-menu-side]');
            if (nav !== observed) {
                observer?.disconnect();
                reaches?.disconnect();
                if (nav) {
                    observer?.observe(nav);
                    reaches?.observe(nav, { subtree: true, attributes: true, attributeFilter: ['data-orb-reach'] });
                }
                observed = nav;
            }
        }
        measure();
        let frame = 0;
        // The menu's side is a setting: the nav is drawn again on the other side a frame later.
        const offSettings = EventBus.subscribe(ENGINE_EVENTS.SETTINGS_UPDATED, () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(measure);
        }, UI_LISTENER);
        window.addEventListener('resize', measure);
        return () => {
            offSettings();
            cancelAnimationFrame(frame);
            observer?.disconnect();
            reaches?.disconnect();
            window.removeEventListener('resize', measure);
        };
    }, [active]);
    return inset;
}
