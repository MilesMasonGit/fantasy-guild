// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS, ALERT } from '../systems/board/boardEvents.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { HeroBubbleLayer } from '../ui/components/board/HeroBubbleLayer.jsx';
import { CalloutLayer } from '../ui/components/board/CalloutLayer.jsx';
import { TokenBubbles } from '../ui/components/board/TokenBubbles.jsx';
import { standsAt, hasNoTask, heroLinesOf, IDLE_KEY, momentText } from '../ui/components/board/heroSpeech.js';
import { raiseBubble, clearBubbles, needsAbout } from '../ui/components/board/speechBubbles.js';
import { raiseNeedsItem } from '../ui/components/board/heroNeeds.js';
import { SPEECH_TONE } from '../ui/components/board/speechTone.js';
import { tokenOutline } from '../ui/components/board/spriteOutline.js';
import * as callouts from '../ui/components/board/callouts.js';
import { placeAt, clearMat } from './fixtures/mat.js';
import * as BoardState from '../systems/board/BoardState.js';
import en from '../i18n/en.json';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));

/**
 * ⭐ Brief 1160 P2 (owner 2026-12-06): a stopped Token says why in one reason bubble at rest, gold
 * for waiting (clears by itself), red for can't (only the player can clear it). While a hero
 * stands at it, the Token speaks for both; the hero says it only away from it. A hero with no
 * task wears a gold "Idle" bubble at rest. The wordless "!", the red alert outline, the hero's
 * "needs a job" mark and line, and the repeating "Needs Pickaxe" callout are gone.
 */

registerItems({
    rb_worm: { id: 'rb_worm', name: 'RB Worm', type: 'resource', category: 'bait' }
});

const h = React.createElement;
const hero = (id, extra = {}) => ({ heroId: id, state: 'idle', x: 300, y: 500, moving: false, tokenId: null, jobId: null, ...extra });
const linesOf = (container, id) => [...container.querySelectorAll(`[data-hero-bubble-stack="${id}"] [data-hero-bubble]`)]
    .map(n => ({ text: n.textContent, kind: n.getAttribute('data-hero-bubble-kind'), tone: n.getAttribute('data-speech-tone') }));

beforeEach(() => {
    vi.useFakeTimers();
    GameState.initNew();
    clearMat();
    clearBubbles();
    GameState.state.heroes = ['kira', 'bram'].map(id => ({ id, name: id, status: 'idle', skills: {}, equipment: {}, hp: { current: 100, max: 100 } }));
});
afterEach(() => {
    cleanup();
    clearBubbles();
    vi.useRealTimers();
});

describe('which Token a hero stands at, and who has no task (pure)', () => {
    it('the Token worked, or idle by the Token the order names (strolling too); nothing walking, at a spot or at home', () => {
        expect(standsAt(hero('a', { state: 'working', tokenId: 't1', jobId: 't1' }))).toBe('t1');
        expect(standsAt(hero('a', { jobId: 't2' }))).toBe('t2');
        expect(standsAt(hero('a', { state: 'walking', jobId: 't2' }))).toBeNull();
        expect(standsAt(hero('a', { jobId: 't2', moving: true }))).toBe('t2');
        expect(standsAt(hero('a'))).toBeNull();
        expect(standsAt(hero('a', { state: 'docked' }))).toBeNull();
    });

    it('⭐ no task: at home, at a spot, a job gone; never by an ordered Token, walking or healing', () => {
        expect(hasNoTask(hero('a', { state: 'docked' }))).toBe(true);
        expect(hasNoTask(hero('a'))).toBe(true);
        expect(hasNoTask(hero('a', { jobId: 't1' }))).toBe(false);
        expect(hasNoTask(hero('a', { state: 'working', tokenId: 't1', jobId: 't1' }))).toBe(false);
        expect(hasNoTask(hero('a', { state: 'walking' }))).toBe(false);
        expect(hasNoTask(hero('a', { state: 'returning' }))).toBe(false);
        expect(hasNoTask(hero('a', { state: 'docked', wounded: true }))).toBe(false);
        // Strolling at a spot is still no task: the bubble does not blink with each stroll.
        expect(hasNoTask(hero('a', { moving: true }))).toBe(true);
    });

    it('⭐ a need about the Token the hero stands at is dropped from their lines; others stay', () => {
        const waiting = [
            { key: 'needs:coal', text: 'Needs Coal', at: 1, about: 't1' },
            { key: 'gearBroke', text: 'My Axe broke!', at: 2, about: 't9' },
            { key: 'recovered', text: 'Recovered, ready to work!', at: 3, about: null }
        ];
        const at = heroLinesOf(hero('a', { state: 'working', tokenId: 't1', jobId: 't1' }), [], 10, waiting, 'Idle');
        expect(at.map(l => l.text)).toEqual(['My Axe broke!', 'Recovered, ready to work!']);
        const away = heroLinesOf(hero('a', { state: 'walking', jobId: 't1' }), [], 10, waiting, 'Idle');
        expect(away.map(l => l.text)).toEqual(['Needs Coal', 'My Axe broke!', 'Recovered, ready to work!']);
    });

    it('⭐ "Idle" in gold, nearest the head, for a hero with no task', () => {
        const lines = heroLinesOf(hero('a', { state: 'docked' }), [], 10, [], 'Idle');
        expect(lines).toEqual([{ id: IDLE_KEY, text: 'Idle', kind: 'idle', at: Infinity, tone: SPEECH_TONE.ATTENTION }]);
        expect(heroLinesOf(hero('a', { jobId: 't1' }), [], 10, [], 'Idle')).toEqual([]);
    });

    it('⭐ the old "needs a job" words are gone', () => {
        expect(momentText.needsJob).toBeUndefined();
        expect(en.heroSpeech.needsJob).toBeUndefined();
        expect(en.orders.needsJob).toBeUndefined();
        expect(en.orders.idle).toBe('Idle');
    });
});

describe('⭐ the hero on the mat', () => {
    it('a hero with no task wears a gold "Idle" bubble at rest, and it stays', () => {
        const { container } = render(h(HeroBubbleLayer, { heroes: [hero('kira', { state: 'docked' }), hero('bram', { state: 'working', tokenId: 'x', jobId: 'x' })] }));
        act(() => { vi.advanceTimersByTime(10); });
        expect(linesOf(container, 'kira')).toEqual([{ text: 'Idle', kind: 'idle', tone: SPEECH_TONE.ATTENTION }]);
        expect(linesOf(container, 'bram')).toEqual([]);
        act(() => { vi.advanceTimersByTime(60000); });
        expect(linesOf(container, 'kira').map(l => l.text)).toEqual(['Idle']);
        // It takes no pointer: hovering never dismisses it.
        expect(container.querySelector('[data-hero-bubble-kind="idle"]').className).not.toContain('pointer-events-auto');
    });

    it('a job gone for good: "Idle", never "I need a job."', () => {
        const { container, rerender } = render(h(HeroBubbleLayer, { heroes: [hero('kira', { state: 'working', tokenId: 'x', jobId: 'x' })] }));
        act(() => { vi.advanceTimersByTime(10); });
        // The ordered Token gone for good: the order becomes a spot marked needing a job.
        BoardState.setFlag('kira', { x: 300, y: 500, spot: true, needsJob: true, plantedAt: 1 });
        rerender(h(HeroBubbleLayer, { heroes: [hero('kira', { needsJob: true })] }));
        expect(linesOf(container, 'kira').map(l => l.text)).toEqual(['Idle']);
        expect(container.textContent).not.toContain('I need a job.');
    });

    it('⭐ standing at the Token it is about, the hero says nothing of its need; away, they say it', () => {
        const station = placeAt('fixture_consumer', 800, 500);
        const at = hero('kira', { state: 'working', tokenId: station.id, jobId: station.id });
        const { container, rerender } = render(h(HeroBubbleLayer, { heroes: [at] }));
        act(() => { vi.advanceTimersByTime(10); });
        act(() => { raiseNeedsItem('kira', 'fixture_oak_wood', { about: station.id }); });
        expect(linesOf(container, 'kira')).toEqual([]);
        rerender(h(HeroBubbleLayer, { heroes: [{ ...at, state: 'walking', tokenId: null }] }));
        expect(linesOf(container, 'kira')).toEqual([{ text: 'Needs Fixture Oak Wood', kind: 'waiting', tone: SPEECH_TONE.ATTENTION }]);
    });
});

describe('⭐ the Token speaks for both', () => {
    const token = (t, alert = null, heroId = null) => ({ typeId: t.typeId, instanceId: t.id, heroId, alert });

    it('bait a hero must carry: the water says it, red until the hero carries it', () => {
        const water = placeAt('fixture_producer', 800, 500);
        const { container } = render(h(TokenBubbles, { instanceId: water.id, token: token(water) }));
        act(() => { raiseNeedsItem('kira', 'rb_worm', { carried: true, leftFrom: water.id }); });
        const reason = container.querySelector('[data-token-speech] [data-problem-mark]');
        expect(reason.textContent).toBe('Needs RB Worm');
        expect(reason.getAttribute('data-problem-mark')).toBe(ALERT.NO_BAIT);
        expect(reason.getAttribute('data-speech-tone')).toBe(SPEECH_TONE.CANT);
        expect(needsAbout(water.id)).toHaveLength(1);
    });

    it('⭐ one bubble, the worst: a hero’s red need beats the engine’s gold alert', () => {
        const station = placeAt('fixture_consumer', 800, 500);
        const { container } = render(h(TokenBubbles, { instanceId: station.id, token: token(station, ALERT.INPUTS, 'kira') }));
        expect(container.querySelector('[data-problem-mark]').getAttribute('data-speech-tone')).toBe(SPEECH_TONE.ATTENTION);
        act(() => {
            raiseBubble('bram', { key: 'needs:level', text: 'Needs Fishing 40', tone: SPEECH_TONE.CANT, about: station.id, reason: ALERT.FISH_LEVEL, holds: () => true });
        });
        const marks = container.querySelectorAll('[data-problem-mark]');
        expect(marks).toHaveLength(1);
        expect(marks[0].textContent).toBe('Needs Fishing 40');
        expect(marks[0].getAttribute('data-speech-tone')).toBe(SPEECH_TONE.CANT);
    });
});

describe('⭐ what is gone', () => {
    it('the repeating "Needs Pickaxe" callout: the engine says it every second, the mat never pops it', () => {
        const vein = placeAt('fixture_producer', 800, 500);
        const { container } = render(h(CalloutLayer));
        for (let i = 0; i < 30; i++) {
            act(() => {
                EventBus.publish(BOARD_EVENTS.TOOL_NEEDED, { instanceId: vein.id, heroId: 'kira', kind: 'pickaxe', minTier: 1 });
                vi.advanceTimersByTime(1000);
            });
            expect(container.querySelector('[data-callout]')).toBeNull();
        }
        expect(callouts.TOOL_CALLOUT_GAP_MS).toBeUndefined();
        expect(callouts.calloutText.needsTool).toBeUndefined();
    });

    it('the red alert outline: a Token in alert draws no outline of its own', () => {
        expect(tokenOutline({ alert: true })).toBeNull();
        expect(tokenOutline({ hovered: true, alert: true })).toBe('hover');
    });
});
