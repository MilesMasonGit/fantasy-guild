import { useSyncExternalStore } from 'react';
import { GUIDEBOOK_TOPICS } from '../../../systems/quests/guidebookText.js';

/** Whether the Guidebook is open, and on which topic (the UI's own: the engine never reads it). */

const CLOSED = Object.freeze({ open: false, topic: GUIDEBOOK_TOPICS[0] });
let state = CLOSED;
const listeners = new Set();

function set(next) {
    state = Object.freeze(next);
    for (const fn of listeners) fn();
}

const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const getGuidebook = () => state;
export const useGuidebook = () => useSyncExternalStore(subscribe, getGuidebook, getGuidebook);

const known = (topic) => (GUIDEBOOK_TOPICS.includes(topic) ? topic : GUIDEBOOK_TOPICS[0]);

/** Opens the Guidebook on `topic` (the first topic when it names none known). */
export function openGuidebook(topic) {
    set({ open: true, topic: known(topic) });
}

/** Turns to `topic` while open. */
export function showGuidebookTopic(topic) {
    if (state.open) set({ ...state, topic: known(topic) });
}

export function closeGuidebook() {
    if (state.open) set({ ...state, open: false });
}

/** Opens it on `topic`, or closes it when it is open. */
export function toggleGuidebook(topic) {
    if (state.open) closeGuidebook();
    else openGuidebook(topic);
}

/** Closed, on the first topic (tests). */
export function resetGuidebook() {
    if (state !== CLOSED) set(CLOSED);
}
