// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent, act } from '@testing-library/react';

const STATUS = new Map();
vi.mock('../systems/board/Flags.js', () => ({
    statusOf: (heroId) => ({ state: STATUS.get(heroId) || 'docked', instanceId: null, typeId: null, limping: false })
}));
vi.mock('../ui/components/drawer/HeroInspectionSheet.jsx', () => ({
    HeroInspectionSheet: () => React.createElement('div', { 'data-testid': 'hero-sheet' })
}));

import { GameState } from '../state/GameState.js';
import { EventBus } from '../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import { DeckDndProvider } from '../ui/dnd/DndKit.jsx';
import { BottomHeroDock } from '../ui/components/dock/BottomHeroDock.jsx';
import { DOCK_SLOT_PX } from '../ui/components/dock/dockHeroView.js';
import { addLevelUp, barLevelUpText, barBubbleText, clearAllHeroBubbles, bubblesOf, isHeroBubbleOpen, BAR_BUBBLE_FADE_MS } from '../ui/components/dock/heroBarBubbles.js';
import * as Banners from '../systems/notifications/banners.js';
import { MOMENT_TTL_MS } from '../ui/components/board/heroSpeech.js';
import { setLiveMatFit } from '../ui/components/board/MatFitContext.jsx';
import { withoutShippedPerks } from './fixtures/noPerks.js';

// A level-up to a shipped perk's level adds a perk alert; these are the level alerts alone.
withoutShippedPerks();

/**
 * The hero bar's level-up bubble: one per hero, every skill that levelled in it ("52 Mining, 30
 * Smithing"), with a magnifying glass and no counts. It stays until opened: a click brings the
 * hero's banners up, the next clears them and the bubble.
 */

const h = React.createElement;
const hero = (id, name) => ({ id, name, spriteId: 'hn_recruit_por', hp: { current: 100, max: 100 }, status: 'idle', equipment: {} });

function mount(props = {}) {
    return render(
        h(DeckDndProvider, null, h(BottomHeroDock, { selectedHeroId: null, ...props }))
    );
}

const figure = (view, id) => view.container.querySelector(`[data-dock-hero="${id}"]`);
const bubble = (view, id) => view.container.querySelector(`[data-bar-bubbles="${id}"] [data-bar-bubble]`);
const bubbles = (view, id) =>
    [...view.container.querySelectorAll(`[data-bar-bubbles="${id}"] [data-bar-bubble] [data-bar-bubble-text]`)].map(n => n.textContent);
const level = (heroId, skillName, oldLevel, newLevel) =>
    act(() => { EventBus.publish(ENGINE_EVENTS.HERO_LEVELED, { heroId, heroName: heroId, skillId: skillName.toLowerCase(), skillName, oldLevel, newLevel }); });
const knockout = (id) => ({ kind: 'knockout', parts: { heroes: [id], lost: [] }, subjects: [{ type: 'hero', id }] });

beforeEach(() => {
    vi.useFakeTimers();
    STATUS.clear();
    clearAllHeroBubbles();
    Banners.reset();
    GameState.initNew();
    GameState.state.heroes = [hero('h1', 'Aldric'), hero('h2', 'Brenna')];
    setLiveMatFit(1);
});
afterEach(() => { cleanup(); Banners.reset(); vi.useRealTimers(); vi.clearAllMocks(); });

describe('level-up wording on the bar', () => {
    it('reads [level] [skill], the level the skill reached, one entry per skill, stacked into one line', () => {
        let list = addLevelUp([], { skillName: 'Mining', oldLevel: 24, newLevel: 25 });
        expect(list.map(b => b.text)).toEqual(['25 Mining']);
        list = addLevelUp(list, { skillName: 'Mining', oldLevel: 25, newLevel: 26 });
        expect(list.map(b => b.text)).toEqual(['26 Mining']);
        expect(barLevelUpText('Stealth', 50)).toBe('50 Stealth');
        list = addLevelUp(list, { skillName: 'Forestry', oldLevel: 3, newLevel: 4 });
        list = addLevelUp(list, { skillName: 'Mining', oldLevel: 26, newLevel: 29 });
        expect(list.map(b => b.text)).toEqual(['4 Forestry', '29 Mining']);
        expect(barBubbleText(list)).toBe('4 Forestry, 29 Mining');
    });
});

describe('the hero bar level-up bubble', () => {
    it('appears over the hero who levelled, and only that hero', () => {
        const view = mount();
        level('h1', 'Mining', 24, 25);
        expect(bubbles(view, 'h1')).toEqual(['25 Mining']);
        expect(bubbles(view, 'h2')).toEqual([]);
    });

    it('persists across ticks long after the mat bubble would have gone', async () => {
        const view = mount();
        level('h1', 'Mining', 24, 25);
        for (let i = 0; i < 20; i++) {
            await act(async () => {
                vi.advanceTimersByTime(MOMENT_TTL_MS * 10);
                EventBus.publish(ENGINE_EVENTS.HEROES_UPDATED, {});
                await Promise.resolve();
            });
        }
        expect(bubbles(view, 'h1')).toEqual(['25 Mining']);
    });

    it('several level-ups stack into one bubble, a skill\'s newest level once', () => {
        const view = mount();
        for (let l = 21; l <= 25; l++) level('h1', 'Mining', l - 1, l);
        level('h1', 'Smithing', 29, 30);
        expect(view.container.querySelectorAll('[data-bar-bubbles="h1"] [data-bar-bubble]')).toHaveLength(1);
        expect(bubbles(view, 'h1')).toEqual(['25 Mining, 30 Smithing']);
    });

    it('carries a magnifying glass drawn in whole pixels, and no counts of what was unlocked', () => {
        const view = mount();
        for (let l = 2; l <= 50; l++) level('h1', 'Melee', l - 1, l);
        const b = bubble(view, 'h1');
        expect(b.querySelector('[data-bar-bubble-glass] [data-pixel-glass]')).not.toBeNull();
        expect(b.textContent).toBe('50 Melee');
        expect([...b.querySelectorAll('[data-bubble-num]')].map(n => n.textContent)).toEqual(['50']);
    });

    it('stays until opened: clicking the hero opens the hero and leaves the bubble', () => {
        const onOpenHero = vi.fn();
        const view = mount({ onOpenHero });
        level('h1', 'Mining', 24, 25);
        fireEvent.click(figure(view, 'h1'));
        fireEvent.contextMenu(figure(view, 'h1'));
        expect(onOpenHero).toHaveBeenCalledWith('h1');
        act(() => { vi.advanceTimersByTime(BAR_BUBBLE_FADE_MS * 10); });
        expect(bubbles(view, 'h1')).toEqual(['25 Mining']);
    });

    it('a click brings up that hero\'s banners and keeps them up; the next clears them and the bubble', () => {
        const onOpenHero = vi.fn();
        const view = mount({ onOpenHero });
        level('h1', 'Mining', 24, 25);
        Banners.push(knockout('h1'));
        Banners.push(knockout('h2'));
        act(() => { vi.advanceTimersByTime(Banners.UP_MS); });
        expect(Banners.getView().heroes.size).toBe(0);

        fireEvent.click(bubble(view, 'h1'));
        expect(Banners.getView().heroes.get('h1')).toHaveLength(1);
        expect(Banners.getView().heroes.has('h2')).toBe(false);
        expect(isHeroBubbleOpen('h1')).toBe(true);
        expect(bubble(view, 'h1').getAttribute('data-bar-bubble-open')).toBe('true');
        act(() => { vi.advanceTimersByTime(Banners.UP_MS * 10); });
        expect(Banners.getView().heroes.get('h1')).toHaveLength(1);

        fireEvent.click(bubble(view, 'h1'));
        expect(Banners.heroBanners('h1')).toEqual([]);
        expect(Banners.heroBanners('h2')).toHaveLength(1);
        expect(bubble(view, 'h1').getAttribute('data-bar-bubble-fading')).toBe('true');
        act(() => { vi.advanceTimersByTime(BAR_BUBBLE_FADE_MS + 10); });
        expect(bubbles(view, 'h1')).toEqual([]);
        expect(isHeroBubbleOpen('h1')).toBe(false);
        expect(onOpenHero).not.toHaveBeenCalled();
    });

    it('with nothing to bring up, the first click clears it', () => {
        const view = mount();
        level('h1', 'Mining', 24, 25);
        fireEvent.click(bubble(view, 'h1'));
        act(() => { vi.advanceTimersByTime(BAR_BUBBLE_FADE_MS + 10); });
        expect(bubblesOf('h1')).toEqual([]);
    });

    it('a new or loaded game empties them; a dev time-skip does not', () => {
        const view = mount();
        level('h1', 'Mining', 24, 25);
        act(() => { EventBus.publish(ENGINE_EVENTS.GAME_RESET, { reason: 'dev_time_skip' }); });
        expect(bubbles(view, 'h1')).toEqual(['25 Mining']);
        act(() => { EventBus.publish(ENGINE_EVENTS.GAME_RESET, { reason: 'load' }); });
        expect(bubbles(view, 'h1')).toEqual([]);
    });

    it('travelling to another Region keeps them: the heroes are the same guild', () => {
        const view = mount();
        level('h1', 'Mining', 24, 25);
        act(() => { EventBus.publish(ENGINE_EVENTS.GAME_RESET, { reason: 'travel' }); });
        expect(bubbles(view, 'h1')).toEqual(['25 Mining']);
    });
});

describe('the bar is laid out for eight heroes', () => {
    it('has no backdrop and no line', () => {
        const view = mount();
        const dock = view.container.querySelector('[data-bottom-hero-dock]');
        expect(dock.className.split(' ').filter(c => c.startsWith('bg-'))).toEqual([]);
        expect(dock.className).not.toContain('border');
    });

    it('gives every hero the same slot, and keeps each hero\'s bubbles inside it', () => {
        GameState.state.heroes = Array.from({ length: 8 }, (_, i) => hero(`h${i + 1}`, `Hero ${i + 1}`));
        const view = mount();
        const slots = [...view.container.querySelectorAll('[data-dock-slot]')];
        expect(slots).toHaveLength(8);
        for (const s of slots) expect(s.style.flex).toBe(`0 1 ${DOCK_SLOT_PX}px`);
        // Eight full slots fit the 1600 px window the draw bench uses, beside the nav (150 px)
        // and the notification strip (28 px), with the bar's own padding.
        expect(DOCK_SLOT_PX * 8).toBeLessThanOrEqual(1600 - 150 - 28 - 16);
        level('h3', 'Mining', 24, 25);
        const stack = view.container.querySelector('[data-bar-bubbles="h3"]');
        // Never wider than the hero's own slot, so neighbours' bubbles cannot overlap.
        expect(stack.style.maxWidth).toBe('100%');
        expect(figure(view, 'h3').contains(stack)).toBe(true);
    });
});
