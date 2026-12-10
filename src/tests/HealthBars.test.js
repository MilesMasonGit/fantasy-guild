// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import { registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { TokenBubbles } from '../ui/components/board/TokenBubbles.jsx';
import { MatHero, HERO_BAR_LINGER_MS } from '../ui/components/board/MatHero.jsx';
import { healthFraction, healthFillPx, enemyBarPlace, heroBarPlace, HP_BAR, MAT_BAR, matHealthText } from '../ui/components/board/healthBar.js';
import { setDrawn, resetDrawSwitches } from '../ui/dev/perf/drawSwitches.js';
import { MatBoard } from '../ui/components/board/MatBoard.jsx';
import * as Flags from '../systems/board/Flags.js';
import * as Orders from '../systems/board/Orders.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as Placement from '../systems/board/Placement.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { resetMatTuning } from '../config/matTuning.js';
import { restHover } from './fixtures/hoverRest.js';
import { pointerOn, pointerOff, matOf } from './fixtures/matHover.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * Health bars show only when they say something (brief 120): over a hero who is hurt, fighting
 * or hovered; over an enemy in a fight, hurt (it keeps its damage after a fight and heals back at
 * rest) or hovered. Full health and nothing going on: no bar. The numbers are written on the bar, `17/30`,
 * a small edition of the hero bar (owner's pick F, 2026-11-05).
 */

registerTokenTypes({
    fixture_hb_bear: {
        id: 'fixture_hb_bear', name: 'Fixture Bear', tokenType: 'enemy',
        rarity: 'common', uses: 20, sprite: 's_occult',
        enemy: { level: 2, style: 'melee' },
        config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0 }
    }
});

const h = React.createElement;
const tree = (el) => h(DndContext, null, el);
const mount = (el) => render(tree(el));
const bar = (c, who) => c.querySelector(`[data-health-bar="${who}"]`);
const progress = (p) => act(() => { EventBus.publish(BOARD_EVENTS.PROGRESS, { instanceId: 'tok_e', ...p }); });
const fightProgress = (cur, max = 50) => progress({ percent: 0, combat: true, enemyHp: cur, enemyMaxHp: max });
const tip = () => document.body.querySelector('[data-bubble-tip]');

afterEach(() => { cleanup(); resetDrawSwitches(); });

describe('the rules, pure', () => {
    it('fraction is clamped, and a bar with no max is empty', () => {
        expect(healthFraction(25, 50)).toBe(0.5);
        expect(healthFraction(-5, 50)).toBe(0);
        expect(healthFraction(80, 50)).toBe(1);
        expect(healthFraction(1, 0)).toBe(0);
    });

    it('a mat bar reads "health/max", whole, never below 0, with separators', () => {
        expect(matHealthText(34, 50)).toBe('34/50');
        expect(matHealthText(-3, 50)).toBe('0/50');
        expect(matHealthText(33.6, 50)).toBe('34/50');
        expect(matHealthText(1500, 2000)).toBe('1,500/2,000');
    });

    it('the fill moves in whole art pixels (2 plate pixels)', () => {
        expect(healthFillPx(17, 30)).toBe(36);          // 57 % of 32 steps is 18.1: 18 steps
        expect(healthFillPx(1, 100) % HP_BAR.STEP).toBe(0);
        expect(healthFillPx(30, 30)).toBe(HP_BAR.W);
    });

    it('an enemy bar sits centred over the box, wholly above it, sized in plate pixels', () => {
        const p = enemyBarPlace(128);
        expect(p.left * 2 + p.width).toBe(128);
        expect(p.top + MAT_BAR.H).toBeLessThan(0);
        const big = enemyBarPlace(142, 1.25);
        expect(big.width).toBe(MAT_BAR.W * 1.25);
        expect(big.top).toBe(-(MAT_BAR.H + MAT_BAR.GAP) * 1.25);
        const hero = heroBarPlace(128, 1.25);
        expect(hero.width).toBe(MAT_BAR.W * 1.25);
    });
});

describe('the enemy bar', () => {
    const fighting = { typeId: 'fixture_hb_bear', instanceId: 'tok_e', heroId: 'hero_1', alert: null, usesRemaining: null };
    const idle = { ...fighting, heroId: null };
    const props = (extra = {}) => ({ instanceId: 'tok_e', boxPx: 128, token: fighting, ...extra });

    it('shows when a fight starts, tracks the enemy HP, and no HP bubble exists', () => {
        const { container } = mount(h(TokenBubbles, props()));
        fightProgress(50);
        expect(bar(container, 'enemy').getAttribute('data-health-text')).toBe('50/50');
        fightProgress(20);
        const b = bar(container, 'enemy');
        expect(b.getAttribute('data-health-text')).toBe('20/50');
        expect(Number(b.getAttribute('data-health-fraction'))).toBeCloseTo(0.4, 2);
        expect(container.querySelector('[data-bubble="hp"]')).toBeNull();
        expect(container.querySelector('[data-ring="hp"]')).toBeNull();
    });

    it('a whole enemy\'s bar leaves when the fight ends (the hero goes), though the enemy is not hovered', () => {
        const { container, rerender } = mount(h(TokenBubbles, props()));
        fightProgress(20);
        expect(bar(container, 'enemy')).not.toBeNull();
        rerender(tree(h(TokenBubbles, props({ token: idle }))));
        expect(bar(container, 'enemy')).toBeNull();
    });

    it('⭐ a hurt enemy keeps its bar at rest, not hovered, healing step by step, until it is whole', () => {
        const { container } = mount(h(TokenBubbles, props({ token: idle })));
        expect(bar(container, 'enemy')).toBeNull();
        // Its resting heal says each step (`BoardCombat.rest`).
        progress({ percent: 60, combat: true, resting: true, enemyHp: 20, enemyMaxHp: 50 });
        expect(bar(container, 'enemy').getAttribute('data-health-text')).toBe('20/50');
        progress({ percent: 30, combat: true, resting: true, enemyHp: 35, enemyMaxHp: 50 });
        expect(bar(container, 'enemy').getAttribute('data-health-text')).toBe('35/50');
        progress({ percent: 0, combat: true, resting: true, enemyHp: 50, enemyMaxHp: 50 });
        expect(bar(container, 'enemy')).toBeNull();
    });

    it('with no fight, hovering an enemy shows a full bar; leaving hides it', () => {
        const { container, rerender } = mount(h(TokenBubbles, props({ token: idle })));
        expect(bar(container, 'enemy')).toBeNull();
        rerender(tree(h(TokenBubbles, props({ token: idle, isHovered: true }))));
        const b = bar(container, 'enemy');
        expect(b).not.toBeNull();
        expect(Number(b.getAttribute('data-health-fraction'))).toBe(1);
        rerender(tree(h(TokenBubbles, props({ token: idle, isHovered: false }))));
        expect(bar(container, 'enemy')).toBeNull();
    });

    it('hovering a Token that is not an enemy shows no bar', () => {
        const { container } = mount(h(TokenBubbles, props({
            isHovered: true,
            token: { typeId: 'fixture_producer', instanceId: 'tok_e', heroId: null, alert: null }
        })));
        expect(bar(container, 'enemy')).toBeNull();
    });

    it('the numbers are written on the bar, inside its box, with no tooltip', () => {
        const { container } = mount(h(TokenBubbles, props()));
        fightProgress(34);
        const label = bar(container, 'enemy').querySelector('[data-health-label]');
        expect(label.textContent).toBe('34/50');
        // On the bar: the label fills the bar's own box, top to bottom.
        expect(label.parentElement).toBe(bar(container, 'enemy'));
        expect(label.className).toContain('top-0');
        expect(label.className).toContain('bottom-0');
        fireEvent.pointerEnter(bar(container, 'enemy'));
        expect(tip()).toBeNull();
    });

    it("⭐ in a fight it draws in the fight layer, over the Token's box, and a press still grabs the Token", () => {
        const host = document.createElement('div');
        document.body.appendChild(host);
        const onPointerDown = vi.fn();
        try {
            const { container } = mount(h(TokenBubbles, props({ dragProps: { onPointerDown }, fightBar: { host, left: 636, top: 336 } })));
            fightProgress(34);
            expect(bar(container, 'enemy')).toBeNull();
            const away = host.querySelectorAll('[data-health-bar="enemy"]');
            expect(away).toHaveLength(1);
            expect(away[0].getAttribute('data-health-text')).toBe('34/50');
            const p = enemyBarPlace(128, 1);
            expect(parseFloat(away[0].style.left)).toBeCloseTo(636 + p.left, 6);
            expect(parseFloat(away[0].style.top)).toBeCloseTo(336 + p.top, 6);
            fireEvent.pointerDown(away[0]);
            expect(onPointerDown).toHaveBeenCalled();
        } finally {
            cleanup();
            host.remove();
        }
    });

    it('pressing the bar passes the press to the Token drag handle', () => {
        const onPointerDown = vi.fn();
        const { container } = mount(h(TokenBubbles, props({ dragProps: { onPointerDown } })));
        fightProgress(34);
        fireEvent.pointerDown(bar(container, 'enemy'));
        expect(onPointerDown).toHaveBeenCalled();
    });
});

describe('the hero bar', () => {
    beforeEach(() => {
        GameState.initNew();
        GameState.state.heroes = [{
            id: 'h1', name: 'h1', spriteId: 'recruit', status: 'idle', level: 5,
            skills: {}, hp: { current: 80, max: 100 }
        }];
    });
    const hero = (extra = {}) => h(MatHero, { heroId: 'h1', name: 'h1', sprite: 'recruit', left: 100, top: 100, z: 5, ...extra });

    it('shows while fighting, not otherwise', () => {
        const { container, rerender } = mount(hero());
        expect(bar(container, 'hero')).toBeNull();
        rerender(tree(hero({ fighting: true })));
        expect(bar(container, 'hero').getAttribute('data-health-text')).toBe('80/100');
    });

    it('⭐ shows while hurt, or rested on; not at full health with nothing going on', () => {
        const { container, rerender } = mount(hero());
        expect(bar(container, 'hero')).toBeNull();
        rerender(tree(hero({ hurt: true })));
        expect(bar(container, 'hero').getAttribute('data-health-text')).toBe('80/100');
        rerender(tree(hero({ hurt: false })));
        expect(bar(container, 'hero')).toBeNull();
        rerender(tree(hero({ rested: true })));
        expect(bar(container, 'hero')).not.toBeNull();
        rerender(tree(hero({ rested: false })));
        expect(bar(container, 'hero')).toBeNull();
    });

    it('lingers 3 s after the fight ends, then goes; a new fight cancels the countdown', () => {
        vi.useFakeTimers();
        try {
            const { container, rerender } = mount(hero({ fighting: true }));
            expect(bar(container, 'hero')).not.toBeNull();
            rerender(tree(hero({ fighting: false })));
            expect(bar(container, 'hero')).not.toBeNull();
            act(() => { vi.advanceTimersByTime(HERO_BAR_LINGER_MS - 100); });
            expect(bar(container, 'hero')).not.toBeNull();
            rerender(tree(hero({ fighting: true })));
            rerender(tree(hero({ fighting: false })));
            act(() => { vi.advanceTimersByTime(HERO_BAR_LINGER_MS - 100); });
            expect(bar(container, 'hero')).not.toBeNull();
            act(() => { vi.advanceTimersByTime(200); });
            expect(bar(container, 'hero')).toBeNull();
        } finally { vi.useRealTimers(); }
    });

    it('follows the hero HP as it drops, with the number on the bar', async () => {
        const { container } = mount(hero({ fighting: true }));
        await act(async () => {
            GameState.state.heroes[0].hp.current = 35;
            EventBus.publish(ENGINE_EVENTS.HEROES_UPDATED, { source: 'test' });
        });
        expect(bar(container, 'hero').getAttribute('data-health-text')).toBe('35/100');
        expect(bar(container, 'hero').querySelector('[data-health-label]').textContent).toBe('35/100');
    });

    it('the bubbles draw switch turns it off', () => {
        setDrawn('bubbles', false);
        const { container } = mount(hero({ fighting: true }));
        expect(bar(container, 'hero')).toBeNull();
    });

    it("⭐ in a fight it draws in the fight layer, over the hero's box; once the fight ends it lingers on the hero, never in both", () => {
        const host = document.createElement('div');
        document.body.appendChild(host);
        vi.useFakeTimers();
        try {
            const { container, rerender } = mount(hero({ fighting: true, fightBarHost: host }));
            const figure = container.querySelector('[data-board-hero="h1"]');
            expect(figure.querySelector('[data-health-bar]')).toBeNull();
            const away = host.querySelectorAll('[data-health-bar="hero"]');
            expect(away).toHaveLength(1);
            // Placed in mat units: the hero box's corner (100, 100) plus its place over the box.
            const p = heroBarPlace(128, 1);
            expect(parseFloat(away[0].style.left)).toBeCloseTo(100 + p.left, 6);
            expect(parseFloat(away[0].style.top)).toBeCloseTo(100 + p.top, 6);
            // The fight ends: the bar is back on the hero for its linger, gone from the fight layer.
            rerender(tree(hero({ fighting: false, fightBarHost: null })));
            expect(host.querySelector('[data-health-bar]')).toBeNull();
            expect(figure.querySelectorAll('[data-health-bar="hero"]')).toHaveLength(1);
            act(() => { vi.advanceTimersByTime(HERO_BAR_LINGER_MS + 100); });
            expect(figure.querySelector('[data-health-bar]')).toBeNull();
        } finally {
            vi.useRealTimers();
            cleanup();
            host.remove();
        }
    });

    it('a walking fighter keeps the bar on the figure (no point to place it by)', () => {
        const host = document.createElement('div');
        document.body.appendChild(host);
        try {
            const { container } = mount(hero({ fighting: true, fightBarHost: host, left: null, top: null }));
            expect(host.querySelector('[data-health-bar]')).toBeNull();
            expect(container.querySelector('[data-board-hero="h1"] [data-health-bar="hero"]')).not.toBeNull();
        } finally {
            cleanup();
            host.remove();
        }
    });
});

describe('⭐ on the mat: a hurt enemy shows its bar at rest', () => {
    beforeAll(() => Flags.init());
    afterAll(() => { Flags.teardown(); resetMatTuning(); });
    beforeEach(() => {
        resetMatTuning();
        GameState.initNew();
        InventoryManager.init();
        SpriteLayer.init();
        BoardCombat.clearAll();
        GameState.state.heroes = [];
    });

    it('one hurt between fights shows its bar with nothing hovered; a whole one shows none', () => {
        const hurt = BoardState.createTokenInstance('fixture_hb_bear', 20);
        Placement.placeTokenAt(hurt, { x: 400, y: 300 });
        const whole = BoardState.createTokenInstance('fixture_hb_bear', 20);
        Placement.placeTokenAt(whole, { x: 900, y: 300 });
        const max = BoardCombat.enemyHealthOf(hurt).max;
        hurt.fightHp = { current: Math.ceil(max / 2) };
        const { container } = mount(h(MatBoard));
        const bars = [...container.querySelectorAll('[data-health-bar="enemy"]')];
        expect(bars.map(b => b.getAttribute('data-health-of'))).toEqual([hurt.id]);
        expect(bars[0].getAttribute('data-health-text')).toBe(`${Math.ceil(max / 2)}/${max}`);
    });
});

describe('⭐ on the mat: the hero bar follows the hero’s health and the pointer', () => {
    beforeAll(() => Flags.init());
    afterAll(() => { Flags.teardown(); resetMatTuning(); });
    beforeEach(() => {
        resetMatTuning();
        GameState.initNew();
        InventoryManager.init();
        SpriteLayer.init();
        GameState.state.heroes = [{
            id: 'h1', name: 'h1', spriteId: 'recruit', status: 'idle', level: 5,
            skills: {}, hp: { current: 100, max: 100 }
        }];
    });

    it('none at full health; one once hurt; one while hovered at full health', async () => {
        Orders.orderAt('h1', { x: 600, y: 400 });
        const { container } = mount(h(MatBoard));
        const figure = container.querySelector('[data-board-hero="h1"]');
        expect(figure).not.toBeNull();
        expect(bar(container, 'hero')).toBeNull();

        await act(async () => {
            GameState.state.heroes[0].hp.current = 60;
            EventBus.publish(ENGINE_EVENTS.HEROES_UPDATED, { source: 'test' });
        });
        expect(bar(container, 'hero').getAttribute('data-health-text')).toBe('60/100');

        await act(async () => {
            GameState.state.heroes[0].hp.current = 100;
            EventBus.publish(ENGINE_EVENTS.HEROES_UPDATED, { source: 'test' });
        });
        expect(bar(container, 'hero')).toBeNull();

        vi.useFakeTimers();
        try {
            pointerOn(figure);
            expect(bar(container, 'hero')).toBeNull();
            restHover();
            expect(bar(container, 'hero')).not.toBeNull();
            pointerOff(matOf(container));
            expect(bar(container, 'hero')).toBeNull();
        } finally { vi.useRealTimers(); }
    });
});
