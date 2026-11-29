import { act } from '@testing-library/react';
import { vi } from 'vitest';
import { RING_REST_MS } from '../../ui/components/board/hoverRest.js';

/**
 * Lets the pointer rest on whatever it hovers on the mat, so a Token's hover moment (its name, its
 * badge frame, its lift, its reach ring, the HP bar) and a hero's name come up (`useHoverRest`).
 * The test must be on fake timers.
 */
export function restHover() {
    if (!vi.isFakeTimers()) throw new Error('restHover needs vi.useFakeTimers()');
    act(() => { vi.advanceTimersByTime(RING_REST_MS); });
}

/** The same rest, for a reach ring (`RING_REST_MS`). Fake timers, as above. */
export function restRing() {
    restHover();
}
