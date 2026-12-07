import { useEffect, useLayoutEffect, useRef } from 'react';
import { useEscapeLayer } from './escapeLayers.js';

/**
 * How every screen and floating thing closes, in one place (owner ruling, the side screens):
 * - **Every one** closes on its X and on Escape. Escape closes the topmost open thing first
 *   (`escapeLayers.js`).
 * - **Small floating things** (a Token card, the hero panel, an item's drawer opened on its own,
 *   a menu) also close on a press outside them.
 * - **Big screens** (Bank, Shop, Atlas, Guild Hall, Encyclopedia, Guidebook) and windows never
 *   close on a press outside: a stray click must not throw the player out of a screen.
 */
export const CLOSES = Object.freeze({ SMALL: 'small', BIG: 'big' });

/** Whether `e` (a press) landed inside `el`, judged on the path as dispatched (a press may remove its own target). */
export function pressedWithin(e, el) {
    if (!el) return false;
    const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
    return path.includes(el) || (e.target instanceof Node && el.contains(e.target));
}

/**
 * While `active`, a press anywhere outside `boxes` calls `onOutside`, unless `keepOpen(e)` says the
 * press belongs to the thing (a Token switching the card, the hero bar choosing a hero).
 * ⚠️ Heard in the capture phase, so a press on something that stops its own events (a drag
 * handle, a button) still counts. `event` is `pointerdown` by default; the Token card listens for
 * `click`, which a drag never sends, so a hero dragged to a Token leaves its card open.
 * @param {boolean} active
 * @param {Array<{ current: Element|null }>} boxes refs of what counts as inside
 * @param {() => void} onOutside
 * @param {((e: Event) => boolean) | null} [keepOpen]
 * @param {'pointerdown'|'click'} [event]
 */
export function useOutsidePress(active, boxes, onOutside, keepOpen = null, event = 'pointerdown') {
    const latest = useRef({ boxes, onOutside, keepOpen });
    useLayoutEffect(() => { latest.current = { boxes, onOutside, keepOpen }; });
    useEffect(() => {
        if (!active || typeof document === 'undefined') return undefined;
        const onPress = (e) => {
            const { boxes: inside, onOutside: close, keepOpen: keep } = latest.current;
            if (inside.some(ref => pressedWithin(e, ref?.current))) return;
            if (keep?.(e)) return;
            close?.();
        };
        document.addEventListener(event, onPress, true);
        return () => document.removeEventListener(event, onPress, true);
    }, [active, event]);
}

/**
 * The closing rule for one screen or floating thing, while `open`: Escape (as a layer, topmost
 * first) always, and for a {@link CLOSES.SMALL} thing a press outside `boxes` too.
 * @param {boolean} open
 * @param {(() => void) | null} onClose null: holds Escape but closes nothing (a window with no X)
 * @param {{ kind?: string, boxes?: Array<{ current: Element|null }>,
 *   keepOpen?: ((e: Event) => boolean) | null, layerKey?: unknown, event?: 'pointerdown'|'click' }} [options]
 */
export function useClosing(open, onClose, { kind = CLOSES.BIG, boxes = [], keepOpen = null, layerKey = null, event = 'pointerdown' } = {}) {
    useEscapeLayer(open, onClose, layerKey);
    useOutsidePress(open && kind === CLOSES.SMALL && typeof onClose === 'function', boxes, onClose, keepOpen, event);
}

/** Whether `e` landed on something matching `selector` (an element of the page, not a text node). */
export function pressedOn(e, selector) {
    const el = e.target instanceof Element ? e.target : e.target?.parentElement;
    return !!el?.closest?.(selector);
}
