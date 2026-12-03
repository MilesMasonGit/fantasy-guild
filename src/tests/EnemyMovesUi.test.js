// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { GameState } from '../state/GameState.js';
import { EventBus } from '../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import { registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { enemyMovesOf, isSpecialMove } from '../config/registries/enemyMoves.js';
import { buildFloat } from '../ui/components/board/fx/fightFloats.js';
import { startFightWatch, resetFightWatch, fightsOf, subscribeMoments, MOMENT } from '../ui/components/combat/fightWatch.js';
import { FightPanelView, MOVE_FLASH_MS } from '../ui/components/combat/FightPanel.jsx';
import { EnemyCardRows } from '../ui/components/combat/EnemyCard.jsx';
import { enemyCardView, movesView, moveEffectText, enemyHitTypes } from '../ui/components/combat/fightView.js';
import { kitPanelView, KIT_CURRENT } from './fixtures/combatKit.js';
import { t } from '../i18n/index.js';

/**
 * Enemy moves on the combat screen (brief 280 V3): the float names the move over its hit or miss, or
 * alone beside the enemy for a move that does not hit; the log says "Chicken's Peck hits Aela"; the
 * panel lists the moves with the last one made bright; the enemy card lists them with what each hits
 * with or does.
 */

const q = (root, sel) => root.querySelector(sel);
const text = (el) => el?.textContent.replace(/\s+/g, ' ').trim();
/** An element's words as read: each leaf's text, joined by a space. */
const words = (el) => [...el.querySelectorAll('*')].filter(n => !n.children.length).map(n => n.textContent.trim()).filter(Boolean).join(' ');

registerEffects({
    emu_flutter: { id: 'emu_flutter', name: 'Flutter', statements: [] },
    emu_venom: { id: 'emu_venom', name: 'Venom', status: { stacks: 3, ticks: 0 }, statements: [] }
});
const CHICKEN_MOVES = [
    { name: 'Peck', damageType: 'stab' },
    { name: 'Scratch', damageType: 'slash' },
    { name: 'Flutter', hits: false, effectId: 'emu_flutter', target: 'self', lasts: 'attack' }
];
registerTokenTypes({
    emu_rat: {
        id: 'emu_rat', name: 'Rat', tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 5, sprite: 'e_rat',
        enemy: { level: 1, style: 'melee', moves: [{ name: 'Gnaw', damageType: 'stab' }, { name: 'Venom Bite', damageType: 'stab', effectId: 'emu_venom' }] },
        config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0 }
    },
    emu_chicken: {
        id: 'emu_chicken', name: 'Chicken', tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 5, sprite: 'e_chicken',
        enemy: { level: 2, style: 'melee', moves: CHICKEN_MOVES },
        config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0 }
    }
});

beforeEach(() => resetFightWatch());
afterEach(() => {
    cleanup();
    resetFightWatch();
});

describe('a move is said in a bubble over the enemy, not in the floats (owner\'s pick, 2026-11-05)', () => {
    const float = (m) => buildFloat({ heroId: 'h', instanceId: 'e', ...m });

    it('a hit, a crit or a miss made by a move floats with no move word', () => {
        const hit = float({ kind: MOMENT.HIT, on: 'hero', amount: 2, types: ['stab'], move: 'Peck' });
        expect(hit.hasAttribute('data-fight-float-move')).toBe(false);
        expect(hit.textContent).toBe('2');
        const crit = float({ kind: MOMENT.CRIT, on: 'hero', amount: 3, types: ['slash'], verdict: 'resisted', move: 'Scratch' });
        expect(crit.querySelector('.gi-ff-move-word')).toBeNull();
        expect(crit.textContent).toBe(`${t('fight.float.crit')}3`);
        const miss = float({ kind: MOMENT.MISS, on: 'hero', amount: null, move: 'Peck' });
        expect(miss.textContent).toBe(t('fight.float.miss'));
    });

    it('a move that does not hit draws no float at all', () => {
        expect(float({ kind: MOMENT.MOVE, on: 'enemy', move: 'Flutter' })).toBeNull();
    });
});

describe('a special move: only it is said in a bubble on the mat (owner, 2026-11-05)', () => {
    it('⭐ special is a move that lands an effect or does not hit; a plain hit, named or not, is not', () => {
        expect(isSpecialMove({ name: 'Shiv', damageType: 'stab' })).toBe(false);
        expect(isSpecialMove({ name: 'Club' })).toBe(false);
        expect(isSpecialMove({ name: 'Venom Bite', damageType: 'stab', effectId: 'emu_venom' })).toBe(true);
        expect(isSpecialMove({ name: 'Flutter', hits: false })).toBe(true);
        expect(isSpecialMove({ name: 'Blank', effectId: '  ' })).toBe(false);
        // Normalised moves read the same.
        expect(enemyMovesOf({ moves: CHICKEN_MOVES }).map(isSpecialMove)).toEqual([false, false, true]);
        expect(isSpecialMove(null)).toBe(false);
        expect(isSpecialMove(undefined)).toBe(false);
    });

    it('⭐ each moment names whether its move is special, looked up among its enemy moves', () => {
        GameState.initNew();
        const stop = startFightWatch();
        const moments = [];
        const off = subscribeMoments((m) => moments.push(m));
        EventBus.publish(BOARD_EVENTS.COMBAT_ENGAGED, { heroId: 'h2', instanceId: 'r1', typeId: 'emu_rat' });
        const swing = (p) => EventBus.publish(ENGINE_EVENTS.COMBAT_ENEMY_ATTACK, { instanceId: 'r1', heroId: 'h2', enemyId: 'emu_rat', heroHpRemaining: 20, ...p });
        swing({ damage: 1, hit: true, crit: false, types: ['stab'], move: 'Gnaw' });
        swing({ damage: 2, hit: true, crit: false, types: ['stab'], move: 'Venom Bite' });
        swing({ damage: 0, hit: false, crit: false, move: 'Venom Bite' });
        swing({ damage: 1, hit: true, crit: false, types: ['crush'] });
        off();
        stop();
        expect(moments.map(m => [m.move ?? null, m.special ?? null])).toEqual([
            ['Gnaw', false], ['Venom Bite', true], ['Venom Bite', true], [null, null]
        ]);
    });
});

describe('the log and the moments', () => {
    const engage = () => EventBus.publish(BOARD_EVENTS.COMBAT_ENGAGED, { heroId: 'h1', instanceId: 'e1', typeId: 'emu_chicken' });
    const swing = (p) => EventBus.publish(ENGINE_EVENTS.COMBAT_ENEMY_ATTACK, { cardId: 'fight_e1', instanceId: 'e1', heroId: 'h1', enemyId: 'emu_chicken', heroHpRemaining: 20, ...p });

    it('each swing names its move; a move that does not hit is a line of its own', () => {
        GameState.initNew();
        const stop = startFightWatch();
        const moments = [];
        const off = subscribeMoments((m) => moments.push(m));
        engage();
        swing({ damage: 2, hit: true, crit: false, types: ['stab'], verdict: 'resisted', move: 'Peck' });
        swing({ damage: 4, hit: true, crit: true, types: ['slash'], verdict: null, move: 'Scratch' });
        swing({ damage: 0, hit: false, crit: false, move: 'Peck' });
        swing({ damage: 0, hit: false, crit: false, move: 'Flutter', effectOnly: true });
        swing({ damage: 1, hit: true, crit: false, types: ['crush'], verdict: null });
        off();
        stop();
        const record = fightsOf('h1').current;
        const lines = record.log.map(l => [l.key, t(`fight.log.${l.key}`, l.vars), l.amount ?? null]);
        expect(lines.map(l => l[0])).toEqual(['enemyMoveHits', 'enemyMoveCrits', 'enemyMoveMisses', 'enemyUsesMove', 'enemyHits']);
        expect(lines[0][1]).toBe('Chicken\'s Peck hits h1');
        expect(lines[0][2]).toBe('−2');
        expect(lines[3][1]).toBe('Chicken uses Flutter');
        expect(record.lastMove).toBe('Flutter');
        expect(moments.map(m => [m.kind, m.on, m.move ?? null, m.special ?? null])).toEqual([
            [MOMENT.HIT, 'hero', 'Peck', false], [MOMENT.CRIT, 'hero', 'Scratch', false], [MOMENT.MISS, 'hero', 'Peck', false],
            [MOMENT.MOVE, 'enemy', 'Flutter', true], [MOMENT.HIT, 'hero', null, null]
        ]);
    });

    it('a move with no name is called Attack', () => {
        GameState.initNew();
        const stop = startFightWatch();
        engage();
        swing({ damage: 1, hit: true, crit: false, types: ['crush'], move: '' });
        stop();
        expect(t('fight.log.enemyMoveHits', fightsOf('h1').current.log[0].vars)).toBe(`Chicken's ${t('fight.moves.unnamed')} hits h1`);
    });
});

describe('what the screen lists', () => {
    it('each move: its name, the type it hits with or what its effect does, its share of the swings', () => {
        const moves = enemyMovesOf({ moves: [...CHICKEN_MOVES, { name: 'Bite', damageType: 'poison', effectId: 'emu_venom', weight: 3 }] });
        const view = movesView(moves);
        expect(view.map(({ share, ...rest }) => rest)).toEqual([
            { name: 'Peck', hits: true, type: 'stab', effect: null, chance: '16.7%' },
            { name: 'Scratch', hits: true, type: 'slash', effect: null, chance: '16.7%' },
            { name: 'Flutter', hits: false, type: null, effect: 'Flutter on itself, for one attack', chance: '16.7%' },
            { name: 'Bite', hits: true, type: 'poison', effect: 'Venom on the hero', chance: '50%' }
        ]);
        expect(view.reduce((sum, m) => sum + m.share, 0)).toBeCloseTo(100, 9);
        expect(movesView([])).toBeNull();
        expect(enemyHitTypes(moves)).toEqual(['stab', 'slash', 'poison']);
        expect(enemyHitTypes(undefined)).toEqual(['crush']);
        expect(moveEffectText(enemyMovesOf({ moves: [{ name: 'X', effectId: 'emu_flutter', target: 'self', lasts: 'swing' }] })[0])).toBe('Flutter on itself, for this attack');
        expect(moveEffectText(enemyMovesOf({ moves: [{ name: 'X', effectId: 'emu_flutter' }] })[0])).toBe('Flutter on the hero, for the fight');
    });

    it('the enemy card: the hit with each type\'s glyph, and a Moves row', () => {
        GameState.initNew();
        const card = enemyCardView('emu_chicken');
        expect(card.hitTypes).toEqual(['stab', 'slash']);
        const root = render(React.createElement(EnemyCardRows, { card })).container;
        expect([...root.querySelectorAll('[data-enemy-card-hit] [data-glyph]')].length).toBe(2);
        expect([...root.querySelectorAll('[data-enemy-card-move]')].map(words)).toEqual([
            '33.3% Peck Stab', '33.3% Scratch Slash', '33.3% Flutter Flutter on itself, for one attack'
        ]);
    });

    it('chances: three moves add to 100, a single move reads 100%, the card and the window say the same', () => {
        const three = movesView(enemyMovesOf({ moves: [{ name: 'A', weight: 2 }, { name: 'B', weight: 1 }, { name: 'C', weight: 1 }] }));
        expect(three.map(m => m.chance)).toEqual(['50%', '25%', '25%']);
        expect(three.reduce((sum, m) => sum + m.share, 0)).toBe(100);
        expect(movesView(enemyMovesOf({ moves: [{ name: 'Only' }] }))[0].chance).toBe('100%');

        const view = kitPanelView();
        view.enemy = { ...view.enemy, name: 'Chicken', hitType: 'crush', hitTypes: ['crush'], moves: three, lastMove: null };
        const win = render(React.createElement(FightPanelView, {
            view, fights: { current: KIT_CURRENT, last: null }, onClose: () => {}, logOpen: false, onToggleLog: () => {}, tab: 'this', onTab: () => {}
        })).container;
        const card = render(React.createElement(EnemyCardRows, { card: { ...enemyCardView('emu_chicken'), moves: three } })).container;
        const chances = (root, sel) => [...root.querySelectorAll(sel)].map(e => e.textContent);
        expect(chances(win, '[data-fight-move-chance]')).toEqual(['50%', '25%', '25%']);
        expect(chances(card, '[data-enemy-card-move-chance]')).toEqual(['50%', '25%', '25%']);
    });

    it('an enemy without moves keeps its card as it was: one Crush glyph and its name, no Moves row', () => {
        GameState.initNew();
        const card = enemyCardView('token_goblin') || enemyCardView('emu_chicken');
        const plain = { ...card, hitType: 'crush', hitTypes: ['crush'], moves: null };
        const root = render(React.createElement(EnemyCardRows, { card: plain })).container;
        expect(text(q(root, '[data-enemy-card-hit]'))).toBe(`${plain.hit}Crush`);
        expect(root.querySelectorAll('[data-enemy-card-hit] [data-glyph]')).toHaveLength(1);
        expect(q(root, '[data-enemy-card-moves]')).toBeNull();
    });

    it('the window: each attack reads icon, name and chance only, no type and no just used; its hit shows each type', () => {
        const view = kitPanelView();
        const moves = movesView(enemyMovesOf({ moves: CHICKEN_MOVES }));
        view.enemy = { ...view.enemy, name: 'Chicken', hitType: 'stab', hitTypes: ['stab', 'slash'], moves, lastMove: 'Scratch' };
        const root = render(React.createElement(FightPanelView, {
            view, fights: { current: KIT_CURRENT, last: null }, onClose: () => {}, logOpen: false, onToggleLog: () => {}, tab: 'this', onTab: () => {}
        })).container;
        const listed = [...root.querySelectorAll('[data-fight-moves] [data-fight-move]')];
        expect(listed.map(e => e.getAttribute('data-fight-move'))).toEqual(['Peck', 'Scratch', 'Flutter']);
        expect(listed.map(words)).toEqual(['Peck 33.3%', 'Scratch 33.3%', 'Flutter 33.3%']);
        expect(listed.map(e => e.querySelectorAll('[data-glyph]').length)).toEqual([1, 1, 1]);
        expect(listed[0].querySelector('[data-glyph]').getAttribute('data-glyph')).toBe('dt_stab');
        // The last move made is not marked between swings: only a flash shows it.
        expect(listed.map(e => e.getAttribute('data-fight-move-flash'))).toEqual(['false', 'false', 'false']);
        expect(root.textContent).not.toContain(t('fight.window.justUsed'));
        expect(root.textContent).not.toContain('Slash');
        expect([...root.querySelectorAll('[data-fight-stat="hit"] [data-fight-side="enemy"] [data-fight-hit-type]')].map(e => e.getAttribute('data-fight-hit-type'))).toEqual(['stab', 'slash']);
    });

    it('the window: an enemy without moves lists its plain Strike at 100%', () => {
        const view = kitPanelView();
        view.enemy = { ...view.enemy, moves: null, lastMove: null };
        const root = render(React.createElement(FightPanelView, {
            view, fights: { current: KIT_CURRENT, last: null }, onClose: () => {}, logOpen: false, onToggleLog: () => {}, tab: 'this', onTab: () => {}
        })).container;
        expect([...root.querySelectorAll('[data-fight-move]')].map(words)).toEqual(['Strike 100%']);
    });

    describe('the used attack\'s row flashes', () => {
        const engage = () => EventBus.publish(BOARD_EVENTS.COMBAT_ENGAGED, { heroId: 'h1', instanceId: 'e1', typeId: 'emu_chicken' });
        const swing = (p) => act(() => {
            EventBus.publish(ENGINE_EVENTS.COMBAT_ENEMY_ATTACK, { cardId: 'fight_e1', instanceId: 'e1', heroId: 'h1', enemyId: 'emu_chicken', heroHpRemaining: 20, ...p });
        });
        const drawLive = (live = true, heroId = 'h1') => {
            const view = { ...kitPanelView(), heroId, live };
            view.enemy = { ...view.enemy, name: 'Chicken', moves: movesView(enemyMovesOf({ moves: CHICKEN_MOVES })), lastMove: null };
            return render(React.createElement(FightPanelView, {
                view, fights: { current: KIT_CURRENT, last: null }, onClose: () => {}, logOpen: false, onToggleLog: () => {}, tab: 'this', onTab: () => {}
            })).container;
        };
        const flashing = (root) => [...root.querySelectorAll('[data-fight-move-flash="true"]')].map(e => e.getAttribute('data-fight-move'));
        let stop = null;
        beforeEach(() => {
            vi.useFakeTimers();
            GameState.initNew();
            stop = startFightWatch();
            engage();
        });
        afterEach(() => {
            stop?.();
            vi.useRealTimers();
        });

        it('a swing flashes its move\'s row gold, briefly, then the row is plain again', () => {
            const root = drawLive();
            expect(flashing(root)).toEqual([]);
            swing({ damage: 2, hit: true, crit: false, types: ['stab'], move: 'Peck' });
            expect(flashing(root)).toEqual(['Peck']);
            expect(root.querySelectorAll('[data-fight-move="Peck"] .gi-fight-move-flash')).toHaveLength(1);
            act(() => { vi.advanceTimersByTime(MOVE_FLASH_MS - 1); });
            expect(flashing(root)).toEqual(['Peck']);
            act(() => { vi.advanceTimersByTime(1); });
            expect(flashing(root)).toEqual([]);
            expect(root.querySelector('.gi-fight-move-flash')).toBeNull();
        });

        it('a miss and a move that does not hit flash too; the next swing moves the flash; the same move twice restarts it', () => {
            const root = drawLive();
            swing({ damage: 0, hit: false, crit: false, move: 'Scratch' });
            expect(flashing(root)).toEqual(['Scratch']);
            swing({ damage: 0, hit: false, crit: false, move: 'Flutter', effectOnly: true });
            expect(flashing(root)).toEqual(['Flutter']);
            const first = root.querySelector('[data-fight-move="Flutter"] .gi-fight-move-flash');
            act(() => { vi.advanceTimersByTime(MOVE_FLASH_MS / 2); });
            swing({ damage: 0, hit: false, crit: false, move: 'Flutter', effectOnly: true });
            const again = root.querySelector('[data-fight-move="Flutter"] .gi-fight-move-flash');
            // A new element restarts the CSS animation.
            expect(again).not.toBe(first);
            act(() => { vi.advanceTimersByTime(MOVE_FLASH_MS / 2 + 1); });
            expect(flashing(root)).toEqual(['Flutter']);
            act(() => { vi.advanceTimersByTime(MOVE_FLASH_MS); });
            expect(flashing(root)).toEqual([]);
        });

        it('another hero\'s fight, the hero\'s own blows and a finished fight flash nothing', () => {
            const other = drawLive(true, 'h2');
            const ended = drawLive(false);
            swing({ damage: 2, hit: true, crit: false, types: ['stab'], move: 'Peck' });
            act(() => {
                EventBus.publish(ENGINE_EVENTS.COMBAT_HERO_ATTACK, { cardId: 'fight_e1', instanceId: 'e1', heroId: 'h1', enemyId: 'emu_chicken', damage: 3, hit: true, crit: false, enemyHpRemaining: 5 });
            });
            expect(flashing(other)).toEqual([]);
            expect(flashing(ended)).toEqual([]);
        });
    });

    it('every new line has its words in the strings file', () => {
        for (const key of ['fight.log.enemyMoveHits', 'fight.log.enemyMoveCrits', 'fight.log.enemyMoveMisses', 'fight.log.enemyUsesMove',
            'fight.moves.unnamed', 'fight.moves.selfAttack', 'fight.moves.selfThisAttack', 'fight.moves.selfFight', 'fight.moves.selfStatus',
            'fight.moves.heroAttack', 'fight.moves.heroThisAttack', 'fight.moves.heroFight', 'fight.moves.heroStatus', 'fight.moves.noHit',
            'fight.moves.share', 'fight.moves.lastMove', 'fight.tip.enemyMoves', 'fight.card.moves']) {
            expect(t(key, { n: 1 }), key).not.toBe(key);
        }
    });
});
