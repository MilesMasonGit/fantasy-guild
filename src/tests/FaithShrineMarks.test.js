// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import { litLine, timerLines, TIMER_KIND } from '../ui/components/board/tokenTimers.js';
import { cardLifecycle, liveCardSources } from '../ui/components/board/tokenCard.js';
import { getTokenType } from '../config/registries/tokenRegistry.js';
import { BAR } from '../ui/components/board/matMarks.js';
import { nodeWaitOf } from '../ui/components/board/nodeCountdown.js';
import { WorkBarLayer } from '../ui/components/board/WorkBarLayer.jsx';
import { clearMat, placeAt } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * A shrine's lit time on the mat and its card: the card says how long it stays lit, or that it is
 * out, as a draining wait bar; on the mat it is the hovered shrine's wait bar, violet, draining, the
 * time left on it, and nothing while it is out.
 */

const SHRINE = 'fsm_shrine';
registerTokenTypes({
    [SHRINE]: {
        id: SHRINE, name: 'Marks Shrine', tokenType: 'station', rarity: 'common', theme: 'fixture', uses: null,
        sprite: 't_shrine_forest', requiresHero: true, shrine: { maxLitMs: 60_000 },
        config: { skill: 'faith', skillRequired: 1, cycleTimeMs: 2000, xp: 0, inputs: [], outputs: [] },
        statements: [{ id: 'stm_fsm_works', keyword: KEYWORD.STATION, payload: { skill: 'faith', stationKind: 'shrine' } }]
    }
});

beforeAll(() => resetMatTuning());
beforeEach(() => {
    GameState.initNew();
    clearMat();
});
afterEach(() => cleanup());

describe('the card says how long a shrine stays lit', () => {
    it('lit: the time left, and that offerings keep it lit up to its most', () => {
        const line = litLine({ lit: true, litMs: 75_000, maxLitMs: 600_000, full: false });
        expect(line).toMatchObject({ kind: TIMER_KIND.LIT, label: 'Lit', text: '1m 15s' });
        expect(line.tip).toMatch(/^Lit: its blessing holds 1.min.15.s more; each offering a Faith hero makes keeps it lit longer, at most 10.min$/);
    });

    it('full: its hero waits until it has burned down', () => {
        expect(litLine({ lit: true, litMs: 590_000, maxLitMs: 600_000, full: true }).tip).toMatch(/full: its hero offers again once it has burned down/);
    });

    it('out: its blessing is off until an offering lights it', () => {
        expect(litLine({ lit: false, litMs: 0, maxLitMs: 600_000, full: false })).toMatchObject({ label: 'Out', text: '–', tone: 'warning' });
    });

    it('is on the Token card of a shrine, among its lifecycle lines', () => {
        const shrine = placeAt(SHRINE, 400, 400);
        shrine.shrine = { litMs: 30_000 };
        const lines = cardLifecycle(shrine, getTokenType(SHRINE), liveCardSources());
        expect(lines).toContainEqual(expect.objectContaining({ kind: TIMER_KIND.LIT, label: 'Lit', text: '30s' }));
        shrine.shrine = { litMs: 0 };
        expect(cardLifecycle(shrine, getTokenType(SHRINE), liveCardSources()))
            .toContainEqual(expect.objectContaining({ kind: TIMER_KIND.LIT, label: 'Out' }));
    });

    it('is one of the card\'s timer lines for a shrine, and only a shrine', () => {
        const shrine = placeAt(SHRINE, 400, 400);
        shrine.shrine = { litMs: 30_000 };
        expect(timerLines(shrine).map(l => l.kind)).toEqual([TIMER_KIND.LIT]);
        const other = placeAt('fixture_producer', 800, 400);
        expect(timerLines(other).map(l => l.kind)).not.toContain(TIMER_KIND.LIT);
    });
});

describe('the shrine\'s lit time on the mat, on hover', () => {
    it('is the shrine\'s wait while it is lit; nothing while it is out', () => {
        const shrine = placeAt(SHRINE, 400, 400);
        expect(nodeWaitOf(shrine)).toBeNull();
        shrine.shrine = { litMs: 30_000 };
        expect(nodeWaitOf(shrine)).toEqual({ kind: TIMER_KIND.LIT, inMs: 30_000, totalMs: 60_000 });
    });

    it('draws as a violet bar draining with the time left on it, re-read once a second', async () => {
        vi.useFakeTimers();
        try {
            const shrine = placeAt(SHRINE, 400, 400);
            shrine.shrine = { litMs: 45_000 };
            const bars = [{ tokenId: shrine.id, heroId: null, typeId: SHRINE, x: 400, y: 400, wait: true }];
            const { container } = render(React.createElement(WorkBarLayer, { bars }));
            const bar = () => container.querySelector(`[data-wait-bar="${shrine.id}"]`);
            expect(bar().closest('.gi-bar').className).toContain('gi-bar-wait');
            expect(container.querySelector(`[data-wait-time="${shrine.id}"]`).textContent).toBe('45s');
            expect(bar().getAttribute('data-wait-bar-fill')).toBe(String(Math.ceil(BAR.W * 0.75)));
            expect(container.querySelector(`[data-work-bar="${shrine.id}"]`)).toBeNull();
            shrine.shrine = { litMs: 15_000 };
            await act(async () => { vi.advanceTimersByTime(1100); });
            expect(container.querySelector(`[data-wait-time="${shrine.id}"]`).textContent).toBe('15s');
            expect(bar().getAttribute('data-wait-bar-fill')).toBe(String(Math.ceil(BAR.W * 0.25)));
            shrine.shrine = { litMs: 0 };
            await act(async () => { vi.advanceTimersByTime(1100); });
            expect(bar().getAttribute('data-wait-bar-fill')).toBe('0');
            expect(container.querySelector(`[data-wait-time="${shrine.id}"]`).textContent).toBe('');
            expect(BoardState.getTokenById(shrine.id)).toBe(shrine);
        } finally {
            vi.useRealTimers();
        }
    });
});