// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as StationRecipe from '../systems/board/StationRecipe.js';
import * as WorkCheck from '../systems/board/WorkCheck.js';
import { getTokenType } from '../config/registries/tokenRegistry.js';
import { getSkill } from '../config/registries/skillRegistry.js';
import { setHintTarget, requirementOf, requirementWords, marksFor, barMarkOf, BAR_REST_MS } from '../ui/components/board/dragHints.js';
import { HeroBarMark, HeroDragMarks, MARK_SCREEN_PX } from '../ui/components/board/DragMarks.jsx';
import { AimedLabel } from '../ui/components/board/OrderDragLine.jsx';
import { placeAt, clearMat } from './fixtures/mat.js';

/**
 * ⭐ Drag requirements in one place: the aimed Token says what it asks in one row ("Req. Cooking
 * 20"), and the level shown and checked is the selected recipe's own, never the carried hero's. The
 * hero bar marks each hero green or red, with what they miss, only once the carried hero has rested
 * on the Token for the hover moment.
 */

const h = React.createElement;
const cooking = () => getSkill('cooking')?.name || 'cooking';

const hero = (id, level) => ({
    id, name: id, status: 'idle', level: 1, skills: { cooking: { level, xp: 0 } }, hp: { current: 10, max: 10 },
    equipment: [], heldCopies: []
});

/** A Kitchen set to the Pie, which asks Cooking 20 (the Kitchen itself asks 1). */
function pieKitchen() {
    const kitchen = placeAt('fixture_kitchen', 600, 600);
    expect(StationRecipe.setSelectedRecipe(kitchen, 'pooled_pie')).toBe(true);
    return kitchen;
}

beforeEach(() => {
    vi.useFakeTimers();
    GameState.initNew();
    clearMat();
    setHintTarget(null);
});
afterEach(() => {
    cleanup();
    act(() => setHintTarget(null));
    vi.useRealTimers();
});

describe('⭐ the recipe\'s own level, not the hero\'s', () => {
    it('a recipe asking 20 shows 20 to a hero at 7 and to one at 45, and checks against 20', () => {
        GameState.state.heroes = [hero('lo', 7), hero('hi', 45)];
        const kitchen = pieKitchen();
        expect(getTokenType('fixture_kitchen').config.skillRequired).toBe(1);

        expect(requirementOf(kitchen).skill).toEqual({ skillId: 'cooking', level: 20 });
        expect(requirementWords(requirementOf(kitchen)).text).toBe(`Req. ${cooking()} 20`);
        expect(marksFor('lo', kitchen).skill).toEqual({ skillId: 'cooking', level: 20, pass: false });
        expect(marksFor('hi', kitchen).skill).toEqual({ skillId: 'cooking', level: 20, pass: true });
        // Checked as the game checks it.
        const config = StationRecipe.workConfigOf(getTokenType('fixture_kitchen'), kitchen);
        expect(WorkCheck.heroReason('lo', config, kitchen)).not.toBeNull();
        expect(WorkCheck.heroReason('hi', config, kitchen)).toBeNull();
        expect(barMarkOf('lo', kitchen)).toEqual({ pass: false, skillId: 'cooking', skill: { skillId: 'cooking', level: 20 }, tool: null });
        expect(barMarkOf('hi', kitchen).pass).toBe(true);
    });

    it('the recipe changed, the level follows it', () => {
        GameState.state.heroes = [hero('a', 7)];
        const kitchen = pieKitchen();
        expect(StationRecipe.setSelectedRecipe(kitchen, 'pooled_stew')).toBe(true);
        expect(requirementWords(requirementOf(kitchen)).text).toBe(`Req. ${cooking()} 5`);
        expect(marksFor('a', kitchen).skill).toEqual({ skillId: 'cooking', level: 5, pass: true });
    });

    it('the carried hero\'s bubble shows the recipe\'s 20, not their 7', () => {
        GameState.state.heroes = [hero('lo', 7)];
        const kitchen = pieKitchen();
        const { container } = render(h(HeroDragMarks, { heroId: 'lo', size: MARK_SCREEN_PX }));
        act(() => setHintTarget(kitchen, 'lo'));
        expect(container.querySelector('[data-drag-mark-level]').textContent).toBe('20');
    });
});

describe('⭐ the aimed Token\'s row', () => {
    const mat = { w: 2000, h: 1200 };

    it('one row with its icon: "Req. Cooking 20", under the drop\'s refusal', () => {
        GameState.state.heroes = [hero('lo', 7)];
        const kitchen = pieKitchen();
        const { container } = render(h(AimedLabel, { instance: kitchen, reason: 'Needs Cooking 20 (lo: 7)', icons: null, fit: 1, mat }));
        const row = container.querySelector(`[data-order-req="${kitchen.id}"]`);
        expect(row.textContent).toBe(`Req. ${cooking()} 20`);
        expect(row.querySelector('[data-need-icon="cooking"]')).not.toBeNull();
        expect(container.querySelectorAll('[data-order-req]').length).toBe(1);
        // Nearest the Token: the row is the column's last, the refusal over it.
        const column = container.querySelector('[data-order-aim] > div');
        expect(column.lastElementChild.hasAttribute('data-order-req')).toBe(true);
        expect(column.firstElementChild.hasAttribute('data-order-reason')).toBe(true);
        // No hero's marks over the Token any more.
        expect(container.querySelector('[data-drag-marks]')).toBeNull();
    });

    it('an enemy asks nothing: no row', () => {
        const pile = placeAt('fixture_enemy', 400, 400);
        expect(requirementOf(pile)).toBeNull();
        const { container } = render(h(AimedLabel, { instance: pile, reason: null, icons: null, fit: 1, mat }));
        expect(container.querySelector('[data-order-req]')).toBeNull();
    });
});

describe('⭐ the hero bar: green or red per hero, after the 0.4 s rest', () => {
    it('nothing before the rest; then green for who qualifies, red with "Cooking 20" for who does not', () => {
        GameState.state.heroes = [hero('lo', 7), hero('hi', 45)];
        const kitchen = pieKitchen();
        const fallback = (id) => h('span', { 'data-own': id });
        const { container } = render(h('div', null,
            h(HeroBarMark, { heroId: 'lo', fallback: fallback('lo') }),
            h(HeroBarMark, { heroId: 'hi', fallback: fallback('hi') })));
        act(() => setHintTarget(kitchen, 'lo'));
        expect(container.querySelector('[data-bar-mark]')).toBeNull();
        expect(container.querySelectorAll('[data-own]').length).toBe(2);

        act(() => { vi.advanceTimersByTime(BAR_REST_MS - 1); });
        expect(container.querySelector('[data-bar-mark]')).toBeNull();
        act(() => { vi.advanceTimersByTime(1); });

        const hi = container.querySelector('[data-bar-mark="hi"]');
        const lo = container.querySelector('[data-bar-mark="lo"]');
        expect(hi.getAttribute('data-bar-mark-pass')).toBe('true');
        expect(hi.querySelector('[data-drag-mark="skill"]').getAttribute('data-drag-mark-pass')).toBe('true');
        expect(hi.querySelector('.ui-frame-chamfer-red')).toBeNull();
        expect(lo.getAttribute('data-bar-mark-pass')).toBe('false');
        expect(lo.textContent).toBe(`${cooking()} 20`);
        expect(lo.querySelector('.ui-frame-chamfer-red')).not.toBeNull();
        // While marked, the hero's own bubbles step aside.
        expect(container.querySelectorAll('[data-own]').length).toBe(0);

        act(() => setHintTarget(null));
        expect(container.querySelector('[data-bar-mark]')).toBeNull();
        expect(container.querySelectorAll('[data-own]').length).toBe(2);
    });
});
