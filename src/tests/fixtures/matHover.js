import { fireEvent } from '@testing-library/react';

/**
 * Pointer moves for the mat's one hover handler (`MatBoard`): a move over an element bubbles to
 * the mat, which picks the top thing under the pointer. Each move here is at a point of its own,
 * since the mat takes the same point twice for no move.
 */
let step = 0;

/** The pointer moves onto `el` (a hero, a pile, a Token's mark), at `at` or a fresh far point. */
export function pointerOn(el, at = null) {
    step += 1;
    fireEvent.pointerMove(el, { clientX: at?.x ?? 100000 + step, clientY: at?.y ?? 100000 + step });
}

/** The pointer moves off everything, onto a point of the mat far from all of it (`root`: the mat). */
export function pointerOff(root) {
    pointerOn(root);
}

/** The mat's root in a render. */
export const matOf = (container) => container.querySelector('[data-mat-board]');
