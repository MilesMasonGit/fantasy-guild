// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import { CalloutLayer } from '../ui/components/board/CalloutLayer.jsx';
import { AimedLabel } from '../ui/components/board/OrderDragLine.jsx';
import { TokenSpeech } from '../ui/components/board/TokenBadges.jsx';
import { speechTailDrop } from '../ui/components/board/SpeechFrame.jsx';
import { columnPlace, publishTokenSpeech, tokenSpeechAt, STACK_GAP_PX } from '../ui/components/board/speechColumns.js';
import { SPEECH_TONE } from '../ui/components/board/speechTone.js';
import { placeAt, clearMat } from './fixtures/mat.js';

/**
 * ⭐ **Nothing covers a Token's bubble** (owner 2026-12-06): a Token's own speech (its "Pick ...",
 * its reason, its hover bubble) publishes where it stands, and the timed callouts and the drag
 * marks over that Token stand above it, the standard gap apart. Publishing measures nothing and
 * asks for no frame: the size is read by the callouts and the marks as they place themselves.
 */

/** A published speech box of height `h` whose foot stands at `foot`. */
const speechBox = (x, foot, h = SPEECH_H) => ({ el: { isConnected: true, offsetHeight: h }, x, foot });

const h = React.createElement;
const SPEECH_H = 30;
const realH = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
beforeAll(() => {
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get() { return this.hasAttribute?.('data-token-speech') ? SPEECH_H : 0; } });
});
afterAll(() => {
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', realH);
});

beforeEach(() => {
    vi.useFakeTimers();
    GameState.initNew();
    clearMat();
});
afterEach(() => {
    cleanup();
    publishTokenSpeech('t1', null);
    vi.useRealTimers();
});

/** The first `translate(xpx, ypx)` of an element's transform. */
const pointOf = (el) => {
    const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(el.style.transform);
    return { x: Number(m[1]), y: Number(m[2]) };
};

describe('the place, pure', () => {
    it('⭐ above the Token\'s speech when it would stand on it; where it was when already clear', () => {
        const own = { x: 600, top: 430 };
        expect(columnPlace(own, null, null)).toEqual(own);
        expect(columnPlace(own, null, { x: 600, top: 400 })).toEqual({ x: 600, top: 400 - STACK_GAP_PX });
        expect(columnPlace(own, null, { x: 600, top: 500 })).toEqual(own);
        // A hero's stack higher still keeps its own place.
        expect(columnPlace(own, { x: 560, top: 300 }, { x: 600, top: 400 })).toEqual({ x: 560, top: 300 - STACK_GAP_PX });
        // A hero's stack lower than the speech: the column is lifted over the speech.
        expect(columnPlace(own, { x: 560, top: 420 }, { x: 600, top: 400 })).toEqual({ x: 560, top: 400 - STACK_GAP_PX });
    });
});

describe('⭐ a Token\'s speech says where it stands', () => {
    it('its centre and top edge, mat units, read from its box; gone when it says nothing; no frame asked for', () => {
        const raf = vi.fn(() => 1);
        vi.stubGlobal('requestAnimationFrame', raf);
        const props = { instanceId: 't1', anchor: 40, boxPx: 128, u: 1, x: 500, y: 400 };
        // The Pick bubble is an icon and no words: it still publishes its box.
        const view = render(h(TokenSpeech, { ...props, pick: { skill: 'mining', words: 'Pick Recipe' } }));
        expect(view.container.querySelector('[data-pick="mining"] img')).not.toBeNull();
        const foot = 400 - 128 / 2 + 40 - speechTailDrop(1);
        expect(tokenSpeechAt('t1')).toEqual({ x: 500, top: foot - SPEECH_H });
        view.rerender(h(TokenSpeech, props));
        expect(tokenSpeechAt('t1')).toBeNull();
        view.rerender(h(TokenSpeech, { ...props, reason: { text: 'Needs Copper Ore', kind: 'inputs', severity: 'wait', tone: SPEECH_TONE.ATTENTION } }));
        expect(tokenSpeechAt('t1')).not.toBeNull();
        view.unmount();
        expect(tokenSpeechAt('t1')).toBeNull();
        expect(raf).not.toHaveBeenCalled();
        vi.unstubAllGlobals();
    });
});

describe('⭐ callouts stand clear of a Token\'s speech', () => {
    const say = (token) => act(() => {
        EventBus.publish(BOARD_EVENTS.EFFECT_FIRED, { instanceId: token.id, title: 'Lucky Strike' });
    });
    const group = (c) => c.querySelector('[data-callout]').parentElement;

    it('⭐ over a Token with a bubble up, the callout stands above the bubble, the standard gap apart', () => {
        const token = placeAt('fixture_producer', 600, 500);
        const { container } = render(h(CalloutLayer));
        say(token);
        const alone = pointOf(group(container));
        cleanup();

        const speechTop = alone.y - 40;
        publishTokenSpeech(token.id, speechBox(600, speechTop + SPEECH_H));
        const again = render(h(CalloutLayer));
        say(token);
        expect(pointOf(group(again.container))).toEqual({ x: alone.x, y: speechTop - STACK_GAP_PX });
    });

    it('⭐ a bubble that comes up under a callout already up lifts it; once it goes, the callout comes back down', () => {
        const token = placeAt('fixture_producer', 600, 500);
        const { container } = render(h(CalloutLayer));
        say(token);
        const alone = pointOf(group(container));
        act(() => publishTokenSpeech(token.id, speechBox(600, alone.y - 40 + SPEECH_H)));
        expect(pointOf(group(container)).y).toBe(alone.y - 40 - STACK_GAP_PX);
        act(() => publishTokenSpeech(token.id, null));
        expect(pointOf(group(container))).toEqual(alone);
    });
});

describe('⭐ the drag marks stand clear of a Token\'s speech', () => {
    const column = (c) => c.querySelector('[data-order-aim] > div');
    const mat = { w: 2000, h: 1200 };

    it('⭐ over a Token with a bubble up, the marks\' column stands above it', () => {
        const token = placeAt('fixture_producer', 600, 600);
        const plain = render(h(AimedLabel, { heroId: 'h1', instance: token, reason: null, icons: null, fit: 1, mat }));
        const alone = pointOf(column(plain.container));
        cleanup();

        const speechTop = alone.y - 50;
        publishTokenSpeech(token.id, speechBox(600, speechTop + SPEECH_H));
        const lifted = render(h(AimedLabel, { heroId: 'h1', instance: token, reason: null, icons: null, fit: 1, mat }));
        expect(pointOf(column(lifted.container)).y).toBe(speechTop - STACK_GAP_PX);
        publishTokenSpeech(token.id, null);
    });
});
