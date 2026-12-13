import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../components/board/fx/pixelSteps.js';

/**
 * The glide the Guild Hall's camera and the World Map's share, between the mat and a far side one
 * column or screen height away. A camera names its four places `{ near, toFar, far, toNear }`:
 * resting on the mat, gliding to the far side, resting there, gliding back.
 */

/** One whole glide, mat to the far side or back; turning back mid-glide takes the share of it left. */
export const GLIDE_MS = 560;
const GLIDE_EASING = 'cubic-bezier(0.65, 0, 0.35, 1)';
/**
 * A fresh glide waits for frames to flow after the side just laid down: at least this many
 * frames, then one that follows the one before within the gap; at most this long.
 */
export const SETTLE = Object.freeze({ frames: 4, gapMs: 50, maxMs: 1000 });
/**
 * ⚠️ A hidden window draws no frames, so its glide never starts or reports done: a timer lands it
 * this long after a glide that has not started was asked for, or this much after the end of one
 * that has.
 */
export const FIRST_FRAME_WAIT_MS = 2000;
const GLIDE_SPARE_MS = 250;

const glidingIn = (places, phase) => phase === places.toFar || phase === places.toNear;

/** Where a camera heads when its far side opens (`open`) or closes; `still` is reduced motion. */
export function phaseAfter(places, phase, open, still) {
    if (open) {
        if (phase === places.far || phase === places.toFar) return still ? places.far : phase;
        return still ? places.far : places.toFar;
    }
    if (phase === places.near || phase === places.toNear) return still ? places.near : phase;
    return still ? places.near : places.toNear;
}

/** The vertical move in a computed `transform`, in px (0 for none). */
export function translateYOf(transform) {
    const m = /^matrix(3d)?\(([^)]+)\)$/.exec((transform || '').trim());
    if (!m) return 0;
    const v = m[2].split(',').map(Number);
    const y = m[1] ? v[13] : v[5];
    return Number.isFinite(y) ? y : 0;
}

/**
 * Where the camera is, `[phase, setPhase]`, following its far side's view as it opens or closes
 * (`open`); `away`: another view replaced it, so it is set on the mat at once with no glide back.
 */
export function useCameraPhase(places, open, away) {
    const [phase, setPhase] = useState(open ? places.far : places.near);
    const [seen, setSeen] = useState({ open, away });
    if (seen.open !== open || seen.away !== away) {
        setSeen({ open, away });
        setPhase(p => (away && !open ? places.near : phaseAfter(places, p, open, prefersReducedMotion())));
    }
    return [phase, setPhase];
}

/**
 * Glides the camera while its phase is a glide: `cameraRef`'s element and `layerRef`'s (the
 * backdrop under the whole screen, when there is one) move by the same compositor transform from
 * the same frame, the far side `lengthOf(camera)` px away, above or (`farBelow`) below. No layout
 * and no React render while they move. A key finishes a glide; Escape on the way to the far side
 * is left to its view, which closes and turns the camera back from where it is.
 * @returns {{ gliding: boolean, finish: () => void }} `finish` lands a glide at once
 */
export function useCameraGlide({ places, phase, setPhase, cameraRef, layerRef, farBelow, lengthOf }) {
    const glideRef = useRef(null);

    const stopGlide = useCallback(() => {
        const glide = glideRef.current;
        if (!glide) return;
        glideRef.current = null;
        clearTimeout(glide.timer);
        cancelAnimationFrame(glide.frame);
        for (const anim of glide.anims) {
            anim.onfinish = null;
            anim.cancel();
        }
    }, []);

    /** The glide in progress has arrived, or was skipped: rest where it was heading. */
    const arrive = useCallback((glide) => {
        if (glide && glideRef.current !== glide) return;
        setPhase(p => (p === places.toFar ? places.far : p === places.toNear ? places.near : p));
    }, [places, setPhase]);

    const finish = useCallback(() => {
        if (glideRef.current) arrive(glideRef.current);
    }, [arrive]);

    useLayoutEffect(() => {
        const el = cameraRef.current;
        // At rest the rest style is committed already, so cancelling shows no in-between frame.
        if (!el || !glidingIn(places, phase)) {
            stopGlide();
            return;
        }
        const height = lengthOf(el);
        const farAt = farBelow ? -height : height;
        // Turning back: from where the camera is. A glide still waiting for its first frame has
        // not moved it, so it turns back where it started, which is where the new glide ends.
        const prior = glideRef.current;
        const moving = !!prior?.anims.length;
        const from = prior
            ? (moving ? translateYOf(getComputedStyle(el).transform) : prior.from)
            : (phase === places.toFar ? 0 : farAt);
        stopGlide();
        const to = phase === places.toFar ? farAt : 0;
        const ms = height > 0 ? Math.round(GLIDE_MS * Math.min(1, Math.abs(to - from) / height)) : 0;
        if (typeof el.animate !== 'function' || ms <= 0) {
            arrive(null);
            return;
        }
        const glide = { from, anims: [], timer: null, frame: 0 };
        glideRef.current = glide;
        const landBy = (wait) => {
            clearTimeout(glide.timer);
            glide.timer = setTimeout(() => arrive(glide), wait);
        };
        const start = () => {
            if (glideRef.current !== glide) return;
            // Started in the same frame, the two run from the same start time.
            const keyframes = [{ transform: `translateY(${from}px)` }, { transform: `translateY(${to}px)` }];
            const timing = { duration: ms, easing: GLIDE_EASING, fill: 'forwards' };
            glide.anims = [el, layerRef.current].filter(Boolean).map(node => node.animate(keyframes, timing));
            glide.anims[0].onfinish = () => arrive(glide);
            landBy(ms + GLIDE_SPARE_MS);
        };
        if (moving) {
            start();
            return;
        }
        // ⚠️ A fresh glide starts once the side just laid down has been drawn and frames flow
        // again. The frames after a mount can stall (on a session's first open of the Hall the
        // browser readies the sky's new layers, ~0.3 s; the map's first picture takes a moment to
        // build), and a glide started before that stall had run most of its course when the first
        // frame after it showed. Until it starts, the camera holds where the glide starts.
        landBy(FIRST_FRAME_WAIT_MS);
        const asked = performance.now();
        let seen = 0;
        let last = null;
        const settle = (t) => {
            if (glideRef.current !== glide) return;
            seen++;
            const steady = last != null && t - last <= SETTLE.gapMs;
            last = t;
            if ((seen >= SETTLE.frames && steady) || t - asked >= SETTLE.maxMs) start();
            else glide.frame = requestAnimationFrame(settle);
        };
        glide.frame = requestAnimationFrame(settle);
    }, [phase, stopGlide, arrive, places, cameraRef, layerRef, farBelow, lengthOf]);

    useEffect(() => stopGlide, [stopGlide]);

    useEffect(() => {
        if (!glidingIn(places, phase)) return undefined;
        const onKey = (e) => {
            if (e.key === 'Escape' && phase === places.toFar) return;
            finish();
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [phase, finish, places]);

    return { gliding: glidingIn(places, phase), finish };
}
