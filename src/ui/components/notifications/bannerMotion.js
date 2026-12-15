import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../board/fx/pixelSteps.js';
import { SETTLE } from '../../hooks/useCameraGlide.js';
import { animateFx, whenOver } from '../board/fx/oneShot.js';
import { isCatchingUp } from '../../hooks/commitHold.js';

/**
 * How the banners move, for the top-centre stack and the hero columns alike: a banner that left
 * the list is still drawn while it leaves ({@link useLeaving}), and the banners that stay slide to
 * their new places ({@link useSlides}) instead of jumping. In the restored window's catch-up commit
 * (`commitHold.js`) neither: what left while minimised is simply gone, and a slide is not drawn while
 * drawing is still paused (`animateFx`).
 */

/** How long a banner takes to slide to its new place in a stack. */
export const SLIDE_MS = 300;
const SLIDE_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * How far each banner that stayed in the stack must start from its new place to seem to slide
 * there from its old one: `[{ id, dy }]`, `dy` the old top less the new, for every id in both maps
 * whose top moved. A banner just come has no old place (it comes in by its own animation).
 * @param {Map<string, number>} before  each slot's top as last drawn
 * @param {Map<string, number>} after  each slot's top now
 */
export function slidesBetween(before, after) {
    const out = [];
    for (const [id, top] of after) {
        const was = before.get(id);
        if (was != null && was !== top) out.push({ id, dy: was - top });
    }
    return out;
}

/** Each slot's top inside the stack, by its `data-banner-slot`. */
function slotTops(box) {
    const tops = new Map();
    if (!box) return tops;
    for (const el of box.children) {
        const id = el.getAttribute('data-banner-slot');
        if (id) tops.set(id, el.offsetTop);
    }
    return tops;
}

/**
 * Slide every banner that moved since the last draw from its old place to its new one. Added to the
 * banner's own animation (`composite: 'add'`), so a banner still coming in keeps coming.
 */
export function useSlides(boxRef) {
    const tops = useRef(new Map());
    useLayoutEffect(() => {
        const box = boxRef.current;
        const now = slotTops(box);
        const moves = box && !prefersReducedMotion() ? slidesBetween(tops.current, now) : [];
        tops.current = now;
        const slides = [];
        for (const { id, dy } of moves) {
            const el = box.querySelector(`[data-banner-slot="${id}"]`);
            try {
                const slide = animateFx(
                    el,
                    [{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0px)' }],
                    { duration: SLIDE_MS, easing: SLIDE_EASING, composite: 'add' }
                );
                if (!slide) continue;
                slide.pause();
                // Never left holding a banner off its place: a hidden window draws no frame.
                whenOver(slide, SETTLE.maxMs + SLIDE_MS, () => {});
                slides.push(slide);
            } catch {
                // A browser without composite animations jumps instead.
            }
        }
        if (slides.length) whenFramesFlow(() => { for (const s of slides) s.play(); });
    });
}

/**
 * Run `fn` once frames follow each other within `SETTLE.gapMs` again, at most `SETTLE.maxMs` from
 * now. ⚠️ A view change mounts a whole screen (the World Map's first frame can take most of a
 * second); a slide started before that stall would have run its course before it was ever drawn.
 * Until then the banners hold where they were.
 */
function whenFramesFlow(fn) {
    if (typeof requestAnimationFrame !== 'function') {
        fn();
        return;
    }
    let done = false;
    const once = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        fn();
    };
    const timer = setTimeout(once, SETTLE.maxMs);
    let last = null;
    const step = (t) => {
        if (done) return;
        const steady = last != null && t - last <= SETTLE.gapMs;
        last = t;
        if (steady) once();
        else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}

/**
 * `list` with the banners that just left it still in it, each at the place it had, for `ms` while
 * its leaving animation plays: `[{ banner, leaving }]`. With reduced motion a banner simply goes.
 * @param {object[]} list the banners in the list now, in drawing order
 */
export function useLeaving(list, ms) {
    const last = useRef([]);
    const timers = useRef(new Map());
    const [ghosts, setGhosts] = useState(() => new Map());

    useLayoutEffect(() => {
        const ids = new Set(list.map(b => b.id));
        const before = last.current;
        last.current = list;
        const next = new Map([...ghosts].filter(([id]) => !ids.has(id)));
        if (!prefersReducedMotion() && !isCatchingUp()) {
            before.forEach((b, index) => {
                if (ids.has(b.id) || next.has(b.id)) return;
                next.set(b.id, { banner: b, index });
                timers.current.set(b.id, setTimeout(() => {
                    timers.current.delete(b.id);
                    setGhosts(g => {
                        if (!g.has(b.id)) return g;
                        const rest = new Map(g);
                        rest.delete(b.id);
                        return rest;
                    });
                }, ms));
            });
        }
        for (const [id, t] of timers.current) {
            if (ids.has(id)) {
                clearTimeout(t);
                timers.current.delete(id);
            }
        }
        if (next.size !== ghosts.size || [...next.keys()].some(id => !ghosts.has(id))) setGhosts(next);
    }, [list]);   // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => () => {
        for (const t of timers.current.values()) clearTimeout(t);
        timers.current.clear();
    }, []);

    const out = list.map(banner => ({ banner, leaving: false }));
    for (const { banner, index } of ghosts.values()) {
        if (out.some(o => o.banner.id === banner.id)) continue;
        out.splice(Math.min(index, out.length), 0, { banner, leaving: true });
    }
    return out;
}
