import { onFrame } from './frameClock.js';
import { publishTokenSpeech } from './speechColumns.js';

/**
 * A Token's own speech is measured in the frame after it changes, every Token's together, and its
 * place published (`speechColumns.publishTokenSpeech`) for the callouts and drag marks to stand
 * clear of.
 * ⚠️ Never in the commit that drew it: a Token's speech changes with engine news (an alert, a
 * recipe), and a commit from the engine's tick that read a size laid the page out inside the tick.
 */

/** Token id → `{ el, x, foot }`: the speech's box, its centre and its foot, mat units. */
let waiting = new Map();
let stopWaiting = null;

/**
 * Measure Token `tokenId`'s speech box `el` in the next frame; `x` its centre, `foot` its bottom
 * edge, mat units. A later call for the same Token before then replaces it.
 */
export function measureTokenSpeech(tokenId, el, x, foot) {
    waiting.set(tokenId, { el, x, foot });
    if (!stopWaiting) stopWaiting = onFrame(flushSpeechMeasures);
}

/** Token `tokenId` says nothing now: forget its speech, and any measure still waiting. */
export function forgetTokenSpeech(tokenId) {
    waiting.delete(tokenId);
    publishTokenSpeech(tokenId, null);
}

/** Measure every speech waiting, all reads before any publish. Exported for the tests. */
export function flushSpeechMeasures() {
    stopWaiting?.();
    stopWaiting = null;
    const batch = [...waiting];
    waiting = new Map();
    const places = [];
    for (const [tokenId, { el, x, foot }] of batch) {
        if (el.isConnected) places.push([tokenId, { x, top: foot - el.offsetHeight }]);
    }
    for (const [tokenId, place] of places) publishTokenSpeech(tokenId, place);
}
