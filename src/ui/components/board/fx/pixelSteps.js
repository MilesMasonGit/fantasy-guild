import { animateFx } from './oneShot.js';

/**
 * Motion for pixel art: poses in whole art pixels, each held for its time, then a jump to the next.
 * ⚠️ `steps(1, end)` on every keyframe is the point: a smooth curve between whole-pixel poses
 * spends most of its time at fractional offsets, and pixel art drawn a fraction of a pixel off is
 * resampled soft (tailwind.css, at `.gi-token-land`).
 */

/** How long one effect frame holds: a blink, a chip's hop, a number's rise. */
export const FX_FRAME_MS = 60;

const HOLD = 'steps(1, end)';

/** CSS for a pose: the translate in mat units (`unit` per art pixel), and any other props it carries. */
function poseStyle(pose, unit, props) {
    const out = {
        transform: `translate(${Math.round(pose.x || 0) * unit}px, ${Math.round(pose.y || 0) * unit}px)`
    };
    for (const p of props) if (pose[p] !== undefined) out[p] = pose[p];
    return out;
}

/**
 * Web Animations keyframes for a list of held poses.
 * @param {Array<{ms: number, x?: number, y?: number}>} poses `x`/`y` in art pixels; any other
 *        field (`visibility`, `opacity`) is carried into the keyframe as a CSS property
 * @param {object} [options]
 * @param {number} [options.unit] mat units (CSS px) per art pixel
 * @param {object} [options.rest] the pose after the last one (default: home, as the first pose's props)
 * @returns {{keyframes: Array<object>, duration: number}}
 */
export function heldPoses(poses, { unit = 1, rest = null } = {}) {
    const list = (poses || []).filter(p => p && p.ms > 0);
    const duration = list.reduce((sum, p) => sum + p.ms, 0);
    if (!duration) return { keyframes: [], duration: 0 };
    const props = [...new Set(list.flatMap(p => Object.keys(p)))].filter(k => !['ms', 'x', 'y'].includes(k));
    let t = 0;
    const keyframes = list.map(pose => {
        const k = { offset: t / duration, easing: HOLD, ...poseStyle(pose, unit, props) };
        t += pose.ms;
        return k;
    });
    const home = rest || {};
    const last = { offset: 1, ...poseStyle(home, unit, props) };
    for (const p of props) if (last[p] === undefined) last[p] = list[0][p];
    keyframes.push(last);
    return { keyframes, duration };
}

/**
 * Held poses taken one device pixel at a time: the steps from one pose to the next share that
 * pose's time equally, so the path, the reach and the time spent on the way to each pose are the
 * same, and nothing jumps more than one device pixel. After the last pose the way home keeps the
 * last step's pace and takes its time out of `restMs`.
 * ⚠️ Why: a one-texel pattern (a dither, a speckle) moved a whole art pixel turns inside out in one
 * frame and shimmers; moved a device pixel at a time it slides. Each pose is still a whole number
 * of device pixels: the picture is moved, never resampled.
 * @param {Array<{ms: number, x?: number, y?: number}>} poses in whole art pixels, from home
 * @param {number} step device pixels an art pixel
 * @param {{restMs?: number}} [options] the still time after the poses, home
 * @returns {Array<{ms: number, x: number, y: number}>} in DEVICE pixels
 */
export function devicePixelPoses(poses, step, { restMs = 0 } = {}) {
    const s = Math.max(1, Math.round(step) || 1);
    const out = [];
    let at = { x: 0, y: 0 };
    let pace = 0;
    // `+ 0`: no -0 in a pose.
    const between = (from, to, k, n) => ({
        x: from.x + Math.round((k * (to.x - from.x)) / n) + 0,
        y: from.y + Math.round((k * (to.y - from.y)) / n) + 0
    });
    for (const p of (poses || []).filter(q => q && q.ms > 0)) {
        const to = { x: Math.round(p.x || 0) * s, y: Math.round(p.y || 0) * s };
        const n = Math.max(1, Math.abs(to.x - at.x), Math.abs(to.y - at.y));
        pace = p.ms / n;
        for (let k = 1; k <= n; k++) out.push({ ms: pace, ...between(at, to, k, n) });
        at = to;
    }
    const back = Math.max(Math.abs(at.x), Math.abs(at.y));
    if (back > 1 && restMs > 0) {
        const ms = Math.min(pace, restMs / back);
        for (let k = 1; k < back; k++) out.push({ ms, ...between(at, { x: 0, y: 0 }, k, back) });
    }
    return out;
}

/**
 * Play held poses on an element. One-shot; nothing is held after the end.
 * @returns {Animation|null} null where the browser cannot animate or drawing is paused (`animateFx`)
 */
export function playPoses(el, poses, { unit = 1, rest = null, delay = 0, fill = 'none' } = {}) {
    if (!el || typeof el.animate !== 'function') return null;
    const { keyframes, duration } = heldPoses(poses, { unit, rest });
    if (!duration) return null;
    return animateFx(el, keyframes, { duration, delay, fill });
}

/**
 * A hop up and over, as held poses in art pixels from where it lands: from (`fx`, `fy`) mat units
 * away, along a straight line lifted into an arc (`peak` art pixels at the middle), then the impact
 * and a one-pixel bounce. Each pose says how high it is off the ground there (`lift`).
 * @param {number} fx mat units from the landing spot back to the start, across
 * @param {number} fy the same, down
 * @param {object} [options]
 * @param {number} [options.unit] mat units per art pixel
 * @param {number} [options.peak] how high the arc rises, art pixels
 * @param {number} [options.steps] poses in the air
 * @param {number} [options.ms] how long each pose holds
 * @returns {Array<{ms: number, x: number, y: number, lift: number}>}
 */
export function arcPoses(fx, fy, { unit = 1, peak = 8, steps = 12, ms = 40 } = {}) {
    const ax = fx / unit;
    const ay = fy / unit;
    const poses = [];
    for (let i = 0; i < steps; i++) {
        const k = i / steps;
        const lift = Math.round(peak * 4 * k * (1 - k));
        poses.push({ ms, x: ax * (1 - k), y: ay * (1 - k) - lift, lift });
    }
    poses.push({ ms, x: 0, y: 0, lift: 0 });
    poses.push({ ms, x: 0, y: -1, lift: 1 });
    return poses;
}

/** Whether the player asked for less motion. */
export function prefersReducedMotion() {
    try {
        return !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    } catch {
        return false;
    }
}
