import { onDue } from '../board/frameClock.js';

/**
 * Step a line's `stroke` through `colours`, `everyMs` each, counted from `start` (`performance.now()`
 * ms), on the shared sprite clock: the world map's "you are here" glow.
 * ⚠️ On the clock, not an SVG `<animate>`: a looping SMIL animation keeps Chrome making a main-thread
 * frame on every vsync, minimised too, where nothing of the game's pauses it. The colour is read off
 * the time, so after a pause (a hidden or minimised window) the line comes back in the phase it would
 * have reached; it is written only when it changes.
 * @param {SVGElement} line drawn in `colours[0]` when this starts
 * @returns {() => void} stop, leaving the line in `colours[0]`
 */
export function stepStroke(line, colours, everyMs, start) {
    let shown = colours[0];
    const step = (now) => {
        const k = Math.max(0, Math.floor((now - start) / everyMs));
        const colour = colours[k % colours.length];
        if (colour !== shown) {
            line.setAttribute('stroke', colour);
            shown = colour;
        }
        return start + (k + 1) * everyMs;
    };
    const off = onDue(step, start + everyMs);
    return () => {
        off();
        if (shown !== colours[0]) line.setAttribute('stroke', colours[0]);
    };
}
