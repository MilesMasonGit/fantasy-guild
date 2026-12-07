/**
 * Where the hero working each Token has a stack of speech bubbles up, so the Token's callouts
 * can sit on top of it instead of drawing over it. `HeroBubbleLayer` writes, `CalloutLayer`
 * reads. The hero's stack never moves for a callout: it is the long-lived one and already laid
 * out against the other heroes and the mat's edges, while a callout is up for two seconds and
 * drifts upward as it fades, away from the stack beneath it.
 * Each Token's own speech is kept here too (`TokenSpeech` writes it): callouts and the drag
 * marks over a Token stand above it, never on it.
 */

/** The space between two stacked bubbles: Tailwind `gap-1`, as both layers use. */
export const STACK_GAP_PX = 4;

/** Token id → `{x, top}`: the centre and top edge of its hero's stack, mat units. */
let columns = new Map();
let columnsKey = '';
let version = 0;
const listeners = new Set();

/**
 * The hero stacks standing at a Token, as just laid out. Listeners hear only a real change.
 * @param {{tokenId: string, x: number, top: number}[]} list
 */
export function publishHeroColumns(list) {
    const key = list.map(c => `${c.tokenId}@${c.x},${c.top}`).join('|');
    if (key === columnsKey) return;
    columnsKey = key;
    columns = new Map(list.map(c => [c.tokenId, { x: c.x, top: c.top }]));
    version += 1;
    for (const fn of listeners) fn();
}

/** Token id → `{ el, x, foot, key }`: the box of the Token's own speech, its centre and foot (mat units), what it says. */
let tokenSpeech = new Map();

/**
 * Token `tokenId`'s own speech (its "Pick ...", reason or hover bubble): its box `el`, its centre
 * `x` and bottom edge `foot` in mat units, and `key`, what it says; null when it says nothing.
 * Nothing is measured here and no frame is asked for: the size is read only by whoever stands
 * above it, when it needs it ({@link tokenSpeechAt}). Listeners hear only a real change.
 * @param {string} tokenId
 * @param {{el: {offsetHeight: number, isConnected: boolean}, x: number, foot: number, key?: string}|null} speech
 */
export function publishTokenSpeech(tokenId, speech) {
    const old = tokenSpeech.get(tokenId) ?? null;
    if (!speech && !old) return;
    if (speech && old && old.el === speech.el && old.x === speech.x && old.foot === speech.foot && old.key === (speech.key ?? '')) return;
    tokenSpeech = new Map(tokenSpeech);
    if (speech) tokenSpeech.set(tokenId, { el: speech.el, x: speech.x, foot: speech.foot, key: speech.key ?? '' });
    else tokenSpeech.delete(tokenId);
    version += 1;
    for (const fn of listeners) fn();
}

/**
 * Where Token `tokenId`'s own speech stands, `{x, top}` in mat units, or null.
 * ⚠️ Reads its box's size: call it only from a layout effect that already measures (a callout
 * group's, the drag marks'), never in a render or from the engine's tick.
 */
export function tokenSpeechAt(tokenId) {
    const s = tokenSpeech.get(tokenId);
    if (!s || !s.el?.isConnected) return null;
    return { x: s.x, top: s.foot - s.el.offsetHeight };
}

/** The hero stack over Token `tokenId`, or null. */
export function heroColumnAt(tokenId) {
    return columns.get(tokenId) ?? null;
}

/** Counts the changes: a snapshot for `useSyncExternalStore`. */
export function heroColumnsVersion() {
    return version;
}

/** Hear every change; returns the unsubscribe. */
export function subscribeHeroColumns(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

/**
 * Where a group of callouts (or the drag marks) goes: on top of the hero's column when there is one
 * (centred on it, its bottom edge the standard gap above the column's top), otherwise its own place;
 * either way never lower than the standard gap above the Token's own speech (`speech`), so nothing
 * covers a "Pick ...", reason or hover bubble.
 * @param {{x: number, top: number}} own  centre and bottom edge, over the Token
 * @param {{x: number, top: number}|null} column
 * @param {{x: number, top: number}|null} [speech]
 * @returns {{x: number, top: number}} centre and bottom edge
 */
export function columnPlace(own, column, speech = null) {
    const place = column ? { x: column.x, top: column.top - STACK_GAP_PX } : own;
    if (!speech) return place;
    const clear = speech.top - STACK_GAP_PX;
    return clear < place.top ? { x: place.x, top: clear } : place;
}
