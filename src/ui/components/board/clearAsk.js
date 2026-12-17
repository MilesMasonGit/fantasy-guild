// asking a Token's card to open on the question before a demolition that loses something

/**
 * Demolish mode marks a Token with a click and has no card to ask in. A click that would lose
 * something (Farmland's seeds, `Planting.clearLoses`) opens the Token's card instead and asks there:
 * the ask waits here until that Token's card mounts and takes it, as `recipeFlip.js` does for the
 * recipe list; a card already open hears it at once.
 */

let pending = null;
const listeners = new Set();

/** Ask the card for this Token to put the demolition question. */
export function requestClearAsk(instanceId) {
    if (instanceId == null) return;
    pending = instanceId;
    for (const fn of [...listeners]) fn(instanceId);
}

/** Whether a waiting ask is for this Token; taking it clears it. */
export function takeClearAsk(instanceId) {
    if (instanceId == null || pending !== instanceId) return false;
    pending = null;
    return true;
}

/** Hear asks as they come. Returns the unsubscribe. */
export function onClearAsk(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}
