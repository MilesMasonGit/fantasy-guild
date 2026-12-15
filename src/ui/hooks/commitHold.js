import { flushSync } from 'react-dom';

/**
 * Holding the stores' commits while the desktop app is minimised: nobody sees the page, so the
 * stores (`useGameState`, `useTokenState`) stop re-reading the game and asking React to draw on
 * every tick. A store that heard an event while held waits here; on release every waiting store
 * reads at once, and React draws them all in one commit before the release returns, so the
 * restored window's first frame is current.
 * ⚠️ Only what React draws: the engine's tick and the saves are timers of their own.
 */

let held = false;
const waiting = new Set();
let catchingUp = false;

/** Whether the stores' commits are held ({@link setCommitsHeld}). */
export function areCommitsHeld() {
    return held;
}

/**
 * Whether React is drawing the restored window's catch-up: the one commit of everything that
 * changed while held ({@link setCommitsHeld}). What it draws is drawn where it is now, settled:
 * an arrival does not slide in, a bar does not ease to its fill, a moved stub does not glide.
 */
export function isCatchingUp() {
    return catchingUp;
}

/**
 * Hold (`true`) or release (`false`). Released, every store waiting is called once, in the order
 * it started waiting, each reading at once, and React draws what they read in one commit before
 * this returns.
 * @param {boolean} on
 */
export function setCommitsHeld(on) {
    on = !!on;
    if (on === held) return;
    held = on;
    if (held) return;
    const due = [...waiting];
    waiting.clear();
    catchingUp = true;
    try {
        // ⚠️ Synchronous: a store's own read is a microtask and React's draw a task after it, both
        // after the restored window's first frame, which then showed the game as it was minimised.
        flushSync(() => {
            for (const fn of due) {
                try {
                    fn();
                } catch (err) {
                    // One store that throws must not leave the others stale.
                    console.error('[commitHold] a store threw on release', err);
                }
            }
        });
    } finally {
        catchingUp = false;
    }
}

/**
 * Call `fn` once when the hold is released, inside the catch-up: a store reads and sets its state
 * then and there, not in a microtask. Waiting twice with the same function is one wait.
 * @param {() => void} fn
 * @returns {() => void} stop waiting (an unmounting store)
 */
export function whenCommitsReleased(fn) {
    waiting.add(fn);
    return () => { waiting.delete(fn); };
}

/**
 * A store's `subscribe`, for `useSyncExternalStore`, that tells nothing while the commits are held:
 * every change heard while held is told once, on release.
 * @param {(onChange: () => void) => () => void} subscribe
 * @returns {(onChange: () => void) => () => void}
 */
export function heldSubscribe(subscribe) {
    return (onChange) => {
        let stopWaiting = null;
        const stop = subscribe(() => {
            if (!held) {
                onChange();
                return;
            }
            stopWaiting ??= whenCommitsReleased(() => {
                stopWaiting = null;
                onChange();
            });
        });
        return () => {
            stop();
            stopWaiting?.();
        };
    };
}
