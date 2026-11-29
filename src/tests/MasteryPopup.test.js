// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Studies from '../systems/board/Studies.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { registerTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { registerMasteryLadder, resetMasteryLadder } from '../config/registries/masteryLadderRegistry.js';
import { CALLOUT_MS } from '../ui/components/board/callouts.js';
import { CalloutLayer } from '../ui/components/board/CalloutLayer.jsx';
import { clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));

/**
 * After each study a popup over the studied Token (never the Laboratory) says what its kind gained:
 * "+3 Oak mastery", once a study, in a theft's callout.
 */

const OAK = 'fixture_mp_oak';
const LAB = 'fixture_mp_lab';
registerTokenTypes({
    [OAK]: { id: OAK, name: 'MP Oak', tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature', config: { skill: 'forestry', skillRequired: 1 } },
    [LAB]: { id: LAB, name: 'MP Lab', tokenType: 'station', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature', config: { skill: 'science' } }
});

const h = React.createElement;

beforeEach(() => {
    vi.useFakeTimers();
    GameState.initNew();
    InventoryManager.init();
    clearMat();
    registerMasteryLadder({ curve: { firstLevelXp: 10, stepPct: 0, xpPerStudy: 3 }, ladder: [] });
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    clearMat();
    resetMasteryLadder();
});

const place = (typeId, x, y) => BoardState.addToken(BoardState.createTokenInstance(typeId, tokenStartingUses(typeId)), x, y);

describe('⭐ a study says its mastery over the Token studied', () => {
    it('one popup a study, over the studied Token, in the kind\'s words', () => {
        const oak = place(OAK, 800, 500);
        const lab = place(LAB, 1100, 500);
        const heard = [];
        const off = EventBus.subscribe(BOARD_EVENTS.STUDIED, (p) => heard.push(p));
        const { container } = render(h(CalloutLayer));

        act(() => { Studies.land(lab, { nodeId: oak.id, kind: OAK }); });
        off();
        expect(heard).toHaveLength(1);
        const bubbles = [...container.querySelectorAll('[data-callout]')];
        expect(bubbles.map(b => b.textContent)).toEqual(['+3 MP Oak mastery']);
        expect(bubbles[0].closest('[data-callout-group]').getAttribute('data-callout-group')).toBe(`t:${oak.id}`);

        act(() => { vi.advanceTimersByTime(CALLOUT_MS + 10); });
        expect(container.querySelector('[data-callout]')).toBeNull();
    });

    it('a second study says it again; a study of a Token gone from the mat says nothing', () => {
        const oak = place(OAK, 800, 500);
        const lab = place(LAB, 1100, 500);
        const { container } = render(h(CalloutLayer));
        act(() => { Studies.land(lab, { nodeId: oak.id, kind: OAK }); });
        act(() => { Studies.land(lab, { nodeId: oak.id, kind: OAK }); });
        expect(container.querySelectorAll('[data-callout]')).toHaveLength(2);

        act(() => { vi.advanceTimersByTime(CALLOUT_MS + 10); });
        act(() => { Studies.land(lab, { nodeId: 'gone', kind: OAK }); });
        expect(container.querySelector('[data-callout]')).toBeNull();
    });
});
