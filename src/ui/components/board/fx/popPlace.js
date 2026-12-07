import { placeSplashBatch } from '../../combat/splashPlace.js';
import { onFrame } from '../frameClock.js';

/**
 * Every pop on the mat (`.gi-pop`: a fight's splash, a work pop) is sized and put on whole screen
 * pixels in the frame after it is played, all of a frame's pops measured before any is written
 * (`placeSplashBatch`). A splash's middle stands on its point; a work pop's foot does (`rise`),
 * so it climbs off the top of its Token.
 * ⚠️ Not in the call that plays them: pops come from inside the engine's tick, and a size read
 * there laid the whole page out on top of the frame's own layout (1 to 3 ms a hit at 1× on the
 * busy boards, 10 to 30 ms at 4×). The frame is the one that first draws them, so no pop is ever
 * drawn unplaced.
 */

/** Pops played since the last frame: `{ el, fit, column, rise, placed?, forget? }`. */
let waiting = [];
let stopWaiting = null;

/**
 * Size and place `p.el` in the next frame. `p.placed(size)` runs once it is placed (a splash starts
 * its drops there); `p.forget()` when it never will be (gone from the page, or the mat stopped).
 * @param {{ el: HTMLElement, fit: number, column?: boolean, rise?: boolean,
 *           placed?: (size: { w: number, h: number, dx: number, dy: number }) => void, forget?: () => void }} p
 */
export function placePop(p) {
    waiting.push(p);
    if (!stopWaiting) stopWaiting = onFrame(placeWaiting);
}

function placeWaiting() {
    stopWaiting?.();
    stopWaiting = null;
    const batch = [];
    for (const p of waiting) {
        if (p.el.isConnected) batch.push(p);
        else p.forget?.();
    }
    waiting = [];
    if (!batch.length) return;
    const sizes = placeSplashBatch(batch);
    batch.forEach((p, i) => {
        const size = sizes[i];
        p.el.style.translate = `${size.dx}px ${p.rise ? -size.h : size.dy}px`;
        p.placed?.(size);
    });
}

/** Drop every pop still waiting, unplaced (the mat's effects stopping). */
export function forgetWaitingPops() {
    stopWaiting?.();
    stopWaiting = null;
    for (const p of waiting) p.forget?.();
    waiting = [];
}
