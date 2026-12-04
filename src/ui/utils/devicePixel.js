import { useEffect, useState } from 'react';

/**
 * Drawing on whole device pixels. The game's own positions stay exact; only what is drawn rounds.
 *
 * ⚠️ Why a sprite's box must not stand on a fraction of a device pixel: a hero's animation sheet is
 * moved inside its box by a transform of its own (the frame), and with the box's translate on a
 * half device pixel every texel edge lands on a pixel centre, where nearest-neighbour sampling is
 * decided by rounding noise: rows and columns of the art come out 1 and 3 device px instead of 2
 * (measured in Chrome 158 at fit 0.85: a hero squashed with a row doubled). A box on a whole
 * device pixel keeps every pixel centre half a pixel from any texel edge.
 */

/** Device pixels a CSS pixel, now (1 where the browser says nothing usable). */
export function devicePixelRatioNow() {
    const r = globalThis.devicePixelRatio;
    return Number.isFinite(r) && r > 0 ? r : 1;
}

/**
 * The device pixel ratio, kept current: a window moved to a screen of another scale, or the scale
 * changed, draws again (a `resolution` media query that stops matching says so).
 */
export function useDevicePixelRatio() {
    const [ratio, setRatio] = useState(devicePixelRatioNow);
    useEffect(() => {
        const mq = typeof globalThis.matchMedia === 'function' ? globalThis.matchMedia(`(resolution: ${ratio}dppx)`) : null;
        if (!mq?.addEventListener) return undefined;
        const changed = () => setRatio(devicePixelRatioNow());
        mq.addEventListener('change', changed);
        return () => mq.removeEventListener('change', changed);
    }, [ratio]);
    return ratio;
}

/**
 * `u` (any unit) moved to the nearest place that is a whole number of device pixels, at `perUnit`
 * device px a unit: inside the mat that is the fit times the device pixel ratio.
 */
export function snapToDevice(u, perUnit) {
    if (!Number.isFinite(u) || !(perUnit > 0) || !Number.isFinite(perUnit)) return u;
    return Math.round(u * perUnit) / perUnit;
}

/** The whole device pixels between two places already on whole device pixels. */
export function devicePixelsBetween(from, to, perUnit) {
    if (!Number.isFinite(from) || !Number.isFinite(to) || !(perUnit > 0)) return 0;
    return Math.abs(Math.round((to - from) * perUnit));
}

/**
 * A walker's box (a hero, a walking enemy) placed on whole device pixels: `transform` carries the
 * across, the `translate` property the down, so each can glide in whole device pixels of its own
 * (`walkerGlide`). Mat units in, style out.
 */
export function walkerPlace(left, top, perUnit) {
    return {
        transform: `translateX(${snapToDevice(left, perUnit)}px)`,
        translate: `0px ${snapToDevice(top, perUnit)}px`
    };
}
