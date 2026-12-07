import { setLookHere, LOOK_SOURCE } from '../board/lookHere.js';

/**
 * The attribute a hovered banner puts on a hero's picture in the dock (a CSS rule draws it). On the
 * mat its Tokens and heroes wear the "look here" outline as their own (`lookHere.js`).
 */
export const BANNER_OUTLINE_ATTR = 'data-banner-outline';

/** Where a subject is drawn off the mat: a hero in the dock. */
export function subjectSelectors({ type, id }) {
    const v = String(id).replace(/["\\]/g, '\\$&');
    if (type === 'hero') return [`[data-dock-hero="${v}"] [data-dock-art]`];
    return [];
}

/** A banner's subjects as the mat's marks. */
function matMarks(subjects) {
    const list = subjects || [];
    return {
        tokenIds: list.filter(s => s?.type === 'token').map(s => s.id),
        heroIds: list.filter(s => s?.type === 'hero').map(s => s.id)
    };
}

/**
 * "Look here" on every subject of a hovered banner, and off whatever was marked before. An empty
 * list clears. Only while a banner is hovered, so nothing is paid otherwise. A problem banner's
 * subjects are marked the same: an outline never tells a problem.
 * @param {{type: 'hero'|'token', id: string}[]} subjects
 */
export function outlineSubjects(subjects) {
    setLookHere(LOOK_SOURCE.BANNER, matMarks(subjects));
    if (typeof document === 'undefined') return;
    for (const el of document.querySelectorAll(`[${BANNER_OUTLINE_ATTR}]`)) el.removeAttribute(BANNER_OUTLINE_ATTR);
    for (const s of subjects || []) {
        for (const sel of subjectSelectors(s)) {
            for (const el of document.querySelectorAll(sel)) el.setAttribute(BANNER_OUTLINE_ATTR, 'gold');
        }
    }
}

/** The attribute a clicked banner's pulse puts on a hero's picture in the dock (a CSS rule plays it). */
export const BANNER_PULSE_ATTR = 'data-banner-pulse';

/**
 * How long the pulse plays: the outline swaps between two golds, three times each (`tailwind.css`;
 * on the mat, `[data-look-pulse]`).
 */
export const PULSE_MS = 1200;

let pulseTimers = [];

function clearPulse() {
    for (const id of pulseTimers) clearTimeout(id);
    pulseTimers = [];
    setLookHere(LOOK_SOURCE.PULSE, {});
    if (typeof document === 'undefined') return;
    for (const el of document.querySelectorAll(`[${BANNER_PULSE_ATTR}]`)) el.removeAttribute(BANNER_PULSE_ATTR);
}

/**
 * A short gold pulse on every subject of a clicked banner, `delayMs` from now (after the camera has
 * come back to the mat), taken off again after {@link PULSE_MS}. A new pulse ends the last one.
 * @param {{type: 'hero'|'token', id: string}[]} subjects
 * @param {{delayMs?: number}} [options]
 */
export function pulseSubjects(subjects, { delayMs = 0 } = {}) {
    clearPulse();
    if (!subjects?.length) return;
    const start = () => {
        setLookHere(LOOK_SOURCE.PULSE, matMarks(subjects));
        pulseTimers.push(setTimeout(clearPulse, PULSE_MS));
        if (typeof document === 'undefined') return;
        for (const s of subjects) {
            for (const sel of subjectSelectors(s)) {
                for (const el of document.querySelectorAll(sel)) el.setAttribute(BANNER_PULSE_ATTR, 'gold');
            }
        }
    };
    if (delayMs > 0) pulseTimers.push(setTimeout(start, delayMs));
    else start();
}
