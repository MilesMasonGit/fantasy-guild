// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Placement from '../systems/board/Placement.js';
import * as Flags from '../systems/board/Flags.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS, ALERT } from '../systems/board/boardEvents.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { tokenStartingUses, registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import { matW, matH } from '../config/matGeometry.js';
import { MatBoard } from '../ui/components/board/MatBoard.jsx';
import { TokenBubbles } from '../ui/components/board/TokenBubbles.jsx';
import {
    cycleSecondsText, ringCount, RING_D_U, RING_STROKE_U
} from '../ui/components/board/ringRow.js';
import { WorkBarTrack } from '../ui/components/board/WorkBarLayer.jsx';
import { BAR } from '../ui/components/board/matMarks.js';
import { bubbleOutputOf } from '../ui/components/board/RecipeBubble.jsx';
import { isCapSeen, resetCapSeen } from '../ui/components/board/capSeen.js';
import { SEVERITY } from '../ui/components/board/problemMark.js';
import { STEP_MS } from '../ui/components/board/frameClock.js';
import { boardScaleAt } from '../ui/components/base/TokenSprite.jsx';
import { restHover } from './fixtures/hoverRest.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ The marks on a Token (brief 830 D3, concept_playmat_declutter §3, §11, §12, §15): at rest a
 * Token shows what is wrong (one still '!' in its centre) and nothing else; no plate, no timers,
 * no charges, no tooltip anywhere. On hover: its name, the gear in its centre (a Token that takes
 * a recipe), and, resting on a station with a recipe chosen, that recipe's output in a speech
 * bubble. A worked Token's cycle is its work bar (`WorkBar.test.js`): its own box draws none of
 * it, but it keeps the bar's model, which the bar draws (here: `WorkBarTrack` beside it).
 */

registerTokenTypes({
    fixture_b13_sapling: {
        id: 'fixture_b13_sapling', name: 'Fixture B1.3 Sapling', tokenType: 'resource',
        rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature'
    },
    fixture_b13_forest: {
        id: 'fixture_b13_forest', name: 'Fixture B1.3 Forest', tokenType: 'resource',
        rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature', requiresHero: false,
        spawner: { spawns: [{ typeId: 'fixture_b13_sapling', weight: 1 }], allowance: 5, intervalMs: 1000 }
    },
    fixture_bub_grower: {
        id: 'fixture_bub_grower', name: 'Fixture Grower', tokenType: 'resource',
        rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature',
        grows: { into: 'fixture_b13_sapling', afterMs: 60000 }
    }
});

const h = React.createElement;
const tree = (...els) => h(DndContext, null, h('div', { 'data-under-test': '' }, ...els));
const mount = (el) => render(tree(el));

const worked = (extra = {}) => ({ typeId: 'fixture_producer', instanceId: 'tok_r', heroId: 'hero_1', alert: null, usesRemaining: null, ...extra });
const bub = (props) => h(TokenBubbles, { instanceId: 'tok_r', boxPx: 128, ...props });
/** The Token's bubbles with its work bar beside them, as on the mat. */
const withFill = (props, blocked = false) => [
    h(TokenBubbles, { key: 'b', instanceId: 'tok_r', boxPx: 128, ...props }),
    h(WorkBarTrack, { key: 'f', instanceId: 'tok_r', blocked })
];
const bar = (c) => c.querySelector('[data-work-bar]');
const mark = (c) => c.querySelector('[data-problem-mark]');
const centre = (c) => c.querySelector('[data-bubble-row="centre"]');
const progress = (p) => act(() => { EventBus.publish(BOARD_EVENTS.PROGRESS, { instanceId: 'tok_r', ...p }); });
const advance = (ms) => act(() => { vi.advanceTimersByTime(ms); });
/** Past the next step of the shared step clock (its timer, then its frame). */
const step = () => advance(STEP_MS + 20);
/** Every element the Token's bubbles drew (dnd-kit's own announcer left out). */
const drawn = (c) => [...c.querySelector('[data-under-test]').querySelectorAll('*')];
const say = (alert, needs = []) => act(() => {
    EventBus.publish(BOARD_EVENTS.SPAWNER_ALERT_CHANGED, { instanceId: 'tok_r', alert, needs });
});

beforeEach(() => resetCapSeen());
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('the rules, pure', () => {
    it('the cycle number is whole seconds left, rounded up, never 0s while running (the inspection’s)', () => {
        expect(cycleSecondsText(0, 3000)).toBe('3s');
        expect(cycleSecondsText(1000, 3000)).toBe('2s');
        expect(cycleSecondsText(3000, 3000)).toBe('1s');
        expect(cycleSecondsText(0, null)).toBe('');
    });

    it('counts shorten to fit inside a ring', () => {
        expect(ringCount(7)).toBe('7');
        expect(ringCount(1200)).toBe('1.2k');
        expect(ringCount(12450)).toBe('12k');
    });

    it('the stroke is 3/28 of the diameter', () => {
        expect(RING_STROKE_U / RING_D_U).toBeCloseTo(3 / 28);
    });

    it('a recipe’s bubble shows its anchored output, else its first; a building recipe its Token', () => {
        expect(bubbleOutputOf({ outputs: [{ itemId: 'a' }, { itemId: 'b', anchor: true }] })).toBe('b');
        expect(bubbleOutputOf({ outputs: [{ itemId: 'a' }, { itemId: 'b' }] })).toBe('a');
        expect(bubbleOutputOf({ outputs: [{ tokenId: 'token_x' }] })).toBe('token_x');
        expect(bubbleOutputOf({ outputs: [] })).toBeNull();
        expect(bubbleOutputOf(null)).toBeNull();
    });
});

describe('⭐ at rest: the marks, nothing else', () => {
    it('⭐ not worked, nothing wrong: nothing at all', () => {
        const { container } = mount(bub({ token: worked({ heroId: null, usesRemaining: 5 }) }));
        expect(drawn(container)).toEqual([]);
    });

    it('⭐ a worked Token draws nothing in its own box: its bar is in the bar layer, and no charges anywhere', () => {
        const { container } = mount(bub({ token: worked({ usesRemaining: 5 }) }));
        expect(drawn(container)).toEqual([]);
    });

    it('⭐ hovered, a Token with nothing wrong and nothing to choose: still nothing in its box (no plate, no timer)', () => {
        // A Token that drops nothing (a sapling): a producer's one drop is the frame's (below).
        const { container } = mount(bub({ token: worked({ typeId: 'fixture_b13_sapling', heroId: null, usesRemaining: 5 }), isHovered: true, pointerOn: true }));
        expect(drawn(container)).toEqual([]);
    });

    it('⭐ a worked Token with a problem: one reason bubble over its art, as nobody working it would', () => {
        const { container } = mount(bub({ token: worked({ alert: ALERT.INPUTS }) }));
        expect(container.querySelectorAll('[data-token-speech] [data-problem-mark]')).toHaveLength(1);
        expect(centre(container)).toBeNull();
    });

    it('nothing while the Token is dragged', () => {
        const { container } = mount(bub({
            token: worked({ heroId: null, alert: ALERT.NO_ROOM, usesRemaining: 4 }), isDragging: true, isHovered: true, marked: true,
            gear: { show: true, pulsing: true, recipe: null }
        }));
        expect(drawn(container)).toEqual([]);
    });
});

describe('the work bar', () => {
    const fillOf = (c) => Number(bar(c).getAttribute('data-work-bar-fill'));

    const W = BAR.W;

    it('⭐ fills in whole art pixels on the shared step clock, and is empty again on CYCLE_COMPLETE', () => {
        vi.useFakeTimers();
        const { container } = render(tree(...withFill({ token: worked() })));
        progress({ percent: 20, elapsedMs: 600, cycleTimeMs: 3000 });
        step();
        const early = fillOf(container);
        expect(Number.isInteger(early)).toBe(true);
        expect(early).toBeGreaterThanOrEqual(Math.floor(0.2 * W));
        expect(early).toBeLessThan(0.3 * W);
        expect(bar(container).style.getPropertyValue('--work-bar-fill')).toBe(String(early / W));

        progress({ percent: 90, elapsedMs: 2700, cycleTimeMs: 3000 });
        step();
        expect(fillOf(container)).toBeGreaterThanOrEqual(Math.floor(0.9 * W));

        act(() => { EventBus.publish(BOARD_EVENTS.CYCLE_COMPLETE, { instanceId: 'tok_r' }); });
        step();
        expect(fillOf(container)).toBeLessThan(0.1 * W);
    });

    it('runs between engine ticks only while the cycle is live, and schedules nothing when idle', () => {
        vi.useFakeTimers();
        const { container, rerender } = render(tree(...withFill({ token: worked({ heroId: null }) })));
        expect(vi.getTimerCount()).toBe(0);
        rerender(tree(...withFill({ token: worked() })));
        expect(vi.getTimerCount()).toBe(0);           // nothing live until the engine says so
        progress({ percent: 10, elapsedMs: 300, cycleTimeMs: 3000 });
        expect(vi.getTimerCount()).toBe(1);           // the next step
        const before = fillOf(container);
        advance(600);
        expect(fillOf(container)).toBeGreaterThan(before);

        rerender(tree(...withFill({ token: worked({ heroId: null }) })));
        expect(vi.getTimerCount()).toBe(0);
    });

    it('⭐ with nothing drawing it, a live cycle schedules nothing: the model keeps time by itself', () => {
        vi.useFakeTimers();
        const { container } = mount(bub({ token: worked() }));
        progress({ percent: 10, elapsedMs: 300, cycleTimeMs: 3000 });
        expect(bar(container)).toBeNull();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('⭐ blocked: grey, held where it stood, ignoring progress until the alert clears', () => {
        vi.useFakeTimers();
        const { container, rerender } = render(tree(...withFill({ token: worked() })));
        progress({ percent: 50, elapsedMs: 1500, cycleTimeMs: 3000 });
        step();
        rerender(tree(...withFill({ token: worked({ alert: ALERT.INPUTS }) }, true)));
        expect(bar(container).getAttribute('data-work-bar-blocked')).toBe('true');
        const held = fillOf(container);
        expect(held).toBeCloseTo(0.55 * W, -1);
        progress({ percent: 90, elapsedMs: 2700, cycleTimeMs: 3000 });
        advance(1000);
        expect(fillOf(container)).toBe(held);
        expect(vi.getTimerCount()).toBe(0);

        rerender(tree(...withFill({ token: worked() })));
        expect(bar(container).getAttribute('data-work-bar-blocked')).toBeNull();
        progress({ percent: 90, elapsedMs: 2700, cycleTimeMs: 3000 });
        step();
        expect(fillOf(container)).toBeGreaterThanOrEqual(Math.floor(0.9 * W));
    });

    it('⭐ the work bar is white with the names\' shimmer bands under a light top row and a dark foot row; grey while blocked; the wait bar violet (tailwind.css)', async () => {
        const fs = await import('fs');
        const path = await import('path');
        const css = fs.readFileSync(path.resolve(__dirname, '../tailwind.css'), 'utf8');
        const rule = (sel) => new RegExp(`${sel.replace(/[.[\]()]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
        const work = rule('.gi-bar-work .gi-bar-track::after');
        expect(work).toMatch(/rgba\(255, 255, 255, 0\.7\) 0 var\(--bar-u\)/);
        expect(work).toMatch(/rgba\(0, 0, 0, 0\.22\) calc\(100% - var\(--bar-u\)\)/);
        for (const band of ['#ffc1c1', '#ffe0bb', '#fff7c1', '#c1ffd0', '#c1f1ff', '#d2cbff', '#ffc6f3']) expect(work).toContain(band);
        expect(work).toMatch(/background-size: 100% 100%, calc\(var\(--bar-u\) \* 42\) 100%;/);
        expect(work).toMatch(/background-position: 0 0, calc\(var\(--bar-shimmer, 0\) \* var\(--bar-u\)\) 0;/);
        expect(work).not.toMatch(/animation/);
        expect(rule('.gi-bar-work .gi-bar-track[data-work-bar-blocked]::after')).toMatch(/var\(--color-work-bar-blocked-hi\)/);
        expect(css).toMatch(/--color-wait-bar: #8a5fd6;/);
        expect(css).toMatch(/--color-wait-bar-hi: #b99bf0;/);
        expect(css).toMatch(/--color-wait-bar-lo: #5a3a9c;/);
        expect(rule('.gi-bar-wait .gi-bar-track::after')).toMatch(/var\(--color-wait-bar-hi\) 0 var\(--bar-u\), var\(--color-wait-bar\)/);
        expect(rule('.gi-bar-track::after')).toMatch(/clip-path: inset\(0 calc\(\(1 - var\(--work-bar-fill, 0\)\) \* 100%\) 0 0\);/);
        expect(rule('.gi-bar-track')).toMatch(/background: #0d0a08;/);
        expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.gi-bar-work \.gi-bar-track::after \{ background-position: 0 0, 0 0; \}/);
        // No green work bar and no gold shrine bar left.
        expect(css).not.toMatch(/--color-work-bar:|--color-shrine-bar|\.gi-work-bar/);
    });

    it('⭐ in a fight: no bar; the enemy health bar instead', () => {
        const { container } = mount(bub({ token: worked({ usesRemaining: 4 }) }));
        progress({ percent: 25, combat: true, enemyHp: 30, enemyMaxHp: 40 });
        expect(bar(container)).toBeNull();
        const hb = container.querySelector('[data-health-bar="enemy"]');
        expect(hb.getAttribute('data-health-text')).toBe('30/40');
        progress({ percent: 75, combat: true, enemyHp: 10, enemyMaxHp: 40 });
        expect(container.querySelector('[data-health-bar="enemy"]').getAttribute('data-health-text')).toBe('10/40');
    });

    it('the bar is drawn in the bar layer, not in the Token box', () => {
        const { container } = mount(bub({ token: worked() }));
        expect(bar(container)).toBeNull();
    });
});


describe('⭐ the centre: one thing at a time', () => {
    const unset = (extra = {}) => ({ show: true, pulsing: true, recipe: null, onClick: vi.fn(), ...extra });
    const chosen = (extra = {}) => ({ show: true, pulsing: false, recipe: { name: 'R', outputs: [{ itemId: 'fixture_glowcap' }] }, onClick: vi.fn(), ...extra });

    it('⭐ no \'!\' in the Token\'s centre: the reason is a bubble over the art, still, its tail on the art', () => {
        vi.useFakeTimers();
        const { container } = mount(bub({ token: worked({ heroId: null, alert: ALERT.INPUTS }), artUnit: 2 }));
        expect(centre(container)).toBeNull();
        const m = mark(container);
        expect(m.closest('[data-token-speech]')).not.toBeNull();
        expect(m.querySelector('[data-speech-tail]')).not.toBeNull();
        expect(m.className).toContain('pointer-events-none');
        // Still: nothing moves it, and nothing is scheduled to.
        advance(3000);
        expect(m.style.transform).toBe('');
        expect(vi.getTimerCount()).toBe(0);
        expect(container.querySelector('[data-bubble-row="above"]')).toBeNull();
    });

    it('⭐ a pick missing is said over the Token at rest and at the rest, never in the centre; a real problem keeps its reason', () => {
        for (const [gear, alert] of [[unset(), null], [unset({ isFoundation: true }), null], [chosen(), ALERT.INPUTS], [chosen(), ALERT.NO_ROOM], [chosen(), null]]) {
            const token = worked({ heroId: null, alert });
            const { container, rerender } = mount(bub({ token, gear, artUnit: 2, skill: 'mining' }));
            const picks = () => container.querySelectorAll('[data-token-speech] [data-pick]');
            expect(centre(container)?.querySelector('[data-pick]') ?? null).toBeNull();
            expect(picks()).toHaveLength(gear.pulsing ? 1 : 0);
            // A choice waiting draws no reason: its Pick bubble says it alone.
            expect(mark(container)?.getAttribute('data-problem-mark') ?? null).toBe(alert);
            rerender(tree(bub({ token, gear, artUnit: 2, skill: 'mining', isHovered: true })));
            expect(picks()).toHaveLength(gear.pulsing ? 1 : 0);
            expect(mark(container)?.getAttribute('data-problem-mark') ?? null).toBe(alert);
            cleanup();
        }
    });

    it('⭐ rested on while a pick is missing: the skill icon in the centre, at the mark\'s size, never at rest or once chosen', () => {
        for (const unit of [2, 3]) {
            const { container, rerender } = mount(bub({ token: worked({ heroId: null }), gear: unset(), artUnit: unit, skill: 'mining' }));
            expect(container.querySelector('[data-pick-skill]')).toBeNull();
            rerender(tree(bub({ token: worked({ heroId: null }), gear: unset(), artUnit: unit, skill: 'mining', isHovered: true })));
            const icon = centre(container).querySelector('[data-pick-skill="mining"]');
            expect(icon.querySelector('img').style.width).toBe(`${16 * unit}px`);
            expect(icon.style.filter).toBe(`drop-shadow(${unit}px ${unit}px 0 #000)`);
            rerender(tree(bub({ token: worked({ heroId: null }), gear: chosen(), artUnit: unit, skill: 'mining', isHovered: true })));
            expect(container.querySelector('[data-pick-skill]')).toBeNull();
            cleanup();
        }
    });

    it('a real problem is said over the art and leaves the centre to the skill icon', () => {
        const { container } = mount(bub({ token: worked({ heroId: null, alert: ALERT.NO_ROOM }), gear: unset(), skill: 'mining', isHovered: true }));
        expect(mark(container).getAttribute('data-problem-mark')).toBe(ALERT.NO_ROOM);
        expect(centre(container).querySelector('[data-pick-skill="mining"]')).not.toBeNull();
    });

    it('⭐ marked for demolition: its badge in the centre the whole time, no reason, and no pick', () => {
        const { container, rerender } = mount(bub({ token: worked({ heroId: null, alert: ALERT.NO_ROOM }), marked: true, gear: unset() }));
        expect(centre(container).querySelector('[data-demolish-badge]')).not.toBeNull();
        expect(mark(container)).toBeNull();
        rerender(tree(bub({ token: worked({ heroId: null, alert: ALERT.NO_ROOM }), marked: true, gear: unset(), isHovered: true })));
        expect(centre(container).querySelector('[data-demolish-badge]')).not.toBeNull();
        expect(container.querySelector('[data-pick], [data-pick-skill]')).toBeNull();
        rerender(tree(bub({ token: worked({ heroId: null }) })));
        expect(container.querySelector('[data-demolish-badge]')).toBeNull();
    });

    it('⭐ an enemy’s health bar and its reason show together', () => {
        const enemy = { typeId: 'fixture_enemy', instanceId: 'tok_r', heroId: null, alert: ALERT.NO_ROOM, usesRemaining: 3 };
        const { container } = mount(bub({ token: enemy, isHovered: true, artUnit: 2 }));
        expect(container.querySelector('[data-health-bar="enemy"]')).not.toBeNull();
        expect(mark(container)).not.toBeNull();
    });

    it('an engine choose alert with no gear (nothing to pick from): the mark stays on hover', () => {
        const { container } = mount(bub({ token: worked({ heroId: null, alert: ALERT.CHOOSE_RECIPE }), isHovered: true }));
        expect(mark(container).getAttribute('data-problem-mark')).toBe(ALERT.CHOOSE_RECIPE);
    });
});

describe('⭐ the reason bubble on a Token', () => {
    beforeAll(() => {
        registerItems({
            fixture_stuck_seed: { id: 'fixture_stuck_seed', name: 'Fixture Seed', type: 'resource' },
            fixture_stuck_water: { id: 'fixture_stuck_water', name: 'Fixture Water', type: 'resource' }
        });
    });

    it('⭐ no tooltip: hovering the bubble shows nothing', () => {
        const { container } = mount(bub({ token: worked({ heroId: null, alert: ALERT.NO_ROOM }) }));
        fireEvent.pointerEnter(mark(container));
        fireEvent.mouseEnter(mark(container));
        expect(document.body.querySelector('[data-tooltip]')).toBeNull();
        expect(document.body.querySelector('[data-bubble-tip]')).toBeNull();
        expect(mark(container).getAttribute('title')).toBeNull();
    });

    it('⭐ a spawner short of items: gold, naming them; red with no room; gold at a full Token cap', () => {
        const { container } = mount(bub({ token: worked({ heroId: null }) }));
        expect(mark(container)).toBeNull();
        say(ALERT.SPAWN_NEEDS_ITEM, ['fixture_stuck_seed', 'fixture_stuck_water']);
        expect(mark(container).getAttribute('data-problem-severity')).toBe(SEVERITY.WAITING);
        expect(mark(container).getAttribute('data-speech-tone')).toBe('attention');
        expect(mark(container).textContent).toBe('Needs Fixture Seed and Fixture Water');
        say(ALERT.SPAWN_NO_ROOM);
        expect(mark(container).getAttribute('data-speech-tone')).toBe('cant');
        expect(mark(container).textContent).toBe('No room');
        say(ALERT.SPAWN_MAT_FULL);
        expect(mark(container).getAttribute('data-problem-severity')).toBe(SEVERITY.WAITING);
        expect(mark(container).getAttribute('data-speech-tone')).toBe('attention');
        say(null);
        expect(mark(container)).toBeNull();
    });

    it('⭐ a full Token cap’s reason goes once the pointer rests on that spawner, and comes back only after the cap frees and fills again', () => {
        const props = { token: worked({ heroId: null }) };
        const { container, rerender } = mount(bub(props));
        say(ALERT.SPAWN_MAT_FULL);
        expect(mark(container).getAttribute('data-problem-mark')).toBe(ALERT.SPAWN_MAT_FULL);
        // The bare hover is not enough: the rest is.
        rerender(tree(bub({ ...props, pointerOn: true })));
        expect(mark(container)).not.toBeNull();
        rerender(tree(bub({ ...props, pointerOn: true, isHovered: true })));
        expect(mark(container)).toBeNull();
        expect(isCapSeen('tok_r')).toBe(true);
        // Gone after the pointer leaves, and still gone when remounted (a drag, a redraw).
        rerender(tree(bub(props)));
        expect(mark(container)).toBeNull();
        cleanup();
        const again = mount(bub(props));
        expect(mark(again.container)).toBeNull();
        // Another spawner at the same cap still shows its '!'.
        const other = mount(h(TokenBubbles, { instanceId: 'tok_other', boxPx: 128, token: { ...props.token, instanceId: 'tok_other' } }));
        act(() => { EventBus.publish(BOARD_EVENTS.SPAWNER_ALERT_CHANGED, { instanceId: 'tok_other', alert: ALERT.SPAWN_MAT_FULL, needs: [] }); });
        expect(mark(other.container)).not.toBeNull();
        // The cap frees: nothing to show; it fills again: the '!' is back.
        say(null);
        expect(mark(again.container)).toBeNull();
        expect(isCapSeen('tok_r')).toBe(false);
        say(ALERT.SPAWN_MAT_FULL);
        expect(mark(again.container).getAttribute('data-problem-mark')).toBe(ALERT.SPAWN_MAT_FULL);
    });

    it('a seen cap does not hide another problem: a spawner short of items still shows', () => {
        const props = { token: worked({ heroId: null }) };
        const { container, rerender } = mount(bub(props));
        say(ALERT.SPAWN_MAT_FULL);
        rerender(tree(bub({ ...props, isHovered: true })));
        expect(mark(container)).toBeNull();
        say(ALERT.SPAWN_NEEDS_ITEM, ['fixture_stuck_seed']);
        expect(mark(container).getAttribute('data-problem-mark')).toBe(ALERT.SPAWN_NEEDS_ITEM);
    });

    it('⭐ a Stump with no Forest in reach: red (a Forest must be placed); stopped for want of a seedling: gold, naming it', () => {
        const grow = (alert, needs = []) => act(() => {
            EventBus.publish(BOARD_EVENTS.GROWTH_ALERT_CHANGED, { instanceId: 'tok_r', alert, needs });
        });
        const { container } = mount(bub({ token: worked({ heroId: null }) }));
        grow(ALERT.GROW_NEEDS_NEARBY, ['fixture_b13_forest']);
        expect(mark(container).getAttribute('data-problem-severity')).toBe(SEVERITY.CANT);
        grow(ALERT.GROW_NEEDS_ITEM, ['fixture_stuck_seed']);
        expect(mark(container).getAttribute('data-problem-mark')).toBe(ALERT.GROW_NEEDS_ITEM);
        expect(mark(container).getAttribute('data-problem-severity')).toBe(SEVERITY.WAITING);
        expect(mark(container).textContent).toBe('Needs Fixture Seed');
        grow(null);
        expect(mark(container)).toBeNull();
    });

    it('⭐ an unset station, shrine, Field, Foundation, Hideout or Laboratory: no reason; a gold bubble holds its skill icon, no words; a click opens its card', () => {
        const cases = [
            [{}, 'smithing', 'Pick Recipe'],
            [{}, 'faith', 'Pick Prayer'],
            [{ isField: true }, 'farming', 'Pick Crop'],
            [{ isFoundation: true }, 'construction', 'Pick Building'],
            [{ isHideout: true }, 'crime', 'Pick Target'],
            [{ isLaboratory: true }, 'science', 'Pick Research']
        ];
        for (const [kind, skill, words] of cases) {
            const onClick = vi.fn();
            const { container } = mount(bub({ token: worked({ heroId: null }), skill, gear: { show: true, pulsing: true, recipe: null, onClick, ...kind } }));
            expect(mark(container)).toBeNull();
            const pick = container.querySelector('[data-token-speech] [data-pick]');
            expect(pick.getAttribute('data-pick')).toBe(skill);
            expect(pick.textContent).toBe('');
            expect(pick.querySelector(`img[data-skill-id="${skill}"], img`)).not.toBeNull();
            // The words are only its accessible name.
            expect(pick.getAttribute('aria-label')).toBe(words);
            expect(pick.getAttribute('data-speech-tone')).toBe('attention');
            expect(pick.querySelector('[data-speech-tail]')).not.toBeNull();
            fireEvent.click(pick);
            expect(onClick).toHaveBeenCalledTimes(1);
            cleanup();
        }
        const { container } = mount(bub({ token: worked({ heroId: null }), gear: { show: true, pulsing: false, recipe: { name: 'R' } } }));
        expect(mark(container)).toBeNull();
        expect(container.querySelector('[data-token-speech]')).toBeNull();
    });

    it('the reason bubble takes no pointer: a press goes through to the Token beneath', () => {
        const { container } = mount(bub({ token: worked({ heroId: null, alert: ALERT.NO_ROOM }) }));
        expect(mark(container).className).toContain('pointer-events-none');
        expect(mark(container).closest('[data-token-speech]').className).toContain('pointer-events-none');
    });

    it('⭐ one bubble, the worst: a can’t beats a waiting, red', () => {
        const { container } = mount(bub({ token: worked({ heroId: null, alert: ALERT.INPUTS }) }));
        say(ALERT.SPAWN_NO_ROOM);
        expect(container.querySelectorAll('[data-problem-mark]')).toHaveLength(1);
        expect(mark(container).getAttribute('data-problem-mark')).toBe(ALERT.SPAWN_NO_ROOM);
    });
});

describe('⭐ the recipe bubble', () => {
    const chosen = { show: true, pulsing: false, recipe: { name: 'R', outputs: [{ itemId: 'fixture_glowcap' }] }, onClick: vi.fn() };

    it('⭐ resting on a station with a recipe chosen: its output alone in a speech bubble with its tail, no badges; never at rest', () => {
        const { container, rerender } = mount(bub({ token: worked({ heroId: null }), gear: chosen, artPx: 128, artUnit: 2, skill: 'mining' }));
        expect(container.querySelector('[data-drop-bubble]')).toBeNull();
        rerender(tree(bub({ token: worked({ heroId: null }), gear: chosen, artPx: 128, artUnit: 2, skill: 'mining', isHovered: true })));
        const bubble = container.querySelector('[data-drop-bubble]');
        expect(bubble.getAttribute('data-drop-bubble')).toBe('fixture_glowcap');
        expect(bubble.querySelector('img[data-bubble-sprite="fixture_glowcap"]')).not.toBeNull();
        // One speech frame, with its tail; placed without a transform; no gear or skill icon in it.
        const frame = bubble.closest('[data-token-speech]');
        expect(frame.querySelectorAll('[data-speech-tone]')).toHaveLength(1);
        expect(frame.querySelector('[data-speech-tail]')).not.toBeNull();
        expect(frame.querySelectorAll('img')).toHaveLength(1);
        expect(frame.className).toContain('pointer-events-none');
        expect(frame.style.transform).toBe('');
    });

    it('none with nothing chosen, for a Foundation, or while marked for demolition', () => {
        for (const props of [
            { gear: { ...chosen, recipe: null, pulsing: true } },
            { gear: { ...chosen, isFoundation: true } },
            { gear: chosen, marked: true }
        ]) {
            const { container } = mount(bub({ token: worked({ heroId: null }), isHovered: true, ...props }));
            expect(container.querySelector('[data-drop-bubble]')).toBeNull();
            cleanup();
        }
    });
});

describe('no charge number floats', () => {
    it('⭐ a charge spent or restocked draws nothing, worked or not', () => {
        for (const token of [worked({ usesRemaining: 4 }), worked({ heroId: null, usesRemaining: 4 })]) {
            const { container, unmount } = mount(bub({ token }));
            act(() => { EventBus.publish(BOARD_EVENTS.TOKEN_CHARGES_CHANGED, { instanceId: 'tok_r', delta: -1, remaining: 3 }); });
            act(() => { EventBus.publish(BOARD_EVENTS.TOKEN_CHARGES_CHANGED, { instanceId: 'tok_r', delta: 50, remaining: 53 }); });
            expect(drawn(container)).toEqual([]);
            unmount();
        }
    });
});

describe('⭐ no tooltips, and grabbing', () => {
    it('⭐ hovering the demolition mark shows no tooltip; pressing it reaches the Token’s drag handle', () => {
        const onPointerDown = vi.fn();
        const { container } = mount(bub({ token: worked({ heroId: null }), marked: true, dragProps: { onPointerDown } }));
        const badge = container.querySelector('[data-bubble="marked"]');
        fireEvent.pointerEnter(badge);
        expect(document.body.querySelector('[data-bubble-tip]')).toBeNull();
        expect(document.body.querySelector('[data-tooltip]')).toBeNull();
        expect(container.querySelector('[title]')).toBeNull();
        fireEvent.pointerDown(badge);
        expect(onPointerDown).toHaveBeenCalledTimes(1);
    });

    it('⭐ resting on a station shows no recipe preview: its name is the card\'s to say', () => {
        mount(bub({
            token: worked({ heroId: null }), isHovered: true,
            gear: { show: true, pulsing: false, recipe: { name: 'Glow Stew', outputs: [{ itemId: 'fixture_glowcap', quantity: 1 }] }, onClick: vi.fn() }
        }));
        expect(document.body.querySelector('[data-tooltip]')).toBeNull();
        expect(document.body.textContent).not.toContain('Glow Stew');
    });
});

describe('on the mat (MatToken)', () => {
    const AT = { x: 560, y: 520 };

    beforeAll(() => Flags.init());
    afterAll(() => { Flags.teardown(); resetMatTuning(); });
    beforeEach(() => {
        resetMatTuning();
        GameState.initNew();
        InventoryManager.init();
        SpriteLayer.init();
        GameState.state.heroes = [];
    });

    function put(typeId, point = AT) {
        const instance = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
        Placement.placeTokenAt(instance, point);
        return instance;
    }

    function hover(container, tok) {
        const root = container.querySelector('[data-mat-board]');
        root.getBoundingClientRect = () => ({
            left: 0, top: 0, width: matW(), height: matH(), right: matW(), bottom: matH(), x: 0, y: 0
        });
        fireEvent.pointerMove(root, { clientX: tok.x, clientY: tok.y });
        restHover();
    }

    it('⭐ a spawner at 3 of 5 or a growing Token: nothing at rest; hovered, its name alone, no count, no timer, no plate', () => {
        vi.useFakeTimers();
        const forest = put('fixture_b13_forest');
        put('fixture_b13_sapling', { x: 700, y: 520 });
        const g = put('fixture_bub_grower', { x: 1200, y: 520 });
        const { container } = mount(h(MatBoard));
        for (const tok of [forest, g]) {
            const o = container.querySelector(`[data-token-overlay="${tok.id}"]`);
            expect(o.querySelector('[data-bubble-row]')).toBeNull();
            hover(container, tok);
            expect(o.querySelector('[data-token-name]').textContent).toBe(tok === forest ? 'Fixture B1.3 Forest' : 'Fixture Grower');
            expect(o.querySelector('[data-bubble-row]')).toBeNull();
            expect(container.querySelector('[data-idle-plate], [data-plate-cell]')).toBeNull();
        }
    });

    it('⭐ the name sits under the Token’s drawn foot, on its see-through backing', () => {
        vi.useFakeTimers();
        const t = put('fixture_consumer');
        t.alert = ALERT.INPUTS;
        const { container } = mount(h(MatBoard));
        hover(container, t);
        const o = container.querySelector(`[data-token-overlay="${t.id}"]`);
        const name = o.querySelector('[data-token-name]');
        expect(name.getAttribute('data-name-place')).toBe('below');
        // No alpha mask in jsdom: the art's box foot stands in for its drawn foot.
        expect(t.y - parseFloat(o.style.width) / 2 + parseFloat(name.style.top)).toBe(t.y + 32 * boardScaleAt(1));
        const label = name.querySelector('span');
        expect(label.className).toContain('gi-name-backing');
        expect(label.className).toContain('gi-name-shimmer');
    });

    it('⭐ a station out of an input says what it needs, in gold, over its art, at rest', () => {
        const station = put('fixture_consumer');
        station.alert = ALERT.INPUTS;
        const { container } = mount(h(MatBoard));
        const o = container.querySelector(`[data-token-overlay="${station.id}"]`);
        const m = o.querySelector('[data-token-speech] [data-problem-mark]');
        expect(m.getAttribute('data-problem-severity')).toBe(SEVERITY.WAITING);
        expect(m.getAttribute('data-speech-tone')).toBe('attention');
        expect(m.textContent).toMatch(/^Needs /);
        expect(o.querySelector('[data-bubble-row="centre"]')).toBeNull();
    });

    it('⭐ resting on a Token: no title text and no tooltip anywhere on the mat', () => {
        vi.useFakeTimers();
        const t = put('fixture_consumer');
        t.alert = ALERT.INPUTS;
        const { container } = mount(h(MatBoard));
        hover(container, t);
        expect(container.querySelector('[data-token-art][title]')).toBeNull();
        expect(document.body.querySelector('[data-tooltip], [data-bubble-tip], [data-enemy-card-tip], [data-flag-tooltip]')).toBeNull();
    });
});
