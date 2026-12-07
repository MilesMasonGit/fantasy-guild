// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as Demolition from '../systems/board/Demolition.js';
import * as Flags from '../systems/board/Flags.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import { LeaveMatControl, DemolishButton } from '../ui/components/drawer/LeaveMatControl.jsx';
import { TokenCard } from '../ui/components/board/TokenCard.jsx';
import { CalloutLayer } from '../ui/components/board/CalloutLayer.jsx';
import { calloutText } from '../ui/components/board/callouts.js';
import { timerLines, liveTimerSources } from '../ui/components/board/tokenTimers.js';
import { tokenDetailOf } from '../ui/components/board/useTokenDetail.js';
import { TokenBubbles } from '../ui/components/board/TokenBubbles.jsx';
import { getTokenType, tokenName } from '../config/registries/tokenRegistry.js';
import { placeAt, clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));

/**
 * Demolition as the mat and the card show it: the countdown line, the marked badge, the
 * callout, and the card's Demolish and Cancel demolition. Demolish mode (`MapModes.test.js`)
 * marks many at once.
 */

const h = React.createElement;
const mount = (...els) => render(
    h(DndContext, null, ...els)
);
const inspect = (instance) => mount(h(DemolishButton, { instanceId: instance.id }));
const control = (c) => c.querySelector('[data-demolish]');

beforeAll(() => Flags.init());
afterAll(() => Flags.teardown());
afterEach(() => cleanup());
beforeEach(() => {
    GameState.initNew();
    clearMat();
});

describe('a marked Token reads as demolition work', () => {
    it('the timer lines say it is marked and nothing else, and count down while a hero works it', () => {
        const t = placeAt('fixture_producer', 400, 300);
        Demolition.mark(t.id);
        const src = { ...liveTimerSources(), workerOf: () => null };
        expect(timerLines(t, src)).toEqual([expect.objectContaining({
            kind: 'demolition', text: '–', tip: 'Marked for demolition: waiting for a hero with Construction', held: 'Waiting for a hero', tone: 'warning'
        })]);
        t.cycleElapsedMs = Demolition.DEMOLISH_MS - 6000;
        expect(timerLines(t, { ...src, workerOf: () => 'h1' })).toEqual([expect.objectContaining({
            kind: 'demolition', text: '6s', tip: 'Marked for demolition: gone in 6\u00a0s', tone: 'warning'
        })]);
    });

    it('the Token detail carries the mark and no frozen countdowns', () => {
        const t = placeAt('fixture_producer', 400, 300);
        expect(tokenDetailOf(t.id, getTokenType(t.typeId)).marked).toBe(false);
        Demolition.mark(t.id);
        const d = tokenDetailOf(t.id, getTokenType(t.typeId));
        expect(d.marked).toBe(true);
        expect(d.grows || d.resting).toBe(false);
    });
});

describe('the marked badge', () => {
    it('shows in the centre, and neither the "Pick" bubble, its skill icon nor the "choose" mark does while marked', () => {
        const t = placeAt('fixture_producer', 400, 300);
        const props = { instanceId: t.id, token: { typeId: t.typeId }, gear: { show: true, pulsing: true, recipe: null }, skill: 'forestry', isHovered: true };
        const plain = mount(h(TokenBubbles, props));
        // A choice waiting is said in a speech bubble, no "!".
        expect(plain.container.querySelector('[data-token-speech] [data-pick]')).not.toBeNull();
        expect(plain.container.querySelector('[data-pick-skill]')).not.toBeNull();
        expect(plain.container.querySelector('[data-problem-mark]')).toBeNull();
        expect(plain.container.querySelector('[data-demolish-badge]')).toBeNull();
        cleanup();
        const marked = mount(h(TokenBubbles, { ...props, marked: true }));
        expect(marked.container.querySelector('[data-demolish-badge]')).not.toBeNull();
        expect(marked.container.querySelector('[data-pick], [data-pick-skill]')).toBeNull();
        expect(marked.container.querySelector('[data-problem-mark]')).toBeNull();
    });
});

describe('the demolished callout', () => {
    it('says the Token is gone where it stood', () => {
        vi.useFakeTimers();
        try {
            const { container } = render(h(CalloutLayer));
            act(() => {
                EventBus.publish(BOARD_EVENTS.TOKEN_DEMOLISHED, { instanceId: 'gone', typeId: 'fixture_producer', x: 400, y: 300, heroId: 'h1' });
            });
            const name = tokenName('fixture_producer');
            expect(container.querySelector('[data-callout]').textContent).toBe(calloutText.demolished(name));
            expect(calloutText.demolished(name)).toBe(`Demolished ${name}`);
        } finally {
            vi.useRealTimers();
        }
    });
});

describe('Demolish on the card: an icon in the name band', () => {
    it('⭐ the icon marks the Token and turns into Cancel demolition, which unmarks it; no confirm, as before', async () => {
        const t = placeAt('fixture_producer', 400, 300);
        const { container } = inspect(t);
        expect(container.querySelector('[data-demolish-refusal]')).toBeNull();
        expect(control(container).getAttribute('data-demolish')).toBe('mark');
        expect(control(container).getAttribute('aria-label')).toBe('Demolish');
        await act(async () => { fireEvent.click(control(container)); });
        expect(Demolition.isMarked(t)).toBe(true);
        expect(control(container).getAttribute('data-demolish')).toBe('cancel');
        expect(control(container).getAttribute('aria-label')).toBe('Cancel demolition');
        await act(async () => { fireEvent.click(control(container)); });
        expect(Demolition.isMarked(t)).toBe(false);
        expect(control(container).getAttribute('data-demolish')).toBe('mark');
    });

    it('⭐ a Token the engine refuses shows the icon greyed with its reason, and a click marks nothing', async () => {
        const hall = placeAt('token_guild_hall', 400, 300);
        const { container } = inspect(hall);
        expect(control(container)).toBeNull();
        const greyed = container.querySelector('[data-demolish-refusal]');
        expect(greyed.getAttribute('aria-label')).toBe(Demolition.canMark(hall.id).reason);
        expect(greyed.getAttribute('aria-label')).toBe('The Guild Hall cannot be demolished.');
        expect(greyed.getAttribute('aria-disabled')).toBe('true');
        expect(greyed.querySelector('img').style.opacity).toBe('0.35');
        await act(async () => { fireEvent.click(greyed); });
        expect(Demolition.isMarked(hall)).toBe(false);
    });

    it('⭐ the card carries it in its name band and has no Demolish row at its foot', () => {
        const t = placeAt('fixture_producer', 400, 300);
        const { container } = mount(h(TokenCard, { typeId: t.typeId, instanceId: t.id, onClose: () => {} }));
        const band = container.querySelector('[data-card-block="name"]');
        expect(band.querySelector('[data-demolish="mark"]')).not.toBeNull();
        expect(container.querySelectorAll('[data-demolish]')).toHaveLength(1);
        expect(container.querySelector('[data-card-panel]').textContent).not.toContain('Demolish');
    });

    it('the foot shows nothing unless the dev layout tool is on', () => {
        const t = placeAt('fixture_producer', 400, 300);
        const { container } = mount(h(LeaveMatControl, { instanceId: t.id }));
        expect(container.querySelector('button')).toBeNull();
    });
});
