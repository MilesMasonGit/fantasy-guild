import { onFrameAt } from './frameClock.js';
import { PAUSED_ATTRIBUTE } from '../../drawingPause.js';

/**
 * The names' rainbow sweep (`.gi-name-shimmer::after`, tailwind.css): the seven bands move right
 * {@link NAME_SWEEP_STEP_PX} px a step, {@link NAME_SWEEP_STEPS} steps a loop of
 * {@link NAME_SWEEP_LOOP_MS} ms, written as {@link NAME_SWEEP_PROPERTY} on the name only when the
 * step changes. It plays as the CSS animation it replaced did (`steps(42)` over 5.6 s from the
 * frame the name is first drawn, held while the desktop app is minimised, still under reduced
 * motion): the same step in every frame.
 * ⚠️ Not a CSS animation: kept on the main thread, a running one is a style pass in every frame a
 * name shows, 165 a second where 7.5 change anything.
 *
 * How it keeps the animation's frames: each step is decided on the frame's own time
 * (`frameClock.onFrameAt`), and a twin keeps the sweep's time as the engine kept the animation's:
 * a Web Animation with the same timing and no target, played (or paused) when the name appears,
 * paused when the body takes `data-paused` and played when it loses it, so its start time is the
 * one the CSS animation had. In a frame on a step's edge (within {@link NAME_SWEEP_EDGE_MS}) the twin
 * is read, so the engine's own sums decide the edge as they decided it for the CSS: frame times come
 * in tenths of a millisecond, so at 165 Hz a frame lands exactly on an edge every 400 ms, and there
 * the plain sum here and the engine's differ by rounding about half the time. Read, the twin runs
 * for that frame only, then is let go, so it asks for no frames of its own; each read costs a frame.
 */

export const NAME_SWEEP_STEPS = 42;
export const NAME_SWEEP_LOOP_MS = 5600;
export const NAME_SWEEP_STEP_PX = 2;
/**
 * Within this of a step's edge (ms) the twin decides. Measured in the browser: the plain sum and
 * the engine's disagree only within 1e-11 ms of an edge (rounding), never 0.01 ms or more from one.
 */
export const NAME_SWEEP_EDGE_MS = 0.001;
export const NAME_SWEEP_PROPERTY = '--name-sweep';

const STEP_MS = NAME_SWEEP_LOOP_MS / NAME_SWEEP_STEPS;
/** Frames to wait for the twin's start time before going on without it. */
const TWIN_WAIT_FRAMES = 4;

/**
 * The twin: the engine's own timing for the sweep (a Web Animation with no target), or null where
 * the page has no Web Animations.
 * @returns {null | { play(): void, pause(start: number|null): void, start(): number|null, release(): void, stepAt(start: number): number, cancel(): void }}
 */
export function webAnimationTwin() {
    if (typeof Animation !== 'function' || typeof KeyframeEffect !== 'function' || typeof document === 'undefined' || !document.timeline) return null;
    const anim = new Animation(new KeyframeEffect(null, null, {
        duration: NAME_SWEEP_LOOP_MS,
        iterations: Infinity,
        easing: `steps(${NAME_SWEEP_STEPS})`
    }), document.timeline);
    return {
        play: () => anim.play(),
        /** Paused as a running animation pauses: from `start`, once it has been let go. */
        pause(start) {
            if (start != null) anim.startTime = start;
            anim.pause();
        },
        start: () => (typeof anim.startTime === 'number' ? anim.startTime : null),
        /** Held where it stands, asking for no frames. */
        release() { anim.startTime = null; },
        /** The step, counted from `start` and not wrapped, the engine has in this frame. */
        stepAt(start) {
            anim.startTime = start;
            const { currentIteration, progress } = anim.effect.getComputedTiming();
            anim.startTime = null;
            return currentIteration * NAME_SWEEP_STEPS + Math.round(progress * NAME_SWEEP_STEPS);
        },
        cancel: () => anim.cancel()
    };
}

function reducedMotionQuery() {
    try {
        return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
    } catch {
        return null;
    }
}

/**
 * Sweep the rainbow across one name until the returned function is called (the name taken away).
 * @param {HTMLElement} el the name (`.gi-name-shimmer`)
 * @param {object} [deps] for tests: `twin` makes the twin, `frameAt` is the clock, `body` carries
 *   `data-paused`, `motion` the reduced-motion query
 * @returns {() => void} stop
 */
export function startNameSweep(el, {
    twin: makeTwin = webAnimationTwin,
    frameAt = onFrameAt,
    body = typeof document === 'undefined' ? null : document.body,
    motion = reducedMotionQuery()
} = {}) {
    if (!el || !body) return () => {};
    let running = false;
    let twin = null;
    let off = null;
    // When step 0 began (frame time); null until the twin has it, and again after a restore.
    let start = null;
    let firstFrame = null;
    let waited = 0;
    // How far into the sweep it was held when minimised: the start after a restore without a twin.
    let held = 0;
    let shown = 0;
    let quiet = body.hasAttribute(PAUSED_ATTRIBUTE);

    const frame = (T) => {
        if (quiet) return Infinity;
        if (start === null) {
            firstFrame ??= T;
            let s = twin ? twin.start() : T - held;
            if (s === null) {
                // Its start is set in this frame's drawing, as the CSS animation's was: read it next frame.
                if (++waited < TWIN_WAIT_FRAMES) return T;
                twin.cancel();
                twin = null;
                s = firstFrame - held;
            }
            start = s;
            held = 0;
            twin?.release();
        }
        const e = T - start;
        let j = Math.floor(e / STEP_MS);
        if (twin && (e - j * STEP_MS <= NAME_SWEEP_EDGE_MS || (j + 1) * STEP_MS - e <= NAME_SWEEP_EDGE_MS)) j = twin.stepAt(start);
        const k = ((j % NAME_SWEEP_STEPS) + NAME_SWEEP_STEPS) % NAME_SWEEP_STEPS;
        if (k !== shown) {
            el.style.setProperty(NAME_SWEEP_PROPERTY, `${k * NAME_SWEEP_STEP_PX}px`);
            shown = k;
        }
        return start + (j + 1) * STEP_MS - NAME_SWEEP_EDGE_MS;
    };

    const restartReads = () => {
        start = null;
        firstFrame = null;
        waited = 0;
    };

    const begin = () => {
        if (running) return;
        running = true;
        restartReads();
        held = 0;
        twin = makeTwin?.() ?? null;
        if (twin) {
            if (quiet) twin.pause(null);
            else twin.play();
        }
        off = frameAt(frame, -Infinity);
    };

    const end = () => {
        if (!running) return;
        running = false;
        off?.();
        off = null;
        twin?.cancel();
        twin = null;
        restartReads();
        if (shown !== 0) {
            el.style.removeProperty(NAME_SWEEP_PROPERTY);
            shown = 0;
        }
    };

    // The body's `data-paused` is what held the CSS animation; the twin is held and played with it,
    // in the same task, so the engine settles both in the same frame.
    const watcher = typeof MutationObserver === 'function' ? new MutationObserver(() => {
        const q = body.hasAttribute(PAUSED_ATTRIBUTE);
        if (q === quiet) return;
        quiet = q;
        if (!running) return;
        if (q) {
            // Kept with a twin too, should its start not come back after the restore.
            if (start !== null) held = performance.now() - start;
            twin?.pause(start);
            restartReads();
            return;
        }
        twin?.play();
        restartReads();
        frameAt(frame, -Infinity);
    }) : null;
    watcher?.observe(body, { attributes: true, attributeFilter: [PAUSED_ATTRIBUTE] });

    const onMotion = () => (motion.matches ? end() : begin());
    motion?.addEventListener?.('change', onMotion);
    if (!motion?.matches) begin();

    return () => {
        end();
        watcher?.disconnect();
        motion?.removeEventListener?.('change', onMotion);
    };
}
