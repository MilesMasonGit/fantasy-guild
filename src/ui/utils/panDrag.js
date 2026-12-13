// a drag that pans, followed on the window so it keeps going wherever the pointer leaves to

import { useRef } from 'react';

/** How far the pointer moves before a press becomes a drag (and the click is dropped). */
const DRAG_START_PX = 5;

/**
 * A view panned by dragging with the left button: `onPointerDown` goes on the view, and the press
 * is followed on the window until it lifts or is cancelled. Once it has travelled
 * {@link DRAG_START_PX} (in the units `scale` gives), each move calls `onPan(from, dx, dy)`: the
 * travel from where it went down divided by `scale`, `from` being `fromRef.current` as it was then.
 * `dropClick.current` is set once a drag ends, so the click it ends with can be swallowed (whoever
 * swallows it clears it).
 */
export function usePanDrag(fromRef, { scale = 1, onPan }) {
    const dropClick = useRef(false);
    const onPointerDown = (e) => {
        if (e.button !== 0) return;
        dropClick.current = false;
        const from = fromRef.current;
        const start = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
        const move = (ev) => {
            if (ev.pointerId !== start.id) return;
            const dx = (ev.clientX - start.x) / scale;
            const dy = (ev.clientY - start.y) / scale;
            if (!start.moved && Math.hypot(dx, dy) < DRAG_START_PX) return;
            start.moved = true;
            onPan(from, dx, dy);
        };
        const up = (ev) => {
            if (ev.pointerId !== start.id) return;
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('pointercancel', up);
            if (start.moved) dropClick.current = true;
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
    };
    return { dropClick, onPointerDown };
}
