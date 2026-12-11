import { useEffect, useRef } from 'react';
import { cn } from '../../utils/cn.js';
import { animateFx } from '../board/fx/oneShot.js';

/**
 * One line of text that may be cut short: at rest it is cut with an ellipsis; while hovered, and
 * only if it is cut, it slides slowly left to show its end, holds there, slides back and starts
 * again, until the pointer leaves. Text that fits never moves. `hoverOn` is a selector for the
 * element whose hover starts it (the bar or row the name titles), the text itself when left out.
 * With less motion asked for, the hover shows the end at once, without sliding.
 *
 * The slide is one Web Animation on the inner span (`animateFx`), made on the hover and cancelled on leaving;
 * it moves in whole pixels. `textProps` go on that inner span, the rest on the outer element.
 */

/** How fast the name slides to its end, px per second. */
export const SCROLL_PX_PER_S = 30;
/** How fast it slides back to the start, px per second. */
export const SCROLL_BACK_PX_PER_S = 120;
/** How long it holds at the start before sliding, ms. */
export const SCROLL_HOLD_START_MS = 700;
/** How long it holds at the end, ms. */
export const SCROLL_HOLD_END_MS = 1200;

/**
 * The slide for a name `overPx` wider than its room: one loop's keyframes and length, every move
 * in whole-pixel steps. Null when the name fits.
 *
 * @param {number} overPx
 * @returns {{ keyframes: Keyframe[], duration: number } | null}
 */
export function scrollPlan(overPx) {
    const over = Math.ceil(overPx);
    if (!(over > 0)) return null;
    const go = (over / SCROLL_PX_PER_S) * 1000;
    const back = (over / SCROLL_BACK_PX_PER_S) * 1000;
    const duration = SCROLL_HOLD_START_MS + go + SCROLL_HOLD_END_MS + back;
    const at = (ms) => ms / duration;
    const start = 'translateX(0px)';
    const end = `translateX(-${over}px)`;
    const steps = `steps(${over}, end)`;
    return {
        duration,
        keyframes: [
            { offset: 0, transform: start },
            { offset: at(SCROLL_HOLD_START_MS), transform: start, easing: steps },
            { offset: at(SCROLL_HOLD_START_MS + go), transform: end },
            { offset: at(SCROLL_HOLD_START_MS + go + SCROLL_HOLD_END_MS), transform: end, easing: steps },
            { offset: 1, transform: start }
        ]
    };
}

const lessMotion = () => {
    try {
        return !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    } catch {
        return false;
    }
};

/** How far past its room the text runs, px (0 when it fits). */
const overflowOf = (el) => Math.max(0, (el.scrollWidth || 0) - (el.clientWidth || 0));

/**
 * Starts and stops the slide on `ref`'s element as `hoverOn` (or the element) is hovered. No React
 * state: it writes the inner span's style and the outer's `data-scroll-name` directly.
 */
function useScrollOnHover(ref, hoverOn) {
    useEffect(() => {
        const el = ref.current;
        if (!el) return undefined;
        const target = (hoverOn && el.closest(hoverOn)) || el;
        let anim = null;
        const stop = () => {
            anim?.cancel();
            anim = null;
            const text = el.firstElementChild;
            if (text) {
                text.style.transform = '';
                text.style.display = '';
            }
            el.style.textOverflow = '';
            delete el.dataset.scrollName;
        };
        const begin = () => {
            stop();
            const text = el.firstElementChild;
            const plan = text ? scrollPlan(overflowOf(el)) : null;
            if (!plan) return;
            // The ellipsis would ride along with the text; a transform needs a box to move.
            el.style.textOverflow = 'clip';
            text.style.display = 'inline-block';
            anim = lessMotion() ? null : animateFx(text, plan.keyframes, { duration: plan.duration, iterations: Infinity });
            if (anim) {
                el.dataset.scrollName = 'moving';
                return;
            }
            text.style.transform = plan.keyframes[2].transform;
            el.dataset.scrollName = 'still';
        };
        target.addEventListener('pointerenter', begin);
        target.addEventListener('pointerleave', stop);
        return () => {
            target.removeEventListener('pointerenter', begin);
            target.removeEventListener('pointerleave', stop);
            stop();
        };
    }, [ref, hoverOn]);
}

export const ScrollingName = ({ as: Tag = 'span', hoverOn, className, textProps, children, ...rest }) => {
    const ref = useRef(null);
    useScrollOnHover(ref, hoverOn);
    return (
        <Tag ref={ref} data-scroll-name-box="" className={cn('min-w-0 whitespace-nowrap overflow-hidden text-ellipsis', className)} {...rest}>
            <span data-scroll-name-text="" {...textProps}>{children}</span>
        </Tag>
    );
};

export default ScrollingName;
