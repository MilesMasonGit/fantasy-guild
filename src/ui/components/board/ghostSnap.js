/**
 * How far to move the ghost from where the drag library put it so its middle stands on `target` (a
 * screen point): `rect` is the ghost's box as drawn now, with `applied` (the move it already wears)
 * in it. Measured from the box, never from the pointer: the library moves its overlay to the pointer
 * on its own schedule, a render after the pointer moved, and a move worked out from the pointer
 * would be wrong by the pointer's last step until it catches up, so the ghost shook.
 * @returns {{x:number,y:number}}
 */
export function snapShift(rect, applied, target) {
    const baseX = rect.left + rect.width / 2 - applied.x;
    const baseY = rect.top + rect.height / 2 - applied.y;
    return { x: target.x - baseX, y: target.y - baseY };
}

/** How long the ghost takes to glide from one landing to the next, in ms. */
export const GLIDE_MS = 110;

/** Fast out, gentle in: the ghost leaves at once, so it never seems to lag the hand. */
const easeOut = (t) => 1 - (1 - t) ** 3;

const near = (a, b) => (a === null || b === null ? a === b : Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01);

/**
 * The carried ghost (the element `selector` finds), moved onto a screen point (`stand`) or left
 * where the drag library puts it. Moved straight on the element, never through React. A move from
 * one point to another glides over `GLIDE_MS` from wherever the ghost is drawn, so a landing that
 * moves never makes it jump; a point that stays put holds it still however the pointer moves.
 * @param {string} selector
 * @param {{now?: () => number, frame?: (cb: Function) => any, cancel?: (id: any) => void}} [clock]
 */
export function createGhostSnap(selector, clock = {}) {
    const now = clock.now || (() => performance.now());
    const frame = clock.frame || ((cb) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(cb) : null));
    const cancel = clock.cancel || ((id) => { if (id !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id); });
    let ghost = null;
    let target = null;
    let applied = { x: 0, y: 0 };
    // Where the ghost's middle is drawn now, on screen; null before it is first drawn.
    let shown = null;
    let glide = null;
    let pending = null;
    // Whenever the library moves the overlay round the ghost, it is put back on the target before
    // that frame is painted (a mutation observer runs before the paint).
    const watch = typeof MutationObserver === 'function' ? new MutationObserver(() => place()) : null;
    const tick = () => {
        pending = null;
        place();
    };
    const place = () => {
        if (!ghost?.isConnected) return;
        const rect = ghost.getBoundingClientRect();
        const base = { x: rect.left + rect.width / 2 - applied.x, y: rect.top + rect.height / 2 - applied.y };
        const dest = target || base;
        let at = dest;
        if (glide) {
            const t = (now() - glide.start) / GLIDE_MS;
            if (t >= 1) {
                glide = null;
            } else {
                const e = easeOut(Math.max(0, t));
                at = { x: glide.from.x + (dest.x - glide.from.x) * e, y: glide.from.y + (dest.y - glide.from.y) * e };
                if (pending === null) pending = frame(tick);
            }
        }
        shown = at;
        if (!target && !glide) {
            if (applied.x || applied.y) ghost.style.transform = '';
            applied = { x: 0, y: 0 };
            return;
        }
        const next = { x: at.x - base.x, y: at.y - base.y };
        if (Math.abs(next.x - applied.x) < 0.01 && Math.abs(next.y - applied.y) < 0.01) return;
        applied = next;
        ghost.style.transform = `translate(${next.x}px, ${next.y}px)`;
    };
    const find = () => {
        if (ghost?.isConnected) return;
        ghost = typeof document !== 'undefined' ? document.querySelector(selector) : null;
        applied = { x: 0, y: 0 };
        shown = null;
        glide = null;
        watch?.disconnect();
        for (let el = ghost?.parentElement; watch && el && el !== document.body; el = el.parentElement) {
            watch.observe(el, { attributes: true, attributeFilter: ['style'] });
        }
    };
    return {
        /** Stand the ghost's middle on screen point `at`, or let it follow the pointer with null. */
        stand(at) {
            find();
            const point = at ? { x: at.x, y: at.y } : null;
            // ⚠️ Only from one stood point to another. Back to the pointer, or off it onto a point,
            // is at once: a glide there makes what is carried lag the hand (a hero's order flag).
            if (!point || !target) glide = null;
            else if (!near(point, target) && shown) glide = { from: shown, start: now() };
            target = point;
            place();
        },
        stop() {
            watch?.disconnect();
            if (pending !== null) cancel(pending);
            pending = null;
            glide = null;
            if (ghost?.isConnected) ghost.style.transform = '';
        }
    };
}
