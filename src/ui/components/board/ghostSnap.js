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

/**
 * The carried ghost (the element `selector` finds), moved onto a screen point (`stand`) or left
 * where the drag library puts it. Moved straight on the element, never through React.
 */
export function createGhostSnap(selector) {
    let ghost = null;
    let target = null;
    let applied = { x: 0, y: 0 };
    // Whenever the library moves the overlay round the ghost, it is put back on the target before
    // that frame is painted (a mutation observer runs before the paint).
    const watch = typeof MutationObserver === 'function' ? new MutationObserver(() => place()) : null;
    const place = () => {
        if (!ghost?.isConnected) return;
        if (!target) {
            if (applied.x || applied.y) ghost.style.transform = '';
            applied = { x: 0, y: 0 };
            return;
        }
        const next = snapShift(ghost.getBoundingClientRect(), applied, target);
        if (Math.abs(next.x - applied.x) < 0.01 && Math.abs(next.y - applied.y) < 0.01) return;
        applied = next;
        ghost.style.transform = `translate(${next.x}px, ${next.y}px)`;
    };
    const find = () => {
        if (ghost?.isConnected) return;
        ghost = typeof document !== 'undefined' ? document.querySelector(selector) : null;
        applied = { x: 0, y: 0 };
        watch?.disconnect();
        for (let el = ghost?.parentElement; watch && el && el !== document.body; el = el.parentElement) {
            watch.observe(el, { attributes: true, attributeFilter: ['style'] });
        }
    };
    return {
        /** Stand the ghost's middle on screen point `at`, or let it follow the pointer with null. */
        stand(at) {
            find();
            target = at;
            place();
        },
        stop() {
            watch?.disconnect();
            if (ghost?.isConnected) ghost.style.transform = '';
        }
    };
}
