import { animateFx } from './oneShot.js';
import { prefersReducedMotion } from './pixelSteps.js';

/**
 * A view gliding to a new pan (the Guild Hall's sky centring on a star, the Encyclopedia's chart on
 * a box) as held poses on whole device pixels, on its own eased curve.
 * ⚠️ Not a CSS transition: Chrome runs one on the compositor through every fraction of a pixel,
 * and every picture in the view was drawn resampled for the length of the glide (measured: the
 * chart's icons blended in every shot taken mid-glide). Held poses on whole device pixels move it
 * a pixel at a time, every picture drawn pixel for texel in every frame.
 */

/** About one 60 Hz frame: how long each pose of a glide holds. */
export const GLIDE_POSE_MS = 16;

/**
 * CSS's `cubic-bezier(x1, y1, x2, y2)` as a function of the time through it, 0 to 1.
 * Solved for time by Newton's method, with halving where that stalls.
 */
export function cubicBezier(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const xAt = (s) => ((ax * s + bx) * s + cx) * s;
    const yAt = (s) => ((ay * s + by) * s + cy) * s;
    const slope = (s) => (3 * ax * s + 2 * bx) * s + cx;
    return (t) => {
        if (t <= 0) return 0;
        if (t >= 1) return 1;
        let s = t;
        for (let i = 0; i < 8; i++) {
            const err = xAt(s) - t;
            if (Math.abs(err) < 1e-7) return yAt(s);
            const d = slope(s);
            if (Math.abs(d) < 1e-6) break;
            s -= err / d;
        }
        let lo = 0, hi = 1;
        s = t;
        for (let i = 0; i < 40; i++) {
            if (xAt(s) < t) lo = s; else hi = s;
            s = (lo + hi) / 2;
        }
        return yAt(s);
    };
}

/** CSS's `ease-out`. */
export const EASE_OUT = cubicBezier(0, 0, 0.58, 1);

const onDevicePixel = (v, ratio) => Math.round(v * ratio) / ratio;

/**
 * Keyframes for a glide from pan `from` to pan `to` (CSS px) over `ms` along `ease`: a pose every
 * `poseMs`, each on the nearest whole device pixel (`ratio` device px a CSS px) and held until the
 * next, ending on `to` itself.
 * @returns {Array<object>} Web Animations keyframes on `transform`
 */
export function pixelGlideKeyframes(from, to, { ms, ease = EASE_OUT, ratio = 1, poseMs = GLIDE_POSE_MS }) {
    const poses = Math.max(1, Math.round(ms / poseMs));
    const keyframes = [];
    for (let i = 0; i < poses; i++) {
        const e = ease(i / poses);
        const x = onDevicePixel(from.x + (to.x - from.x) * e, ratio);
        const y = onDevicePixel(from.y + (to.y - from.y) * e, ratio);
        keyframes.push({ offset: i / poses, easing: 'steps(1, end)', transform: `translate(${x}px, ${y}px)` });
    }
    keyframes.push({ offset: 1, transform: `translate(${to.x}px, ${to.y}px)` });
    return keyframes;
}

/**
 * Play that glide on `el`, whose own style already stands at `to`: nothing is held after it. None
 * for no move, under reduced motion, or while drawing is paused (`animateFx`).
 * @returns {Animation|null}
 */
export function playPixelGlide(el, from, to, options) {
    if (!el || !from || !to || prefersReducedMotion()) return null;
    if (Math.abs(from.x - to.x) < 0.01 && Math.abs(from.y - to.y) < 0.01) return null;
    return animateFx(el, pixelGlideKeyframes(from, to, options), { duration: options.ms });
}

/**
 * Where `el` is drawn now along its `transform`, CSS px: mid-glide, the pose showing. For a glide
 * turned round on the way.
 */
export function shownTranslate(el) {
    if (!el || typeof getComputedStyle !== 'function') return null;
    const t = getComputedStyle(el).transform;
    if (!t || t === 'none') return { x: 0, y: 0 };
    const m = /^matrix(3d)?\(([^)]+)\)$/.exec(t.trim());
    if (!m) return null;
    const v = m[2].split(',').map(Number);
    return m[1] ? { x: v[12], y: v[13] } : { x: v[4], y: v[5] };
}
