// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import { EventBus } from '../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Flags from '../systems/board/Flags.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { HeroBubbleLayer } from '../ui/components/board/HeroBubbleLayer.jsx';
import {
    raiseBubble, dismissBubble, bubblesOf, hasBubble, recheck, rebuild, registerRebuild, clearBubbles, needsAbout
} from '../ui/components/board/speechBubbles.js';
import { addMoment, stackOf, MAX_BUBBLES, MOMENT_TTL_MS } from '../ui/components/board/heroSpeech.js';
import { SPEECH_TONE } from '../ui/components/board/speechTone.js';
import { placeAt, clearMat } from './fixtures/mat.js';

/**
 * Two kinds of message: a moment goes by itself; a waiting speech bubble stays until hovered,
 * clicked or no longer needed, is never pushed out by a moment, and is rebuilt on a load from the
 * game's state where its need still stands. Gear that broke raises none.
 */

const h = React.createElement;
const AXE = 'sb_axe';
const SWORD = 'sb_sword';
registerItems({
    [AXE]: { id: AXE, name: 'Test Brittle Axe', type: 'tool', equipSlot: 'hand', stackable: true, sprite: 'i_woodaxe_copper', tool: { kind: 'woodaxe', tier: 1 }, breakChance: 25 },
    [SWORD]: { id: SWORD, name: 'Test Brittle Sword', type: 'weapon', equipSlot: 'hand', stackable: true, sprite: 'i_longsword_copper', styles: ['melee'], damage: 2, breakChance: 1 }
});
registerTokenTypes({
    sb_axe_oak: {
        id: 'sb_axe_oak', name: 'Test Axe Oak', tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: null,
        sprite: 's_nature', requiresHero: true, needsTool: { kind: 'woodaxe', minTier: 1 },
        config: { skill: 'forestry', skillRequired: 1, cycleTimeMs: 500, xp: 1, inputs: [], outputs: [{ itemId: 'item_oak_wood', chance: 100, minQty: 1, maxQty: 1 }] }
    }
});

const TEST_EVENT = 'test:speech_bubbles_check';

const heroRecord = (id) => ({
    id, name: id, status: 'idle', hp: { current: 10, max: 10 }, equipment: [null, null],
    skills: { forestry: { level: 10, xp: 0 } }
});
beforeAll(() => Flags.init());
afterAll(() => Flags.teardown());
beforeEach(() => {
    vi.useFakeTimers();
    GameState.initNew();
    clearMat();
    clearBubbles();
    GameState.state.heroes = ['kira', 'bram'].map(heroRecord);
});
afterEach(() => {
    cleanup();
    clearBubbles();
    vi.useRealTimers();
});

describe('the waiting bubble store', () => {
    it('stays until its need is met, asked again only on the events it names', () => {
        let need = true;
        expect(raiseBubble('kira', { key: 'k', text: 'Help', holds: () => need, checkOn: [TEST_EVENT] })).toBe(true);
        expect(bubblesOf('kira').map(b => b.text)).toEqual(['Help']);
        vi.advanceTimersByTime(60 * 60 * 1000);
        expect(bubblesOf('kira').map(b => b.text)).toEqual(['Help']);
        need = false;
        // Nothing polls: the need is met but nobody has said so yet.
        expect(hasBubble('kira', 'k')).toBe(true);
        EventBus.publish('test:some_other_event', {});
        expect(hasBubble('kira', 'k')).toBe(true);
        EventBus.publish(TEST_EVENT, {});
        expect(hasBubble('kira', 'k')).toBe(false);
        expect(bubblesOf('kira')).toEqual([]);
    });

    it('is not raised when its need is already met', () => {
        expect(raiseBubble('kira', { key: 'k', text: 'Help', holds: () => false })).toBe(false);
        expect(bubblesOf('kira')).toEqual([]);
    });

    it('a dismissed bubble is no longer drawn, but still watched; a rebuild leaves it dismissed; met, it is forgotten', () => {
        let need = true;
        const spec = { key: 'k', text: 'Help', holds: () => need, checkOn: [TEST_EVENT] };
        raiseBubble('kira', spec);
        dismissBubble('kira', 'k');
        expect(bubblesOf('kira')).toEqual([]);
        expect(hasBubble('kira', 'k')).toBe(true);
        const off = registerRebuild((raise) => raise('kira', spec));
        rebuild();
        expect(bubblesOf('kira')).toEqual([]);
        need = false;
        recheck();
        expect(hasBubble('kira', 'k')).toBe(false);
        // The same need met with again, later, is news again.
        need = true;
        rebuild();
        expect(bubblesOf('kira').map(b => b.text)).toEqual(['Help']);
        off();
    });

    it('raised again live, a dismissed bubble shows again', () => {
        const spec = { key: 'k', text: 'Help', holds: () => true };
        raiseBubble('kira', spec);
        dismissBubble('kira', 'k');
        raiseBubble('kira', { ...spec, text: 'Help again' });
        expect(bubblesOf('kira').map(b => b.text)).toEqual(['Help again']);
    });
});

describe('the stack: never more than three, a waiting bubble never gives way to a moment', () => {
    const waiting = (n) => Array.from({ length: n }, (_, i) => ({ key: `w${i}`, text: `W${i}`, at: 100 + i }));
    const moments = (n) => {
        let list = [];
        for (let i = 0; i < n; i++) list = addMoment(list, { key: `m${i}`, text: `M${i}` }, 200 + i);
        return list;
    };

    it('moments fill only the rows the waiting bubbles leave, newest first, all in the order said', () => {
        const stack = stackOf(moments(3), 300, waiting(2));
        expect(stack).toHaveLength(MAX_BUBBLES);
        expect(stack.map(b => b.text)).toEqual(['W0', 'W1', 'M2']);
        expect(stack.map(b => b.kind)).toEqual(['waiting', 'waiting', 'moment']);
    });

    it('three waiting bubbles leave no room for a moment', () => {
        expect(stackOf(moments(2), 300, waiting(3)).map(b => b.text)).toEqual(['W0', 'W1', 'W2']);
    });

    it('past three waiting bubbles, the oldest waiting one gives way', () => {
        expect(stackOf([], 300, waiting(4)).map(b => b.text)).toEqual(['W1', 'W2', 'W3']);
    });

    it('a moment said before a waiting bubble sits above it', () => {
        const list = addMoment([], { key: 'm', text: 'M' }, 50);
        expect(stackOf(list, 60, waiting(1)).map(b => b.text)).toEqual(['M', 'W0']);
    });
});

describe('a waiting bubble over the hero', () => {
    const busy = [
        { heroId: 'kira', state: 'working', x: 300, y: 500, moving: false, tokenId: null, jobId: 'job_k', alert: null },
        { heroId: 'bram', state: 'working', x: 700, y: 500, moving: false, tokenId: null, jobId: 'job_b', alert: null }
    ];
    const stack = (container, id) => [...container.querySelectorAll(`[data-hero-bubble-stack="${id}"] [data-hero-bubble]`)]
        .map(n => ({ text: n.textContent, kind: n.getAttribute('data-hero-bubble-kind'), tone: n.getAttribute('data-speech-tone') }));
    const mount = () => {
        const view = render(h(HeroBubbleLayer, { heroes: busy }));
        act(() => { vi.advanceTimersByTime(10); });
        return view;
    };
    let need = true;
    const ask = (heroId = 'kira') => act(() => {
        need = true;
        raiseBubble(heroId, { key: 'needs:x', text: 'Needs Coal', tone: SPEECH_TONE.ATTENTION, holds: () => need, checkOn: [TEST_EVENT] });
    });

    it('stays long after a moment would have gone, in its own tone', () => {
        const { container } = mount();
        ask();
        expect(stack(container, 'kira')).toEqual([{ text: 'Needs Coal', kind: 'waiting', tone: SPEECH_TONE.ATTENTION }]);
        act(() => { vi.advanceTimersByTime(MOMENT_TTL_MS * 4); });
        expect(stack(container, 'kira').map(b => b.text)).toEqual(['Needs Coal']);
    });

    it('hovering it dismisses it, while the need stands', () => {
        const { container } = mount();
        ask();
        fireEvent.pointerEnter(container.querySelector('[data-hero-bubble="needs:x"]'));
        expect(stack(container, 'kira')).toEqual([]);
        expect(hasBubble('kira', 'needs:x')).toBe(true);
    });

    it('clicking it dismisses it too', () => {
        const { container } = mount();
        ask();
        fireEvent.click(container.querySelector('[data-hero-bubble="needs:x"]'));
        expect(stack(container, 'kira')).toEqual([]);
    });

    it('a waiting bubble takes the pointer', () => {
        const { container } = mount();
        ask();
        expect(container.querySelector('[data-hero-bubble="needs:x"]').className).toContain('pointer-events-auto');
    });

    it('clears itself once its need is met', () => {
        const { container } = mount();
        ask();
        act(() => { need = false; EventBus.publish(TEST_EVENT, {}); });
        expect(stack(container, 'kira')).toEqual([]);
        expect(hasBubble('kira', 'needs:x')).toBe(false);
    });
});

describe('rebuilt on a load, not saved', () => {
    const working = [{ heroId: 'kira', state: 'walking', x: 300, y: 500, moving: false, tokenId: null, jobId: null, alert: null }];
    const texts = (container) => [...container.querySelectorAll('[data-hero-bubble-stack="kira"] [data-hero-bubble]')].map(n => n.textContent);
    let stands = false;
    let off = null;
    beforeEach(() => {
        stands = false;
        off = registerRebuild((raise) => raise('kira', { key: 'needs:y', text: 'Needs Ore', holds: () => stands }));
    });
    afterEach(() => off?.());

    it('a load forgets the game before and rebuilds; a catch-up keeps a dismissed bubble dismissed', () => {
        const { container } = render(h(HeroBubbleLayer, { heroes: working }));
        act(() => { vi.advanceTimersByTime(10); });
        expect(texts(container)).toEqual([]);
        stands = true;
        act(() => { EventBus.publish(ENGINE_EVENTS.GAME_RESET, { reason: 'load' }); });
        expect(texts(container)).toEqual(['Needs Ore']);
        act(() => { dismissBubble('kira', 'needs:y'); });
        act(() => { EventBus.publish(ENGINE_EVENTS.GAME_RESET, { reason: 'catch_up' }); });
        expect(texts(container)).toEqual([]);
        act(() => { EventBus.publish(ENGINE_EVENTS.GAME_RESET, { reason: 'load' }); });
        expect(texts(container)).toEqual(['Needs Ore']);
    });

    it('nothing of the bubbles is written into the save', () => {
        stands = true;
        render(h(HeroBubbleLayer, { heroes: working }));
        act(() => { vi.advanceTimersByTime(10); });
        expect(hasBubble('kira', 'needs:y')).toBe(true);
        expect(JSON.stringify(GameState.state)).not.toContain('Needs Ore');
    });
});

describe('gear that broke says nothing over the hero', () => {
    it('a broken tool or weapon raises no bubble, live or on a load; the Token says what it needs', () => {
        const oak = placeAt('sb_axe_oak', 600, 600);
        BoardState.setFlag('kira', { x: oak.x, y: oak.y, pinnedTo: oak.id, plantedAt: 1 });
        const { container } = render(h(HeroBubbleLayer, { heroes: [{ heroId: 'kira', state: 'walking', x: 300, y: 500, moving: false, tokenId: null, jobId: null, alert: null }] }));
        act(() => { vi.advanceTimersByTime(10); });
        act(() => {
            EventBus.publish(BOARD_EVENTS.GEAR_BROKE, { heroId: 'kira', itemId: AXE, use: 'work', instanceId: oak.id });
            EventBus.publish(BOARD_EVENTS.GEAR_BROKE, { heroId: 'bram', itemId: SWORD, use: 'fight' });
        });
        act(() => { EventBus.publish(ENGINE_EVENTS.GAME_RESET, { reason: 'load' }); });
        expect(container.querySelector('[data-hero-bubble]')).toBeNull();
        expect(bubblesOf('kira')).toEqual([]);
        expect(needsAbout(oak.id)).toEqual([]);
    });
});
