// the last ground plan drawn, kept for the mat's next mount

import { tuningTable } from './terrain/playmatTuning.js';

/**
 * The mat unmounts while the Guild Hall or the World Map is shown, and its ground plan with it;
 * building it again on every return is a long task in the frame the glide lands. So one plan is kept
 * here, the last one built, and a ground plan asked for again on a mount takes it when the ground is
 * the same.
 *
 * ⚠️ "The same" is by content, never by object: `buildGroundPlan` reads its one argument and,
 * besides, only frozen registries, pure helpers and the look numbers (`playmatTuning`, whose table
 * is replaced, never changed, when a test sets one). So the key is the ground's every field, byte
 * for byte and in key order ({@link sameGroundData}), and the look numbers' table.
 *
 * Holds one ground and its plan: what the mounted mat holds while it is shown, kept while it is
 * not. A plan built for another ground replaces it.
 */

let last = null;

/**
 * The plan for `ground`: the kept one when `reuse` and the ground is the kept one's, else `build`'s,
 * which is then kept.
 *
 * @param {object} ground  `regionGround`'s result
 * @param {(ground: object) => object} build  builds the plan
 * @param {boolean} reuse  whether the kept plan may be handed back
 */
export function groundPlanFor(ground, build, reuse) {
    const numbers = tuningTable();
    if (reuse && last && last.numbers === numbers && sameGroundData(last.ground, ground)) return last.plan;
    const plan = build(ground);
    last = { ground, numbers, plan };
    return plan;
}

/** **Test seam.** Forget the kept plan. */
export function forgetGroundPlan() {
    last = null;
}

/**
 * Whether two grounds are the same data: numbers by `Object.is`, typed arrays of one kind byte for
 * byte, arrays entry for entry (holes too), plain objects with the same keys in the same order.
 * Anything else (a Map, a class instance, a function) is the same only as the very same object.
 */
export function sameGroundData(a, b) {
    if (Object.is(a, b)) return true;
    if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
    if (ArrayBuffer.isView(a) || ArrayBuffer.isView(b)) {
        if (!ArrayBuffer.isView(a) || !ArrayBuffer.isView(b) || a.constructor !== b.constructor || a.byteLength !== b.byteLength) return false;
        const x = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
        const y = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
        for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
        return true;
    }
    const arrayA = Array.isArray(a);
    if (arrayA !== Array.isArray(b)) return false;
    if (arrayA) {
        if (a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++) {
            if ((i in a) !== (i in b) || !sameGroundData(a[i], b[i])) return false;
        }
        return true;
    }
    if (!isPlain(a) || !isPlain(b)) return false;
    const keys = Object.keys(a);
    const others = Object.keys(b);
    if (keys.length !== others.length) return false;
    for (let i = 0; i < keys.length; i++) {
        if (keys[i] !== others[i] || !sameGroundData(a[keys[i]], b[keys[i]])) return false;
    }
    return true;
}

function isPlain(v) {
    const proto = Object.getPrototypeOf(v);
    return proto === Object.prototype || proto === null;
}
