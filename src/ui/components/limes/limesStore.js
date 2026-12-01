import { useSyncExternalStore } from 'react';

/**
 * What Limes is saying, as a small module store (the UI's own: the engine never reads it).
 * Limes speaks by itself through a **step** (a lesson step or a big moment, `openLimesStep`): its
 * bubble opens over the nav Limes and stays until `closeLimesStep`; the player can only collapse
 * it to a small "…" bubble, and a click opens it again. A step may name a target to wear the hard
 * gold outline (`limesMark.js`). A step with an `onClose` (a big moment) is ended by its Close
 * instead, which then calls it.
 */

const EMPTY = Object.freeze({ step: null });
let state = EMPTY;
const listeners = new Set();

function set(next) {
    state = Object.freeze(next);
    for (const fn of listeners) fn();
}

export function subscribeLimes(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

export const getLimes = () => state;

/** The store, redrawn on change. */
export function useLimes() {
    return useSyncExternalStore(subscribeLimes, getLimes, getLimes);
}

const linesOf = (lines) => (Array.isArray(lines) ? lines : [lines]).filter(l => typeof l === 'string' && l.length);

/**
 * Limes speaks by itself: its bubble opens and stays until {@link closeLimesStep}. A new step
 * replaces the last one. `collapsed` opens it already shrunk to "…"; `onClose` makes its Close end
 * it (and is called).
 * @param {{ id: string, lines: string|string[], target?: object|null,
 *   collapsed?: boolean, onClose?: (() => void)|null }} step
 */
export function openLimesStep({ id, lines, target = null, collapsed = false, onClose = null }) {
    const shown = linesOf(lines);
    if (!id || !shown.length) return;
    set({ ...state, step: { id, lines: shown, index: 0, collapsed: !!collapsed, target, onClose } });
}

/** The step is done: its bubble and outline go. With an id, only that step. */
export function closeLimesStep(id = null) {
    if (!state.step || (id && state.step.id !== id)) return;
    set({ ...state, step: null });
}

/** The step's bubble shrinks to "…" (or opens again). */
export function collapseLimesStep(collapsed = true) {
    if (!state.step || state.step.collapsed === collapsed) return;
    set({ ...state, step: { ...state.step, collapsed } });
}

/**
 * A click on the nav Limes: opens or collapses the step it speaks. Returns whether it did, so the
 * caller can do something else with a click that found no step.
 */
export function clickLimes() {
    const { step } = state;
    if (!step) return false;
    collapseLimesStep(!step.collapsed);
    return true;
}

/** What the nav Limes's bubble shows: the step, or nothing. */
export function limesConversation(s = state) {
    if (!s.step) return null;
    return { kind: 'step', lines: s.step.lines, index: s.step.index, collapsed: s.step.collapsed };
}

/** The step's next line. */
export function limesNext() {
    if (!state.step) return;
    const index = Math.min(state.step.index + 1, state.step.lines.length - 1);
    if (index !== state.step.index) set({ ...state, step: { ...state.step, index } });
}

/** The bubble's Close: the step collapses to "…" (only `closeLimesStep` ends it), or a step with an `onClose` ends and calls it. */
export function limesClose() {
    if (!state.step) return;
    const onClose = state.step.onClose;
    if (typeof onClose !== 'function') { collapseLimesStep(true); return; }
    set({ ...state, step: null });
    onClose();
}

/** Everything closed (tests). */
export function resetLimes() {
    if (state !== EMPTY) set(EMPTY);
}
