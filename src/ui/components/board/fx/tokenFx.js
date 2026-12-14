import { FX_FRAME_MS, heldPoses } from './pixelSteps.js';
import { spriteOf, makeCopy } from './spriteCopy.js';
import { onDue, isDrawingPaused } from '../frameClock.js';
import { animateFx, whenOver } from './oneShot.js';
import { outlineLayer } from '../../../utils/spriteFx.js';
import { TRAIL_TINT } from '../../../../config/spriteFx.js';

/**
 * Effects played on one Token's art, inside its hit wrapper (`TokenHitArt`), so they move with
 * the art and stand at the Token's own place in the mat's stack. Each puts its elements in when
 * it starts and takes them away when it ends: a Token at rest carries nothing. No React state:
 * the elements are written straight to the page, as the sprite clocks do.
 */

/**
 * Put `el` in `wrapper`, over the sprite or `under` it, play `keyframes`, and take it away at the
 * end (or if it is cancelled).
 * @returns {Animation|null}
 */
export function playIn(wrapper, el, keyframes, timing, { under = false } = {}) {
    if (!wrapper || !el) return null;
    if (under) wrapper.insertBefore(el, wrapper.firstChild);
    else wrapper.appendChild(el);
    const t = { fill: 'none', ...timing };
    const anim = animateFx(el, keyframes, t);
    if (!anim) {
        el.remove();
        return null;
    }
    whenOver(anim, (t.delay || 0) + (Number(t.duration) || 0) * (t.iterations ?? 1), () => el.remove());
    return anim;
}

/**
 * Run `fn` once, in the first frame `ms` from now, on the mat's shared clock (`frameClock.js`).
 * For an effect that has to read the art as it is then (a sheet's frame at the strike).
 * ⚠️ Asked for while drawing is paused (a hidden window), it never runs: on the paused clock it
 * would wait for the window to come back and run then with every other one.
 * @returns {() => void} cancel
 */
export function later(ms, fn) {
    if (isDrawingPaused()) return () => {};
    let off = null;
    const run = () => {
        off?.();
        off = null;
        fn();
        return Infinity;
    };
    off = onDue(run, performance.now() + Math.max(0, ms));
    return () => { off?.(); off = null; };
}

const SHOWN = Object.freeze([{ visibility: 'visible' }, { visibility: 'visible' }]);

/**
 * Colour flash: the sprite in one solid colour for `frames` effect frames, from `delay` ms.
 * @returns {Animation|null}
 */
export function flashTint(wrapper, tint, { frames = 2, delay = 0 } = {}) {
    const copy = makeCopy(spriteOf(wrapper), { tint });
    if (!copy) return null;
    return playIn(wrapper, copy, SHOWN, { duration: frames * FX_FRAME_MS, delay });
}

/** Each trailing copy keeps fewer pixels the further behind it is: half, then a quarter. */
const TRAIL_DITHER = Object.freeze([50, 25]);

/**
 * Afterimage trail: two tinted copies under the sprite, each where the art was `k` poses before,
 * while the art plays `poses` (art pixels, as `heldPoses` takes them): the nearer keeps half its
 * pixels, the older a quarter, all in the trail's tint. The older copy goes first; the last one is
 * gone as the art comes home. Only what has trail copies plays it (enemies and loot).
 * @returns {Animation[]}
 */
export function afterimages(wrapper, poses, { unit = 1, delay = 0 } = {}) {
    const count = TRAIL_DITHER.length;
    const sprite = spriteOf(wrapper);
    if (!sprite || !poses?.length) return [];
    const out = [];
    for (let k = count; k >= 1; k--) {
        const trail = poses.map((pose, i) => {
            const was = i - k >= 0 ? poses[i - k] : { x: 0, y: 0 };
            // Shown from the k-th pose on; the older copies leave first, one pose apart.
            const shown = i >= k && i < poses.length - (k - 1);
            return {
                ms: pose.ms,
                x: (was.x || 0) - (pose.x || 0),
                y: (was.y || 0) - (pose.y || 0),
                visibility: shown ? 'visible' : 'hidden'
            };
        });
        const { keyframes, duration } = heldPoses(trail, { unit, rest: { visibility: 'hidden' } });
        const copy = makeCopy(sprite, { tint: TRAIL_TINT, dither: TRAIL_DITHER[k - 1] });
        const anim = copy ? playIn(wrapper, copy, keyframes, { duration, delay }, { under: true }) : null;
        if (anim) out.push(anim);
    }
    return out;
}

/**
 * A copy of a still sprite's outline in `colour` (`OUTLINE_COLOURS`), centred where its own ring
 * is drawn, hidden until an animation shows it. Null for a sheet or a sprite with no outlines.
 */
function makeRingCopy(sprite, colour) {
    if (!sprite || sprite.sheet || typeof document === 'undefined') return null;
    const ring = outlineLayer(sprite.src, sprite.size, colour);
    if (!ring) return null;
    const across = sprite.size + 2 * ring.pad;
    const el = document.createElement('span');
    el.setAttribute('aria-hidden', 'true');
    el.setAttribute('data-fx-ring', colour);
    Object.assign(el.style, {
        position: 'absolute',
        inset: '0px',
        margin: 'auto',
        width: `${across}px`,
        height: `${across}px`,
        backgroundImage: `url("${ring.url}")`,
        backgroundSize: '100% 100%',
        backgroundRepeat: 'no-repeat',
        imageRendering: 'pixelated',
        pointerEvents: 'none',
        visibility: 'hidden',
        willChange: 'contents'
    });
    return el;
}

/**
 * The outline turns `colour` for `frames` effect frames: a Token that has just become another
 * (white for three).
 * @returns {Animation|null}
 */
export function ringBlink(wrapper, colour, { frames = 1 } = {}) {
    const el = makeRingCopy(spriteOf(wrapper), colour);
    if (!el) return null;
    return playIn(wrapper, el, SHOWN, { duration: frames * FX_FRAME_MS });
}

/**
 * A Token lit by a shrine's ring as it passes (`shrineRing.js`): a gold wash over the art and its
 * gold outline, each `[effect frames, opacity]` a step, fading out and gone.
 */
export const BLESS_GLOW = Object.freeze({
    wash: Object.freeze([[2, 0.55], [2, 0.4], [2, 0.25], [2, 0.12]]),
    rim: Object.freeze([[4, 1], [2, 0.75], [2, 0.5], [2, 0.25]])
});

/** Held opacity steps as keyframes, hidden before and after. */
function fadeSteps(steps) {
    return heldPoses(steps.map(([frames, opacity]) => ({ ms: frames * FX_FRAME_MS, visibility: 'visible', opacity })),
        { rest: { visibility: 'hidden', opacity: 0 } });
}

/**
 * The shrine's light on one Token ({@link BLESS_GLOW}): only opacity changes, on copies made for it
 * and taken away at the end. An animated sheet has no outline picture, so it gets the wash alone.
 * @returns {Animation[]}
 */
export function blessGlow(wrapper) {
    const sprite = spriteOf(wrapper);
    const out = [];
    for (const [el, steps] of [[makeCopy(sprite, { tint: 'gold' }), BLESS_GLOW.wash], [makeRingCopy(sprite, 'select'), BLESS_GLOW.rim]]) {
        if (!el) continue;
        const { keyframes, duration } = fadeSteps(steps);
        const anim = playIn(wrapper, el, keyframes, { duration });
        if (anim) out.push(anim);
    }
    return out;
}
