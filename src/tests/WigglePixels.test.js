// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { HIT_ANIMATIONS, SKILL_HIT } from '../ui/components/board/hitAnimations.js';
import { poseTransform } from '../ui/components/board/fx/clockPoses.js';
import { boardScaleAt, boardDeviceSteps } from '../ui/components/base/TokenSprite.jsx';

/**
 * ⭐ **A worked Token's wiggle lands on whole device pixels at every fit and scale** (brief 1210 Q5,
 * T-942). The loop (`clockPoses.loopPoses`) writes each pose as a translate of whole art pixels in
 * mat units, `unit` the Token's own art scale (`boardScaleAt`), so through the mat's zoom a pose is
 * exactly its art pixels times the art step in device pixels: the picture moves, it is never
 * resampled (measured in Chrome 158, `docs/active/research/wiggle_moire/`: every pose of the Redberry
 * Bush's sway drawn pixel for texel at 32 sub-pixel places, 14 window sizes and 125 %).
 */

const translateOf = (css) => {
    const m = /^translate\((-?[\d.e+-]+)px, (-?[\d.e+-]+)px\)$/.exec(css);
    return m ? { x: Number(m[1]), y: Number(m[2]) } : null;
};

const FITS = Array.from({ length: 53 }, (_, i) => +(0.68 + i * 0.01).toFixed(2));   // 0.68 to 1.20

describe('the wiggle on whole device pixels', () => {
    it('every pose of every hit animation is a plain translate, its art pixels times the device step', () => {
        for (const ratio of [1, 1.25]) {
            for (const fit of FITS) {
                const unit = boardScaleAt(fit, ratio);
                const step = boardDeviceSteps(fit, ratio);
                for (const [name, anim] of Object.entries(HIT_ANIMATIONS)) {
                    for (const pose of anim.poses) {
                        const t = translateOf(poseTransform(pose.x, pose.y, unit));
                        const where = `${name} at fit ${fit}, ${ratio}x`;
                        expect(t, where).not.toBeNull();
                        // Mat units through the zoom (fit), then CSS px to device px (ratio).
                        const dx = t.x * fit * ratio, dy = t.y * fit * ratio;
                        expect(Math.abs(dx - Math.round(dx)), where).toBeLessThan(1e-6);
                        expect(Math.abs(dy - Math.round(dy)), where).toBeLessThan(1e-6);
                        expect(Math.round(dx), where).toBe((pose.x || 0) * step);
                        expect(Math.round(dy), where).toBe((pose.y || 0) * step);
                    }
                }
            }
        }
    });

    it('the farming sway is one of them (the Redberry Bush)', () => {
        expect(HIT_ANIMATIONS[SKILL_HIT.farming]).toBe(HIT_ANIMATIONS.sway);
    });
});
