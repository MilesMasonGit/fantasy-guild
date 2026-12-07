// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS, ALERT } from '../systems/board/boardEvents.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { registerTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { CalloutLayer } from '../ui/components/board/CalloutLayer.jsx';
import { TokenBubbles } from '../ui/components/board/TokenBubbles.jsx';
import { clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));

/**
 * ⭐ A Stump stopped for want of its seedling says so in its own reason bubble, at rest, gold (the
 * guild may make one), until it can grow: no callout over it, and none repeated. One waiting for
 * its Forest says so in red (a Forest must be placed).
 */

registerTokenTypes({
    cf_stump: { id: 'cf_stump', name: 'CF Stump', tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature', grows: { into: 'cf_stump', afterMs: 1000 } }
});

const h = React.createElement;

beforeEach(() => {
    vi.useFakeTimers();
    GameState.initNew();
    InventoryManager.init();
    clearMat();
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    clearMat();
});

function stump() {
    const t = BoardState.createTokenInstance('cf_stump', tokenStartingUses('cf_stump'));
    return BoardState.addToken(t, 800, 500);
}
const say = (id, alert, needs) => act(() => {
    EventBus.publish(BOARD_EVENTS.GROWTH_ALERT_CHANGED, { instanceId: id, alert, needs });
});

describe('⭐ "Needs Oak Seedling" over a stopped Stump', () => {
    const mount = (s) => render(h('div', null,
        h(CalloutLayer),
        h(TokenBubbles, { instanceId: s.id, token: { typeId: s.typeId, instanceId: s.id, heroId: null, alert: null } })));

    it('said in its gold reason bubble while it stands, never as a callout', () => {
        const s = stump();
        const { container } = mount(s);
        say(s.id, ALERT.GROW_NEEDS_ITEM, ['item_oak_seedling']);
        expect(container.querySelector('[data-callout]')).toBeNull();
        const reason = container.querySelector('[data-problem-mark]');
        expect(reason.textContent).toBe('Needs Oak Seedling');
        expect(reason.getAttribute('data-speech-tone')).toBe('attention');
        // Still there long after, said once, not again and again.
        act(() => { vi.advanceTimersByTime(30000); });
        say(s.id, ALERT.GROW_NEEDS_ITEM, ['item_oak_seedling']);
        expect(container.querySelector('[data-callout]')).toBeNull();
        expect(container.querySelectorAll('[data-problem-mark]')).toHaveLength(1);
        say(s.id, null, []);
        expect(container.querySelector('[data-problem-mark]')).toBeNull();
    });

    it('a Stump waiting for its Forest: red, and no callout either', () => {
        const s = stump();
        const { container } = mount(s);
        say(s.id, ALERT.GROW_NEEDS_NEARBY, ['token_oak_forest']);
        expect(container.querySelector('[data-callout]')).toBeNull();
        expect(container.querySelector('[data-problem-mark]').getAttribute('data-speech-tone')).toBe('cant');
    });
});
