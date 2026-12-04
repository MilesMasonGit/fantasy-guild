import { useLayoutEffect, useState } from 'react';

/**
 * Rounds a measured width up to whole px, and up again to an even number when `even` is set: an
 * even box centred in an even room lands on a whole pixel, so its edges stay crisp.
 */
export function wholePx(w, even = false) {
    if (!Number.isFinite(w) || w <= 0) return 0;
    const up = Math.ceil(w - 1e-6);
    return even && up % 2 ? up + 1 : up;
}

/**
 * The drawn width of `ref`'s element in whole px ({@link wholePx}), 0 until measured. Kept
 * current through the element's own resizes (a coin count gaining a digit, a renamed place).
 * Measure an element sized by its content (`w-max`), not the box being sized from it, or the
 * two feed each other.
 */
export function useWholeWidth(ref, even = false) {
    const [w, setW] = useState(0);
    useLayoutEffect(() => {
        const measure = () => {
            const el = ref.current;
            if (!el) return;
            const next = wholePx(el.getBoundingClientRect().width, even);
            setW(prev => (prev === next ? prev : next));
        };
        measure();
        const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
        if (ro && ref.current) ro.observe(ref.current);
        return () => ro?.disconnect();
    }, [ref, even]);
    return w;
}
