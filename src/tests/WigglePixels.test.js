// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { HIT_ANIMATIONS, SKILL_HIT, HIT_PERIOD_MS, hitPoses, buildHitKeyframes } from '../ui/components/board/hitAnimations.js';
import { poseTransform } from '../ui/components/board/fx/clockPoses.js';
import { boardScaleAt, boardDeviceSteps } from '../ui/components/base/TokenSprite.jsx';

/**
 * ⭐ **A worked Token's wiggle lands on whole device pixels at every fit and scale.** The loop
 * (`clockPoses.loopPoses`) writes each pose as a translate in mat units, so through the mat's zoom a
 * pose is a whole number of device pixels: the picture moves, it is never resampled (measured in
 * Chrome 158, `docs/active/research/wiggle_moire/`: every pose of the Redberry Bush's sway drawn pixel
 * for texel at 32 sub-pixel places, 14 window sizes and 125 %).
 * ⭐ **An animation that opts in (`devicePixelSteps`) moves one device pixel at a time**: the same
 * path and the same times, each art-pixel step taken as steps of one device pixel sharing its time.
 * A one-texel pattern moved a whole art pixel turns inside out at once and shimmers; moved a device
 * pixel at a time it is seen to slide. The farming sway, the fishing bob, the cooking pulse and the
 * construction thump opt in; every other animation plays its poses as before.
 */

const translateOf = (css) => {
    const m = /^translate\((-?[\d.e+-]+)px, (-?[\d.e+-]+)px\)$/.exec(css);
    return m ? { x: Number(m[1]), y: Number(m[2]) } : null;
};

const FITS = Array.from({ length: 53 }, (_, i) => +(0.68 + i * 0.01).toFixed(2));   // 0.68 to 1.20
const RATIOS = [1, 1.25];

/** Every mat fit and Windows scale, with the unit and the device step the mat draws a Token's art at. */
function* everyFit() {
    for (const ratio of RATIOS) {
        for (const fit of FITS) yield { fit, ratio, unit: boardScaleAt(fit, ratio), step: boardDeviceSteps(fit, ratio) };
    }
}

/**
 * One loop as the mat plays it, in device pixels on screen: each pose as `loopPoses` writes it,
 * through the zoom (fit) and the Windows scale, then the rest at home for what is left.
 */
function loopOnScreen(anim, { fit, ratio, unit, step }) {
    const { poses, per } = hitPoses(anim, { step, periodMs: HIT_PERIOD_MS });
    const out = poses.map((p) => {
        const css = poseTransform(p.x, p.y, unit / per);
        const t = translateOf(css);
        return { ms: p.ms, css, dx: t.x * fit * ratio, dy: t.y * fit * ratio };
    });
    const moving = poses.reduce((s, p) => s + p.ms, 0);
    out.push({ ms: HIT_PERIOD_MS - moving, css: poseTransform(0, 0, unit / per), dx: 0, dy: 0, rest: true });
    return out;
}

const OPTED = Object.entries(HIT_ANIMATIONS).filter(([, a]) => a.devicePixelSteps);
const NOT_OPTED = Object.entries(HIT_ANIMATIONS).filter(([, a]) => !a.devicePixelSteps);

describe('the wiggle on whole device pixels', () => {
    it('every pose of every hit animation is a plain translate on whole device pixels, at every fit and scale', () => {
        for (const at of everyFit()) {
            for (const [name, anim] of Object.entries(HIT_ANIMATIONS)) {
                const where = `${name} at fit ${at.fit}, ${at.ratio}x`;
                for (const p of loopOnScreen(anim, at)) {
                    expect(translateOf(p.css), where).not.toBeNull();
                    expect(Math.abs(p.dx - Math.round(p.dx)), where).toBeLessThan(1e-6);
                    expect(Math.abs(p.dy - Math.round(p.dy)), where).toBeLessThan(1e-6);
                }
            }
        }
    });

    it('the farming sway, fishing bob, cooking pulse and construction thump opt in, and no other', () => {
        expect(HIT_ANIMATIONS[SKILL_HIT.farming]).toBe(HIT_ANIMATIONS.sway);
        expect(HIT_ANIMATIONS[SKILL_HIT.fishing]).toBe(HIT_ANIMATIONS.bob);
        expect(HIT_ANIMATIONS[SKILL_HIT.cooking]).toBe(HIT_ANIMATIONS.pulse);
        expect(HIT_ANIMATIONS[SKILL_HIT.construction]).toBe(HIT_ANIMATIONS.thump);
        expect(OPTED.map(([name]) => name).sort()).toEqual(['bob', 'pulse', 'sway', 'thump']);
    });

    it('an animation that does not opt in plays its own poses, each its art pixels times the device step', () => {
        for (const at of everyFit()) {
            for (const [name, anim] of NOT_OPTED) {
                const where = `${name} at fit ${at.fit}, ${at.ratio}x`;
                const { poses, per } = hitPoses(anim, { step: at.step, periodMs: HIT_PERIOD_MS });
                expect(per, where).toBe(1);
                expect(poses, where).toEqual(anim.poses.map(p => ({ ms: p.ms, x: p.x || 0, y: p.y || 0 })));
                const shown = loopOnScreen(anim, at);
                for (const [i, p] of anim.poses.entries()) {
                    expect(Math.round(shown[i].dx), where).toBe((p.x || 0) * at.step);
                    expect(Math.round(shown[i].dy), where).toBe((p.y || 0) * at.step);
                }
            }
        }
    });

    it('without a device step, an animation that opts in plays its own poses', () => {
        for (const [name, anim] of OPTED) {
            expect(hitPoses(anim, { periodMs: HIT_PERIOD_MS }), name).toEqual({
                poses: anim.poses.map(p => ({ ms: p.ms, x: p.x || 0, y: p.y || 0 })), per: 1
            });
        }
    });
});

describe('⭐ an animation that opts in moves one device pixel at a time', () => {
    it('never jumps more than one device pixel, round the whole loop, at every fit and scale', () => {
        for (const at of everyFit()) {
            for (const [name, anim] of OPTED) {
                const loop = loopOnScreen(anim, at);
                for (let i = 0; i < loop.length; i++) {
                    const a = loop[i], b = loop[(i + 1) % loop.length];
                    const jump = Math.max(Math.abs(Math.round(b.dx - a.dx)), Math.abs(Math.round(b.dy - a.dy)));
                    expect(jump, `${name} at fit ${at.fit}, ${at.ratio}x, pose ${i}`).toBeLessThanOrEqual(1);
                }
            }
        }
    });

    it('the same loop time and the same reach', () => {
        for (const at of everyFit()) {
            for (const [name, anim] of OPTED) {
                const where = `${name} at fit ${at.fit}, ${at.ratio}x`;
                const loop = loopOnScreen(anim, at);
                expect(loop.at(-1).ms, where).toBeGreaterThan(0);
                expect(loop.reduce((s, p) => s + p.ms, 0), where).toBeCloseTo(HIT_PERIOD_MS, 9);
                const reach = (k, pick) => Math.round(pick(...loop.map(p => p[k])));
                const art = (k, pick) => pick(0, ...anim.poses.map(p => p[k] || 0)) * at.step;
                expect(reach('dx', Math.max), where).toBe(art('x', Math.max));
                expect(reach('dx', Math.min), where).toBe(art('x', Math.min));
                expect(reach('dy', Math.max), where).toBe(art('y', Math.max));
                expect(reach('dy', Math.min), where).toBe(art('y', Math.min));
            }
        }
    });

    it('each art-pixel pose keeps its stretch of time: the steps into it share that pose’s time, the way home shares the rest’s', () => {
        for (const at of everyFit()) {
            for (const [name, anim] of OPTED) {
                const where = `${name} at fit ${at.fit}, ${at.ratio}x`;
                const loop = loopOnScreen(anim, at);
                let i = 0;
                for (const [k, p] of anim.poses.entries()) {
                    const want = { x: (p.x || 0) * at.step, y: (p.y || 0) * at.step };
                    let ms = 0;
                    // The steps into this pose end on it; it is held for the last of them.
                    for (; i < loop.length; i++) {
                        ms += loop[i].ms;
                        if (Math.round(loop[i].dx) === want.x && Math.round(loop[i].dy) === want.y) { i++; break; }
                    }
                    expect(ms, `${where}, pose ${k}`).toBeCloseTo(p.ms, 9);
                }
                const home = loop.slice(i).reduce((s, q) => s + q.ms, 0);
                expect(home, `${where}, home`).toBeCloseTo(HIT_PERIOD_MS - anim.ms, 9);
                expect(loop.at(-1).rest, where).toBe(true);
            }
        }
    });

    it('at two device pixels an art pixel the sway is the owner’s pick, option C as the research drew it', () => {
        // `docs/active/research/wiggle_moire/options.json`, C.frames: device px, ms. The research
        // starts at rest; the loop starts at the strike and rests last.
        const C = [[0, 250], [1, 50], [2, 50], [3, 75], [4, 75], [3, 50], [2, 50], [1, 25], [0, 25],
            [-1, 25], [-2, 25], [-3, 75], [-4, 75], [-3, 50], [-2, 50], [-1, 50]];
        const fit = 0.85;
        const at = { fit, ratio: 1, unit: boardScaleAt(fit, 1), step: boardDeviceSteps(fit, 1) };
        expect(at.step).toBe(2);
        const loop = loopOnScreen(HIT_ANIMATIONS.sway, at).map(p => [Math.round(p.dx), Math.round(p.ms * 1e6) / 1e6]);
        expect(loop).toEqual([...C.slice(1), C[0]]);
        expect(loopOnScreen(HIT_ANIMATIONS.sway, at).every(p => p.dy === 0)).toBe(true);
    });

    it('where an art pixel is one device pixel the poses are its own, and the crossing passes the middle', () => {
        const fit = 0.7;
        const at = { fit, ratio: 1, unit: boardScaleAt(fit, 1), step: boardDeviceSteps(fit, 1) };
        expect(at.step).toBe(1);
        const loop = loopOnScreen(HIT_ANIMATIONS.sway, at).map(p => [Math.round(p.dx), Math.round(p.ms * 1e6) / 1e6]);
        expect(loop).toEqual([[1, 100], [2, 150], [1, 100], [0, 50], [-1, 50], [-2, 150], [-1, 100], [0, 300]]);
    });

    it('at three, every in-between is one device pixel too', () => {
        const fit = 1;
        const at = { fit, ratio: 1.25, unit: boardScaleAt(fit, 1.25), step: boardDeviceSteps(fit, 1.25) };
        expect(at.step).toBe(3);
        const xs = loopOnScreen(HIT_ANIMATIONS.sway, at).map(p => Math.round(p.dx));
        expect(xs).toEqual([1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1, 0, -1, -2, -3, -4, -5, -6, -5, -4, -3, -2, -1, 0]);
    });

    it('the one-shot path plays the same poses at the same times as the loop', () => {
        for (const at of everyFit()) {
            for (const [name, anim] of OPTED) {
                const where = `${name} at fit ${at.fit}, ${at.ratio}x`;
                const loop = loopOnScreen(anim, at);
                const k = buildHitKeyframes(anim, { periodMs: HIT_PERIOD_MS, unit: at.unit, step: at.step });
                expect(k.length, where).toBe(loop.length + 1);
                let t = 0;
                for (const [i, p] of loop.entries()) {
                    expect(k[i].transform, `${where}, pose ${i}`).toBe(p.css);
                    expect(k[i].offset, `${where}, pose ${i}`).toBeCloseTo(t / HIT_PERIOD_MS, 9);
                    t += p.ms;
                }
                expect(k.at(-1).offset, where).toBe(1);
            }
        }
    });
});
