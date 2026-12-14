// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { HeroBubbleLayer } from '../ui/components/board/HeroBubbleLayer.jsx';
import { MatFitProvider } from '../ui/components/board/MatFitContext.jsx';
import { speechTailDrop } from '../ui/components/board/SpeechFrame.jsx';
import { BUBBLE_HEAD_GAP_PX } from '../ui/components/board/bubbleLayout.js';
import { plateUnit } from '../ui/components/board/matMarks.js';
import { tokenSizeFor, TOKEN_SURFACE, boardScaleAt } from '../ui/components/base/TokenSprite.jsx';

/**
 * ⭐ **A hero's speech bubble stands clear of its head, tail and all.** The tail is drawn in screen
 * pixels with a hard shadow under it (`SpeechFrame.speechTailDrop`); the stack leaves that much
 * room, so on a mat drawn small the tail does not reach into the hero it points at.
 */

const h = React.createElement;
afterEach(cleanup);

/** The first `translate(xpx, ypx)` of an element's transform. */
const pointOf = (el) => {
    const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(el.style.transform);
    return { x: Number(m[1]), y: Number(m[2]) };
};

describe('⭐ the Idle bubble over its hero', () => {
    for (const fit of [0.47, 0.71, 1]) {
        it(`stands its drawn tail just above the head at a fit of ${fit}`, () => {
            const heroes = [{ heroId: 'h1', state: 'idle', jobId: null, x: 300, y: 500, moving: false, tokenId: null, alert: null }];
            const { container } = render(h(MatFitProvider, { value: fit }, h(HeroBubbleLayer, { heroes })));
            expect(container.querySelector('[data-hero-bubble-kind="idle"] [data-speech-tail]')).not.toBeNull();
            const foot = pointOf(container.querySelector('[data-hero-bubble-stack="h1"]')).y;
            const artTop = 500 - tokenSizeFor(TOKEN_SURFACE.BOARD, 1, boardScaleAt(fit)) / 2;
            const drop = speechTailDrop(plateUnit(fit));
            expect(foot + drop).toBeLessThanOrEqual(artTop + 1e-9);
            expect(artTop - (foot + drop)).toBeCloseTo(BUBBLE_HEAD_GAP_PX, 6);
        });
    }
});
