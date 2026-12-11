import { WINDOW_MINIMISED_EVENT } from '../../drawingPause.js';

/** Told to the frame by the live mat's page once its mat is drawn (`landing.jsx`): it fades in then. */
export const LANDING_READY_EVENT = 'fg-landing-ready';

/** The live mat's page, beside the game's own (`vite.config.js` builds both). */
export const LANDING_PAGE = 'landing.html';

/** The frame showing now, with what undoes its listener on this window. */
let current = null;

/**
 * Show the live mat in a frame of its own inside `container`. The frame is a page apart, with its
 * own copy of every module of the game, so nothing it plays touches the player's game; and it
 * takes no pointer, no focus and no part in the accessibility tree: it is only looked at.
 * @param {HTMLElement} container
 * @returns {HTMLIFrameElement}
 */
export function startLandingScene(container) {
    stopLandingScene();
    const frame = document.createElement('iframe');
    frame.src = `${import.meta.env.BASE_URL || '/'}${LANDING_PAGE}`;
    frame.tabIndex = -1;
    frame.inert = true;
    frame.setAttribute('aria-hidden', 'true');
    frame.setAttribute('data-landing-frame', '');
    Object.assign(frame.style, {
        position: 'absolute', inset: '0', width: '100%', height: '100%', border: '0',
        pointerEvents: 'none', opacity: '0', transition: 'opacity 700ms ease'
    });
    // ⚠️ The desktop app tells only this window it is minimised: the frame's page is told from here.
    const forward = (e) => {
        const win = frame.contentWindow;
        if (win) win.dispatchEvent(new win.CustomEvent(WINDOW_MINIMISED_EVENT, { detail: e.detail }));
    };
    window.addEventListener(WINDOW_MINIMISED_EVENT, forward);
    frame.addEventListener(LANDING_READY_EVENT, () => { frame.style.opacity = '1'; }, { once: true });
    container.appendChild(frame);
    current = { frame, off: () => window.removeEventListener(WINDOW_MINIMISED_EVENT, forward) };
    return frame;
}

/**
 * Take the live mat away, whole and at once: its frame leaves the page, and with it the page's
 * copy of the game, its clock, its listeners and its drawing. Before a save opens or a new game
 * begins (`ReactRoot`), and when the title closes.
 * @param {HTMLIFrameElement} [frame] only this frame, if it is still the one showing
 * @returns {boolean} whether one was showing
 */
export function stopLandingScene(frame) {
    if (!current || (frame && current.frame !== frame)) return false;
    const { frame: shown, off } = current;
    current = null;
    off();
    // Its clock first, so not one more tick runs while the frame is let go.
    try {
        shown.contentWindow?.__landingScene?.stop?.();
    } catch {
        // A page that never finished starting has nothing to stop.
    }
    shown.remove();
    return true;
}

/** Whether a live mat is showing. */
export function landingSceneShowing() {
    return current !== null;
}
