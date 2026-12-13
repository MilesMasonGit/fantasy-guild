/**
 * Freezes `v` and all it holds, so a test that wrote to a result shared between tests would throw.
 * Typed arrays cannot be frozen and are left as they are.
 */
export function deepFreeze(v) {
    if (!v || typeof v !== 'object' || ArrayBuffer.isView(v) || Object.isFrozen(v)) return v;
    Object.freeze(v);
    for (const k of Object.keys(v)) deepFreeze(v[k]);
    return v;
}
